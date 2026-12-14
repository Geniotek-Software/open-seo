/**
 * 规则引擎入口
 *
 * 方案 §9：首期用「严重问题数量、已验证项、建议项、未知项、覆盖范围」
 * 替代一个混合 SEO/GEO 总分。这里不计算任何加权分数。
 *
 * 方案 §10 验收项：模型（或任何子系统）失败不阻塞基础规则结果——
 * 因此每条规则独立 try/catch，一条出错不影响其余。
 */

import { issue, issueKey, CATEGORY_LABELS } from "./rules/_shared.js";
import { checkCrawl, checkIndexing, checkSiteFiles, checkLinkState } from "./rules/crawl.js";
import { checkCanonical, checkTitleDescription, checkHeadings } from "./rules/meta.js";
import { checkImages, checkLinks } from "./rules/media.js";
import { checkSchema } from "./rules/schema.js";
import { checkRendering, checkPerformance } from "./rules/render.js";
import { checkGeo } from "./rules/geo.js";
import { enrichFixes, attachAnchors } from "./fixups.js";
import { createVerification, ruleStatus } from "./verification.js";

const RULES = [
  { id: "crawl", label: "访问与重定向", fn: checkCrawl, async: false },
  { id: "index", label: "索引控制", fn: checkIndexing, async: false },
  { id: "site", label: "站内结构", fn: checkSiteFiles, async: false },
  { id: "linkstate", label: "链接可达性（抽样）", fn: checkLinkState, async: false },
  { id: "canonical", label: "Canonical", fn: checkCanonical, async: true },
  { id: "meta", label: "标题与描述", fn: checkTitleDescription, async: false },
  { id: "heading", label: "标题结构", fn: checkHeadings, async: false },
  { id: "media", label: "图片与链接（图片）", fn: checkImages, async: false },
  { id: "links", label: "图片与链接（链接）", fn: checkLinks, async: false },
  { id: "schema", label: "结构化数据", fn: checkSchema, async: false },
  { id: "render", label: "JavaScript 内容", fn: checkRendering, async: false },
  { id: "perf", label: "性能", fn: checkPerformance, async: false },
  { id: "geo", label: "GEO 内容诊断", fn: checkGeo, async: false }
];

/**
 * 需要「站点级数据」的规则（robots.txt / sitemap / 链接探测结果 / canonical 目标），
 * 安排到两阶段调度的第二批执行。linkstate 依赖 urlChecks（Worker 逐个探测
 * 抽样链接），必须与 site/canonical 同批——否则第一批执行时数据为空、
 * 第二批又被跳过，断链检查将永远不跑（审查 P1-1）。
 * 前端 app.js 按这个集合划分两批，回归测试也直接引用它，保证测试与真实调度一致。
 */
export const SITE_RULES = ["index", "site", "canonical", "linkstate"];

/**
 * 运行全部规则。
 * onProgress 会在每条规则完成后被调用，供渐进渲染使用。
 * options.skip 可跳过指定规则：页面的规则分两批执行——
 * 第一批只看页面本身（3–10 秒内就能出结果），
 * 第二批需要 robots.txt / sitemap（需要额外一次网络请求）。
 */
export async function runRules(ctx, onProgress, options = {}) {
  const skip = options.skip instanceof Set ? options.skip : new Set(options.skip || []);
  const all = [];
  const ruleErrors = [];
  const ruleTimes = [];
  const outcomes = {};

  for (const rule of RULES) {
    if (skip.has(rule.id)) { outcomes[rule.id] = "skipped"; continue; }
    const t0 = Date.now();
    let produced = [];
    let failed = false;
    try {
      // Incomplete/error documents cannot prove absence or completeness. Keep
      // transport facts, but do not run content rules on a truncated/error page.
      const incomplete = ctx.page && (!ctx.doc || ctx.page.truncated || ctx.page.isHtml === false || ctx.page.status < 200 || ctx.page.status >= 300);
      if (incomplete && rule.id !== "crawl") {
        outcomes[rule.id] = "skipped";
        produced = [issue({ ruleId: `${rule.id}.incomplete`, category: CATEGORY_LABELS[rule.id] ? rule.id : "site",
          severity: "unknown", confidence: "insufficient", title: `「${rule.label}」未完成验证`,
          evidence: ctx.page.truncated ? "HTML 已达到采集上限，后续内容未取得。" : "未取得完整的正常 HTML 页面。",
          impact: "不能据此确认页面缺少某项内容、检查通过或旧问题已经解决。", fix: "取得完整页面后重新检测。", verify: "完整采集后再次运行该检查。" })];
      } else produced = await rule.fn(ctx);
      if (!Array.isArray(produced)) produced = [];
    } catch (err) {
      failed = true;
      ruleErrors.push({
        ruleId: rule.id,
        label: rule.label,
        error: String((err && err.message) || err)
      });
      produced = [issue({
        ruleId: `${rule.id}.internal-error`,
        category: (rule.id === "links" || rule.id === "linkstate") ? "media" : (CATEGORY_LABELS[rule.id] ? rule.id : "site"),
        severity: "unknown",
        confidence: "insufficient",
        title: `「${rule.label}」检查项执行失败`,
        evidence: `错误信息：${String((err && err.message) || err)}`,
        impact: "该检查类别本次没有产生结果，属于工具的未覆盖范围，不代表页面通过。",
        fix: "请重新检测一次；若持续失败，请把该错误信息反馈给工具维护方。",
        source: null,
        verify: "重新检测确认该类别能正常产出结果。",
        conditions: "单条规则失败不影响其他检查项。"
      })];
    }
    const ms = Date.now() - t0;
    outcomes[rule.id] ||= ruleStatus(rule.id, ctx, produced, failed);
    ruleTimes.push({ ruleId: rule.id, label: rule.label, ms, count: produced.length });
    for (const it of produced) {
      // 记录产出规则：复检差异需要知道「该规则本次是否成功执行」，
      // 才能决定消失的问题算「已解决」还是「暂无法验证」（审查 P1-2）
      it._rule = rule.id;
      it.issueKey = issueKey(it);
      all.push(it);
    }
    if (typeof onProgress === "function") {
      try { onProgress(rule, produced, ms); } catch { /* 推送失败不影响分析 */ }
    }
  }

  // 去重：同一 ruleId + 定位键只保留一条
  const seen = new Set();
  const deduped = [];
  for (const it of all) {
    if (seen.has(it.issueKey)) continue;
    seen.add(it.issueKey);
    deduped.push(it);
  }

  // 修复方案增强（fixSteps / fixCode）→ 补诚实锚点 → 偏移解析成元素序号。
  // 顺序不能颠倒：attachAnchors 产出的是 offset 形式的 locator，要靠 attachSeq 解析成 seq。
  if (ctx.doc) {
    enrichFixes(deduped);
    attachAnchors(deduped, ctx.doc);
  }
  if (ctx.doc && ctx.doc.elementIndex) attachSeq(deduped, ctx.doc.elementIndex);

  return { issues: deduped, ruleErrors, ruleTimes, verification: createVerification(ctx, outcomes) };
}

/**
 * 把「字符偏移」形式的定位信息解析成元素序号（data-sgw-seq）。
 * 解析不出来就保持 locator 原样，前端会退回证据面板，不会伪造位置。
 */
function attachSeq(issues, elementIndex) {
  if (!Array.isArray(elementIndex) || !elementIndex.length) return;
  for (const it of issues) {
    const loc = it.locator;
    if (!loc || typeof loc.offset !== "number") continue;
    let lo = 0;
    let hi = elementIndex.length - 1;
    let best = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (elementIndex[mid].s <= loc.offset) { best = mid; lo = mid + 1; } else { hi = mid - 1; }
    }
    if (best >= 0) {
      loc.seq = elementIndex[best].q;
      loc.tagOffset = elementIndex[best].s;
      loc.elementStart = elementIndex[best].s;
      loc.elementEnd = elementIndex[best].e;
    }
  }
}

const SEVERITY_ORDER = { blocking: 0, warning: 1, info: 2, unknown: 3, passed: 4 };

export function summarize(issues, ctx) {
  const counts = { blocking: 0, warning: 0, info: 0, passed: 0, unknown: 0 };
  const byCategory = {};
  const byConfidence = { confirmed: 0, check: 0, insufficient: 0 };

  for (const it of issues) {
    counts[it.severity] = (counts[it.severity] || 0) + 1;
    byConfidence[it.confidence] = (byConfidence[it.confidence] || 0) + 1;
    if (!byCategory[it.category]) {
      byCategory[it.category] = { category: it.category, label: it.categoryLabel, blocking: 0, warning: 0, info: 0, passed: 0, unknown: 0, total: 0 };
    }
    byCategory[it.category][it.severity]++;
    byCategory[it.category].total++;
  }

  const page = ctx.page || {};
  const coverage = {
    url: ctx.inputUrl,
    finalUrl: page.finalUrl || null,
    device: ctx.device || "desktop",
    fetchedAt: ctx.fetchedAt || new Date().toISOString(),
    statusCode: page.status ?? null,
    htmlBytes: page.bytes ?? 0,
    htmlTruncated: !!page.truncated,
    redirectCount: (page.redirects || []).length,
    rendered: false,
    renderedNote: "未执行 JavaScript，无渲染后 DOM",
    robotsChecked: !!(ctx.site && ctx.site.robots && ctx.site.robots.ok),
    sitemapChecked: !!(ctx.site && ctx.site.sitemap && ctx.site.sitemap.sitemaps && ctx.site.sitemap.sitemaps.length),
    fieldDataChecked: false,
    aiVisibilityChecked: false,
    rulesRun: RULES.length,
    crawledFrom: "单页采集"
  };

  return {
    counts,
    byCategory: Object.values(byCategory).sort((a, b) => a.category.localeCompare(b.category)),
    byConfidence,
    coverage,
    ruleVersion: ctx.ruleVersion || null,
    // 明确：这是一个混合了 SEO 与 GEO 的检测集合，不提供合并总分
    headline: `${counts.blocking} 项严重问题 / ${counts.warning} 项建议检查 / ${counts.info} 项提示 / ${counts.passed} 项已验证通过 / ${counts.unknown} 项数据不足`,
    note: "以上为分项计数，不是加权总分。没有数据不能记零分或默认通过。"
  };
}

export function sortIssues(issues) {
  return [...issues].sort((a, b) => {
    const s = (SEVERITY_ORDER[a.severity] ?? 9) - (SEVERITY_ORDER[b.severity] ?? 9);
    if (s !== 0) return s;
    const c = { confirmed: 0, check: 1, insufficient: 2 };
    return (c[a.confidence] ?? 9) - (c[b.confidence] ?? 9);
  });
}

/** ruleId 前缀 → 可能产出该问题的规则。用于没有 _rule 字段的历史快照。 */
const RULE_PREFIX_RULES = {
  crawl: ["crawl"],
  index: ["index"],
  site: ["site", "linkstate"],
  canonical: ["canonical"],
  meta: ["meta"],
  heading: ["heading"],
  media: ["media", "links", "linkstate"],
  schema: ["schema"],
  render: ["render"],
  perf: ["perf"],
  geo: ["geo"]
};

/** 该问题对应的规则本次是否成功执行（有 _rule 用精确值，否则按前缀近似；宁可判「暂无法验证」） */
function ruleProducedBy(prevIssue, coverage) {
  if (prevIssue && prevIssue._rule) return coverage.has(prevIssue._rule);
  const prefix = String((prevIssue && prevIssue.ruleId) || "").split(".")[0];
  const candidates = RULE_PREFIX_RULES[prefix];
  if (!candidates) return false;
  return candidates.every((id) => coverage.has(id));
}

// Resource lists can contain the same image more than once; retain occurrence counts.
function memberDifference(left, right) {
  const counts = new Map();
  for (const value of right) counts.set(value, (counts.get(value) || 0) + 1);
  return left.filter(value => {
    if (!counts.get(value)) return true;
    counts.set(value, counts.get(value) - 1);
    return false;
  });
}

/**
 * 跨快照比对：新增 / 已解决 / 仍存在 / 级别变化（含恶化子集）/ 暂无法验证。
 *
 * 「已解决」的判定条件（审查 P1-2）：本次采集成功完成（collectFailed=false）
 * 且该问题的产出规则本次成功执行（ruleCoverage 覆盖）。其余情况一律归入
 * blocked（暂无法验证）——问题消失可能只是采集失败或检查范围缩小，
 * 不能据此宣称修复生效。
 */
export function diffIssues(previousIssues, currentIssues, options = {}) {
  const collectFailed = !!options.collectFailed;
  const coverage = options.ruleCoverage instanceof Set ? options.ruleCoverage : null;
  const prevMap = new Map((previousIssues || []).map((i) => [i.issueKey || issueKey(i), i]));
  const currMap = new Map((currentIssues || []).map((i) => [i.issueKey || issueKey(i), i]));

  const added = [];
  const resolved = [];
  const blockedPrev = [];
  const persisting = [];
  const changed = [];
  const worsened = [];
  const partial = [];
  const canResolve = (prev) => {
    if (collectFailed || !coverage || !ruleProducedBy(prev, coverage) || prev.confidence === "insufficient") return false;
    if (prev.ruleId === "site.broken-links") {
      const members = prev.meta?.members;
      return Array.isArray(members) && members.length > 0 && members.every(url => options.resources?.[url]?.ok && options.resources[url].status >= 200 && options.resources[url].status < 400);
    }
    return true;
  };

  for (const [key, cur] of currMap) {
    const prev = prevMap.get(key);
    if (!prev) {
      if (cur.severity !== "passed") added.push(cur);
      continue;
    }
    if (cur.confidence === "insufficient" && prev.severity !== "passed") {
      blockedPrev.push(prev);
      continue;
    }
    const beforeMembers = prev.meta?.members;
    const afterMembers = cur.meta?.members;
    if (Array.isArray(beforeMembers) && Array.isArray(afterMembers)) {
      const removed = memberDifference(beforeMembers, afterMembers);
      const addedMembers = memberDifference(afterMembers, beforeMembers);
      if (removed.length || addedMembers.length) {
        const verifiedRemoved = !collectFailed && coverage && ruleProducedBy(prev, coverage)
          ? removed.filter(url => prev.ruleId !== "site.broken-links" || (options.resources?.[url]?.ok && options.resources[url].status >= 200 && options.resources[url].status < 400)) : [];
        partial.push({ before: prev, after: cur, resolved: verifiedRemoved, blocked: memberDifference(removed, verifiedRemoved), remaining: memberDifference(afterMembers, addedMembers), added: addedMembers });
        continue;
      }
    }
    if (prev.severity !== cur.severity) {
      const entry = { before: prev, after: cur, from: prev.severityLabel, to: cur.severityLabel };
      changed.push(entry);
      // 恶化 = 本次更严重（SEVERITY_ORDER 数值越小越严重）。
      // changed 保留全部级别变化（兼容历史快照导出与既有断言），worsened 是其中的恶化子集。
      if ((SEVERITY_ORDER[cur.severity] ?? 9) < (SEVERITY_ORDER[prev.severity] ?? 9)) {
        worsened.push(entry);
      }
    } else if (cur.severity !== "passed") {
      persisting.push(cur);
    }
  }
  for (const [key, prev] of prevMap) {
    if (currMap.has(key) || prev.severity === "passed") continue;
    if (!canResolve(prev)) {
      blockedPrev.push(prev);
      continue;
    }
    resolved.push(prev);
  }

  const unverifiable = (currentIssues || []).filter((i) => i.confidence === "insufficient");

  return {
    added,
    resolved,
    persisting,
    changed,
    worsened,
    partial,
    blocked: blockedPrev,
    unverifiable,
    counts: {
      added: added.length,
      resolved: resolved.length,
      persisting: persisting.length,
      changed: changed.length,
      worsened: worsened.length,
      partial: partial.length,
      blocked: blockedPrev.length,
      unverifiable: unverifiable.length
    },
    note: options.reason || (collectFailed
      ? "本次采集未成功完成，上一轮的问题一律按「暂无法验证」处理，不判定「已解决」；恢复采集后重新复检才有意义。"
      : "「已解决」表示在本次成功覆盖的范围内已复核；不代表搜索引擎已经重新抓取并认可修改。")
  };
}

export { RULES, CATEGORY_LABELS };
