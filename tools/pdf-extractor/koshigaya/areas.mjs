// 「収集地区割り表」(cache/index.html の表) → 地区番号ごとの areas。
//
// 表は 5 列: 索引 | 町(丁)字名 | 判別子 | 該当する番地 | 収集地区番号。
// 町まるごとの行は町名が colspan=2 で判別子の列も占め、番地は「全ての番地」。
// 割れ町 (同じ町が道路・線路・川を境に別の地区になる) は町名が rowspan で縦に伸び、
// 判別子「（東武線の東側）」と番地の列挙が行ごとに並ぶ。
//
// area の作り方 (docs/playbook.md「areas の作り方」):
//   - 町まるごと: 丁目レンジを 1 丁目ずつに分解する (赤山町1丁目〜5丁目 → 5 件)
//   - 割れ町: 判別子を name に昇格して「町名（判別子）」、番地の列挙は note に置く
//   - 同じ「町名（判別子）」が別の地区に割れる行は、番地の短い側の name に番地も含める
//     (大字大房（東武線の東側）が第5地区と第6地区に分かれている)
//   - yomi / machiaza_id は ABR 町字マスター (cache/abr-town.json) から。町名の表記は ABR と同一
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'node-html-parser';
import { CACHE, INDEX_FILE } from './sources.mjs';

const clean = (s) => s.replace(/&nbsp;/g, ' ').replace(/[\s　]+/g, ' ').trim();
const toZenParen = (s) => s.replace(/\(/g, '（').replace(/\)/g, '）');

// rowspan / colspan を展開して論理 5 列の行列にする
function tableRows(html) {
  const table = parse(html).querySelector('table');
  if (!table) throw new Error('地区割り表の table が無い');
  const trs = table.querySelectorAll('tr');
  const carry = []; // 列ごとの { text, left }
  const rows = [];
  for (const tr of trs.slice(1)) {
    const cells = tr.querySelectorAll('td');
    const row = [];
    const take = () => {
      while (carry[row.length]?.left > 0) {
        row.push(carry[row.length].text);
        carry[row.length - 1].left--;
      }
    };
    take();
    for (const td of cells) {
      const text = clean(td.text);
      const cs = Number(td.getAttribute('colspan') || 1);
      const rs = Number(td.getAttribute('rowspan') || 1);
      for (let k = 0; k < cs; k++) {
        carry[row.length] = { text, left: rs - 1 };
        row.push(text);
      }
      take();
    }
    if (row.length !== 5) throw new Error(`地区割り表: 列数 ${row.length} の行 (${row.join(' | ')})`);
    rows.push(row);
  }
  return rows;
}

// 「赤山町1丁目〜5丁目」「伊原1丁目・2丁目」「レイクタウン6丁目、7丁目」→ { base, chome: [..] }
function splitChome(town) {
  const m = town.match(/^(.+?)(\d+)丁目(.*)$/);
  if (!m) return { base: town, chome: null };
  const [, base, first, rest] = m;
  if (rest === '') return { base, chome: [Number(first)] };
  const range = rest.match(/^[〜～](\d+)丁目$/);
  if (range) {
    const out = [];
    for (let n = Number(first); n <= Number(range[1]); n++) out.push(n);
    return { base, chome: out };
  }
  const list = (first + '丁目' + rest).split(/[・、]/);
  const nums = list.map((s) => {
    const k = s.match(/^(\d+)丁目$/);
    if (!k) throw new Error(`丁目の表記が読めない: ${town}`);
    return Number(k[1]);
  });
  return { base, chome: nums };
}

export function loadAreas() {
  const rows = tableRows(readFileSync(join(CACHE, INDEX_FILE), 'utf8'));
  const { towns } = JSON.parse(readFileSync(join(CACHE, 'abr-town.json'), 'utf8'));
  const abr = new Map(towns.map((t) => [`${t.oaza}|${t.chome_number ?? ''}`, t]));
  const usedAbr = new Set();

  const entries = []; // { district, name, abrKey, note }
  for (const [, town, disc, banchi, districtText] of rows) {
    const district = Number(districtText);
    if (!(district >= 1 && district <= 10)) throw new Error(`地区番号が読めない: ${districtText} (${town})`);
    const { base, chome } = splitChome(town);
    if (disc === town) {
      if (banchi !== '全ての番地') throw new Error(`町まるごとの行なのに番地が限定されている: ${town} ${banchi}`);
      for (const n of chome ?? [null]) {
        entries.push({ district, name: n ? `${base}${n}丁目` : base, abrKey: `${base}|${n ?? ''}` });
      }
    } else {
      if (!/^[（(].+[）)]$/.test(disc)) throw new Error(`判別子の表記が想定外: ${disc} (${town})`);
      if (chome && chome.length !== 1) throw new Error(`割れ町に丁目レンジがある: ${town}`);
      entries.push({
        district, name: `${town}${toZenParen(disc)}`, abrKey: `${base}|${chome?.[0] ?? ''}`, note: banchi,
      });
    }
  }

  // 同じ name が別の地区に出る → 番地の短い側の name に番地を含める
  const byName = new Map();
  for (const e of entries) byName.set(e.name, [...(byName.get(e.name) ?? []), e]);
  for (const [name, es] of byName) {
    if (new Set(es.map((e) => e.district)).size === 1) continue;
    const longest = es.reduce((a, b) => (b.note.length > a.note.length ? b : a));
    for (const e of es) {
      if (e === longest) continue;
      e.name = `${name.slice(0, -1)}・${e.note}）`;
    }
  }
  const seen = new Map();
  for (const e of entries) {
    const prev = seen.get(e.name);
    if (prev !== undefined && prev !== e.district) throw new Error(`area 名が地区をまたいで重複: ${e.name}`);
    seen.set(e.name, e.district);
  }

  const byDistrict = new Map();
  const missingYomi = [];
  for (const e of entries) {
    const t = abr.get(e.abrKey);
    const area = { name: e.name };
    if (t) {
      area.yomi = t.kana;
      area.machiaza_id = `${t.lg}-${t.id}`;
      usedAbr.add(e.abrKey);
    } else missingYomi.push(e.name);
    if (e.note) area.note = e.note; // 番地の列挙は原文のまま (「1〜397、…」「8番台〜11番台」)
    const list = byDistrict.get(e.district) ?? [];
    if (!list.some((a) => a.name === area.name)) list.push(area);
    byDistrict.set(e.district, list);
  }
  // 読みの昇順 (コードポイント順)。読みの無いものは末尾に name 順
  const cmp = (a, b) => {
    const ka = a.yomi ?? '￿' + a.name, kb = b.yomi ?? '￿' + b.name;
    return ka < kb ? -1 : ka > kb ? 1 : (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  };
  for (const list of byDistrict.values()) list.sort(cmp);

  const unusedAbr = towns.filter((t) => !usedAbr.has(`${t.oaza}|${t.chome_number ?? ''}`))
    .map((t) => t.oaza + (t.chome_number ? `${t.chome_number}丁目` : ''));
  return { byDistrict, missingYomi, unusedAbr, rows: rows.length };
}
