// 東川町の照合。
//
//   A  表の読み取り: extract.py (PDF のテキスト層) と、PDF を画像にして目で読んだ表 (下の VISUAL) を全マスで比べる
//   B  生成 YAML: sources.mjs の単位の対応表を、schedule.mjs を使わずに全日へ展開し、生成 YAML の展開と比べる。
//      あわせて、単位の名前が 1 つ残らずどれか 1 つのコースの area になっていることを確かめる
//
// 日付を並べた資料 (カレンダー) は町が公開していないので、日付レベルの独立照合は無い。
// 使い方: node verify.mjs [--mutate]   (--mutate は生成 YAML を書き換えて B が検出することを確かめる)
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse as yamlParse } from 'yaml';
import { expandRange, periodDates, isUnknown } from '../../_lib/schedule.mjs';
import { ruleOfThreePct } from '../../_lib/verify.mjs';
import { findPython } from '../../_lib/python.mjs';
import { HERE, CACHE, FILES, PERIOD, UNITS, RESOURCE_CATS } from './sources.mjs';
import { YEAREND_CLOSED } from './yearend.mjs';

const DIR = join(HERE, '..', '..', '..', 'municipalities', 'hokkaido', 'higashikawa-town', PERIOD);

// ── A. 目で読んだ表 (2026-12-15、PDF を 110dpi の画像にして読んだ。数字は半角で書き写した) ──
const VISUAL = {
  burnable: {
    MO: ['東町1〜3丁目', '東町4丁目1〜7番', '南町3・4丁目'],
    TU: ['南町1・2丁目', '西町1丁目', '新栄団地',
      '西町6・7丁目', '西町10〜12丁目', '西町8丁目11〜29番', '西町9丁目8〜30番', '北町6・7丁目', '北町10〜13丁目',
      '北町8丁目11〜15番', '北町9丁目11〜15番', '西7号〜西12号'],
    WE: ['西町2・3丁目', '西町4・5丁目', 'キトウシ西1丁目', 'キトウシ南1・2丁目', '東町4丁目9〜15番',
      '西2号〜西6号', '北7線（西2号〜東8号）'],
    TH: ['北町1〜3丁目', '北町4丁目1〜12番', '北町5丁目1〜11番', '1号〜東12号', '東8号北1丁目', '北5線（1号〜東10号）'],
    FR: ['北町7丁目2〜5番', '北町8丁目1〜9番', '北町9丁目1〜9番', '西町7丁目2番', '西町8丁目1〜10番', '西町9丁目1〜7番'],
  },
  non_burnable: {
    '1-TU': ['西11号・西12号'],
    '1-WE': ['西町10〜12丁目', '西9号・西10号', '北町10〜13丁目', '新栄団地（戸別収集）'],
    '1-TH': ['西町6・7丁目', '西町8丁目11〜29番', '西町9丁目8〜30番', '北町6・7丁目', '西7号・西8号', '北町8丁目11〜15番', '北町9丁目9〜11番'],
    '1-FR': ['東町1〜3丁目', '東町4丁目1〜7番', '南町3・4丁目'],
    '2-TU': ['西5号・西6号', '北町4丁目12・13番'],
    '2-WE': ['西3号・西4号', 'キトウシ西1丁目', 'キトウシ南1・2丁目'],
    '2-TH': ['西2号', '北7線（西2号〜東8号）'],
    '2-FR': ['南町1・2丁目', '西町1丁目'],
    '3-TU': ['1号', '北5線（1号〜東10号）'],
    '3-WE': ['東2号〜東5号（南〜北4線）'],
    '3-TH': ['東6号〜東12号（南〜北2線）', '東8号北1丁目'],
    '3-FR': ['西町2〜5丁目', '西町8丁目1〜10番', '西町9丁目1〜7番', '北町7丁目2〜5番', '北町8・9丁目1〜9番'],
    '4-TU': [], '4-WE': [], '4-TH': [],
    '4-FR': ['北町1〜3丁目', '北町4丁目1〜12番', '北町5丁目1〜8番'],
  },
  resource: {
    '1,3': ['西2号〜西12号・1号〜東12号', '東町4丁目・西町4〜12丁目', '南町4丁目・北町4〜13丁目', 'キトウシ西1丁目・南1・2丁目', '東8号北1丁目・新栄'],
    '2,4': ['東町1〜3丁目・西町1〜3丁目', '南町1〜3丁目・北町1〜3丁目'],
  },
};
const norm = (s) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));

const table = JSON.parse(execFileSync(findPython(['pdfplumber']), [join(HERE, 'extract.py'), join(CACHE, FILES.schedule)],
  { encoding: 'utf8', maxBuffer: 1 << 24 }));
let cellsA = 0, wordsA = 0;
const diffA = [];
const cmpCell = (where, got, want) => {
  cellsA++; wordsA += want.length;
  const g = got.map(norm).join(' | '), w = want.join(' | ');
  if (g !== w) diffA.push(`${where}: PDF [${g}] / 目視 [${w}]`);
};
for (const d of Object.keys(VISUAL.burnable)) {
  const t = table.burnable[d];
  cmpCell(`燃やせる ${d}`, [...t.kobetsu, ...t.station], VISUAL.burnable[d]);
}
for (const k of Object.keys(VISUAL.non_burnable)) cmpCell(`燃やせない ${k}`, table.non_burnable[k], VISUAL.non_burnable[k]);
for (const k of Object.keys(VISUAL.resource)) cmpCell(`資源 ${k}`, table.resource[k], VISUAL.resource[k]);
if (Object.keys(table.burnable).length !== 5 || Object.keys(table.non_burnable).length !== 16 || Object.keys(table.resource).length !== 2) {
  diffA.push('マスの数が目視の表と違う');
}
if (diffA.length) { console.log(diffA.join('\n')); throw new Error(`照合 A: ${diffA.length} マスで不一致`); }
console.log(`照合 A: ${cellsA} マス・${wordsA} 語で PDF のテキスト層と目視の表が一致`);

// ── B. 生成 YAML ──
const loadDocs = () => readdirSync(DIR).filter((f) => /^course-.*\.yaml$/.test(f)).sort()
  .map((f) => ({ f, doc: yamlParse(readFileSync(join(DIR, f), 'utf8')) }));
const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const dates = periodDates(PERIOD);
// 単位の規則を、schedule.mjs を使わずに展開する
function expectOf(u, d) {
  if (YEAREND_CLOSED.includes(d)) return '';
  const [y, m, dd] = d.split('-').map(Number);
  const w = DOW[new Date(Date.UTC(y, m - 1, dd)).getUTCDay()];
  const n = Math.ceil(dd / 7);
  const out = [];
  if (u.b && u.b[0] === w) out.push('burnable');
  if (u.nb && u.nb[1] === w && u.nb[0] === n) out.push('non_burnable');
  if (w === 'SA' && u.r[0].split(',').map(Number).includes(n)) out.push(...RESOURCE_CATS);
  return out.sort().join(',');
}
const unitOf = new Map(UNITS.flatMap((u) => u.names.map((n) => [n, u])));

function checkB(docs) {
  const problems = [];
  const seen = new Map();
  let days = 0, pairs = 0;
  for (const { f, doc } of docs) {
    const { metadata, rules, overrides = [], unknown_periods: unknown = [] } = doc;
    const ex = expandRange(metadata.period, rules, overrides, unknown);
    // 祝日以外に不明の区間が無いこと (不明で照合をすり抜けないように、区間の数と長さも見る)
    const unknownDays = dates.filter((d) => isUnknown(d, unknown));
    if (unknownDays.length > 8) problems.push(`${f}: 不明の日が ${unknownDays.length} 日`);
    // 年末年始は町の発表で決まっているので、不明が残っていないこと
    if (unknownDays.some((d) => d >= '2026-12-29' && d <= '2027-01-05')) problems.push(`${f}: 年末年始に不明の日が残っている`);
    for (const a of metadata.areas) {
      const u = unitOf.get(a.name);
      if (!u) { problems.push(`${f}: area「${a.name}」が単位の対応表に無い`); continue; }
      if (seen.has(a.name)) problems.push(`${f}: area「${a.name}」が ${seen.get(a.name)} にもある`);
      seen.set(a.name, f);
      for (const d of dates) {
        if (isUnknown(d, unknown)) continue;
        const want = expectOf(u, d);
        const got = [...(ex.get(d) ?? [])].sort().join(',');
        if (want !== got) { problems.push(`${f} ${a.name} ${d}: YAML [${got}] / 表 [${want}]`); break; }
        if (want) { days++; pairs += want.split(',').length; }
      }
    }
  }
  for (const n of unitOf.keys()) if (!seen.has(n)) problems.push(`単位「${n}」がどのコースにも無い`);
  return { problems, days, pairs, areas: seen.size };
}

const base = checkB(loadDocs());
if (base.problems.length) { console.log(base.problems.slice(0, 20).join('\n')); throw new Error(`照合 B: ${base.problems.length} 件の不一致`); }
// N = 単位の数 × 区分の数 (燃やせる・燃やせない・資源)。1 つの読み違いで壊れる最小の単位
const N = UNITS.length * 3;
console.log(`照合 B: ${loadDocs().length} コース・${base.areas} area、収集日 ${base.days} 日 (area ごと)・(日付, 品目) の組 ${base.pairs} で不一致 0`);
console.log(`  N = 単位 ${UNITS.length} × 3 区分 = ${N} → 95% 信頼で読み違い <${ruleOfThreePct(N)}/区分 (表の読み取りと単位の割り当ての照合 A・B に限る)`);

// ── 改竄試験 ──
if (process.argv.includes('--mutate')) {
  const find = (docs, name) => docs.find(({ doc }) => doc.metadata.areas.some((a) => a.name === name));
  const rule = (d, cat) => d.doc.rules.find((r) => r.category === cat);
  const M = [
    ['東町1丁目 燃やせる 月→火', (docs) => { const r = rule(find(docs, '東町1丁目'), 'burnable'); r.days = ['TU']; return r.days; }],
    ['西町8丁目（11〜29番） 燃やせない 第1→第2', (docs) => { const r = rule(find(docs, '西町8丁目（11〜29番）'), 'non_burnable'); r.occurrences = [2]; return r.occurrences; }],
    ['北町1丁目 燃やせない 金→木', (docs) => { const r = rule(find(docs, '北町1丁目'), 'non_burnable'); r.days = ['TH']; return r.days; }],
    ['キトウシ南1丁目 資源 1・3→2・4 (ペットボトルだけ)', (docs) => { const d = find(docs, 'キトウシ南1丁目'); const r = rule(d, 'pet_bottle'); r.occurrences = [2, 4]; return r.occurrences; }],
    ['西2号 びんを消す', (docs) => { const d = find(docs, '西2号'); const n = d.doc.rules.length; d.doc.rules = d.doc.rules.filter((r) => r.category !== 'glass_bottle'); return n !== d.doc.rules.length; }],
    ['北町4丁目（13番） 燃やせるごみを足す', (docs) => { const d = find(docs, '北町4丁目（13番）'); d.doc.rules.push({ category: 'burnable', pattern: 'weekly', days: ['TH'] }); return d.doc.rules.length; }],
    ['西町1丁目を別のコースへ移す', (docs) => {
      const from = find(docs, '西町1丁目'), to = find(docs, '東町1丁目');
      const a = from.doc.metadata.areas.findIndex((x) => x.name === '西町1丁目');
      to.doc.metadata.areas.push(from.doc.metadata.areas.splice(a, 1)[0]); return to.f !== from.f;
    }],
    ['南町3丁目 平日に休止を足す', (docs) => { const d = find(docs, '南町3丁目'); (d.doc.overrides ??= []).push({ date: '2026-06-08', cancelled: true }); return d.doc.overrides.length; }],
    ['東町1丁目 年末年始の休みを外す', (docs) => { const d = find(docs, '東町1丁目'); const n = d.doc.overrides.length; d.doc.overrides = d.doc.overrides.filter((o) => o.date !== '2027-01-04'); return n !== d.doc.overrides.length; }],
    ['西町6丁目 平日を不明にする', (docs) => { const d = find(docs, '西町6丁目'); d.doc.unknown_periods.push({ from: '2026-05-11', to: '2026-06-30', reason: 'x' }); return d.doc.unknown_periods.length; }],
  ];
  let caught = 0;
  for (const [label, fn] of M) {
    const docs = loadDocs();
    const before = JSON.stringify(docs);
    const changed = fn(docs);
    if (JSON.stringify(docs) === before || !changed) throw new Error(`改竄が空振り: ${label}`);
    const r = checkB(docs);
    console.log(`  改竄 ${r.problems.length ? '検出' : '見逃し'}: ${label}${r.problems.length ? ` (${r.problems[0].slice(0, 70)}…)` : ''}`);
    if (r.problems.length) caught++;
  }
  if (caught !== M.length) throw new Error(`改竄試験: ${M.length} 通り中 ${caught} 通りしか検出できない`);
  console.log(`改竄試験: ${M.length} 通りすべて検出`);
}
