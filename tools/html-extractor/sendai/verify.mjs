// 仙台市の照合。
//
//   A. 区別 PDF「生活ごみ収集曜日一覧」(令和7年7月1日、HTML とは別の組版・別の読み取り道 (pdfplumber の find_tables))
//      の全行 ↔ 生成 YAML の area とその規則 (4 区分すべて、品目ごと)
//   B. 年末年始のお知らせの「年末最後・年始最初の収集日」↔ 生成 YAML の展開 (全コース・全区分)
//   C. 祝休日: お知らせが祝日 1/11 (月) の紙類の収集を明記 ↔ 生成 YAML で 2・4月 の紙類が 1/11 にあること
//   D. 改竄: 生成 YAML を欄ごとに書き換えて A〜C が落ちること / 一次ソースを書き換えて build が止まるか A で落ちること
//
// 生成と共有しているもの: 区分 → 語彙の対応 (COLUMNS)、曜日の書き方の読み (cellKey)、年末年始のお知らせの読み (parseYearend)。
// B は年末年始の読みを共有しているので、読み違いは見つからない (規則の組み立てと YAML の書き換えだけを見る)。
// 使い方: node verify.mjs   (先に node fetch.mjs と build)
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse as yamlParse } from 'yaml';
import { expandRange } from '../../_lib/schedule.mjs';
import { ruleOfThreePct } from '../../_lib/verify.mjs';
import { findPython } from '../../_lib/python.mjs';
import { HERE, CACHE, PERIOD, WARDS, COLUMNS, PDF_DIFFS } from './sources.mjs';
import { cellKey, parseYearend } from './parse.mjs';
import { loadInputs, buildCourses, hits } from './build.mjs';

const DIR = join(HERE, '../../../municipalities/miyagi/sendai', PERIOD);
const normAddr = (s) => s.replace(/，/g, ',').replace(/（/g, '(').replace(/）/g, ')').replace(/[\s　]/g, '')
  .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));

// PDF と HTML で住所の書き方が違う行 (PDF の住所 → HTML の住所)。日程は同じ。
// PDF が 2 行に分けているものは、どちらも HTML の 1 行に対応する。
const ALIASES = {
  '青葉区|米ケ袋1丁目1': '米ケ袋', '青葉区|米ケ袋(上記以外)': '米ケ袋',
  '青葉区|桜ケ岡公園4(左記以外)': '桜ケ岡公園4(上記以外)',
  '青葉区|八幡5丁目1～2': '八幡5丁目1～2,6-1の一部', '青葉区|八幡5丁目6-1の一部': '八幡5丁目1～2,6-1の一部',
  '宮城野区|安養寺3丁目７,11～15': '安養寺3丁目7,11～15',
  '若林区|荒井字梅ﾉ木': '荒井字梅ノ木',
  '若林区|伊在1丁目': '伊在1丁目,2丁目(14を除く)', '若林区|伊在2丁目(14除く)': '伊在1丁目,2丁目(14を除く)',
  '若林区|伊在2丁目14': '伊在2丁目14,3丁目', '若林区|伊在3丁目': '伊在2丁目14,3丁目',
  '若林区|六丁目字細谷・字赤沼': '六丁目字', // 書き方の違いではなく PDF にだけある行 (PDF には「六丁目字」の行も別にある)。曜日は「六丁目字」と同じなので、その area と照合する
  '太白区|茂庭1丁目,2丁目': '茂庭1～2丁目',
  '泉区|松森字前ヶ沢': '松森字前ケ沢',
};
// PDF にだけあり、収集が無い行
const PDF_NO_STATION = ['若林区|鶴代町']; // 「家庭ごみ集積所なし」

const py = findPython(['pdfplumber']);
const pdfRows = WARDS.flatMap((w) => {
  const j = JSON.parse(execFileSync(py, [join(HERE, 'extract_pdf.py'), join(CACHE, w.pdf)], { encoding: 'utf8', maxBuffer: 1 << 26 }));
  if (j.title !== `仙台市 生活ごみ収集曜日一覧（${w.ward}）`) throw new Error(`${w.pdf}: 表題が違う ${j.title}`);
  return j.rows.flatMap((r) => {
    if (PDF_NO_STATION.includes(`${w.ward}|${r[1]}`)) {
      if (r.slice(2).join('') !== '家庭ごみ集積所なし') throw new Error(`${r[1]}: 「家庭ごみ集積所なし」でない`);
      return [];
    }
    return [{ ward: w.ward, address: r[1], keys: r.slice(2).map(cellKey) }];
  });
});

function loadDocs() {
  return readdirSync(DIR).filter((f) => f.startsWith('course-')).map((f) => yamlParse(readFileSync(join(DIR, f), 'utf8')));
}

function ruleKey(r) {
  if (!r) return undefined;
  if (r.pattern === 'weekly') return `weekly:${r.days.join(',')}`;
  if (r.pattern === 'monthly_nth') return `nth:${r.days.join(',')}:${r.occurrences.join(',')}`;
  return `?:${r.pattern}`;
}

const ye = parseYearend(readFileSync(join(CACHE, 'nenmatu.html'), 'utf8'), 2026);

function check(docs) {
  const errs = [];
  // area → (doc) を、area の住所 (note の「」の中、無ければ name) で引く
  const byAddr = new Map();
  for (const doc of docs) for (const a of doc.metadata.areas) {
    const m = /^(.+?区)(?:「(.+?)」)?(?:。.*)?$/.exec(a.note ?? '');
    if (!m) { errs.push(`area の note が読めない: ${a.name} ${a.note}`); continue; }
    const k = `${m[1]}|${normAddr(m[2] ?? a.name)}`;
    if (byAddr.has(k)) errs.push(`A ${k} が 2 回ある`);
    byAddr.set(k, doc);
  }
  // A
  const seen = new Set();
  for (const r of pdfRows) {
    const alias = ALIASES[`${r.ward}|${normAddr(r.address)}`];
    const k = `${r.ward}|${normAddr(alias ?? r.address)}`;
    seen.add(k);
    const doc = byAddr.get(k);
    if (!doc) { errs.push(`A PDF の ${k} が生成データに無い`); continue; }
    COLUMNS.forEach((col, i) => {
      for (const cat of col.cats) {
        const got = ruleKey(doc.rules.find((x) => x.category === cat));
        const diff = PDF_DIFFS.find((d) => d.ward === r.ward && d.pdfAddress === r.address && d.category === cat);
        if (diff) {
          if (r.keys[i] !== diff.pdf || got !== diff.html) errs.push(`A ${k} ${cat}: 記録した食い違い (HTML ${diff.html} / PDF ${diff.pdf}) と違う: 生成 ${got} / PDF ${r.keys[i]}`);
          if (!(doc.metadata.areas.find((a) => normAddr(a.name) === normAddr(diff.address))?.note ?? '').includes(diff.note)) errs.push(`A ${k}: 食い違いの注記が無い`);
          continue;
        }
        if (got !== r.keys[i]) errs.push(`A ${k} ${cat}: 生成 ${got} / PDF ${r.keys[i]}`);
      }
    });
  }
  for (const k of byAddr.keys()) if (!seen.has(k)) errs.push(`A 生成データの ${k} が PDF に無い`);
  // B・C
  for (const doc of docs) {
    const exp = expandRange(doc.metadata.period, doc.rules, doc.overrides || [], doc.unknown_periods || []);
    const id = doc.metadata.course;
    COLUMNS.forEach((col) => {
      for (const cat of col.cats) {
        const key = ruleKey(doc.rules.find((x) => x.category === cat));
        const y = ye.rows.find((x) => x.section === col.section && x.key === key);
        if (!y) { errs.push(`B ${id} ${cat}: 年末年始の行が無い (${key})`); continue; }
        const on = (d) => (exp.get(d) || []).includes(cat);
        if (!on(y.last)) errs.push(`B ${id} ${cat}: 年末最後 ${y.last} に収集が無い`);
        if (!on(y.first)) errs.push(`B ${id} ${cat}: 年始最初 ${y.first} に収集が無い`);
        for (const [d, v] of exp) if (d > y.last && d < y.first && v.includes(cat)) errs.push(`B ${id} ${cat}: 休みの ${d} に収集`);
        if (key === 'nth:FR:1,3' && !on('2027-01-29')) errs.push(`B ${id} ${cat}: 1/29 (1/1 の代わり) が無い`);
        if (key === 'nth:MO:2,4' && !on('2027-01-11')) errs.push(`C ${id} ${cat}: 祝日 1/11 に収集が無い`);
        // 期間全体で、規則の日 = 生成の日 (年末年始を除く)
        for (const [d, v] of exp) {
          if (d > y.last && d < y.first) continue;
          const want = hits(key, d) || (key === 'nth:FR:1,3' && d === '2027-01-29');
          if (want !== v.includes(cat)) { errs.push(`B ${id} ${cat} ${d}: 生成 ${v.includes(cat)} / 規則 ${want}`); break; }
        }
      }
    });
  }
  return errs;
}

const docs = loadDocs();
const errs = check(docs);
if (errs.length) { console.log(errs.slice(0, 20)); throw new Error(`照合で ${errs.length} 件の不一致`); }
const areas = docs.reduce((n, d) => n + d.metadata.areas.length, 0);
console.log(`A 区別 PDF ${pdfRows.length} 行 × 4 区分 (品目 ${COLUMNS.flatMap((c) => c.cats).length}) と生成 ${areas} area: 不一致 0`);
console.log(`B 年末年始 ${ye.rows.length} 行 (区分 × 曜日) と ${docs.length} コース × 全品目の展開: 不一致 0`);
console.log('C 祝日 1/11 の紙類 (2・4月): 不一致 0');
const N = pdfRows.length * COLUMNS.length;
console.log(`  独立項目 N=${N} (PDF の行 × 区分) ゼロ不一致 → 95% 信頼で誤り率 <${ruleOfThreePct(N)}`);

// D-1. 生成 YAML の改竄
const clone = (x) => JSON.parse(JSON.stringify(x));
const find = (ds, name) => ds.find((d) => d.metadata.areas.some((a) => a.name === name));
const YAML_MUTATIONS = [
  ['家庭ごみの 2 つ目の曜日 (赤坂 水・土 → 水・金)', (ds) => { find(ds, '赤坂').rules.find((r) => r.category === 'burnable').days = ['WE', 'FR']; }],
  ['同日品目の 1 つ (赤坂の hazardous) を消す', (ds) => { const d = find(ds, '赤坂'); d.rules = d.rules.filter((r) => r.category !== 'hazardous'); }],
  ['紙類の第n (赤坂 1・3木 → 2・4木)', (ds) => { find(ds, '赤坂').rules.find((r) => r.category === 'paper').occurrences = [2, 4]; }],
  ['プラの曜日 (赤坂 月 → 火)', (ds) => { find(ds, '赤坂').rules.find((r) => r.category === 'plastic').days = ['TU']; }],
  ['1/29 の代わりの収集を消す (青葉町 1・3金)', (ds) => { const d = find(ds, '荒巻神明町'); d.overrides = d.overrides.filter((o) => o.date !== '2027-01-29'); }],
  ['年末年始の休み 12/31 を消す (荒巻神明町)', (ds) => { const d = find(ds, '荒巻神明町'); d.overrides = d.overrides.filter((o) => o.date !== '2026-12-31'); }],
  ['平日 12/28 に休みを足す (荒巻神明町)', (ds) => { find(ds, '荒巻神明町').overrides.push({ date: '2026-12-28', cancelled: true }); }],
  ['area を別コースへ移す (赤坂 → 荒巻神明町のコース)', (ds) => { const a = find(ds, '赤坂'); const x = a.metadata.areas.find((v) => v.name === '赤坂'); a.metadata.areas = a.metadata.areas.filter((v) => v !== x); find(ds, '荒巻神明町').metadata.areas.push(x); }],
  ['area を消す (赤坂)', (ds) => { const a = find(ds, '赤坂'); a.metadata.areas = a.metadata.areas.filter((v) => v.name !== '赤坂'); }],
];
for (const [label, mutate] of YAML_MUTATIONS) {
  const m = clone(docs);
  mutate(m);
  if (JSON.stringify(m) === JSON.stringify(docs)) throw new Error(`改竄が空振り: ${label}`);
  const e = check(m);
  if (!e.length) throw new Error(`改竄を検出できない: ${label}`);
  console.log(`D 検出: ${label} → ${e.length} 件 (${e[0]})`);
}

// D-2. 一次ソースの改竄
const inputs = loadInputs();
const SOURCE_MUTATIONS = [
  ['HTML の 1 マスを変える (赤坂の紙類 1・3木曜 → 1・3金曜)', (i) => { i.wards[0].html = i.wards[0].html.replace(/(<td>赤坂<\/td>[\s\S]*?)<td>1・3木曜<\/td>/, '$1<td>1・3金曜</td>'); }],
  ['HTML の曜日を読めない書き方にする (「水曜・土曜」→「水曜・土曜日」)', (i) => { i.wards[0].html = i.wards[0].html.replace('<td>水曜・土曜</td>', '<td>水曜・土曜日</td>'); }],
  ['HTML から 1 行消す (赤坂)', (i) => { i.wards[0].html = i.wards[0].html.replace(/<tr>\s*<td>アカ<\/td>\s*<td>赤坂<\/td>[\s\S]*?<\/tr>/, ''); }],
  ['年末年始の日付を変える (家庭ごみ 月・木 の年始 1/4 → 1/7)', (i) => { i.yearend = i.yearend.replace('1月4日（月曜日）', '1月7日（木曜日）'); }],
  ['年末年始の特記の文言を変える', (i) => { i.yearend = i.yearend.replace('1月29日（金曜日）', '1月22日（金曜日）'); }],
  ['出し方ページから「祝休日も収集します」を消す', (i) => { i.rulePages[0].html = i.rulePages[0].html.replace(/祝休日も収集します/g, '祝休日は収集しません'); }],
];
for (const [label, mutate] of SOURCE_MUTATIONS) {
  const i = clone(inputs);
  mutate(i);
  if (JSON.stringify(i) === JSON.stringify(inputs)) throw new Error(`改竄が空振り: ${label}`);
  let how;
  try {
    const { docs: built } = buildCourses(i);
    const e = check(clone(built));
    if (!e.length) throw new Error(`改竄を検出できない: ${label}`);
    how = `照合で ${e.length} 件 (${e[0]})`;
  } catch (err) {
    if (err.message.startsWith('改竄を検出できない')) throw err;
    how = `build が停止 (${err.message})`;
  }
  console.log(`D 検出: ${label} → ${how}`);
}
console.log(`OK: 改竄 ${YAML_MUTATIONS.length + SOURCE_MUTATIONS.length} 通りをすべて検出`);
