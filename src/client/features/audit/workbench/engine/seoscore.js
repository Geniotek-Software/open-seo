/**
 * SEO Score —— 传统 SEO 多维度确定性评分（与 GEO Score 同一套计分口径）
 *
 * 数据源：规则引擎产出的 issues（analyze.js 的 13 类检查，geo 类除外——
 * GEO 内容诊断已由 GEO Score 单独计分，不重复计入）。
 *
 * 口径（与 geoscore.js 一致）：
 * - 规则级汇总：同一 ruleId 的多条实例取最差严重度作为该规则的状态
 *   （blocking > warning > info > unknown；只有 passed 实例 = pass），
 *   避免一张页面 50 张缺 alt 图片把分数刷爆。
 * - pass=1，warn=0.5，blocking=0，info/unknown/待核实=na 不进分母。
 * - 维度分 = round(100×得分/权重和)，总分 = 有效维度平均（等权）。
 * - 等级：≥90 A / ≥80 B / ≥70 C / ≥60 D / 其余 F。
 */

export const SEO_DIMENSIONS = [
  { id: "crawl", en: "Crawl & Index", zh: "抓取与索引", cats: ["crawl", "index", "site", "canonical", "linkstate"] },
  { id: "meta", en: "Titles & Meta", zh: "标题与元数据", cats: ["meta"] },
  { id: "content", en: "Content & Structure", zh: "内容与结构", cats: ["heading", "media", "links"] },
  { id: "schema", en: "Structured Data", zh: "结构化数据", cats: ["schema"] },
  { id: "tech", en: "Performance & Rendering", zh: "性能与渲染", cats: ["perf", "render"] }
];

const SEV_WEIGHT = { blocking: 0, warning: 0.5, passed: 1 };
const SEV_RANK = { blocking: 4, warning: 3, info: 2, unknown: 1, passed: 0 };

function worstSev(a, b) {
  return (SEV_RANK[a] || 0) >= (SEV_RANK[b] || 0) ? a : b;
}

/**
 * 由 issues 构建评分。issues 为空 / 无结构时返回 null（不猜分）。
 * 返回 { total, grade, label, verdict, counts, dimensions }，
 * dimensions[].rules = [{ ruleId, title, status, count, categoryLabel }]。
 */
export function buildSeoScore(issues) {
  if (!Array.isArray(issues) || !issues.length) return null;

  const dimensions = SEO_DIMENSIONS.map((dim) => {
    // 规则级汇总：ruleId → 最差严重度 + 代表标题
    const byRule = new Map();
    for (const it of issues) {
      if (!dim.cats.includes(it.category) || it.confidence !== "confirmed" ||
          !Object.hasOwn(SEV_WEIGHT, it.severity)) continue;
      const key = it.ruleId || it.title || "unknown";
      const prev = byRule.get(key);
      if (!prev) {
        byRule.set(key, { ruleId: key, title: it.title || key, categoryLabel: it.categoryLabel || "", severity: it.severity, count: 1 });
      } else {
        prev.severity = worstSev(prev.severity, it.severity);
        prev.count += 1;
        // blocking/warning 实例的标题比 passed 的更有信息量，优先保留
        if (it.severity !== "unknown" && (SEV_RANK[it.severity] || 0) > (SEV_RANK[prev._bestTitleSev] || 0)) {
          prev.title = it.title || prev.title;
          prev._bestTitleSev = it.severity;
        }
      }
    }

    const rules = [...byRule.values()].map((r) => ({
      ruleId: r.ruleId,
      title: r.title,
      categoryLabel: r.categoryLabel,
      count: r.count,
      status: r.severity === "unknown" ? "na" : r.severity === "passed" ? "pass" : r.severity === "blocking" ? "fail" : "warn"
    }));

    let sum = 0;
    let weight = 0;
    for (const r of rules) {
      if (r.status === "na") continue;
      const w = SEV_WEIGHT[r.status === "fail" ? "blocking" : r.status === "warn" ? "warning" : "passed"];
      sum += w;
      weight += 1;
    }
    return {
      id: dim.id,
      en: dim.en,
      zh: dim.zh,
      rules,
      score: weight ? Math.round((sum / weight) * 100) : 0,
      counts: {
        passed: rules.filter((r) => r.status === "pass").length,
        warnings: rules.filter((r) => r.status === "warn").length,
        failed: rules.filter((r) => r.status === "fail").length
      }
    };
  }).filter((dim) => dim.rules.length);

  let totalPassed = 0;
  let totalWarn = 0;
  let totalFail = 0;
  for (const dim of dimensions) {
    totalPassed += dim.counts.passed;
    totalWarn += dim.counts.warnings;
    totalFail += dim.counts.failed;
  }

  // 没有任何非 geo 类规则（例如只有 GEO 内容诊断问题）→ 不出 SEO 分，
  // 避免 0 分冒充「全差评」；此时维度也没有可展示的内容。
  if (dimensions.every((d) => d.rules.length === 0)) return null;

  const total = Math.round(dimensions.reduce((a, x) => a + x.score, 0) / dimensions.length);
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
