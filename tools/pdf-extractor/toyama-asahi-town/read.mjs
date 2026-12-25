// 朝日町: extract.py の出力 → 地区ごとの「日付 → 品目」と、上の枠の収集日の文。build.mjs と verify.mjs が共有する。
//
// ここでする検査 (どれかが外れたら止まる):
//   1. PDF の sha256 が取得したときのものと同じ
//   2. 左上の地区名が sources.mjs の書き起こしと同じ。上の 4 つの枠の見出しと品目の説明が想定どおり
//   3. 12 か月のブロックが 4 月〜3 月の順に並び、曜日の行が日〜土
//   4. 日付の数字の並びが暦と合う (行ごとの語が、暦から組んだマスの日付と同じ。6 週ある月は最後の行が「23/30」のように 2 つの日付で 1 マス)
//   5. 品目ラベルは全部どれかのマスに入り (外れ 0)、ラベルは 4 種のどれか、同じマスに同じラベルは 1 つ。
//      ブロック内に見出し・曜日・日付・ラベル・注記・英語の月名のほかの字が無い
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { periodDates } from '../../_lib/schedule.mjs';
import { findPython } from '../../_lib/python.mjs';
import { HERE, RESEARCH, PERIOD, PDFS, LABELS, BOXES } from './sources.mjs';

export const fail = (msg) => { throw new Error(msg); };
const pad = (n) => String(n).padStart(2, '0');
const dowIdx = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
export const nthOf = (iso) => Math.floor((Number(iso.slice(8, 10)) - 1) / 7) + 1;
const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
// 全角の数字 → 半角
export const half = (s) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
const JA_DOW = '日月火水木金土';
const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
export const dates = periodDates(PERIOD);
const months = [...new Set(dates.map((d) => d.slice(0, 7)))];

// 月の暦のマス: (行, 列) → 日付の配列。6 週目の日付は 5 行目の同じ列のマスに入る (「23/30」)
export function monthGrid(ym) {
  const [y, m] = ym.split('-').map(Number);
  const first = dowIdx(`${ym}-01`);
  const grid = new Map();
  for (let d = 1; d <= daysIn(y, m); d++) {
    const i = first + d - 1;
    const key = `${Math.min(Math.floor(i / 7), 4)},${i % 7}`;
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(`${ym}-${pad(d)}`);
  }
  return grid;
}

// 「毎週月・水・金曜日」「1・3・4・（5）回目の火曜日」「２回目の火曜日」
export function parseRule(text, file) {
  let m = /^毎週([日月火水木金土・]+)曜日$/.exec(text);
  if (m) return { pattern: 'weekly', days: m[1].split('・').map((c) => DOW[JA_DOW.indexOf(c)]) };
  m = /^([0-9０-９・（）]+)回目の([日月火水木金土])曜日$/.exec(text);
  if (m) {
    const occ = half(m[1]).split('・').map((s) => { const x = /^（?(\d)）?$/.exec(s) ?? fail(`${file}: 回目が読めない: ${text}`); return Number(x[1]); });
    return { pattern: 'monthly_nth', days: [DOW[JA_DOW.indexOf(m[2])]], occurrences: occ };
  }
  return fail(`${file}: 収集日の文が読めない: ${text}`);
}

let cache;
export function readAll() {
  if (cache) return cache;
  for (const p of PDFS) {
    const sha = createHash('sha256').update(readFileSync(join(RESEARCH, p.file))).digest('hex');
    if (sha !== p.sha256) fail(`${p.file} の sha256 が違う (${sha})。版が変わったら読み直す`);
  }
  const py = findPython(['pdfplumber']);
  const raw = JSON.parse(execFileSync(py, ['-I', join(HERE, 'extract.py'), ...PDFS.map((p) => join(RESEARCH, p.file))],
    { encoding: 'utf8', maxBuffer: 64 << 20 }));
  cache = PDFS.map((p) => readOne(p, raw[join(RESEARCH, p.file)]));
  return cache;
}

function readOne(p, e) {
  const f = p.file;
  // ── 2. 地区名と上の枠 ──
  if (e.title[0] !== '令和８年度') fail(`${f}: 左上の年度が ${e.title[0]}`);
  const title = e.title[1].replace(/[\s　]/g, '');
  if (title !== p.title) fail(`${f}: 地区名 "${title}" が書き起こし "${p.title}" と違う`);
  if (e.boxes.length !== 4) fail(`${f}: 上の枠が ${e.boxes.length}`);
  e.boxes.forEach((b, i) => {
    const want = BOXES[i];
    const t = i === 3 && p.resourceOnly ? `資源物（${p.resourceOnly}）` : want.title;
    if (b.title !== t) fail(`${f}: 枠 ${i + 1} の見出し "${b.title}" (期待 "${t}")`);
    if (b.sub.join('|') !== want.sub.join('|')) fail(`${f}: 枠 ${i + 1} の品目の説明 ${b.sub} (期待 ${want.sub})`);
  });
  const [burnBox, plaBox, metalBox, resBox] = e.boxes;
  if (burnBox.note || plaBox.note) fail(`${f}: 燃やせるごみ・ビニ・プラの枠に注記がある`);
  if (metalBox.note !== '（２回目が祝日の場合は３回目）') fail(`${f}: 金属・粗大の注記 "${metalBox.note}"`);
  const wm = /^（12月から３月までは([１-４])回目の金曜日のみ）$/.exec(resBox.note) ?? fail(`${f}: 資源物の注記 "${resBox.note}"`);
  const header = {
    burnable: parseRule(burnBox.rule, f),
    plastic: parseRule(plaBox.rule, f),
    metal: parseRule(metalBox.rule, f),
    resource: parseRule(resBox.rule, f),
    resourceWinterNth: Number(half(wm[1])),
    text: e.boxes.map((b) => `${b.title}: ${b.rule}${b.note}`),
  };
  if (header.burnable.pattern !== 'weekly') fail(`${f}: 燃やせるごみが毎週でない`);
  for (const k of ['plastic', 'metal', 'resource']) if (header[k].pattern !== 'monthly_nth') fail(`${f}: ${k} が「N回目」でない`);
  if (header.resource.days[0] !== 'FR') fail(`${f}: 資源物が金曜日でない`);
  if (!header.resource.occurrences.includes(header.resourceWinterNth)) fail(`${f}: 冬の資源物の回が通年の回に無い`);

  // ── 3〜5. 月のブロック ──
  if (e.months.length !== 12) fail(`${f}: 月のブロックが ${e.months.length}`);
  const days = Object.fromEntries(dates.map((d) => [d, []])); // iso → 品目ラベル
  const notes = []; // { iso, kind: 'plastic' | 'resource_off', text }
  let dup = 0;
  e.months.forEach((m, i) => {
    const ym = months[i];
    const head = half(m.head).replace(/\s/g, '');
    if (head !== `${Number(ym.slice(5))}月`) fail(`${f}: ${i + 1} 番目のブロックの見出し "${m.head}" (期待 ${Number(ym.slice(5))}月)`);
    if (m.cols.map((c) => c.text).join('') !== JA_DOW) fail(`${f} ${ym}: 曜日の行が ${m.cols.map((c) => c.text).join('')}`);
    const EN = ['April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December', 'January', 'February', 'March'][i];
    if (m.other !== `【${EN}】`) fail(`${f} ${ym}: ブロック内に知らない字 "${m.other}"`);
    if (m.stray.length) fail(`${f} ${ym}: どのマスにも入らないラベルの文字 ${m.stray.map((s) => s.text).join('')}`);
    dup += m.dup_label_chars;
    const grid = monthGrid(ym);
    // 数字の並び: 行ごとの語 = 暦のマスの日付 (左から)
    const want = [0, 1, 2, 3, 4].map((r) => [...grid.entries()].filter(([k]) => Number(k.split(',')[0]) === r)
      .sort((a, b) => Number(a[0].split(',')[1]) - Number(b[0].split(',')[1]))
      .map(([, ds]) => ds.map((d) => Number(d.slice(8))).join('/')));
    const got = m.day_rows.map((row) => row.map((t) => half(t.text)));
    if (JSON.stringify(got) !== JSON.stringify(want)) fail(`${f} ${ym}: 日付の並び ${JSON.stringify(got)} が暦 ${JSON.stringify(want)} と違う`);
    for (const cell of m.cells) {
      const ds = grid.get(`${cell.r},${cell.c}`) ?? fail(`${f} ${ym}: 日付の無いマス (${cell.r},${cell.c}) にラベル ${cell.labels}`);
      const labels = cell.labels.map((l) => l.replace(/\s/g, ''));
      for (const l of labels) if (!(l in LABELS)) fail(`${f} ${ym}: 知らないラベル "${l}"`);
      if (new Set(labels).size !== labels.length) fail(`${f} ${ym}: 同じマスに同じラベル ${labels}`);
      for (const d of ds) days[d] = labels;
    }
    // ブロック内の赤い注記 (2 行で 1 つ)
    if (m.notes.length % 2) fail(`${f} ${ym}: 注記の行が奇数 ${m.notes}`);
    for (let j = 0; j < m.notes.length; j += 2) {
      const [a, b] = [half(m.notes[j]), m.notes[j + 1]];
      let x;
      if ((x = /^(\d+)日\(([日月火水木金土])\)は$/.exec(a)) && b === 'ビニ・プラの収集です') {
        const iso = `${ym}-${pad(x[1])}`;
        if (JA_DOW[dowIdx(iso)] !== x[2]) fail(`${f}: 注記 ${a} の曜日が暦と違う`);
        if (!days[iso].includes('ビニ・プラ')) fail(`${f}: 注記「${a}${b}」の日のマスが ${days[iso]}`);
        notes.push({ iso, kind: 'plastic', text: `${m.notes[j]}${b}` });
      } else if ((x = /^第(\d)金曜\((\d+)日\)の$/.exec(a)) && b === '資源物収集は休みです') {
        const iso = `${ym}-${pad(x[2])}`;
        if (dowIdx(iso) !== 5 || nthOf(iso) !== Number(x[1])) fail(`${f}: 注記 ${a} が暦の第${x[1]}金曜日でない`);
        if (!header.resource.occurrences.includes(Number(x[1]))) fail(`${f}: 注記 ${a} は資源物の回でない`);
        if (days[iso].includes('資源物')) fail(`${f}: 注記「${a}${b}」の日に資源物がある`);
        notes.push({ iso, kind: 'resource_off', text: `${m.notes[j]}${b}` });
      } else fail(`${f} ${ym}: 知らない注記 ${a}${b}`);
    }
  });
  return { pdf: p, header, days, notes, dup, fills: e.fills, months: e.months };
}
