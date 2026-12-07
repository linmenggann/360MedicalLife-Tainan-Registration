// 讀 xlsx（不需外部套件）：readWorkbook(path) → { 分頁名稱: [[{ v, t }]] }
const fs = require('fs'), zlib = require('zlib');
function entries(b) {
  let eocd = b.length - 22; while (b.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  const n = b.readUInt16LE(eocd + 10); let p = b.readUInt32LE(eocd + 16); const out = {};
  for (let i = 0; i < n; i++) {
    const method = b.readUInt16LE(p + 10), csize = b.readUInt32LE(p + 20), nl = b.readUInt16LE(p + 28), xl = b.readUInt16LE(p + 30), cl = b.readUInt16LE(p + 32), off = b.readUInt32LE(p + 42);
    const name = b.toString('utf8', p + 46, p + 46 + nl);
    const lnl = b.readUInt16LE(off + 26), lxl = b.readUInt16LE(off + 28);
    const data = b.subarray(off + 30 + lnl + lxl, off + 30 + lnl + lxl + csize);
    out[name] = method === 8 ? zlib.inflateRawSync(data) : data;
    p += 46 + nl + xl + cl;
  }
  return out;
}
const dec = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#10;/g, '\n').replace(/&amp;/g, '&');
const colIdx = ref => { const l = ref.match(/^[A-Z]+/)[0]; let n = 0; for (const c of l) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };
function readWorkbook(file) {
  const z = entries(fs.readFileSync(file));
  const ss = []; const sst = (z['xl/sharedStrings.xml'] || '').toString();
  for (const m of sst.matchAll(/<si>([\s\S]*?)<\/si>/g)) ss.push(dec([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(x => x[1]).join('')));
  const wb = z['xl/workbook.xml'].toString(), rels = z['xl/_rels/workbook.xml.rels'].toString();
  const sheets = [...wb.matchAll(/<sheet [^>]*name="([^"]+)"[^>]*r:id="([^"]+)"/g)].map(m => ({ name: dec(m[1]), target: (rels.match(new RegExp('Id="' + m[2] + '"[^>]*Target="([^"]+)"')) || rels.match(new RegExp('Target="([^"]+)"[^>]*Id="' + m[2] + '"')))[1] }));
  const result = {};
  for (const s of sheets) {
    const xml = z['xl/' + s.target.replace(/^\/?xl\//, '')].toString();
    const rows = [];
    for (const r of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
      const row = [];
      for (const c of r[1].matchAll(/<c r="([A-Z]+\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const t = (c[2].match(/t="(\w+)"/) || [])[1], body = c[3] || '';
        let v = (body.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
        if (t === 's') v = ss[Number(v)]; else if (t === 'inlineStr') v = dec([...body.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(x => x[1]).join('')); else if (v != null) v = dec(v);
        row[colIdx(c[1])] = { v: v == null ? '' : v, t: t || 'n' };
      }
      rows.push(row);
    }
    result[s.name] = rows;
  }
  return result;
}
/** 分頁 → [{ 表頭: 值 }]（略過姓名空白的列） */
function records(wb, sheet) {
  const rows = wb[sheet]; if (!rows) throw new Error('找不到分頁：' + sheet);
  const h = rows[0].map(c => c ? String(c.v).trim() : '');
  return rows.slice(1).map(r => { const o = {}; h.forEach((k, i) => { if (k) o[k] = r[i] ? r[i].v : ''; }); return o; }).filter(o => String(o['姓名'] || '').trim());
}
module.exports = { readWorkbook, records };
