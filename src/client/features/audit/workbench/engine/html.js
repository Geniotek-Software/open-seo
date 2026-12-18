/**
 * 轻量 HTML 解析器
 *
 * 设计取舍：
 * - 不引入第三方 DOM 库（Worker 体积与依赖最小化）。
 * - 采用逐字符扫描的标签词法分析，而不是正则拼接，避免属性内含 ">" 或引号时解析错位。
 * - 只提取诊断需要的部分：head 元信息、标题层级、图片、链接、JSON-LD、正文文本。
 * - 每个关键元素记录 [start, end] 字符偏移，供前端在源码视图中精确定位并高亮。
 *
 * 解析不到的东西不做推断：调用方需要区分「确实缺失」与「无法解析」。
 */

const VOID_ELEMENTS = new Set([
  "area", "base", "br", "col", "embed", "hr", "img", "input",
  "link", "meta", "param", "source", "track", "wbr"
]);

// 这些标签内部的文本不参与可见正文统计
const RAW_TEXT_ELEMENTS = new Set(["script", "style", "noscript", "template", "svg", "code", "pre"]);
// <noscript> 与 <template> 单独处理，先不并入 RAW，避免误伤
const NON_VISIBLE_ELEMENTS = new Set(["script", "style", "template", "svg", "head"]);

/**
 * 扫描 HTML，返回扁平的标签 token 列表。
 * token: { type:'start'|'end'|'self'|'text'|'comment'|'doctype', tag, attrs, raw, start, end }
 */
function tokenize(html) {
  const tokens = [];
  let i = 0;
  let seq = 0; // 元素序号：用于在预览 DOM 中通过 data-sgw-seq 定位元素
  const n = html.length;

  while (i < n) {
    const lt = html.indexOf("<", i);
    if (lt === -1) {
      if (i < n) tokens.push({ type: "text", raw: html.slice(i), start: i, end: n });
      break;
    }
    if (lt > i) {
      tokens.push({ type: "text", raw: html.slice(i, lt), start: i, end: lt });
    }

    // 注释
    if (html.startsWith("<!--", lt)) {
      let end = html.indexOf("-->", lt + 4);
      end = end === -1 ? n : end + 3;
      tokens.push({ type: "comment", raw: html.slice(lt, end), start: lt, end });
      i = end;
      continue;
    }
    // DOCTYPE / CDATA / 处理指令
    if (html.startsWith("<!", lt) || html.startsWith("<?", lt)) {
      let end = html.indexOf(">", lt);
      end = end === -1 ? n : end + 1;
      tokens.push({ type: "doctype", raw: html.slice(lt, end), start: lt, end });
      i = end;
      continue;
    }

    // 结束标签
    if (html[lt + 1] === "/") {
      const gt = html.indexOf(">", lt);
      if (gt === -1) { i = lt + 1; continue; }
      const raw = html.slice(lt, gt + 1);
      const tag = raw.slice(2, -1).trim().toLowerCase().split(/\s+/)[0];
      tokens.push({ type: "end", tag, raw, start: lt, end: gt + 1 });
      i = gt + 1;
      continue;
    }

    // 开始标签：需要正确处理引号内的 ">"
    const tagNameMatch = /^<([a-zA-Z][a-zA-Z0-9:_-]*)/.exec(html.slice(lt, lt + 64));
    if (!tagNameMatch) {
      // 不是标签（例如正文里的 "<3"），当作文本
      tokens.push({ type: "text", raw: "<", start: lt, end: lt + 1 });
      i = lt + 1;
      continue;
    }
    const tag = tagNameMatch[1].toLowerCase();
    let p = lt + 1 + tagNameMatch[1].length;
    const attrs = {};
    let selfClosing = false;

    while (p < n && html[p] !== ">") {
      // 跳过空白
      while (p < n && /\s/.test(html[p])) p++;
      if (html[p] === "/" && html[p + 1] === ">") { selfClosing = true; p++; break; }
      if (html[p] === ">") break;
      if (p >= n) break;

      // 属性名
      const nameStart = p;
      while (p < n && !/[\s=/>]/.test(html[p])) p++;
      const name = html.slice(nameStart, p).toLowerCase();
      if (!name) { p++; continue; }

      while (p < n && /\s/.test(html[p])) p++;
      let value = "";
      if (html[p] === "=") {
        p++;
        while (p < n && /\s/.test(html[p])) p++;
        const q = html[p];
        if (q === '"' || q === "'") {
          const close = html.indexOf(q, p + 1);
          const stop = close === -1 ? n : close;
          value = html.slice(p + 1, stop);
          p = stop + 1;
        } else {
          const vStart = p;
          while (p < n && !/[\s>]/.test(html[p])) p++;
          value = html.slice(vStart, p);
        }
      }
      if (!(name in attrs)) attrs[name] = value;
    }

    let end = html.indexOf(">", p);
    end = end === -1 ? n : end + 1;
    const raw = html.slice(lt, end);
    const isSelf = selfClosing || VOID_ELEMENTS.has(tag);

    tokens.push({ type: isSelf ? "self" : "start", tag, attrs, raw, start: lt, end, seq: seq++ });

    // script / style 内容整体跳过（内部可能含 "<"）
    if (!isSelf && (tag === "script" || tag === "style" || tag === "textarea" || tag === "title")) {
      const closeRe = new RegExp(`</${tag}\\s*>`, "i");
      const rest = html.slice(end);
      const m = closeRe.exec(rest);
      if (m) {
        const inner = html.slice(end, end + m.index);
        tokens.push({ type: "text", raw: inner, start: end, end: end + m.index, inRaw: tag });
        tokens.push({ type: "end", tag, raw: m[0], start: end + m.index, end: end + m.index + m[0].length });
        i = end + m.index + m[0].length;
        continue;
      }
    }

    i = end;
  }

  return tokens;
}

function decodeEntities(str) {
  if (!str) return "";
  return str
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/gi, "'")
    .replace(/&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, d) => {
      const code = Number(d);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => {
      const code = parseInt(h, 16);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
    });
}

function collapse(str) {
  return decodeEntities(str || "").replace(/\s+/g, " ").trim();
}

function attr(attrs, ...names) {
  for (const name of names) {
    if (attrs && attrs[name] !== undefined && attrs[name] !== "") return attrs[name];
  }
  return "";
}

// Only honor explicit Framer hide rules in inline CSS. Unknown selectors stay visible.
function hiddenHeadingClasses(tokens, width) {
  const hidden = new Set();
  const rule = /@media\s*(\((?:min|max)-width:\s*[\d.]+px\)(?:\s*and\s*\((?:min|max)-width:\s*[\d.]+px\))?)\s*\{\s*\.(hidden-[\w-]+)\s*\{\s*display:\s*none\s*!important\s*;?\s*\}/gi;
  for (const token of tokens) {
    if (token.inRaw !== "style") continue;
    for (const [, query, name] of token.raw.matchAll(rule)) {
      const min = query.match(/min-width:\s*([\d.]+)/i)?.[1] ?? 0;
      const max = query.match(/max-width:\s*([\d.]+)/i)?.[1] ?? Infinity;
      if (width >= Number(min) && width <= Number(max)) hidden.add(name);
    }
  }
  return hidden;
}

export function parseHtml(html, options = {}) {
  const maxTextScan = options.maxTextScan || 1200000;
  const tokens = tokenize(html);
  const hidden = hiddenHeadingClasses(tokens, options.width);

  const head = {
    title: null,
    titleRaw: null,
    metas: [],
    links: [],
    base: null,
    scripts: [],
    raw: "",
    range: null
  };
  const images = [];
  const links = [];
  const headings = [];
  const jsonld = [];
  const textParts = [];
  const stats = {
    tagCount: 0,
    commentCount: 0,
    scriptCount: 0,
    inlineScriptBytes: 0,
    externalScriptCount: 0,
    blockingScriptCount: 0,
    asyncScriptCount: 0,
    deferScriptCount: 0,
    moduleScriptCount: 0,
    stylesheetCount: 0,
    inlineStyleBytes: 0,
    preconnectHosts: [],
    dnsPrefetchHosts: [],
    iframeCount: 0,
    videoCount: 0,
    listCount: 0,
    tableCount: 0,
    blockquoteCount: 0,
    timeCount: 0,
    hreflang: [],
    hasViewport: false,
    hasCharset: false,
    hasCanonical: false,
    canonicalCount: 0,
    canonicalHref: null,
    canonicalRanges: [],
    metaRobots: [],
    hasOg: false,
    ogTags: {},
    twitterTags: {},
    hasFavicon: false,
    hasManifest: false,
    hasAmpLink: false,
    hasRss: false,
    formCount: 0,
    hasNoScript: false,
    noScriptText: "",
    lang: "",
    dir: "",
    bodyRange: null,
    headRange: null,
    htmlRange: null
  };

  let inHead = false;
  let inBody = false;
  let textSkipDepth = 0;
  let anchor = null;
  let currentHeading = null;
  let textScanned = 0;

  // 元素起点索引：用于把「字符偏移」形式的定位信息映射回 data-sgw-seq，
  // 这样规则层不必关心定位细节，前端也能在预览 DOM 中精确找到元素。
  const elementIndex = [];

  // 开放元素栈：文本 token 必须知道「自己属于哪个元素」，才能在预览中
  // 把一段引用文字定位回正确的 DOM 节点。仅 start 型 token 入栈 ——
  // 自闭合元素不包含文本内容，不参与归属判断。
  const elementStack = [];

  // 引用定位反查表的原始条目。只记录真正计入正文的文本片段：
  // 门控条件必须与下方正文累积处完全一致，否则两套正文会错位，
  // 表现为「引用校验通过、却定位不到」。
  const textSpans = [];

  for (let idx = 0; idx < tokens.length; idx++) {
    const t = tokens[idx];

    if (t.type === "comment") { stats.commentCount++; continue; }
    if (t.type === "doctype") continue;

    if (t.type === "start" || t.type === "self") {
      stats.tagCount++;
      elementIndex.push({ s: t.start, e: t.end, q: t.seq });
      if (t.type === "start" && !VOID_ELEMENTS.has(t.tag)) {
        const hidesHeadings = hidden.size > 0 && (attr(t.attrs, "class") || "").split(/\s+/).some(c => hidden.has(c));
        elementStack.push({ tag: t.tag, seq: t.seq, role: attr(t.attrs, "role"), hidesHeadings });
      }
      const tag = t.tag;

      if (tag === "html") {
        stats.lang = attr(t.attrs, "lang");
        stats.dir = attr(t.attrs, "dir");
        stats.htmlRange = { start: t.start, end: t.end };
      }
      if (tag === "head") { inHead = true; head.range = { start: t.start, end: t.end }; stats.headRange = { start: t.start, end: t.end }; }
      if (tag === "body") { inBody = true; inHead = false; textSkipDepth = 0; stats.bodyRange = { start: t.start, end: t.end }; }

      if (NON_VISIBLE_ELEMENTS.has(tag) && t.type === "start") textSkipDepth++;

      // ---- head 内容 ----
      // 只有 <head> 内的第一个 <title> 才是文档标题。Shopify 等站点会在
      // 页脚支付图标的 SVG 中写 <title>Visa</title>；若不限制范围，后者会
      // 覆盖真正的页面标题，导致多页扫描的每一行都显示为 Visa。
      if (tag === "title" && inHead && head.title === null) {
        const next = tokens[idx + 1];
        const text = next && next.type === "text" ? next.raw : "";
        head.titleRaw = text;
        head.title = collapse(text);
      }
      if (tag === "meta") {
        const meta = {
          name: attr(t.attrs, "name"),
          property: attr(t.attrs, "property"),
          httpEquiv: attr(t.attrs, "http-equiv"),
          content: attr(t.attrs, "content"),
          charset: attr(t.attrs, "charset"),
          start: t.start,
          end: t.end,
          seq: t.seq
        };
        head.metas.push(meta);
        const lname = meta.name.toLowerCase();
        const lprop = meta.property.toLowerCase();
        if (meta.charset) stats.hasCharset = true;
        if (lname === "viewport") stats.hasViewport = true;
        if (lname === "robots" || lname === "googlebot") {
          stats.metaRobots.push({ name: lname, content: meta.content, start: t.start, end: t.end, seq: t.seq });
        }
        if (lprop.startsWith("og:")) {
          stats.hasOg = true;
          if (!stats.ogTags[lprop]) stats.ogTags[lprop] = meta.content;
        }
        if (lname.startsWith("twitter:")) {
          if (!stats.twitterTags[lname]) stats.twitterTags[lname] = meta.content;
        }
      }
      if (tag === "link") {
        const rel = attr(t.attrs, "rel").toLowerCase();
        const href = attr(t.attrs, "href");
        head.links.push({
          rel, href,
          hreflang: attr(t.attrs, "hreflang"),
          as: attr(t.attrs, "as"),
          type: attr(t.attrs, "type"),
          sizes: attr(t.attrs, "sizes"),
          crossorigin: attr(t.attrs, "crossorigin"),
          start: t.start,
          end: t.end,
          seq: t.seq
        });
        if (rel.split(/\s+/).includes("canonical")) {
          stats.hasCanonical = true;
          stats.canonicalCount++;
          if (!stats.canonicalHref) stats.canonicalHref = href;
          stats.canonicalRanges.push({ start: t.start, end: t.end, href, seq: t.seq });
        }
        if (rel.split(/\s+/).includes("stylesheet")) stats.stylesheetCount++;
        if (rel.split(/\s+/).includes("alternate") && attr(t.attrs, "hreflang")) {
          stats.hreflang.push({ hreflang: attr(t.attrs, "hreflang"), href });
        }
        if (rel.split(/\s+/).some((r) => r === "icon" || r === "apple-touch-icon" || r === "shortcut")) stats.hasFavicon = true;
        if (rel.includes("manifest")) stats.hasManifest = true;
        if (rel.includes("amphtml")) stats.hasAmpLink = true;
        if (rel.includes("alternate") && /rss|atom/.test(attr(t.attrs, "type"))) stats.hasRss = true;
        if (rel.includes("preconnect")) {
          try { stats.preconnectHosts.push(new URL(href).hostname); } catch { /* 忽略无效值 */ }
        }
        if (rel.includes("dns-prefetch")) {
          try { stats.dnsPrefetchHosts.push(new URL(href).hostname); } catch { /* 忽略无效值 */ }
        }
      }
      if (tag === "base") {
        head.base = attr(t.attrs, "href");
      }

      // ---- 脚本与样式 ----
      if (tag === "script") {
        const src = attr(t.attrs, "src");
        const type = attr(t.attrs, "type").toLowerCase();
        const isJsonLd = /ld\+json/i.test(type);
        const next = tokens[idx + 1];
        const inner = next && next.type === "text" && next.inRaw === "script" ? next.raw : "";

        if (isJsonLd) {
          jsonld.push({ raw: inner, start: t.start, end: (next && next.end) || t.end, seq: t.seq });
        } else if (src) {
          stats.externalScriptCount++;
          const isAsync = "async" in t.attrs;
          const isDefer = "defer" in t.attrs;
          const isModule = type === "module";
          if (isAsync) stats.asyncScriptCount++;
          if (isDefer) stats.deferScriptCount++;
          if (isModule) stats.moduleScriptCount++;
          if (!isAsync && !isDefer && !isModule) stats.blockingScriptCount++;
          head.scripts.push({ src, async: isAsync, defer: isDefer, module: isModule, start: t.start, end: t.end, seq: t.seq });
        } else {
          stats.scriptCount++;
          stats.inlineScriptBytes += inner.length;
          head.scripts.push({ src: null, bytes: inner.length, start: t.start, end: t.end, seq: t.seq });
        }
      }
      if (tag === "style") {
        const next = tokens[idx + 1];
        stats.inlineStyleBytes += next && next.type === "text" ? next.raw.length : 0;
      }

      // ---- 图片 ----
      if (tag === "img" || tag === "picture" || tag === "source") {
        if (tag === "img") {
          images.push({
            src: attr(t.attrs, "src", "data-src", "data-lazy-src"),
            alt: attr(t.attrs, "alt"),
            altPresent: "alt" in t.attrs,
            role: attr(t.attrs, "role"),
            ariaHidden: attr(t.attrs, "aria-hidden"),
            loading: attr(t.attrs, "loading"),
            width: attr(t.attrs, "width"),
            height: attr(t.attrs, "height"),
            srcset: attr(t.attrs, "srcset"),
            decoding: attr(t.attrs, "decoding"),
            hasLazyDataAttr: Object.keys(t.attrs).some((k) => /^data-(src|lazy|original)/.test(k)),
            parentIsPicture: false,
            start: t.start,
            end: t.end,
            seq: t.seq
          });
        }
      }

      // ---- 链接 ----
      if (tag === "a") {
        anchor = t.type === "start" ? [] : null;
        links.push({
          href: attr(t.attrs, "href"),
          rel: attr(t.attrs, "rel"),
          target: attr(t.attrs, "target"),
          title: attr(t.attrs, "title"),
          ariaLabel: attr(t.attrs, "aria-label"),
          text: "",
          hasImgChild: false,
          // 是否位于一级导航区域：<nav>、<header> 或 role="navigation" 内。
          // 站内多页扫描靠它圈定「核心页面」，宁可标 false 也不猜。
          inNav: elementStack.some((e) => e.tag === "nav" || e.tag === "header" || e.role === "navigation"),
          start: t.start,
          end: t.end,
          seq: t.seq
        });
      }
      if (tag === "img" && anchor) {
        links.at(-1).hasImgChild = true;
        anchor.push(attr(t.attrs, "alt") || "");
      }

      // ---- 标题 ----
      if (/^h[1-6]$/.test(tag) && !elementStack.some(e => e.hidesHeadings)) {
        currentHeading = { level: Number(tag[1]), parts: [], start: t.start, end: t.end, id: attr(t.attrs, "id"), seq: t.seq };
      }

      if (tag === "iframe") stats.iframeCount++;
      if (tag === "video") stats.videoCount++;
      if (tag === "ul" || tag === "ol") stats.listCount++;
      if (tag === "table") stats.tableCount++;
      if (tag === "blockquote") stats.blockquoteCount++;
      if (tag === "time") stats.timeCount++;
      if (tag === "form") stats.formCount++;
      if (tag === "noscript") {
        stats.hasNoScript = true;
        const next = tokens[idx + 1];
        if (next && next.type === "text") stats.noScriptText += next.raw;
      }

    } else if (t.type === "end") {
      const tag = t.tag;

      // 弹栈：向上找到同名开放元素并连同其未闭合的子元素一起出栈。
      // 不做严格配对校验 —— 真实网页普遍存在未闭合标签，容忍它比报错有用。
      // 弹栈必须在处理本 token 的其他逻辑之前，否则该元素之后的文本
      // 会被错误归属到刚结束的子元素上。
      for (let k = elementStack.length - 1; k >= 0; k--) {
        if (elementStack[k].tag === tag) { elementStack.length = k; break; }
      }

      if (NON_VISIBLE_ELEMENTS.has(tag) && textSkipDepth > 0) textSkipDepth--;
      if (tag === "head") inHead = false;
      if (tag === "body") inBody = false;
      if (tag === "a" && anchor) {
        links.at(-1).text = collapse(anchor.join(""));
        anchor = null;
      }
      if (/^h[1-6]$/.test(tag) && currentHeading) {
        headings.push({
          level: currentHeading.level,
          text: collapse(currentHeading.parts.join("")),
          id: currentHeading.id,
          start: currentHeading.start,
          end: t.end,
          seq: currentHeading.seq
        });
        currentHeading = null;
      }
    } else if (t.type === "text") {
      if (currentHeading) currentHeading.parts.push(t.raw);
      if (anchor && !textSkipDepth && !t.inRaw) anchor.push(t.raw);
      if (textSkipDepth === 0 && !t.inRaw && textScanned < maxTextScan) {
        textScanned += t.raw.length;
        textParts.push(t.raw);
        // 与上面完全相同的门控条件，逐一对应地记录归属元素。
        // 两处若有分叉，反查表就会与正文错位。
        const owner = elementStack.length ? elementStack[elementStack.length - 1] : null;
        textSpans.push({ raw: t.raw, seq: owner ? owner.seq : null, htmlStart: t.start });
      }
    }
  }

  const text = collapse(textParts.join(" "));
  const words = text ? text.split(/\s+/).filter(Boolean) : [];

  // 引用定位反查表：把「一段原文引用」映射回它所属的元素序号，
  // 使 AI 给出的原文引用能像规则问题一样在预览中高亮。
  //
  // 归一化规则必须与服务端校验完全一致 —— 两边都是「去掉全部空白后做子串匹配」。
  // 若此处另立一套规则，就会出现「校验通过、却定位不到」的矛盾状态：
  // 结论被接受了，却指不出它说的是页面哪一处。
  //
  // 实体解码必须在归一化之前：doc.text 走的是 collapse()（内部含解码），
  // 这里若不解码，含 &amp; 一类写法较多的页面会整体错位。
  const normParts = [];
  const normSpans = [];
  let normLen = 0;
  for (const sp of textSpans) {
    const n = normalizeForMatch(decodeEntities(sp.raw));
    if (!n) continue;
    normParts.push(n);
    normSpans.push({ s: normLen, e: normLen + n.length, seq: sp.seq, htmlStart: sp.htmlStart });
    normLen += n.length;
  }
  const quoteIndex = { norm: normParts.join(""), spans: normSpans };

  return {
    head,
    images,
    links,
    headings,
    jsonld,
    stats,
    elementIndex,
    quoteIndex,
    text,
    textLength: text.length,
    wordCount: words.length,
    cjkCount: (text.match(/[\u3400-\u4dbf\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g) || []).length,
    bytes: html.length
  };
}

/**
 * 计算元素在文档中的选择器路径，用于「证据定位」。
 * 解析失败时返回 null —— 调用方必须退回证据面板，不得伪造位置。
 */
export function selectorFor(html, offset) {
  if (typeof offset !== "number" || offset < 0 || offset >= html.length) return null;
  const before = html.slice(0, offset);
  const stack = [];
  const tagRe = /<(\/?)([a-zA-Z][a-zA-Z0-9:_-]*)([^>]*)>/g;
  let m;
  const ignored = new Set(["br", "hr", "img", "input", "meta", "link", "source", "track", "wbr", "col", "area", "base", "embed", "param"]);

  while ((m = tagRe.exec(before)) !== null) {
    const isEnd = m[1] === "/";
    const tag = m[2].toLowerCase();
    if (ignored.has(tag)) continue;
    if (isEnd) {
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i].tag === tag) { stack.length = i; break; }
      }
    } else {
      const selfClose = /\/\s*$/.test(m[3]);
      const idMatch = /\sid\s*=\s*["']([^"']+)["']/.exec(m[3]);
      const classMatch = /\sclass\s*=\s*["']([^"']*)["']/.exec(m[3]);
      stack.push({
        tag,
        id: idMatch ? idMatch[1] : null,
        classes: classMatch ? classMatch[1].split(/\s+/).filter(Boolean).slice(0, 3) : [],
        selfClose
      });
      if (selfClose) stack.pop();
    }
  }
  if (!stack.length) return null;

  const parts = [];
  for (const seg of stack) {
    let s = seg.tag;
    if (seg.id) { parts.push(`${s}#${seg.id}`); continue; }
    if (seg.classes.length) s += "." + seg.classes.join(".");
    parts.push(s);
  }
  return parts.slice(-6).join(" > ");
}

/** 取出 offset 附近的 HTML 片段，用于证据面板展示上下文 */
export function excerptAt(html, offset, radius = 220) {
  if (typeof offset !== "number" || offset < 0) return null;
  const start = Math.max(0, offset - radius);
  const end = Math.min(html.length, offset + radius);
  return { start, end, text: html.slice(start, end), at: offset };
}

/**
 * 文本匹配前的归一化：去掉全部空白。
 *
 * 这是引用校验与引用定位**共用**的唯一实现。服务端 (src/llm.js) 与
 * 客户端 (locateQuote) 都必须走这个函数，不得各写一份 ——
 * 一旦分叉，就会出现「服务端判定引用真实存在、客户端却定位不到」，
 * 用户看到的是结论被接受却没有位置。
 */
export function normalizeForMatch(str) {
  return String(str || "").replace(/\s+/g, "");
}

/**
 * 把一段原文引用定位回它所属的元素序号（data-sgw-seq）。
 *
 * 前提：该引用已通过服务端的逐字校验 —— 也就是说它确实出现在页面正文中。
 * 因此这里的定位不是「猜测位置」，而是「查表」：查不到就说明两端的
 * 归一化规则出现了分叉，应当返回 null 让调用方退回证据面板，
 * 绝不能凭相似度凑一个位置出来。
 *
 * 返回 { seq, htmlStart, matched }：
 *   seq 为 null 表示该文本不属于任何元素（例如游离在根元素之外），
 *   调用方应退回源码视图定位，而不是在预览里乱指。
 */
export function locateQuote(doc, quote) {
  const idx = doc && doc.quoteIndex;
  if (!idx || !idx.norm || !idx.spans || !idx.spans.length) return null;

  const q = normalizeForMatch(quote);
  // 与服务端一致的下限：过短的引用不具备定位意义，也更容易误命中
  if (q.length < 8) return null;

  const at = idx.norm.indexOf(q);
  if (at === -1) return null;

  // 二分查找覆盖匹配起点的片段
  let lo = 0;
  let hi = idx.spans.length - 1;
  let hit = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const sp = idx.spans[mid];
    if (at < sp.s) hi = mid - 1;
    else if (at >= sp.e) lo = mid + 1;
    else { hit = mid; break; }
  }
  if (hit === -1) return null;

  return { seq: idx.spans[hit].seq, htmlStart: idx.spans[hit].htmlStart, matched: q.length };
}

/**
 * 为预览 DOM 注入定位锚点。
 *
 * 做法：重新扫描一次 HTML，给每个开始标签加上 data-sgw-seq="N"，
 * 同时在 head 开头插入 <base href="原始地址">，让相对路径的 CSS 与图片正常加载。
 *
 * 这样即便页面本身禁止被 iframe 嵌入（X-Frame-Options / CSP frame-ancestors），
 * 我们仍然可以在沙箱 iframe 里渲染这份真实 HTML，并按元素精确滚动与高亮——
 * 这是本工具「证据定位」能力的实现基础。
 */
export function annotateForPreview(html, options = {}) {
  const baseHref = options.baseHref || "";
  const tokens = tokenize(html);
  const out = [];
  let baseInserted = false;

  for (const t of tokens) {
    if (t.type === "start" || t.type === "self") {
      let raw = t.raw;
      const skipAttr = t.tag === "base";
      if (!skipAttr) {
        const insert = ` data-sgw-seq="${t.seq}"`;
        if (/\/>\s*$/.test(raw)) {
          raw = raw.replace(/\/>\s*$/, `${insert}/>`);
        } else {
          const idx = raw.lastIndexOf(">");
          raw = raw.slice(0, idx) + insert + raw.slice(idx);
        }
      }
      out.push(raw);
      if (baseHref && !baseInserted && t.tag === "head") {
        out.push(`<base href="${String(baseHref).replace(/"/g, "&quot;")}">`);
        baseInserted = true;
      }
      continue;
    }
    out.push(t.raw);
  }

  let result = out.join("");
  // 没有 head 标签时兜底：在文档最前面插入 base
  if (baseHref && !baseInserted) {
    result = `<base href="${String(baseHref).replace(/"/g, "&quot;")}">` + result;
  }
  return result;
}

export { decodeEntities, collapse };
