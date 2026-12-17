// 市のページ (p005710.html) の「地域 / カレンダー」の表 → [{ name, pattern, note? }]。
//
// 1 行 = 1 地域で、カレンダーの欄に「1-A表」「1-A裏」の 2 つのリンクがある。
// 燃やせるごみが週 1 回の地区 (6・7) は 1 つのマスに地域を改行で並べるので、sources.mjs の MULTI_ROWS で分ける。
// 想定外の行 (リンクが無い・表と裏でパターンが違う) は throw する。
import { MULTI_ROWS } from './sources.mjs';

const decode = (s) => s
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
const textOf = (h) => decode(h.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ''));

export function parseAreaTable(html) {
  const body = html.replace(/<script[\s\S]*?<\/script>/gi, '');
  const rows = [];
  const seenMulti = new Set();
  for (const tr of body.match(/<tr[\s\S]*?<\/tr>/gi) ?? []) {
    const cells = [...tr.matchAll(/<t([dh])[^>]*>([\s\S]*?)<\/t\1>/gi)].map((m) => m[2]);
    if (cells.length !== 2) throw new Error(`地域の表: マスが ${cells.length} 個の行 ${tr.slice(0, 80)}`);
    const head = textOf(cells[0]).replace(/\s+/g, '');
    if (head === '地域' && textOf(cells[1]).replace(/\s+/g, '') === 'カレンダー') continue;
    const links = [...cells[1].matchAll(/fil\/([0-9A-Z-]+)_([tb])\.pdf/g)];
    const pats = new Set(links.map((m) => m[1]));
    const sides = links.map((m) => m[2]).sort().join('');
    if (pats.size !== 1 || sides !== 'bt') throw new Error(`地域の表: 「${head}」のリンクが想定外 (${links.map((m) => m[0]).join(' ')})`);
    const pattern = [...pats][0];
    const multi = MULTI_ROWS[pattern];
    if (multi) {
      if (head !== multi.text) throw new Error(`地域の表: パターン${pattern} のマスの文が変わった\n  今: ${head}\n  前: ${multi.text}`);
      if (seenMulti.has(pattern)) throw new Error(`地域の表: パターン${pattern} の複数行のマスが 2 つある`);
      seenMulti.add(pattern);
      for (const name of multi.areas) rows.push({ name, pattern });
      continue;
    }
    // 1 地域の行。空白を詰め、括弧の前の空白も詰める
    const name = textOf(cells[0]).replace(/\s+/g, ' ').trim().replace(/ （/g, '（');
    if (!name || /\n/.test(name)) throw new Error(`地域の表: 名前が空か複数行 (${JSON.stringify(name)})`);
    rows.push({ name, pattern });
  }
  for (const p of Object.keys(MULTI_ROWS)) if (!seenMulti.has(p)) throw new Error(`地域の表: パターン${p} の行が無い`);
  // 同じパターンに同じ名前が 2 回出ないこと
  const keys = rows.map((r) => `${r.pattern}|${r.name}`);
  if (new Set(keys).size !== keys.length) throw new Error('地域の表: 同じパターンに同じ地域が 2 回ある');
  return rows;
}
