// 砺波市: 生成した course YAML の照合。
//
// 日付を並べた年度のカレンダーは市から公開されていない。そこで次の 4 つで確かめる。
// それぞれ「生成と共有している入力・処理」と「見つけられない誤り」を書いておく。
//
//   0. 原本 (research/) の SHA-256 が転記したときの版と同じこと。
//   A. 原本からの全日照合
//      早分かり表は別のエージェントが sources.mjs を見ずに画像から読んだもの (blind-transcript.json)、
//      休止・変更表と冬期収集表は PDF の表を pdfplumber で読んだものを使い、
//      schedule.mjs を使わずに (曜日と月内 n 回目を直接数えて) 全日に展開して、生成 YAML の expandRange と
//      (日付, 品目) の組で突き合わせる。不明日 (unknown_periods) も突き合わせる。
//      あわせて sources.mjs の転記そのものも、別の読み取り・PDF の表とセルごとに比べる。
//      共有: コースの切り方 (sources.mjs の COURSES)・品目 → 語彙の対応・
//            「資源ごみの日にもプラ」「冬期の資源休止の日はプラも休止」などの読み方。
//      見つけられない: 2 人が同じ字を同じに読み違えた場合、読み方そのものの誤り、語彙の割り当ての誤り。
//   B. 令和8年度 廃棄物処理計画 (市の別の文書) の収集回数
//      燃えるごみ「２～３回／週」・プラスチックごみ「２回／月」・資源ごみ「１回／月」を、生成 YAML の回数と比べる。
//      曜日の取り違え (火⇔木) は回数が変わらないので見つけられない。
//   C. areas: 各 area の名前が、別の読み取りの町名欄か冬期収集表の自治会名に (表記の揺れを除いて) 載っていること。
//
// 使い方: node verify.mjs            照合のみ
//         node verify.mjs --mutate   照合に加えて、欄ごとの改竄が検出されることを確かめる
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as yamlParse } from 'yaml';
import { expandRange, periodDates } from '../../_lib/schedule.mjs';
import { ruleOfThreePct } from '../../_lib/verify.mjs';
import { findPython } from '../../_lib/python.mjs';
import {
  PERIOD, RESEARCH, FILES, HAYAWAKARI, HAYAWAKARI_FOOTNOTES, BURNABLE_OFF, RESOURCE_MOVES, PLASTIC_MOVES, WINTER, COURSES,
  RESOURCE_CATS,
} from './sources.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const DIR = join(HERE, `../../../municipalities/toyama/tonami/${PERIOD}`);
const RES = join(HERE, RESEARCH);

const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const JA = { 日: 'SU', 月: 'MO', 火: 'TU', 水: 'WE', 木: 'TH', 金: 'FR', 土: 'SA' };
const ymd = (iso) => iso.split('-').map(Number);
const dowOf = (iso) => { const [y, m, d] = ymd(iso); return DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]; };
const nthOf = (iso) => Math.floor((ymd(iso)[2] - 1) / 7) + 1;
// 表記の揺れ: 全角数字・全角括弧・全角スラッシュ・空白・改行
const norm = (s) => String(s ?? '')
  .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
  .replace(/（/g, '(').replace(/）/g, ')').replace(/／/g, '/').replace(/[\s　]/g, '');
// 早分かり表は栴檀野・栴檀山の 1 字目を「梅」で印刷している (sources.mjs)。別の読み取りはそのまま読んでいる
const normBlind = (s) => norm(s).replace(/^梅檀/, '栴檀');
const python = findPython(['pdfplumber']);
const run = (script, ...args) => execFileSync(python, ['-I', join(HERE, script), ...args], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
const tablesOf = (file) => JSON.parse(run('tables.py', join(RES, file)));
const textOf = (file) => run('page_text.py', join(RES, file), '0');

const problems = [];
const fail = (msg) => problems.push(msg);

// ── 0. 原本の版 ──
for (const [k, { file, sha256 }] of Object.entries(FILES)) {
  const got = createHash('sha256').update(readFileSync(join(RES, file))).digest('hex');
  if (got !== sha256) throw new Error(`research/${file} (${k}) が転記時の版と違う (sha256 ${got})。転記を見直してから sources.mjs の SHA を更新する`);
}
console.log(`0. 原本 ${Object.keys(FILES).length} 件の SHA-256 が転記時と一致`);

// ── A の入力 (1): 別の読み取り (早分かり表) ──
const blind = JSON.parse(readFileSync(join(HERE, 'blind-transcript.json'), 'utf8'));
const bRows = blind.rows.map((r) => ({
  district: normBlind(r.district).replace(/地区$/, ''), towns: r.towns.map(normBlind),
  burnable: norm(r.burnable), resource: norm(r.resource), plastic: norm(r.plastic),
}));
{
  // 転記 (sources.mjs) と別の読み取りをセルごとに比べる
  const mine = HAYAWAKARI.flatMap((r) => r.groups.map((g) => ({
    district: norm(r.district), towns: g.towns.map(norm),
    burnable: norm(g.burnable), resource: norm(r.resource), plastic: norm(r.plastic),
  })));
  if (mine.length !== bRows.length) fail(`A: 早分かり表の行数 転記 ${mine.length} / 別の読み取り ${bRows.length}`);
  let cells = 0;
  mine.forEach((m, i) => {
    const b = bRows[i] || {};
    for (const k of ['district', 'burnable', 'resource', 'plastic']) { cells++; if (m[k] !== b[k]) fail(`A: 早分かり表 ${i} 行 ${k} 転記「${m[k]}」/ 別「${b[k]}」`); }
    cells++;
    if (m.towns.join('|') !== (b.towns || []).join('|')) fail(`A: 早分かり表 ${i} 行 町名 転記「${m.towns.join('、')}」/ 別「${(b.towns || []).join('、')}」`);
  });
  const fnMine = [
    ...HAYAWAKARI.flatMap((r) => r.groups.map((g) => g.footnote).filter(Boolean)),
    HAYAWAKARI_FOOTNOTES[0] + HAYAWAKARI_FOOTNOTES[1], HAYAWAKARI_FOOTNOTES[2],
  ].map(norm);
  const fnBlind = blind.footnotes.map(norm);
  if (fnMine.join('|') !== fnBlind.join('|')) fail(`A: 早分かり表の脚注が別の読み取りと違う\n  転記 ${fnMine.join(' / ')}\n  別   ${fnBlind.join(' / ')}`);
  console.log(`A. 早分かり表: ${mine.length} 行 ${cells} セルと脚注 ${fnBlind.length} 件を別の読み取りと比べた`);
}

// ── A の入力 (2): PDF の表 ──
const parseJaDate = (s, era) => {
  const m = /^(\d{1,2})月(\d{1,2})日\(([日月火水木金土])\)$/.exec(norm(s));
  if (!m) throw new Error(`日付「${s}」が読めない`);
  const mo = Number(m[1]);
  const y = era === '令和9年' ? 2027 : era === '令和8年' ? 2026 : (mo >= 4 ? 2026 : 2027);
  const iso = `${y}-${String(mo).padStart(2, '0')}-${String(Number(m[2])).padStart(2, '0')}`;
  if (dowOf(iso) !== JA[m[3]]) throw new Error(`日付「${s}」の曜日が暦と合わない`);
  return iso;
};
const chTables = tablesOf(FILES.changes.file);
if (chTables.length !== 3) throw new Error(`休止・変更表: 表が ${chTables.length} 個 (3 個のはず)`);
// 燃えるごみの休止日
const pdfOff = new Set();
{
  const [head, body] = chTables[0];
  if (norm(head.join('|')) !== norm('ゴールデンウィーク|お盆|年末年始')) throw new Error(`休止・変更表: 燃えるごみの見出しが想定と違う ${head}`);
  for (const cell of body) for (const line of cell.split('\n')) pdfOff.add(parseJaDate(line));
  const mine = new Set(BURNABLE_OFF.flatMap((g) => g.dates.map((s) => parseJaDate(s))));
  if ([...pdfOff].sort().join() !== [...mine].sort().join()) fail(`A: 燃えるごみの休止日 PDF ${[...pdfOff]} / 転記 ${[...mine]}`);
}
// 資源・プラの変更
const pdfMoves = []; // { kind, district, from, to }
for (const [ti, kind] of [[1, 'resource'], [2, 'plastic']]) {
  let last = null;
  for (const row of chTables[ti].slice(1)) {
    let districts, era = null, from, to;
    if (row.length === 3) [districts, from, to] = row;
    else if (row.length === 4 && row[2] === null) [districts, from, , to] = row;
    else if (row.length === 4) [districts, era, from, to] = row;
    else throw new Error(`休止・変更表: 行が読めない ${JSON.stringify(row)}`);
    if (districts === null) districts = last;
    last = districts;
    const e = era ? norm(era) : null;
    if (e && !/^令和\d年$/.test(e)) throw new Error(`休止・変更表: 年「${era}」が読めない`);
    for (const d of norm(districts).split('・')) pdfMoves.push({ kind, district: d, from: parseJaDate(from, e), to: parseJaDate(to, e) });
  }
}
{
  const key = (m) => `${m.kind}/${m.district}/${m.from}/${m.to}`;
  const mine = [['resource', RESOURCE_MOVES], ['plastic', PLASTIC_MOVES]].flatMap(([kind, list]) =>
    list.flatMap((mv) => mv.districts.map((d) => key({ kind, district: d, from: parseJaDate(mv.from, mv.era), to: parseJaDate(mv.to, mv.era) }))));
  const pdf = pdfMoves.map(key);
  if (mine.sort().join() !== pdf.sort().join()) fail(`A: 変更表 PDF ${pdf.length} 件 / 転記 ${mine.length} 件が違う`);
  console.log(`A. 休止・変更表: 燃えるごみ休止 ${pdfOff.size} 日・変更 ${pdfMoves.length} 件 (地区×日付) を PDF の表から読み、転記と比べた`);
}
// 冬期収集表
const pdfWinter = [];
{
  const [t] = tablesOf(FILES.winter.file);
  const rows = t.slice(1);
  // 地区の列: 縦に結合したセルは pdfplumber では 2 行目以降が null になる。
  // 一方、線で区切ったまま地区名を中ほどの行に印刷した区画 (出町・東野尻・高波・南般若) は、名前の無い行が '' になる。
  // その区画は n 行のうち floor(n/2) 行目 (0 始まり) に名前があるので、名前の前の '' 行はすべてその地区、
  // 名前の後の '' 行は前の '' 行の数まで (足りなければ前の数 - 1 行まで) その地区とする。
  const rowDistrict = new Array(rows.length).fill(null);
  const labels = [];
  rows.forEach((r, i) => { if (r[0]) labels.push(i); });
  let next = 0; // まだ地区の決まらない最初の行
  labels.forEach((li, k) => {
    let lead = 0;
    for (let i = next; i < li; i++) {
      if (rows[i][0] === null) throw new Error(`冬期収集表: ${i + 1} 行目の地区の列が読めない`);
      rowDistrict[i] = norm(rows[li][0]); lead++;
    }
    rowDistrict[li] = norm(rows[li][0]);
    let i = li + 1;
    while (i < rows.length && rows[i][0] === null) rowDistrict[i++] = norm(rows[li][0]);
    const nextLabel = k + 1 < labels.length ? labels[k + 1] : rows.length;
    const blanks = nextLabel - i;
    const trail = Math.min(lead, blanks);
    if (trail < lead - 1 && k + 1 < labels.length) throw new Error(`冬期収集表: ${rows[li][0]} の区画の行が決められない`);
    for (let j = 0; j < trail; j++) rowDistrict[i + j] = norm(rows[li][0]);
    next = i + trail;
  });
  if (rowDistrict.some((d) => d === null)) throw new Error('冬期収集表: 地区の決まらない行がある');
  let pendingRemark = '';
  rows.forEach((row, i) => {
    const [, u1, u2, r, p, note] = row.map((c) => c ?? '');
    if (!u1 && !u2 && !r && !p) {
      // 備考だけの行: 東野尻の「(※)」(次の行の備考の頭) と、東野尻の備考の 2 行目 (前の行の備考の続き)
      const prev = pdfWinter[pdfWinter.length - 1];
      if (prev && prev.remark && prev.district === rowDistrict[i] && note) prev.remark += norm(note);
      else pendingRemark = norm(note);
      return;
    }
    // 自治会名が 2 つのセルにまたがるときは行ごとに左・右の順でつなぐ (東野尻は 2 行、北高木・東宮森は 1 行)
    const l1 = u1.split('\n'), l2 = u2.split('\n');
    if (u2 && l1.length !== l2.length) throw new Error(`冬期収集表: ${i + 1} 行目の自治会名のセルの行数が合わない`);
    const unit = u2 ? l1.map((x, j) => x + l2[j]).join('') : u1;
    pdfWinter.push({ district: rowDistrict[i], unit: norm(unit), resource: norm(r), plastic: norm(p), remark: pendingRemark + norm(note) });
    pendingRemark = '';
  });
  const mine = WINTER.map((w) => ({
    district: norm(w.district), unit: norm(w.unit), resource: norm(w.resource),
    plastic: w.plastic === null ? '' : norm(w.plastic), remark: norm(w.remark || ''),
  }));
  if (mine.length !== pdfWinter.length) fail(`A: 冬期収集表の行数 転記 ${mine.length} / PDF ${pdfWinter.length}`);
  let cells = 0;
  mine.forEach((m, i) => {
    for (const k of ['district', 'unit', 'resource', 'plastic', 'remark']) {
      cells++;
      if (m[k] !== (pdfWinter[i] || {})[k]) fail(`A: 冬期収集表 ${i} 行 ${k} 転記「${m[k]}」/ PDF「${(pdfWinter[i] || {})[k]}」`);
    }
  });
  console.log(`A. 冬期収集表: ${pdfWinter.length} 行 ${cells} セルを PDF の表から読み、転記と比べた`);
}

// ── A の期待値: 別の読み取り + PDF の表から、schedule.mjs を使わずに全日を組み立てる ──
const dates = periodDates(PERIOD);
const nth = (s) => {
  const m = /^第(\d)(?:・(\d))?([日月火水木金土])$/.exec(s);
  if (!m) throw new Error(`第n が読めない「${s}」`);
  return { day: JA[m[3]], occ: [m[1], m[2]].filter(Boolean).map(Number) };
};
const on = (iso, r) => dowOf(iso) === r.day && r.occ.includes(nthOf(iso));
const winterCell = (s, mo) => {
  if (s === '') return { kind: 'unknown' };
  const t = s.replace(/※$/, '');
  const m = /^\(1月\)(.+?)・?\(2月\)(.+)$/.exec(t);
  const v = (m ? (mo === 1 ? m[1] : m[2]) : t).replace(/※$/, '');
  if (v === '通常どおり実施') return { kind: 'normal' };
  if (v === '休止') return { kind: 'off' };
  if (/^\d+\/\d+\(.\)→\d+\/\d+\(.\)に変更$/.test(v)) return { kind: 'normal' }; // 日付は変更表で動かす
  const n = /^第(\d)([日月火水木金土])に実施$/.exec(v);
  if (n) return { kind: 'nth', r: { day: JA[n[2]], occ: [Number(n[1])] } };
  throw new Error(`冬期のセル「${s}」が読めない`);
};
const blindRowOf = (c) => {
  const hg = HAYAWAKARI.find((r) => r.district === c.district).groups.find((g) => g.key === c.group);
  const b = bRows.find((r) => r.district === norm(c.district) && r.towns.join('|') === hg.towns.map(norm).join('|'));
  if (!b) throw new Error(`course ${c.id}: 別の読み取りに対応する行が無い`);
  return b;
};
const winterRowOf = (c) => {
  const w = pdfWinter.find((x) => x.district === norm(c.district) && x.unit === norm(c.unit));
  if (c.winterMissing) {
    // 冬期収集表に行が無い常会 (鷹栖のその他の常会): PDF にも無いことを確かめ、空欄 (不明) として扱う
    if (w) throw new Error(`course ${c.id}: winterMissing なのに冬期収集表 (PDF) に ${c.unit} がある`);
    return { district: norm(c.district), unit: norm(c.unit), resource: '', plastic: '', remark: '' };
  }
  if (!w) throw new Error(`course ${c.id}: 冬期収集表 (PDF) に ${c.unit} が無い`);
  return w;
};
function expectedOf(c) {
  const b = blindRowOf(c), w = winterRowOf(c);
  const burn = b.burnable.split('・').map((x) => JA[x]);
  const res = nth(b.resource), pla = nth(b.plastic);
  const out = new Map(), unknown = new Set();
  for (const d of dates) {
    const [y, mo] = ymd(d);
    let r = on(d, res), p = !c.noPlastic && on(d, pla);
    for (const m of pdfMoves.filter((x) => x.district === norm(c.district))) {
      if (m.kind === 'resource') { if (m.from === d) r = false; if (m.to === d) r = true; }
      if (m.kind === 'plastic' && !c.noPlastic) { if (m.from === d) p = false; if (m.to === d) p = true; }
    }
    if (y === 2027 && mo <= 2) {
      const wr = winterCell(w.resource, mo);
      if (wr.kind === 'off') r = false;
      // 冬期の表に行が無い常会 (鷹栖のその他の常会) は、燃えるごみだけを載せ資源・プラの日を載せない (meta.yaml)
      if (wr.kind === 'unknown' && c.winterMissing) r = false;
      if (wr.kind === 'unknown' && !c.winterMissing && on(d, res)) unknown.add(d);
      if (!c.noPlastic) {
        let wp = winterCell(w.plastic, mo);
        if (c.winterPlastic) {
          // 東野尻の備考を直接読む: 「苗加東町・…-第１水・第３水に実施」「表之島・…-第１水に実施」
          const part = w.remark.replace(/^\(※\)/, '').split(/(?=表之島・道之上)/).find((x) => x.split('-')[0].split('・').includes(norm(c.areas[0])));
          if (!part) throw new Error(`course ${c.id}: 東野尻の備考に ${c.areas[0]} が無い`);
          wp = { kind: 'nth', r: { day: 'WE', occ: [...part.matchAll(/第(\d)水/g)].map((x) => Number(x[1])) } };
        }
        if (wp.kind === 'off') p = false;
        if (wp.kind === 'nth') p = on(d, wp.r);
        if (wp.kind === 'unknown' && c.winterMissing) p = false;
        if (wp.kind === 'unknown' && !c.winterMissing && on(d, pla)) unknown.add(d);
      }
    }
    const cats = [];
    if (burn.includes(dowOf(d)) && !pdfOff.has(d)) cats.push('burnable');
    if (r) cats.push(...RESOURCE_CATS, 'plastic');
    if (p) cats.push('plastic');
    if (cats.length && !unknown.has(d)) out.set(d, [...new Set(cats)].sort());
  }
  return { out, unknown };
}

// ── B の期待値: 処理計画の収集回数 ──
const keikaku = norm(textOf(FILES.keikaku.file));
const fm = /④収集回数(\d)～(\d)回\/週(\d)回\/月(\d)回\/月/.exec(keikaku);
if (!fm) throw new Error('処理計画: 「④収集回数」の行が読めない');
const freq = { burnMin: Number(fm[1]), burnMax: Number(fm[2]), plastic: Number(fm[3]), resource: Number(fm[4]) };
console.log(`B. 処理計画: 燃えるごみ ${freq.burnMin}～${freq.burnMax} 回/週・プラ ${freq.plastic} 回/月・資源 ${freq.resource} 回/月`);

// ── 照合 ──
const load = () => readdirSync(DIR).filter((f) => f.startsWith('course-'))
  .sort((a, b) => parseInt(a.slice(7)) - parseInt(b.slice(7)))
  .map((f) => yamlParse(readFileSync(join(DIR, f), 'utf8')));
const expected = new Map(COURSES.map((c) => [c.id, expectedOf(c)]));

function check(docs, { quiet = false } = {}) {
  const miss = { A: 0, B: 0, C: 0 };
  const say = (k, m) => { miss[k]++; if (!quiet && miss[k] <= 20) console.log(`  ${k}: ${m}`); };
  if (docs.length !== COURSES.length) say('A', `コース数 ${docs.length} / ${COURSES.length}`);
  const plasticMonthly = new Map();
  for (const doc of docs) {
    const m = doc.metadata, id = m.course;
    const c = COURSES.find((x) => x.id === id);
    if (!c) { say('A', `course ${id} が COURSES に無い`); continue; }
    const got = expandRange(m.period, doc.rules, doc.overrides || [], doc.unknown_periods || []);
    const exp = expected.get(id);
    for (const d of dates) {
      const a = (got.get(d) || []).slice().sort().join(), b = (exp.out.get(d) || []).join();
      if (a !== b) say('A', `course ${id} ${d}: 生成 [${a}] / 期待 [${b}]`);
    }
    const gotUnk = new Set((doc.unknown_periods || []).flatMap((u) => dates.filter((d) => String(u.from) <= d && d <= String(u.to))));
    if ([...gotUnk].sort().join() !== [...exp.unknown].sort().join()) say('A', `course ${id}: 不明日 生成 ${[...gotUnk]} / 期待 ${[...exp.unknown]}`);
    // B: 回数
    const byWeek = new Map(), byMonth = new Map();
    for (const [d, cats] of got) {
      const mo = d.slice(0, 7);
      const e = byMonth.get(mo) || { res: 0, pla: 0 };
      if (cats.includes('glass_bottle')) e.res++;
      if (cats.includes('plastic')) e.pla++;
      byMonth.set(mo, e);
      if (cats.includes('burnable')) {
        const [y, mm, dd] = ymd(d);
        const t = Date.UTC(y, mm - 1, dd);
        const mon = t - ((new Date(t).getUTCDay() + 6) % 7) * 86400000;
        byWeek.set(mon, (byWeek.get(mon) || 0) + 1);
      }
    }
    for (const [mon, n] of byWeek) {
      const days = Array.from({ length: 7 }, (_, i) => new Date(mon + i * 86400000).toISOString().slice(0, 10));
      // 期間の端・休止のある週・不明の日がある週は除く
      if (!days.every((d) => dates.includes(d)) || days.some((d) => pdfOff.has(d) || gotUnk.has(d))) continue;
      if (n < freq.burnMin || n > freq.burnMax) say('B', `course ${id}: 燃えるごみ ${days[0]} の週 ${n} 回`);
    }
    const satPlastic = /土$/.test(blindRowOf(c).plastic);
    for (const [mo, e] of byMonth) {
      if (mo === '2027-01' || mo === '2027-02') continue; // 冬期は冬期収集表で減る
      if (e.res !== freq.resource) say('B', `course ${id}: 資源ごみ ${mo} ${e.res} 回`);
      // プラは「資源ごみの日」+「プラの列の日」。プラの列が第1・3土 / 第2・4土の 4 地区は月 3 回、
      // プラの列の日が無い江波は月 1 回になる (処理計画の「２回／月」と違う。meta.yaml)
      const want = c.noPlastic ? freq.plastic - 1 : satPlastic ? freq.plastic + 1 : freq.plastic;
      if (e.pla !== want) say('B', `course ${id}: プラ ${mo} ${e.pla} 回 (期待 ${want})`);
      plasticMonthly.set(want, (plasticMonthly.get(want) || 0) + 1);
    }
    // C: areas
    const w = winterRowOf(c), b = blindRowOf(c);
    for (const a of m.areas) {
      const n = norm(a.name);
      const whole = n === `${norm(c.district)}地区` && (w.unit === '全地区' || b.towns[0] === '全地区');
      const others = n === `${norm(c.district)}地区(その他の常会)` && w.unit === 'その他の常会';
      const stripped = n.replace(new RegExp(`^${norm(c.district)}`), '').replace(/^\((.+)\)$/, '$1');
      const inTowns = b.towns.includes(n) && b.towns[0] !== '下記以外の地区' && b.towns[0] !== '全地区';
      const inUnit = w.unit.split('・').includes(stripped) || (stripped.length > 1 && w.unit.includes(stripped));
      if (!(whole || others || inTowns || inUnit)) say('C', `course ${id}: area「${a.name}」が表に無い`);
    }
  }
  // C: 出町・油田の町名欄の町はすべてどこかのコースの area にある
  const allAreas = new Set(docs.flatMap((d) => d.metadata.areas.map((a) => norm(a.name))));
  for (const r of bRows) {
    for (const t of r.towns) {
      if (t === '全地区' || t === '下記以外の地区') continue;
      if (!allAreas.has(t)) say('C', `町名欄の「${t}」がどのコースの area にも無い`);
    }
  }
  if (!quiet) console.log(`  プラの月の回数 (冬期を除く): ${[...plasticMonthly].sort().map(([k, v]) => `${k} 回が ${v} コース月`).join('・')}`);
  return miss;
}

const docs = load();
const m = check(docs);
let items = 0;
for (const d of docs) items += d.rules.length + (d.overrides || []).length;
if (problems.length) { for (const p of problems) console.log(`  ${p}`); throw new Error(`転記と原本の不一致 ${problems.length} 件`); }
if (m.A || m.B || m.C) throw new Error(`不一致 A ${m.A} / B ${m.B} / C ${m.C}`);
console.log(`OK: ${docs.length} コース × ${dates.length} 日で A・B・C とも不一致 0。` +
  `独立項目 ${items} (規則 + override) ゼロ不一致 → 片側性誤り 95% 信頼で <${ruleOfThreePct(items)}/項目`);

if (process.argv.includes('--mutate')) {
  const clone = () => JSON.parse(JSON.stringify(docs));
  const by = (ds, c) => ds.find((d) => d.metadata.course === c);
  const rule = (doc, cat, i = 0) => doc.rules.filter((x) => x.category === cat)[i];
  const dropOv = (doc, pred) => { doc.overrides = doc.overrides.filter((o) => !pred(o)); };
  const mutations = [
    ['出町 火金 (1) 燃えるごみの曜日 金→木', (ds) => { rule(by(ds, '1'), 'burnable').days[1] = 'TH'; }],
    ['出町 日火木 (2) 燃えるごみの日曜を消す', (ds) => { rule(by(ds, '2'), 'burnable').days.shift(); }],
    ['油田 中村 (28) 燃えるごみに水曜を足す', (ds) => { rule(by(ds, '28'), 'burnable').days.push('WE'); }],
    ['庄下 (9) 資源ごみの第n 4→3 (飲料用ビンだけ)', (ds) => { rule(by(ds, '9'), 'glass_bottle').occurrences = [3]; }],
    ['太田 (40) 資源ごみの曜日 水→木 (金属だけ)', (ds) => { rule(by(ds, '40'), 'metal').days = ['TH']; }],
    ['中野 (10) 有害ごみを消す', (ds) => { const d = by(ds, '10'); d.rules = d.rules.filter((x) => x.category !== 'hazardous'); }],
    ['般若 (41) プラの列の日 第4金→第3金', (ds) => { rule(by(ds, '41'), 'plastic').occurrences = [3]; }],
    ['東山見 (45) プラの列の日 第1・3土→第1土', (ds) => { rule(by(ds, '45'), 'plastic').occurrences = [1]; }],
    ['若林 (18) 資源ごみの日のプラを消す', (ds) => { const d = by(ds, '18'); d.rules.splice(d.rules.indexOf(rule(d, 'plastic', 1)), 1); }],
    ['青島 (46) 元日の休止 (燃えるごみ) を消す', (ds) => { dropOv(by(ds, '46'), (o) => o.date === '2027-01-01'); }],
    ['五鹿屋 (11) 5/6→5/7 の変更先を消す', (ds) => { dropOv(by(ds, '11'), (o) => o.date === '2026-05-07'); }],
    ['出町 火金 (1) 8/18 の変更先 (プラ) を 8/21 に', (ds) => { for (const o of by(ds, '1').overrides) if (o.date === '2026-08-18') o.date = '2026-08-21'; }],
    ['林 杉木第１ (20) 冬期 1 月の資源休止を消す', (ds) => { dropOv(by(ds, '20'), (o) => String(o.date).startsWith('2027-01')); }],
    ['東野尻 (13) 冬期 1 月の第3水のプラを消す', (ds) => { dropOv(by(ds, '13'), (o) => o.category === 'plastic' && String(o.date).startsWith('2027-01')); }],
    ['南般若 秋南・大窪 (35) 冬期 2 月の変更を消す', (ds) => { dropOv(by(ds, '35'), (o) => String(o.date).startsWith('2027-02')); }],
    ['ヴィレッジハウス (34) 不明日を外す', (ds) => { delete by(ds, '34').unknown_periods; }],
    ['鷹栖 その他の常会 (49) 冬期 1/13 の資源ごみを外す override を消す', (ds) => { dropOv(by(ds, '49'), (o) => o.date === '2027-01-13'); }],
    ['庄下 (9) 平日 (2026-06-02 火) に休止を足す', (ds) => { by(ds, '9').overrides.push({ date: '2026-06-02', cancelled: true }); }],
    ['area「深江」を出町 日水 (5) から 月木 (8) へ移す', (ds) => {
      const a = by(ds, '5').metadata.areas, i = a.findIndex((x) => x.name === '深江');
      by(ds, '8').metadata.areas.push(...a.splice(i, 1));
    }],
    ['area「大窪」を「大久保」に書き換える', (ds) => { by(ds, '35').metadata.areas.find((x) => x.name === '大窪').name = '大久保'; }],
  ];
  let missed = 0;
  console.log('\n改竄試験:');
  for (const [label, fn] of mutations) {
    const ds = clone();
    fn(ds);
    if (JSON.stringify(ds) === JSON.stringify(docs)) throw new Error(`改竄が空振り: ${label}`);
    const r = check(ds, { quiet: true });
    const hit = ['A', 'B', 'C'].filter((k) => r[k]).map((k) => `${k}:${r[k]}`);
    if (!hit.length) missed++;
    console.log(`  ${hit.length ? '検出' : '未検出'}  ${label}  ${hit.join(' ')}`);
  }
  if (missed) throw new Error(`改竄 ${missed} 件が検出されない`);
  console.log(`改竄 ${mutations.length} 通りすべて検出`);
}
