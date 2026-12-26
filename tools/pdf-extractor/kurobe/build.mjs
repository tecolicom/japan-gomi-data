// 黒部市: 地区別カレンダー PDF 15 本 → course YAML (地区 1 つが 1 コース)。
//
// 規則は PDF の「収集日（基準日）」の欄の文から作り、暦のマスの品目 (実日付) との違いを overrides に書く。
// 暦が正。祝日・お盆・年末年始の休みや振り替えは暦にだけ出ている。
// meta.yaml / taxonomy.yaml は手書き (ここは書かない)。
//
// 使い方: node fetch.mjs --from-research && EXTRACTED_AT=YYYY-MM-DD node build.mjs
import { periodDates, categoriesOn, expandRange } from '../../_lib/schedule.mjs';
import { courseDoc, writeCourses } from '../../_lib/emit.mjs';
import { PERIOD, EDITION_JA, OUTDIR, DISTRICTS, REGION_KINDS, KIND2CATS, CAT_ORDER } from './sources.mjs';
import { readDistrict, parseRuleText } from './read.mjs';

const EXTRACTED_AT = process.env.EXTRACTED_AT;
if (!EXTRACTED_AT) throw new Error('EXTRACTED_AT を環境変数で渡す (Date.now は使わない)');

const VERIFIED_BY =
  'claude-opus-5-5(黒部市「令和８年度 家庭ごみ・資源物の収集カレンダー」地区別 PDF。' +
  'マスの品目名 (テキスト層) で日付ごとの品目を読み、基準日の規則との差を overrides にした。' +
  'rules + overrides の再展開で全365日を自己照合。マスの塗り色 (画像) を品目名と別に読んで全日照合。' +
  '基準日と暦の違いは verify.mjs の一覧と全件照合)';

const dates = periodDates(PERIOD);
const byCat = (a, b) => CAT_ORDER.indexOf(a) - CAT_ORDER.indexOf(b);
const sortCats = (xs) => [...xs].sort(byCat);

// 暦のマス → その日の品目 (正典語彙)
function calendarEvents(d, x) {
  const kinds = REGION_KINDS[d.region];
  const events = Object.fromEntries(dates.map((iso) => [iso, []]));
  for (const [iso, labels] of Object.entries(x.days)) {
    if (!(iso in events)) throw new Error(`${d.name}: 収録期間外の日 ${iso}`);
    for (const k of labels) {
      if (!kinds.includes(k)) throw new Error(`${d.name} ${iso}: ${d.region} 地域に無い区分 ${k}`);
      for (const c of KIND2CATS[k]) {
        if (events[iso].includes(c)) throw new Error(`${d.name} ${iso}: ${c} が 2 回`);
        events[iso].push(c);
      }
    }
  }
  for (const iso of x.rest) {
    if (!(iso in events)) throw new Error(`${d.name}: 収録期間外の「休」${iso}`);
    if (events[iso].length) throw new Error(`${d.name} ${iso}: 「休」のマスに品目がある`);
  }
  for (const iso of dates) events[iso] = sortCats(events[iso]);
  return events;
}

// 基準日の文 → rules。weeklyAsNth の品目は毎週を monthly_nth [1..5] で書く (下の説明)
function baseRules(d, x, weeklyAsNth) {
  const kinds = REGION_KINDS[d.region];
  if (x.rule_text.length !== kinds.length) {
    throw new Error(`${d.name}: 基準日の文が ${x.rule_text.length} 行 (${d.region} は ${kinds.length} 区分)`);
  }
  const rules = [];
  kinds.forEach((k, i) => {
    for (const r of parseRuleText(x.rule_text[i])) {
      for (const c of KIND2CATS[k]) {
        if (r.occurrences) rules.push({ category: c, pattern: 'monthly_nth', days: r.days, occurrences: r.occurrences });
        else if (weeklyAsNth.has(c)) rules.push({ category: c, pattern: 'monthly_nth', days: r.days, occurrences: [1, 2, 3, 4, 5] });
        else rules.push({ category: c, pattern: 'weekly', days: r.days });
      }
    }
  });
  return rules.sort((a, b) => byCat(a.category, b.category));
}

// 規則と暦の違い → overrides。categoriesOn は category の override がある日に monthly 系を捨て、
// weekly + override の品目にする。weekly の品目が欠ける日は (全休でなければ) 表せないので、その品目を返す
function diffOverrides(rules, events, rest) {
  const weekly = new Set(rules.filter((r) => r.pattern === 'weekly').map((r) => r.category));
  const overrides = [];
  const stuck = new Set();
  for (const iso of dates) {
    const predicted = sortCats(categoriesOn(new Date(iso + 'T00:00:00'), rules, []));
    const actual = events[iso];
    // 「休」のマスは、もともと収集の無い曜日でも残す (暦が休みと告げている日と、ただの空きを区別するため)
    if (rest.includes(iso)) {
      overrides.push({ date: iso, cancelled: true, note: '休 (カレンダーに「休」)' });
      continue;
    }
    if (predicted.join() === actual.join()) continue;
    if (!actual.length) {
      overrides.push({ date: iso, cancelled: true, note: '収集なし (カレンダーのマスが空)' });
      continue;
    }
    for (const c of predicted) if (weekly.has(c) && !actual.includes(c)) stuck.add(c);
    const monthly = actual.filter((c) => !weekly.has(c));
    const note = 'カレンダーの日付 (基準日と違う)';
    if (!monthly.length) overrides.push({ date: iso, category: null, note });
    for (const c of monthly) overrides.push({ date: iso, category: c, note });
  }
  return { overrides, stuck };
}

// 月の見出しの注記 (石田など 5 地区の 1 月・2 月「※冬季は資源物収集を停止する場合有。」)。
// 暦には 1 月・2 月にも資源物の日が印刷されているので、日は暦どおり収録し、注記を area の note に書く
const WINTER_NOTE = '※冬季は資源物収集を停止する場合有。';
function areaOf(d, x) {
  const area = { name: `${d.name}地区` };
  const notes = Object.entries(x.month_notes);
  if (!notes.length) return area;
  const months = notes.map(([ym, ts]) => {
    if (ts.length !== 1 || ts[0] !== WINTER_NOTE) throw new Error(`${d.name} ${ym}: 未知の見出しの注記 ${ts}`);
    return `${Number(ym.slice(5))}月`;
  });
  if (months.join() !== '1月,2月') throw new Error(`${d.name}: 冬季の注記が ${months} (1月・2月のはず)`);
  area.note = 'カレンダーの1月・2月に「冬季は資源物収集を停止する場合有。」とある。' +
    '資源物の日はカレンダーに印刷されたとおりに載せた。冬に収集があるかは市民環境課や町内会の案内で確かめてください';
  return area;
}

const docs = [];
for (const d of DISTRICTS) {
  const x = readDistrict(d);
  const events = calendarEvents(d, x);
  let rules = baseRules(d, x, new Set());
  let { overrides, stuck } = diffOverrides(rules, events, x.rest);
  // 東布施の 5/6・5/7 は、もやせる (毎週月・木) が 5/7 (木) から 5/6 (水、振替休日) へ移り、5/7 はビニ・プラだけになる。
  // weekly のままでは 5/7 のもやせるを消せない (cancelled は全休になる)。その品目だけ毎週を
  // monthly_nth [1,2,3,4,5] (毎月 1〜5 回目 = 毎週) で書き、override で日ごとに書き直せるようにする
  if (stuck.size) {
    rules = baseRules(d, x, stuck);
    ({ overrides, stuck } = diffOverrides(rules, events, x.rest));
    if (stuck.size) throw new Error(`${d.name}: overrides で表せない日が残る`);
  }
  // 自己照合: rules + overrides の再展開が暦と全日一致するか
  const expanded = expandRange(PERIOD, rules, overrides, []);
  for (const iso of dates) {
    const got = sortCats(expanded.get(iso) || []).join();
    if (got !== events[iso].join()) throw new Error(`${d.name} 自己照合NG ${iso}: 展開 [${got}] 暦 [${events[iso].join()}]`);
  }
  docs.push(courseDoc({
    city: 'kurobe',
    course: d.id,
    courseNameJa: `${d.name}地区`,
    areas: [areaOf(d, x)],
    period: PERIOD,
    source: {
      edition_ja: EDITION_JA,
      source_url: d.url,
      extracted_at: EXTRACTED_AT,
      extracted_by: 'claude-opus-5-5',
      verified_by: VERIFIED_BY,
    },
    rules,
    overrides,
  }));
  const nCancel = overrides.filter((o) => o.cancelled).length;
  console.log(`${d.id} ${d.name}: rules ${rules.length} / overrides ${overrides.length} (全休 ${nCancel})${x.duplicate_words ? ` / 重なった文字 ${x.duplicate_words}` : ''}`);
}
console.log(`generated ${writeCourses(OUTDIR, PERIOD, docs)} courses`);
