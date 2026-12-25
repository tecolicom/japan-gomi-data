// 立山町: calendar.py の出力 → 日付ごとのマスの区分と地区の名前。未対応の表記は throw する。
import { STRAY, PTA_MARK, FISCAL_YEAR } from './sources.mjs';

const pad = (n) => String(n).padStart(2, '0');
export const isoOf = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
export const han = (s) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));

// マスの札の表記 → 区分のキー
export const CELL_KW = {
  '可燃Ａ': 'burnA', '可燃Ｂ': 'burnB', 'プラ・紙容器': 'plastic_paper', 'リサイクル': 'recycle', '不燃物・小型家電': 'non_burnable',
};

// ページ・暦の枠 → 月。1 ページ目は 4〜9 月、2 ページ目は 10〜3 月。枠は左上から右へ 3 つ、下の段へ 3 つ
export function monthOfPanel(page, panel) {
  const mo = page === 0 ? 4 + panel : (panel < 3 ? 10 + panel : panel - 2);
  return { y: mo >= 4 ? FISCAL_YEAR : FISCAL_YEAR + 1, mo };
}

// 札の後ろの名前 (「下段・大森・立山 釜ヶ渕・五百石」) → 名前の配列。「・」は全角と半角の両方がある
export const splitNames = (toks) => toks.join(' ').split(/[・･\s]+/).filter(Boolean);

// マス 1 つ → { off: マス全体が収集休か, labels: { key: { off, names } } }
export function parseCell(text, iso) {
  let t = text.replace(/収 集 休/g, '収集休');
  if (STRAY[iso]) {
    if (!t.includes(STRAY[iso])) throw new Error(`${iso}: 欄外の字「${STRAY[iso]}」がマスに無い`);
    t = t.replace(STRAY[iso], ' ');
  }
  const toks = t.split(/\s+/).filter(Boolean).filter((x) => !PTA_MARK.test(x));
  const out = { off: false, labels: {} };
  let cur = null;
  for (const x of toks) {
    if (CELL_KW[x]) {
      if (out.labels[CELL_KW[x]]) throw new Error(`${iso}: 札「${x}」が 2 つ`);
      cur = { toks: [] };
      out.labels[CELL_KW[x]] = cur;
      continue;
    }
    if (!cur) {
      if (x === '収集休' && !out.off) { out.off = true; continue; }
      throw new Error(`${iso}: 札の前に「${x}」(${text})`);
    }
    if (out.off) throw new Error(`${iso}: 「収集休」のマスに札がある (${text})`);
    cur.toks.push(x);
  }
  for (const [k, l] of Object.entries(out.labels)) {
    if (l.toks.join('') === '収集休') { out.labels[k] = { off: true, names: [] }; continue; }
    if (l.toks.includes('収集休')) throw new Error(`${iso}: 「収集休」と名前が混じる (${text})`);
    const isBurn = k === 'burnA' || k === 'burnB';
    if (isBurn !== (l.toks.length === 0)) throw new Error(`${iso}: 札「${k}」の名前が想定と違う (${text})`);
    out.labels[k] = { off: false, names: splitNames(l.toks) };
  }
  return out;
}

// calendar.py の pages → Map<iso, { wd, cell }>。曜日の列と日付の曜日が合うこと、期間の全日がちょうど 1 回ずつ出ること
export function readDays(pages, dates) {
  const out = new Map();
  for (const p of pages) {
    for (const c of p.cells) {
      const { y, mo } = monthOfPanel(c.page, c.panel);
      const iso = isoOf(y, mo, c.day);
      const wd = new Date(Date.UTC(y, mo - 1, c.day)).getUTCDay();
      if (new Date(Date.UTC(y, mo - 1, c.day)).getUTCMonth() !== mo - 1) throw new Error(`${mo}月${c.day}日は無い日`);
      if (wd !== c.col) throw new Error(`${iso}: 曜日 ${wd} のはずが ${c.col} 列目`);
      if (out.has(iso)) throw new Error(`${iso} のマスが 2 つ`);
      out.set(iso, { wd, cell: parseCell(c.text, iso) });
    }
  }
  for (const d of dates) if (!out.has(d)) throw new Error(`${d} のマスが無い`);
  if (out.size !== dates.length) throw new Error(`マス ${out.size} / 期間 ${dates.length} 日`);
  return out;
}

// 見出しのプラ・紙容器の列 → 名前の配列。「五百石」の次の行の「(Ａ区域)」は前の名前に付ける
export function plasticColumns(header) {
  const out = {};
  for (const [wd, lines] of Object.entries(header.plastic)) {
    const names = [];
    for (const l of lines) {
      if (/^\([ＡＢ]区域\)$/.test(l)) {
        if (names.at(-1) !== '五百石') throw new Error(`プラ・紙容器 ${wd}: 「${l}」の前が五百石でない`);
        names[names.length - 1] += l;
      } else names.push(l);
    }
    out[wd] = names;
  }
  return out;
}

// 可燃の区域表 → 名前の配列。「五百石１区,2区,…」の番号の区に、前の「五百石」を付ける。数字は半角にそろえる
export function areaList(s) {
  const parts = [];
  let depth = 0, buf = '';
  for (const ch of s) {
    if (ch === '（') depth++;
    if (ch === '）') depth--;
    if (ch === ',' && depth === 0) { parts.push(buf); buf = ''; } else buf += ch;
  }
  if (buf) parts.push(buf);
  if (depth !== 0) throw new Error(`区域表の括弧が閉じない: ${s}`);
  let prefix = null;
  return parts.map((p) => han(p.trim())).filter(Boolean).map((p) => {
    const m = /^(五百石)(\d+区.*)$/.exec(p);
    if (m) { prefix = m[1]; return p; }
    if (/^\d+区/.test(p)) {
      if (!prefix) throw new Error(`区域表: 「${p}」の前に五百石が無い`);
      return prefix + p;
    }
    prefix = null;
    return p;
  });
}
