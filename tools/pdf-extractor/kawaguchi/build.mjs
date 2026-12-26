// 川口市: 版 (暦年) ごとに course YAML を生成する。
//   2026年版: parse.py が PDF のテキスト層から出した cache/{rules,areas,grid}.json
//   2027年版: 画面の画像から読んだ 2027.yaml (理由は README)
// 規則は各地区 PDF ヘッダの明示ルール (市が印字)。年始の休みはカレンダー本体、年末の休みは市の告知より。
// 生成後、rules+overrides を categoriesOn でその暦年へ再展開し、カレンダー本体から読んだ実日付と全日照合する。
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as yamlParse } from 'yaml';
import { courseDoc, writeCourses } from '../../_lib/emit.mjs';
import { cancelledOverrides, categoriesOn, isUnknown, periodDates } from '../../_lib/schedule.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, '..', '..', '..', 'municipalities', 'saitama', 'kawaguchi');
const FILES = 'https://www.city.kawaguchi.lg.jp/material/files/group/94';
const DISTRICTS = Array.from({ length: 18 }, (_, i) => i + 1);

const yomiMap = yamlParse(readFileSync(join(HERE, 'yomi.yaml'), 'utf8'));

// 種別の並び (taxonomy 宣言順)
const ORDER = ['burnable', 'hazardous', 'plastic', 'glass_bottle', 'beverage_can', 'metal', 'paper', 'pet_bottle', 'cloth'];
// 半角カナ→全角(番号一覧表に ｺﾝﾌｫｰﾙ 混在。course_name_ja の表記を統一)
const HANKATA = { 'ｦ':'ヲ','ｧ':'ァ','ｨ':'ィ','ｩ':'ゥ','ｪ':'ェ','ｫ':'ォ','ｬ':'ャ','ｭ':'ュ','ｮ':'ョ','ｯ':'ッ','ｰ':'ー','ｱ':'ア','ｲ':'イ','ｳ':'ウ','ｴ':'エ','ｵ':'オ','ｶ':'カ','ｷ':'キ','ｸ':'ク','ｹ':'ケ','ｺ':'コ','ｻ':'サ','ｼ':'シ','ｽ':'ス','ｾ':'セ','ｿ':'ソ','ﾀ':'タ','ﾁ':'チ','ﾂ':'ツ','ﾃ':'テ','ﾄ':'ト','ﾅ':'ナ','ﾆ':'ニ','ﾇ':'ヌ','ﾈ':'ネ','ﾉ':'ノ','ﾊ':'ハ','ﾋ':'ヒ','ﾌ':'フ','ﾍ':'ヘ','ﾎ':'ホ','ﾏ':'マ','ﾐ':'ミ','ﾑ':'ム','ﾒ':'メ','ﾓ':'モ','ﾔ':'ヤ','ﾕ':'ユ','ﾖ':'ヨ','ﾗ':'ラ','ﾘ':'リ','ﾙ':'ル','ﾚ':'レ','ﾛ':'ロ','ﾜ':'ワ','ﾝ':'ン' };
const zenkaku = (s) => s.replace(/[｡-ﾟ]/g, (c) => HANKATA[c] || c);
const z2h = (s) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));

// area 表記名 → 郵便カナ引き用のベース町名 (丁目レンジ・番地・（…）注記・末尾数字を除去)
function baseTown(name) {
  let n = z2h(zenkaku(name)).replace(/[（(]/g, '（').replace(/[）)]/g, '）');
  n = n.replace(/（[^）]*）/g, '');            // 注記 (…を除く / …町会) を除去
  n = n.replace(/[0-9][0-9〜～・,]*番地.*$/, '');
  n = n.replace(/[0-9][0-9〜～・,]*丁目$/, '');
  n = n.replace(/[0-9]+$/, '');
  return n;
}
// area {name, yomi}[] を作る (yomi はベース町名で引く。無ければ throw = 推測しない)
function toAreas(townList) {
  return townList
    .map((raw) => {
      const name = zenkaku(raw).replace(/\(/g, '（').replace(/\)/g, '）');
      const base = baseTown(raw);
      const yomi = yomiMap[base];
      if (!yomi) throw new Error(`yomi 不明: "${name}" (base="${base}") — yomi.yaml に追加のこと`);
      return { name, yomi };
    })
    .sort((a, b) => a.yomi.localeCompare(b.yomi, 'ja'));
}

// 2026年末の休み。カレンダー本体の 12/29〜12/31 は「※注意」とだけ印字され、PDF 脚注に「年末年始の収集日は反映されていません。
// 『年末・年始ごみ収集のお知らせ』をご覧ください」とあるので、収集日が載っていないことを休みの根拠にしない。
// 告知「令和8年度年末・年始ごみ収集のお知らせ」(2026-11-02 更新、2026-12-26 に確認) から書き写した:
//   一般ごみ・有害ごみ   月・木の地区は 12/28 まで、火・金の地区は 12/29 まで
//   プラスチック製容器包装 12/23 まで
//   びん・飲料かん / ペットボトル・繊維類 / 金属類・紙類  12/29〜1/3 は収集なし
// https://www.city.kawaguchi.lg.jp/soshiki/01100/040/1/25554.html
function checkYearend2026(d, rules, overrides) {
  const last = {};
  for (const key of periodDates('2026-01--2026-12')) {
    for (const c of categoriesOn(new Date(key + 'T00:00:00'), rules, overrides)) last[c] = key;
  }
  const burnable = rules.find((r) => r.category === 'burnable').days.join();
  const want = { 'MO,TH': '2026-12-28', 'TU,FR': '2026-12-29' }[burnable];
  if (!want) throw new Error(`d${d}: 告知に無い一般ごみの曜日 ${burnable}`);
  for (const [c, key] of Object.entries(last)) {
    const ok = c === 'burnable' || c === 'hazardous' ? key === want
      : c === 'plastic' ? key === '2026-12-23' : key < '2026-12-29';
    if (!ok) throw new Error(`d${d}: ${c} の年内最後の収集日 ${key} が告知と違う`);
  }
}

function buildRules(spec) {
  const byCat = {};
  for (const [cat, days] of Object.entries(spec.weekly)) byCat[cat] = { category: cat, pattern: 'weekly', days };
  for (const m of spec.monthly) byCat[m.category] = { category: m.category, pattern: 'monthly_nth', days: [m.day], occurrences: m.occ };
  return ORDER.filter((c) => byCat[c]).map((c) => byCat[c]);
}

// 2026年版。parse.py の cache を読む。語彙移行 (paper_cloth→cloth, 2026-07-22) 前に生成された cache は読み替える
function load2026() {
  const read = (name) => JSON.parse(readFileSync(join(HERE, 'cache', name), 'utf8').replaceAll('"paper_cloth"', '"cloth"'));
  const [rules, areas, grid] = ['rules.json', 'areas.json', 'grid.json'].map(read);
  return (d) => ({ rules: buildRules(rules[d]), areas: areas[d], grid: (key) => grid[d][key] ?? [] });
}

// 2027年版。2027.yaml の header を rules に、grid を照合に使う
const PAIRS = {
  general: ['burnable', 'hazardous'], plastic: ['plastic'], bincan: ['glass_bottle', 'beverage_can'],
  metalpaper: ['metal', 'paper'], petcloth: ['pet_bottle', 'cloth'],
};
const MARKS = { G: 'general', P: 'plastic', B: 'bincan', M: 'metalpaper', T: 'petcloth' };
function load2027() {
  const { header, grid } = yamlParse(readFileSync(join(HERE, '2027.yaml'), 'utf8'));
  return (d) => {
    const h = header[d];
    const spec = { weekly: {}, monthly: [] };
    for (const k of ['general', 'plastic']) for (const c of PAIRS[k]) spec.weekly[c] = [...h[k]];
    for (const k of ['bincan', 'metalpaper', 'petcloth']) {
      for (const c of PAIRS[k]) spec.monthly.push({ category: c, day: h[k].day, occ: [...h[k].occ] });
    }
    const cell = (key) => {
      const [, m, day] = key.split('-').map(Number);
      const c = grid[d][m].split(' ')[day - 1];
      if (!/^(\.|x|[GPBMT]+)$/.test(c ?? '')) throw new Error(`2027.yaml 地区${d} ${key}: 読めないマス "${c}"`);
      return c;
    };
    // 字だけのマス (x) は EDITIONS の textOnly にある日だけ。増えていたら読み違いか、新しい注意書き
    for (const key of periodDates('2027-01--2027-12')) {
      if (cell(key) === 'x' && !TEXT_ONLY_2027.includes(key) && !(d === 9 && key === METAL_WITHOUT_COLOR)) {
        throw new Error(`2027.yaml 地区${d} ${key}: 字だけのマスの扱いが決まっていない`);
      }
    }
    return { rules: buildRules(spec), areas: h.areas, grid: (key) => [...cell(key)].flatMap((k) => PAIRS[MARKS[k]] ?? []) };
  };
}
const TEXT_ONLY_2027 = ['2027-01-01', '2027-01-02', '2027-01-03', '2027-12-29', '2027-12-30', '2027-12-31'];
// 地区9 の 12/14 (第2火曜) だけ、金属類・紙類の地色が無いマスに「金属 紙」の字がある。規則 (第1・3火曜) には無い日
const METAL_WITHOUT_COLOR = '2027-12-14';

// 収録している版。**次の版は、今の版を消さずにここへ足す** (docs/playbook.md §7)。切れた版は期間ディレクトリごと外す。
// extracted_at は版ごとに固定する (実行日を入れると再生成のたびに差分が出る)。
const EDITIONS = [
  {
    period: '2026-01--2026-12',
    load: load2026,
    pdf: (d) => `${FILES}/2026---${d}.pdf`,
    extracted: { extracted_at: '2026-07-20', extracted_by: 'claude-opus-4-8' },
    verifiedBy: 'Claude(地区別カレンダーPDFヘッダの明示ルールを抽出し、同PDFのカレンダー本体実日付とcategoriesOn再展開で2026暦年を全日照合、相違ゼロ。1/1・1/2 の休みは本体空欄、12月末の休みは市の告知「令和8年度年末・年始ごみ収集のお知らせ」(2026-11-02 更新) による)',
    closed: [
      [['2026-01-01', '2026-01-02'], '年末年始休止(カレンダー本体で収集なし)'],
      [['2026-12-30', '2026-12-31'], '年末年始の休み'],
    ],
    check: checkYearend2026,
    skipGrid: ['2026-12-29'], // カレンダー本体に載っていないが、火・金の地区に収集がある日。告知のほうと比べる
  },
  {
    period: '2027-01--2027-12',
    load: load2027,
    pdf: (d) => `${FILES}/27karenda${d}.pdf`,
    extracted: { extracted_at: '2026-12-26', extracted_by: 'Claude' },
    verifiedBy: 'Claude(地区別カレンダーPDFを画面に表示した画像から、上部に印字された曜日の規則を目で、カレンダー本体を色で別々に読み、2027暦年を全日照合して相違ゼロ。PDFのテキスト層は未使用。年始の休みは本体の「収集なし」による。年末 12/29〜12/31 は市の告知待ちで不明)',
    closed: [[['2027-01-01', '2027-01-02', '2027-01-03'], '年末年始の休み']],
    unknown: (d) => [
      ...(d === 9 ? [{
        from: METAL_WITHOUT_COLOR, to: METAL_WITHOUT_COLOR,
        reason: 'カレンダーのこの日のマスに「金属 紙」の字があるが、収集日の地色が付いていない。上部の規則は第1・3火曜日で、この日 (第2火曜日) は当たらない',
        source_url: `${FILES}/27karenda9.pdf`,
      }] : []),
      {
        from: '2027-12-29', to: '2027-12-31',
        reason: 'カレンダーは「※注意」とだけ書き、「年末の収集日は反映されていませんので、『年末・年始ごみ収集のお知らせ』をご覧ください」と注記している。令和9年度のお知らせはまだ出ていない',
        source_url: `${FILES}/27karenda${d}.pdf`,
      },
    ],
    skipGrid: [],
  },
];

for (const ed of EDITIONS) {
  const read = ed.load();
  const docs = [];
  let totalDiff = 0;
  for (const d of DISTRICTS) {
    const { rules, areas: townList, grid } = read(d);
    // 年末年始: その地区の rules で収集が発生する日だけ cancelled
    const overrides = ed.closed.flatMap(([keys, note]) => cancelledOverrides(rules, keys, note));
    ed.check?.(d, rules, overrides);
    const unknownPeriods = ed.unknown?.(d) ?? [];
    const areas = toAreas(townList); // yomi は日本郵便 郵便カナ由来 (yomi.yaml)
    docs.push(courseDoc({
      city: 'kawaguchi',
      course: String(d),
      courseNameJa: areas.map((a) => a.name).join('、'),
      areas,
      period: ed.period,
      source: { pdf_url: ed.pdf(d), ...ed.extracted, verified_by: ed.verifiedBy },
      rules,
      overrides,
      unknownPeriods,
    }));

    // 照合: rules+overrides の展開とカレンダー本体。不明な日は、本体にも収集の印が無いことだけを見る
    let diff = 0;
    for (const key of periodDates(ed.period)) {
      if (ed.skipGrid.includes(key)) continue;
      const got = new Set(isUnknown(key, unknownPeriods) ? [] : categoriesOn(new Date(key + 'T00:00:00'), rules, overrides));
      const exp = new Set(grid(key));
      diff += got.symmetricDifference(exp).size;
    }
    totalDiff += diff;
    if (diff) console.log(`  ⚠ ${ed.period} d${d}: ${diff} diffs vs grid`);
  }
  if (totalDiff) throw new Error(`${ed.period}: カレンダー本体と ${totalDiff} 件ちがう`);
  console.log(`${ed.period}: wrote ${writeCourses(OUT, ed.period, docs)} courses; カレンダー本体との差 0`);
}
