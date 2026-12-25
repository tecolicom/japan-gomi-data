// 旭川市: 生成 YAML の照合。
//
// 照合 A (市街地区 8 パターン × 365 日): A4 月別版 PDF (96 本、A2 年間版とは別のファイル・別の組版) を
//   poppler で画像にし、マスの上半分・下半分の画素の色 (monthly.py) を YAML の展開と全日比べる。
//   生成と共有するもの: 色 → 品目の対応 (SYMBOLS)。対応表の誤りはこの照合では見つからない (照合 B と目視で塞ぐ)。
//   共有しないもの: PDF のファイル、読み方 (rect の CMYK ではなく画素)、行の取り方 (罫線ではなく塗りの高さ)。
// 照合 B (全 11 パターン): A2 の凡例「収集曜日」を目で読んで書き写した表 (LEGEND)。
//   毎週の品目はその曜日に毎週、隔週の 2 組 (燃やせない等 / 紙製容器包装・段ボール) は同じ曜日に回数で交互。
//   外れてよいのは年末年始の区間 (YEAREND) で収集が無くなる向きだけ。
//   色 → 品目の対応は LEGEND に品目名で書いてあるので、SYMBOLS とは独立に確かめられる。
//   読まない欄: 隔週の 2 組のどちらが先か (位相)。パターン 5〜7 の位相は A2 だけが根拠になる。
// 照合 C: 年末年始のマスを目で読んで書き写した表 (PDF_SAMPLES)。
// 使い方: node verify.mjs [--mutate]   (--mutate は生成 YAML を書き換えて照合が検出することを確かめる)
import { execFile } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { parse as yamlParse } from 'yaml';
import { expandRange, periodDates } from '../../_lib/schedule.mjs';
import { diffRange, ruleOfThreePct } from '../../_lib/verify.mjs';
import { findPython } from '../../_lib/python.mjs';
import { HERE, CACHE, PERIOD, PATTERNS, MONTHLY_PATTERNS, MONTHS, SYMBOLS, YEAREND, monthlyFile } from './sources.mjs';

const DIR = join(HERE, '..', '..', '..', 'municipalities', 'hokkaido', 'asahikawa', PERIOD);
const dates = periodDates(PERIOD);
const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const dowOf = (iso) => { const [y, m, d] = iso.split('-').map(Number); return DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]; };
const key = (cats) => [...cats].sort().join(',');

function loadDocs() {
  return readdirSync(DIR).filter((f) => f.startsWith('course-')).sort()
    .map((f) => ({ f, doc: yamlParse(readFileSync(join(DIR, f), 'utf8')) }));
}
const expand = ({ doc }) => expandRange(doc.metadata.period, doc.rules, doc.overrides ?? [], doc.unknown_periods ?? []);

// ── 照合 A: 月別版の画素 ──
const PIXEL = {
  YY: SYMBOLS['Y'], BB: SYMBOLS['B'], PP: SYMBOLS['P'], TT: SYMBOLS['TU+TL'], GK: SYMBOLS['GU+KL'], WW: [],
};
async function readMonthly() {
  const py = findPython(['pdfplumber', 'PIL']);
  const run = promisify(execFile);
  const jobs = [];
  for (const pat of MONTHLY_PATTERNS) {
    for (const ym of MONTHS) {
      const m = Number(ym.slice(5));
      jobs.push({ pat, ym, file: join(CACHE, 'monthly', monthlyFile(pat, m)) });
    }
  }
  const out = Object.fromEntries(MONTHLY_PATTERNS.map((p) => [p, new Map()]));
  for (let i = 0; i < jobs.length; i += 8) {
    await Promise.all(jobs.slice(i, i + 8).map(async ({ pat, ym, file }) => {
      const { stdout } = await run(py, [join(HERE, 'monthly.py'), file, ym], { maxBuffer: 1 << 24 });
      for (const [d, pair] of Object.entries(JSON.parse(stdout))) {
        const k = pair.join('');
        if (!(k in PIXEL)) throw new Error(`月別 ${pat} ${d}: 想定外の色の組 ${k}`);
        out[pat].set(d, PIXEL[k]);
      }
    }));
  }
  for (const pat of MONTHLY_PATTERNS) if (out[pat].size !== dates.length) throw new Error(`月別 ${pat}: ${out[pat].size} 日しか読めていない`);
  return out;
}
function checkA(docs, monthly) {
  const problems = [];
  let days = 0, pairs = 0;
  for (const pat of MONTHLY_PATTERNS) {
    const d = docs.find(({ doc }) => doc.metadata.course === pat);
    if (!d) { problems.push(`${pat}: コースが無い`); continue; }
    const diffs = diffRange(d.doc.metadata.period, d.doc.rules, d.doc.overrides ?? [], monthly[pat], d.doc.unknown_periods ?? []);
    for (const x of diffs) problems.push(`A ${pat} ${x.date}: 月別に無い [${x.extra}] / YAML に無い [${x.missing}]`);
    for (const cats of monthly[pat].values()) if (cats.length) { days++; pairs += cats.length; }
  }
  return { problems, days, pairs };
}

// ── 照合 B: 凡例の収集曜日 (目視で書き写した) ──
// weekly: 毎週の品目 (凡例の区分名で書き、下で語彙にする)。alt: 隔週で交互の 2 組の曜日
const W = (burn, pla, can) => ({ 燃やせるごみ: burn, 'プラスチック製容器包装・ペットボトル': pla, '空き缶・空きびん・家庭金物・紙パック': can });
const LEGEND = {
  '1-A': { weekly: W(['TU', 'FR'], ['TH'], ['WE']), alt: 'MO' },
  '1-B': { weekly: W(['TU', 'FR'], ['TH'], ['WE']), alt: 'MO' },
  '2-A': { weekly: W(['MO', 'TH'], ['TU'], ['WE']), alt: 'FR' },
  '2-B': { weekly: W(['MO', 'TH'], ['TU'], ['WE']), alt: 'FR' },
  '3-A': { weekly: W(['MO', 'TH'], ['FR'], ['WE']), alt: 'TU' },
  '3-B': { weekly: W(['MO', 'TH'], ['FR'], ['WE']), alt: 'TU' },
  '4-A': { weekly: W(['TU', 'FR'], ['MO'], ['WE']), alt: 'TH' },
  '4-B': { weekly: W(['TU', 'FR'], ['MO'], ['WE']), alt: 'TH' },
  '5': { weekly: W(['TU', 'FR'], ['WE'], ['WE']), alt: 'WE' },
  '6': { weekly: W(['WE'], ['WE'], ['WE']), alt: 'WE' },
  '7': { weekly: W(['WE'], ['WE'], ['WE']), alt: 'WE' },
};
// 凡例の区分名 → 語彙 (SYMBOLS を使わずに書く。紙パックは収録しない)
const LEGEND_CATS = {
  燃やせるごみ: ['burnable'],
  'プラスチック製容器包装・ペットボトル': ['plastic', 'pet_bottle'],
  '空き缶・空きびん・家庭金物・紙パック': ['beverage_can', 'glass_bottle', 'metal'],
  '燃やせないごみ・ガス缶・スプレー缶・ライター・乾電池・体温計・蛍光管': ['non_burnable', 'spray_can', 'hazardous'],
  '紙製容器包装・段ボール': ['paper'],
};
const ALT = [LEGEND_CATS['燃やせないごみ・ガス缶・スプレー缶・ライター・乾電池・体温計・蛍光管'], LEGEND_CATS['紙製容器包装・段ボール']];
const inYearend = (d) => d >= YEAREND.from && d <= YEAREND.to;
function checkB(docs) {
  const problems = [];
  const skipped = {};
  for (const pat of PATTERNS) {
    const d = docs.find(({ doc }) => doc.metadata.course === pat);
    if (!d) { problems.push(`B ${pat}: コースが無い`); continue; }
    const ex = expand(d);
    const L = LEGEND[pat];
    let last = null;
    skipped[pat] = [];
    for (const day of dates) {
      const dow = dowOf(day);
      const want = new Set();
      for (const [name, days] of Object.entries(L.weekly)) if (days.includes(dow)) LEGEND_CATS[name].forEach((c) => want.add(c));
      const got = new Set(ex.get(day) ?? []);
      let alt = null;
      if (dow === L.alt) {
        const which = ALT.map((cats) => cats.every((c) => got.has(c)));
        if (which[0] && which[1]) { problems.push(`B ${pat} ${day}: 隔週の 2 組が同じ日`); break; }
        alt = which[0] ? 0 : which[1] ? 1 : null;
        if (alt !== null) {
          if (alt === last) { problems.push(`B ${pat} ${day}: 隔週の組が交互になっていない`); break; }
          last = alt;
          ALT[alt].forEach((c) => want.add(c));
        } else if (!inYearend(day)) { problems.push(`B ${pat} ${day}: 隔週の曜日に収集が無い`); break; }
        else if (!skipped[pat].includes(day)) skipped[pat].push(day);
      }
      const g = key(got), w = key(want);
      if (g === w) continue;
      // 年末年始の区間でだけ、毎週の品目がまるごと休みになるのを許す
      if (inYearend(day) && g === '') { if (!skipped[pat].includes(day)) skipped[pat].push(day); continue; }
      problems.push(`B ${pat} ${day}: YAML [${g}] / 凡例 [${w}]`);
      break;
    }
  }
  return { problems, skipped };
}

// ── 照合 C: 年末年始のマス (A2 年間版の裏面を目で読んだ) ──
const Y = 'burnable', P = ['plastic', 'pet_bottle'], B = ['beverage_can', 'glass_bottle', 'metal'],
  T = ['paper'], G = ['non_burnable', 'hazardous', 'spray_can'];
const PDF_SAMPLES = {
  // 4-A: 12/28 (月) プラ、29 (火) 燃やせる、30・31「休」、1/1 (金) 休、1/4 (月)「休」、1/5 (火) 燃やせるから。
  // 隔週の木曜は 12/24 燃やせない → 12/31 休 → 1/7 紙製容器 → 1/14 燃やせない (休みの週を飛ばして交互が続く)
  '4-A': {
    '2026-12-24': [...G], '2026-12-28': [...P], '2026-12-29': [Y], '2026-12-30': [], '2026-12-31': [], '2027-01-01': [],
    '2027-01-04': [], '2027-01-05': [Y], '2027-01-06': [...B], '2027-01-07': [...T], '2027-01-08': [Y],
    '2027-01-11': [...P], '2027-01-14': [...G],
  },
  // 6: 「30日 (水) は全てのごみの収集をお休みします」。12/23 燃やせない組 → 12/30 休 → 1/6 紙製容器 → 1/13 燃やせない組
  '6': {
    '2026-12-23': [...G, Y, ...B, ...P], '2026-12-29': [], '2026-12-30': [], '2026-12-31': [],
    '2027-01-06': [...T, Y, ...B, ...P], '2027-01-13': [...G, Y, ...B, ...P], '2027-01-20': [...T, Y, ...B, ...P],
  },
  // 5: 「30日 (水) は全てのごみの収集をお休みします」。燃やせる (火・金) は 12/29 まで、1/5 から
  '5': {
    '2026-12-22': [Y], '2026-12-23': [...T, ...B, ...P], '2026-12-25': [Y], '2026-12-29': [Y], '2026-12-30': [],
    '2027-01-05': [Y], '2027-01-06': [...G, ...B, ...P], '2027-01-08': [Y], '2027-01-12': [Y], '2027-01-13': [...T, ...B, ...P],
  },
  // 7: 6 と同じく 12/30 は休み。隔週の組は 6 と逆の位相 (12/23 紙製容器 → 1/6 燃やせない組)
  '7': {
    '2026-12-23': [...T, Y, ...B, ...P], '2026-12-29': [], '2026-12-30': [], '2026-12-31': [],
    '2027-01-06': [...G, Y, ...B, ...P], '2027-01-13': [...T, Y, ...B, ...P], '2027-01-20': [...G, Y, ...B, ...P],
  },
};
function checkC(docs) {
  const problems = [];
  let n = 0;
  for (const [pat, sample] of Object.entries(PDF_SAMPLES)) {
    const ex = expand(docs.find(({ doc }) => doc.metadata.course === pat));
    for (const [d, cats] of Object.entries(sample)) {
      n++;
      if (key(ex.get(d) ?? []) !== key(cats)) problems.push(`C ${pat} ${d}: YAML [${key(ex.get(d) ?? [])}] / 目視 [${key(cats)}]`);
    }
  }
  return { problems, n };
}

// ── 地域: パターンの地域の数 (市のページの表を目で数えた 137 行。2-A・2-B は表に無く A2 の「該当地域」欄にある 1 地域ずつを足した数) ──
const AREA_COUNTS = { '1-A': 13, '1-B': 18, '2-A': 11, '2-B': 17, '3-A': 9, '3-B': 15, '4-A': 13, '4-B': 11, '5': 1, '6': 19, '7': 12 };
function checkAreas(docs) {
  const problems = [];
  for (const [pat, n] of Object.entries(AREA_COUNTS)) {
    const d = docs.find(({ doc }) => doc.metadata.course === pat);
    if (d?.doc.metadata.areas.length !== n) problems.push(`地域 ${pat}: ${d?.doc.metadata.areas.length} (表では ${n})`);
  }
  return problems;
}
// ── 地域名の曜日: 同じ名前の地域が 2 つのパターンにあるときに添えた曜日が、凡例のそのパターンの曜日と同じこと。
//    添えたあとの名前が全パターンを通して重ならないこと ──
function checkNames(docs) {
  const problems = [];
  const JA = { SU: '日', MO: '月', TU: '火', WE: '水', TH: '木', FR: '金', SA: '土' };
  const seen = new Map(), base = new Map();
  let n = 0;
  for (const { doc } of docs) {
    const pat = doc.metadata.course;
    const days = (name) => LEGEND[pat].weekly[name].map((d) => JA[d]).join('・');
    for (const { name } of doc.metadata.areas) {
      if (seen.has(name)) problems.push(`地域名 ${name}: ${seen.get(name)} と ${pat} に同じ名前`);
      seen.set(name, pat);
      const m = /^(.+)（(プラスチック )?([日月火水木金土](?:・[日月火水木金土])*)）$/.exec(name);
      const key = (m ? m[1] : name).replace(/[ノの]/g, '');
      if (base.has(key) && !(m && base.get(key))) problems.push(`地域名 ${name}: 同じ名前の地域があるのに曜日が無い`);
      base.set(key, !!m);
      if (!m) continue;
      n++;
      const want = days(m[2] ? 'プラスチック製容器包装・ペットボトル' : '燃やせるごみ');
      if (m[3] !== want) problems.push(`地域名 ${name} (${pat}): 凡例は ${want}`);
    }
  }
  return { problems, n };
}

const monthly = await readMonthly();
const docs = loadDocs();
const a = checkA(docs, monthly), b = checkB(docs), c = checkC(docs), ar = checkAreas(docs), nm = checkNames(docs);
const all = [...a.problems, ...b.problems, ...c.problems, ...ar, ...nm.problems];
if (all.length) { console.log(all.slice(0, 20).join('\n')); throw new Error(`照合: ${all.length} 件の不一致`); }
console.log(`照合 A: 月別版 ${MONTHLY_PATTERNS.length} パターン × ${dates.length} 日 (${MONTHLY_PATTERNS.length * 12} ファイル) で不一致 0。収集日 ${a.days} 日・(日付, 品目) の組 ${a.pairs}`);
console.log(`照合 B: 凡例 ${PATTERNS.length} パターン × ${dates.length} 日で不一致 0。年末年始の休み: ${PATTERNS.map((p) => `${p} ${b.skipped[p].map((d) => d.slice(5)).join(' ')}`).join(' / ')}`);
console.log(`照合 C: 年末年始の目視 ${c.n} マスで不一致 0`);
console.log(`地域: ${Object.values(AREA_COUNTS).reduce((x, y) => x + y, 0)} 地域がパターンごとの数と一致。名前に曜日を添えた ${nm.n} 地域は凡例の曜日と一致し、同じ名前は無い`);
// N = 月別版の区分の読み = 8 パターン × 6 区分 (1 つの色の読み違いで壊れる単位)
const N = MONTHLY_PATTERNS.length * 6;
console.log(`  N = ${MONTHLY_PATTERNS.length} パターン × 6 区分 = ${N} → 95% 信頼で読み違い <${ruleOfThreePct(N)}/区分 (照合 A の範囲)`);

// ── 改竄試験 ──
if (process.argv.includes('--mutate')) {
  const find = (docs, pat) => docs.find(({ doc }) => doc.metadata.course === pat);
  const rule = (d, cat) => d.doc.rules.find((r) => r.category === cat);
  const M = [
    ['1-A 燃やせる 火金→火木', (docs) => { const r = rule(find(docs, '1-A'), 'burnable'); r.days = ['TU', 'TH']; return r.days; }],
    ['2-B 燃やせない 1 日消す', (docs) => { const r = rule(find(docs, '2-B'), 'non_burnable'); r.dates = r.dates.filter((x) => x !== '2026-07-17'); return r.dates.length; }],
    ['3-A 紙 1 日足す (平日)', (docs) => { const r = rule(find(docs, '3-A'), 'paper'); r.dates = [...r.dates, '2026-06-03'].sort(); return r.dates.length; }],
    ['4-B 家庭金物を消す', (docs) => { const d = find(docs, '4-B'); const n = d.doc.rules.length; d.doc.rules = d.doc.rules.filter((r) => r.category !== 'metal'); return n !== d.doc.rules.length; }],
    ['1-B 乾電池の日を燃やせないとずらす', (docs) => { const r = rule(find(docs, '1-B'), 'hazardous'); r.dates = r.dates.map((x) => (x === '2026-05-11' ? '2026-05-18' : x)); return r.dates.includes('2026-05-18'); }],
    ['4-A 年末の休み 1/4 を外す', (docs) => { const d = find(docs, '4-A'); const n = d.doc.overrides.length; d.doc.overrides = d.doc.overrides.filter((o) => o.date !== '2027-01-04'); return n !== d.doc.overrides.length; }],
    ['3-B 平日に休止を足す', (docs) => { const d = find(docs, '3-B'); d.doc.overrides.push({ date: '2026-09-21', cancelled: true }); return d.doc.overrides.length; }],
    ['5 プラ 水→木', (docs) => { const r = rule(find(docs, '5'), 'plastic'); r.days = ['TH']; return r.days; }],
    ['6 燃やせない組と紙を 1 回入れ替える', (docs) => {
      const d = find(docs, '6'); const g = rule(d, 'non_burnable'), t = rule(d, 'paper');
      const x = g.dates.find((v) => v > '2026-09-01'), y = t.dates.find((v) => v > x);
      for (const c of ['non_burnable', 'hazardous', 'spray_can']) { const r = rule(d, c); r.dates = r.dates.map((v) => (v === x ? y : v)); }
      t.dates = t.dates.map((v) => (v === y ? x : v)).sort();
      return x && y;
    }],
    ['7 年末の休み 12/30 を外す', (docs) => { const d = find(docs, '7'); d.doc.overrides = []; return true; }],
    ['2-A の地域を 1 行 2-B へ移す', (docs) => { const f = find(docs, '2-A'), t = find(docs, '2-B'); t.doc.metadata.areas.push(f.doc.metadata.areas.pop()); return true; }],
    ['春光町の一部 (2-A) の名前の曜日 火→金', (docs) => {
      const x = find(docs, '2-A').doc.metadata.areas.find((v) => v.name.startsWith('春光町')); x.name = x.name.replace('火', '金'); return true;
    }],
  ];
  let caught = 0;
  for (const [label, fn] of M) {
    const docs = loadDocs();
    const before = JSON.stringify(docs);
    const changed = fn(docs);
    if (JSON.stringify(docs) === before || !changed) throw new Error(`改竄が空振り: ${label}`);
    const r = checkA(docs, monthly).problems, rb = checkB(docs).problems, rc = checkC(docs).problems, rd = [...checkAreas(docs), ...checkNames(docs).problems];
    const by = [r.length && 'A', rb.length && 'B', rc.length && 'C', rd.length && '地域'].filter(Boolean);
    console.log(`  改竄 ${by.length ? `検出 (${by.join('・')})` : '見逃し'}: ${label}`);
    if (by.length) caught++;
  }
  if (caught !== M.length) throw new Error(`改竄試験: ${M.length} 通り中 ${caught} 通りしか検出できない`);
  console.log(`改竄試験: ${M.length} 通りすべて検出`);
}
