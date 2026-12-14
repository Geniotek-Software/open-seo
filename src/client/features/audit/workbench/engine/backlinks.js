/**
 * Backlink（外链）数据分析库
 *
 * 两条数据源，统一到同一份分析结构：
 *   1. GSC「链接」报告手动导出（CSV / TSV，纯本机解析）：
 *      - Top linked pages  → kind "pages"   （目标页 + 入链数）
 *      - Top linking sites → kind "sites"   （引用域名 + 数量）
 *      - Top linking text  → kind "anchors" （锚文本 + 数量）
 *      - Latest links / More sample links → kind "links"（来源页 + 目标页 + 首次发现）
 *   2. Bing 站长 API（Worker 端 /api/backlinks 代理，见 src/index.js）：
 *      GetLinkCounts + GetUrlLinks 组装成 kind "links"，经 normalizeBingResponse 进入同一管线。
 *
 * 诚实边界（固定输出在 notes 里）：两家的外链数据都是抽样而非全量，
 * 且都不含 nofollow / dofollow 属性；分析结论是「样本画像」，不是完整链接档案。
 *
 * 兼容中英文列头（与 lib/gsc.js 同一套宽容策略）：自动识别列语义，
 * 逗号 / 制表符分隔、引号转义、UTF-8 BOM、重复表头行、汇总行均处理。
 */

import { splitTable } from "./gsc.js";

/* ───────────── 列名归一（中英文同义映射） ───────────── */

const LINK_CANON = {
  // 来源页 / 来源链接
  "linking page": "source", "linking page url": "source", "linking url": "source",
  "link url": "source", "link": "source", "source url": "source", "source page": "source",
  "引用页面": "source", "引用网址": "source", "来源页面": "source", "来源网址": "source", "链接页面": "source", "链接": "source", "外链页面": "source",
  // 目标页（被链页面）
  "target page": "target", "target page url": "target", "target url": "target",
  "linked page": "target", "linked url": "target",
  "目标页": "target", "目标页面": "target", "目标网址": "target", "被链接页": "target", "被链接页面": "target",
  // 引用域名 / 站点
  "linking site": "site", "linking sites": "site", "linking domain": "site", "linking domains": "site",
  "referring domain": "site", "referring domains": "site", "source domain": "site",
  "引用域名": "site", "引用站点": "site", "引用网站": "site", "来源域名": "site", "外链域名": "site", "链接站点": "site",
  // 锚文本
  "linking text": "anchor", "anchor text": "anchor", "anchor": "anchor",
  "锚文本": "anchor", "锚文字": "anchor", "链接文本": "anchor", "链接文字": "anchor",
  // 数量列
  "incoming links": "count", "incoming link": "count", "backlinks": "count",
  "links": "count", "link count": "count",
  "入链": "count", "入链数": "count", "入站链接": "count", "入站链接数": "count", "外链数": "count", "链接数": "count", "数量": "count",
  // Top linking sites 表的目标页数 / 来源页数
  "target pages": "targetCount", "目标页数": "targetCount", "目标网页数": "targetCount",
  "linking pages": "sourceCount", "来源页数": "sourceCount", "引用页数": "sourceCount",
  // 首次发现
  "first seen": "firstSeen", "first discovered": "firstSeen", "date discovered": "firstSeen",
  "discovered": "firstSeen", "first crawl": "firstSeen",
  "首次发现": "firstSeen", "首次看到": "firstSeen", "发现日期": "firstSeen", "首次抓取": "firstSeen"
};

function canonLinkCol(name) {
  const k = String(name || "").trim().toLowerCase().replace(/\s+/g, " ");
  return LINK_CANON[k] || null;
}

const TOTALS_KEY = /^(totals?|总计|合计)$/i;

export const LINK_KIND_LABELS = {
  pages: "被链页面",
  sites: "引用域名",
  anchors: "锚文本",
  links: "链接明细"
};

/* ───────────── 解析 ───────────── */

/** 表头识别口径：命中 ≥2 个语义列，且至少含 anchor / source / site 之一，
 *  或 target+count 组合（Top linked pages 导出）。扫描到第一行为止——
 *  GSC 导出文件头部的标题行 / 空行会被自然跳过。 */
function headerScore(mapped) {
  const hits = mapped.filter(Boolean).length;
  const hasAnchor = mapped.includes("anchor");
  const hasSource = mapped.includes("source");
  const hasSite = mapped.includes("site");
  const hasTarget = mapped.includes("target");
  const hasCount = mapped.includes("count");
  if (hits >= 2 && (hasAnchor || hasSource || hasSite || (hasTarget && hasCount))) {
    const kind = hasAnchor ? "anchors"
      : hasSource && hasTarget ? "links"
      : hasSite ? "sites"
      : hasTarget ? "pages"
      : null;
    return kind;
  }
  return null;
}

/**
 * 解析外链导出表格。
 * 返回 { kind: "pages"|"sites"|"anchors"|"links"|null, rows, skipped, dialect, reason }
 * 行结构：{ source?, target?, site?, anchor?, count?, targetCount?, sourceCount?, firstSeen? }
 */
export function parseBacklinkTable(text) {
  const { rows, dialect } = splitTable(text);
  if (!rows.length) return { kind: null, rows: [], skipped: 0, dialect, reason: "empty" };

  let header = null;
  let headerIdx = -1;
  for (let i = 0; i < rows.length; i++) {
    const mapped = rows[i].map(canonLinkCol);
    const kind = headerScore(mapped);
    if (kind) { header = mapped; headerIdx = i; break; }
  }
  if (!header) return { kind: null, rows: [], skipped: 0, dialect, reason: "no-header" };

  const kind = headerScore(header);
  if (!kind) return { kind: null, rows: [], skipped: rows.length, dialect, reason: "no-dimension" };
  const primaryKey = { anchors: "anchor", links: "source", sites: "site", pages: "target" }[kind];

  const out = [];
  let skipped = 0;
  // 只把表头行之后的内容当数据——GSC 导出文件顶部的标题行（如 "Top linking sites"）
  // 会被前半段自然跳过，不会混进数据
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    const mapped = r.map(canonLinkCol);
    // 重复表头行：命中同样的语义列组合则跳过
    if (mapped.filter(Boolean).length >= 2 && headerScore(mapped)) continue;
    const obj = {};
    let hasKey = false;
    for (let c = 0; c < header.length && c < r.length; c++) {
      const col = header[c];
      if (!col) continue;
      const val = String(r[c] ?? "").trim();
      if (col === primaryKey) {
        if (!val || TOTALS_KEY.test(val)) { hasKey = false; break; }
        obj[col] = val;
        hasKey = true;
      } else if (col === "count" || col === "targetCount" || col === "sourceCount") {
        const n = Number(val.replace(/,/g, ""));
        obj[col] = val && !isNaN(n) ? n : null;
      } else {
        obj[col] = val || null;
      }
    }
    if (!hasKey) { skipped++; continue; }
    if (kind === "pages" && obj.count == null) obj.count = 1; // 无数值列的导出按每行 1 条计
    out.push(obj);
  }
  return { kind, rows: out, skipped, dialect, reason: out.length ? null : "no-rows" };
}

/* ───────────── Bing API 响应 → 统一解析结构 ───────────── */

/** src/index.js /api/backlinks 的响应体 → parseBacklinkTable 同形状（kind "links"） */
export function normalizeBingResponse(data) {
  const links = Array.isArray(data && data.links) ? data.links : [];
  const rows = links
    .map((l) => ({
      source: String((l && l.source) || "").trim(),
      target: String((l && l.target) || "").trim() || null,
      anchor: String((l && l.anchor) || "").trim() || null,
      firstSeen: null
    }))
    .filter((r) => r.source);
  return { kind: rows.length ? "links" : null, rows, skipped: 0, dialect: "api", reason: rows.length ? null : "no-rows" };
}

/* ───────────── 分析 ───────────── */

function bump(map, key, w) { map.set(key, (map.get(key) || 0) + w); }
function pct(v) { return Math.round(v * 100) + "%"; }
function short(s, n) { s = String(s || ""); return s.length > n ? s.slice(0, n - 1) + "…" : s; }

export function hostOf(v) {
  const s = String(v || "").trim();
  if (!s) return null;
  try {
    const u = new URL(s.includes("://") ? s : "http://" + s);
    return (u.hostname || "").toLowerCase().replace(/^www\./, "") || null;
  } catch { return null; }
}

function normPath(u) {
  try {
    const x = new URL(u);
    return x.hostname.toLowerCase().replace(/^www\./, "") + (x.pathname.replace(/\/+$/, "") || "/");
  } catch { return String(u || "").trim(); }
}

function isRootUrl(u) {
  try { const p = new URL(u).pathname; return p === "/" || p === ""; } catch { return false; }
}

const RISKY_TLD = /\.(xyz|top|site|online|club|info|biz|loan|click|gq|tk|ml|cf)$/i;

function topOf(map, total, n) {
  return [...map.entries()]
    .map(([key, count]) => ({ key, count, share: total > 0 ? count / total : null }))
    .sort((a, b) => b.count - a.count)
    .slice(0, n || 10);
}

/**
 * rows → 统一画像 + 可解释洞察。
 * 权重口径：kind "links" 每行 1 条；其余 kind 用 count 列（缺失按 1）。
 * opts.currentUrl：与当前检测页做交叉核对（该页是否出现在样本外链目标里）。
 */
export function analyzeBacklinks(parsed, opts = {}) {
  const rows = (parsed && parsed.rows) || [];
  const kind = (parsed && parsed.kind) || null;
  const notes = ["两家数据均为搜索引擎抽样而非全量，且不含 nofollow / dofollow 属性；结论是样本画像，不是完整链接档案。"];

  if (!rows.length || !kind) {
    return {
      kind, rowCount: rows.length,
      domains: null, sources: null, targets: null, anchors: null,
      topSites: [], topTargets: [], topAnchors: [], topSources: [],
      insights: [], notes, currentHits: 0
    };
  }

  const siteMap = new Map();
  const targetMap = new Map();
  const anchorMap = new Map();
  const sourceMap = new Map();
  let weightTotal = 0;
  for (const r of rows) {
    const w = kind === "links" ? 1 : (Number(r.count) > 0 ? Number(r.count) : 1);
    weightTotal += w;
    const site = r.site || hostOf(r.source);
    if (site) bump(siteMap, site, w);
    if (r.target) bump(targetMap, r.target, w);
    if (r.anchor) bump(anchorMap, String(r.anchor).trim(), w);
    if (r.source) bump(sourceMap, r.source, w);
  }
  const total = weightTotal || rows.length;

  const topSites = topOf(siteMap, total);
  const topTargets = topOf(targetMap, total);
  const topAnchors = topOf(anchorMap, total);
  const topSources = topOf(sourceMap, total);

  // 洞察：全部是可解释的确定性规则，不打玄学分
  const insights = [];
  if (topSites.length && siteMap.size >= 3 && topSites[0].share >= 0.4) {
    insights.push({ sev: "warn", text: `引用域高度集中：「${short(topSites[0].key, 40)}」贡献约 ${pct(topSites[0].share)} 的外链权重。来源越分散越稳，单一来源占比过高时该域名一旦失效影响面很大。` });
  }
  if (topAnchors.length && topAnchors[0].share >= 0.4) {
    insights.push({ sev: "warn", text: `锚文本过度集中：「${short(topAnchors[0].key, 24)}」占约 ${pct(topAnchors[0].share)}。精确匹配锚文本占比过高是常见的风控信号，让品牌词 / 裸链接 / 自然短语混合出现更健康。` });
  }
  if (kind === "links" && targetMap.size) {
    let rootW = 0;
    for (const [k, c] of targetMap) if (isRootUrl(k)) rootW += c;
    if (rootW / total >= 0.6) {
      insights.push({ sev: "info", text: `约 ${pct(rootW / total)} 的外链指向站点根路径。外链过度集中在首页时，内容页很难被单独引用，建议为高价值深页做获取外链的规划。` });
    }
  }
  if (siteMap.size) {
    let riskyW = 0;
    for (const [h, c] of siteMap) if (RISKY_TLD.test(h)) riskyW += c;
    if (riskyW > 0 && riskyW / total >= 0.2) {
      insights.push({ sev: "info", text: `约 ${pct(riskyW / total)} 的外链来自 .xyz / .top 等高风险 TLD（常见垃圾外链来源）。建议抽样核查这些站点，确认无恶意的可忽略，可疑的在 GSC「拒绝外链」工具中否决。` });
    }
  }
  if (rows.length < 20) {
    insights.push({ sev: "info", text: `样本仅 ${rows.length} 行，比例类结论参考意义有限，可改用「Latest links / More sample links」导出（最多 100,000 行）获得更完整的画像。` });
  }

  // 当前检测页交叉核对
  let currentHits = 0;
  const currentUrl = opts.currentUrl ? String(opts.currentUrl) : "";
  if (currentUrl && targetMap.size) {
    const cu = normPath(currentUrl);
    for (const [k, c] of targetMap) if (normPath(k) === cu) currentHits += c;
    insights.push(currentHits > 0
      ? { sev: "ok", text: `当前检测页在这份样本中出现，有 ${currentHits} 条外链指向它。` }
      : { sev: "info", text: "当前检测页未出现在这份外链样本里。样本有限，这不代表没有外链。" });
  }

  return {
    kind, rowCount: rows.length,
    domains: siteMap.size || null,
    sources: sourceMap.size || null,
    targets: targetMap.size || null,
    anchors: anchorMap.size || null,
    topSites, topTargets, topAnchors, topSources,
    insights, notes, currentHits
  };
}
