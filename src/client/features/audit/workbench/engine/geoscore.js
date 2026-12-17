/**
 * GEO Score —— AI 可见性多维度确定性评分
 *
 * 设计边界（与 aivis.js 的诚实原则一致）：
 * - 每一个子项都来自本页可验证的数据（页面 HTML / robots.txt / sitemap / llms.txt /
 *   沙箱渲染对比），不做任何「编造的引用率」。
 * - 三档状态：pass（已具备）/ warn（有缺口或建议）/ fail（明确阻断）。
 *   可选项 info 不参与评分。
 * - 无法判定的子项记 na，不进分母——比硬凑一个分数诚实。
 * - 得分是「页面在 AI 引用链路上的可访问性与可引用性体检」，不预测
 *   也不保证真实引用效果；真实引用仍需 aivis 检查包的人工采样。
 *
 * 计分：pass=1，warn=0.5，fail=0，na 不计。维度分 = round(100×得分/权重和)；
 * 总分 = 五个维度分的平均（等权）。等级：≥90 A / ≥80 B / ≥70 C / ≥60 D / 其余 F。
 */

import { matchRobots } from "./robots.js";

const AI_CRAWLERS = {
  training: [
    { ua: "GPTBot", label: "GPTBot（OpenAI 训练）" },
    { ua: "Google-Extended", label: "Google-Extended（Gemini 训练）" },
    { ua: "CCBot", label: "CCBot（Common Crawl）" },
    { ua: "ClaudeBot", label: "ClaudeBot（Anthropic 训练）" }
  ],
  search: [
    { ua: "OAI-SearchBot", label: "OAI-SearchBot（ChatGPT 搜索）" },
    { ua: "PerplexityBot", label: "PerplexityBot" },
    { ua: "Googlebot", label: "Googlebot（AI Overviews 抓取）" }
  ],
  assistant: [
    { ua: "ChatGPT-User", label: "ChatGPT-User（用户触发）" },
    { ua: "Claude-User", label: "Claude-User（用户触发）" },
    { ua: "Perplexity-User", label: "Perplexity-User（用户触发）" }
  ]
};

const CONTENT_SCHEMA_TYPES = [
  "Article", "NewsArticle", "BlogPosting", "FAQPage", "HowTo", "Product",
  "Recipe", "Course", "VideoObject", "Event", "SoftwareApplication", "TechArticle"
];
const ORG_SCHEMA_TYPES = ["Organization", "Person", "WebSite", "LocalBusiness", "Brand"];

function jsonldBlocks(doc) {
  const out = [];
  for (const b of doc?.jsonld || []) {
    try { out.push(JSON.parse(b.raw || "{}")); } catch { /* 语法错误由 schema 规则单独报告 */ }
  }
  return out;
}

function jsonldTypes(blocks) {
  const types = new Set();
  for (const data of blocks) {
    const nodes = Array.isArray(data) ? data : Array.isArray(data?.["@graph"]) ? data["@graph"] : [data];
    for (const n of nodes) {
      const t = n && n["@type"];
      if (!t) continue;
      (Array.isArray(t) ? t : [t]).forEach((x) => types.add(String(x)));
    }
  }
  return types;
}

function deepFind(blocks, key) {
  const hit = [];
  const walk = (v) => {
    if (!v || typeof v !== "object") return;
    if (Array.isArray(v)) { v.forEach(walk); return; }
    if (v[key] !== undefined) hit.push(v[key]);
    Object.values(v).forEach(walk);
  };
  blocks.forEach(walk);
  return hit;
}

/** 自引用 canonical：canonical 存在且解析后与最终 URL 同址（忽略 hash） */
function canonicalSelf(doc, pageUrl) {
  if (!doc?.stats?.hasCanonical) return { status: "warn", note: "未声明 canonical —— AI 引擎可能把相似 URL 归属到不同地址" };
  let href = doc.stats.canonicalHref || "";
  try {
    const a = new URL(href, pageUrl);
    const b = new URL(pageUrl);
    a.hash = ""; b.hash = "";
    if (a.toString() === b.toString()) return { status: "pass", note: "自引用 canonical —— AI 引擎把引用归属到正确的 URL" };
    return { status: "warn", note: `canonical 指向别的地址（${a.toString().slice(0, 80)}）—— 引用会归属到那个 URL` };
  } catch {
    return { status: "warn", note: "canonical 存在但无法解析" };
  }
}

function urlStructure(pageUrl) {
  let u;
  try { u = new URL(pageUrl); } catch { return { status: "na", note: "无法解析 URL" }; }
  const path = u.pathname;
  const params = [...u.searchParams.keys()];
  if (/^(sid|sessionid|phpsessid|jsessionid)=/i.test(params.join("&")) || path.length > 120 || params.length > 4) {
    return { status: "warn", note: `URL 结构复杂（路径 ${path.length} 字符、${params.length} 个查询参数）—— 冗长地址不利于 AI 引擎存储与复述` };
  }
  return { status: "pass", note: "干净稳定的 URL —— AI 引擎易于存储与引用" };
}

function headingJumps(headings) {
  let last = 0;
  let jumps = 0;
  for (const h of headings) {
    if (h.level > last + 1 && last > 0) jumps++;
    last = h.level;
  }
  return { jumps, count: headings.length };
}

function brandConsistency(doc) {
  const title = (doc?.head?.title || "").trim();
  const siteName = (doc?.head?.metas || []).find((m) => (m.property || "").toLowerCase() === "og:site_name")?.content || "";
  const blocks = jsonldBlocks(doc);
  const orgNames = deepFind(blocks, "name").filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim());
  const forms = [title, siteName, orgNames[0] || ""].filter(Boolean);
  if (forms.length < 2) return { status: "warn", note: "品牌名信息不足（title / og:site_name / schema.name 未齐备），无法核对一致性" };
  const norm = (s) => s.toLowerCase().replace(/\s+/g, "");
  const base = norm(siteName || orgNames[0] || "");
  const inconsistent = forms.some((f) => base && !norm(f).includes(base) && !base.includes(norm(f)));
  if (inconsistent) return { status: "warn", note: `品牌写法不一致（title / og:site_name / schema 各说各话：${forms.slice(0, 3).join(" | ").slice(0, 60)}）—— 统一成一种写法帮助 AI 归并同一实体` };
  return { status: "pass", note: "品牌命名在 title、og:site_name 与结构化数据间保持一致" };
}

export function isArticlePage(doc, url) {
  if (new URL(url).pathname === "/") return false;
  const types = jsonldTypes(jsonldBlocks(doc));
  return ["Article", "NewsArticle", "BlogPosting", "TechArticle"].some(t => types.has(t)) ||
    doc.head.metas.some(m => m.property?.toLowerCase() === "og:type" && m.content?.toLowerCase() === "article");
}

/**
 * 构建评分。
 * 输入 { doc, site, renderDiff, pageUrl }；任一输入缺失时对应子项降级为 na/warn，
 * 绝不猜测。返回结构见文件头注释。
 */
export function buildGeoScore({ doc, site, renderDiff, pageUrl, isArticle, noindex }) {
  if (!doc) return null;
  const stats = doc.stats || {};
  const headings = doc.headings || [];
  const blocks = jsonldBlocks(doc);
  const types = jsonldTypes(blocks);
  const robots = site?.robots;

  /** item 增加证据字段：where = 信号在页面中的确切位置；fix = 出问题时的解决方案 */
  const item = (id, title, status, note, where, fix) => ({ id, title, status, note, where: where || "", fix: fix || "" });

  const firstMetaRobots = (stats.metaRobots || [])[0] || null;
  const metaRobotsWhere = firstMetaRobots
    ? `<head> 的 <meta name="robots">（当前值：${String(firstMetaRobots.content || "").slice(0, 80)}）`
    : "<head> 的 <meta name=\"robots\"> 与 X-Robots-Tag 响应头（当前未发现限制指令）";

  /* ─────────── 维度 1：AI 爬虫访问 ─────────── */
  const crawlItems = [];
  if (![200, 404, 410].includes(robots?.status) ||
      (robots.status === 200 && (typeof robots.body !== "string" || robots.bytes > robots.body.length))) {
    crawlItems.push(item("search", "AI 爬虫访问", "na", "robots.txt 未完整取得，无法判定访问权限"));
  } else {
    const url = new URL(pageUrl);
    const path = url.pathname + url.search;
    const labels = { training: "AI 训练爬虫", search: "AI 搜索爬虫", assistant: "AI 助手抓取" };
    for (const [id, agents] of Object.entries(AI_CRAWLERS)) {
      const denied = agents.filter(c =>
        matchRobots(robots.body, path, [c.ua.toLowerCase(), "*"]).rule?.type === "disallow");
      const status = denied.length === 0 ? "pass" : id === "search" && denied.length === agents.length ? "fail" : "warn";
      crawlItems.push(item(id, labels[id], status,
        denied.length ? "此路径限制了 " + denied.map(c => c.ua).join("、") : "未发现针对该路径的 robots.txt 限制，不代表实际访问成功。",
        "/robots.txt · " + path,
        id === "training" ? "训练授权由站点自行决定，不计分。" : denied.length ? "核对访问意图，仅对需要开放的爬虫调整此路径的规则。" : "无需处理"));
    }
  }
  crawlItems.push(item("indexability", "可索引性", noindex ? "fail" : "pass",
    noindex ? "检测到 noindex，确认是否希望该页参与搜索。" : "未发现针对 Google 的 noindex 指令，实际收录需另行验证。",
    metaRobotsWhere,
    noindex ? "把 <meta name=\"robots\"> 的 content 里的 noindex 去掉（如改为 \"index, follow\"），同时检查 X-Robots-Tag 响应头是否也带了 noindex" : "无需处理"));
  const noSnippet = (stats.metaRobots || []).some((m) => /nosnippet|max-snippet\s*:\s*0|data-nosnippet/i.test(m.content || ""));
  crawlItems.push(item("snippet", "摘要控制", noSnippet ? "warn" : "pass",
    noSnippet ? "存在摘要限制（nosnippet / max-snippet:0）—— AI 引擎可能无法摘录页面内容作答" : "无摘要限制 —— AI 引擎可以摘录页面内容作答",
    noSnippet ? `<head> 的 <meta name="robots">（当前值：${String((stats.metaRobots || [])[0]?.content || "").slice(0, 80)}）或正文中的 data-nosnippet 属性` : metaRobotsWhere,
    noSnippet ? "删除 nosnippet / max-snippet:0 指令；如需限制长度，用 max-snippet:N（N 为最大字符数，-1 表示不限制）" : "无需处理"));

  /* ─────────── 维度 2：机器可读性 ─────────── */
  const mrItems = [];
  if (renderDiff && renderDiff.status === "done") {
    const v = renderDiff.verdict;
    mrItems.push(item("ssr", "服务端渲染内容", v === "no-material-diff" ? "pass" : v === "client-only" ? "fail" : "warn",
      v === "no-material-diff" ? "内容在服务端 HTML 中完整 —— 不执行 JS 的 AI 爬虫也能读全"
        : v === "client-only" ? "沙箱对比发现关键内容依赖 JS 渲染 —— 不执行 JS 的 AI 爬虫看不到正文"
        : "沙箱对比无法定论（渲染异常或超时）",
      "服务端返回的原始 HTML 与沙箱渲染后 DOM 的文本 / 链接 / 图片数量对比",
      v === "client-only"
        ? "把首屏关键内容（标题、正文、链接）直接输出进服务端 HTML：传统模板渲染，或对 SPA 采用 SSR / SSG / 预渲染。注意：沙箱是近似口径（CORS 会拦截部分请求），动架构前请先用真实浏览器或 headless 工具复核"
        : v === "no-material-diff" ? "无需处理" : "重新检测以重跑沙箱对比；持续无法定论时用真实浏览器复核"));
  } else {
    mrItems.push(item("ssr", "服务端渲染内容", "na", "未执行沙箱渲染对比，无法判定",
      "服务端返回的原始 HTML 与沙箱渲染后 DOM 的对比（本次未执行）", "重新检测以执行沙箱渲染对比"));
  }
  const hasDesc = (doc.head?.metas || []).some((m) => (m.name || "").toLowerCase() === "description" && m.content);
  const hasH1 = headings.some((h) => h.level === 1);
  const headOk = !!doc.head?.title && hasH1 && hasDesc;
  const missingHead = [!doc.head?.title ? "title" : "", !hasH1 ? "H1" : "", !hasDesc ? "meta description" : ""].filter(Boolean).join("、");
  mrItems.push(item("headmeta", "Title、H1 与 Description", headOk ? "pass" : "warn",
    headOk ? "三要素都在服务端 HTML 中 —— 每个 AI 爬虫第一眼可见"
      : `服务端 HTML 缺少${missingHead}`,
    headOk ? "<head> 的 <title> 与 <meta name=\"description\">、正文首个 <h1>" : `<head> 与正文（缺少：${missingHead}）`,
    headOk ? "无需处理；修改页面主题时保持三要素同步更新" : `补齐缺失项：<title> 控制在 60 字符内、<meta name="description"> 控制在 160 字符内、正文保留唯一 <h1>`));
  const sitemapDeclared = (site?.robots?.declaredSitemaps || []).length > 0 || site?.sitemap?.sitemaps?.some(s => s.status === 200);
  mrItems.push(item("sitemap", "XML Sitemap", sitemapDeclared ? "pass" : "na",
    site ? (sitemapDeclared ? "sitemap 已声明 —— AI 爬虫可以高效发现你的页面" : "未发现 sitemap（robots.txt 未声明且 /sitemap.xml 未命中）—— 爬虫发现页面全靠链接") : "站点文件未取得，无法核对",
    site ? "robots.txt 的 Sitemap: 声明行与 /sitemap.xml" : "robots.txt / sitemap（本次未取得）",
    sitemapDeclared ? "无需处理；内容大幅更新后保持 sitemap 同步" : "生成 XML sitemap，并在 robots.txt 加一行 Sitemap: https://你的域名/sitemap.xml"));
  const canon = canonicalSelf(doc, pageUrl);
  mrItems.push(item("canonical", "Canonical URL", canon.status, canon.note,
    stats.hasCanonical ? `<head> 的 <link rel="canonical">（当前指向：${String(stats.canonicalHref || "").slice(0, 80)}）` : "<head>（未发现 <link rel=\"canonical\">）",
    stats.hasCanonical
      ? canon.status === "pass" ? "无需处理" : "若当前页就是权威版本，把 canonical 改为自引用：<link rel=\"canonical\" href=\"" + String(pageUrl || "当前页 URL").slice(0, 80) + "\">；若 canonical 有意指向别的版本，则无需处理"
      : "在 <head> 加入自引用 canonical：<link rel=\"canonical\" href=\"当前页完整 URL\">"));
  mrItems.push(item("lang", "语言声明", stats.lang ? "pass" : "warn",
    stats.lang ? `已声明 lang="${stats.lang}" —— 引擎能把内容路由到正确的语言市场` : "未声明 html lang —— 多语言引擎无法确定内容语言",
    stats.lang ? `<html lang="${stats.lang}">` : "<html> 标签（缺少 lang 属性）",
    stats.lang ? "无需处理" : "给 <html> 加 lang 属性，如 <html lang=\"zh-CN\"> 或 <html lang=\"en\">"));
  const urlRes = urlStructure(pageUrl);
  mrItems.push(item("url", "URL 结构", urlRes.status, urlRes.note,
    "页面 URL 本身（" + String(pageUrl || "").slice(0, 80) + "）",
    urlRes.status === "pass" ? "无需处理" : "缩短路径长度、移除会话类参数（sid / sessionid 等）、减少非必要查询参数；改动时配好 301 跳转"));

  /* ─────────── 维度 3：结构化数据 ─────────── */
  const sdItems = [];
  sdItems.push(item("jsonld", "JSON-LD 标注", blocks.length ? "pass" : "warn",
    blocks.length ? `发现 ${blocks.length} 段 JSON-LD —— 内容机器可读` : "未发现 JSON-LD 结构化数据",
    blocks.length ? `<head> / <body> 中的 <script type="application/ld+json">（共 ${blocks.length} 段）` : "页面源码（未发现 <script type=\"application/ld+json\">）",
    blocks.length ? "无需处理" : "仅添加与页面可见内容相符的结构化数据。"));
  const contentTypes = CONTENT_SCHEMA_TYPES.filter((t) => types.has(t));
  if (isArticle) sdItems.push(item("content", "内容 Schema", contentTypes.length ? "pass" : "warn",
    contentTypes.length ? `标注了 ${contentTypes.join("、")} —— 类型化内容更容易被 AI 回答采用`
      : "无内容类型 Schema（Article、FAQPage、HowTo、Product…）—— 类型化内容更容易被 AI 回答采用",
    contentTypes.length ? `JSON-LD 的 @type 字段（${contentTypes.slice(0, 4).join("、")}）` : "JSON-LD 的 @type 字段（未发现内容类型）",
    contentTypes.length ? "无需处理" : "在现有 JSON-LD 节点补充内容类型：文章用 Article/BlogPosting，问答页用 FAQPage，商品用 Product"));
  const orgTypes = ORG_SCHEMA_TYPES.filter((t) => types.has(t));
  sdItems.push(item("entity", "主体 Schema", orgTypes.length ? "pass" : "warn",
    orgTypes.length ? `存在 ${orgTypes.join("/")} Schema —— AI 引擎能把内容归属到你的品牌`
      : "无 Organization/Person Schema（含 name 与 url）—— AI 引擎难以把内容归属到品牌",
    orgTypes.length ? `JSON-LD 的 ${orgTypes.join("/")} 节点` : "JSON-LD（未发现主体节点）",
    orgTypes.length ? "无需处理" : "添加 Organization 节点：{\"@type\":\"Organization\",\"name\":\"品牌名\",\"url\":\"官网\",\"logo\":\"logo 地址\"}"));
  const sameAs = deepFind(blocks, "sameAs").flat();
  const entityLinks = sameAs.filter(x => typeof x === "string" && /^https?:\/\//i.test(x));
  sdItems.push(item("sameas", "sameAs 实体链接", entityLinks.length ? "pass" : "warn",
    entityLinks.length ? "Schema 中有 sameAs 链接指向权威资料页 —— 归并同一实体" : "无 sameAs 链接 —— 补 Wikipedia/Wikidata/LinkedIn/GitHub 资料页可巩固实体身份",
    entityLinks.length ? `JSON-LD 的 sameAs 字段（${entityLinks.length} 条权威链接）` : "JSON-LD 的 sameAs 字段（缺失或为空）",
    entityLinks.length ? "无需处理" : "在 Organization/Person 节点加 sameAs 数组，填入 Wikipedia、Wikidata、LinkedIn、GitHub 等权威资料页 URL"));
  const hasAuthor = deepFind(blocks, "author").length > 0;
  const hasDates = deepFind(blocks, "datePublished").length > 0 || deepFind(blocks, "dateModified").length > 0;
  if (isArticle) sdItems.push(item("byline", "作者与日期标注", hasAuthor && hasDates ? "pass" : "warn",
    hasAuthor && hasDates ? "Schema 含作者与发布/更新日期 —— 出处信息完备，利于 AI 引用信任"
      : hasAuthor || hasDates ? `标注不完整（${hasAuthor ? "有作者、缺日期" : "有日期、缺作者"}）`
      : "无作者或 datePublished/dateModified 标注 —— 出处信息影响 AI 引用信任",
    hasAuthor && hasDates ? "JSON-LD 的 author 与 datePublished/dateModified 字段" : `JSON-LD 的 ${hasAuthor ? "datePublished/dateModified" : hasDates ? "author" : "author 与 datePublished/dateModified"} 字段（缺失）`,
    hasAuthor && hasDates ? "无需处理" : "补齐：author: {\"@type\":\"Person\",\"name\":\"作者名\"}，datePublished/dateModified 用 ISO 8601 格式（如 2026-09-17）"));

  /* ─────────── 维度 4：内容与可引用性 ─────────── */
  const ctItems = [];
  const h1Count = headings.filter((h) => h.level === 1).length;
  const firstH1 = headings.find((h) => h.level === 1)?.text || "";
  ctItems.push(item("h1", "H1 标题", h1Count === 1 ? "pass" : "warn",
    h1Count === 1 ? "唯一 H1 —— 主题信号集中" : `${h1Count} 个 H1 ${h1Count === 0 ? "缺失" : "会稀释"}主题信号，每页保持一个 H1`,
    h1Count === 1 ? `正文首个 <h1>（「${String(firstH1).slice(0, 40)}」）` : `正文 <h1>（当前 ${h1Count} 个）`,
    h1Count === 1 ? "无需处理；改版时保持 H1 与页面主题一致" : h1Count === 0 ? "给正文加一个概括页面主题的 <h1>" : "保留一个最贴合主题的 <h1>，其余降级为 <h2>/<h3>"));
  const hj = headingJumps(headings);
  ctItems.push(item("hierarchy", "标题层级", hj.jumps ? "warn" : "pass",
    hj.jumps ? `${hj.jumps} 处层级跳跃（如 H2→H4）—— 连续的层级让 AI 更好抽取章节结构` : "标题层级连续递进 —— AI 引擎可按结构抽取章节",
    "正文标题序列（H1→H2→H3…）",
    hj.jumps ? "把跳级的标题改为逐级递进：每个 H3 之前应有同级或上一级的 H2，不跨级" : "无需处理"));
  const trItems = [];
  const brandRes = brandConsistency(doc);
  trItems.push(item("brand", "品牌一致性", brandRes.status, brandRes.note,
    "<head> 的 <title>、og:site_name 与 JSON-LD 的 name 三处",
    brandRes.status === "pass" ? "无需处理" : "把三处品牌名统一成同一种写法（以 og:site_name 为准），帮助 AI 归并同一实体"));
  const links = doc.links || [];
  const hasPrivacy = links.some((l) => /(privacy|隐私|privacypolicy)/i.test(l.href || "") || /(隐私政策|隐私)/.test(l.text || ""));
  const hasTerms = links.some((l) => /(terms|条款|agreement|服务协议)/i.test(l.href || "") || /(条款|服务协议|用户协议)/.test(l.text || ""));
  trItems.push(item("legal", "隐私与条款", hasPrivacy && hasTerms ? "pass" : "na",
    hasPrivacy && hasTerms ? "均已链接" : "静态 HTML 未同时识别隐私和条款链接，请检查实际页脚。",
    "页脚链接区（<a> 的 href 与锚文本）",
    "按站点实际需要核实入口。"));
  const hasAbout = links.some((l) => /(about|关于|who-we-are|our-story|公司|团队)/i.test(l.href || "") || /(关于我们|关于|公司简介)/.test(l.text || ""));
  const hasContact = links.some((l) => /(contact|联系|touch)/i.test(l.href || "") || /(联系|联系我们)/.test(l.text || ""));
  trItems.push(item("about", "关于与联系", hasAbout && hasContact ? "pass" : "warn",
    hasAbout || hasContact ? `已找到「${hasAbout ? "关于" : "联系"}」入口${hasAbout && hasContact ? "" : "，建议把另一项也补上"} —— AI 引擎借此核实内容背后是谁`
      : "未找到关于/联系入口 —— AI 引擎无法核实内容背后是谁",
    "导航与页脚链接区（<a> 的 href 与锚文本）",
    hasAbout && hasContact ? "无需处理" : `补上缺失的入口：${hasAbout ? "联系页（/contact）" : "关于页（/about）"}，并保持链接可达`));
  const ogOk = stats.hasOg && (stats.ogTags["og:title"] || stats.ogTags["og:description"]);
  const twOk = Object.keys(stats.twitterTags || {}).length > 0;
  trItems.push(item("social", "社交与 OG 元数据", ogOk && twOk ? "pass" : "warn",
    ogOk && twOk ? "Open Graph 与 Twitter Card 元数据完备 —— 各平台预览一致" : ogOk ? "有 Open Graph、缺 Twitter Card —— 补齐让各平台预览一致" : "缺 Open Graph 元数据 —— 分享预览不可控",
    "<head> 的 og:* 与 twitter:* meta 标签",
    ogOk && twOk ? "无需处理" : ogOk ? "补 <meta name=\"twitter:card\" content=\"summary_large_image\"> 及 twitter:title/description" : "补 og:title、og:description、og:image 三件套"));
  const isHttps = /^https:/i.test(pageUrl || "");
  trItems.push(item("https", "HTTPS", isHttps ? "pass" : "fail",
    isHttps ? "HTTPS 服务 —— 基线信任要求满足" : "非 HTTPS —— 基线信任要求未满足",
    `页面 URL 协议（当前 ${isHttps ? "https" : "http"}）`,
    isHttps ? "无需处理" : "全站启用 HTTPS：申请证书（免费可用 Let's Encrypt / Cloudflare），把 HTTP 301 到 HTTPS 并更新全部内链"));

  /* ─────────── 汇总 ─────────── */
  const dimensions = [
    { id: "crawl", en: "AI Crawler Access", zh: "AI 爬虫访问", items: crawlItems },
    { id: "readability", en: "Machine Readability", zh: "机器可读性", items: mrItems },
    { id: "schema", en: "Structured Data", zh: "结构化数据", items: sdItems },
    { id: "content", en: "Content & Citability", zh: "内容与可引用性", items: ctItems },
    { id: "trust", en: "Trust & E-E-A-T", zh: "信任与 E-E-A-T", items: trItems }
  ];

  // 训练授权与搜索可见性分开。可选标记、社交分享及编辑偏好不作为硬性要求。
  const optional = new Set(["training", "sameas", "social", "url"]);
  if (!isArticle && new URL(pageUrl).pathname !== "/") optional.add("entity");
  for (const dim of dimensions) {
    for (const it of dim.items) {
      if (optional.has(it.id)) it.status = "info";
      if (it.id === "brand" && it.status === "warn") it.status = "na";
    }
  }

  let totalPassed = 0;
  let totalWarn = 0;
  let totalFail = 0;
  for (const dim of dimensions) {
    let sum = 0;
    let weight = 0;
    for (const it of dim.items) {
      if (it.status === "na" || it.status === "info") continue;
      if (it.status === "pass") { sum += 1; weight += 1; totalPassed++; }
      else if (it.status === "warn") { sum += 0.5; weight += 1; totalWarn++; }
      else { weight += 1; totalFail++; }
    }
    dim.score = weight ? Math.round((sum / weight) * 100) : null;
    dim.counts = {
      passed: dim.items.filter((i) => i.status === "pass").length,
      warnings: dim.items.filter((i) => i.status === "warn").length,
      failed: dim.items.filter((i) => i.status === "fail").length
    };
  }

  const scored = dimensions.filter(d => d.score !== null);
  const total = Math.round(scored.reduce((a, x) => a + x.score, 0) / scored.length);
  const grade = total >= 90 ? "A" : total >= 80 ? "B" : total >= 70 ? "C" : total >= 60 ? "D" : "F";
  const label = total >= 90 ? "优秀" : total >= 80 ? "良好" : total >= 70 ? "一般" : total >= 60 ? "偏弱" : "差";
  const verdict = total >= 90 ? "几乎没有明显缺口" : total >= 80 ? "存在少量缺口" : total >= 70 ? "有明确可补的短板" : total >= 60 ? "多项基础件缺失" : "基础件大面积缺失";

  return {
    total,
    grade,
    label,
    verdict,
    counts: { passed: totalPassed, warnings: totalWarn, failed: totalFail },
    dimensions,
    generatedAt: new Date().toISOString()
  };
}

/** 把评分导出为可复制的 Markdown 报告 */
export function geoScoreMarkdown(gs, pageUrl) {
  if (!gs) return "";
  const lines = [
    `# GEO Score：${gs.total}/100（${gs.label}，等级 ${gs.grade}）`,
    "",
    `> ${gs.verdict}。共 ${gs.counts.passed} 项通过、${gs.counts.warnings} 项建议、${gs.counts.failed} 项阻断。`,
    `> 页面：${pageUrl || "—"}`,
    ""
  ];
  for (const dim of gs.dimensions) {
    lines.push(`## ${dim.en}（${dim.zh}）—— ${dim.score ?? "未评分"}`);
    for (const it of dim.items) {
      const mark = it.status === "pass" ? "✅" : it.status === "warn" ? "⚠️" : it.status === "fail" ? "❌" : "➖";
      lines.push(`- ${mark} **${it.title}**${it.status === "info" ? "（可选，不计分）" : ""}：${it.note}`);
      if (it.status !== "pass" && it.where) lines.push(`  - 位置：${it.where}`);
      if (it.status !== "pass" && it.fix) lines.push(`  - 方案：${it.fix}`);
    }
    lines.push("");
  }
  lines.push("---", "得分反映页面在 AI 引用链路上的可访问性与可引用性体检结果，不预测真实引用效果。");
  return lines.join("\n");
}
