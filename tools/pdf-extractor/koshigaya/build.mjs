// 越谷市: 地区別カレンダー PDF の色ベース抽出 (extract.py) + 地区割り表 (areas.mjs) → course YAML。
//
// meta.yaml / taxonomy.yaml は生成しない (手書きが正典)。ここが書くのは course-*.yaml だけ。
// course 番号 = 市の収集地区番号 (第1〜第10地区)。
//
// 使い方: EXTRACTED_AT=YYYY-MM-DD node build.mjs   (先に node fetch.mjs)
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { expandRange, periodDates, categoriesOn } from '../../_lib/schedule.mjs';
import { courseDoc, writeCourses } from '../../_lib/emit.mjs';
import { classifyRules } from '../../_lib/classify.mjs';
import { findPython } from '../../_lib/python.mjs';
import { HERE, CACHE, PERIOD, EDITION_JA, DISTRICTS, PDF_URL, PDF_FILE } from './sources.mjs';
import { loadAreas } from './areas.mjs';

const EXTRACTED_AT = process.env.EXTRACTED_AT;
if (!EXTRACTED_AT) throw new Error('EXTRACTED_AT を環境変数で渡す (Date.now は使わない)');

const OUTDIR = join(HERE, '..', '..', '..', 'municipalities', 'saitama', 'koshigaya');

// extract.py の品目の組 (= 塗り色) → 正典 category。組の中身は PDF 3 ページの凡例による
const GROUP2CATS = {
  燃えるごみ: ['burnable'],
  '燃えないごみ・古紙類': ['non_burnable', 'paper'],
  ペットボトル: ['pet_bottle'],
  'びん・古着類・白色トレイ・危険ごみ': ['glass_bottle', 'cloth', 'plastic', 'hazardous'],
  缶: ['beverage_can'],
};

// schema/categories.yaml の並び順
const CAT_ORDER = [
  'burnable', 'non_burnable', 'plastic', 'pet_bottle', 'beverage_can',
  'glass_bottle', 'cloth', 'paper', 'hazardous',
];

// 年末年始。PDF は休止を文字では書かず、塗りの無い (白い) マスで示す。
// 規則が収集を予測するのに塗りが無い日は、この範囲に限って休止 (cancelled) と読む。
// 範囲の外で起きたら抽出かレイアウトの異常として落とす。
const YEAR_END = { from: '2026-12-29', to: '2027-01-03' };

const VERIFIED_BY =
  'Claude(越谷市「ごみ収集カレンダー」令和8年度版の地区別PDF (第1〜第10地区) の色ベース抽出。' +
  '日番号も品目名もアウトライン図版のため、品目ごとのセルの塗り (ベクタ矩形) の色と位置だけで判定し、' +
  '行数を暦の週数と照合。expandRange 再展開で全365日を自己照合。' +
  '音声対応版 (日付×品目のテキスト HTML、当月分のみ公開) と取得できた月を全地区全日で照合)';

const dates = periodDates(PERIOD);
const py = findPython(['pdfplumber']);
const { byDistrict } = loadAreas();

const docs = [];
for (const d of DISTRICTS) {
  const raw = execFileSync(py, [join(HERE, 'extract.py'), join(CACHE, PDF_FILE(d)), String(d)],
    { encoding: 'utf8', maxBuffer: 1 << 24 });
  const { items } = JSON.parse(raw);

  // 収録期間の全日付を覆う events (収集なしの日も空配列で明示する)
  const events = Object.fromEntries(dates.map((x) => [x, []]));
  for (const [group, days] of Object.entries(items)) {
    const cats = GROUP2CATS[group];
    if (!cats) throw new Error(`第${d}地区: 未知の品目の組 "${group}"`);
    for (const day of days) {
      if (!(day in events)) throw new Error(`第${d}地区: 収録期間外の日付 ${day}`);
      events[day].push(...cats);
    }
  }

  const { rules } = classifyRules({ dates, events, catOrder: CAT_ORDER });

  // 同じ組の品目は同じ日付列を共有させる (YAML anchor になり同日収集が明示される)
  for (const cats of Object.values(GROUP2CATS)) {
    const rs = rules.filter((r) => cats.includes(r.category) && r.pattern === 'monthly_specific');
    for (const r of rs.slice(1)) {
      if (r.dates.join() !== rs[0].dates.join()) throw new Error(`第${d}地区: 組 ${cats} の日付が揃っていない`);
      r.dates = rs[0].dates;
    }
  }

  // 規則と実日付の食い違い = 年末年始の休止だけを許す
  const overrides = [];
  for (const day of dates) {
    const predicted = categoriesOn(new Date(day + 'T00:00:00'), rules, []).slice().sort().join(',');
    const actual = [...events[day]].sort().join(',');
    if (predicted === actual) continue;
    if (actual === '' && day >= YEAR_END.from && day <= YEAR_END.to) {
      overrides.push({ date: day, cancelled: true, note: '年末年始休止' });
      continue;
    }
    throw new Error(`第${d}地区 ${day}: 規則 [${predicted}] と PDF [${actual}] が食い違う`);
  }

  // 自己検証: rules + overrides の再展開が抽出した実日付と全日一致するか
  const expanded = expandRange(PERIOD, rules, overrides, []);
  for (const day of dates) {
    const exp = [...events[day]].sort().join(',');
    const got = [...(expanded.get(day) || [])].sort().join(',');
    if (got !== exp) throw new Error(`第${d}地区 照合NG ${day}: got[${got}] exp[${exp}]`);
  }

  const areas = byDistrict.get(d);
  if (!areas?.length) throw new Error(`第${d}地区: 地区割り表に町が無い`);

  docs.push(courseDoc({
    city: 'koshigaya',
    course: String(d),
    courseNameJa: `第${d}地区`,
    areas,
    period: PERIOD,
    source: {
      edition_ja: EDITION_JA,
      source_url: PDF_URL(d),
      extracted_at: EXTRACTED_AT,
      extracted_by: 'claude-opus-5-5',
      verified_by: VERIFIED_BY,
    },
    rules,
    overrides,
  }));
  const summary = rules.map((r) => `${r.category}:${r.pattern === 'weekly' ? r.days.join('') : r.pattern}`).join(' ');
  console.log(`第${d}地区: areas ${areas.length} / overrides ${overrides.length} / ${summary}`);
}

console.log(`generated ${writeCourses(OUTDIR, PERIOD, docs)} courses`);
