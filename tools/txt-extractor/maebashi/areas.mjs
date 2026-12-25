// 前橋市: 町名の対応表 (51305.html) の行 → コースごとの area。
//
// 1 area = 1 町名 (丁目単位)。「朝倉町1丁目～4丁目」は 4 つの area に分ける。
// 表の括弧書きの例外 (「カインズホーム東側の一部は No.3」) は、例外の側を「青柳町（カインズホーム東側の一部）」
// として例外のコースに置き、元の側には note「カインズホーム東側の一部を除く」を付ける (playbook §2 の割れ町)。
// 例外の説明が丁目を名指しするとき (「3丁目の一部の地域」) は、その丁目の area に付ける。
import { parseTownTable, parseSojaNote } from './parse.mjs';
import { NAME_ALIAS, PDF_SUPPLEMENT } from './sources.mjs';

const ABR_NONE = Symbol('none');

// 「朝倉町1丁目～4丁目」「天川原町1丁目・2丁目」「亀泉町(江木団地含む)」「青梨子町」→ [{ base, chome, note }]
export function expandTown(town) {
  let m;
  if ((m = /^(.+?)(\d)丁目～(\d)丁目$/.exec(town))) {
    const out = [];
    for (let i = Number(m[2]); i <= Number(m[3]); i++) out.push({ base: m[1], chome: i });
    return out;
  }
  if ((m = /^(.+?)((?:\d丁目・)+\d丁目)$/.exec(town))) {
    return m[2].split('・').map((x) => ({ base: m[1], chome: Number(x.replace('丁目', '')) }));
  }
  if ((m = /^(.+?)(\d)丁目$/.exec(town))) return [{ base: m[1], chome: Number(m[2]) }];
  if ((m = /^([^()（）\d]+)[(（]([^()（）]+)[)）]$/.exec(town))) return [{ base: m[1], chome: null, note: m[2] }];
  if (/^[^()（）\d、・～]+$/.test(town)) return [{ base: town, chome: null }];
  throw new Error(`町名「${town}」の形を知らない`);
}

const chomeName = (base, chome) => (chome == null ? base : `${base}${chome}丁目`);

// 例外の説明 → 例外の側の area 名の材料 { chomes: [n…] | null, disc }
//   「3丁目の一部の地域」「関根町2丁目の一部」「1丁目、4丁目の一部」→ 丁目を名指し
//   「江田町の一部地域」→ 先頭の町名を外す /「紅雲町一丁目自治会の方」→「の方」を外す
export function exceptionDisc(base, desc) {
  let d = desc.startsWith(base) ? desc.slice(base.length).replace(/^の/, '') : desc;
  d = d.replace(/の方$/, '');
  const m = /^((?:\d丁目、)*\d丁目)の(.+)$/.exec(d);
  if (m) return { chomes: m[1].split('、').map((x) => Number(x.replace('丁目', ''))), disc: m[2] };
  if (!d) throw new Error(`例外の説明「${desc}」が空になる`);
  return { chomes: null, disc: d };
}

// 富士見町の表の名前の欄 → [{ name, abrName, note }]
//   「田島、引田、…、山口、 富士見町赤城山のうち、 「西大河原」「箕輪」 「大洞」自治会地域」
function fujimiAreas(cell) {
  const [, text] = cell.split(':');
  const s = text.replace(/\s+/g, '');
  const m = /^(.+?)、富士見町赤城山のうち、((?:「[^」]+」)+)自治会地域$/.exec(s);
  if (!m) throw new Error(`富士見町の欄が読めない「${text}」`);
  const out = m[1].split('、').map((x) => ({ name: `富士見町${x}`, abrName: `富士見町${x}` }));
  for (const [, g] of m[2].matchAll(/「([^」]+)」/g)) {
    out.push({ name: `富士見町赤城山（${g}自治会）`, abrName: '富士見町赤城山' });
  }
  return out;
}

// html: 51305.html の文字列 / abr: cache/abr-town.json の towns / pdfHeaders: Map<no, 表紙の町名の欄の文字列>
// 戻り値: Map<no, area[]> と、検査に使う情報
export function buildAreas(html, abr, pdfHeaders) {
  const rows = parseTownTable(html, { withDistrict: true });
  const byNo = new Map();
  const seen = new Map(); // `${no}|${name}` → area
  const findAbr = (base, chome) => {
    const hits = abr.filter((t) => t.oaza === base && (t.chome_number ?? null) === (chome ?? null));
    if (hits.length > 1) throw new Error(`ABR に ${base}${chome ?? ''} が ${hits.length} 件`);
    return hits[0] ?? ABR_NONE;
  };
  const push = (no, { name, abrBase, abrChome, note }) => {
    const key = `${no}|${name}`;
    if (seen.has(key)) {
      if ((seen.get(key).note ?? '') !== (note ?? '')) throw new Error(`No.${no} ${name} が注記違いで 2 回出る`);
      return;
    }
    const a = { name };
    const t = abrBase ? findAbr(abrBase, abrChome) : ABR_NONE;
    if (t !== ABR_NONE) {
      if (t.kana) a.yomi = t.kana;
      a.machiaza_id = `${t.lg}-${t.id}`;
    }
    if (note) a.note = note;
    seen.set(key, a);
    if (!byNo.has(no)) byNo.set(no, []);
    byNo.get(no).push(a);
  };

  for (const r of rows) {
    if (r.caption.startsWith('富士見町')) {
      if (r.exceptions.length) throw new Error(`富士見町の行に括弧書き ${JSON.stringify(r.exceptions)}`);
      for (const a of fujimiAreas(r.town)) push(r.main, { name: a.name, abrBase: a.abrName, abrChome: null });
      continue;
    }
    // 総社町総社の表は自治会の一覧 (ページの注記「次の自治会名で確認してください」)。
    // ABR の大字と同名の行 (総社町植野・桜が丘・高井) は上の表と同じ大字なので、そのまま大字として扱う
    if (r.caption === '総社町総社の町名一覧' && !abr.some((t) => t.oaza === r.town)) {
      const g = /^総社町(.+)$/.exec(r.town);
      if (!g || r.exceptions.length) throw new Error(`総社町総社の行「${r.town}」が読めない`);
      push(r.main, { name: `総社町総社（${g[1]}自治会）`, abrBase: '総社町総社', abrChome: null });
      continue;
    }
    const alias = NAME_ALIAS[r.town];
    if (alias) {
      if (r.exceptions.length) throw new Error(`${r.town}: 別表記の町に括弧書きがある`);
      push(r.main, { name: alias.name, abrBase: alias.name, abrChome: null, note: alias.note });
      continue;
    }
    const parts = expandTown(r.town);
    const base = parts[0].base;
    const exc = r.exceptions.map((e) => ({ ...e, ...exceptionDisc(base, e.desc) }));
    for (const p of parts) {
      const notes = [];
      if (p.note) notes.push(p.note);
      for (const e of exc) if (!e.chomes || e.chomes.includes(p.chome)) notes.push(`${e.disc}を除く`);
      push(r.main, { name: chomeName(p.base, p.chome), abrBase: p.base, abrChome: p.chome, note: notes.join('。') || undefined });
    }
    for (const e of exc) {
      if (e.chomes) {
        for (const c of e.chomes) {
          if (!parts.some((p) => p.chome === c)) throw new Error(`${r.town}: 例外の ${c}丁目が行に無い`);
          push(e.no, { name: `${chomeName(base, c)}（${e.disc}）`, abrBase: base, abrChome: c });
        }
      } else {
        // 丁目を名指ししない例外は、町 (丁目の無い大字) があればその町字 ID、無ければ付けない
        push(e.no, { name: `${base}（${e.disc}）`, abrBase: parts.every((p) => p.chome == null) ? base : null, abrChome: null });
      }
    }
  }

  // 表の外の注記: 総社町総社の「元総社中学校東の地域は No.3」
  push(parseSojaNote(html), { name: '総社町総社（元総社中学校東の地域）', abrBase: '総社町総社', abrChome: null });

  // PDF 版の表紙にだけある丁目 (呼び出し側が表紙の文字列を確かめてから headers を渡す)
  for (const s of PDF_SUPPLEMENT) {
    if (!pdfHeaders?.get(s.no)?.includes(s.header)) throw new Error(`PDF 版 No.${s.no} の表紙に「${s.header}」が無い`);
    for (const c of s.chomes) {
      if (seen.has(`${s.no}|${chomeName(s.base, c)}`)) throw new Error(`${chomeName(s.base, c)} は既に表にある (補いが要らなくなった)`);
      push(s.no, { name: chomeName(s.base, c), abrBase: s.base, abrChome: c, note: s.note });
    }
  }

  const byYomi = (a, b) => {
    const ka = (a.yomi ?? '￿') + a.name, kb = (b.yomi ?? '￿') + b.name;
    return ka < kb ? -1 : ka > kb ? 1 : 0;
  };
  for (const list of byNo.values()) list.sort(byYomi);
  return { byNo, rows };
}
