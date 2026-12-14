// Pure client-side analysis; the server stores only the original capture.
import { parseHtml, annotateForPreview } from "./engine/html.js";
import {
  runRules,
  sortIssues,
  summarize,
  diffIssues,
} from "./engine/analyze.js";
import { buildSeoScore } from "./engine/seoscore.js";
import { buildGeoScore, geoScoreMarkdown } from "./engine/geoscore.js";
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
  const doc = parseHtml(html);
  const ctx = {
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
    pageUrl: meta.finalUrl,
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
  return {
    ...entry,
    meta,
    html,
    doc,
    geo,
    seo,
    summary,
    diff,
    issues: sortIssues(issues),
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
