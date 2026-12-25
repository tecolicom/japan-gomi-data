// 南砺市: 生成した course YAML の照合。
//
// 市は PDF と別に日付を並べた資料を公開していない。そこで次の 3 つで確かめる。
// それぞれ「生成と共有している入力・処理」と「見つけられない誤り」を書いておく。
//
//   A. 凡例との照合 (全 54 コース)
//      PDF の凡例・表の見出し (「第2・第4火曜」「第3木曜日」「月・金/週」など) をここに書き起こし、
//      生成 YAML の rules (曜日・月内 n 回目) と品目ごとに突き合わせる。build は rules を
//      カレンダーの実日付から多数決で決めるので、凡例とは独立に決まる。
//      共有: 記号 → 品目の対応 (資源ごみ = びん・缶・ペットボトル・紙製容器包装・プラ)、
//            地区 → 組の対応 (sources.mjs)、福野の燃えるごみの曜日 (地区名一覧の書き起こし)。
//      見つけられない: 規則どおりでない日 (overrides) の誤り。
//   B. ★注記との照合
//      カレンダーの★注記 (「6日のAは7日に収集します」「29日まで収集します」など) を書き起こし、
//      生成 YAML の展開で、移した先にその品目があり、元の日に無いこと、年末年始・休みの日に収集が無いことを確かめる。
//      共有: 記号 → 品目・組の対応。見つけられない: 注記の無い振替・休み。
//   C. 目視転記との照合 (pdf-samples.json)
//      PDF を画像にして 8 か月分を目で読んだセル (色と記号) と、福光の表の 12 月の列を、
//      生成 YAML の展開と日ごとに突き合わせる。extract.py の座標・色の読み取りとは独立。
//      共有: 記号・色 → 品目・組の対応。見つけられない: 見本にしていない月の読み違い。
//
// 使い方: node verify.mjs            照合のみ
//         node verify.mjs --mutate   照合に加えて、欄ごとの改竄が検出されることを確かめる
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse as yamlParse } from 'yaml';
import { expandRange } from '../../_lib/schedule.mjs';
import { ruleOfThreePct } from '../../_lib/verify.mjs';
import { HERE, OUTDIR, PERIOD, LABELS, COURSES, FUKUMITSU, FUKUMITSU_RES_DIFF, FUKUMITSU_RES_SAME } from './sources.mjs';

const DIR = join(OUTDIR, PERIOD);
const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const dowOf = (iso) => { const [y, m, d] = iso.split('-').map(Number); return DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]; };
const RES = ['plastic', 'pet_bottle', 'glass_bottle', 'beverage_can', 'paper'];
const NB_RES = ['non_burnable', ...RES];
const isoOf = (month, d) => `${month}-${String(d).padStart(2, '0')}`;

const docs = readdirSync(DIR).filter((f) => f.endsWith('.yaml')).sort()
  .map((f) => yamlParse(readFileSync(join(DIR, f), 'utf8')));

// コース id → 地域・燃えるごみ・組
function courseInfo(id) {
  const c = COURSES.find((x) => x.id === id);
  if (c) return { region: c.region, burn: c.burn, group: c.group };
  const f = FUKUMITSU.find((x) => x[0] === id);
  if (f) return { region: 'fukumitsu', burn: f[1], group: f[2] };
  const m = /^fukuno-([a-z]+)-([ab])$/.exec(id);
  if (m) return { region: 'fukuno', burn: m[1].toUpperCase().match(/../g), group: m[2] };
  throw new Error(`知らないコース ${id}`);
}

// ── A. 凡例 (PDF の凡例・表の見出しの書き起こし) ──
// [品目, 曜日, 月内 n 回目] の組。毎週は n = 'w'
const W = (cats, days) => cats.flatMap((c) => days.map((d) => [c, d, 'w']));
const N = (cats, day, ns) => cats.flatMap((c) => ns.map((n) => [c, day, n]));
const BURN_LEGEND = {
  johana: { ao: ['MO', 'TH'], aka: ['TU', 'FR'] }, // 青コース 月・木曜日 / 赤コース 火・金曜日
  taira: { taira: ['MO', 'TH'], kamitaira: ['TU', 'FR'] },
  toga: { a: ['MO', 'TH'], b: ['TU', 'FR'] }, // 「月・木」「火・金」
  fukumitsu: { moth: ['MO', 'TH'], tufr: ['TU', 'FR'] }, // 「月・木曜日収集」「火・金曜日収集」
};
const GROUP_LEGEND = {
  johana: {
    1: [...N(['non_burnable'], 'TU', [2, 4]), ...N(RES, 'TU', [1, 3])], // 不1 第2・第4火曜日 / 資1 第1・第3火曜日
    2: [...N(['non_burnable'], 'FR', [2, 4]), ...N(RES, 'FR', [1, 3])], // 不2 / 資2 金曜日
    a: [...N(NB_RES, 'WE', [1]), ...N(['plastic'], 'TH', [3])], // A 第1水曜日 / Aプラ 第3木曜日
    b: [...N(NB_RES, 'WE', [2]), ...N(['plastic'], 'TH', [4])],
    c: [...N(NB_RES, 'WE', [3]), ...N(['plastic'], 'TH', [1])],
    d: [...N(NB_RES, 'WE', [4]), ...N(['plastic'], 'TH', [2])],
  },
  taira: {
    // 平: 平不 第1水曜日 / 平資 第4水曜日 / 平プラ 第2水曜日。上平: 第2 / 第3 / 第1
    taira: [...N(['non_burnable', 'glass_bottle', 'beverage_can'], 'WE', [1]), ...N(['plastic', 'paper', 'pet_bottle'], 'WE', [4]), ...N(['plastic'], 'WE', [2])],
    kamitaira: [...N(['non_burnable', 'glass_bottle', 'beverage_can'], 'WE', [2]), ...N(['plastic', 'paper', 'pet_bottle'], 'WE', [3]), ...N(['plastic'], 'WE', [1])],
  },
  toga: {
    // 不燃ごみ 第1水曜日 / 資源ごみ 第3水曜日 / プラ 第1・第3水曜日 (B は第2・第4)
    a: [...N(['non_burnable'], 'WE', [1]), ...N(RES, 'WE', [3]), ...N(['plastic'], 'WE', [1])],
    b: [...N(['non_burnable'], 'WE', [2]), ...N(RES, 'WE', [4]), ...N(['plastic'], 'WE', [2])],
  },
  inami: { a: [...N(NB_RES, 'WE', [1]), ...N(['plastic'], 'WE', [3])], b: [...N(NB_RES, 'WE', [3]), ...N(['plastic'], 'WE', [1])] },
  fukuno: { a: [...N(NB_RES, 'FR', [1]), ...N(['plastic'], 'FR', [3])], b: [...N(NB_RES, 'FR', [3]), ...N(['plastic'], 'FR', [1])] },
};
function legendOf(id) {
  const { region, burn, group } = courseInfo(id);
  if (region === 'inokuchi') {
    // 燃えるごみ収集日 (月・金/週)、燃えないごみ・資源ごみ 毎月第4水曜日、プラ 毎月第2水曜日
    return [...W(['burnable'], ['MO', 'FR']), ...N(NB_RES, 'WE', [4]), ...N(['plastic'], 'WE', [2])];
  }
  const out = [...W(['burnable'], Array.isArray(burn) ? burn : BURN_LEGEND[region][burn])];
  if (region === 'fukumitsu') {
    const [kind, d] = group.split('-');
    // 収集日が違う地区: 第2・第4 X曜 資源、紙容器、プラ / 第3 X曜 燃えないごみ
    // 収集日が同じ地区: 第N X曜 不燃・資源・紙容器・プラ / 第N+2 X曜 プラのみ
    if (kind === 'd') out.push(...N(RES, d, [2, 4]), ...N(['non_burnable'], d, [3]));
    else { const n = kind === 's1' ? 1 : 2; out.push(...N(NB_RES, d, [n]), ...N(['plastic'], d, [n + 2])); }
  } else if (group) {
    out.push(...GROUP_LEGEND[region][group]);
  }
  return out;
}
function checkA(ds) {
  let bad = 0;
  for (const doc of ds) {
    const id = doc.metadata.course;
    const want = new Set(legendOf(id).map((x) => x.join(':')));
    const got = new Set();
    for (const r of doc.rules) {
      if (r.pattern === 'weekly') r.days.forEach((d) => got.add(`${r.category}:${d}:w`));
      else if (r.pattern === 'monthly_nth') r.days.forEach((d) => r.occurrences.forEach((n) => got.add(`${r.category}:${d}:${n}`)));
      else {
        // 日付の列挙 (平地域の燃えるごみ)。凡例の毎週の曜日に、9 割以上の日が載っていればその曜日とみなす
        const ds2 = r.dates.map(String);
        for (const d of DOW) {
          const k = `${r.category}:${d}:w`;
          if (!want.has(k)) continue;
          const all = expandRange(PERIOD, [{ category: 'x', pattern: 'weekly', days: [d] }], [], []).size;
          if (ds2.filter((x) => dowOf(x) === d).length >= all * 0.9) got.add(k);
        }
        const offDays = ds2.filter((x) => !want.has(`${r.category}:${dowOf(x)}:w`));
        if (offDays.length > 2) got.add(`${r.category}:列挙の曜日外 ${offDays.length} 日`);
      }
    }
    const miss = [...want].filter((k) => !got.has(k)), extra = [...got].filter((k) => !want.has(k));
    if (miss.length || extra.length) {
      bad++;
      if (!ds.quiet) console.log(`  A ${id}: 凡例に無い ${extra.join(' ')} / 規則に無い ${miss.join(' ')}`);
    }
  }
  return bad;
}

// ── B. ★注記 ──
// [地域, 元の日, 移した先, 記号 (セルの書き方)]
const MOVES = [
  ['johana', '2026-05-05', '2026-05-14', '資1'], // ★5日の資1は14日に収集します
  ['johana', '2026-05-06', '2026-05-07', 'A'], // ★6日のAは7日に収集します
  ['johana', '2026-08-07', '2026-07-31', '資2'], // ★8月7日の資2は7月31日に収集します
  ['johana', '2026-08-11', '2026-08-12', '不1'], // ★11日の不1は12日に収集します
  ['johana', '2026-08-14', '2026-08-07', '不2'], // ★14日の不2は7日に収集します
  ['johana', '2026-09-22', '2026-09-29', '不1'], // ★22日の不1は29日に収集します
  ['johana', '2026-09-23', '2026-09-30', 'D'], // ★23日のDは30日に収集します
  ['johana', '2026-11-03', '2026-11-04', '資1'], // ★3日の資1は4日に収集します
  ['johana', '2027-02-11', '2027-02-10', 'Dプラ'], // ★11日のDプラは10日に収集します
  ['taira', '2026-05-06', '2026-05-07', '平不'], ['taira', '2026-05-06', '2026-05-07', '上平プラ'], // ★6日の平不・上平プラは7日に
  ['taira', '2026-05-07', '2026-05-06', '平燃えるごみ'], // ★7日の平地域可燃は6日に収集します
  ['taira', '2026-09-23', '2026-09-30', '平資'], // ★23日の平資は30日に収集します
  ['toga', '2026-09-23', '2026-09-30', '資B'], // ★23日の資Bは30日に収集します
  ['inami', '2026-05-06', '2026-05-07', 'A'], ['inami', '2026-05-06', '2026-05-07', 'Bプラ'], // ★6日のA・Bプラは7日に
  ['fukuno', '2027-01-01', '2027-01-05', 'A'], ['fukuno', '2027-01-01', '2027-01-05', 'Bプラ'], // ★1日のA・Bプラは5日に
];
// 井口: ★23日の不燃・資源は24日に収集します
const MOVES_INOKUCHI = [['2026-09-23', '2026-09-24', NB_RES]];
// 収集の無い日 [地域, from, to]。年末年始 (「29日まで」「30日まで」「4日から」) と「収集は休みます」「収集しません」
const OFF = [
  ['johana', '2026-12-30', '2027-01-03'], ['taira', '2026-12-30', '2027-01-03'], ['toga', '2026-12-30', '2027-01-03'],
  ['fukumitsu', '2026-12-30', '2027-01-03'], ['inami', '2026-12-31', '2027-01-03'], ['fukuno', '2026-12-31', '2027-01-03'],
  ['inokuchi', '2027-01-01', '2027-01-03'], ['inokuchi', '2026-05-04', '2026-05-04'],
  ['taira', '2026-05-04', '2026-05-05'], ['taira', '2026-08-14', '2026-08-14'], ['taira', '2026-08-17', '2026-08-17'],
  ['toga', '2026-05-04', '2026-05-05'],
  ['fukuno', '2026-05-03', '2026-05-04'], ['fukuno', '2026-08-14', '2026-08-14'], ['fukuno', '2026-08-16', '2026-08-16'],
];
function checkB(ds) {
  let bad = 0;
  const say = (m) => { bad++; if (!ds.quiet) console.log(`  B ${m}`); };
  const exp = new Map(ds.map((d) => [d.metadata.course, expandRange(PERIOD, d.rules, d.overrides || [], [])]));
  let n = 0;
  for (const [region, from, to, label] of MOVES) {
    const [g, cats] = LABELS[region][label];
    for (const doc of ds) {
      const id = doc.metadata.course, info = courseInfo(id);
      if (info.region !== region || (info.group !== g && !(label === '平燃えるごみ' && info.burn === g))) continue;
      n++;
      const at = (d) => exp.get(id).get(d) || [];
      for (const c of cats) {
        if (!at(to).includes(c)) say(`${id}: ${to} に ${c} が無い (★${label} ${from}→${to})`);
        if (at(from).includes(c)) say(`${id}: ${from} に ${c} が残る (★${label} ${from}→${to})`);
      }
    }
  }
  for (const [from, to, cats] of MOVES_INOKUCHI) {
    const at = (d) => exp.get('inokuchi').get(d) || [];
    n++;
    for (const c of cats) {
      if (!at(to).includes(c)) say(`inokuchi: ${to} に ${c} が無い`);
      if (at(from).includes(c)) say(`inokuchi: ${from} に ${c} が残る`);
    }
  }
  for (const [region, from, to] of OFF) {
    for (const doc of ds) {
      if (courseInfo(doc.metadata.course).region !== region) continue;
      n++;
      for (const [d, cats] of exp.get(doc.metadata.course)) {
        if (d >= from && d <= to && cats.length) say(`${doc.metadata.course}: ${d} は休みのはずが ${cats}`);
      }
    }
  }
  return { bad, n };
}

// ── C. 目視転記 ──
const samples = JSON.parse(readFileSync(join(HERE, 'pdf-samples.json'), 'utf8'));
const COLOR_GROUP = {
  johana: { 青: 'ao', 赤: 'aka' }, taira: { 赤: 'taira', 青: 'kamitaira' }, toga: { 青: 'a', 赤: 'b' }, fukumitsu: { 青: 'moth', 赤: 'tufr' },
};
const INOKUCHI_COLOR = { 橙: ['burnable'], 青: ['plastic'], 緑: NB_RES };
function sampleCats(region, info, month, d, tokens) {
  const iso = isoOf(month, d);
  const cats = new Set();
  const off = tokens.includes('休');
  for (const t of tokens) {
    if (t === '休') continue;
    if (region === 'inokuchi') { INOKUCHI_COLOR[t].forEach((c) => cats.add(c)); continue; }
    if (COLOR_GROUP[region]?.[t]) { if (COLOR_GROUP[region][t] === info.burn) cats.add('burnable'); continue; }
    const l = LABELS[region][t];
    if (!l) throw new Error(`pdf-samples: 知らない記号 ${t}`);
    if (l[0] === info.group || (t === '平燃えるごみ' && info.burn === l[0])) l[1].forEach((c) => cats.add(c));
  }
  if (Array.isArray(info.burn) && info.burn.includes(dowOf(iso)) && !off) cats.add('burnable');
  if (region === 'fukumitsu') {
    const row = samples.fukumitsu_tables.rows[info.group];
    if (samples.fukumitsu_tables.month !== month) throw new Error('pdf-samples: 福光の表の月が暦の見本と違う');
    const dn = Number(d);
    if (row.res?.includes(dn)) FUKUMITSU_RES_DIFF.forEach((c) => cats.add(c));
    if (row.nb?.includes(dn)) cats.add('non_burnable');
    if (row.main?.includes(dn)) FUKUMITSU_RES_SAME.forEach((c) => cats.add(c));
    if (row.pla?.includes(dn)) cats.add('plastic');
  }
  return cats;
}
function checkC(ds) {
  let bad = 0, cells = 0;
  for (const s of samples.calendars) {
    const [y, m] = s.month.split('-').map(Number);
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    for (const doc of ds) {
      const info = courseInfo(doc.metadata.course);
      if (info.region !== s.region) continue;
      const exp = expandRange(PERIOD, doc.rules, doc.overrides || [], []);
      for (let d = 1; d <= last; d++) {
        const iso = isoOf(s.month, d);
        const want = [...sampleCats(s.region, info, s.month, d, (s.days[d] || '').split(/\s+/).filter(Boolean))].sort().join();
        const got = (exp.get(iso) || []).slice().sort().join();
        cells++;
        if (want !== got) { bad++; if (!ds.quiet) console.log(`  C ${doc.metadata.course} ${iso}: 目視 [${want}] / YAML [${got}]`); }
      }
    }
  }
  return { bad, cells };
}

function check(ds) {
  const a = checkA(ds), b = checkB(ds), c = checkC(ds);
  return { A: a, B: b.bad, C: c.bad, nB: b.n, cells: c.cells };
}

const r = check(docs);
console.log(`A 凡例: ${docs.length} コース中 不一致 ${r.A}`);
console.log(`B ★注記: ${r.nB} 件 (コース × 注記) 中 不一致 ${r.B}`);
console.log(`C 目視転記: ${r.cells} 日 (コース × 日) 中 不一致 ${r.C}`);
if (r.A || r.B || r.C) process.exit(1);
const monthsSampled = samples.calendars.length;
console.log(`OK: 目視の見本 ${monthsSampled} か月 (7 地域) ゼロ不一致 → 95% 信頼で月ごとの読み違い <${ruleOfThreePct(monthsSampled)}`);

// ── 改竄試験 ──
if (process.argv.includes('--mutate')) {
  const clone = () => { const c = JSON.parse(JSON.stringify(docs)); c.quiet = true; return c; };
  const by = (ds, c) => ds.find((d) => d.metadata.course === c);
  const rule = (doc, cat, i = 0) => doc.rules.filter((x) => x.category === cat)[i];
  const dropOv = (doc, date) => { doc.overrides = doc.overrides.filter((o) => o.date !== date); };
  const mutations = [
    ['城端 青1 燃えるごみの 2 つ目の曜日 木→水', (ds) => { rule(by(ds, 'johana-ao-1'), 'burnable').days[1] = 'WE'; }],
    ['井波 水土A 燃えるごみの土曜を消す', (ds) => { rule(by(ds, 'inami-wesa-a'), 'burnable').days.pop(); }],
    ['福野 月水金A 燃えるごみの水曜を消す', (ds) => { rule(by(ds, 'fukuno-mowefr-a'), 'burnable').days.splice(1, 1); }],
    // 平の燃えるごみは日付の列挙。5/6 は overrides でも足しているので、両方から消す
    ['平 燃えるごみの 5/6 (★振替) を消す', (ds) => {
      const d = by(ds, 'taira'), x = rule(d, 'burnable');
      x.dates = x.dates.filter((v) => String(v) !== '2026-05-06');
      d.overrides = d.overrides.filter((o) => !(o.date === '2026-05-06' && o.category === 'burnable'));
    }],
    ['城端 赤A Aプラの第n 3→4', (ds) => { rule(by(ds, 'johana-aka-a'), 'plastic', 1).occurrences = [4]; }],
    ['上平 びんの第n 2→3', (ds) => { rule(by(ds, 'kamitaira'), 'glass_bottle').occurrences = [3]; }],
    ['福野 日水B 燃えないごみの第n 3→2', (ds) => { rule(by(ds, 'fukuno-suwe-b'), 'non_burnable').occurrences = [2]; }],
    ['福光 火金 山田 プラの第n 2・4→2', (ds) => { rule(by(ds, 'fukumitsu-tufr-s2-fr'), 'plastic').occurrences = [2]; }],
    ['井口 プラを消す', (ds) => { const d = by(ds, 'inokuchi'); d.rules = d.rules.filter((x) => x.category !== 'plastic'); }],
    ['利賀B 9/30 の資B (★振替) を消す', (ds) => { dropOv(by(ds, 'toga-b'), '2026-09-30'); }],
    ['城端 赤1 元日の休みを消す', (ds) => { dropOv(by(ds, 'johana-aka-1'), '2027-01-01'); }],
    ['福光 月木 違う地区(月) 12/14 に休みを足す', (ds) => { by(ds, 'fukumitsu-moth-d-mo').overrides.push({ date: '2026-12-14', cancelled: true }); }],
    ['井口 12/23 の緑 (不燃・資源) を 12/16 にずらす', (ds) => { rule(by(ds, 'inokuchi'), 'non_burnable').occurrences = [3]; }],
    ['福野 B 1/5 の Bプラ (★振替) を消す', (ds) => { for (const d of ds.filter((x) => /^fukuno-.*-b$/.test(x.metadata.course))) dropOv(d, '2027-01-05'); }],
  ];
  let missed = 0;
  console.log('\n改竄試験:');
  for (const [label, fn] of mutations) {
    const ds = clone();
    fn(ds);
    const plain = JSON.parse(JSON.stringify(ds));
    if (JSON.stringify(plain) === JSON.stringify(docs)) throw new Error(`改竄が空振り: ${label}`);
    const m = check(ds);
    const hit = ['A', 'B', 'C'].filter((k) => m[k]).map((k) => `${k}:${m[k]}`);
    if (!hit.length) missed++;
    console.log(`  ${hit.length ? '検出' : '未検出'}  ${label}  ${hit.join(' ')}`);
  }
  if (missed) throw new Error(`改竄 ${missed} 件が検出されない`);
  console.log(`改竄 ${mutations.length} 通りすべて検出`);
}
