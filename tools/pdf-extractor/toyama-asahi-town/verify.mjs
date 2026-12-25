// 朝日町の照合。生成 course YAML (rules + overrides を通年展開したもの) を次の 3 つと突き合わせる。
//
//  A. PDF のマスの品目名 (テキスト層、read.mjs の読み取り) — 全コース・全日
//     **生成と共有しているもの**: 読み取りそのもの。build はこの品目から overrides を計算しているので、
//     A は作り方から一致する。確かめているのは overrides の計算と YAML の書き出しで情報が欠けないことまで。
//  B. PDF のマスの塗り色 (図形の fill 色) — 品目名の文字を見ずに色だけで品目を決める。全コース・全日
//     **生成と共有しているもの**: マスの位置 (日付の数字と曜日の文字の座標から決める) と日付の割り当て。
//     色は文字と別の道なので、品目名の取りこぼし・読み違いを見つける (実際に、殿町 5 月の 5.79pt の
//     「ビニ・プラ」2 マスを extract が大きさで落としていたのを、この照合で見つけた)。
//     品目が 2 つのマスは三角に塗り分けてある (色が 2 つ)。「24/31」のマスは 1 マスなので色は 2 日とも同じ。
//  D. PDF_SAMPLES — PDF を画像にして目で読んだ月 (2026-12-14)。テキスト層も塗り色の読み取りも使わない道。
//
// 使い方: node verify.mjs                (先に build)
//         node verify.mjs --mutate=<名前> (改竄試験。照合が落ちることを確かめる。名前は MUTATIONS を参照)
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse as yamlParse } from 'yaml';
import { expandRange } from '../../_lib/schedule.mjs';
import { ruleOfThreePct } from '../../_lib/verify.mjs';
import { readAll, dates, monthGrid } from './read.mjs';
import { PERIOD, OUTDIR, PDFS, LABELS, CAT_ORDER } from './sources.mjs';

const byCat = (a, b) => CAT_ORDER.indexOf(a) - CAT_ORDER.indexOf(b);
const DIR = join(OUTDIR, PERIOD);
const docs = readdirSync(DIR).filter((f) => f.startsWith('course-'))
  .map((f) => yamlParse(readFileSync(join(DIR, f), 'utf8')));
const courses = PDFS.flatMap((p) => p.courses.map((c) => ({ ...c, pdf: p })));
if (docs.length !== courses.length) throw new Error(`course が ${docs.length} 本 (${courses.length} 本のはず)`);

// マスの塗り色 (RGB を小数 3 桁で) → 品目ラベル。凡例 (上の枠) の色と同じ
export const COLORS = {
  '0.933,0.528,0.704': '燃やせるごみ', // 桃
  '0.527,0.7,0.877': 'ビニ・プラ', // 青
  '0.979,0.753,0.241': '金属・粗大', // 橙
  '0.67,0.805,0.012': '資源物', // 黄緑
};

// ── D: PDF を画像にして目で読んだ月 ──
// 日: 品目 (燃 = 燃やせるごみ、ビ = ビニ・プラ、金 = 金属・粗大、資 = 資源物)。書いていない日は収集なし
const ABBR = { 燃: '燃やせるごみ', ビ: 'ビニ・プラ', 金: '金属・粗大', 資: '資源物' };
export const PDF_SAMPLES = [
  // 8/11 (祝) のビニ・プラが無く、金属・粗大が 3 回目の 8/18 へ、ビニ・プラが 8/19 (水) へ (8/19 は燃やせるごみが無い)
  { course: '1', ym: '2026-08', days: { 3: '燃', 4: 'ビ', 5: '燃', 7: '燃資', 10: '燃', 12: '燃', 14: '燃', 17: '燃', 18: '金', 19: 'ビ',
    21: '燃資', 24: '燃', 25: 'ビ', 26: '燃', 28: '燃', 31: '燃' } },
  // 元日 (金) が休みで、資源物は 3 回目の 1/15。1/11 (祝) は燃やせるごみを収集する
  { course: '1', ym: '2027-01', days: { 4: '燃', 5: 'ビ', 6: '燃', 8: '燃', 11: '燃', 12: '金', 13: '燃', 15: '燃資', 18: '燃', 19: 'ビ',
    20: '燃', 22: '燃', 25: '燃', 26: 'ビ', 27: '燃', 29: '燃' } },
  // 7/20 (祝) のビニ・プラが 7/15 (水) へ
  { course: '4', ym: '2026-07', days: { 2: '燃', 4: '燃', 6: 'ビ', 7: '燃', 9: '燃', 10: '資', 11: '燃', 13: '金', 14: '燃', 15: 'ビ',
    16: '燃', 18: '燃', 21: '燃', 23: '燃', 24: '資', 25: '燃', 27: 'ビ', 28: '燃', 30: '燃' } },
  // 5/6 (振替休日・水) のビニ・プラが 5/1 (金) へ
  { course: '7', ym: '2026-05', days: { 1: 'ビ資', 2: '燃', 7: '燃', 9: '燃', 12: '燃', 13: '金', 14: '燃', 15: '資', 16: '燃', 19: '燃',
    20: 'ビ', 21: '燃', 23: '燃', 26: '燃', 27: 'ビ', 28: '燃', 30: '燃' } },
  // 5/4 (祝) のビニ・プラが無く、金属・粗大は 5/11。5/18・5/25 のビニ・プラは 5.79pt の字
  { course: '12', ym: '2026-05', days: { 1: '燃', 5: '燃', 8: '燃資', 11: '金', 12: '燃', 15: '燃', 18: 'ビ', 19: '燃', 22: '燃資',
    25: 'ビ', 26: '燃', 29: '燃' } },
  // 第2金曜 (8/14) の資源物は休み (マスの注記)。8/11 (祝・火) は燃やせるごみを収集する
  { course: '12', ym: '2026-08', days: { 3: 'ビ', 4: '燃', 7: '燃', 10: '金', 11: '燃', 14: '燃', 17: 'ビ', 18: '燃', 21: '燃', 24: 'ビ',
    25: '燃', 28: '燃資', 31: 'ビ' } },
  // 冬の資源物は 3 回目だけ。12/31 (木) は空
  { course: '8', ym: '2026-12', days: { 2: '燃', 3: 'ビ', 4: '燃', 7: '燃', 9: '燃', 10: '金', 11: '燃', 14: '燃', 16: '燃', 17: 'ビ',
    18: '燃資', 21: '燃', 23: '燃', 24: 'ビ', 25: '燃', 28: '燃', 30: '燃' } },
];

// ── 改竄試験 ──
// 生成データの欄ごと (曜日・回・品目・override の日付・override の品目・全休) と、読み取り側 (品目名・色) を
// 1 か所ずつ書き換える。「足す」と「消す」の両方向を入れる。どれも A・B・D のどれかで落ちなければならない
const doc = (id) => docs.find((d) => d.metadata.course === id);
const MUTATIONS = {
  'weekly-day-add': () => { const r = doc('2').rules.find((x) => x.category === 'burnable'); r.days = [...r.days, 'WE']; return `大平 burnable ${r.days}`; },
  'weekly-day-drop': () => { const r = doc('6').rules.find((x) => x.category === 'burnable'); r.days = r.days.slice(1); return `泊二区（本町・幸町） burnable ${r.days}`; },
  'nth-drop-5th': () => { const r = doc('9').rules.find((x) => x.category === 'burnable'); r.occurrences = [1, 2, 3, 4]; return `五箇庄（月山・草野・赤川） burnable ${r.occurrences}`; },
  'nth-drop': () => { const r = doc('3').rules.find((x) => x.category === 'non_burnable'); r.occurrences = [1, 3, 4]; return `笹川 non_burnable ${r.occurrences}`; },
  'nth-add': () => { const r = doc('14').rules.find((x) => x.category === 'metal'); r.occurrences = [2, 4]; return `大家庄 metal ${r.occurrences}`; },
  'nth-day': () => { const r = doc('11').rules.find((x) => x.category === 'paper'); r.days = ['TH']; return `南保（除く） paper ${r.days}`; },
  'category': () => { const r = doc('5').rules.find((x) => x.category === 'metal'); r.category = 'paper'; return '泊二区（除く） metal → paper'; },
  'group-member-drop': () => { const d = doc('10'); d.rules = d.rules.filter((x) => x.category !== 'beverage_can'); return '南保（町南保ほか） beverage_can の規則を消す'; },
  'resource-to-sakuramachi': () => { const d = doc('15'); d.rules.push({ category: 'paper', pattern: 'monthly_nth', days: ['FR'], occurrences: [1, 3] }); return '桜町に paper を足す'; },
  'override-date': () => { const o = doc('1').overrides.find((x) => x.date === '2026-08-19'); o.date = '2026-08-20'; return '境・宮崎 2026-08-19 → 08-20'; },
  'override-category': () => { const o = doc('12').overrides.find((x) => x.date === '2026-10-19' && x.category === 'metal'); o.category = 'paper'; return '殿町 2026-10-19 metal → paper'; },
  'override-drop': () => { const d = doc('8'); d.overrides = d.overrides.filter((x) => String(x.date) !== '2026-12-04'); return '旭ヶ丘 2026-12-04 の override を消す (冬の 1 回目の資源物が残る)'; },
  'override-add': () => { doc('13').overrides.push({ date: '2026-06-02', cancelled: true }); return '山崎（除く） 2026-06-02 を全休にする'; },
  'cancel-drop': () => { const d = doc('4'); d.overrides = d.overrides.filter((x) => x.date !== '2026-12-31'); return '泊一区 2026-12-31 の全休を消す'; },
  // 5.79pt の字を落としていたときに build が作っていたもの (5/18・5/25 のビニ・プラが消える)。B と D で落ちるはず
  'small-label-lost': () => { doc('12').overrides.push({ date: '2026-05-18', cancelled: true }, { date: '2026-05-25', cancelled: true }); return '殿町 5/18・5/25 を全休にする'; },
  'label-drop': (x) => { if (x.pdf.no === 12) x.days['2026-05-18'] = []; return '殿町 2026-05-18 の「ビニ・プラ」を読み落とす (5.79pt を落としていたときと同じ)'; },
  'label-add': (x) => { if (x.pdf.no === 3) x.days['2026-06-03'] = [...x.days['2026-06-03'], '金属・粗大']; return '笹川 2026-06-03 に「金属・粗大」の字を足す'; },
  'color': (x) => { if (x.pdf.no === 7) x.colorDays['2026-07-11'] = ['ビニ・プラ']; return '泊三区 2026-07-11 の色をビニ・プラにする'; },
};
const mutArg = process.argv.find((a) => a.startsWith('--mutate='));
const mutName = mutArg?.slice('--mutate='.length);
if (mutName && !MUTATIONS[mutName]) throw new Error(`--mutate=${mutName} は無い (${Object.keys(MUTATIONS).join(', ')})`);
const readSide = mutName && MUTATIONS[mutName].length > 0;
if (mutName && !readSide) {
  const before = JSON.stringify(docs);
  console.log(`改竄: ${MUTATIONS[mutName]()}`);
  if (JSON.stringify(docs) === before) throw new Error('改竄が空振りした (生成データが変わっていない)');
}

// ── B の読み取り: 塗りを描いた順に重ねて、マスに見える色を決める ──
// マスの塗りは「マス全体の四角」か「対角線で半分の三角」(左上・右下)。後から描いたものが前のものを隠す。
// 例: 泊三区 5/1 は桃の四角 → 青の四角 → 右下に黄緑の三角 の順で、見えるのは青と黄緑
// (燃やせるごみの欄を後からビニ・プラに描き替えた跡。マスの注記「1日(金)は ビニ・プラの収集です」と合う)。
// 白は「塗りなし」として扱う (11 月に 4 マス、色の下地として先に描かれている)
const near = (a, b) => Math.abs(a - b) < 0.5;
function shapeOf(f) {
  const corner = ([px, py]) => {
    const h = near(px, f.x0) ? 'L' : near(px, f.x1) ? 'R' : null;
    const v = near(py, f.top) ? 'T' : near(py, f.bottom) ? 'B' : null;
    return h && v ? v + h : null;
  };
  const cs = [...new Set(f.pts.map(corner))].sort().join();
  if (cs === 'BL,BR,TL,TR') return ['ul', 'lr'];
  if (cs === 'BL,BR,TR') return ['lr'];
  if (cs === 'BL,TL,TR') return ['ul'];
  return null;
}
function colorDays(x) {
  const out = Object.fromEntries(dates.map((d) => [d, []]));
  const ms = x.months;
  const cells = new Map(); // `${月}|${行},${列}` → { ul, lr }
  for (const f of x.fills) {
    const cx = (f.x0 + f.x1) / 2, cy = (f.top + f.bottom) / 2;
    const i = ms.findIndex((m) => m.x0 <= cx && cx < m.x0 + 258 && m.top <= cy && cy < m.top + 192);
    if (i < 0) continue; // 月のブロックの外 (下の案内の飾り)
    const m = ms[i];
    const key = f.fill.join(',');
    const label = key === '1,1,1' ? null
      : COLORS[key] ?? (() => { throw new Error(`${x.pdf.file} ${m.head}: 知らない塗りの色 ${key}`); })();
    const col = m.cols.findIndex((c) => c.x0 - 5 <= cx && cx < c.x0 - 5 + 34);
    const row = m.row_tops.findIndex((t) => t - 4 <= cy && cy < t - 4 + 28);
    if (col < 0 || row < 0) throw new Error(`${x.pdf.file} ${m.head}: マスに入らない塗り (${cx}, ${cy})`);
    if (f.x1 - f.x0 < 30 || f.bottom - f.top < 24) throw new Error(`${x.pdf.file} ${m.head}: マスより小さい塗り`);
    const halves = shapeOf(f) ?? (() => { throw new Error(`${x.pdf.file} ${m.head}: 四角でも半分の三角でもない塗り ${JSON.stringify(f.pts)}`); })();
    const ck = `${i}|${row},${col}`;
    const c = cells.get(ck) ?? {};
    for (const h of halves) c[h] = label;
    cells.set(ck, c);
  }
  if (!cells.size) throw new Error(`${x.pdf.file}: マスの塗りが 1 つも無い`);
  const firsts = dates.filter((d) => d.endsWith('-01'));
  for (const [ck, c] of cells) {
    const [i, rc] = ck.split('|');
    const ds = monthGrid(firsts[i].slice(0, 7)).get(rc)
      ?? (() => { throw new Error(`${x.pdf.file} ${firsts[i]}: 日付の無いマスに塗り (${rc})`); })();
    const labels = [...new Set([c.ul, c.lr].filter(Boolean))];
    for (const d of ds) out[d] = labels;
  }
  return out;
}

const toCats = (labels, withResource) => labels.flatMap((l) => (l === '資源物' && !withResource ? [] : LABELS[l])).sort(byCat).join();
const fails = [];
let nA = 0, nB = 0, nD = 0;
let mutHit = !readSide;
for (const x0 of readAll()) {
  const x = { ...x0, days: { ...x0.days } };
  x.colorDays = colorDays(x);
  if (readSide) {
    const before = JSON.stringify([x.days, x.colorDays]);
    const what = MUTATIONS[mutName](x);
    if (JSON.stringify([x.days, x.colorDays]) !== before) { console.log(`改竄: ${what}`); mutHit = true; }
  }
  for (const c of x.pdf.courses) {
    const d = doc(c.id);
    const exp = expandRange(PERIOD, d.rules, d.overrides || [], []);
    const got = (iso) => [...(exp.get(iso) || [])].sort(byCat).join();
    const withResource = !c.noResource;
    for (const iso of dates) {
      const a = toCats(x.days[iso], withResource);
      if (got(iso) !== a) fails.push(`A ${c.name} ${iso}: YAML [${got(iso)}] 品目名 [${a}]`);
      const b = toCats(x.colorDays[iso], withResource);
      if (got(iso) !== b) fails.push(`B ${c.name} ${iso}: YAML [${got(iso)}] 塗り色 [${b}]`);
    }
    nA++; nB++;
    for (const s of PDF_SAMPLES.filter((s) => s.course === c.id)) {
      for (const iso of dates.filter((e) => e.startsWith(s.ym))) {
        const ab = s.days[Number(iso.slice(8))] ?? '';
        const want = toCats([...ab].map((ch) => ABBR[ch]), withResource);
        if (got(iso) !== want) fails.push(`D ${c.name} ${iso}: YAML [${got(iso)}] 目視 [${want}]`);
      }
      nD++;
    }
  }
}
if (!mutHit) throw new Error('改竄が空振りした (読み取りが変わっていない)');
if (fails.length) {
  for (const f of fails.slice(0, 30)) console.log(f);
  console.log(`不一致 ${fails.length} 件`);
  process.exit(1);
}
const nDays = courses.length * dates.length;
console.log(`A 品目名: ${nA} コース × ${dates.length} 日 = ${nDays} 日 一致`);
console.log(`B 塗り色: ${nB} コース × ${dates.length} 日 = ${nDays} 日 一致 (14 本の PDF の 168 か月分)`);
console.log(`D 目視: ${nD} か月 (${PDF_SAMPLES.length} 件) 一致`);
// rule of three の単位は「1 つの誤りで壊れる最小単位」= 地区 PDF × 月のブロック (14 × 12)。B は全部見た
console.log(`確率的信頼度: 塗り色で 168 ブロックすべてゼロ不一致 → 1 ブロックあたりの誤り率の上限 ${ruleOfThreePct(168)} (95%)`);
if (mutName) { console.log(`改竄 ${mutName} が照合を通ってしまった`); process.exit(2); }
