/**
 * JavaScript 内容（渲染依赖）与性能
 *
 * 边界声明（方案 §2、§6.1 反复强调）：
 * - 本工具不执行 JavaScript，无法得到渲染后的 DOM
 * - 因此「原始 HTML 与渲染后内容的差异」只能标记为「数据不足」，不能凭猜测下结论
 * - 性能部分只记录本次采集可直接观测的事实，不冒充 Lighthouse 或 CrUX 数据
 */

import { issue, SOURCES, bytesLabel, textSample, clamp, effectiveTextLength, identityFromList } from "./_shared.js";

const SPA_ROOT_HINTS = [
  { sel: 'id="root"', name: "React（id=root）" },
  { sel: 'id="app"', name: "Vue / 通用挂载点（id=app）" },
  { sel: 'id="__next"', name: "Next.js（id=__next）" },
  { sel: 'id="__nuxt"', name: "Nuxt（id=__nuxt）" },
  { sel: 'id="___gatsby"', name: "Gatsby" },
  { sel: 'id="svelte"', name: "SvelteKit" },
  { sel: 'class="ng-version"', name: "Angular" }
];

const FRAMEWORK_MARKERS = [
  { re: /__NEXT_DATA__/, name: "Next.js（__NEXT_DATA__）", ssr: true },
  { re: /window\.__NUXT__/, name: "Nuxt（__NUXT__）", ssr: true },
  { re: /__remixContext/, name: "Remix", ssr: true },
  { re: /data-reactroot/, name: "React 服务端渲染标记", ssr: true },
  { re: /<script[^>]+type="module"/i, name: "ES Module 脚本", ssr: false },
  { re: /_nuxt\//, name: "Nuxt 运行时", ssr: false },
  { re: /\/_next\/static\//, name: "Next.js 静态资源", ssr: false },
  { re: /data-sveltekit/, name: "SvelteKit 运行时", ssr: false },
  { re: /ng-version=/, name: "Angular 运行时", ssr: false }
];

export function checkRendering(ctx) {
  const out = [];
  const { doc, page } = ctx;
  if (!doc || !page) return out;

  const html = page.html || "";
  const textLen = doc.textLength;
  // 中文按 2 计，避免中文页面的正文量被系统性低估
  const effLen = effectiveTextLength(doc);
  const htmlLen = html.length || 1;
  const textRatio = textLen / htmlLen;

  const markers = FRAMEWORK_MARKERS.filter((m) => m.re.test(html)).map((m) => m.name);
  const roots = SPA_ROOT_HINTS.filter((h) => html.includes(h.sel)).map((h) => h.name);

  // 空挂载点检测：id="app"/id="root" 容器内几乎没有内容
  const emptyRoots = [];
  for (const id of ["root", "app", "__next", "__nuxt", "___gatsby"]) {
    const re = new RegExp(`<div[^>]*id="${id}"[^>]*>([\\s\\S]{0,400}?)<\\/div>`, "i");
    const m = re.exec(html);
    if (m && m[1].replace(/<[^>]*>/g, "").trim().length < 60) {
      emptyRoots.push({ id, inner: m[1].replace(/\s+/g, " ").trim().slice(0, 120), index: m.index });
    }
  }

  const scriptCount = doc.stats.externalScriptCount + doc.stats.scriptCount;
  const strongSpaSignal =
    emptyRoots.length > 0 ||
    (scriptCount >= 3 && effLen < 600 && textRatio < 0.05) ||
    (emptyRoots.length > 0 && doc.headings.length === 0);

  if (strongSpaSignal) {
    out.push(issue({
      ruleId: "render.client-side",
      category: "render",
      severity: "warning",
      confidence: "check",
      title: "页面内容很可能依赖 JavaScript 渲染",
      evidence: [
        emptyRoots.length ? `发现内容近乎为空的挂载容器：${emptyRoots.map((r) => `<div id="${r.id}">`).join("、")}` : null,
        `从原始 HTML 提取到的可见文本约 ${textLen} 字符（按中日韩折算约 ${effLen}），占 HTML 体积的 ${(textRatio * 100).toFixed(2)}%`,
        `脚本数量：外部 ${doc.stats.externalScriptCount} 个，内联 ${doc.stats.scriptCount} 个`,
        markers.length ? `检测到框架标记：${markers.join("、")}` : null
      ].filter(Boolean).join("\n"),
      impact: "Google 能执行 JavaScript，但它会先抓取原始 HTML，渲染需要额外的处理与时间。若正文、标题、链接只存在于渲染结果中，索引可能延迟，并且部分信号（如站内链接）可能无法被完整发现。请注意：这是基于静态信号的推断，不是实测结论。",
      fix: "关键内容优先服务端渲染或预渲染（SSR / SSG），至少保证标题、H1、正文主体和主要导航链接出现在原始 HTML 中。",
      source: SOURCES.jsSeo,
      verify: "关闭浏览器 JavaScript 后打开该页面，与开启时对比；或在搜索控制台的「网址检查」中查看已渲染 HTML 与原始 HTML 的差异。",
      conditions: "本工具不执行 JavaScript，无法给出渲染后 DOM，因此本条置信度为「建议检查」，需人工确认。",
      locator: emptyRoots.length
        ? { kind: "selector", value: `offset:${emptyRoots[0].index}-${emptyRoots[0].index + 200}`, offset: emptyRoots[0].index, endOffset: emptyRoots[0].index + 200, snippet: clamp(html.slice(emptyRoots[0].index, emptyRoots[0].index + 250), 240) }
        : null,
      identity: identityFromList("spa-root", emptyRoots.map((r) => r.id || ""))
    }));

    if (!doc.stats.hasNoScript) {
      out.push(issue({
        ruleId: "render.noscript-missing",
        category: "render",
        severity: "info",
        confidence: "confirmed",
        title: "依赖 JavaScript 渲染但未提供 <noscript> 说明",
        evidence: "原始 HTML 中未找到 <noscript> 元素。",
        impact: "当脚本被阻止或执行失败时，用户与部分爬虫会看到空白页面且得不到任何说明。",
        fix: "添加 <noscript> 提供最基本的说明或关键信息。",
        source: SOURCES.jsSeo,
        verify: "禁用 JavaScript 后打开页面，确认能看到可读内容。"
      }));
    }
  } else if (effLen >= 600 && roots.length && markers.length) {
    out.push(issue({
      ruleId: "render.hybrid-ok",
      category: "render",
      severity: "passed",
      confidence: "confirmed",
      title: "使用前端框架，但原始 HTML 中已包含实质内容",
      evidence: [
        `可见文本约 ${textLen} 字符（按中日韩折算约 ${effLen}），占 HTML 体积的 ${(textRatio * 100).toFixed(2)}%`,
        `框架标记：${markers.join("、")}`,
        `标题标签 ${doc.headings.length} 个，链接 ${doc.links.length} 个`,
        doc.headings.length ? `H1：${textSample((doc.headings.find((h) => h.level === 1) || {}).text || "(无)", 100)}` : null
      ].filter(Boolean).join("\n"),
      impact: "页面在服务端已经输出了可读内容，属于对搜索引擎友好的渲染方式。",
      source: SOURCES.jsSeo,
      verify: "无需处理。",
      conditions: "本工具不执行 JavaScript，本条仅说明原始 HTML 已有内容，不代表渲染后完全一致。"
    }));
  }

  // 渲染后的实际差异 —— 本工具无法测量，如实标注
  out.push(issue({
    ruleId: "render.rendered-diff-unknown",
    category: "render",
    severity: "unknown",
    confidence: "insufficient",
    title: "「原始响应与渲染后正文的差异」本次无法测量",
    evidence: [
      "本工具运行在 Cloudflare Workers 上，不包含浏览器内核，无法执行页面 JavaScript。",
      `本次已采集到的替代事实：原始 HTML ${bytesLabel(page.bytes)}，其中可见文本约 ${textLen} 字符，脚本 ${scriptCount} 个。`
    ].join("\n"),
    impact: "缺少渲染后的 DOM，就无法确认「Google 能看到的内容是否比原始 HTML 更多」，也无法确认懒加载图片、动态插入的 canonical 或 robots 标签。这是本次检测未覆盖的范围，不应视为通过。",
    fix: "如需确切的渲染差异，请使用以下任一方式：Google 搜索控制台的「网址检查 → 已抓取的页面」，或本地 Chrome 无痕窗口禁用 JavaScript 后对比，或配置本工具的可选渲染服务（见文档中的 RENDER_PROXY_URL）。",
    source: SOURCES.jsSeo,
    verify: "在使用上述任一方式取得渲染后 HTML 后，与本工具的原始 HTML 结论对照。",
    conditions: "本条是能力边界声明，计入「未知项」，不计入问题数。"
  }));

  return out;
}

export function checkPerformance(ctx) {
  const out = [];
  const { doc, page } = ctx;
  if (!doc || !page) return out;

  const htmlBytes = page.bytes || page.html.length;
  const ttfbMs = page.timings ? page.timings.requestMs : null;

  // ---- 可观测的采集事实 ----
  const facts = [
    `首字节（到响应头）：${ttfbMs != null ? ttfbMs + " ms" : "未记录"}`,
    `HTML 体积：${bytesLabel(htmlBytes)}${page.truncated ? "（已按上限截断）" : ""}`,
    `外链脚本：${doc.stats.externalScriptCount} 个（其中阻塞解析 ${doc.stats.blockingScriptCount} 个，async ${doc.stats.asyncScriptCount} 个，defer ${doc.stats.deferScriptCount} 个）`,
    `外链样式表：${doc.stats.stylesheetCount} 个`,
    `内联脚本：${doc.stats.scriptCount} 个，共 ${bytesLabel(doc.stats.inlineScriptBytes)}`,
    `内联样式：${bytesLabel(doc.stats.inlineStyleBytes)}`,
    `图片：${doc.images.length} 张`,
    `压缩：${page.headers["content-encoding"] || "响应头未声明 content-encoding"}`
  ].join("\n");

  out.push(issue({
    ruleId: "perf.measured-facts",
    category: "perf",
    severity: "info",
    confidence: "confirmed",
    title: "本次采集可直接观测到的加载相关事实",
    evidence: facts,
    impact: "这些是服务器返回与响应头层面的客观数据，可作为优化线索，但不能代表真实用户体验。",
    source: SOURCES.psi,
    verify: "优化后重新采集，对比首字节时间与 HTML 体积。",
    conditions: "首字节时间包含本工具所在网络到站点的往返，与用户所在地的体验无关。"
  }));

  // ---- 阻塞脚本 ----
  if (doc.stats.blockingScriptCount >= 4) {
    out.push(issue({
      ruleId: "perf.blocking-scripts",
      category: "perf",
      severity: "info",
      confidence: "check",
      title: `${doc.stats.blockingScriptCount} 个脚本同步阻塞 HTML 解析`,
      evidence: [
        `head 中未使用 async / defer / type="module" 的外链脚本共 ${doc.stats.blockingScriptCount} 个：`,
        ...(doc.head.scripts || []).filter((s) => s.src && !s.async && !s.defer && !s.module).slice(0, 6).map((s, i) => `${i + 1}. ${textSample(s.src, 120)}`)
      ].join("\n"),
      impact: "同步脚本必须在下载并执行完成后才能继续解析页面，直接推迟首次渲染。具体影响程度需要实测，不能仅凭数量断言。",
      fix: "为非关键脚本加 defer 或 async；能延迟到交互后的脚本改为动态注入。注意：影响首屏渲染的脚本不宜改为 async。",
      source: SOURCES.coreWebVitals,
      verify: "用浏览器性能面板测量优化前后的首次内容绘制时间。",
      locator: (doc.head.scripts || []).filter((s) => s.src && !s.async && !s.defer && !s.module)[0]
        ? { kind: "selector", value: `offset:${(doc.head.scripts.filter((s) => s.src && !s.async && !s.defer && !s.module)[0]).start}-${(doc.head.scripts.filter((s) => s.src && !s.async && !s.defer && !s.module)[0]).end}`, snippet: `<script src="${textSample((doc.head.scripts.filter((s) => s.src && !s.async && !s.defer && !s.module)[0]).src, 120)}">` }
        : null,
      identity: identityFromList("blocking-script", (doc.head.scripts || []).filter((s) => s.src && !s.async && !s.defer && !s.module).map((s) => s.src || ""))
    }));
  }

  // ---- HTML 体积 ----
  if (htmlBytes > 500000) {
    out.push(issue({
      ruleId: "perf.large-html",
      category: "perf",
      severity: "info",
      confidence: "confirmed",
      title: `HTML 文档体积偏大（${bytesLabel(htmlBytes)}）`,
      evidence: `本次下载的 HTML 共 ${bytesLabel(htmlBytes)}；其中 JSON-LD ${bytesLabel((doc.jsonld || []).reduce((s, b) => s + (b.raw || "").length, 0))}，内联脚本 ${bytesLabel(doc.stats.inlineScriptBytes)}，内联样式 ${bytesLabel(doc.stats.inlineStyleBytes)}。`,
      impact: "过大的 HTML 会推迟内容可用时间，在移动网络下尤其明显。常见成因是把数据、样式或脚本内联进了文档。",
      fix: "把可外链的资源抽离并启用压缩；列表页考虑分页或懒加载；确认服务端已开启 gzip/brotli。",
      source: SOURCES.psi,
      verify: "优化后对比 HTML 体积与首屏时间。",
      conditions: page.truncated ? "注意：本次响应已按工具上限截断，实际体积可能更大。" : "统计口径为本次实际下载的字节数（已解压）。"
    }));
  }

  // ---- 缓存策略 ----
  const cc = page.headers["cache-control"] || "";
  const etag = page.headers["etag"] || "";
  const lastMod = page.headers["last-modified"] || "";
  if (!cc && !etag && !lastMod) {
    out.push(issue({
      ruleId: "perf.no-cache-headers",
      category: "perf",
      severity: "info",
      confidence: "confirmed",
      title: "HTML 响应未声明缓存相关响应头",
      evidence: `Cache-Control：${cc || "(缺失)"}\nETag：${etag || "(缺失)"}\nLast-Modified：${lastMod || "(缺失)"}`,
      impact: "缺少缓存验证机制时，重复访问需要完整重新下载。对搜索引擎抓取频率也有轻微影响。",
      fix: "为 HTML 配置合适的 Cache-Control，并提供 ETag 或 Last-Modified 以支持条件请求。",
      source: SOURCES.psi,
      verify: "重新采集确认响应头出现。"
    }));
  }

  // ---- 第三方域与 preconnect ----
  const thirdPartyHosts = new Set();
  const pageHost = (() => { try { return new URL(page.finalUrl).hostname.replace(/^www\./, ""); } catch { return ""; } })();
  for (const s of doc.head.scripts || []) {
    if (!s.src) continue;
    try {
      const h = new URL(s.src, page.finalUrl).hostname.replace(/^www\./, "");
      if (h !== pageHost) thirdPartyHosts.add(h);
    } catch { /* 忽略 */ }
  }
  for (const l of doc.head.links || []) {
    if (!l.rel.includes("stylesheet") || !l.href) continue;
    try {
      const h = new URL(l.href, page.finalUrl).hostname.replace(/^www\./, "");
      if (h !== pageHost) thirdPartyHosts.add(h);
    } catch { /* 忽略 */ }
  }
  const preconnected = new Set((doc.stats.preconnectHosts || []).concat(doc.stats.dnsPrefetchHosts || []));
  const noPreconnect = [...thirdPartyHosts].filter((h) => !preconnected.has(h));
  if (thirdPartyHosts.size >= 2) {
    out.push(issue({
      ruleId: "perf.third-party",
      category: "perf",
      severity: noPreconnect.length >= 2 ? "info" : "passed",
      confidence: "confirmed",
      title: noPreconnect.length >= 2
        ? `${noPreconnect.length} 个第三方资源域名未预连接`
        : "第三方资源域已做预连接处理",
      evidence: `涉及第三方域共 ${thirdPartyHosts.size} 个：${[...thirdPartyHosts].join("、")}\n已声明 preconnect / dns-prefetch：${[...preconnected].join("、") || "(无)"}${noPreconnect.length ? `\n未预连接：${noPreconnect.join("、")}` : ""}`,
      impact: "每个新的资源域都需要 DNS 解析、TCP 握手与 TLS 协商。预连接可以提前完成这些步骤，缩短关键资源的加载时间。",
      fix: noPreconnect.length ? `为 ${noPreconnect.slice(0, 4).join("、")} 添加 <link rel="preconnect" href="https://域名" crossorigin>。` : "无需处理。",
      source: SOURCES.coreWebVitals,
      verify: "用浏览器性能面板对比优化前后的连接耗时。",
      conditions: "仅统计 head 中的外链脚本与样式表所引入的域名。"
    }));
  }

  // ---- 明确的数据缺口 ----
  out.push(issue({
    ruleId: "perf.field-data-unknown",
    category: "perf",
    severity: "unknown",
    confidence: "insufficient",
    title: "缺少真实用户性能数据（CrUX）与实验室评分",
    evidence: "本次采集未连接 PageSpeed Insights 或 CrUX 接口，因此没有 LCP、INP、CLS 的实测值。",
    impact: "页面检测无法评估真实用户的加载体验。把本次的服务器响应时间当作 Core Web Vitals 会得出错误结论——两者口径不同。此外，CrUX 数据采用过去 28 天的汇总窗口，且可能因样本不足而缺失。",
    fix: "如需真实用户数据，请在 PageSpeed Insights 中查询同一条 URL，并明确区分「实验室数据」与「真实用户数据」两块，同时记录设备类型与时间窗口。",
    source: SOURCES.psi,
    verify: "在 PageSpeed Insights 中查询同一 URL，对照本工具记录的 HTML 体积与响应时间。",
    conditions: "本条计入「未知项」，不计入问题数。SPI 接口接入属于方案中的后续阶段。"
  }));

  return out;
}
