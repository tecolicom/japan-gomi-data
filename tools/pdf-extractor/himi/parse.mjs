// 氷見市: 転記した表の文字列 → 構造。未対応の表記はすべて throw する (黙って読み飛ばさない)。
import { parseWeeklyJa, parseMonthlyNthJa, zen2han, DAY_JA } from '../../_lib/jp.mjs';

const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const pad2 = (n) => String(n).padStart(2, '0');

/** 燃やせるごみ "火・金" → ['TU','FR'] (2 曜日であること) */
export function parseWeekly(cell) {
  if (!/^[月火水木金土日]・[月火水木金土日]$/.test(cell)) throw new Error(`燃やせるごみの表記が想定外: "${cell}"`);
  return parseWeeklyJa(cell);
}

/** "第２・４月" / "第１金" → { occurrences: [2,4], days: ['MO'] } */
export function parseNth(cell) {
  const t = zen2han(cell);
  if (!/^第[1-5](・[1-5])?[月火水木金土日]$/.test(t)) throw new Error(`第n の表記が想定外: "${cell}"`);
  return parseMonthlyNthJa(t);
}

/**
 * 年度内の日付 "４月２７日（月）" → '2026-04-27'。
 * 1〜3 月は翌年。印刷の曜日と暦の曜日が合わなければ throw。
 */
export function parseDateJa(cell, fiscalYear) {
  const m = /^(\d{1,2})月(\d{1,2})日（([月火水木金土日])）$/.exec(zen2han(cell));
  if (!m) throw new Error(`日付の表記が想定外: "${cell}"`);
  const mo = Number(m[1]), d = Number(m[2]);
  const y = mo >= 4 ? fiscalYear : fiscalYear + 1;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) throw new Error(`存在しない日付: "${cell}"`);
  if (DOW[dt.getUTCDay()] !== DAY_JA[m[3]]) throw new Error(`"${cell}" の曜日が暦 (${y}年) と合わない`);
  return `${y}-${pad2(mo)}-${pad2(d)}`;
}

/** 収集地区名の欄の 1 語 → { name, note? }。"北加納（栄町住宅を含む）" は括弧を note にする */
export function parseTown(tok) {
  if (!tok || /[・\s]/.test(tok)) throw new Error(`地区名の語が想定外: "${tok}"`);
  const m = /^([^（）]+)（([^（）]+)）$/.exec(tok);
  if (m) return { name: m[1], note: m[2] };
  if (/[（）()]/.test(tok)) throw new Error(`地区名の括弧が想定外: "${tok}"`);
  return { name: tok };
}

/**
 * 振替の枠の対象地区 "神代地区（大浦・大浦新町・…）" → { district, towns }
 */
export function parseMakeupTarget(text) {
  const m = /^(.+地区)（(.+)）$/.exec(text);
  if (!m) throw new Error(`振替の対象地区の表記が想定外: "${text}"`);
  return { district: m[1], towns: m[2].split('・') };
}
