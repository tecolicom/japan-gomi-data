// 佐渡市: 地区ごとのごみ収集カレンダー PDF (extract.py) + 案内ページの地区の表 → course YAML。
//
// meta.yaml / taxonomy.yaml は生成しない (手書きが正典)。ここが書くのは course-*.yaml だけ。
// 使い方: EXTRACTED_AT=YYYY-MM-DD node build.mjs   (先に node fetch.mjs)
//
// 規則は PDF の凡例 (「毎週月・金曜日」「毎月第2月曜日」「年5回 …第1土曜日」) から作り、
// カレンダーのマスの実日付と全日で突き合わせる。食い違ってよいのは次だけで、それ以外は throw する。
//   - 年末年始 (12/31〜1/3) の休み          → overrides (cancelled)
//   - 凡例が「指定日」の品目                → マスの実日付を monthly_specific に (月は凡例と一致を確かめる)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expandRange, periodDates, categoriesOn } from '../../_lib/schedule.mjs';
import { courseDoc, writeCourses } from '../../_lib/emit.mjs';
import { findPython } from '../../_lib/python.mjs';
import { HERE, CACHE, PERIOD, EDITION_JA, CAT_ORDER, YEAREND, pdfFile } from './sources.mjs';
import { parseIndex, parseAreas, parseLegend, eventsOf, readPdf } from './parse.mjs';

const EXTRACTED_AT = process.env.EXTRACTED_AT;
if (!EXTRACTED_AT) throw new Error('EXTRACTED_AT を環境変数で渡す (Date.now は使わない)');

const OUTDIR = join(HERE, '..', '..', '..', 'municipalities', 'niigata', 'sado');

const VERIFIED_BY =
  'claude-opus-5-5 (佐渡市「令和8年度ごみ収集カレンダー」の地区別 PDF (テキスト層あり) を読み、' +
  '凡例の規則 (毎週・第n曜日) とカレンダーのマスの実日付を全 365 日で突き合わせた。食い違いは年末年始・2027年1月の金曜・' +
  'クリーンセンター工事の日 (1/23・2/8)・12/30 に限られ、マスのとおり overrides にした。expandRange の再展開はマスの実日付と全日一致。' +
  '独立した照合ソースは無く、自己照合と PDF の目視 (verify.mjs の PDF_SAMPLES) のみ。詳細は meta.yaml)';

// 凡例の欄の残りの文 → 規則の note (下流で表示されるとは限らない)
const REMARKS = [
  [/^地域・団体で登録している所のみ。指定された場所に出してください。それ以外の方は随時クリーンセンターに出してください。$/,
    '地域・団体で登録している所のみ。指定された場所に出す。それ以外の人は随時クリーンセンターに出す'],
  [/^地域・団体で登録している所のみ。(古紙回収)?指定場所に出してください。$|^地域・団体で登録している所のみ。指定された場所に出してください。$/,
    '地域・団体で登録している所のみ。古紙回収指定場所に出す'],
  [/^古紙回収指定場所に出してください。$/, '古紙回収指定場所に出す'],
  [/^古紙回収指定場所に出してください。※松ヶ崎地区は奇数月$/, '古紙回収指定場所に出す'],
  [/^※1日目:町部2日目:村部$/, '指定日は 2 日ずつあり、1 日目が町部、2 日目が村部 (カレンダーの注記)。町部・村部の範囲は資料に無い'],
];
const remarkNote = (remark, where) => {
  if (!remark) return undefined;
  const r = remark.replace(/\s+/g, '').replace(/：/g, ':');
  const hit = REMARKS.find(([re]) => re.test(r));
  if (!hit) throw new Error(`${where}: 凡例の文「${remark}」が未対応`);
  return hit[1];
};

// 地区の一部だけ規則が違う所。凡例の注記に書いてある。その area を別のコースに分ける。
//   畑野地区（長谷～猿八）: 「※松ヶ崎地区は奇数月」(古紙回収) → 松ヶ崎だけ古紙回収を奇数月に限る
const SPLITS = {
  'hatano-2': {
    remark: /※松ヶ崎地区は奇数月$/,
    area: '松ヶ崎',
    id: 'hatano-2-matsugasaki',
    nameJa: '畑野地区（長谷～猿八）のうち松ヶ崎',
    category: 'paper',
    keep: (d) => Number(d.slice(5, 7)) % 2 === 1,
    note: '松ヶ崎地区の古紙回収は奇数月だけ (凡例の注記「※松ヶ崎地区は奇数月」)',
    // PDF の下の「古紙回収指定場所」の欄にも「松ケ崎会館 松ケ崎総合センター（※松ケ崎地区は奇数月）」とある。
    // 奇数月なのはこの 2 か所の回収とも読め、「松ヶ崎地区」が area「松ヶ崎」だけか、2 か所に出すほかの集落を含むかは資料に無い。
    // 決めずに、分けた area の note と meta.yaml の notices (残りの area の分) に書く (公開ページに出る)。
    // (欄は段組みで、語の並びは行ごとにほかの列と混じるので、3 つの語がそろうことだけを確かめる)
    foot: ['松ケ崎会館', '松ケ崎総合センター', '（※松ケ崎地区は奇数月）'],
    subCaveat: '「※松ヶ崎地区は奇数月」(凡例) の松ヶ崎地区をこの area とした。PDF の古紙回収指定場所の欄では奇数月は松ケ崎会館・松ケ崎総合センターの回収に付いていて、松ヶ崎地区がほかの集落を含むかは資料に無い',
  },
};

const abr = JSON.parse(readFileSync(join(CACHE, 'abr-town.json'), 'utf8')).towns;
// ABR 町字との対応。地区の範囲は集落・町内の通称で書かれていて、町字と一致しないものが多い。推測で読みを付けない。
//   - 旧町の名を冠した町字 (羽茂地区の「本郷」→「羽茂本郷」、両津地区の「大川」→「両津大川」) があれば、それを集める
//     (ABR の佐渡市には冠の無い同名の行 (「大崎」0311000、「夷新」0298000 など、郵便番号の無い行) が別にもあるが、
//      冠つきの行 (「羽茂大崎」0235000 〒952-0502、「両津夷新」0287000 〒952-0012) を採る。同じ地区の中で揃えるため)
//   - 無ければ、名前が一致する町字を集める (「ヶ」と「ケ」は同じ字として比べる。ABR は「松ケ崎」、案内ページは「松ヶ崎」)
//   - 町字が 1 つ (大字と、その小字に当たる同名・同読みの行 (町字 ID の下 3 桁が 000 以外) は 1 つと数える) なら
//     大字の yomi と machiaza_id を付ける。それ以外は何も付けない
const normKe = (s) => s.replace(/ヶ/g, 'ケ');
function withAbr(a, town) {
  let hits = abr.filter((t) => normKe(t.oaza) === normKe(town + a.name));
  if (!hits.length) hits = abr.filter((t) => normKe(t.oaza) === normKe(a.name));
  const out = { name: a.name };
  const oaza = hits.filter((t) => t.id.endsWith('000'));
  if (oaza.length === 1 && hits.every((t) => t.id.slice(0, 4) === oaza[0].id.slice(0, 4) && t.kana === oaza[0].kana)) {
    out.yomi = oaza[0].kana;
    out.machiaza_id = `${oaza[0].lg}-${oaza[0].id}`;
  }
  if (a.note) out.note = a.note;
  return out;
}
const sortKey = (a) => (a.yomi ? '0' + a.yomi : '1' + a.name);
const byKey = (a, b) => (sortKey(a) < sortKey(b) ? -1 : sortKey(a) > sortKey(b) ? 1 : 0);

const dowOf = (d) => new Date(d + 'T00:00:00').getDay();
const DOWS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const nthOf = (d) => Math.floor((Number(d.slice(8, 10)) - 1) / 7) + 1;
const monthOf = (d) => Number(d.slice(5, 7));

const py = findPython(['pdfplumber']);
const dates = periodDates(PERIOD);

// 凡例の規則とカレンダーのマスが食い違ってよい日。カレンダーのマスを正とし、ここに無い日の食い違いは throw する
// (読み取りの誤りを override に化けさせないため)。
const JAN_FRIDAYS = ['2027-01-08', '2027-01-15', '2027-01-22', '2027-01-29'];
function diffNote(d) {
  if (YEAREND.includes(d)) return '年末年始 (12/31〜1/3) はごみ収集を休む';
  if (d === '2027-01-23' || d === '2027-02-08') {
    return '1/23・2/8 は佐渡クリーンセンターの工事でごみの直接搬入を止める日。この日の収集はカレンダーのマスのとおり (凡例の規則と違う)';
  }
  if (JAN_FRIDAYS.includes(d)) return '2027年1月は 1 日 (金) が休みのため、金曜の品目の回が凡例 (第n金曜日) とずれる。カレンダーのマスのとおり';
  if (d === '2026-12-30') return '年末年始の休み (12/31〜) の前日。カレンダーのマスのとおり (凡例の規則と違う)';
  return null;
}

// 凡例の規則 (rules) とマスの実日付 (events) の食い違いを overrides にする。
//   マスが空 → cancelled / 規則の毎週の品目がすべてマスにある → 残りの品目を足す (その日の毎月の規則は置き換わる)
//   毎週の品目がマスに無く、ほかの品目はある → override では書けない (categoriesOn は毎週の品目を消せない) ので、
//     その品目の規則を実日付の列挙 (monthly_specific) に替えてやり直す
function reconcile(rules, events, where) {
  for (;;) {
    const overrides = [];
    let redo = false;
    for (const d of dates) {
      const date = new Date(d + 'T00:00:00');
      const predicted = categoriesOn(date, rules, []);
      const actual = events[d];
      if (predicted.slice().sort().join() === actual.slice().sort().join()) continue;
      const note = diffNote(d);
      if (!note) throw new Error(`${where} ${d}: 凡例の規則 [${predicted}] とカレンダー [${actual}] が食い違う`);
      if (actual.length === 0) {
        overrides.push({ date: d, cancelled: true, note });
        continue;
      }
      const weekly = rules.filter((r) => r.pattern === 'weekly' && categoriesOn(date, [r], []).length).map((r) => r.category);
      const lost = weekly.filter((c) => !actual.includes(c));
      if (lost.length) {
        for (const r of rules.filter((x) => lost.includes(x.category))) {
          const days = r.days.map((x) => '日月火水木金土'[DOWS.indexOf(x)]).join('・');
          r.pattern = 'monthly_specific';
          r.dates = dates.filter((x) => events[x].includes(r.category));
          r.note = [r.note, `凡例は毎週 (${days})。${d} はほかの品目を収集するがこの品目はカレンダーに無く、毎週の規則に休みを書けないので日付で列挙した`].filter(Boolean).join('。');
          delete r.days;
        }
        redo = true;
        break;
      }
      const extra = CAT_ORDER.filter((c) => actual.includes(c) && !weekly.includes(c));
      // 足す品目が無いとき (毎月の品目だけがその日に無い) は category: null の override でその日の毎月の規則を外す
      if (!extra.length) overrides.push({ date: d, category: null, note });
      for (const c of extra) overrides.push({ date: d, category: c, note });
    }
    if (!redo) return overrides;
  }
}

// 自己検証: rules + overrides の再展開が実日付と全日一致するか
function check(rs, ovs, ev, w) {
  const expanded = expandRange(PERIOD, rs, ovs, []);
  for (const d of dates) {
    const exp = [...ev[d]].sort().join(',');
    const got = [...(expanded.get(d) || [])].sort().join(',');
    if (got !== exp) throw new Error(`${w} 自己照合NG ${d}: got[${got}] exp[${exp}]`);
  }
}

const index = parseIndex(readFileSync(join(CACHE, 'index.html'), 'utf8'));
const docs = [];
const pdfHeads = [];
for (const dist of index) {
  const where = dist.name;
  const t = readPdf(py, join(CACHE, pdfFile(dist.pdfId)));
  const legend = parseLegend(t.legend, where);
  const { events, notes } = eventsOf(t, dates, where);
  pdfHeads.push(`${dist.id}: ${t.head.slice(0, 6).join(' / ')}`);

  // 規則: 凡例から。年 5 回の品目は凡例の月 × 第 n 曜日を monthly_specific の実日付に、
  // 指定日の品目はマスの実日付を monthly_specific に (凡例の月と一致を確かめる)
  const rules = [];
  for (const cat of CAT_ORDER) {
    const s = legend[cat];
    const w = `${where} ${cat}`;
    const note = remarkNote(s.remark, w);
    let r;
    if (s.kind === 'weekly') {
      r = { category: cat, pattern: 'weekly', days: s.days };
    } else if (s.kind === 'nth' && !s.months) {
      r = { category: cat, pattern: 'monthly_nth', days: s.days, occurrences: s.occurrences };
    } else if (s.kind === 'nth') {
      const ds = dates.filter((d) => s.months.includes(monthOf(d)) && DOWS[dowOf(d)] === s.days[0] && s.occurrences.includes(nthOf(d)));
      if (ds.length !== 5) throw new Error(`${w}: 年 5 回のはずが ${ds.length} 日`);
      r = { category: cat, pattern: 'monthly_specific', dates: ds };
    } else {
      const ds = dates.filter((d) => events[d].includes(cat));
      const ms = [...new Set(ds.map(monthOf))];
      if (ms.slice().sort((a, b) => a - b).join() !== s.months.slice().sort((a, b) => a - b).join()) {
        throw new Error(`${w}: 指定日の月が凡例 [${s.months}] とマス [${ms}] で違う`);
      }
      r = { category: cat, pattern: 'monthly_specific', dates: ds };
    }
    if (note) r.note = note;
    else if (s.kind === 'designated') {
      r.note = '凡例は「指定日」。カレンダーでは指定の月に 2 日 (土・日) ずつ印がある。2 日のどちらに出すか、地区の中で分かれるのかは資料に無い';
    }
    rules.push(r);
  }
  // 同じ日の品目は同じ日付列を共有させる (YAML anchor になり同日収集が明示される)
  const specific = rules.filter((r) => r.pattern === 'monthly_specific');
  for (let i = 1; i < specific.length; i++) {
    const same = specific.slice(0, i).find((o) => o.dates.join() === specific[i].dates.join());
    if (same) specific[i].dates = same.dates;
  }

  const noCollection = t.head.some((h) => /工事のため、ごみの直接搬入を全面停止しますので、ごみの収集は行いません。$/.test(h));
  const collected = t.head.some((h) => /工事のため、ごみの直接搬入を全面停止します。ただし、当該日記載のごみは収集します。$/.test(h));
  if (noCollection === collected) throw new Error(`${where}: 1/23・2/8 の注意書きが想定と違う`);
  if (noCollection && (events['2027-01-23'].length || events['2027-02-08'].length)) {
    throw new Error(`${where}: 「ごみの収集は行いません」なのに 1/23・2/8 に品目がある`);
  }
  const overrides = reconcile(rules, events, where);
  check(rules, overrides, events, where);

  const source = {
    edition_ja: EDITION_JA,
    source_url: dist.url,
    extracted_at: EXTRACTED_AT,
    extracted_by: 'claude-opus-5-5',
    verified_by: VERIFIED_BY,
  };
  let areas = dist.areasText === '全域'
    ? [{ name: dist.name, note: '全域' }]
    : parseAreas(dist.areasText, where);

  // 資料で分からないことを、公開ページに出る文に書く (規則の note は表示されないため)。地区の全部の area に
  // 当てはまる文は、area ごとに繰り返さず meta.yaml の notices に 1 回だけ書く。ここでは、notices の文が
  // 当てはまる地区が変わっていないことを確かめる
  const caveats = [];
  if (/登録している所のみ/.test(legend.paper.remark || '')) {
    // 相川・佐和田・新穂の PDF には下の欄に「古紙回収指定場所」の一覧がある。両津の PDF には無い
    const foot = (t.foot || []).join('');
    const want = foot.includes('古紙回収指定場所') ? /^(aikawa|sawata|niibo)-/ : /^ryotsu-/;
    if (!want.test(dist.id)) throw new Error(`${where}: 古紙回収の登録と指定場所の一覧が notices の文と違う`);
  } else if (/^(aikawa|sawata|niibo|ryotsu)-/.test(dist.id)) throw new Error(`${where}: 古紙回収の登録の注記が無い (notices の文と違う)`);
  if (legend.oversized.kind === 'designated') {
    if (legend.oversized.remark) caveats.push('粗大ごみ・発火性危険ごみの指定日は 1 日目が町部、2 日目が村部 (町部・村部の範囲は資料に無いので両日とも載せた)');
    else if (!/^(hamochi-|akadomari$)/.test(dist.id)) throw new Error(`${where}: 粗大ごみの指定日が notices の文と違う`);
  }
  areas = areas.map((a) => (caveats.length ? { ...a, note: [a.note, ...caveats].filter(Boolean).join('。') } : a));

  const split = SPLITS[dist.id];
  if (split) {
    if (!split.remark.test(legend[split.category].remark || '')) throw new Error(`${where}: 凡例の注記が想定と違う`);
    if (!split.foot.every((w) => (t.foot || []).includes(w))) throw new Error(`${where}: 古紙回収指定場所の欄の注記が想定と違う`);
    const withNote = (a, n) => ({ ...a, note: [a.note, n].filter(Boolean).join('。') });
    const sub = areas.filter((a) => a.name === split.area).map((a) => withNote(a, split.subCaveat));
    if (sub.length !== 1) throw new Error(`${where}: 地区の範囲に「${split.area}」が無い`);
    areas = areas.filter((a) => a.name !== split.area);
    const subRules = rules.map((r) => {
      if (r.category !== split.category) return r;
      if (r.pattern !== 'monthly_nth') throw new Error(`${where}: ${split.category} が monthly_nth でない`);
      const ds = dates.filter((d) => categoriesOn(new Date(d + 'T00:00:00'), [r], []).length && split.keep(d));
      return { category: r.category, pattern: 'monthly_specific', dates: ds, note: [r.note, split.note].filter(Boolean).join('。') };
    });
    const subEvents = Object.fromEntries(dates.map((d) => [d, events[d].filter((c) => c !== split.category || split.keep(d))]));
    const subOverrides = reconcile(subRules, subEvents, `${where} (${split.area})`);
    check(subRules, subOverrides, subEvents, `${where} (${split.area})`);
    docs.push(courseDoc({
      city: 'sado', course: split.id, courseNameJa: split.nameJa,
      areas: sub.map((a) => withAbr(a, dist.town)), period: PERIOD, source, rules: subRules, overrides: subOverrides,
    }));
  }

  docs.push(courseDoc({
    city: 'sado', course: dist.id, courseNameJa: dist.name,
    areas: areas.map((a) => withAbr(a, dist.town)).sort(byKey), period: PERIOD, source, rules, overrides,
  }));
  const summary = rules.map((r) => `${r.category}:${r.pattern === 'weekly' ? r.days.join('') : r.pattern === 'monthly_nth' ? r.days + r.occurrences.join('') : r.dates.length}`).join(' ');
  console.log(`${dist.id}: areas ${areas.length} / overrides ${overrides.length} / ${summary}${notes.length ? ' / 注記 ' + notes.join(' ') : ''}`);
}
for (const s of pdfHeads) console.log('PDF 表題:', s);
console.log(`generated ${writeCourses(OUTDIR, PERIOD, docs)} courses`);
