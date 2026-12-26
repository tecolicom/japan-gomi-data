// 射水市: 地区別「令和8年度 射水市ごみ収集カレンダー」PDF 14 本 → course YAML。
//
// meta.yaml / taxonomy.yaml は生成しない (手書きが正典)。ここが書くのは course-*.yaml だけ。
//
// 表 (収集区域 | 曜日 | 分類 | 4月 … 3月) は PDF から機械で読む (extract.py):
//   - 行ごとの「第n ○曜日」、月ごとの実日付、桃色の塗り (振替の日)、赤字の注記 (「5月は4月30日」)
//   - 分類の記号 (色つきの角丸) の色と、中の白い字 (燃・プラ・缶・びん・ペットボトル・紙)
// 燃えるごみ (月・木 / 火・金) と、行 → 地区の対応は sources.mjs に書き起こしてある。
// 放生津地区② は字がすべて図形なので、数字・曜日・注記は sources.mjs の書き起こし (H2) を使い、
// 図形の形と突き合わせる。
//
// build に内蔵する検査:
//   1. PDF の sha256 が取得したときのものと同じ
//   2. 行ごとに: 月ごとの日付 = 「第n ○曜日」の日。違う月には必ず注記と桃色の塗りがあり、日付は注記どおり。
//      注記・桃色はほかの月に無い。隠れた文字は既知のものだけ
//   3. 放生津地区②: 書き起こしの数字の並びと図形の形が 1 対 1 に対応する。分類の色・桃色・注記の文字も一致する
//   4. 表のすべての行がどこかのコースに入る。地区名と燃えるごみの囲みの名前が PDF の文字にある
//   5. 規則 + overrides の再展開が、組み立てた日程と全 365 日で一致する
//
// 使い方: EXTRACTED_AT=YYYY-MM-DD node build.mjs
//   (PDF は municipalities/toyama/imizu/research/ に置いてある。取り直すときは fetch.mjs)
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { periodDates, expandRange } from '../../_lib/schedule.mjs';
import { courseDoc, writeCourses } from '../../_lib/emit.mjs';
import { findPython } from '../../_lib/python.mjs';
import { kata2hira } from '../../_lib/abr.mjs';
import { deriveRules, computeOverrides } from './rules.mjs';
import {
  RESEARCH, OUTDIR, ABR_ZIP, PERIOD, EDITION_JA, PDFS, CAT_ORDER, BURN, BURN_JA, NEW_YEAR_OFF, BURN_TEXT,
  OSHIMA_RESOURCE, NOTE_TYPO, COURSES, NAME_IN_PDF, BURN_BOX, BURN_BOX_WHOLE, HIDDEN_OK, H2, NO_ABR, POST_PREFIX,
} from './sources.mjs';

const EXTRACTED_AT = process.env.EXTRACTED_AT;
if (!EXTRACTED_AT) throw new Error('EXTRACTED_AT を環境変数で渡す (Date.now は使わない)');
const MODEL = 'claude-opus-5-5';
const LG_CODE = '162116';

const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const JA = { 日: 'SU', 月: 'MO', 火: 'TU', 水: 'WE', 木: 'TH', 金: 'FR', 土: 'SA' };
const dowOf = (iso) => { const [y, m, d] = iso.split('-').map(Number); return DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]; };
const nfkc = (s) => s.normalize('NFKC');
const squash = (s) => nfkc(s).replace(/\s+/g, '');
const pad = (n) => String(n).padStart(2, '0');
const yearOf = (m) => (m >= 4 ? 2026 : 2027);
const iso = (m, d) => `${yearOf(m)}-${pad(m)}-${pad(d)}`;
const MONTHS = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3];
const dates = periodDates(PERIOD);
const nth = (m, n, wd) => {
  const ds = dates.filter((d) => Number(d.slice(5, 7)) === m && dowOf(d) === wd);
  if (ds.length < n) throw new Error(`${m}月に第${n}${wd} が無い`);
  return ds[n - 1];
};

// ── 1. PDF が取得したときのものか ──
for (const p of Object.values(PDFS)) {
  const sha = createHash('sha256').update(readFileSync(join(RESEARCH, p.file))).digest('hex');
  if (sha !== p.sha256) throw new Error(`${p.file} の sha256 が違う (${sha})。版が変わったら読み直す`);
}

// ── 2. PDF を読む ──
const py = findPython(['pdfplumber']);
const runPy = (args) => JSON.parse(execFileSync(py, ['-I', join(import.meta.dirname, 'extract.py'), ...args],
  { encoding: 'utf8', maxBuffer: 64 << 20 }));
const keys = Object.keys(PDFS);
const textKeys = keys.filter((k) => !PDFS[k].outlined);
const outKeys = keys.filter((k) => PDFS[k].outlined);
const got = {};
runPy(textKeys.map((k) => join(RESEARCH, PDFS[k].file))).forEach((x, i) => { got[textKeys[i]] = x; });
runPy(['--outlined', ...outKeys.map((k) => join(RESEARCH, PDFS[k].file))]).forEach((x, i) => { got[outKeys[i]] = x; });

// ── 3. 放生津地区② の書き起こしを図形と突き合わせ、行の形を他の PDF にそろえる ──
{
  const g = got.hojyozu2;
  if (g.rows.length !== H2.length) throw new Error(`放生津②: 行の数 ${g.rows.length} が書き起こし ${H2.length} と違う`);
  const sig2ch = new Map();
  const ch2sig = new Map();
  g.rows.forEach((r, i) => {
    const h = H2[i];
    const toks = h.dates.split(' ');
    if (toks.length !== 12) throw new Error(`放生津② 行 ${i}: 書き起こしの日付が 12 個でない`);
    if ([...r.cats].sort().join() !== [...h.cats].sort().join()) throw new Error(`放生津② 行 ${i}: 分類の色 ${r.cats} が書き起こし ${h.cats} と違う`);
    MONTHS.forEach((m, k) => {
      const glyphs = r.glyphs[m];
      const chars = [...toks[k]];
      if (glyphs.length !== chars.length) throw new Error(`放生津② 行 ${i} ${m}月: 字の形 ${glyphs.length} 個と書き起こし "${toks[k]}" が合わない`);
      chars.forEach((c, j) => {
        const s = glyphs[j];
        if (sig2ch.has(s) && sig2ch.get(s) !== c) throw new Error(`放生津② 行 ${i} ${m}月: 同じ形が "${sig2ch.get(s)}" と "${c}" に読まれている`);
        sig2ch.set(s, c);
        if (!ch2sig.has(c)) ch2sig.set(c, new Set());
        ch2sig.get(c).add(s);
      });
      const mm = toks[k].match(/^(?:(\d+)\/)?(\d+)$/);
      r.dates[m] = [[Number(mm[1] || m), Number(mm[2])]];
    });
    r.label = [h.label];
    // 注記の文字の層は一部の数字が抜けている (「月は月日」)。書き起こしの注記から数字を除いたものと、
    // 文字の層の注記から数字を除いたものが一致することを確かめる
    const strip = (xs) => xs.map((x) => squash(x).replace(/\d/g, '')).join('|');
    for (const x of h.residue || []) {
      const at = r.notes.indexOf(x);
      if (at < 0) throw new Error(`放生津② 行 ${i}: 見えない文字 "${x}" が無い`);
      r.notes.splice(at, 1);
    }
    if (strip(r.notes) !== strip(h.notes)) throw new Error(`放生津② 行 ${i}: 注記の文字 ${JSON.stringify(r.notes)} が書き起こし ${JSON.stringify(h.notes)} と合わない`);
    const digitsPdf = r.notes.map((x) => squash(x).replace(/\D/g, '')).join('');
    const digitsH = h.notes.map((x) => squash(x).replace(/\D/g, '')).join('');
    if (!isSubseq(digitsPdf, digitsH)) throw new Error(`放生津② 行 ${i}: 注記の数字 ${digitsPdf} が書き起こし ${digitsH} の一部でない`);
    r.notes = h.notes;
  });
  const multi = [...ch2sig].filter(([, s]) => s.size > 1);
  console.log(`[3] 放生津②: 字の形 ${sig2ch.size} 種 → 字 ${ch2sig.size} 種 (${[...ch2sig.keys()].sort().join('')})` +
    `${multi.length ? `。1 字に複数の形: ${multi.map(([c, s]) => `${c}×${s.size}`).join(' ')}` : ''}`);
}
function isSubseq(a, b) { let j = 0; for (const c of b) if (c === a[j]) j++; return j === a.length; }

// ── 2'. 行の検査 ──
const HEAD_SCATTERED = ['hibari', 'sanga'];
const hiddenUsed = new Set();
const NOTE_RE = /(\d{1,2})月は(?:\d{1,2}月は)?(\d{1,2})月(\d{1,2})日/g;
for (const k of keys) {
  const g = got[k];
  g.rows.forEach((r, i) => {
    if (r.span) return;
    for (const h of r.hidden || []) {
      const ok = HIDDEN_OK.findIndex(([pk, ri, m, t]) => pk === k && ri === i && m === h.month && t === h.text);
      if (ok < 0) throw new Error(`${k} 行 ${i}: 知らない隠れた文字 ${JSON.stringify(h)}`);
      hiddenUsed.add(ok);
    }
    if (r.label_other?.length) throw new Error(`${k} 行 ${i}: 曜日の欄に黒・赤以外の文字 ${r.label_other}`);
    const lab = squash(r.label.join(''));
    const lm = lab.match(/^第(\d)([日月火水木金土])曜日$/);
    if (!lm) throw new Error(`${k} 行 ${i}: 曜日の欄が読めない "${lab}"`);
    r.n = Number(lm[1]);
    r.wd = JA[lm[2]];
    const moved = new Map();
    let noteText = squash(r.notes.join(''));
    for (const [pk, ri, from, to] of NOTE_TYPO) {
      if (pk !== k || ri !== i) continue;
      if (noteText !== from) throw new Error(`${k} 行 ${i}: 誤記として知っている注記 "${from}" でなく "${noteText}"`);
      noteText = to;
    }
    let rest = noteText;
    for (const mm of noteText.matchAll(NOTE_RE)) {
      const [m, m2, d2] = [Number(mm[1]), Number(mm[2]), Number(mm[3])];
      if (moved.has(m)) throw new Error(`${k} 行 ${i}: ${m}月の注記が 2 つ`);
      moved.set(m, iso(m2, d2));
      rest = rest.replace(mm[0], '');
    }
    if (rest) throw new Error(`${k} 行 ${i}: 注記に読めない部分 "${rest}" (${noteText})`);
    r.events = [];
    r.moves = [];
    for (const m of MONTHS) {
      const cell = r.dates[m].map(([mo, d]) => iso(mo, d));
      const exp = nth(m, r.n, r.wd);
      const want = moved.has(m) ? moved.get(m) : exp;
      if (cell.length !== 1 || cell[0] !== want) throw new Error(`${k} 行 ${i} ${m}月: 日付 ${cell} が ${want} でない (第${r.n}${r.wd}=${exp})`);
      if (!!r.pink[m] !== moved.has(m)) throw new Error(`${k} 行 ${i} ${m}月: 桃色の塗り ${r.pink[m]} と注記 ${moved.has(m)} が合わない`);
      if (moved.has(m)) r.moves.push({ from: exp, to: want, note: `${m}月の${lab}は${Number(want.slice(5, 7))}月${Number(want.slice(8))}日 (カレンダーの注記)` });
      r.events.push(want);
    }
  });
}
HIDDEN_OK.forEach((h, i) => { if (!hiddenUsed.has(i)) throw new Error(`HIDDEN_OK ${h} が使われていない`); });

// 大島の「資源回収」の行: 品目の記号が無く、すぐ上の行の横断見出しに品目が書いてある
for (const k of ['oshima1', 'oshima2']) {
  const rows = got[k].rows;
  const span = rows.findIndex((r) => r.span);
  if (span !== 12 || squash(rows[12].span) !== squash(OSHIMA_RESOURCE.span)) throw new Error(`${k}: 資源回収の見出しの行が想定と違う ${rows[12]?.span}`);
  if (rows.length !== 14 || rows[13].cats.length || !squash(rows[13].cat_text.join('')).includes(OSHIMA_RESOURCE.label)) {
    throw new Error(`${k}: 行 13 が「資源回収」でない`);
  }
  rows[13].cats = OSHIMA_RESOURCE.cats;
}
for (const k of keys) got[k].rows.forEach((r, i) => { if (!r.span && !r.cats.length) throw new Error(`${k} 行 ${i}: 品目が無い`); });
console.log('[2] 行の検査: 日付はすべて「第n曜日」か注記どおり、注記と桃色は 1 対 1。行数:',
  keys.map((k) => `${k} ${got[k].rows.filter((r) => !r.span).length}`).join(' / '),
  `/ 振替の注記 ${keys.reduce((n, k) => n + got[k].rows.reduce((m, r) => m + (r.moves?.length || 0), 0), 0)} 件`);

// ── 4. 行がすべて使われ、名前が PDF にある ──
{
  const used = new Set();
  for (const c of COURSES) for (const i of c.rows) used.add(`${c.pdf}:${i}`);
  for (const k of keys) got[k].rows.forEach((r, i) => { if (!r.span && !used.has(`${k}:${i}`)) throw new Error(`${k} 行 ${i} がどのコースにも入っていない`); });
  const missing = [];
  // 表の行があるコースは、その行の「収集区域」の欄の文字に。燃えるごみだけのコースと inBox の名前は囲みの文字に
  for (const c of COURSES) {
    if (PDFS[c.pdf].outlined) continue;
    const t = c.rows.length
      ? c.rows.map((i) => squash((got[c.pdf].rows[i].area || []).join(''))).join('|')
      : squash(got[c.pdf].box);
    for (const [name] of c.areas) {
      const n = squash(NAME_IN_PDF[name] || name);
      if (!(c.inBox?.includes(name) ? squash(got[c.pdf].box) : t).includes(n)) missing.push(`${c.pdf}:${name}`);
    }
  }
  for (const [k, sides] of Object.entries(BURN_BOX)) {
    const box = squash(got[k].box);
    for (const [side, names] of Object.entries(sides)) {
      // 戸破・三ケ… は「火・金曜」の見出しに別の文字が重なっていて、字が飛び飛びにしか取れない
      if (!box.includes(`${BURN_JA[side]}曜`) && !(HEAD_SCATTERED.includes(k) && side === 'tufr' && isSubseq(`${BURN_JA[side]}曜`, box))) {
        missing.push(`${k}: 囲みに「${BURN_JA[side]}曜」`);
      }
      for (const n of names) if (!box.includes(squash(n))) missing.push(`${k}: 囲みに ${n}`);
    }
    if (BURN_BOX_WHOLE.includes(k)) {
      const other = Object.keys(BURN).find((s) => !sides[s]);
      if (box.includes(`${BURN_JA[other]}曜`)) missing.push(`${k}: 全域指定のはずが囲みに「${BURN_JA[other]}曜」もある`);
    }
    for (const t of BURN_TEXT) if (!box.includes(squash(t))) missing.push(`${k}: 囲みに「${t}」`);
    for (const c of COURSES.filter((x) => x.pdf === k && x.burn)) {
      if (!sides[c.burn]) missing.push(`${c.id}: ${k} の囲みに ${BURN_JA[c.burn]} が無い`);
    }
  }
  for (const k of keys) if (!PDFS[k].outlined && !BURN_BOX[k]) missing.push(`${k}: BURN_BOX が無い`);
  if (missing.length) throw new Error(`PDF の文字に無い: ${missing.join(' / ')}`);
  console.log('[4] 表の行はすべてコースに入り、地区名・燃えるごみの囲みの名前は PDF の文字にある (放生津②を除く)');
}

// ── 5. ABR (読み・町字ID) ──
const abr = (() => {
  const csv = execFileSync('unzip', ['-p', ABR_ZIP], { encoding: 'utf8', maxBuffer: 256 << 20 });
  const lines = csv.trim().split('\n');
  const h = lines[0].split(',');
  const ix = Object.fromEntries(['lg_code', 'machiaza_id', 'machiaza_type', 'oaza_cho', 'oaza_cho_kana', 'chome', 'post_code', 'status_flg']
    .map((n) => { const i = h.indexOf(n); if (i < 0) throw new Error(`ABR に列 ${n} が無い`); return [n, i]; }));
  const out = [];
  for (const line of lines.slice(1)) {
    const c = line.split(',');
    if (c[ix.lg_code] !== LG_CODE || c[ix.status_flg] === '0') continue;
    const type = c[ix.machiaza_type];
    if (type !== '1' && type !== '2') continue;
    out.push({ id: c[ix.machiaza_id], name: c[ix.oaza_cho] + (type === '2' ? c[ix.chome] : ''), kana: c[ix.oaza_cho_kana], post: c[ix.post_code] });
  }
  return out;
})();
if (abr.length < 200) throw new Error(`ABR の射水市の町字が少なすぎる (${abr.length})`);
const abrStat = { hit: [], miss: 0 };
const baseOf = (name) => name.replace(/（[^（）]*）$/, '');
function areaOf(pdf, [name, note, detail], extra) {
  // どの地区のカレンダーかはコース名の先頭にあるので、町ごとに繰り返さない (文の中で「このカレンダー」と指すときだけ付ける)
  const rest = [note, extra].filter(Boolean).join('。');
  const notes = rest.includes('このカレンダー') ? `${PDFS[pdf].ja}のカレンダー。${rest}` : rest;
  const noted = { ...(notes && { note: notes }), ...(detail && { note_detail: detail }) };
  const base = baseOf(name);
  if (NO_ABR.has(base) || /地区/.test(base)) { abrStat.miss++; return { name, ...noted }; }
  const hits = abr.filter((r) => r.name === base && (!r.post || POST_PREFIX[pdf].some((p) => r.post.startsWith(p))));
  if (hits.length > 1) throw new Error(`ABR: ${base} が ${hits.length} 件`);
  if (!hits.length) { abrStat.miss++; return { name, ...noted }; }
  if (!/^[ァ-ヶー]+$/.test(hits[0].kana)) throw new Error(`ABR: ${base} の読み "${hits[0].kana}" が想定外`);
  abrStat.hit.push(name);
  return { name, yomi: kata2hira(hits[0].kana), machiaza_id: `${LG_CODE}-${hits[0].id}`, ...noted };
}
const sortAreas = (areas) => [
  ...areas.filter((a) => a.yomi).sort((x, y) => (x.yomi < y.yomi ? -1 : x.yomi > y.yomi ? 1 : x.name < y.name ? -1 : 1)),
  ...areas.filter((a) => !a.yomi),
];

// ── 6. コースごとに日程を組み、規則と overrides を作り、再展開を確かめる ──
const docs = [];
let totalAreas = 0;
let totalOverrides = 0;
const fallbacks = [];
const NY_NOTE = '年末年始 (12月30日〜1月3日) は収集しません';
for (const c of COURSES) {
  const ev = new Map(dates.map((d) => [d, new Set()]));
  const moves = [];
  if (c.burn) {
    for (const d of dates) if (BURN[c.burn].includes(dowOf(d)) && !NEW_YEAR_OFF.includes(d)) ev.get(d).add('burnable');
  }
  for (const i of c.rows) {
    const r = got[c.pdf].rows[i];
    if (r.span) throw new Error(`${c.id}: 行 ${i} は見出しの行`);
    moves.push(...r.moves);
    for (const d of r.events) for (const x of r.cats) ev.get(d).add(x);
  }
  const evs = new Map([...ev].map(([d, s]) => [d, CAT_ORDER.filter((x) => s.has(x))]));
  const rules = deriveRules(dates, evs, CAT_ORDER);
  const noteOf = (d) => moves.find((m) => m.to === d)?.note || moves.find((m) => m.from === d)?.note || 'カレンダー実日付';
  const cancelNoteOf = (d) => (NEW_YEAR_OFF.includes(d) ? NY_NOTE : moves.find((m) => m.from === d)?.note || '収集なし');
  const { overrides, rules: finalRules, fallback } = computeOverrides(PERIOD, dates, rules, evs, CAT_ORDER, noteOf, cancelNoteOf);
  if (fallback.length) fallbacks.push(`${c.id}: ${fallback.join(',')}`);
  const unexplained = overrides.filter((o) => o.note === 'カレンダー実日付' || o.note === '収集なし');
  if (unexplained.length) throw new Error(`${c.id}: 説明のつかない overrides ${JSON.stringify(unexplained)}`);
  const re = expandRange(PERIOD, finalRules, overrides, []);
  for (const d of dates) {
    const a = (re.get(d) || []).slice().sort().join();
    const b = evs.get(d).slice().sort().join();
    if (a !== b) throw new Error(`${c.id} ${d}: 再展開 [${a}] が組み立て [${b}] と違う`);
  }
  const areas = sortAreas(c.areas.map((a) => areaOf(c.pdf, a, c.missing)));
  const names = areas.map((a) => a.name);
  if (new Set(names).size !== names.length) throw new Error(`${c.id}: area 名が重複`);
  totalAreas += areas.length;
  totalOverrides += overrides.length;
  const what = [c.burn ? `燃えるごみ ${BURN_JA[c.burn]}` : null, c.rows.length ? null : '燃えるごみだけ'].filter(Boolean).join('・');
  docs.push(courseDoc({
    city: 'imizu',
    course: c.id,
    courseNameJa: `${PDFS[c.pdf].ja} ${c.areas.map(([n]) => n).join('・')}${what ? ` (${what})` : ' (燃えるごみの曜日は不明)'}`,
    areas,
    period: PERIOD,
    source: {
      edition_ja: `${EDITION_JA} ${PDFS[c.pdf].ja}`,
      source_url: PDFS[c.pdf].url,
      extracted_at: EXTRACTED_AT,
      extracted_by: MODEL,
      verified_by: `${MODEL} (PDF の表を座標で読み、月ごとの日付が「第n曜日」か赤字の注記どおりで、注記と桃色の塗りが 1 対 1 であることを build で確かめた。` +
        (PDFS[c.pdf].outlined ? '字が図形の PDF なので数字は画面で読んで書き起こし、図形の形と 1 対 1 に対応することを確かめた。' : '') +
        '規則と overrides の再展開は全 365 日で一致。燃えるごみの曜日と行 → 地区の対応は画面で読んだもの。照合は meta.yaml)',
    },
    rules: finalRules,
    overrides,
  }));
  console.log(`course ${c.id}: areas ${areas.length} / rules ${finalRules.length} / overrides ${overrides.length}`);
}
if (fallbacks.length) console.log(`[6] 週ごとの規則で表せず日付の列挙にした品目: ${fallbacks.join(' / ')}`);
console.log(`[5] ABR: 読み・町字ID あり ${abrStat.hit.length} / なし ${abrStat.miss}`);
console.log(`generated ${writeCourses(OUTDIR, PERIOD, docs)} courses / ${totalAreas} areas / overrides ${totalOverrides}`);
