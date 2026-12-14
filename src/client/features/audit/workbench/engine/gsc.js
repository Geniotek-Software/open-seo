/**
 * Search Console 效果数据手动上传（零密钥路径）
 *
 * 用户在 GSC 效果报告里「导出」CSV，本模块负责解析与分析。
 * 不做任何自动授权 —— GSC/GA4 的 OAuth 需要账号体系与密钥存储，
 * 超出本工具「无后端密钥」的架构边界，手动上传是刻意选择的路径。
 *
 * 兼容：英文列名（Query/Clicks/Impressions/CTR/Position、Page）
 * 与中文列名（查询/点击次数/展示次数/位置、网页）；逗号与制表符分隔；
 * CTR 为百分比字符串或小数；跳过空行与汇总行；Excel (.xlsx) 见 parseGscFromXlsx。
 */

import { parseXlsxGrids } from "./xlsx.js";

/* ───────────── CSV / TSV 解析（处理引号字段与转义） ───────────── */

export function splitTable(text) {
  const s = String(text || "").replace(/^\uFEFF/, ""); // 去 BOM
  // 分隔符判定看前 5 行而不是只看首行：GSC 导出（尤其钻取表）可能带标题行，
  // 首行不含分隔符会把整个文件解析成一列。按出现次数判定，Tab 严格多于逗号才算 TSV。
  const probe = s.split(/\r?\n/).slice(0, 5).join("\n");
  const dialect = probe.split("\t").length > probe.split(",").length ? "\t" : ",";
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inQuotes) {
      if (ch === '"') {
        if (s[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === dialect) {
      row.push(field); field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && s[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return { rows, dialect };
}

const CANON = {
  "query": "query", "查询": "query", "查询词": "query", "search query": "query", "top queries": "query",
  "page": "page", "网页": "page", "页面": "page", "top pages": "page",
  "clicks": "clicks", "click": "clicks", "点击": "clicks", "点击次数": "clicks", "点击量": "clicks",
  "impressions": "impressions", "impression": "impressions", "展示": "impressions", "展示次数": "impressions", "曝光": "impressions", "曝光次数": "impressions",
  "ctr": "ctr", "点击率": "ctr",
  "position": "position", "排名": "position", "位置": "position", "平均排名": "position", "平均排名位置": "position"
};

function canonCol(name) {
  const k = String(name || "").trim().toLowerCase().replace(/\s+/g, " ");
  return CANON[k] || null;
}

function num(v) {
  if (v == null) return null;
  const t = String(v).trim();
  if (!t) return null;
  if (/%$/.test(t)) {
    const p = parseFloat(t.replace(/,/g, ""));
    return isNaN(p) ? null : p / 100;
  }
  const n = parseFloat(t.replace(/,/g, ""));
  return isNaN(n) ? null : n;
}

const TOTALS_KEY = /^(totals?|总计|合计)$/i;

/**
 * 解析 GSC 导出表格（CSV/TSV 文本路径）。
 * 返回 { kind: "query" | "page" | null, rows: [{key,clicks,impressions,ctr,position}], skipped, dialect }
 */
export function parseGscTable(text) {
  const { rows, dialect } = splitTable(text);
  return { ...gscFromGrid(rows), dialect };
}

/**
 * 网格 → GSC 记录（CSV 文本与 XLSX 工作表共用）。
 * 返回 { kind, rows, skipped, reason }；reason: empty / no-header / no-dimension / no-rows / null
 */
function gscFromGrid(rows) {
  if (!rows.length) return { kind: null, rows: [], skipped: 0, reason: "empty" };

  let header = null;
  for (const r of rows) {
    const mapped = r.map(canonCol);
    const hits = mapped.filter(Boolean).length;
    if (hits >= 3 && (mapped.includes("query") || mapped.includes("page")) && mapped.includes("clicks")) {
      header = mapped;
      break;
    }
  }
  if (!header) return { kind: null, rows: [], skipped: 0, reason: "no-header" };

  const kind = header.includes("query") ? "query" : (header.includes("page") ? "page" : null);
  if (!kind) return { kind: null, rows: [], skipped: rows.length, reason: "no-dimension" };

  const out = [];
  let skipped = 0;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const mapped = r.map(canonCol);
    // 跳过表头行（可能出现多次）与非数据行
    if (mapped.filter(Boolean).length >= 3 && (mapped.includes("query") || mapped.includes("page"))) continue;
    const obj = {};
    let hasKey = false;
    for (let c = 0; c < header.length && c < r.length; c++) {
      if (!header[c]) continue;
      if (header[c] === "query" || header[c] === "page") {
        const val = String(r[c] || "").trim();
        if (!val || TOTALS_KEY.test(val)) { hasKey = false; break; }
        obj.key = val;
        hasKey = true;
      } else {
        obj[header[c]] = num(r[c]);
      }
    }
    if (!hasKey || obj.clicks == null || obj.impressions == null) { skipped++; continue; }
    if (obj.ctr == null && obj.clicks != null && obj.impressions > 0) obj.ctr = obj.clicks / obj.impressions;
    out.push(obj);
  }
  return { kind, rows: out, skipped, reason: out.length ? null : "no-rows" };
}

/**
 * XLSX（GSC「下载 Excel」导出或另存的 .xlsx）→ GSC 记录。
 * 逐工作表尝试识别 GSC 列头（Excel 导出常带图表/标题页），取第一个出数据的表；
 * 全部失败时返回最有诊断价值的结果（识别到列头但无数据 → no-dimension，否则 no-header）。
 * 返回结构与 parseGscTable 一致，另带 sheet（来源工作表名，如 sheet2）。
 */
export async function parseGscFromXlsx(buffer) {
  const { grids, reason } = await parseXlsxGrids(buffer);
  if (reason) return { kind: null, rows: [], skipped: 0, dialect: "xlsx", reason };
  let headerSeen = null;
  for (const g of grids) {
    const parsed = gscFromGrid(g.rows);
    if (parsed.kind && parsed.rows.length) return { ...parsed, dialect: "xlsx", sheet: g.name };
    if (!headerSeen && parsed.reason === "no-dimension") headerSeen = parsed;
  }
  return headerSeen || { kind: null, rows: [], skipped: 0, dialect: "xlsx", reason: "no-header" };
}

/* ───────────── 分析 ───────────── */

/**
 * rows → 汇总 + Top 列表 + 机会词。
 * 机会词判定（可解释的规则，不搞玄学打分）：
 *   - 排名 5–20 且曝光 ≥ 50（进不了首页 / 刚在首页边缘，最值得推）
 *   - 或曝光 ≥ 100 且零点击（有展示无点击，标题/描述/相关性与排名不符）
 */
export function analyzeGsc(parsed) {
  const rows = (parsed && parsed.rows) || [];
  const kind = parsed?.kind || null;
  if (!rows.length) {
    return { kind, totals: { clicks: 0, impressions: 0, avgCtr: null, avgPosition: null }, topClicks: [], topImpressions: [], opportunities: [] };
  }

  let clicks = 0, impressions = 0, wPos = 0, wPosN = 0;
  for (const r of rows) {
    clicks += r.clicks || 0;
    impressions += r.impressions || 0;
    if (r.position != null && r.impressions > 0) { wPos += r.position * r.impressions; wPosN += r.impressions; }
  }
  const totals = {
    clicks,
    impressions,
    avgCtr: impressions > 0 ? clicks / impressions : null,
    avgPosition: wPosN > 0 ? wPos / wPosN : null
  };

  const byClicks = [...rows].sort((a, b) => (b.clicks || 0) - (a.clicks || 0) || (b.impressions || 0) - (a.impressions || 0));
  const byImpressions = [...rows].sort((a, b) => (b.impressions || 0) - (a.impressions || 0));

  const opportunities = rows
    .map((r) => {
      let reason = null;
      if ((r.position ?? 99) >= 5 && (r.position ?? 0) <= 20 && (r.impressions || 0) >= 50) {
        reason = `平均排名 ${r.position.toFixed(1)}，就在首页边缘，推进首页能显著提高点击`;
      } else if ((r.impressions || 0) >= 100 && (r.clicks || 0) === 0) {
        reason = `曝光 ${r.impressions} 次却零点击，标题与描述的相关性或吸引力需要复核`;
      }
      return reason ? { ...r, reason } : null;
    })
    .filter(Boolean)
    .sort((a, b) => (b.impressions || 0) - (a.impressions || 0))
    .slice(0, 10);

  return {
    kind,
    totals,
    topClicks: byClicks.slice(0, 10),
    topImpressions: byImpressions.slice(0, 10),
    opportunities
  };
}
