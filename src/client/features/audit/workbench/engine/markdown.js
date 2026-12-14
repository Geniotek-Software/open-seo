/**
 * Markdown 导出
 *
 * 方案 §10 阶段 B 范围包含 Markdown 导出。
 * 输出遵循 §7 的记录要求：每条问题都带上类别、优先级、置信度、
 * 事实证据、适用条件、来源、建议与复检方式。
 */

import { SEVERITY_LABELS, CONFIDENCE_LABELS } from "./rules/_shared.js";
import { nextActions, verificationLabel } from "./actions.js";

/**
 * 已完成检查类数（需求 3.6）：以 verification.rules 为准——它记录本次每条
 * 规则的真实执行结果（complete / partial / failed）。历史快照没有保存
 * verification 时回退 coverage.rulesRun（执行条数），再没有就如实显示 —。
 */
export function completedChecks(summary) {
  const rules = summary?.verification?.rules;
  if (rules && typeof rules === "object") {
    const ids = Object.keys(rules);
    return { complete: ids.filter((id) => rules[id] === "complete").length, total: ids.length, known: true };
  }
  const rulesRun = summary?.coverage?.rulesRun;
  if (Number.isInteger(rulesRun)) return { complete: rulesRun, total: rulesRun, known: false };
  return null;
}

/** 证据摘要：单行截断，用于差异清单与 JSON 报告（完整证据仍在问题详情里） */
function evidenceSnippet(issue, max = 90) {
  const ev = issue && issue.evidence != null ? String(issue.evidence).replace(/\s+/g, " ").trim() : "";
  if (!ev) return "";
  return ev.length > max ? ev.slice(0, max) + "…" : ev;
}

export function toMarkdown({ snapshot, issues, summary, diff, llm, extras }) {
  const L = [];
  const c = summary.counts || {};

  L.push(`# SEO / GEO 诊断报告`);
  L.push("");
  L.push(`- 输入网址：${snapshot.url}`);
  L.push(`- 最终地址：${snapshot.finalUrl || "(未取得)"}`);
  L.push(`- 设备：${snapshot.device === "mobile" ? "移动端" : "桌面端"}`);
  L.push(`- 采集时间：${snapshot.fetchedAt}`);
  L.push(`- 快照编号：${snapshot.id}`);
  L.push(`- 规则版本：${snapshot.ruleVersion || "(未记录)"}`);
  L.push(`- 状态码：${snapshot.statusCode ?? "(未取得)"}`);
  L.push(`- HTML 体积：${snapshot.htmlBytes || 0} 字节${snapshot.summary?.coverage?.htmlTruncated ? "（已按上限截断）" : ""}`);
  const done = completedChecks(summary);
  if (done) {
    L.push(`- 已完成检查：${done.complete} / ${done.total} 类${done.known ? "" : "（该快照未保存逐项执行结果，按执行条数记录）"}`);
  }
  L.push("");
  L.push(`## 结果概览`);
  L.push("");
  L.push(`| 严重问题 | 建议检查 | 提示 | 已验证通过 | 数据不足 |`);
  L.push(`| --- | --- | --- | --- | --- |`);
  L.push(`| ${c.blocking || 0} | ${c.warning || 0} | ${c.info || 0} | ${c.passed || 0} | ${c.unknown || 0} |`);
  L.push("");
  L.push(`> ${summary.note || "以上为分项计数，不是加权总分。"}`);
  L.push(`> ${verificationLabel(summary)}`);
  L.push("");
  const actions = nextActions(issues);
  if (actions.length) {
    L.push("## 建议先处理的事项", "");
    for (const [index, it] of actions.entries()) {
      L.push(`${index + 1}. **${it.title}**`, `   - 修改：${it.fix}`, `   - 验收：${it.verify}`, "");
    }
  }

  if (diff && diff.counts) {
    L.push(`## 与上一次检测的差异`);
    L.push("");
    if (diff.previousAt || diff.currentAt) L.push(`对比区间：${diff.previousAt || "—"} → ${diff.currentAt || "—"}`, "");
    L.push(`- 新增：${diff.counts.added}`);
    L.push(`- 已解决：${diff.counts.resolved}`);
    L.push(`- 仍存在：${diff.counts.persisting}`);
    L.push(`- 级别变化：${diff.counts.changed}（其中恶化 ${diff.counts.worsened ?? 0}）`);
    if (diff.counts.blocked) L.push(`- 暂无法验证：${diff.counts.blocked}`);
    if (diff.counts.partial) L.push(`- 部分变化：${diff.counts.partial}`);
    L.push("");
    L.push(`> ${diff.note}`);
    L.push("");
    const diffEv = (it) => evidenceSnippet(it) ? `  - 证据摘要：${evidenceSnippet(it)}` : "";
    for (const p of diff.partial || []) {
      L.push(`**部分变化：${p.after.title}**`, `- 已复核移除 ${p.resolved.length} 项、仍存在 ${p.remaining.length} 项、新增 ${p.added.length} 项、暂无法验证 ${p.blocked.length} 项。`, "");
    }
    if (diff.added && diff.added.length) {
      L.push(`**新增问题**`);
      L.push("");
      for (const it of diff.added) L.push(`- [${it.severityLabel}] ${it.title}（${it.categoryLabel}）`, diffEv(it));
      L.push("");
    }
    if (diff.resolved && diff.resolved.length) {
      L.push(`**已解决**`);
      L.push("");
      for (const it of diff.resolved) L.push(`- ${it.title}（${it.categoryLabel}）`, diffEv(it));
      L.push("");
    }
    const worsenedList = diff.worsened && diff.worsened.length
      ? diff.worsened
      : [];
    if (worsenedList.length) {
      L.push(`**恶化（比上次更严重）**`);
      L.push("");
      for (const d of worsenedList) {
        L.push(`- ${d.after.title}：${d.from} → **${d.to}**`);
        const before = evidenceSnippet(d.before);
        const after = evidenceSnippet(d.after);
        if (before) L.push(`  - 上次证据：${before}`);
        if (after) L.push(`  - 本次证据：${after}`);
      }
      L.push("");
    }
    if (diff.changed && diff.changed.length) {
      L.push(`**级别变化**`);
      L.push("");
      for (const d of diff.changed) {
        L.push(`- ${d.after.title}：${d.from} → **${d.to}**`);
        const before = evidenceSnippet(d.before);
        const after = evidenceSnippet(d.after);
        if (before) L.push(`  - 上次证据：${before}`);
        if (after) L.push(`  - 本次证据：${after}`);
      }
      L.push("");
    }
    if (diff.blocked && diff.blocked.length) {
      L.push(`**暂无法验证**（本次采集失败或相关规则未成功执行，不判定为已解决）`);
      L.push("");
      for (const it of diff.blocked) L.push(`- ${it.title}（${it.categoryLabel}）`);
      L.push("");
    }
  }

  const order = ["blocking", "warning", "info", "unknown", "passed"];
  for (const sev of order) {
    const group = (issues || []).filter((i) => i.severity === sev);
    if (!group.length) continue;
    L.push(`## ${SEVERITY_LABELS[sev]}（${group.length}）`);
    L.push("");
    for (const it of group) {
      L.push(`### ${it.title}`);
      L.push("");
      L.push(`- 类别：${it.categoryLabel}`);
      L.push(`- 优先级：${it.severityLabel}`);
      L.push(`- 置信度：${CONFIDENCE_LABELS[it.confidence] || it.confidence}`);
      L.push(`- 规则编号：\`${it.ruleId}\``);
      if (it.conditions) L.push(`- 适用条件：${it.conditions}`);
      L.push("");
      if (it.evidence) {
        L.push(`**证据**`);
        L.push("");
        L.push("```");
        L.push(String(it.evidence));
        L.push("```");
        L.push("");
      }
      if (it.impact) { L.push(`**影响**：${it.impact}`); L.push(""); }
      if (it.fix) { L.push(`**建议**：${it.fix}`); L.push(""); }
      if (it.fixSteps && it.fixSteps.length) {
        L.push(`**修复步骤**`);
        L.push("");
        it.fixSteps.forEach((s, i) => L.push(`${i + 1}. ${s}`));
        L.push("");
      }
      if (it.fixCode) {
        L.push(`**示例代码**`);
        L.push("");
        L.push("```html");
        L.push(it.fixCode);
        L.push("```");
        L.push("");
      }
      if (it.verify) { L.push(`**复检方式**：${it.verify}`); L.push(""); }
      if (it.source && it.source.url) { L.push(`**来源**：[${it.source.label}](${it.source.url})`); L.push(""); }
      if (it.locator) {
        const loc = it.locator;
        const no = typeof loc.seq === "number" ? `元素序号 #${loc.seq}` : null;
        const pos = loc.kind === "header" ? `${loc.name} = ${loc.value}` : (loc.snippet || loc.value);
        L.push(`**定位**：${no ? no + " · " : ""}${pos}`);
        L.push("");
      }
    }
  }

  if (llm && llm.ok && llm.data) {
    L.push(`## AI 内容分析（GEO 第二视角）`);
    L.push("");
    L.push(`模型：${llm.data.provider} / ${llm.data.model}${llm.cached ? "（命中缓存）" : ""}`);
    if (llm.data.promptVersion) L.push(`提示词版本：${llm.data.promptVersion}`);
    L.push("");
    if (llm.data.summary) { L.push(llm.data.summary); L.push(""); }

    // 修改优先级：这一节的价值在于「先做什么」，与下面的问题清单分工不同
    const priority = llm.data.priority || [];
    if (priority.length) {
      L.push(`### 建议的修改顺序`);
      L.push("");
      priority.forEach((p, i) => {
        L.push(`${i + 1}. **${p.title}**`);
        if (p.why) L.push(`   - 为什么先做：${p.why}`);
        if (p.action) L.push(`   - 怎么改：${p.action}`);
        if ((p.ruleRefs || []).length) {
          L.push(`   - 依据的规则：${p.ruleRefs.map((r) => `\`${r}\``).join("、")}`);
        }
      });
      L.push("");
    }

    for (const item of llm.data.items || []) {
      L.push(`### ${item.title}`);
      L.push("");
      L.push(`> ${item.quote}`);
      L.push("");
      if (item.reason) { L.push(`**为什么影响引用**：${item.reason}`); L.push(""); }
      if (item.suggestion) { L.push(`**建议**：${item.suggestion}`); L.push(""); }
    }
    if ((llm.data.rejected || []).length) {
      L.push(`> 有 ${llm.data.rejected.length} 条模型结论因依据无法核实而被丢弃，未纳入报告。`);
      L.push("");
      for (const r of llm.data.rejected) {
        L.push(`> - ${r.title}（${r.reason}）`);
      }
      L.push("");
    }
    if ((llm.data.needs || []).length) {
      L.push(`**待补充材料（页面上不存在，模型未编造）**`);
      L.push("");
      for (const n of llm.data.needs) L.push(`- ${n}`);
      L.push("");
    }
  }

  const ex = extras || {};

  if (ex.multi) {
    L.push(`## 站内多页扫描（一级导航核心页）`);
    L.push("");
    L.push(`扫描时间：${ex.multi.scannedAt} · 页面数：${ex.multi.matrix.length}`);
    L.push("");
    L.push(`| 页面 | 状态 | 严重 | 建议 | 提示 | 通过 | 数据不足 |`);
    L.push(`| --- | --- | --- | --- | --- | --- | --- |`);
    for (const m of ex.multi.matrix) {
      const name = m.title ? `${m.title}（${m.url}）` : m.url;
      if (!m.ok) {
        L.push(`| ${name.replace(/\|/g, "\\|")} | 失败：${(m.error || "未知错误").replace(/\|/g, "\\|")} | — | — | — | — | — |`);
      } else {
        const c = m.counts;
        L.push(`| ${name.replace(/\|/g, "\\|")} | ${m.status ?? "—"} | ${c.blocking} | ${c.warning} | ${c.info} | ${c.passed} | ${c.unknown} |`);
      }
    }
    L.push("");
    if (ex.multi.common.length) {
      L.push(`**跨页共性问题（≥2 页出现）**`);
      L.push("");
      for (const g of ex.multi.common.slice(0, 15)) {
        L.push(`- [${g.severityLabel || g.severity}] ${g.title} — 出现在 ${g.pages.length} 个页面（\`${g.ruleId}\`）`);
      }
      L.push("");
    } else {
      L.push(`未发现出现在多个页面的同一问题。`);
      L.push("");
    }
  }

  if (ex.psi && ex.psi.lab) {
    L.push(`## PageSpeed Insights / CrUX 实测`);
    L.push("");
    if (ex.psi.field && ex.psi.field.overallLabel) {
      L.push(`CrUX 真实用户数据整体评级：**${ex.psi.field.overallLabel}**`);
      L.push("");
      L.push(`| 指标 | 真实用户值 | 评级 |`);
      L.push(`| --- | --- | --- |`);
      for (const k of ["lcp", "inp", "cls", "fcp"]) {
        const m = ex.psi.field.metrics[k];
        if (m) L.push(`| ${m.label} | ${m.display} | ${({ good: "良好", average: "需改进", poor: "差" })[m.verdict] || "—"} |`);
      }
      L.push("");
    } else {
      L.push(`该页面暂无 CrUX 真实用户数据（流量不足），以下为 Lighthouse 实验室数据。`);
      L.push("");
    }
    L.push(`| 实验室指标 | 数值 | 评级 |`);
    L.push(`| --- | --- | --- |`);
    for (const k of ["lcp", "inp", "cls", "fcp", "tbt", "ttfb"]) {
      const m = ex.psi.lab[k];
      if (m && m.display != null) {
        L.push(`| ${m.label}${m.fallbackFor ? `（${m.fallbackFor} 替代）` : ""} | ${m.display} | ${({ good: "良好", average: "需改进", poor: "差" })[m.verdict] || "—"} |`);
      }
    }
    L.push("");
    L.push(`> 阈值采用 Google 官方 Core Web Vitals 口径。实验室数据与真实用户数据可能不一致，以真实用户为准。`);
    L.push("");
  }

  if (ex.renderDiff) {
    L.push(`## JS 渲染对比（沙箱近似）`);
    L.push("");
    L.push(`${ex.renderDiff.detail || ""}`);
    L.push("");
    if (ex.renderDiff.raw && ex.renderDiff.rendered && !ex.renderDiff.rendered.error) {
      L.push(`- 文本长度：原始 ${ex.renderDiff.raw.textLength ?? "—"} / 渲染后 ${ex.renderDiff.rendered.textLength ?? "—"}`);
      L.push(`- 链接数：原始 ${ex.renderDiff.raw.linkCount ?? "—"} / 渲染后 ${ex.renderDiff.rendered.linkCount ?? "—"}`);
      L.push(`- 图片数：原始 ${ex.renderDiff.raw.imgCount ?? "—"} / 渲染后 ${ex.renderDiff.rendered.imgCount ?? "—"}`);
      L.push("");
    }
    L.push(`> 沙箱近似口径：跨域数据请求会被 CORS 拦截。此结论是线索不是实测，需要精确结果请用真实浏览器或 headless 工具复核。`);
    L.push("");
  }

  if (ex.gsc && ex.gsc.analysis) {
    const a = ex.gsc.analysis;
    const fmtPct = (v) => v == null ? "—" : (v * 100).toFixed(2) + "%";
    const fmtPos = (v) => v == null ? "—" : v.toFixed(1);
    L.push(`## Search Console 数据（手动上传：${ex.gsc.fileName}）`);
    L.push("");
    L.push(`| 总点击 | 总曝光 | 平均 CTR | 加权平均排名 |`);
    L.push(`| --- | --- | --- | --- |`);
    L.push(`| ${a.totals.clicks} | ${a.totals.impressions} | ${fmtPct(a.totals.avgCtr)} | ${fmtPos(a.totals.avgPosition)} |`);
    L.push("");
    if (a.opportunities.length) {
      L.push(`**机会词（最值得先做）**`);
      L.push("");
      for (const o of a.opportunities) {
        L.push(`- \`${o.key}\` — 曝光 ${o.impressions} · 点击 ${o.clicks} · 排名 ${fmtPos(o.position)}。${o.reason || ""}`);
      }
      L.push("");
    }
    const dim = a.kind === "query" ? "查询词" : "页面";
    L.push(`**${dim}维度 Top 10（按点击）**`);
    L.push("");
    L.push(`| ${dim} | 点击 | 曝光 | CTR | 排名 |`);
    L.push(`| --- | --- | --- | --- | --- |`);
    for (const r of a.topClicks) {
      L.push(`| ${String(r.key).replace(/\|/g, "\\|").slice(0, 80)} | ${r.clicks} | ${r.impressions} | ${fmtPct(r.ctr)} | ${fmtPos(r.position)} |`);
    }
    L.push("");
  }

  if (ex.keys && ex.keys.words?.length) {
    const a = ex.keys.analysis;
    L.push(`## 关键词库覆盖检测（手动上传：${ex.keys.fileName}）`);
    L.push("");
    if (a) {
      const pct = Math.round((a.coverageRate || 0) * 100);
      L.push(`共 ${a.total} 个关键词，覆盖 ${a.covered} 个（${pct}%）。命中 title ${a.hitTitle} 个、H1 ${a.hitH1} 个、description ${a.hitDescription} 个。`);
      L.push("");
      if (a.missing.length) {
        L.push(`**未覆盖关键词（${a.missing.length} 个，正文 / title / H1–H3 均未出现）**`);
        L.push("");
        for (const w of a.missing.slice(0, 30)) L.push(`- \`${w}\``);
        if (a.missing.length > 30) L.push(`- …（其余 ${a.missing.length - 30} 个略）`);
        L.push("");
      } else {
        L.push(`词库里所有关键词都出现在本页 —— 覆盖完整。`);
        L.push("");
      }
      L.push(`> 口径：关键词去空白后作为短语做子串匹配（与引用校验同一归一化），不是分词级语义匹配。`);
    } else {
      L.push(`已加载 ${ex.keys.words.length} 个关键词，但本次结果中没有覆盖分析数据。`);
    }
    L.push("");
  }

  if (ex.aiPack) {
    L.push(`## AI 可见性检查包（手动路径）`);
    L.push("");
    L.push(`主题词：${ex.aiPack.topic || "—"}（${ex.aiPack.site || "本站"}）`);
    L.push("");
    L.push(`自动采样需要各 AI 引擎的 API key（按次计费），以下为手动检查流程：`);
    L.push("");
    ex.aiPack.steps.forEach((s, i) => L.push(`${i + 1}. ${s}`));
    L.push("");
    L.push(`**建议查询词**`);
    L.push("");
    for (const q of ex.aiPack.queries) L.push(`- 「${q.text}」`);
    L.push("");
    L.push(`**检查引擎**：${ex.aiPack.engines.map((e) => e.name).join("、")}`);
    L.push("");
  }

  // 未覆盖范围：按本次实际完成情况动态生成，避免「做过的还说没做」
  L.push(`## 本次检测未覆盖的范围`);
  L.push("");
  const rd = ex.renderDiff;
  if (!rd || rd.verdict === "unknown" || rd.verdict === "render-breaks") {
    L.push(`- 未执行真实浏览器渲染：沙箱对比是近似口径（CORS 会拦截部分请求），需要精确结论时请用真实浏览器或 headless 工具复核。`);
  } else {
    L.push(`- JS 渲染对比基于沙箱近似口径（见上节），不等同于 headless 实测。`);
  }
  if (!ex.psi) {
    L.push(`- 未获取 PageSpeed Insights / CrUX 数据：可在页面中手动获取（无需密钥）。`);
  }
  L.push(`- Search Console / GA4 不做自动接入（需要 OAuth 账号体系与密钥存储）：GSC 效果数据支持手动上传 CSV 分析${ex.gsc ? "（本次已上传）" : ""}。`);
  L.push(`- AI 可见性为手动检查包${ex.aiPack ? "（本次已生成）" : ""}，不是自动采样率。`);
  if (ex.keys && ex.keys.analysis) {
    L.push(`- 关键词覆盖为「去空格后短语出现」口径（子串匹配），未覆盖的词不一定必须出现在本页——请结合页面定位人工判断。`);
  } else {
    L.push(`- 未做关键词库覆盖检测：可在页面右栏上传 Excel / CSV / HTML 词库（仅本机解析）。`);
  }
  if (!ex.multi) {
    L.push(`- 仅检测当前单页：未做站内多页扫描，无法对整站结构下结论。`);
  } else {
    L.push(`- 站内扫描仅覆盖一级导航核心页（${ex.multi.matrix.length} 页），未做全站递归爬取，不能对整站结构下结论。`);
  }
  L.push("");
  L.push(`> 报告由 SEO / GEO 实时诊断工作台生成。所有「已证实」结论均基于本次采集到的实际响应内容，规则版本见上方记录。`);
  L.push("");

  return L.join("\n");
}

/**
 * 独立可读的 JSON 报告（需求 3.6）：与 Markdown 同一份输入，面向程序消费
 * （归档、比对、二次分析）。包含检测范围、评分口径、规则版本、非通过项
 * 证据摘要、复检差异与生成时间。证据截断到 500 字符，完整证据以快照为准。
 */
export function toJson({ snapshot, issues, summary, diff, llm }) {
  const c = summary?.counts || {};
  const done = completedChecks(summary);
  const snippet = (it) => evidenceSnippet(it, 500);

  const nonPassing = (issues || [])
    .filter((it) => it.severity !== "passed")
    .map((it) => ({
      ruleId: it.ruleId || null,
      title: it.title,
      severity: it.severity,
      severityLabel: it.severityLabel || SEVERITY_LABELS[it.severity] || it.severity,
      category: it.category || null,
      categoryLabel: it.categoryLabel || null,
      confidence: it.confidence || null,
      confidenceLabel: it.confidence ? (CONFIDENCE_LABELS[it.confidence] || it.confidence) : null,
      evidence: snippet(it) || null,
      locator: it.locator || null,
      impact: it.impact || null,
      fix: it.fix || null,
      verify: it.verify || null
    }));

  const diffJson = diff && diff.counts
    ? {
        previousAt: diff.previousAt || null,
        currentAt: diff.currentAt || null,
        note: diff.note || null,
        counts: diff.counts,
        added: (diff.added || []).map((it) => ({ title: it.title, severityLabel: it.severityLabel, evidence: snippet(it) || null })),
        resolved: (diff.resolved || []).map((it) => ({ title: it.title, evidence: snippet(it) || null })),
        worsened: (diff.worsened || []).map((d) => ({
          title: d.after.title, from: d.from, to: d.to,
          previousEvidence: snippet(d.before) || null, currentEvidence: snippet(d.after) || null
        })),
        changed: (diff.changed || []).map((d) => ({
          title: d.after.title, from: d.from, to: d.to,
          previousEvidence: snippet(d.before) || null, currentEvidence: snippet(d.after) || null
        })),
        blocked: (diff.blocked || []).map((it) => ({ title: it.title }))
      }
    : null;

  return {
    reportVersion: 1,
    tool: "seo-geo-workbench",
    generatedAt: new Date().toISOString(),
    scoringNote: "本报告是技术就绪度与内容质量的分项计数，不预测搜索排名、流量或 AI 引用结果。",
    snapshot: {
      id: snapshot.id ?? null,
      url: snapshot.url,
      finalUrl: snapshot.finalUrl || null,
      device: snapshot.device || null,
      fetchedAt: snapshot.fetchedAt || null,
      statusCode: snapshot.statusCode ?? null,
      htmlBytes: snapshot.htmlBytes ?? null,
      ruleVersion: snapshot.ruleVersion || null
    },
    scope: {
      coverage: summary?.coverage || null,
      verification: summary?.verification
        ? { pageComplete: !!summary.verification.pageComplete, completedChecks: done }
        : { pageComplete: null, completedChecks: done },
      note: summary?.note || null
    },
    counts: c,
    headline: summary?.headline || null,
    issues: nonPassing,
    diff: diffJson,
    ai: llm && llm.ok && llm.data
      ? {
          provider: llm.data.provider || null,
          model: llm.data.model || null,
          promptVersion: llm.data.promptVersion || null,
          summary: llm.data.summary || null,
          priority: llm.data.priority || [],
          items: (llm.data.items || []).map((it) => ({ title: it.title, quote: it.quote, reason: it.reason || null, suggestion: it.suggestion || null })),
          needs: llm.data.needs || []
        }
      : null
  };
}
