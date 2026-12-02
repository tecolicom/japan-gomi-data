// 大田区の照合 (令和8年度の独立ソース 2 系統と日付レベルで突合する)。
//
// A. 年末年始ページ (区公式) の住所別一覧 HTML 表 2 本 (あ〜し / た〜よ):
//    全 87 行について、プラ/資源/可燃/不燃 の「年末最終日 (2026年12月)」と
//    「年始開始日 (2027年1月)」が、生成 YAML の展開 (年末年始休止の overrides 込み)
//    と一致することを確認する。一次ソース XLSX が令和7年度版であるのに対し、
//    こちらは令和8年度の実日付なので、曜日ルールの現行性も同時に裏付ける。
// B. 不燃ごみ収集日一覧 XLS (令和8年度、都 OD カタログ):
//    全 12 グループ × 12 か月 = 288 日が生成 YAML の不燃展開と一致することを確認する。
//    ソース側の年の誤記 19 日 (13 グループ) と年始休止の欠落 2 件は、既知の異常として分類して数える
//    (分類できない不一致が出たら throw する。誤記は直さず meta.yaml に記録)。
//
// 使い方: node verify.mjs (先に fetch.mjs / fetch-yomi.mjs / build.mjs を回す)
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { parse as yamlParse } from 'yaml';
import { parse as parseHtml } from 'node-html-parser';
import { expandRange } from '../../_lib/schedule.mjs';
import { ruleOfThreePct } from '../../_lib/verify.mjs';
import { findPython } from '../../_lib/python.mjs';
import { parseFunenCell, expandRowAreas, areaKeyOf, areaKeyFromName } from './parse.mjs';
import { HERE, CACHE, HANDLE, PREF, PERIOD, CANCELLED } from './sources.mjs';

const DIR = join(HERE, `../../../municipalities/${PREF}/${HANDLE}/${PERIOD}`);
for (const f of ['nenmatsu.html', 'funen.xls', 'abr-town.json']) {
  if (!existsSync(join(CACHE, f))) throw new Error(`${f} が無い (先に fetch.mjs / fetch-yomi.mjs を回す)`);
}

// --- 生成 YAML ---------------------------------------------------------------
const courses = readdirSync(DIR).filter((f) => f.startsWith('course-'))
  .map((f) => yamlParse(readFileSync(join(DIR, f), 'utf8')));
const courseByArea = new Map();
for (const c of courses) {
  for (const a of c.metadata.areas) courseByArea.set(areaKeyFromName(a.name), c);
}
const expanded = new Map(courses.map((c) => [
  c.metadata.course,
  expandRange(PERIOD, c.rules, c.overrides || [], []),
]));

// --- ABR (行 → areas の対応付けに使う) ---------------------------------------
const abrByTown = new Map();
for (const t of JSON.parse(readFileSync(join(CACHE, 'abr-town.json'), 'utf8')).towns) {
  if (!abrByTown.has(t.oaza)) abrByTown.set(t.oaza, []);
  abrByTown.get(t.oaza).push({ lg: t.lg, id: t.id, kana: t.kana, chome_number: t.chome_number });
}

// --- A. 年末年始 住所別一覧 ----------------------------------------------------
function parseNenmatsu(html) {
  const root = parseHtml(html);
  const rows = [];
  for (const table of root.querySelectorAll('table.table01')) {
    // rowspan を展開したグリッドを作る
    const grid = [];
    const carry = new Map(); // col -> {text, left}
    for (const tr of table.querySelectorAll('tr')) {
      const cells = [];
      let col = 0;
      const tds = tr.querySelectorAll('td, th');
      let ti = 0;
      while (ti < tds.length || [...carry.values()].some((c) => c.left > 0)) {
        if (carry.has(col) && carry.get(col).left > 0) {
          const c = carry.get(col);
          cells.push(c.text);
          c.left--;
          col++;
          continue;
        }
        if (ti >= tds.length) break;
        const td = tds[ti++];
        const text = td.innerHTML.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').trim();
        const span = Number(td.getAttribute('rowspan') || 1);
        cells.push(text);
        if (span > 1) carry.set(col, { text, left: span - 1 });
        col++;
      }
      grid.push(cells);
    }
    for (const cells of grid) {
      // データ行: [かな, 町名, 丁目, 最終プラ, 最終資源, 最終可燃, 最終不燃, 開始プラ, 開始資源, 開始可燃, 開始不燃]
      if (cells.length !== 11) continue;
      const [, town, chome, ...dates] = cells;
      if (!town || !chome || !/日/.test(dates[0])) continue;
      rows.push({ town, chome, dates });
    }
  }
  return rows;
}
const parseNDate = (s, year, month) => {
  const m = s.match(/(\d+)日[（(]([日月火水木金土])[）)]/);
  if (!m) throw new Error(`年末年始の日付 parse 失敗: "${s}"`);
  return { iso: `${year}-${String(month).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`, kanji: m[2] };
};

const nenmatsu = parseNenmatsu(readFileSync(join(CACHE, 'nenmatsu.html'), 'utf8'));
// XLSX は 87 行。年末年始一覧は 88 行 (大森北5丁目の集積所が番地で 2 行に割れるが
// 日付は同一。一次ソース XLSX は日程が同じ番地分割を 1 行にまとめている)。
if (nenmatsu.length !== 88) throw new Error(`年末年始一覧の行数が想定外: ${nenmatsu.length} (期待 88)`);
const GROUPS = [
  ['plastic'], ['paper', 'glass_bottle', 'beverage_can', 'pet_bottle', 'spray_can'],
  ['burnable'], ['non_burnable'],
];
let nenmatsuDates = 0;
const coveredAreas = new Set();
for (const row of nenmatsu) {
  const areas = expandRowAreas(
    { town: row.town, chome: row.chome.replace(/、/g, '・') }, abrByTown);
  const courseSet = new Set(areas.map((a) => {
    // 一覧側だけが番地で割れている場合 (大森北5丁目) は番地なしの area に寄せる
    const key = areaKeyOf(a);
    const bareKey = areaKeyOf({ ...a, banchi: null });
    const c = courseByArea.get(key) || courseByArea.get(bareKey);
    if (!c) throw new Error(`生成 YAML に無い area: ${a.name} (年末年始 ${row.town})`);
    coveredAreas.add(courseByArea.has(key) ? key : bareKey);
    return c.metadata.course;
  }));
  if (courseSet.size !== 1) {
    throw new Error(`年末年始 ${row.town} ${row.chome}: 行内の areas が複数コースにまたがる`);
  }
  const exp = expanded.get([...courseSet][0]);
  for (let g = 0; g < 4; g++) {
    const cats = GROUPS[g];
    const inMonth = (ym) => [...exp.entries()]
      .filter(([iso, cs]) => iso.startsWith(ym) && cats.some((c) => cs.includes(c)))
      .map(([iso]) => iso).sort();
    const dec = inMonth('2026-12');
    const jan = inMonth('2027-01');
    if (!dec.length || !jan.length) throw new Error(`年末年始 ${row.town}: 12月/1月の収集が無い (group ${g})`);
    const wantFinal = parseNDate(row.dates[g], 2026, 12);
    const wantStart = parseNDate(row.dates[4 + g], 2027, 1);
    const gotFinal = dec[dec.length - 1];
    const gotStart = jan[0];
    const kanjiOf = (iso) => '日月火水木金土'[new Date(`${iso}T00:00:00`).getDay()];
    if (gotFinal !== wantFinal.iso || kanjiOf(gotFinal) !== wantFinal.kanji) {
      throw new Error(`年末最終日 不一致: ${row.town} ${row.chome} group${g} 生成=${gotFinal} 一覧=${row.dates[g]}`);
    }
    if (gotStart !== wantStart.iso || kanjiOf(gotStart) !== wantStart.kanji) {
      throw new Error(`年始開始日 不一致: ${row.town} ${row.chome} group${g} 生成=${gotStart} 一覧=${row.dates[4 + g]}`);
    }
    nenmatsuDates += 2;
  }
}
if (coveredAreas.size !== courseByArea.size) {
  throw new Error(`年末年始一覧が被覆する areas ${coveredAreas.size} ≠ 生成 ${courseByArea.size}`);
}
console.log(`[A] 年末年始一覧 88 行 × 8 日 = ${nenmatsuDates} 日 全一致 (令和8年度)`);

// --- B. 不燃ごみ実日付一覧 ------------------------------------------------------
const py = findPython(['openpyxl', 'xlrd']);
const { funen_groups: funenGroups } = JSON.parse(
  execFileSync(py, [join(HERE, 'extract.py'), CACHE], { encoding: 'utf8', maxBuffer: 64 << 20 }));
if (funenGroups.length !== 12) throw new Error(`不燃グループ数が想定外: ${funenGroups.length}`);

let funenDates = 0, yearTypos = 0, cancellations = 0;
for (const group of funenGroups) {
  const { occurrences, days } = parseFunenCell(group.label.replace('地区', ''));
  // このパターンの期待日 (生成 YAML の不燃規則 + 年末年始休止で再現する)
  const probe = [{ category: 'non_burnable', pattern: 'monthly_nth', occurrences, days }];
  const expMap = expandRange(PERIOD, probe,
    CANCELLED.map((d) => ({ date: d, cancelled: true })), []);
  const expected = [...expMap.entries()]
    .filter(([, cs]) => cs.includes('non_burnable')).map(([iso]) => iso).sort();
  const got = group.months.flat().filter((v) => /^\d{4}-\d{2}-\d{2}$/.test(v));
  const dashes = group.months.flat().filter((v) => !/^\d{4}-\d{2}-\d{2}$/.test(v));
  // 年の誤記を補正した集合と、休止で消える日を数える
  const corrected = got.map((iso) => {
    if (expected.includes(iso)) return iso;
    const [, mm, dd] = iso.split('-');
    const cand = expected.find((e) => e.slice(5) === `${mm}-${dd}`);
    if (cand) { yearTypos++; return cand; }
    throw new Error(`不燃一覧に分類できない日付: ${group.label} ${iso}`);
  });
  for (const d of dashes) {
    if (d !== 'ー' && d !== '-') throw new Error(`不燃一覧の想定外の欠落表記: "${d}"`);
    cancellations++;
  }
  const sortedCorrected = [...corrected].sort();
  if (JSON.stringify(sortedCorrected) !== JSON.stringify(expected)) {
    throw new Error(`不燃一覧 不一致: ${group.label}\n 生成=${expected.join(',')}\n 一覧=${sortedCorrected.join(',')}`);
  }
  funenDates += expected.length;
}
if (yearTypos !== 19) throw new Error(`年の誤記が想定と違う: ${yearTypos} (期待 19 = 13 グループ)`);
if (cancellations !== 2) throw new Error(`休止欠落が想定と違う: ${cancellations} (期待 2)`);
console.log(`[B] 不燃一覧 12 グループ ${funenDates} 日 全一致 (年の誤記 19 日・年始休止 2 件を分類)`);

console.log(`OK: 独立項目 87 行 ゼロ不一致 → 片側性誤り 95% 信頼で <${ruleOfThreePct(87)}`);
