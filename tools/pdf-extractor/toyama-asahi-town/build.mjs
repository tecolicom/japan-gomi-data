// 朝日町 (富山県): 地区別カレンダー PDF 14 本 → course YAML (15 コース)。
//
// 規則は上の枠の「収集日」の文から作り、暦のマスの品目 (実日付) との違いを overrides に書く。暦が正。
// 祝日の休み・振り替え (枠の注記「２回目が祝日の場合は３回目」、マスの注記「19日(水)は ビニ・プラの収集です」など)、
// 冬の資源物 (「12月から３月までは N回目の金曜日のみ」)、年末年始は暦にだけ出ている。
// meta.yaml / taxonomy.yaml は手書き (ここは書かない)。
//
// build に内蔵する検査 (read.mjs の 1〜5 に加えて):
//   6. 金属・粗大は毎月 1 回、枠の曜日の 2 回目か 3 回目。3 回目の月は 2 回目のマスに金属・粗大が無い
//   7. 資源物の日は枠の曜日 (金) の枠の回 (冬は注記の回) だけ
//   8. 規則 + overrides の再展開が、PDF から読んだ日程と全日一致
//
// 使い方: EXTRACTED_AT=YYYY-MM-DD node build.mjs
//   (PDF は municipalities/toyama/toyama-asahi-town/research/ に置いてある。取り直すときは fetch.mjs)
import { execFileSync } from 'node:child_process';
import { categoriesOn, expandRange } from '../../_lib/schedule.mjs';
import { courseDoc, writeCourses } from '../../_lib/emit.mjs';
import { parseAbrCsv } from '../../_lib/abr.mjs';
import { readAll, dates, nthOf, fail } from './read.mjs';
import { OUTDIR, PERIOD, EDITION_JA, LABELS, CAT_ORDER, RESOURCE_CATS, ABR_ZIP, LG_CODE } from './sources.mjs';

const EXTRACTED_AT = process.env.EXTRACTED_AT;
if (!EXTRACTED_AT) throw new Error('EXTRACTED_AT を環境変数で渡す (Date.now は使わない)');
const MODEL = 'claude-opus-5-5';
const VERIFIED_BY =
  `${MODEL}(朝日町「令和８年度 家庭ごみ・資源物 収集カレンダー」地区別 PDF。` +
  'マスの品目名 (テキスト層) で日付ごとの品目を読み、上の枠の収集日の文から作った規則との差を overrides にした。' +
  'rules + overrides の再展開で全365日を自己照合。マスの塗り色 (図形) を品目名と別に読んで全日照合 (verify.mjs)。詳細は meta.yaml)';

const byCat = (a, b) => CAT_ORDER.indexOf(a) - CAT_ORDER.indexOf(b);
const sortCats = (xs) => [...xs].sort(byCat);
const dowIdx = (iso) => new Date(iso + 'T00:00:00Z').getUTCDay();
const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const isWinter = (iso) => ['12', '01', '02', '03'].includes(iso.slice(5, 7));

// 枠の規則 → rules。weeklyAsNth の品目は毎週を monthly_nth [1..5] で書く (黒部と同じ。下の説明)
function baseRules(h, withResource, weeklyAsNth) {
  const rules = [];
  const add = (cats, r) => {
    for (const c of cats) {
      if (r.pattern === 'weekly' && weeklyAsNth.has(c)) rules.push({ category: c, pattern: 'monthly_nth', days: r.days, occurrences: [1, 2, 3, 4, 5] });
      else rules.push({ category: c, ...r });
    }
  };
  add(LABELS['燃やせるごみ'], h.burnable);
  add(LABELS['ビニ・プラ'], h.plastic);
  add(LABELS['金属・粗大'], h.metal);
  if (withResource) add(RESOURCE_CATS, h.resource);
  return rules.sort((a, b) => byCat(a.category, b.category));
}

// 規則と暦の違い → overrides。categoriesOn は override のある日に monthly 系を捨て、weekly + override の品目にする。
// weekly の品目が欠ける日は (全休でなければ) 表せないので、その品目を返す
function diffOverrides(rules, events, why) {
  const weekly = new Set(rules.filter((r) => r.pattern === 'weekly').map((r) => r.category));
  const overrides = [];
  const stuck = new Set();
  for (const iso of dates) {
    const predicted = sortCats(categoriesOn(new Date(iso + 'T00:00:00'), rules, []));
    const actual = events[iso];
    if (predicted.join() === actual.join()) continue;
    const note = why(iso, predicted, actual);
    if (!actual.length) { overrides.push({ date: iso, cancelled: true, note }); continue; }
    for (const c of predicted) if (weekly.has(c) && !actual.includes(c)) stuck.add(c);
    const monthly = actual.filter((c) => !weekly.has(c));
    if (!monthly.length) overrides.push({ date: iso, category: null, note });
    for (const c of monthly) overrides.push({ date: iso, category: c, note });
  }
  return { overrides, stuck };
}

// ── 読み (ABR) ──
const abr = parseAbrCsv(execFileSync('unzip', ['-p', ABR_ZIP], { encoding: 'utf8', maxBuffer: 1 << 30 }), LG_CODE);
if (!abr.length) fail('ABR に朝日町の町字が無い');
const yomiOf = (name) => {
  const hit = [...new Set(abr.filter((t) => t.oaza === name && t.kana).map((t) => t.kana))];
  return hit.length === 1 ? hit[0] : undefined;
};
const NOTE_AREA = 'カレンダーの地区名のまま。どの大字・町内会がこの地区に入るかはカレンダーに書かれていない';
const NOTE_ASAHIGAOKA = 'カレンダー「五箇庄（桜町・旭ヶ丘）」の資源物の欄は「資源物（旭ヶ丘）」。資源物の日は旭ヶ丘の分として載せた';
const NOTE_SAKURAMACHI = 'カレンダー「五箇庄（桜町・旭ヶ丘）」の資源物の欄は「資源物（旭ヶ丘）」で、桜町の町内会回収場所での資源物の日は書かれていない。' +
  'このコースには資源物の日を載せていない (桜町で資源物の収集があるかは分からない)。' +
  '載せなかったのは推測による: 町のページに「回収かごが設置されていない場合は出せない」とあり、桜町には回収かごが無いのではないかと考えた。' +
  'カレンダーにも町のページにも、桜町に回収かごが無いとは書かれていない。資源物は資源物回収広場などにも出せる';

const docs = [];
const summary = [];
const winterMoved = []; // 冬の資源物が注記の回でない日 (元日が金曜日の 1 月など)
for (const x of readAll()) {
  const { pdf: p, header: h } = x;
  // ── 6. 金属・粗大 ──
  for (const ym of [...new Set(dates.map((d) => d.slice(0, 7)))]) {
    const md = dates.filter((d) => d.startsWith(ym) && x.days[d].includes('金属・粗大'));
    if (md.length !== 1) fail(`${p.file} ${ym}: 金属・粗大が ${md.length} 日`);
    const d = md[0];
    if (DOW[dowIdx(d)] !== h.metal.days[0]) fail(`${p.file} ${d}: 金属・粗大が枠の曜日でない`);
    const n = nthOf(d);
    if (n !== 2 && n !== 3) fail(`${p.file} ${d}: 金属・粗大が ${n} 回目`);
    if (n === 3) {
      const second = dates.find((e) => e.startsWith(ym) && DOW[dowIdx(e)] === h.metal.days[0] && nthOf(e) === 2);
      if (x.days[second].length) fail(`${p.file} ${second}: 金属・粗大が 3 回目に移った月の 2 回目のマスに ${x.days[second]}`);
    }
  }
  // ── 7. 資源物 ──
  const resDays = dates.filter((e) => x.days[e].includes('資源物'));
  for (const d of resDays) {
    if (dowIdx(d) !== 5 || !h.resource.occurrences.includes(nthOf(d))) fail(`${p.file} ${d}: 資源物が枠の回 (${h.resource.occurrences}) の金曜日でない`);
  }
  for (const ym of ['2026-12', '2027-01', '2027-02', '2027-03']) {
    const w = resDays.filter((d) => d.startsWith(ym));
    if (w.length !== 1) fail(`${p.file} ${ym}: 冬の資源物が ${w.length} 日`);
    if (nthOf(w[0]) !== h.resourceWinterNth) winterMoved.push(`${p.no}:${w[0]}`);
  }
  for (const c of p.courses) {
    const withResource = !c.noResource;
    // 暦のマス → 正典語彙
    const events = {};
    for (const iso of dates) {
      events[iso] = sortCats(x.days[iso].flatMap((l) => (l === '資源物' && !withResource ? [] : LABELS[l])));
    }
    const noteOn = Object.fromEntries(x.notes.map((n) => [n.iso, n]));
    const why = (iso, predicted, actual) => {
      if (noteOn[iso]) return `カレンダーの注記「${noteOn[iso].text}」`;
      const lost = predicted.filter((cat) => !actual.includes(cat));
      const gained = actual.filter((cat) => !predicted.includes(cat));
      if (withResource && isWinter(iso) && !gained.length && lost.join() === sortCats(RESOURCE_CATS).join()) {
        return `資源物は12月から3月までは${h.resourceWinterNth}回目の金曜日のみ (カレンダーの資源物の欄)`;
      }
      if (!actual.length) return '収集なし (カレンダーのマスが空)';
      if (LABELS['金属・粗大'].every((cat) => gained.includes(cat)) && nthOf(iso) === 3) {
        return '金属・粗大は２回目が祝日の場合は３回目 (カレンダーの金属・粗大の欄)';
      }
      return 'カレンダーの日付 (枠の収集日と違う)';
    };
    let rules = baseRules(h, withResource, new Set());
    let { overrides, stuck } = diffOverrides(rules, events, why);
    // 境・宮崎の 8/19 (水) のように、ビニ・プラが燃やせるごみ (毎週) の曜日に移り、その日は燃やせるごみが無い日がある。
    // weekly のままでは燃やせるごみを消せない (cancelled は全休になる)。その品目だけ毎週を
    // monthly_nth [1,2,3,4,5] (毎月 1〜5 回目 = 毎週) で書き、override で日ごとに書き直せるようにする
    if (stuck.size) {
      rules = baseRules(h, withResource, stuck);
      ({ overrides, stuck } = diffOverrides(rules, events, why));
      if (stuck.size) fail(`${c.name}: overrides で表せない日が残る`);
    }
    // ── 8. 自己照合 ──
    const expanded = expandRange(PERIOD, rules, overrides, []);
    for (const iso of dates) {
      const got = sortCats(expanded.get(iso) || []).join();
      if (got !== events[iso].join()) fail(`${c.name} 自己照合NG ${iso}: 展開 [${got}] 暦 [${events[iso].join()}]`);
    }
    const areas = c.areas.map((name) => {
      const yomi = yomiOf(name);
      const note = name === '旭ヶ丘' ? `${NOTE_AREA}。${NOTE_ASAHIGAOKA}` : name === '桜町' ? `${NOTE_AREA}。${NOTE_SAKURAMACHI}` : NOTE_AREA;
      return { name, ...(yomi ? { yomi } : {}), note };
    });
    docs.push(courseDoc({
      city: 'toyama-asahi-town',
      course: c.id,
      courseNameJa: c.name,
      areas,
      period: PERIOD,
      source: {
        edition_ja: `${EDITION_JA} (${p.link})`,
        source_url: p.url,
        extracted_at: EXTRACTED_AT,
        extracted_by: MODEL,
        verified_by: VERIFIED_BY,
      },
      rules,
      overrides,
    }));
    const nDays = dates.filter((d) => events[d].length).length;
    summary.push(`${c.id} ${c.name}: 収集日 ${nDays} / rules ${rules.length} / overrides ${overrides.length} (全休 ${overrides.filter((o) => o.cancelled).length})` +
      `${stuck.size === 0 && rules.some((r) => r.category === 'burnable' && r.pattern === 'monthly_nth') ? ' / 燃やせるごみを毎月1〜5回目で記述' : ''}` +
      `${x.dup ? ` / 重なった文字 ${x.dup}` : ''}`);
  }
}
for (const s of summary) console.log(s);
console.log(`[7] 冬の資源物が注記の回でない日 (PDF番号:日付): ${winterMoved.join(' ') || 'なし'}`);
console.log(`[1-8] 14 本の PDF の検査と、${docs.length} コースの規則 + overrides の再展開が暦と全日一致`);
console.log(`generated ${writeCourses(OUTDIR, PERIOD, docs)} courses`);
