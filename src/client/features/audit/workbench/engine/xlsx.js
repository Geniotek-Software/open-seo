/**
 * 最小 XLSX 读取器（零依赖，解压用浏览器/Node 原生 DecompressionStream）
 *
 * xlsx 本体是一个 zip 包：xl/sharedStrings.xml 存共享字符串表，
 * xl/worksheets/sheetN.xml 存各工作表网格。这里只解这两类条目，
 * 输出二维字符串网格，由调用方（GSC / 关键词库）各自做「网格 → 记录」解析。
 *
 * 守卫：单文件 ≤ 8MB；只认 stored(0) 与 deflate(8) 两种压缩方式。
 * 不校验 CRC —— 目标是快速解析可信来源（用户自己导出的文件），坏包会自然
 * 落入「解压失败 / 网格为空」路径而非错误数据。
 */

export const MAX_XLSX_BYTES = 8 * 1024 * 1024; // 8MB

function u16(u8, p) { return u8[p] | (u8[p + 1] << 8); }
function u32(u8, p) { return (u8[p] | (u8[p + 1] << 8) | (u8[p + 2] << 16) | (u8[p + 3] << 24)) >>> 0; }

function findEocd(u8) {
  const floor = Math.max(0, u8.length - 66000); // 注释区最长 65535 + EOCD 22
  for (let i = u8.length - 22; i >= floor; i--) {
    if (u8[i] === 0x50 && u8[i + 1] === 0x4b && u8[i + 2] === 0x05 && u8[i + 3] === 0x06) return i;
  }
  return -1;
}

async function inflateRaw(u8) {
  const ds = new DecompressionStream("deflate-raw");
  const stream = new Blob([u8]).stream().pipeThrough(ds);
  const buf = await new Response(stream).arrayBuffer();
  return new Uint8Array(buf);
}

export function decodeEntities(s) {
  return String(s || "")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'").replace(/&amp;/g, "&");
}

/** 解析 sharedStrings.xml：<si> 内所有 <t> 拼接（兼容富文本分段 <r><t>）。 */
function parseSharedStrings(xml) {
  const out = [];
  const sis = xml.match(/<si(?:\s[^>]*)?>[\s\S]*?<\/si>|<si\/>/g) || [];
  for (const si of sis) {
    const ts = si.match(/<t(?:\s[^>]*)?>[\s\S]*?<\/t>/g) || [];
    let text = "";
    for (const t of ts) text += t.replace(/^<t(?:\s[^>]*)?>/, "").replace(/<\/t>$/, "");
    out.push(decodeEntities(text));
  }
  return out;
}

function colLetterToIndex(letters) {
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** 解析 worksheet XML → 二维网格（稀疏单元格补位）。 */
function parseSheetXml(xml, shared) {
  const rows = [];
  const rowRe = /<row(?:\s[^>]*)?>[\s\S]*?<\/row>|<row(?:\s[^>]*)?\/>/g;
  let rm;
  while ((rm = rowRe.exec(xml)) !== null) {
    const rowXml = rm[0];
    const cells = [];
    const cRe = /<c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cm;
    while ((cm = cRe.exec(rowXml)) !== null) {
      const attrs = cm[1] || "";
      const inner = cm[2] || "";
      const rM = /\br="([A-Z]+)\d+"/.exec(attrs);
      const tM = /\bt="(\w+)"/.exec(attrs);
      const colIdx = rM ? colLetterToIndex(rM[1]) : cells.length;
      let value = null;
      if (tM && tM[1] === "s") {
        const vM = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(inner);
        const idx = vM ? parseInt(vM[1], 10) : NaN;
        value = Number.isInteger(idx) ? (shared[idx] ?? "") : "";
      } else if (tM && tM[1] === "inlineStr") {
        const ts = inner.match(/<t(?:\s[^>]*)?>[\s\S]*?<\/t>/g) || [];
        value = decodeEntities(ts.map((t) => t.replace(/^<t(?:\s[^>]*)?>/, "").replace(/<\/t>$/, "")).join(""));
      } else {
        const vM = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(inner);
        value = vM ? decodeEntities(vM[1]) : null; // t="str" 公式串 / 数字 / 布尔：按原样文本
      }
      cells[colIdx] = value == null ? "" : String(value);
    }
    // 补齐稀疏洞，保持列对齐
    const dense = [];
    for (let i = 0; i < cells.length; i++) dense[i] = cells[i] ?? "";
    rows.push(dense);
  }
  return rows;
}

function naturalCmp(a, b) {
  return String(a).replace(/(\d+)/g, (m, d) => d.padStart(6, "0"))
    .localeCompare(String(b).replace(/(\d+)/g, (m, d) => d.padStart(6, "0")));
}

/**
 * XLSX（ArrayBuffer / Uint8Array）→ 全部工作表网格。
 *
 * @returns {Promise<{ grids: Array<{name: string, rows: string[][]}>, reason: string|null }>}
 *   grids 按工作簿内 sheet1 < sheet2 自然排序；reason: empty / too-large / bad-zip / no-worksheets
 */
export async function parseXlsxGrids(buffer) {
  try {
    const u8 = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer || 0);
    if (!u8.length) return { grids: [], reason: "empty" };
    if (u8.length > MAX_XLSX_BYTES) return { grids: [], reason: "too-large" };

    const eocd = findEocd(u8);
    if (eocd < 0) return { grids: [], reason: "bad-zip" };
    const cdOffset = u32(u8, eocd + 16);
    const cdCount = u16(u8, eocd + 10);

    const files = new Map(); // name -> { method, compSize, localOffset }
    let p = cdOffset;
    for (let i = 0; i < cdCount && p + 46 <= u8.length; i++) {
      if (u32(u8, p) !== 0x02014b50) break;
      const method = u16(u8, p + 10);
      const compSize = u32(u8, p + 20);
      const nameLen = u16(u8, p + 28);
      const extraLen = u16(u8, p + 30);
      const commentLen = u16(u8, p + 32);
      const localOffset = u32(u8, p + 42);
      const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nameLen));
      files.set(name, { method, compSize, localOffset });
      p += 46 + nameLen + extraLen + commentLen;
    }
    if (!files.size) return { grids: [], reason: "bad-zip" };

    const readFile = async (name) => {
      const f = files.get(name);
      if (!f) return null;
      // 本地头里的 name/extra 长度以 local header 为准（可能与中央目录不同）
      if (u32(u8, f.localOffset) !== 0x04034b50) return null;
      const lNameLen = u16(u8, f.localOffset + 26);
      const lExtraLen = u16(u8, f.localOffset + 28);
      const start = f.localOffset + 30 + lNameLen + lExtraLen;
      const raw = u8.subarray(start, start + f.compSize);
      if (f.method === 0) return raw;
      if (f.method === 8) return inflateRaw(raw);
      return null;
    };

    let shared = [];
    const sharedXml = await readFile("xl/sharedStrings.xml");
    if (sharedXml) shared = parseSharedStrings(new TextDecoder().decode(sharedXml));

    const grids = [];
    const sheetNames = [...files.keys()].filter((n) => /^xl\/worksheets\/sheet\d*\.xml$/.test(n)).sort(naturalCmp);
    for (const name of sheetNames) {
      const xmlBuf = await readFile(name);
      if (!xmlBuf) continue;
      const rows = parseSheetXml(new TextDecoder().decode(xmlBuf), shared);
      grids.push({ name: name.replace(/^xl\/worksheets\//, "").replace(/\.xml$/, ""), rows });
    }
    return { grids, reason: grids.length ? null : "no-worksheets" };
  } catch {
    return { grids: [], reason: "bad-zip" };
  }
}
