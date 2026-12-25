// 相模原市: research/ の写し (市公式 HTML 表をクラウドブラウザのアクセシビリティツリーから写したもの) を読む。
// 表の行は「町名・大字 | 資源 | プラスチック | ペットボトル・有害ごみ | 燃やすしかないごみ（一般ごみ） | 所管事業所」。
// 知らない形の行・曜日は throw する (読み飛ばさない)。
import { DAY_JA } from '../../_lib/jp.mjs';

const OFFICES = new Set(['橋本台環境事業所', '麻溝台環境事業所', '津久井クリーンセンター']);
const HEADER = '# 列: 町名・大字 | 資源 | プラスチック | ペットボトル・有害ごみ | 燃やすしかないごみ（一般ごみ） | 所管事業所';

// "水曜日" → ['WE'] / "月曜日・木曜日" → ['MO','TH']。それ以外の表記は throw。
export function parseDays(cell, want) {
  const parts = cell.split('・');
  const days = parts.map((p) => {
    const m = p.match(/^([日月火水木金土])曜日$/);
    if (!m) throw new Error(`曜日を読めない: "${cell}"`);
    return DAY_JA[m[1]];
  });
  if (new Set(days).size !== days.length) throw new Error(`曜日の重複: "${cell}"`);
  if (want && days.length !== want) throw new Error(`曜日の数が ${want} でない: "${cell}"`);
  return days;
}

// 町名セル → { label, base, qualifier, wardOnly, chomes, marks }
//   「淵野辺1～4丁目【注1】」→ base 淵野辺, chomes [1,2,3,4], marks ['注1']
//   「太井（金丸、根本以外）」→ base 太井, qualifier '金丸、根本以外'
//   「下九沢（緑区のみ）」 → base 下九沢, wardOnly '緑区'
export function parseTown(cell) {
  let s = cell.trim();
  const marks = [];
  s = s.replace(/[ 　]*【(注\d+)】/g, (_, m) => { marks.push(m); return ''; }).trim();
  if (/[【】]/.test(s)) throw new Error(`注記の形を読めない: "${cell}"`);
  let qualifier = null, wardOnly = null;
  const q = s.match(/^(.+?)（(.+)）$/);
  if (q) {
    s = q[1];
    const w = q[2].match(/^(緑区|中央区|南区)のみ$/);
    if (w) wardOnly = w[1]; else qualifier = q[2];
  }
  if (/[（）()]/.test(s)) throw new Error(`括弧の形を読めない: "${cell}"`);
  let chomes = [];
  const c = s.match(/^(.+?)(\d+(?:[～・]\d+)*)丁目$/);
  if (c) {
    s = c[1];
    for (const part of c[2].split('・')) {
      const r = part.match(/^(\d+)～(\d+)$/);
      if (r) { for (let i = +r[1]; i <= +r[2]; i++) chomes.push(i); } else chomes.push(+part);
    }
  } else if (/\d/.test(s)) throw new Error(`数字の形を読めない: "${cell}"`);
  const label = cell.replace(/[ 　]*【注\d+】/g, '').trim();
  return { label, base: s, qualifier, wardOnly, chomes, marks };
}

// 区ページの写し全体 → { url, rows, notes }
export function parseWardText(text) {
  const lines = text.split('\n');
  const src = lines.find((l) => l.startsWith('# 出典: '));
  if (!src) throw new Error('出典の行が無い');
  if (!lines.includes(HEADER)) throw new Error('列の見出しが想定と違う');
  const url = src.slice('# 出典: '.length).trim();
  const rows = [];
  const notes = {};
  let inNotes = false;
  for (const raw of lines) {
    const l = raw.trimEnd();
    if (!l || l.startsWith('# ')) continue;
    if (l === '## 注記') { inNotes = true; continue; }
    if (inNotes) {
      const m = l.match(/^【(注\d+)】(.+)$/);
      if (!m) throw new Error(`注記の行を読めない: "${l}"`);
      notes[m[1]] = m[2];
      continue;
    }
    if (/^## 「.」から始まる地区$/.test(l)) continue;
    const cells = l.split(' | ');
    if (cells.length !== 6) throw new Error(`列の数が 6 でない: "${l}"`);
    const [town, shigen, pla, petYugai, burn, office] = cells;
    if (!OFFICES.has(office)) throw new Error(`知らない所管事業所: "${office}"`);
    const t = parseTown(town);
    rows.push({
      ...t,
      shigen: parseDays(shigen, 1),
      pla: parseDays(pla, 1),
      petYugai: parseDays(petYugai, 1),
      burn: parseDays(burn, 2),
      office,
    });
  }
  for (const r of rows) for (const m of r.marks) if (!notes[m]) throw new Error(`${r.label}: ${m} の本文が無い`);
  return { url, rows, notes };
}

// 夜間収集地区ページの写し → [{ district, range, parts:[{base, chomes}], burn, shigen, pla, petYugai }]
//   範囲「上溝3～7丁目の一部」「松が枝町の一部、相南4丁目の一部」
export function parseNightText(text) {
  const out = [];
  for (const l of text.split('\n')) {
    if (!l || l.startsWith('#') || !l.includes(' | ')) continue;
    const cells = l.split(' | ');
    if (cells.length !== 6) throw new Error(`夜間: 列の数が 6 でない: "${l}"`);
    const [district, range, burn, shigen, pla, petYugai] = cells;
    const parts = range.split('、').map((p) => {
      const m = p.match(/^(.+?)の一部$/);
      if (!m) throw new Error(`夜間: 範囲を読めない: "${p}"`);
      const t = parseTown(m[1]);
      return { base: t.base, chomes: t.chomes, text: p };
    });
    out.push({ district, range, parts,
      burn: parseDays(burn, 2), shigen: parseDays(shigen, 1), pla: parseDays(pla, 1), petYugai: parseDays(petYugai, 1) });
  }
  if (!out.length) throw new Error('夜間: 行が無い');
  return out;
}
