// 高崎市の照合。生成 course YAML を次と突き合わせる。
//
//  A. 年間収集カレンダー (令和8年度) の「燃やせないごみ・資源物収集日」の日付表 (高崎・箕郷・群馬・榛名・吉井)
//     テキスト層の日の数字を cal_grid.py で読み、まとまり (曜日の組) ごとの 24 日 (12 か月 × 2 回) を、
//     そのまとまりの町内会が入っている course の展開 (non_burnable、吉井の資源物の欄は paper) と比べる。
//     高崎地域の版はまとまりの「1・3 月曜」と町内会名、燃やせるごみの曜日 (ページの見出し) もテキストで読める。
//     ほかの 4 地域は文字が図形なので、まとまりの見出しと町内会名を画像から目視で写した (MANUAL)。
//  A'. 町内会の割り当て: カレンダーのまとまりの町内会と、表 (5492.html) でその曜日の組の町内会を比べる。
//  K. 倉渕地域の年間収集カレンダー (日めくり型): セルの塗りの色で、可燃ごみ (1・2・4・6区 / 3・5・7・8区)・
//     不燃ごみ・資源物収集の日を読み、倉渕の course の展開と全日で比べる。どの区の不燃ごみの日かは図形の字なので、
//     目視で写した 12 日 (KURABUCHI_NB_SAMPLES) で確かめる。
//  S. 新町地域: 新町地域のページ (1518.html) の表と 5492.html の表 (新町地域にはカレンダーが無い)。
//  R. 高崎地域の表の「〜地域の別表をご覧ください」の行の町名が、その地域の表にあるか。
//
// **生成と共有しているもの**: 品目の組 (sources.mjs の GROUPS)。A は燃やせないごみ (と吉井の資源物) の日付しか
// 読まないので、同じ日の資源物・危険物の品目の割り当ての誤りは見つからない。燃やせるごみの日付は K だけが日で読む。
// 年末年始の休み (12/30〜1/3) はカレンダーの「収集なし」のマスと K の塗りの無い日で確かめる。
//
// 使い方: node verify.mjs [--mutate]   (先に node fetch.mjs と build)
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse as yamlParse } from 'yaml';
import { expandRange, periodDates } from '../../_lib/schedule.mjs';
import { ruleOfThreePct } from '../../_lib/verify.mjs';
import { HERE, CACHE, PERIOD, REGIONS } from './sources.mjs';
import { parseRows } from './parse.mjs';
import { splitNames } from './areas.mjs';
import { calGrid, parseLabel, calendarKeys, tableKeys } from './calendar.mjs';
import { DOW_JA, monthsOf, isoOf } from './rules.mjs';

const DIR = join(HERE, '../../../municipalities/gunma/takasaki', PERIOD);
const loadDocs = () => readdirSync(DIR).filter((f) => f.startsWith('course-')).map((f) => yamlParse(readFileSync(join(DIR, f), 'utf8')));
const months = monthsOf(PERIOD);
const dates = periodDates(PERIOD);
const rows = parseRows(readFileSync(join(CACHE, '5492.html'), 'utf8'));
const prefixed = (region, name) => (['倉渕', '新町', '群馬', '箕郷', '吉井'].includes(region) ? `${region}地域 ${name}` : name);

// course の展開から、ある品目の日付の集合
const catDates = (doc, cat) => {
  const ex = expandRange(PERIOD, doc.rules, doc.overrides ?? [], doc.unknown_periods ?? []);
  return new Set([...ex].filter(([, cs]) => cs.includes(cat)).map(([d]) => d));
};
const areaCourse = (docs) => new Map(docs.flatMap((d) => d.metadata.areas.map((a) => [a.name, d])));

// カレンダーのまとまり → 24 日 (null は「収集なし」のマス)
const groupDates = (g) => months.flatMap(({ y, m }, i) => [g.first[i], g.second[i]].map((d) => (d == null ? null : isoOf(y, m, d))));

// ---- 目視で写したもの (画像は municipalities/gunma/takasaki/research/) ----
// まとまりは PDF の上から順。towns は表の町内会名の書き方に寄せずに、カレンダーの字のまま写した
const MANUAL = {
  '37139.pdf': [ // 箕郷地域
    { burnable: ['TU', 'FR'], nb: '1・3水曜', towns: ['本田上区', '本田下区', '新屋敷区', '今宮区', '生原1区', '生原2区', '生原中区', '東区', '金敷平区', '風原', '本村区', '原山区', '蟹沢区', '下善地区', '中善地区', '上善地区', '駒寄区', '白川区', '白川辻区', '和田山区'] },
    { burnable: ['MO', 'TH'], nb: '2・4水曜', towns: ['第1区', '第2区', '第3区', '第4区', '第12区', '第13区', '第14区', '第15区', '南区', '下芝区', '新田上区', '松之沢区', '北松原区', '西松原区', '東松原区', '卜神区', '天神区', '原中区', '第9区', '第10区', '第11区北', '第11区南'] },
  ],
  '37141.pdf': [ // 群馬地域
    { burnable: ['TU', 'FR'], nb: '1・3木曜', towns: ['金古1区', '金古2区', '金古5区', '金古町四ツ家愛宕', '金古町土俵'] },
    { burnable: ['TU', 'FR'], nb: '1・3水曜', towns: ['金古町諏訪', '金古6区', '金古町王塚', '足門9区', '足門29区', '足門町中央', '足門町南', '中里区'] },
    { burnable: ['TU', 'FR'], nb: '2・4木曜', towns: ['引間区', '塚田区', '稲荷台区', '冷水区', '後疋間区', '東国分区', '西国分区', '北原区'] },
    { burnable: ['MO', 'TH'], nb: '1・3金曜', towns: ['保渡田区', '井出区', '三ツ寺区'] },
    { burnable: ['MO', 'TH'], nb: '2・4水曜', towns: ['棟高区', '観音寺区', '観音寺東区', '菅谷区'] },
    { burnable: ['MO', 'TH'], nb: '2・4金曜', towns: ['中泉区', '福島区'] },
  ],
  '37144.pdf': [ // 榛名地域
    { burnable: ['MO', 'TH'], nb: '1・3水曜', towns: ['下室田町', '中室田町', '上室田町', '榛名山町', '榛名湖町'] },
    { burnable: ['TU', 'FR'], nb: '2・4水曜', towns: ['上里見町', '中里見町', '下里見町', '上大島町', '高浜町', '本郷町', '白岩町', '十文字町', '宮沢町', '三ツ子沢町', '神戸町'] },
  ],
  '37146.pdf': [ // 吉井地域 (左: 燃やせないごみ・資源物 (飲料缶・びん類・乾電池など)、右: 資源物 (紙類・ペットボトル))
    { burnable: ['MO', 'TH'], nb: '1・3火曜', towns: ['吉井川', '吉井(かじ町を除く)'] },
    { burnable: ['MO', 'TH'], nb: '2・4火曜', towns: ['下長根', '長根', '西吉井団地'] },
    { burnable: ['MO', 'TH'], nb: '1・3金曜', towns: ['中島', '馬庭', '南陽台'] },
    { burnable: ['MO', 'TH'], nb: '2・4金曜', towns: ['多胡', '高', '神保', '塩', '東谷', '大沢'] },
    { burnable: ['TU', 'FR'], nb: '1・3月曜', towns: ['岩崎', '下奥平', '上奥平', '坂口', '小根'] },
    { burnable: ['TU', 'FR'], nb: '2・4月曜', towns: ['矢田', '多比良', '深沢', '石神', '小串(東吉井団地を除く)'] },
    { burnable: ['TU', 'FR'], nb: '1・3木曜', towns: ['小棚(小根を除く)', '片山', '本郷(西吉井団地を除く)', '塩川', 'かじ町', '池'] },
    { burnable: ['TU', 'FR'], nb: '2・4木曜', towns: ['東吉井団地', '黒熊', '岩井', '小暮'] },
    { chunk: 1, burnable: ['MO', 'TH'], res: '1・3水曜' },
    { chunk: 1, burnable: ['TU', 'FR'], res: '2・4水曜' },
  ],
};
// カレンダーと表で町内会の書き方が違うもの (地域:表の名前 → カレンダーの名前)
const MANUAL_ALIAS = {
  '群馬:足門': ['足門9区', '足門29区', '足門町中央', '足門町南'], // 表は「足門（全区）」
  '箕郷:第11区（北・南）': ['第11区北', '第11区南'],
};
const manualKey = (region, s) => {
  let k = s.replace(/\((.+を除く)\)$/, '');
  if (region === '群馬') k = k.replace(/([^\d])区$/, '$1');
  return k;
};

// 高崎地域: 表の鍵 → カレンダーの鍵 (書き方の違い。どちらも同じ町内会を指すと読んだもの)
const ALIAS = {
  '中尾町（中尾団地）': ['中尾団地'], '山名町（山名団地）': ['山名団地'], '中豊岡町（豊岡団地）': ['豊岡団地'],
  '石原町（鶴辺団地）': ['鶴辺団地'], '寺尾町（見晴台）': ['見晴台'], '寺尾町（のぞみの園）': ['のぞみの園'],
  '島野町（一ツ谷町）': ['一ツ谷町'], '八幡町（群馬八幡）': ['群馬八幡町'], 下京目: ['京目町（下京目）'],
  '並榎町（北部）': ['並榎町（北）'], 日光町: ['日光町（1）'], 片岡町二丁目: ['片岡町二丁目（1）', '片岡町二丁目（2）'],
  問屋町一丁目: ['問屋町'], 問屋町二丁目: ['問屋町'], 問屋町三丁目: ['問屋町'], 問屋町四丁目: ['問屋町'], 問屋町西一丁目: ['問屋町'], 問屋町西二丁目: ['問屋町'],
  緑町一丁目: ['緑町'], 緑町二丁目: ['緑町'], 緑町三丁目: ['緑町'], 緑町四丁目: ['緑町'],
};
// 表にあってカレンダーに無い (meta.yaml と area の note に書いた)
export const ONLY_TABLE = ['佐野窪町', '東貝沢町二丁目（貝沢2）', '東貝沢町二丁目（貝沢3）', '東貝沢町三丁目', '東貝沢町四丁目'];
// 食い違い: 表は 火金 / 第1・3水、カレンダーは栄町を 火金 / 第1・3月 の欄にだけ書く (unknown_periods にした)
export const CONFLICT = ['栄町'];

function checkA(docs, { quiet = false } = {}) {
  const byArea = areaCourse(docs);
  let groups = 0, cells = 0, bad = 0;
  const log = (s) => { bad++; if (!quiet) console.log(`  ${s}`); };
  const nbOf = (doc, cat) => [...catDates(doc, cat)];
  // カレンダーのまとまりの 24 日と、course の展開の 24 日 (年末年始の休みの日は null)
  const compare = (where, g, doc, cat) => {
    const got = groupDates(g);
    const exp = new Set(nbOf(doc, cat));
    for (const d of got) {
      cells++;
      if (d != null && !exp.has(d)) log(`${where}: カレンダーの ${d} が ${doc.metadata.course} の ${cat} に無い`);
    }
    const want = new Set(got.filter(Boolean));
    for (const d of exp) if (!want.has(d)) log(`${where}: ${doc.metadata.course} の ${cat} ${d} がカレンダーに無い`);
    // 「収集なし」のマスは年末年始の休みの日に当たるはず
    months.forEach(({ y, m }, i) => {
      if (g.first[i] == null && !(y === 2027 && m === 1)) log(`${where}: ${m}月 に収集なしのマス`);
    });
  };

  // 高崎地域 (テキストで全部読める)
  const tk = calGrid('groups', REGIONS.高崎.calendar.file);
  const tableSig = new Map(); // 生成 course の鍵 → Set(sig)
  const calSig = new Map();
  const sig = (burn, nb) => `${burn.join('-')}|${nb.occurrences.join('')}${(nb.day ?? nb.days[0])}`;
  const add = (m, k, s) => { if (!m.has(k)) m.set(k, new Set()); m.get(k).add(s); };
  // 生成した course の area (高崎地域のもの) → 鍵 → その course の (燃やせるごみの曜日, 燃やせないごみの第n曜日)
  const haruna = new Set(rows.filter((r) => r.region === '榛名').flatMap((r) => splitNames(r.names).map((x) => x.name)));
  for (const doc of docs) {
    const burn = doc.rules.find((r) => r.category === 'burnable').days;
    const nbr = doc.rules.find((r) => r.category === 'non_burnable');
    const s = nbr ? sig(burn, nbr) : `${burn.join('-')}|不明`;
    for (const a of doc.metadata.areas) {
      if (/^(倉渕|新町|群馬|箕郷|吉井)地域 /.test(a.name) || haruna.has(a.name)) continue;
      for (const k of tableKeys({ name: a.name, note: a.note })) for (const ck of ALIAS[k] ?? [k]) add(tableSig, ck, s);
    }
  }
  for (const g of tk) {
    groups++;
    if (g.burnable.length !== 1) throw new Error('高崎地域のカレンダーのページの燃やせるごみの曜日が読めない');
    const burn = g.burnable[0].map((x) => DOW_JA[x]);
    const nb = parseLabel(g.label);
    const s = sig(burn, nb);
    const keys = calendarKeys(g.towns);
    for (const k of keys) add(calSig, k, s);
    const want = `${burn.map((d) => d.toLowerCase()).join('-')}-${nb.day.toLowerCase()}${nb.occurrences.join('')}`;
    const doc = docs.find((d) => d.metadata.course === want);
    if (!doc) { log(`高崎 ${g.label}: course ${want} が無い`); continue; }
    compare(`高崎 p${g.page} ${g.label}`, g, doc, 'non_burnable');
  }
  // 町内会の割り当て (表 ↔ カレンダー)
  let townOk = 0;
  const only = { table: [], cal: [], diff: [] };
  for (const k of new Set([...tableSig.keys(), ...calSig.keys()])) {
    const a = [...(tableSig.get(k) ?? [])].sort().join(), b = [...(calSig.get(k) ?? [])].sort().join();
    if (a === b) townOk++;
    else if (!b) only.table.push(k);
    else if (!a) only.cal.push(k);
    else only.diff.push(`${k} 表[${a}] カレンダー[${b}]`);
  }
  const expectTable = ONLY_TABLE.slice().sort().join(), gotTable = only.table.sort().join();
  if (gotTable !== expectTable) log(`高崎: 表にだけある町内会 ${gotTable} (既知 ${expectTable})`);
  if (only.cal.length) log(`高崎: カレンダーにだけある町内会 ${only.cal}`); // 下和田町五丁目はカレンダーから補ったので無い
  if (only.diff.length !== 1 || only.diff[0] !== '栄町 表[TU-FR|13MO,TU-FR|不明] カレンダー[TU-FR|13MO]') log(`高崎: 割り当ての食い違い ${only.diff}`);

  // 目視で写した 4 地域
  let manualTowns = 0;
  for (const [file, specs] of Object.entries(MANUAL)) {
    const region = Object.entries(REGIONS).find(([, v]) => v.calendar?.file === file)[0];
    const gs = calGrid('groups', file);
    if (gs.length !== specs.length) { log(`${file}: まとまり ${gs.length} (目視 ${specs.length})`); continue; }
    const tableAreas = rows.filter((r) => r.region === region && !r.redirect)
      .flatMap((r) => splitNames(r.names).map((a) => ({ a, r })));
    const seen = new Set();
    gs.forEach((g, i) => {
      groups++;
      const sp = specs[i];
      if ((g.chunk ?? 0) !== (sp.chunk ?? 0)) log(`${file} まとまり ${i + 1}: 列が違う`);
      if (sp.res) {
        // 資源物 (紙類・ペットボトル) の欄: その燃やせるごみの曜日の course すべて
        const res = parseLabel(sp.res);
        const ds = docs.filter((d) => d.metadata.course.startsWith(`yoshii-${sp.burnable.map((x) => x.toLowerCase()).join('-')}-`));
        if (!ds.length) log(`${file} まとまり ${i + 1}: course が無い`);
        for (const d of ds) {
          if (!d.metadata.course.endsWith(`res-${res.day.toLowerCase()}${res.occurrences.join('')}`)) log(`${file} まとまり ${i + 1}: ${d.metadata.course} の資源物の日`);
          compare(`${file} まとまり ${i + 1}`, g, d, 'paper');
        }
        return;
      }
      const nb = parseLabel(sp.nb);
      const groupDocs = new Set();
      for (const t of sp.towns) {
        const k = manualKey(region, t);
        const hit = tableAreas.filter(({ a }) => (MANUAL_ALIAS[`${region}:${a.name}`] ?? [a.name]).includes(k));
        if (hit.length !== 1) { log(`${file} まとまり ${i + 1}: 「${t}」が表に ${hit.length} 件`); continue; }
        const { a, r } = hit[0];
        seen.add(a.name);
        manualTowns++;
        if (r.burnable.join() !== sp.burnable.join() || sig(r.burnable, r.nb) !== sig(sp.burnable, nb)) log(`${file}: ${t} 表は ${sig(r.burnable, r.nb)}、カレンダーは ${sig(sp.burnable, nb)}`);
        const doc = byArea.get(prefixed(region, a.name));
        if (!doc) { log(`${file}: ${t} の course が無い`); continue; }
        groupDocs.add(doc);
      }
      for (const doc of groupDocs) compare(`${file} まとまり ${i + 1} ${doc.metadata.course}`, g, doc, 'non_burnable');
    });
    const missing = tableAreas.filter(({ a }) => !seen.has(a.name)).map(({ a }) => a.name);
    if (missing.length) log(`${file}: カレンダーに無い表の町内会 ${missing}`);
  }
  return { groups, cells, bad, townOk, manualTowns };
}

// ---- K. 倉渕 ----
// 目視: 不燃ごみの日の区 (図形の字)。4・12・1 月の 12 日
export const KURABUCHI_NB_SAMPLES = [
  ['2026-04-01', '1区2区'], ['2026-04-08', '3区4区'], ['2026-04-15', '5区6区'], ['2026-04-22', '7区8区'],
  ['2026-12-02', '1区2区'], ['2026-12-09', '3区4区'], ['2026-12-16', '5区6区'], ['2026-12-23', '7区8区'],
  ['2027-01-06', '1区2区'], ['2027-01-13', '3区4区'], ['2027-01-20', '5区6区'], ['2027-01-27', '7区8区'],
];
function checkK(docs, { quiet = false } = {}) {
  const grid = calGrid('kurabuchi', REGIONS.倉渕.calendar.file);
  const kd = docs.filter((d) => d.metadata.course.startsWith('kurabuchi-'));
  const ku = (d) => d.metadata.areas.map((a) => Number(/^倉渕地域 (\d)区/.exec(a.name)[1]));
  const union = (cat, pred = () => true) => new Set(kd.filter(pred).flatMap((d) => [...catDates(d, cat)]));
  const A = union('burnable', (d) => ku(d).every((n) => [1, 2, 4, 6].includes(n)));
  const B = union('burnable', (d) => ku(d).every((n) => [3, 5, 7, 8].includes(n)));
  const NB = union('non_burnable');
  const RES = union('paper');
  let bad = 0, n = 0;
  const log = (s) => { bad++; if (!quiet) console.log(`  K: ${s}`); };
  if (grid.length !== dates.length) log(`日数 ${grid.length}`);
  for (const c of grid) {
    const y = c.month >= 4 ? 2026 : 2027;
    const d = isoOf(y, c.month, c.day);
    const want = [A.has(d) && 'burn_A', B.has(d) && 'burn_B', NB.has(d) && 'nb', RES.has(d) && 'res'].filter(Boolean).sort();
    n++;
    if (want.join() !== c.kinds.join()) log(`${d}: カレンダー [${c.kinds}] / course [${want}]`);
  }
  for (const [d, label] of KURABUCHI_NB_SAMPLES) {
    const ks = label.match(/\d/g).map(Number);
    const have = kd.filter((doc) => catDates(doc, 'non_burnable').has(d)).flatMap(ku).sort();
    if (have.join() !== ks.join()) log(`${d} の不燃ごみ: カレンダー ${label} / course ${have}区`);
  }
  return { bad, n };
}

// ---- S. 新町 ----
function checkS() {
  const t = readFileSync(join(CACHE, '1518.html'), 'utf8').replace(/<[^>]+>/g, '\n').split('\n').map((x) => x.trim()).filter(Boolean);
  const head = ['地区', '燃やせるごみ', '古紙類', '燃やせないごみ', '飲料缶', 'びん類', 'ペットボトル', '白色トレイ', '乾電池', 'ライター', '蛍光灯'];
  const i = t.indexOf('地区');
  if (t.slice(i, i + head.length).join() !== head.join()) throw new Error(`S: 1518.html の表の見出し ${t.slice(i, i + head.length)}`);
  const body = t.slice(i + head.length, i + head.length + 6);
  const want = ['国道17号線から北', '毎週　月曜日・木曜日', '第1・3水曜日', '国道17号線から南', '毎週　火曜日・金曜日', '第2・4水曜日'];
  if (body.join('|') !== want.join('|')) throw new Error(`S: 1518.html の表 ${JSON.stringify(body)}`);
  const sm = rows.filter((r) => r.region === '新町');
  const got = sm.map((r) => `${r.names}|${r.burnable}|${r.nb.occurrences.join('')}${r.nb.day}`).join(' / ');
  const exp = '第1収集区（国道17号線の北側）|MO,TH|13WE / 第2収集区（国道17号線の南側）|TU,FR|24WE';
  if (got !== exp) throw new Error(`S: 5492.html の新町地域 ${got}`);
}

// ---- R. 他地域の別表へ送る行 ----
// 「疋馬」は群馬地域の表にもカレンダーにも無い (同じ読みの「引間」はある。ABR も引間町だけ)。表の字のまま記録する
export const REDIRECT_MISSING = ['疋馬'];
const WHOLE_REGION = ['倉渕町', '新町（しんまち）', '箕郷町', '吉井町']; // 地域全体を送る行
function checkR() {
  let n = 0;
  const missing = [];
  for (const r of rows.filter((x) => x.redirect)) {
    n++;
    if (WHOLE_REGION.includes(r.names)) continue;
    const names = rows.filter((x) => x.region === r.redirect && !x.redirect).flatMap((x) => splitNames(x.names).map((a) => a.name));
    if (!names.some((x) => x.startsWith(r.names))) missing.push(r.names);
  }
  if (missing.join() !== REDIRECT_MISSING.join()) throw new Error(`R: 送り先の表に無い町名 ${missing} (既知 ${REDIRECT_MISSING})`);
  return n;
}

const docs = loadDocs();
const a = checkA(docs);
if (a.bad) throw new Error(`A: 不一致 ${a.bad}`);
console.log(`A: 年間収集カレンダー 5 本のまとまり ${a.groups} 個 (各 24 マス = ${a.groups * 24}) がすべて course の展開と一致 (年末年始の「収集なし」を含む)`);
console.log(`A': 町内会の割り当て: 高崎地域 ${a.townOk} 件一致 (既知の違い: 表だけ ${ONLY_TABLE.length}・食い違い 1 (栄町)。下和田町五丁目はカレンダーから補った)、目視 4 地域 ${a.manualTowns} 件一致`);
const k = checkK(docs);
if (k.bad) throw new Error(`K: 不一致 ${k.bad}`);
console.log(`K: 倉渕地域のカレンダー ${k.n} 日の塗り (可燃 2 組・不燃・資源物) が一致。不燃の区の目視 ${KURABUCHI_NB_SAMPLES.length} 日も一致`);
checkS();
console.log('S: 新町地域のページ (1518.html) の表と 5492.html の新町地域の行が一致');
console.log(`R: 高崎地域の表から他地域の別表へ送る ${checkR()} 行の町名が、その地域の表にある (既知の例外: ${REDIRECT_MISSING})`);

// 確率的信頼度: 独立に確かめた項目 = 燃やせないごみの日の組 (course ごとの 第n曜日)。燃やせるごみの曜日は K と A' の割り当てで
const nbCourses = docs.filter((d) => d.rules.some((r) => r.category === 'non_burnable')).length;
const N = a.groups + k.n / 7;
console.log(`確率的信頼度: A のまとまり ${a.groups} (各 24 日) + 倉渕 ${Math.round(k.n / 7)} 週 ≒ N ${Math.round(N)} で不一致 0 → 95% で <${ruleOfThreePct(Math.round(N))}/項目 (燃やせないごみのある course ${nbCourses})`);

// ---- 改竄試験 ----
if (process.argv.includes('--mutate')) {
  const clone = () => loadDocs();
  const find = (m, c) => m.find((d) => d.metadata.course === c);
  const cases = [
    ['mo-th-we13 の不燃を 第1・3 → 第2・4', (m) => { find(m, 'mo-th-we13').rules.filter((r) => r.category === 'non_burnable').forEach((r) => { r.occurrences = [2, 4]; }); }],
    ['tu-fr-mo13 の不燃の曜日 月→火', (m) => { find(m, 'tu-fr-mo13').rules.filter((r) => r.category === 'non_burnable').forEach((r) => { r.days = ['TU']; }); }],
    ['tu-fr-fr13 の元日の休みを消す (1/1 は第1金曜)', (m) => { const d = find(m, 'tu-fr-fr13'); d.overrides = d.overrides.filter((o) => o.date !== '2027-01-01'); }],
    ['mo-th-tu24 の area を tu-fr-tu24 へ移す (燃やせるごみの曜日の取り違え)', (m) => { const a = find(m, 'mo-th-tu24'); const b = find(m, 'tu-fr-tu24'); b.metadata.areas.push(a.metadata.areas.shift()); }],
    ['倉渕 mo-th-we1 の可燃 月木→月金', (m) => { find(m, 'kurabuchi-mo-th-we1').rules.find((r) => r.category === 'burnable').days = ['MO', 'FR']; }],
    ['倉渕 の資源物の 12 月を第4日曜に', (m) => { for (const d of m.filter((x) => x.metadata.course.startsWith('kurabuchi-'))) for (const r of d.rules.filter((x) => x.category === 'paper')) r.dates = r.dates.map((x) => (x === '2026-12-20' ? '2026-12-27' : x)); }],
    ['倉渕 tu-fr-we2 と tu-fr-we3 の不燃の週を入れ替え', (m) => { const a = find(m, 'kurabuchi-tu-fr-we2'); const b = find(m, 'kurabuchi-tu-fr-we3'); const x = a.metadata.areas; a.metadata.areas = b.metadata.areas; b.metadata.areas = x; }],
    ['吉井の資源物 (紙) 第1・3水 → 第1・3木', (m) => { for (const d of m.filter((x) => x.metadata.course.startsWith('yoshii-mo-th'))) for (const r of d.rules.filter((x) => x.category === 'paper')) r.days = ['TH']; }],
    ['元日の休みを消す (倉渕 tu-fr-we2、1/1 は金曜)', (m) => { const d = find(m, 'kurabuchi-tu-fr-we2'); d.overrides = d.overrides.filter((o) => o.date !== '2027-01-01'); }],
    ['年末 12/31 の休みを消す (mo-th-we24、12/31 は木曜)', (m) => { const d = find(m, 'mo-th-we24'); d.overrides = d.overrides.filter((o) => o.date !== '2026-12-31'); }],
  ];
  // 照合の範囲外: 倉渕以外の燃やせるごみの日付はカレンダーに日付で載らない (曜日の見出しだけ)。年末年始の燃やせるごみの休みは
  // 5815.html とカレンダーの文「12月30日〜1月3日の収集はお休み」だけが根拠で、生成と同じ資料
  const OUT_OF_SCOPE = ['年末 12/31 の休みを消す (mo-th-we24、12/31 は木曜)'];
  let detected = 0;
  for (const [name, mut] of cases) {
    const m = clone();
    const before = JSON.stringify(m);
    mut(m);
    if (JSON.stringify(m) === before) throw new Error(`改竄が空振り: ${name}`);
    const r = checkA(m, { quiet: true });
    const kk = checkK(m, { quiet: true });
    const hit = [r.bad && `A ${r.bad}`, kk.bad && `K ${kk.bad}`].filter(Boolean);
    console.log(`  改竄 ${name}: ${hit.length ? `検出 (${hit.join(', ')})` : '検出されない'}`);
    if (hit.length) detected++;
    else if (!OUT_OF_SCOPE.includes(name)) throw new Error(`改竄試験: ${name} を検出できない`);
  }
  console.log(`改竄試験: ${cases.length} 通り中 ${detected} 通りを検出。検出できない ${cases.length - detected} 通りは照合の範囲外 (meta.yaml に記録)`);
  if (detected + OUT_OF_SCOPE.length !== cases.length) throw new Error('改竄試験: 範囲外の数が合わない');
}
