// 前橋市: テキスト版カレンダー (24 本) + 町名の対応表 (51305.html) → course YAML。
//
// meta.yaml / taxonomy.yaml は生成しない (手書きが正典)。ここが書くのは course-*.yaml だけ。
// 使い方: EXTRACTED_AT=YYYY-MM-DD node build.mjs   (先に node fetch.mjs)
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expandRange, periodDates, categoriesOn, isUnknown } from '../../_lib/schedule.mjs';
import { courseDoc, writeCourses } from '../../_lib/emit.mjs';
import { classifyRules } from '../../_lib/classify.mjs';
import { findPython } from '../../_lib/python.mjs';
import { HERE, CACHE, PERIOD, EDITION_JA, NUMBERS, TXT, PDF, KIND2CATS, CAT_ORDER, PDF_SUPPLEMENT, UNKNOWN } from './sources.mjs';
import { parseCalendarText, typos } from './parse.mjs';
import { buildAreas } from './areas.mjs';

const EXTRACTED_AT = process.env.EXTRACTED_AT;
if (!EXTRACTED_AT) throw new Error('EXTRACTED_AT を環境変数で渡す (Date.now は使わない)');

const OUTDIR = join(HERE, '..', '..', '..', 'municipalities', 'gunma', 'maebashi');
const pad = (n) => String(n).padStart(2, '0');
const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const dowOf = (iso) => DOW[new Date(iso + 'T00:00:00Z').getUTCDay()];
const CANCEL_NOTE = '休み (カレンダーの㊡。収集がなく清掃工場も閉場)';

const VERIFIED_BY =
  'claude-opus-5-5(前橋市「家庭用 資源・ごみ収集カレンダー」令和8年度下半期のテキスト版 24 本から生成し、' +
  'expandRange 再展開で全日を自己照合。PDF 版 24 本 (別組版のマス目、テキスト層の日と英語・日本語の品目名) と全コース全日で照合。' +
  '町名の対応表は PDF 版のページとテキスト版のページの 2 つの表を突き合わせた)';

const dates = periodDates(PERIOD);
const inPeriod = new Set(dates);

// 1 本のテキスト → 収録期間の全日の品目 (収集なしは空配列) と、可燃ごみの「除く」日
function eventsOf(no) {
  const cal = parseCalendarText(readFileSync(join(CACHE, TXT(no).file), 'utf8'), no);
  const events = Object.fromEntries(dates.map((d) => [d, []]));
  const excepted = [];
  const wdSets = new Set();
  for (const mo of cal.months) {
    if (!mo.inPeriod) continue; // 9月 (表題の範囲外)
    wdSets.add(mo.burnable.join());
    const ym = `${mo.year}-${pad(mo.month)}`;
    const last = new Date(Date.UTC(mo.year, mo.month, 0)).getUTCDate();
    for (let day = 1; day <= last; day++) {
      const d = `${ym}-${pad(day)}`;
      if (!mo.burnable.includes(dowOf(d))) continue;
      if (mo.except.includes(day)) { excepted.push(d); continue; }
      events[d].push('burnable');
    }
    for (const ex of mo.except) {
      const d = `${ym}-${pad(ex)}`;
      if (!mo.burnable.includes(dowOf(d))) throw new Error(`No.${no} ${d}: 「※${ex}日は除く」が可燃ごみの曜日でない`);
    }
    for (const { kind, days } of mo.rows) {
      for (const day of days) {
        if (day < 1 || day > last) throw new Error(`No.${no} ${mo.month}月に ${day} 日は無い`);
        const d = `${ym}-${pad(day)}`;
        if (!inPeriod.has(d)) throw new Error(`No.${no} ${d} が収録期間の外`);
        for (const c of KIND2CATS[kind]) {
          if (events[d].includes(c)) throw new Error(`No.${no} ${d}: ${c} が 2 回`);
          events[d].push(c);
        }
      }
    }
  }
  if (wdSets.size !== 1) throw new Error(`No.${no}: 可燃ごみの曜日が月によって違う [${[...wdSets]}]`);
  for (const d of excepted) {
    if (events[d].length) throw new Error(`No.${no} ${d}: 可燃ごみを除く日にほかの品目 [${events[d]}] がある`);
  }
  return { events, excepted, trailer: cal.trailer };
}

// PDF 版の表紙の町名の欄 (area の補いの確認に使う)
const py = findPython(['pdfplumber']);
const headers = new Map();
for (const no of new Set(PDF_SUPPLEMENT.map((s) => s.no))) {
  const g = JSON.parse(execFileSync(py, [join(HERE, 'pdf_grid.py'), join(CACHE, PDF(no).file)], { encoding: 'utf8', maxBuffer: 1 << 24 }));
  headers.set(no, g.towns);
}
const abr = JSON.parse(readFileSync(join(CACHE, 'abr-town.json'), 'utf8')).towns;
const { byNo } = buildAreas(readFileSync(join(CACHE, '51305.html'), 'utf8'), abr, headers);
if ([...byNo.keys()].sort((a, b) => a - b).join() !== NUMBERS.join()) throw new Error(`町名の表の番号 [${[...byNo.keys()]}] がカレンダーの番号と違う`);
if (typos.length !== 1) throw new Error(`町名の表の「資資源」の誤記が ${typos.length} 件 (1 件のはず。直ったら meta.yaml を直す)`);

const docs = [];
for (const no of NUMBERS) {
  const { events, excepted, trailer } = eventsOf(no);
  const unknown = UNKNOWN[no] ?? [];
  if ((no === 9) !== Boolean(trailer)) throw new Error(`No.${no}: 前の版の本文の有無が想定と違う (${trailer ?? 'なし'})`);
  const { rules } = classifyRules({ dates, events, catOrder: CAT_ORDER });
  // 同じ行の品目は同じ日付列を共有させる (YAML anchor になり同日収集が明示される)
  for (const cats of Object.values(KIND2CATS)) {
    const rs = rules.filter((r) => cats.includes(r.category) && r.pattern === 'monthly_specific');
    for (const r of rs.slice(1)) if (r.dates.join() === rs[0].dates.join()) r.dates = rs[0].dates;
  }
  // 規則と実日付の食い違いは「収集が何も無い日」(㊡) の cancelled だけを許す
  const overrides = [];
  for (const d of dates) {
    if (isUnknown(d, unknown)) continue; // テキスト版と PDF 版が食い違う日 (sources.mjs の UNKNOWN)
    const predicted = categoriesOn(new Date(d + 'T00:00:00'), rules, []).slice().sort().join(',');
    const actual = [...events[d]].sort().join(',');
    if (predicted === actual) continue;
    if (!actual) { overrides.push({ date: d, cancelled: true, note: CANCEL_NOTE }); continue; }
    throw new Error(`No.${no} ${d}: 規則 [${predicted}] とカレンダー [${actual}] が食い違う`);
  }
  for (const d of excepted) if (!isUnknown(d, unknown) && !overrides.some((o) => o.date === d)) throw new Error(`No.${no} ${d}: 「除く」日が override にならない`);
  // 自己検証: rules + overrides の再展開がカレンダーと全日一致するか
  const expanded = expandRange(PERIOD, rules, overrides, unknown);
  for (const d of dates.filter((x) => !isUnknown(x, unknown))) {
    const exp = [...events[d]].sort().join(',');
    const got = [...(expanded.get(d) || [])].sort().join(',');
    if (got !== exp) throw new Error(`No.${no} 自己照合NG ${d}: got[${got}] exp[${exp}]`);
  }
  docs.push(courseDoc({
    city: 'maebashi',
    course: String(no),
    courseNameJa: `No.${no}`,
    areas: byNo.get(no),
    period: PERIOD,
    source: {
      edition_ja: EDITION_JA,
      source_url: TXT(no).url,
      extracted_at: EXTRACTED_AT,
      extracted_by: 'claude-opus-5-5',
      verified_by: VERIFIED_BY,
    },
    rules,
    overrides,
    unknownPeriods: unknown,
  }));
  const summary = rules.map((r) => `${r.category}:${r.pattern === 'weekly' ? r.days.join('') : r.dates.length}`).join(' ');
  console.log(`No.${no}: areas ${byNo.get(no).length} / overrides ${overrides.map((o) => o.date.slice(5)).join(',')} / ${summary}`);
}
console.log(`generated ${writeCourses(OUTDIR, PERIOD, docs)} courses`);
