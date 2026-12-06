// 富山市の自己検証 (独立ソースは無い。Phase 1 の停止点報告で宣言したとおり)。
//
// 一次ソース Excel は 1 ファイルの中に 2 つの表現を持つ: ヘッダの収集規則
// (頻度・第n・曜日) と月別グリッドの実日付。生成データは「規則 + 差分 (overrides)」
// でできているため、グリッド実日付と生成データの展開を全数突合すると、
// パースの取り違え (列ずれ・略称の対応・第n の数え方) は食い違いとして現れる。
// ただし同じファイル由来なので、ファイル自体の誤りや、ヘッダとグリッドで
// 共通する略称→語彙の対応表の誤りは検出できない (meta.yaml に明記)。
//
// 検査:
//   A. 全 60 地区・通年: 生成 YAML の展開 == グリッド実日付 (全数突合)
//   B. areas: 生成 YAML の地区別町名 == 町名索引の割り当て (再計算と突合)
//   C. 改竄テスト: 全地区・全 rules を 1 件ずつ書き換え (週次の 2 つ目の曜日、
//      月次の第n、monthly_specific の日付) と、各地区の全休 override の削除が
//      すべて A の突合で検出されること
//
// 使い方: node verify.mjs (先に fetch.mjs / fetch-yomi.mjs / build.mjs を回す)
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { parse as yamlParse } from 'yaml';
import { diffRange, ruleOfThreePct } from '../../_lib/verify.mjs';
import { findPython } from '../../_lib/python.mjs';
import { gridToCategories, buildAreas } from './parse.mjs';
import { HERE, CACHE, HANDLE, PREF, PERIOD } from './sources.mjs';

const DIR = join(HERE, `../../../municipalities/${PREF}/${HANDLE}/${PERIOD}`);
for (const f of ['abr-town.json', 'abr-koaza.json']) {
  if (!existsSync(join(CACHE, f))) throw new Error(`${f} が無い (先に fetch.mjs / fetch-yomi.mjs を回す)`);
}

const py = findPython(['openpyxl']);
const extracted = JSON.parse(execFileSync(py, [join(HERE, 'extract.py'), CACHE],
  { encoding: 'utf8', maxBuffer: 64 << 20 }));
const { districts, towns } = extracted;
const districtByNum = new Map(districts.map((d) => [d.num, d]));

// --- 生成 YAML ---------------------------------------------------------------
const courses = new Map();
for (const f of readdirSync(DIR).filter((f) => f.startsWith('course-'))) {
  const doc = yamlParse(readFileSync(join(DIR, f), 'utf8'));
  courses.set(Number(doc.metadata.course), doc);
}
if (courses.size !== 60) throw new Error(`コース数が想定外: ${courses.size} (期待 60)`);

// --- A. グリッド実日付との全数突合 ---------------------------------------------
let patterns = 0, totalDays = 0;
for (const [num, doc] of courses) {
  const d = districtByNum.get(num);
  const gridCats = gridToCategories(d.grid);
  const expected = new Map([...gridCats].map(([k, v]) => [k, [...v]]));
  const diffs = diffRange(PERIOD, doc.rules, doc.overrides || [], expected, []);
  patterns += doc.rules.length;
  totalDays += gridCats.size;
  if (diffs.length) {
    console.log(`course-${num} (${d.title_name}): ${diffs.length} 件不一致`, diffs.slice(0, 5));
    throw new Error(`照合 A 失敗: course-${num}`);
  }
}
console.log(`[A] 全 60 地区・通年グリッドと生成データが全一致 (収集日 ${totalDays} 日ぶん、不一致 0)`);

// --- B. areas の突合 -----------------------------------------------------------
const abrTowns = JSON.parse(readFileSync(join(CACHE, 'abr-town.json'), 'utf8')).towns;
const abrKoaza = JSON.parse(readFileSync(join(CACHE, 'abr-koaza.json'), 'utf8')).koaza;
const { byDistrict } = buildAreas(towns, abrTowns, abrKoaza);
for (const [num, doc] of courses) {
  const want = byDistrict.get(num).map((a) => a.name);
  const got = doc.metadata.areas.map((a) => a.name);
  if (JSON.stringify(want) !== JSON.stringify(got)) {
    throw new Error(`照合 B 失敗: course-${num} の areas が町名索引の割り当てと違う`);
  }
}
console.log('[B] 全地区の areas が町名索引の割り当てと一致');

// --- C. 改竄テスト ---------------------------------------------------------------
const DOW_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
let tampered = 0, detected = 0;
function expectDetected(num, rules, overrides, label) {
  const d = districtByNum.get(num);
  const gridCats = gridToCategories(d.grid);
  const expected = new Map([...gridCats].map(([k, v]) => [k, [...v]]));
  const diffs = diffRange(PERIOD, rules, overrides, expected, []);
  tampered++;
  if (diffs.length) detected++;
  else console.log(`  改竄を検出できない: course-${num} ${label}`);
}
for (const [num, doc] of courses) {
  for (let i = 0; i < doc.rules.length; i++) {
    const rules = structuredClone(doc.rules);
    const r = rules[i];
    if (r.pattern === 'weekly') {
      r.days[r.days.length - 1] = DOW_CODES.find((c) => !r.days.includes(c));
    } else if (r.pattern === 'monthly_nth') {
      r.occurrences = r.occurrences.slice(0, -1).length ? r.occurrences.slice(0, -1) : [5];
    } else if (r.pattern === 'monthly_specific') {
      const dt = new Date(r.dates[0] + 'T00:00:00');
      dt.setDate(dt.getDate() + 1);
      r.dates[0] = dt.toISOString().slice(0, 10);
    }
    expectDetected(num, rules, doc.overrides || [], `${r.category} (${r.pattern})`);
  }
  // 全休 override を 1 件消す
  const cancelIdx = (doc.overrides || []).findIndex((o) => o.cancelled);
  if (cancelIdx >= 0) {
    const ovs = structuredClone(doc.overrides);
    ovs.splice(cancelIdx, 1);
    expectDetected(num, doc.rules, ovs, '全休 override の削除');
  }
}
if (detected !== tampered) throw new Error(`改竄テスト失敗: ${tampered} 件中 ${detected} 件検出`);
console.log(`[C] 改竄テスト: ${tampered} 件すべて検出 (全 rules の書き換え + 全休 override の削除)`);

console.log(`自己検証の範囲: 規則パターン ${patterns} 件ゼロ不一致 → パース・転記の誤りは rule of three で 95% 上限 ${ruleOfThreePct(patterns)}/パターン。`
  + 'ただし一次ソース自体の誤りと略称→語彙の対応表の誤りはこの検証では検出できない');
