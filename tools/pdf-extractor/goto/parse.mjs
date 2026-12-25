// 案内ページ (町内会の一覧) とマス (extract.py の出力) の読み取り。build と verify が共有する。
import { LABELS } from './sources.mjs';

// ---- 案内ページ: 旧市町 (h2) > 地区 (h3) > 町内会 (p) > PDF (li)
const decode = (s) => s.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim();
export function parseIndex(html) {
  const i = html.indexOf('五島市の家庭ごみの定期収集');
  const j = html.indexOf('PDF形式のファイル', i);
  if (i < 0 || j < 0) throw new Error('案内ページの本文が見つからない');
  const seg = html.slice(i, j);
  const out = [];
  let town = null, cur = null;
  for (const m of seg.matchAll(/<(h2|h3|p|li)[^>]*>([\s\S]*?)<\/\1>/g)) {
    const tag = m[1], text = decode(m[2]);
    if (!text) continue;
    if (tag === 'h2') town = text;
    else if (tag === 'h3') out.push(cur = { town, name: text, towns: null, pdf: null });
    else if (tag === 'p') {
      if (!cur || cur.towns) throw new Error(`町内会の段落の位置が想定外: ${text}`);
      cur.towns = text.split('、').map((s) => s.trim());
    } else if (tag === 'li') {
      const f = /href="\.\/([^"]+)\.pdf"/.exec(m[2]);
      if (!cur || !f || cur.pdf) throw new Error(`PDF リンクの位置が想定外: ${text}`);
      cur.pdf = f[1];
    }
  }
  for (const c of out) if (!c.town || !c.towns || !c.pdf) throw new Error(`地区 ${c.name} の情報が欠けている`);
  return out;
}

// 町内会名 → area。「本山地区（久木山を除く）」の括弧は note へ。
// note には旧市町を書く (同じ町内会名が別の旧市町にある: 山崎・職人町・浜町・城山町・岳)。
export function area(name, town) {
  const m = /^(.+?)（(.+)）$/.exec(name);
  if (m) return { name: m[1], note: `${town}。${m[2]}` };
  if (/[（）()]/.test(name)) throw new Error(`町内会名の括弧が読めない: ${name}`);
  return { name, note: town };
}
export const byName = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : (a.note < b.note ? -1 : 1));

// マスの品目名と塗りを突き合わせて語彙にする。合わなければ throw。
export function cellCats(day, { labels, fills }) {
  const cats = [], want = new Set();
  for (const l of labels) {
    const def = LABELS[l];
    if (!def) throw new Error(`${day}: 未知の品目名「${l}」`);
    for (const c of def.cats) {
      if (cats.includes(c)) throw new Error(`${day}: ${c} が 2 回出る (${labels.join(' / ')})`);
      cats.push(c);
    }
    for (const f of def.fills) want.add(f);
  }
  const got = new Set(fills.map((f) => f.map((v) => String(+v)).join(',')));
  const a = [...want].sort().join(' '), b = [...got].sort().join(' ');
  if (a !== b) throw new Error(`${day}: 品目名 [${labels.join(' / ')}] の色 {${a}} と塗り {${b}} が合わない`);
  return cats;
}

