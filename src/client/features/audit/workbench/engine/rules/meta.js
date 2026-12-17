/**
 * Canonical / 标题与描述 / 标题结构
 *
 * 方案 §6.1 的判断边界：
 * - Canonical 缺失不自动定为严重错误；声明不是 Google 的最终选择
 * - 标题与描述的长度只作展示建议，不作为错误
 * - 多个 H1 不一律判成惩罚
 */

import { issue, SOURCES, textSample, clamp, displayWidth, effectiveTextLength, identityFromList, stableHash } from "./_shared.js";

export async function checkCanonical(ctx) {
  const out = [];
  const { doc, page } = ctx;
  if (!doc || !page) return out;

  const canonicals = (doc.head.links || []).filter((l) => l.rel.split(/\s+/).includes("canonical"));
  const count = canonicals.length;

  if (count === 0) {
    out.push(issue({
      ruleId: "canonical.missing",
      category: "canonical",
      severity: "info",
      confidence: "confirmed",
      title: "页面未声明 canonical",
      evidence: `在 head 的 <link rel="canonical"> 中未找到声明。页面标题：${textSample(doc.head.title || "(无)", 80)}`,
      impact: "没有 canonical 时，Google 会自行选择一个它认为最具代表性的版本。对结构清晰、没有重复版本的站点，这通常没有问题；但如果同一内容可通过多个 URL 访问（比如带参数、大小写、http/https、正斜杠差异），就可能导致信号被分散。",
      fix: "如果该页面存在多个可访问的等价 URL，建议加上自引用 canonical，指向你希望被索引的那个地址。如果站点结构本来就唯一，可以先不做处理。",
      source: SOURCES.canonical,
      verify: "添加后重新采集，确认 canonical 值等于最终落地地址。"
    }));
  } else if (count > 1) {
    out.push(issue({
      ruleId: "canonical.multiple",
      category: "canonical",
      severity: "warning",
      confidence: "confirmed",
      title: `页面声明了 ${count} 个 canonical，Google 只会采用其中一个`,
      evidence: canonicals.map((c, i) => `${i + 1}. ${c.href}`).join("\n"),
      impact: "多个 canonical 会让声明变得不确定。Google 会自行选择其一，结果可能与预期不一致。",
      fix: "只保留一个 canonical，通常指向该页面自身的规范地址。",
      source: SOURCES.canonical,
      verify: "重新采集确认 canonical 数量为 1。",
      locator: { kind: "selector", value: `offset:${canonicals[0].start}-${canonicals[0].end}`, offset: canonicals[0].start, endOffset: canonicals[0].end, snippet: `<link rel="canonical" href="${canonicals[0].href}">` },
      identity: identityFromList("canonical", canonicals.map((c) => c.href))
    }));
  } else {
    const href = canonicals[0].href;
    let resolved = null;
    let parseError = null;
    try { resolved = new URL(href, page.finalUrl).toString(); } catch (e) { parseError = String(e.message || e); }

    if (parseError) {
      out.push(issue({
        ruleId: "canonical.invalid",
        category: "canonical",
        severity: "warning",
        confidence: "confirmed",
        title: "canonical 地址无法解析",
        evidence: `声明值：${href || "(空)"}\n解析错误：${parseError}`,
        impact: "无法解析的 canonical 会被忽略，等同于没有声明。",
        fix: "使用绝对地址（含协议与主机名）或根相对路径，并确保没有拼写错误。",
        source: SOURCES.canonical,
        verify: "重新采集确认可解析。",
        locator: { kind: "selector", value: `offset:${canonicals[0].start}-${canonicals[0].end}`, offset: canonicals[0].start, endOffset: canonicals[0].end, snippet: `<link rel="canonical" href="${href}">` },
        identity: String(href || "").trim() || "empty"
      }));
    } else if (resolved !== page.finalUrl && resolved.replace(/\/$/, "") !== page.finalUrl.replace(/\/$/, "")) {
      const sameOrigin = (() => { try { return new URL(resolved).origin === new URL(page.finalUrl).origin; } catch { return false; } })();
      out.push(issue({
        ruleId: sameOrigin ? "canonical.cross-url" : "canonical.cross-domain",
        category: "canonical",
        severity: "info",
        confidence: "confirmed",
        title: sameOrigin ? "canonical 指向了本站的另一个地址" : "canonical 指向了其他域名",
        evidence: `当前最终地址：${page.finalUrl}\ncanonical 声明：${resolved}`,
        impact: sameOrigin
          ? "这是一种合并信号的声明：你告诉搜索引擎「这一页不是要展示的版本」。如果这是有意的（例如分页、筛选参数、内容重复），做法正确；如果不是有意的，该页面可能不会被索引。"
          : "跨域 canonical 表示你希望把信号集中到另一个域名。只有在你确实拥有两个域名并且有意合并时才应使用；错误配置会让当前页面失去索引资格。",
        fix: sameOrigin
          ? "确认该声明符合预期。若要保留本页作为搜索落地页，请把 canonical 改为自引用地址。"
          : "确认目标域名归你所有且确实希望合并。若只是迁移，请同时配置 301 重定向。",
        source: SOURCES.canonical,
        verify: "检查 canonical 目标是否返回 200、是否也是自引用，并用「网址检查」类工具确认 Google 选择的是否一致。",
        conditions: "声明只是建议，Google 会根据其他信号最终决定规范化目标。",
        locator: { kind: "selector", value: `offset:${canonicals[0].start}-${canonicals[0].end}`, offset: canonicals[0].start, endOffset: canonicals[0].end, snippet: `<link rel="canonical" href="${href}">` },
        identity: resolved
      }));
    } else {
      out.push(issue({
        ruleId: "canonical.self",
        category: "canonical",
        severity: "passed",
        confidence: "confirmed",
        title: "canonical 为自引用，指向当前地址",
        evidence: `canonical：${resolved}\n最终地址：${page.finalUrl}`,
        impact: "符合预期。",
        source: SOURCES.canonical,
        verify: "无需处理。"
      }));
    }

    // canonical 目标是否可访问（由 Worker 侧代为请求，浏览器跨域无法直连）
    const target = (ctx.urlChecks && resolved ? ctx.urlChecks[resolved] : null) ||
      (resolved && resolved !== page.finalUrl ? { ok: false, error: "本次没有取得该目标的状态，需重新检查。" } : null);
    if (target) {
      if (target.ok && target.status >= 400) {
        out.push(issue({
          ruleId: "canonical.target-error",
          category: "canonical",
          severity: "warning",
          confidence: "confirmed",
          title: `canonical 目标返回 ${target.status}`,
          evidence: `canonical 指向 ${resolved}，该地址返回 HTTP ${target.status}`,
          impact: "当 canonical 指向一个错误或不可访问的地址时，Google 会忽略该声明并自行选择，页面可能被意外排除或保留重复版本。",
          fix: "把 canonical 指向一个确实返回 200 的地址。",
          source: SOURCES.canonical,
          verify: "修复后重新检测，并单独访问该 canonical 地址确认状态。"
        }));
      } else if (target.ok && target.finalUrl && target.finalUrl.replace(/\/$/, "") !== resolved.replace(/\/$/, "")) {
        out.push(issue({
          ruleId: "canonical.target-redirect",
          category: "canonical",
          severity: "info",
          confidence: "confirmed",
          title: "canonical 目标自身发生了重定向",
          evidence: `声明：${resolved}\n实际落地：${target.finalUrl}`,
          impact: "最佳实践是让 canonical 直接指向最终地址，避免多一跳。",
          fix: `把 canonical 改为 ${target.finalUrl}。`,
          source: SOURCES.canonical,
          verify: "重新检测确认声明值已更新。"
        }));
      } else if (!target.ok) {
        out.push(issue({
          ruleId: "canonical.target-unreachable",
          category: "canonical",
          severity: "unknown",
          confidence: "insufficient",
          title: "无法确认 canonical 目标是否可访问",
          evidence: `尝试请求 ${resolved} 失败：${target.error || "未知原因"}`,
          impact: "无法判断该声明是否指向一个有效地址，这一项本次未覆盖。",
          fix: "在浏览器中直接访问该 canonical 地址确认返回状态。",
          source: SOURCES.canonical,
          verify: "确认目标可访问后重新检测。",
          conditions: "这是采集侧的限制，不代表站点错误。"
        }));
      }
    }
  }

  // ---- og:url 与 canonical 不一致 ----
  const ogUrl = (doc.stats.ogTags || {})["og:url"];
  if (ogUrl && canonicals.length === 1) {
    try {
      const a = new URL(ogUrl, page.finalUrl).toString().replace(/\/$/, "");
      const b = new URL(canonicals[0].href, page.finalUrl).toString().replace(/\/$/, "");
      if (a !== b) {
        out.push(issue({
          ruleId: "canonical.og-mismatch",
          category: "canonical",
          severity: "info",
          confidence: "confirmed",
          title: "og:url 与 canonical 不一致",
          evidence: `og:url：${ogUrl}\ncanonical：${canonicals[0].href}`,
          impact: "og:url 主要影响社交平台的分享归并，与搜索索引是不同链路。不一致通常不构成 SEO 问题，但在内容迁移时容易暴露配置遗漏。",
          fix: "如果两个值本应一致，请统一；如果社交分享确实指向另一个地址，保留现状即可。",
          source: SOURCES.canonical,
          verify: "确认两处取值是否有意不同。"
        }));
      }
    } catch { /* 忽略 */ }
  }

  return out;
}

export function checkTitleDescription(ctx) {
  const out = [];
  const { doc, page } = ctx;
  if (!doc || !page) return out;

  // ---- title ----
  const rawTitle = doc.head.titleRaw;
  const title = doc.head.title;
  const titleCount = (page.html.match(/<title[\s>]/gi) || []).length;

  if (titleCount === 0 || rawTitle === null) {
    out.push(issue({
      ruleId: "meta.title-missing",
      category: "meta",
      severity: "blocking",
      confidence: "confirmed",
      title: "页面缺少 <title>",
      evidence: "在原始 HTML 的 head 中未找到 <title> 元素",
      impact: "标题是搜索结果中最显眼的可点击文本。缺失时 Google 会从页面正文中自行摘取一段文字充当标题，结果通常不如人为撰写。",
      fix: "为页面添加 <title>，包含该页面的主题词与品牌名，写法上让不同页面互不重复。",
      source: SOURCES.titleLink,
      verify: "重新采集确认 <title> 存在且内容合理。"
    }));
  } else if (!title) {
    out.push(issue({
      ruleId: "meta.title-empty",
      category: "meta",
      severity: "warning",
      confidence: "confirmed",
      title: "<title> 为空",
      evidence: `原始内容：${JSON.stringify(clamp(rawTitle, 60))}`,
      impact: "空标题等同于缺失，Google 会自行生成替代文本。",
      fix: "填入能概括页面主题的标题。",
      source: SOURCES.titleLink,
      verify: "重新采集确认。",
      locator: { kind: "selector", value: "title", snippet: `<title>${clamp(rawTitle, 80)}</title>` }
    }));
  } else {
    const len = title.length;
    const width = displayWidth(title);

    out.push(issue({
      ruleId: "meta.title-present",
      category: "meta",
      severity: "passed",
      confidence: "confirmed",
      title: `存在页面标题，共 ${len} 个字符`,
      evidence: `标题：${textSample(title, 160)}\n显示宽度估算：${width}（汉字按 2 计）`,
      impact: "标题存在，可作为搜索结果的可点击文本基础。",
      source: SOURCES.titleLink,
      verify: "无需处理。",
      conditions: "长度仅作展示建议：Google 会按像素宽度截断，没有固定的字符上限。"
    }));

    if (width > 80) {
      out.push(issue({
        ruleId: "meta.title-long",
        category: "meta",
        severity: "warning",
        confidence: "confirmed",
        title: `标题较长（${len} 个字符，显示宽度约 ${width}）`,
        evidence: `标题：${textSample(title, 200)}`,
        impact: "过长的标题在搜索结果中会被截断显示，关键信息可能落在截断点之后。这只是展示建议——Google 按像素宽度而非字符数截断，并且会自行改写标题。中文标题通常 30 字以内（显示宽度约 60）能较完整展示。",
        fix: "把最核心的主题词与价值点前移，把品牌名放后。",
        source: SOURCES.titleLink,
        verify: "修改后用「搜索结果预览」类工具确认显示效果。",
        locator: { kind: "selector", value: "title", snippet: `<title>${clamp(title, 200)}</title>` }
      }));
    }
    if (width < 20) {
      out.push(issue({
        ruleId: "meta.title-short",
        category: "meta",
        severity: "info",
        confidence: "check",
        title: `标题偏短（${len} 个字符，显示宽度约 ${width}）`,
        evidence: `标题：${textSample(title, 120)}`,
        impact: "偏短的标题可能没有覆盖该页面的主要主题词，影响相关查询下的匹配。",
        fix: "补充能说明页面内容与目标用户的词。",
        source: SOURCES.titleLink,
        verify: "修改后重新检测。"
      }));
    }

    // title 与 H1 的关系
    const h1s = (doc.headings || []).filter((h) => h.level === 1);
    if (h1s.length === 1 && h1s[0].text) {
      const norm = (s) => s.toLowerCase().replace(/[\s\-_|:：·—–,，.。()（）\[\]【】]/g, "");
      const t = norm(title);
      const h = norm(h1s[0].text);
      if (h && t && !t.includes(h) && !h.includes(t)) {
        const overlap = (() => {
          const set = new Set(t.split(""));
          let n = 0;
          for (const c of h) if (set.has(c)) n++;
          return h.length ? n / h.length : 0;
        })();
        if (overlap < 0.5) {
          out.push(issue({
            ruleId: "meta.title-h1-divergence",
            category: "meta",
            severity: "info",
            confidence: "check",
            title: "标题与 H1 的主题表述差异较大",
            evidence: `title：${textSample(title, 120)}\nH1：${textSample(h1s[0].text, 120)}`,
            impact: "两者不必完全相同，但如果表述的主题不一致，会让搜索引擎和读者难以判断该页面的核心主题，也可能出现 Google 用 H1 或其他文本改写标题的情况。",
            fix: "让 title 与 H1 围绕同一个主题展开：H1 可以更完整、更面向读者，title 可以更紧凑地包含关键词。",
            source: SOURCES.titleLink,
            verify: "修改后重新检测观察两者是否收敛。",
            locator: { kind: "selector", value: `offset:${h1s[0].start}-${h1s[0].end}`, offset: h1s[0].start, endOffset: h1s[0].end, snippet: `<h1>${clamp(h1s[0].text, 120)}</h1>` },
            identity: `h1:${stableHash(h1s[0].text || "")}`
          }));
        }
      }
    }
  }

  // ---- meta description ----
  const descMeta = (doc.head.metas || []).find((m) => m.name.toLowerCase() === "description");
  const desc = descMeta ? descMeta.content : null;

  if (!descMeta || (desc !== null && !desc.trim())) {
    out.push(issue({
      ruleId: "meta.description-missing",
      category: "meta",
      severity: "warning",
      confidence: "confirmed",
      title: "页面缺少 meta description",
      evidence: descMeta ? `<meta name="description" content="">（内容为空）` : "在 head 中未找到 <meta name=\"description\">",
      impact: "meta description 不直接参与排名，但它常常成为搜索结果的摘要文本。缺失时 Google 会从正文中摘取片段，摘取结果可能与页面想强调的信息不一致，影响点击率。",
      fix: "为每个页面撰写一句能概括内容与收益的描述，长度不必刻意卡在某个字符数，重点是把话说完整、有吸引力。",
      source: SOURCES.snippet,
      verify: "添加后重新采集确认存在且非空；搜索结果中的实际显示仍需等 Google 重新抓取。"
    }));
  } else {
    const len = desc.trim().length;
    out.push(issue({
      ruleId: "meta.description-present",
      category: "meta",
      severity: "passed",
      confidence: "confirmed",
      title: `存在 meta description，共 ${len} 个字符`,
      evidence: `描述：${textSample(desc, 220)}`,
      impact: "可用于生成搜索结果摘要，有助于控制展示文案。",
      source: SOURCES.snippet,
      verify: "无需处理。"
    }));
    if (len > 320) {
      out.push(issue({
        ruleId: "meta.description-long",
        category: "meta",
        severity: "info",
        confidence: "check",
        title: `meta description 较长（${len} 个字符）`,
        evidence: `描述：${textSample(desc, 260)}`,
        impact: "过长的描述在搜索结果中会被截断，尾部的信息不会被展示。长度属展示建议，Google 也可能自行改写摘要。",
        fix: "把最重要的信息放在前 1–2 句，删掉重复或空泛的表述。",
        source: SOURCES.snippet,
        verify: "修改后确认核心信息仍在开头。",
        locator: { kind: "selector", value: `offset:${descMeta.start}-${descMeta.end}`, offset: descMeta.start, endOffset: descMeta.end, snippet: `<meta name="description" content="${clamp(desc, 200)}">` },
        identity: "description"
      }));
    }
    if (len < 40) {
      out.push(issue({
        ruleId: "meta.description-short",
        category: "meta",
        severity: "info",
        confidence: "check",
        title: `meta description 偏短（${len} 个字符）`,
        evidence: `描述：${textSample(desc, 120)}`,
        impact: "过短的描述信息量不足，Google 可能改为直接从正文摘取，从而失去对展示文案的控制。",
        fix: "补充该页面对应的具体内容、适用人群或差异点。",
        source: SOURCES.snippet,
        verify: "修改后重新检测。"
      }));
    }
  }

  // ---- og 基础信息 ----
  const og = doc.stats.ogTags || {};
  const missingOg = ["og:title", "og:description", "og:image"].filter((k) => !og[k]);
  if (missingOg.length && doc.stats.hasOg) {
    out.push(issue({
      ruleId: "meta.og-incomplete",
      category: "meta",
      severity: "info",
      confidence: "confirmed",
      title: `Open Graph 标签不完整，缺少 ${missingOg.join("、")}`,
      evidence: `已存在的 og 标签：${Object.keys(og).join("、") || "无"}\n缺少：${missingOg.join("、")}`,
      impact: "og 标签影响页面被分享到社交平台时的卡片展示，不影响 Google 搜索排名。",
      fix: "补齐 og:title、og:description、og:image，图片建议使用绝对地址。",
      source: { label: "Open Graph 协议", url: "https://ogp.me/" },
      verify: "用社交平台的分享调试工具确认卡片样式。"
    }));
  } else if (!doc.stats.hasOg) {
    out.push(issue({
      ruleId: "meta.og-missing",
      category: "meta",
      severity: "info",
      confidence: "confirmed",
      title: "页面未设置 Open Graph 标签",
      evidence: "head 中未找到任何 og: 前缀的 meta 标签",
      impact: "分享到社交平台时，卡片标题、描述与图片由平台自行推断，展示效果不可控。这与搜索排名无关。",
      fix: "如需控制分享样式，添加 og:title、og:description、og:image、og:url。",
      source: { label: "Open Graph 协议", url: "https://ogp.me/" },
      verify: "重新检测确认标签已生效。"
    }));
  }

  // ---- viewport ----
  if (!doc.stats.hasViewport) {
    out.push(issue({
      ruleId: "meta.viewport-missing",
      category: "meta",
      severity: "warning",
      confidence: "confirmed",
      title: "缺少 viewport 设置",
      evidence: "在 head 中未找到 <meta name=\"viewport\">",
      impact: "Google 以移动端渲染结果为主要索引依据。缺少 viewport 会导致移动端按桌面宽度渲染并缩放显示，影响移动体验与移动可用性评估。",
      fix: `添加 <meta name="viewport" content="width=device-width, initial-scale=1">。`,
      source: SOURCES.mobileFirst,
      verify: "在移动端或浏览器的设备模拟模式下查看，确认排版按设备宽度自适应。"
    }));
  }

  // ---- charset ----
  const charsetHeader = /charset=([\w-]+)/i.exec(page.headers["content-type"] || "");
  if (!doc.stats.hasCharset && !charsetHeader) {
    out.push(issue({
      ruleId: "meta.charset-missing",
      category: "meta",
      severity: "info",
      confidence: "confirmed",
      title: "未声明字符编码",
      evidence: `HTML 中无 <meta charset>；响应头 Content-Type 为 ${page.headers["content-type"] || "(缺失)"}`,
      impact: "编码未声明时浏览器需要猜测，可能造成中文等非 ASCII 字符显示异常。",
      fix: `在 <head> 最前面添加 <meta charset="utf-8">，或确保响应头声明 charset。`,
      source: { label: "MDN：字符编码声明", url: "https://developer.mozilla.org/en-US/docs/Web/HTML/Element/meta" },
      verify: "查看页面源码确认声明位置在 head 前部。"
    }));
  }

  // ---- lang ----
  if (!doc.stats.lang) {
    out.push(issue({
      ruleId: "meta.lang-missing",
      category: "meta",
      severity: "info",
      confidence: "confirmed",
      title: "<html> 未声明 lang 属性",
      evidence: "<html> 标签上未找到 lang 属性",
      impact: "lang 帮助搜索引擎与辅助技术识别页面语言。缺失时可能影响语言定向判断，也会影响屏幕阅读器的发音。",
      fix: `添加 lang 属性，例如 <html lang="zh-CN"> 或 <html lang="en">。`,
      source: SOURCES.hreflang,
      verify: "重新采集确认 lang 存在。"
    }));
  }

  return out;
}

export function checkHeadings(ctx) {
  const out = [];
  const { doc } = ctx;
  if (!doc) return out;

  const headings = doc.headings || [];
  const h1s = headings.filter((h) => h.level === 1);

  if (!headings.length) {
    out.push(issue({
      ruleId: "heading.none",
      category: "heading",
      severity: "warning",
      confidence: "confirmed",
      title: "页面没有使用任何标题标签",
      evidence: `统计 h1–h6 数量为 0。可见正文约 ${doc.textLength} 个字符。`,
      impact: "标题标签是正文结构的骨架，帮助搜索引擎理解主题层级，也影响可访问性。完全缺失会让内容结构难以被机器识别。",
      fix: "用 h1 概括页面主题，再用 h2/h3 组织各部分小标题。",
      source: SOURCES.helpfulContent,
      verify: "重新采集确认标题标签出现。"
    }));
    return out;
  }

  if (h1s.length === 0) {
    out.push(issue({
      ruleId: "heading.h1-missing",
      category: "heading",
      severity: "warning",
      confidence: "confirmed",
      title: "页面缺少 H1",
      evidence: `检测到 ${headings.length} 个标题标签，但其中没有 h1：${headings.slice(0, 5).map((h) => `h${h.level}「${textSample(h.text, 24)}」`).join("、")}`,
      impact: "H1 通常用于表达页面主题。缺失时搜索引擎需要从其他层级或正文推断主题，主题表达会变弱。",
      fix: "把页面的主标题改为 h1。如果视觉设计上不适合使用 h1 样式，可以用 CSS 调整外观，但保留 h1 语义。",
      source: SOURCES.helpfulContent,
      verify: "重新采集确认存在且仅有一个 h1。"
    }));
  } else if (h1s.length > 1) {
    out.push(issue({
      ruleId: "heading.h1-multiple",
      category: "heading",
      severity: "warning",
      confidence: "confirmed",
      title: `页面存在 ${h1s.length} 个 H1`,
      evidence: h1s.slice(0, 8).map((h, i) => `${i + 1}. ${textSample(h.text, 90)}`).join("\n"),
      impact: "多个 H1 本身不会受到惩罚。HTML 规范允许一个页面有多个 h1，Google 也明确按文档结构处理。但如果多个 H1 出现在同一内容区块之外，说明页面主题可能不够聚焦，读者与机器都更难判断主次。",
      fix: "突出主标题，章节改用 H2/H3，装饰文案改用 p 或 span。若多个并列主题确有必要，可保留多个 H1。",
      source: SOURCES.helpfulContent,
      verify: "重新采集确认 H1 数量与预期一致。",
      conditions: "本条为结构性建议，不是惩罚性错误。",
      locator: { kind: "selector", value: `offset:${h1s[0].start}-${h1s[0].end}`, offset: h1s[0].start, endOffset: h1s[0].end, snippet: `<h1>${clamp(h1s[0].text, 120)}</h1>` },
      identity: identityFromList("h1", h1s.map((h) => h.text || ""))
    }));
  } else {
    out.push(issue({
      ruleId: "heading.h1-ok",
      category: "heading",
      severity: "passed",
      confidence: "confirmed",
      title: "存在唯一的 H1",
      evidence: `H1：${textSample(h1s[0].text, 140)}`,
      impact: "页面主题表达清晰。",
      source: SOURCES.helpfulContent,
      verify: "无需处理。"
    }));
  }

  // ---- 层级跳跃 ----
  const order = headings.map((h) => h.level);
  const jumps = [];
  for (let i = 1; i < order.length; i++) {
    if (order[i] - order[i - 1] > 1 && order[i] > order[i - 1]) {
      jumps.push({ from: order[i - 1], to: order[i], text: headings[i].text, prevText: headings[i - 1].text, start: headings[i].start, end: headings[i].end });
    }
  }
  if (jumps.length) {
    out.push(issue({
      ruleId: "heading.level-jump",
      category: "heading",
      severity: "warning",
      confidence: "confirmed",
      title: `标题层级存在 ${jumps.length} 处跳跃`,
      evidence: jumps.slice(0, 5).map((j) => `h${j.from}「${textSample(j.prevText, 30)}」 → h${j.to}「${textSample(j.text, 30)}」`).join("\n"),
      impact: "层级跳跃会让大纲结构不连续，影响依赖标题导航的辅助技术，也让内容层次的语义变弱。",
      fix: "按顺序使用层级，不要从 h2 直接跳到 h4。如果需要视觉上更小的字号，用样式控制而不是跳级。",
      source: { label: "MDN：标题元素", url: "https://developer.mozilla.org/en-US/docs/Web/HTML/Element/Heading_Elements" },
      verify: "重新采集确认层级连续。",
      locator: { kind: "selector", value: `offset:${jumps[0].start}-${jumps[0].end}`, offset: jumps[0].start, endOffset: jumps[0].end, snippet: `<h${jumps[0].to}>${clamp(jumps[0].text, 100)}</h${jumps[0].to}>` },
      identity: identityFromList("jump", jumps.map((j) => `h${j.from}>h${j.to}:${j.text || ""}`))
    }));
  }

  // ---- 正文体量 ----
  const effectiveChars = effectiveTextLength(doc);
  if (effectiveChars < 300) {
    out.push(issue({
      ruleId: "heading.thin-content",
      category: "heading",
      severity: "warning",
      confidence: "check",
      title: `从原始 HTML 中提取到的正文较少（约 ${effectiveChars} 字符）`,
      evidence: `可见文本长度 ${doc.textLength} 字符，其中中日韩字符 ${doc.cjkCount} 个；标题标签 ${headings.length} 个。`,
      impact: "正文过少通常意味着页面缺少能满足用户需求的内容，或者内容需要 JavaScript 渲染后才能出现。在确认原因之前，不应直接判定为内容质量问题。",
      fix: "先确认页面是否依赖 JavaScript 渲染（见「JavaScript 内容」一节）。若原始 HTML 中确实内容稀薄，考虑补充能直接回答用户问题的实质内容。",
      source: SOURCES.helpfulContent,
      verify: "使用浏览器查看页面正文并与原始 HTML 对比；确认差异来源后再决定是否补充内容。",
      conditions: "本工具不执行 JavaScript，此统计来自服务器返回的原始 HTML。"
    }));
  }

  return out;
}
