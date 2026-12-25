// 魚津市: 地区別カレンダー PDF 11 本 (テキスト層) + 住所と地区名の対照表 → course YAML。
//
// meta.yaml / taxonomy.yaml は生成しない (手書きが正典)。ここが書くのは course-*.yaml だけ。
//
// 使い方: node fetch.mjs && EXTRACTED_AT=YYYY-MM-DD node build.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { periodDates, categoriesOn, expandRange, nthOfMonth } from '../../_lib/schedule.mjs';
import { classifyRules } from '../../_lib/classify.mjs';
import { courseDoc, writeCourses } from '../../_lib/emit.mjs';
import { findPython } from '../../_lib/python.mjs';
import { kata2hira } from '../../_lib/abr.mjs';
import {
  CACHE, PERIOD, FISCAL_YEAR, EDITION_JA, TAISHO, CALENDARS, YAMATE, YAMATE_NOTE, OSUGANUMA,
  OMACHI_JUNE4, LABEL2CATS, MARKS, CAT_ORDER, pdfPath, ABR_VARIANT,
} from './sources.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUTDIR = join(HERE, '../../../municipalities/toyama/uozu');
const LG_CODE = '162043';
const MODEL = 'claude-opus-5-5';

const EXTRACTED_AT = process.env.EXTRACTED_AT;
if (!EXTRACTED_AT) throw new Error('EXTRACTED_AT を環境変数で渡す (Date.now は使わない)');

const pad = (n) => String(n).padStart(2, '0');
const dateOf = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const dowOf = (iso) => DOW[dateOf(iso).getDay()];

// ── 1. PDF の現物 (cache/ か research/) を SHA-256 で確かめる ──

const py = findPython(['pdfplumber']);
const runPy = (script, args) => JSON.parse(execFileSync(py, ['-I', join(HERE, script), ...args],
  { encoding: 'utf8', maxBuffer: 1 << 26 }));

// ── 2. カレンダーを読む ──
const dates = periodDates(PERIOD);
const extracted = runPy('extract.py', CALENDARS.map(pdfPath));
const KNOWN_ASTERISK = new Set([
  '※ごみステーションと', '※利用者による管理となって', '※祝日は収集しません',
  '※GW（5/3～5）、年末年始（12/31～1/3）は収集しません。', '※例外の場合もありますので、詳しくはカレンダーをご覧下さい。',
  YAMATE_NOTE, OSUGANUMA.burnable, OSUGANUMA.vinyl, OMACHI_JUNE4[0],
]);

const events = new Map(); // file -> Map(iso -> {cats:Set, marks:[]})
for (const [i, cal] of CALENDARS.entries()) {
  const ex = extracted[i];
  if (ex.file !== cal.file) throw new Error(`抽出の順序が違う: ${ex.file} / ${cal.file}`);
  // 地区名: 078314 は表題、ほかはページ上部の大きな地区名 (2 語に分かれる)
  const page = [ex.title, ...ex.outside].join('');
  for (const part of cal.district.replace('（山手4地区）', '').split('・')) {
    if (!page.includes(part)) throw new Error(`${cal.file}: ページに地区名 ${part} が無い`);
  }
  // 日程に効く欄外の注記が想定どおりか (※ で始まる文を全部見る)
  const texts = [...ex.outside, ...ex.others.map((o) => o.text)];
  for (const t of texts) if (t.startsWith('※') && !KNOWN_ASTERISK.has(t)) throw new Error(`${cal.file}: 想定外の注記 ${t}`);
  const must = { '078278.pdf': [YAMATE_NOTE], '078281.pdf': [OSUGANUMA.burnable, OSUGANUMA.vinyl], '078276.pdf': OMACHI_JUNE4 }[cal.file] ?? [];
  for (const t of must) if (!texts.includes(t)) throw new Error(`${cal.file}: 注記 ${t} が無い`);
  for (const [f, ts] of [['078278.pdf', [YAMATE_NOTE]], ['078281.pdf', [OSUGANUMA.burnable]], ['078276.pdf', [OMACHI_JUNE4[0]]]]) {
    if (f !== cal.file) for (const t of ts) if (texts.includes(t)) throw new Error(`${cal.file}: ${f} の注記 ${t} がある`);
  }

  if (ex.cells.length !== dates.length) throw new Error(`${cal.file}: セル ${ex.cells.length} (期間は ${dates.length} 日)`);
  const m = new Map();
  for (const c of ex.cells) {
    const iso = `${c.month >= 4 ? FISCAL_YEAR : FISCAL_YEAR + 1}-${pad(c.month)}-${pad(c.day)}`;
    if (!dates.includes(iso)) throw new Error(`${cal.file}: 期間外か実在しない日付 ${iso}`);
    if (m.has(iso)) throw new Error(`${cal.file}: ${iso} が 2 回`);
    if (DOW[(c.col) % 7] !== dowOf(iso)) throw new Error(`${cal.file}: ${iso} の列 ${c.col} が暦の曜日 ${dowOf(iso)} と違う`);
    const cats = new Set(), marks = [];
    for (const l of c.labels) {
      if (LABEL2CATS[l]) LABEL2CATS[l].forEach((x) => cats.add(x));
      else if (MARKS[l]) marks.push(l);
      else throw new Error(`${cal.file} ${iso}: 未対応の表示 ${l}`);
    }
    const stop = marks.filter((x) => x !== '注意①');
    if (stop.length && cats.size) throw new Error(`${cal.file} ${iso}: ${stop.join()} と品目が同じ日にある`);
    if (marks.includes('注意①') && !cats.size) throw new Error(`${cal.file} ${iso}: 注意① に品目が無い`);
    m.set(iso, { cats, marks });
  }
  events.set(cal.file, m);
}

// ── 3. 大菅沼 (片貝地区の一部) ──
// 凡例の注記「※大菅沼は週1回水曜日」(もやせるごみ)・「※大菅沼は毎月第3金曜日のみ」(ビニ・プラ)。
// 片貝地区のカレンダーの日付から、もやせるごみは水曜日だけ、ビニ・プラは第3金曜日だけを残す。ほかの品目は片貝地区と同じ。
const KATAKAI = '078281.pdf';
const katakai = events.get(KATAKAI);
const osuganuma = new Map();
{
  const burnDow = new Set([...katakai].filter(([, e]) => e.cats.has('burnable')).map(([d]) => dowOf(d)));
  if ([...burnDow].sort().join() !== 'SA,WE') throw new Error(`片貝: もやせるごみの曜日 ${[...burnDow]} (水・土 を想定)`);
  const thirdFri = dates.filter((d) => dowOf(d) === 'FR' && nthOfMonth(dateOf(d)) === 3);
  for (const d of thirdFri) {
    if (!katakai.get(d).cats.has('non_burnable')) throw new Error(`片貝: 第3金曜 ${d} にビニ・プラが無い。大菅沼の日を決められない`);
    if (katakai.get(d).marks.length) throw new Error(`片貝: 第3金曜 ${d} に印 ${katakai.get(d).marks}`);
  }
  for (const [d, e] of katakai) {
    const cats = new Set(e.cats);
    if (dowOf(d) !== 'WE') cats.delete('burnable');
    if (!thirdFri.includes(d)) cats.delete('non_burnable');
    // 片貝地区の印 (収集しません・注意①) は、その日の品目が残るときだけ引き継ぐ
    const marks = cats.size || dowOf(d) === 'WE' ? e.marks : [];
    osuganuma.set(d, { cats, marks: e.cats.size && !cats.size ? [] : marks });
  }
}

// ── 4. 住所と地区名の対照表 → areas ──
const taisho = runPy('taishohyo.py', [pdfPath(TAISHO)]);
if (taisho.length !== 134) throw new Error(`対照表の行が ${taisho.length} (134 を想定)`);
const kanaOf = new Map(); // ABR の大字・町のカナ (字体の違う町字を結ぶときの確認用)
const abr = (() => {
  const lines = readFileSync(join(CACHE, 'mt_town_fullset_pref16.csv'), 'utf8').trim().split('\n');
  const h = lines[0].split(',');
  const col = (n) => { const i = h.indexOf(n); if (i < 0) throw new Error(`ABR に列 ${n} が無い`); return i; };
  const ix = Object.fromEntries(['lg_code', 'machiaza_id', 'oaza_cho', 'oaza_cho_kana', 'chome', 'koaza', 'status_flg'].map((n) => [n, col(n)]));
  const byName = new Map();
  for (const line of lines.slice(1)) {
    const c = line.split(',');
    if (c[ix.lg_code] !== LG_CODE || c[ix.status_flg] === '0') continue;
    const name = c[ix.oaza_cho] + c[ix.chome] + c[ix.koaza];
    // 同じ町字 ID の行が 2 回あることがある (並木町)
    if (!byName.has(name)) byName.set(name, new Set());
    byName.get(name).add(c[ix.machiaza_id]);
    if (!c[ix.chome] && !c[ix.koaza]) kanaOf.set(name, c[ix.oaza_cho_kana]);
  }
  return byName;
})();
if (abr.size === 0) throw new Error('ABR に魚津市の町字が無い');
const abrHits = new Set();
function areaOf(row) {
  // 対照表の読みを使う (市の資料の読み。ABR のカナとは違うものがある: meta.yaml)
  const m = /^(.+)（(.+)）$/.exec(row.name);
  const area = m ? { name: m[1], yomi: row.yomi, note: m[2] } : { name: row.name, yomi: row.yomi };
  // 字体の違う町字 (稗畑 → 稗畠) は ABR のカナが対照表の読みと同じときだけ結ぶ
  const abrName = ABR_VARIANT[row.name] ?? row.name;
  if (abrName !== row.name) {
    const kana = kanaOf.get(abrName);
    if (!kana || kata2hira(kana) !== row.yomi) throw new Error(`ABR: ${row.name} → ${abrName} の読みが合わない (${kana} / ${row.yomi})`);
    area.note = `町字の表記は${abrName}`;
  }
  const ids = [...(abr.get(abrName) ?? [])];
  if (ids.length > 1) throw new Error(`ABR: ${abrName} が ${ids.length} 件`);
  // 括弧書きの行 (三ケ（片貝）・三ケ（住吉）・舛方（升方）など) は町字の一部かもしれないので町字 ID を付けない
  if (ids.length === 1 && !m) { area.machiaza_id = `${LG_CODE}-${ids[0]}`; abrHits.add(abrName); }
  return area;
}
const byYomi = (a, b) => (a.yomi < b.yomi ? -1 : a.yomi > b.yomi ? 1 : 0);
const used = new Set();
function areasFor(pred) {
  const rows = taisho.filter((r, i) => pred(r) && !used.has(i) && used.add(i));
  return rows.map(areaOf).sort(byYomi);
}

// ── 5. コース ──
const COURSES = [];
for (const cal of CALENDARS) {
  if (cal.file === '078314.pdf') {
    COURSES.push({ name: cal.district, cal, ev: events.get(cal.file), areas: () => areasFor((r) => r.ku === '松倉' && YAMATE.includes(r.name)) });
  } else if (cal.file === KATAKAI) {
    COURSES.push({ name: cal.district, cal, ev: events.get(cal.file), areas: () => areasFor((r) => r.ku === '片貝' && r.name !== OSUGANUMA.name) });
    COURSES.push({ name: `${cal.district}（${OSUGANUMA.name}）`, cal, ev: osuganuma, derived: true, areas: () => areasFor((r) => r.ku === '片貝' && r.name === OSUGANUMA.name) });
  } else {
    COURSES.push({ name: cal.district, cal, ev: events.get(cal.file), areas: () => areasFor((r) => cal.ku.includes(r.ku) && !(r.ku === '松倉' && YAMATE.includes(r.name))) });
  }
}

function noteOf(e) {
  if (e.marks.includes('注意①')) return `振替日 (カレンダーの注意①「${MARKS['注意①'].replace(/^振替日 \((.+)\)$/, '$1')}」)`;
  if (e.marks.length) return `カレンダーに「${e.marks.join('・')}」`;
  return 'カレンダーの日付どおり';
}

// ビニ・プラは「第2 (金物・粗大の日) を除く毎週」で、第5 もある (第1・3・4・5)。classifyRules の多数決は
// 第5 を落とすので (5 週目のある月が少ない)、曜日ごとに「その第n の半分より多い日にある」で第n を選び直し、
// 規則との食い違い (= override の数) が少ないほうを採る (日付の列挙よりは第n の規則 + override)。どちらでも全日の再展開はカレンダーと一致させる
function refitNth(rules, evObj) {
  const out = [];
  for (const cat of CAT_ORDER) {
    const rs = rules.filter((r) => r.category === cat);
    if (!rs.length) continue;
    if (rs.some((r) => r.pattern === 'weekly')) { out.push(...rs); continue; }
    const has = new Set(dates.filter((d) => evObj[d].includes(cat)));
    const byDow = new Map();
    for (const d of has) byDow.set(dowOf(d), (byDow.get(dowOf(d)) ?? 0) + 1);
    const fit = [];
    for (const [w, n] of byDow) {
      if (n < 6) continue;
      const occ = [1, 2, 3, 4, 5].filter((k) => {
        const all = dates.filter((d) => dowOf(d) === w && nthOfMonth(dateOf(d)) === k);
        return all.length && all.filter((d) => has.has(d)).length * 2 > all.length;
      });
      if (occ.length) fit.push({ category: cat, pattern: 'monthly_nth', days: [w], occurrences: occ });
    }
    const dev = (cand) => dates.filter((d) => categoriesOn(dateOf(d), cand, []).includes(cat) !== has.has(d)).length;
    // monthly_specific は食い違い 0 なので、第n の規則で表して食い違いが祝日の振替程度 (12 日以下) なら第n を採る
    const specific = rs.every((r) => r.pattern === 'monthly_specific');
    out.push(...(fit.length && (specific ? dev(fit) <= 12 : dev(fit) < dev(rs)) ? fit : rs));
  }
  return out;
}

const OSUGANUMA_AREA_NOTE =
  '大菅沼だけのカレンダーは無く、片貝地区のカレンダーから、凡例の注記 (もやせるごみは水曜日だけ・ビニ・プラは第3金曜日だけ) に合わせて作った日程です。市の資料で確かめてください';
// 大菅沼のコースのファイルの先頭に置くコメント (yaml の stringify はコメントを書かないので、書き出した後に足す)
const OSUGANUMA_HEADER = [
  '# 片貝地区（大菅沼）: 大菅沼だけの日程は市の資料に無い。',
  `# 片貝地区のカレンダー (078281.pdf) の日付から、凡例の注記「${OSUGANUMA.burnable}」「${OSUGANUMA.vinyl}」に合わせて`,
  '# もやせるごみを水曜日だけ、ビニ・プラを第3金曜日だけ残した推測。ほかの品目・振替・休みは片貝地区と同じ。',
  '# 生成は tools/pdf-extractor/uozu/build.mjs。読み方は meta.yaml',
].join('\n') + '\n';

const VERIFIED_BY =
  `${MODEL} (地区別カレンダー PDF のテキスト層から日付のセルと品目名の位置を組み立て、規則 + 例外の再展開が全日一致することを build で確認。` +
  'セルの塗り色 (文字とは別の描画命令) と品目名を 10 地区の全セルで照合して不一致 0。' +
  '経田地区と山手4地区は、別のエージェントが画像だけを見て転記した表と全日照合して日程の不一致 0。詳細は meta.yaml)';

const docs = [];
let totalAreas = 0;
COURSES.forEach((c, i) => {
  const course = String(i + 1);
  // 規則は、振替日 (注意①) の品目を除いて決める。振替日は override で足す
  const evObj = Object.fromEntries(dates.map((d) => [d, c.ev.get(d).marks.includes('注意①') ? [] : [...c.ev.get(d).cats]]));
  const { rules: classified } = classifyRules({ dates, events: evObj, catOrder: CAT_ORDER, foldMonthlyNth: true });
  const rules = refitNth(classified, evObj);
  rules.sort((a, b) => CAT_ORDER.indexOf(a.category) - CAT_ORDER.indexOf(b.category));
  const overrides = [];
  for (const d of dates) {
    const actual = [...c.ev.get(d).cats].sort();
    const predicted = categoriesOn(dateOf(d), rules, []).slice().sort();
    if (actual.join() === predicted.join()) continue;
    const e = c.ev.get(d);
    if (!actual.length) { overrides.push({ date: d, cancelled: true, note: noteOf(e) }); continue; }
    // 非 cancelled の override は「weekly + override の品目」になる。weekly が実際に無い日は表せない
    const weekly = new Set(rules.filter((r) => r.pattern === 'weekly' && r.days.includes(dowOf(d))).map((r) => r.category));
    for (const w of weekly) if (!actual.includes(w)) throw new Error(`${c.name} ${d}: 週の規則の ${w} が無い日に別の品目がある。表し方を決めていない`);
    const add = actual.filter((x) => !weekly.has(x));
    if (add.length) for (const x of add) overrides.push({ date: d, category: x, note: noteOf(e) });
    else overrides.push({ date: d, note: noteOf(e) });
  }
  // 大町・村木地区の 6/4 は欄外の町内会だけ休止。町内会は住所と対応しないので、可燃は残して注記を付ける
  if (c.cal.file === '078276.pdf' && !c.derived) {
    const d = '2026-06-04';
    if (!c.ev.get(d).cats.has('burnable') || overrides.some((o) => o.date === d)) throw new Error(`大町・村木 ${d}: 可燃の日でないか、ほかの例外がある`);
    overrides.push({ date: d, note: `カレンダーの欄外「${OMACHI_JUNE4.join('')}」。この町内会は 6/4 の収集が休み` });
    overrides.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  }
  // 自己検証: rules + overrides の再展開がカレンダーの全日と一致する
  const re = expandRange(PERIOD, rules, overrides);
  for (const d of dates) {
    const exp = [...c.ev.get(d).cats].sort().join(',');
    const got = [...(re.get(d) || [])].sort().join(',');
    if (exp !== got) throw new Error(`${c.name} 自己照合NG ${d}: got[${got}] exp[${exp}]`);
  }
  const areas = c.areas();
  if (!areas.length) throw new Error(`${c.name}: area が無い`);
  if (c.derived) {
    // 大菅沼だけのカレンダーは無い。片貝地区の日程から注記の分を除いて作った推測であることを、
    // 公開カレンダーに出る area の note と、規則の note に書く
    for (const a of areas) a.note = OSUGANUMA_AREA_NOTE;
    for (const r of rules) {
      if (r.category === 'burnable') r.note = `片貝地区の凡例の注記「${OSUGANUMA.burnable}」による (片貝地区は水・土)`;
      if (r.category === 'non_burnable') r.note = `片貝地区の凡例の注記「${OSUGANUMA.vinyl}」による (片貝地区は第1・3・4・5金曜日)`;
    }
  }
  // 例外の note は公開カレンダーに出ないので、6/4 に休みの町内会があることを、公開ページに出る area の note にも書く
  if (c.cal.file === '078276.pdf' && !c.derived) {
    for (const a of areas) {
      a.note = `カレンダーの欄外「${OMACHI_JUNE4.join('')}」の町内会は、2026年6月4日の収集が休み (日ごとのカレンダーには収集日として出ます)`;
    }
  }
  totalAreas += areas.length;
  docs.push(courseDoc({
    city: 'uozu',
    course,
    courseNameJa: c.name,
    areas,
    period: PERIOD,
    source: {
      edition_ja: EDITION_JA,
      source_url: c.cal.url,
      extracted_at: EXTRACTED_AT,
      extracted_by: MODEL,
      verified_by: c.derived
        ? `${MODEL} (片貝地区のカレンダーの日付から、凡例の注記「${OSUGANUMA.burnable}」「${OSUGANUMA.vinyl}」に合わせてもやせるごみを水曜日、ビニ・プラを第3金曜日だけ残した。注記の読み方は meta.yaml)`
        : VERIFIED_BY,
    },
    rules,
    overrides,
  }));
  const summary = rules.map((r) => `${r.category}:${r.pattern === 'weekly' ? r.days.join('') : r.pattern === 'monthly_nth' ? `${r.days.join('')}#${r.occurrences.join('')}` : `${r.dates.length}d`}`).join(' ');
  console.log(`${course} ${c.name}: areas ${areas.length} / overrides ${overrides.length} / ${summary}`);
});

if (used.size !== taisho.length) {
  throw new Error(`対照表の行がどのコースにも入っていない: ${taisho.filter((_, i) => !used.has(i)).map((r) => r.name).join(' ')}`);
}
const missing = [...abr.keys()].filter((n) => !abrHits.has(n));
console.log(`ABR: 町字 ${abr.size} 件のうち ${abrHits.size} 件が対照表の住所と一致。一致しない ${missing.length} 件: ${missing.join(' ')}`);
const written = writeCourses(OUTDIR, PERIOD, docs);
{
  const n = COURSES.findIndex((c) => c.derived) + 1;
  const p = join(OUTDIR, PERIOD, `course-${n}.yaml`);
  writeFileSync(p, OSUGANUMA_HEADER + readFileSync(p, 'utf8'));
}
console.log(`generated ${written} courses / ${totalAreas} areas`);
