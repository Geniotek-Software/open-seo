/**
 * 规则层公共设施
 *
 * 方案 §7 的约束：
 * - 「已证实问题」必须有实际证据和规则来源（§10 验收项）
 * - 区分「已证实 / 建议检查 / 数据不足」三档置信度
 * - 一个问题至少记录：页面 URL、快照版本、规则版本、类别、优先级、置信度、
 *   事实证据、适用条件、来源、建议和复检方式
 */

export const CATEGORY_LABELS = {
  crawl: "访问与重定向",
  index: "索引控制",
  canonical: "Canonical",
  meta: "标题与描述",
  heading: "标题结构",
  media: "图片与链接",
  schema: "结构化数据",
  render: "JavaScript 内容",
  perf: "性能",
  site: "站内结构",
  geo: "GEO 内容诊断",
  security: "运行与采集边界"
};

export const SEVERITY_LABELS = {
  blocking: "严重问题",
  warning: "建议检查",
  info: "提示",
  passed: "已验证通过",
  unknown: "数据不足"
};

export const CONFIDENCE_LABELS = {
  confirmed: "已证实",
  check: "建议检查",
  insufficient: "数据不足"
};

/** Google 官方文档来源索引 —— 每条建议都要能追到这里 */
export const SOURCES = {
  robotsTxt: { label: "Google：robots.txt 简介", url: "https://developers.google.com/search/docs/crawling-indexing/robots/intro" },
  robotsMeta: { label: "Google：robots meta 标签与 X-Robots-Tag", url: "https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag" },
  canonical: { label: "Google：合并重复网址（canonical）", url: "https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls" },
  redirects: { label: "Google：重定向与 301", url: "https://developers.google.com/search/docs/crawling-indexing/301-redirects" },
  httpErrors: { label: "Google：HTTP 与网络错误", url: "https://developers.google.com/search/docs/crawling-indexing/http-network-errors" },
  titleLink: { label: "Google：标题链接（title link）", url: "https://developers.google.com/search/docs/appearance/title-link" },
  snippet: { label: "Google：摘要与 meta description", url: "https://developers.google.com/search/docs/appearance/snippet" },
  images: { label: "Google：图片 SEO 最佳实践", url: "https://developers.google.com/search/docs/appearance/google-images" },
  crawlableLinks: { label: "Google：让链接可抓取", url: "https://developers.google.com/search/docs/crawling-indexing/links-crawlable" },
  structuredData: { label: "Google：结构化数据简介", url: "https://developers.google.com/search/docs/appearance/structured-data/intro-structured-data" },
  jsSeo: { label: "Google：JavaScript SEO 基础", url: "https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics" },
  psi: { label: "Google：PageSpeed Insights 数据说明", url: "https://developers.google.com/speed/docs/insights/v5/about" },
  aiFeatures: { label: "Google：AI 功能与你的网站", url: "https://developers.google.com/search/docs/appearance/ai-features" },
  helpfulContent: { label: "Google：创建实用、可靠、以人为先的内容", url: "https://developers.google.com/search/docs/fundamentals/creating-helpful-content" },
  sitemaps: { label: "Google：站点地图（sitemap）", url: "https://developers.google.com/search/docs/crawling-indexing/sitemaps/overview" },
  hreflang: { label: "Google：多语言与地区版本（hreflang）", url: "https://developers.google.com/search/docs/specialty/international/localized-versions" },
  mobileFirst: { label: "Google：移动优先索引", url: "https://developers.google.com/search/docs/crawling-indexing/mobile/mobile-sites-mobile-first-indexing" },
  breadcrumb: { label: "Google：面包屑结构化数据", url: "https://developers.google.com/search/docs/appearance/structured-data/breadcrumb" },
  coreWebVitals: { label: "web.dev：Core Web Vitals", url: "https://web.dev/articles/vitals" }
};

/**
 * 构造一个问题对象。所有规则统一走这里，保证字段完整。
 *
 * identity（可选）：问题的稳定身份，与定位地址分离。
 * locator 会随页面内容偏移变化（详见 issueKey），跨快照比对不能依赖它；
 * 规则在能给出稳定身份（规范化资源地址、指令集合、标题文本等）时必须提供，
 * 聚合类问题用 identityFromList 生成。
 */
export function issue({
  ruleId,
  category,
  severity,
  confidence = "confirmed",
  title,
  evidence,
  impact,
  fix,
  source,
  verify,
  locator = null,
  conditions = null,
  meta = null,
  identity = null
}) {
  if (confidence === "confirmed" && (!evidence || !source)) {
    // 硬约束：已证实问题必须有证据与来源，否则降级为「建议检查」
    confidence = evidence ? confidence : "check";
  }
  if (confidence === "confirmed" && !source) confidence = "check";

  return {
    ruleId,
    category,
    categoryLabel: CATEGORY_LABELS[category] || category,
    severity,
    severityLabel: SEVERITY_LABELS[severity] || severity,
    confidence,
    confidenceLabel: CONFIDENCE_LABELS[confidence] || confidence,
    title,
    evidence: evidence || null,
    impact: impact || null,
    fix: fix || null,
    source: source || null,
    verify: verify || null,
    locator,
    conditions,
    meta,
    identity: identity != null && identity !== "" ? String(identity) : null
  };
}

/**
 * 稳定问题键：跨快照比对用。
 *
 * 身份与定位分离：locator.value 常是 offset:start-end，页面前部插入任何内容
 * 都会改变偏移，同一个问题在复检时会被误判为「一增一减」。因此 issueKey
 * 优先使用 issue({ identity }) 提供的稳定身份；偏移只用于当前快照内的定位。
 * 没有 identity 的问题退回旧的 locator 形态（与历史快照中的键保持一致）。
 */
export function issueKey(it) {
  if (it && it.identity != null && it.identity !== "") {
    return [it.ruleId, `id:${it.identity}`].join("#");
  }
  const loc = it.locator
    ? [it.locator.kind, /^offset:/.test(it.locator.value || "") ? "element" : it.locator.value || it.locator.name || "", /^offset:/.test(it.locator.value || "") ? "" : it.locator.index ?? ""].join("|")
    : "";
  return [it.ruleId, loc].join("#");
}

/* ─── 稳定身份工具 ─── */

/** djb2 → base36。身份只用于相等性比较，不需要密码学强度。 */
export function stableHash(str) {
  const s = String(str || "");
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/** 相对地址 → 绝对地址；解析失败返回原值。资源地址是图片/链接类问题最稳定的身份来源。 */
export function normResourceUrl(href, base) {
  const raw = String(href || "").trim();
  if (!raw) return "";
  try { return new URL(raw, base || undefined).toString(); } catch { return raw; }
}

/**
 * 聚合类问题（一条问题覆盖多个元素）的稳定身份：
 * 条目排序后哈希——集合相同则身份相同，与元素在页面中的位置无关；
 * 数量参与区分，避免不同规模的集合在小概率哈希碰撞下被误判为同一问题。
 */
export function identityFromList(prefix, items) {
  const list = (items || []).map((s) => String(s == null ? "" : s)).sort();
  return `${prefix}:${list.length}:${stableHash(list.join("\n"))}`;
}

export function pct(part, total) {
  if (!total) return "0%";
  return Math.round((part / total) * 100) + "%";
}

export function clamp(str, max = 120) {
  if (str == null) return "";
  const s = String(str);
  return s.length > max ? s.slice(0, max) + "…" : s;
}

export function bytesLabel(n) {
  if (!n) return "0 B";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

export function textSample(text, max = 160) {
  if (!text) return "";
  const s = String(text).replace(/\s+/g, " ").trim();
  return s.length > max ? s.slice(0, max) + "…" : s;
}

/**
 * 中日韩字符的「显示宽度」估算。
 *
 * 为什么需要：Google 按像素宽度截断标题，而一个汉字的显示宽度约等于两个拉丁字母。
 * 直接用字符数判断，会让「30 字的中文标题」与「30 字的英文标题」得到相同结论，
 * 而前者的实际显示宽度是后者的两倍——这是中文站点诊断里最常见的误判来源。
 * 这里按 汉字/假名/谚文 = 2、其他 = 1 折算成等价宽度。
 */
export function displayWidth(str) {
  const s = String(str || "");
  let width = 0;
  for (const ch of s) {
    const code = ch.codePointAt(0);
    const wide =
      (code >= 0x1100 && code <= 0x115f) ||
      (code >= 0x2e80 && code <= 0x303e) ||
      (code >= 0x3041 && code <= 0x33ff) ||
      (code >= 0x3400 && code <= 0x4dbf) ||
      (code >= 0x4e00 && code <= 0x9fff) ||
      (code >= 0xa000 && code <= 0xa4cf) ||
      (code >= 0xac00 && code <= 0xd7a3) ||
      (code >= 0xf900 && code <= 0xfaff) ||
      (code >= 0xfe30 && code <= 0xfe6f) ||
      (code >= 0xff00 && code <= 0xff60) ||
      (code >= 0xffe0 && code <= 0xffe6) ||
      (code >= 0x20000 && code <= 0x3fffd);
    width += wide ? 2 : 1;
  }
  return width;
}

/**
 * 有效正文字数：中日韩字符按 2 计。
 *
 * 用途：判断「内容是否充分」时，若直接用字符数，中文页面会被系统性低估——
 * 500 个汉字承载的信息量明显多于 500 个英文字母。统一用这个口径，
 * 让中英文页面在同一把尺子下比较。
 */
export function effectiveTextLength(doc) {
  if (!doc) return 0;
  const len = doc.textLength || 0;
  const cjk = doc.cjkCount || 0;
  return len + cjk;
}


/** 定位器构造：能定位就给定位置，定位不了返回 null（调用方不得伪造） */
export function locatorFromRange(html, range, { index = null, snippet = null, kind = "selector" } = {}) {
  if (!range || typeof range.start !== "number") return null;
  return {
    kind,
    value: `offset:${range.start}-${range.end}`,
    offset: range.start,
    endOffset: range.end,
    index,
    snippet: snippet ? clamp(snippet, 300) : null
  };
}
