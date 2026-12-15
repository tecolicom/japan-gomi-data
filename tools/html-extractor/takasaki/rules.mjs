// 曜日と第n曜日の日付計算 (UTC で数える。時間帯に依存させない)
export const DOW_JA = { 日: 'SU', 月: 'MO', 火: 'TU', 水: 'WE', 木: 'TH', 金: 'FR', 土: 'SA' };
export const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
export const DOW_LABEL = { SU: '日', MO: '月', TU: '火', WE: '水', TH: '木', FR: '金', SA: '土' };
const pad = (n) => String(n).padStart(2, '0');
export const isoOf = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;

// その月の n 回目の曜日の日 (無ければ null)
export function nthDay(y, m, n, dow) {
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const d = 1 + ((DOW.indexOf(dow) - first + 7) % 7) + (n - 1) * 7;
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return d <= last ? d : null;
}

// 収録期間の各月 [{ y, m }]
export function monthsOf(period) {
  const [, fy, fm, ty, tm] = /^(\d{4})-(\d{2})--(\d{4})-(\d{2})$/.exec(period).map(Number);
  const out = [];
  for (let y = fy, m = fm; y < ty || (y === ty && m <= tm); m === 12 ? (y++, m = 1) : m++) out.push({ y, m });
  return out;
}
