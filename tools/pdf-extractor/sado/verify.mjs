// 佐渡市の照合。独立した照合ソース (別に組まれた版・オープンデータ) は無い。生成 YAML を次と比べる。
//
//   A. PDF のカレンダーのマス (extract.py → eventsOf)。全コース × 365 日。
//      build.mjs と同じ読み取りを使うので、読み取りの誤りはここでは見つからない (生成 YAML の書き換えは見つかる)。
//   L. PDF の凡例の規則 (毎週・第n曜日・年5回の第n曜日)。凡例とずれてよい日 (年末年始・2027年1月の金曜・
//      クリーンセンター工事の 1/23・2/8・12/30) 以外で、生成が凡例と一致するか。凡例とマスは同じ PDF の別の欄で、
//      マスの読み取りの誤り (品目の取りこぼし・別のマスへの割り当て) はここで見つかる。
//   B. PDF_SAMPLES: PDF を画像にして目で読んだ月。パーサとは別の道から来た答え。
//
// 加えて、案内ページの地区の範囲の数と生成の area の数が地区ごとに一致するかを見る。
//
// 使い方: node verify.mjs            照合
//         node verify.mjs --mutate   生成 YAML をメモリ上で書き換え、照合が検出するかを確かめる
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse as yamlParse } from 'yaml';
import { expandRange, periodDates } from '../../_lib/schedule.mjs';
import { ruleOfThreePct } from '../../_lib/verify.mjs';
import { findPython } from '../../_lib/python.mjs';
import { HERE, CACHE, PERIOD, YEAREND, pdfFile } from './sources.mjs';
import { parseIndex, parseAreas, parseLegend, eventsOf, readPdf } from './parse.mjs';

const DIR = join(HERE, '..', '..', '..', 'municipalities', 'niigata', 'sado', PERIOD);
const dates = periodDates(PERIOD);

// PDF を 110dpi の画像にして目で読んだ月 (2026-12-15)。収集のある日をすべて書く (書いていない日は収集なし)。
// 記号: B 燃やす / N 燃やさない / H 発火性危険ごみ / O 粗大 / C 空缶・空びん / P ペットボトル / L 廃プラ / K 古紙
// 端を狙った: 年末年始、2027年1月 (金曜の回がずれる月)、1/23・2/8 (クリーンセンター工事)、斜線マス (8月 24/31・5月 24/31)、
// 指定日の品目 (小木・羽茂)、凡例と違う 12/30 の廃プラ。
// 斜線マスの中ほどの「燃やす」は 2 つの日の両方と読んだ (凡例が毎週月曜)。色だけのマスは下の注記で読んだ。
const PDF_SAMPLES = [
  { id: 'ryotsu-a', ym: '2027-02', days: { 1: 'B', 2: 'C', 3: 'L', 5: 'B', 8: 'N', 10: 'L', 11: 'P', 12: 'B', 15: 'B', 16: 'C', 17: 'L', 18: 'K', 19: 'B', 22: 'B', 24: 'L', 25: 'P', 26: 'B' } },
  { id: 'aikawa-d', ym: '2027-01', days: { 5: 'B', 7: 'LP', 9: 'B', 12: 'BNK', 14: 'L', 15: 'C', 16: 'B', 19: 'BOH', 21: 'LP', 26: 'B', 28: 'L', 29: 'C', 30: 'B' } },
  { id: 'sawata-2', ym: '2026-08', days: { 1: 'B', 3: 'C', 4: 'B', 6: 'L', 8: 'B', 10: 'P', 11: 'B', 12: 'OH', 13: 'L', 15: 'B', 17: 'C', 18: 'BK', 20: 'L', 22: 'B', 24: 'P', 25: 'B', 26: 'N', 27: 'L', 29: 'B', 31: 'C' } },
  { id: 'sawata-2', ym: '2026-12', days: { 1: 'B', 3: 'L', 5: 'B', 7: 'C', 8: 'B', 9: 'OH', 10: 'L', 12: 'B', 14: 'P', 15: 'BK', 17: 'L', 19: 'B', 21: 'C', 22: 'B', 23: 'N', 24: 'L', 26: 'B', 28: 'P', 29: 'B', 30: 'L' } },
  { id: 'kanai-higashi', ym: '2026-08', days: { 3: 'B', 4: 'L', 6: 'P', 7: 'B', 10: 'B', 11: 'L', 12: 'N', 13: 'C', 14: 'B', 17: 'B', 18: 'L', 20: 'P', 21: 'B', 24: 'BK', 25: 'L', 27: 'C', 28: 'B', 31: 'B' } },
  { id: 'hamochi-1', ym: '2026-05', days: { 1: 'N', 2: 'B', 5: 'B', 7: 'L', 8: 'K', 9: 'B', 12: 'BC', 13: 'P', 14: 'L', 16: 'B', 19: 'B', 21: 'L', 23: 'BOH', 24: 'OH', 26: 'BC', 27: 'P', 28: 'L', 30: 'B' } },
  { id: 'ogi', ym: '2026-04', days: { 1: 'L', 2: 'C', 3: 'B', 6: 'B', 8: 'LK', 9: 'P', 10: 'BN', 13: 'B', 15: 'L', 16: 'C', 17: 'BOH', 18: 'OH', 20: 'B', 22: 'L', 23: 'P', 24: 'B', 27: 'B', 29: 'L' } },
  { id: 'hatano-2', ym: '2027-01', days: { 5: 'B', 6: 'N', 7: 'L', 8: 'P', 9: 'B', 12: 'B', 14: 'L', 15: 'C', 16: 'B', 19: 'B', 20: 'K', 21: 'L', 22: 'P', 23: 'B', 26: 'B', 28: 'L', 29: 'C', 30: 'B' } },
  { id: 'ryotsu-e', ym: '2026-08', days: { 1: 'B', 4: 'B', 5: 'P', 6: 'L', 8: 'B', 11: 'B', 13: 'L', 14: 'C', 15: 'B', 18: 'B', 19: 'P', 20: 'L', 21: 'K', 22: 'B', 24: 'N', 25: 'B', 27: 'L', 28: 'C', 29: 'B' } },
];
const CODE = { B: ['burnable'], N: ['non_burnable'], H: ['spray_can'], O: ['oversized'], C: ['beverage_can', 'glass_bottle'], P: ['pet_bottle'], L: ['plastic'], K: ['paper'] };
const ALL_CATS = Object.values(CODE).flat();

// 凡例とずれてよい日 (build.mjs の diffNote と同じ集合)
const LEGEND_EXEMPT = new Set([...YEAREND, '2026-12-30', '2027-01-08', '2027-01-15', '2027-01-22', '2027-01-29', '2027-01-23', '2027-02-08']);
// 松ヶ崎 (畑野地区（長谷～猿八）の一部) は古紙回収が奇数月だけ (凡例の注記)
const SUBCOURSES = { 'hatano-2-matsugasaki': { parent: 'hatano-2', keep: (d, c) => c !== 'paper' || Number(d.slice(5, 7)) % 2 === 1 } };

const loadCourses = () => Object.fromEntries(readdirSync(DIR).filter((f) => f.startsWith('course-')).map((f) => {
  const doc = yamlParse(readFileSync(join(DIR, f), 'utf8'));
  return [doc.metadata.course, doc];
}));

const py = findPython(['pdfplumber']);
const index = parseIndex(readFileSync(join(CACHE, 'index.html'), 'utf8'));
const cells = {};
const legends = {};
for (const d of index) {
  const t = readPdf(py, join(CACHE, pdfFile(d.pdfId)));
  cells[d.id] = eventsOf(t, dates, d.name).events;
  legends[d.id] = parseLegend(t.legend, d.name);
}
for (const [id, s] of Object.entries(SUBCOURSES)) {
  cells[id] = Object.fromEntries(dates.map((d) => [d, cells[s.parent][d].filter((c) => s.keep(d, c))]));
  legends[id] = legends[s.parent];
}

// 凡例の規則でその日に出る品目 (指定日の品目は凡例に日付が無いので除く)
const DOWS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
function legendOn(legend, d, keep) {
  const dt = new Date(d + 'T00:00:00');
  const dow = DOWS[dt.getDay()];
  const nth = Math.floor((dt.getDate() - 1) / 7) + 1;
  const month = dt.getMonth() + 1;
  const out = [];
  for (const [cat, s] of Object.entries(legend)) {
    if (s.kind === 'designated') continue;
    if (!s.days.includes(dow)) continue;
    if (s.kind === 'nth' && !s.occurrences.includes(nth)) continue;
    if (s.months && !s.months.includes(month)) continue;
    if (keep && !keep(d, cat)) continue;
    out.push(cat);
  }
  return out.sort().join(',');
}

function check(courses) {
  const fails = [];
  let days = 0, collectDays = 0, pairs = 0, legendDays = 0;
  const ids = Object.keys(cells);
  for (const id of ids) {
    const doc = courses[id];
    if (!doc) { fails.push(`A ${id}: コースが無い`); continue; }
    const got = expandRange(doc.metadata.period, doc.rules, doc.overrides || [], doc.unknown_periods || []);
    const designated = Object.entries(legends[id]).filter(([, s]) => s.kind === 'designated').map(([c]) => c);
    for (const day of dates) {
      const g = [...(got.get(day) || [])].sort();
      const e = [...cells[id][day]].sort();
      days++;
      if (e.length) { collectDays++; pairs += e.length; }
      if (g.join() !== e.join()) fails.push(`A ${id} ${day}: 生成 [${g}] / マス [${e}]`);
      if (LEGEND_EXEMPT.has(day)) continue;
      legendDays++;
      const gl = g.filter((c) => !designated.includes(c)).join(',');
      const l = legendOn(legends[id], day, SUBCOURSES[id]?.keep);
      if (gl !== l) fails.push(`L ${id} ${day}: 生成 [${gl}] / 凡例 [${l}]`);
    }
  }
  if (Object.keys(courses).length !== ids.length) fails.push(`A: コース数 ${Object.keys(courses).length} / 想定 ${ids.length}`);
  // B
  let sampleCells = 0;
  for (const s of PDF_SAMPLES) {
    const doc = courses[s.id];
    const got = expandRange(doc.metadata.period, doc.rules, doc.overrides || [], doc.unknown_periods || []);
    for (const cat of ALL_CATS) {
      const g = [...got.entries()].filter(([day, cs]) => day.startsWith(s.ym) && cs.includes(cat)).map(([day]) => Number(day.slice(8)));
      const e = Object.entries(s.days).filter(([, codes]) => [...codes].some((k) => CODE[k].includes(cat))).map(([d]) => Number(d));
      sampleCells++;
      if (g.join() !== e.join()) fails.push(`B ${s.id} ${s.ym} ${cat}: 生成 [${g}] / 目視 [${e}]`);
    }
  }
  // 地区の範囲の数 (全域の地区は 1)
  for (const d of index) {
    const page = d.areasText === '全域' ? 1 : parseAreas(d.areasText, d.name).length;
    const n = Object.values(courses).filter((c) => c.metadata.course === d.id || SUBCOURSES[c.metadata.course]?.parent === d.id)
      .reduce((s, c) => s + c.metadata.areas.length, 0);
    if (page !== n) fails.push(`area ${d.id}: 案内ページ ${page} / 生成 ${n}`);
  }
  return { fails, days, collectDays, pairs, legendDays, sampleCells };
}

const clone = (o) => JSON.parse(JSON.stringify(o));
const rule = (doc, cat) => doc.rules.find((r) => r.category === cat);
const shift = (d, n) => d.slice(0, 8) + String(Number(d.slice(8)) + n).padStart(2, '0');
const MUTATIONS = [
  ['両津C 燃やすごみの曜日 土→金', (c) => { rule(c['ryotsu-c'], 'burnable').days = ['TU', 'FR']; }],
  ['両津A 燃やすごみ (日付の列挙) を 1 日消す', (c) => { rule(c['ryotsu-a'], 'burnable').dates.splice(10, 1); }],
  ['相川D 年末年始の休み 1/2 を外す', (c) => { c['aikawa-d'].overrides = c['aikawa-d'].overrides.filter((o) => o.date !== '2027-01-02'); }],
  ['相川D 1/15 の空缶 (override) を消す', (c) => { c['aikawa-d'].overrides = c['aikawa-d'].overrides.filter((o) => !(o.date === '2027-01-15' && o.category === 'beverage_can')); }],
  ['佐和田2 燃やさないごみ 第4→第3', (c) => { rule(c['sawata-2'], 'non_burnable').occurrences = [3]; }],
  ['佐和田2 空缶の第5を落とす', (c) => { const r = rule(c['sawata-2'], 'beverage_can'); r.occurrences = [1, 3]; }],
  ['佐和田2 ガラスびんだけ規則を消す', (c) => { c['sawata-2'].rules = c['sawata-2'].rules.filter((r) => r.category !== 'glass_bottle'); }],
  ['金井東 発火性危険ごみの 1 日をずらす', (c) => { const r = rule(c['kanai-higashi'], 'spray_can'); r.dates = r.dates.map((d, i) => (i === 2 ? shift(d, 1) : d)); }],
  ['羽茂1 粗大ごみ 5/24 (日曜) を消す', (c) => { const r = rule(c['hamochi-1'], 'oversized'); r.dates = r.dates.filter((d) => d !== '2026-05-24'); }],
  ['小木 古紙回収を第2→第3', (c) => { rule(c['ogi'], 'paper').occurrences = [3]; }],
  ['松ヶ崎 古紙回収に偶数月 (2026-06-17) を足す', (c) => { const r = rule(c['hatano-2-matsugasaki'], 'paper'); r.dates = [...r.dates, '2026-06-17'].sort(); }],
  ['赤泊 平日に休みを足す (2026-07-07)', (c) => { c['akadomari'].overrides.push({ date: '2026-07-07', cancelled: true }); }],
  ['新穂1 と 新穂2 の日程を入れ替える', (c) => { const t = c['niibo-1'].rules; c['niibo-1'].rules = c['niibo-2'].rules; c['niibo-2'].rules = t; }],
  ['真野1 の area を 1 つ消す', (c) => { c['mano-1'].metadata.areas.pop(); }],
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
  const n = Object.keys(cells).length;
  console.log(`A マス: ${n} コース × ${dates.length} 日 = ${r.days} 日枠、マスの収集日 ${r.collectDays} 日・(日付, 品目) の組 ${r.pairs} で不一致 0 (build と同じ読み取り)`);
  console.log(`L 凡例: ${r.legendDays} 日枠 (凡例とずれてよい ${LEGEND_EXEMPT.size} 日を除く) で生成と凡例が一致`);
  console.log(`B 目視: ${PDF_SAMPLES.length} か月 × ${ALL_CATS.length} 品目 = ${r.sampleCells} 欄で不一致 0`);
  console.log(`area の数: ${index.length} 地区で案内ページと生成が一致`);
  // N = 一次ソースの独立な誤り単位: 地区 × 凡例の区分 (8 欄)。凡例とマスが一致することを全日で見ているので、
  // 区分ごとの規則 (曜日・回) が誤り単位になる
  const units = index.length * 8;
  console.log(`確率的信頼度: N=${units} (32 地区 × 凡例の 8 区分)。不一致 0 → 95% で <${ruleOfThreePct(units)}/区分 (独立ソースではなく同じ PDF の凡例とマスの自己照合)`);
}
