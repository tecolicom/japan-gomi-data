// 高崎市: 町内会別ごみ収集表 (5492.html) → course YAML。
//
// meta.yaml / taxonomy.yaml は生成しない (手書きが正典)。ここが書くのは course-*.yaml だけ。
// 使い方: EXTRACTED_AT=YYYY-MM-DD node build.mjs   (先に node fetch.mjs)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expandRange, periodDates } from '../../_lib/schedule.mjs';
import { courseDoc, writeCourses } from '../../_lib/emit.mjs';
import { HERE, CACHE, PERIOD, EDITION_JA, TABLE_URL, GROUPS, REGION_GROUP, CAT_ORDER, CANCELLED, SUPPLEMENT, TABLE_CALENDAR_CONFLICTS, UNKNOWN_NB } from './sources.mjs';
import { calGrid, calendarKeys } from './calendar.mjs';
import { parseRows } from './parse.mjs';
import { splitNames, chomeNumber } from './areas.mjs';
import { DOW, DOW_LABEL, nthDay, monthsOf, isoOf } from './rules.mjs';

const EXTRACTED_AT = process.env.EXTRACTED_AT;
if (!EXTRACTED_AT) throw new Error('EXTRACTED_AT を環境変数で渡す (Date.now は使わない)');

const OUTDIR = join(HERE, '..', '..', '..', 'municipalities', 'gunma', 'takasaki');
const CANCEL_NOTE = '年末年始の休み (令和8年12月30日〜令和9年1月3日)';
const VERIFIED_BY =
  'claude-opus-5-5(高崎市「町内会別ごみ収集表」(5492.html) の曜日・第n曜日から生成し、expandRange 再展開を別実装の日付計算と全日照合。' +
  '令和8年度の地域別「年間収集カレンダー」6 本 (新町地域を除く) の燃やせないごみ・資源物の日付と町内会の割り当てと照合。' +
  '品目の組は地域別「ごみかわら版」2026 による)';

const html = readFileSync(join(CACHE, '5492.html'), 'utf8');
const abr = JSON.parse(readFileSync(join(CACHE, 'abr-town.json'), 'utf8')).towns;
const rows = parseRows(html);
// 表に無い町内会をカレンダーから補う (カレンダーのその欄に本当にあることを確かめる)
for (const s of SUPPLEMENT) {
  const g = calGrid('groups', s.calendar.file).find((x) => x.label === s.calendar.label && x.burnable?.[0]?.join() === s.calendar.burnable.join());
  if (!g || !calendarKeys(g.towns).has(s.calendar.key)) throw new Error(`${s.calendar.file} の ${s.calendar.label} の欄に ${s.calendar.key} が無い`);
  if (rows.some((r) => !r.redirect && r.names.includes(s.names))) throw new Error(`${s.names} が表にもある (補いは要らない)`);
  rows.push({ region: s.region, names: s.names, burnable: s.burnable, nb: s.nb, note: s.note });
}
const months = monthsOf(PERIOD);
const dates = periodDates(PERIOD);

// ---- area ----
const PREFIX_REGIONS = new Set(['倉渕', '新町', '群馬', '箕郷', '吉井']); // 町名でなく区・町内会名で書く地域
const abrId = (t) => `${t.lg}-${t.id}`;
function findAbr(oaza, chome = null) {
  const hits = abr.filter((t) => t.oaza === oaza && (t.chome_number ?? null) === chome);
  if (hits.length > 1) throw new Error(`ABR に ${oaza}${chome ?? ''} が ${hits.length} 件`);
  return hits[0] ?? null;
}
// area → ABR の町字 (見つからなければ空)。名前の書き方は地域で違う
function abrOf(region, a) {
  if (region === '高崎' || region === '榛名') {
    const m = /^西(.丁目)$/.exec(a.chome ?? '');
    const t = m ? findAbr(`${a.base}西`, chomeNumber(m[1])) : findAbr(a.base, chomeNumber(a.chome));
    return t ? [t] : [];
  }
  if (region === '群馬') {
    const k = a.base.replace(/\d+区$/, '');
    const t = findAbr(k) ?? findAbr(`${k}町`) ?? abr.find((x) => x.chome_number == null && /町$/.test(x.oaza) && k.startsWith(x.oaza));
    return t ? [t] : [];
  }
  if (region === '吉井') { const t = findAbr(`吉井町${a.base}`); return t ? [t] : []; }
  if (region === '箕郷') { const t = findAbr(`箕郷町${a.base.replace(/区$/, '')}`); return t ? [t] : []; }
  if (region === '新町') return [findAbr('新町')].filter(Boolean);
  if (region === '倉渕') {
    // 「1区（三ノ倉の一部、水沼の一部）」の括弧の中の大字
    const inner = /（(.+)）$/.exec(a.name)?.[1];
    if (!inner) throw new Error(`倉渕の ${a.name} の大字が分からない`);
    return inner.split('、').map((x) => {
      const t = findAbr(`倉渕町${x.replace(/の一部$/, '')}`);
      if (!t) throw new Error(`ABR に 倉渕町${x} が無い`);
      return t;
    });
  }
  throw new Error(`地域 ${region}`);
}

// ---- rules ----
const catsOrder = (cs) => [...cs].sort((a, b) => CAT_ORDER.indexOf(a) - CAT_ORDER.indexOf(b));
function rulesOf(row) {
  const g = GROUPS[REGION_GROUP[row.region]];
  const rules = [];
  for (const c of g.burnable) rules.push({ category: c, pattern: 'weekly', days: row.burnable });
  for (const c of g.nb) rules.push({ category: c, pattern: 'monthly_nth', days: [row.nb.day], occurrences: row.nb.occurrences });
  if (g.res) {
    if (row.region === '吉井') {
      for (const c of g.res) rules.push({ category: c, pattern: 'monthly_nth', days: [row.res.day], occurrences: row.res.occurrences });
    } else if (row.region === '倉渕') {
      // 第4日曜日 (12月だけ第3日曜日) は monthly_nth で書けないので日付を並べる
      const { occurrence, day, exceptMonth, exceptOccurrence } = row.res;
      const ds = months.map(({ y, m }) => {
        const d = nthDay(y, m, m === exceptMonth ? exceptOccurrence : occurrence, day);
        if (!d) throw new Error(`倉渕 ${y}-${m} の資源物の日が無い`);
        return isoOf(y, m, d);
      });
      for (const c of g.res) rules.push({ category: c, pattern: 'monthly_specific', dates: ds });
    } else throw new Error(`${row.region} の資源物の日`);
  } else if (row.res) throw new Error(`${row.region} に資源物の列がある`);
  const order = (r) => CAT_ORDER.indexOf(r.category);
  return rules.sort((a, b) => order(a) - order(b));
}

// 別実装の展開 (rules を経ずに行から直接): 自己照合用
function eventsOf(row) {
  const g = GROUPS[REGION_GROUP[row.region]];
  const ev = new Map(dates.map((d) => [d, new Set()]));
  const add = (iso, cats) => { if (ev.has(iso)) for (const c of cats) ev.get(iso).add(c); };
  for (const d of dates) if (row.burnable.includes(DOW[new Date(d + 'T00:00:00Z').getUTCDay()])) add(d, g.burnable);
  for (const { y, m } of months) {
    for (const n of row.nb.occurrences) { const d = nthDay(y, m, n, row.nb.day); if (d) add(isoOf(y, m, d), g.nb); }
    if (row.region === '吉井') for (const n of row.res.occurrences) { const d = nthDay(y, m, n, row.res.day); if (d) add(isoOf(y, m, d), g.res); }
    if (row.region === '倉渕') add(isoOf(y, m, nthDay(y, m, m === row.res.exceptMonth ? row.res.exceptOccurrence : row.res.occurrence, row.res.day)), g.res);
  }
  for (const d of CANCELLED) ev.set(d, new Set());
  return new Map([...ev].filter(([, s]) => s.size).map(([d, s]) => [d, catsOrder(s)]));
}

// ---- course ----
const jaNth = (r) => `第${r.occurrences.join('・')}${DOW_LABEL[r.day]}`;
function courseKey(row) {
  const g = REGION_GROUP[row.region];
  const lc = (d) => d.toLowerCase();
  const parts = [row.burnable.map(lc).join('-'), `${lc(row.nb.day)}${row.nb.occurrences.join('')}`];
  if (row.region === '吉井') parts.push(`res-${lc(row.res.day)}${row.res.occurrences.join('')}`);
  return [g === 'std' ? null : g, ...parts].filter(Boolean).join('-');
}
function courseNameJa(row) {
  const g = REGION_GROUP[row.region];
  const head = g === 'std' ? '' : `${row.region}地域 `;
  let s = `${head}燃やせる ${row.burnable.map((d) => DOW_LABEL[d]).join('・')} / 燃やせない ${jaNth(row.nb)}`;
  if (row.region === '吉井') s += ` / 資源物 ${jaNth(row.res)}`;
  return s;
}

// 燃やせないごみの日が決められない行: 燃やせるごみだけの rules と、候補の日の unknown_periods
function unknownNbOf(row) {
  const names = splitNames(row.names).map((a) => a.name);
  const hit = names.filter((n) => UNKNOWN_NB[n]);
  if (!hit.length) return null;
  if (names.length !== 1) throw new Error(`${row.names}: 不明の町内会が他と同じ行にある`);
  const u = UNKNOWN_NB[hit[0]];
  const days = [];
  for (const nb of [row.nb, u.alt]) {
    for (const { y, m } of months) for (const n of nb.occurrences) { const d = nthDay(y, m, n, nb.day); if (d) days.push(isoOf(y, m, d)); }
  }
  const src = TABLE_URL;
  return {
    key: `${row.burnable.map((d) => d.toLowerCase()).join('-')}-nb-unknown`,
    nameJa: `燃やせる ${row.burnable.map((d) => DOW_LABEL[d]).join('・')} / 燃やせない 不明 (${jaNth(row.nb)} か ${jaNth(u.alt)})`,
    unknown: [...new Set(days)].sort().filter((d) => !CANCELLED.includes(d)).map((d) => ({ from: d, to: d, reason: u.reason, source_url: src })),
  };
}

const courses = new Map();
const missingAbr = [];
const usedConflicts = new Set();
for (const row of rows) {
  if (row.redirect) continue;
  const unk = unknownNbOf(row);
  const key = unk ? unk.key : courseKey(row);
  if (!courses.has(key)) {
    const rules = unk ? rulesOf(row).filter((r) => r.pattern === 'weekly') : rulesOf(row);
    // 自己照合: expandRange (正典) と行からの直接展開
    const overrides = CANCELLED.filter((d) => dates.includes(d)).map((d) => ({ date: d, cancelled: true, note: CANCEL_NOTE }));
    const exp = expandRange(PERIOD, rules, overrides, []);
    const direct = unk ? new Map([...eventsOf(row)].map(([d, c]) => [d, c.filter((x) => rules.some((r) => r.category === x))]).filter(([, c]) => c.length)) : eventsOf(row);
    const norm = (m) => JSON.stringify([...m].map(([d, c]) => [d, catsOrder(c)]));
    if (norm(exp) !== norm(direct)) throw new Error(`${key}: expandRange の再展開が行からの直接展開と一致しない`);
    // 年末年始の休みは、その日に収集がある rules の日だけ override にする
    const ovs = overrides.filter((o) => expandRange(PERIOD, rules, [], []).has(o.date));
    courses.set(key, { key, nameJa: unk ? unk.nameJa : courseNameJa(row), rules, overrides: ovs, unknown: unk?.unknown, areas: [], row });
  } else if (unk || JSON.stringify(rulesOf(courses.get(key).row)) !== JSON.stringify(rulesOf(row))) throw new Error(`${key}: 同じキーで rules が違う`);
  const c = courses.get(key);
  for (const a of splitNames(row.names)) {
    const ts = abrOf(row.region, a);
    if (!ts.length) missingAbr.push(`${row.region} ${a.name}`);
    const area = { name: PREFIX_REGIONS.has(row.region) ? `${row.region}地域 ${a.name}` : a.name };
    if (ts.length) {
      area.yomi = ts[0].kana;
      area.machiaza_id = ts.length === 1 ? abrId(ts[0]) : ts.map(abrId);
    }
    const conflict = TABLE_CALENDAR_CONFLICTS[a.name];
    if (conflict) usedConflicts.add(a.name);
    const notes = [a.note, row.note, conflict].filter(Boolean);
    if (notes.length) area.note = notes.join('。');
    c.areas.push(area);
  }
}

for (const k of Object.keys(TABLE_CALENDAR_CONFLICTS)) if (!usedConflicts.has(k)) throw new Error(`食い違いの記録「${k}」に当たる area が無い`);

const docs = [...courses.values()].sort((a, b) => (a.key < b.key ? -1 : 1)).map((c) => courseDoc({
  city: 'takasaki',
  course: c.key,
  courseNameJa: c.nameJa,
  areas: c.areas,
  period: PERIOD,
  source: {
    edition_ja: EDITION_JA,
    source_url: TABLE_URL,
    extracted_at: EXTRACTED_AT,
    extracted_by: 'claude-opus-5-5',
    verified_by: VERIFIED_BY,
  },
  rules: c.rules,
  overrides: c.overrides,
  unknownPeriods: c.unknown,
}));
console.log(`generated ${writeCourses(OUTDIR, PERIOD, docs)} courses / ${docs.reduce((n, d) => n + d.metadata.areas.length, 0)} areas`);
console.log(`ABR の町字が付かない area ${missingAbr.length}: ${missingAbr.join(' / ')}`);
