// 「町名別のごみ出しカレンダー」(HTML) の表を読む。build.mjs と verify.mjs が共有する。
// 1 行 = 町名・フリガナ・地区・燃やせるごみ・燃やせないごみ。見出し行 (町名で始まる行) は飛ばす。
// 想定と違う列数・値は throw する。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CACHE, TOWN_PAGES, BURN, NB_COLUMNS } from './sources.mjs';

const unesc = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ');
const text = (cell) => unesc(cell.replace(/<[^>]+>/g, '')).trim();

export function readTowns(dir = CACHE) {
  const out = [];
  for (const id of Object.keys(TOWN_PAGES)) {
    const html = readFileSync(join(dir, `${id}.html`), 'utf8');
    const tables = [...html.matchAll(/<table>([\s\S]*?)<\/table>/g)].map((m) => m[1]);
    if (!tables.length) throw new Error(`${id}.html: 表が無い`);
    let n = 0, heads = 0;
    for (const t of tables) {
      for (const [, tr] of t.matchAll(/<tr>([\s\S]*?)<\/tr>/g)) {
        const cells = [...tr.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((m) => text(m[1]));
        if (cells[0] === '町名') {
          // 3 列目の見出しはページによって「地区」と「校下」がある (中身は同じ)
          if (!/^町名\|フリガナ\|(地区|校下)\|燃やせるごみ\|燃やせないごみ$/.test(cells.join('|'))) {
            throw new Error(`${id}.html: 見出しが想定と違う: ${cells.join('|')}`);
          }
          heads++;
          continue;
        }
        if (cells.length !== 5) throw new Error(`${id}.html: 列が ${cells.length} (${cells.join('|')})`);
        const [name, kana, district, burnText, nbText] = cells;
        const burn = Object.keys(BURN).find((k) => BURN[k].html === burnText);
        if (!burn) throw new Error(`${id}.html ${name}: 燃やせるごみ「${burnText}」が読めない`);
        const nb = NB_COLUMNS.findIndex((c) => c.html === nbText);
        if (nb < 0) throw new Error(`${id}.html ${name}: 燃やせないごみ「${nbText}」が読めない`);
        if (!name || !district) throw new Error(`${id}.html: 町名か地区が空 (${cells.join('|')})`);
        out.push({ page: Number(id), name, kana, district, burn, nb, burnText, nbText });
        n++;
      }
    }
    if (!n) throw new Error(`${id}.html: 町名の行が 0`);
    // 属性つきの <tr> や表の外の行を黙って落とさない
    const trs = (html.match(/<tr[\s>]/g) || []).length;
    if (trs !== n + heads) throw new Error(`${id}.html: <tr> が ${trs} 個あるのに読めたのは ${n + heads} 行`);
  }
  return out;
}
