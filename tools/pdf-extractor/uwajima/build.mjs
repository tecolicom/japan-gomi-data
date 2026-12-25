// 宇和島市: 地区ページ (HTML) の収集日一覧 + カレンダー PDF (extract.py、アイコンの色) → course YAML。
//
// 日程の正典はカレンダー PDF の実日付。HTML の曜日の表は照合 (verify.mjs) に使う。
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
import { CACHE, PERIOD, EDITION_JA, DISTRICTS, ICONS, CAT_ORDER, CONFLICTS, EXTRA_AREAS, ABR_ALIAS } from './sources.mjs';
import { isUnknown } from '../../_lib/schedule.mjs';
import { parseScheduleTable } from './parse.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUTDIR = join(HERE, '../../../municipalities/ehime/uwajima');
const MODEL = 'claude-opus-5-5';
const EXTRACTED_AT = process.env.EXTRACTED_AT;
if (!EXTRACTED_AT) throw new Error('EXTRACTED_AT を環境変数で渡す (Date.now は使わない)');

const VERIFIED_BY =
  `${MODEL} (宇和島市「令和8年度 ごみ出しカレンダー」の PDF (文字はアウトライン) のマスのアイコンを色で読み、` +
  '日付はマスの位置と暦から決めた。規則の再展開が読み取りの全 365 日と一致することを自己照合。' +
  '照合: 市の地区ページ (HTML) の収集日一覧の曜日・第n と全地区・全日で比べ、違いは年始の「休」と振替・古紙の延期・一覧の食い違い 3 件 (meta.yaml に記録) だけ。' +
  'ほかに 5 か月ぶんのカレンダーを目視で読んで一致。詳細は meta.yaml)';

const pyExec = promisify(execFile);
const dates = periodDates(PERIOD);
const byLabel = Object.fromEntries(ICONS.map((i) => [i.label, i.cats]));

// ── 1. 地区ページの表: 地区名 → PDF ──
const rows = [];
for (const d of DISTRICTS) {
  for (const r of parseScheduleTable(readFileSync(join(CACHE, d.file), 'utf8'), d.key)) {
    rows.push({ ...r, district: d.key, pageUrl: d.url, pdf: r.href ? basename(r.href) : null, pdfUrl: r.href ? new URL(r.href, d.url).href : null });
  }
}
const noPdf = rows.filter((r) => !r.pdf);

// ── 2. PDF を読む (並列) ──
const py = await findPython(['pdfplumber']);
mkdirSync(join(CACHE, 'extracted'), { recursive: true });
const pdfs = [...new Set(rows.filter((r) => r.pdf).map((r) => r.pdf))];
const icons = JSON.stringify(ICONS.map(({ cmyk, label }) => ({ cmyk, label })));
const extracted = new Map();
let next = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
  while (next < pdfs.length) {
    const f = pdfs[next++];
    const { stdout } = await pyExec(py, ['-I', join(HERE, 'extract.py'), join(CACHE, 'pdf', f), icons], { maxBuffer: 1 << 26 });
    writeFileSync(join(CACHE, 'extracted', `${f}.json`), stdout);
    extracted.set(f, JSON.parse(stdout));
  }
}));

// ── 3. PDF ごとに規則と overrides ──
function schedule(f) {
  const x = extracted.get(f);
  const events = Object.fromEntries(dates.map((d) => [d, []]));
  for (const [d, labels] of Object.entries(x.days)) {
    if (!(d in events)) throw new Error(`${f}: ${d} は期間の外`);
    if (x.kyu.includes(d)) throw new Error(`${f}: ${d} は「休」なのにアイコンがある`);
    for (const l of labels) {
      if (!byLabel[l]) throw new Error(`${f}: アイコン「${l}」を知らない`);
      events[d].push(...byLabel[l]);
    }
  }
  const unknown = CONFLICTS.filter((c) => c.pdf === f).map(({ from, to, reason, source_url }) => ({ from, to, reason, source_url }));
  const { rules } = classifyRules({ dates, events, catOrder: CAT_ORDER, foldMonthlyNth: true });
  const overrides = [];
  const expOf = (d) => categoriesOn(new Date(`${d}T00:00:00`), rules, []);
  const nameOf = (cat) => ICONS.find((i) => i.cats.includes(cat)).name;
  // 同じ月に、規則の日に無くて規則に無い日にある品目 (祝日の古紙の延期など)。from = 規則の日、to = 実際の日
  const moved = (cat, d, dir) => dates.filter((d2) => d2.slice(0, 7) === d.slice(0, 7) && d2 !== d && !isUnknown(d2, unknown) &&
    (dir === 'to' ? events[d2].includes(cat) && !expOf(d2).includes(cat)
      : expOf(d2).includes(cat) && events[d2].length && !events[d2].includes(cat)));
  for (const d of dates) {
    if (isUnknown(d, unknown)) continue;
    const exp = expOf(d).sort();
    const got = [...events[d]].sort();
    if (exp.join() === got.join()) continue;
    if (!got.length) {
      overrides.push({ date: d, cancelled: true, note: x.kyu.includes(d) ? 'カレンダーに「休」' : 'カレンダーにアイコンが無い' });
      continue;
    }
    const weekly = new Set(rules.filter((r) => r.pattern === 'weekly' && categoriesOn(new Date(`${d}T00:00:00`), [r], []).length).map((r) => r.category));
    if ([...weekly].some((w) => !got.includes(w))) throw new Error(`${f}: ${d} は毎週の品目が休みで、ほかの品目がある。overrides で表せない`);
    const extra = got.filter((g) => !weekly.has(g));
    for (const cat of extra) {
      const from = exp.includes(cat) ? [] : moved(cat, d, 'from');
      overrides.push({ date: d, category: cat, note: from.length ? `${nameOf(cat)}は ${from.join('・')} でなくこの日 (カレンダーの日付どおり)` : 'カレンダーの日付どおり' });
    }
    // 第n の品目だけが無い日 (祝日の古紙の延期など): 毎週の品目を override に書くと、その日の月次の規則が外れる。
    // note はその毎週の品目に付いて表示されるので、無い品目の名前と、同じ月のどの日に動いたかを書く
    if (!extra.length) {
      const miss = [...new Set(exp.filter((e) => !got.includes(e)))];
      const to = [...new Set(miss.flatMap((e) => moved(e, d, 'to')))];
      const names = [...new Set(miss.map(nameOf))].join('・');
      overrides.push({ date: d, category: got[0], note: to.length ? `${names}は無し (カレンダーでは ${to.join('・')} に回収)` : `${names}は無し (カレンダーにアイコンが無い)` });
    }
  }
  const re = expandRange(PERIOD, rules, overrides, unknown);
  for (const d of dates) {
    if (isUnknown(d, unknown)) continue;
    const a = [...(re.get(d) ?? [])].sort().join(), b = [...events[d]].sort().join();
    if (a !== b) throw new Error(`${f}: ${d} の再展開 [${a}] が読み取り [${b}] と違う`);
  }
  return { rules, overrides, unknown };
}

// ── 4. area。ABR の町字と名前が同じもの (三間は「三間町」を前に付けて同じもの、ABR_ALIAS は ABR の表記で) に yomi・machiaza_id を付ける ──
const abr = JSON.parse(readFileSync(join(CACHE, 'abr-town.json'), 'utf8')).towns;
const abrByOaza = new Map();
for (const t of abr) abrByOaza.set(t.oaza, [...(abrByOaza.get(t.oaza) ?? []), t]);
// 三間地区の集落名は住所では「三間町○○」。yomi は area の name (集落名) の読みにするので、ABR の読みから前の「みまちょう」を外す
const ABR_PREFIX = { m: { kanji: '三間町', kana: 'みまちょう' } };
const abrHit = { same: 0, prefix: 0, alias: 0 };
const abrMiss = [];
function areaOf(district, raw, note) {
  const name = raw.replace(/^※/, '');
  const a = { name };
  const notes = [];
  if (raw.startsWith('※')) notes.push('市の一覧で「※」の付いた、町の一部だけの地区。範囲は名前の括弧書きのとおりで、境は市の資料に無い');
  if (note) notes.push(note);
  const pre = ABR_PREFIX[district];
  const alias = ABR_ALIAS[name];
  const hit = abrByOaza.get(`${pre?.kanji ?? ''}${alias?.abr ?? name}`);
  if (hit) {
    abrHit[pre ? 'prefix' : alias ? 'alias' : 'same']++;
    if (alias) notes.push(alias.note);
    const kana = hit[0].kana;
    if (pre && !kana.startsWith(pre.kana)) throw new Error(`${name}: ABR の読み ${kana} が ${pre.kana} で始まらない`);
    a.yomi = pre ? kana.slice(pre.kana.length) : kana;
    a.machiaza_id = hit.length === 1 ? `${hit[0].lg}-${hit[0].id}` : hit.map((t) => `${t.lg}-${t.id}`);
  } else {
    if (alias) throw new Error(`${name}: ABR に ${alias.abr} が無い`);
    abrMiss.push(name);
  }
  if (notes.length) a.note = notes.join('。');
  return a;
}
// 三間地区は 1 行に集落を「、」で並べる。ほかは 1 行 1 地区
const areasOf = (row) => (row.district === 'm' ? row.name.split('、') : [row.name]).map((raw) => areaOf(row.district, raw));
for (const x of EXTRA_AREAS) {
  if (!rows.some((r) => r.pdf === x.pdf)) throw new Error(`EXTRA_AREAS: ${x.pdf} を指す行が一覧に無い`);
  if (rows.some((r) => r.name.replace(/^※/, '') === x.name)) throw new Error(`EXTRA_AREAS: ${x.name} は一覧にある`);
}

// ── 5. 同じ日程の PDF をまとめてコースにする (HTML の表の順) ──
const courses = new Map();
for (const r of rows.filter((x) => x.pdf)) {
  const s = schedule(r.pdf);
  const key = JSON.stringify(s);
  if (!courses.has(key)) courses.set(key, { ...s, rows: [] });
  courses.get(key).rows.push(r);
}
const DNAME = Object.fromEntries(DISTRICTS.map((d) => [d.key, d.name]));
const docs = [];
const summary = [];
let n = 0, totalAreas = 0;
for (const c of courses.values()) {
  n++;
  const districts = [...new Set(c.rows.map((r) => r.district))];
  if (districts.length !== 1) throw new Error(`コース ${n} が地区をまたぐ: ${districts.join(',')}`);
  const areas = [...c.rows.flatMap(areasOf),
    ...EXTRA_AREAS.filter((x) => c.rows.some((r) => r.pdf === x.pdf)).map((x) => areaOf(districts[0], x.name, x.note))];
  totalAreas += areas.length;
  const names = [...c.rows.map((r) => r.name.replace(/^※/, '')), ...EXTRA_AREAS.filter((x) => c.rows.some((r) => r.pdf === x.pdf)).map((x) => x.name)];
  const label = names.length <= 3 ? names.join('・') : `${names.slice(0, 3).join('・')} ほか${names.length - 3}`;
  docs.push(courseDoc({
    city: 'uwajima',
    course: String(n),
    courseNameJa: `${DNAME[districts[0]]} ${label}`,
    areas,
    period: PERIOD,
    source: {
      edition_ja: EDITION_JA,
      source_url: c.rows[0].pageUrl,
      pdf_url: c.rows[0].pdfUrl,
      extracted_at: EXTRACTED_AT,
      extracted_by: MODEL,
      verified_by: VERIFIED_BY,
    },
    rules: c.rules,
    overrides: c.overrides,
    unknownPeriods: c.unknown,
  }));
  summary.push(`${n} ${DNAME[districts[0]]} ${label}: PDF ${c.rows.length} 本 / areas ${areas.length} / ${c.rules.map((r) => `${r.category}:${r.pattern}`).join(' ')} / overrides ${c.overrides.length}`);
}
console.log(summary.join('\n'));
console.log(`カレンダー PDF の無い地区 (収録しない): ${noPdf.map((r) => r.name).join(' / ')}`);
console.log(`ABR と名前が一致した area ${abrHit.same + abrHit.prefix + abrHit.alias} (同名 ${abrHit.same}・三間町を前に付けて ${abrHit.prefix}・表記違い ${abrHit.alias})、一致しない ${abrMiss.length}: ${abrMiss.join(' ')}`);
console.log(`generated ${writeCourses(OUTDIR, PERIOD, docs)} courses / ${totalAreas} areas (PDF ${pdfs.length} 本)`);
