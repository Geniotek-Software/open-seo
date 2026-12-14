/**
 * robots.txt 规则匹配（近似 Google 语义）
 *
 * 独立成模块的原因：浏览器端规则引擎需要它，Worker 侧的采集层也需要它，
 * 必须保持单一实现，避免两端行为不一致。
 *
 * 语义要点：
 * - 选择最匹配的 user-agent 组（具体名称优先于 *）
 * - 支持 * 与 $ 通配
 * - 同类规则中「最长匹配」优先
 * - Allow 与 Disallow 长度相同时 Allow 优先
 */

export function matchRobots(robotsBody, path, userAgents = ["googlebot", "*"]) {
  if (!robotsBody) return { matched: false, reason: "无 robots.txt 内容" };

  const lines = robotsBody.split(/\r?\n/);
  const groups = [];
  let current = null;
  let lastWasUserAgent = false;

  for (const rawLine of lines) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;
    const m = /^([a-zA-Z-]+)\s*:\s*(.*)$/.exec(line);
    if (!m) continue;
    const field = m[1].toLowerCase();
    const value = m[2].trim();

    if (field === "user-agent") {
      if (!lastWasUserAgent || !current) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasUserAgent = true;
      continue;
    }
    lastWasUserAgent = false;
    if (!current) continue;
    if (field === "allow" || field === "disallow") {
      current.rules.push({ type: field, path: value });
    }
  }

  for (const ua of userAgents) {
    const target = String(ua).toLowerCase();
    const exact = groups.filter((g) => g.agents.some((a) => a === target));
    const wildcard = groups.filter((g) => g.agents.includes("*"));
    const group = exact.length ? exact : wildcard;
    if (!group.length) continue;

    let best = null;
    for (const g of group) {
      for (const rule of g.rules) {
        if (rule.type === "disallow" && rule.path === "") continue; // 空 Disallow = 全部允许
        if (!ruleMatches(rule.path, path)) continue;
        const len = ruleLength(rule.path);
        const candidate = { ...rule, len, agent: target };
        if (!best) { best = candidate; continue; }
        if (len > best.len) best = candidate;
        else if (len === best.len && rule.type === "allow" && best.type === "disallow") best = candidate;
      }
    }
    if (best) return { matched: true, rule: best, agent: target };
    return { matched: false, reason: `robots.txt 中没有与 ${target} 匹配的规则`, agent: target };
  }

  return { matched: false, reason: "robots.txt 中没有匹配的规则组" };
}

function ruleLength(pattern) {
  return pattern.replace(/[*$]/g, "").length;
}

function ruleMatches(pattern, path) {
  if (!pattern) return false;
  const escaped = pattern
    .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*");
  const anchored = pattern.endsWith("$");
  const body = anchored ? escaped.replace(/\\\$$/, "") : escaped;
  const re = new RegExp("^" + body + (anchored ? "$" : ""));
  return re.test(path);
}

/** 解析 robots.txt 中声明的 Sitemap 地址 */
export function parseSitemapDirectives(robotsBody) {
  const out = [];
  if (!robotsBody) return out;
  for (const line of String(robotsBody).split(/\r?\n/)) {
    const m = /^\s*sitemap\s*:\s*(\S+)/i.exec(line);
    if (m) out.push(m[1]);
  }
  return out;
}
