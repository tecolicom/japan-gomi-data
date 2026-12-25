// 高岡市: 年間表 PDF 2 本の数字の読み取り (extract.py) + 町名別のごみ出しカレンダー (HTML) → course YAML。
//
// meta.yaml / taxonomy.yaml は生成しない (手書きが正典)。ここが書くのは course-*.yaml だけ。
// 使い方: EXTRACTED_AT=YYYY-MM-DD node build.mjs   (先に node fetch.mjs か node fetch.mjs --from-research)
//
// コース = 燃やせるごみの曜日 (月・木 / 火・金) × 燃やせないごみの欄 (10) のうち、町名が 1 つでもある組 (15)。
// 日付は PDF の表から読む。規則は classifyRules で日付から決め、HTML に書いてある曜日と同じかを確かめる。
// 規則にあって表に無い日は、表で「−」になっている回 (cancelled の override)。それ以外の食い違いは throw する。
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expandRange, periodDates, categoriesOn } from '../../_lib/schedule.mjs';
import { courseDoc, writeCourses } from '../../_lib/emit.mjs';
import { classifyRules } from '../../_lib/classify.mjs';
import { kata2hira } from '../../_lib/abr.mjs';
import { findPython } from '../../_lib/python.mjs';
import { HERE, CACHE, PERIOD, EDITION_JA, PDF, TOWN_PAGES, BURN, NB_COLUMNS, MONTHS, PDF_CORRECTIONS, PDF_ONLY_TOWNS, nbColumnOf } from './sources.mjs';
import { readTowns } from './towns.mjs';

const EXTRACTED_AT = process.env.EXTRACTED_AT;
if (!EXTRACTED_AT) throw new Error('EXTRACTED_AT を環境変数で渡す (Date.now は使わない)');

const OUTDIR = join(HERE, '..', '..', '..', 'municipalities', 'toyama', 'takaoka');
const CAT_ORDER = ['burnable', 'non_burnable'];
const SKIP_NOTE = '表で「−」(この回は収集しない)';
const pad = (n) => String(n).padStart(2, '0');

const VERIFIED_BY =
  'claude-opus-5-5(高岡市「ごみの収集カレンダー」2026年4月〜2027年3月の PDF 2 本 (燃やせるごみ月・木 / 火・金)。' +
  '数字がアウトライン図形のため、字の形を目で数字を付けた見本と比べて読む。' +
  '日付から決めた規則が町名別のごみ出しカレンダー (HTML) の曜日と一致することを全コースで確かめ、' +
  'expandRange 再展開で全365日を自己照合。PDF を目で読んだマスと照合)';

// --- 一次ソースが sources.mjs に書いた版か ---------------------------------
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
for (const f of [...Object.values(PDF), ...Object.entries(TOWN_PAGES).map(([id, p]) => ({ file: `${id}.html`, sha256: p.sha256 }))]) {
  const h = sha(join(CACHE, f.file));
  if (h !== f.sha256) {
    throw new Error(`cache/${f.file} の SHA-256 が sources.mjs と違う (${h.slice(0, 16)})。` +
      '市が差し替えたなら research/ を取り直し、sources.mjs の値と読み取りを確かめてから直す');
  }
}

// --- PDF の表 -----------------------------------------------------------------
function isoOf(row, day) {
  const { year, month } = MONTHS[row];
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (!(day >= 1 && day <= last)) throw new Error(`${year}年${month}月に ${day} 日は無い`);
  return `${year}-${pad(month)}-${pad(day)}`;
}
function toDates(row, toks, where) {
  const out = [];
  let dashes = 0;
  for (const t of toks) {
    if (t === '-') { dashes++; continue; }
    if (!/^\d{1,2}$/.test(t)) throw new Error(`${where}: 日でない字 "${t}"`);
    out.push(isoOf(row, Number(t)));
  }
  for (let i = 1; i < out.length; i++) if (out[i] <= out[i - 1]) throw new Error(`${where}: 日が昇順でない (${toks.join(' ')})`);
  return { dates: out, dashes };
}

const py = findPython(['pdfplumber', 'PIL', 'numpy']);
const tables = {};
for (const [kind, p] of Object.entries(PDF)) {
  tables[kind] = JSON.parse(execFileSync(py, [join(HERE, 'extract.py'), join(CACHE, p.file)],
    { encoding: 'utf8', maxBuffer: 1 << 24 }));
}
// 燃やせないごみの表は 2 本で同じはず
if (JSON.stringify(tables.MOTH.non_burnable) !== JSON.stringify(tables.TUFR.non_burnable)) {
  throw new Error('燃やせないごみの表が 2 本の PDF で違う');
}
// burn[kind] = { dates: [...], dashes: [12 個] } / nb[col] = 同じ形
const burn = {};
for (const kind of Object.keys(PDF)) {
  const rows = tables[kind].burnable.map((toks, r) => toDates(r, toks, `${PDF[kind].file} 燃やせるごみ ${MONTHS[r].month}月`));
  burn[kind] = { dates: rows.flatMap((x) => x.dates), dashes: rows.map((x) => x.dashes) };
}
const nb = NB_COLUMNS.map((c, k) => {
  const rows = tables.MOTH.non_burnable.map((cells, r) => toDates(r, cells[k], `燃やせないごみ ${c.html} ${MONTHS[r].month}月`));
  return { dates: rows.flatMap((x) => x.dates), dashes: rows.map((x) => x.dashes) };
});

// --- 町名 → コース ------------------------------------------------------------
const towns = readTowns();
// PDF に合わせる町 (sources.mjs)。HTML の行を直すのではなく、コースの割り当てだけを PDF の地区で決める
for (const c of PDF_CORRECTIONS) {
  const hit = towns.filter((t) => t.name === c.name);
  if (hit.length !== 1 || hit[0].district !== c.htmlDistrict) throw new Error(`${c.name}: HTML の行が想定 (${c.htmlDistrict} 1 行) と違う`);
  Object.assign(hit[0], { district: c.district, nb: nbColumnOf(c.district), note: c.note });
}
for (const p of PDF_ONLY_TOWNS) {
  if (towns.some((t) => t.name === p.name)) throw new Error(`${p.name}: HTML にもある (PDF_ONLY_TOWNS から外す)`);
  towns.push({ page: 'pdf', name: p.name, kana: '', district: p.district, burn: p.burn, nb: nbColumnOf(p.district), note: p.note });
}
const abr = JSON.parse(readFileSync(join(CACHE, 'abr-town.json'), 'utf8')).towns;

// 読み: ① ABR (町名そのまま / 括弧の注記を除いた町名 / 「N丁目」は丁目まで) ② 市のフリガナ。
// 市のフリガナは小書きの仮名を大きく書く (ジヨウヅカ = じょうづか) ので、ヤ・ユ・ヨ・ツを含むものは
// 拗音・促音か区別できず使わない。どちらも無ければ付けない (推測しない)。
function reading(t) {
  const base = t.name.replace(/[（(][^）)]*[）)]$/, '');
  const ch = base.match(/^(.+?)(\d+)丁目$/);
  const hits = ch
    ? abr.filter((a) => a.oaza === ch[1] && a.chome_number === Number(ch[2]))
    : abr.filter((a) => a.oaza === base && a.chome_number == null);
  if (hits.length > 1) throw new Error(`ABR に ${base} が ${hits.length} 件`);
  if (hits.length === 1) {
    const out = { machiaza_id: `${hits[0].lg}-${hits[0].id}`, from: 'abr' };
    if (hits[0].kana) out.yomi = ch ? hits[0].kana + ch[2] : hits[0].kana;
    return out;
  }
  if (/^[ァ-ヶー0-9]+$/.test(t.kana) && !/[ヤユヨツ]/.test(t.kana)) return { yomi: kata2hira(t.kana), from: 'kana' };
  return { from: 'none' };
}

// 同じ町名が 2 つ以上のコースに出るもの。
//  地区が違う (大手町 = 定塚・平米 など) → 「町名（地区名地区）」にする
//  地区が同じ (三番町 = 平米 の月・木と火・金 など) → 市の資料で違うのは燃やせるごみの曜日だけなので「町名（月・木）」にし、note も付ける
const keyOf = (t) => `${t.burn}:${t.nb}`;
const byName = new Map();
for (const t of towns) {
  if (!byName.has(t.name)) byName.set(t.name, []);
  byName.get(t.name).push(t);
}
const SPLIT_NOTE = '同じ町内で燃やせるごみの収集日が異なる。ごみを出す日と場所は町内で確認';
const diag = { dupRows: 0, renamed: [], split: [], yomi: { abr: 0, kana: 0, none: 0 } };
const courses = new Map();
for (const [name, ts] of byName) {
  const seen = new Set();
  const uniq = ts.filter((t) => {
    const k = `${keyOf(t)}:${t.district}`;
    if (seen.has(k)) { diag.dupRows++; return false; }
    seen.add(k); return true;
  });
  const keys = new Set(uniq.map(keyOf));
  const districts = new Set(uniq.map((t) => t.district));
  if (uniq.length > 1 && keys.size === 1) throw new Error(`${name}: 同じコースに地区違いで 2 行 (${[...districts].join('/')})`);
  for (const t of uniq) {
    const r = reading(t);
    const area = { name };
    if (keys.size > 1 && districts.size > 1) {
      if (districts.size !== uniq.length) throw new Error(`${name}: 地区の違いだけでは分けきれない`);
      area.name = `${name}（${t.district}地区）`;
      diag.renamed.push(area.name);
    }
    if (r.yomi) area.yomi = r.yomi;
    if (r.machiaza_id) area.machiaza_id = r.machiaza_id;
    if (keys.size > 1 && districts.size === 1) {
      if (new Set(uniq.map((x) => x.burn)).size !== uniq.length) throw new Error(`${name}: 燃やせるごみの曜日だけでは分けきれない`);
      area.name = `${name}（${BURN[t.burn].label}）`;
      area.note = SPLIT_NOTE;
      diag.split.push(area.name);
    }
    if (t.note) area.note = area.note ? `${area.note}。${t.note}` : t.note;
    diag.yomi[r.from]++;
    const k = keyOf(t);
    if (!courses.has(k)) courses.set(k, { burn: t.burn, nb: t.nb, areas: [], districts: new Map() });
    const c = courses.get(k);
    c.areas.push(area);
    // HTML の地区には「伏木・古府」「戸出・是戸」のような 2 地区の書き方があるので分ける
    for (const d of t.district.split('・')) c.districts.set(d, (c.districts.get(d) || 0) + 1);
  }
}

// 地区がそのコースの中で全部か一部か (同じ地区の町が別のコースにもあれば「一部」)
const districtCourses = new Map();
for (const [k, c] of courses) for (const d of c.districts.keys()) {
  if (!districtCourses.has(d)) districtCourses.set(d, new Set());
  districtCourses.get(d).add(k);
}
const NB_ORDER = NB_COLUMNS.flatMap((c) => c.districts);
const distRank = (d) => { const i = NB_ORDER.indexOf(d.split('・')[0]); return i < 0 ? 999 : i; };

// --- コースごとに規則と overrides ----------------------------------------------
const dates = periodDates(PERIOD);
const ruleKey = (r) => `${r.category}:${r.pattern}:${(r.days || []).join('')}:${(r.occurrences || []).join('')}`;
const order = [...courses.values()].sort((a, b) => (a.burn === b.burn ? a.nb - b.nb : a.burn === 'MOTH' ? -1 : 1));
const docs = [];
order.forEach((c, i) => {
  const id = i + 1;
  const col = NB_COLUMNS[c.nb];
  const events = Object.fromEntries(dates.map((d) => [d, []]));
  for (const d of burn[c.burn].dates) events[d].push('burnable');
  for (const d of nb[c.nb].dates) {
    if (events[d].includes('non_burnable')) throw new Error(`${d} 燃やせないごみが 2 回`);
    events[d].push('non_burnable');
  }
  const { rules } = classifyRules({ dates, events, catOrder: CAT_ORDER, foldMonthlyNth: true });
  // 日付から決めた規則が HTML の曜日と同じか
  const want = [
    { category: 'burnable', pattern: 'weekly', days: BURN[c.burn].days },
    { category: 'non_burnable', pattern: 'monthly_nth', days: [col.day], occurrences: col.occ },
  ];
  if (rules.map(ruleKey).join('|') !== want.map(ruleKey).join('|')) {
    throw new Error(`コース ${id}: 表の日付からの規則 [${rules.map(ruleKey)}] が HTML の曜日 [${want.map(ruleKey)}] と違う`);
  }
  // 規則にあって表に無い日 = 表の「−」。その日は品目が 1 つも無いことを確かめる (cancelled は全品目を消す)
  const overrides = [];
  const skipPerMonth = { burnable: Array(12).fill(0), non_burnable: Array(12).fill(0) };
  for (const d of dates) {
    const predicted = categoriesOn(new Date(d + 'T00:00:00'), rules, []).slice().sort();
    const actual = [...events[d]].sort();
    if (predicted.join() === actual.join()) continue;
    const extra = actual.filter((x) => !predicted.includes(x));
    if (extra.length || actual.length) {
      throw new Error(`コース ${id} ${d}: 規則 [${predicted}] と表 [${actual}] が食い違う`);
    }
    const r = MONTHS.findIndex((m) => d.startsWith(`${m.year}-${pad(m.month)}`));
    for (const cat of predicted) skipPerMonth[cat][r]++;
    overrides.push({ date: d, cancelled: true, note: SKIP_NOTE });
  }
  // 「−」の数と cancelled の数が月ごとに合うか
  for (let r = 0; r < 12; r++) {
    if (skipPerMonth.burnable[r] !== burn[c.burn].dashes[r] || skipPerMonth.non_burnable[r] !== nb[c.nb].dashes[r]) {
      throw new Error(`コース ${id} ${MONTHS[r].month}月: 「−」の数と規則で消えた日の数が合わない`);
    }
  }
  const expanded = expandRange(PERIOD, rules, overrides, []);
  for (const d of dates) {
    const exp = [...events[d]].sort().join(',');
    const got = [...(expanded.get(d) || [])].sort().join(',');
    if (got !== exp) throw new Error(`コース ${id} 自己照合NG ${d}: got[${got}] exp[${exp}]`);
  }

  const dists = [...c.districts.keys()].sort((a, b) => distRank(a) - distRank(b) || (a < b ? -1 : 1))
    .map((d) => (districtCourses.get(d).size > 1 ? `${d}の一部` : d));
  const nbLabel = `第${col.occ.join('・')}${{ MO: '月', TU: '火', WE: '水', TH: '木', FR: '金' }[col.day]}曜日`;
  const name = `${dists.join('・')} (燃やせるごみ ${BURN[c.burn].label}、燃やせないごみ ${nbLabel})`;
  const byYomi = (a, b) => ((a.yomi ?? '￿' + a.name) < (b.yomi ?? '￿' + b.name) ? -1 : 1);
  docs.push(courseDoc({
    city: 'takaoka',
    course: String(id),
    courseNameJa: name,
    areas: c.areas.sort(byYomi),
    period: PERIOD,
    source: {
      edition_ja: EDITION_JA,
      source_url: PDF[c.burn].url,
      extracted_at: EXTRACTED_AT,
      extracted_by: 'claude-opus-5-5',
      verified_by: VERIFIED_BY,
    },
    rules,
    overrides,
  }));
  console.log(`${id} ${BURN[c.burn].label} ${col.html}: areas ${c.areas.length} / overrides ${overrides.map((o) => o.date.slice(5)).join(' ')} / ${dists.join('・')}`);
});
console.log(`町名 ${towns.length} 行 (同じ町名・同じコースの重複 ${diag.dupRows}) → areas ${docs.reduce((n, d) => n + d.metadata.areas.length, 0)}`);
console.log(`地区名を付けた同名の町 ${diag.renamed.length}: ${diag.renamed.join(' ')}`);
console.log(`曜日の割れる町 ${diag.split.length}: ${diag.split.join(' ')}`);
console.log(`読み: ABR ${diag.yomi.abr} / 市のフリガナ ${diag.yomi.kana} / なし ${diag.yomi.none}`);
console.log(`generated ${writeCourses(OUTDIR, PERIOD, docs)} courses`);
