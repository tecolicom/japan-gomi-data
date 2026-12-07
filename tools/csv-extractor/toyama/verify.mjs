// 富山市の検証 (独立ソースは無い。Phase 1 の停止点報告で宣言したとおり)。
//
// 一次ソース Excel は 1 ファイルの中に 2 つの表現を持つ: ヘッダの収集規則
// (頻度・第n・曜日) と月別グリッドの実日付。生成データは「規則 + 差分
// (overrides)」で、overrides はグリッドと規則展開の差分そのものとして
// 計算される。したがって照合 A は作り方からして一致するもので、
// パースの正しさの証拠にはならない。A が保証するのは「overrides の計算と
// 書き出しで情報が欠けていないこと」だけである。同様に照合 B は、
// データを作ったのと同じ buildAreas() の再実行で、比べているのは
// area の name だけ (yomi・machiaza_id・索引の読み違いは検出できない)。
//
// パースの正しさの根拠は次の 3 つに置く (meta.yaml にも同じ整理を書いた)。
//   1. PDF 版の目視 (下の PDF_SAMPLES に固定し、機械照合できるようにした)
//   2. overrides が祝日・年末年始とその周辺にだけ出ていること
//      (分類は PR 本文と meta.yaml。説明のつかない override は無い)
//   3. 未知の表記は黙って読み飛ばさず throw する作り (parse.mjs / extract.py)
// 改竄テスト (C) は、生成データ側の書き換えが A の突合で検出されること、
// つまり「A が壊れたデータを見逃さないこと」の確認であって、
// パースの正しさの根拠ではない。
//
// 検査:
//   A. 全 60 地区・通年: 生成 YAML の展開 == グリッド実日付 (全数突合)
//   B. areas: 生成 YAML の地区別町名 == 町名索引の割り当て (再計算と突合)
//   C. 改竄テスト: 全地区・全 rules の書き換え + 全休 override の削除が
//      すべて A で検出されること (書き換えが実際に値を変えたことも assert)
//   D. PDF 目視サンプル: PDF_SAMPLES の転記と生成データの展開が一致すること
//
// 使い方: node verify.mjs (先に fetch.mjs / fetch-yomi.mjs / build.mjs を回す)
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { parse as yamlParse } from 'yaml';
import { diffRange } from '../../_lib/verify.mjs';
import { categoriesOn } from '../../_lib/schedule.mjs';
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
// 数えているのは「地区×日」の延べ数 (暦日ではない)。全地区に収集がある日も
// 60 件と数える。
let totalDays = 0;
for (const [num, doc] of courses) {
  const d = districtByNum.get(num);
  const gridCats = gridToCategories(d.grid);
  const expected = new Map([...gridCats].map(([k, v]) => [k, [...v]]));
  const diffs = diffRange(PERIOD, doc.rules, doc.overrides || [], expected, []);
  totalDays += gridCats.size;
  if (diffs.length) {
    console.log(`course-${num} (${d.title_name}): ${diffs.length} 件不一致`, diffs.slice(0, 5));
    throw new Error(`照合 A 失敗: course-${num}`);
  }
}
console.log(`[A] 全 60 地区・通年グリッドと生成データが全一致 (地区×日の延べ ${totalDays} 件、不一致 0)`);

// --- B. areas の突合 (name のみ) -----------------------------------------------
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
console.log('[B] 全地区の areas (name) が町名索引の割り当てと一致');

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
// 日付文字列に 1 日足す (UTC で計算し、実行環境の時間帯に依存しない)
function addOneDay(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}
for (const [num, doc] of courses) {
  for (let i = 0; i < doc.rules.length; i++) {
    const rules = structuredClone(doc.rules);
    const r = rules[i];
    const before = JSON.stringify(r);
    if (r.pattern === 'weekly') {
      r.days[r.days.length - 1] = DOW_CODES.find((c) => !r.days.includes(c));
    } else if (r.pattern === 'monthly_nth') {
      r.occurrences = r.occurrences.slice(0, -1).length ? r.occurrences.slice(0, -1) : [5];
    } else if (r.pattern === 'monthly_specific') {
      r.dates[0] = addOneDay(r.dates[0]);
    }
    if (JSON.stringify(r) === before) {
      throw new Error(`改竄が空振り: course-${num} ${r.category} (${r.pattern}) の書き換えで値が変わっていない`);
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

// --- D. PDF 目視サンプル ---------------------------------------------------------
// PDF 版 (画像 PDF) のページ画像から目視で転記した日付 → その日の品目
// (収集なしの日は空配列)。2026-12-06 に地区 1・23・49・50・51 の
// ページ画像 (令和8年度版 PDF を描画したもの) から読んだ。
// 狙いは自己検証では検出できない範囲: 祝日の収集・振替、年末年始、
// 略称→語彙の対応、6 週月の 6 組目、山田の紙の月、細入の紙の除外月、
// 長岡の「不燃(缶)」。
const PDF_SAMPLES = {
  // (1) 桜谷・五福: 可燃は月・木。5/4・5/5 は全休、5/6 の不燃は祝日でも収集。
  // 5 月の紙は第3火曜でなく第4火曜 (地区都合の移動)。8/31 は 6 週月の 6 組目。
  // 年末は 12/28 が最終収集で、12/29 のプラも休み (地区で最終日が違う)。
  1: {
    '2026-05-04': [],
    '2026-05-05': [],
    '2026-05-06': ['non_burnable'],
    '2026-05-26': ['plastic', 'paper'],
    '2026-08-31': ['burnable'],
    '2026-11-03': ['glass_bottle', 'plastic'],
    '2026-12-29': [],
    '2026-12-31': [],
    '2027-01-01': [],
    '2027-01-04': ['burnable'],
    '2027-02-11': ['burnable'],
    '2027-02-23': ['plastic'],
  },
  // (23) 堀川: 可燃は火・金。年末は 12/29 まで、12/31〜1/3 休止、1/5 再開。
  // 11/3・2/23 の可燃と 2/11 の不燃は祝日でも収集 (赤字)。
  23: {
    '2026-11-03': ['burnable'],
    '2026-12-29': ['burnable'],
    '2026-12-31': [],
    '2027-01-01': [],
    '2027-01-05': ['burnable'],
    '2027-02-11': ['non_burnable'],
    '2027-02-23': ['burnable'],
  },
  // (49) 山田地域: 紙は年4回 (6・8・11・12 月の第4金曜)
  49: {
    '2026-06-26': ['paper'],
    '2026-08-28': ['paper'],
  },
  // (50) 細入地域: 紙は月1回・第1日曜 (1・2 月除く)。
  // 1/29 のプラは第5金曜 (1/1 の休みの振替)。
  50: {
    '2026-10-04': ['paper'],
    '2026-11-01': ['paper'],
    '2026-12-06': ['paper'],
    '2027-01-03': [],
    '2027-01-29': ['plastic'],
    '2027-03-07': ['paper'],
  },
  // (51) 長岡: グリッドの「不燃(缶)」= 不燃と同じ日に缶も出る (第1・3水曜)
  51: {
    '2026-04-01': ['non_burnable', 'beverage_can'],
    '2026-04-15': ['non_burnable', 'beverage_can'],
    '2026-05-06': ['non_burnable', 'beverage_can'],
  },
};
let sampleCount = 0;
for (const [numStr, days] of Object.entries(PDF_SAMPLES)) {
  const doc = courses.get(Number(numStr));
  for (const [date, want] of Object.entries(days)) {
    const [y, m, dd] = date.split('-').map(Number);
    const got = categoriesOn(new Date(y, m - 1, dd), doc.rules, doc.overrides || []);
    sampleCount++;
    if (JSON.stringify([...got].sort()) !== JSON.stringify([...want].sort())) {
      throw new Error(`PDF 目視サンプル不一致: course-${numStr} ${date} 生成=${[...got]} 目視=${want}`);
    }
  }
}
console.log(`[D] PDF 目視サンプル: ${sampleCount} 日すべて生成データと一致`);

// 一次ソース側の規則の数え方: ヘッダの規則行 (注記行を除く) の本数。
// 生成 rules は 354 本だが、複合セル (プラ+ペット等) の分解と規則の共有を
// 含むため、一次ソースの区分ではこちらが実数になる。
let headerRows = 0;
for (const d of districts) {
  headerRows += d.header.filter((b) => !((b.name || '').normalize('NFKC').replace(/\s+/g, '').startsWith('※'))).length;
}
console.log(`参考: ヘッダ規則行 ${headerRows} 本 / 生成 rules ${[...courses.values()].reduce((s, c) => s + c.rules.length, 0)} 本`);
console.log('検証の範囲: A は overrides の無欠落、B は areas の name の再現、'
  + 'C は A が壊れたデータを見逃さないこと、D は PDF 目視との一致。'
  + '一次ソース自体の誤りは検出できない (等級③・自己検証)');
