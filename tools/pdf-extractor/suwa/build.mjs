// 諏訪市: 冊子 PDF の 2 表 (extract.py) → course YAML。
//
// コース = 「燃やすごみの曜日の組」×「資源物の行」の組み合わせで、町内会が実際にある組だけ。
// meta.yaml / taxonomy.yaml は生成しない (手書きが正典)。ここが書くのは course-*.yaml だけ。
// 使い方: EXTRACTED_AT=YYYY-MM-DD node build.mjs   (先に node fetch.mjs)
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { expandRange, periodDates, categoriesOn } from '../../_lib/schedule.mjs';
import { courseDoc, writeCourses } from '../../_lib/emit.mjs';
import { classifyRules } from '../../_lib/classify.mjs';
import { findPython } from '../../_lib/python.mjs';
import {
  HERE, CACHE, PERIOD, EDITION_JA, PDF_URL, PDF_FILE, BURNABLE_NOTES, BURNABLE_OFF, RESOURCE_NOTES,
  RESOURCE_CATS, CAT_ORDER,
} from './sources.mjs';
import { parseBurnable, parseResource, resourceTowns, DOW, weekdayOf } from './parse.mjs';

const EXTRACTED_AT = process.env.EXTRACTED_AT ?? '';
const OUTDIR = join(HERE, '..', '..', '..', 'municipalities', 'nagano', 'suwa');
const MODEL = 'claude-opus-5-5';
const VERIFIED_BY =
  `${MODEL}(諏訪市「令和８年度 家庭ごみ収集カレンダー」冊子 PDF の 2 ページ (燃やすごみ) と 3 ページ (資源物) の表。` +
  '資源物の日付は振替の印が無ければ第n 曜日そのもの、印があれば添えた曜日と一致することを全 204 マスで検査。' +
  '2 表の町内会が 1 対 1 に対応することを検査。expandRange 再展開で全日を自己照合。日付レベルの独立照合ソースは無い (表の画像を目で読んだ値を verify.mjs に固定))';

// 資源物が月 1 回 (第4月曜) の地区。乾電池は「月の第2回目の収集日のみ」なので、出せる日があるか分からない
// ことを meta.yaml の notices に書いた。notices に並べた町内会と同じことを build で確かめる
const ONCE_TOWNS = ['青木沢', '板沢', '上野', '後山', '覗石', '霧ヶ峰農場', '郊外', '沢渡'];

export function loadTables() {
  const py = findPython(['pdfplumber']);
  return JSON.parse(execFileSync(py, [join(HERE, 'extract.py'), join(CACHE, PDF_FILE)], { encoding: 'utf8', maxBuffer: 1 << 26 }));
}

export function buildCourses(t) {
  const bText = t.burnable.text.replace(/\n/g, ' ');
  for (const n of BURNABLE_NOTES) if (!bText.includes(n)) throw new Error(`燃やすごみの注意書きが変わった: ${n}`);
  const rText = t.resource.text.replace(/\n/g, ' ');
  for (const n of RESOURCE_NOTES) if (!rText.includes(n)) throw new Error(`資源物の注意書きが変わった: ${n}`);

  const burn = parseBurnable(t.burnable.rows);
  const res = parseResource(t.resource.rows);
  const townBurn = new Map();
  for (const g of burn) for (const n of g.towns) {
    if (townBurn.has(n)) throw new Error(`燃やすごみの表に ${n} が 2 回`);
    townBurn.set(n, g);
  }
  const townRes = new Map();
  for (const r of res) for (const n of resourceTowns(r.towns)) {
    if (townRes.has(n)) throw new Error(`資源物の表に ${n} が 2 回`);
    if (!townBurn.has(n)) throw new Error(`資源物の表の ${n} が燃やすごみの表に無い`);
    townRes.set(n, r);
  }
  for (const n of townBurn.keys()) if (!townRes.has(n)) throw new Error(`燃やすごみの表の ${n} が資源物の表に無い`);

  const dates = periodDates(PERIOD);
  const docs = [];
  let id = 0;
  for (const r of res) {
    for (const g of burn) {
      const towns = [...townRes].filter(([n, x]) => x === r && townBurn.get(n) === g).map(([n]) => n);
      if (!towns.length) continue;
      id++;
      const events = Object.fromEntries(dates.map((d) => [d, []]));
      for (const d of dates) {
        if (g.days.includes(DOW[weekdayOf(d)]) && !BURNABLE_OFF.includes(d)) events[d].push('burnable');
      }
      for (const { iso } of r.dates) events[iso].push(...RESOURCE_CATS);
      const { rules } = classifyRules({ dates, events, catOrder: CAT_ORDER, foldMonthlyNth: true });
      // 資源物の品目は同じ日に出すので days / occurrences を共有させる (YAML anchor)
      const rs = rules.filter((x) => RESOURCE_CATS.includes(x.category));
      for (const x of rs.slice(1)) {
        for (const k of ['days', 'occurrences', 'dates']) if (x[k] && JSON.stringify(x[k]) === JSON.stringify(rs[0][k])) x[k] = rs[0][k];
      }
      const moved = new Map(r.dates.filter((x) => x.moved).map((x) => [x.iso, x]));
      const overrides = [];
      for (const d of dates) {
        const date = new Date(d + 'T00:00:00');
        const predicted = categoriesOn(date, rules, []).slice().sort();
        const actual = [...events[d]].sort();
        if (predicted.join() === actual.join()) continue;
        if (actual.length === 0) {
          // note は日付ではなく、規則で出るはずだった種別で決める (燃やすごみの曜日でないコースに「燃やすごみ 休み」と書かない)
          const notes = [];
          if (predicted.includes('burnable')) {
            if (!BURNABLE_OFF.includes(d)) throw new Error(`${towns[0]} ${d}: 休みでない日に燃やすごみが消えた`);
            notes.push('燃やすごみ 休み (8/15・12/30〜1/3)');
          }
          if (predicted.some((c) => RESOURCE_CATS.includes(c))) notes.push('資源物 振替 (この日は収集なし)');
          if (!notes.length) throw new Error(`${towns[0]} ${d}: 取り消す種別が無い`);
          overrides.push({ date: d, cancelled: true, note: notes.join('・') });
          continue;
        }
        const weekly = categoriesOn(date, rules.filter((x) => x.pattern === 'weekly'), []);
        if (!weekly.every((c) => actual.includes(c))) throw new Error(`${towns[0]} ${d}: [${predicted}] と [${actual}] の違いを overrides で表せない`);
        const extra = CAT_ORDER.filter((c) => actual.includes(c) && !weekly.includes(c));
        if (!extra.length) { overrides.push({ date: d, category: null, note: '資源物 振替 (この日は収集なし)' }); continue; }
        if (!moved.has(d)) throw new Error(`${towns[0]} ${d}: 振替の印の無い日に規則外の収集`);
        for (const c of extra) overrides.push({ date: d, category: c, note: '資源物 振替収集日' });
      }
      const expanded = expandRange(PERIOD, rules, overrides, []);
      for (const d of dates) {
        const exp = [...events[d]].sort().join(','), got = [...(expanded.get(d) || [])].sort().join(',');
        if (got !== exp) throw new Error(`${towns[0]} 自己照合NG ${d}: got[${got}] exp[${exp}]`);
      }
      const jd = (ds) => ds.map((x) => ({ MO: '月', TU: '火', WE: '水', TH: '木', FR: '金' })[x]).join('・');
      if (r.ordinals.length === 1 && [...towns].sort().join() !== [...ONCE_TOWNS].sort().join()) throw new Error(`資源物が月 1 回の町内会が notices と違う: ${towns}`);
      docs.push(courseDoc({
        city: 'suwa',
        course: String(id),
        courseNameJa: `燃やすごみ ${jd(g.days)} / 資源物 ${r.group === '第４' ? '第4' : `第${r.ordinals.join('・')}`}${r.weekday}`,
        areas: towns.map((name) => ({ name })).sort((a, b) => (a.name < b.name ? -1 : 1)),
        period: PERIOD,
        source: { edition_ja: EDITION_JA, source_url: PDF_URL, extracted_at: EXTRACTED_AT, extracted_by: MODEL, verified_by: VERIFIED_BY },
        rules,
        overrides,
      }));
    }
  }
  return { docs, burn, res };
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  if (!EXTRACTED_AT) throw new Error('EXTRACTED_AT を環境変数で渡す (Date.now は使わない)');
  const { docs } = buildCourses(loadTables());
  for (const d of docs) {
    console.log(`${d.metadata.course} ${d.metadata.course_name_ja}: areas ${d.metadata.areas.length} / overrides ${d.overrides?.length ?? 0} / ` +
      d.rules.map((r) => `${r.category}:${r.pattern === 'weekly' ? r.days.join('') : r.pattern === 'monthly_nth' ? r.days.join('') + r.occurrences.join('') : 'specific'}`).join(' '));
  }
  console.log(`generated ${writeCourses(OUTDIR, PERIOD, docs)} courses`);
}
