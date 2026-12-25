// 小矢部市: 「令和8年度 ごみ収集カレンダー」PDF 2 本 (月・木曜日収集地区 / 火・金曜日収集地区) → course YAML。
//
// meta.yaml / taxonomy.yaml は生成しない (手書きが正典)。ここが書くのは course-*.yaml だけ。
//
// 読み方 (extract.py が座標・色・文字を出し、ここで判断する):
//   - 可燃ごみ: 12 か月のカレンダーで、日付に重なる桃色の丸 (「収集日（●囲み）」)
//   - 不燃・資源・有害ごみ: 下の表「第N土曜日の地区」の列に並ぶ 12 の日付
//   - コース = 可燃の曜日 (PDF) × 土曜日の列。地区はどちらかの PDF の右上の枠と、土曜日の表の列の両方に 1 回ずつ出る
//
// build に内蔵する検査:
//   1. PDF の sha256 が取得したときのものと同じ
//   2. 各月のブロックの日付が 1 日から月末まで欠けなく並び、曜日の列が暦と合う
//   3. 丸は全部どれかの日付に重なり、丸の付いた数字だけが白抜き (数字の色でもう一度読む)
//   4. 丸の日 = その PDF の曜日の全日 −「収集しない日」の行に書かれた日 (曜日の外に丸は無い)
//   5. 土曜日の表: 日付はすべて土曜日で 4 月〜3 月に 1 つずつ。列の見出しの第N土曜日でない日にだけ塗りがあり、
//      その日は凡例 (■ 第M土曜日) の M 回目の土曜日。2 本の PDF の表が同じ
//   6. 地区名が右上の枠・土曜日の表の文字と一致し、18 地区がちょうど 1 回ずつ現れる
//   7. 訂正ページの添付 PDF が月・木の PDF と同じ中身 (読み取り結果が全部一致)
//   8. 規則 + overrides の再展開が、PDF から組み立てた日程と全日で一致する
//
// 使い方: EXTRACTED_AT=YYYY-MM-DD node build.mjs
//   (PDF は municipalities/toyama/oyabe/research/ に置いてある。取り直すときは fetch.mjs)
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { periodDates, expandRange } from '../../_lib/schedule.mjs';
import { courseDoc, writeCourses } from '../../_lib/emit.mjs';
import { findPython } from '../../_lib/python.mjs';
import { parseAbrCsv } from '../../_lib/abr.mjs';
import {
  HERE, RESEARCH, OUTDIR, PERIOD, EDITION_JA, PAGE_URL, PDFS, CORRECTION_PDF, SAT_GROUPS, SAT_CATS,
  ABR_ZIP, LG_CODE,
} from './sources.mjs';

const EXTRACTED_AT = process.env.EXTRACTED_AT;
if (!EXTRACTED_AT) throw new Error('EXTRACTED_AT を環境変数で渡す (Date.now は使わない)');
const MODEL = 'claude-opus-5-5';

const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const dowIdx = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
const dowOf = (iso) => DOW[dowIdx(iso)];
const nthOf = (iso) => Math.floor((Number(iso.slice(8, 10)) - 1) / 7) + 1;
const pad = (n) => String(n).padStart(2, '0');
const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const WHITE = '1,1,1';
const dates = periodDates(PERIOD);
const fail = (msg) => { throw new Error(msg); };

// ── 1. PDF が取得したときのものか ──
for (const p of [...Object.values(PDFS), CORRECTION_PDF]) {
  const sha = createHash('sha256').update(readFileSync(join(RESEARCH, p.file))).digest('hex');
  if (sha !== p.sha256) fail(`${p.file} の sha256 が違う (${sha})。版が変わったら読み直す`);
}

// ── PDF を読む ──
const py = findPython(['pdfplumber']);
const files = [...Object.values(PDFS), CORRECTION_PDF].map((p) => join(RESEARCH, p.file));
const raw = JSON.parse(execFileSync(py, ['-I', join(HERE, 'extract.py'), ...files], { encoding: 'utf8', maxBuffer: 64 << 20 }));
const ex = Object.fromEntries(Object.entries(PDFS).map(([k, p]) => [k, raw[join(RESEARCH, p.file)]]));
const exCorrection = raw[join(RESEARCH, CORRECTION_PDF.file)];

// 令和 → 西暦
const reiwa = (s) => { const m = /^令和(\d+)年$/.exec(s); if (!m) fail(`年が読めない: ${s}`); return 2018 + Number(m[1]); };

const burn = {}; // key → Set(iso)
for (const [key, p] of Object.entries(PDFS)) {
  const e = ex[key];
  // ── 2. 月のブロック ──
  const seen = [];
  const circled = new Set();
  for (const m of e.months) {
    const y = reiwa(m.year), mo = Number(m.month);
    const ym = `${y}-${pad(mo)}`;
    seen.push(ym);
    const nums = m.days.filter((d) => d.text !== '＊');
    const n = daysIn(y, mo);
    if (nums.map((d) => d.text).join(',') !== Array.from({ length: n }, (_, i) => String(i + 1)).join(',')) {
      fail(`${p.file} ${ym}: 日付が 1〜${n} の順に並んでいない: ${nums.map((d) => d.text).join(',')}`);
    }
    for (const d of nums) {
      const iso = `${ym}-${pad(d.text)}`;
      if (d.col !== dowIdx(iso)) fail(`${p.file} ${iso}: 曜日の列 ${d.col} が暦 (${dowIdx(iso)}) と違う`);
      if (Math.abs(d.dx) > 3) fail(`${p.file} ${iso}: 曜日の列から ${d.dx}pt ずれている`);
      // ── 3. 丸と白抜き ──
      const white = d.color.join(',') === WHITE;
      if (d.circle.length > 1) fail(`${p.file} ${iso}: 丸が ${d.circle.length} 個重なる`);
      if (white !== (d.circle.length === 1)) fail(`${p.file} ${iso}: 丸 ${d.circle.length} 個と数字の色 (${d.color}) が合わない`);
      if (white) circled.add(iso);
    }
    // ＊ は月の前後の空きマスだけ
    if (m.days.filter((d) => d.text === '＊').some((d) => d.circle.length)) fail(`${p.file} ${ym}: ＊ に丸がある`);
  }
  const want = [...new Set(dates.map((d) => d.slice(0, 7)))];
  if (seen.join() !== want.join()) fail(`${p.file}: 月のブロックが ${seen} (期待 ${want})`);
  if (e.circles.unused) fail(`${p.file}: どの日付にも重ならない丸が ${e.circles.unused} 個`);
  // ── 4. 丸の日 = 曜日の全日 − 収集しない日 ──
  const header = e.lines.find((l) => l.startsWith('可燃ごみの収集日（'));
  if (!header?.startsWith(`可燃ごみの収集日（${p.dayJa}曜日）収集日（●囲み）`)) fail(`${p.file}: 可燃ごみの見出しが「${p.dayJa}曜日」でない: ${header}`);
  const nc = /^収集しない日(.*)$/.exec(e.nocollect)?.[1] ?? fail(`${p.file}: 収集しない日の行が読めない: ${e.nocollect}`);
  const ncDates = [];
  for (const part of nc.split('、')) {
    const m = /^(\d+)月(\d+)日（([日月火水木金土])・[^）]+）$/.exec(part) ?? fail(`${p.file}: 収集しない日の項目が読めない: ${part}`);
    const iso = dates.find((d) => Number(d.slice(5, 7)) === Number(m[1]) && Number(d.slice(8)) === Number(m[2]));
    if ('日月火水木金土'[dowIdx(iso)] !== m[3]) fail(`${p.file}: 収集しない日 ${part} の曜日が暦と違う`);
    ncDates.push(iso);
  }
  const expected = dates.filter((d) => p.days.includes(dowOf(d)) && !ncDates.includes(d));
  const got = [...circled].sort();
  if (got.join() !== expected.join()) {
    fail(`${p.file}: 丸の日が「${p.dayJa}曜日 − 収集しない日」と違う。丸だけ: ${got.filter((d) => !expected.includes(d))} / 丸が無い: ${expected.filter((d) => !circled.has(d))}`);
  }
  burn[key] = { dates: circled, off: ncDates };
  console.log(`[2-4] ${p.file}: 12 か月の日付と曜日の列が暦と一致。丸 ${circled.size} 日 = ${p.dayJa}曜日 − 収集しない日 (${ncDates.join(' ')})`);
}

// ── 5. 土曜日の表 ──
function readSaturday(e, file) {
  if (e.saturday.length !== SAT_GROUPS.length) fail(`${file}: 土曜日の表の列が ${e.saturday.length}`);
  return e.saturday.map((col, i) => {
    const g = SAT_GROUPS[i];
    if (col.head !== `第${g.n}土曜日の地区`) fail(`${file}: 列 ${i + 1} の見出しが ${col.head}`);
    const lm = /^■+第(\d)土曜日$/.exec(col.legend) ?? fail(`${file}: 列 ${i + 1} の凡例が読めない: ${col.legend}`);
    const legendN = Number(lm[1]);
    const ds = col.cells.map((c) => {
      const iso = dates.find((d) => Number(d.slice(5, 7)) === c.month && Number(d.slice(8)) === c.day)
        ?? fail(`${file}: ${c.month}月${c.day}日 は収録期間に無い`);
      if (dowOf(iso) !== 'SA') fail(`${file}: ${iso} は土曜日でない`);
      const n = nthOf(iso);
      if (c.shaded ? n !== legendN : n !== g.n) fail(`${file}: ${iso} は第${n}土曜日 (塗り ${c.shaded}、列 第${g.n}、凡例 第${legendN})`);
      return iso;
    });
    const months = ds.map((d) => d.slice(0, 7));
    if (months.join() !== [...new Set(dates.map((d) => d.slice(0, 7)))].join()) fail(`${file}: 列 第${g.n} の日付が月に 1 つずつでない: ${ds}`);
    return { n: g.n, names: col.names.map((l) => l.replace(/\s+/g, '')).join('・'), dates: ds, shaded: col.cells.filter((c) => c.shaded).length };
  });
}
const sat = Object.fromEntries(Object.entries(PDFS).map(([k, p]) => [k, readSaturday(ex[k], p.file)]));
if (JSON.stringify(sat.moth) !== JSON.stringify(sat.tufr)) fail('2 本の PDF の土曜日の表が違う');
for (const s of sat.moth) {
  const g = SAT_GROUPS.find((x) => x.n === s.n);
  // 表の地区名は「・」区切り、行の折り返しは名前の切れ目
  if (s.names !== g.districts.join('・')) fail(`土曜日の表 第${s.n}: 地区名 "${s.names}" が書き起こし ${g.districts} と違う`);
  console.log(`[5] 第${s.n}土曜日の地区 (${g.districts.join('・')}): ${s.dates.length} 日、うち別の回 ${s.shaded} 日`);
}

// ── 6. 地区名 ──
const all = [];
for (const [k, p] of Object.entries(PDFS)) {
  // 枠は 2 列。月・木は「・」で、火・金は空白で区切ってあるので、区切りを除いた文字の並びで比べる
  const box = ex[k].districts.map((l) => l.replace(/[\s・]+/g, '')).join('');
  if (box !== p.districts.join('')) fail(`${p.file}: 右上の枠 "${box}" が書き起こし ${p.districts} と違う`);
  if (!ex[k].lines.includes(`${p.dayJa}曜日に収集する地区`)) fail(`${p.file}: 右上の枠の見出しが無い`);
  all.push(...p.districts);
}
const satAll = SAT_GROUPS.flatMap((g) => g.districts);
if (new Set(all).size !== all.length || all.length !== 18) fail(`可燃の枠の地区が 18 の重複なしでない: ${all}`);
if ([...all].sort().join() !== [...satAll].sort().join()) fail('可燃の枠と土曜日の表で地区の集合が違う');
console.log('[6] 18 地区が可燃の枠と土曜日の表に 1 回ずつ');

// ── 7. 訂正ページの添付 ──
if (JSON.stringify(exCorrection) !== JSON.stringify(ex.moth)) fail('訂正ページの添付 PDF の読み取りが月・木の PDF と違う');
console.log('[7] 訂正ページの添付 PDF は月・木の PDF と読み取りが全部同じ');

// ── 読み (ABR) ──
const abrCsv = execFileSync('unzip', ['-p', ABR_ZIP], { encoding: 'utf8', maxBuffer: 1 << 30 });
const abr = parseAbrCsv(abrCsv, LG_CODE);
if (!abr.length) fail('ABR に小矢部市の町字が無い');
const yomiOf = (name) => {
  const hit = [...new Set(abr.filter((t) => t.oaza === name && t.kana).map((t) => t.kana))];
  return hit.length === 1 ? hit[0] : undefined;
};

// ── コースを組み立てる ──
const courses = [];
for (const [k, p] of Object.entries(PDFS)) {
  for (const g of SAT_GROUPS) {
    const ds = p.districts.filter((d) => g.districts.includes(d));
    if (!ds.length) continue;
    courses.push({ key: k, pdf: p, n: g.n, districts: ds, satDates: sat[k].find((s) => s.n === g.n).dates });
  }
}

const NOTE_AREA = '地区はカレンダーの地区名のまま。どの町 (大字・町内会) がどの地区に入るかはカレンダーに書かれていない';
const docs = courses.map((c, i) => {
  // 日程 (日付 → 品目)
  const ev = new Map(dates.map((d) => [d, []]));
  for (const d of burn[c.key].dates) ev.get(d).push('burnable');
  for (const d of c.satDates) ev.get(d).push(...SAT_CATS);
  // 規則: 可燃は毎週の曜日、土曜日の品目は第n土曜日
  const rules = [{ category: 'burnable', pattern: 'weekly', days: c.pdf.days }];
  const satDays = ['SA'], occ = [c.n];
  for (const cat of SAT_CATS) rules.push({ category: cat, pattern: 'monthly_nth', days: satDays, occurrences: occ });
  // overrides: 規則の展開と日程が違う日
  const plain = expandRange(PERIOD, rules, [], []);
  const overrides = [];
  for (const d of dates) {
    const e = plain.get(d) || [], a = ev.get(d);
    if (e.length === a.length && e.every((x) => a.includes(x))) continue;
    if (!a.length) {
      const why = burn[c.key].off.includes(d) ? '収集しない日 (カレンダーの記載)' : `この月は第${nthOf(c.satDates.find((x) => x.slice(0, 7) === d.slice(0, 7)))}土曜日に収集`;
      overrides.push({ date: d, cancelled: true, note: why });
      continue;
    }
    if (dowOf(d) !== 'SA' || a.includes('burnable')) fail(`${c.key}-${c.n} ${d}: 想定していない例外 (${a})`);
    for (const cat of a) overrides.push({ date: d, category: cat, note: `この月は第${nthOf(d)}土曜日 (カレンダーの表で色を付けた日)` });
  }
  // ── 8. 再展開が日程と全日一致 ──
  const back = expandRange(PERIOD, rules, overrides, []);
  for (const d of dates) {
    const a = [...ev.get(d)].sort().join(), b = [...(back.get(d) || [])].sort().join();
    if (a !== b) fail(`${c.key}-${c.n} ${d}: 再展開 [${b}] が日程 [${a}] と違う`);
  }
  const areas = c.districts.map((name) => {
    const yomi = yomiOf(name);
    return { name, ...(yomi ? { yomi } : {}), note: NOTE_AREA };
  }).sort((a, b) => ((a.yomi ?? a.name) < (b.yomi ?? b.name) ? -1 : (a.yomi ?? a.name) > (b.yomi ?? b.name) ? 1 : 0));
  return courseDoc({
    city: 'oyabe',
    course: String(i + 1),
    courseNameJa: `${c.districts.join('・')} (可燃 ${c.pdf.dayJa}、不燃・資源・有害 第${c.n}土曜日の地区)`,
    areas,
    period: PERIOD,
    source: {
      edition_ja: `${EDITION_JA} (${c.pdf.dayJa}曜日収集地区)`,
      source_url: PAGE_URL,
      extracted_at: EXTRACTED_AT,
      extracted_by: MODEL,
      verified_by: `${MODEL} (PDF の丸と白抜きの数字の 2 通りで可燃の日を読み、見出しの曜日と「収集しない日」から組み立てた日と全日一致。`
        + '土曜日の表の日付は列の「第N土曜日」と塗りの凡例で全部確かめた。別のエージェントが画像から読んだ転記 (blind-transcript.json) と全日一致 (verify.mjs)。詳細は meta.yaml)',
    },
    rules,
    overrides,
  });
});
console.log(`[8] ${docs.length} コースとも規則 + overrides の再展開が PDF の日程と全日一致`);
console.log(`generated ${writeCourses(OUTDIR, PERIOD, docs)} courses`);
