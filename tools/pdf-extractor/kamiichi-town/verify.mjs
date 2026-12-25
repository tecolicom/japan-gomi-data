// 上市町: 生成した course YAML の照合。build とは別の書き方で読み直して突き合わせる。
//
// 町からは、日付で並べた別の資料 (地区別の収集日一覧・検索など) が出ていない。カレンダー PDF の中の
// 3 つの表現 (凡例の文字・暦のマスの札・目で読んだ見本) と、祝日の暦で確かめる。
//   A 凡例を verify 自身の読み方で読み、area ごとの札を決め直す。生成した YAML を 365 日展開したものが、
//     暦のマスのその札とすべての日で一致する (欄の 2 地区は欄の日程から「収集なし」の日を除いたもの)
//   B 平日の祝日 (国民の祝日・振替休日・国民の休日) が、暦の「収集なし」か「可燃のみ」とちょうど一致する
//     (ほかに「収集なし」があるのは 12/30・12/31 だけ)
//   C 3 か月 (7 月・12 月・2 月) を画像で目で読んだ見本が、calendar.py の読んだ暦のマスと一致する
//   D 改竄試験: YAML を書き換えると A〜C のどれかが必ず検出する
//
// 使い方: node verify.mjs (build と同じく research/ の PDF を読む)
import { readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { periodDates, expandRange, isoDate } from '../../_lib/schedule.mjs';
import { findPython } from '../../_lib/python.mjs';
import { RESEARCH, PERIOD, CALENDARS, DISTRICTS } from './sources.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const DIR = join(HERE, '../../../municipalities/toyama/kamiichi-town', PERIOD);
const RESOURCE = ['beverage_can', 'spray_can', 'metal', 'glass_bottle', 'pet_bottle', 'paper'];
const CATS = { 可燃: ['burnable'], 不燃: ['non_burnable'], プラ: ['plastic'], 資源: RESOURCE };
const ALL = Object.values(CATS).flat();

const docs = readdirSync(DIR).filter((f) => f.endsWith('.yaml')).sort().map((f) => parseYaml(readFileSync(join(DIR, f), 'utf8')));
const py = findPython(['pdfplumber']);
const read = JSON.parse(execFileSync(py, ['-I', join(HERE, 'calendar.py'), ...CALENDARS.map((c) => join(RESEARCH, c.file))],
  { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));
const dates = periodDates(PERIOD);

// 暦のマス (calendar.py) → Map<iso, {codes, nashi, nomi}>。2 日分のマスは両方の日に付ける
const cells = new Map();
for (const c of CALENDARS) {
  for (const m of read[c.file].months) {
    const y = m.month >= 4 ? 2026 : 2027;
    for (const x of m.cells) for (const d of [x.day, x.extra].filter(Boolean)) cells.set(isoDate(new Date(y, m.month - 1, d)), x);
  }
}
if (dates.some((d) => !cells.has(d))) throw new Error('暦のマスが期間を覆わない');

// ── 凡例を読み直す ──
// 枠の本文から、地区ごとの「（…）」の中身を取り出し、area がその枠に入るかを 1 つずつ判定する
const flat = (s) => s.replace(/\s|　/g, '').replace(/\(/g, '（').replace(/\)/g, '）');
const unitDistrict = new Map(DISTRICTS.flatMap((d) => (d.units || []).map((u) => [u, d.name])));
function inBox(name, text) {
  const t = flat(text);
  const whole = /^(.+)地区$/.exec(name);
  const m = /^(.+?)（(.+)）$/.exec(name);
  const unit = whole ? null : m ? m[1] : name;
  const district = whole ? whole[1] : unitDistrict.get(unit);
  if (!district) throw new Error(`verify: ${name} の地区が分からない`);
  const seg = new RegExp(`◇${district}(?:（([^）]*)）)?(?=◇|※|$)`).exec(t);
  if (!seg) return false;
  if (seg[1] === undefined) return true; // 地区名だけ = 地区の全部
  if (whole) return false;
  const list = seg[1].split('、');
  if (!m) return list.includes(unit);
  const label = m[2];
  if (list.includes(unit)) return true; // 「北島」= 北島の全部
  if (list.includes(unit + label)) return true; // 「北島8・9班」
  if (label.endsWith('を除く') && list.includes(`※${unit}`) && t.includes(`※${unit}は${label}`)) return true;
  // プラB だけ「北島1〜7班」と書く (残り = 8・9班を除く)。sources.mjs の読みと同じ前提
  if (unit === '北島' && label === '8・9班を除く' && list.includes('北島1〜7班')) return true;
  return false;
}
const JA = { 日: 0, 月: 1, 火: 2, 水: 3, 木: 4, 金: 5, 土: 6 };
const z2h = (s) => s.replace(/[０-９]/g, (c) => String(c.charCodeAt(0) - 0xff10));
// 見出し → その日に当たるか (曜日と、その月の何回目かを直接数える)
function hits(head, iso) {
  const h = z2h(flat(head)), d = new Date(...iso.split('-').map((x, i) => Number(x) - (i === 1 ? 1 : 0)));
  const days = [...h.matchAll(/([日月火水木金土])曜日/g)].map((x) => JA[x[1]]);
  if (!days.length) throw new Error(`verify: 見出し ${head}`);
  if (!days.includes(d.getDay())) return false;
  const nth = [...h.matchAll(/第?(\d)/g)].map((x) => Number(x[1]));
  return nth.length === 0 || nth.includes(Math.ceil(d.getDate() / 7));
}
const boxes = read[CALENDARS[0].file].boxes;
if (JSON.stringify(boxes) !== JSON.stringify(read[CALENDARS[1].file].boxes)) throw new Error('凡例が上半期と下半期で違う');

// 期待値: area の札 → 日ごとの品目 (暦のマスにその札があれば、その区分の品目)
const bottom = flat(read[CALENDARS[0].file].bottom.join(''));
function expectedFor(name) {
  const special = [['中村', '白萩東部', '毎月第２・４金曜日'], ['折戸', '白萩東部', '毎月第２・４金曜日'], ['浅生', '大岩', '毎週金曜日'], ['塩谷', '大岩', '毎週金曜日']].find((s) => s[0] === name);
  const out = new Map();
  if (special) {
    if (!bottom.includes(`◇${special[1]}（`) || !bottom.includes(special[2]) || !bottom.includes('可燃・不燃・プラスチック・資源物すべて収集します。')) throw new Error(`欄に ${name} が無い`);
    for (const d of dates) if (hits(special[2], d) && !cells.get(d).nashi && !cells.get(d).nomi) out.set(d, [...ALL].sort().join());
    return { codes: [], out };
  }
  const codes = boxes.filter((b) => inBox(name, b.text)).map((b) => b.code);
  for (const d of dates) {
    const cats = cells.get(d).codes.filter((c) => codes.includes(c)).flatMap((c) => CATS[c.slice(0, 2)]);
    if (cats.length) out.set(d, cats.sort().join());
  }
  return { codes, out };
}

// ── A: 生成した YAML と暦のマス ──
function checkA(ds, log = false) {
  let bad = 0;
  const seen = new Set();
  for (const doc of ds) {
    if (doc.metadata.period !== PERIOD) bad++;
    const got = expandRange(PERIOD, doc.rules, doc.overrides || [], []);
    for (const a of doc.metadata.areas) {
      if (seen.has(a.name)) bad++;
      seen.add(a.name);
      const { codes, out } = expectedFor(a.name);
      const kinds = codes.map((c) => c.slice(0, 2)).sort().join();
      if (codes.length && !['プラ,不燃,可燃,資源', 'プラ,不燃,可燃'].includes(kinds)) { bad++; if (log) console.error(`${a.name}: 札 ${codes}`); }
      for (const d of dates) {
        const g = [...(got.get(d) || [])].sort().join(), w = out.get(d) || '';
        if (g !== w) { bad++; if (log && bad <= 5) console.error(`A ${doc.metadata.course} ${a.name} ${d}: YAML [${g}] / 暦 [${w}]`); }
      }
    }
  }
  // 凡例と欄に出る名前がすべて area になっている (area の数は sources.mjs の一覧と同じ)
  const want = DISTRICTS.reduce((n, d) => n + (d.units ? d.units.reduce((k, u) => k + (d.parts?.[u] ? 2 : 1), 0) : 1), 0);
  if (seen.size !== want) { bad++; if (log) console.error(`area ${seen.size} / 一覧 ${want}`); }
  return bad;
}

// ── B: 祝日 ──
// 2026-04〜2027-03 の平日の祝日・振替休日・国民の休日 (内閣府「国民の祝日について」による)
const HOLIDAYS = ['2026-04-29', '2026-05-04', '2026-05-05', '2026-05-06', '2026-07-20', '2026-08-11', '2026-09-21', '2026-09-22', '2026-09-23',
  '2026-10-12', '2026-11-03', '2026-11-23', '2027-01-01', '2027-01-11', '2027-02-11', '2027-02-23', '2027-03-22'];
function checkB(cs) {
  const marked = dates.filter((d) => cs.get(d).nashi || cs.get(d).nomi);
  const want = [...HOLIDAYS, '2026-12-30', '2026-12-31'].sort();
  return marked.join() === want.join() ? 0 : 1;
}

// ── C: 目で読んだ見本 (画像を 300 dpi で描いて拡大して読んだもの。曜日の列ごと、平日だけ) ──
const SAMPLES = {
  '2026-07': {
    1: '不燃B プラC 資源A', 2: '可燃A 不燃C プラD', 3: '可燃B プラE', 6: '可燃A プラA', 7: '可燃B プラB', 8: '不燃A プラC 資源B', 9: '可燃A プラD 資源C', 10: '可燃B プラE',
    13: '可燃A プラA', 14: '可燃B プラB', 15: '不燃B プラC 資源A', 16: '可燃A 不燃C プラD', 17: '可燃B プラE', 20: '可燃A のみ', 21: '可燃B プラB', 22: '不燃A プラC 資源B',
    23: '可燃A プラD 資源C', 24: '可燃B プラE', 27: '可燃A プラA', 28: '可燃B プラB', 29: 'プラC', 30: '可燃A プラD', 31: '可燃B プラE',
  },
  '2026-12': {
    1: '可燃B プラB', 2: '不燃B プラC 資源A', 3: '可燃A 不燃C プラD', 4: '可燃B プラE', 7: '可燃A プラA', 8: '可燃B プラB', 9: '不燃A プラC 資源B', 10: '可燃A プラD 資源C',
    11: '可燃B プラE', 14: '可燃A プラA', 15: '可燃B プラB', 16: '不燃B プラC 資源A', 17: '可燃A 不燃C プラD', 18: '可燃B プラE', 21: '可燃A プラA', 22: '可燃B プラB',
    23: '不燃A プラC 資源B', 24: '可燃A プラD 資源C', 25: '可燃B プラE', 28: '可燃A プラA', 29: '可燃B プラB', 30: '収集なし', 31: '収集なし',
  },
  '2027-02': {
    1: '可燃A プラA', 2: '可燃B プラB', 3: '不燃B プラC 資源A', 4: '可燃A 不燃C プラD', 5: '可燃B プラE', 8: '可燃A プラA', 9: '可燃B プラB', 10: '不燃A プラC 資源B',
    11: '可燃A のみ', 12: '可燃B プラE', 15: '可燃A プラA', 16: '可燃B プラB', 17: '不燃B プラC 資源A', 18: '可燃A 不燃C プラD', 19: '可燃B プラE', 22: '可燃A プラA',
    23: '収集なし', 24: '不燃A プラC 資源B', 25: '可燃A プラD 資源C', 26: '可燃B プラE',
  },
};
function checkC(cs, log = true) {
  let bad = 0, n = 0;
  for (const [ym, days] of Object.entries(SAMPLES)) {
    const [y, m] = ym.split('-').map(Number);
    const last = new Date(y, m, 0).getDate();
    for (let d = 1; d <= last; d++) {
      const iso = isoDate(new Date(y, m - 1, d)), dow = new Date(y, m - 1, d).getDay();
      if (dow === 0 || dow === 6) continue;
      n++;
      const c = cs.get(iso);
      const got = [...c.codes, ...(c.nomi ? ['のみ'] : []), ...(c.nashi ? ['収集なし'] : [])].join(' ');
      if (got !== (days[d] ?? '')) { bad++; if (log) console.error(`C ${iso}: 見本 [${days[d]}] / 読み取り [${got}]`); }
    }
  }
  return { bad, n };
}

let fail = 0;
const a = checkA(docs, true);
console.log(`A YAML ${docs.length} コース・${docs.reduce((s, d) => s + d.metadata.areas.length, 0)} area × ${dates.length} 日を暦のマスと照合: 不一致 ${a}`);
fail += a;
const b = checkB(cells);
console.log(`B 平日の祝日 ${HOLIDAYS.length} 日 + 12/30・12/31 = 暦の「収集なし」「可燃のみ」: ${b ? '不一致' : '一致'}`);
fail += b;
const c = checkC(cells);
console.log(`C 目で読んだ見本 ${c.n} 日 (7月・12月・2月の平日): 不一致 ${c.bad}`);
fail += c.bad;

// ── D: 改竄試験 ──
const clone = () => structuredClone(docs);
const byId = (ds, id) => ds.find((d) => d.metadata.course === id);
const cellClone = () => new Map([...cells].map(([k, v]) => [k, structuredClone(v)]));
const tampers = [
  ['収集なしの休みを 1 つ消す', () => { const ds = clone(); byId(ds, 'ka-fa-pe-sa').overrides.shift(); return checkA(ds); }],
  ['「可燃のみ」の燃やせるごみだけの日を消す (2/11)', () => { const ds = clone(); const d = byId(ds, 'ka-fb-pb-sc'); d.overrides = d.overrides.filter((o) => !o.category); return checkA(ds); }],
  ['「可燃のみ」の日の休みを消す (7/20)', () => { const ds = clone(); const d = byId(ds, 'kb-fa-pa-sa'); d.overrides = d.overrides.filter((o) => String(o.date).slice(0, 10) !== '2026-07-20'); return checkA(ds); }],
  ['プラの曜日を変える', () => { const ds = clone(); byId(ds, 'ka-fa-pe-sa').rules.find((r) => r.category === 'plastic').days = ['TH']; return checkA(ds); }],
  ['可燃の曜日を 1 つ減らす', () => { const ds = clone(); byId(ds, 'kb-fc-pc-sc').rules.find((r) => r.category === 'burnable').days = ['TU']; return checkA(ds); }],
  ['不燃の第n を変える', () => { const ds = clone(); byId(ds, 'kb-fb-pa').rules.find((r) => r.category === 'non_burnable').occurrences = [1, 2]; return checkA(ds); }],
  ['資源物の品目を 1 つ消す', () => { const ds = clone(); const d = byId(ds, 'ka-fa-pb-sa'); d.rules = d.rules.filter((r) => r.category !== 'paper'); return checkA(ds); }],
  ['資源物の無い湯上野に資源物を足す', () => { const ds = clone(); const d = byId(ds, 'kb-fb-pa'); d.rules.push({ category: 'paper', pattern: 'monthly_nth', days: ['WE'], occurrences: [2, 4] }); return checkA(ds); }],
  ['area を別のコースへ移す', () => { const ds = clone(); const x = byId(ds, 'kb-fa-pd-sa').metadata.areas.pop(); byId(ds, 'ka-fa-pb-sa').metadata.areas.push(x); return checkA(ds); }],
  ['area を消す', () => { const ds = clone(); byId(ds, 'kb-fb-pa-sb').metadata.areas.pop(); return checkA(ds); }],
  ['北島の 2 つを入れ替える', () => { const ds = clone(); const p = byId(ds, 'kb-fb-pa-sb').metadata.areas.find((x) => x.name.startsWith('北島')); const q = byId(ds, 'ka-fb-pb-sb').metadata.areas.find((x) => x.name.startsWith('北島')); [p.name, q.name] = [q.name, p.name]; return checkA(ds); }],
  ['白萩東部の第n を変える', () => { const ds = clone(); for (const r of byId(ds, 'shirahagi-tobu').rules) r.occurrences = [1, 3]; return checkA(ds); }],
  ['浅生・塩谷の 1/1 の休みを消す', () => { const ds = clone(); byId(ds, 'oiwa-aso-shioya').overrides = []; return checkA(ds); }],
  ['休みでない日に休みを足す', () => { const ds = clone(); byId(ds, 'ka-fa-pe-sa').overrides.push({ date: '2026-06-01', cancelled: true }); return checkA(ds); }],
  ['期間を変える', () => { const ds = clone(); ds[0].metadata.period = '2026-04--2027-02'; return checkA(ds); }],
  ['暦の読み取りで「収集なし」を 1 つ落とす', () => { const cs = cellClone(); cs.get('2026-11-03').nashi = false; return checkB(cs); }],
  ['暦の読み取りで札を 1 つ落とす', () => { const cs = cellClone(); cs.get('2026-07-08').codes = cs.get('2026-07-08').codes.slice(1); return checkC(cs, false).bad; }],
];
let caught = 0;
for (const [label, fn] of tampers) {
  const n = fn();
  if (n > 0) caught++; else { fail++; console.error(`D 検出できない改竄: ${label}`); }
}
console.log(`D 改竄 ${tampers.length} 通り: 検出 ${caught}`);
if (fail) { console.error(`照合失敗 ${fail}`); process.exit(1); }
console.log('OK');
