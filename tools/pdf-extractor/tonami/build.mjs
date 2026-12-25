// 砺波市: 早分かり表 (曜日規則) + 令和8年度の休止・変更 + 冬期 (1月・2月) の表 → course YAML。
//
// 入力は sources.mjs の転記だけ (と ABR の読み)。meta.yaml / taxonomy.yaml は手書き (ここは書かない)。
// 原本 (research/) と転記の照合は verify.mjs が行う。
//
// 使い方: node fetch-yomi.mjs && EXTRACTED_AT=YYYY-MM-DD node build.mjs
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { periodDates, categoriesOn, expandRange } from '../../_lib/schedule.mjs';
import { courseDoc, writeCourses } from '../../_lib/emit.mjs';
import { DAY_JA } from '../../_lib/jp.mjs';
import {
  PERIOD, EDITION_JA, URLS, HAYAWAKARI, BURNABLE_OFF, RESOURCE_MOVES, PLASTIC_MOVES, WINTER, COURSES,
  RESOURCE_CATS, CAT_ORDER, PLASTIC_ON_RESOURCE_DAY, PLASTIC_AREA_NOTE,
} from './sources.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUTDIR = join(HERE, '../../../municipalities/toyama/tonami');
const MODEL = 'claude-opus-5-5';

const EXTRACTED_AT = process.env.EXTRACTED_AT;
if (!EXTRACTED_AT) throw new Error('EXTRACTED_AT を環境変数で渡す (Date.now は使わない)');

const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const JA_OF = Object.fromEntries(Object.entries(DAY_JA).map(([k, v]) => [v, k]));
const dateOf = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
const dowOf = (iso) => DOW[dateOf(iso).getDay()];
const pad2 = (n) => String(n).padStart(2, '0');
const hits = (iso, r) => categoriesOn(dateOf(iso), [{ category: 'x', pattern: 'monthly_nth', ...r }], []).length > 0;

// ── 表記の読み取り (想定外は throw) ──
// 「火・金」「日・火・木」
function parseWeekly(s) {
  return s.split('・').map((p) => {
    if (!DAY_JA[p]) throw new Error(`可燃の曜日 "${s}" が読めない`);
    return DAY_JA[p];
  });
}
// 「第4金」「第1・3土」
function parseNth(s) {
  const m = /^第([1-5](?:・[1-5])*)([日月火水木金土])$/.exec(s);
  if (!m) throw new Error(`月の第n曜日 "${s}" が読めない`);
  return { days: [DAY_JA[m[2]]], occurrences: m[1].split('・').map(Number) };
}
// 「5月6日（水）」→ 2026-05-06 (令和8年度: 4〜12月は 2026 年、1〜3月は 2027 年)。曜日を確かめる。
function parseJaDate(s, era) {
  const m = /^(\d{1,2})月(\d{1,2})日（([日月火水木金土])）$/.exec(s);
  if (!m) throw new Error(`日付 "${s}" が読めない`);
  const mon = Number(m[1]);
  const y = mon >= 4 ? 2026 : 2027;
  if (era && era !== (y === 2026 ? '令和8年' : '令和9年')) throw new Error(`日付 "${s}" の年 ${era} が年度と合わない`);
  const iso = `${y}-${pad2(mon)}-${pad2(Number(m[2]))}`;
  if (dowOf(iso) !== DAY_JA[m[3]]) throw new Error(`日付 "${s}" の曜日が暦と合わない (${iso} は ${dowOf(iso)})`);
  return iso;
}
// 冬期の表 「1/2(土)」→ 2027-01-02
function parseSlashDate(s) {
  const m = /^(\d{1,2})\/(\d{1,2})\(([日月火水木金土])\)$/.exec(s);
  if (!m) throw new Error(`日付 "${s}" が読めない`);
  return parseJaDate(`${m[1]}月${m[2]}日（${m[3]}）`);
}

// 冬期の表のセル → { 1: {kind…}, 2: {kind…}, star }
// kind: normal (通常どおり実施) / off (休止) / moved (日付変更。年度の変更表で扱う)
//       / nth (別の第n曜日に実施) / unknown (斜線)
function parseWinterCell(cell, { district, unit, kind, remark }) {
  if (cell === null) return { 1: { kind: 'unknown' }, 2: { kind: 'unknown' }, star: false };
  const star = cell.endsWith('※');
  const body = star ? cell.slice(0, -1) : cell;
  if (star && !remark) throw new Error(`冬期 ${district}/${unit} ${kind}: ※ があるが備考が無い`);
  const one = (s) => {
    if (s === '通常どおり実施') return { kind: 'normal' };
    if (s === '休止') return { kind: 'off' };
    let m = /^(\d{1,2}\/\d{1,2}\([日月火水木金土]\))→(\d{1,2}\/\d{1,2}\([日月火水木金土]\))に変更$/.exec(s);
    if (m) return { kind: 'moved', from: parseSlashDate(m[1]), to: parseSlashDate(m[2]) };
    m = /^第([1-5])([日月火水木金土])に実施$/.exec(s);
    if (m) return { kind: 'nth', days: [DAY_JA[m[2]]], occurrences: [Number(m[1])] };
    throw new Error(`冬期 ${district}/${unit} ${kind}: "${s}" が読めない`);
  };
  const m = /^\(1月\)(.+?)(?:・| )\(2月\)(.+)$/.exec(body);
  if (m) return { 1: one(m[1]), 2: one(m[2]), star };
  const v = one(body);
  return { 1: v, 2: v, star };
}

// ── 1. 早分かり表の索引 ──
const byDistrict = new Map(HAYAWAKARI.map((r) => [r.district, r]));
if (byDistrict.size !== 21) throw new Error(`地区が ${byDistrict.size} 件 (21 のはず)`);

// ── 2. 年度の休止・変更 ──
const burnableOff = new Map();
for (const g of BURNABLE_OFF) for (const s of g.dates) burnableOff.set(parseJaDate(s), g.label);
const moves = []; // { kind: 'resource'|'plastic', district, from, to }
for (const [kind, list] of [['resource', RESOURCE_MOVES], ['plastic', PLASTIC_MOVES]]) {
  for (const mv of list) {
    const from = parseJaDate(mv.from, mv.era), to = parseJaDate(mv.to, mv.era);
    for (const district of mv.districts) {
      const row = byDistrict.get(district);
      if (!row) throw new Error(`変更表の地区 ${district} が早分かり表に無い`);
      // 「本来の収集日」が早分かり表の規則で収集日になっていること
      if (!hits(from, parseNth(row[kind]))) {
        throw new Error(`変更表 ${district} ${kind} の本来の収集日 ${from} が早分かり表 (${row[kind]}) の収集日でない`);
      }
      moves.push({ kind, district, from, to });
    }
  }
}
// 逆向き: 移動元の日付を収集日に持つ地区は、すべて変更表に載っていること
for (const kind of ['resource', 'plastic']) {
  for (const from of new Set(moves.filter((m) => m.kind === kind).map((m) => m.from))) {
    for (const row of HAYAWAKARI) {
      const listed = moves.some((m) => m.kind === kind && m.from === from && m.district === row.district);
      if (hits(from, parseNth(row[kind])) && !listed) throw new Error(`${from} は ${row.district} の${kind}の日だが、変更表に無い`);
    }
  }
}
console.log(`変更表: 資源 ${moves.filter((m) => m.kind === 'resource').length} 件・プラ ${moves.filter((m) => m.kind === 'plastic').length} 件 (地区×日付)。本来の収集日は全件早分かり表の収集日、同じ日の地区の漏れなし`);

// ── 3. 冬期の表 ──
const winterOf = new Map(WINTER.map((w) => [`${w.district}/${w.unit}`, w]));
for (const w of WINTER) if (!byDistrict.has(w.district)) throw new Error(`冬期の表の地区 ${w.district} が早分かり表に無い`);
for (const district of byDistrict.keys()) {
  if (!WINTER.some((w) => w.district === district)) throw new Error(`冬期の表に地区 ${district} が無い`);
}

// ── 4. ABR の読み ──
const abrPath = join(HERE, 'cache', 'abr-town.json');
if (!existsSync(abrPath)) throw new Error('cache/abr-town.json が無い (先に node fetch.mjs)');
const abr = JSON.parse(readFileSync(abrPath, 'utf8')).towns;
// 名前 (括弧・空白の前) が ABR の町字名とちょうど一致するときだけ読みを付ける。
// 「◯◯地区」「◯◯地区（その他の常会）」は自治振興会の地区で町字ではないので付けない。
// machiaza_id は付けない (表の行はごみ集積場の単位や町の一部を含み、町字全体と一致すると言えない)。
function areaOf(name) {
  if (/地区(（その他の常会）)?$/.test(name)) return { name };
  const base = name.replace(/（.*）$/, '').replace(/ .*$/, '');
  const kanas = [...new Set(abr.filter((t) => t.oaza === base).map((t) => t.kana).filter(Boolean))];
  if (kanas.length > 1) throw new Error(`ABR: ${base} の読みが複数 (${kanas.join(',')})`);
  return kanas.length ? { name, yomi: kanas[0] } : { name };
}

// ── 5. コースごと ──
const dates = periodDates(PERIOD);
const usedWinter = new Set();
const docs = [];
let totalAreas = 0;
for (const c of COURSES) {
  const row = byDistrict.get(c.district);
  if (!row) throw new Error(`course ${c.id}: 地区 ${c.district} が早分かり表に無い`);
  const group = row.groups.find((g) => g.key === c.group);
  if (!group) throw new Error(`course ${c.id}: ${c.district} に可燃の組 ${c.group} が無い`);
  let w = winterOf.get(`${c.district}/${c.unit}`);
  if (c.winterMissing) {
    // 冬期の表に行が無い常会: 1・2月の資源ごみ・プラスチックごみは不明 (斜線と同じ扱い)
    if (w) throw new Error(`course ${c.id}: winterMissing なのに冬期の表に ${c.district}/${c.unit} がある`);
    w = { resource: null, plastic: null, remark: '', missing: true };
  } else {
    if (!w) throw new Error(`course ${c.id}: 冬期の表に ${c.district}/${c.unit} が無い`);
    usedWinter.add(`${c.district}/${c.unit}`);
  }

  const res = parseNth(row.resource), pla = parseNth(row.plastic);
  const rules = [{ category: 'burnable', pattern: 'weekly', days: parseWeekly(group.burnable) }];
  for (const cat of RESOURCE_CATS) rules.push({ category: cat, pattern: 'monthly_nth', days: res.days, occurrences: res.occurrences });
  if (!c.noPlastic) rules.push({ category: 'plastic', pattern: 'monthly_nth', days: pla.days, occurrences: pla.occurrences });
  // 資源ごみの日にもプラスチックごみを出せる (sources.mjs の PLASTIC_ON_RESOURCE_DAY の根拠)
  if (PLASTIC_ON_RESOURCE_DAY) rules.push({ category: 'plastic', pattern: 'monthly_nth', days: res.days, occurrences: res.occurrences });
  rules.sort((a, b) => CAT_ORDER.indexOf(a.category) - CAT_ORDER.indexOf(b.category)); // 同じ品目の規則は push 順を保つ (安定ソート)

  const wRes = parseWinterCell(w.resource, { district: c.district, unit: c.unit, kind: '資源', remark: w.remark });
  const wPla = parseWinterCell(w.plastic, { district: c.district, unit: c.unit, kind: 'プラ', remark: w.remark });
  // 東野尻の 10 常会: 「通常どおり実施※」の ※ が常会ごとに 第１水・第３水 / 第１水 と書き分ける
  if (c.winterPlastic) {
    if (!(wPla.star && w.remark.includes('第１水'))) throw new Error(`course ${c.id}: winterPlastic の根拠の備考が無い`);
    const nth = { '1水3水': [1, 3], '1水': [1] }[c.winterPlastic];
    if (!nth) throw new Error(`course ${c.id}: winterPlastic ${c.winterPlastic} が読めない`);
    for (const mo of [1, 2]) wPla[mo] = { kind: 'nth', days: ['WE'], occurrences: nth };
  }
  // 江波: 冬期の表は「休止※」(※江波はプラのみの収集は通年なし)。ルールにプラを持たない
  if (c.noPlastic && !(w.remark || '').includes('江波はプラのみの収集は通年なし')) {
    throw new Error(`course ${c.id}: noPlastic の根拠の備考が無い`);
  }

  // 冬期セルの「変更」は年度の変更表と同じ移動であること
  for (const [kind, cell] of [['resource', wRes], ['plastic', wPla]]) {
    for (const mo of [1, 2]) {
      const v = cell[mo];
      if (v.kind !== 'moved') continue;
      if (!moves.some((m) => m.kind === kind && m.district === c.district && m.from === v.from && m.to === v.to)) {
        throw new Error(`course ${c.id}: 冬期の表の変更 ${v.from}→${v.to} が年度の変更表に無い`);
      }
    }
  }

  // その日に収集する品目を、一次ソースの文言どおりに組み立てる
  const desired = new Map(); // iso -> { cats:Set, why:string[] }
  const unknown = [];
  const labelOf = (kind) => (kind === 'resource' ? '資源ごみ' : 'プラスチックごみ');
  const kinds = c.noPlastic ? ['resource'] : ['resource', 'plastic'];
  for (const d of dates) {
    const why = [];
    const mo = Number(d.slice(5, 7));
    const on = { resource: hits(d, res), plastic: !c.noPlastic && hits(d, pla) };
    const normalOn = { ...on };
    // 年度の変更: 移動元を外し、移動先に足す
    for (const kind of kinds) {
      for (const m of moves.filter((x) => x.kind === kind && x.district === c.district)) {
        if (m.from === d) { on[kind] = false; why.push(`${labelOf(kind)}は ${m.to} に変更 (令和８年度ごみ収集日の休止及び変更について)`); }
        if (m.to === d) { on[kind] = true; why.push(`${labelOf(kind)}を ${m.from} から変更 (令和８年度ごみ収集日の休止及び変更について)`); }
      }
    }
    // 冬期 (令和9年1月・2月)
    if (d.startsWith('2027-') && (mo === 1 || mo === 2)) {
      for (const kind of kinds) {
        const v = (kind === 'resource' ? wRes : wPla)[mo];
        if (v.kind === 'off') {
          if (on[kind]) { on[kind] = false; why.push(`冬期 (${mo}月) は${labelOf(kind)}を休止 (冬期収集表)`); }
        } else if (v.kind === 'nth') {
          const winter = hits(d, v);
          if (on[kind] !== winter) {
            on[kind] = winter;
            why.push(`冬期 (${mo}月) の${labelOf(kind)}は第${v.occurrences.join('・')}${JA_OF[v.days[0]]}曜日に実施 (冬期収集表)`);
          }
        } else if (v.kind === 'unknown' && normalOn[kind] && w.missing) {
          // 冬期の表に行が無い常会 (鷹栖のその他の常会): 不明の区間にすると同じ日の燃えるごみまで消えるので、
          // その日は燃えるごみだけを載せ、資源ごみ・プラが不明なことを override と areas の note に書く (進行管理役のエージェントの判断。Kazumasa Utashiro の方針「分からない点は分からないまま注記する」に沿う。meta.yaml)
          if (on[kind]) {
            on[kind] = false;
            why.push(`冬期収集表の${c.district}地区には${c.unit}の行が無く、${mo}月に${labelOf(kind)}を実施するかは一次ソースから確定できない (燃えるごみだけを載せた)`);
          }
        } else if (v.kind === 'unknown' && normalOn[kind]) {
          unknown.push({
            from: d, to: d,
            reason: `冬期収集表で${c.unit}の${labelOf(kind)}の欄は斜線で、${mo}月に実施するか一次ソースから確定できない`,
          });
        }
        // normal / moved は何もしない (moved は年度の変更表で処理済み)
      }
    }
    const cats = new Set();
    if (rules.some((r) => r.category === 'burnable' && r.days.includes(dowOf(d)))) {
      if (burnableOff.has(d)) why.push(`燃えるごみは収集しない (${burnableOff.get(d)}。令和８年度ごみ収集日の休止及び変更について)`);
      else cats.add('burnable');
    }
    if (on.resource) {
      RESOURCE_CATS.forEach((x) => cats.add(x));
      if (PLASTIC_ON_RESOURCE_DAY) cats.add('plastic');
    }
    if (on.plastic) cats.add('plastic');
    desired.set(d, { cats, why });
  }

  // desired を rules + overrides で表す
  const overrides = [];
  const unk = new Set(unknown.map((u) => u.from));
  for (const d of dates) {
    if (unk.has(d)) continue;
    const want = desired.get(d).cats;
    const plain = new Set(categoriesOn(dateOf(d), rules, []));
    if (want.size === plain.size && [...want].every((x) => plain.has(x))) continue;
    const note = desired.get(d).why.join('。');
    if (!note) throw new Error(`course ${c.id} ${d}: 規則と違うのに理由が無い`);
    if (want.size === 0) { overrides.push({ date: d, cancelled: true, note }); continue; }
    const weekly = new Set(rules.filter((r) => r.pattern === 'weekly' && r.days.includes(dowOf(d))).map((r) => r.category));
    for (const x of weekly) if (!want.has(x)) throw new Error(`course ${c.id} ${d}: ${x} だけを止めて他を残す日は表せない`);
    const extra = CAT_ORDER.filter((x) => want.has(x) && !weekly.has(x));
    if (extra.length === 0) overrides.push({ date: d, category: null, note });
    else for (const x of extra) overrides.push({ date: d, category: x, note });
  }

  // 自己検証: 再展開が組み立てた日程と一致
  const re = expandRange(PERIOD, rules, overrides, unknown);
  for (const d of dates) {
    const got = (re.get(d) || []).slice().sort().join();
    const want = unk.has(d) ? '' : [...desired.get(d).cats].sort().join();
    if (got !== want) throw new Error(`course ${c.id} ${d}: 再展開 ${got} ≠ 組み立て ${want}`);
  }

  const areas = c.areas.map(areaOf);
  const notes = [
    c.note,
    w.missing ? `冬期収集表に${c.district}地区の${c.unit}の行が無いため、1月・2月に資源ごみ・プラスチックごみを収集するかは分からない (その月の資源ごみ・プラの日は載せていない。燃えるごみは載せている)` : null,
    w.remark && /会館前|集積場|集会場/.test(w.remark) ? `冬期 (1月・2月) の出し場所: ${w.remark.replace(/^\(※\)/, '')}` : null,
    PLASTIC_ON_RESOURCE_DAY ? PLASTIC_AREA_NOTE : null,
  ].filter(Boolean);
  if (notes.length) for (const a of areas) a.note = notes.join(' / ');
  const withYomi = areas.filter((x) => x.yomi).sort((x, y) => (x.yomi < y.yomi ? -1 : x.yomi > y.yomi ? 1 : 0));
  const noYomi = areas.filter((x) => !x.yomi);
  totalAreas += areas.length;

  docs.push(courseDoc({
    city: 'tonami',
    course: c.id,
    courseNameJa: c.unit === '全地区' ? `${c.district}地区` : `${c.district}地区 ${c.areas.join('・')}`,
    areas: [...withYomi, ...noYomi],
    period: PERIOD,
    source: {
      edition_ja: EDITION_JA,
      source_url: URLS.hayawakariPage,
      extracted_at: EXTRACTED_AT,
      extracted_by: MODEL,
      verified_by:
        `${MODEL} (早分かり表 (画像) を目視で転記し、令和８年度の休止・変更表と冬期収集表の文言を規則に重ねて実日付に落とした。` +
        '変更表の「本来の収集日」がすべて早分かり表の収集日であること、同じ日を収集日に持つ地区がすべて変更表に載っていることを確かめた。' +
        '詳細と未確認の点は meta.yaml)',
    },
    rules,
    overrides,
    unknownPeriods: unknown,
  }));
  console.log(`course ${c.id} (${c.district}/${c.unit}): areas ${areas.length} / overrides ${overrides.length} / unknown ${unknown.length}`);
}
for (const k of winterOf.keys()) if (!usedWinter.has(k)) throw new Error(`冬期の表の ${k} がどのコースにも使われていない`);
// 早分かり表の町がすべてどこかのコースに入っていること (出町・油田)
for (const row of HAYAWAKARI) {
  for (const g of row.groups) {
    for (const t of g.towns) {
      if (t === '全地区' || t === '下記以外の地区') continue;
      const want = t === '中村（全砺運輸横）' ? t : t;
      if (!COURSES.some((c) => c.district === row.district && c.group === g.key && c.areas.includes(want))) {
        throw new Error(`早分かり表 ${row.district} ${g.burnable} の ${t} がどのコースにも無い`);
      }
    }
  }
}

console.log(`generated ${writeCourses(OUTDIR, PERIOD, docs)} courses / ${totalAreas} areas`);
