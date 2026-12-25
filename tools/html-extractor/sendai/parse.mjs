// 仙台市: 収集曜日一覧 HTML・年末年始のお知らせ → 行・規則。build と verify が共有する。
import { parse as parseHtml } from 'node-html-parser';
import { COLUMNS, YEAREND_SPECIAL } from './sources.mjs';

const WD = { 日: 'SU', 月: 'MO', 火: 'TU', 水: 'WE', 木: 'TH', 金: 'FR', 土: 'SA' };
const norm = (s) => (s || '').replace(/&nbsp;/g, ' ').replace(/[\s　]+/g, ' ').trim();

// 「月曜・木曜」「金曜」→ weekly:MO,TH / 「1・3金曜」→ nth:FR:1,3
// PDF の書き方 (「月・木」「1･3金」) も受ける (verify が使う)
export function cellKey(cell) {
  const t = norm(cell).replace(/･/g, '・');
  let m = /^([1-5])・([1-5])([日月火水木金土])(?:曜)?$/.exec(t);
  if (m) return `nth:${WD[m[3]]}:${m[1]},${m[2]}`;
  const parts = t.split('・');
  if (parts.every((p) => /^[日月火水木金土](?:曜)?$/.test(p))) return `weekly:${parts.map((p) => WD[p[0]]).join(',')}`;
  throw new Error(`曜日が読めない: "${cell}"`);
}

// 区のページ → [{ kana, address, keys: [家庭, プラ, 缶・びん, 紙類] }]
export function parseWardHtml(html, ward) {
  const root = parseHtml(html);
  const h1 = norm(root.querySelector('h1')?.text);
  if (h1 !== `収集曜日一覧（${ward}）`) throw new Error(`見出しが違う: ${h1} (${ward})`);
  const rows = [];
  let headers = 0;
  for (const tr of root.querySelectorAll('table.datatable tr')) {
    const th = tr.querySelectorAll('th').map((x) => norm(x.text));
    if (th.length) {
      const want = ['カナ', '住所', ...COLUMNS.map((c) => c.head)];
      if (th.join('|') !== want.join('|')) throw new Error(`${ward}: 表の見出しが違う ${th.join('|')}`);
      headers++;
      continue;
    }
    const td = tr.querySelectorAll('td').map((x) => norm(x.text));
    if (td.length === 24 || td.length === 0) continue; // 五十音の索引表
    // 青葉区の「大手町（上記以外）」の行だけ、末尾に空のマスが 3 つある
    if (td.length > 6 && td.slice(6).every((x) => x === '')) td.length = 6;
    if (td.length !== 6) throw new Error(`${ward}: 列数 ${td.length} の行: ${td.join('|')}`);
    rows.push({ ward, kana: td[0], address: td[1], cells: td.slice(2), keys: td.slice(2).map(cellKey) });
  }
  if (!headers || !rows.length) throw new Error(`${ward}: 表が無い`);
  return rows;
}

// 住所の書き方 → { name: 町名 (丁目まで), detail: 番地や「上記以外」 }
//   「青葉町13，16～18」→ 青葉町 / 13，16～18
//   「旭ケ丘1丁目1～8,14～15」→ 旭ケ丘1丁目 / 1～8,14～15
//   「青葉町(上記以外）」「荒巻字（上記以外）」→ 青葉町・荒巻字 / 上記以外
export function splitAddress(address) {
  const a = norm(address);
  let m = /^(.+?)\s*[（(]上記以外[）)]$/.exec(a);
  if (m) return { name: m[1], detail: '上記以外' };
  if (/丁目$/.test(a) && !/[,，、()（）]/.test(a)) return { name: a, detail: '' };
  m = /^(.+?)((\d+丁目)?[\d(（].*)$/.exec(a);
  if (!m) return { name: a, detail: '' };
  let [, name, detail] = m;
  // 「伊在1丁目,2丁目(14を除く)」のように 2 つ以上の丁目にまたがるときは、丁目を名前に含めない
  const chome = /^(\d+丁目)(.*)$/.exec(detail);
  if (chome && !/丁目/.test(chome[2])) { name += chome[1]; detail = chome[2]; }
  return { name, detail: detail.replace(/^[,，、\s]+/, '') };
}

// 年末年始のお知らせ → [{ section, key, last, first }]
export function parseYearend(html, fiscalYear) {
  const root = parseHtml(html);
  const main = root.querySelector('#tmp_contents') ?? root;
  const text = norm(main.text);
  const out = [];
  const sections = COLUMNS.map((c) => c.section);
  const pos = sections.map((s) => {
    const i = text.indexOf(s);
    if (i < 0) throw new Error(`年末年始のお知らせに「${s}」が無い`);
    return i;
  });
  const end = text.indexOf('お問い合わせ先');
  sections.forEach((s, k) => {
    const chunk = text.slice(pos[k] + s.length, pos[k + 1] ?? end).replace(YEAREND_SPECIAL.text, '');
    const re = /(毎月([1-5])・([1-5])回目\s*)?([日月火水木金土])曜日(?:・([日月火水木金土])曜日)?地区※?\s*(\d+)月(\d+)日（[^）]*）\s*(\d+)月(\d+)日（[^）]*）/g;
    let m, n = 0;
    while ((m = re.exec(chunk))) {
      n++;
      const days = [m[4], m[5]].filter(Boolean).map((d) => WD[d]);
      const key = m[1] ? `nth:${days[0]}:${m[2]},${m[3]}` : `weekly:${days.join(',')}`;
      const iso = (mo, d) => `${Number(mo) >= 4 ? fiscalYear : fiscalYear + 1}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      out.push({ section: s, key, last: iso(m[6], m[7]), first: iso(m[8], m[9]) });
    }
    const rest = chunk.replace(re, '').replace(/収集曜日|年末最後の収集日|年始最初の収集日/g, '').trim();
    if (!n) throw new Error(`年末年始のお知らせ「${s}」の行が読めない`);
    if (/曜日/.test(rest)) throw new Error(`年末年始のお知らせ「${s}」に読めない行: ${rest.slice(0, 80)}`);
  });
  return { rows: out, text };
}
