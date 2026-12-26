// 1 コースの 1 年分を A4 横 1 枚の PDF にする。週を途切れさせずにつなげた形と、1 か月を横一列にして曜日を縦にそろえた形 (flat) がある。
// ブラウザ (calendar.js) と Node (検査) の
// 両方で動き、同じデータからは同じ紙面になる。長さの単位は pt、座標は左上が原点 (書くときに PDF の向きへ直す)。
import { yearColumns, monthRows, dayGroups, patternText, monthsOf, WEEKDAYS } from './year-columns.mjs';

const [W, H] = [841.89, 595.28]; // A4 横
const INK = '#1d1f22', SUB = '#555b63', HAIR = '#bcc2ca', LINE = '#7b838d', SUN = '#b3261e', SAT = '#1c4f9c';
const M = 21;      // 紙の余白。家庭用プリンタの印字できない幅 (3〜5 mm) より広く取る
const STRIP = 26;  // 月名を置く幅
const HEAD = 11;   // 曜日の行の高さ

// 札の塗り。組の色を白へ寄せた薄い色にし、枠線は付けない (見分けは色と、必ず入れる名前)。狭いので名前は太字にしない。
// 先に決めた組と色が近いときは、寄せる割合を変えて濃さで差を付ける
const FADE = [0.62, 0.8, 0.45], APART = 0.17;
function setTints(groups) {
  const used = [];
  for (const g of groups) {
    const gap = (c) => Math.min(9, ...used.map((u) => Math.hypot(...hex(c).map((v, i) => v - hex(u)[i]))));
    const tints = FADE.map((t) => mix(g.color, '#ffffff', t));
    g.tint = tints.find((c) => gap(c) >= APART) ?? tints.reduce((a, b) => (gap(b) > gap(a) ? b : a));
    used.push(g.tint);
  }
}

const READABLE = 5.6; // マスの札の名前をこれより小さくしない (pt)。届かない日だけ、置き方と名前を変える

// 札の名前を 2 行に割ってよい位置。中黒の後ろと、語の種類 (かな・カナ・漢字) の変わり目。送りがなの前では割らない
function breaksOf(s) {
  const kind = (c) => (/[ぁ-ん]/.test(c) ? 'h' : /[ァ-ヶー]/.test(c) ? 'k' : /[・、]/.test(c) ? 'p' : 'c');
  const out = [];
  for (let i = 1; i < s.length; i++) {
    const a = kind(s[i - 1]), b = kind(s[i]);
    if (/^(他|ほか)$/.test(s.slice(i)) && s.length < 5) continue;
    if (a === 'p' || (b !== 'p' && a !== b && !(a === 'c' && b === 'h') && s[i] !== '他') || s.slice(i) === 'ない') out.push(i);
  }
  return out.length || s.length < 6 ? out : [Math.ceil(s.length / 2)];
}

// 組に、縮めた名前 (shorter) と 2 字までの印 (mark) を付ける。印は同じ日に種類が重なってどうしても入らないときだけ使い、
// 使った印は上の表に名前と並べて載せる。同じ印になる組があれば番号にする
function setMarks(groups) {
  const mark1 = (s) => (s.length <= 2 ? s : /(ない|不燃)/.test(s) ? '不燃' : /燃/.test(s) ? '燃' : /プラ/.test(s) ? 'プラ' : /^ペット/.test(s) ? 'ペ' : s[0]);
  for (const g of groups) {
    const words = g.names.flatMap((n) => n.split(/[・、]/)), head = words[0];
    g.shorter = [...new Set([g.short, ...(g.names.length > 1 ? [`${g.names[0]}他`] : []), ...(words.length > 1 ? [`${head}他`] : [])])];
    g.mark = words.length === 1 ? mark1(head) : words.length === 2 ? words.map((w) => mark1(w)[0]).join('') : `${mark1(head)[0]}他`;
    // 2 つ縦に並べる日のための、印より長い名前。「燃えない・プラ」→「不燃プラ」、「びん缶ペット」→「びん缶他」
    const cut = words.length === 1 && !/燃/.test(head) ? breaksOf(head).filter((k) => k <= 3).pop() : 0;
    const mid = words.length === 2 ? words.map(mark1).join('') : cut ? `${head.slice(0, cut)}他` : '';
    g.mid = mid.length > 2 && mid.length <= 4 ? [mid] : [];
  }
  const count = (m) => groups.filter((g) => g.mark === m).length;
  const clash = new Set(groups.map((g) => g.mark).filter((m) => count(m) > 1));
  groups.forEach((g, i) => { if (clash.has(g.mark)) g.mark = String(i + 1); });
}

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const mix = (h, to, t) => '#' + hex(h).map((v, i) => Math.round((v + (hex(to)[i] - v) * t) * 255).toString(16).padStart(2, '0')).join('');

/**
 * @param d ics/<handle>/<course>.json の中身
 * @param env { pdfLib, fontkit, fontBytes, pageUrl, today }
 * @param flat true なら 1 か月を横一列にした形
 * @returns { bytes, ... } bytes のほかは割り付け (検査で使う)
 */
export async function buildPdf(d, env, flat = false) {
  const doc = await env.pdfLib.PDFDocument.create();
  doc.registerFontkit(env.fontkit);
  const font = await doc.embedFont(env.fontBytes, { subset: true });
  const sheet = drawSheet(doc, font, d, env, flat);
  const span = monthsOf(d.period), ym = ({ y, m }) => `${y}年${m}月`;
  doc.setTitle(`${d.city} ${d.course_name_ja || `コース ${d.course}`} ごみ収集日 ${ym(span[0])}〜${ym(span[span.length - 1])}`);
  doc.setLanguage('ja');
  doc.setCreator('japan-gomi-data');
  return { bytes: await doc.save(), ...sheet };
}

// 紙 1 枚を描く。flat は 1 か月を横一列にする形
function drawSheet(doc, font, d, env, flat) {
  const { PDFOperator, PDFOperatorNames: Op, PDFNumber, rgb, setFillingColor, setFontAndSize, setTextMatrix,
    showText, beginText, endText, setLineWidth, setStrokingColor, pushGraphicsState, popGraphicsState } = env.pdfLib;
  const known = new Set(font.getCharacterSet());
  const page = doc.addPage([W, H]);
  const fkey = page.node.newFontDictionary(font.name, font.ref);
  const color = (h) => rgb(...hex(h));

  const clean = (s) => [...String(s)].map((c) => (known.has(c.codePointAt(0)) ? c : '〓')).join('');
  const widthOf = (s, size) => font.widthOfTextAtSize(clean(s), size);
  // 1 行の文字。maxW を超えるときは、まず横幅を minScale まで詰め、次に字を小さくする。基線の位置は y
  function text(s, x, y, size, { c = INK, bold = 0, align = 'left', maxW = Infinity, minScale = 0.68 } = {}) {
    s = clean(s);
    let w = widthOf(s, size), sx = 1;
    if (w > maxW) { sx = Math.max(minScale, maxW / w); if (w * sx > maxW) { size *= maxW / (w * sx); w = widthOf(s, size); } }
    w *= sx;
    const left = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    page.pushOperators(pushGraphicsState(), beginText(), setFillingColor(color(c)), setStrokingColor(color(c)),
      setLineWidth(size * 0.035 * bold), PDFOperator.of(Op.SetTextRenderingMode, [PDFNumber.of(bold ? 2 : 0)]),
      setFontAndSize(fkey, size), setTextMatrix(sx, 0, 0, 1, left, H - y), showText(font.encodeText(s)), endText(), popGraphicsState());
    return { w, size };
  }
  const rect = (x, y, w, h, { fill, stroke, lw = 0 } = {}) => page.drawRectangle({ x, y: H - y - h, width: w, height: h,
    ...(fill ? { color: color(fill) } : {}), ...(stroke ? { borderColor: color(stroke), borderWidth: lw } : {}) });
  const line = (x1, y1, x2, y2, lw, c = INK) => page.drawLine({ start: { x: x1, y: H - y1 }, end: { x: x2, y: H - y2 }, thickness: lw, color: color(c), lineCap: 2 });

  const groups = dayGroups(d).map((g) => ({ ...g, ...patternText(g.days, d.period, d.unknown) }));
  setMarks(groups);
  setTints(groups);
  const minSize = { v: 99 };
  // 札に入れる名前の割り付け。{ lines, z: 行の字の大きさ, size: 横幅に合わせて縮めた後の大きさ } を返す
  function layLabel(g, w, h, max, labels, room = w - 2.4) {
    const one = Math.min(max, h < 9 ? h - 1.1 : h - 2.4), two = Math.min(max, (h - 2.6) / 2);
    const fit = (s, z) => Math.min(z, z * room / (widthOf(s, z) * 0.68));
    if (!labels) { // ふつうの割り付け。1 行に入らず高さに余裕があれば 2 行に割る
      let label = g.short;
      // 同じ日に札が重なって低いときは、2 つ目からの名前を「他」に縮める (札の色と先頭の名前で上の表と結び付く)
      if (h < 13 && g.names.length > 1 && fit(label, one) < 6.4) label = `${g.names[0]}他`;
      const cut = /(ほか|ない)$/.test(label) ? label.length - 2
        : label.lastIndexOf('・', Math.ceil(label.length / 2) + 1) + 1 || (label.length > 5 ? Math.ceil(label.length / 2) : 0);
      const parts = [label.slice(0, cut), label.slice(cut)], both = Math.min(...parts.map((p) => fit(p, two)));
      if (cut > 0 && cut < label.length && both > fit(label, one) + 0.4) return { lines: parts, z: two, size: both, room };
      return { lines: [label], z: one, size: fit(label, one), room };
    }
    // 読める大きさに届かないときの割り付け。長い名前から順に試し、語の切れ目で 2 行に割る。届くものが無ければ最も大きいもの
    let best;
    for (const label of labels) {
      const options = [{ lines: [label], z: one, size: fit(label, one) },
        ...breaksOf(label).map((k) => [label.slice(0, k), label.slice(k)]).map((lines) => ({ lines, z: two, size: Math.min(...lines.map((p) => fit(p, two))) }))];
      const top = options.reduce((a, b) => (b.size > a.size + 0.2 ? b : a));
      top.room = room;
      top.marked = label === g.mark && label !== g.short;
      if (!best || top.size > best.size) best = top;
      if (top.size >= READABLE) return top;
    }
    return best;
  }
  function chip(g, x, y, w, h, lay = layLabel(g, w, h, 9.5)) {
    const { lines, z, room } = lay;
    rect(x, y, w, h, { fill: g.tint });
    lines.forEach((s, i) => {
      const r = text(s, x + w / 2, y + h / 2 + z * 0.37 + (i - (lines.length - 1) / 2) * (z + 0.8), z, { align: 'center', maxW: room });
      if (r.size < minSize.v) Object.assign(minSize, { v: r.size, s, h });
    });
  }

  // 1 日分の札の置き方。同じ組み合わせの日は同じ置き方になる。返り値は [{ g, x, y, w, h, lay }] (マスの左上から)
  const DX = 9.8; // 日付の幅
  const plans = new Map();
  function planDay(gs, cw, ch) {
    const key = gs.map((g) => g.short).join('/');
    if (plans.has(key)) return plans.get(key);
    const place = (beside, grid, marks) => {
      const out = [], put = (g, x, y, w, h) => {
        let lay = layLabel(g, w, h, 9.5);
        // 2 つの日は縦に並べるほか無いので、札の左右の空きを詰め、印の前に少し長い名前も試す
        const two = gs.length === 2;
        if (marks !== undefined && lay.size < READABLE) lay = layLabel(g, w, h, 9.5, [...g.shorter, ...(two ? g.mid : []), ...(marks ? [g.mark] : [])], two ? w - 1.4 : flat ? w - 1 : undefined);
        out.push({ g, x, y, w, h, lay });
      };
      if (beside) put(beside, DX + 1.2, 1.3, cw - DX - 2.2, 8.4);
      const below = gs.filter((g) => g !== beside), top = 10.4, W1 = cw - 2.6, half = (W1 - 0.8) / 2;
      const nrow = grid ? Math.ceil(below.length / 2) : below.length, hh = (ch - 1.7 - top - (nrow - 1) * 0.8) / nrow;
      const wide = grid && below.length % 2; // 奇数なら先頭の札を横いっぱいに
      below.forEach((g, i) => {
        const k = wide ? i + 1 : i;
        if (!grid || (wide && i === 0)) put(g, 1.3, top + i * (hh + 0.8), W1, hh);
        else put(g, 1.3 + (k % 2) * (half + 0.8), top + Math.floor(k / 2) * (hh + 0.8), half, hh);
      });
      out.size = Math.min(99, ...out.map((o) => o.lay.size));
      return out;
    };
    // 札が 3 つ以上の日は、いちばん名前の短い札を日付の右に置いて、下の札の高さを確保する。2 つまでは日付の下に縦に並べる
    // 横一列の形はマスが細くて背が高いので、まず全部を日付の下に並べてみる
    const beside = gs.length > 2 && !flat ? gs.reduce((a, g) => (g.short.length < a.short.length ? g : a)) : null;
    let plan = place(beside, false);
    if (plan.size < READABLE) {
      // 字が小さくなりすぎる日だけ置き直す。名前のまま入る置き方、次に短い印を使う置き方の順に探す
      const tries = [];
      for (const marks of [false, true]) for (const grid of gs.length > 2 ? [false, true] : [false]) {
        for (const b of gs.length > 2 ? [beside, ...gs.filter((g) => g !== beside)] : [null]) tries.push([b, grid, marks]);
      }
      for (const t of tries) {
        const p = place(...t);
        if (p.size > plan.size + 0.01) plan = p;
        if (plan.size >= READABLE) break;
      }
    }
    plans.set(key, plan);
    return plan;
  }

  // ---- 見出し
  const name = d.course_name_ja || `コース ${d.course}`;
  const span = monthsOf(d.period), first = span[0], last = span[span.length - 1];
  const spanText = `${first.y}年${first.m}月〜${last.y}年${last.m}月`;
  const official = '公式の印刷物ではありません';
  const badge = widthOf(official, 8.5) + 12;
  rect(W - M - badge, M, badge, 14, { stroke: INK, lw: 0.8 });
  text(official, W - M - badge / 2, M + 10, 8.5, { align: 'center' });
  text(`実際の収集日は${d.city}の公式ページで確認してください`, W - M, M + 25, 7.5, { align: 'right', c: SUB });
  const t = text(`${d.city} ${name}`, M, M + 16, 18, { bold: 1, maxW: (W - 2 * M) * 0.5 });
  text('ごみ収集日', M + t.w + 9, M + 16, 11);
  text(spanText, M, M + 30, 10.5, { bold: 1 });
  if (groups.some((g) => g.when && !g.exact)) text('祝日などで変わる日があります。日付は下の暦を見てください', W - M, M + 35, 7.5, { align: 'right', c: SUB });
  let y = M + 40;
  const areas = (d.areas || []).filter((a) => a !== name);
  if (areas.length) {
    let s = '対象地区: ', n = 0;
    while (n < areas.length && widthOf(s + areas[n] + '、ほか 99 区域', 7) < W - 2 * M) s += (n ? '、' : '') + areas[n++];
    text(n < areas.length ? `${s}、ほか ${areas.length - n} 区域` : s, M, y + 5, 7, { c: SUB, maxW: W - 2 * M });
    y += 9;
  }

  // ---- 暦の寸法 (表の字と印は、暦に置いてから決まる)
  const lcols = groups.length > 1 ? 2 : 1, lw = (W - 2 * M - (lcols - 1) * 12) / lcols;
  const lrows = Math.ceil(groups.length / lcols), lh = groups.length > 6 ? 14 : 16;
  const ly0 = y;
  y += lrows * lh + 9;
  const foot = 25 + (d.unknown?.length ? 10 : 0);
  // 月が変わるたびに、月名の札ごと右下へずらす。ずらす幅は縦横とも同じで、空いた境目に曜日を置く。
  // マスの大きさは全部同じで、月数が同じ列どうしは高さもそろう。どの列も同じようにずれるので、
  // 右端の列の右に余るずれの幅は 1 回分でよい (列と列の間には要らない)
  const step = flat ? 0 : 8.6, gapX = 8;
  const fitColumns = (n) => {
    const cols = flat ? [monthRows(d.period)] : yearColumns(d.period, n), maxRows = Math.max(...cols.map((c) => c.rows.length)), maxMonths = Math.max(...cols.map((c) => c.months.length));
    const drift = step * (maxMonths - 1);
    return { cols, maxRows, maxMonths, cw: Math.min(56, ((W - 2 * M - drift - (cols.length - 1) * gapX) / cols.length - STRIP) / cols[0].rows[0].length),
      ch: Math.min(46, (H - M - foot - y - HEAD - drift) / maxRows) }; // 行の高さは全列で同じ
  };
  const groupsOf = (iso) => groups.filter((g) => g.cats.some((x) => (d.days[iso] || []).includes(x)));
  // 12 か月を超えると 1 列が 4 か月になって行が低い。札を 2 つ縦に並べる高さ (マスで 26.3) が取れなければ、3 か月ずつに分け直す
  let fitted = fitColumns();
  if (!flat && fitted.maxMonths > 3 && fitted.ch < 26.3 && Object.keys(d.days).some((iso) => groupsOf(iso).length === 2)) fitted = fitColumns(Math.ceil(monthsOf(d.period).length / 3));
  const { cols, maxRows, maxMonths, cw, ch } = fitted;
  const colW = STRIP + cols[0].rows[0].length * cw;
  const marked = new Set(Object.keys(d.days).flatMap((iso) => planDay(groupsOf(iso), cw, ch)).filter((o) => o.lay.marked).map((o) => o.g));

  // ---- 何の日に何を出すか。暦で印を使った組には、名前の右にその印も載せる
  const mw = marked.size ? 19 : 0;
  groups.forEach((g, i) => {
    const x = M + Math.floor(i / lrows) * (lw + 12), ly = ly0 + (i % lrows) * lh;
    chip(g, x, ly + 1.2, 58, lh - 2.4);
    if (marked.has(g)) chip(g, x + 60, ly + 1.2, 17, lh - 2.4, layLabel(g, 17, lh - 2.4, 9.5, [g.mark]));
    const when = g.when || '下の暦のとおり', ww = lcols === 1 ? 128 : 88;
    text(when, x + 65 + mw, ly + 11, 9, { maxW: ww });
    text(g.items.join('、'), x + 69 + mw + ww, ly + 11, 9, { maxW: lw - 69 - mw - ww });
    line(x, ly + lh, x + lw, ly + lh, 0.4, HAIR);
  });

  // ---- 暦
  const isUnknown = (iso) => (d.unknown || []).some((u) => u.from <= iso && iso <= u.to);
  const closed = new Set(d.closed || []);
  const geometry = [], tags = [];

  cols.forEach((col, ci) => {
    const x0 = M + ci * (colW + gapX), gx = x0 + STRIP, gy = y + HEAD;
    const base = col.rows[0].find(Boolean).mi, xOf = (c, k) => gx + k * cw + step * (c.mi - base), yOf = (c, r) => gy + r * ch + step * (c.mi - base);
    col.rows[0].forEach((_, i) => text(WEEKDAYS[i % 7], gx + (i + 0.5) * cw, y + 8, 8, { bold: 1, align: 'center', c: i % 7 === 0 ? SUN : i % 7 === 6 ? SAT : INK }));
    const at = (r, c) => col.rows[r]?.[c]?.mi;

    // 月の数字は列の高さを月数で等分した真ん中に置く。月数が同じ列どうしは同じ高さに並ぶ
    const n = col.months.length, bodyH = (n === maxMonths ? maxRows : col.rows.length) * ch + step * (n - 1);
    col.months.forEach(({ y: yy, m }, k) => {
      const cy = gy + (k + 0.5) * bodyH / n + (flat ? 2 : 0), w = STRIP - 4, tx = x0 + step * k, mid = tx + w / 2;
      const [z, up, dn] = flat ? [16, 11.5, 5.9] : [22, 15.5, 8]; // 横一列の形は 1 か月の高さが 1 行分しか無い
      tags.push({ mi: base + k, x: tx, y: cy - up - 5.5, w, h: up + dn + 6.5 });
      text(String(m), mid, cy + dn, z, { bold: 1.2, align: 'center', maxW: w });
      if (base + k === 0 || m === 1) text(String(yy), mid, cy - up, 6.5, { align: 'center', maxW: w });
    });

    // 罫。同じ月の隣とは続け、違う月 (と空き) との間だけを分ける
    // 横一列の形は、下の月でも曜日を追えるように、週の境目 (土曜と日曜の間) を外枠より太くし、月をまたいで縦に通す
    const edges = [], WEEK = [1.5, LINE];
    col.rows.forEach((row, r) => row.forEach((c, k) => {
      if (!c) return;
      const X = xOf(c, k), Y = yOf(c, r), same = (dr, dc) => at(r + dr, k + dc) === c.mi;
      if (isUnknown(c.iso)) rect(X, Y, cw, ch, { fill: '#d5d5d5' });
      if (same(0, 1)) edges.push([X + cw, Y, X + cw, Y + ch, ...(flat && c.dow === 6 ? WEEK : [0.35, HAIR])]);
      if (same(1, 0)) edges.push([X, Y + ch, X + cw, Y + ch, 0.35, HAIR]);
      if (!same(-1, 0)) edges.push([X, Y, X + cw, Y, 0.6, LINE]);
      if (!same(1, 0)) edges.push([X, Y + ch, X + cw, Y + ch, 0.6, LINE]);
      if (!same(0, -1)) edges.push([X, Y, X, Y + ch, ...(flat && c.dow === 0 ? WEEK : [0.6, LINE])]);
      if (!same(0, 1)) edges.push([X + cw, Y, X + cw, Y + ch, ...(flat && c.dow === 6 ? WEEK : [0.6, LINE])]);
    }));
    edges.sort((a, b) => a[4] - b[4]).forEach((e) => line(...e));

    // 日付と札
    col.rows.forEach((row, r) => row.forEach((c, k) => {
      if (!c) return;
      const X = xOf(c, k), Y = yOf(c, r);
      if (isUnknown(c.iso)) text('?', X + cw / 2, Y + ch - 3, Math.min(13, ch - 11), { align: 'center', c: SUB });
      if (closed.has(c.iso)) {
        const rad = Math.min(cw * 0.36, (ch - 11) / 2 - 1), oy = Y + 9.6 + (ch - 9.6) / 2;
        page.drawCircle({ x: X + cw / 2, y: H - oy, size: rad, borderColor: color(SUN), borderWidth: 0.9 });
        text('休', X + cw / 2, oy + rad * 0.48, rad * 1.3, { align: 'center', c: SUN, bold: 1 });
      }
      const ink = c.dow === 0 ? SUN : c.dow === 6 ? SAT : INK;
      // 右へずれた先でも曜日が読めるように、列の 2 か月目からは月の最初の 7 日に曜日を添える (1 か月目は上の見出しが真上にある)
      if (!flat && c.mi > base && c.d <= 7) text(WEEKDAYS[c.dow], X + cw / 2, Y - 1.9, 6, { align: 'center', c: ink === INK ? SUB : ink });
      const gs = groupsOf(c.iso), plan = planDay(gs, cw, ch), beside = plan.some((o) => o.y < 8);
      text(String(c.d), X + 2.2, Y + 8.4, 7.8, { c: ink, maxW: beside ? 8.4 : cw - 3.5 });
      for (const o of plan) chip(o.g, X + o.x, Y + o.y, o.w, o.h, o.lay);
      geometry.push({ iso: c.iso, col: ci, row: r, x: X, y: Y, w: cw, h: ch, cats: gs.flatMap((g) => g.cats),
        groups: gs.map((g) => g.short), chips: plan.map((o) => ({ x: X + o.x, y: Y + o.y, w: o.w, h: o.h, text: o.lay.lines.join(''), group: o.g.short, size: o.lay.size })) });
    }));
  });

  // ---- 欄外
  let fy = H - M - foot + 10;
  if (d.unknown?.length) {
    text('? の日は収集の有無が確定していません: ' + d.unknown.map((u) => [...new Set([u.from, u.to])].map((s) => s.slice(5).split('-').map(Number).join('/')).join('〜')).join('、'), M, fy, 7, { maxW: W - 2 * M });
    fy += 10;
  }
  if (d.source_url) text(`出典: ${d.city}の公表資料 ${d.source_url}`, M, fy, 7, { c: SUB, maxW: W - 2 * M });
  text(`作成: japan-gomi-data (CC BY 4.0) ${env.pageUrl}`, M, fy + 9.5, 7, { c: SUB, maxW: W - 2 * M - 110 });
  text(`${env.today} の収録データから作成`, W - M, fy + 9.5, 7, { c: SUB, align: 'right' });

  return { geometry, tags, groups, minSize: minSize.v, minAt: `${minSize.s} h${minSize.h.toFixed(1)}` };
}

// ---- ブラウザ用。道具一式 (約 3 MB) は、ボタンが押されたときに初めて読む
let tools;
const loadTools = () => (tools ??= (async () => {
  const at = (p) => new URL(p, import.meta.url).href;
  const [pdfLib, , fontBytes] = await Promise.all([
    import(at('vendor/pdf-lib.esm.min.js')),
    new Promise((ok, ng) => document.head.append(Object.assign(document.createElement('script'), { src: at('vendor/fontkit.umd.min.js'), onload: ok, onerror: ng }))),
    fetch(at('fonts/BIZUDPGothic-Regular-subset.ttf')).then((r) => { if (!r.ok) throw new Error(`font ${r.status}`); return r.arrayBuffer(); }),
  ]);
  return { pdfLib, fontkit: globalThis.fontkit, fontBytes };
})().catch((e) => { tools = undefined; throw e; }));

/** PDF を作る。返り値は、開くための URL と、保存するときのファイル名 */
export async function makePdf(d, pageUrl, flat) {
  const now = new Date(), two = (n) => String(n).padStart(2, '0');
  const env = { ...await loadTools(), pageUrl, today: `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}` };
  const { bytes } = await buildPdf(d, env, flat);
  const name = `${d.city}_${d.course_name_ja || d.course}_${d.period.replace('--', '_')}${flat ? '_横一列' : ''}.pdf`.replace(/[\\/:*?"<>|\s]+/g, '_');
  // Blob でなく File にすると、表示画面から保存したときの名前に使うブラウザがある (Firefox)
  return { href: URL.createObjectURL(new File([bytes], name, { type: 'application/pdf' })), name };
}
