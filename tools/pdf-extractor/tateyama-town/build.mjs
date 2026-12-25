// 立山町: 町全体のカレンダー PDF 1 本 + 毎月収集の集落一覧 → course YAML (19 コース)。
//
// meta.yaml / taxonomy.yaml は生成しない (手書きが正典)。ここが書くのは course-*.yaml だけ。
//
// 日程は暦のマス (日付ごとの札と地区の名前) から作る。町の名前 (sources.mjs の UNITS) を
// 見出しの区域表・プラの表・集落一覧と突き合わせ、名前ごとに 365 日の区分を読み、
// 同じ日程の名前を 1 コースにまとめて、規則 (weekly / monthly_nth / monthly_specific) と休みに畳む。
// 畳んだ規則を全日に展開し直したものが、暦から読んだ日程と一致することを確かめる。
//
// 使い方: node fetch.mjs && EXTRACTED_AT=YYYY-MM-DD node build.mjs
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { periodDates, categoriesOn, expandRange } from '../../_lib/schedule.mjs';
import { classifyRules } from '../../_lib/classify.mjs';
import { courseDoc, writeCourses } from '../../_lib/emit.mjs';
import { findPython } from '../../_lib/python.mjs';
import { downloadAbr, parseAbrCsv } from '../../_lib/abr.mjs';
import { readDays, plasticColumns, areaList } from './parse.mjs';
import {
  CACHE, RESEARCH, PERIOD, EDITION_JA, PDF_URL, CALENDAR, VILLAGE_LIST, WAKEKATA, PAGES_HTML, KINDS, VOCAB, CAT_ORDER, UNITS, COURSES,
  P2, NOTICE_WHY, NOTICE_MONTHLY,
} from './sources.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUTDIR = join(HERE, '../../../municipalities/toyama/tateyama-town');
const LG_CODE = '163236';
const MODEL = 'claude-opus-5-5';
const WD = ['日', '月', '火', '水', '木', '金', '土'];

const EXTRACTED_AT = process.env.EXTRACTED_AT;
if (!EXTRACTED_AT) throw new Error('EXTRACTED_AT を環境変数で渡す (Date.now は使わない)');

const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sorted = (a) => [...a].sort();

// ── 1. 資料が読んだときの版か ──
for (const s of [CALENDAR, VILLAGE_LIST, WAKEKATA, ...PAGES_HTML]) {
  const h = sha(readFileSync(join(RESEARCH, s.file)));
  if (h !== s.sha256) throw new Error(`${s.file} が読んだときと違う (sha256 ${h})。UNITS と STRAY を見直してから SHA を更新する`);
}

// ── 2. PDF を読む (テキスト層) ──
const py = findPython(['pdfplumber']);
const read = JSON.parse(execFileSync(py, ['-I', join(HERE, 'calendar.py'),
  join(RESEARCH, CALENDAR.file), join(RESEARCH, VILLAGE_LIST.file)], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));
const { pages, villages } = read;
for (const p of pages) {
  if (!p.title.includes('立山町ごみ・資源物収集カレンダー')) throw new Error(`表題が違う: ${p.title}`);
}
if (!eq(pages[0].header, pages[1].header)) throw new Error('2 ページの見出しの表が違う');
const head = pages[0].header;
if (head.burn_days_A !== '月曜日と木曜日' || head.burn_days_B !== '火曜日と金曜日') {
  throw new Error(`可燃の曜日が想定と違う: A ${head.burn_days_A} / B ${head.burn_days_B}`);
}
if (!head.plastic_title.startsWith('プラスチック・紙容器包装')) throw new Error(`プラの見出し: ${head.plastic_title}`);

// ── 3. 町の名前 (UNITS) を見出し・集落一覧と突き合わせる ──
const listA = areaList(head.area_A), listB = areaList(head.area_B);
const byName = new Map();
for (const u of UNITS) {
  if (byName.has(u.name)) throw new Error(`UNITS に ${u.name} が 2 つ`);
  if (!COURSES[u.course]) throw new Error(`${u.name}: コース ${u.course} の名前が無い`);
  byName.set(u.name, u);
}
for (const [label, list] of [['A', listA], ['B', listB]]) {
  for (const n of list) {
    const u = byName.get(n);
    if (!u) throw new Error(`区域表 ${label} の「${n}」が UNITS に無い`);
    if (u.src !== label || u.burn !== label) throw new Error(`「${n}」は区域表 ${label} に載るが UNITS は src ${u.src} / burn ${u.burn}`);
  }
}
for (const u of UNITS.filter((x) => x.src === 'A' || x.src === 'B')) {
  if (!(u.src === 'A' ? listA : listB).includes(u.name)) throw new Error(`UNITS の ${u.name} が区域表 ${u.src} に無い`);
}
// 集落一覧
if (villages.title !== '毎月第４水曜日に不燃物・小型家電の収集を行う集落一覧' || !villages.text.includes('R6.10.17現在')) {
  throw new Error(`集落一覧の表題・日付が違う: ${villages.title}`);
}
const villageChiku = new Map();
for (const [chiku, names] of villages.groups) {
  for (const n0 of names) {
    const n = n0.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
    if (villageChiku.has(n)) throw new Error(`集落一覧に ${n} が 2 つ`);
    villageChiku.set(n, chiku);
  }
}
for (const [n, chiku] of villageChiku) {
  const u = byName.get(n);
  if (!u) throw new Error(`集落一覧の ${n} が UNITS に無い`);
  if (!u.monthly || u.chiku !== chiku) throw new Error(`${n}: 集落一覧では ${chiku} の毎月収集、UNITS は chiku ${u.chiku} / monthly ${u.monthly}`);
}
for (const u of UNITS.filter((x) => x.monthly)) if (!villageChiku.has(u.name)) throw new Error(`UNITS の毎月収集 ${u.name} が集落一覧に無い`);
for (const u of UNITS.filter((x) => x.src === 'list')) if (u.src === 'list' && (listA.includes(u.name) || listB.includes(u.name))) throw new Error(`${u.name} は区域表にも載る`);
// プラ・紙容器の表
const pcols = plasticColumns(head);
const plasticWd = new Map();
for (const [wd, names] of Object.entries(pcols)) {
  for (const n of names) {
    if (plasticWd.has(n)) throw new Error(`プラの表に ${n} が 2 つ`);
    plasticWd.set(n, WD.indexOf(wd));
  }
}
for (const u of UNITS) if (u.plastic !== null && !plasticWd.has(u.plastic)) throw new Error(`${u.name}: プラの表に「${u.plastic}」が無い`);
for (const n of plasticWd.keys()) if (!UNITS.some((u) => u.plastic === n)) throw new Error(`プラの表の「${n}」に当たる名前が UNITS に無い`);

// ── 4. 暦のマス ──
const dates = periodDates(PERIOD);
const days = readDays(pages, dates);
// マスのプラの名前 (五百石A など) は、見出しのその曜日の列の名前から括弧書きの集落を除いたもの
const cellPlastic = (wd) => pcols[WD[wd]].filter((n) => !n.startsWith('（'))
  .map((n) => n.replace(/^五百石\(([ＡＢ])区域\)$/, (_, x) => `五百石${x === 'Ａ' ? 'A' : 'B'}`));
const allChiku = new Set(UNITS.map((u) => u.chiku).filter(Boolean));
const recycleSets = new Set(), nonburnSets = new Set();
for (const [iso, { wd, cell }] of days) {
  const L = cell.labels;
  if (cell.off) continue;
  if (L.burnA && ![1, 4].includes(wd)) throw new Error(`${iso}: 可燃Ａ が${WD[wd]}曜`);
  if (L.burnB && ![2, 5].includes(wd)) throw new Error(`${iso}: 可燃Ｂ が${WD[wd]}曜`);
  if ([1, 4].includes(wd) !== Boolean(L.burnA) || [2, 5].includes(wd) !== Boolean(L.burnB)) throw new Error(`${iso}: 可燃の札が曜日と合わない`);
  if ([1, 2, 3, 4, 5].includes(wd) !== Boolean(L.plastic_paper)) throw new Error(`${iso}: プラ・紙容器の札が${WD[wd]}曜に${L.plastic_paper ? 'ある' : '無い'}`);
  if (L.plastic_paper && !L.plastic_paper.off && !eq(sorted(L.plastic_paper.names), sorted(cellPlastic(wd)))) {
    throw new Error(`${iso}: プラの名前 [${L.plastic_paper.names}] が見出しの${WD[wd]}曜の列 [${cellPlastic(wd)}] と違う`);
  }
  for (const k of ['recycle', 'non_burnable']) {
    if (!L[k]) continue;
    if (wd !== 3) throw new Error(`${iso}: ${KINDS[k].ja} が${WD[wd]}曜`);
    if (L[k].off) continue;
    for (const n of L[k].names) if (!allChiku.has(n) && n !== '毎月収集地区') throw new Error(`${iso}: ${KINDS[k].ja}の名前「${n}」が地区に無い`);
    (k === 'recycle' ? recycleSets : nonburnSets).add(sorted(L[k].names).join('・'));
  }
}
// リサイクルは全地区が 2 組のどちらかに 1 回ずつ。不燃の隔月は全地区が 4 組のどれかに 1 回ずつ
const coverOnce = (sets, label) => {
  const seen = new Map();
  for (const s of sets) for (const n of s.split('・')) if (n !== '毎月収集地区') seen.set(n, (seen.get(n) || 0) + 1);
  for (const c of allChiku) if (seen.get(c) !== 1) throw new Error(`${label}: 地区 ${c} が ${seen.get(c) || 0} 組に出る`);
};
coverOnce(recycleSets, 'リサイクル');
coverOnce(nonburnSets, '不燃物・小型家電');

// ── 5. 名前ごとに 365 日の区分を読む ──
function eventsOf(u) {
  const ev = new Map();
  for (const [iso, { wd, cell }] of days) {
    const ks = [];
    const L = cell.labels;
    if (!cell.off) {
      if (u.burn && L[u.burn === 'A' ? 'burnA' : 'burnB'] && !L[u.burn === 'A' ? 'burnA' : 'burnB'].off) ks.push('burnable');
      if (u.plastic && plasticWd.get(u.plastic) === wd && L.plastic_paper && !L.plastic_paper.off) ks.push('plastic_paper');
      if (u.chiku && L.recycle && !L.recycle.off && L.recycle.names.includes(u.chiku)) ks.push('recycle');
      if (u.chiku && L.non_burnable && !L.non_burnable.off
        && L.non_burnable.names.includes(u.monthly ? '毎月収集地区' : u.chiku)) ks.push('non_burnable');
    }
    ev.set(iso, ks);
  }
  return ev;
}
// 休みの日の注記: その日のマスの「収集休」
function offNote(iso) {
  const { cell } = days.get(iso);
  if (cell.off) return 'カレンダーのマスに「収集休」(この日はすべての区分が休み)';
  const ks = Object.entries(cell.labels).filter(([, l]) => l.off).map(([k]) => KINDS[k]?.ja ?? k);
  if (!ks.length) throw new Error(`${iso}: 休みの日なのにマスに「収集休」が無い`);
  return `カレンダーのマスに「${ks.join('・')} 収集休」`;
}
const offKinds = (iso) => {
  const { cell } = days.get(iso);
  return cell.off ? Object.keys(KINDS) : Object.entries(cell.labels).filter(([, l]) => l.off).map(([k]) => k);
};

// ── 6. ABR (読みだけを使う。地区・区・集落は住所の町字と範囲が同じとは限らないので machiaza_id は付けない) ──
const { csvPath } = await downloadAbr({ pref: '16', cacheDir: CACHE });
const abr = parseAbrCsv(readFileSync(csvPath, 'utf8'), LG_CODE).filter((t) => t.chome_number === null);
const yomiOf = new Map();
for (const t of abr) {
  if (!t.kana) continue;
  if (yomiOf.has(t.oaza) && yomiOf.get(t.oaza) !== t.kana) throw new Error(`ABR: ${t.oaza} の読みが 2 通り`);
  yomiOf.set(t.oaza, t.kana);
}
if (yomiOf.size < 50) throw new Error(`ABR の立山町の町字が ${yomiOf.size} 件しか無い`);
// 読みは ABR の同じ名前の町字から。「五百石1区」は五百石の読みに番号を添える (滑川の「常盤町1区」と同じ形)。
// 名前の後ろの括弧書き (「横江（高野）」の地区名など) は外して引く。見つからなければ読みは付けない (推測しない)
function yomi(name) {
  const m = /^五百石(\d+)区/.exec(name);
  if (m) return yomiOf.has('五百石') ? `${yomiOf.get('五百石')}${m[1]}` : null;
  return yomiOf.get(name.replace(/（[^）]*）$/, '')) ?? null;
}

// ── 7. コースにまとめ、規則に畳み、展開し直して照らす ──
// コースの全部の名前に当てはまる文は meta.yaml の notices に 1 回だけ書き、ここでは付けない
const BASE_NOTE = (u) => {
  if (NOTICE_MONTHLY.test(COURSES[u.course])) {
    if (!u.monthly || u.why !== P2 || u.excluded || u.unknown) throw new Error(`${u.name}: notices の文が当てはまらない`);
    return '';
  }
  const parts = [];
  if (u.monthly) parts.push('不燃物・小型家電は毎月第4水曜 (集落一覧 R6.10.17 時点)');
  if (u.excluded) parts.push(`不燃物・小型家電を毎月第4水曜に出す集落 (${u.excluded}) は別のコース`);
  if (u.unknown) parts.push(u.unknown);
  if (u.why && u.why !== NOTICE_WHY[u.course]) parts.push(u.why);
  return parts.join('。');
};
const courseIds = [...new Set(UNITS.map((u) => u.course))].sort();
const sigs = new Map();
const docs = [];
let totalAreas = 0, totalYomi = 0;
for (const id of courseIds) {
  const units = UNITS.filter((u) => u.course === id);
  const evs = units.map(eventsOf);
  const key = JSON.stringify([...evs[0]]);
  for (let i = 1; i < units.length; i++) {
    if (JSON.stringify([...evs[i]]) !== key) throw new Error(`コース ${id}: ${units[0].name} と ${units[i].name} の日程が違う`);
  }
  if (sigs.has(key)) throw new Error(`コース ${id} と ${sigs.get(key)} の日程が同じ`);
  sigs.set(key, id);

  // 区分 → 語彙
  const events = new Map([...evs[0]].map(([iso, ks]) => [iso, ks.flatMap((k) => VOCAB[k])]));
  const { rules, stopDays } = classifyRules({ dates, events, catOrder: CAT_ORDER, foldMonthlyNth: true, nthDeviationMax: 0 });
  const overrides = [];
  for (const iso of stopDays) {
    const d = new Date(iso + 'T00:00:00');
    const cats = categoriesOn(d, rules, []);
    if (!cats.length) continue;
    // 規則でこの日にある区分が、すべてマスで「収集休」の区分であること
    const offs = offKinds(iso);
    for (const c of cats) {
      const k = Object.keys(VOCAB).find((x) => VOCAB[x].includes(c));
      if (!offs.includes(k)) throw new Error(`コース ${id} ${iso}: 規則で ${c} があるが、マスの「収集休」は [${offs}]`);
    }
    overrides.push({ date: iso, cancelled: true, note: offNote(iso) });
  }
  // 展開し直して、暦から読んだ日程と全日一致
  const re = expandRange(PERIOD, rules, overrides, []);
  for (const iso of dates) {
    const got = sorted(re.get(iso) || []).join(), want = sorted(events.get(iso)).join();
    if (got !== want) throw new Error(`コース ${id} ${iso}: 規則+休み [${got}] / 暦 [${want}]`);
  }

  const areas = units.map((u) => {
    const a = { name: u.name };
    const y = yomi(u.name);
    if (y) { a.yomi = y; totalYomi++; }
    const note = BASE_NOTE(u);
    if (note) a.note = note;
    return a;
  });
  totalAreas += areas.length;
  const withYomi = areas.filter((x) => x.yomi).sort((x, y) => (x.yomi < y.yomi ? -1 : x.yomi > y.yomi ? 1 : 0));
  docs.push(courseDoc({
    city: 'tateyama-town',
    course: id,
    courseNameJa: COURSES[id],
    areas: [...withYomi, ...areas.filter((x) => !x.yomi)],
    period: PERIOD,
    source: {
      edition_ja: EDITION_JA,
      source_url: PDF_URL(CALENDAR.file),
      extracted_at: EXTRACTED_AT,
      extracted_by: MODEL,
      verified_by:
        `${MODEL} (暦のマスの札と地区名を 365 日すべて読み、町の名前を見出しの区域表・プラの表・毎月収集の集落一覧と突き合わせて日程を作り、` +
        '畳んだ規則を展開し直して全日一致を確かめた。見出しの規則と、目で読んだ見本とも照合。詳細は meta.yaml)',
    },
    rules,
    overrides,
  }));
  const cnt = [...re.values()].length;
  console.log(`course ${id} (${COURSES[id]}): areas ${areas.length} / rules ${rules.map((r) => `${r.category}:${r.pattern}`).join(' ')} / overrides ${overrides.length} / 収集日 ${cnt}`);
}
console.log(`generated ${writeCourses(OUTDIR, PERIOD, docs)} courses / ${totalAreas} areas (yomi ${totalYomi})`);
