// 黒部市の照合。生成 course YAML (rules + overrides を通年展開したもの) を次の 4 つと突き合わせる。
//
//  A. PDF のマスの品目名 (テキスト層、extract.py の読み取り 1) — 全地区・全日
//     **生成と共有しているもの**: 読み取り 1 そのもの。build はこの品目から overrides を計算しているので、
//     A は作り方から一致する。確かめているのは overrides の計算と YAML の書き出しで情報が欠けないことまで。
//  B. PDF のマスの塗り色 (画像、extract.py の読み取り 2) — 品目名の文字を見ずに色だけで品目を決める
//     **生成と共有しているもの**: マスの位置 (日の数字の座標から決める) と日付の割り当て。
//     色は文字と別の道なので、品目名の取りこぼし・読み違い (村椿の 6.3pt の字のような) を見つける。
//     斜線で 2 日に分けたマス (24/31 など) は色が 2 日のどちらのものか決まらないので見ない。
//  C. 基準日の規則と暦の違い — PDF の「収集日（基準日）」の文を展開したものと暦の品目との違いが、
//     下の DEVIATIONS (2026-12-14 に一覧にしたもの) と過不足なく同じか。
//     暦の読み違いが新しい「違い」として出たら止まる。
//  D. PDF_SAMPLES — PDF を画像にして目で読んだ月 (2026-12-14)。テキスト層も塗り色の読み取りも使わない道。
//
// 使い方: node verify.mjs                (先に node fetch.mjs --from-research と build)
//         node verify.mjs --mutate=<名前> (改竄試験。照合が落ちることを確かめる。名前は MUTATIONS を参照)
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse as yamlParse } from 'yaml';
import { ruleOfThreePct } from '../../_lib/verify.mjs';
import { expandRange, periodDates, categoriesOn } from '../../_lib/schedule.mjs';
import { PERIOD, OUTDIR, DISTRICTS, REGION_KINDS, KIND2CATS, CAT_ORDER, COLORS } from './sources.mjs';
import { readDistrict, parseRuleText } from './read.mjs';

const dates = periodDates(PERIOD);
const byCat = (a, b) => CAT_ORDER.indexOf(a) - CAT_ORDER.indexOf(b);
const catsOf = (kinds) => kinds.flatMap((k) => KIND2CATS[k]).sort(byCat).join();
const DIR = join(OUTDIR, PERIOD);
const docs = readdirSync(DIR).filter((f) => f.startsWith('course-'))
  .map((f) => yamlParse(readFileSync(join(DIR, f), 'utf8')));
if (docs.length !== DISTRICTS.length) throw new Error(`course が ${docs.length} 本 (${DISTRICTS.length} 本のはず)`);

// ── 改竄試験 ──
// 生成データの欄ごと (曜日・回・品目・override の日付・override の品目・全休) と、読み取り側 (品目名・色) を
// 1 か所ずつ書き換える。「足す」と「消す」の両方向を入れる。どれも A〜D のどれかで落ちなければならない
const MUTATIONS = {
  'weekly-day': () => { const r = doc('1').rules.find((x) => x.pattern === 'weekly'); r.days = ['TU', 'FR']; return `生地 burnable ${r.days}` },
  'weekly-day-drop': () => { const r = doc('11').rules.find((x) => x.pattern === 'weekly'); r.days = r.days.slice(0, 1); return `宇奈月温泉 burnable ${r.days}` },
  'nth-drop': () => { const r = doc('2').rules.find((x) => x.category === 'non_burnable'); r.occurrences = [1, 3, 4]; return `石田 non_burnable ${r.occurrences}` },
  'nth-add': () => { const r = doc('13').rules.find((x) => x.category === 'metal'); r.occurrences = [2, 4]; return `愛本 metal ${r.occurrences}` },
  'nth-day': () => { const r = doc('15').rules.find((x) => x.category === 'paper'); r.days = ['TH']; return `浦山 paper ${r.days}` },
  'category': () => { const r = doc('5').rules.find((x) => x.category === 'metal'); r.category = 'paper'; return `大布施 metal → paper` },
  'group-member-drop': () => { const d = doc('6'); d.rules = d.rules.filter((x) => x.category !== 'pet_bottle'); return '三日市 pet_bottle の規則を消す' },
  'weekly-as-nth': () => { const r = doc('10').rules.find((x) => x.category === 'burnable'); r.occurrences = [1, 2, 3, 4]; return `東布施 burnable ${r.occurrences}` },
  'override-date': () => { const o = doc('2').overrides.find((x) => x.date === '2027-02-15'); o.date = '2027-02-16'; return '石田 2027-02-15 → 02-16' },
  'override-category': () => { const o = doc('13').overrides.find((x) => x.date === '2026-08-20'); o.category = 'paper'; return `愛本 2026-08-20 ${o.category}` },
  'override-drop': () => { const d = doc('15'); d.overrides = d.overrides.filter((x) => x.date !== '2026-12-24'); return '浦山 2026-12-24 の override を消す' },
  'override-add': () => { doc('3').overrides.push({ date: '2026-06-02', cancelled: true }); return '田家 2026-06-02 を全休にする' },
  'cancel-drop': () => { const d = doc('1'); d.overrides = d.overrides.filter((x) => x.date !== '2027-01-01'); return '生地 2027-01-01 の全休を消す' },
  'label-drop': (x, d) => { if (d.id === '4') x.days['2026-04-14'] = ['もやせる']; return '村椿 2026-04-14 の「資源物」の字を読み落とす' },
  'label-add': (x, d) => { if (d.id === '12') x.days['2026-06-03'] = ['プラ資源']; return '内山・音沢 2026-06-03 に「プラ資源」の字を足す' },
  'color': (x, d) => { if (d.id === '8') x.colors['2026-07-11'] = [COLORS['ビニ・プラ'], COLORS['ビニ・プラ']]; return '荻生 2026-07-11 の色をビニ・プラにする' },
};
const mutArg = process.argv.find((a) => a.startsWith('--mutate='));
const mutName = mutArg?.slice('--mutate='.length);
if (mutName && !MUTATIONS[mutName]) throw new Error(`--mutate=${mutName} は無い (${Object.keys(MUTATIONS).join(', ')})`);
function doc(id) { return docs.find((d) => d.metadata.course === id); }
const readSide = mutName && MUTATIONS[mutName].length > 0;
if (mutName && !readSide) {
  const before = JSON.stringify(docs);
  console.log(`改竄: ${MUTATIONS[mutName]()}`);
  if (JSON.stringify(docs) === before) throw new Error('改竄が空振りした (生成データが変わっていない)');
}

// ── C の一覧: 基準日の規則と暦の違い ──
// '<月-日> -<区分>' は基準日の規則の日だが暦に無い、'+<区分>' は暦にだけある、'休' は暦に「休」。
// 読み取り 1 から一覧にし (2026-12-14)、全件が祝日・振替休日・お盆・年末年始の前後か冬 (浦山のビン・缶) であることを見た。
// 一覧の各日は照合 B (塗り色) で全件、照合 D (画像の目視) で 9 か月分を別の道でも確かめている。
export const DEVIATIONS = {
  生地: ['08-11 -資源物', '01-01 -ビニ・プラ 休', '01-02 -もやせる 休', '01-03 休', '01-04 +ビニ・プラ'],
  石田: ['05-05 -資源物', '08-15 -資源物', '11-03 -資源物', '12-31 -ビニ・プラ', '01-01 -もやせる 休', '01-02 休', '01-03 休',
    '02-11 -金属・粗大', '02-15 +ビニ・プラ', '02-18 -ビニ・プラ +金属・粗大'],
  田家: ['05-05 -資源物', '08-15 -資源物', '11-03 -資源物', '01-01 -ビニ・プラ 休', '01-02 休', '01-03 休', '01-06 +ビニ・プラ'],
  村椿: ['04-27 +ビニ・プラ', '04-29 -ビニ・プラ', '05-06 -ビニ・プラ', '05-07 +ビニ・プラ', '08-11 -資源物', '09-23 -ビニ・プラ',
    '01-01 -もやせる 休', '01-02 休', '01-03 休'],
  大布施: ['08-11 -資源物', '01-01 -ビニ・プラ 休', '01-02 -もやせる 休', '01-03 休', '01-04 +ビニ・プラ'],
  三日市: ['12-28 +ビニ・プラ', '12-31 -ビニ・プラ', '01-01 -もやせる 休', '01-02 -資源物 休', '01-03 休',
    '02-11 -金属・粗大', '02-15 +ビニ・プラ', '02-18 -ビニ・プラ +金属・粗大'],
  前沢: ['12-28 +ビニ・プラ', '12-31 -ビニ・プラ', '01-01 休', '01-02 -もやせる -資源物 休', '01-03 休',
    '02-11 -金属・粗大', '02-15 +ビニ・プラ', '02-18 -ビニ・プラ +金属・粗大'],
  荻生: ['09-22 -資源物', '12-31 -ビニ・プラ', '01-01 休', '01-02 -もやせる 休', '01-03 休',
    '02-11 -金属・粗大', '02-15 +ビニ・プラ', '02-18 -ビニ・プラ +金属・粗大', '02-23 -資源物'],
  若栗: ['05-05 -ビニ・プラ', '05-07 +ビニ・プラ', '08-11 -金属・粗大', '08-17 +ビニ・プラ', '08-18 -ビニ・プラ +金属・粗大',
    '09-22 -ビニ・プラ -資源物', '11-02 +ビニ・プラ', '11-03 -ビニ・プラ', '01-01 休', '01-02 -もやせる 休', '01-03 休',
    '02-22 +ビニ・プラ', '02-23 -ビニ・プラ -資源物'],
  東布施: ['04-28 +ビニ・プラ', '04-29 -ビニ・プラ', '05-05 -資源物', '05-06 -ビニ・プラ +もやせる', '05-07 -もやせる +ビニ・プラ',
    '08-15 -資源物', '09-23 -ビニ・プラ', '11-03 -資源物', '01-01 休', '01-02 休', '01-03 休'],
  宇奈月温泉: ['04-29 -ビニ・プラ', '05-02 +ビニ・プラ', '05-05 -紙容器・段ボール', '05-06 -ビニ・プラ', '09-23 -ビニ・プラ',
    '01-01 休', '01-02 休', '01-03 休'],
  '内山・音沢': ['04-29 -ビニ・プラ', '05-02 +ビニ・プラ', '05-05 -紙容器・段ボール', '05-06 -ビニ・プラ', '09-23 -ビニ・プラ',
    '01-01 休', '01-02 休', '01-03 休'],
  愛本: ['04-29 -ビニ・プラ', '05-02 +ビニ・プラ', '05-05 -紙容器・段ボール', '05-06 -ビニ・プラ', '08-13 -ビン・缶',
    '08-20 +ビン・缶', '09-23 -ビニ・プラ', '01-01 休', '01-02 休', '01-03 休'],
  下立: ['05-06 -紙容器・段ボール', '12-31 -ビニ・プラ', '01-01 -もやせる 休', '01-02 休', '01-03 休',
    '02-11 -金属・粗大', '02-15 +ビニ・プラ', '02-18 -ビニ・プラ +金属・粗大'],
  浦山: ['05-06 -紙容器・段ボール', '12-24 -ビン・缶', '12-31 -ビニ・プラ', '01-01 -もやせる 休', '01-02 休', '01-03 休',
    '01-28 -ビン・缶', '02-11 -金属・粗大', '02-15 +ビニ・プラ', '02-18 -ビニ・プラ +金属・粗大', '02-25 -ビン・缶'],
};

// ── D: PDF を画像にして目で読んだ月 ──
// 日: 品目 (「・」区切りの略称を「/」で並べる。空のマスと「休」は書く)。書いていない日は収集なし
export const PDF_SAMPLES = {
  // 振替休日の前後でもやせるとビニ・プラが入れ替わる
  '東布施 2026-05': {
    4: 'もやせる', 6: 'もやせる', 7: 'ビニ・プラ', 11: 'もやせる', 13: '金属・粗大', 14: 'もやせる', 16: '資源物',
    18: 'もやせる', 20: 'ビニ・プラ', 21: 'もやせる', 25: 'もやせる', 27: 'ビニ・プラ', 28: 'もやせる',
  },
  // 2/11 (祝) の金属・粗大が 2/18 へ、2/18 のビニ・プラが 2/15 へ。見出しに冬季の注記
  '石田 2027-02': {
    2: 'もやせる/資源物', 4: 'ビニ・プラ', 5: 'もやせる', 9: 'もやせる', 12: 'もやせる', 15: 'ビニ・プラ', 16: 'もやせる',
    18: '金属・粗大', 19: 'もやせる', 20: '資源物', 23: 'もやせる', 25: 'ビニ・プラ', 26: 'もやせる',
  },
  // 8/11 (祝) の金属・粗大が 8/18 へ、8/18 のビニ・プラが 8/17 へ。24/31 と 23/30 は斜線のマス
  '若栗 2026-08': {
    1: 'もやせる', 4: 'ビニ・プラ', 5: 'もやせる', 8: 'もやせる/資源物', 12: 'もやせる', 15: 'もやせる', 17: 'ビニ・プラ',
    18: '金属・粗大', 19: 'もやせる', 22: 'もやせる', 25: 'ビニ・プラ/資源物', 26: 'もやせる', 29: 'もやせる',
  },
  // 8/13 のビン・缶が 8/20 へ。8/11 (祝) のプラ資源は収集する。24/31 は斜線のマスに 2 日とももやせる
  '愛本 2026-08': {
    3: 'もやせる', 4: '紙容器・段ボール', 5: 'ビニ・プラ', 6: 'もやせる', 10: 'もやせる', 11: 'プラ資源', 12: '金属・粗大',
    13: 'もやせる', 17: 'もやせる', 18: '紙容器・段ボール', 19: 'ビニ・プラ', 20: 'ビン・缶/もやせる', 24: 'もやせる',
    25: 'プラ資源', 26: 'ビニ・プラ', 27: 'もやせる', 31: 'もやせる',
  },
  // 12/24 (第4木) のビン・缶が無い。12/31 のビニ・プラも無い
  '浦山 2026-12': {
    1: 'もやせる', 2: '紙容器・段ボール', 3: 'ビニ・プラ', 4: 'もやせる', 8: 'もやせる', 9: 'プラ資源', 10: '金属・粗大',
    11: 'もやせる', 15: 'もやせる', 16: '紙容器・段ボール', 17: 'ビニ・プラ', 18: 'もやせる', 22: 'もやせる', 23: 'プラ資源',
    24: 'ビニ・プラ', 25: 'もやせる', 29: 'もやせる',
  },
  // 1/1〜1/3 は「休」(1/2 は第1土の資源物の日)
  '三日市 2027-01': {
    1: '休', 2: '休', 3: '休', 5: 'もやせる', 7: 'ビニ・プラ', 8: 'もやせる', 12: 'もやせる', 14: '金属・粗大', 15: 'もやせる',
    19: 'もやせる/資源物', 21: 'ビニ・プラ', 22: 'もやせる', 26: 'もやせる', 28: 'ビニ・プラ', 29: 'もやせる',
  },
  // 4/14 は 2 品目のマス (字が 6.3pt。最初の読み取りで落とした)。4/29 (祝) のビニ・プラが 4/27 へ
  '村椿 2026-04': {
    1: 'ビニ・プラ', 3: 'もやせる', 7: 'もやせる', 8: '金属・粗大', 10: 'もやせる', 14: 'もやせる/資源物', 15: 'ビニ・プラ',
    17: 'もやせる', 21: 'もやせる', 22: 'ビニ・プラ', 24: 'もやせる', 25: '資源物', 27: 'ビニ・プラ', 28: 'もやせる',
  },
  // 宇奈月地域。5/6 (振替休日) のビニ・プラが 5/2 へ、5/5 (祝) の紙容器・段ボールは無い
  '宇奈月温泉 2026-05': {
    2: 'ビニ・プラ', 4: 'もやせる', 7: 'ビン・缶/もやせる', 11: 'もやせる', 12: 'プラ資源', 13: '金属・粗大', 14: 'もやせる',
    18: 'もやせる', 19: '紙容器・段ボール', 20: 'ビニ・プラ', 21: 'もやせる', 25: 'もやせる', 26: 'プラ資源', 27: 'ビニ・プラ',
    28: 'もやせる',
  },
  // 1/1 (金) のビニ・プラが 1/4 (月) へ
  '生地 2027-01': {
    1: '休', 2: '休', 3: '休', 4: 'ビニ・プラ', 5: 'もやせる', 8: '金属・粗大', 9: 'もやせる', 12: 'もやせる/資源物',
    15: 'ビニ・プラ', 16: 'もやせる', 19: 'もやせる', 22: 'ビニ・プラ', 23: 'もやせる/資源物', 26: 'もやせる',
    29: 'ビニ・プラ', 30: 'もやせる',
  },
};

// 暦の色 → 区分 (品目名を見ない)
const WHITE = [255, 255, 255];
const BORDER = [0, 63, 152]; // 「休」の字や枠線の濃い青
const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 6);
function kindOfColor(c, kinds) {
  if (near(c, WHITE) || near(c, BORDER)) return null;
  const hit = kinds.filter((k) => near(c, COLORS[k]));
  if (hit.length !== 1) throw new Error(`色 ${c} が区分に当たらない (${hit.length})`);
  return hit[0];
}

const fails = { A: [], B: [], C: [], D: [] };
let readHit = false;
let bChecked = 0, bSkipped = 0, cDays = 0, dDays = 0;
const pad = (n) => String(n).padStart(2, '0');
for (const d of DISTRICTS) {
  const x = readDistrict(d);
  if (readSide) {
    const before = JSON.stringify(x);
    const msg = MUTATIONS[mutName](x, d);
    if (JSON.stringify(x) !== before) { console.log(`改竄: ${msg}`); readHit = true; }
  }
  const kinds = REGION_KINDS[d.region];
  const y = doc(d.id);
  if (!y) throw new Error(`course-${d.id} が無い`);
  if (y.metadata.course_name_ja !== `${d.name}地区`) throw new Error(`course-${d.id} の名前 ${y.metadata.course_name_ja}`);
  const expanded = expandRange(PERIOD, y.rules, y.overrides || [], y.unknown_periods || []);
  const yamlOn = (iso) => [...(expanded.get(iso) || [])].sort(byCat).join();

  for (const iso of dates) {
    // A
    const label = catsOf(x.days[iso] || []);
    if (yamlOn(iso) !== label) fails.A.push(`${d.name} ${iso}: YAML [${yamlOn(iso)}] 品目名 [${label}]`);
    // B
    const col = x.colors[iso];
    if (!col) { bSkipped++; continue; }
    bChecked++;
    const ks = [...new Set(col.map((c) => kindOfColor(c, kinds)).filter(Boolean))];
    if (yamlOn(iso) !== catsOf(ks)) fails.B.push(`${d.name} ${iso}: YAML [${yamlOn(iso)}] 塗り色 [${ks.join('/')}]`);
    if (x.rest.includes(iso) && ks.length) fails.B.push(`${d.name} ${iso}: 「休」のマスに色がある`);
  }

  // C: 基準日の規則 (PDF の文) と暦の違い
  const base = [];
  kinds.forEach((k, i) => {
    for (const r of parseRuleText(x.rule_text[i])) {
      base.push({ category: k, pattern: r.occurrences ? 'monthly_nth' : 'weekly', days: r.days, occurrences: r.occurrences });
    }
  });
  const got = [];
  for (const iso of dates) {
    const pred = categoriesOn(new Date(iso + 'T00:00:00'), base, []);
    const act = x.days[iso] || [];
    const parts = [...pred.filter((k) => !act.includes(k)).map((k) => `-${k}`), ...act.filter((k) => !pred.includes(k)).map((k) => `+${k}`)];
    if (x.rest.includes(iso)) parts.push('休');
    if (parts.length) got.push(`${iso.slice(5)} ${parts.join(' ')}`);
  }
  cDays += dates.length;
  const want = DEVIATIONS[d.name];
  const norm = (s) => s.split(' ').sort().join(' ');
  const gs = new Set(got.map(norm)), ws = new Set(want.map(norm));
  for (const g of got) if (!ws.has(norm(g))) fails.C.push(`${d.name}: 一覧に無い違い ${g}`);
  for (const w of want) if (!gs.has(norm(w))) fails.C.push(`${d.name}: 一覧の違いが暦に無い ${w}`);

  // D
  for (const [key, days] of Object.entries(PDF_SAMPLES)) {
    const [name, ym] = key.split(' ');
    if (name !== d.name) continue;
    const [yy, mm] = ym.split('-').map(Number);
    const last = new Date(yy, mm, 0).getDate();
    for (let day = 1; day <= last; day++) {
      const iso = `${ym}-${pad(day)}`;
      const v = days[day];
      const ks = !v || v === '休' || v === '空' ? [] : v.split('/');
      dDays++;
      if (yamlOn(iso) !== catsOf(ks)) fails.D.push(`${key}-${pad(day)}: YAML [${yamlOn(iso)}] 目視 [${v ?? ''}]`);
    }
  }
}

const n = DISTRICTS.length * dates.length;
for (const [k, fs] of Object.entries(fails)) for (const f of fs.slice(0, 10)) console.log(`${k}: ${f}`);
console.log(`A: ${n - fails.A.length}/${n} 日枠が品目名と一致`);
console.log(`B: 塗り色を見た ${bChecked} 日枠のうち ${bChecked - fails.B.length} が一致 (斜線で 2 日に分けたマス ${bSkipped} 日枠は見ない)`);
console.log(`C: ${cDays} 日を基準日の文で展開し、暦との違い ${Object.values(DEVIATIONS).flat().length} 件が一覧と ${fails.C.length ? "合わない" : "過不足なく一致"}`);
console.log(`D: 目視 ${dDays} 日枠のうち ${dDays - fails.D.length} が一致`);
const bad = Object.entries(fails).filter(([, fs]) => fs.length).map(([k, fs]) => `${k} ${fs.length}`);
if (readSide && !readHit) throw new Error('改竄が空振りした (読み取りの値が変わっていない)');
if (mutName) {
  if (!bad.length) throw new Error(`改竄 ${mutName} がどの照合でも落ちなかった`);
  console.log(`改竄 ${mutName}: 落ちた照合 ${bad.join(' / ')} (期待どおり)`);
} else {
  if (bad.length) throw new Error(`不一致: ${bad.join(' / ')}`);
  console.log(`確率的信頼度: 塗り色の照合 B は ${bChecked} 日枠ゼロ不一致 → 品目の読み違い 95% 信頼で <${ruleOfThreePct(bChecked)}/日枠 (マスの位置と日付の割り当ては生成と共有)`);
}
