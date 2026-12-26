// 1 コースの 1 年分を、週を途切れさせずにつなげた 1 枚の PDF にする。ブラウザ (calendar.js) と Node (検査) の
// 両方で動き、同じデータからは同じ紙面になる。長さの単位は pt、座標は左上が原点 (書くときに PDF の向きへ直す)。
import { yearColumns, dayGroups, patternText, monthsOf, WEEKDAYS } from './year-columns.mjs';

const [W, H] = [841.89, 595.28]; // A4 横
const INK = '#1d1f22', SUB = '#555b63', HAIR = '#bcc2ca', LINE = '#7b838d', SUN = '#b3261e', SAT = '#1c4f9c';
const M = 21;      // 紙の余白。家庭用プリンタの印字できない幅 (3〜5 mm) より広く取る
const STRIP = 26;  // 月名を置く幅
const HEAD = 11;   // 曜日の行の高さ

// 組ごとの札の形。色が無くても見分けられるように、塗りの濃さ・枠・線の種類を変える (札には必ず名前も入れる)。
// どれか 1 つだけが目立たないように、真っ黒な塗りは使わない。
const STYLES = [
  { fill: 'tint', w: 0.5 }, { fill: 'mid', w: 0.5 }, { fill: 'none', w: 1.2 }, { fill: 'tint', w: 0.9, dash: [3, 1.6] },
  { fill: 'none', w: 0.9, dash: [1, 1.3] }, { fill: 'mid', w: 0.5, inner: true }, { fill: 'none', w: 0.6, inner: true },
  { fill: 'tint', w: 0.6, inner: true }, { fill: 'none', w: 1.2, dash: [4, 1.2, 1, 1.2] },
];
const FILL = { tint: 0.82, mid: 0.56, none: 1 }; // 白へ寄せる割合

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const mix = (h, to, t) => '#' + hex(h).map((v, i) => Math.round((v + (hex(to)[i] - v) * t) * 255).toString(16).padStart(2, '0')).join('');

/**
 * @param d ics/<handle>/<course>.json の中身
 * @param env { pdfLib, fontkit, fontBytes, pageUrl, today }
 */
export async function buildPdf(d, env) {
  const { PDFDocument, PDFOperator, PDFOperatorNames: Op, PDFNumber, rgb, setFillingColor, setFontAndSize, setTextMatrix,
    showText, beginText, endText, setLineWidth, setStrokingColor, pushGraphicsState, popGraphicsState } = env.pdfLib;
  const doc = await PDFDocument.create();
  doc.registerFontkit(env.fontkit);
  const font = await doc.embedFont(env.fontBytes, { subset: true });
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
  const rect = (x, y, w, h, { fill, stroke, lw = 0, dash } = {}) => page.drawRectangle({ x, y: H - y - h, width: w, height: h,
    ...(fill ? { color: color(fill) } : {}), ...(stroke ? { borderColor: color(stroke), borderWidth: lw } : {}), ...(dash ? { borderDashArray: dash } : {}) });
  const line = (x1, y1, x2, y2, lw, c = INK) => page.drawLine({ start: { x: x1, y: H - y1 }, end: { x: x2, y: H - y2 }, thickness: lw, color: color(c), lineCap: 2 });

  const groups = dayGroups(d).map((g, i) => ({ ...g, st: STYLES[i % STYLES.length], ...patternText(g.days, d.period, d.unknown) }));
  const minSize = { v: 99 };
  // 札。名前が 1 行に入らず高さに余裕があれば 2 行に割る
  function chip(g, x, y, w, h, max = 9.5) {
    let label = g.short;
    const { fill, w: lw, dash, inner } = g.st;
    const dark = mix(g.color, '#000000', 0.38), c = INK;
    rect(x + lw / 2, y + lw / 2, w - lw, h - lw, { fill: mix(g.color, '#ffffff', FILL[fill]), stroke: dark, lw, dash });
    if (inner) rect(x + 1.7, y + 1.7, w - 3.4, h - 3.4, { stroke: dark, lw: 0.5 });
    const room = w - 2 * lw - (inner ? 3.6 : 1.6);
    const one = Math.min(max, h < 9 ? h - 1.1 : h - 2.4), fit = (s, z) => Math.min(z, z * room / (widthOf(s, z) * 0.68));
    // 同じ日に札が重なって低いときは、2 つ目からの名前を「他」に縮める (札の形と先頭の名前で上の表と結び付く)
    if (h < 13 && g.names.length > 1 && fit(label, one) < 6) label = `${g.names[0]}他`;
    const cut = /(ほか|ない)$/.test(label) ? label.length - 2
      : label.lastIndexOf('・', Math.ceil(label.length / 2) + 1) + 1 || (label.length > 5 ? Math.ceil(label.length / 2) : 0);
    const parts = [label.slice(0, cut), label.slice(cut)];
    const two = Math.min(max, (h - 2.6) / 2);
    const split = cut > 0 && cut < label.length && Math.min(...parts.map((p) => fit(p, two))) > fit(label, one) + 0.4;
    const lines = split ? parts : [label], z = split ? two : one;
    lines.forEach((s, i) => {
      const r = text(s, x + w / 2, y + h / 2 + z * 0.37 + (i - (lines.length - 1) / 2) * (z + 0.8), z, { c, bold: 1, align: 'center', maxW: room });
      if (r.size < minSize.v) Object.assign(minSize, { v: r.size, s, h });
    });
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

  // ---- 何の日に何を出すか
  const lcols = groups.length > 1 ? 2 : 1, lw = (W - 2 * M - (lcols - 1) * 12) / lcols;
  const lrows = Math.ceil(groups.length / lcols), lh = groups.length > 6 ? 14 : 16;
  groups.forEach((g, i) => {
    const x = M + Math.floor(i / lrows) * (lw + 12), ly = y + (i % lrows) * lh;
    chip(g, x, ly + 1.2, 58, lh - 2.4);
    const when = g.when || '下の暦のとおり', ww = lcols === 1 ? 128 : 88;
    text(when, x + 65, ly + 11, 9, { bold: 1, maxW: ww });
    text(g.items.join('、'), x + 69 + ww, ly + 11, 9, { maxW: lw - 69 - ww });
    line(x, ly + lh, x + lw, ly + lh, 0.4, HAIR);
  });
  y += lrows * lh + 9;

  // ---- 暦
  const foot = 25 + (d.unknown?.length ? 10 : 0);
  const cols = yearColumns(d.period);
    const maxRows = Math.max(...cols.map((c) => c.rows.length)), maxMonths = Math.max(...cols.map((c) => c.months.length));
  // 月が変わるたびに、月名の札ごと右下へずらす。ずらす幅は縦横とも同じで、空いた境目に曜日を置く。
  // マスの大きさは全部同じで、月数が同じ列どうしは高さもそろう。どの列も同じようにずれるので、
  // 右端の列の右に余るずれの幅は 1 回分でよい (列と列の間には要らない)
  const step = 8.6, drift = step * (maxMonths - 1), gapX = 8;
  const cw = Math.min(56, ((W - 2 * M - drift - (cols.length - 1) * gapX) / cols.length - STRIP) / 7);
  const colW = STRIP + 7 * cw;
  const ch = Math.min(46, (H - M - foot - y - HEAD - drift) / maxRows); // 行の高さは全列で同じ
  const isUnknown = (iso) => (d.unknown || []).some((u) => u.from <= iso && iso <= u.to);
  const closed = new Set(d.closed || []);
  const geometry = [], tags = [];

  cols.forEach((col, ci) => {
    const x0 = M + ci * (colW + gapX), gx = x0 + STRIP, gy = y + HEAD;
    const base = col.rows[0].find(Boolean).mi, xOf = (c, k) => gx + k * cw + step * (c.mi - base), yOf = (c, r) => gy + r * ch + step * (c.mi - base);
    WEEKDAYS.forEach((w, i) => text(w, gx + (i + 0.5) * cw, y + 8, 8, { bold: 1, align: 'center', c: i === 0 ? SUN : i === 6 ? SAT : INK }));
    const at = (r, c) => (c >= 0 && c < 7 ? col.rows[r]?.[c]?.mi : undefined);

    // 月名は列の高さを月数で等分して置く。月数が同じ列どうしは同じ高さに並ぶ
    const n = col.months.length, bodyH = (n === maxMonths ? maxRows : col.rows.length) * ch + step * (n - 1);
    col.months.forEach(({ y: yy, m }, k) => {
      const cy = gy + (k + 0.5) * bodyH / n, w = STRIP - 4, tx = x0 + step * k, mid = tx + w / 2;
      tags.push({ mi: base + k, x: tx, y: cy - 19, w, h: 38 });
      text(String(m), mid, cy - 1.5, 22, { bold: 1.2, align: 'center', maxW: w });
      text('月', mid, cy + 16.5, 18, { bold: 1.2, align: 'center' });
      if (base + k === 0 || m === 1) text(`${yy}年`, mid, cy - 21, 6.5, { align: 'center', maxW: w });
    });

    // 罫。同じ月の隣とは続け、違う月 (と空き) との間だけを分ける
    const edges = [];
    col.rows.forEach((row, r) => row.forEach((c, k) => {
      if (!c) return;
      const X = xOf(c, k), Y = yOf(c, r), same = (dr, dc) => at(r + dr, k + dc) === c.mi;
      if (isUnknown(c.iso)) rect(X, Y, cw, ch, { fill: '#d5d5d5' });
      if (same(0, 1)) edges.push([X + cw, Y, X + cw, Y + ch, 0.35, HAIR]);
      if (same(1, 0)) edges.push([X, Y + ch, X + cw, Y + ch, 0.35, HAIR]);
      if (!same(-1, 0)) edges.push([X, Y, X + cw, Y, 0.6, LINE]);
      if (!same(1, 0)) edges.push([X, Y + ch, X + cw, Y + ch, 0.6, LINE]);
      if (!same(0, -1)) edges.push([X, Y, X, Y + ch, 0.6, LINE]);
      if (!same(0, 1)) edges.push([X + cw, Y, X + cw, Y + ch, 0.6, LINE]);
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
      if (c.mi > base && c.d <= 7) text(WEEKDAYS[c.dow], X + cw / 2, Y - 1.9, 6, { align: 'center', c: ink === INK ? SUB : ink });
      const gs = groups.filter((g) => g.cats.some((x) => (d.days[c.iso] || []).includes(x)));
      // 札が 3 つ以上の日と、行が低い暦で 2 つの日は、いちばん名前の短い札を日付の右に置いて、下の札の高さを確保する
      const beside = gs.length > 2 || (gs.length === 2 && ch < 27) ? gs.reduce((a, g) => (g.short.length < a.short.length ? g : a)) : null;
      const dx = 9.8;
      text(c.d === 1 ? `${c.m}/1` : String(c.d), X + 2.2, Y + 8.4, 7.8, { c: ink, bold: c.d === 1 ? 1.6 : 0, maxW: beside ? 8.4 : cw - 3.5 });
      if (beside) chip(beside, X + dx + 1.2, Y + 1.3, cw - dx - 2.2, 8.4);
      const below = gs.filter((g) => g !== beside), top = Y + 10.4, hh = (Y + ch - 1.7 - top - (below.length - 1) * 0.8) / below.length;
      below.forEach((g, i) => chip(g, X + 1.3, top + i * (hh + 0.8), cw - 2.6, hh));
      geometry.push({ iso: c.iso, col: ci, row: r, x: X, y: Y, w: cw, h: ch, groups: gs.map((g) => g.short), cats: gs.flatMap((g) => g.cats) });
    }));
  });

  // ---- 欄外
  let fy = H - M - foot + 10;
  if (d.unknown?.length) {
    text('? の日は収集の有無が確定していません: ' + d.unknown.map((u) => [u.from, u.to].map((s) => s.slice(5).split('-').map(Number).join('/')).join('〜')).join('、'), M, fy, 7, { maxW: W - 2 * M });
    fy += 10;
  }
  if (d.source_url) text(`出典: ${d.city}の公表資料 ${d.source_url}`, M, fy, 7, { c: SUB, maxW: W - 2 * M });
  text(`作成: japan-gomi-data (CC BY 4.0) ${env.pageUrl}`, M, fy + 9.5, 7, { c: SUB, maxW: W - 2 * M - 110 });
  text(`${env.today} の収録データから作成`, W - M, fy + 9.5, 7, { c: SUB, align: 'right' });

  doc.setTitle(`${d.city} ${name} ごみ収集日 ${spanText}`);
  doc.setLanguage('ja');
  doc.setCreator('japan-gomi-data');
  return { bytes: await doc.save(), geometry, tags, groups, minSize: minSize.v, minAt: `${minSize.s} h${minSize.h.toFixed(1)}` };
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

/** PDF を作り、保存させる。返り値は作った PDF を開く URL */
export async function downloadPdf(d, pageUrl) {
  const now = new Date(), two = (n) => String(n).padStart(2, '0');
  const env = { ...await loadTools(), pageUrl, today: `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}` };
  const { bytes } = await buildPdf(d, env);
  const href = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  const download = `${d.city}_${d.course_name_ja || d.course}_${d.period.replace('--', '_')}.pdf`.replace(/[\\/:*?"<>|\s]+/g, '_');
  Object.assign(document.createElement('a'), { href, download }).click();
  return href;
}
