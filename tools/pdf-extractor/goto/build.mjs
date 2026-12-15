// 五島市: 地区別カレンダー PDF のマス (extract.py) + 案内ページの町内会一覧 → course YAML。
//
// meta.yaml / taxonomy.yaml は生成しない (手書きが正典)。ここが書くのは course-*.yaml だけ。
// 使い方: EXTRACTED_AT=YYYY-MM-DD node build.mjs   (先に node fetch.mjs)
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expandRange, periodDates, categoriesOn } from '../../_lib/schedule.mjs';
import { courseDoc, writeCourses } from '../../_lib/emit.mjs';
import { classifyRules } from '../../_lib/classify.mjs';
import { findPython } from '../../_lib/python.mjs';
import { HERE, CACHE, PERIOD, EDITION_JA, PDF_BASE, PDF_FILES, LABELS, ALL } from './sources.mjs';
import { parseIndex, area, byName, cellCats } from './parse.mjs';

const EXTRACTED_AT = process.env.EXTRACTED_AT;
if (!EXTRACTED_AT) throw new Error('EXTRACTED_AT を環境変数で渡す (Date.now は使わない)');

const OUTDIR = join(HERE, '..', '..', '..', 'municipalities', 'nagasaki', 'goto');
const CAT_ORDER = ALL;
const MODEL = 'claude-opus-5-5';
const ALL_NOTE = 'カレンダーの「分別をしたすべてのごみ」は内訳が書かれておらず、粗大ごみ以外の全区分の日として収録した (有害ごみ・金属製品も出せるかは未確認)';
const VERIFIED_BY =
  `${MODEL}(五島市「令和8年度 ごみカレンダー」地区別 PDF 15 本。テキスト層の品目名とマスの塗り色を全 5,475 日で突き合わせ (不一致は build が止める)。` +
  'expandRange 再展開で全日を自己照合。日付レベルの独立照合ソースは無い (同じ PDF の目視サンプルを verify.mjs に固定)';

const index = parseIndex(readFileSync(join(CACHE, 'index.html'), 'utf8'));
const py = findPython(['pdfplumber']);
const dates = periodDates(PERIOD);
const docs = [];
let cells = 0;
for (const file of PDF_FILES) {
  const sections = index.filter((s) => s.pdf === file);
  if (!sections.length) throw new Error(`${file}: 案内ページに地区が無い`);
  const raw = execFileSync(py, [join(HERE, 'extract.py'), join(CACHE, `${file}.pdf`)], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const { title, days } = JSON.parse(raw);
  for (const s of sections) if (s.name !== title) throw new Error(`${file}: PDF の地区名「${title}」と案内ページ「${s.name}」が違う`);

  const events = {};
  for (const d of dates) {
    if (!days[d]) throw new Error(`${file}: ${d} が PDF に無い`);
    events[d] = cellCats(d, days[d]);
    cells++;
  }
  const { rules } = classifyRules({ dates, events, catOrder: CAT_ORDER, foldMonthlyNth: true });
  // 同じ日に出す品目 (同じ名前の欄) は同じ日付列を共有させる (YAML anchor になり同日収集が明示される)
  for (const def of Object.values(LABELS)) {
    const rs = rules.filter((r) => def.cats.includes(r.category) && r.pattern === 'monthly_specific');
    for (const r of rs.slice(1)) if (r.dates.join() === rs[0].dates.join()) r.dates = rs[0].dates;
  }

  // 規則と表の食い違いを overrides にする。
  //   表が空の日 → cancelled (祝日・年末年始などで印が無い日)
  //   その日の weekly 品目を含み、ほかの品目が規則と違う日 → category の override を列挙
  //   (categoriesOn は override のある日に monthly を捨て、weekly + override の品目にする)
  const overrides = [];
  for (const d of dates) {
    const date = new Date(d + 'T00:00:00');
    const predicted = categoriesOn(date, rules, []).slice().sort();
    const actual = [...events[d]].sort();
    if (predicted.join() === actual.join()) continue;
    if (actual.length === 0) {
      overrides.push({ date: d, cancelled: true, note: 'カレンダーに収集の印が無い' });
      continue;
    }
    const weekly = categoriesOn(date, rules.filter((r) => r.pattern === 'weekly'), []);
    if (!weekly.every((c) => actual.includes(c))) {
      throw new Error(`${file} ${d}: 規則 [${predicted}] と表 [${actual}] の違いを overrides で表せない`);
    }
    const extra = actual.filter((c) => !weekly.includes(c));
    // weekly だけ残す日は、weekly の 1 品目を override に書いて monthly を落とす
    for (const c of (extra.length ? extra : [weekly[0]])) overrides.push({ date: d, category: c, note: 'カレンダーどおり' });
  }
  // 自己検証: rules + overrides の再展開が表と全日一致するか
  const expanded = expandRange(PERIOD, rules, overrides, []);
  for (const d of dates) {
    const exp = [...events[d]].sort().join(',');
    const got = [...(expanded.get(d) || [])].sort().join(',');
    if (got !== exp) throw new Error(`${file} 自己照合NG ${d}: got[${got}] exp[${exp}]`);
  }

  const course = String(Number(file.slice(0, 2)));
  const areas = sections.flatMap((s) => s.towns.map((t) => area(t, s.town))).sort(byName);
  // 内訳の分からない「分別をしたすべてのごみ」の地区は、公開カレンダー (町名の注記) にもそのことを書く
  if (Object.values(days).some((v) => v.labels.includes('分別をしたすべてのごみ'))) {
    for (const a of areas) a.note += `。${ALL_NOTE}`;
  }
  docs.push(courseDoc({
    city: 'goto',
    course,
    courseNameJa: title,
    areas,
    period: PERIOD,
    source: {
      edition_ja: EDITION_JA,
      source_url: `${PDF_BASE}${file}.pdf`,
      extracted_at: EXTRACTED_AT,
      extracted_by: MODEL,
      verified_by: VERIFIED_BY,
    },
    rules,
    overrides,
  }));
  const summary = rules.map((r) => `${r.category}:${r.pattern === 'weekly' ? r.days.join('') : r.pattern === 'monthly_nth' ? r.days.join('') + r.occurrences.join('') : 'specific' + r.dates.length}`).join(' ');
  console.log(`${course} ${title}: areas ${areas.length} / overrides ${overrides.length} / ${summary}`);
}
if (cells !== PDF_FILES.length * dates.length) throw new Error(`読んだ日 ${cells}`);
console.log(`generated ${writeCourses(OUTDIR, PERIOD, docs)} courses`);
