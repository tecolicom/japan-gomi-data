// 片品村: 転記した表の文字列・祝日 CSV・広報の年末年始表 → 構造。
// 未対応の表記はすべて throw する (黙って読み飛ばさない)。
import { parseWeeklyJa, parseMonthlyNthJa, zen2han, DAY_JA } from '../../_lib/jp.mjs';

const MONTHS = (s) => s.split('・').map(Number);

/**
 * 表の脚注 → { districts: ['6区','7区'], day: 'FR', months: [7,8,9] }[]
 * 想定する形は「※6区、7区の金曜日は7・8・9月のみの収集となります。」だけ。
 */
export function parseFootnotes(lines) {
  return lines.map((line) => {
    const t = zen2han(line);
    const m = /^※((?:\d区、)*\d区)の([月火水木金土日])曜日は([\d・]+)月のみの収集となります。$/.exec(t);
    if (!m) throw new Error(`脚注の表記が想定外: "${line}"`);
    return { districts: m[1].split('、'), day: DAY_JA[m[2]], months: MONTHS(m[3]) };
  });
}

/**
 * 可燃の欄 "月・木・※金" → { days: ['MO','TH'], limited: [{ day: 'FR', months: [7,8,9] }] }
 * ※付きの曜日は、その地区を名指しする脚注が無ければ throw。
 */
export function parseBurnable(cell, district, footnotes) {
  const days = [], limited = [];
  for (const tok of cell.split('・')) {
    if (tok.startsWith('※')) {
      const [day] = parseWeeklyJa(tok.slice(1));
      const fn = footnotes.filter((f) => f.day === day && f.districts.includes(district));
      if (fn.length !== 1) throw new Error(`${district}: ※${tok.slice(1)} に対応する脚注が ${fn.length} 件`);
      limited.push({ day, months: fn[0].months });
    } else {
      days.push(...parseWeeklyJa(tok));
    }
  }
  // 脚注がこの地区を名指しするのに、欄に ※ が無いのも食い違い
  for (const f of footnotes) {
    if (f.districts.includes(district) && !limited.some((l) => l.day === f.day)) {
      throw new Error(`${district}: 脚注は ${f.day} を限定するが、欄 "${cell}" に ※ が無い`);
    }
  }
  if (new Set([...days, ...limited.map((l) => l.day)]).size !== days.length + limited.length) {
    throw new Error(`${district}: 可燃の曜日が重複 "${cell}"`);
  }
  return { days, limited };
}

/** "第1・第3水曜" → { occurrences: [1,3], days: ['WE'] } */
export function parseNth(cell) {
  // _lib の parseMonthlyNthJa は「第1・3水曜」の形。「第1・第3」の 2 つ目の「第」を落としてから渡す
  const t = cell.replace(/・第/g, '・');
  if (/第/.test(t.slice(1))) throw new Error(`第n の表記が想定外: "${cell}"`);
  return parseMonthlyNthJa(t);
}

/**
 * 資源収集: 見出し「毎月第4土曜日」と日付の列「4/25・5/23・…・3/27」。
 * 日付は年度 (4 月〜翌 3 月) として年を補う。月が 4→3 の順に 1 回ずつ現れることを確かめる。
 */
export function parseResource(heading, datesText, fiscalYear) {
  const rule = parseMonthlyNthJa(heading);
  const dates = datesText.split('・').map((s) => {
    const m = /^(\d{1,2})\/(\d{1,2})$/.exec(s);
    if (!m) throw new Error(`資源収集の日付が想定外: "${s}"`);
    const mo = Number(m[1]), d = Number(m[2]);
    const y = mo >= 4 ? fiscalYear : fiscalYear + 1;
    return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  });
  const months = dates.map((d) => Number(d.slice(5, 7)));
  const expect = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3];
  if (months.join() !== expect.join()) throw new Error(`資源収集の月の並びが想定外: ${months.join()}`);
  return { rule, dates };
}

/** 内閣府 CSV (cp932) → Map<'YYYY-MM-DD', 名称> */
export function parseHolidays(buf) {
  const text = new TextDecoder('shift_jis').decode(buf);
  const out = new Map();
  for (const line of text.split(/\r?\n/).slice(1)) {
    if (!line.trim()) continue;
    const m = /^(\d{4})\/(\d{1,2})\/(\d{1,2}),(.+)$/.exec(line.trim());
    if (!m) throw new Error(`祝日 CSV の行が想定外: "${line}"`);
    out.set(`${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`, m[4]);
  }
  if (out.size < 100) throw new Error(`祝日 CSV から ${out.size} 件しか読めない (書式が変わった可能性)`);
  return out;
}

/**
 * 広報かたしな 12 月号 8 ページのテキスト → 年末年始の表 (別表１)。
 * ページは 3 段組で、pdfplumber のテキストでは別の記事と同じ行に混ざる。
 * 表の行は「１２月２９日（火） 通常の曜日どおり収集します」「１月１日（金） お 休 み」の形で、
 * 収集欄が空の行 (12/30) は直後に受付時間 (9:00〜) が来る。
 * 返り値: [{ date, dow, status: 'normal' | 'off' | 'blank' }] と、12/30 の注記の有無。
 */
export function parseYearend(text, fiscalYear) {
  if (!text.includes('年末年始のごみの収集日程について')) throw new Error('年末年始の記事が見つからない');
  const rows = [];
  const re = /(１２|１)月([０-９]{1,2})日（([月火水木金土日])）\s*(通常の曜日どおり収集します|お 休 み|9:00)/g;
  for (const m of text.matchAll(re)) {
    const mo = Number(zen2han(m[1])), d = Number(zen2han(m[2]));
    const y = mo === 12 ? fiscalYear : fiscalYear + 1;
    const date = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const status = m[4] === '通常の曜日どおり収集します' ? 'normal' : m[4] === 'お 休 み' ? 'off' : 'blank';
    rows.push({ date, dow: DAY_JA[m[3]], status });
  }
  const want = ['12-29', '12-30', '12-31', '01-01', '01-02', '01-03'];
  const got = rows.map((r) => r.date.slice(5));
  if (got.join() !== want.join()) throw new Error(`年末年始の表の行が想定外: ${got.join()}`);
  // 曜日が暦と合うこと (年の補い方の検査)
  for (const r of rows) {
    const [y, mo, d] = r.date.split('-').map(Number);
    const w = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][new Date(Date.UTC(y, mo - 1, d)).getUTCDay()];
    if (w !== r.dow) throw new Error(`年末年始の表: ${r.date} の曜日が ${r.dow} と印刷されているが暦では ${w}`);
  }
  const note30 = /１２月３０日\(水\)は第５水曜日になるため収集はありません。/.test(text);
  return { rows, note30 };
}
