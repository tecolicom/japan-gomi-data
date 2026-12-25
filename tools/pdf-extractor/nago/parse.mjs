// 名護市: 転記した表 → 地区ごとの規則。build と verify が共有する。
import { AREA_TABLE, COLUMN_CATS, DISTRICT_PAGES, ICON_CATS } from './sources.mjs';

const WD = { 日: 'SU', 月: 'MO', 火: 'TU', 水: 'WE', 木: 'TH', 金: 'FR', 土: 'SA' };

// 一覧のマス「月曜日・木曜日」「第1・3水曜日」「水曜日」→ 規則の鍵 (weekly:MO,TH / nth:WE:1,3)
export function cellRule(cell) {
  let m = /^第(\d)・(\d)(.)曜日$/.exec(cell);
  if (m && WD[m[3]]) return `nth:${WD[m[3]]}:${m[1]},${m[2]}`;
  const parts = cell.split('・');
  if (parts.every((p) => /^.曜日$/.test(p) && WD[p[0]])) return `weekly:${parts.map((p) => WD[p[0]]).join(',')}`;
  throw new Error(`一覧のマスが読めない: ${cell}`);
}

// 地区ページの列見出し「月・木」「第1水・第3水」「火」→ 規則の鍵
export function headRule(head) {
  const m = /^第(\d)(.)・第(\d)(.)$/.exec(head);
  if (m) {
    if (m[2] !== m[4] || !WD[m[2]]) throw new Error(`列見出しが読めない: ${head}`);
    return `nth:${WD[m[2]]}:${m[1]},${m[3]}`;
  }
  const parts = head.split('・');
  if (parts.every((p) => WD[p])) return `weekly:${parts.map((p) => WD[p]).join(',')}`;
  throw new Error(`列見出しが読めない: ${head}`);
}

export function parseAreaTable(text = AREA_TABLE) {
  return text.trim().split('\n').map((line) => {
    const c = line.split('|');
    if (c.length !== 9) throw new Error(`一覧の行の列数が違う: ${line}`);
    const [name, detail, district, ...cells] = c;
    if (!/^[A-E]$/.test(district)) throw new Error(`地区が読めない: ${line}`);
    return { name, detail, district, cells, keys: cells.map(cellRule) };
  });
}

// 地区ごとに { 語彙: 規則の鍵 }。同じ地区の行がすべて同じ曜日であることを確かめる
export function districtRulesFromTable(rows) {
  const out = {};
  for (const r of rows) {
    const map = {};
    r.keys.forEach((k, i) => { for (const cat of COLUMN_CATS[i]) map[cat] = k; });
    const prev = out[r.district];
    if (prev && JSON.stringify(prev) !== JSON.stringify(map)) throw new Error(`${r.district}地区の ${r.name} ${r.detail} だけ曜日が違う`);
    out[r.district] = map;
  }
  return out;
}

export function districtRulesFromPages(pages = DISTRICT_PAGES) {
  const out = {};
  for (const [d, p] of Object.entries(pages)) {
    const map = {};
    for (const [head, icons] of Object.entries(p.columns)) {
      for (const icon of icons) {
        const cat = ICON_CATS[icon];
        if (!cat) throw new Error(`${d}地区: 品目名が読めない ${icon}`);
        if (map[cat]) throw new Error(`${d}地区: ${icon} が 2 つの列にある`);
        map[cat] = headRule(head);
      }
    }
    out[d] = map;
  }
  return out;
}

// 規則の鍵 → schema の rule
export function toRule(category, key) {
  const [kind, day, occ] = key.split(':');
  if (kind === 'weekly') return { category, pattern: 'weekly', days: day.split(',') };
  return { category, pattern: 'monthly_nth', days: [day], occurrences: occ.split(',').map(Number) };
}
