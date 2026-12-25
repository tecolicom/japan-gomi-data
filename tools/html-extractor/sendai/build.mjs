// 仙台市: 収集曜日一覧 (区別 HTML) + 年末年始のお知らせ → course YAML。
// コース = 4 区分の曜日の組み合わせ。meta.yaml / taxonomy.yaml は生成しない (手書きが正典)。
// 使い方: EXTRACTED_AT=YYYY-MM-DD node build.mjs   (先に node fetch.mjs)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expandRange, periodDates } from '../../_lib/schedule.mjs';
import { courseDoc, writeCourses } from '../../_lib/emit.mjs';
import {
  HERE, CACHE, PERIOD, TERM_NOTE, EDITION_JA, INDEX_URL, WARDS, RULE_PAGES, HOLIDAY_LINE, COLUMNS, CAT_ORDER, YEAREND_SPECIAL, PDF_DIFFS,
} from './sources.mjs';
import { parseWardHtml, splitAddress, parseYearend } from './parse.mjs';

const EXTRACTED_AT = process.env.EXTRACTED_AT ?? '';
const OUTDIR = join(HERE, '..', '..', '..', 'municipalities', 'miyagi', 'sendai');
const MODEL = 'claude-opus-5-5';
const FISCAL_YEAR = 2026;
const VERIFIED_BY =
  `${MODEL}(仙台市「収集曜日一覧」の区別 HTML 5 頁を一次ソースにし、同じ内容の区別 PDF「生活ごみ収集曜日一覧」(令和7年7月1日、別の組版) と全 929 行・4 区分で照合し、食い違いは太白区 茂庭1～2丁目のプラスチック資源 1 件 (area の note に記載)。` +
  '年末年始は市のお知らせの品目・曜日ごとの「年末最後・年始最初の収集日」と特記 (1/1 の代わりに 1/29) から作り、祝休日は各品目の出し方ページの「祝休日も収集します。」による。' +
  'expandRange 再展開で全日を自己照合)';

const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const JA = { MO: '月', TU: '火', WE: '水', TH: '木', FR: '金', SA: '土', SU: '日' };

export function hits(key, iso) {
  const [kind, day, occ] = key.split(':');
  const wd = DOW[new Date(iso + 'T00:00:00Z').getUTCDay()];
  if (!day.split(',').includes(wd)) return false;
  if (kind === 'weekly') return true;
  return occ.split(',').map(Number).includes(Math.floor((Number(iso.slice(8)) - 1) / 7) + 1);
}

function toRule(category, key) {
  const [kind, day, occ] = key.split(':');
  if (kind === 'weekly') return { category, pattern: 'weekly', days: day.split(','), note: TERM_NOTE };
  return { category, pattern: 'monthly_nth', days: [day], occurrences: occ.split(',').map(Number), note: TERM_NOTE };
}

const keyJa = (key) => {
  const [kind, day, occ] = key.split(':');
  const d = day.split(',').map((x) => JA[x]).join('・');
  return kind === 'weekly' ? d : `${occ.replace(',', '・')}${d}`;
};
const keySlug = (key) => {
  const [kind, day, occ] = key.split(':');
  return (kind === 'weekly' ? '' : occ.replace(',', '')) + day.split(',').map((x) => x.toLowerCase()).join('');
};

export function loadInputs() {
  const read = (f) => readFileSync(join(CACHE, f), 'utf8');
  return {
    wards: WARDS.map((w) => ({ ward: w.ward, html: read(w.html) })),
    yearend: read('nenmatu.html'),
    rulePages: RULE_PAGES.map((p) => ({ file: p.file, html: read(p.file) })),
  };
}

export function loadRows(wards) {
  return wards.flatMap((w) => parseWardHtml(w.html, w.ward));
}

export function buildCourses({ wards, yearend, rulePages }) {
  for (const p of rulePages) if (!p.html.replace(/<[^>]+>/g, '').includes(HOLIDAY_LINE)) throw new Error(`${p.file} に「${HOLIDAY_LINE}」が無い (祝休日の扱いが変わった?)`);
  const ye = parseYearend(yearend, FISCAL_YEAR);
  if (!ye.text.includes(YEAREND_SPECIAL.text)) throw new Error('年末年始のお知らせの特記 (1/1 → 1/29) の文言が変わった');

  const rows = loadRows(wards);
  for (const d of PDF_DIFFS) {
    const r = rows.find((x) => x.ward === d.ward && x.address === d.address);
    const i = COLUMNS.findIndex((c) => c.cats.includes(d.category));
    if (!r || r.keys[i] !== d.html) throw new Error(`PDF との食い違いの記録 (${d.ward} ${d.address}) が HTML と合わない。記録を見直す`);
  }
  const groups = new Map();
  for (const r of rows) {
    const k = r.keys.join('|');
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  const dates = periodDates(PERIOD);
  const docs = [];
  for (const [k, members] of groups) {
    const keys = k.split('|');
    const rules = [];
    const overrides = [];
    const want = new Map(dates.map((d) => [d, []]));
    COLUMNS.forEach((col, i) => {
      const key = keys[i];
      const first = rules.length;
      for (const cat of col.cats) {
        const r = toRule(cat, key);
        if (rules.length > first) { r.days = rules[first].days; if (r.occurrences) r.occurrences = rules[first].occurrences; }
        rules.push(r);
      }
      const y = ye.rows.find((x) => x.section === col.section && x.key === key);
      if (!y) throw new Error(`年末年始のお知らせに「${col.section} ${key}」の行が無い`);
      if (!hits(key, y.last) || !hits(key, y.first)) throw new Error(`年末年始 ${col.section} ${key}: ${y.last} / ${y.first} が規則の日でない`);
      for (const d of dates) {
        if (!hits(key, d)) continue;
        if (d > y.last && d < y.first) {
          for (const cat of col.cats) overrides.push({ date: d, cancelled: true, category: cat, note: '年末年始の休み (市のお知らせ)' });
        } else {
          want.get(d).push(...col.cats);
        }
      }
      if (col.section === '紙類の収集' && key === YEAREND_SPECIAL.key) {
        if (!overrides.some((o) => o.date === YEAREND_SPECIAL.cancel)) throw new Error('特記の 1/1 が休みになっていない');
        for (const cat of col.cats) overrides.push({ date: YEAREND_SPECIAL.add, category: cat, note: '1月1日 (金) の代わりの収集 (市のお知らせ)' });
        want.get(YEAREND_SPECIAL.add).push(...col.cats);
      }
    });
    // 日ごとの cancelled は、その日の全品目が休みなら日の cancelled 1 件にまとめ、一部なら category: null を使わず品目の日を書き直す
    const byDate = new Map();
    for (const o of overrides) {
      if (!byDate.has(o.date)) byDate.set(o.date, []);
      byDate.get(o.date).push(o);
    }
    const merged = [];
    for (const [date, os] of [...byDate].sort()) {
      const cancelled = os.filter((o) => o.cancelled);
      const added = os.filter((o) => !o.cancelled);
      if (cancelled.length && !want.get(date).length) {
        merged.push({ date, cancelled: true, note: cancelled[0].note });
      } else if (cancelled.length) {
        // 一部の品目だけ休み: 残る品目を override で書く (monthly の規則は override のある日に落ちる)
        throw new Error(`${date}: 一部の品目だけ休みの日がある (表し方を決めていない)`);
      }
      for (const o of added) merged.push({ date, category: o.category, note: o.note });
    }
    const exp = expandRange(PERIOD, rules, merged, []);
    for (const d of dates) {
      const got = [...(exp.get(d) || [])].sort().join();
      const w = [...want.get(d)].sort().join();
      if (got !== w) throw new Error(`${k} 自己照合NG ${d}: got[${got}] want[${w}]`);
    }
    const areas = members.map((r) => {
      const { name, detail } = splitAddress(r.address);
      // 一覧は「北根(上記以外）」のように半角と全角の括弧が混ざるので、note では全角にそろえる
      const diff = PDF_DIFFS.find((x) => x.ward === r.ward && x.address === r.address);
      return { name, note: (detail ? `${r.ward}「${r.address.replace(/\(/g, '（').replace(/\)/g, '）')}」` : r.ward) + (diff ? `。${diff.note}` : '') };
    });
    docs.push(courseDoc({
      city: 'sendai',
      course: keys.map(keySlug).join('-'),
      courseNameJa: `家庭ごみ ${keyJa(keys[0])} / プラ ${keyJa(keys[1])} / 缶・びん ${keyJa(keys[2])} / 紙類 ${keyJa(keys[3])}`,
      areas,
      period: PERIOD,
      source: { edition_ja: EDITION_JA, source_url: INDEX_URL, extracted_at: EXTRACTED_AT, extracted_by: MODEL, verified_by: VERIFIED_BY },
      rules,
      overrides: merged,
    }));
  }
  docs.sort((a, b) => (a.metadata.course < b.metadata.course ? -1 : 1));
  return { docs, rows };
}

export { CAT_ORDER };

if (process.argv[1] === new URL(import.meta.url).pathname) {
  if (!EXTRACTED_AT) throw new Error('EXTRACTED_AT を環境変数で渡す (Date.now は使わない)');
  const { docs, rows } = buildCourses(loadInputs());
  console.log(`rows ${rows.length} / courses ${docs.length} / overrides ${docs.reduce((n, d) => n + (d.overrides?.length ?? 0), 0)}`);
  console.log(`generated ${writeCourses(OUTDIR, PERIOD, docs)} courses`);
}
