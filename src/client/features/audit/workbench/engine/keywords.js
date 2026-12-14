/**
 * 关键词库手动上传（零密钥路径）
 *
 * 与 GSC 上传同一口径：文件只在本机浏览器内解析，不上传任何服务器。
 * 支持 .xlsx（Excel 工作簿）/ .csv / .tsv / .txt / .html / .htm。
 *
 * 设计边界（诚实工程）：
 *  - XLSX 解析是自研的 minimal zip reader（EOCD → 中央目录 → 逐条目解压），
 *    只读取 sharedStrings.xml 与 worksheets —— 不引入任何第三方库，
 *    解压走浏览器原生的 DecompressionStream("deflate-raw")（Chrome 80+ / Node 18+）。
 *    它覆盖常规关键词导出（单工作簿、普通单元格），不是完整 OOXML 实现：
 *    日期/公式样式/多级共享公式等场景不在支持范围，遇到时按普通文本处理或跳过。
 *  - 覆盖检测的口径是「去空白后的短语子串出现」，与引用校验共用
 *    normalizeForMatch 的单一实现 —— 不做分词、不做语义匹配，
 *    结论是可人工验证的「这个词（连写）是否出现在本页文本/标题里」。
 */

import { splitTable } from "./gsc.js";
import { normalizeForMatch } from "./html.js";
import { parseXlsxGrids } from "./xlsx.js";

/* ───────────── 公共：清洗与列选择 ───────────── */

const MAX_WORDS = 500;      // 关键词库上限：超出截断并如实提示
const MIN_LEN = 2;          // 单字符词噪声过大（英文单字母无意义）
const MAX_LEN = 50;

// 表头识别：整格匹配（trim 后）。中英文常见列名都算。
const KEY_HEADER_RE =
  /^(关键词|关键字|核心词|主关键词|焦点关键词|关键词库|词|词库|查询词|搜索词|keyword|keywords|query|queries|search\s*quer(?:y|ies)|search\s*terms?|terms?|focus\s*keyword)$/i;

// 明确不是关键词的表头/汇总词（出现在数据格里时丢弃）
const STOPWORDS_RE = /^(关键词|关键字|关键词库|词库|查询词|搜索词|keyword|keywords|search\s*terms?|总计|合计|totals?)$/i;

// 序号前缀：「1.」「1、」「(1)」「（1）」「-」等。
// 「1、」后不要求空格（中文习惯）；「1.」「1)」后必须有空格，
// 否则会把「1.5万搜索量」错剥成「5万搜索量」。
const INDEX_PREFIX_RE = /^\s*(?:[-•*·—]+\s+|[（(]\d{1,3}[）)]\s*|\d{1,3}、\s*|\d{1,3}[.)]\s+)/;
const QUOTE_RE = /^["'“”‘’「『」』]+|["'“”‘’」』]+$/g;

export function decodeEntities(s) {
  return String(s || "")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => { try { return String.fromCodePoint(parseInt(h, 16)); } catch { return ""; } })
    .replace(/&#(\d+);/g, (_, d) => { try { return String.fromCodePoint(parseInt(d, 10)); } catch { return ""; } })
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/gi, "'")
    .replace(/&amp;/gi, "&");
}

/** 单条关键词清洗：剥序号/引号、折叠空白、长度过滤、丢弃表头词。返回 null 表示丢弃。 */
export function cleanOneKeyword(raw) {
  let s = decodeEntities(String(raw ?? ""));
  s = s.replace(/<[^>]*>/g, " ");          // 防富文本残片
  s = s.replace(INDEX_PREFIX_RE, "");
  s = s.replace(QUOTE_RE, "");
  s = s.replace(/\s+/g, " ").trim();
  if (!s) return null;
  if (s.length < MIN_LEN || s.length > MAX_LEN) return null;
  if (STOPWORDS_RE.test(s)) return null;
  // 纯数字 / 纯标点：不是关键词（搜索量、排名、序号列混入）
  if (/^[\d\s.,%：:、.\/-]+$/.test(s)) return null;
  return s;
}

/**
 * 列表 → 清洗 + 去重 + 截断。
 * 去重键：小写化（英文大小写变体合并）；中文不受影响。
 */
export function cleanKeywords(list) {
  const seen = new Set();
  const words = [];
  let skipped = 0;
  for (const raw of list || []) {
    const w = cleanOneKeyword(raw);
    if (!w) { skipped++; continue; }
    const key = w.toLowerCase();
    if (seen.has(key)) { skipped++; continue; }
    seen.add(key);
    words.push(w);
  }
  let truncated = 0;
  const finalWords = words.slice(0, MAX_WORDS);
  truncated = words.length - finalWords.length;
  return { words: finalWords, skipped, truncated };
}

/**
 * 从二维网格里选出「关键词列」。
 * 1) 前 10 行内找整格命中 KEY_HEADER_RE 的表头行 → 用该列；
 * 2) 否则启发式：统计每列「非空且非纯数字」的单元格数，取最多的列（并列取最左）——
 *    关键词列是文本列，搜索量/排名列几乎全是数字。
 */
export function pickKeywordColumn(rows, maxScan = 50) {
  const grid = rows.map((r) => (Array.isArray(r) ? r : [r]));
  for (let r = 0; r < Math.min(grid.length, 10); r++) {
    const idx = grid[r].findIndex((c) => KEY_HEADER_RE.test(String(c ?? "").trim()));
    if (idx >= 0) return { headerRow: r, col: idx };
  }
  const scan = grid.slice(0, maxScan);
  const colCount = scan.reduce((m, r) => Math.max(m, r.length), 0);
  let best = 0, bestScore = -1;
  for (let c = 0; c < colCount; c++) {
    let score = 0;
    for (const r of scan) {
      const v = String(r[c] ?? "").trim();
      if (v && !/^-?[\d.,%\s：:、.\/]+$/.test(v)) score++;
    }
    if (score > bestScore) { bestScore = score; best = c; }
  }
  return { headerRow: null, col: best };
}

/** 网格 → 关键词列表（CSV / HTML 表格 / XLSX 共用）。 */
function keywordsFromGrid(rows) {
  const grid = rows.map((r) => (Array.isArray(r) ? r : [r]));
  if (!grid.length) return { words: [], skipped: 0, truncated: 0, reason: "empty" };
  const { headerRow, col } = pickKeywordColumn(grid);
  const headerCells = headerRow != null ? grid[headerRow] : null;
  const raw = [];
  let skipped = 0;
  for (let r = 0; r < grid.length; r++) {
    if (headerRow != null && r === headerRow) continue;
    const cell = String(grid[r][col] ?? "").trim();
    if (!cell) { skipped++; continue; }
    // 二次防御：数据格里出现表头词 / 汇总行时跳过
    if (KEY_HEADER_RE.test(cell) || STOPWORDS_RE.test(cell)) { skipped++; continue; }
    raw.push(cell);
  }
  const cleaned = cleanKeywords(raw);
  // 网格级 skipped（空格/表头词/汇总行）与清洗级 skipped（超长/纯数字/重复）合并
  return { ...cleaned, skipped: skipped + cleaned.skipped, reason: cleaned.words.length ? null : "no-rows", headerCells };
}

/* ───────────── 1. CSV / TSV / TXT ───────────── */

/** CSV/TSV：复用 GSC 的引号感知解析；txt（无分隔符单列文本）天然兼容。 */
export function parseKeywordsFromCsv(text) {
  const { rows } = splitTable(text);
  const grid = keywordsFromGrid(rows);
  return { ...grid, source: "csv" };
}

/* ───────────── 2. HTML ───────────── */

/**
 * HTML 关键词库：优先 <table>（选列逻辑与 CSV 一致），
 * 其次 <li> 列表，最后按纯文本行兜底。
 * 不用 DOMParser —— 本模块需要在 Node 测试环境同样可运行，
 * 正则抽取对「表格/列表型关键词库」这一受限形态是足够的。
 */
export function parseKeywordsFromHtml(text) {
  const s = String(text || "");
  let raw = [];

  const tableM = /<table[\s>][\s\S]*?<\/table>/i.exec(s);
  if (tableM) {
    const tbl = tableM[0];
    const trs = tbl.match(/<tr[\s\S]*?<\/tr>/gi) || [];
    const rows = trs.map((tr) => {
      const cells = tr.match(/<(?:td|th)[^>]*>([\s\S]*?)<\/(?:td|th)>/gi) || [];
      return cells.map((c) => decodeEntities(c.replace(/^<(?:td|th)[^>]*>/i, "").replace(/<\/(?:td|th)>$/i, "").replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim());
    });
    const grid = keywordsFromGrid(rows.filter((r) => r.length));
    if (grid.words.length) return { ...grid, source: "html", reason: grid.reason === "empty" ? "no-rows" : grid.reason };
  }

  const lis = s.match(/<li[^>]*>([\s\S]*?)<\/li>/gi);
  if (lis && lis.length) {
    raw = lis.map((li) => li.replace(/^<li[^>]*>/i, "").replace(/<\/li>$/i, "").replace(/<[^>]*>/g, " "));
  } else {
    // 兜底：整页去标签后按行
    const body = /<body[^>]*>([\s\S]*?)<\/body>/i.exec(s);
    const txt = decodeEntities((body ? body[1] : s).replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]*>/g, "\n"));
    raw = txt.split(/\n+/);
  }
  const cleaned = cleanKeywords(raw);
  return { ...cleaned, source: "html", reason: cleaned.words.length ? null : "no-rows" };
}

/* ───────────── 3. XLSX（通用读取器见 lib/xlsx.js） ───────────── */

/**
 * XLSX → 关键词列表。
 * 逐工作表尝试选列，取第一个解析出关键词的表（按 sheet1 < sheet2 自然排序）。
 */
export async function parseKeywordsFromXlsx(buffer) {
  const fail = (reason) => ({ words: [], skipped: 0, truncated: 0, reason, source: "xlsx" });
  const { grids, reason } = await parseXlsxGrids(buffer);
  if (reason) return fail(reason);
  for (const g of grids) {
    const grid = keywordsFromGrid(g.rows);
    if (grid.words.length) return { ...grid, source: "xlsx", sheet: g.name };
  }
  // 有工作表但没出词（如整个簿只有数字列）
  return fail(grids.length ? "no-rows" : "no-worksheets");
}

/* ───────────── 4. 覆盖检测 ───────────── */

function countOccurrences(hay, needle) {
  if (!needle) return 0;
  let n = 0, i = 0;
  while ((i = hay.indexOf(needle, i)) !== -1) { n++; i += needle.length; }
  return n;
}

/**
 * 关键词覆盖检测。
 * 口径：normalizeForMatch（去全部空白）后做子串匹配 —— 与引用校验共用
 * 同一个归一化实现，结论可用「在页面里搜这个词（连写）」人工复核。
 *
 * @returns {{ total, covered, coverageRate, missing, items, hitTitle, hitH1, hitHeadings, hitDescription }}
 */
export function analyzeKeywordCoverage(doc, words) {
  const list = (words || []).map(String);
  const normText = normalizeForMatch(doc?.text || "");
  const title = doc?.head?.title || "";
  const descMeta = (doc?.head?.metas || []).find((m) => String(m?.name || "").toLowerCase() === "description");
  const desc = descMeta?.content || "";
  const h1 = (doc?.headings || []).filter((h) => h.level === 1).map((h) => h.text).join("\n");
  const headings = (doc?.headings || []).filter((h) => h.level >= 1 && h.level <= 3).map((h) => h.text).join("\n");

  const normTitle = normalizeForMatch(title);
  const normDesc = normalizeForMatch(desc);
  const normH1 = normalizeForMatch(h1);
  const normHeadings = normalizeForMatch(headings);

  const items = list.map((word) => {
    const norm = normalizeForMatch(word);
    const textCount = countOccurrences(normText, norm);
    const inTitle = !!norm && normTitle.includes(norm);
    const inH1 = !!norm && normH1.includes(norm);
    const inHeadings = !!norm && normHeadings.includes(norm);
    const inDescription = !!norm && normDesc.includes(norm);
    return { word, textCount, inTitle, inH1, inHeadings, inDescription, covered: textCount > 0 || inTitle || inHeadings };
  });

  const covered = items.filter((it) => it.covered);
  return {
    total: items.length,
    covered: covered.length,
    coverageRate: items.length ? covered.length / items.length : null,
    missing: items.filter((it) => !it.covered).map((it) => it.word),
    items,
    hitTitle: items.filter((it) => it.inTitle).length,
    hitH1: items.filter((it) => it.inH1).length,
    hitHeadings: items.filter((it) => it.inHeadings && !it.inH1).length,
    hitDescription: items.filter((it) => it.inDescription).length
  };
}
