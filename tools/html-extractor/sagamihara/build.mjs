// 相模原市: 市公式「地域別収集曜日」の区別 HTML 表 3 ページから course YAML を出力する。
// 入力は research/ の写し (クラウドブラウザのアクセシビリティツリーから表の行を写したもの)。
// この作業環境から市サイトへ直接つながらないため、写しを一次ソースの代わりにする (README 参照)。
//
// 列と正典カテゴリの対応 (taxonomy.yaml。品目は令和8年10月の変更チラシ):
//   燃やすしかないごみ（一般ごみ） (週2)      = burnable
//   資源 (週1)                                 = glass_bottle + beverage_can + metal + cloth + paper (同日)
//   プラスチック (週1)                         = plastic
//   ペットボトル・有害ごみ (週1)               = pet_bottle + hazardous (同日)
// 祝日も収集する。年末年始は令和8年度の告知どおり 12/31〜1/3 を全区分休止。
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { courseDoc, writeCourses } from '../../_lib/emit.mjs';
import { signatureKey, cancelledOverrides } from '../../_lib/schedule.mjs';
import { parseWardText, parseNightText } from './parse.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const MUNI = join(HERE, '..', '..', '..', 'municipalities', 'kanagawa', 'sagamihara');
const RESEARCH = join(MUNI, 'research');
const PERIOD = '2026-10--2027-03';
const EXTRACTED_AT = process.env.EXTRACTED_AT || (() => { throw new Error('EXTRACTED_AT env 必須'); })();
const BOOKLET = 'https://www.city.sagamihara.kanagawa.jp/_res/projects/default_project/_page_/001/008/347/nittei_202610.pdf';
const YEAR_END = ['2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'];
const YEAR_END_NOTE = '年末年始休止 (12/31〜1/3、全区分)';

const WARDS = [
  { ja: '緑区', romaji: 'midori', file: '1008307-midori.txt', lg: '141518' },
  { ja: '中央区', romaji: 'chuo', file: '1008308-chuo.txt', lg: '141526' },
  { ja: '南区', romaji: 'minami', file: '1008309-minami.txt', lg: '141534' },
];
const DAY_JA = { MO: '月', TU: '火', WE: '水', TH: '木', FR: '金', SA: '土', SU: '日' };
const ja = (days) => days.map((d) => DAY_JA[d]).join('・');
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

export function toRules(row) {
  const w = (category, days) => ({ category, pattern: 'weekly', days });
  return [
    w('burnable', row.burn),
    w('glass_bottle', row.shigen),
    w('beverage_can', row.shigen),
    w('metal', row.shigen),
    w('cloth', row.shigen),
    w('paper', row.shigen),
    w('plastic', row.pla),
    w('pet_bottle', row.petYugai),
    w('hazardous', row.petYugai),
  ];
}

// --- ABR (fetch-yomi.mjs) ---
let ABR;
try { ABR = JSON.parse(readFileSync(join(HERE, 'cache', 'abr-town.json'), 'utf8')).towns; }
catch { throw new Error('cache/abr-town.json がありません。node fetch-yomi.mjs を先に実行'); }
const abrBy = (base) => ABR.filter((t) => t.oaza === base);
const stat = { areas: 0, yomi: 0, yomiOtherWard: [], id: 0, noYomi: [] };
function yomiOf(base, lg) {
  const inWard = abrBy(base).filter((t) => t.lg === lg);
  const pool = inWard.length ? inWard : abrBy(base); // 区境で割れた同じ大字 (下九沢・田名) は他区の行の読みを使う
  const kanas = new Set(pool.map((t) => t.kana).filter(Boolean));
  if (kanas.size !== 1) return { yomi: undefined };
  return { yomi: [...kanas][0], otherWard: !inWard.length };
}
function idOf(base, lg, chome) {
  const hit = abrBy(base).filter((t) => t.lg === lg && t.chome_number === chome);
  return hit.length === 1 ? `${hit[0].lg}-${hit[0].id}` : undefined;
}

// --- 夜間収集 (1008310) ---
const NIGHT = parseNightText(readFileSync(join(RESEARCH, '1008310-night.txt'), 'utf8'));
const nightUsed = new Set();
function nightNote(row, chome) {
  const hits = [];
  for (const n of NIGHT) {
    for (const p of n.parts) {
      if (p.base !== row.base) continue;
      if (chome !== null && p.chomes.length && !p.chomes.includes(chome)) continue;
      if (chome === null && row.chomes.length) continue;
      hits.push({ n, p });
    }
  }
  if (!hits.length) return null;
  const notes = [];
  for (const { n, p } of hits) {
    nightUsed.add(`${n.district}|${p.base}`);
    if (!same(n.shigen, row.shigen) || !same(n.pla, row.pla) || !same(n.petYugai, row.petYugai))
      throw new Error(`${row.label}: 夜間地区 ${n.district} の資源・プラ・ペットの曜日が表と違う (未対応)`);
    const days = same(n.burn, row.burn)
      ? '曜日は表と同じ'
      : `曜日は${ja(n.burn)}で、表の${ja(row.burn)}と違う`;
    notes.push(`${p.text} (${n.district}) は燃やすしかないごみを夜間に戸別収集する。${days}`);
  }
  return [...new Set(notes)].join(' / ');
}

// --- 区ごとに行を読み、日程の同じ行を 1 コースに畳む ---
const docs = [];
const summary = [];
const markedRows = [];
for (const ward of WARDS) {
  const { url, rows } = parseWardText(readFileSync(join(RESEARCH, ward.file), 'utf8'));
  const bySig = new Map();
  for (const row of rows) {
    if (row.wardOnly && row.wardOnly !== ward.ja) throw new Error(`${row.label}: ${ward.ja} の表に別の区の注記`);
    if (row.marks.length) markedRows.push(`${ward.ja}|${row.base}`);
    const rules = toRules(row);
    const sig = signatureKey(rules);
    if (!bySig.has(sig)) bySig.set(sig, { rules, areas: [] });
    const { yomi, otherWard } = yomiOf(row.base, ward.lg);
    const units = row.chomes.length ? row.chomes : [null];
    for (const chome of units) {
      const name = chome === null ? row.label : `${row.base}${chome}丁目`;
      const id = row.qualifier ? undefined : idOf(row.base, ward.lg, chome);
      const note = row.marks.length ? nightNote(row, chome) : null;
      stat.areas++;
      if (yomi) stat.yomi++; else stat.noYomi.push(name);
      if (yomi && otherWard) stat.yomiOtherWard.push(name);
      if (id) stat.id++;
      bySig.get(sig).areas.push({
        name,
        ...(yomi ? { yomi } : {}),
        ...(id ? { machiaza_id: [id] } : {}),
        ...(note ? { note } : {}),
      });
    }
  }
  // コース番号: 区内で署名の文字列順 (決定的)。
  const sigs = [...bySig.keys()].sort();
  sigs.forEach((sig, i) => {
    const { rules, areas } = bySig.get(sig);
    const names = new Set();
    for (const a of areas) { if (names.has(a.name)) throw new Error(`${ward.ja}: 同じ名前の area が 2 つ: ${a.name}`); names.add(a.name); }
    // 読みの昇順 (コードポイント順)。読みの無い area は後ろに名前順で。
    areas.sort((a, b) => {
      if (a.yomi && b.yomi) return a.yomi < b.yomi ? -1 : a.yomi > b.yomi ? 1 : (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
      if (a.yomi) return -1;
      if (b.yomi) return 1;
      return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
    });
    docs.push(courseDoc({
      city: 'sagamihara',
      course: `${ward.romaji}-${i + 1}`,
      courseNameJa: `${ward.ja} 燃やすしかないごみ ${ja(rules[0].days)} / 資源 ${ja(rules[1].days)} / プラ ${ja(rules[6].days)} / ペット・有害 ${ja(rules[7].days)}`,
      areas,
      period: PERIOD,
      source: {
        edition_ja: '令和8年10月1日からの収集曜日',
        source_url: url,
        cover_pdf_url: BOOKLET,
        extracted_at: EXTRACTED_AT,
        extracted_by: 'claude-opus-5-5',
        verified_by: 'claude-opus-5-5(市公式 HTML 表の写しから機械変換。冊子「資源とごみの日程・出し方」令和8年10月版 p38-39 の曜日一覧と全126行×4区分を目視で照合し不一致0。日付入りのカレンダーは市が出していないため日付レベルの独立照合は無い)',
      },
      rules,
      overrides: cancelledOverrides(rules, YEAR_END, YEAR_END_NOTE),
    }));
  });
  summary.push(`${ward.ja} (${ward.romaji}): ${rows.length}行 → ${sigs.length}コース`);
}

// 夜間地区のすべての範囲がどこかの【注】行に当たり、【注】行のすべてに夜間地区があること。
for (const n of NIGHT) for (const p of n.parts)
  if (!nightUsed.has(`${n.district}|${p.base}`)) throw new Error(`夜間地区 ${n.district} の ${p.base} に当たる【注】行が無い`);
for (const k of markedRows) {
  const base = k.split('|')[1];
  if (!NIGHT.some((n) => n.parts.some((p) => p.base === base))) throw new Error(`${k}: 【注】行に当たる夜間地区が無い`);
}

const n = writeCourses(MUNI, PERIOD, docs);
console.log(summary.join('\n'));
console.log(`wrote ${n} courses → ${MUNI}/${PERIOD}/`);
console.log(`areas: ${stat.areas} (yomi ${stat.yomi} / machiaza_id ${stat.id})`);
if (stat.yomiOtherWard.length) console.log(`読みを他区の ABR 行から取った: ${stat.yomiOtherWard.join('、')}`);
if (stat.noYomi.length) console.log(`yomi 未付与: ${stat.noYomi.join('、')}`);
