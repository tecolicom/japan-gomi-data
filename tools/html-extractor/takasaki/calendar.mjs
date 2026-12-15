// 年間収集カレンダー (PDF) の読み取りと、町内会名を突き合わせるための正規化。
// build (下和田町五丁目の補い) と verify が使う。
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { findPython } from '../../_lib/python.mjs';
import { HERE, CACHE } from './sources.mjs';
import { DOW_JA } from './rules.mjs';

const py = findPython(['pdfplumber']);
export const calGrid = (mode, file) =>
  JSON.parse(execFileSync(py, [join(HERE, 'cal_grid.py'), mode, join(CACHE, file)], { encoding: 'utf8', maxBuffer: 1 << 24 }));

// 「1・3月曜」→ { occurrences: [1,3], day: 'MO' }
export function parseLabel(s) {
  const m = /^([1-5])・([1-5])([月火水木金])曜$/.exec(s);
  if (!m) throw new Error(`カレンダーの「${s}」を読めない`);
  return { occurrences: [Number(m[1]), Number(m[2])], day: DOW_JA[m[3]] };
}

// 高崎地域のカレンダーは「鞘」の字がフォントの外字で (cid:7708) と出る (画像で確かめた)
const GLYPHS = { '(cid:7708)': '鞘' };
const QUAL = /(県道|国道|市道|JR|主要地方道|[^、（）]{2}小学校区$)/; // 小学校名はどれも 2 字 (佐野・城南・北部・六郷・寺尾・乗附・西部・八幡・片岡)

// カレンダーの町内会名の行 → 突き合わせの鍵の集合
//   「江木町(4)県道前橋・高崎線の東側」→ 江木町（4） (道路・線路・小学校区で分ける但し書きは鍵に入れない)
//   「八千代町(一丁目・二丁目・三丁目・四丁目)」→ 八千代町一丁目 …
export function calendarKeys(lines) {
  let s = lines.join('、');
  for (const [k, v] of Object.entries(GLYPHS)) s = s.split(k).join(v);
  s = s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/\s+/g, '').replace(/\(/g, '（').replace(/\)/g, '）').replace(/·/g, '・')
    .replace(/、+/g, '、').replace(/^、|、$/g, '');
  const keys = new Set();
  let base = null;
  for (let tok of s.split('、')) {
    let m;
    if ((m = /^（([^（）]+)）$/.exec(tok))) {
      if (!base) throw new Error(`「${tok}」の町名が分からない`);
      keys.add(`${base}（${m[1]}）`);
      continue;
    }
    tok = tok.replace(/^(.+?）)(.+)$/, (all, a, b) => (QUAL.test(b) ? a : all)); // 「(4)県道…」の但し書き
    m = /^([^（）]+?)(?:（([^（）]+)）)?$/.exec(tok);
    if (!m) throw new Error(`カレンダーの「${tok}」を読めない`);
    let [, head, paren] = m;
    const q = QUAL.exec(head);
    if (q && q.index > 0) head = head.slice(0, q.index); // 「和田多中町佐野小学校区」「上小塙町北部小学校区」
    base = head;
    if (paren && /丁目/.test(paren)) {
      for (const c of paren.split('・')) keys.add(`${head}${c.replace(/^ー/, '一')}`);
    } else keys.add(paren ? `${head}（${paren}）` : head.replace(/ー丁目$/, '一丁目'));
  }
  return keys;
}

// 5492.html の area (splitNames の結果) → 鍵の集合
//   「江木町（4・主要地方道　前橋高崎線の東側）」→ 江木町（4）、「栄町（主要地方道…より西側）」→ 栄町
//   note の「〜を含む」の〜も鍵にする (カレンダーは「大沢町、大利根団地」と別に書く)
export function tableKeys(a) {
  const keys = new Set();
  const m = /^([^（）]+)(?:（(.+)）)?$/.exec(a.name);
  if (!m) throw new Error(`表の「${a.name}」を読めない`);
  const [, head, paren] = m;
  if (!paren) keys.add(head);
  else if (/^(主要地方道|国道|市道|JR|住居表示|上記以外)/.test(paren)) keys.add(head);
  else keys.add(`${head}（${paren.split('・')[0]}）`);
  const inc = /^(.+)を含む$/.exec(a.note ?? '');
  if (inc) for (const x of inc[1].split('、')) keys.add(x);
  return keys;
}
