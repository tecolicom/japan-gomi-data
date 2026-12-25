// 町内会名の欄 → area。
//
// 1 つの欄に町内会がいくつも並ぶ:
//   「相生町（1）､（2）､（3）」→ 相生町（1）・相生町（2）・相生町（3）
//   「中居町一丁目､二丁目（1）､三丁目､四丁目（1）」→ 中居町一丁目・中居町二丁目（1）…
//   「金古1区､2区､金古町四ツ家愛宕､金古町土俵、5区」→ 金古1区・金古2区・…・金古5区
//   「石原町（下3）､（下4）､（鶴辺団地）\n（下2・主要地方道路　高崎神流秩父線の東側）」→ 改行も区切り
// 括弧の中が「〜を含む」「〜を除く」「全区」「しんまち」なら町内会ではなく注記として note に移す。
// 読めない形は throw する。
const SEP = /[､、]/;
const KANJI_CHOME = '[一二三四五六七八九十]+丁目';
const NOTE_PAREN = /^(.*を含む|.*を除く|全区|しんまち)$/;

// 括弧の外の区切りで分ける (括弧の中の「､」では分けない)
function splitTop(s) {
  const out = [];
  let depth = 0, cur = '';
  for (const ch of s) {
    if (ch === '（') depth++;
    if (ch === '）') depth--;
    if (depth === 0 && (SEP.test(ch) || ch === '\n')) { if (cur) out.push(cur); cur = ''; continue; }
    cur += ch;
  }
  if (depth !== 0) throw new Error(`括弧が閉じていない: ${s}`);
  if (cur) out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}

// 欄の文字列 → [{ name, base, chome, note }]
//   base: ABR を引く町名 (「中居町」)、chome: 漢数字の丁目 (「一丁目」) か null
export function splitNames(cell) {
  let text = cell;
  const notes = [];
  // 和田多中町の「（例）住所：和田多中町1番○○号等」は町内会ではなく説明の行
  text = text.replace(/\n（例）([^\n]+)$/, (_, x) => { notes.push(`表の注記「（例）${x}」`); return ''; });
  // 「片岡町一丁目・二丁目・三丁目」の「・」区切り
  text = text.replace(new RegExp(`・(?=${KANJI_CHOME})`, 'g'), '、');
  const out = [];
  let base = null; // 直前の町名 (「（2）」「二丁目」「2区」が引き継ぐ)
  let kuBase = null; // 「金古1区」の「金古」
  for (const tok of splitTop(text)) {
    let m;
    if ((m = /^（([^（）]+)）$/.exec(tok))) {
      if (!base) throw new Error(`「${tok}」の町名が分からない: ${cell}`);
      if (NOTE_PAREN.test(m[1])) {
        // 「小串\n（東吉井団地を除く）」: 改行の後の注記は直前の町名のもの
        const last = out.at(-1);
        if (!last || last.name !== base.name || last.note) throw new Error(`注記の括弧「${tok}」の付け先が分からない: ${cell}`);
        last.note = m[1];
        continue;
      }
      out.push({ name: `${base.name}（${m[1]}）`, base: base.base, chome: base.chome });
      continue;
    }
    if ((m = new RegExp(`^(${KANJI_CHOME}|西${KANJI_CHOME})(?:（([^（）]+)）)?$`).exec(tok))) {
      if (!base) throw new Error(`「${tok}」の町名が分からない: ${cell}`);
      const chome = m[1];
      base = { name: `${base.base}${chome}`, base: base.base, chome };
      out.push({ name: m[2] ? `${base.name}（${m[2]}）` : base.name, base: base.base, chome });
      continue;
    }
    if ((m = /^(\d+区)$/.exec(tok))) {
      if (!kuBase) throw new Error(`「${tok}」の前の名前が分からない: ${cell}`);
      out.push({ name: `${kuBase}${m[1]}`, base: kuBase, chome: null });
      continue;
    }
    // 町名 (+ 括弧 1 つ)
    m = /^([^（）]+?)(?:（([^（）]+(?:（[^（）]+）[^（）]*)?)）)?$/.exec(tok);
    if (!m) throw new Error(`「${tok}」を読めない: ${cell}`);
    const [, head, paren] = m;
    const cm = new RegExp(`^(.+?町)(${KANJI_CHOME})$`).exec(head);
    const b = cm ? { base: cm[1], chome: cm[2] } : { base: head, chome: null };
    base = { name: head, ...b };
    kuBase = /^(.+?)\d+区$/.exec(head)?.[1] ?? kuBase;
    if (paren && NOTE_PAREN.test(paren)) out.push({ name: head, ...b, note: paren });
    else out.push({ name: paren ? `${head}（${paren}）` : head, ...b });
  }
  if (!out.length) throw new Error(`町内会が無い: ${cell}`);
  if (notes.length) for (const a of out) a.note = [a.note, ...notes].filter(Boolean).join('。');
  for (const a of out) {
    a.name = a.name.replace(/､/g, '、');
    if (a.note) a.note = a.note.replace(/､/g, '、');
  }
  return out;
}

// 漢数字の丁目 → 数
const KAN = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
export const chomeNumber = (s) => (s ? KAN[/^(?:西)?([一二三四五六七八九十])丁目$/.exec(s)?.[1]] ?? null : null);
