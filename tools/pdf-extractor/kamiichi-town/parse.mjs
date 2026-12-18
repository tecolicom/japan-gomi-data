// 上市町 カレンダー PDF の読み取り結果 (calendar.py の JSON) を解釈する (build が使う)。
// verify は凡例の曜日と地区を自前の書き方で読み直す。
import { DISTRICTS } from './sources.mjs';

const JA_DAY = { 日: 'SU', 月: 'MO', 火: 'TU', 水: 'WE', 木: 'TH', 金: 'FR', 土: 'SA' };
export const zen2han = (s) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
const squash = (s) => s.replace(/[\s　]/g, '');

// 凡例の枠の見出し・欄の収集日程 → rule (category を除く)
//   「月曜日」「月曜日・木曜日」「毎週金曜日」→ weekly
//   「第２・第４水曜日」「毎月第２・４金曜日」→ monthly_nth
export function parseHead(head) {
  const h = zen2han(squash(head)).replace(/^毎週/, '');
  let m = /^([日月火水木金土])曜日(?:・([日月火水木金土])曜日)?$/.exec(h);
  if (m) return { pattern: 'weekly', days: [m[1], m[2]].filter(Boolean).map((d) => JA_DAY[d]) };
  m = /^(?:毎月)?第(\d)・(?:第)?(\d)([日月火水木金土])曜日$/.exec(h);
  if (m) return { pattern: 'monthly_nth', days: [JA_DAY[m[3]]], occurrences: [Number(m[1]), Number(m[2])] };
  throw new Error(`曜日の書き方が想定外 "${head}"`);
}

// area の名前。班で分ける所は「北島（8・9班）」「北島（8・9班を除く）」、地区名だけの所は「白萩西部地区」
export const partName = (unit, label) => `${unit}（${label}）`;
export function areasOf(d) {
  if (!d.units) return [{ district: d.name, unit: null, name: `${d.name}地区` }];
  return d.units.flatMap((u) => {
    const p = d.parts?.[u];
    if (!p) return [{ district: d.name, unit: u, name: u }];
    return [p.part, p.rest].map((label) => ({ district: d.name, unit: u, label, name: partName(u, label) }));
  });
}
export const ALL_AREAS = DISTRICTS.flatMap(areasOf);

// 凡例の枠の本文 → その枠の対象の area 名の配列
//   「◇上　市（西町、鍵町、柳町）◇音　杉（北島8・9班、…）◇白萩西部」
//   「※北島」は、同じ枠の「※北島は8・9班を除く」と組で「北島（8・9班を除く）」
export function parseBox(text) {
  let t = squash(text).replace(/\(/g, '（').replace(/\)/g, '）');
  const excl = new Map();
  for (const m of t.matchAll(/※([^※◇（）、]+?)は([^※◇（）、]+?)を除く/g)) {
    if (excl.has(m[1])) throw new Error(`「※${m[1]}は…を除く」が 2 回 (${text})`);
    excl.set(m[1], `${m[2]}を除く`);
  }
  t = t.replace(/※([^※◇（）、]+?)は([^※◇（）、]+?)を除く/g, '');
  const used = new Set();
  const out = [];
  const entries = t.split('◇');
  if (entries.shift() !== '') throw new Error(`枠の本文が ◇ で始まらない (${text})`);
  for (const e of entries) {
    const m = /^([^（）]+?)(?:（([^（）]*)）)?$/.exec(e);
    if (!m) throw new Error(`枠の項目が読めない "${e}" (${text})`);
    const d = DISTRICTS.find((x) => x.name === m[1]);
    if (!d) throw new Error(`凡例の地区 "${m[1]}" を知らない`);
    if (m[2] === undefined) { out.push(...areasOf(d).map((a) => a.name)); continue; }
    for (const tok of m[2].split('、')) {
      const starred = tok.startsWith('※');
      const u = tok.replace(/^※/, '');
      const p = d.parts?.[u];
      if (starred) {
        if (!p || excl.get(u) !== p.rest) throw new Error(`「※${u}」の除外 "${excl.get(u)}" が想定 (${p?.rest}) と違う`);
        used.add(u);
        out.push(partName(u, p.rest));
      } else if (d.units?.includes(u)) {
        out.push(...(p ? [p.part, p.rest].map((l) => partName(u, l)) : [u]));
      } else {
        const hit = Object.entries(d.parts || {}).find(([pu, pp]) => u === pu + pp.part || (pp.restAlias && u === pu + pp.restAlias));
        if (!hit) throw new Error(`凡例の "${u}" (${d.name}) を知らない`);
        const [pu, pp] = hit;
        out.push(partName(pu, u === pu + pp.part ? pp.part : pp.rest));
      }
    }
  }
  for (const k of excl.keys()) if (!used.has(k)) throw new Error(`「※${k}は…を除く」に対応する「※${k}」が無い (${text})`);
  if (new Set(out).size !== out.length) throw new Error(`枠の中で同じ area が 2 回 (${text})`);
  return out;
}

// 暦のマス → Map<iso, {codes, nashi, nomi, red, combined}>。12 か月の全日がちょうど 1 回ずつ出ること。
// 「24/31」のように 2 日分のマスは、札と印を両方の日に付ける (combined に相手の日を入れる)。
export function cellsByDate(months, fiscalYear) {
  const out = new Map();
  const pad = (n) => String(n).padStart(2, '0');
  for (const m of months) {
    const y = m.month >= 4 ? fiscalYear : fiscalYear + 1;
    const last = new Date(y, m.month, 0).getDate();
    for (const c of m.cells) {
      const days = [c.day, c.extra].filter((x) => x !== null && x !== undefined);
      for (const d of days) {
        if (d < 1 || d > last) throw new Error(`${m.month}月 に ${d} 日のマス`);
        const key = `${y}-${pad(m.month)}-${pad(d)}`;
        if (out.has(key)) throw new Error(`${key} のマスが 2 つ`);
        const dow = new Date(y, m.month - 1, d).getDay();
        if (dow !== c.col) throw new Error(`${key} のマスの列 ${c.col} が曜日 ${dow} と違う`);
        out.set(key, { codes: c.codes, nashi: c.nashi, nomi: c.nomi, red: c.red, combined: days.length > 1 ? days.find((x) => x !== d) : null });
      }
    }
  }
  return out;
}

// 7748.pdf の「燃やせるごみの特別収集をおこなう日」→ iso の配列 (「7月20日（月）海の日」など)
export function specialBurnableDays(lines, fiscalYear) {
  const pad = (n) => String(n).padStart(2, '0');
  const rows = lines.filter((l) => /\d+月\d+日（[日月火水木金土]）(海の日|山の日|成人の日|建国記念日|振替休日)/.test(l));
  if (rows.length !== 2) throw new Error(`特別収集日の行が ${rows.length} 本`);
  const out = [];
  for (const r of rows) {
    for (const m of r.matchAll(/(\d+)月(\d+)日（([日月火水木金土])）/g)) {
      const mo = Number(m[1]), y = mo >= 4 ? fiscalYear : fiscalYear + 1;
      const key = `${y}-${pad(mo)}-${pad(Number(m[2]))}`;
      if ('日月火水木金土'[new Date(y, mo - 1, Number(m[2])).getDay()] !== m[3]) throw new Error(`${key} の曜日「${m[3]}」が違う`);
      out.push(key);
    }
  }
  if (!lines.some((l) => l.includes('燃やせるごみ以外の')) || !lines.some((l) => l.includes('ごみ収集はありません。'))) {
    throw new Error('「燃やせるごみ以外のごみ収集はありません。」が無い');
  }
  return out;
}

export { squash };
