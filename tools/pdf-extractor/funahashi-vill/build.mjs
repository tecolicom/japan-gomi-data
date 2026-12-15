// 舟橋村: 「令和8年度 家庭ごみ・資源ごみの収集日」(画像 PDF 1 枚) → course YAML。
//
// meta.yaml / taxonomy.yaml は生成しない (手書きが正典)。ここが書くのは course-*.yaml だけ。
//
// 村全体で 1 つの日程なので 1 コース。area は ABR の舟橋村の大字 (17)。
// 規則は凡例 (sources.mjs に書き写したもの) から作る。休みは暦のマスから作る:
// 凡例の規則を 365 日に展開し、暦のマスの札 (calendar.py が色で読んだもの) と日ごとに比べて、
// 「規則では収集があるのにマスに札が無い」日を cancelled にする。それ以外の食い違い
// (札の一部だけ無い・規則に無い札がある) は止める。
// 最後に、規則 + 休みの展開が暦のマスの札とすべての日で一致することを確かめる。
//
// 使い方: node fetch.mjs && EXTRACTED_AT=YYYY-MM-DD node build.mjs
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { periodDates, categoriesOn, expandRange, nthOfMonth } from '../../_lib/schedule.mjs';
import { courseDoc, writeCourses } from '../../_lib/emit.mjs';
import { findPython } from '../../_lib/python.mjs';
import { downloadAbr, parseAbrCsv } from '../../_lib/abr.mjs';
import { marksByDate } from './marks.mjs';
import { CACHE, RESEARCH, PERIOD, EDITION_JA, SCHEDULE_URL, CALENDAR, LEGEND, MARK_CATS, CAT_ORDER, RULE_NOTE } from './sources.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUTDIR = join(HERE, '../../../municipalities/toyama/funahashi-vill');
const LG_CODE = '163210';
const MODEL = 'claude-opus-5-5';

const EXTRACTED_AT = process.env.EXTRACTED_AT;
if (!EXTRACTED_AT) throw new Error('EXTRACTED_AT を環境変数で渡す (Date.now は使わない)');

const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const dateOf = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
const dates = periodDates(PERIOD);

// ── 1. 資料が書き写したときの版か ──
const pdf = join(RESEARCH, CALENDAR.file);
const s = sha(readFileSync(pdf));
if (s !== CALENDAR.sha256) throw new Error(`${CALENDAR.file} が書き写したときと違う (sha256 ${s})。sources.mjs の凡例を読み直してから SHA を更新する`);

// ── 2. 暦を読む (色) ──
const py = findPython(['pdfplumber', 'PIL', 'numpy']);
const cells = JSON.parse(execFileSync(py, ['-I', join(HERE, 'calendar.py'), pdf], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));
const marks = marksByDate(cells);
if (dates.some((d) => !marks.has(d)) || marks.size !== dates.length) throw new Error(`暦のマス ${marks.size} 日が期間 ${dates.length} 日を覆わない`);
const catsOfMarks = (m) => [...new Set([...m].flatMap((k) => MARK_CATS[k]))].sort();

// ── 3. 凡例 → 規則 ──
// 古紙類の「奇数月の第3木曜日」は monthly_nth で書けないので、実日付 (monthly_specific) にする
const oddMonthDates = (r) => dates.filter((d) => {
  const x = dateOf(d);
  return (x.getMonth() + 1) % 2 === 1 && x.getDay() === 4 && r.occurrences.includes(nthOfMonth(x));
});
// 同じ日に出す品目 (曜日と第n が同じ規則) は days / occurrences の配列を共有する (YAML の anchor になり同日性が明示される)
const shared = new Map();
const sameDay = (rule) => {
  const k = JSON.stringify(rule);
  if (!shared.has(k)) shared.set(k, structuredClone(rule));
  return shared.get(k);
};
const rules = [];
for (const L of LEGEND) {
  for (const category of L.cats) {
    let r;
    if (L.rule.pattern === 'odd_month_nth') r = { category, pattern: 'monthly_specific', dates: oddMonthDates(L.rule) };
    else {
      const x = sameDay(L.rule);
      r = { category, pattern: x.pattern, days: x.days, ...(x.occurrences ? { occurrences: x.occurrences } : {}) };
    }
    const note = category === 'paper' ? RULE_NOTE[`paper_${L.kind}`] : RULE_NOTE[category];
    if (note) r.note = note;
    rules.push(r);
  }
}
rules.sort((a, b) => CAT_ORDER.indexOf(a.category) - CAT_ORDER.indexOf(b.category));

// ── 4. 暦と比べて休みを作る ──
const overrides = [];
for (const d of dates) {
  const want = categoriesOn(dateOf(d), rules, []).sort();
  const got = catsOfMarks(marks.get(d));
  if (want.join() === got.join()) continue;
  if (got.length === 0) { overrides.push({ date: d, cancelled: true, note: '休み (暦のマスに札が無い)' }); continue; }
  throw new Error(`${d}: 凡例の規則 [${want}] / 暦の札 [${got}] (札の一部だけが違う日は想定していない)`);
}

// 剪定枝の札は、第2・第4月曜日の可燃の日にだけある
const sentei = dates.filter((d) => marks.get(d).has('sentei'));
const senteiWant = dates.filter((d) => {
  const x = dateOf(d);
  return x.getDay() === 1 && [2, 4].includes(nthOfMonth(x)) && marks.get(d).has('kanen');
});
if (sentei.join() !== senteiWant.join()) throw new Error(`剪定枝の札 [${sentei}] が第2・第4月曜日の可燃の日 [${senteiWant}] と違う`);

// ── 5. 規則 + 休みの展開が暦とすべての日で一致 ──
const exp = expandRange(PERIOD, rules, overrides, []);
for (const d of dates) {
  const g = [...(exp.get(d) || [])].sort().join(), w = catsOfMarks(marks.get(d)).join();
  if (g !== w) throw new Error(`${d}: 展開 [${g}] / 暦 [${w}]`);
}

// ── 6. area: ABR の舟橋村の大字 ──
const { csvPath, source: abrSource } = await downloadAbr({ pref: '16', cacheDir: CACHE });
const towns = parseAbrCsv(readFileSync(csvPath, 'utf8'), LG_CODE).filter((t) => t.chome_number === null && /000$/.test(t.id));
if (towns.length !== 17) throw new Error(`ABR の舟橋村の大字 ${towns.length} (17 を想定)`);
const areas = towns.map((t) => ({ name: t.oaza, ...(t.kana ? { yomi: t.kana } : {}), machiaza_id: `${LG_CODE}-${t.id}` }));
const withY = areas.filter((a) => a.yomi).sort((p, q) => (p.yomi < q.yomi ? -1 : p.yomi > q.yomi ? 1 : 0));
const noY = areas.filter((a) => !a.yomi).sort((p, q) => (p.machiaza_id < q.machiaza_id ? -1 : 1));

const doc = courseDoc({
  city: 'funahashi-vill',
  course: '1',
  courseNameJa: '村内全域',
  areas: [...withY, ...noY],
  period: PERIOD,
  source: {
    edition_ja: EDITION_JA,
    source_url: SCHEDULE_URL,
    extracted_at: EXTRACTED_AT,
    extracted_by: MODEL,
    verified_by:
      `${MODEL} (規則はカレンダーの凡例 (画像を目で読んで書き写したもの) から作り、休みは暦のマスの札を色で読んで作った。` +
      '規則 + 休みを 365 日に展開したものが暦のマスの札とすべての日で一致することを確かめた。' +
      '平日の祝日との対応と、4 か月の平日 85 日を目で読んだ見本でも照合した。詳細は meta.yaml)',
  },
  rules,
  overrides,
});
console.log(`ABR: ${abrSource} / area ${areas.length} (yomi ${withY.length})`);
console.log(`休み ${overrides.length} 日: ${overrides.map((o) => o.date.slice(5)).join(' ')}`);
console.log(`剪定枝の札 ${sentei.length} 日 / 暦と ${dates.length} 日一致`);
console.log(`generated ${writeCourses(OUTDIR, PERIOD, [doc])} courses`);
