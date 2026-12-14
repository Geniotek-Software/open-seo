/**
 * GEO 内容诊断（第一层：内容可理解性与证据质量）
 *
 * 方案 §6.2 的边界，必须严格遵守：
 * - Google 明确说明 AI 搜索功能沿用 SEO 基础要求，无需特殊 AI 文件或专用 Schema
 * - 不能把 llms.txt、固定段落字数、FAQ 模板变成普遍必选项
 * - 判断必须有页面原文作为证据；不存在的数据、作者资质、客户案例一律不得编造
 * - 本层是「有依据的编辑建议」，不是错误判定
 * - 「实际引用可见性监测」属于第二层，本期不做，只标注缺口
 */

import { issue, SOURCES, textSample, clamp, effectiveTextLength } from "./_shared.js";

const NO_SNIPPET_DIRECTIVES = /nosnippet|max-snippet\s*:\s*0|data-nosnippet/i;

function hasJsonLdType(doc, type) {
  const blocks = doc.jsonld || [];
  for (const b of blocks) {
    try {
      const data = JSON.parse(b.raw || "{}");
      if (JSON.stringify(data).includes(`"${type}"`)) return true;
    } catch { /* 语法错误在 schema 规则中已单独报告 */ }
  }
  return false;
}

/** 从正文中抽取「带有具体依据」的片段 */
function extractEvidenceSentences(text, limit = 3) {
  const sentences = String(text || "").split(/(?<=[。！？!?.;；])\s*/).filter((s) => s.trim().length > 12);
  const scored = [];
  for (const s of sentences) {
    let score = 0;
    const reasons = [];
    if (/\d/.test(s)) { score += 1; reasons.push("含数字"); }
    if (/\d+(\.\d+)?\s*%/.test(s)) { score += 2; reasons.push("含百分比"); }
    if (/\d{4}\s*[-/年]/.test(s)) { score += 2; reasons.push("含日期"); }
    if (/(研究|报告|数据|调查|来源|据|根据|survey|study|report|research|source)/i.test(s)) { score += 2; reasons.push("含来源表述"); }
    if (/(例如|比如|案例|客户|用户|e\.g\.|for example|case)/i.test(s)) { score += 1; reasons.push("含案例"); }
    if (score >= 2) scored.push({ s: s.trim(), score, reasons });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}

export function checkGeo(ctx) {
  const out = [];
  const { doc, page } = ctx;
  if (!doc || !page) return out;

  const text = doc.text || "";
  const htmlLen = (page.html || "").length || 1;
  const textRatio = doc.textLength / htmlLen;
  // 中日韩字符按 2 计，避免中文内容被低估
  const effLen = effectiveTextLength(doc);
  const headings = doc.headings || [];
  const questionHeadings = headings.filter((h) => /[?？]|^(how|what|why|when|where|which|who|can|does|is|are|do)\b/i.test(h.text.trim()));
  const evidenceSentences = extractEvidenceSentences(text);
  const numbers = (text.match(/\d+(\.\d+)?%?/g) || []).length;
  const years = (text.match(/\b(19|20)\d{2}\b/g) || []).length;
  const hasStats = numbers >= 3 && (years >= 1 || evidenceSentences.length > 0);

  // 主体识别
  const subjectSignals = [];
  if (hasJsonLdType(doc, "Organization")) subjectSignals.push("JSON-LD 中标注了 Organization");
  if (hasJsonLdType(doc, "Person")) subjectSignals.push("JSON-LD 中标注了 Person");
  if (hasJsonLdType(doc, "Product")) subjectSignals.push("JSON-LD 中标注了 Product");
  const aboutLink = (doc.links || []).find((l) => /(about|关于|公司|团队|who-we-are|our-story)/i.test(l.href || "") || /(关于我们|关于|公司简介|团队)/.test(l.text || ""));
  if (aboutLink) subjectSignals.push(`存在「关于」类链接：${textSample(aboutLink.text || aboutLink.href, 40)}`);
  const siteName = (doc.head.metas || []).find((m) => m.property && m.property.toLowerCase() === "og:site_name");
  if (siteName && siteName.content) subjectSignals.push(`og:site_name 声明为「${siteName.content}」`);

  // 判断页面是否属于「需要明确主体」的类型
  const isArticleLike = hasJsonLdType(doc, "Article") || headings.length >= 3 || effLen > 1500;
  const isCommercial = hasJsonLdType(doc, "Product") || hasJsonLdType(doc, "Offer") ||
    /(价格|购买|立即购买|加入购物车|订阅|pricing|buy now|add to cart|subscribe|免费试用|免费注册)/i.test(text);

  // ---- 1. 主体明确性 ----
  if (isArticleLike || isCommercial) {
    const orgName = (doc.head.metas || []).find((m) => m.property && m.property.toLowerCase() === "og:site_name")?.content
      || (() => { try { return new URL(page.finalUrl).hostname.replace(/^www\./, ""); } catch { return ""; } })();
    const h1 = headings.find((h) => h.level === 1);
    const subjectOk = subjectSignals.length >= 2;
    out.push(issue({
      ruleId: "geo.subject-clarity",
      category: "geo",
      severity: subjectOk ? "passed" : "info",
      confidence: subjectOk ? "confirmed" : "check",
      title: subjectOk ? "页面对「这是谁在讲什么」有明确交代" : "页面主体与关键事实的交代不够明确",
      evidence: [
        `页面 H1：${textSample(h1 ? h1.text : "(无 H1)", 100)}`,
        `页面标题：${textSample(doc.head.title || "(无)", 100)}`,
        `站点标识：${orgName || "(未声明)"}`,
        `主体相关信号（${subjectSignals.length} 项）：${subjectSignals.join("；") || "未检测到 Organization / Person / Product 标注、「关于」链接或 og:site_name"}`
      ].join("\n"),
      impact: "生成式搜索在整合内容时，需要先确定「这段内容由谁提供、描述的是什么实体」。主体与关键事实交代清楚，内容才更容易被正确归属和引用；反过来，同一实体在不同位置名称不一致时，模型可能无法确认它们是同一个对象。",
      fix: subjectOk
        ? "继续保持在 Organization / Person 标注、「关于」页面与正文表述上的一致性。"
        : "建议：在正文开头明确说明内容提供方与所涉对象；为组织添加 Organization 结构化数据；补上「关于我们」入口；确保站点名、品牌名在 title、og:site_name 与正文中的写法完全一致。",
      source: SOURCES.aiFeatures,
      verify: "修改后重新采集，检查主体信号数量与名称一致性；同时在 AI 搜索产品中搜索该品牌名，观察是否能被正确识别。",
      conditions: "本条为内容编辑建议，不构成错误判定，也不保证一定带来引用。"
    }));
  }

  // ---- 2. 问题-答案结构 ----
  if (headings.length >= 4) {
    const qRatio = questionHeadings.length / headings.length;
    const qOk = questionHeadings.length >= 2;
    const isFaq = hasJsonLdType(doc, "FAQPage");
    out.push(issue({
      ruleId: "geo.qa-structure",
      category: "geo",
      severity: qOk ? "passed" : "info",
      confidence: "confirmed",
      title: qOk
        ? `页面使用 ${questionHeadings.length} 个问句式小标题`
        : "正文未使用问句式小标题组织内容",
      evidence: [
        `共 ${headings.length} 个标题，其中问句式 ${questionHeadings.length} 个（占 ${Math.round(qRatio * 100)}%）`,
        questionHeadings.length
          ? `问句式标题示例：${questionHeadings.slice(0, 4).map((h) => textSample(h.text, 44)).join(" / ")}`
          : `现有标题示例：${headings.slice(0, 5).map((h) => textSample(h.text, 34)).join(" / ")}`,
        isFaq ? "页面同时使用了 FAQPage 结构化数据。" : null
      ].filter(Boolean).join("\n"),
      impact: "生成式搜索倾向于从内容中直接提取能回答用户问题的段落。用小标题把内容切分成「问题 → 回答」的单元，可以让抽取更准确，也方便读者扫读。注意：Google 并未要求固定段落字数，也未把 FAQ 结构列为必要条件。",
      fix: qOk
        ? "可以进一步确保每个问句标题后的第一段就直接给出结论，再把细节放在后面。"
        : "建议把核心小标题改写成用户真正会搜索的问句，并让紧接着的第一段直接回答问题，再展开背景与细节。不必为了「标准格式」而改写所有标题。",
      source: SOURCES.aiFeatures,
      verify: "修改后在 AI 搜索产品中用相关问题提问，观察回答是否引用了该页面对应段落。",
      conditions: "本条为写作结构建议，不是必选项。"
    }));
  }

  // ---- 3. 证据密度 ----
  if (effLen >= 500) {
    const evidenceOk = hasStats || evidenceSentences.length >= 2;
    out.push(issue({
      ruleId: "geo.evidence-density",
      category: "geo",
      severity: evidenceOk ? "passed" : "info",
      confidence: "confirmed",
      title: evidenceOk ? "正文包含可核查的具体依据" : "正文缺少可核查的数据、来源或案例",
      evidence: [
        `正文约 ${doc.textLength} 字符（按中日韩折算约 ${effLen}）；出现数字 ${numbers} 处，其中年份类 ${years} 处。`,
        evidenceSentences.length
          ? `含依据的原文片段：\n${evidenceSentences.map((e, i) => `${i + 1}. 「${textSample(e.s, 140)}」（${e.reasons.join("、")}）`).join("\n")}`
          : "未找到同时包含数字、日期或来源表述的句子。"
      ].join("\n"),
      impact: "有具体数据、日期、出处或案例支撑的表述，更容易被生成式搜索视为可引用的可靠内容；反之，只有观点没有依据的段落很难被单独抽出来使用。",
      fix: evidenceOk
        ? "保持现有做法。建议为关键数据标注来源与时间，便于判断时效性。"
        : "建议在关键结论处补充：具体数字、数据来源与统计时间、适用条件与范围、实际案例。注意：不要为了满足本条而编造数据——没有资料就如实写「暂无公开数据」。",
      source: SOURCES.helpfulContent,
      verify: "修改后重新采集，观察含依据句子数量是否上升。",
      conditions: "本工具只做统计与片段展示，不判断数据本身的真实性。"
    }));
  }

  // ---- 4. 作者与时效 ----
  const authorMeta = (doc.head.metas || []).find((m) => m.name.toLowerCase() === "author");
  const hasAuthorLd = hasJsonLdType(doc, "Person");
  const bylineRe = /(作者|撰文|编辑|本文作者|written by|by\s+[A-Z][a-z]+|author)/i;
  const bylineMatch = bylineRe.exec(text.slice(0, 3000));
  const publishedMeta = (doc.head.metas || []).find((m) => /article:published_time|article:modified_time|date/i.test(m.property || m.name || ""));
  const dateVisibleRe = /(20\d{2}\s*[年\-/]\s*\d{1,2}\s*[月\-/]\s*\d{1,2}日?|(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2},?\s+20\d{2}|更新于|发布于|last updated|published)/i;
  const dateMatch = dateVisibleRe.exec(text.slice(0, 5000));

  if (isArticleLike) {
    const authorOk = !!authorMeta || hasAuthorLd || !!bylineMatch;
    out.push(issue({
      ruleId: "geo.author-attribution",
      category: "geo",
      severity: authorOk ? "passed" : "info",
      confidence: authorOk ? "confirmed" : "check",
      title: authorOk ? "页面有可识别的作者或发布者信息" : "页面未标明作者或发布方",
      evidence: [
        authorOk
          ? `作者相关信号：${[
              authorMeta ? `<meta name="author" content="${textSample(authorMeta.content, 60)}">` : null,
              hasAuthorLd ? "JSON-LD 中含 Person" : null,
              bylineMatch ? `正文片段「${textSample(bylineMatch[0], 60)}」` : null
            ].filter(Boolean).join("；")}`
          : "未检测到 meta author、Person 结构化数据，正文前 3000 字符中也未出现署名表述。",
        `页面类型判断：${[hasJsonLdType(doc, "Article") ? "含 Article 标记" : null, headings.length >= 3 ? `${headings.length} 个标题` : null, doc.textLength > 1500 ? `${doc.textLength} 字符长文` : null].filter(Boolean).join("、") || "以正文长度与结构推断"}`
      ].join("\n"),
      impact: "明确的作者或发布方是内容可信度的基础信号，也影响生成式搜索是否愿意归属引用。对产品页与公司页，此处对应的是「谁在提供这项服务」。",
      fix: authorOk
        ? "建议让作者信息同时出现在可见正文与结构化数据中，并保持一致。"
        : "建议补充：在正文中标注作者或团队、为文章添加 Article.author、提供作者简介或「关于我们」入口。注意：不要编造作者资质或头衔。",
      source: SOURCES.helpfulContent,
      verify: "修改后重新采集确认作者信号出现。"
    }));

    const freshOk = !!publishedMeta || !!dateMatch;
    out.push(issue({
      ruleId: "geo.freshness",
      category: "geo",
      severity: freshOk ? "passed" : "info",
      confidence: freshOk ? "confirmed" : "check",
      title: freshOk ? "页面标注了发布或更新日期" : "页面未显示发布或更新日期",
      evidence: freshOk
        ? [
            publishedMeta ? `元信息：${publishedMeta.property || publishedMeta.name} = ${textSample(publishedMeta.content, 40)}` : null,
            dateMatch ? `可见正文中的日期片段：「${textSample(dateMatch[0], 60)}」` : null,
            hasJsonLdType(doc, "Person") || hasJsonLdType(doc, "Article") ? null : "注意：未检测到 Article 结构化数据，无法读取 datePublished。"
          ].filter(Boolean).join("\n")
        : `正文前 5000 字符中未出现日期，head 中也未找到 article:published_time / article:modified_time 等元信息。`,
      impact: "带日期的内容更容易被判断时效性。对会随时间变化的主题（价格、政策、工具对比），缺少日期会让内容在生成式搜索中失去优先级。",
      fix: freshOk
        ? "建议在修改内容时同步更新日期，并在 Article 结构化数据中维护 datePublished 与 dateModified。"
        : "建议在页面显著位置标明发布日期；内容有实质更新时标注「更新于」。为文章类型补充 Article 结构化数据的 datePublished 字段。",
      source: SOURCES.snippet,
      verify: "修改后重新采集，确认日期可见且与结构化数据一致。"
    }));
  }

  // ---- 5. 文本可获取性 ----
  const textOk = textRatio >= 0.02 && effLen >= 600;
  out.push(issue({
    ruleId: "geo.text-extractability",
    category: "geo",
    severity: textOk ? "passed" : "info",
    confidence: "confirmed",
    title: textOk ? "关键内容能以文本形式获取" : "原始 HTML 中可提取的文本偏少",
    evidence: [
      `可见文本 ${doc.textLength} 字符（按中日韩折算约 ${effLen}），原始 HTML ${page.html.length} 字符，文本占比 ${(textRatio * 100).toFixed(2)}%。`,
      `脚本共 ${doc.stats.externalScriptCount + doc.stats.scriptCount} 个；图片 ${doc.images.length} 张。`,
      doc.stats.hasNoScript ? "存在 <noscript> 元素。" : "无 <noscript> 元素。"
    ].join("\n"),
    impact: "模型必须能读到文本才能理解并引用内容。如果正文主要存在于画布、图片或需要交互才能加载的区域，生成式搜索几乎无法使用这些信息。",
    fix: textOk
      ? "无需处理。"
      : "建议把核心信息以 HTML 文本呈现；图表提供文字摘要；不要用图片替代正文；避免把关键内容藏在需要点击展开的区域之后。",
    source: SOURCES.aiFeatures,
    verify: "禁用 JavaScript 后打开页面，确认核心内容仍然可读。",
    conditions: "本工具不执行 JavaScript，该比值基于原始 HTML；若正文依赖渲染，本条会低估实际文本量。"
  }));

  // ---- 6. 摘要展示控制 ----
  const robotsContent = (doc.stats.metaRobots || []).map((r) => r.content || "").join(" ");
  const xRobots = page.headers["x-robots-tag"] || "";
  const nosnippetHit = NO_SNIPPET_DIRECTIVES.test(robotsContent) || NO_SNIPPET_DIRECTIVES.test(xRobots);
  const nosnippetInBody = /data-nosnippet/i.test(page.html || "");
  if (nosnippetHit || nosnippetInBody) {
    out.push(issue({
      ruleId: "geo.snippet-control",
      category: "geo",
      severity: "warning",
      confidence: "confirmed",
      title: "页面设置了影响摘要展示的控制指令",
      evidence: [
        nosnippetHit ? `robots 指令：${[robotsContent, xRobots].filter(Boolean).join(" | ")}` : null,
        nosnippetInBody ? `正文中发现 data-nosnippet 属性${(page.html.match(/data-nosnippet/g) || []).length} 处。` : null
      ].filter(Boolean).join("\n"),
      impact: "nosnippet、max-snippet:0 与 data-nosnippet 会阻止搜索引擎在结果中展示页面片段，同样会限制生成式搜索引用你的原文。如果这是有意的（例如付费内容或敏感信息），保持即可；如果不是，需要移除以恢复可引用性。",
      fix: "确认这些指令是否符合发布意图。若希望内容可被摘要与引用，移除 nosnippet / max-snippet:0 / data-nosnippet。",
      source: SOURCES.robotsMeta,
      verify: "修改后重新采集 robots 元信息与响应头，确认指令已移除。"
    }));
  }

  // ---- 7. 出站引用 ----
  const citations = (doc.links || []).filter((l) => {
    if (!l.href) return false;
    try {
      const u = new URL(l.href, page.finalUrl);
      return u.hostname.replace(/^www\./, "") !== new URL(page.finalUrl).hostname.replace(/^www\./, "");
    } catch { return false; }
  });
  if (effLen >= 800) {
    out.push(issue({
      ruleId: "geo.outbound-citations",
      category: "geo",
      severity: citations.length >= 2 ? "passed" : "info",
      confidence: "confirmed",
      title: citations.length >= 2 ? `正文引用了 ${citations.length} 个站外来源` : "正文未引用站外来源",
      evidence: citations.length
        ? `站外链接：\n${citations.slice(0, 6).map((l, i) => `${i + 1}. ${textSample(l.text || "(无锚文本)", 40)} → ${textSample(l.href, 90)}`).join("\n")}`
        : `本页 ${doc.links.length} 个链接全部指向站内，或没有链接。`,
      impact: "引用可核查的外部来源，有助于说明结论的依据。生成式搜索在整合多方信息时，对能够追溯到来源的表述更愿意采用。这不是硬性要求——纯经验分享型内容未必需要引用。",
      fix: citations.length >= 2
        ? "无需处理。建议保留来源的原始链接与访问日期。"
        : "如果内容中包含事实性论断、行业数据或对比结论，建议补上对应来源链接；若内容本身是原创经验或产品说明，可以不引用。",
      source: SOURCES.helpfulContent,
      verify: "修改后重新采集确认站外引用数量。"
    }));
  }

  // ---- 8. llms.txt —— 明确说明不是要求 ----
  const llms = ctx.site && ctx.site.llmsTxt;
  if (llms && llms.exists) {
    out.push(issue({
      ruleId: "geo.llms-txt-present",
      category: "geo",
      severity: "info",
      confidence: "confirmed",
      title: "站点提供了 /llms.txt",
      evidence: `${llms.url} 返回 200，共 ${llms.bytes} 字节。`,
      impact: "llms.txt 是社区提出的约定，Google 明确说明其 AI 搜索功能沿用既有 SEO 基础要求，不需要专门的 AI 文件。因此它既不是必需项，也不是排名因素。存在与否都不会影响 Google 的处理方式。",
      fix: "如果维护它有实际用途（例如供其他 AI 工具读取），可以保留；如果只是因为听说「GEO 需要」而添加，它不会带来预期效果，可以把精力放在内容本身。",
      source: SOURCES.aiFeatures,
      verify: "无需为 SEO / GEO 目的复检。",
      conditions: "本条为信息说明，不构成建议或问题。"
    }));
  } else if (llms && !llms.exists) {
    out.push(issue({
      ruleId: "geo.llms-txt-absent-ok",
      category: "geo",
      severity: "passed",
      confidence: "confirmed",
      title: "站点未提供 /llms.txt（这不是问题）",
      evidence: `${llms.url} 未返回 200。`,
      impact: "Google 明确说明其 AI 搜索功能不需要额外的 AI 文件或专用标记。缺少 llms.txt 不会影响收录、排名或在 AI 功能中的表现。本工具把它列为「已验证通过」，是为了避免把不存在的需求当成缺陷。",
      fix: "无需处理。",
      source: SOURCES.aiFeatures,
      verify: "无需复检。",
      conditions: "本条用于纠正常见误解，与部分第三方 GEO 教程的说法相反。"
    }));
  }

  // ---- 9. 能力边界 ----
  out.push(issue({
    ruleId: "geo.visibility-unknown",
    category: "geo",
    severity: "unknown",
    confidence: "insufficient",
    title: "「是否真的被 AI 引用」本次无法验证",
    evidence: "本节全部内容属于「内容可理解性与证据质量」的诊断，依据是页面原文本身。本工具没有对 AI 搜索产品进行采样，因此不存在品牌提及率或本站引用率数据。",
    impact: "内容写得好不等于会被引用。实际可见性还取决于问题集、引擎与模型版本、语言地区、采样时间等条件，需要单独的监测流程才能得出可复现的结论。请勿把本节的「已验证通过」理解为「已被 AI 引用」。",
    fix: "如需实际可见性数据，需要：建立固定问题集；记录引擎、模型或产品版本、语言、地区与采样时间；保存回答与实际引用链接；按引擎分别计算品牌提及率与本站引用率；对失败与限流单列。这属于方案的后续阶段。",
    source: SOURCES.aiFeatures,
    verify: "建立固定问题集后按相同条件重复采样，观察样本量与波动。",
    conditions: "本条计入「未知项」，不计入问题数。"
  }));

  return out;
}
