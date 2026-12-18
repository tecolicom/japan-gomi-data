// 舟橋村: 生成した course YAML の照合。
//
// 村からは、日付で並べた別の資料 (日付入りの一覧・検索など) が出ていない。カレンダー PDF の中の
// 2 つの表現 (暦のマスの札・目で読んだ見本) と、祝日の暦で確かめる。凡例の書き写しそのものは
// A が暦と全日比べることで確かめる (凡例と暦は同じ PDF の別の場所に、別の形で書いてある)。
//   A 生成した YAML を 365 日展開したものが、暦のマスの札 (calendar.py → marks.mjs) とすべての日で一致する。
//     剪定枝の札は、YAML の可燃の日のうち第2・第4月曜日にだけある
//   B 暦で「凡例では収集があるのに札が無い」日 (= YAML の休み) は、すべて平日の祝日 (国民の祝日・振替休日・国民の休日)。
//     平日の祝日で札があるのは 5/4 (みどりの日)・9/21 (敬老の日) の 2 日だけ
//   C 4 か月 (8 月・12 月・1 月・2 月) を画像で目で読んだ見本が、calendar.py の読んだ暦のマスと一致する
//   D 改竄試験: YAML や読み取りを書き換えると A〜C のどれかが必ず検出する
//
// A と B は calendar.py・marks.mjs を build と共有するので、色の読み違いは A・B では見つからない。C がそれを塞ぐ。
//
// 使い方: node verify.mjs (build と同じく research/ の PDF を読む)
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { periodDates, expandRange, categoriesOn, nthOfMonth } from '../../_lib/schedule.mjs';
import { findPython } from '../../_lib/python.mjs';
import { marksByDate } from './marks.mjs';
import { RESEARCH, PERIOD, CALENDAR, MARK_CATS } from './sources.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const FILE = join(HERE, '../../../municipalities/toyama/funahashi-vill', PERIOD, 'course-1.yaml');
const doc = parseYaml(readFileSync(FILE, 'utf8'));
const py = findPython(['pdfplumber', 'PIL', 'numpy']);
const cellsRaw = JSON.parse(execFileSync(py, ['-I', join(HERE, 'calendar.py'), join(RESEARCH, CALENDAR.file)],
  { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));
const marks = marksByDate(cellsRaw);
const dates = periodDates(PERIOD);
const dateOf = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
const catsOf = (m) => [...new Set([...m].flatMap((k) => MARK_CATS[k]))].sort().join();
const iso = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v));

// ── A: 生成した YAML と暦のマス ──
function checkA(d, ms, log = false) {
  let bad = 0;
  if (d.metadata.period !== PERIOD) bad++;
  if (d.metadata.areas.length !== 17) bad++;
  const got = expandRange(PERIOD, d.rules, d.overrides || [], d.unknown_periods || []);
  for (const x of dates) {
    const g = [...(got.get(x) || [])].sort().join(), w = catsOf(ms.get(x));
    if (g !== w) { bad++; if (log && bad <= 5) console.error(`A ${x}: YAML [${g}] / 暦 [${w}]`); }
    const dt = dateOf(x);
    const senteiDay = dt.getDay() === 1 && [2, 4].includes(nthOfMonth(dt)) && g.split(',').includes('burnable');
    if (ms.get(x).has('sentei') !== senteiDay) { bad++; if (log) console.error(`A ${x}: 剪定枝の札 ${ms.get(x).has('sentei')}`); }
  }
  return bad;
}

// ── B: 祝日 ──
// 2026-04〜2027-03 の平日の祝日・振替休日・国民の休日 (内閣府「国民の祝日について」による。暦のマスにも祝日名がある)
const HOLIDAYS = ['2026-04-29', '2026-05-04', '2026-05-05', '2026-05-06', '2026-07-20', '2026-08-11', '2026-09-21', '2026-09-22', '2026-09-23',
  '2026-10-12', '2026-11-03', '2026-11-23', '2027-01-01', '2027-01-11', '2027-02-11', '2027-02-23', '2027-03-22'];
const HOLIDAY_COLLECTED = ['2026-05-04', '2026-09-21']; // 平日の祝日だが暦に可燃の札がある
function checkB(d, ms) {
  let bad = 0;
  // 規則 (休みなし) では収集があるのに暦に札が無い日
  const off = dates.filter((x) => categoriesOn(dateOf(x), d.rules, []).length && ms.get(x).size === 0);
  const want = HOLIDAYS.filter((x) => !HOLIDAY_COLLECTED.includes(x));
  if (off.join() !== want.join()) bad++;
  // YAML の休みがちょうどその日
  const cancelled = (d.overrides || []).filter((o) => o.cancelled).map((o) => iso(o.date)).sort();
  if (cancelled.join() !== want.join()) bad++;
  if ((d.overrides || []).some((o) => !o.cancelled)) bad++;
  for (const x of HOLIDAY_COLLECTED) if (!ms.get(x).has('kanen')) bad++;
  return bad;
}

// ── C: 目で読んだ見本 (画像を拡大して読んだもの。平日だけ。書いていない平日は札なし) ──
const LABEL = { kanen: '可燃', sentei: '剪定枝', pura: 'プラ', funen: '不燃', koshi: '古紙類', bin: 'びん缶ペット', kami: '紙容器' };
const SAMPLES = {
  '2026-08': {
    3: '可燃', 4: 'プラ', 5: '可燃', 6: '不燃', 7: '可燃', 10: '可燃 剪定枝', 12: '可燃', 13: 'びん缶ペット', 14: '可燃',
    17: '可燃', 18: 'プラ', 19: '可燃', 20: '不燃', 21: '可燃', 24: '可燃 剪定枝', 25: 'プラ', 26: '可燃', 27: 'びん缶ペット 紙容器', 28: '可燃', 31: '可燃',
  },
  '2026-12': {
    1: 'プラ', 2: '可燃', 3: '不燃', 4: '可燃', 7: '可燃', 8: 'プラ', 9: '可燃', 10: 'びん缶ペット', 11: '可燃', 14: '可燃 剪定枝', 15: 'プラ',
    16: '可燃', 17: '不燃', 18: '可燃', 21: '可燃', 22: 'プラ', 23: '可燃', 24: 'びん缶ペット 紙容器', 25: '可燃', 28: '可燃 剪定枝', 29: 'プラ', 30: '可燃',
  },
  '2027-01': {
    4: '可燃', 5: 'プラ', 6: '可燃', 7: '不燃', 8: '可燃', 12: 'プラ', 13: '可燃', 14: 'びん缶ペット', 15: '可燃', 18: '可燃', 19: 'プラ',
    20: '可燃', 21: '不燃 古紙類', 22: '可燃', 25: '可燃 剪定枝', 26: 'プラ', 27: '可燃', 28: 'びん缶ペット 紙容器', 29: '可燃',
  },
  '2027-02': {
    1: '可燃', 2: 'プラ', 3: '可燃', 4: '不燃', 5: '可燃', 8: '可燃 剪定枝', 9: 'プラ', 10: '可燃', 12: '可燃', 15: '可燃', 16: 'プラ',
    17: '可燃', 18: '不燃', 19: '可燃', 22: '可燃 剪定枝', 24: '可燃', 25: 'びん缶ペット 紙容器', 26: '可燃',
  },
};
function checkC(ms, log = true) {
  let bad = 0, n = 0;
  for (const [ym, days] of Object.entries(SAMPLES)) {
    const [y, m] = ym.split('-').map(Number);
    const last = new Date(y, m, 0).getDate();
    for (let d = 1; d <= last; d++) {
      const dt = new Date(y, m - 1, d);
      if (dt.getDay() === 0 || dt.getDay() === 6) continue;
      n++;
      const key = `${ym}-${String(d).padStart(2, '0')}`;
      const order = Object.keys(LABEL);
      const got = [...ms.get(key)].sort((a, b) => order.indexOf(a) - order.indexOf(b)).map((k) => LABEL[k]).join(' ');
      const want = (days[d] ?? '').split(' ').filter(Boolean).sort((a, b) => Object.values(LABEL).indexOf(a) - Object.values(LABEL).indexOf(b)).join(' ');
      if (got !== want) { bad++; if (log) console.error(`C ${key}: 見本 [${want}] / 読み取り [${got}]`); }
    }
  }
  // 週末はどこも札なし
  for (const x of dates) { const w = dateOf(x).getDay(); if ((w === 0 || w === 6) && ms.get(x).size) bad++; }
  return { bad, n };
}

let fail = 0;
const a = checkA(doc, marks, true);
console.log(`A YAML 1 コース・${doc.metadata.areas.length} area × ${dates.length} 日を暦のマスと照合 (剪定枝の札を含む): 不一致 ${a}`);
fail += a;
const b = checkB(doc, marks);
console.log(`B 平日の祝日 ${HOLIDAYS.length} 日のうち休み ${HOLIDAYS.length - HOLIDAY_COLLECTED.length} 日 = 暦で札の無い日 = YAML の休み: ${b ? '不一致' : '一致'}`);
fail += b;
const c = checkC(marks);
console.log(`C 目で読んだ見本 ${c.n} 日 (8月・12月・1月・2月の平日) と週末の空き: 不一致 ${c.bad}`);
fail += c.bad;

// ── D: 改竄試験 ──
const clone = () => structuredClone(doc);
const mclone = () => new Map([...marks].map(([k, v]) => [k, new Set(v)]));
const rule = (d, cat, i = 0) => d.rules.filter((r) => r.category === cat)[i];
const both = (d, ms = marks) => checkA(d, ms) + checkB(d, ms);
const tampers = [
  ['休みを 1 つ消す', () => { const d = clone(); d.overrides.shift(); return both(d); }],
  ['休みでない日に休みを足す', () => { const d = clone(); d.overrides.push({ date: '2026-06-01', cancelled: true }); return both(d); }],
  ['祝日の収集日 (5/4) を休みにする', () => { const d = clone(); d.overrides.push({ date: '2026-05-04', cancelled: true }); return both(d); }],
  ['可燃の曜日を 1 つ減らす', () => { const d = clone(); rule(d, 'burnable').days = ['MO', 'WE']; return both(d); }],
  ['プラの曜日を変える', () => { const d = clone(); rule(d, 'plastic').days = ['WE']; return both(d); }],
  ['不燃の第n を変える', () => { const d = clone(); rule(d, 'non_burnable').occurrences = [1, 2]; return both(d); }],
  ['びんの第n を 1 つ減らす', () => { const d = clone(); rule(d, 'glass_bottle').occurrences = [2]; return both(d); }],
  ['缶の規則を消す', () => { const d = clone(); d.rules = d.rules.filter((r) => r.category !== 'beverage_can'); return both(d); }],
  ['ペットボトルを第4木曜日だけにする (村のページの書き方)', () => { const d = clone(); rule(d, 'pet_bottle').occurrences = [4]; return both(d); }],
  ['紙製容器包装を第2・4木曜日にする', () => { const d = clone(); rule(d, 'paper', 0).occurrences = [2, 4]; return both(d); }],
  ['古紙類の日を 1 つ消す', () => { const d = clone(); rule(d, 'paper', 1).dates.pop(); return both(d); }],
  ['古紙類を偶数月の日にずらす', () => { const d = clone(); rule(d, 'paper', 1).dates[0] = '2026-04-16'; return both(d); }],
  ['期間を変える', () => { const d = clone(); d.metadata.period = '2026-04--2027-02'; return both(d); }],
  ['area を消す', () => { const d = clone(); d.metadata.areas.pop(); return both(d); }],
  ['暦の読み取りで札を 1 つ落とす (不燃)', () => { const ms = mclone(); ms.get('2026-12-03').delete('funen'); return checkC(ms, false).bad; }],
  ['暦の読み取りで紙容器の黒枠を落とす', () => { const ms = mclone(); ms.get('2027-02-25').delete('kami'); return checkC(ms, false).bad; }],
  ['暦の読み取りで剪定枝を足す', () => { const ms = mclone(); ms.get('2026-08-31').add('sentei'); return checkC(ms, false).bad + checkA(doc, ms); }],
  ['暦の読み取りで古紙類を落とす', () => { const ms = mclone(); ms.get('2027-01-21').delete('koshi'); return checkC(ms, false).bad; }],
  ['暦の読み取りで祝日に札を足す (2/11)', () => { const ms = mclone(); ms.get('2027-02-11').add('bin'); return checkC(ms, false).bad + checkB(doc, ms); }],
];
let caught = 0;
for (const [label, fn] of tampers) {
  const n = fn();
  if (n > 0) caught++; else { fail++; console.error(`D 検出できない改竄: ${label}`); }
}
console.log(`D 改竄 ${tampers.length} 通り: 検出 ${caught}`);
if (fail) { console.error(`照合失敗 ${fail}`); process.exit(1); }
console.log('OK');
