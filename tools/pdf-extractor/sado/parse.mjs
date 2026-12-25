// 佐渡市の案内ページと PDF (extract.py の出力) を解釈する。未対応の表記は throw する。
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { HERE, BASE, DISTRICTS, LEGEND, NO_SCHEDULE, CELL_TOKENS, YEAREND_TEXT } from './sources.mjs';

const z2h = (s) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
const strip = (s) => s.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const DOW = { '日': 'SU', '月': 'MO', '火': 'TU', '水': 'WE', '木': 'TH', '金': 'FR', '土': 'SA' };

// 案内ページの地区の表 → [{name, id, town (旧市町村), pdfId, url, areasText}]
export function parseIndex(html) {
  const m = /<table[^>]*>([\s\S]*?)<\/table>/.exec(html);
  if (!m) throw new Error('案内ページに地区の表が無い');
  const rows = [...m[1].matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((r) => r[1]);
  if (!/地区の範囲/.test(rows[0])) throw new Error('地区の表の見出しが想定と違う');
  const out = [];
  let town = null; // 旧市町村 (表の左の列。rowspan で複数の地区にかかる)
  for (const r of rows.slice(1)) {
    const tds = [...r.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((t) => t[1]);
    if (tds.length === 3) town = strip(tds[0]);
    else if (tds.length !== 2) throw new Error(`地区の表の行の列数が ${tds.length}: ${strip(r)}`);
    const link = tds.findIndex((t) => /attachment\/\d+\.pdf/.test(t));
    if (link < 0 || link !== tds.length - 2) throw new Error(`地区の表の行が想定と違う: ${strip(r)}`);
    const pdfId = /attachment\/(\d+)\.pdf/.exec(tds[link])[1];
    const name = strip(tds[link]).replace(/\s*\[PDFファイル／[\d.]+[KM]B\]\s*$/, '').trim();
    const id = DISTRICTS[name];
    if (!id) throw new Error(`地区名「${name}」が sources.mjs の DISTRICTS に無い`);
    out.push({ name, id, town, pdfId, url: `${BASE}/uploaded/attachment/${pdfId}.pdf`, areasText: strip(tds[link + 1]) });
  }
  const want = Object.keys(DISTRICTS);
  if (out.length !== want.length || out.some((d, i) => d.name !== want[i])) {
    throw new Error(`地区の並びが想定と違う: ${out.map((d) => d.name).join(' ')}`);
  }
  return out;
}

// 地区の範囲 (「夷本町、海岸通、…、浜田（国道沿い）」) → [{name, note?}]
// 括弧書きと「〜の一部」は area の note にする (同じ名前の area が別の地区にもあるので区別がつくように)
export function parseAreas(text, where) {
  return text.split('、').map((s) => {
    s = s.trim();
    let m;
    if ((m = /^([^（）]+)（([^（）]+)）$/.exec(s))) return { name: m[1], note: m[2] };
    if ((m = /^([^（）]+?)地区の一部$/.exec(s))) return { name: m[1], note: `${m[1]}地区の一部` };
    if ((m = /^([^（）]+?)の一部地区$/.exec(s))) return { name: m[1], note: `${m[1]}の一部地区` };
    if (/[（）()]/.test(s) || !s) throw new Error(`${where}: 地区の範囲の表記「${s}」が未対応`);
    return { name: s };
  });
}

// 凡例 → { category: spec }。spec は
//   { kind: 'weekly', days }                     毎週X・Y曜日
//   { kind: 'nth', days, occurrences, months? }  毎月第n・第m X曜日 / 年5回 (月の列挙) 第n X曜日
//   { kind: 'designated', months }               (月の列挙) の指定日
// remark には欄の残りの文 (「地域・団体で登録している所のみ。…」など) を入れる。
export function parseLegend(legend, where) {
  const out = {};
  const labels = legend.map((l) => l.label);
  const want = [...Object.keys(LEGEND), ...NO_SCHEDULE];
  if (labels.join() !== want.join()) throw new Error(`${where}: 凡例の品目が想定と違う: ${labels.join(' ')}`);
  for (const { label, text } of legend) {
    if (!LEGEND[label]) continue;
    const t = z2h(text);
    const c = t.replace(/\s+/g, '');
    let spec;
    let m;
    if ((m = /^(?:毎月)?毎週([月火水木金土])(?:・([月火水木金土]))?曜日$/.exec(c))) {
      spec = { kind: 'weekly', days: [m[1], m[2]].filter(Boolean).map((d) => DOW[d]) };
    } else if ((m = /^(?:毎月)?((?:第?\d・?)+)([月火水木金土])曜日(.*)$/.exec(c)) && !/年回/.test(c)) {
      const occ = m[1].split('・').map((x) => Number(x.replace('第', '')));
      spec = { kind: 'nth', days: [DOW[m[2]]], occurrences: occ, remark: m[3] || undefined };
    } else if ((m = /^5年回(.+)第(\d)([月火水木金土])曜日$/.exec(c))) {
      spec = { kind: 'nth', days: [DOW[m[3]]], occurrences: [Number(m[2])], months: monthsOf(t.split('第')[0].replace(/^5 年 回/, ''), where) };
    } else if ((m = /^(.+)の指定日(.*)$/.exec(c))) {
      spec = { kind: 'designated', months: monthsOf(t.split('の 指定日')[0].split('の指定日')[0], where), remark: m[2] || undefined };
    } else {
      throw new Error(`${where}: 凡例「${label}」の表記「${text}」が未対応`);
    }
    for (const cat of LEGEND[label]) out[cat] = spec;
  }
  return out;
}

// 「5 月・ 7 月・ 9 月 １1 月・ 3 月」「４ ６ ８ 月・ 月・ 月 １０ 12 月・ 月」→ [5,7,9,11,3]
// (後者は文字の位置がばらけて取れる。数字の語だけを拾う。年 5 回なので 5 個でなければ throw)
function monthsOf(s, where) {
  const nums = z2h(s).split(/\s+/).map((w) => /^(\d+)/.exec(w)).filter(Boolean).map((x) => Number(x[1]));
  if (nums.length !== 5 || nums.some((n) => n < 1 || n > 12)) throw new Error(`${where}: 凡例の月「${s}」が読めない`);
  return nums;
}

// マスの品目名 (「燃やす燃やさない古紙」) → category[]
export function cellCats(text, where) {
  let s = text;
  const cats = [];
  while (s) {
    const hit = CELL_TOKENS.find(([tok]) => s.startsWith(tok));
    if (!hit) throw new Error(`${where}: マスの品目名「${text}」の「${s}」が未対応`);
    for (const c of hit[1]) if (!cats.includes(c)) cats.push(c);
    s = s.slice(hit[0].length);
  }
  return cats;
}

const pad = (n) => String(n).padStart(2, '0');
// 月 (4〜3) → 年
const yearOf = (month) => (month >= 4 ? 2026 : 2027);
export const isoOf = (month, day) => `${yearOf(month)}-${pad(month)}-${pad(day)}`;

// 斜線で 2 つの日に分けたマス (8 月の 24/31 など) の注記。マスの色だけで品目を示すマスがあり、
// そのときは注記が品目を言う。ここに無い注記は throw する。
//   each: 注記 → { 日: category[] } (その日に「足す」品目)
const SPLIT_NOTES = [
  [/^※燃やさないは、24日のみ$/, {}],
  [/^※24日が「ペットボトル」31日が「空缶・空びん」$/, { 24: ['pet_bottle'], 31: ['beverage_can', 'glass_bottle'] }],
  [/^※古紙回収は、24日です。$/, { 24: ['paper'] }],
  [/^※粗大ごみ、発火性危険ごみは23日・24日です。$/, {}],
];

// extract.py の出力 → { events: {iso: category[]}, notes: [注記] }
// 斜線マスの品目: 上の日より上にある語 (dy < 0) は上の日だけ、それ以外 (マスの中ほど) は両方の日。
// 注記はその後で品目を足す (SPLIT_NOTES)。足した結果は build.mjs が凡例と突き合わせる。
export function eventsOf(t, dates, where) {
  const events = Object.fromEntries(dates.map((d) => [d, []]));
  const seen = new Set();
  const yearEndBand = [];
  for (const m of t.months) {
    for (const c of m.cells) {
      let text = c.text;
      if (text.includes(YEAREND_TEXT)) {
        yearEndBand.push(m.month);
        text = text.replace(YEAREND_TEXT, '');
      }
      if (!c.dates.length) {
        if (text) throw new Error(`${where} ${m.month}月: 日の無いマスに「${text}」`);
        continue;
      }
      const w = `${where} ${m.month}/${c.dates.join('・')}`;
      if (c.dates.length === 1) {
        add(events, isoOf(m.month, c.dates[0]), cellCats(text, w), w, seen);
      } else if (c.dates.length === 2) {
        const [upper, lower] = c.dates;
        const upperText = c.words.filter((x) => x.dy < 0).map((x) => x.text).join('');
        const bothText = c.words.filter((x) => x.dy >= 0).map((x) => x.text).join('');
        add(events, isoOf(m.month, upper), [...cellCats(upperText, w), ...cellCats(bothText, w)], w, seen);
        add(events, isoOf(m.month, lower), cellCats(bothText, w), w, seen);
      } else {
        throw new Error(`${w}: 1 つのマスに日が ${c.dates.length} つ`);
      }
    }
  }
  // 帯は 12 月の最終行 (翌月の日の欄) と 1 月の 1 日のマスに 1 回ずつ刷ってある
  if (yearEndBand.join() !== '12,1') throw new Error(`${where}: 年末年始の帯「${YEAREND_TEXT}」の位置が想定と違う (${yearEndBand.join()} 月)`);
  const missing = dates.filter((d) => !seen.has(d));
  if (missing.length) throw new Error(`${where}: カレンダーに無い日 ${missing.join(' ')}`);

  for (const n of t.notes) {
    const hit = SPLIT_NOTES.find(([re]) => re.test(n.text));
    if (!hit) throw new Error(`${where}: 注記「${n.text}」が未対応`);
    for (const [day, cats] of Object.entries(hit[1])) {
      const d = isoOf(n.month, Number(day));
      for (const c of cats) if (!events[d].includes(c)) events[d].push(c);
    }
  }
  return { events, notes: t.notes.map((n) => n.text) };
}

function add(events, d, cats, where, seen) {
  if (!(d in events)) throw new Error(`${where}: ${d} は収録期間の外`);
  if (seen.has(d)) throw new Error(`${where}: ${d} のマスが 2 つある`);
  seen.add(d);
  for (const c of cats) if (!events[d].includes(c)) events[d].push(c);
}

// extract.py を呼んで 1 本の PDF を読む。build.mjs と verify.mjs が共有する。
export function readPdf(py, file) {
  const raw = execFileSync(py, [join(HERE, 'extract.py'), file], { encoding: 'utf8', maxBuffer: 1 << 24, stdio: ['ignore', 'pipe', 'pipe'] });
  return JSON.parse(raw);
}
