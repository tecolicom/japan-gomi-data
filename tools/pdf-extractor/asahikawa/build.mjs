// 旭川市: A2 年間版カレンダー PDF のマスの塗り色 (extract.py) + 地域の表 (HTML) → course YAML。
//
// meta.yaml / taxonomy.yaml は生成しない (手書きが正典)。ここが書くのは course-*.yaml だけ。
// 使い方: node fetch.mjs && EXTRACTED_AT=YYYY-MM-DD node build.mjs
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expandRange, periodDates, categoriesOn } from '../../_lib/schedule.mjs';
import { courseDoc, writeCourses } from '../../_lib/emit.mjs';
import { classifyRules } from '../../_lib/classify.mjs';
import { findPython } from '../../_lib/python.mjs';
import { parseAreaTable } from './areas.mjs';
import {
  HERE, CACHE, PERIOD, EDITION_JA, PATTERNS, SIDES, a2File, A2_URL, A2_SHA256, INDEX_URL, MONTHLY_URL, SYMBOLS, CAT_ORDER, YEAREND,
  EXTRA_AREAS,
} from './sources.mjs';

const EXTRACTED_AT = process.env.EXTRACTED_AT;
if (!EXTRACTED_AT) throw new Error('EXTRACTED_AT を環境変数で渡す (Date.now は使わない)');
const OUTDIR = join(HERE, '..', '..', '..', 'municipalities', 'hokkaido', 'asahikawa');
const MODEL = 'claude-opus-5-5';
const VERIFIED_BY =
  `${MODEL} (旭川市「令和8年度 家庭ごみ分別収集カレンダー」A2 年間版 PDF のマスの塗り色を読み、expandRange 再展開で全 365 日を自己照合。` +
  '市街地区 8 パターンは A4 月別版 PDF (別ファイル) を画像にした画素の色と全日照合。全 11 パターンで凡例の収集曜日 (目視) と照合。詳細は meta.yaml)';

// ── 1. カレンダーのマス → 日付ごとの品目 ──
// マスの塗りの記号の並び → 品目。上下の対 (TU+TL, GU+KL) は両方そろっているときだけ認める。
// 同じ記号が 2 回出る・片割れだけ・知らない記号は止まる
export function cellCats(pat, d, keys) {
  const rest = [...keys];
  const cats = [];
  for (const [sym, cs] of Object.entries(SYMBOLS)) {
    const parts = sym.split('+');
    const n = parts.map((p) => rest.filter((k) => k === p).length);
    if (n.every((x) => x === 0)) continue;
    if (n.some((x) => x !== 1)) throw new Error(`${pat} ${d}: マスの塗り [${keys}] の ${sym} がそろわない`);
    for (const p of parts) rest.splice(rest.indexOf(p), 1);
    cats.push(...cs);
  }
  if (rest.length) throw new Error(`${pat} ${d}: 想定外のマスの塗り [${rest}]`);
  return cats;
}
const py = findPython(['pdfplumber']);
export function readPattern(pat) {
  const events = {};
  for (const side of ['t', 'b']) {
    const file = a2File(pat, side);
    const sha = createHash('sha256').update(readFileSync(join(CACHE, file))).digest('hex');
    if (sha !== A2_SHA256[file]) throw new Error(`${file}: SHA-256 が読み方を決めたときと違う (${sha.slice(0, 16)}…)。市が差し替えた`);
    const raw = execFileSync(py, [join(HERE, 'extract.py'), join(CACHE, a2File(pat, side)), SIDES[side].join(',')],
      { encoding: 'utf8', maxBuffer: 1 << 26 });
    for (const [d, keys] of Object.entries(JSON.parse(raw))) events[d] = cellCats(pat, d, keys);
  }
  return events;
}

const dates = periodDates(PERIOD);
const dateOf = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };

// ── 2. 地域の表 ──
const areaRows = parseAreaTable(readFileSync(join(CACHE, 'p005710.html'), 'utf8'));
// 表に無く、A2 PDF の「該当地域」欄と月別カレンダーのページにある地域 (sources.mjs の EXTRA_AREAS) を足す。
// 月別のページのそのパターンの見出しの下の地域の並びに名前があることを確かめ、表に載ったら止まる
const monthlyLines = readFileSync(join(CACHE, 'p005911.html'), 'utf8').replace(/<script[\s\S]*?<\/script>/gi, '')
  .replace(/<[^>]+>/g, '\n').split('\n').map((l) => l.trim()).filter(Boolean);
for (const x of EXTRA_AREAS) {
  if (areaRows.some((r) => r.pattern === x.pattern && r.name === x.name)) {
    throw new Error(`EXTRA_AREAS: 「${x.name}」が地域の表のパターン${x.pattern} に載った。sources.mjs から消す`);
  }
  const i = monthlyLines.findIndex((l) => l.replace(/\s+/g, '') === `パターン${x.pattern}`);
  if (i < 0 || !monthlyLines[i + 1]?.split('・').includes(x.name)) {
    throw new Error(`EXTRA_AREAS: 月別のページ ${MONTHLY_URL} のパターン${x.pattern} に「${x.name}」が無い`);
  }
  areaRows.push({ name: x.name, pattern: x.pattern, extraNote: x.note });
}
// 同じ名前の地域が 2 つのパターンに載っている (「の一部」の地域)。境は表に無いので、どちらにも載せて note を付け、
// 名前に曜日を添える (4 で。市の資料で違うのは曜日だけなので)。
// 表の中で書き方が揺れている組 (「日の出」と「日ノ出」、「東鷹栖の各条」と「東鷹栖各条」) も同じ名前とみる
const sameName = (s) => s.replace(/ノ/g, 'の').replace(/の/g, '');
for (const r of areaRows) {
  const twins = areaRows.filter((x) => sameName(x.name) === sameName(r.name) && x.pattern !== r.pattern);
  r.twins = twins.map((x) => x.pattern);
  const others = twins.map((x) => (x.name === r.name ? `パターン${x.pattern}` : `パターン${x.pattern} (表記は「${x.name}」)`));
  const notes = [];
  if (r.extraNote) notes.push(r.extraNote);
  if (others.length) notes.push(`同じ名前の地域が${others.join('・')}にもある。境は市の表に書かれていない (クリーンセンターに確認)`);
  if (notes.length) r.note = notes.join('。');
}
const abr = JSON.parse(readFileSync(join(CACHE, 'abr-town.json'), 'utf8')).towns;
const z2h = (s) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
// 地域名が ABR の町字 (大字・町) とちょうど同じ名前のときだけ読みを付ける。
// 町字 ID は、その名前の下に「N条」で分かれた町字が無いとき (名前が町字の範囲と一致するとき) だけ付ける
function areaOf({ name, note, pattern, twins }) {
  const w = weekdayLabel(pattern, twins);
  const out = { name: w ? `${name}（${w.label}）` : name };
  const hits = abr.filter((t) => z2h(t.oaza) === name);
  if (hits.length) {
    const kana = [...new Set(hits.map((t) => t.kana).filter(Boolean))];
    if (kana.length === 1) out.yomi = kana[0];
    const split = abr.some((t) => z2h(t.oaza).startsWith(name) && /^\d+条/.test(z2h(t.oaza).slice(name.length)));
    if (!split) {
      const ids = [...new Set(hits.map((t) => `${t.lg}-${t.id}`))].sort();
      out.machiaza_id = ids.length === 1 ? ids[0] : ids;
    }
  }
  if (note) out.note = w ? `かっこの中は${w.what}の曜日。${note}` : note;
  return out;
}
// 同じ名前の地域があるときに名前へ添える曜日。燃やせるごみの曜日が違えばそれを、同じならプラスチックの曜日を使う
const DAY = { SU: '日', MO: '月', TU: '火', WE: '水', TH: '木', FR: '金', SA: '土' };
const rulesOf = new Map(); // パターン → rules (3 で入れる)
const weeklyOf = (pat, cat) => {
  const r = rulesOf.get(pat).find((x) => x.category === cat && x.pattern === 'weekly');
  if (!r) throw new Error(`${pat}: ${cat} が毎週の規則でない`);
  return r.days.map((d) => DAY[d]).join('・');
};
function weekdayLabel(pat, twins) {
  if (!twins.length) return null;
  const differs = (cat) => twins.every((t) => weeklyOf(t, cat) !== weeklyOf(pat, cat));
  if (differs('burnable')) return { label: weeklyOf(pat, 'burnable'), what: '燃やせるごみ' };
  if (differs('plastic')) return { label: `プラスチック ${weeklyOf(pat, 'plastic')}`, what: 'プラスチック製容器包装・ペットボトル' };
  throw new Error(`${pat}: 同じ名前の地域を持つ ${twins} と、燃やせるごみでもプラスチックでも曜日が分かれない`);
}
const byYomi = (a, b) => {
  const ka = (a.yomi ?? '￿') + '\u0000' + a.name, kb = (b.yomi ?? '￿') + '\u0000' + b.name;
  return ka < kb ? -1 : ka > kb ? 1 : 0;
};

// ── 3. パターンごとに規則へ ──
const KIND_GROUPS = Object.values(SYMBOLS).filter((c) => c.length > 1);
const parts = [];
for (const pat of PATTERNS) {
  const events = readPattern(pat);
  for (const d of dates) if (!events[d]) throw new Error(`${pat}: ${d} のマスが読めていない`);
  if (Object.keys(events).length !== dates.length) throw new Error(`${pat}: 期間外の日付がある`);

  const { rules } = classifyRules({ dates, events, catOrder: CAT_ORDER });
  // 同じマスの品目は同じ曜日・日付の列を共有させる (YAML anchor になり同日収集が明示される)
  for (const cats of KIND_GROUPS) {
    const rs = rules.filter((r) => cats.includes(r.category));
    for (const r of rs.slice(1)) {
      if (r.pattern !== rs[0].pattern) throw new Error(`${pat}: ${cats} の規則の型が揃わない`);
      if (r.days && r.days.join() === rs[0].days?.join()) r.days = rs[0].days;
      if (r.dates && r.dates.join() === rs[0].dates?.join()) r.dates = rs[0].dates;
    }
  }
  // 規則と実日付の食い違いは、年末年始の区間の休止だけを許す
  const overrides = [];
  for (const d of dates) {
    const predicted = categoriesOn(dateOf(d), rules, []).slice().sort().join(',');
    const actual = [...events[d]].sort().join(',');
    if (predicted === actual) continue;
    if (d >= YEAREND.from && d <= YEAREND.to && actual === '') {
      overrides.push({ date: d, cancelled: true, note: '年末年始の休み (カレンダーのマスが白い)' });
      continue;
    }
    throw new Error(`${pat} ${d}: 規則 [${predicted}] とカレンダー [${actual}] が食い違う`);
  }
  // 自己検証: rules + overrides の再展開がマスの読み取りと全日一致する
  const expanded = expandRange(PERIOD, rules, overrides, []);
  for (const d of dates) {
    const exp = [...events[d]].sort().join(',');
    const got = [...(expanded.get(d) || [])].sort().join(',');
    if (got !== exp) throw new Error(`${pat} 自己照合NG ${d}: got[${got}] exp[${exp}]`);
  }

  rulesOf.set(pat, rules);
  parts.push({ pat, rules, overrides });
}

// ── 4. 地域を付けて書き出す (名前に添える曜日は、ほかのパターンの規則も要るので最後に決める) ──
const docs = [];
const summary = [];
for (const { pat, rules, overrides } of parts) {
  const areas = areaRows.filter((r) => r.pattern === pat).map(areaOf).sort(byYomi);
  if (!areas.length) throw new Error(`${pat}: 地域の表にこのパターンの地域が無い`);
  docs.push(courseDoc({
    city: 'asahikawa',
    course: pat,
    courseNameJa: `パターン${pat}`,
    areas,
    period: PERIOD,
    source: {
      edition_ja: EDITION_JA,
      source_url: A2_URL(pat, 't'),
      extracted_at: EXTRACTED_AT,
      extracted_by: MODEL,
      verified_by: VERIFIED_BY,
    },
    rules,
    overrides,
  }));
  const s = rules.map((r) => `${r.category}:${r.pattern === 'weekly' ? r.days.join('') : `${r.pattern}(${r.dates?.length ?? ''})`}`).join(' ');
  summary.push(`${pat}: areas ${areas.length} / overrides ${overrides.length} (${overrides.map((o) => o.date.slice(5)).join(' ')}) / ${s}`);
}
for (const pat of new Set(areaRows.map((r) => r.pattern))) if (!PATTERNS.includes(pat)) throw new Error(`地域の表に未知のパターン ${pat}`);
console.log(summary.join('\n'));
console.log(`generated ${writeCourses(OUTDIR, PERIOD, docs)} courses / areas ${docs.reduce((n, d) => n + d.metadata.areas.length, 0)}`);

// 分からないこと・決めたことを YAML の冒頭のコメントにも書く
for (const doc of docs) {
  const file = join(OUTDIR, PERIOD, `course-${doc.metadata.course}.yaml`);
  const lines = [
    `# 旭川市 パターン${doc.metadata.course}。tools/pdf-extractor/asahikawa/build.mjs が生成する (手で編集しない)。`,
    `# 地域とパターンの対応は市のページ ${INDEX_URL} の表による。「の一部」の地域の境は表に書かれていない (市はクリーンセンターへの問い合わせを案内している)。`,
    ...EXTRA_AREAS.filter((x) => x.pattern === doc.metadata.course).map((x) =>
      `# 「${x.name}」は表に無く、このパターンの A2 カレンダー PDF の「該当地域」欄と月別カレンダーのページ ${MONTHLY_URL} から足した。`),
    '# 紙パックは「缶・びん・家庭金物・紙パック」の日に出すが、語彙 (紙 = paper) が紙製容器包装・段ボールの日と重なるので規則に入れていない (taxonomy.yaml の groups に記録)。',
  ];
  writeFileSync(file, lines.join('\n') + '\n' + readFileSync(file, 'utf8'));
}
