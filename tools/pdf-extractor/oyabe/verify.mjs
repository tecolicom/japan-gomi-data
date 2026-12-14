// 小矢部市: 生成した course YAML の照合。
//
// 生成 (build.mjs) は PDF の文字と図形を extract.py で読む。照合は次の 3 つで、それぞれ
// 「生成と共有している入力・処理」と「見つけられない誤り」を書いておく。
//
//   0. 原本 (research/) の SHA-256 が転記したときの版と同じこと。
//   A. 別の読み取りからの全日照合
//      別のエージェントが sources.mjs も生成器も見ずに、PDF を画像にしたものから読んだ転記 (blind-transcript.json)
//      の「丸の付いた日」「右上の地区の枠」「土曜日の表」から、schedule.mjs を使わずに 365 日の品目を組み立て、
//      生成 YAML の expandRange と (日付, 品目) の組で突き合わせる。
//      共有: 品目 → 語彙の対応 (sources.mjs の SAT_CATS)、「土曜日の表の日に不燃・資源・有害をすべて出す」という読み方。
//      見つけられない: 2 人が同じ数字を同じに読み違えた場合、品目の割り当ての誤り。
//   B. 市の文と回数
//      市のページ「家庭ごみの分け方、出し方」(1002157.html) の各区分の説明 (可燃ごみ「週2回」、不燃ごみ「月1回」、
//      資源ごみ・有害ごみ「月1回（不燃ごみ等と同日）」) と、生成 YAML の回数を比べる。
//      あわせて、訂正ページ「12/31 可燃ごみの回収について」のとおり月・木の地区が 12/31 (木) に可燃ごみの日であること、
//      別の読み取りの「収集しない日」の行の日が可燃ごみの日でないことを確かめる。
//      曜日の取り違え (月⇔木) は回数が変わらないので見つけられない。
//   C. areas: 18 地区が、別の読み取りの右上の枠と土曜日の表の列で同じコースに入り、どれか 1 つのコースにだけあること。
//
// 使い方: node verify.mjs            照合のみ
//         node verify.mjs --mutate   照合に加えて、欄ごとの改竄が検出されることを確かめる
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { parse as yamlParse } from 'yaml';
import { expandRange, periodDates } from '../../_lib/schedule.mjs';
import { ruleOfThreePct } from '../../_lib/verify.mjs';
import { HERE, RESEARCH, OUTDIR, PERIOD, PDFS, CORRECTION_PDF, SAT_CATS } from './sources.mjs';

const DIR = join(OUTDIR, PERIOD);
const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const ymd = (iso) => iso.split('-').map(Number);
const dowOf = (iso) => { const [y, m, d] = ymd(iso); return DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]; };
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const fyYear = (m) => (m >= 4 ? 2026 : 2027);

// ── 0. 原本の版 ──
const originals = [...Object.values(PDFS), CORRECTION_PDF];
for (const { file, sha256 } of originals) {
  const got = createHash('sha256').update(readFileSync(join(RESEARCH, file))).digest('hex');
  if (got !== sha256) throw new Error(`research/${file} が転記時の版と違う (sha256 ${got})。転記を見直してから sources.mjs の SHA を更新する`);
}
console.log(`0. 原本 ${originals.length} 件の SHA-256 が転記時と一致`);

// ── A の期待値: 別の読み取りから、schedule.mjs を使わずに組み立てる ──
const blind = JSON.parse(readFileSync(join(HERE, 'blind-transcript.json'), 'utf8'));
const KEY = { moth: 'getumoku', tufr: 'kakin' };
const dates = periodDates(PERIOD);

// 地区ごとの可燃ごみの日 (丸の付いた日) と、土曜日の表の日
const burnOf = new Map(); // district → Set(iso)
const satOf = new Map(); // district → Set(iso)
let satTable = null;
for (const b of Object.values(KEY)) {
  const t = blind[b];
  const circled = new Set(Object.entries(t.circled).flatMap(([ym, days]) => days.map((d) => `${ym}-${String(d).padStart(2, '0')}`)));
  for (const d of t.district_box) {
    if (burnOf.has(d)) throw new Error(`A: 別の読み取りで ${d} が 2 つの枠にある`);
    burnOf.set(d, circled);
  }
  const table = JSON.stringify(t.saturday);
  if (satTable !== null && satTable !== table) throw new Error('A: 別の読み取りで 2 本の PDF の土曜日の表が違う');
  satTable = table;
}
for (const col of JSON.parse(satTable)) {
  const set = new Set(col.dates.map((c) => iso(fyYear(c.month), c.month, c.day)));
  for (const d of col.districts) {
    if (satOf.has(d)) throw new Error(`A: 別の読み取りで ${d} が土曜日の表の 2 つの列にある`);
    satOf.set(d, set);
  }
}
console.log(`A. 別の読み取り: 丸の付いた日 月・木 ${[...burnOf.get(blind.getumoku.district_box[0])].length} 日・火・金 ${[...burnOf.get(blind.kakin.district_box[0])].length} 日、` +
  `土曜日の表 ${JSON.parse(satTable).length} 列 × ${JSON.parse(satTable)[0].dates.length} 日、地区 ${burnOf.size}`);

const expectedOf = (district) => {
  const out = new Map();
  for (const d of dates) {
    const cats = [];
    if (burnOf.get(district)?.has(d)) cats.push('burnable');
    if (satOf.get(district)?.has(d)) cats.push(...SAT_CATS);
    if (cats.length) out.set(d, cats.sort());
  }
  return out;
};

// ── B の入力 ──
// 「収集しない日」の行 (別の読み取り) の日付
const noCollection = Object.fromEntries(Object.entries(KEY).map(([k, b]) => [k,
  [...blind[b].no_collection_line.matchAll(/(\d+)月(\d+)日/g)].map((m) => iso(fyYear(Number(m[1])), Number(m[1]), Number(m[2])))]));
const CORRECTION_DAY = '2026-12-31'; // 訂正ページ: 月・木の地区も 12/31 (木) に可燃ごみを収集する

// ── 照合 ──
const load = () => readdirSync(DIR).filter((f) => f.startsWith('course-'))
  .sort((a, b) => parseInt(a.slice(7)) - parseInt(b.slice(7)))
  .map((f) => yamlParse(readFileSync(join(DIR, f), 'utf8')));

function check(docs, { quiet = false } = {}) {
  const miss = { A: 0, B: 0, C: 0 };
  const say = (k, m) => { miss[k]++; if (!quiet && miss[k] <= 20) console.log(`  ${k}: ${m}`); };
  const seen = new Map();
  for (const doc of docs) {
    const m = doc.metadata, id = m.course;
    const got = expandRange(m.period, doc.rules, doc.overrides || [], doc.unknown_periods || []);
    if ((doc.unknown_periods || []).length) say('A', `course ${id}: 不明日がある`);
    const names = m.areas.map((a) => a.name);
    // C: 1 コースの地区は、別の読み取りで同じ枠・同じ土曜日の列にある
    for (const n of names) {
      if (!burnOf.has(n) || !satOf.has(n)) { say('C', `course ${id}: area「${n}」が別の読み取りの枠か土曜日の表に無い`); continue; }
      if (burnOf.get(n) !== burnOf.get(names[0]) || satOf.get(n) !== satOf.get(names[0])) say('C', `course ${id}: area「${n}」と「${names[0]}」の枠か土曜日の列が違う`);
      if (seen.has(n)) say('C', `area「${n}」が course ${seen.get(n)} と ${id} の両方にある`);
      seen.set(n, id);
    }
    if (!burnOf.has(names[0])) continue;
    // A: 全日
    const exp = expectedOf(names[0]);
    for (const d of dates) {
      const a = (got.get(d) || []).slice().sort().join(), b = (exp.get(d) || []).join();
      if (a !== b) say('A', `course ${id} ${d}: 生成 [${a}] / 期待 [${b}]`);
    }
    // B: 回数。可燃ごみは週 2 回 (収集しない日のある週と期間の端の週は除く)、ほかは月 1 回で全品目が同じ日
    const pdfKey = Object.keys(KEY).find((k) => blind[KEY[k]].district_box.includes(names[0]));
    const off = noCollection[pdfKey];
    const byWeek = new Map(), byMonth = new Map();
    for (const [d, cats] of got) {
      if (cats.includes('burnable')) {
        const [y, mm, dd] = ymd(d);
        const t = Date.UTC(y, mm - 1, dd);
        const mon = t - ((new Date(t).getUTCDay() + 6) % 7) * 86400000;
        byWeek.set(mon, (byWeek.get(mon) || 0) + 1);
      }
      for (const c of SAT_CATS) if (cats.includes(c)) {
        const k = `${d.slice(0, 7)} ${c}`;
        byMonth.set(k, [...(byMonth.get(k) || []), d]);
      }
    }
    for (const [mon, n] of byWeek) {
      const days = Array.from({ length: 7 }, (_, i) => new Date(mon + i * 86400000).toISOString().slice(0, 10));
      if (!days.every((d) => dates.includes(d)) || days.some((d) => off.includes(d))) continue;
      if (n !== 2) say('B', `course ${id}: 可燃ごみ ${days[0]} の週 ${n} 回`);
    }
    for (const mo of [...new Set(dates.map((d) => d.slice(0, 7)))]) {
      const ds = SAT_CATS.map((c) => (byMonth.get(`${mo} ${c}`) || []).join());
      if (ds.some((x) => x !== ds[0]) || ds[0].split(',').filter(Boolean).length !== 1) say('B', `course ${id}: ${mo} の不燃・資源・有害が月 1 回の同じ日でない`);
      else if (dowOf(ds[0]) !== 'SA') say('B', `course ${id}: ${mo} の不燃・資源・有害の日 ${ds[0]} が土曜でない`);
    }
    for (const d of off) if ((got.get(d) || []).includes('burnable')) say('B', `course ${id}: 収集しない日 ${d} に可燃ごみがある`);
    if (pdfKey === 'moth' && !(got.get(CORRECTION_DAY) || []).includes('burnable')) say('B', `course ${id}: 訂正ページの 12/31 に可燃ごみが無い`);
  }
  for (const d of burnOf.keys()) if (!seen.has(d)) say('C', `地区「${d}」がどのコースにも無い`);
  return miss;
}

const docs = load();
const m = check(docs);
let items = 0;
for (const d of docs) items += d.rules.length + (d.overrides || []).length;
if (m.A || m.B || m.C) throw new Error(`不一致 A ${m.A} / B ${m.B} / C ${m.C}`);
console.log(`OK: ${docs.length} コース × ${dates.length} 日で A・B・C とも不一致 0。` +
  `独立項目 ${items} (規則 + override) ゼロ不一致 → 片側性誤り 95% 信頼で <${ruleOfThreePct(items)}/項目`);

if (process.argv.includes('--mutate')) {
  const clone = () => JSON.parse(JSON.stringify(docs));
  const by = (ds, c) => ds.find((d) => d.metadata.course === c);
  const rule = (doc, cat) => doc.rules.find((x) => x.category === cat);
  const dropOv = (doc, pred) => { doc.overrides = doc.overrides.filter((o) => !pred(o)); };
  const mutations = [
    ['石動 (1) 可燃ごみの曜日 木→水', (ds) => { rule(by(ds, '1'), 'burnable').days[1] = 'WE'; }],
    ['埴生ほか (5) 可燃ごみの金曜を消す', (ds) => { rule(by(ds, '5'), 'burnable').days.pop(); }],
    ['南谷 (4) 可燃ごみに土曜を足す', (ds) => { rule(by(ds, '4'), 'burnable').days.push('SA'); }],
    ['薮波 (2) びん類の第n 2→3 (1 品目だけ)', (ds) => { rule(by(ds, '2'), 'glass_bottle').occurrences = [3]; }],
    ['正得・荒川 (6) 有害ごみを消す', (ds) => { const d = by(ds, '6'); d.rules = d.rules.filter((x) => x.category !== 'hazardous'); }],
    ['子撫ほか (3) プラスチック資源の曜日 土→金', (ds) => { rule(by(ds, '3'), 'plastic').days = ['FR']; }],
    ['石動 (1) 勤労感謝の日 11/23 の休止を消す', (ds) => { dropOv(by(ds, '1'), (o) => o.date === '2026-11-23'); }],
    ['北蟹谷ほか (7) 元日の休止を消す', (ds) => { dropOv(by(ds, '7'), (o) => o.date === '2027-01-01'); }],
    ['石動 (1) 1 月の第1土 (1/2) の休止を消す', (ds) => { dropOv(by(ds, '1'), (o) => o.date === '2027-01-02'); }],
    ['北蟹谷ほか (7) 8/29 (第5土) の振替を 1 品目だけ消す', (ds) => { dropOv(by(ds, '7'), (o) => o.date === '2026-08-29' && o.category === 'paper'); }],
    ['子撫ほか (3) 1/23 の振替を 1/30 に', (ds) => { for (const o of by(ds, '3').overrides) if (o.date === '2027-01-23' && o.category) o.date = '2027-01-30'; }],
    ['石動 (1) 12/31 (木) に休止を足す', (ds) => { by(ds, '1').overrides.push({ date: '2026-12-31', cancelled: true }); }],
    ['埴生ほか (5) 平日 2026-06-03 (水) に可燃ごみを足す', (ds) => { by(ds, '5').overrides.push({ date: '2026-06-03', category: 'burnable' }); }],
    ['area「水島」を 子撫ほか (3) から 南谷 (4) へ移す', (ds) => {
      const a = by(ds, '3').metadata.areas, i = a.findIndex((x) => x.name === '水島');
      by(ds, '4').metadata.areas.push(...a.splice(i, 1));
    }],
    ['area「薮波」を「藪波」に書き換える', (ds) => { by(ds, '2').metadata.areas.find((x) => x.name === '薮波').name = '藪波'; }],
    ['area「東蟹谷」を消す', (ds) => { const d = by(ds, '7'); d.metadata.areas = d.metadata.areas.filter((x) => x.name !== '東蟹谷'); }],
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
