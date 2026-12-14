/**
 * 图片与链接
 *
 * 方案 §6.1 的输出原则：
 * - 区分装饰图、信息图、按钮和实际可抓取链接
 * - 装饰图空 alt 是正常做法，不无条件判错
 */

import { issue, SOURCES, textSample, clamp, identityFromList, normResourceUrl } from "./_shared.js";

export function checkImages(ctx) {
  const out = [];
  const { doc, page } = ctx;
  if (!doc || !page) return out;

  const images = doc.images || [];
  if (!images.length) {
    out.push(issue({
      ruleId: "media.no-images",
      category: "media",
      severity: "info",
      confidence: "confirmed",
      title: "此页面未使用 <img> 图片",
      evidence: `HTML 中 <img> 元素数量为 0；<picture> / <source> 也未检测到图片资源。`,
      impact: "如果页面确实不含图片，无需处理。原始 HTML 未出现 img 不代表渲染后没有图片；需进一步检查 CSS 背景或 JavaScript 插入的图片，不能据此断言图片搜索是否收录。",
      fix: "如需图片搜索流量，使用 <img> 并提供替代文本，而不是用 CSS 背景图承载内容型图片。",
      source: SOURCES.images,
      verify: "在源代码中搜索 img 标签确认。",
      conditions: "CSS 背景图与 JavaScript 插入的图片无法在原始 HTML 中识别。"
    }));
    return out;
  }

  // 判定「装饰图」的常见信号
  const isDecorative = (img) =>
    (img.altPresent && img.alt === "") ||
    (img.role && img.role.toLowerCase() === "presentation") ||
    img.ariaHidden === "true";

  // 缺少 alt 属性——但要排除已显式声明为装饰图的图片。
  // 把 <img role="presentation"> 当成「漏写 alt 的图片」是常见的误报。
  const missing = images.filter((img) => !img.altPresent && !isDecorative(img));
  const emptyAlt = images.filter((img) => img.altPresent && img.alt === "");
  const decorative = images.filter(isDecorative);

  if (missing.length) {
    out.push(issue({
      ruleId: "media.alt-missing",
      category: "media",
      severity: "warning",
      confidence: "confirmed",
      title: `${missing.length} 张图片完全没有 alt 属性`,
      evidence: missing.slice(0, 6).map((img, i) => `${i + 1}. src="${textSample(img.src || "(无 src)", 120)}"\n   该 <img> 上不含 alt 属性（与 alt="" 不同）`).join("\n"),
      impact: "缺少 alt 属性会让搜索引擎无法判断图片内容，图片搜索流量受损；同时屏幕阅读器会朗读文件名，影响可访问性。注意区分：完全没有 alt 属性是问题，alt=\"\" 是声明「这是装饰图」，属于正常做法。",
      fix: "为承载信息的图片补充简洁的替代文本，描述图片传达的内容而不是堆关键词；纯装饰图写 alt=\"\"。",
      source: SOURCES.images,
      verify: "重新采集确认这些图片已带 alt 属性。",
      locator: missing[0]
        ? { kind: "selector", value: `offset:${missing[0].start}-${missing[0].end}`, offset: missing[0].start, endOffset: missing[0].end, snippet: clamp(page.html.slice(missing[0].start, missing[0].end), 240) }
        : null,
      identity: "alt-missing",
      meta: { members: missing.map((img) => normResourceUrl(img.src, page.finalUrl)) }
    }));
  } else {
    const withAlt = images.filter((img) => img.altPresent && img.alt !== "");
    const roleDecorative = images.filter((img) => !img.altPresent && isDecorative(img));
    out.push(issue({
      ruleId: "media.alt-present",
      category: "media",
      severity: "passed",
      confidence: "confirmed",
      title: `全部 ${images.length} 张图片的替代文本处理得当`,
      evidence: [
        `带描述文本的图片：${withAlt.length} 张`,
        `声明为 alt="" 的装饰图：${emptyAlt.length} 张`,
        roleDecorative.length ? `以 role="presentation" 或 aria-hidden 标记的装饰图：${roleDecorative.length} 张（未写 alt=""，但仍属明确声明，因此不计为问题）` : null
      ].filter(Boolean).join("\n"),
      impact: "图片要么提供替代文本，要么被显式声明为装饰图。",
      source: SOURCES.images,
      verify: "无需处理。",
      conditions: "本项只检查属性是否存在，不判断 alt 文本的语义质量。"
    }));
  }

  if (decorative.length) {
    out.push(issue({
      ruleId: "media.alt-decorative-ok",
      category: "media",
      severity: "passed",
      confidence: "confirmed",
      title: `${decorative.length} 张图片被正确标记为装饰图`,
      evidence: decorative.slice(0, 4).map((i) => `alt=""${i.role ? ` role="${i.role}"` : ""}${i.ariaHidden === "true" ? ' aria-hidden="true"' : ""}`).join("；"),
      impact: "这是推荐做法：包装图标、分隔线、纯装饰背景不应占用替代文本。",
      source: SOURCES.images,
      verify: "无需处理。",
      conditions: "本条明确说明空 alt 不等于错误，避免被误报为问题。"
    }));
  }

  // ---- 懒加载 ----
  const noLazy = images.filter((img) => !img.loading && !img.hasLazyDataAttr);
  const noDim = images.filter((img) => (!img.width || !img.height) && !img.srcset);
  if (images.length >= 12 && noLazy.length > images.length * 0.5) {
    out.push(issue({
      ruleId: "media.lazy-loading",
      category: "media",
      severity: "info",
      confidence: "confirmed",
      title: `${noLazy.length}/${images.length} 张图片未设置懒加载`,
      evidence: `未设置 loading="lazy" 且无 data-src 类懒加载属性的图片共 ${noLazy.length} 张。示例 src：${noLazy.slice(0, 3).map((i) => textSample(i.src, 60)).join("、")}`,
      impact: "首屏之外的图片会同时发起请求，拖慢加载。这只是性能优化线索——首屏图片本身不应懒加载，否则会拖慢最大内容绘制。",
      fix: "给首屏以下的图片加 loading=\"lazy\"，保留首屏主图立即加载。",
      source: SOURCES.coreWebVitals,
      verify: "重新检测观察未懒加载的图片数量下降。",
      conditions: "无法在此判断哪些图片位于首屏。"
    }));
  }

  if (images.length >= 8 && noDim.length > images.length * 0.4) {
    out.push(issue({
      ruleId: "media.dimension-missing",
      category: "media",
      severity: "info",
      confidence: "check",
      title: `${noDim.length}/${images.length} 张图片未声明宽高`,
      evidence: `未同时提供 width 与 height 属性且无 srcset 的图片共 ${noDim.length} 张。`,
      impact: "图片未预留尺寸时，加载完成后会推动周围内容位移，影响累积布局偏移（CLS）这一 Core Web Vitals 指标。",
      fix: "为图片声明 width/height，或在 CSS 中使用 aspect-ratio 预留空间。",
      source: SOURCES.coreWebVitals,
      verify: "用浏览器开发者工具的性能面板测量 CLS 是否改善。"
    }));
  }

  // ---- 图片格式 ----
  const raster = images.map((i) => i.src).filter((s) => s && /\.(jpe?g|png)(\?|$)/i.test(s));
  const modern = images.map((i) => i.src).filter((s) => s && /\.(webp|avif)(\?|$)/i.test(s));
  if (raster.length >= 6 && modern.length === 0 && !images.some((i) => i.srcset)) {
    out.push(issue({
      ruleId: "media.image-format",
      category: "media",
      severity: "info",
      confidence: "check",
      title: `图片以 ${raster.length} 张 JPEG/PNG 为主，未发现 WebP 或 AVIF`,
      evidence: `JPEG/PNG 共 ${raster.length} 张；WebP/AVIF 共 0 张；未使用 srcset。示例：${raster.slice(0, 3).map((s) => textSample(s, 60)).join("、")}`,
      impact: "现代格式在同等画质下体积通常明显更小，可以直接改善加载速度。",
      fix: "在构建流程中转换为 WebP/AVIF，并保留 JPEG/PNG 作为兼容回退。",
      source: SOURCES.images,
      verify: "转换后重新检测，并对比页面总体积变化。",
      conditions: "仅按文件扩展名判断，未实际请求图片测量体积。"
    }));
  }

  return out;
}

export function checkLinks(ctx) {
  const out = [];
  const { doc, page } = ctx;
  if (!doc || !page) return out;

  const links = doc.links || [];
  if (!links.length) {
    out.push(issue({
      ruleId: "media.no-links",
      category: "media",
      severity: "warning",
      confidence: "confirmed",
      title: "页面中没有任何 <a> 链接",
      evidence: `在原始 HTML 中未找到 <a> 元素。可见文本约 ${doc.textLength} 字符。`,
      impact: "链接是搜索引擎发现其他页面和理解内容关系的主要途径。完全没有链接的页面会形成孤岛；如果页面上确实有可点击的导航或跳转，说明它们由 JavaScript 生成，爬虫可能在渲染前看不到。",
      fix: "使用真实的 <a href> 承载导航与跳转，而不是给 div 绑定 click 事件。",
      source: SOURCES.crawlableLinks,
      verify: "查看源代码确认是否存在 a 标签。"
    }));
    return out;
  }

  // ---- 非可抓取链接 ----
  const badHref = links.filter((l) => {
    const h = (l.href || "").trim();
    return !h || h === "#" || /^javascript:/i.test(h);
  });
  const onclickOnly = links.filter((l) => !l.href && links.length > 0);

  if (badHref.length) {
    const ratio = badHref.length / links.length;
    out.push(issue({
      ruleId: "media.non-crawlable-links",
      category: "media",
      severity: ratio > 0.4 ? "warning" : "info",
      confidence: "confirmed",
      title: `${badHref.length} 个链接没有可抓取的目标地址`,
      evidence: badHref.slice(0, 6).map((l, i) => `${i + 1}. <a href="${textSample(l.href || "(空)", 40)}">${textSample(l.text || "(无文本)", 40)}</a>`).join("\n"),
      impact: "搜索引擎只能跟随 href 中真实的 URL。空 href、\"#\" 或 javascript: 伪协议无法被跟随，即使点击后确实会跳转，爬虫也看不到这条链接关系。",
      fix: "把导航与内容跳转改为带真实 URL 的 <a href>。若必须用脚本控制，至少保证链接在 href 中有可用地址。",
      source: SOURCES.crawlableLinks,
      verify: "重新采集确认这些链接有了真实地址。",
      locator: badHref[0]
        ? { kind: "selector", value: `offset:${badHref[0].start}-${badHref[0].end}`, offset: badHref[0].start, endOffset: badHref[0].end, snippet: clamp(page.html.slice(badHref[0].start, badHref[0].end), 240) }
        : null,
      identity: identityFromList("non-crawlable", badHref.map((l) => normResourceUrl(l.href, page.finalUrl)))
    }));
  } else {
    out.push(issue({
      ruleId: "media.links-crawlable",
      category: "media",
      severity: "passed",
      confidence: "confirmed",
      title: `全部 ${links.length} 个链接都带真实 href`,
      evidence: `未发现空 href、\"#\" 或 javascript: 伪协议链接。`,
      impact: "链接可被正常跟随。",
      source: SOURCES.crawlableLinks,
      verify: "无需处理。"
    }));
  }
  void onclickOnly;

  // ---- 空锚文本 ----
  const emptyAnchor = links.filter((l) => l.href && !/^(#|javascript:)/i.test(l.href) && ![l.text, l.title, l.ariaLabel].some(s => s?.trim()));
  if (emptyAnchor.length) {
    const ratio = emptyAnchor.length / links.length;
    out.push(issue({
      ruleId: "media.empty-anchor-text",
      category: "media",
      severity: ratio > 0.3 ? "warning" : "info",
      confidence: "confirmed",
      title: `${emptyAnchor.length} 个链接缺少可读锚文本`,
      evidence: emptyAnchor.slice(0, 6).map((l, i) => `${i + 1}. ${textSample(l.href, 90)} → 链接内没有文字、图片替代文本、title 或 aria-label`).join("\n"),
      impact: "锚文本是搜索引擎判断目标页面主题的重要线索。空锚文本的链接无法传递主题信息，也让依赖屏幕阅读器的用户无法理解链接去向。",
      fix: "为链接添加描述性文字。如果链接内容是图标，使用 <img alt>、aria-label 或视觉隐藏文本说明去向。",
      source: SOURCES.crawlableLinks,
      verify: "重新采集确认空锚文本数量下降。",
      locator: emptyAnchor[0]
        ? { kind: "selector", value: `offset:${emptyAnchor[0].start}-${emptyAnchor[0].end}`, offset: emptyAnchor[0].start, endOffset: emptyAnchor[0].end, snippet: clamp(page.html.slice(emptyAnchor[0].start, emptyAnchor[0].end), 240) }
        : null,
      identity: identityFromList("empty-anchor", emptyAnchor.map((l) => normResourceUrl(l.href, page.finalUrl)))
    }));
  }

  // ---- 外链的新窗口与 rel ----
  const extBlank = links.filter((l) => {
    if (!l.href) return false;
    try {
      const u = new URL(l.href, page.finalUrl);
      const same = u.hostname.replace(/^www\./, "") === new URL(page.finalUrl).hostname.replace(/^www\./, "");
      return !same && l.target === "_blank";
    } catch { return false; }
  });
  const extBlankNoRel = extBlank.filter((l) => !l.rel || !/noreferrer|noopener/.test(l.rel));
  if (extBlankNoRel.length) {
    out.push(issue({
      ruleId: "media.external-blank-no-rel",
      category: "media",
      severity: "info",
      confidence: "confirmed",
      title: `${extBlankNoRel.length} 个站外链接在新窗口打开但未声明 rel="noopener"`,
      evidence: extBlankNoRel.slice(0, 5).map((l, i) => `${i + 1}. href="${textSample(l.href, 90)}" target="_blank" rel="${l.rel || "(无)"}"`).join("\n"),
      impact: "新版浏览器已默认处理 opener 隔离，因此这条主要是兼容性与规范性问题，与 SEO 无关。",
      fix: "为 target=\"_blank\" 的站外链接加上 rel=\"noopener noreferrer\"。",
      source: SOURCES.crawlableLinks,
      verify: "重新采集确认 rel 属性已添加。"
    }));
  }

  return out;
}
