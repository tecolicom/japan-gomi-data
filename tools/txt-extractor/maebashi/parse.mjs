// 前橋市の一次ソースの読み取り。
//   parseCalendarText … テキスト版カレンダー (tekisutoshimohannkiNN.txt) → 月ごとの行
//   parseTownTable    … 町名 → 番号の対応表 (51305.html / 51306.html) → 行
// 未対応の表記は throw する。
import { parse as parseHtml } from 'node-html-parser';
import { stripBom } from '../../_lib/fetch.mjs';
import { KIND2CATS, MONTHS } from './sources.mjs';

const WD = { 月: 'MO', 火: 'TU', 水: 'WE', 木: 'TH', 金: 'FR', 土: 'SA', 日: 'SU' };
const z2h = (s) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));

// テキスト版: 「令和8年度下半期ごみ収集カレンダー №N」の見出しのあとに 9月〜3月の 7 か月が並ぶ。
//   可燃ごみは火曜日と金曜日 ※1日は除く
//   プラ容器は 7日 14日 28日
// 戻り値: { no, months: [{ year, month, burnable: ['TU','FR'], except: [1], rows: [{ kind, days: [7,14,28] }] }] }
//
// No.9 のファイルは令和8年度下半期の 7 か月のあとに、令和7年度下半期 (2025年10月〜2026年3月) の本文が
// そのまま続いている (2026-12-15 取得)。見出しが「令和7年度下半期」であることを確かめてから、そこで読むのをやめる。
export function parseCalendarText(raw, no) {
  const lines = stripBom(raw).replace(/\r/g, '').split('\n');
  const head = lines.shift().trim();
  const m = /^令和8年度下半期ごみ収集カレンダー\s*№(\d+)$/.exec(head);
  if (!m || Number(m[1]) !== no) throw new Error(`No.${no}: 見出し「${head}」`);
  const months = [];
  let cur = null;
  let trailer = null;
  for (let line of lines) {
    // 前の版の見出しが行の途中から始まる (No.9 の「紙・衣類等は 8日 29日令和7年度下半期ごみ収集カレンダー №9」)
    const old = line.indexOf('令和7年度下半期ごみ収集カレンダー');
    if (old >= 0) {
      trailer = line.slice(old).trim();
      line = line.slice(0, old);
    }
    const s = line.replace(/[\s　]+/g, ' ').trim();
    if (s) {
      let mm;
      if ((mm = /^(\d+)月$/.exec(s))) {
        const def = MONTHS[months.length];
        if (!def || def.month !== Number(mm[1])) throw new Error(`No.${no}: ${months.length + 1} 番目の月が ${mm[1]}月`);
        cur = { ...def, burnable: null, except: [], rows: [] };
        months.push(cur);
      } else if (!cur) {
        throw new Error(`No.${no}: 月の前に「${s}」`);
      } else if ((mm = /^可燃ごみは ?([月火水木金土])曜日と([月火水木金土])曜日?(?: ※(\d+)日は除く)?$/.exec(s))) {
        if (cur.burnable) throw new Error(`No.${no} ${cur.month}月: 可燃ごみの行が 2 つ`);
        cur.burnable = [WD[mm[1]], WD[mm[2]]];
        if (mm[3]) cur.except.push(Number(mm[3]));
      } else if ((mm = /^(.+?)は ?((?:\d+日 ?)+)$/.exec(s))) {
        const kind = mm[1];
        if (!KIND2CATS[kind]) throw new Error(`No.${no} ${cur.month}月: 知らない区分「${kind}」`);
        if (cur.rows.some((r) => r.kind === kind)) throw new Error(`No.${no} ${cur.month}月: ${kind} が 2 行`);
        const days = mm[2].trim().split(/ ?日 ?/).filter(Boolean).map(Number);
        cur.rows.push({ kind, days });
      } else {
        throw new Error(`No.${no} ${cur.month}月: 読めない行「${s}」`);
      }
    }
    if (trailer) break;
  }
  if (trailer && !/^令和7年度下半期ごみ収集カレンダー\s*№(\d+)$/.test(trailer)) throw new Error(`No.${no}: 末尾の「${trailer}」`);
  if (months.length !== MONTHS.length) throw new Error(`No.${no}: 月が ${months.length} か月`);
  for (const mo of months) if (!mo.burnable) throw new Error(`No.${no} ${mo.month}月: 可燃ごみの行が無い`);
  return { no, months, trailer };
}

// ---- 町名の対応表 ----
// 「資源・ごみ収集カレンダーNo.15(PDFファイル:4.1MB) （カインズホーム東側の一部は資源・ごみ収集カレンダーNo.3(…)）」
// → { main: 15, exceptions: [{ desc: 'カインズホーム東側の一部', no: 3 }] }
const REF = /(?:資源・)?ごみ収集カレンダーNo\.(\d+)(?:\(PDFファイル:[^)]*\))?/g;
// 「資資源・ごみ収集カレンダー」の誤記が 51305.html に 1 か所ある (2026-12-15 取得)。誤記は直さずに読み、件数を返す
export const typos = [];
export function parseNumberCell(text) {
  let s = text.replace(/\s+/g, '');
  if (s.startsWith('資資源・')) { typos.push(text); s = s.slice(1); }
  const refs = [...s.matchAll(REF)];
  if (!refs.length) throw new Error(`番号が無い「${text}」`);
  const main = Number(refs[0][1]);
  if (refs[0].index !== 0) throw new Error(`番号の前に文字がある「${text}」`);
  const rest = s.slice(refs[0][0].length);
  const exceptions = [];
  if (rest) {
    const inner = /^（(.*)[）)]$/.exec(rest);
    if (!inner) throw new Error(`括弧書きが読めない「${text}」`);
    // 「Aは No.x、Bは No.y」の形。番号の参照で区切る
    const parts = inner[1].split(REF);
    for (let i = 0; i + 1 < parts.length; i += 2) {
      let desc = parts[i].replace(/^、/, '').replace(/は、?$|では$/, '');
      // 51306.html の古市町「南部の一部は No.7、No.19」のように、説明が前の番号と共通のものは前の説明を使う
      if (!desc && exceptions.length) desc = exceptions.at(-1).desc;
      if (!desc || /No\./.test(desc)) throw new Error(`括弧書きの区切りが読めない「${text}」`);
      exceptions.push({ desc, no: Number(parts[i + 1]) });
    }
    if (parts.at(-1)) throw new Error(`括弧書きの末尾「${parts.at(-1)}」`);
  }
  return { main, exceptions };
}

// 表の行 → { caption, town, main, exceptions, district }。空の <tr> は飛ばす。
// 富士見町の表 (赤城白川の東西) は列が 1 つ多いので、名前の欄の文字列をそのまま town に入れる (build で分解する)。
export function parseTownTable(html, { withDistrict }) {
  const root = parseHtml(html);
  const rows = [];
  for (const t of root.querySelectorAll('table')) {
    const caption = t.querySelector('caption')?.text.trim() ?? '';
    const head = t.querySelectorAll('thead th').map((c) => c.text.trim());
    if (!head.some((h) => h.includes('ごみ収集カレンダーの番号'))) continue;
    for (const tr of t.querySelectorAll('tbody tr')) {
      const cells = tr.querySelectorAll('th,td').map((c) => c.text.replace(/[\s　]+/g, ' ').trim());
      if (!cells.length) continue;
      const fujimi = caption.startsWith('富士見町');
      const want = (withDistrict ? 3 : 2) + (fujimi ? 1 : 0);
      if (cells.length !== want) throw new Error(`${caption}: 列が ${cells.length} (${want} のはず) ${JSON.stringify(cells)}`);
      const [town, num, district] = fujimi ? [`${cells[0]}:${cells[1]}`, cells[2], cells[3]] : cells;
      rows.push({ caption, town: town.trim(), ...parseNumberCell(num), ...(withDistrict ? { district } : {}) });
    }
  }
  return rows;
}

// 表の外にある注記 (総社町総社の「元総社中学校東の地域は No.3」)。ページの <li> から読む
export function parseSojaNote(html) {
  const root = parseHtml(html);
  const li = root.querySelectorAll('li').map((x) => x.text.replace(/\s+/g, ''));
  const hit = li.filter((x) => x.startsWith('(注意)元総社中学校東の地域は'));
  if (hit.length !== 1) throw new Error(`総社町総社の注記が ${hit.length} 件`);
  return parseNumberCell(hit[0].replace('(注意)元総社中学校東の地域は', '')).main;
}

export { z2h };
