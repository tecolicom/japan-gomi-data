// 柏崎市の照合。生成 YAML (日本語版 PDF から build.mjs が作ったもの) を、次の 2 つと比べる。
//
//   A. 英語版 PDF (地区ごとに別に組まれた表。テキスト層あり) を読み、全 17 地区 × 365 日を全日で比べる。
//      燃やすごみは英語版の文 ("collected on Tuesday, Thursday and Saturday" と年末年始の日付) から、
//      ほかの品目は英語版の表の日付から作る。
//   B. PDF_SAMPLES: 日本語版 PDF を画像にして目で読んだ行。パーサとは別の道から来た答え。
//
// 加えて、案内ページの地区の一覧と英語版の Collection Area の町内会の数が地区ごとに一致するかを見る。
//
// 使い方: node verify.mjs            照合
//         node verify.mjs --mutate   生成 YAML をメモリ上で書き換え、照合が検出するかを確かめる
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse as yamlParse } from 'yaml';
import { expandRange, periodDates } from '../../_lib/schedule.mjs';
import { ruleOfThreePct } from '../../_lib/verify.mjs';
import { findPython } from '../../_lib/python.mjs';
import { HERE, CACHE, PERIOD, COLUMNS, pdfFile } from './sources.mjs';
import { parseIndex, parseAreas, eventsOf } from './parse.mjs';
import { readTable } from './read.mjs';

const DIR = join(HERE, '..', '..', '..', 'municipalities', 'niigata', 'kashiwazaki', PERIOD);
const dates = periodDates(PERIOD);

// 日本語版 PDF を 90dpi の画像にして目で読んだもの (2026-12-15)。
// 列は 燃やさないごみ 2 / 空き缶・スプレー缶・空きびん・廃蛍光管 2 / プラスチック製容器包装・ペットボトル 4 / 紙類 2。
// 端を狙った: 年度の始めと終わり、年末年始、空き缶が第1・3 の並びから外れる月 (2B 地区 3 月の 3・24)、
// プラが月曜 5 回の月に 1 回抜ける月 (11 地区 3 月の 3・17・24・31)。
const PDF_SAMPLES = [
  { id: '1', ym: '2026-04', nb: [10, 24], can: [8, 22], pla: [6, 13, 20, 27], paper: [1, 15] },
  { id: '1', ym: '2027-01', nb: [15, 29], can: [13, 27], pla: [4, 11, 18, 25], paper: [6, 20] },
  { id: '1', ym: '2027-03', nb: [12, 26], can: [17, 31], pla: [8, 15, 22, 29], paper: [3, 24] },
  { id: '2B', ym: '2026-04', nb: [3, 17], can: [1, 15], pla: [6, 13, 20, 27], paper: [10, 24] },
  { id: '2B', ym: '2026-12', nb: [4, 18], can: [2, 16], pla: [7, 14, 21, 28], paper: [11, 25] },
  { id: '2B', ym: '2027-03', nb: [5, 19], can: [3, 24], pla: [8, 15, 22, 29], paper: [12, 26] },
  { id: '11', ym: '2026-06', nb: [8, 29], can: [12, 26], pla: [3, 10, 17, 24], paper: [5, 19] },
  { id: '11', ym: '2027-01', nb: [11, 25], can: [15, 29], pla: [6, 13, 20, 27], paper: [8, 22] },
  { id: '11', ym: '2027-03', nb: [15, 29], can: [12, 26], pla: [3, 17, 24, 31], paper: [5, 19] },
];
// 日本語版と英語版の食い違い (裁定済み)。生成は日本語版のとおり。英語版は直さず、ここに事実として残す。
// 4A 地区 9 月の空き缶等: 日本語版「11・25」(第2・第4金曜)、英語版「11・15」。
// 15 日は火曜で、4A 地区の空き缶等はほかの月がすべて金曜 (4〜3 月の 24 日すべて)。英語版の誤植と判断した。
const KNOWN_DIFFS = [
  { line: 'A 4A 2026-09-15: 生成 [burnable] / 英語版 [beverage_can,burnable,glass_bottle,hazardous,spray_can]' },
  { line: 'A 4A 2026-09-25: 生成 [beverage_can,glass_bottle,hazardous,spray_can] / 英語版 []' },
];
const known = new Set(KNOWN_DIFFS.map((k) => k.line));

const SAMPLE_CATS = {
  nb: ['non_burnable'],
  can: ['beverage_can', 'spray_can', 'glass_bottle', 'hazardous'],
  pla: ['plastic', 'pet_bottle'],
  paper: ['paper'],
};

const loadCourses = () => Object.fromEntries(readdirSync(DIR).filter((f) => f.startsWith('course-')).map((f) => {
  const doc = yamlParse(readFileSync(join(DIR, f), 'utf8'));
  return [doc.metadata.course, doc];
}));

// A: 英語版から期待値を作る (一度だけ読む)
const py = findPython(['pdfplumber']);
const index = parseIndex(readFileSync(join(CACHE, 'index.html'), 'utf8'));
const expectedA = {};
const areaCount = {};
for (const d of index) {
  const where = `area${d.id}`;
  const tab = readTable(py, join(CACHE, pdfFile('en', d.id)), 'en', where);
  expectedA[d.id] = eventsOf(tab, COLUMNS, dates, where).events;
  areaCount[d.id] = { page: parseAreas(d.areasText).length, en: tab.areasText.replace(/\n/g, '').split('、').length };
}

function check(courses) {
  const fails = [];
  const judged = [];
  let days = 0, pairs = 0, collectDays = 0;
  // A
  for (const d of index) {
    const doc = courses[d.id];
    if (!doc) { fails.push(`A ${d.id}: コースが無い`); continue; }
    const got = expandRange(doc.metadata.period, doc.rules, doc.overrides || [], doc.unknown_periods || []);
    for (const day of dates) {
      const g = [...(got.get(day) || [])].sort().join(',');
      const e = [...expectedA[d.id][day]].sort().join(',');
      days++;
      if (e) { collectDays++; pairs += expectedA[d.id][day].length; }
      const line = `A ${d.id} ${day}: 生成 [${g}] / 英語版 [${e}]`;
      if (g !== e && known.has(line)) { judged.push(line); continue; }
      if (g !== e) fails.push(line);
    }
  }
  if (Object.keys(courses).length !== index.length) fails.push(`A: コース数 ${Object.keys(courses).length} / 地区 ${index.length}`);
  // B
  let sampleCells = 0;
  for (const s of PDF_SAMPLES) {
    const doc = courses[s.id];
    const got = expandRange(doc.metadata.period, doc.rules, doc.overrides || [], doc.unknown_periods || []);
    for (const [key, cats] of Object.entries(SAMPLE_CATS)) {
      for (const cat of cats) {
        const days2 = [...got.entries()].filter(([day, cs]) => day.startsWith(s.ym) && cs.includes(cat)).map(([day]) => Number(day.slice(8)));
        sampleCells++;
        if (days2.join() !== s[key].join()) fails.push(`B ${s.id} ${s.ym} ${cat}: 生成 [${days2}] / 目視 [${s[key]}]`);
      }
    }
  }
  // 町内会の数
  for (const [id, c] of Object.entries(areaCount)) {
    const n = courses[id]?.metadata.areas.length;
    if (!(c.page === c.en && c.en === n)) fails.push(`area ${id}: 案内ページ ${c.page} / 英語版 ${c.en} / 生成 ${n}`);
  }
  if (judged.length !== KNOWN_DIFFS.length) fails.push(`A: 裁定済みの食い違い ${KNOWN_DIFFS.length} 件のうち ${judged.length} 件しか出ない (英語版か生成が変わった)`);
  return { fails, judged, days, pairs, collectDays, sampleCells };
}

// 生成 YAML の書き換え。どの欄を読んでいる照合かを確かめる
const clone = (o) => JSON.parse(JSON.stringify(o));
const specific = (doc, cat) => doc.rules.find((r) => r.category === cat && r.pattern === 'monthly_specific');
const MUTATIONS = [
  ['1地区 燃やすごみの曜日 土→金', (c) => { c['1'].rules[0].days = ['TU', 'TH', 'FR']; }],
  ['2A地区 燃やすごみ 12/31 の休みを外す', (c) => { c['2A'].overrides = []; }],
  ['3B地区 平日に休みを足す (2026-07-07)', (c) => { c['3B'].overrides.push({ date: '2026-07-07', cancelled: true }); }],
  ['4A地区 燃やさないごみを 1 日消す', (c) => { specific(c['4A'], 'non_burnable').dates.shift(); }],
  ['5A地区 燃やさないごみを 1 日足す (2026-04-30)', (c) => { specific(c['5A'], 'non_burnable').dates.push('2026-04-30'); }],
  ['6地区 スプレー缶だけ 1 日ずらす', (c) => { const r = specific(c['6'], 'spray_can'); r.dates = r.dates.map((d, i) => (i === 3 ? d.slice(0, 8) + String(Number(d.slice(8)) + 1).padStart(2, '0') : d)); }],
  ['7地区 廃蛍光管 (hazardous) の規則を消す', (c) => { c['7'].rules = c['7'].rules.filter((r) => r.category !== 'hazardous'); }],
  ['8A地区 ペットボトルを 1 日消す', (c) => { const r = specific(c['8A'], 'pet_bottle'); r.dates = r.dates.slice(1); }],
  ['9B地区 紙類の最終日を 1 日ずらす', (c) => { const r = specific(c['9B'], 'paper'); const l = r.dates.at(-1); r.dates = [...r.dates.slice(0, -1), l.slice(0, 8) + String(Number(l.slice(8)) - 1).padStart(2, '0')]; }],
  ['11地区 プラスチックの 2027-03-10 を足す', (c) => { const r = specific(c['11'], 'plastic'); r.dates = [...r.dates, '2027-03-10']; }],
  ['10地区と 2B地区の日程を入れ替える', (c) => { const t = c['10'].rules; c['10'].rules = c['2B'].rules; c['2B'].rules = t; }],
  ['1地区の area を 1 つ消す', (c) => { c['1'].metadata.areas.pop(); }],
];

const base = loadCourses();
if (process.argv.includes('--mutate')) {
  let missed = 0;
  for (const [name, f] of MUTATIONS) {
    const c = clone(base);
    f(c);
    if (JSON.stringify(c) === JSON.stringify(base)) throw new Error(`改竄が空振り: ${name}`);
    const r = check(c);
    const by = [...new Set(r.fails.map((x) => x.split(' ')[0]))].join('・');
    console.log(`${r.fails.length ? '検出' : '見逃し'}: ${name} → ${r.fails.length} 件 (${by || '-'})`);
    if (!r.fails.length) missed++;
  }
  if (missed) throw new Error(`${missed} 通りを見逃した`);
  console.log(`改竄 ${MUTATIONS.length} 通りをすべて検出`);
} else {
  const r = check(base);
  for (const f of r.fails.slice(0, 30)) console.log(f);
  if (r.fails.length) throw new Error(`${r.fails.length} 件の不一致`);
  console.log(`A 英語版: ${index.length} 地区 × ${dates.length} 日 = ${r.days} 日枠、英語版の収集日 ${r.collectDays} 日・(日付, 品目) の組 ${r.pairs}。食い違いは裁定済みの ${r.judged.length} 日 (4A 地区 9/15・9/25、英語版の誤植) だけ`);
  console.log(`B 目視: ${PDF_SAMPLES.length} 行 × 品目 = ${r.sampleCells} 欄で不一致 0`);
  console.log(`町内会の数: ${index.length} 地区で案内ページ・英語版・生成が一致`);
  // N = 一次ソースの独立な誤り単位: 表のマス (地区 × 月 × 日付の欄 10) + 燃やすごみの文 (地区ごと)
  const n = index.length * (12 * 10 + 1);
  console.log(`確率的信頼度: N=${n} (表のマス 17 地区 × 12 か月 × 10 欄 + 燃やすごみの文 17)。食い違い 1 欄は英語版の誤植と裁定し、生成 (日本語版) 側の誤りは 0 → 95% で <${ruleOfThreePct(n)}/欄`);
}
