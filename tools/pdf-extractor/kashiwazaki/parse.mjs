// 案内ページ (HTML) の「収集地区の一覧」と、PDF の表 (extract.py の出力) を読む。
import { DISTRICTS } from './sources.mjs';

const decode = (s) => s
  .replace(/<br\s*\/?>/gi, '')
  .replace(/<[^>]+>/g, '')
  .replace(/&nbsp;/g, ' ')
  .replace(/&amp;/g, '&')
  .replace(/\s+/g, '')
  .trim();

// 案内ページの表: 1 行 = [対象町内会・地区, 日本語版と英語版の PDF リンク]
// → [{ id, areasText, ja, en }] (DISTRICTS の順。過不足があれば throw)
export function parseIndex(html) {
  const table = html.match(/<table[^>]*>\s*<caption>収集地区の一覧<\/caption>[\s\S]*?<\/table>/);
  if (!table) throw new Error('案内ページに「収集地区の一覧」の表が無い');
  const rows = [...table[0].matchAll(/<tr[\s\S]*?<\/tr>/g)].map((m) => m[0]);
  const out = [];
  for (const tr of rows) {
    const cells = [...tr.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((m) => m[1]);
    if (cells.length !== 2) throw new Error(`収集地区の一覧: 列が ${cells.length} の行がある`);
    const head = decode(cells[0]);
    if (head === '対象町内会・地区') continue;
    const links = [...cells[1].matchAll(/<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)]
      .map((m) => ({ href: m[1], text: decode(m[2]) }));
    const ja = links.filter((l) => /^(\w+)地区\(PDFファイル/.test(l.text));
    const en = links.filter((l) => /^area(\w+)\(PDFファイル/.test(l.text));
    if (ja.length !== 1 || en.length !== 1) throw new Error(`収集地区の一覧: ${head.slice(0, 20)} のリンクが想定外 (${links.map((l) => l.text).join(' / ')})`);
    const id = ja[0].text.match(/^(\w+)地区/)[1];
    const idEn = en[0].text.match(/^area(\w+)\(/)[1];
    if (id !== idEn) throw new Error(`収集地区の一覧: 日本語版 ${id} と英語版 ${idEn} が同じ行にある`);
    const abs = (h) => (h.startsWith('//') ? 'https:' + h : h);
    out.push({ id, areasText: head, ja: abs(ja[0].href), en: abs(en[0].href) });
  }
  const ids = out.map((r) => r.id);
  if (ids.join() !== DISTRICTS.join()) throw new Error(`地区が想定と違う: ${ids.join()} (想定 ${DISTRICTS.join()})`);
  return out;
}

// 対象町内会・地区の文字列 → area の配列。読点で区切る。全角数字は半角に寄せる。
// 「鏡町（市営錦町住宅を含む）」のように「を含む」の括弧は note にする。
// ほかの括弧 (「田中(宝町)」「山本（西中通）」) は判別子なので name に残す。
// 「番神1～4区」「港町1・2・3」のような範囲・列挙は、町内会の単位がそのまま資料の表記なので分解しない。
export function parseAreas(text) {
  const z2h = (s) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
  const items = z2h(text).replace(/、$/, '').split('、');
  return items.map((raw) => {
    if (!raw) throw new Error(`空の町内会名がある: ${text}`);
    const m = raw.match(/^(.+?)[（(](.+を含む)[）)]$/);
    return m ? { name: m[1], note: m[2] } : { name: raw };
  });
}

const JA_MONTH = (s) => {
  const m = s.replace(/\s/g, '').replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
    .match(/^(?:令和[89]年)?(\d{1,2})月$/);
  return m ? Number(m[1]) : null;
};
const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const EN_MONTH = (s) => {
  const m = s.replace(/\s/g, '').match(/^(?:202[67])?([A-Z][a-z]{2})$/);
  return m && EN_MONTHS.includes(m[1]) ? EN_MONTHS.indexOf(m[1]) + 1 : null;
};
const FY_MONTHS = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3];
const pad = (n) => String(n).padStart(2, '0');

// 表の 1 マスの文字 → 日 (数字) / null (空)。数字以外は throw。
function dayOf(tokens, where) {
  if (tokens.length === 0) return null;
  if (tokens.length !== 1 || !/^\d{1,2}$/.test(tokens[0])) throw new Error(`${where}: 日でない表記 "${tokens.join(' ')}"`);
  return Number(tokens[0]);
}

// extract.py の出力 1 本 → { months: [{ year, month, slots: {col: day|null} }], labels }
// lang: 'ja' | 'en'
export function parseTable(t, lang, where) {
  const monthOf = lang === 'ja' ? JA_MONTH : EN_MONTH;
  if (t.months.length !== 12) throw new Error(`${where}: 月の行が ${t.months.length}`);
  return t.months.map((row, i) => {
    const month = monthOf(row.label);
    if (month !== FY_MONTHS[i]) throw new Error(`${where}: ${i + 1} 行目の月見出し "${row.label}" (想定 ${FY_MONTHS[i]}月)`);
    const year = month >= 4 ? 2026 : 2027;
    const slots = {};
    for (let c = 1; c <= 13; c++) slots[c] = dayOf(row.cells[c] || [], `${where} ${month}月 列${c}`);
    // 列 14 は粗大ごみの申込期限 (「3/30 までに」)。日付として読めることだけ確かめる
    const dl = (row.cells[14] || []).join('');
    if (!/^\d{1,2}\/\d{1,2}(まで|までに)?$/.test(dl)) throw new Error(`${where} ${month}月: 申込期限の欄が "${dl}"`);
    return { year, month, slots };
  });
}

// 日 → ISO 日付。その月に無い日は throw (読み違いを落とす)
export function isoOf(year, month, day, where) {
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (!(day >= 1 && day <= last)) throw new Error(`${where}: ${year}年${month}月に ${day} 日は無い`);
  return `${year}-${pad(month)}-${pad(day)}`;
}

// 表の上の文: 燃やすごみの曜日と、年末年始に回収しない日。
// 日本語: 「燃やすごみ」は、火・木・土曜日に収集します。祝日も回収しますが、年末年始の12月30日（水）、12月31日（木）、1月1日（金）は回収しません。
// 英語:   "Burnable garbage"is collected on Tuesday, Thursday and Saturday (even on the public holidays) . ... is not collected on 12/30(Wednesday) , 12/31(Thursday) and 1/1(Friday) .
const JA_DOW = { 日: 'SU', 月: 'MO', 火: 'TU', 水: 'WE', 木: 'TH', 金: 'FR', 土: 'SA' };
const EN_DOW = { Sunday: 'SU', Monday: 'MO', Tuesday: 'TU', Wednesday: 'WE', Thursday: 'TH', Friday: 'FR', Saturday: 'SA' };
const DOW_IDX = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

function checkDow(iso, dow, where) {
  const got = new Date(iso + 'T00:00:00Z').getUTCDay();
  if (got !== DOW_IDX[dow]) throw new Error(`${where}: ${iso} の曜日の表記が実際と違う`);
}

export function parseBurnable(header, lang, where) {
  const s = header.replace(/\s+/g, ' ');
  if (lang === 'ja') {
    const t = s.replace(/\s/g, '');
    const m = t.match(/「燃やすごみ」は、([日月火水木金土](?:・[日月火水木金土])*)曜日に収集します。祝日も回収しますが、年末年始の(.+?)は回収しません。/);
    if (!m) throw new Error(`${where}: 燃やすごみの文が想定外: ${t}`);
    const days = m[1].split('・').map((d) => JA_DOW[d]);
    const off = m[2].split('、').map((x) => {
      const d = x.match(/^(\d{1,2})月(\d{1,2})日（([日月火水木金土])）$/);
      if (!d) throw new Error(`${where}: 年末年始の日付が読めない "${x}"`);
      const mo = Number(d[1]), da = Number(d[2]);
      const iso = isoOf(mo >= 4 ? 2026 : 2027, mo, da, where);
      checkDow(iso, JA_DOW[d[3]], where);
      return iso;
    });
    return { days, off, holidays: true };
  }
  const m = s.match(/"Burnable garbage" ?is collected on ((?:\w+day)(?:, \w+day)* and \w+day) ?\(even on the public holidays\) ?\. ?During the new year's season, ?"Burnable garbage" ?is not collected on ?(.+?) ?\.$/);
  if (!m) throw new Error(`${where}: Burnable の文が想定外: ${s}`);
  const days = m[1].split(/, | and /).map((d) => {
    if (!EN_DOW[d]) throw new Error(`${where}: 曜日が読めない ${d}`);
    return EN_DOW[d];
  });
  const off = m[2].split(/ ?, | and /).map((x) => {
    const d = x.trim().match(/^(\d{1,2})\/(\d{1,2})\((\w+day)\)$/);
    if (!d) throw new Error(`${where}: 年末年始の日付が読めない "${x}"`);
    const mo = Number(d[1]), da = Number(d[2]);
    const iso = isoOf(mo >= 4 ? 2026 : 2027, mo, da, where);
    checkDow(iso, EN_DOW[d[3]], where);
    return iso;
  });
  return { days, off, holidays: true };
}

// 見出しの文字で列の並びを確かめる (列がずれたら止める)
export function checkLabels(labels, lang, columns, where) {
  for (const col of columns) {
    const got = (labels[col.cols[0]] || '').replace(/\s/g, '');
    for (const want of col[lang]) {
      if (!got.includes(want)) throw new Error(`${where}: 列 ${col.cols[0]} の見出しに「${want}」が無い (${got.slice(-40)})`);
    }
  }
}

// 1 地区の表 → 実日付ごとの品目 (events) と、収録しない列の日付。
// dates は収録期間の全日。収集の無い日も空配列で持つ (classifyRules の約束)。
export function eventsOf({ burnable, months }, columns, dates, where) {
  const events = Object.fromEntries(dates.map((d) => [d, []]));
  const skipped = {};
  const DOW_IDX = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
  const wds = burnable.days.map((d) => DOW_IDX[d]);
  for (const d of dates) {
    if (!wds.includes(new Date(d + 'T00:00:00Z').getUTCDay())) continue;
    if (burnable.off.includes(d)) continue;
    events[d].push('burnable');
  }
  for (const m of months) {
    for (const col of columns) {
      for (const c of col.cols) {
        const day = m.slots[c];
        if (day == null) continue;
        const d = isoOf(m.year, m.month, day, `${where} ${m.month}月 列${c}`);
        if (col.skip) { (skipped[col.skip] ||= []).push(d); continue; }
        for (const cat of col.cats) {
          if (events[d].includes(cat)) throw new Error(`${where} ${d}: ${cat} が 2 回出る`);
          events[d].push(cat);
        }
      }
    }
  }
  return { events, skipped };
}
