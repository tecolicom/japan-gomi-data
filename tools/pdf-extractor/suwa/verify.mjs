// 諏訪市の照合。日付レベルの独立ソースは無い (多言語版は 2025 年度版で、資源物のページが画像)。
// 代わりに、冊子 2・3 ページを画像にして人の目と同じ道で読んだ値 (下の 2 表) を固定し、生成 YAML と全数で比べる。
//
//   A. 資源物 17 行 × 12 か月 = 204 マス (目視) ↔ 生成 YAML の資源物の日 (その行の町内会がいる全コース)
//   B. 燃やすごみ 3 組 × 93 町内会 (目視) ↔ 生成 YAML の燃やすごみの曜日と休み
//   C. 改竄: 生成 YAML を欄ごとに書き換えて A・B が落ちること / 表の読み取り結果を書き換えて build が止まること
//
// 目視の値と生成の材料 (pdfplumber のテキスト) は別の道から来ているので、読み取りの誤りは A・B で見つかる。
// 共有しているのは「どの品目を資源物の日に出すか」(RESOURCE_CATS) と休み (BURNABLE_OFF) の解釈で、そこの誤りは見つからない。
// 使い方: node verify.mjs   (先に node fetch.mjs と build)
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse as yamlParse } from 'yaml';
import { expandRange, periodDates } from '../../_lib/schedule.mjs';
import { ruleOfThreePct } from '../../_lib/verify.mjs';
import { HERE, PERIOD, RESOURCE_CATS, BURNABLE_OFF } from './sources.mjs';
import { loadTables, buildCourses } from './build.mjs';

const DIR = join(HERE, '../../../municipalities/nagano/suwa', PERIOD);
const pad = (n) => String(n).padStart(2, '0');
const MONTHS = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3];

// 3 ページを 110dpi の画像にして読んだ値。「2土」は振替収集日 (色付きのマスに曜日を添えたもの)。
// 町内会は 2 ページの名前に開いて書く。
const RESOURCE_VISUAL = [
  ['衣之渡 大手２丁目 大手町３丁目 湖柳町 城南１ 高島町 中浜町 西大手町 弁天１･３ 弁天２ みどり 小川', [
    '7 2土 2 7 4 1 6 7土 1 5 2 2',
    '21 19 16 21 18 15 20 17 15 19 16 16']],
  ['大和１ 大和２ 大和３ 大和５ 赤沼 飯島 沖田町 あさひ 大熊 水戸代', [
    '1 9土 3 1 5 2 7 4 2 6 3 3',
    '15 20 17 15 19 16 21 18 16 20 17 17']],
  ['和泉町 角間町 片羽 北澤 榊町 清水１ 清水２ 清水３ 清水４ 富浜町 中村 浜町１ 浜町２ 南澤町 柳町 湯の脇１ 湯の脇２ 湯の脇３', [
    '2 7 4 2 6 3 1 5 3 7 4 4',
    '16 21 18 16 20 17 15 19 17 21 18 18']],
  ['渋崎 島崎１ 島崎２ 杉菜池 有賀 北真志野 南真志野', [
    '3 1 5 3 7 4 2 6 4 8金 5 5',
    '17 15 19 17 21 18 16 20 18 22金 19 19']],
  ['桑原 神戸 雇用促進住宅 武津 普門寺 細久保 文出', [
    '14 12 9 14 8土 8 13 10 8 12 9 9',
    '28 26 23 28 25 26土 27 24 22 26 27土 23']],
  ['上金子 北福島 下金子 神宮寺 中金子 福島 福島新町 南町', [
    '8 13 10 8 10月 9 14 11 9 13 10 10',
    '22 27 24 22 26 30水 28 25 23 27 24 24']],
  ['赤羽根 上町 北小路 桑原町 新小路 末広１ 末広２ 田宿 伝柳町 中町 本町１ 本町２ 湯小路 田辺', [
    '9 14 11 9 17月 10 8 12 10 14 13土 11',
    '23 28 25 23 27 24 22 26 24 28 25 25']],
  ['尾玉町 角間新田 金山 くるみ台 桜ヶ丘 立石町 茶臼山 双葉ヶ丘 緑ヶ丘', [
    '10 8 12 10 1土 11 9 13 11 15金 12 12',
    '24 22 26 24 22土 25 23 27 25 29金 26 26']],
  ['青木沢 板沢 上野 後山 覗石 霧ヶ峰農場 郊外 沢渡', [
    '27 25 22 27 24 28 26 30月 28 25 22 29月']],
];
// 2 ページを画像にして読んだ値
const BURNABLE_VISUAL = [
  [['MO', 'TH'], '衣之渡 大手２丁目 大手町３丁目 尾玉町 角間新田 金山 くるみ台 湖柳町 桜ヶ丘 緑ヶ丘 ' +
    '島崎１ 島崎２ 城南１ みどり 渋崎 高島町 立石町 茶臼山 中浜町 西大手町 双葉ヶ丘 ' +
    '弁天１･３ 弁天２ 杉菜池 赤沼 飯島 沖田町 桑原 神戸 雇用促進住宅 武津 普門寺 細久保 有賀 小川 文出 北真志野 南真志野'],
  [['TU', 'FR'], '赤羽根 和泉町 大和１ 大和２ 大和３ 大和５ 角間町 片羽 上町 北小路 北澤 ' +
    '桑原町 榊町 清水１ 清水２ 清水３ 清水４ 新小路 末広１ 末広２ 田宿 伝柳町 ' +
    '富浜町 中町 中村 浜町１ 浜町２ 本町１ 本町２ 南澤町 柳町 湯小路 湯の脇１ 湯の脇２ 湯の脇３ ' +
    '上金子 中金子 下金子 神宮寺 北福島 福島 福島新町 南町 あさひ 大熊 田辺 水戸代'],
  [['WE'], '青木沢 板沢 上野 後山 覗石 霧ヶ峰農場 郊外 沢渡'],
];
const WDN = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const WDJ = { 日: 0, 月: 1, 火: 2, 水: 3, 木: 4, 金: 5, 土: 6 };
const wd = (iso) => new Date(iso + 'T00:00:00Z').getUTCDay();

function visualResourceDates(rows) {
  return rows.map((line) => line.split(' ').map((cell, i) => {
    const m = /^(\d+)(.)?$/.exec(cell);
    const mo = MONTHS[i], y = mo >= 4 ? 2026 : 2027;
    const iso = `${y}-${pad(mo)}-${pad(Number(m[1]))}`;
    if (m[2] && WDJ[m[2]] !== wd(iso)) throw new Error(`目視の値の誤り: ${iso} は ${m[2]}曜でない`);
    return iso;
  })).flat().sort();
}

function loadDocs() {
  return readdirSync(DIR).filter((f) => f.startsWith('course-'))
    .map((f) => ({ f, doc: yamlParse(readFileSync(join(DIR, f), 'utf8')) }));
}

// 生成 YAML (docs) と目視の表を比べ、不一致の説明の配列を返す
function check(docs) {
  const errs = [];
  const byArea = new Map();
  for (const { f, doc } of docs) {
    const exp = expandRange(doc.metadata.period, doc.rules, doc.overrides || [], doc.unknown_periods || []);
    for (const a of doc.metadata.areas) {
      if (byArea.has(a.name)) errs.push(`${a.name} が 2 コースにいる`);
      byArea.set(a.name, { f, exp });
    }
  }
  const dates = periodDates(PERIOD);
  const seen = new Set();
  // A. 資源物: 品目ごとに、その日にあるかを全日で比べる
  for (const [towns, rows] of RESOURCE_VISUAL) {
    const want = new Set(visualResourceDates(rows));
    for (const t of towns.split(' ')) {
      seen.add(t);
      const c = byArea.get(t);
      if (!c) { errs.push(`A ${t} が生成データに無い`); continue; }
      for (const d of dates) {
        const got = c.exp.get(d) || [];
        for (const cat of RESOURCE_CATS) {
          if (got.includes(cat) !== want.has(d)) errs.push(`A ${t} ${d} ${cat}: 生成 ${got.includes(cat)} / 目視 ${want.has(d)}`);
        }
      }
    }
  }
  // B. 燃やすごみ: 曜日の組と休み
  const seenB = new Set();
  for (const [days, towns] of BURNABLE_VISUAL) {
    for (const t of towns.split(' ')) {
      seenB.add(t);
      const c = byArea.get(t);
      if (!c) { errs.push(`B ${t} が生成データに無い`); continue; }
      for (const d of dates) {
        const want = days.includes(WDN[wd(d)]) && !BURNABLE_OFF.includes(d);
        const got = (c.exp.get(d) || []).includes('burnable');
        if (got !== want) errs.push(`B ${t} ${d} burnable: 生成 ${got} / 目視 ${want}`);
        const other = (c.exp.get(d) || []).filter((x) => x !== 'burnable' && !RESOURCE_CATS.includes(x));
        if (other.length) errs.push(`B ${t} ${d}: 想定外の品目 ${other}`);
      }
    }
  }
  for (const t of byArea.keys()) {
    if (!seen.has(t)) errs.push(`A 目視の表に ${t} が無い`);
    if (!seenB.has(t)) errs.push(`B 目視の表に ${t} が無い`);
  }
  if (seen.size !== seenB.size) errs.push(`目視の 2 表の町内会の数が違う ${seen.size} / ${seenB.size}`);
  return errs;
}

const docs = loadDocs();
const errs = check(docs);
if (errs.length) { console.log(errs.slice(0, 20)); throw new Error(`照合で ${errs.length} 件の不一致`); }
const towns = docs.reduce((n, { doc }) => n + doc.metadata.areas.length, 0);
const cells = RESOURCE_VISUAL.reduce((n, [, r]) => n + r.length * 12, 0);
console.log(`A 資源物 ${cells} マス (17 行 × 12 か月) を ${towns} 町内会 × 365 日 × 9 品目で照合: 不一致 0`);
console.log(`B 燃やすごみ 3 組 × ${towns} 町内会 × 365 日で照合: 不一致 0`);
// 確率的信頼度は一次ソースの区分で数える: 資源物のマス 204 + 燃やすごみの組の曜日 5
const N = cells + 5;
console.log(`  独立項目 N=${N} ゼロ不一致 → 95% 信頼で誤り率 <${ruleOfThreePct(N)}`);

// C-1. 生成 YAML の改竄 (欄ごと)。改竄が値を変えたことを確かめてから、check が落ちることを見る
const clone = (x) => JSON.parse(JSON.stringify(x));
const find = (ds, name) => ds.find(({ doc }) => doc.metadata.areas.some((a) => a.name === name)).doc;
const YAML_MUTATIONS = [
  ['資源物の日を 1 つ消す (月・木/第1・3火 の 4/7)', (ds) => { const r = find(ds, '小川').rules.find((x) => x.category === 'paper'); r.dates = r.dates.filter((d) => d !== '2026-04-07'); }],
  ['資源物の日を 1 つ足す (4/14)', (ds) => { const r = find(ds, '小川').rules.find((x) => x.category === 'metal'); r.dates = [...r.dates, '2026-04-14']; }],
  ['同日品目の 1 つ (hazardous) を消す', (ds) => { const d = find(ds, '小川'); d.rules = d.rules.filter((x) => x.category !== 'hazardous'); }],
  ['燃やすごみの 2 つ目の曜日を変える (TH→FR)', (ds) => { find(ds, '小川').rules.find((x) => x.category === 'burnable').days = ['MO', 'FR']; }],
  ['第n を変える (第1・3木 → 第1・4木)', (ds) => { for (const r of find(ds, '和泉町').rules) if (r.pattern === 'monthly_nth') r.occurrences = [1, 4]; }],
  ['振替収集日の override を消す (1/8)', (ds) => { const d = find(ds, '渋崎'); d.overrides = d.overrides.filter((o) => !(o.date === '2027-01-08' && o.category === 'paper')); }],
  ['年末年始の休みを消す (12/31)', (ds) => { const d = find(ds, '小川'); d.overrides = d.overrides.filter((o) => o.date !== '2026-12-31'); }],
  ['町内会を別コースへ移す (小川 → 赤羽根のコース)', (ds) => { const a = find(ds, '小川'); a.metadata.areas = a.metadata.areas.filter((x) => x.name !== '小川'); find(ds, '赤羽根').metadata.areas.push({ name: '小川' }); }],
  ['町内会を消す (沢渡)', (ds) => { const a = find(ds, '沢渡'); a.metadata.areas = a.metadata.areas.filter((x) => x.name !== '沢渡'); }],
];
for (const [label, mutate] of YAML_MUTATIONS) {
  const m = clone(docs);
  mutate(m);
  if (JSON.stringify(m) === JSON.stringify(docs)) throw new Error(`改竄が空振り: ${label}`);
  const e = check(m);
  if (!e.length) throw new Error(`改竄を検出できない: ${label}`);
  console.log(`C 検出: ${label} → ${e.length} 件 (${e[0]})`);
}

// C-2. 表の読み取り結果の改竄。build が throw するか、出力が変わって A・B で落ちること
const tables = loadTables();
const SOURCE_MUTATIONS = [
  ['振替の印を消す (5月 第1火 「2\\n（土）」→「2」)', (t) => { t.resource.rows[1][6] = '2'; }],
  ['日付を 1 日ずらす (4/7 → 4/8)', (t) => { t.resource.rows[1][5] = '8'; }],
  ['添えた曜日を違える (「2\\n（土）」→「2\\n（日）」)', (t) => { t.resource.rows[1][6] = '2\n（日）'; }],
  ['町内会を資源物の表から消す (小川)', (t) => { t.resource.rows[1][3] = t.resource.rows[1][3].replace('、小川', ''); }],
  ['燃やすごみの曜日を変える (月・木 → 月・金)', (t) => { t.burnable.rows[1][1] = t.burnable.rows[1][1].replace('木', '金'); }],
  ['燃やすごみの休みの文言を変える', (t) => { t.burnable.text = t.burnable.text.replace('12 月30 日', '12 月29 日'); }],
  ['未登録の番号まとめ語を入れる (「大和１・２・３・５」→「大和１・２」)', (t) => { t.resource.rows[3][3] = t.resource.rows[3][3].replace('大和１・２・３・５', '大和１・２'); }],
];
for (const [label, mutate] of SOURCE_MUTATIONS) {
  const t = clone(tables);
  mutate(t);
  if (JSON.stringify(t) === JSON.stringify(tables)) throw new Error(`改竄が空振り: ${label}`);
  let how;
  try {
    const { docs: built } = buildCourses(t);
    const e = check(built.map((doc, i) => ({ f: String(i), doc: clone(doc) })));
    if (!e.length) throw new Error(`改竄を検出できない: ${label}`);
    how = `照合で ${e.length} 件 (${e[0]})`;
  } catch (err) {
    if (err.message.startsWith('改竄を検出できない')) throw err;
    how = `build が停止 (${err.message})`;
  }
  console.log(`C 検出: ${label} → ${how}`);
}
console.log(`OK: 改竄 ${YAML_MUTATIONS.length + SOURCE_MUTATIONS.length} 通りをすべて検出`);
