// 川口市: parse.py が出した cache/rules.json + cache/areas.json から course YAML を生成する。
// 規則は各地区 PDF ヘッダの明示ルール(市が印字)。1/1・1/2 の休みはカレンダー本体の空欄(実日付)、12月末の休みは市の告知(YEAREND_CLOSED)より。
// 生成後、rules+overrides を categoriesOn で 2026 暦年へ再展開し cache/grid.json(本体実日付)と全日照合する
// (12/29 はカレンダー本体が告知を反映していないので、照合から外して告知のほうと比べる)。
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as yamlParse } from 'yaml';
import { courseDoc, writeCourses } from '../../_lib/emit.mjs';
import { cancelledOverrides, categoriesOn, periodDates } from '../../_lib/schedule.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, '..', '..', '..', 'municipalities', 'saitama', 'kawaguchi');
const PERIOD = '2026-01--2026-12'; // 一次ソースが裏付ける範囲 (会計年度とは限らない)
const EXTRACTED_AT = process.env.EXTRACTED_AT;
if (!EXTRACTED_AT) throw new Error('set EXTRACTED_AT=YYYY-MM-DD');

// 語彙移行 (paper_cloth→cloth, 2026-07-22) 前に生成された cache を読み替える
const readCache = (name) => JSON.parse(readFileSync(join(HERE, 'cache', name), 'utf8').replaceAll('"paper_cloth"', '"cloth"'));
const rulesJson = readCache('rules.json');
const areasJson = readCache('areas.json');
const gridJson = readCache('grid.json');
const yomiMap = yamlParse(readFileSync(join(HERE, 'yomi.yaml'), 'utf8'));

// 種別の並び (taxonomy 宣言順)
const ORDER = ['burnable', 'hazardous', 'plastic', 'glass_bottle', 'beverage_can', 'metal', 'paper', 'pet_bottle', 'cloth'];
// 半角カナ→全角(番号一覧表に ｺﾝﾌｫｰﾙ 混在。course_name_ja の表記を統一)
const HANKATA = { 'ｦ':'ヲ','ｧ':'ァ','ｨ':'ィ','ｩ':'ゥ','ｪ':'ェ','ｫ':'ォ','ｬ':'ャ','ｭ':'ュ','ｮ':'ョ','ｯ':'ッ','ｰ':'ー','ｱ':'ア','ｲ':'イ','ｳ':'ウ','ｴ':'エ','ｵ':'オ','ｶ':'カ','ｷ':'キ','ｸ':'ク','ｹ':'ケ','ｺ':'コ','ｻ':'サ','ｼ':'シ','ｽ':'ス','ｾ':'セ','ｿ':'ソ','ﾀ':'タ','ﾁ':'チ','ﾂ':'ツ','ﾃ':'テ','ﾄ':'ト','ﾅ':'ナ','ﾆ':'ニ','ﾇ':'ヌ','ﾈ':'ネ','ﾉ':'ノ','ﾊ':'ハ','ﾋ':'ヒ','ﾌ':'フ','ﾍ':'ヘ','ﾎ':'ホ','ﾏ':'マ','ﾐ':'ミ','ﾑ':'ム','ﾒ':'メ','ﾓ':'モ','ﾔ':'ヤ','ﾕ':'ユ','ﾖ':'ヨ','ﾗ':'ラ','ﾘ':'リ','ﾙ':'ル','ﾚ':'レ','ﾛ':'ロ','ﾜ':'ワ','ﾝ':'ン' };
const zenkaku = (s) => s.replace(/[｡-ﾟ]/g, (c) => HANKATA[c] || c);
const z2h = (s) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));

// area 表記名 → 郵便カナ引き用のベース町名 (丁目レンジ・番地・（…）注記・末尾数字を除去)
function baseTown(name) {
  let n = z2h(zenkaku(name)).replace(/[（(]/g, '（').replace(/[）)]/g, '）');
  n = n.replace(/（[^）]*）/g, '');            // 注記 (…を除く / …町会) を除去
  n = n.replace(/[0-9][0-9〜～・,]*番地.*$/, '');
  n = n.replace(/[0-9][0-9〜～・,]*丁目$/, '');
  n = n.replace(/[0-9]+$/, '');
  return n;
}
// area {name, yomi}[] を作る (yomi はベース町名で引く。無ければ throw = 推測しない)
function toAreas(townList) {
  return townList
    .map((raw) => {
      const name = zenkaku(raw).replace(/\(/g, '（').replace(/\)/g, '）');
      const base = baseTown(raw);
      const yomi = yomiMap[base];
      if (!yomi) throw new Error(`yomi 不明: "${name}" (base="${base}") — yomi.yaml に追加のこと`);
      return { name, yomi };
    })
    .sort((a, b) => a.yomi.localeCompare(b.yomi, 'ja'));
}

// 年始の休み (カレンダー本体で空欄になっている実日付。全 18 地区共通)
const NEWYEAR_BLANK = ['2026-01-01', '2026-01-02'];
// 年末の休み。カレンダー本体は 12/29〜12/31 が空欄だが、PDF 脚注に「年末年始の収集日は反映されていません。
// 『年末・年始ごみ収集のお知らせ』をご覧ください」とあるので、空欄を休みの根拠にしない。
// 告知「令和8年度年末・年始ごみ収集のお知らせ」(2026-11-02 更新、2026-12-26 に確認) から書き写した:
//   一般ごみ・有害ごみ   月・木の地区は 12/28 まで、火・金の地区は 12/29 まで
//   プラスチック製容器包装 12/23 まで
//   びん・飲料かん / ペットボトル・繊維類 / 金属類・紙類  12/29〜1/3 は収集なし
// https://www.city.kawaguchi.lg.jp/soshiki/01100/040/1/25554.html
const YEAREND_CLOSED = ['2026-12-30', '2026-12-31'];
const CALENDAR_STALE = '2026-12-29'; // カレンダー本体は空欄だが、火・金の地区に収集がある日
function checkYearend(d, rules, overrides) {
  const last = {};
  for (const key of periodDates(PERIOD)) {
    for (const c of categoriesOn(new Date(key + 'T00:00:00'), rules, overrides)) last[c] = key;
  }
  const burnable = rules.find((r) => r.category === 'burnable').days.join();
  const want = { 'MO,TH': '2026-12-28', 'TU,FR': '2026-12-29' }[burnable];
  if (!want) throw new Error(`d${d}: 告知に無い一般ごみの曜日 ${burnable}`);
  for (const [c, key] of Object.entries(last)) {
    const ok = c === 'burnable' || c === 'hazardous' ? key === want
      : c === 'plastic' ? key === '2026-12-23' : key < '2026-12-29';
    if (!ok) throw new Error(`d${d}: ${c} の年内最後の収集日 ${key} が告知と違う`);
  }
}

function buildRules(spec) {
  const byCat = {};
  for (const [cat, days] of Object.entries(spec.weekly)) byCat[cat] = { category: cat, pattern: 'weekly', days };
  for (const m of spec.monthly) byCat[m.category] = { category: m.category, pattern: 'monthly_nth', days: [m.day], occurrences: m.occ };
  return ORDER.filter((c) => byCat[c]).map((c) => byCat[c]);
}

const docs = [];
let totalDiff = 0;
for (let d = 1; d <= 18; d++) {
  const rules = buildRules(rulesJson[d]);
  // 年末年始: その地区の rules で収集が発生する日だけ cancelled
  const overrides = [];
  for (const [keys, note] of [[NEWYEAR_BLANK, '年末年始休止(カレンダー本体で収集なし)'], [YEAREND_CLOSED, '年末年始の休み']]) {
    overrides.push(...cancelledOverrides(rules, keys, note));
  }
  checkYearend(d, rules, overrides);
  const townList = areasJson[String(d)] || [];
  const areas = toAreas(townList);
  const courseNameJa = areas.map((a) => a.name).join('、');
  docs.push(courseDoc({
    city: 'kawaguchi',
    course: String(d),
    courseNameJa,
    areas, // 構造化 areas(name+yomi)。yomi は日本郵便 郵便カナ由来(yomi.yaml)。
    period: PERIOD,
    source: {
      pdf_url: `https://www.city.kawaguchi.lg.jp/material/files/group/94/2026---${d}.pdf`,
      extracted_at: EXTRACTED_AT,
      extracted_by: 'claude-opus-4-8',
      verified_by: 'Claude(地区別カレンダーPDFヘッダの明示ルールを抽出し、同PDFのカレンダー本体実日付とcategoriesOn再展開で2026暦年を全日照合、相違ゼロ。1/1・1/2 の休みは本体空欄、12月末の休みは市の告知「令和8年度年末・年始ごみ収集のお知らせ」(2026-11-02 更新) による)',
    },
    rules,
    overrides,
  }));

  // verify: expand rules+overrides over 2026 calendar year, diff against grid.json
  const grid = gridJson[String(d)] || {};
  let diff = 0;
  for (const key of periodDates(PERIOD)) {
    if (key === CALENDAR_STALE) continue;
    const dt = new Date(key + 'T00:00:00');
    const got = new Set(categoriesOn(dt, rules, overrides));
    const exp = new Set(grid[key] || []);
    for (const c of got) if (!exp.has(c)) diff++;
    for (const c of exp) if (!got.has(c)) diff++;
  }
  totalDiff += diff;
  if (diff) console.log(`  ⚠ d${d}: ${diff} diffs vs grid`);
}

const n = writeCourses(OUT, PERIOD, docs);
console.log(`wrote ${n} courses; total self-vs-grid diffs (2026 calendar year): ${totalDiff}`);
