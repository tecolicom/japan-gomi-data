// 松山市の HTML (地区別カレンダーの一覧ページ・町別地区検索一覧・外国語版のページ) を読む。
import { parse as parseHtml } from 'node-html-parser';

const text = (el) => el.textContent.replace(/\s+/g, ' ').trim();

// 地区別カレンダーの一覧ページ → [{ district, href }]。リンクの文字は「番町地区（PDF：1,686KB）」
export function parseCalendarLinks(html) {
  const root = parseHtml(html);
  const out = [];
  for (const a of root.querySelectorAll('a')) {
    const href = a.getAttribute('href') || '';
    if (!/\.pdf$/i.test(href)) continue;
    const t = text(a);
    const m = /^(.+?)地区（PDF：[\d,.]+KB）$/.exec(t);
    if (!m) throw new Error(`一覧ページの PDF リンクの文字が想定外: "${t}"`);
    out.push({ district: m[1], href });
  }
  if (!out.length) throw new Error('一覧ページに PDF のリンクが無い');
  return out;
}

// 文字でリンクを 1 つ引く (外国語版のページの英語版 PDF など)
export function findLink(html, linkText) {
  const hits = parseHtml(html).querySelectorAll('a').filter((a) => text(a).startsWith(linkText));
  if (hits.length !== 1) throw new Error(`リンク「${linkText}」が ${hits.length} 件`);
  return hits[0].getAttribute('href');
}

// 町別地区検索一覧 → [{ town, kana, district, sodai }]。表の見出しは 住所 / カナ / ごみカレンダー地区 / 粗大ごみ申込区分
export function parseTownTable(html, file) {
  const tables = parseHtml(html).querySelectorAll('table');
  if (tables.length !== 1) throw new Error(`${file}: 表が ${tables.length} 個`);
  const rows = tables[0].querySelectorAll('tr');
  const head = rows[0].querySelectorAll('th').map(text).join('|');
  if (head !== '住所|カナ|ごみカレンダー 地区|粗大ごみ 申込区分') throw new Error(`${file}: 表の見出しが想定外 "${head}"`);
  return rows.slice(1).map((tr) => {
    const td = tr.querySelectorAll('td').map(text);
    if (td.length !== 4 || td.some((v) => !v)) throw new Error(`${file}: 行が 4 列でない ${JSON.stringify(td)}`);
    return { town: td[0], kana: td[1], district: td[2], sodai: td[3] };
  });
}
