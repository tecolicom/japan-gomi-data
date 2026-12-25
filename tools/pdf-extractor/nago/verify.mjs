// 名護市の照合。日付レベルの独立ソースは無い (ハンドブックは曜日規則だけで日付が無い)。
//
//   A. 一覧の「地区」列の 2 回目の読み (130dpi、1 回目の 200dpi の転記とは別に読んだ) ↔ 生成 YAML の area → コース
//   B. 地区ページの見出しの地域名 ↔ 生成 YAML の area (A 地区・E 地区は全部、B〜D 地区は見出しに名前のある地域)
//   C. 地区ページの曜日表 (一覧とは別の組版) ↔ 生成 YAML の規則 (全区分)
//   D. 年末年始のお知らせ ↔ 生成 YAML の 12/31・1/1・1/4
//   E. 改竄: 生成 YAML を欄ごとに書き換えて A〜D が落ちること / 転記を書き換えて build が止まること
//
// C の地区ページは build も一覧との突き合わせに使う (一致しなければ build が止まる)。
// ここでは生成 YAML そのものを読んで比べ、規則の組み立てと YAML の手書き換えを見る。
// 共有しているもの: 区分 → 語彙の対応 (COLUMN_CATS / ICON_CATS)。そこの誤りは見つからない。
// 使い方: node verify.mjs   (先に node fetch.mjs と build)
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse as yamlParse } from 'yaml';
import { expandRange } from '../../_lib/schedule.mjs';
import { ruleOfThreePct } from '../../_lib/verify.mjs';
import { HERE, PERIOD, DISTRICT_PAGES, CAT_ORDER } from './sources.mjs';
import { districtRulesFromPages } from './parse.mjs';
import { loadInputs, buildCourses } from './build.mjs';

const DIR = join(HERE, '../../../municipalities/okinawa/nago', PERIOD);

// A. 一覧 (34〜35 ページ) を 130dpi の画像で上から読んだ「地域 地区」。地域詳細のある行は「地域/詳細の頭」
const SECOND_READING = `
東江 A|字名護/字 C|旭川 B|安部 D|安和 B|伊差川 D|稲嶺 D|内原 D|宇茂佐 B|宇茂佐の森 B|運天原 D|大浦 D|大川 D|大北 C|
大中/1 A|大中/2 C|大西/1 A|大西/2 C|大東/1 A|大東/2 C|大南/1 A|大南/2 B|大南/3 C|親川 D|勝山 B|嘉陽 D|川上 D|我部 D|我部祖河 D|
喜瀬 A|許田 A|久志 A|城 A|源河/源 D|源河/オ E|幸喜 A|古我知 D|
呉我 D|数久田 A|済井出 D|瀬嵩 D|底仁屋 D|田井等 D|汀間 D|天仁屋 D|豊原 A|仲尾 D|仲尾次 D|中山 B|為又/為 C|為又/県 B|
二見/二 D|二見/国 A|振慶名 D|辺野古 A|真喜屋 D|三原 D|港 A|宮里/1 B|宮里/7 C|屋我 D|屋部 B|山田 D|山入端 B|世冨慶 A|饒平名 D`;

// B. 地区ページの見出しに名前のある地域と、その地区にあるはずの行 (「地域/詳細の頭」)
const HEADING_AREAS = {
  A: ['大中/1', '大西/1', '大南/1', '大東/1', '東江', '城', '港', '世冨慶', '幸喜', '喜瀬', '許田', '久志', '豊原', '数久田', '辺野古', '二見/国'],
  B: ['大南/2', '為又/県', '宮里/1'],
  C: ['大北', '大中/2', '大西/2', '大東/2', '大南/3', '宮里/7', '為又/為'],
  E: ['源河/オ'],
};
const EXACT = ['A', 'E']; // 見出しが地域を列挙している地区 (B〜D は「屋部地域全域」のような書き方を含む)

const keyOf = (a) => (a.note ? `${a.name}/${a.note[0]}` : a.name);
const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

function loadDocs() {
  return readdirSync(DIR).filter((f) => f.startsWith('course-')).map((f) => yamlParse(readFileSync(join(DIR, f), 'utf8')));
}

function ruleKey(r) {
  if (r.pattern === 'weekly') return `weekly:${r.days.join(',')}`;
  if (r.pattern === 'monthly_nth') return `nth:${r.days.join(',')}:${r.occurrences.join(',')}`;
  return `?:${r.pattern}`;
}

function check(docs) {
  const errs = [];
  const where = new Map();
  for (const doc of docs) for (const a of doc.metadata.areas) {
    const k = keyOf(a);
    if (where.has(k)) errs.push(`${k} が 2 コースにいる`);
    where.set(k, doc.metadata.course);
  }
  // A
  const second = SECOND_READING.trim().split(/\|\s*\n?/).map((s) => s.trim()).filter(Boolean).map((s) => s.split(' '));
  for (const [k, d] of second) if (where.get(k) !== d) errs.push(`A ${k}: 生成 ${where.get(k)} / 2 回目の読み ${d}`);
  if (second.length !== where.size) errs.push(`A 行数: 生成 ${where.size} / 2 回目の読み ${second.length}`);
  // B
  for (const [d, list] of Object.entries(HEADING_AREAS)) {
    for (const k of list) if (where.get(k) !== d) errs.push(`B ${d}地区の見出しの ${k}: 生成 ${where.get(k)}`);
    if (EXACT.includes(d)) {
      for (const [k, c] of where) if (c === d && !list.includes(k)) errs.push(`B ${d}地区の見出しに無い ${k} が ${d} にいる`);
    }
  }
  // C
  const pages = districtRulesFromPages(DISTRICT_PAGES);
  for (const doc of docs) {
    const d = doc.metadata.course;
    const byCat = new Map(doc.rules.map((r) => [r.category, ruleKey(r)]));
    for (const cat of CAT_ORDER) if (byCat.get(cat) !== pages[d]?.[cat]) errs.push(`C ${d} ${cat}: 生成 ${byCat.get(cat)} / 地区のページ ${pages[d]?.[cat]}`);
    for (const cat of byCat.keys()) if (!CAT_ORDER.includes(cat)) errs.push(`C ${d}: 想定外の語彙 ${cat}`);
  }
  // D
  for (const doc of docs) {
    const d = doc.metadata.course;
    const exp = expandRange(doc.metadata.period, doc.rules, doc.overrides || [], doc.unknown_periods || []);
    for (const iso of ['2027-01-01', '2027-01-02', '2027-01-03']) if ((exp.get(iso) || []).length) errs.push(`D ${d} ${iso}: 休止期間に収集`);
    for (const iso of ['2026-12-31', '2027-01-04']) {
      const wd = DOW[new Date(iso + 'T00:00:00Z').getUTCDay()];
      const want = CAT_ORDER.filter((c) => pages[d][c].startsWith('weekly:') && pages[d][c].split(':')[1].split(',').includes(wd));
      const got = exp.get(iso) || [];
      if ([...got].sort().join() !== [...want].sort().join()) errs.push(`D ${d} ${iso}: 生成 [${got}] / 通常どおり [${want}]`);
    }
  }
  return errs;
}

const docs = loadDocs();
const errs = check(docs);
if (errs.length) { console.log(errs.slice(0, 20)); throw new Error(`照合で ${errs.length} 件の不一致`); }
const areas = docs.reduce((n, d) => n + d.metadata.areas.length, 0);
console.log(`A 地区の 2 回目の読み: ${areas} 行 不一致 0`);
console.log(`B 地区ページの見出し: ${Object.values(HEADING_AREAS).flat().length} 地域 不一致 0`);
console.log(`C 地区ページの曜日表: ${docs.length} 地区 × ${CAT_ORDER.length} 品目 不一致 0`);
console.log('D 年末年始 (12/31 通常・1/1〜1/3 休止・1/4 通常): 不一致 0');
// 確率的信頼度は一次ソースの区分で数える: 地区 4 (A〜D) × 一覧の 6 列 + E の 6 列 = 30 項目 (C)、地区の割り当て 66 行 (A)
const N = docs.length * 6 + areas;
console.log(`  独立項目 N=${N} (区分 ${docs.length * 6} + 地区の割り当て ${areas}) ゼロ不一致 → 95% 信頼で誤り率 <${ruleOfThreePct(N)}`);

// E-1. 生成 YAML の改竄
const clone = (x) => JSON.parse(JSON.stringify(x));
const byCourse = (ds, c) => ds.find((d) => d.metadata.course === c);
const YAML_MUTATIONS = [
  ['燃やしていいごみの 2 つ目の曜日 (C 火・金 → 火・木)', (ds) => { byCourse(ds, 'C').rules.find((r) => r.category === 'burnable').days = ['TU', 'TH']; }],
  ['同日品目の 1 つ (D の glass_bottle) を消す', (ds) => { const d = byCourse(ds, 'D'); d.rules = d.rules.filter((r) => r.category !== 'glass_bottle'); }],
  ['第n を変える (A の metal 第1・3 → 第2・4)', (ds) => { byCourse(ds, 'A').rules.find((r) => r.category === 'metal').occurrences = [2, 4]; }],
  ['品目の曜日を変える (B の pet_bottle 火 → 金)', (ds) => { byCourse(ds, 'B').rules.find((r) => r.category === 'pet_bottle').days = ['FR']; }],
  ['元日の休止を消す (C)', (ds) => { byCourse(ds, 'C').overrides = []; }],
  ['12/31 に休止を足す (A)', (ds) => { byCourse(ds, 'A').overrides.push({ date: '2026-12-31', cancelled: true }); }],
  ['地域を別の地区へ移す (東江 A → B)', (ds) => { const a = byCourse(ds, 'A'); a.metadata.areas = a.metadata.areas.filter((x) => x.name !== '東江'); byCourse(ds, 'B').metadata.areas.push({ name: '東江' }); }],
  ['地域を別の地区へ移す (呉我 D → C)', (ds) => { const a = byCourse(ds, 'D'); a.metadata.areas = a.metadata.areas.filter((x) => x.name !== '呉我'); byCourse(ds, 'C').metadata.areas.push({ name: '呉我' }); }],
  ['地域を消す (饒平名)', (ds) => { const a = byCourse(ds, 'D'); a.metadata.areas = a.metadata.areas.filter((x) => x.name !== '饒平名'); }],
];
for (const [label, mutate] of YAML_MUTATIONS) {
  const m = clone(docs);
  mutate(m);
  if (JSON.stringify(m) === JSON.stringify(docs)) throw new Error(`改竄が空振り: ${label}`);
  const e = check(m);
  if (!e.length) throw new Error(`改竄を検出できない: ${label}`);
  console.log(`E 検出: ${label} → ${e.length} 件 (${e[0]})`);
}

// E-2. 転記・入力の改竄。build が止まるか、出力が照合で落ちること
const inputs = loadInputs();
const { parseAreaTable } = await import('./parse.mjs');
const rows0 = parseAreaTable();
const SOURCE_MUTATIONS = [
  ['一覧の 1 行の地区を変える (港 A → B)', () => ({ rows: rows0.map((r) => (r.name === '港' ? { ...r, district: 'B' } : r)) })],
  ['一覧の 1 マスを変える (東江の空き缶 金 → 月)', () => {
    const t = clone(rows0); const r = t.find((x) => x.name === '東江'); r.cells[2] = '月曜日'; r.keys[2] = 'weekly:MO'; return { rows: t };
  }],
  ['地区のページの列を変える (D の空き缶 月 → 木)', () => {
    const p = clone(DISTRICT_PAGES); p.D.columns['月'] = []; p.D.columns['木'].push('空き缶'); return { pages: p };
  }],
  ['地区のページから品目を消す (E の古着)', () => {
    const p = clone(DISTRICT_PAGES); p.E.columns['水'] = p.E.columns['水'].filter((x) => x !== '古着'); return { pages: p };
  }],
  ['年末年始のお知らせの文言を変える (1/3 → 1/4)', () => ({ inputs: { ...inputs, yearendHtml: inputs.yearendHtml.replace('１月３日（日）', '１月４日（月）') } })],
  ['一覧から D 地区の行をすべて消す', () => ({ rows: rows0.filter((r) => r.district !== 'D') })],
];
for (const [label, make] of SOURCE_MUTATIONS) {
  const m = make();
  const inp = m.inputs ?? inputs;
  if (m.inputs && m.inputs.yearendHtml === inputs.yearendHtml) throw new Error(`改竄が空振り: ${label}`);
  let how;
  try {
    const built = buildCourses(inp, { rows: m.rows ?? rows0, pages: m.pages ?? DISTRICT_PAGES });
    const e = check(clone(built));
    if (!e.length) throw new Error(`改竄を検出できない: ${label}`);
    how = `照合で ${e.length} 件 (${e[0]})`;
  } catch (err) {
    if (err.message.startsWith('改竄を検出できない')) throw err;
    how = `build が停止 (${err.message})`;
  }
  console.log(`E 検出: ${label} → ${how}`);
}
console.log(`OK: 改竄 ${YAML_MUTATIONS.length + SOURCE_MUTATIONS.length} 通りをすべて検出`);
