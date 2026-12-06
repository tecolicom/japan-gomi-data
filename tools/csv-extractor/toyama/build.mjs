// 富山市 地区別カレンダー Excel → municipalities/toyama/toyama/2026-04--2027-03/course-*.yaml
//
// 一次ソースは富山市公式サイトの地区別「ごみ・資源物収集カレンダー」令和8年度版
// Excel (8eNN.xlsx、全 60 地区)。コース = 地区 (カレンダー番号) で、
// course-N.yaml が地区 N に対応する (市のカレンダー番号がそのまま識別子)。
//
// build に内蔵する検査:
//   1. Excel の未知セル (略称として解釈できない文字列) が 1 件でもあれば throw。
//   2. 町名索引の全町名が地区に割り当てられ、全 60 地区に町名があること。
//   3. 地区内の area 名に重複が無いこと。
//   4. rules 展開とグリッド実日付の差分は overrides で吸収するが、週次品目
//      (可燃) の差分は overrides で表せないので parse 側で throw する。
//
// 使い方: EXTRACTED_AT=YYYY-MM-DD node build.mjs
//   (先に fetch.mjs と fetch-yomi.mjs を回す。python は findPython が探す)
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { courseDoc, writeCourses } from '../../_lib/emit.mjs';
import { findPython } from '../../_lib/python.mjs';
import { headerToRules, gridToCategories, computeOverrides, buildAreas } from './parse.mjs';
import { HERE, CACHE, HANDLE, PREF, PERIOD, EDITION_JA, MASTER_URL } from './sources.mjs';

const EXTRACTED_AT = process.env.EXTRACTED_AT;
if (!EXTRACTED_AT) throw new Error('EXTRACTED_AT を環境変数で渡す (Date.now は使わない)');
const OUT = join(HERE, `../../../municipalities/${PREF}/${HANDLE}`);

for (const f of ['master.html', 'abr-town.json', 'abr-koaza.json']) {
  if (!existsSync(join(CACHE, f))) throw new Error(`${f} が無い (先に fetch.mjs / fetch-yomi.mjs を回す)`);
}

const py = findPython(['openpyxl']);
const extracted = JSON.parse(execFileSync(py, [join(HERE, 'extract.py'), CACHE],
  { encoding: 'utf8', maxBuffer: 64 << 20 }));
const { districts, towns } = extracted;
if (districts.length !== 60) throw new Error(`地区数が想定外: ${districts.length} (期待 60)`);

// --- 1) 未知セル検査 ---------------------------------------------------------
const unknown = districts.flatMap((d) => d.unknown_cells.map((u) => ({ num: d.num, ...u })));
if (unknown.length) {
  throw new Error(`解釈できない品目セルが ${unknown.length} 件: ${JSON.stringify(unknown.slice(0, 5))}`);
}
console.log('[1] 未知の品目セル 0 件 (全 60 地区)');

// --- 2) areas ----------------------------------------------------------------
const abrTowns = JSON.parse(readFileSync(join(CACHE, 'abr-town.json'), 'utf8')).towns;
const abrKoaza = JSON.parse(readFileSync(join(CACHE, 'abr-koaza.json'), 'utf8')).koaza;
const { byDistrict, diag } = buildAreas(towns, abrTowns, abrKoaza);
const noDistrict = towns.filter((t) => !t.districts.length);
if (noDistrict.length) throw new Error(`地区に割り当たらない町名: ${JSON.stringify(noDistrict.slice(0, 5))}`);
for (let n = 1; n <= 60; n++) {
  if (!byDistrict.get(n)?.length) throw new Error(`地区 (${n}) に町名が無い`);
}
for (const [num, areas] of byDistrict) {
  const seen = new Set();
  for (const a of areas) {
    if (seen.has(a.name)) throw new Error(`地区 (${num}) で area 名が重複: ${a.name}`);
    seen.add(a.name);
  }
}
const totalAreas = [...byDistrict.values()].reduce((s, a) => s + a.length, 0);
console.log(`[2] 町名 ${towns.length} 件 → areas ${totalAreas} 件 (延べ)。`
  + ` ABR 一致: 大字・町名 ${diag.oaza} / 区分割の親町 ${diag.kuParent} / 小字 ${diag.koaza} / 索引のみ ${diag.indexOnly}`);
if (diag.yomiDiffs.length) {
  console.log(`    読みが ABR と索引で違う町名 ${diag.yomiDiffs.length} 件 (ABR を採用):`,
    diag.yomiDiffs.slice(0, 10).map((d) => `${d.name}(ABR=${d.abr}/索引=${d.index})`).join(' '));
}

// --- 3) コース生成 -------------------------------------------------------------
let totalOverrides = 0, totalCancelled = 0;
const sharedNotes = [];
const docs = districts.map((d) => {
  const gridCats = gridToCategories(d.grid);
  const rules = headerToRules(d.header, gridCats);
  for (const r of rules) {
    if (r._sharedFrom) {
      sharedNotes.push(`地区 (${d.num}) ${d.title_name}: ${r.category} は ${r._sharedFrom} の規則を共有`);
      delete r._sharedFrom;
    }
  }
  const { overrides, stats } = computeOverrides(rules, gridCats);
  totalOverrides += overrides.length;
  totalCancelled += stats.cancelled;
  const urls = JSON.parse(readFileSync(join(CACHE, `district-${String(d.num).padStart(2, '0')}.urls.json`), 'utf8'));
  return courseDoc({
    city: HANDLE,
    course: String(d.num),
    courseNameJa: d.title_name,
    areas: byDistrict.get(d.num),
    period: PERIOD,
    source: {
      edition_ja: EDITION_JA,
      source_url: urls.xlsx,
      extracted_at: EXTRACTED_AT,
      extracted_by: 'Muse Spark',
      verified_by: 'Muse Spark(自己検証: 一次ソース Excel のヘッダ規則とグリッド実日付を全60地区・通年で突合。詳細は meta.yaml)',
    },
    rules,
    overrides,
  });
});
for (const note of sharedNotes) console.log(`    規則の共有: ${note}`);

console.log(`[3] overrides 合計 ${totalOverrides} 件 (うち全休 ${totalCancelled} 件)`);
console.log(`generated ${writeCourses(OUT, PERIOD, docs)} courses (${districts.length} 地区 → ${totalAreas} areas)`);
console.log(`一次ソース一覧: ${MASTER_URL}`);
