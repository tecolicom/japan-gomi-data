// 片品村: 生成した course YAML の照合。
//
// 日程表と独立に日付を並べた資料は村から公開されていない。そこで次の 3 つで確かめる。
// それぞれ「生成と共有している入力・処理」と「見つけられない誤り」を書いておく。
//
//   A. 別の読み取り (blind-transcript.json) からの全日照合
//      別のエージェントが sources.mjs を見ずに画像から転記した表を、この verify の中で
//      schedule.mjs を使わずに (曜日と月内 n 回目を直接数えて) 全日に展開し、生成 YAML の
//      expandRange と (日付, 品目) の組で突き合わせる。行政区の並び (地区への割り当て) も比べる。
//      共有: 画像 PDF そのもの・祝日一覧・広報の年末年始表 (parse.mjs の parseYearend)・
//            「祝日は可燃のみ休み、月曜は収集、休日は不明」という解釈・列 → 語彙の対応 (COLUMN_MAP)。
//      見つけられない: 2 人が同じ字を同じに読み違えた場合、祝日の解釈そのものの誤り、語彙の割り当ての誤り。
//   B. 広報かたしな令和8年12月号の年末年始表 (12/29〜1/3 の 6 日) × 8 地区
//      「お休み」の日に収集が無いこと、12/30 (第5水曜) に収集が無いこと、
//      「通常の曜日どおり」の日に規則どおり収集があることを、生成 YAML の展開で確かめる。
//      共有: parseYearend (build と同じ関数で読む)。読み取りの誤りは見つけられない。
//   C. 一般廃棄物処理実施計画 (村の別の文書) の収集頻度
//      可燃「週２、３回」・カン「月２回」・その他「月２回」・ビン「月１回」・ペットボトルと古紙類「月１回」を、
//      生成 YAML の月ごと・週ごとの回数と比べる。曜日の取り違え (火⇔木) は回数が変わらないので見つけられない。
//
// 使い方: node verify.mjs            照合のみ
//         node verify.mjs --mutate   照合に加えて、欄ごとの改竄が検出されることを確かめる
import { readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as yamlParse } from 'yaml';
import { expandRange, periodDates } from '../../_lib/schedule.mjs';
import { ruleOfThreePct } from '../../_lib/verify.mjs';
import { findPython } from '../../_lib/python.mjs';
import { parseHolidays, parseYearend } from './parse.mjs';
import { CACHE, FILES, PERIOD, FISCAL_YEAR, YEAREND_PAGE, COLUMN_MAP } from './sources.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const DIR = join(HERE, `../../../municipalities/gunma/katashina-vill/${PERIOD}`);

const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const JA = { 日: 'SU', 月: 'MO', 火: 'TU', 水: 'WE', 木: 'TH', 金: 'FR', 土: 'SA' };
const ymd = (iso) => iso.split('-').map(Number);
const dowOf = (iso) => { const [y, m, d] = ymd(iso); return DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]; };
const nthOf = (iso) => Math.floor((ymd(iso)[2] - 1) / 7) + 1;
const zen = (s) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));

const pyText = (file, page) => execFileSync(findPython(['pdfplumber']),
  [join(HERE, 'page_text.py'), join(CACHE, file), String(page)], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });

// ── 共有の入力 ──
const dates = periodDates(PERIOD);
const holidays = parseHolidays(readFileSync(join(CACHE, FILES.holiday)));
const yearend = parseYearend(pyText(FILES.yearend, YEAREND_PAGE), FISCAL_YEAR);
const yeByDate = new Map(yearend.rows.map((r) => [r.date, r]));

// ── A の期待値: 別の読み取りから、schedule.mjs を使わずに全日を組み立てる ──
const blind = JSON.parse(readFileSync(join(HERE, 'blind-transcript.json'), 'utf8'));
function expectedFromBlind() {
  const fn = blind.table_footnotes.map((l) => {
    const m = /^※(.+)の(.)曜日は(.+)月のみの収集となります。$/.exec(zen(l));
    if (!m) throw new Error(`blind: 脚注が読めない "${l}"`);
    return { districts: m[1].split('、'), day: JA[m[2]], months: m[3].split('・').map(Number) };
  });
  const nthCell = (s) => {
    const m = /^第(\d)(?:・第(\d))?(.)曜$/.exec(zen(s));
    if (!m) throw new Error(`blind: 第n が読めない "${s}"`);
    return { day: JA[m[3]], occ: [m[1], m[2]].filter(Boolean).map(Number) };
  };
  const resM = /^毎月第(\d)(.)曜日$/.exec(zen(blind.resource_heading));
  if (!resM) throw new Error(`blind: 資源の見出しが読めない "${blind.resource_heading}"`);
  const resDates = new Set(blind.resource_dates.map((s) => {
    const [mo, d] = s.split('/').map(Number);
    return `${mo >= 4 ? FISCAL_YEAR : FISCAL_YEAR + 1}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }));
  const out = new Map();
  for (const row of blind.station_table) {
    const course = row['地区'].replace('区', '');
    const burn = row['可燃ゴミ'].split('・').map((t) => {
      const lim = t.startsWith('※');
      const day = JA[t.replace('※', '')];
      if (!day) throw new Error(`blind: 曜日が読めない "${t}"`);
      if (!lim) return { day, months: null };
      const f = fn.find((x) => x.day === day && x.districts.includes(row['地区']));
      if (!f) throw new Error(`blind: ${row['地区']} の ※ に脚注が無い`);
      return { day, months: f.months };
    });
    const can = nthCell(row['カン・その他']), bin = nthCell(row['ビン']);
    const exp = new Map();
    for (const d of dates) {
      const w = dowOf(d), mo = ymd(d)[1], n = nthOf(d);
      const cats = [];
      if (burn.some((b) => b.day === w && (!b.months || b.months.includes(mo)))) cats.push(...COLUMN_MAP.burnable);
      if (can.day === w && can.occ.includes(n)) cats.push(...COLUMN_MAP.can);
      if (bin.day === w && bin.occ.includes(n)) cats.push(...COLUMN_MAP.bin);
      if (resDates.has(d)) cats.push(...COLUMN_MAP.resource);
      if (!cats.length) continue;
      // 年末年始 (広報) と祝日 (日程表の注意書き)
      const ye = yeByDate.get(d);
      if (ye && ye.status !== 'normal') continue;
      if (!ye && holidays.has(d) && cats.includes('burnable') && w !== 'MO') {
        if (holidays.get(d) === '休日') continue; // 生成側は「不明」。展開に載らないのは同じ
        const rest = cats.filter((c) => !COLUMN_MAP.burnable.includes(c));
        if (!rest.length) continue;
        cats.splice(0, cats.length, ...rest);
      }
      exp.set(d, cats.sort());
    }
    out.set(course, { exp, towns: row['行政区'], resRule: { day: JA[resM[2]], n: Number(resM[1]) } });
  }
  // 資源の見出しと日付の列が、この読み取りの中でも一致すること
  const resRule = [...out.values()][0].resRule;
  const fromRule = dates.filter((d) => dowOf(d) === resRule.day && nthOf(d) === resRule.n);
  if (fromRule.join() !== [...resDates].join()) throw new Error('blind: 資源の見出しと日付の列が一致しない');
  return out;
}

// ── C: 実施計画の収集頻度 ──
function frequencies() {
  const t = pyText(FILES.jisshi, 0);
  const get = (re, label) => { const m = re.exec(t); if (!m) throw new Error(`実施計画: ${label} の頻度が見つからない`); return m; };
  const burn = get(/燃えるごみ 週([０-９])、([０-９])回/, '燃えるごみ');
  const can = get(/カン 月([０-９])回/, 'カン');
  const other = get(/\nその他 月([０-９])回/, 'その他');
  const ikibin = get(/生きビン 月([０-９])回/, '生きビン');
  const sonotabin = get(/その他ビン 月([０-９])回/, 'その他ビン');
  const pet = get(/ペットボトル 月([０-９])回/, 'ペットボトル');
  const paper = get(/新聞紙 月([０-９])回/, '新聞紙');
  if (ikibin[1] !== sonotabin[1]) throw new Error('実施計画: ビン 2 種の頻度が違う');
  return {
    burnPerWeek: [Number(zen(burn[1])), Number(zen(burn[2]))],
    perMonth: {
      beverage_can: Number(zen(can[1])), non_burnable: Number(zen(other[1])),
      glass_bottle: Number(zen(ikibin[1])), pet_bottle: Number(zen(pet[1])), paper: Number(zen(paper[1])),
    },
  };
}

function loadDocs() {
  return readdirSync(DIR).filter((f) => /^course-.*\.yaml$/.test(f)).sort()
    .map((f) => yamlParse(readFileSync(join(DIR, f), 'utf8')));
}

// docs → 照合ごとの不一致件数 { A, B, C, areas }
function check(docs, expectedA, freq, { quiet = false } = {}) {
  const log = (...a) => { if (!quiet) console.log(...a); };
  const res = { A: 0, B: 0, C: 0, areas: 0, pairs: 0, days: 0 };
  if (docs.length !== expectedA.size) { res.A++; log(`A: コース数 ${docs.length} / 読み取り ${expectedA.size}`); }
  for (const doc of docs) {
    const { metadata, rules, overrides = [], unknown_periods: unknown = [] } = doc;
    const got = expandRange(metadata.period, rules, overrides, unknown);
    const e = expectedA.get(metadata.course);
    if (!e) { res.A++; log(`A: course ${metadata.course} が読み取りに無い`); continue; }
    // A: 全日 (日付, 品目) の組
    const keys = new Set([...got.keys(), ...e.exp.keys()]);
    for (const d of keys) {
      const g = (got.get(d) || []).slice().sort().join(), x = (e.exp.get(d) || []).join();
      if (g !== x) { res.A++; if (res.A <= 5) log(`A: course ${metadata.course} ${d}: 生成 [${g}] / 読み取り [${x}]`); }
    }
    res.pairs += [...e.exp.values()].reduce((n, c) => n + c.length, 0);
    res.days += e.exp.size;
    // A: 行政区 (並びは読みの順に変わるので集合で比べる)
    const names = metadata.areas.map((a) => a.name).sort().join(), want = e.towns.slice().sort().join();
    if (names !== want) { res.areas++; log(`A: course ${metadata.course} の行政区 [${names}] / 読み取り [${want}]`); }
    // B: 広報の年末年始表
    for (const r of yearend.rows) {
      const cats = got.get(r.date) || [];
      const rulesOnly = expandRange(metadata.period, rules, [], []).get(r.date) || [];
      if (r.status === 'off' && cats.length) { res.B++; log(`B: course ${metadata.course} ${r.date} は広報で休みだが [${cats}]`); }
      if (r.status === 'blank' && cats.length) { res.B++; log(`B: course ${metadata.course} ${r.date} は広報で収集なしだが [${cats}]`); }
      if (r.status === 'normal' && cats.join() !== rulesOnly.join()) { res.B++; log(`B: course ${metadata.course} ${r.date} は通常どおりのはずが [${cats}] (規則 [${rulesOnly}])`); }
    }
    // C: 月ごとの回数 (月の全日が展開に載る月だけ)・週ごとの可燃の回数 (祝日・不明・年末年始を含まない週だけ)
    const months = [...new Set(dates.map((d) => d.slice(0, 7)))];
    for (const [cat, n] of Object.entries(freq.perMonth)) {
      for (const mo of months) {
        const k = [...got].filter(([d, c]) => d.startsWith(mo) && c.includes(cat)).length;
        if (k !== n) { res.C++; log(`C: course ${metadata.course} ${mo} ${cat} が ${k} 回 (計画は月${n}回)`); }
      }
    }
    for (let i = 0; i + 7 <= dates.length; i++) {
      if (dowOf(dates[i]) !== 'MO') continue;
      const week = dates.slice(i, i + 7);
      if (week.some((d) => holidays.has(d) || yeByDate.has(d))) continue;
      const k = week.filter((d) => (got.get(d) || []).includes('burnable')).length;
      if (k < freq.burnPerWeek[0] || k > freq.burnPerWeek[1]) {
        res.C++; log(`C: course ${metadata.course} ${week[0]} の週の可燃が ${k} 回 (計画は週${freq.burnPerWeek.join('、')}回)`);
      }
    }
  }
  return res;
}

const expectedA = expectedFromBlind();
const freq = frequencies();
const docs = loadDocs();
const r = check(docs, expectedA, freq);
console.log(`A 別の読み取り: ${docs.length} コース × ${dates.length} 日。収集日 ${r.days} 日・(日付, 品目) の組 ${r.pairs} で不一致 ${r.A}。行政区の割り当て不一致 ${r.areas}`);
console.log(`B 広報の年末年始表: ${yearend.rows.length} 日 × ${docs.length} コース = ${yearend.rows.length * docs.length} 日枠で不一致 ${r.B}`);
console.log(`C 実施計画の収集頻度: 不一致 ${r.C}`);
if (r.A || r.B || r.C || r.areas) throw new Error('照合で不一致');
// 確率的信頼度: 一次ソースの区分で数える (8 地区 × 表の 3 列 + 資源 1 列 = 32 セル)
console.log(`OK: 表のセル 32 (8 地区 × 可燃・カン/その他・ビン・資源) ゼロ不一致 → 95% 信頼で読み違い <${ruleOfThreePct(32)}/セル`);

// ── 改竄試験: 欄ごとに 1 つずつ書き換え、どの照合で落ちるかを見る ──
if (process.argv.includes('--mutate')) {
  const clone = () => JSON.parse(JSON.stringify(docs));
  const by = (ds, c) => ds.find((d) => d.metadata.course === c);
  const rule = (doc, cat, i = 0) => doc.rules.filter((x) => x.category === cat)[i];
  const mutations = [
    ['1区 可燃の 2 つ目の曜日 金→木', (ds) => { rule(by(ds, '1'), 'burnable').days[1] = 'TH'; }],
    ['3区 可燃の 1 つ目の曜日 月→水', (ds) => { rule(by(ds, '3'), 'burnable').days[0] = 'WE'; }],
    ['5区 可燃の金曜を消す', (ds) => { rule(by(ds, '5'), 'burnable').days.pop(); }],
    ['6区 金曜 (7〜9月のみ) を 1 日消す', (ds) => { rule(by(ds, '6'), 'burnable', 1).dates.pop(); }],
    ['7区 金曜 (7〜9月のみ) に 10 月の金曜を 1 日足す', (ds) => { rule(by(ds, '7'), 'burnable', 1).dates.push('2026-10-02'); }],
    ['2区 カンの第n 1・3→1・4', (ds) => { rule(by(ds, '2'), 'beverage_can').occurrences = [1, 4]; }],
    ['4区 その他 (同日品目の片方) を消す', (ds) => { const d = by(ds, '4'); d.rules = d.rules.filter((x) => x.category !== 'non_burnable'); }],
    ['8区 ビンの第n 3→2', (ds) => { rule(by(ds, '8'), 'glass_bottle').occurrences = [2]; }],
    ['5区 ペットボトルを消す', (ds) => { const d = by(ds, '5'); d.rules = d.rules.filter((x) => x.category !== 'pet_bottle'); }],
    ['1区 古紙類の第n 4→3', (ds) => { rule(by(ds, '1'), 'paper').occurrences = [3]; }],
    ['3区 祝日休止 (5/5) を消す', (ds) => { const d = by(ds, '3'); d.overrides = d.overrides.filter((o) => o.date !== '2026-05-05'); }],
    ['8区 平日 (2026-06-04 木) に休止を足す', (ds) => { by(ds, '8').overrides.push({ date: '2026-06-04', cancelled: true }); }],
    ['2区 元日の休止を消す', (ds) => { const d = by(ds, '2'); d.overrides = d.overrides.filter((o) => o.date !== '2027-01-01'); }],
    ['6区 12/31 (木) に休止を足す', (ds) => { by(ds, '6').overrides.push({ date: '2026-12-31', cancelled: true }); }],
    ['1区 9/22 の不明区間を外す', (ds) => { delete by(ds, '1').unknown_periods; }],
    ['行政区「針山」を 3区から 4区へ移す', (ds) => {
      const a = by(ds, '3').metadata.areas, i = a.findIndex((x) => x.name === '針山');
      by(ds, '4').metadata.areas.push(...a.splice(i, 1));
    }],
  ];
  let missed = 0;
  console.log('\n改竄試験:');
  for (const [label, fn] of mutations) {
    const ds = clone();
    fn(ds);
    if (JSON.stringify(ds) === JSON.stringify(docs)) throw new Error(`改竄が空振り: ${label}`);
    const m = check(ds, expectedA, freq, { quiet: true });
    const hit = ['A', 'B', 'C', 'areas'].filter((k) => m[k]).map((k) => `${k === 'areas' ? 'A(行政区)' : k}:${m[k]}`);
    if (!hit.length) missed++;
    console.log(`  ${hit.length ? '検出' : '未検出'}  ${label}  ${hit.join(' ')}`);
  }
  if (missed) throw new Error(`改竄 ${missed} 件が検出されない`);
  console.log(`改竄 ${mutations.length} 通りすべて検出`);
}
