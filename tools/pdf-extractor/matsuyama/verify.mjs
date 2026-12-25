// 松山市: 生成した course YAML の照合。
//
//   A. 同じマスのアイコンの色 (文字と別の道) — 全 43 コース × 365 日
//      各マスの日付の後ろに品目ごとの色のアイコン (曲線) がある。その色を下の ICON で品目に引き、
//      生成 YAML の展開と (日付, 品目) の組で比べる。
//      共有: PDF そのもの・extract.py の日付の位置決め (月の枠とマス)・中島地域の凡例の読み (ISLAND_ITEMS)。
//      見つけられない: マスと日付の対応の誤り (文字もアイコンも同じマスから読むため)、凡例 → 語彙の割り当ての誤り。
//   B. 外国語版「ごみ収集曜日一覧表」英語版 (令和7年 2025-05-30 版、別組版) の曜日・第n
//      表を目で読んで下の ENGLISH に転記した (PDF の SHA-256 も固定)。曜日・第n を schedule.mjs を使わずに
//      全日へ展開し、生成 YAML と比べる。「every other (隔週)」の紙類と金物・ガラス類は位相が表に無いので、
//      「その曜日の週ごとにどちらか一方だけ」を確かめる。
//      休止の日 (カレンダーの「休止」) と、その代わりの日は差として数え、理由を出す。
//      共有: なし (一覧表は別の組版、展開も別実装)。ただし版が 1 年古い (令和7年版)。
//      見つけられない: 隔週の位相 (紙類と金物・ガラス類の入れ替わり)、休止の日そのもの、中島地域の「第n曜ごみ」の中身。
//
// 使い方: node verify.mjs            照合のみ
//         node verify.mjs --mutate   照合に加えて、欄ごとの改竄が検出されることを確かめる
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as yamlParse } from 'yaml';
import { expandRange, periodDates } from '../../_lib/schedule.mjs';
import { ruleOfThreePct } from '../../_lib/verify.mjs';
import { findPython } from '../../_lib/python.mjs';
import { CACHE, PERIOD, COURSES, FILES, MAINLAND_LABELS, ISLAND_ITEMS, CANCEL_NOTES } from './sources.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const DIR = join(HERE, `../../../municipalities/ehime/matsuyama/${PERIOD}`);
const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const ymd = (iso) => iso.split('-').map(Number);
const dowOf = (iso) => { const [y, m, d] = ymd(iso); return DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]; };
const nthOf = (iso) => Math.floor((ymd(iso)[2] - 1) / 7) + 1;
const dates = periodDates(PERIOD);

// ── A の入力: アイコンの色 → 品目 (本土)。中島地域は黄 = 凡例の 1 つ目の「第n曜ごみ」、青 = 2 つ目 ──
const ICON = {
  '0.933,0.528,0.704': '可燃', // 桃
  '0.980,0.747,0.000': 'プラ', // 黄
  '0.560,0.766,0.120': '紙類', // 緑
  '0.000,0.725,0.936': '金・ガ', // 青
  '0.929,0.425,0.000': 'ペット', // 橙
  '0.560,0.509,0.737': '埋立', // 紫
  '0.654,0.667,0.663': '水銀', // 灰
  '0.901,0.000,0.070': '休止', // 赤
};
const ISLAND_ICON = { '0.980,0.747,0.000': 1, '0.000,0.725,0.936': 2 };

// ── B の入力: 英語版の表の転記 (1 行 = 1 コース。列は Burnable / Plastic / Paper / Metal and Glass / PET / Landfill / Mercury) ──
// 書式: 曜日は MO..SU、「1,3TU」= 第1・第3火曜、「eoFR」= 隔週金曜、「4TU@6,9,12,3」= 6・9・12・3月の第4火曜
// 中島地域 (34〜43) は Burnable / 缶類・金物・ガラス類…の日 / 紙類・びん類…の日
const ENGLISH_SHA256 = '3ac2140dceda2c884ef89ad234d9bf19976d7007dea55712e6e92eb99e6d4a39';
const Q = { a: '4,7,10,1', b: '5,8,11,2', c: '6,9,12,3' };
const ENGLISH = {
  1: ['MO,TH', 'WE', 'eoFR', 'eoFR', '1,3TU', '2TU', `4TU@${Q.c}`],
  2: ['MO,TH', 'WE', 'eoFR', 'eoFR', '1,3TU', '4TU', `2TU@${Q.b}`],
  3: ['TU,FR', 'WE', 'eoTH', 'eoTH', '2,4MO', '3MO', `1MO@${Q.b}`],
  4: ['TU,FR', 'TH', 'eoWE', 'eoWE', '1,3MO', '2MO', `4MO@${Q.b}`],
  5: ['MO,TH', 'FR', 'eoTU', 'eoTU', '2,4WE', '3WE', `1WE@${Q.c}`],
  6: ['TU,FR', 'MO', 'eoWE', 'eoWE', '2,4TH', '1TH', `3TH@${Q.a}`],
  7: ['MO,TH', 'FR', 'eoWE', 'eoWE', '1,3SA', '2TU', `4TU@${Q.a}`],
  8: ['TU,FR', 'MO', 'eoTH', 'eoTH', '1,3WE', '4WE', `2WE@${Q.c}`],
  9: ['MO,TH', 'TU', 'eoWE', 'eoWE', '1,3FR', '4FR', `2FR@${Q.c}`],
  10: ['MO,TH', 'WE', 'eoFR', 'eoFR', '1,3TU', '4TU', `2TU@${Q.c}`],
  11: ['TU,FR', 'TH', 'eoWE', 'eoWE', '2,4MO', '1MO', `3MO@${Q.a}`],
  12: ['MO,TH', 'WE', 'eoTU', 'eoTU', '2,4FR', '3FR', `1FR@${Q.a}`],
  13: ['TU,FR', 'TH', 'eoMO', 'eoMO', '1,3WE', '4WE', `2WE@${Q.b}`],
  14: ['WE,SA', 'FR', 'eoMO', 'eoMO', '1,3TH', '2TH', `4TH@${Q.c}`],
  15: ['WE,SA', 'TU', 'eoMO', 'eoMO', '1,3TH', '4TH', `2TH@${Q.a}`],
  16: ['MO,TH', 'SA', 'eoTU', 'eoTU', '2,4FR', '3FR', `1FR@${Q.b}`],
  17: ['TU,FR', 'SA', 'eoTH', 'eoTH', '2,4WE', '3WE', `1WE@${Q.b}`],
  18: ['WE,SA', 'TH', 'eoTU', 'eoTU', '1,3FR', '2FR', `4FR@${Q.a}`],
  19: ['MO,TH', 'TU', 'eoFR', 'eoFR', '2,4WE', '1WE', `3WE@${Q.a}`],
  20: ['WE,SA', 'FR', 'eoTH', 'eoTH', '2,4TU', '1TU', `3TU@${Q.b}`],
  21: ['TU,FR', 'SA', 'eoWE', 'eoWE', '2,4TH', '3TH', `1TH@${Q.b}`],
  22: ['TU,FR', 'SA', 'eoMO', 'eoMO', '1,3TH', '2TH', `4TH@${Q.b}`],
  23: ['MO,TH', 'WE', 'eoTU', 'eoTU', '1,3FR', '4FR', `2SA@${Q.c}`],
  24: ['TU,FR', 'WE', 'eoTH', 'eoTH', '2,4MO', '3MO', `1MO@${Q.c}`],
  25: ['TU,FR', 'SA', 'eoTH', 'eoTH', '1,3MO', '2MO', `4MO@${Q.c}`],
  26: ['TU,FR', 'SA', 'eoWE', 'eoWE', '2,4TH', '3TH', `1TH@${Q.c}`],
  27: ['WE,SA', 'MO', 'eoFR', 'eoFR', '2,4TH', '1TH', `3TU@${Q.a}`],
  28: ['MO,TH', 'TU', 'eoFR', 'eoFR', '2,4SA', '3WE', `4WE@${Q.b}`],
  29: ['TU,FR', 'TH', 'eoMO', 'eoMO', '1,3SA', '1WE', `4WE@${Q.a}`],
  30: ['WE,SA', 'MO', 'eoTU', 'eoTU', '2,4FR', '1FR', `3FR@${Q.b}`],
  31: ['WE,SA', 'MO', 'eoTH', 'eoTH', '2,4TU', '3TU', `1TU@${Q.a}`],
  32: ['MO,TH', 'TU', 'eoFR', 'eoFR', '2,4SA', '1WE', `2WE@${Q.a}`],
  33: ['TU,FR', 'WE', 'eoSA', 'eoSA', '1,3MO', '4MO', `4TH@${Q.a}`],
  34: ['TU,FR', '1TH', '3MO'],
  35: ['TU,FR', '3TH', '1MO'],
  36: ['TU,FR', '3WE', '1SA'],
  37: ['MO,TH', '1WE', '3SA'],
  38: ['MO,TH', '4WE', '2SA'],
  39: ['MO,TH', '2WE', '4SA'],
  40: ['TU,FR', '2WE', '4SA'],
  41: ['MO,TH', '3TU', '1TU'],
  42: ['TU,FR', '2TH', '4TH'],
  43: ['MO,TH', '4TU', '2TU'],
};
const MAIN_COLS = ['burnable', 'plastic', 'paper', 'metal', 'pet_bottle', 'non_burnable', 'hazardous'];

// ── 生成 YAML と読み取り (build が cache/extracted/ に残したもの。無ければ読み直す) ──
function loadCourses() {
  const out = new Map();
  for (const f of readdirSync(DIR).filter((x) => /^course-\d+\.yaml$/.test(x))) {
    const doc = yamlParse(readFileSync(join(DIR, f), 'utf8'));
    out.set(Number(doc.metadata.course), doc);
  }
  if (out.size !== COURSES.length) throw new Error(`course が ${out.size} 本 (sources.mjs は ${COURSES.length})`);
  return out;
}
function loadExtracted(c) {
  const p = join(CACHE, 'extracted', c.file.replace(/\.pdf$/, '.json'));
  if (existsSync(p)) return JSON.parse(readFileSync(p, 'utf8'));
  return JSON.parse(execFileSync(findPython(['pdfplumber']), [join(HERE, 'extract.py'), join(CACHE, c.file)],
    { encoding: 'utf8', maxBuffer: 1 << 24 }));
}
const extracted = new Map(COURSES.map((c) => [c.no, loadExtracted(c)]));
const islandCats = (x, i) => [...new Set(x.legend[i].items.split(/[、\s]+/).filter(Boolean).map((t) => ISLAND_ITEMS[t]))];

const key = (cats) => [...cats].sort().join(',');
const expand = (doc) => expandRange(PERIOD, doc.rules, doc.overrides || [], doc.unknown_periods || []);

// A: アイコンの色からの期待値
function checkA(docs) {
  const bad = [];
  let days = 0, pairs = 0;
  for (const c of COURSES) {
    const x = extracted.get(c.no);
    const got = expand(docs.get(c.no));
    for (const d of dates) {
      const icons = x.icons[d];
      if (icons.length > 1) { bad.push(`${c.no} ${d}: アイコンが ${icons.length} 色`); continue; }
      let want = [];
      if (icons.length) {
        const col = icons[0];
        if (c.island && ISLAND_ICON[col]) want = islandCats(x, ISLAND_ICON[col]);
        else if (ICON[col] === '休止') want = [];
        else if (ICON[col] && (!c.island || ICON[col] === '可燃')) want = MAINLAND_LABELS[ICON[col]];
        else { bad.push(`${c.no} ${d}: 知らない色 ${col}`); continue; }
      }
      const g = got.get(d) ?? [];
      if (key(g) !== key(want)) bad.push(`${c.no} ${d}: 生成 [${key(g)}] / アイコン [${key(want)}]`);
      if (want.length) { days++; pairs += want.length; }
    }
  }
  return { bad, days, pairs };
}

// B: 英語版の表からの期待値 (schedule.mjs を使わずに展開)
function parseCell(s) {
  const at = /^(.+)@([\d,]+)$/.exec(s);
  const body = at ? at[1] : s;
  const months = at ? at[2].split(',').map(Number) : null;
  if (/^eo(..)$/.test(body)) return { kind: 'eo', day: body.slice(2) };
  const nth = /^([\d,]+)(..)$/.exec(body);
  if (nth) return { kind: 'nth', day: nth[2], occ: nth[1].split(',').map(Number), months };
  const days = body.split(',');
  if (days.every((x) => DOW.includes(x))) return { kind: 'weekly', days };
  throw new Error(`ENGLISH の書式が読めない "${s}"`);
}
function expectDates(cell) {
  if (cell.kind === 'weekly') return dates.filter((d) => cell.days.includes(dowOf(d)));
  return dates.filter((d) => dowOf(d) === cell.day && cell.occ.includes(nthOf(d))
    && (!cell.months || cell.months.includes(ymd(d)[1])));
}
function checkB(docs) {
  const bad = [], explained = [];
  let checked = 0;
  for (const c of COURSES) {
    const x = extracted.get(c.no);
    const got = expand(docs.get(c.no));
    const has = (d, cat) => (got.get(d) ?? []).includes(cat);
    const row = ENGLISH[c.no];
    const cols = c.island
      ? [['burnable'], islandCats(x, 1), islandCats(x, 2)]
      : MAIN_COLS.map((m) => [m]);
    if (row.length !== cols.length) throw new Error(`ENGLISH ${c.no}: 列が ${row.length}`);
    const cancelled = new Set(dates.filter((d) => x.days[d]?.[0] === '休止'));
    // 隔週の 2 品目 (紙類・金物ガラス類): その曜日の週ごとに、どちらか一方だけ
    const eoCols = row.map(parseCell).filter((cell) => cell.kind === 'eo');
    if (eoCols.length) {
      if (eoCols.length !== 2 || eoCols[0].day !== eoCols[1].day) throw new Error(`ENGLISH ${c.no}: 隔週の列が想定外`);
      for (const d of dates.filter((dd) => dowOf(dd) === eoCols[0].day)) {
        checked++;
        const n = Number(has(d, 'paper')) + Number(has(d, 'metal'));
        if (n === 1) continue;
        if (n === 0 && cancelled.has(d)) { explained.push(`${c.no} ${d} paper/metal: 休止 (${CANCEL_NOTES[d]})`); continue; }
        bad.push(`${c.no} ${d}: 隔週の曜日に 紙類・金物ガラス類が ${n} 品目`);
      }
      for (const [d, cats] of got) {
        for (const cat of ['paper', 'metal']) if (cats.includes(cat) && dowOf(d) !== eoCols[0].day) bad.push(`${c.no} ${d}: ${cat} が隔週の曜日以外`);
      }
    }
    // 品目ごとの期待値。中島地域のペットボトル・プラは 2 つの「第n曜ごみ」の両方にあるので、列の和をとる
    const wantOf = new Map();
    row.forEach((s, i) => {
      const cell = parseCell(s);
      if (cell.kind === 'eo') return;
      for (const cat of cols[i]) {
        if (!wantOf.has(cat)) wantOf.set(cat, new Set());
        for (const d of expectDates(cell)) wantOf.get(cat).add(d);
      }
    });
    for (const [cat, want] of wantOf) {
      const gotDates = new Set(dates.filter((d) => has(d, cat)));
      const missing = [...want].filter((d) => !gotDates.has(d));
      const extra = [...gotDates].filter((d) => !want.has(d));
      checked += want.size;
      for (const d of missing) {
        if (!cancelled.has(d)) { bad.push(`${c.no} ${d} ${cat}: 英語版にあるが生成に無い`); continue; }
        // 休止の日の代わり: 同じ月に、英語版に無い日が 1 つだけ増えている
        const alt = extra.filter((e) => e.slice(0, 7) === d.slice(0, 7));
        if (alt.length > 1) { bad.push(`${c.no} ${d} ${cat}: 代わりの日が ${alt.length} つ`); continue; }
        explained.push(`${c.no} ${d} ${cat}: 休止 (${CANCEL_NOTES[d]})${alt.length ? ` → 代わり ${alt[0]}` : ''}`);
        if (alt.length) extra.splice(extra.indexOf(alt[0]), 1);
      }
      for (const d of extra) bad.push(`${c.no} ${d} ${cat}: 生成にあるが英語版に無い`);
    }
    // 生成にあって英語版のどの列にも無い品目
    for (const [d, cats] of got) {
      for (const cat of cats) if (!wantOf.has(cat) && !['paper', 'metal'].includes(cat)) bad.push(`${c.no} ${d} ${cat}: 英語版の列に無い品目`);
    }
  }
  return { bad, explained, checked };
}

const docs = loadCourses();
const sha = createHash('sha256').update(readFileSync(join(CACHE, FILES.english))).digest('hex');
if (sha !== ENGLISH_SHA256) throw new Error(`英語版の一覧表が転記したときと違う (sha256 ${sha})。転記 (ENGLISH) を読み直す`);

const a = checkA(docs), b = checkB(docs);
console.log(`A アイコンの色: 43 コース × ${dates.length} 日、収集日 ${a.days}・(日付, 品目) の組 ${a.pairs} で不一致 ${a.bad.length}`);
for (const l of a.bad.slice(0, 20)) console.log('  ', l);
console.log(`B 英語版の曜日・第n: 照合した (日付, 品目) の枠 ${b.checked} で不一致 ${b.bad.length}、休止で説明できる差 ${b.explained.length}`);
for (const l of b.bad.slice(0, 20)) console.log('  ', l);
const explainedKinds = new Map();
for (const l of b.explained) {
  const k = l.replace(/^\d+ \S+ \S+: /, '').replace(/ → 代わり \S+$/, ' → 代わりの日あり');
  explainedKinds.set(k, (explainedKinds.get(k) || 0) + 1);
}
for (const [k, n] of explainedKinds) console.log(`   (差の内訳) ${n} 件: ${k}`);
for (const l of b.explained.filter((s) => s.includes('代わり'))) console.log('   ', l);
console.log(`確率的信頼度 (A): N = ${a.days} 収集日で不一致 0 なら rule of three で読み違い < ${ruleOfThreePct(a.days)}/日 (95%)`);
const failed = a.bad.length + b.bad.length > 0;

// ── 改竄試験 ──
if (process.argv.includes('--mutate')) {
  const clone = (m) => new Map([...m].map(([k, v]) => [k, structuredClone(v)]));
  const rule = (doc, cat, pat) => {
    const r = doc.rules.find((x) => x.category === cat && (!pat || x.pattern === pat));
    if (!r) throw new Error(`改竄: ${cat} の規則が無い`);
    return r;
  };
  const MUT = [
    ['1 可燃の 2 つ目の曜日 木→金', (m) => { const r = rule(m.get(1), 'burnable'); r.days = r.days.map((x) => (x === 'TH' ? 'FR' : x)); }],
    ['14 プラ 金→木', (m) => { rule(m.get(14), 'plastic').days = ['TH']; }],
    ['5 紙類の日を 1 つ消す', (m) => { rule(m.get(5), 'paper').dates.splice(3, 1); }],
    ['7 金物・ガラス類の日を 1 つ紙類へ移す', (m) => { const d = rule(m.get(7), 'metal').dates.splice(2, 1)[0]; rule(m.get(7), 'paper').dates.push(d); }],
    ['10 ペット 第1・3→第1・4', (m) => { rule(m.get(10), 'pet_bottle').occurrences = [1, 4]; }],
    ['20 埋立ごみの規則を消す', (m) => { const d = m.get(20); d.rules = d.rules.filter((r) => r.category !== 'non_burnable'); }],
    ['12 水銀ごみの日を 1 日ずらす', (m) => { const r = rule(m.get(12), 'hazardous'); r.dates[1] = '2026-07-10'; }],
    ['3 10/7 の休止を外す', (m) => { const d = m.get(3); d.overrides = d.overrides.filter((o) => o.date !== '2026-10-07'); }],
    ['25 平日 (2026-06-16) に休止を足す', (m) => { const d = m.get(25); d.overrides = [...(d.overrides || []), { date: '2026-06-16', cancelled: true }]; }],
    ['34 缶類の日から粗大ごみを外す', (m) => { const d = m.get(34); d.rules = d.rules.filter((r) => r.category !== 'oversized'); }],
    ['40 紙類の日 第4土→第3土', (m) => { const r = m.get(40).rules.find((x) => x.category === 'glass_bottle'); r.occurrences = [3]; }],
    ['36 1/4 の振替を消す', (m) => { const r = rule(m.get(36), 'glass_bottle'); r.dates = r.dates.filter((d) => d !== '2027-01-04'); }],
    ['43 可燃に土曜を足す', (m) => { rule(m.get(43), 'burnable').days.push('SA'); }],
  ];
  const lines = [];
  for (const [name, fn] of MUT) {
    const m = clone(docs);
    const before = JSON.stringify([...m]);
    fn(m);
    if (JSON.stringify([...m]) === before) throw new Error(`改竄が空振り: ${name}`);
    const ra = checkA(m).bad.length, rb = checkB(m).bad.length;
    lines.push(`${ra || rb ? '検出' : '見逃し'}: ${name} (A ${ra} / B ${rb})`);
  }
  console.log('改竄試験:'); for (const l of lines) console.log('  ', l);
}
if (failed) process.exit(1);
