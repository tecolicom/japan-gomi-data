// 大田区オープンデータ XLSX → municipalities/tokyo/tokyo-ota/2026-04--2027-03/course-*.yaml
//
// 一次ソースは東京都オープンデータカタログの XLSX (シート「R07全域」= 令和7年度版)。
// 曜日ルールの現行性 (令和8年度も同じ) は verify.mjs が令和8年度の
// 年末年始住所別一覧・不燃実日付一覧で日付レベルに照合する。
//
// build に内蔵する検査:
//   1. XLSX の「50音」列 (先頭かな) と ABR の読みの先頭が全町名で一致すること。
//   2. areas の被覆: XLSX 54 町の全丁目が ABR の町字と過不足なく対応すること
//      (全域は ABR 展開、番地分割は同一丁目の複数 area を許す)。
//   3. area 名の重複が無いこと。
//
// 使い方: EXTRACTED_AT=YYYY-MM-DD node build.mjs
//   (先に fetch.mjs と fetch-yomi.mjs を回す。python は findPython が探す)
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { foldCourses, courseDoc, writeCourses } from '../../_lib/emit.mjs';
import { cancelledOverrides } from '../../_lib/schedule.mjs';
import { findPython } from '../../_lib/python.mjs';
import { rowToRules, expandRowAreas } from './parse.mjs';
import {
  HERE, CACHE, HANDLE, PREF, PERIOD, EDITION_JA, XLSX_URL, CANCELLED, CANCELLED_NOTE,
  COURSE_IDS,
} from './sources.mjs';

const EXTRACTED_AT = process.env.EXTRACTED_AT;
if (!EXTRACTED_AT) throw new Error('EXTRACTED_AT を環境変数で渡す (Date.now は使わない)');
const OUT = join(HERE, `../../../municipalities/${PREF}/${HANDLE}`);

for (const f of ['shigen.xlsx', 'funen.xls', 'abr-town.json']) {
  if (!existsSync(join(CACHE, f))) throw new Error(`${f} が無い (先に fetch.mjs / fetch-yomi.mjs を回す)`);
}

const py = findPython(['openpyxl', 'xlrd', 'pdfplumber']);
const extracted = JSON.parse(execFileSync(py, [join(HERE, 'extract.py'), CACHE],
  { encoding: 'utf8', maxBuffer: 64 << 20 }));
const rows = extracted.xlsx_rows;
if (rows.length !== 87) throw new Error(`XLSX の行数が想定外: ${rows.length} (期待 87)`);

// --- ABR (yomi / machiaza_id) ---------------------------------------------
const abrTowns = JSON.parse(readFileSync(join(CACHE, 'abr-town.json'), 'utf8')).towns;
const abrByTown = new Map();
for (const t of abrTowns) {
  if (!abrByTown.has(t.oaza)) abrByTown.set(t.oaza, []);
  abrByTown.get(t.oaza).push({ lg: t.lg, id: t.id, kana: t.kana, chome_number: t.chome_number });
}

// --- 1) 50音列と ABR 読みの先頭かな突合 ------------------------------------
const DAKUTEN = { が: 'か', ぎ: 'き', ぐ: 'く', げ: 'け', ご: 'こ', ざ: 'さ', じ: 'し', ず: 'す', ぜ: 'せ', ぞ: 'そ', だ: 'た', ぢ: 'ち', づ: 'つ', で: 'て', ど: 'と', ば: 'は', び: 'ひ', ぶ: 'ふ', べ: 'へ', ぼ: 'ほ', ぱ: 'は', ぴ: 'ひ', ぷ: 'ふ', ぺ: 'へ', ぽ: 'ほ' };
const seion = (c) => DAKUTEN[c] || c;
const towns = [...new Set(rows.map((r) => r.town))];
for (const row of rows) {
  const entries = abrByTown.get(row.town);
  if (!entries) throw new Error(`ABR に無い町名: ${row.town}`);
  if (seion(entries[0].kana[0]) !== seion(row.kana)) {
    throw new Error(`50音列と ABR 読みの先頭が不一致: ${row.town} (XLSX=${row.kana} ABR=${entries[0].kana})`);
  }
}
console.log(`[1] 50音列 = ABR 読みの先頭かな (${towns.length} 町)`);

// --- 2) areas 展開と被覆検査 ------------------------------------------------
const rowAreas = rows.map((row) => expandRowAreas(row, abrByTown));
const allAreas = rowAreas.flat();
const seenNames = new Set();
for (const a of allAreas) {
  if (seenNames.has(a.name)) throw new Error(`area 名が重複: ${a.name}`);
  seenNames.add(a.name);
}
for (const town of towns) {
  const covered = new Set(allAreas.filter((a) => a.town === town).map((a) => a.chome));
  for (const e of abrByTown.get(town)) {
    if (!covered.has(e.chome_number)) {
      throw new Error(`被覆漏れ: ${town}${e.chome_number ?? ''} がどの行にも無い`);
    }
  }
}
console.log(`[2] areas ${allAreas.length} 件、${towns.length} 町の全丁目を被覆`);

// --- 3) コースへ畳む ---------------------------------------------------------
const flatRows = rows.flatMap((row, i) => rowAreas[i].map((area) => ({ row, area })));
const folded = foldCourses(flatRows,
  ({ row }) => rowToRules(row),
  ({ area }) => ({ name: area.name, yomi: area.yomi, machiaza_id: area.machiaza_id }));

const byYomi = (a, b) => (a.yomi < b.yomi ? -1 : a.yomi > b.yomi ? 1
  : a.name < b.name ? -1 : a.name > b.name ? 1 : 0);

// 日程シグネチャ (COURSE_IDS のキー)。資源 5 種は同日なので paper の日で代表する。
const signatureOf = (rules) => {
  const byCat = new Map(rules.map((r) => [r.category, r]));
  const nb = byCat.get('non_burnable');
  return `res=${byCat.get('paper').days.join('.')};bur=${byCat.get('burnable').days.join('.')}`
    + `;pla=${byCat.get('plastic').days.join('.')};fun=${nb.occurrences.join('.')}${nb.days.join('.')}`;
};

const docs = folded.map(({ rules, areas }) => {
  const sig = signatureOf(rules);
  const course = COURSE_IDS[sig];
  if (!course) {
    throw new Error(`COURSE_IDS に無い日程シグネチャ: ${sig} — 既存の番号を変えずに sources.mjs の COURSE_IDS へ新しい番号で追加すること`);
  }
  return courseDoc({
    city: HANDLE,
    course,
    areas: [...areas].sort(byYomi),
    period: PERIOD,
    source: {
      edition_ja: EDITION_JA,
      source_url: XLSX_URL,
      extracted_at: EXTRACTED_AT,
      extracted_by: 'Muse Spark',
      verified_by: 'Muse Spark(令和8年度の年末年始住所別一覧(区公式)と全88行・704日、事務所別「プラ・資源・ごみ収集曜日一覧」(区公式PDF 3本)と全87行の全曜日、不燃ごみ実日付一覧と12グループ286日を突合)',
    },
    rules,
    overrides: cancelledOverrides(rules, CANCELLED, CANCELLED_NOTE),
  });
});

console.log(`generated ${writeCourses(OUT, PERIOD, docs)} courses (${rows.length} 行 → ${allAreas.length} areas)`);
