// Pure client-side analysis; the server stores only the original capture.
import { parseHtml, annotateForPreview } from "./engine/html.js";
import {
  runRules,
  sortIssues,
  summarize,
  diffIssues,
} from "./engine/analyze.js";
import { buildSeoScore } from "./engine/seoscore.js";
import {
  buildGeoScore,
  geoScoreMarkdown,
  isArticlePage,
} from "./engine/geoscore.js";
import { pickNavLinks } from "./engine/multi.js";
import { toMarkdown } from "./engine/markdown.js";
import { parseGscTable, parseGscFromXlsx, analyzeGsc } from "./engine/gsc.js";
import {
  parseKeywordsFromCsv,
  parseKeywordsFromXlsx,
  analyzeKeywordCoverage,
} from "./engine/keywords.js";
import { parseBacklinkTable, analyzeBacklinks } from "./engine/backlinks.js";

export async function report(entry, raw, previous) {
  const { meta, html, site, urlChecks, expectedUrls } = JSON.parse(raw);
  const doc = parseHtml(html, {
    width: entry.device === "mobile" ? 390 : 1440,
  });
  const ctx = {
    isArticle: isArticlePage(doc, meta.finalUrl || entry.url),
    inputUrl: entry.url,
    device: entry.device,
    page: { ...meta, html },
    doc,
    site,
    urlChecks,
    expectedUrls,
    fetchedAt: meta.fetchedAt,
    maxRedirects: 10,
  };
  const { issues, verification, ruleErrors } = await runRules(ctx);
  const summary = { ...summarize(issues, ctx), verification };
  const geo = buildGeoScore({
    doc,
    site,
    renderDiff: null,
    pageUrl: meta.finalUrl || entry.url,
    isArticle: ctx.isArticle,
    noindex: issues.some((x) => x.ruleId === "index.noindex"),
  });
  const seo = buildSeoScore(issues);
  const snapshot = { ...entry, ...meta };
  const diff =
    previous && previous.url === entry.url && previous.device === entry.device
      ? diffIssues(previous.issues, issues, {
          collectFailed: meta.truncated || meta.status !== 200,
          resources: verification.resources,
          ruleCoverage: new Set(
            Object.keys(verification.rules).filter(
              (k) => verification.rules[k] === "complete",
            ),
          ),
        })
      : null;
  const sorted = sortIssues(issues);
  const checks = sorted.map((x, index) => ({
    key: "seo:" + x.issueKey,
    index,
    area: x.category === "geo" ? "GEO" : "SEO",
    title: x.title,
    note: x.evidence,
    fix: x.fix,
    rank:
      x.confidence === "insufficient"
        ? 4
        : x.severity === "info"
          ? 2
          : x.confidence === "check"
            ? 4
            : ({ blocking: 0, warning: 1, passed: 3 }[x.severity] ?? 4),
  }));
  // Shared signals contribute to both scores but have one progress record.
  const shared = new Map([
    ["h1", /^heading\.(h1-|none)/],
    ["hierarchy", /^heading\.level-jump$/],
    ["sameas", /^schema\.missing-recommended-(organization|person)$/],
    ["indexability", /^index\.noindex/],
    ["snippet", /^geo\.snippet-control$/],
    [
      "headmeta",
      /^(meta\.(title-(missing|empty)|description-missing)|heading\.(none|h1-missing))$/,
    ],
    ["lang", /^meta\.lang-missing$/],
    ["canonical", /^canonical\./],
    ["sitemap", /^site\.sitemap/],
    ["jsonld", /^schema\.(none|present)$/],
    ["ssr", /^render\.rendered-diff-unknown$/],
  ]);
  for (const d of geo.dimensions)
    for (const x of d.items) {
      const rule = shared.get(x.id);
      if (rule && sorted.some((i) => rule.test(i.ruleId))) continue;
      checks.push({
        key: "geo:" + d.id + ":" + x.id,
        index: -1,
        area: "GEO · " + d.zh,
        title: x.title,
        note: x.note,
        fix: x.fix,
        rank: { fail: 0, warn: 1, info: 2, pass: 3 }[x.status] ?? 4,
      });
    }
  checks.sort((a, b) => a.rank - b.rank);
  const valid =
    meta.status === 200 &&
    !meta.truncated &&
    meta.isHtml !== false &&
    doc.textLength > 0;
  const resolved = [];
  const blocked = [];
  const added = [];
  if (diff) {
    const old = previous.checks.filter((x) => x.rank < 2);
    const current = new Map(checks.map((x) => [x.key, x]));
    for (const x of old) {
      const next = current.get(x.key);
      if (next?.rank < 2) continue;
      const verified =
        x.index < 0
          ? next?.rank === 3
          : diff.resolved.some((i) => "seo:" + i.issueKey === x.key) ||
            (next?.rank === 3 &&
              verification.rules[previous.issues[x.index].ruleId] ===
                "complete");
      if (valid && previous.valid && verified) resolved.push(x);
      else blocked.push(x);
    }
    if (valid && previous.valid)
      added.push(
        ...checks.filter(
          (x) => x.rank < 2 && !old.some((y) => y.key === x.key),
        ),
      );
  }
  return {
    valid,
    pageType: ctx.isArticle
      ? "文章"
      : new URL(meta.finalUrl || entry.url).pathname === "/"
        ? "首页"
        : "普通页面",
    checks,
    progress: { resolved, blocked, added },
    ...entry,
    meta,
    html,
    doc,
    geo,
    seo,
    summary,
    diff,
    issues: sorted,
    ruleErrors,
    links: pickNavLinks(doc, meta.finalUrl).links,
    markdown: () =>
      toMarkdown({ snapshot, issues, summary, diff, llm: null, extras: null }) +
      "\n" +
      geoScoreMarkdown(geo, entry.url),
  };
}

export function preview(html, seq) {
  const node = Number.isInteger(seq) ? '[data-sgw-seq="' + seq + '"]' : "";
  // No scripts, network resources, forms or navigation in captured documents.
  const policy =
    "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'\">";
  const doc = new DOMParser().parseFromString(
    policy + annotateForPreview(html),
    "text/html",
  );
  doc
    .querySelectorAll(
      "script,iframe,object,embed,base,meta[http-equiv=refresh i],link",
    )
    .forEach((e) => e.remove());
  doc.querySelectorAll("[href]").forEach((e) => e.removeAttribute("href"));
  const target = node && doc.querySelector(node);
  if (target) {
    target.style.setProperty("outline", "4px solid #ef4444", "important");
    target.scrollIntoView?.();
  }
  return "<!doctype html>" + doc.documentElement.outerHTML;
}
export async function importData(kind, file, r) {
  if (file.size > 8 * 1024 * 1024) throw Error("文件超过 8 MB");
  const excel = /\.xlsx$/i.test(file.name);
  if (kind === "关键词") {
    const parsed = excel
      ? await parseKeywordsFromXlsx(await file.arrayBuffer())
      : parseKeywordsFromCsv(await file.text());
    if (!parsed.words.length) throw Error("没有识别到关键词");
    return analyzeKeywordCoverage(r.doc, parsed.words);
  }
  if (kind === "外链") {
    const parsed = parseBacklinkTable(await file.text());
    if (!parsed.rows.length) throw Error("没有识别到外链");
    return analyzeBacklinks(parsed, { currentUrl: r.url });
  }
  const parsed = excel
    ? await parseGscFromXlsx(await file.arrayBuffer())
    : parseGscTable(await file.text());
  if (!parsed.rows.length) throw Error("没有识别到 GSC 数据");
  return analyzeGsc(parsed);
}
