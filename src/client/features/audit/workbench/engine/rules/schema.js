/**
 * 结构化数据
 *
 * 方案 §6.1 的输出原则：
 * 区分「语法错误」「语义不完整」「Google 功能资格」三件事，
 * 并且不承诺富结果一定会展示——这是工具最容易过度承诺的地方。
 */

import { issue, SOURCES, textSample, clamp, identityFromList } from "./_shared.js";

const REQUIRED_FIELDS = {
  Article: ["headline"],
  NewsArticle: ["headline"],
  BlogPosting: ["headline"],
  Product: ["name"],
  Offer: ["price", "priceCurrency"],
  BreadcrumbList: ["itemListElement"],
  FAQPage: ["mainEntity"],
  Question: ["name", "acceptedAnswer"],
  Answer: ["text"],
  Event: ["name", "startDate", "location"],
  Recipe: ["name", "recipeIngredient", "recipeInstructions"],
  Organization: ["name"],
  LocalBusiness: ["name", "address"],
  Person: ["name"],
  WebSite: ["name", "url"],
  VideoObject: ["name", "thumbnailUrl", "uploadDate"],
  HowTo: ["name", "step"],
  JobPosting: ["title", "description", "datePosted", "hiringOrganization"]
};

const RECOMMENDED_FIELDS = {
  Article: ["author", "datePublished", "image"],
  Product: ["image", "description", "offers", "aggregateRating", "review"],
  Organization: ["url", "logo", "sameAs"],
  Person: ["jobTitle", "url", "sameAs"],
  WebSite: ["potentialAction"]
};

function offerHasField(offer, field) {
  const specs = [offer.priceSpecification].flat().filter(Boolean);
  if (field === "priceCurrency") {
    return [offer, ...specs].some(s => typeof s.priceCurrency === "string" && s.priceCurrency.trim());
  }
  const prices = [offer.price, ...specs.flatMap(s => [s.price, s.minPrice])];
  return prices.some(p => (typeof p === "number" || (typeof p === "string" && p.trim())) &&
    Number.isFinite(Number(p)) && Number(p) >= 0);
}

function collectTypes(node, acc = new Set(), depth = 0) {
  if (!node || depth > 8) return acc;
  if (Array.isArray(node)) {
    for (const n of node) collectTypes(n, acc, depth + 1);
    return acc;
  }
  if (typeof node !== "object") return acc;
  const t = node["@type"];
  if (typeof t === "string") acc.add(t);
  else if (Array.isArray(t)) t.forEach((x) => typeof x === "string" && acc.add(x));
  for (const key of Object.keys(node)) {
    const v = node[key];
    if (v && typeof v === "object") collectTypes(v, acc, depth + 1);
  }
  return acc;
}

function findNodesByType(node, type, acc = [], depth = 0) {
  if (!node || depth > 8) return acc;
  if (Array.isArray(node)) {
    for (const n of node) findNodesByType(n, type, acc, depth + 1);
    return acc;
  }
  if (typeof node !== "object") return acc;
  const t = node["@type"];
  const types = typeof t === "string" ? [t] : Array.isArray(t) ? t : [];
  if (types.includes(type)) acc.push(node);
  for (const key of Object.keys(node)) {
    const v = node[key];
    if (v && typeof v === "object") findNodesByType(v, type, acc, depth + 1);
  }
  return acc;
}

export function checkSchema(ctx) {
  const out = [];
  const { doc, page } = ctx;
  if (!doc || !page) return out;

  const blocks = doc.jsonld || [];

  if (!blocks.length) {
    out.push(issue({
      ruleId: "schema.none",
      category: "schema",
      severity: "info",
      confidence: "confirmed",
      title: "页面未使用 JSON-LD 结构化数据",
      evidence: "在原始 HTML 中未找到 <script type=\"application/ld+json\"> 块。",
      impact: "结构化数据不是排名的必要条件。它的作用是让搜索引擎更准确地理解页面实体，并有机会获得富结果展示。没有它不会受到惩罚，但会放弃一部分增强展示的机会。是否需要，取决于页面类型——文章、商品、FAQ、活动、食谱这类页面收益更明显。",
      fix: "如果页面类型适合，可添加对应的 JSON-LD。优先做与页面真实内容一致的标记，不要为了富结果标记页面上不存在的信息。",
      source: SOURCES.structuredData,
      verify: "添加后用 Google 的富结果测试工具验证语法与类型。",
      conditions: "本工具不判断该页面是否「应该」有结构化数据——这取决于业务意图。"
    }));
    return out;
  }

  const parsed = [];
  const syntaxErrors = [];

  for (const block of blocks) {
    const raw = block.raw || "";
    if (!raw.trim()) {
      syntaxErrors.push({ block, error: "JSON-LD 块为空" });
      continue;
    }
    try {
      parsed.push({ block, data: JSON.parse(raw) });
    } catch (err) {
      syntaxErrors.push({ block, error: String(err.message || err) });
    }
  }

  if (syntaxErrors.length) {
    out.push(issue({
      ruleId: "schema.syntax-error",
      category: "schema",
      severity: "blocking",
      confidence: "confirmed",
      title: `${syntaxErrors.length} 个 JSON-LD 块无法解析`,
      evidence: syntaxErrors.slice(0, 3).map((e, i) => `${i + 1}. 解析错误：${e.error}\n   片段：${textSample(e.block.raw, 180)}`).join("\n"),
      impact: "语法错误的 JSON-LD 会被完全忽略，等同于没有标记。常见的坑是尾随逗号、中文引号、注释、以及模板转义遗漏。",
      fix: "用 JSON 校验工具检查并修复语法。注意 JSON 不支持注释和尾随逗号。",
      source: SOURCES.structuredData,
      verify: "修复后重新检测确认解析通过。",
      locator: syntaxErrors[0]
        ? { kind: "selector", value: `offset:${syntaxErrors[0].block.start}-${syntaxErrors[0].block.end}`, offset: syntaxErrors[0].block.start, endOffset: syntaxErrors[0].block.end, snippet: clamp(syntaxErrors[0].block.raw, 300) }
        : null,
      identity: identityFromList("ld-syntax", syntaxErrors.map((e) => `${e.error}|${textSample(e.block.raw, 120)}`))
    }));
  }

  if (!parsed.length) return out;

  const allTypes = new Set();
  for (const p of parsed) collectTypes(p.data, allTypes);

  out.push(issue({
    ruleId: "schema.present",
    category: "schema",
    severity: "passed",
    confidence: "confirmed",
    title: `检测到 ${parsed.length} 个可解析的 JSON-LD 块，覆盖 ${allTypes.size} 种类型`,
    evidence: `类型：${[...allTypes].join("、") || "(未声明 @type)"}`,
    impact: "结构化数据语法正确，可被搜索引擎解析。",
    source: SOURCES.structuredData,
    verify: "无需处理。",
    conditions: "解析通过只代表语法正确，不代表符合 Google 的功能资格要求，也不保证会展示富结果。"
  }));

  if (!allTypes.size) {
    out.push(issue({
      ruleId: "schema.no-type",
      category: "schema",
      severity: "warning",
      confidence: "confirmed",
      title: "JSON-LD 中未声明 @type",
      evidence: `解析成功的 ${parsed.length} 个块中都没有可识别的 "@type" 字段。`,
      impact: "没有 @type 的 JSON-LD 无法被映射到任何实体类型，也就无法参与任何增强展示。",
      fix: "按 schema.org 的词汇表添加 @type，例如 Article、Product、Organization、FAQPage。",
      source: SOURCES.structuredData,
      verify: "重新检测确认类型被识别。"
    }));
  }

  // ---- 必填字段 ----
  for (const type of allTypes) {
    const required = REQUIRED_FIELDS[type];
    if (!required) continue;
    const nodes = findNodesByType(parsed.map((p) => p.data), type);
    if (!nodes.length) continue;
    const missingSet = new Set();
    for (const node of nodes) {
      for (const field of required) {
        const missing = type === "Offer" ? !offerHasField(node, field)
          : node[field] === undefined || node[field] === null || node[field] === "";
        if (missing) missingSet.add(field);
      }
    }
    if (missingSet.size) {
      out.push(issue({
        ruleId: `schema.missing-required-${type.toLowerCase()}`,
        category: "schema",
        severity: "warning",
        confidence: "confirmed",
        title: `${type} 缺少必要字段：${[...missingSet].join("、")}`,
        evidence: `共 ${nodes.length} 个 ${type} 节点。\n${nodes.slice(0, 2).map((n) => JSON.stringify(n).slice(0, 220)).join("\n")}`,
        impact: "缺少必要字段会导致该标记无法用于增强展示。这类问题通常是模板变量为空或字段名拼写不一致造成的。",
        fix: `补齐 ${[...missingSet].join("、")}，并确认取值来自页面上真实可见的内容。`,
        source: SOURCES.structuredData,
        verify: "补齐后用富结果测试工具验证，再重新采集确认。"
      }));
    }

    const recommended = RECOMMENDED_FIELDS[type];
    if (recommended) {
      const missingRec = recommended.filter((field) => nodes.every((n) => n[field] === undefined || n[field] === null));
      if (missingRec.length) {
        out.push(issue({
          ruleId: `schema.missing-recommended-${type.toLowerCase()}`,
          category: "schema",
          severity: "info",
          confidence: "check",
          title: `${type} 未提供推荐字段：${missingRec.join("、")}`,
          evidence: `节点字段：${[...new Set(nodes.flatMap((n) => Object.keys(n)))].join("、")}`,
          impact: "推荐字段不属于硬性要求，但会影响增强展示的丰富程度。例如 Article 缺少 author 与 datePublished 时，展示中通常不会出现作者与时间。",
          fix: `如页面上确实提供这些信息，补充 ${missingRec.join("、")}。`,
          source: SOURCES.structuredData,
          verify: "补充后重新检测确认字段出现。"
        }));
      }
    }
  }

  // ---- 与可见正文的一致性 ----
  const articleTypes = ["Article", "NewsArticle", "BlogPosting"];
  for (const t of articleTypes) {
    const nodes = findNodesByType(parsed.map((p) => p.data), t);
    if (!nodes.length) continue;
    const headline = nodes[0].headline;
    if (typeof headline === "string" && headline.trim()) {
      const norm = (s) => String(s).toLowerCase().replace(/\s+/g, "");
      const head = norm(headline);
      const pageText = norm(doc.text).slice(0, 20000);
      const titleNorm = norm(doc.head.title || "");
      const h1Norm = norm((doc.headings || []).filter((h) => h.level === 1).map((h) => h.text).join(" "));
      if (!pageText.includes(head) && !titleNorm.includes(head.slice(0, 20)) && !h1Norm.includes(head.slice(0, 20))) {
        out.push(issue({
          ruleId: "schema.headline-mismatch",
          category: "schema",
          severity: "warning",
          confidence: "check",
          title: "JSON-LD 的 headline 在页面可见内容中找不到对应",
          evidence: `headline：${textSample(headline, 160)}\n页面 title：${textSample(doc.head.title || "(无)", 120)}\nH1：${textSample((doc.headings || []).filter((h) => h.level === 1).map((h) => h.text).join(" / ") || "(无)", 120)}`,
          impact: "结构化数据必须描述页面上真实可见的内容。如果标记的是页面上不存在或不一致的标题，可能被判定为误导性标记。",
          fix: "让 headline 与页面实际标题一致；如果页面是索引页而非文章，考虑改用在语义上更准确的类型。",
          source: SOURCES.structuredData,
          verify: "修改后重新采集，确认标记值与可见内容一致。",
          conditions: "本项用字符串包含判断，可能因换行或富文本标记产生差异，请人工复核后再决定。"
        }));
      }
    }
  }

  // ---- 结构化数据与可见正文的量化对比 ----
  const jsonLdBytes = blocks.reduce((s, b) => s + (b.raw || "").length, 0);
  const jsonLdRatio = page.html.length ? jsonLdBytes / page.html.length : 0;
  if (jsonLdBytes > 8000 && jsonLdRatio > 0.15) {
    out.push(issue({
      ruleId: "schema.bloat",
      category: "schema",
      severity: "info",
      confidence: "check",
      title: `JSON-LD 占原始 HTML 的 ${Math.round(jsonLdRatio * 100)}%`,
      evidence: `JSON-LD 共 ${jsonLdBytes} 字节，原始 HTML 共 ${page.html.length} 字节。`,
      impact: "过大的结构化数据会显著增加 HTML 体积，影响下载与解析速度，而它对用户的直接价值有限。",
      fix: "检查是否重复输出了同一实体（例如列表页对每个条目都输出完整标记），精简掉不必要的字段。",
      source: SOURCES.structuredData,
      verify: "精简后重新检测观察 HTML 体积变化。"
    }));
  }

  // ---- 面包屑 ----
  if (allTypes.has("BreadcrumbList")) {
    const nodes = findNodesByType(parsed.map((p) => p.data), "BreadcrumbList");
    const items = nodes[0] && Array.isArray(nodes[0].itemListElement) ? nodes[0].itemListElement : [];
    out.push(issue({
      ruleId: "schema.breadcrumb-ok",
      category: "schema",
      severity: items.length >= 2 ? "passed" : "warning",
      confidence: "confirmed",
      title: items.length >= 2 ? `已标记面包屑，共 ${items.length} 级` : "BreadcrumbList 层级不足",
      evidence: items.length
        ? items.map((it, i) => `${i + 1}. ${it.name || it.item?.name || "(无名称)"}${it.item ? ` → ${typeof it.item === "string" ? it.item : it.item["@id"] || ""}` : ""}`).join("\n")
        : "itemListElement 为空或不是数组",
      impact: items.length >= 2
        ? "面包屑有助于在搜索结果中展示层级路径，改善用户对页面位置的理解。"
        : "只有一级的面包屑无法表达层级关系，通常不会被用于展示。",
      fix: items.length >= 2 ? "确认各级名称与链接与页面实际导航一致。" : "补齐从首页到当前页的完整层级。",
      source: SOURCES.breadcrumb,
      verify: "用富结果测试工具确认面包屑可被识别。",
      conditions: "标记正确不保证一定展示，是否展示由搜索引擎决定。"
    }));
  }

  return out;
}
