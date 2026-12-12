// 公開カレンダー (ICS) の備考まわりの部品。build-ics.mjs が使う。
// 備考 = 利用者向けの注記 (meta.yaml / course metadata の notices、area.note、rule.note、override.note)。

// RFC 5545 の行折り返し (75 オクテット。UTF-8 の文字の途中では切らない)。
// 備考で足した DESCRIPTION / LOCATION にだけ使う — 既存の行 (SUMMARY 等) は
// 折り返さずに出してきたので、配信中の .ics の中身を変えないため手を付けない。
export function fold(line) {
  const out = [];
  let cur = '', bytes = 0, limit = 75;
  for (const ch of line) {
    const b = Buffer.byteLength(ch);
    if (bytes + b > limit) { out.push(cur); cur = ''; bytes = 0; limit = 74; } // 続き行は先頭の空白で 1 オクテット使う
    cur += ch; bytes += b;
  }
  out.push(cur);
  return out.join('\r\n ');
}

// 利用者向けの備考 (meta.yaml / course metadata の notices) を {text, categories} に揃える
export const normNotices = (ns) => (ns || []).map((n) => (typeof n === 'string' ? { text: n } : n));
// その予定の品目に当てはまる備考だけを残す (categories が無い備考は常に当てはまる)
export const noticesFor = (ns, cats) => ns.filter((n) => !n.categories || n.categories.some((c) => cats.includes(c)))
  .map((n) => n.text);

// 予定 1 件の DESCRIPTION。上から「その日の注記 → コースと町全体の備考 → 地区の注記」。
// 何も無ければ DESCRIPTION を出さない (既存の .ics を変えないため)。
export function description({ head = [], dayNotes = [], notices = [], areaNotes = [] }) {
  const parts = [];
  if (head.length) parts.push(head.join('\n'));
  if (dayNotes.length) parts.push(dayNotes.join('\n'));
  if (notices.length) parts.push(notices.map((t) => `※ ${t}`).join('\n'));
  if (areaNotes.length) parts.push(['地区の注記:', ...areaNotes.map((t) => `・${t}`)].join('\n'));
  return parts.join('\n\n');
}
