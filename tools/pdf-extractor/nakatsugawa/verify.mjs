// 中津川市の照合。生成 course YAML を次の 3 つと突き合わせる。
//
//  A. 英語版カレンダー (804eigoban.pdf、english.py) — 全コース・全日・全品目
//     日本語版とは別に組まれた 1 枚で、数字はテキスト。日本語版の字形による読み取り (extract.py) とは
//     別の道で日付が決まる。燃えるごみの曜日の組も、表の右端の欄 (罫線と Mon./Tue.) から独立に読む。
//     **生成と共有しているもの**: 行の種類 → 品目の対応 (sources.mjs の KIND2CATS)。
//     英語版は中津地区の行を「Resources waste」とだけ書くので、それが資源・硬質・有害の 3 区分で
//     あることは日本語版の表記に拠っている。対応の誤りはこの照合では見つからない。
//     地区 (コース) と行の対応も、行の並び順を共有している (英語版の地区名は英字で、照合はしない)。
//  B. 年末年始業務のご案内 (yearend.html) — 燃えるごみの休業日を HTML の文から読む
//  C. PDF_SAMPLES — 日本語版 PDF を画像にして目で読んだ値 (2026-12-12)。字形の見本を使わない
//
// 使い方: node verify.mjs   (先に node fetch.mjs と build)
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse as yamlParse } from 'yaml';
import { diffRange, ruleOfThreePct } from '../../_lib/verify.mjs';
import { expandRange, periodDates } from '../../_lib/schedule.mjs';
import { findPython } from '../../_lib/python.mjs';
import { HERE, CACHE, PERIOD, PDF, COURSES, KIND2CATS, MONTHS } from './sources.mjs';

const DIR = join(HERE, '../../../municipalities/gifu/nakatsugawa', PERIOD);
const pad = (n) => String(n).padStart(2, '0');
const isoOf = (col, day) => `${MONTHS[col].year}-${pad(MONTHS[col].month)}-${pad(day)}`;
const docs = new Map(readdirSync(DIR).filter((f) => f.startsWith('course-')).map((f) => {
  const d = yamlParse(readFileSync(join(DIR, f), 'utf8'));
  return [Number(d.metadata.course), d];
}));
if (docs.size !== COURSES.length) throw new Error(`course が ${docs.size} 本 (${COURSES.length} 本のはず)`);

// ---- B. 年末年始 (HTML の文) ----
const text = readFileSync(join(CACHE, 'yearend.html'), 'utf8').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const sec = text.slice(text.indexOf('燃えるごみの収集'), text.indexOf('燃えないごみ・資源ごみ・大型ごみの収集'));
const m = sec.match(/12月(\d+)日（.曜日）[〜～]1月(\d+)日（.曜日）まで休業/);
if (!m) throw new Error('yearend.html: 燃えるごみの休業期間が読めない');
if (!/1月4日（月曜日）から通常収集/.test(sec)) throw new Error('yearend.html: 年始の再開日が読めない');
if (!/収集カレンダーどおり/.test(text)) throw new Error('yearend.html: 燃えないごみ等の扱いが読めない');
const OFF = { from: `2026-12-${m[1]}`, to: `2027-01-${pad(m[2])}` };
console.log(`B: 燃えるごみの年末年始休業 ${OFF.from}〜${OFF.to} (yearend.html)`);

// ---- A. 英語版 ----
const py = findPython(['pdfplumber']);
const en = JSON.parse(execFileSync(py, [join(HERE, 'english.py'), join(CACHE, PDF.english.file)], { encoding: 'utf8' })).rows;
// 英語版の行の並び (日本語版の行と違うのは付知町だけ: 燃えないごみと資源・硬質ごみが 2 行に分かれている)
const EN_ROWS = (c) => (c.id === 17 ? ['NB', 'RES', 'WAREHOUSE', 'WAREHOUSE'] : c.rows.map((k) => ({ NB: 'NB', RHH: 'RES', RH: 'RES', HZ: 'HZ', SITE: 'HZ' })[k]));
// 拠点の日 (収録しない) で日本語版と英語版が食い違うもの。データには入らないので記録だけ
const KNOWN_SITE_DIFFS = [
  { course: 17, month: 9, ja: 3, en: 10, note: '付知町リサイクル倉庫の 1 月: 日本語版 3 日 (日)、英語版 10 日 (日)。1/3 は「年末年始業務のご案内」の休業期間 (12/30〜1/3) の中' },
];
const WDN = { 'MO,TH': [1, 4], 'TU,FR': [2, 5] };
let i = 0, patterns = 0, dayCells = 0, failed = 0;
const dates = periodDates(PERIOD);
for (const c of COURSES) {
  const doc = docs.get(c.id);
  const kinds = EN_ROWS(c);
  const rows = en.slice(i, i + kinds.length); i += kinds.length;
  const expected = new Map(dates.map((d) => [d, []]));
  const wset = new Set(rows.map((r) => r.burnable));
  if (wset.size !== 1) throw new Error(`${c.name}: 英語版で燃えるごみの欄が行ごとに違う`);
  const wd = WDN[[...wset][0]];
  for (const d of dates) {
    if (wd.includes(new Date(d + 'T00:00:00Z').getUTCDay()) && !(d >= OFF.from && d <= OFF.to)) expected.get(d).push('burnable');
  }
  patterns++;
  const resKind = c.rows.find((k) => k === 'RHH' || k === 'RH' || k === 'NBRH');
  const resCats = KIND2CATS[resKind === 'NBRH' ? 'RH' : resKind];
  let site = 0;
  rows.forEach((r, j) => {
    if (r.kind !== kinds[j]) throw new Error(`${c.name}: 英語版の ${j + 1} 行目が ${r.kind} (${kinds[j]} のはず)`);
    const jaKind = c.id === 17 ? null : c.rows[j];
    if (jaKind === 'SITE' || r.kind === 'WAREHOUSE') {
      // 収録しない拠点の日。日本語版の同じ行と日付だけ比べる
      const ja = JSON.parse(execFileSync(py, [join(HERE, 'extract.py'), join(CACHE, PDF[c.pdf].file), c.pdf], { encoding: 'utf8' })).rows;
      const start = COURSES.filter((x) => x.pdf === c.pdf && x.id < c.id).reduce((n, x) => n + x.rows.length, 0);
      const jaRow = ja[start + (c.id === 17 ? 1 + site : j)];
      site++;
      r.cells.forEach((v, col) => {
        if (v === jaRow.cells[col]) return;
        const k = KNOWN_SITE_DIFFS.find((x) => x.course === c.id && x.month === col && x.ja === jaRow.cells[col] && x.en === v);
        if (!k) throw new Error(`${c.name} 拠点の日 ${MONTHS[col].month}月: 日本語版 ${jaRow.cells[col]} / 英語版 ${v}`);
        console.log(`  既知の食い違い (収録外): ${k.note}`);
      });
      return;
    }
    const cats = { NB: ['non_burnable'], RES: resCats, HZ: ['hazardous'] }[r.kind];
    r.cells.forEach((v, col) => { if (v != null) { expected.get(isoOf(col, v)).push(...cats); dayCells++; } });
    patterns++;
  });
  const diffs = diffRange(PERIOD, doc.rules, doc.overrides ?? [], expected, []);
  if (diffs.length) { failed++; console.log(`A: course-${c.id} ${c.name}: ${diffs.length} 件不一致`, diffs.slice(0, 5)); }
}
if (i !== en.length) throw new Error(`英語版の行が ${en.length - i} 行余る`);
if (failed) throw new Error(`A: ${failed} コースで不一致`);
console.log(`A: 英語版と全 ${COURSES.length} コース × ${dates.length} 日が一致 (表のマス ${dayCells} 個 + 燃えるごみの曜日 ${COURSES.length})。` +
  `独立項目 ${patterns} 行 ゼロ不一致 → 片側性誤り 95% 信頼で <${ruleOfThreePct(patterns)}/行`);

// ---- C. 日本語版を目で読んだ値 ----
// [course, 行の種類, 月の列 (0=4月 … 11=3月), 日]。中津地区は 4・5 月の列、恵北地区は 3 月の列を読んだ
export const PDF_SAMPLES = [
  [1, 'NB', 0, 21], [1, 'NB', 1, 26], [1, 'RHH', 0, 10], [1, 'RHH', 1, 8],
  [2, 'NB', 0, 21], [2, 'RHH', 0, 7], [2, 'RHH', 1, 12],
  [3, 'NB', 0, 28], [3, 'RHH', 1, 19],
  [4, 'NB', 0, 1], [4, 'RHH', 1, 29],
  [5, 'NB', 0, 15], [5, 'RHH', 0, 8], [5, 'RHH', 1, 15],
  [6, 'NB', 1, 27], [6, 'RHH', 0, 17],
  [7, 'NB', 0, 8], [7, 'RHH', 1, 1],
  [8, 'NB', 1, 18], [8, 'RHH', 0, 1], [8, 'RHH', 1, 13],
  [9, 'NB', 0, 6], [9, 'RHH', 1, 27],
  [10, 'NB', 0, 20], [10, 'RHH', 1, 21],
  [11, 'NB', 1, 28], [11, 'RHH', 0, 15],
  [12, 'NB', 0, 16], [12, 'NB', 1, 7],
  [13, 'NB', 11, 3], [13, 'RH', 11, 29], [14, 'NB', 11, 3], [14, 'RH', 11, 10],
  [15, 'NB', 11, 3], [15, 'RH', 11, 1], [16, 'NB', 11, 21], [16, 'RH', 11, 21],
  [17, 'NBRH', 11, 28], [18, 'NB', 11, 10], [18, 'RH', 11, 17], [18, 'HZ', 11, 24],
  [19, 'NB', 11, 10], [19, 'RH', 11, 8],
];
let ok = 0;
for (const [cid, kind, col, day] of PDF_SAMPLES) {
  const doc = docs.get(cid);
  const got = expandRange(PERIOD, doc.rules, doc.overrides ?? [], []).get(isoOf(col, day)) ?? [];
  const miss = KIND2CATS[kind].filter((x) => !got.includes(x));
  if (miss.length) throw new Error(`C: course-${cid} ${isoOf(col, day)} に ${miss} が無い (目視では ${kind})`);
  ok++;
}
console.log(`C: 日本語版を目で読んだ ${ok} マスがすべて生成データにある`);
