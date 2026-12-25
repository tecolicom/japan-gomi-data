// 松山市: 地区別ごみカレンダー PDF 43 本 (extract.py) + 町別地区検索一覧 (HTML) → course YAML。
//
// meta.yaml / taxonomy.yaml は生成しない (手書きが正典)。ここが書くのは course-*.yaml だけ。
// 使い方: node fetch.mjs && EXTRACTED_AT=YYYY-MM-DD node build.mjs
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, basename, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expandRange, periodDates, categoriesOn } from '../../_lib/schedule.mjs';
import { courseDoc, writeCourses } from '../../_lib/emit.mjs';
import { classifyRules } from '../../_lib/classify.mjs';
import { findPython } from '../../_lib/python.mjs';
import { kata2hira } from '../../_lib/abr.mjs';
import { parseCalendarLinks, parseTownTable } from './parse.mjs';
import {
  CACHE, PERIOD, EDITION_JA, CALENDAR_PAGE, LG_CODE, TOWN_PAGES, FILES, COURSES, TITLE_ORDER,
  MAINLAND_LABELS, ISLAND_ITEMS, ISLAND_LABELS, CANCEL_LABEL, CAT_ORDER, CANCEL_NOTES, ABR_ALIAS,
} from './sources.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUTDIR = join(HERE, '../../../municipalities/ehime/matsuyama');
const MODEL = 'claude-opus-5-5';
const EXTRACTED_AT = process.env.EXTRACTED_AT;
if (!EXTRACTED_AT) throw new Error('EXTRACTED_AT を環境変数で渡す (Date.now は使わない)');

const VERIFIED_BY =
  `${MODEL} (松山市「地区別ごみカレンダー」令和8年度の地区別 PDF のテキスト層から 1 日 1 マスの品目の文字を読み、` +
  '規則の再展開が全 365 日の読み取りと一致することを自己照合。' +
  '照合 A: 同じマスのアイコンの色 (文字と別の道) と全 43 コース × 365 日で照合し不一致 0。' +
  '照合 B: 外国語版「ごみ収集曜日一覧表」英語版 (令和7年版、別組版) の曜日・第n と照合し不一致 0。詳細は meta.yaml)';

const pyExec = promisify(execFile);
const dates = periodDates(PERIOD);

// ── 1. 一覧ページ: 地区 → PDF。sources.mjs の対応表と一致すること ──
const links = parseCalendarLinks(readFileSync(join(CACHE, FILES.calendarPage), 'utf8'));
{
  const byFile = new Map();
  for (const l of links) {
    const f = basename(l.href);
    if (!byFile.has(f)) byFile.set(f, []);
    byFile.get(f).push(l.district);
  }
  const want = new Map(COURSES.map((c) => [c.file, [...c.districts].sort()]));
  for (const [f, ds] of byFile) {
    if (!want.has(f)) throw new Error(`一覧ページの ${f} (${ds.join('・')}) が sources.mjs の COURSES に無い`);
    if (want.get(f).join() !== [...ds].sort().join()) {
      throw new Error(`${f}: 一覧ページの地区 ${ds.join('・')} が sources.mjs の ${want.get(f).join('・')} と違う`);
    }
  }
  for (const f of want.keys()) if (!byFile.has(f)) throw new Error(`sources.mjs の ${f} が一覧ページに無い`);
}

// ── 2. PDF を読む (extract.py。1 本 5 秒ほどなので並行に回す) ──
const py = findPython(['pdfplumber']);
async function extractAll() {
  const out = new Map();
  const queue = [...COURSES];
  const worker = async () => {
    for (let c = queue.shift(); c; c = queue.shift()) {
      const { stdout } = await pyExec(py, [join(HERE, 'extract.py'), join(CACHE, c.file)], { maxBuffer: 1 << 24 });
      out.set(c.file, JSON.parse(stdout));
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return out;
}
const pdfs = await extractAll();
// verify.mjs が同じ読み取りを使えるように残す (cache/ は git 管理外)
mkdirSync(join(CACHE, 'extracted'), { recursive: true });
for (const [f, x] of pdfs) writeFileSync(join(CACHE, 'extracted', f.replace(/\.pdf$/, '.json')), JSON.stringify(x));

// ── 3. 町別地区検索一覧と ABR → area ──
const towns = TOWN_PAGES.flatMap(({ file }) => parseTownTable(readFileSync(join(CACHE, file), 'utf8'), file));
const abr = (() => {
  // 北条地域の「浅海原」などは ABR で大字の無い小字 (machiaza_type 3) として載るので、県版フルセットを直接読む
  const lines = readFileSync(join(CACHE, 'mt_town_fullset_pref38.csv'), 'utf8').trim().split('\n');
  const h = lines[0].split(',');
  const ix = Object.fromEntries(['lg_code', 'machiaza_id', 'machiaza_type', 'oaza_cho', 'oaza_cho_kana', 'chome_number', 'koaza', 'koaza_kana', 'status_flg']
    .map((n) => { const i = h.indexOf(n); if (i < 0) throw new Error(`ABR に列 ${n} が無い`); return [n, i]; }));
  const byId = new Map();
  for (const line of lines.slice(1)) {
    const c = line.split(',');
    if (c[ix.lg_code] !== LG_CODE || c[ix.status_flg] === '0' || c[ix.machiaza_type] === '4') continue;
    byId.set(c[ix.machiaza_id], {
      id: c[ix.machiaza_id], type: c[ix.machiaza_type], oaza: c[ix.oaza_cho], oazaKana: c[ix.oaza_cho_kana],
      chome: c[ix.chome_number] ? Number(c[ix.chome_number]) : null, koaza: c[ix.koaza], koazaKana: c[ix.koaza_kana],
    });
  }
  return [...byId.values()];
})();
const usedAbr = new Set();
const z2h = (s) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
// 市の表は「朝日ヶ丘」、ABR は「朝日ケ丘」。表の「勝山」「高浜」は ABR の「勝山町」「高浜町」(ABR_ALIAS)
const abrName = (s) => { const t = s.replace(/ヶ/g, 'ケ'); return ABR_ALIAS[t] ?? t; };
const kanaMismatch = [];
const foldSmallKana = (t) => t.replace(/[ぁぃぅぇぉゃゅょっゎ]/g, (ch) => 'あいうえおやゆよつわ'['ぁぃぅぇぉゃゅょっゎ'.indexOf(ch)]);

// 町名 1 つ → { name, yomi?, machiaza_id?, note? }。kana は市の表の読み (ABR に読みが無いときだけ使う)
function areaOf(town, kana, extra = {}) {
  const base = z2h(town).replace(/[（(][^）)]*[）)]$/, '');
  const m = /^(.+?)(\d+)丁目$/.exec(base);
  const oaza = abrName(m ? m[1] : base);
  let hits = m
    ? abr.filter((a) => a.type === '2' && a.oaza === oaza && a.chome === Number(m[2]))
    : abr.filter((a) => a.type === '1' && a.oaza === oaza);
  if (!hits.length && !m) hits = abr.filter((a) => a.type === '3' && !a.oaza && a.koaza === oaza);
  if (hits.length > 1) throw new Error(`ABR: ${town} が ${hits.length} 件`);
  const out = { name: extra.name ?? town };
  const hit = hits[0];
  const tableYomi = kana ? kata2hira(kana.replace(/[（(].*$/, '').replace(/\d+チョウメ$/, '')) : null;
  if (hit) {
    usedAbr.add(hit.id);
    const abrYomi = hit.type === '3' ? (hit.koazaKana ? kata2hira(hit.koazaKana) : null) : kata2hira(hit.oazaKana);
    let yomi = abrYomi ?? tableYomi;
    if (abrYomi && tableYomi && abrYomi !== tableYomi) {
      // ABR の小字のカナは小書き仮名を大きく書く (八反地「ハツタンジ」)。市の表と小書きの大小だけが違うなら市の表を使う
      if (hit.type === '3' && foldSmallKana(tableYomi) === abrYomi) yomi = tableYomi;
      else kanaMismatch.push(`${town}: 市の表 ${kana} / ABR ${abrYomi}`);
    }
    if (yomi) out.yomi = yomi;
    out.machiaza_id = `${LG_CODE}-${hit.id}`;
  } else if (tableYomi) {
    out.yomi = tableYomi;
  }
  if (extra.note) out.note = extra.note;
  return out;
}

// 地区名 → course
const courseOfDistrict = new Map(COURSES.flatMap((c) => c.districts.map((d) => [d, c])));
const areasOf = new Map(COURSES.map((c) => [c.no, []]));
const splitBase = (t) => t.replace(/[（(]\d[）)]$/, '');
const splitTowns = new Map();
for (const r of towns) {
  if (/[（(]\d[）)]$/.test(r.town)) {
    if (!splitTowns.has(splitBase(r.town))) splitTowns.set(splitBase(r.town), []);
    splitTowns.get(splitBase(r.town)).push(r.district);
  }
}
for (const r of towns) {
  const c = courseOfDistrict.get(r.district);
  if (!c) throw new Error(`町別地区検索一覧の ${r.town} の地区「${r.district}」がカレンダーの地区に無い`);
  let extra = {};
  if (splitTowns.has(splitBase(r.town))) {
    // 町が 2 つ以上の地区に分かれる。表は「旭町（1）」「旭町（2）」とだけ書き、境は載せていない
    const base = splitBase(r.town);
    const ds = splitTowns.get(base);
    if (new Set(ds).size !== ds.length) throw new Error(`${base}: 分かれた行に同じ地区がある`);
    extra = {
      name: `${base}（${r.district}地区）`,
      note: `${base}は${ds.map((d) => `${d}地区`).join('・')}に分かれる。境は市の資料に無い (清掃課に問い合わせ)`,
    };
  }
  areasOf.get(c.no).push(areaOf(r.town, r.kana, extra));
}
// 中島地域は町別地区検索一覧に載らない。地区名がそのまま ABR の大字
for (const c of COURSES.filter((x) => x.island)) {
  for (const d of c.districts) {
    const a = areaOf(d, null);
    if (!a.machiaza_id) throw new Error(`中島地域の地区 ${d} が ABR の大字に無い`);
    areasOf.get(c.no).push(a);
  }
}

// ── 4. 品目の文字 → 語彙、規則 ──
function islandGroups(c, legend) {
  // 凡例: 「可燃ごみ」「第4火曜ごみ」(缶類、金物・ガラス類、…)「第2火曜ごみ」(紙類、…)
  const heads = legend.map((l) => l.heading);
  if (heads.length !== 3 || heads[0] !== '可燃ごみ') throw new Error(`${c.file}: 凡例の見出しが想定外 ${heads.join(' / ')}`);
  const out = {};
  for (const l of legend.slice(1)) {
    const m = /^(第[1-5][日月火水木金土])曜ごみ$/.exec(l.heading);
    if (!m) throw new Error(`${c.file}: 凡例の見出し「${l.heading}」が「第n曜ごみ」でない`);
    const items = l.items.split(/[、\s]+/).filter(Boolean);
    const cats = items.map((it) => {
      if (!ISLAND_ITEMS[it]) throw new Error(`${c.file}: 凡例の品目「${it}」が ISLAND_ITEMS に無い`);
      return ISLAND_ITEMS[it];
    });
    out[m[1]] = [...new Set(cats)];
  }
  return out;
}

const docs = [];
let totalAreas = 0;
const summary = [];
for (const c of COURSES) {
  const x = pdfs.get(c.file);
  const wantTitle = TITLE_ORDER[c.file] ?? `${c.districts.join('・')}地区`;
  if (x.title !== wantTitle) throw new Error(`${c.file}: 表題「${x.title}」が「${wantTitle}」でない`);
  const labels = c.island ? { ...ISLAND_LABELS } : { ...MAINLAND_LABELS };
  if (c.island) {
    for (const [k, v] of Object.entries(islandGroups(c, x.legend))) {
      labels[k] = v;
      labels[`${k}振替`] = v; // 休止の日の代わりの日 (小浜 2027-01-04「第1土振替」)
    }
  } else if (x.legend.some((l) => l.items)) {
    throw new Error(`${c.file}: 本土の地区に「第n曜ごみ」の凡例がある`);
  }

  const events = {}, cancelled = [], moved = [];
  for (const d of dates) {
    const ls = x.days[d];
    if (!ls) throw new Error(`${c.file}: ${d} が読み取りに無い`);
    if (ls.length > 1) throw new Error(`${c.file}: ${d} に品目の文字が ${ls.length} つ (${ls.join(',')})`);
    events[d] = [];
    if (!ls.length) continue;
    if (ls[0] === CANCEL_LABEL) {
      if (!CANCEL_NOTES[d]) throw new Error(`${c.file}: ${d} が「休止」だが CANCEL_NOTES に理由が無い`);
      cancelled.push(d);
      continue;
    }
    if (!labels[ls[0]]) throw new Error(`${c.file}: ${d} の品目の文字「${ls[0]}」を知らない`);
    if (ls[0].endsWith('振替')) moved.push(d);
    events[d] = [...labels[ls[0]]];
  }
  const { rules } = classifyRules({ dates, events, catOrder: CAT_ORDER, foldMonthlyNth: true });

  // 規則で表せない日を overrides に落とす
  const overrides = [];
  for (const d of dates) {
    const exp = categoriesOn(new Date(`${d}T00:00:00`), rules, []).sort();
    const got = [...events[d]].sort();
    if (cancelled.includes(d)) {
      if (exp.length) overrides.push({ date: d, cancelled: true, note: CANCEL_NOTES[d] });
      continue;
    }
    if (exp.join() === got.join()) continue;
    if (!got.length) { overrides.push({ date: d, cancelled: true, note: 'カレンダーに収集の印が無い' }); continue; }
    // {date, category} はその日の monthly 系を捨てて weekly を残す。weekly の品目が消える日は表せない
    const weekly = new Set(rules.filter((r) => r.pattern === 'weekly' && categoriesOn(new Date(`${d}T00:00:00`), [r], []).length)
      .map((r) => r.category));
    if ([...weekly].some((w) => !got.includes(w))) throw new Error(`${c.file}: ${d} は毎週の品目が休みで、ほかの品目がある。overrides で表せない`);
    const note = moved.includes(d) ? 'カレンダーの書き込み「振替」(休止の日の代わりの収集日)' : 'カレンダーの日付どおり';
    for (const cat of got.filter((g) => !weekly.has(g))) overrides.push({ date: d, category: cat, note });
  }

  // 自己検証: 規則 + overrides の再展開が、読み取った全日と一致する
  const re = expandRange(PERIOD, rules, overrides);
  for (const d of dates) {
    const a = [...(re.get(d) ?? [])].sort().join(), b = [...events[d]].sort().join();
    if (a !== b) throw new Error(`${c.file}: ${d} の再展開 [${a}] が読み取り [${b}] と違う`);
  }

  const areas = areasOf.get(c.no);
  if (!areas.length) throw new Error(`${c.file}: area が 0`);
  const cmp = (p, q) => (p < q ? -1 : p > q ? 1 : 0);
  areas.sort((p, q) => cmp(p.yomi ?? '￿', q.yomi ?? '￿') || cmp(p.name, q.name));
  totalAreas += areas.length;
  docs.push(courseDoc({
    city: 'matsuyama',
    course: String(c.no),
    courseNameJa: x.title,
    areas,
    period: PERIOD,
    source: {
      edition_ja: EDITION_JA,
      source_url: CALENDAR_PAGE,
      pdf_url: new URL(links.find((l) => basename(l.href) === c.file).href, CALENDAR_PAGE).href,
      extracted_at: EXTRACTED_AT,
      extracted_by: MODEL,
      verified_by: VERIFIED_BY,
    },
    rules,
    overrides,
  }));
  summary.push(`course ${c.no} ${x.title}: areas ${areas.length} / rules ${rules.length} (${rules.map((r) => `${r.category}:${r.pattern}`).join(' ')}) / overrides ${overrides.length}`);
}
console.log(summary.join('\n'));

// ── 5. 町字を覆っているか (情報。ABR にあって市の表に無い町字を出す) ──
const unused = abr.filter((a) => !usedAbr.has(a.id)
  && !(a.type === '1' && abr.some((b) => b.type === '2' && b.oaza === a.oaza && usedAbr.has(b.id))));
console.log(`ABR の町字 ${abr.length} 件のうち area に使ったもの ${usedAbr.size}、どの area にも無いもの ${unused.length}:`,
  unused.map((a) => (a.type === '3' ? `${a.oaza}${a.koaza}` : `${a.oaza}${a.chome ? `${a.chome}丁目` : ''}`)).join(' '));
if (kanaMismatch.length) console.log(`市の表の読みと ABR の読みが違う ${kanaMismatch.length} 件 (ABR を使った): ${kanaMismatch.join(' / ')}`);
console.log(`generated ${writeCourses(OUTDIR, PERIOD, docs)} courses / ${totalAreas} areas`);
