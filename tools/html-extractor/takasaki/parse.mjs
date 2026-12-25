// 町内会別ごみ収集表 (5492.html) のパース。
//
// 表は地域ごと (高崎地域は五十音の行ごとに 10 表)。列は地域で違う:
//   高崎:  町内会名 | 燃やせるごみ収集日 | 燃やせないごみ（資源物）収集日 | 地区
//   倉渕:  区域名 | 燃やせるごみ収集日 | 燃やせないごみ収集日 | 資源物収集日   (rowspan あり)
//   新町:  区域名 | 燃やせるごみ・古紙類収集日 | 燃やせないごみ・資源物収集日
//   群馬・榛名・箕郷: (五十音) | 町内会名 (箕郷は行政区名) | 燃やせるごみ収集日 | 燃やせないごみ（資源物）収集日
//   吉井:  (五十音) | 地区名 | 燃やせるごみ収集日 | 燃やせないごみ収集日 | 資源物（紙類・ペットボトル）収集日
// 知らない列見出し・曜日の書き方は throw する。
import { DOW_JA } from './rules.mjs';

const decode = (s) => s
  .replace(/<br\s*\/?>/gi, '\n')
  .replace(/<[^>]+>/g, '')
  .replace(/&nbsp;/g, ' ')
  .replace(/&amp;/g, '&')
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .split('\n').map((x) => x.trim()).filter(Boolean).join('\n');

// <table> → 行 × 列の格子 (rowspan / colspan を展開。colspan はセルを複製する)
export function tableGrid(tableHtml) {
  const grid = [];
  const trs = [...tableHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => m[1]);
  trs.forEach((tr, r) => {
    grid[r] ??= [];
    let c = 0;
    for (const m of tr.matchAll(/<t([hd])([^>]*)>([\s\S]*?)<\/t[hd]>/g)) {
      while (grid[r][c] !== undefined) c++;
      const rs = Number(/rowspan="(\d+)"/.exec(m[2])?.[1] ?? 1);
      const cs = Number(/colspan="(\d+)"/.exec(m[2])?.[1] ?? 1);
      const text = decode(m[3]);
      for (let i = 0; i < rs; i++) {
        grid[r + i] ??= [];
        for (let j = 0; j < cs; j++) grid[r + i][c + j] = { text, colspan: cs };
      }
      c += cs;
    }
  });
  return grid;
}

// 5492.html → 地域ごとの表 [{ region, heading, grid }]
export function regionTables(html) {
  const out = [];
  const re = /<h[2-4][^>]*>([\s\S]*?)<\/h[2-4]>|<table[\s\S]*?<\/table>/g;
  let heading = null;
  for (const m of html.matchAll(re)) {
    if (m[1] !== undefined) { heading = decode(m[1]); continue; }
    const region = /^(高崎|倉渕|新町|群馬|榛名|箕郷|吉井)地域/.exec(heading ?? '')?.[1];
    if (!region) throw new Error(`見出し「${heading}」の後の表の地域が分からない`);
    out.push({ region, heading, grid: tableGrid(m[0]) });
  }
  return out;
}

// 「月曜日・木曜日」→ ['MO','TH']
export function parseWeekly(s) {
  const m = /^([月火水木金土日])曜日・([月火水木金土日])曜日$/.exec(s);
  if (!m) throw new Error(`燃やせるごみの曜日「${s}」を読めない`);
  return [DOW_JA[m[1]], DOW_JA[m[2]]];
}

// 「第2・4水曜日」「第1水曜日」→ { occurrences: [2,4], day: 'WE' }
export function parseNth(s) {
  const m = /^第([1-5])(?:・([1-5]))?([月火水木金土日])曜日$/.exec(s);
  if (!m) throw new Error(`第n曜日「${s}」を読めない`);
  return { occurrences: [Number(m[1]), ...(m[2] ? [Number(m[2])] : [])], day: DOW_JA[m[3]] };
}

// 倉渕の資源物「第4日曜日 ただし 12月のみ 第3日曜日」
export function parseKurabuchiRes(s) {
  const m = /^第([1-5])([月火水木金土日])曜日\nただし\n(\d+)月のみ\n第([1-5])([月火水木金土日])曜日$/.exec(s);
  if (!m || m[2] !== m[5]) throw new Error(`倉渕の資源物の日「${JSON.stringify(s)}」を読めない`);
  return { occurrence: Number(m[1]), day: DOW_JA[m[2]], exceptMonth: Number(m[3]), exceptOccurrence: Number(m[4]) };
}

const HEAD = {
  高崎: ['町内会名', '燃やせるごみ収集日', '燃やせないごみ（資源物）収集日', '地区'],
  倉渕: ['区域名', '燃やせるごみ収集日', '燃やせないごみ収集日', '資源物\n収集日'],
  新町: ['区域名', '燃やせるごみ・古紙類収集日', '燃やせないごみ・資源物収集日'],
  群馬: ['', '町内会名', '燃やせるごみ収集日', '燃やせないごみ（資源物）収集日'],
  榛名: ['', '町内会名', '燃やせるごみ収集日', '燃やせないごみ（資源物）収集日'],
  箕郷: ['', '行政区名', '燃やせるごみ収集日', '燃やせないごみ（資源物）収集日'],
  吉井: ['', '地区名', '燃やせるごみ収集日', '燃やせないごみ収集日', '資源物（紙類・ペットボトル）収集日'],
};

// 表 → 行 [{ region, names (セルの文字列), burnable, nb, res?, district?, redirect? }]
export function parseRows(html) {
  const rows = [];
  for (const { region, heading, grid } of regionTables(html)) {
    const head = grid[0].map((c) => c?.text ?? '');
    if (head.join('|') !== HEAD[region].join('|')) throw new Error(`${heading}: 列見出し ${JSON.stringify(head)} を知らない`);
    const off = head[0] === '' ? 1 : 0; // 五十音の列
    for (const cells of grid.slice(1)) {
      const t = cells.map((c) => c.text);
      const name = t[off];
      // 「群馬地域の別表をご覧ください。」(高崎地域の五十音の表から他地域の表へ送る行)
      if (cells[off + 1].colspan === 2) {
        const m = /^(倉渕|新町|群馬|榛名|箕郷|吉井)地域の別表をご覧ください。$/.exec(t[off + 1]);
        if (!m) throw new Error(`${heading}: 「${t[off + 1]}」を読めない`);
        rows.push({ region, names: name, redirect: m[1], district: t[off + 3] });
        continue;
      }
      const row = { region, names: name, burnable: parseWeekly(t[off + 1]), nb: parseNth(t[off + 2]) };
      if (region === '高崎') row.district = t[3];
      if (region === '倉渕') row.res = parseKurabuchiRes(t[3]);
      if (region === '吉井') row.res = parseNth(t[off + 3]);
      rows.push(row);
    }
  }
  return rows;
}
