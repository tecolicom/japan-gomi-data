// 宇和島市: 生成した course YAML (カレンダー PDF のアイコンから作った) を、市の地区ページ (HTML) の
// 収集日一覧の曜日・第n と全日で照合する。使い方: node verify.mjs [--mutate]
//
// HTML の表は PDF と別に書かれた (別の道の) 曜日の一覧で、build はこれを日程に使っていない (地区名と PDF のリンクだけ)。
// 違いは「カレンダーの休 (年始)」「古紙の祝日の延期」で説明できるものだけを許し、内訳を出す。
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { parse } from 'node-html-parser';
import { expandRange, periodDates } from '../../_lib/schedule.mjs';
import { CACHE, PERIOD, DISTRICTS, HTML_COLUMNS, KNOWN_HTML_DIFF } from './sources.mjs';
import { isUnknown } from '../../_lib/schedule.mjs';
import { parseScheduleTable, grid } from './parse.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const DIR = join(HERE, `../../../municipalities/ehime/uwajima/${PERIOD}`);
const dates = periodDates(PERIOD);
const WD = { 日: 0, 月: 1, 火: 2, 水: 3, 木: 4, 金: 5, 土: 6 };
const dow = (d) => new Date(`${d}T00:00:00Z`).getUTCDay();
const nth = (d) => Math.floor((Number(d.slice(8)) - 1) / 7) + 1;

// 「水曜日・土曜日」「第1・3金曜日」「第2木曜日」→ 日付の集合。weeks は見出しの「（第2・4週）」
function expand(text, weeks = null) {
  let m = /^((?:[日月火水木金土]曜日・?)+)$/.exec(text);
  if (m) {
    const days = [...text.matchAll(/([日月火水木金土])曜日/g)].map((x) => WD[x[1]]);
    return new Set(dates.filter((d) => days.includes(dow(d)) && (!weeks || weeks.includes(nth(d)))));
  }
  m = /^第([\d・]+)([日月火水木金土])曜日$/.exec(text);
  if (m) {
    const ns = m[1].split('・').map(Number), w = WD[m[2]];
    return new Set(dates.filter((d) => dow(d) === w && ns.includes(nth(d))));
  }
  throw new Error(`HTML の曜日「${text}」が読めない`);
}

// HTML の行 → { area 名: { 品目: 日付の集合 } }
function htmlExpected() {
  const out = [];
  for (const d of DISTRICTS) {
    const html = readFileSync(join(CACHE, d.file), 'utf8');
    const rows = parseScheduleTable(html, d.key);
    // 吉田の古紙 (資源物) は表2「地区|回収日」
    const paper = {};
    if (d.key === 'y') {
      const t = parse(html).querySelectorAll('table').find((x) => x.querySelector('caption')?.text.trim() === '表2');
      for (const r of grid(t).slice(1)) paper[r[0].text] = r[1].text;
    }
    for (const r of rows.filter((x) => x.href)) {
      const exp = {};
      for (const [h, v] of Object.entries(r.cols)) {
        const raw = (r.head ?? []).find((x) => x.startsWith(h));
        const wk = raw && /（第([\d・]+)週）/.exec(raw);
        const cats = HTML_COLUMNS[h];
        if (!cats) throw new Error(`HTML の見出し「${h}」を知らない`);
        const s = expand(v, wk ? wk[1].split('・').map(Number) : null);
        for (const c of cats) exp[c] = s;
      }
      if (d.key === 'y' && paper[r.name]) exp.paper = expand(paper[r.name]);
      out.push({ district: d.key, name: r.name.replace(/^※/, ''), exp });
    }
  }
  return out;
}

function loadDocs() {
  const docs = new Map();
  for (const f of readdirSync(DIR).filter((x) => x.endsWith('.yaml'))) {
    const y = YAML.parse(readFileSync(join(DIR, f), 'utf8'));
    docs.set(y.metadata.course, y);
  }
  return docs;
}

function check(docs, quiet = false) {
  const byArea = new Map();
  for (const y of docs.values()) for (const a of y.metadata.areas) byArea.set(a.name, y);
  const res = { n: 0, bad: [], explained: {} };
  const rows = htmlExpected();
  const rowByName = new Map(rows.map((r) => [r.name, r]));
  for (const row of rows) {
    const first = row.district === 'm' ? row.name.split('、')[0] : row.name;
    const y = byArea.get(first);
    if (!y) throw new Error(`HTML の「${row.name}」のコースが無い`);
    const ex = expandRange(PERIOD, y.rules, y.overrides ?? [], y.unknown_periods ?? []);
    const kyu = new Set((y.overrides ?? []).filter((o) => o.cancelled && o.note === 'カレンダーに「休」').map((o) => o.date instanceof Date ? o.date.toISOString().slice(0, 10) : String(o.date)));
    const cats = new Set([...Object.keys(row.exp), ...[...ex.values()].flat()]);
    for (const c of cats) {
      // 一覧の食い違いで同じ日程の別の行が分かっているときは、その行の一覧と照合する (品目を丸ごと免除しない)
      const alt = KNOWN_HTML_DIFF.find((k) => k.sameAs && k.area === first && k.cats.includes(c));
      if (alt && !rowByName.has(alt.sameAs)) throw new Error(`KNOWN_HTML_DIFF の sameAs「${alt.sameAs}」が一覧に無い`);
      const want = (alt ? rowByName.get(alt.sameAs).exp[c] : row.exp[c]) ?? new Set();
      if (alt) (res.swapped ??= new Set()).add(`${first} の ${c} は「${alt.sameAs}」の行と照合`);
      const got = new Set(dates.filter((d) => (ex.get(d) ?? []).includes(c)));
      for (const d of dates) {
        if (!want.has(d) && !got.has(d)) continue;
        res.n++;
        if (want.has(d) === got.has(d)) continue;
        let why = null;
        const t0 = new Date(`${d}T00:00:00Z`);
        const sh = (k) => { const u = new Date(t0); u.setUTCDate(u.getUTCDate() + k); return u.toISOString().slice(0, 10); };
        const known = KNOWN_HTML_DIFF.find((k) => !k.sameAs && k.area === first && k.cats.includes(c) && (!k.dates || k.dates.includes(d)));
        if (known) why = `一覧の食い違い (${first})`;
        else if (want.has(d) && isUnknown(d, y.unknown_periods)) why = 'unknown_periods (カレンダーと一覧の食い違い)';
        else if (want.has(d) && kyu.has(d) && d >= '2027-01-01' && d <= '2027-01-03') why = 'カレンダーの「休」(年始)';
        else if (d >= '2027-01-01' && d <= '2027-01-10') {
          // 年始の振替: 一覧の日 (1/1〜1/3) に無く、その週のうちの後の日にある (蒋淵（大島）の 1/1→1/4 など)
          if (want.has(d) && !got.has(d) && d <= '2027-01-03' && [...got].some((g) => g > d && g <= sh(6) && !want.has(g))) why = '年始の振替 (元の日)';
          if (!want.has(d) && got.has(d) && [...want].some((w) => w < d && w >= sh(-6) && w <= '2027-01-03' && !got.has(w))) why = '年始の振替 (振替先の日)';
        }
        if (!why && c === 'paper') {
          // 古紙の延期: 月曜の地区はその週の木曜、火曜の地区は金曜 (津島)。吉田は祝日などで回収日が変わる
          const t = new Date(`${d}T00:00:00Z`);
          const shift = (k) => { const u = new Date(t); u.setUTCDate(u.getUTCDate() + k); return u.toISOString().slice(0, 10); };
          // 吉田は翌週の同じ曜日に回ることがある (橋上 2027-02-11 (祝) → 02-18) ので 7 日まで、津島は 6 日まで
          const win = row.district === 'y' ? 7 : 6;
          if (want.has(d) && !got.has(d) && [...got].some((g) => g > d && g <= shift(win) && !want.has(g))) why = '古紙の延期 (元の日)';
          if (!want.has(d) && got.has(d) && [...want].some((w) => w < d && w >= shift(-win) && !got.has(w))) why = '古紙の延期 (延期先の日)';
        }
        if (why) { res.explained[why] = (res.explained[why] ?? 0) + 1; if (why.startsWith('古紙')) (res.paperMoves ??= []).push(`${row.name} ${d}`); }
        else res.bad.push(`${row.name} ${c} ${d} HTML ${want.has(d)} / YAML ${got.has(d)}`);
      }
    }
  }
  if (!quiet) {
    console.log(`照合 (HTML の収集日一覧): (日付, 品目) ${res.n} 枠で不一致 ${res.bad.length}`);
    for (const [k, v] of Object.entries(res.explained)) console.log(`   説明できる差: ${k} ${v} 件`);
    for (const x of res.swapped ?? []) console.log(`   一覧の食い違い: ${x}`);
    if (res.paperMoves) console.log(`   古紙の延期: ${[...new Set(res.paperMoves)].join(' / ')}`);
    for (const x of res.bad.slice(0, 30)) console.log('  ', x);
  }
  return res;
}

// 目視で読んだカレンダー (250dpi で 1 か月ずつ切り出して読んだ)。パースとは別の道から来た答え。
// 1 日 1 要素。'' は収集なし、'休' はカレンダーの「休」、'?' はカレンダーと一覧が食い違う日 (unknown_periods)。
const PDF_SAMPLES = [
  { pdf: '65913.pdf', course: '18', month: '2027-02', note: '吉田橋上。祝日 2/11 (木) の可燃はあり、古紙は 2/18 へ',
    days: ['燃', '', 'びん・缶', '燃', '', '', '', '燃', '', '不+ペット', '燃', '', '', '', '燃', '', 'びん・缶', '紙+燃', '', '', '', '燃', '', '不+ペット', '燃', '', '', ''] },
  { pdf: '65937.pdf', course: '27', month: '2027-01', note: '津島岩松。年始の休みと古紙 (火)',
    days: ['休', '休', '休', '燃', '', 'びん・缶+ペット', '燃', '', '', '', '燃', '紙', '不', '燃', '', '', '', '燃', '', 'びん・缶+ペット', '燃', '', '', '', '燃', '', '不', '燃', '', '', ''] },
  { pdf: '65933.pdf', course: '23', month: '2027-01', note: '三間 (是能ほか)。見出しは「令和9年度」と誤記',
    days: ['休', '休', '休', '燃', '不+びん・缶', '', '燃', '', '', '', '燃', '不+びん・缶', '', '燃', 'ペット', '', '', '燃', '不+びん・缶', '', '燃', '', '', '', '燃', '不+びん・缶', '', '燃', '', '', ''] },
  { pdf: '65839.pdf', course: '17', month: '2026-05', note: '三浦西（尾崎）。第5金 (5/29) にも全品目',
    days: ['燃+不+びん・缶+ペット', '', '', '', '', '', '', '', '', '', '', '', '', '', '燃+不+びん・缶+ペット', '', '', '', '', '', '', '', '', '', '', '', '', '', '燃+不+びん・缶+ペット', '', ''] },
  { pdf: '65710.pdf', course: '7', month: '2026-09', note: '伊吹町北通の一部。9/30 に可燃のアイコンが無い。第5火 (9/29) にびん・缶',
    days: ['不+ペット', '燃', '', '', '燃', '', '', 'びん・缶', '燃', '', '', '燃', '', '', '不+ペット', '燃', '', '', '燃', '', '', 'びん・缶', '燃', '', '', '燃', '', '', 'びん・缶', '?'] },
];

function checkSamples(docs) {
  const LBL = { 燃: ['burnable'], 不: ['non_burnable'], 'びん・缶': ['glass_bottle', 'beverage_can'], ペット: ['pet_bottle'], 紙: ['paper'] };
  let n = 0; const bad = [];
  for (const s of PDF_SAMPLES) {
    const y = docs.get(s.course);
    if (!y || !y.metadata.source.pdf_url.endsWith(`/${s.pdf}`)) throw new Error(`PDF_SAMPLES: コース ${s.course} の PDF が ${s.pdf} でない`);
    const ex = expandRange(PERIOD, y.rules, y.overrides ?? [], y.unknown_periods ?? []);
    const [yy, mm] = s.month.split('-').map(Number);
    const last = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
    if (s.days.length !== last) throw new Error(`PDF_SAMPLES: ${s.pdf} ${s.month} は ${last} 日あるが ${s.days.length} 件`);
    s.days.forEach((v, i) => {
      const d = `${s.month}-${String(i + 1).padStart(2, '0')}`;
      n++;
      if (v === '?') { if (!isUnknown(d, y.unknown_periods)) bad.push(`${s.pdf} ${d} 目視は食い違いの日だが unknown_periods に無い`); return; }
      const want = v === '' || v === '休' ? [] : v.split('+').flatMap((x) => { if (!LBL[x]) throw new Error(`PDF_SAMPLES の「${x}」を知らない`); return LBL[x]; });
      const got = ex.get(d) ?? [];
      if (want.sort().join() !== [...got].sort().join()) bad.push(`${s.pdf} ${d} 目視 [${want}] / YAML [${got}]`);
    });
  }
  return { n, bad };
}

const docs = loadDocs();
const base = check(docs);
const samples = checkSamples(docs);
console.log(`照合 (目視の PDF_SAMPLES ${PDF_SAMPLES.length} か月): ${samples.n} 日で不一致 ${samples.bad.length}`);
for (const x of samples.bad) console.log('  ', x);
if (base.bad.length || samples.bad.length) process.exit(1);

if (process.argv.includes('--mutate')) {
  const clone = () => new Map([...docs].map(([k, v]) => [k, structuredClone(v)]));
  const rule = (y, cat) => y.rules.find((r) => r.category === cat);
  const MUTATIONS = [
    ['1 可燃の 2 つ目の曜日を変える (水・土→水・金)', (m) => { const r = rule(m.get('1'), 'burnable'); r.days = [r.days[0], 'FR']; }],
    ['3 不燃 第1・3→第1・4', (m) => { rule(m.get('3'), 'non_burnable').occurrences = [1, 4]; }],
    ['5 びん・缶から缶だけ消す', (m) => { const y = m.get('5'); y.rules = y.rules.filter((r) => r.category !== 'beverage_can'); }],
    ['8 ペットボトルの曜日を変える', (m) => { const r = rule(m.get('8'), 'pet_bottle'); r.days = ['SA']; }],
    ['12 蒋淵（大島）の可燃の日を 1 つ消す', (m) => { const r = rule(m.get('12'), 'burnable'); r.dates = r.dates.slice(1); }],
    ['14 下波（大池）の可燃 第1・3→第2・4', (m) => { rule(m.get('14'), 'burnable').occurrences = [2, 4]; }],
    ['17 三浦西（尾崎）の可燃に第4金 (2026-05-22) を足す', (m) => { const r = rule(m.get('17'), 'burnable'); r.dates = [...r.dates, '2026-05-22']; }],
    ['18 吉田橋上の古紙を消す', (m) => { const y = m.get('18'); y.rules = y.rules.filter((r) => r.category !== 'paper'); y.overrides = y.overrides.filter((o) => o.category !== 'paper'); }],
    ['23 三間の不燃 火→水', (m) => { rule(m.get('23'), 'non_burnable').days = ['WE']; }],
    ['25 三間のペットボトル 第2・4→第1・3', (m) => { rule(m.get('25'), 'pet_bottle').occurrences = [1, 3]; }],
    ['27 岩松の古紙の日を 1 つ 1 週ずらす', (m) => { const r = rule(m.get('27'), 'paper'); const t = new Date(`${r.dates[0]}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + 7); r.dates = [t.toISOString().slice(0, 10), ...r.dates.slice(1)]; }],
    ['23 三間 (是能ほか) の年始の休み (1/1 のペット) を外す', (m) => { const y = m.get('23'); y.overrides = y.overrides.filter((o) => !o.cancelled); }],
    ['31 平日 (2026-06-16 火) に休止を足す', (m) => { m.get('31').overrides.push({ date: '2026-06-16', cancelled: true, note: 'カレンダーに「休」' }); }],
  ];
  console.log('改竄試験:');
  let missed = 0;
  for (const [name, f] of MUTATIONS) {
    const m = clone();
    const before = JSON.stringify([...m]);
    f(m);
    if (JSON.stringify([...m]) === before) throw new Error(`改竄が空振り: ${name}`);
    const r = check(m, true), sm = checkSamples(m);
    const hit = r.bad.length + sm.bad.length;
    console.log(`   ${hit ? '検出' : '見逃し'}: ${name} (一覧 ${r.bad.length} / 目視 ${sm.bad.length})`);
    if (!hit) missed++;
  }
  if (missed) process.exit(1);
}
