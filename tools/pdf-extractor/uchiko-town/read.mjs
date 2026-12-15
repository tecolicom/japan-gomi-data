// extract.py の JSON → 週の表の行・資源の表。表の形が想定と違えば throw する。
import { DATE_ITEMS, WEEKLY_SECTIONS } from './sources.mjs';

export const WEEKDAYS_JA = ['日', '月', '火', '水', '木', '金', '土'];
const nfkc = (s) => s.normalize('NFKC');

export function readCenter(center, x) {
  const want = `${center.link}ごみ収集日程表［令和8年1月～12月］`;
  if (x.title.join('') !== want) throw new Error(`${center.file}: 表題「${x.title.join('')}」が「${want}」でない`);
  const weekly = {}, resource = [];
  let section = null;
  for (const t of x.tables) {
    const marks = t.heading.filter((h) => h.startsWith('■'));
    if (marks.length > 1) throw new Error(`${center.file}: 見出しが 2 つ ${marks.join(' ')}`);
    if (marks.length) section = marks[0];
    if (t.kind === 'weekly') {
      const cat = WEEKLY_SECTIONS[section];
      if (!cat) throw new Error(`${center.file}: 週の表の見出し「${section}」を知らない`);
      if (weekly[cat]) throw new Error(`${center.file}: ${section} の表が 2 つ`);
      weekly[cat] = t.rows;
      continue;
    }
    if (!/^■資源ごみ[、・]燃えないごみ$/.test(section ?? '')) throw new Error(`${center.file}: 日付の表が「${section}」の下にある`);
    // 見出しの行: 地区の行 1 つと ※ の注記 (地区と同じ行に続くこともある)。■ と表の外の（注）は除く
    const keys = [], notes = [];
    for (const h of t.heading) {
      if (h.startsWith('■') || h.startsWith('（注）')) continue;
      const i = h.indexOf('※');
      if (i > 0) { keys.push(h.slice(0, i)); notes.push(h.slice(i)); } else if (i === 0) notes.push(h); else keys.push(h);
    }
    if (keys.length !== 1) throw new Error(`${center.file}: 資源の表の地区の行が ${keys.length} 行 (${t.heading.join(' / ')})`);
    if (t.rows.length !== 4) throw new Error(`${center.file}: 資源の表「${keys[0]}」が ${t.rows.length} 行`);
    let wd = null;
    t.rows.forEach((r, i) => {
      if (!DATE_ITEMS[r.item]) throw new Error(`${center.file}: 品目「${r.item}」を知らない`);
      const m = /^第([1-4])([日月火水木金土])曜日$/.exec(nfkc(r.rule));
      if (!m || Number(m[1]) !== i + 1) throw new Error(`${center.file}: 「${keys[0]}」の ${i + 1} 行目の収集曜日「${r.rule}」`);
      if (wd !== null && wd !== m[2]) throw new Error(`${center.file}: 「${keys[0]}」の曜日がそろっていない`);
      wd = m[2];
      if (r.cells.length !== 12) throw new Error(`${center.file}: 「${keys[0]}」${r.item} の月が ${r.cells.length}`);
    });
    resource.push({ key: keys[0], notes, rows: t.rows, usedNotes: new Set() });
  }
  if (!weekly.burnable) throw new Error(`${center.file}: 燃えるごみの表が無い`);
  return { weekly, resource, notes: x.notes };
}

export const weeklyRows = (center, section) => center.weekly[section] ?? [];
export const resourceTables = (center) => center.resource;

// 「火曜日・金曜日」→ [2, 5]
export function parseDays(s) {
  const parts = s.split('・');
  return parts.map((p) => {
    const m = /^([日月火水木金土])曜日$/.exec(p);
    if (!m) throw new Error(`収集曜日「${s}」が読めない`);
    return WEEKDAYS_JA.indexOf(m[1]);
  });
}

// 「1月2日・5月5日」→ ['2026-01-02', '2026-05-05']。空は []
export function parseSkip(s, year) {
  if (!s) return [];
  return nfkc(s).split('・').map((p) => {
    const m = /^(\d{1,2})月(\d{1,2})日$/.exec(p);
    if (!m) throw new Error(`収集しない日「${s}」が読めない`);
    return `${year}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  });
}

function weekdaysOfMonth(year, month, wd) {
  const out = [];
  for (let d = 1; d <= 31; d++) {
    const t = new Date(Date.UTC(year, month - 1, d));
    if (t.getUTCMonth() !== month - 1) break;
    if (t.getUTCDay() === wd) out.push(t.toISOString().slice(0, 10));
  }
  return out;
}

// 行の「第n○曜日」と、コースの shifts (※ の注記) から 12 か月の日付を出す
export function expectedDates(row, shifts, table, year) {
  const m = /^第([1-4])([日月火水木金土])曜日$/.exec(nfkc(row.rule));
  const n = Number(m[1]), wd = WEEKDAYS_JA.indexOf(m[2]);
  for (const s of shifts) {
    // 全角・半角の数字の揺れがある (「１月」「1月」) ので NFKC でそろえて比べる
    const hit = table.notes.find((x) => nfkc(x) === nfkc(s.note));
    if (!hit) throw new Error(`注記「${s.note}」が表「${table.key}」に無い (${table.notes.join(' ') || '注記なし'})`);
    table.usedNotes.add(hit);
  }
  const out = [];
  for (let month = 1; month <= 12; month++) {
    const list = weekdaysOfMonth(year, month, wd);
    const from = list[n - 1];
    let date = from, shifted = false;
    for (const s of shifts.filter((x) => x.month === month)) {
      if (s.week && n >= s.fromNth) { date = list[n]; shifted = true; }
      if (s.to && s.nth === n) { date = s.to; shifted = true; }
    }
    if (!date) throw new Error(`${row.rule} ${month}月: ずらした先の日が無い`);
    out.push({ date, shifted, from });
  }
  return out;
}
