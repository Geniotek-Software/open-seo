/**
 * 访问与重定向 / 索引控制 / 站内结构（robots、sitemap）
 *
 * 方案 §6.1 的输出原则在这里落地：
 * - 区分「站点返回」与「采集器失败」
 * - 先解释行为，再判断问题；noindex 等设置只在「与发布意图冲突」时才算问题
 * - robots.txt 阻止抓取 ≠ 保证不被索引，两者组合必须一起判断
 */

import { issue, SOURCES, bytesLabel, textSample, identityFromList, normResourceUrl } from "./_shared.js";
import { matchRobots } from "../robots.js";

export function checkCrawl(ctx) {
  const out = [];
  const { page, inputUrl } = ctx;

  if (!page) {
    out.push(issue({
      ruleId: "crawl.fetch-failed",
      category: "crawl",
      severity: "unknown",
      confidence: "insufficient",
      title: "本次未能完成页面采集",
      evidence: ctx.fetchError ? `采集阶段：${ctx.fetchError.stage}；原因：${ctx.fetchError.message}` : "未获得页面响应",
      impact: "采集失败时无法评估页面本身，不能据此推断站点存在 SEO 问题。",
      fix: "确认网址可公开访问、未被地区限制或反自动化拦截；若是登录后页面，请改用可公开访问的等价页面。",
      source: SOURCES.httpErrors,
      verify: "直接在浏览器无痕窗口打开该网址，确认可正常访问后再重新检测。",
      conditions: "本条为采集器侧信息，不代表站点错误。"
    }));
    return out;
  }

  // ---- 状态码 ----
  const s = page.status;
  if (s >= 500) {
    out.push(issue({
      ruleId: "crawl.status-5xx",
      category: "crawl",
      severity: "blocking",
      confidence: "confirmed",
      title: `页面返回 ${s} 服务端错误`,
      evidence: `本次请求 ${page.finalUrl} 返回 HTTP ${s} ${page.statusText || ""}`.trim(),
      impact: "搜索引擎抓取时遇到 5xx 会认为服务器暂时不可用，该 URL 无法被正常处理，已有收录也可能被降级。",
      fix: "检查服务端日志与上游依赖，确认是否为临时故障；持续 5xx 会导致抓取频率下降。",
      source: SOURCES.httpErrors,
      verify: "修复后重新检测，确认状态码回到 200。",
      locator: { kind: "header", name: "HTTP 状态码", value: String(s) }
    }));
    return out;
  }
  if (s === 404 || s === 410) {
    out.push(issue({
      ruleId: "crawl.status-404",
      category: "crawl",
      severity: s === 410 ? "warning" : "blocking",
      confidence: "confirmed",
      title: `页面返回 ${s}${s === 410 ? "（内容已永久移除）" : "（页面不存在）"}`,
      evidence: `本次请求 ${page.finalUrl} 返回 HTTP ${s}`,
      impact: "该 URL 无法作为搜索结果落地页；若页面上其他链接指向它，会浪费抓取预算并影响用户体验。",
      fix: s === 404
        ? "如果内容确实已迁移，请设置 301 指向新地址；如果内容不再存在，保持 404 并清理指向它的内部链接。"
        : "410 表示永久移除，适用于确定不再提供的内容；确认是否为有意设置。",
      source: SOURCES.httpErrors,
      verify: "重新检测确认状态码，并检查站内是否还有指向该 URL 的链接。",
      locator: { kind: "header", name: "HTTP 状态码", value: String(s) }
    }));
    return out;
  }
  if (s >= 400 && s < 500) {
    out.push(issue({
      ruleId: "crawl.status-4xx",
      category: "crawl",
      severity: "blocking",
      confidence: "confirmed",
      title: `页面返回 ${s} 客户端错误`,
      evidence: `本次请求 ${page.finalUrl} 返回 HTTP ${s}`,
      impact: "搜索引擎无法获取页面内容，该 URL 不会获得正常排名。",
      fix: "检查权限、防火墙或反自动化策略是否误拦截了正常请求。",
      source: SOURCES.httpErrors,
      verify: "重新检测确认状态码。",
      locator: { kind: "header", name: "HTTP 状态码", value: String(s) }
    }));
    return out;
  }

  out.push(issue({
    ruleId: "crawl.status-ok",
    category: "crawl",
    severity: "passed",
    confidence: "confirmed",
    title: `页面正常返回 HTTP ${s}`,
    evidence: `最终地址 ${page.finalUrl}，状态码 ${s}`,
    impact: "可正常抓取。",
    source: SOURCES.httpErrors,
    verify: "无需处理。",
    locator: { kind: "header", name: "HTTP 状态码", value: String(s) }
  }));

  // ---- 重定向链 ----
  if (page.redirects.length) {
    const chainText = page.redirects
      .map((r) => `${r.status} ${r.from} → ${r.to}`)
      .join("\n");
    const hops = page.redirects.length;
    const longChain = hops >= 2;
    out.push(issue({
      ruleId: "crawl.redirect-chain",
      category: "crawl",
      severity: longChain ? "warning" : "info",
      confidence: "confirmed",
      title: `访问经过 ${hops} 次跳转后落到最终地址`,
      evidence: `输入：${page.requestedUrl}\n${chainText}\n最终：${page.finalUrl}`,
      impact: longChain
        ? "多跳重定向会延长抓取时间、分散权重信号，也更容易在某一跳出现故障。"
        : "单跳重定向是常见且可接受的做法，例如 http 升级到 https 或 www 归一化。",
      fix: longChain
        ? "把中间跳转合并为一次直达最终地址的 301，并确保站内链接直接指向最终地址。"
        : "确认这一跳是预期的规范化行为；如需长期稳定，建议站内链接直接使用最终地址。",
      source: SOURCES.redirects,
      verify: "重新检测，确认跳转链长度与最终地址。",
      conditions: `本次采集跟随了 ${hops} 次跳转，上限为 ${ctx.maxRedirects ?? 10} 次。`
    }));

    // http → https 未升级
    if (page.requestedUrl.startsWith("http://") && page.finalUrl.startsWith("https://")) {
      out.push(issue({
        ruleId: "crawl.http-to-https",
        category: "crawl",
        severity: "info",
        confidence: "confirmed",
        title: "已从 http 升级到 https",
        evidence: `${page.requestedUrl} → ${page.finalUrl}`,
        impact: "https 是默认预期。请确认站内链接与 sitemap 直接使用 https 版本，避免每次抓取都多一跳。",
        fix: "把站内链接、sitemap 与 canonical 统一为 https 地址。",
        source: SOURCES.redirects,
        verify: "重新检测确认跳转是否仍存在。"
      }));
    }

    // www 归一化
    try {
      const from = new URL(page.requestedUrl);
      const to = new URL(page.finalUrl);
      const stripWww = (h) => h.replace(/^www\./i, "");
      if (stripWww(from.hostname) === stripWww(to.hostname) && from.hostname !== to.hostname) {
        out.push(issue({
          ruleId: "crawl.host-normalize",
          category: "crawl",
          severity: "info",
          confidence: "confirmed",
          title: `主机名已归一化（${from.hostname} → ${to.hostname}）`,
          evidence: `最终地址主机名为 ${to.hostname}`,
          impact: "这是正常的规范化行为，前提是全站一致。",
          fix: `确认全站链接、canonical 与 sitemap 统一使用 ${to.hostname}，不要混用两种写法。`,
          source: SOURCES.canonical,
          verify: "分别访问两种主机名写法，确认都落到同一个最终地址。"
        }));
      }
    } catch { /* URL 解析失败时跳过，不影响主干结果 */ }
  }

  // ---- 协议与安全的基本面 ----
  const xfo = page.headers["x-frame-options"] || "";
  const csp = page.headers["content-security-policy"] || "";
  const frameAncestors = /frame-ancestors([^;]*)/i.exec(csp);
  if (xfo || frameAncestors) {
    out.push(issue({
      ruleId: "crawl.embed-blocked",
      category: "crawl",
      severity: "info",
      confidence: "confirmed",
      title: "站点限制了被其他页面嵌入",
      evidence: [
        xfo ? `X-Frame-Options: ${xfo}` : null,
        frameAncestors ? `Content-Security-Policy: frame-ancestors${frameAncestors[1]}` : null
      ].filter(Boolean).join("\n"),
      impact: "这不是 SEO 问题，而是站点安全策略。其后果是本工具无法用可交互 iframe 展示该页面，只能降级为截图或证据视图。",
      fix: "无需为检测工具修改该策略。如需在工具内交互浏览，可在本工具中使用「打开原页面」并在新窗口操作。",
      source: { label: "MDN：X-Frame-Options", url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-Frame-Options" },
      verify: "无需复检，属于预期行为。",
      conditions: "影响的是本工具的预览方式，而不是搜索引擎的抓取。"
    }));
  }

  // ---- 链接可达性 ----
  // 已拆分为独立规则 checkLinkState（规则 id: linkstate）：
  // 它依赖第二阶段才能拿到的 urlChecks（Worker 代为探测链接），
  // 若留在 checkCrawl 里，两阶段调度下第一阶段执行时数据为空、
  // 第二阶段又不再执行 crawl，断链问题将永远无法生成（审查 P1-1）。
  return out;
}

/**
 * 链接可达性（抽样）—— 独立的第二阶段规则。
 * 由 Worker 代为请求页面抽样出的链接（浏览器跨域无法直连），
 * ctx.urlChecks 就绪后才能执行。
 */
export function checkLinkState(ctx) {
  const out = [];
  const { doc, page } = ctx;
  if (!doc || !page || !page.finalUrl) return out;
  // An explicit empty sample means no work was required. Missing results never
  // constitute a successful check, including when only part of a batch returned.
  const expected = Array.isArray(ctx.expectedUrls) ? ctx.expectedUrls : null;
  if (!ctx.urlChecks && expected?.length !== 0) {
    return [issue({ ruleId: "site.link-check-failed", category: "media", severity: "unknown",
      confidence: "insufficient", title: "链接状态检查未完成", evidence: "未获得链接探测结果。",
      impact: "不能判断链接是否可用，也不能据此确认旧断链已修复。", fix: "重新检测，或直接打开目标链接核实。",
      source: SOURCES.crawlableLinks, verify: "获取有效 HTTP 响应后再确认。" })];
  }
  const checks = { ...(ctx.urlChecks || {}) };
  for (const url of expected || []) {
    if (!checks[url]) checks[url] = { ok: false, error: "本次未返回该链接的检查结果" };
  }
  const keys = Object.keys(checks);
  const internal = [];
  const external = [];
  let pageHost = "";
  try { pageHost = new URL(page.finalUrl).hostname.replace(/^www\./, ""); } catch { /* 忽略 */ }

  for (const [u, r] of Object.entries(checks)) {
    let host = "";
    try { host = new URL(u).hostname.replace(/^www\./, ""); } catch { continue; }
    const entry = { url: u, result: r, host };
    if (host === pageHost) internal.push(entry); else external.push(entry);
  }

  const broken = [...internal, ...external].filter((e) => e.result && e.result.ok && e.result.status >= 400);
  const unreachable = [...internal, ...external].filter((e) => !e.result || !e.result.ok || !Number.isInteger(e.result.status) || e.result.status < 200 || e.result.status >= 600);

  if (broken.length) {
    const hasInternalBroken = broken.some((b) => b.host === pageHost);
    out.push(issue({
      ruleId: "site.broken-links",
      category: "media",
      severity: hasInternalBroken ? "blocking" : "warning",
      confidence: "confirmed",
      title: `抽样的 ${keys.length} 个链接中有 ${broken.length} 个返回错误状态`,
      evidence: broken.slice(0, 8).map((b, i) => `${i + 1}. HTTP ${b.result.status} — ${b.url}${b.result.finalUrl && b.result.finalUrl !== b.url ? `（最终落到 ${b.result.finalUrl}）` : ""}`).join("\n"),
      impact: hasInternalBroken
        ? "站内链接指向错误页面，会让读者走进死路，也会浪费抓取预算；如果是指向重要页面的旧地址，还可能意味着重定向配置遗漏。"
        : "指向站外的链接已经失效，会影响内容的可核查性，但不影响本站排名。",
      fix: "逐个确认这些链接的目标：内链若已迁移请改为新地址或补 301，外链若来源已下线可更新引用或注明。",
      source: SOURCES.crawlableLinks,
      verify: "修复后重新检测，确认这些链接返回 200。",
      conditions: `本次只抽样检查了 ${keys.length} 个链接，不代表整页所有链接的状态。`,
      identity: "broken-links",
      meta: { members: broken.map((b) => normResourceUrl(b.url, page.finalUrl)) }
    }));
  }

  if (unreachable.length) {
    out.push(issue({
      ruleId: "site.link-check-failed",
      category: "media",
      severity: "unknown",
      confidence: "insufficient",
      title: `${unreachable.length} 个链接无法完成检查`,
      evidence: unreachable.slice(0, 6).map((b, i) => `${i + 1}. ${b.url} — ${b.result?.error || "未获得有效 HTTP 响应"}`).join("\n"),
      impact: "无法判断这些链接是否可用。这属于采集侧的限制（例如对方站点限制访问或响应超时），不应算作站点问题。",
      fix: "在浏览器中直接打开这些地址确认。",
      source: SOURCES.crawlableLinks,
      verify: "确认可访问后重新检测。",
      identity: identityFromList("unreachable", unreachable.map((b) => normResourceUrl(b.url, page.finalUrl)))
    }));
  }

  const healthy = [...internal, ...external].filter((e) => e.result && e.result.ok && Number.isInteger(e.result.status) && e.result.status >= 200 && e.result.status < 400);
  if (healthy.length && !broken.length && !unreachable.length) {
    out.push(issue({
      ruleId: "site.links-healthy",
      category: "media",
      severity: "passed",
      confidence: "confirmed",
      title: `抽样的 ${healthy.length} 个链接全部可正常访问`,
      evidence: healthy.slice(0, 6).map((h, i) => `${i + 1}. HTTP ${h.result.status} — ${h.url}`).join("\n") + (healthy.length > 6 ? `\n…以及另外 ${healthy.length - 6} 个` : ""),
      impact: "抽样的链接可达。",
      source: SOURCES.crawlableLinks,
      verify: "无需处理。",
      conditions: "抽样检查，未覆盖页面全部链接。",
      identity: identityFromList("healthy", healthy.map((h) => normResourceUrl(h.url, page.finalUrl)))
    }));
  }

  return out;
}

/* ─── robots 指令解析（审查 P1-4）───
 *
 * Google 文档：none 等价于 noindex, nofollow。
 * 因此不能只做字面量匹配，要先把指令解析成规范化集合：
 * - 按逗号拆分、统一小写；
 * - none 展开为 noindex + nofollow；all 为显式无限制，移除即可；
 * - X-Robots-Tag 可能带爬虫前缀（如 "googlebot: noindex"），
 *   带前缀时解析出 agent，由调用方判断该指令是否作用于 Google。
 */
const ROBOT_AGENT_RE = /^([a-z0-9_-]+)\s*:\s*([\s\S]*)$/;
const VALUE_DIRECTIVES = new Set(["max-snippet", "max-image-preview", "max-video-preview", "unavailable_after"]);

function parseRobotDirectives(value, { agentAllowed = false } = {}) {
  const raw = String(value || "").toLowerCase().trim();
  let agent = null;
  let rest = raw;
  if (agentAllowed) {
    const m = ROBOT_AGENT_RE.exec(raw);
    // "max-snippet:50" 这类带值指令不满足 agent 判定，保持为普通指令
    if (m && !VALUE_DIRECTIVES.has(m[1])) {
      agent = m[1];
      rest = m[2] || "";
    }
  }
  const set = new Set();
  let hadNone = false;
  for (const part of rest.split(",")) {
    const t = part.trim();
    if (!t) continue;
    set.add(t);
    if (t === "none") hadNone = true;
  }
  if (hadNone) {
    set.delete("none");
    set.add("noindex");
    set.add("nofollow");
  }
  set.delete("all");
  return { agent, set, hadNone };
}

/** Google 通用搜索范围；图片、新闻等专属爬虫不能代表网页索引。 */
function appliesToGoogle(agent) {
  return agent == null || agent === "googlebot";
}

// Fetch combines repeated response headers with commas. A new crawler prefix
// changes scope; parameter directives (and commas inside dates) do not.
function parseRobotHeader(value) {
  return (Array.isArray(value) ? value : [value]).flatMap((header) => {
    const groups = [];
    let agent = null;
    for (const part of String(header || "").split(",")) {
      const parsed = parseRobotDirectives(part, { agentAllowed: true });
      if (parsed.agent !== null) agent = parsed.agent;
      groups.push({ ...parsed, agent });
    }
    return groups;
  });
}

export function checkIndexing(ctx) {
  const out = [];
  const { page, doc, site } = ctx;
  if (!page || !doc) return out;

  const metaRobotsEntries = doc.stats.metaRobots || [];
  const xRobots = page.headers["x-robots-tag"] || "";

  const robotsValues = [];
  for (const entry of metaRobotsEntries) {
    robotsValues.push({
      origin: `<meta name="${entry.name}" content="${entry.content}">`,
      ...parseRobotDirectives(entry.content),
      range: { start: entry.start, end: entry.end },
      raw: `<meta name="${entry.name}" content="${entry.content}">`
    });
  }
  if (xRobots) {
    robotsValues.push(...parseRobotHeader(xRobots).map((parsed) => ({
      origin: `X-Robots-Tag: ${xRobots}`,
      ...parsed,
      range: null,
      raw: `X-Robots-Tag: ${xRobots}`
    })));
  }

  const noindexHits = robotsValues.filter((r) => r.set.has("noindex") && appliesToGoogle(r.agent));
  const nofollowHits = robotsValues.filter((r) => r.set.has("nofollow") && appliesToGoogle(r.agent));

  // robots.txt 是否阻止抓取当前路径
  let robotsMatch = null;
  if (site && site.robots && site.robots.body) {
    try {
      const path = new URL(page.finalUrl).pathname + new URL(page.finalUrl).search;
      robotsMatch = matchRobots(site.robots.body, path || "/");
    } catch { /* 忽略 */ }
  }

  const blockedByRobots = !!(robotsMatch && robotsMatch.matched && robotsMatch.rule.type === "disallow");

  if (noindexHits.length) {
    const detail = noindexHits.map((h) => h.origin).join("\n");
    const first = noindexHits[0];
    const noneNote = noindexHits.some((h) => h.hadNone)
      ? "\n注：指令 none 按等价指令 noindex、nofollow 处理（Google 文档定义两者等价）。"
      : "";
    const uaNote = noindexHits.some((h) => h.agent)
      ? "\n其中带爬虫前缀的响应头指令只计入作用于 Google 爬虫的部分。"
      : "";
    out.push(issue({
      ruleId: "index.noindex",
      category: "index",
      severity: "warning",
      confidence: "confirmed",
      title: "页面设置了 noindex，需要确认是否符合发布意图",
      evidence: `本次采集到：\n${detail}${noneNote}${uaNote}`,
      impact: "如果该页面需要出现在搜索结果中，这项设置与目标直接冲突：Google 收到 noindex 后不会将其作为搜索落地页。如果这是预发布页、内部页或已下线的页面，那么它可能是正确配置。",
      fix: "先确认该页面的发布意图，再决定是否移除。若需要被索引：检查 CMS 的索引开关、页面模板以及响应头，避免只改了一处而另一处仍在生效。",
      source: SOURCES.robotsMeta,
      verify: "修改后重新采集原始 HTML、渲染 DOM 与响应头三处；修复通过只代表设置已移除，不代表 Google 已经收录。",
      locator: first.range
        ? { kind: "selector", value: `offset:${first.range.start}-${first.range.end}`, offset: first.range.start, endOffset: first.range.end, snippet: first.raw }
        : { kind: "header", name: "X-Robots-Tag", value: xRobots },
      identity: identityFromList("noindex", noindexHits.map((h) => h.origin)),
      conditions: blockedByRobots
        ? "同时注意：robots.txt 也在阻止抓取该路径，Google 可能无法读取并执行页面中的 noindex。"
        : null
    }));
  } else {
    out.push(issue({
      ruleId: "index.noindex-none",
      category: "index",
      severity: "passed",
      confidence: "confirmed",
      title: "未发现 noindex 设置",
      evidence: robotsValues.length
        ? `本次采集的指令未发现适用于 Google 通用搜索的 noindex：${[...new Set(robotsValues.map((e) => e.origin))].join("；")}`
        : "页面 head 与响应头中均未出现 robots 相关设置",
      impact: "仅确认本次采集未发现适用于 Google 通用搜索的 noindex；这不代表页面已收录或一定可以收录。",
      source: SOURCES.robotsMeta,
      verify: "无需处理。",
      conditions: "仅代表本次采集到的静态 HTML 与响应头，JavaScript 动态插入的 robots 标签无法在此确认。"
    }));
  }

  if (blockedByRobots) {
    const conflict = noindexHits.length
      ? "页面内同时存在 noindex。robots.txt 阻止抓取可能导致 Google 无法读取并执行该 noindex，该 URL 仍可能出现在搜索结果中。"
      : "页面内没有 noindex，因此该 URL 仍可能出现在搜索结果中（例如被外部链接锚文本影响），只是 Google 无法抓取内容来生成摘要。";
    out.push(issue({
      ruleId: "index.robots-disallow",
      category: "index",
      severity: "warning",
      confidence: "confirmed",
      title: "robots.txt 阻止了对本页路径的抓取",
      evidence: `路径：${(() => { try { return new URL(page.finalUrl).pathname; } catch { return page.finalUrl; } })()}\n匹配规则：Disallow: ${robotsMatch.rule.path}\n匹配对象：${robotsMatch.agent}`,
      impact: `robots.txt 阻止抓取不等于保证不被索引。${conflict}`,
      fix: "如果希望页面被索引：移除阻止该路径的 Disallow，并移除页面和响应头中的 noindex。若希望页面不被索引：允许 Google 抓取，并设置 noindex，确保爬虫能读取该指令。先确认发布意图，再选择对应操作。",
      source: SOURCES.robotsTxt,
      verify: "修改后重新采集 robots.txt 与页面，确认阻止规则与 noindex 不再冲突。",
      conditions: "匹配算法为近似 Google 语义（最长匹配优先，Allow 与 Disallow 同长度时 Allow 优先）。"
    }));
  }

  if (nofollowHits.length) {
    out.push(issue({
      ruleId: "index.nofollow",
      category: "index",
      severity: "info",
      confidence: "confirmed",
      title: "页面对出站链接使用了 nofollow 类提示",
      evidence: nofollowHits.map((h) => h.origin).join("\n"),
      impact: "nofollow 是提示而非强制指令，Google 会将其视为不应传递信号的线索。对正常引用的权威来源使用会削弱内容的可追溯性。",
      fix: "先确认整页 nofollow 是否有意设置；若希望页面中的普通链接被正常发现，请检查并移除意外的 meta robots 或 X-Robots-Tag nofollow。单个广告或用户生成链接的属性应另行按用途配置。",
      source: SOURCES.robotsMeta,
      verify: "重新采集确认属性变化。",
      identity: identityFromList("nofollow", nofollowHits.map((h) => h.origin))
    }));
  }

  return out;
}

export function checkSiteFiles(ctx) {
  const out = [];
  const { site, page } = ctx;
  if (!site || !page) return out;

  // 审查 P1-5：页面经跨主机重定向后，站点文件是按最终主机重新获取的，
  // 在证据里注明来源，避免「页面是 B 站、规则却来自 A 站」的错位无法追溯。
  const siteNote = site.refetchedFor
    ? `\n（站点文件按最终地址 ${site.refetchedFor} 重新获取：页面经重定向落在不同主机，robots.txt 与 sitemap 必须取自最终主机）`
    : "";

  // ---- robots.txt ----
  if (site.robots && site.robots.exists) {
    out.push(issue({
      ruleId: "site.robots-exists",
      category: "site",
      severity: "passed",
      confidence: "confirmed",
      title: "robots.txt 可正常访问",
      evidence: `${site.origin}/robots.txt 返回 200，共 ${site.robots.bytes} 字节${site.robots.declaredSitemaps.length ? `；声明了 ${site.robots.declaredSitemaps.length} 个 sitemap` : "；未声明 sitemap"}${siteNote}`,
      impact: "可正常下达抓取指令。",
      source: SOURCES.robotsTxt,
      verify: "无需处理。"
    }));
  } else if (site.robots && site.robots.ok && site.robots.status !== 200) {
    out.push(issue({
      ruleId: "site.robots-status",
      category: "site",
      severity: "warning",
      confidence: "confirmed",
      title: `robots.txt 返回 ${site.robots.status}`,
      evidence: `${site.origin}/robots.txt → HTTP ${site.robots.status}${siteNote}`,
      impact: "robots.txt 返回 4xx 会被视为「不存在任何限制」，所有 URL 都可被抓取；返回 5xx 则可能让爬虫暂停抓取整个站点。",
      fix: "确保 robots.txt 返回 200 且内容正确；若确实不需要限制，直接返回 200 的空文件比返回 404 更明确。",
      source: SOURCES.robotsTxt,
      verify: "重新请求 robots.txt 确认状态码。",
      locator: { kind: "header", name: "robots.txt 状态码", value: String(site.robots.status) }
    }));
  } else if (site.robots && !site.robots.ok) {
    out.push(issue({
      ruleId: "site.robots-unreachable",
      category: "site",
      severity: "unknown",
      confidence: "insufficient",
      title: "未能获取 robots.txt",
      evidence: `请求 ${site.origin}/robots.txt 失败：${site.robots.error || "未知原因"}${siteNote}`,
      impact: "无法判断站点是否设置了抓取限制，因此本报告中所有与 robots 相关的结论都不完整。",
      fix: "确认 robots.txt 可被公开访问。",
      source: SOURCES.robotsTxt,
      verify: "直接访问 robots.txt 后再重新检测。",
      conditions: "这是采集侧的信息，不代表站点错误。"
    }));
  }

  // ---- sitemap ----
  const sms = (site.sitemap && site.sitemap.sitemaps) || [];
  const usable = sms.filter((s) => s.status === 200);
  if (usable.length) {
    const total = usable.reduce((sum, s) => sum + (s.urlCount || 0), 0);
    const isIndex = usable.some((s) => s.isIndex);
    out.push(issue({
      ruleId: "site.sitemap",
      category: "site",
      severity: "passed",
      confidence: "confirmed",
      title: `可访问 ${usable.length} 个 sitemap${isIndex ? "（含站点地图索引）" : ""}`,
      evidence: usable.map((s) => `${s.url} → HTTP ${s.status}，${s.isIndex ? "索引文件" : `含 ${s.urlCount} 个 URL 条目`}`).join("\n") + siteNote,
      impact: "sitemap 是抓取发现的重要补充，但不是必需的排名因素。",
      fix: total === 0 && !isIndex ? "sitemap 存在但未解析到 URL 条目，请确认格式是否为 Google 支持的 XML 格式。" : "无需处理。",
      source: SOURCES.sitemaps,
      verify: "重新检测确认条目数量变化。",
      conditions: "本次仅检查了 robots.txt 中声明的 sitemap（或默认的 /sitemap.xml）。"
    }));

    // sitemap 是否包含当前 URL
    if (!isIndex && total > 0) {
      const hit = usable.some((s) => (s.sample || []).length);
      const allSample = usable.flatMap((s) => s.sample || []);
      const finalNorm = page.finalUrl.replace(/\/$/, "");
      const included = allSample.some((u) => u.replace(/\/$/, "") === finalNorm);
      if (allSample.length && !included) {
        out.push(issue({
          ruleId: "site.sitemap-missing-url",
          category: "site",
          severity: "info",
          confidence: "insufficient",
          title: "当前 URL 未出现在抽样的 sitemap 条目中",
          evidence: `抽查了 ${allSample.length} 个 sitemap URL 条目，未匹配 ${page.finalUrl}`,
          impact: "sitemap 不是被索引的必要条件，也可能只是抽样未覆盖到。这是一个线索，而不是结论。",
          fix: `若希望该页面通过 sitemap 被发现，请确认它已被列入；若站点使用 sitemap 索引，需要展开子 sitemap 才能确认。`,
          source: SOURCES.sitemaps,
          verify: "在 sitemap 全文（或对应子 sitemap）中搜索该 URL 确认。",
          conditions: "本次只读取了 sitemap 的前若干条目，未做全量比对。"
        }));
      }
      void hit;
    }
  } else {
    const detail = sms.map((s) => `${s.url} → ${s.status ? "HTTP " + s.status : (s.error || "失败")}`).join("\n");
    out.push(issue({
      ruleId: "site.sitemap-missing",
      category: "site",
      severity: "info",
      confidence: sms.some((s) => s.status === 404) ? "confirmed" : "insufficient",
      title: "未找到可用的 sitemap",
      evidence: (detail || "既未在 robots.txt 中发现 Sitemap 声明，默认的 /sitemap.xml 也无法访问") + siteNote,
      impact: "sitemap 有助于搜索引擎发现新页面和了解站点结构，但缺失它本身不会直接影响排名。",
      fix: "生成 sitemap 并在 robots.txt 中声明，提交到 Search Console（该提交行为本工具无法代做）。",
      source: SOURCES.sitemaps,
      verify: "生成后访问 /sitemap.xml 确认可正常返回，再重新检测。"
    }));
  }

  // ---- 内链结构 ----
  if (ctx.doc) {
    const hrefs = ctx.doc.links.map((l) => l.href).filter(Boolean);
    let internal = 0;
    let external = 0;
    let noHost = 0;
    const pageHost = (() => { try { return new URL(page.finalUrl).hostname; } catch { return ""; } })();
    for (const h of hrefs) {
      if (/^(#|mailto:|tel:|javascript:)/i.test(h)) { noHost++; continue; }
      try {
        const u = new URL(h, page.finalUrl);
        if (u.hostname.replace(/^www\./, "") === pageHost.replace(/^www\./, "")) internal++;
        else external++;
      } catch { noHost++; }
    }
    out.push(issue({
      ruleId: "site.link-profile",
      category: "site",
      severity: "info",
      confidence: "confirmed",
      title: `本页共 ${hrefs.length} 个 <a> 链接：站内 ${internal}，站外 ${external}，非跳转 ${noHost}`,
      evidence: `站内 ${internal} / 站外 ${external} / 锚点、邮件、电话或脚本类 ${noHost}`,
      impact: "内部链接影响权重流动与页面发现；外部引用影响内容的可信度与可追溯性。",
      fix: internal < 5
        ? "站内出链偏少。建议补充指向相关栏目、同类内容或上下级页面的链接，帮助爬虫理解站点结构。"
        : "无需特别处理；如需进一步优化，可检查重要页面是否都有站内入口。",
      source: SOURCES.crawlableLinks,
      verify: "修改后重新检测，观察站内链接数量变化。",
      conditions: "仅统计本页 HTML 中出现的链接，不包含 JavaScript 动态插入的链接。"
    }));
  }

  return out;
}
