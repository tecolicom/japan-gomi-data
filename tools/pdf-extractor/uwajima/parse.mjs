// 地区ページ (HTML) の「収集日一覧」の表を読む。rowspan / colspan を展開した格子にする。想定外の形は throw。
import { parse } from 'node-html-parser';

const clean = (s) => s.replace(/&nbsp;/g, ' ').replace(/\u200b/g, '').replace(/\s+/g, ' ').trim();

// table 要素 → 文字列の格子 (セルは { text, href })
export function grid(table) {
  const out = [];
  const rows = table.querySelectorAll('tr');
  rows.forEach((tr, r) => {
    out[r] ??= [];
    let c = 0;
    for (const td of tr.childNodes.filter((n) => n.tagName === 'TD' || n.tagName === 'TH')) {
      while (out[r][c]) c++;
      const rs = Number(td.getAttribute('rowspan') ?? 1), cs = Number(td.getAttribute('colspan') ?? 1);
      const a = td.querySelector('a');
      const cell = { text: clean(td.text), href: a?.getAttribute('href') ?? null, th: td.tagName === 'TH' };
      for (let i = 0; i < rs; i++) for (let j = 0; j < cs; j++) { (out[r + i] ??= [])[c + j] = cell; }
      c += cs;
    }
  });
  return out;
}

// リンクの文字「青葉台 [PDFファイル／341KB]」→ 「青葉台」
export function linkName(text) {
  const m = /^(.+?) \[PDFファイル／[\d.]+[KM]B\]$/.exec(text);
  if (!m) throw new Error(`リンク文字列が想定外: ${text}`);
  return m[1];
}

// 表1 (収集日一覧) を読み、{ name, href, cols: {見出し: 値} } の配列を返す
export function parseScheduleTable(html, district) {
  const tables = parse(html).querySelectorAll('table');
  const t = tables.find((x) => clean(x.querySelector('caption')?.text ?? '') === '表1');
  if (!t) throw new Error(`${district}: 表1 が無い`);
  const g = grid(t);
  const rows = [];
  if (district === 'u') {
    // 見出し 2 段: 地区|可燃|不燃(ペットボトル)|びん・缶 が左右 2 組。先頭は五十音の見出し (th)
    const h = g[0].map((c) => c.text).join('|');
    if (h !== '|地区|可燃|不燃|びん・缶|地区|可燃|不燃|びん・缶') throw new Error(`宇和島: 見出しが想定外 ${h}`);
    if (g[1][3].text !== 'ペットボトル' || g[1][7].text !== 'ペットボトル') throw new Error('宇和島: 2 段目の見出しが想定外');
    for (const r of g.slice(2)) {
      for (const base of [1, 5]) {
        const [n, burn, nb, glass] = r.slice(base, base + 4);
        if (!n.text) { if (burn.text || nb.text || glass.text) throw new Error('宇和島: 地区名の無い行'); continue; }
        // カレンダー PDF のリンクが無い地区 (戸島・日振島・文京町) は名前をそのまま持ち、href を null にする
        const name = n.href ? linkName(n.text) : n.text;
        // 不燃とペットボトルが違う地区は、不燃の欄が 2 段 (「不燃：…」「ペット：…」) になり、ほかの欄は rowspan
        const prev = rows.find((x) => x.name === name);
        if (prev) {
          if (prev.nbCell === nb) continue; // rowspan で同じセルが 2 行に出ただけ
          const m = /^ペット：(.+)$/.exec(nb.text);
          if (!m || !prev.split) throw new Error(`宇和島: 「${name}」が 2 行あるが 2 段目が「ペット：」でない (${nb.text})`);
          prev.cols.ペットボトル = m[1];
          delete prev.split;
          continue;
        }
        const m = /^不燃：(.+)$/.exec(nb.text);
        rows.push({ name, href: n.href, split: !!m, nbCell: nb, cols: { 可燃: burn.text, 不燃: m ? m[1] : nb.text, ペットボトル: m ? null : nb.text, 'びん・缶': glass.text } });
      }
    }
    for (const r of rows) {
      if (r.split) throw new Error(`宇和島: 「${r.name}」のペットボトルの段が無い`);
      delete r.split; delete r.nbCell;
    }
  } else {
    const head = g[0].map((c) => c.text);
    for (const r of g.slice(1)) {
      if (!r[0].href) throw new Error(`${district}: 地区の欄にリンクが無い ${r[0].text}`);
      const cols = {};
      head.slice(1).forEach((h, i) => { cols[h.replace(/ ?（第[\d・]+週）$/, '')] = r[i + 1].text; });
      rows.push({ name: linkName(r[0].text), href: r[0].href, cols, head: head.slice(1) });
    }
  }
  return rows;
}
