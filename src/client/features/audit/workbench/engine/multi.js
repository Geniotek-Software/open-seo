/**
 * 站内多页扫描：核心页面提取与跨页汇总
 *
 * 「核心页面」= 一级导航栏里的那几个页面。判定依据是链接是否位于
 * <nav> / <header>（或 role="navigation"）内部 —— 这个标记由 html.js
 * 在解析时写进每个 link（inNav）。解析层给不出这个标记时，宁可
 * 报「未识别到导航」也不猜，否则扫出来的就不是用户理解的核心页。
 */

const RESOURCE_EXT = /\.(pdf|jpe?g|png|gif|webp|svg|ico|css|js|mjs|xml|json|txt|zip|mp4|webm|mp3|woff2?|ttf|eot)($|\?)/i;

/**
 * 从解析结果中提取一级导航链接（不含当前页）。
 * 返回 { links: [{url, text}], reason: null | "no-nav" | "too-few" }
 */
export function pickNavLinks(doc, finalUrl, max = 6) {
  const self = hostOf(finalUrl);
  if (!self) return { links: [], reason: "no-nav" };

  const seen = new Set();
  const out = [];
  let navCount = 0;

  // 当前页归一化（origin + pathname，去尾斜杠），用于排除自身
  let selfKey = "";
  try { const sf = new URL(finalUrl); selfKey = sf.origin + sf.pathname.replace(/\/$/, ""); } catch { /* finalUrl 已验证过 */ }

  for (const l of doc?.links || []) {
    if (!l.inNav) continue;
    navCount++;
    if (!l.href || /^(#|javascript:|mailto:|tel:)/i.test(l.href)) continue;
    if (RESOURCE_EXT.test(l.href)) continue;
    let u;
    try { u = new URL(l.href, finalUrl); } catch { continue; }
    if (u.protocol !== "http:" && u.protocol !== "https:") continue;
    if (hostOf(u.toString()) !== self) continue;          // 只扫站内
    // 一级导航链接的 query 几乎都是跟踪参数，不是页面身份的一部分：
    // 剥掉 search/hash，用 origin+pathname 作为扫描目标与去重键。
    const pathKey = u.origin + u.pathname.replace(/\/$/, "");
    if (pathKey === selfKey) continue;
    if (seen.has(pathKey)) continue;
    seen.add(pathKey);
    out.push({ url: u.origin + u.pathname, text: l.text || l.href });
    if (out.length >= max) break;
  }

  if (navCount === 0) return { links: out, reason: "no-nav" };
  if (!out.length) return { links: out, reason: "too-few" };
  return { links: out, reason: null };
}

/**
 * 汇总多页扫描结果。
 * pages: [{ url, ok, error, status, title, issues: [{ruleId, title, severity, severityLabel, category, categoryLabel}] }]
 * 输出页面矩阵 + 跨页共性问题（≥2 页出现的同一 ruleId+severity）。
 */
export function summarizePages(pages) {
  const list = Array.isArray(pages) ? pages : [];
  const matrix = list.map((p) => {
    const counts = { blocking: 0, warning: 0, info: 0, passed: 0, unknown: 0 };
    for (const it of p.issues || []) {
      if (counts[it.severity] !== undefined) counts[it.severity]++;
    }
    return {
      url: p.url,
      title: p.title || null,
      ok: !!p.ok,
      error: p.error || null,
      status: p.status ?? null,
      counts,
      total: Object.values(counts).reduce((a, b) => a + b, 0)
    };
  });

  const totals = { blocking: 0, warning: 0, info: 0, passed: 0, unknown: 0 };
  for (const m of matrix) {
    for (const k of Object.keys(totals)) totals[k] += m.counts[k];
  }

  // 共性问题：同一 ruleId + severity 出现在 ≥2 页。
  // 保留标题与每页 URL，让「多个页面都有同一问题」一目了然。
  const groupMap = new Map();
  for (const p of list) {
    if (!p.ok) continue;
    for (const it of p.issues || []) {
      if (it.severity === "passed") continue;
      const key = `${it.ruleId}|${it.severity}`;
      if (!groupMap.has(key)) {
        groupMap.set(key, { ruleId: it.ruleId, severity: it.severity, severityLabel: it.severityLabel, title: it.title, pages: [] });
      }
      const g = groupMap.get(key);
      if (!g.pages.includes(p.url)) g.pages.push(p.url);
    }
  }
  const common = [...groupMap.values()]
    .filter((g) => g.pages.length >= 2)
    .sort((a, b) => b.pages.length - a.pages.length || sevRank(a.severity) - sevRank(b.severity));

  return { matrix, totals, common, scannedAt: new Date().toISOString() };
}

function sevRank(s) {
  return { blocking: 0, warning: 1, info: 2, unknown: 3, passed: 4 }[s] ?? 9;
}

function hostOf(u) {
  try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; }
}
