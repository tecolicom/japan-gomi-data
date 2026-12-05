// 大田区の照合 (令和8年度の独立ソース 3 系統 + 内部整合 1 件)。
//
// A. 年末年始ページ (区公式) の住所別一覧 HTML 表 2 本 (あ〜し / た〜よ):
//    全 88 行について、プラ/資源/可燃/不燃 の「年末最終日 (2026年12月)」と
//    「年始開始日 (2027年1月)」が、生成 YAML の展開 (年末年始休止の overrides 込み)
//    と一致することを確認する。一次ソース XLSX が令和7年度版であるのに対し、
//    こちらは令和8年度の実日付なので、曜日ルールの現行性も同時に裏付ける。
//    ただし年末年始の境界だけでは週 2 回の可燃の 2 つ目の曜日は決まらず、
//    資源も「いずれか 1 品目がその日にあれば」までしか言えない。その穴は C と D で埋める。
// B. 不燃ごみ収集日一覧 XLS (令和8年度、都 OD カタログ):
//    一覧の日付が、一覧自身の見出し (「第2・4金曜」など) の規則と合うかを見る。
//    生成データは読んでいない。ここで確かめているのは「第n曜日」の数え方と、
//    一覧側の誤記 (年の誤記 19 日・13 グループ、年始休止の欠落 2 件) の切り分けで、
//    町ごとの不燃日そのものは A (年末最終日・年始開始日の組で 12 通りを区別できる)
//    と C で確かめている。誤記は直さず meta.yaml に記録する。
// C. 事務所別「プラ・資源・ごみ収集曜日一覧」PDF 3 本 (区公式、令和8年度):
//    全 87 行について、プラ/資源/可燃 (両曜日) /不燃 の全曜日を生成データと突合する。
//    PDF は同じ値が続く行の日程セルを縦に結合するため、トークンは行数より少なく
//    現れる。そこで列ごとに「連続重複を畳んだトークン列」が生成側と一致することを
//    もって照合とする (丁目の並びも PDF 側のテキスト行から復元して突合する)。
//    結合セルの内側で隣と同じ値に化けた改変は、この方法では検出できない。
// D. 資源の同日性 (内部整合): 区公式が「資源 (7品目) は同じ日に回収」と明記する
//    以上、生成データの paper/glass_bottle/beverage_can/pet_bottle/spray_can は
//    全コースで同じ規則でなければならない。A の some 判定の穴を塞ぐ検査。
//
// 使い方: node verify.mjs (先に fetch.mjs / fetch-yomi.mjs / build.mjs を回す)
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { parse as yamlParse } from 'yaml';
import { parse as parseHtml } from 'node-html-parser';
import { expandRange } from '../../_lib/schedule.mjs';
import { ruleOfThreePct } from '../../_lib/verify.mjs';
import { findPython } from '../../_lib/python.mjs';
import { parseFunenCell, parseChomeCell, banchiNorm, expandRowAreas, areaKeyOf, areaKeyFromName } from './parse.mjs';
import { HERE, CACHE, HANDLE, PREF, PERIOD, CANCELLED } from './sources.mjs';

const DIR = join(HERE, `../../../municipalities/${PREF}/${HANDLE}/${PERIOD}`);
for (const f of ['nenmatsu.html', 'funen.xls', 'abr-town.json']) {
  if (!existsSync(join(CACHE, f))) throw new Error(`${f} が無い (先に fetch.mjs / fetch-yomi.mjs を回す)`);
}

// --- 生成 YAML ---------------------------------------------------------------
const courses = readdirSync(DIR).filter((f) => f.startsWith('course-'))
  .map((f) => yamlParse(readFileSync(join(DIR, f), 'utf8')));
const courseByArea = new Map();
for (const c of courses) {
  for (const a of c.metadata.areas) courseByArea.set(areaKeyFromName(a.name), c);
}
const expanded = new Map(courses.map((c) => [
  c.metadata.course,
  expandRange(PERIOD, c.rules, c.overrides || [], []),
]));

// --- ABR (行 → areas の対応付けに使う) ---------------------------------------
const abrByTown = new Map();
for (const t of JSON.parse(readFileSync(join(CACHE, 'abr-town.json'), 'utf8')).towns) {
  if (!abrByTown.has(t.oaza)) abrByTown.set(t.oaza, []);
  abrByTown.get(t.oaza).push({ lg: t.lg, id: t.id, kana: t.kana, chome_number: t.chome_number });
}

// --- A. 年末年始 住所別一覧 ----------------------------------------------------
function parseNenmatsu(html) {
  const root = parseHtml(html);
  const rows = [];
  for (const table of root.querySelectorAll('table.table01')) {
    // rowspan を展開したグリッドを作る
    const grid = [];
    const carry = new Map(); // col -> {text, left}
    for (const tr of table.querySelectorAll('tr')) {
      const cells = [];
      let col = 0;
      const tds = tr.querySelectorAll('td, th');
      let ti = 0;
      while (ti < tds.length || [...carry.values()].some((c) => c.left > 0)) {
        if (carry.has(col) && carry.get(col).left > 0) {
          const c = carry.get(col);
          cells.push(c.text);
          c.left--;
          col++;
          continue;
        }
        if (ti >= tds.length) break;
        const td = tds[ti++];
        const text = td.innerHTML.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').trim();
        const span = Number(td.getAttribute('rowspan') || 1);
        cells.push(text);
        if (span > 1) carry.set(col, { text, left: span - 1 });
        col++;
      }
      grid.push(cells);
    }
    for (const cells of grid) {
      // データ行: [かな, 町名, 丁目, 最終プラ, 最終資源, 最終可燃, 最終不燃, 開始プラ, 開始資源, 開始可燃, 開始不燃]
      if (cells.length !== 11) continue;
      const [, town, chome, ...dates] = cells;
      if (!town || !chome || !/日/.test(dates[0])) continue;
      rows.push({ town, chome, dates });
    }
  }
  return rows;
}
const parseNDate = (s, year, month) => {
  const m = s.match(/(\d+)日[（(]([日月火水木金土])[）)]/);
  if (!m) throw new Error(`年末年始の日付 parse 失敗: "${s}"`);
  return { iso: `${year}-${String(month).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`, kanji: m[2] };
};

const nenmatsu = parseNenmatsu(readFileSync(join(CACHE, 'nenmatsu.html'), 'utf8'));
// XLSX は 87 行。年末年始一覧は 88 行 (大森北5丁目の集積所が番地で 2 行に割れるが
// 日付は同一。一次ソース XLSX は日程が同じ番地分割を 1 行にまとめている)。
if (nenmatsu.length !== 88) throw new Error(`年末年始一覧の行数が想定外: ${nenmatsu.length} (期待 88)`);
const GROUPS = [
  ['plastic'], ['paper', 'glass_bottle', 'beverage_can', 'pet_bottle', 'spray_can'],
  ['burnable'], ['non_burnable'],
];
let nenmatsuDates = 0;
const coveredAreas = new Set();
for (const row of nenmatsu) {
  const areas = expandRowAreas(
    { town: row.town, chome: row.chome.replace(/、/g, '・') }, abrByTown);
  const courseSet = new Set(areas.map((a) => {
    // 一覧側だけが番地で割れている場合 (大森北5丁目) は番地なしの area に寄せる
    const key = areaKeyOf(a);
    const bareKey = areaKeyOf({ ...a, banchi: null });
    const c = courseByArea.get(key) || courseByArea.get(bareKey);
    if (!c) throw new Error(`生成 YAML に無い area: ${a.name} (年末年始 ${row.town})`);
    coveredAreas.add(courseByArea.has(key) ? key : bareKey);
    return c.metadata.course;
  }));
  if (courseSet.size !== 1) {
    throw new Error(`年末年始 ${row.town} ${row.chome}: 行内の areas が複数コースにまたがる`);
  }
  const exp = expanded.get([...courseSet][0]);
  for (let g = 0; g < 4; g++) {
    const cats = GROUPS[g];
    const inMonth = (ym) => [...exp.entries()]
      .filter(([iso, cs]) => iso.startsWith(ym) && cats.some((c) => cs.includes(c)))
      .map(([iso]) => iso).sort();
    const dec = inMonth('2026-12');
    const jan = inMonth('2027-01');
    if (!dec.length || !jan.length) throw new Error(`年末年始 ${row.town}: 12月/1月の収集が無い (group ${g})`);
    const wantFinal = parseNDate(row.dates[g], 2026, 12);
    const wantStart = parseNDate(row.dates[4 + g], 2027, 1);
    const gotFinal = dec[dec.length - 1];
    const gotStart = jan[0];
    const kanjiOf = (iso) => '日月火水木金土'[new Date(`${iso}T00:00:00`).getDay()];
    if (gotFinal !== wantFinal.iso || kanjiOf(gotFinal) !== wantFinal.kanji) {
      throw new Error(`年末最終日 不一致: ${row.town} ${row.chome} group${g} 生成=${gotFinal} 一覧=${row.dates[g]}`);
    }
    if (gotStart !== wantStart.iso || kanjiOf(gotStart) !== wantStart.kanji) {
      throw new Error(`年始開始日 不一致: ${row.town} ${row.chome} group${g} 生成=${gotStart} 一覧=${row.dates[4 + g]}`);
    }
    nenmatsuDates += 2;
  }
}
if (coveredAreas.size !== courseByArea.size) {
  throw new Error(`年末年始一覧が被覆する areas ${coveredAreas.size} ≠ 生成 ${courseByArea.size}`);
}
console.log(`[A] 年末年始一覧 88 行 × 8 日 = ${nenmatsuDates} 日 全一致 (令和8年度)`);

// --- B. 不燃ごみ実日付一覧 ------------------------------------------------------
const py = findPython(['openpyxl', 'xlrd', 'pdfplumber']);
const extracted = JSON.parse(
  execFileSync(py, [join(HERE, 'extract.py'), CACHE], { encoding: 'utf8', maxBuffer: 64 << 20 }));
const { funen_groups: funenGroups, xlsx_rows: xlsxRows, office_lines: officeLines } = extracted;
if (funenGroups.length !== 12) throw new Error(`不燃グループ数が想定外: ${funenGroups.length}`);

let funenDates = 0, yearTypos = 0, cancellations = 0;
for (const group of funenGroups) {
  const { occurrences, days } = parseFunenCell(group.label.replace('地区', ''));
  // このパターンの期待日 (生成 YAML の不燃規則 + 年末年始休止で再現する)
  const probe = [{ category: 'non_burnable', pattern: 'monthly_nth', occurrences, days }];
  const expMap = expandRange(PERIOD, probe,
    CANCELLED.map((d) => ({ date: d, cancelled: true })), []);
  const expected = [...expMap.entries()]
    .filter(([, cs]) => cs.includes('non_burnable')).map(([iso]) => iso).sort();
  const got = group.months.flat().filter((v) => /^\d{4}-\d{2}-\d{2}$/.test(v));
  const dashes = group.months.flat().filter((v) => !/^\d{4}-\d{2}-\d{2}$/.test(v));
  // 年の誤記を補正した集合と、休止で消える日を数える
  const corrected = got.map((iso) => {
    if (expected.includes(iso)) return iso;
    const [, mm, dd] = iso.split('-');
    const cand = expected.find((e) => e.slice(5) === `${mm}-${dd}`);
    if (cand) { yearTypos++; return cand; }
    throw new Error(`不燃一覧に分類できない日付: ${group.label} ${iso}`);
  });
  for (const d of dashes) {
    if (d !== 'ー' && d !== '-') throw new Error(`不燃一覧の想定外の欠落表記: "${d}"`);
    cancellations++;
  }
  const sortedCorrected = [...corrected].sort();
  if (JSON.stringify(sortedCorrected) !== JSON.stringify(expected)) {
    throw new Error(`不燃一覧 不一致: ${group.label}\n 生成=${expected.join(',')}\n 一覧=${sortedCorrected.join(',')}`);
  }
  funenDates += expected.length;
}
if (yearTypos !== 19) throw new Error(`年の誤記が想定と違う: ${yearTypos} (期待 19 = 13 グループ)`);
if (cancellations !== 2) throw new Error(`休止欠落が想定と違う: ${cancellations} (期待 2)`);
// 生成データ側の不燃パターンの集合が一覧の 12 グループと一致すること (B と生成の結び目)
const genPatterns = new Set();
for (const c of courses) {
  for (const r of c.rules) {
    if (r.category === 'non_burnable') genPatterns.add(`${r.occurrences.join('・')}:${r.days.join('・')}`);
  }
}
const listPatterns = new Set(funenGroups.map((g) => {
  const { occurrences, days } = parseFunenCell(g.label.replace('地区', ''));
  return `${occurrences.join('・')}:${days.join('・')}`;
}));
if (JSON.stringify([...genPatterns].sort()) !== JSON.stringify([...listPatterns].sort())) {
  throw new Error(`不燃パターンの集合が生成と一覧で不一致: 生成=${[...genPatterns].sort()} 一覧=${[...listPatterns].sort()}`);
}
console.log(`[B] 不燃一覧 12 グループ ${funenDates} 日: 「第n曜日」の数え方と誤記 19 日・休止 2 件を分類 (町ごとの不燃日は A・C で照合)`);

// --- C. 事務所別 PDF (令和8年度) の全曜日 --------------------------------------
const KANJI = { MO: '月', TU: '火', WE: '水', TH: '木', FR: '金', SA: '土', SU: '日' };
const weeklyToken = (days) => days.map((d) => KANJI[d]).join('・');
const funToken = (r) => `第${r.occurrences.join('・')}${weeklyToken(r.days)}`;
const pdfToken = (t) => t.replace(/･/g, '・').replace(/\s+/g, '');
const dedupe = (arr) => arr.filter((v, i) => i === 0 || v !== arr[i - 1]);

// 生成側: XLSX の行順 (事務所で絞る) に、各行の areas が属するコースの規則を並べる
const courseByName = new Map(courses.map((c) => [c.metadata.course, c]));
const rowRules = xlsxRows.map((row) => {
  const areas = expandRowAreas(row, abrByTown);
  const set = new Set(areas.map((a) => {
    const c = courseByArea.get(areaKeyOf(a));
    if (!c) throw new Error(`生成 YAML に無い area: ${a.name} (照合C ${row.town})`);
    return c.metadata.course;
  }));
  if (set.size !== 1) throw new Error(`照合C ${row.town} ${row.chome}: 行内の areas が複数コースにまたがる`);
  return courseByName.get([...set][0]).rules;
});
const ruleOf = (rules, cat) => rules.find((r) => r.category === cat);
const genToken = {
  pla: (rules) => weeklyToken(ruleOf(rules, 'plastic').days),
  res: (rules) => weeklyToken(ruleOf(rules, 'paper').days),
  bur: (rules) => weeklyToken(ruleOf(rules, 'burnable').days),
  fun: (rules) => funToken(ruleOf(rules, 'non_burnable')),
};
let officeRowsChecked = 0;
for (const office of ['大森', '調布', '蒲田']) {
  const idxs = xlsxRows.map((r, i) => (r.office === office ? i : -1)).filter((i) => i >= 0);
  const lines = officeLines[office];
  if (!lines) throw new Error(`事務所別 PDF の抽出が無い: ${office}`);
  // 丁目: PDF のテキスト行を連結し、XLSX 行の丁目セグメント列と順に突合する
  let li = 0;
  for (const i of idxs) {
    const row = xlsxRows[i];
    const target = row.chome.trim() === '全域'
      ? [...abrByTown.get(row.town)].sort((a, b) => (a.chome_number ?? 0) - (b.chome_number ?? 0))
        .map((e) => ({ chome: e.chome_number, banchi: null }))
      : parseChomeCell(row.chome);
    // PDF 側だけが番地で割れている行がある (大森北5丁目: XLSX は 5丁目全体、
    // PDF は番地で 2 つに分けるが同じ行)。番地なしの target セグメントは、
    // 同じ丁目の PDF セグメントを 1 つ以上まとめて受ける。
    const segArr = (segs) => segs.map((s) => [s.chome, s.banchi ? banchiNorm(s.banchi) : null]);
    const targetArr = segArr(target);
    const satisfies = (accArr) => {
      let k = 0;
      for (const [tc, tb] of targetArr) {
        if (tb !== null) {
          if (JSON.stringify(accArr[k]) !== JSON.stringify([tc, tb])) return false;
          k++;
        } else {
          let n = 0;
          while (k < accArr.length && accArr[k][0] === tc) { k++; n++; }
          if (n === 0) return false;
        }
      }
      return k === accArr.length;
    };
    let acc = '';
    let matched = false;
    while (li < lines.length) {
      if (lines[li].chome) acc += lines[li].chome.replace(/･/g, '・');
      li++;
      if (!acc) continue;
      let accSegs;
      try {
        accSegs = parseChomeCell(acc);
      } catch {
        continue; // 括弧の途中で行が割れている場合は次の行まで待つ
      }
      const accArr = segArr(accSegs);
      // PDF が括弧なしの「全域」とだけ書く町もある (全域行ならそれで一致とする)
      if (row.chome.trim() === '全域' && accSegs.length === 1 && accSegs[0].chome === null) {
        matched = true;
        break;
      }
      if (satisfies(accArr)) {
        // 同じ丁目の番地分割が次の行へ続く場合はそちらまで取り込む
        // (丁目テキストを持つ次の行まで読み飛ばして判定する)
        const lastChome = targetArr[targetArr.length - 1][0];
        const lastBanchi = targetArr[targetArr.length - 1][1];
        const next = lines.slice(li).find((l) => l.chome);
        let nextFirst = null;
        if (next) {
          try {
            nextFirst = parseChomeCell(next.chome)[0]?.chome ?? null;
          } catch {
            nextFirst = Number(next.chome.match(/(\d+)丁目/)?.[1] ?? NaN);
          }
        }
        // 続くのは「番地で割れた丁目の残り」が来る場合だけ (大森北5丁目型)。
        // 全域の括弧展開のような番地なしの並びでは、同じ丁目番号で始まる
        // 次の行 (別町) を取り込まない。
        const accHasBanchiOnLast = accSegs.some((s) => s.chome === lastChome && s.banchi);
        if (lastBanchi === null && nextFirst === lastChome && accHasBanchiOnLast) continue;
        matched = true;
        break;
      }
      if (accArr.length > targetArr.length + 4) break;
    }
    if (!matched) throw new Error(`照合C ${office} ${row.town} ${row.chome}: PDF 側で丁目が対応しない (連結="${acc}")`);
    officeRowsChecked++;
  }
  if (li < lines.length && lines.slice(li).some((l) => l.chome)) {
    throw new Error(`照合C ${office}: PDF 側に余分な丁目行が残る`);
  }
  // 曜日: 列ごとに連続重複を畳んだトークン列を比べる (結合セルのため)
  const TOKEN_RE = {
    pla: /^[月火水木金土日・･]+$/, res: /^[月火水木金土日・･]+$/,
    bur: /^[月火水木金土日・･]+$/, fun: /^第[0-9０-９・･]+[月火水木金土日]$/,
  };
  for (const col of ['pla', 'res', 'bur', 'fun']) {
    const gen = dedupe(idxs.map((i) => genToken[col](rowRules[i])));
    const pdf = dedupe(lines.map((l) => l.cols[col]).filter((t) => t && TOKEN_RE[col].test(t)).map(pdfToken));
    if (JSON.stringify(gen) !== JSON.stringify(pdf)) {
      throw new Error(`照合C ${office} ${col} 列のトークン列が不一致:\n 生成=${gen.join(' ')}\n PDF =${pdf.join(' ')}`);
    }
  }
}
console.log(`[C] 事務所別 PDF (令和8年度) ${officeRowsChecked} 行の全曜日 (プラ/資源/可燃両曜日/不燃) が生成と一致 (結合セルは連続重複を畳んで判定)`);

// --- D. 資源の同日性 ------------------------------------------------------------
const RESOURCE_CATS = ['paper', 'glass_bottle', 'beverage_can', 'pet_bottle', 'spray_can'];
for (const c of courses) {
  const byCat = new Map(c.rules.map((r) => [r.category, r]));
  const base = byCat.get('paper');
  for (const cat of RESOURCE_CATS) {
    const r = byCat.get(cat);
    if (!r || r.pattern !== base.pattern || r.days.join() !== base.days.join()) {
      throw new Error(`資源の同日性が崩れている: course-${c.metadata.course} ${cat}`);
    }
  }
}
console.log(`[D] 資源 5 種 (paper/glass_bottle/beverage_can/pet_bottle/spray_can) が全 ${courses.length} コースで同日`);

console.log(`OK: 独立項目 87 行 ゼロ不一致 (全曜日は C、日付は A・B) → 片側性誤り 95% 信頼で <${ruleOfThreePct(87)}`);
