// 富山市の一次ソースの意味解釈。
//
// - 略称トークン → 正典語彙 (TOKEN_TO_CATEGORY)
// - ヘッダの収集規則 (頻度・第n・曜日) → rules
// - グリッド (実日付) と rules 展開の差分 → overrides
//   (祝日等の全休は cancelled、地区都合の品目移動はその日の月次集合の再定義)
// - 町名索引の見出し (読み括弧付き) → areas (ABR で読み・町字ID を引く)
import { expandRange, periodDates } from '../../_lib/schedule.mjs';
import { DAY_JA } from '../../_lib/jp.mjs';
import { PERIOD } from './sources.mjs';

export const TOKEN_TO_CATEGORY = {
  '可燃': 'burnable',
  '不燃': 'non_burnable',
  'プラ': 'plastic',
  'ペット': 'pet_bottle',
  'びん': 'glass_bottle',
  '缶': 'beverage_can',
  '紙': 'paper',
};

// rules / areas に並べる正典順
export const CATEGORY_ORDER = [
  'burnable', 'non_burnable', 'plastic', 'pet_bottle',
  'glass_bottle', 'beverage_can', 'paper',
];
const catRank = (c) => CATEGORY_ORDER.indexOf(c);

const NAME_TO_CATEGORY = [
  ['燃やせるごみ', 'burnable'],
  ['燃やせないごみ', 'non_burnable'],
  ['プラスチック資源', 'plastic'],
  ['ペットボトル', 'pet_bottle'],
  ['空きびん', 'glass_bottle'],
  ['空き缶', 'beverage_can'],
  ['紙類', 'paper'],
];

const norm = (s) => (s || '').normalize('NFKC').replace(/\s+/g, '');

// 第n の指定: '第2・4' / '2・4' / '第1~4' (範囲) / '3' → [2,4] / [2,4] / [1,2,3,4] / [3]
export function parseOccurrences(text) {
  const t = norm(text).replace(/^第/, '');
  const range = t.match(/^(\d+)~(\d+)$/);
  if (range) {
    const out = [];
    for (let n = Number(range[1]); n <= Number(range[2]); n++) out.push(n);
    return out;
  }
  const occ = [...t.matchAll(/\d+/g)].map((m) => Number(m[0]));
  if (!occ.length || occ.some((n) => n < 1 || n > 5)) {
    throw new Error(`第n の解釈に失敗: "${text}"`);
  }
  return occ;
}

// ヘッダの規則ブロック群 + グリッド → rules。
// 年4回収集 (山田地域の紙類) は monthly_specific に落とすためグリッドの日付を使う。
export function headerToRules(header, gridCats) {
  const rules = new Map();
  for (const block of header) {
    const name = norm(block.name);
    if (name.startsWith('※')) continue; // 注記行 (空き缶は地区センターへ 等)
    const cats = NAME_TO_CATEGORY.filter(([frag]) => name.includes(frag)).map(([, c]) => c);
    if (!cats.length) throw new Error(`ヘッダの品目名を解釈できない: "${block.name}"`);
    const freq = norm(block.freq), nth = norm(block.nth), dow = norm(block.dow);
    let rule;
    if (freq.includes('週')) {
      const days = [...nth].filter((c) => DAY_JA[c]).map((c) => DAY_JA[c]);
      if (!days.length) throw new Error(`週次の曜日を解釈できない: "${block.nth}"`);
      rule = { pattern: 'weekly', days };
    } else if (freq.includes('年4回')) {
      rule = { pattern: 'yearly4', occurrences: parseOccurrences(nth), days: [DAY_JA[dow]] };
    } else if (/月\d+回/.test(freq) || (/^\d+$/.test(freq) && !nth)) {
      // 細入地域の紙類だけ頻度セルに回数だけが入る形 (月1回) になっている
      const occ = parseOccurrences(nth || freq);
      if (!DAY_JA[dow]) throw new Error(`月次の曜日を解釈できない: "${block.dow}"`);
      rule = { pattern: 'monthly_nth', occurrences: occ, days: [DAY_JA[dow]] };
    } else {
      throw new Error(`頻度を解釈できない: freq="${block.freq}" nth="${block.nth}"`);
    }
    for (const cat of cats) {
      if (rules.has(cat)) throw new Error(`規則が重複: ${cat}`);
      rules.set(cat, { category: cat, ...rule });
    }
  }
  // 年4回 → monthly_specific (実日付)。日付が「第n・曜日」の形と合うことも確かめる
  for (const [cat, rule] of rules) {
    if (rule.pattern !== 'yearly4') continue;
    const dates = [...gridCats.keys()].filter((d) => gridCats.get(d).has(cat)).sort();
    if (dates.length !== 4) {
      throw new Error(`年4回収集の日付が 4 件でない (${cat}): ${dates.length} 件`);
    }
    for (const d of dates) {
      const dt = new Date(d + 'T00:00:00');
      const occ = Math.floor((dt.getDate() - 1) / 7) + 1;
      const dowCode = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][dt.getDay()];
      if (occ !== rule.occurrences[0] || dowCode !== rule.days[0]) {
        throw new Error(`年4回収集の日付 ${d} が規則 (第${rule.occurrences[0]}・${rule.days[0]}) と合わない`);
      }
    }
    rules.set(cat, { category: cat, pattern: 'monthly_specific', dates });
  }
  // グリッドにあるのに規則が無い品目: 他品目の規則と日付が完全一致する場合だけ
  // その規則を共有する (例: 長岡地区の「不燃(缶)」— 空き缶が不燃と同じ日に出る表記)。
  // 一致しなければ未対応として throw する。
  const inGrid = new Set([...gridCats.values()].flatMap((s) => [...s]));
  for (const cat of inGrid) {
    if (rules.has(cat)) continue;
    const mine = new Set([...gridCats.keys()].filter((d) => gridCats.get(d).has(cat)));
    const shared = [...rules.values()].find((r) => {
      if (r.pattern === 'monthly_specific') return false;
      const exp = expandRange(PERIOD, [r], [], []);
      return exp.size === mine.size && [...mine].every((d) => exp.has(d));
    });
    if (!shared) throw new Error(`グリッドにあるが規則が無く、共有できる規則も無い品目: ${cat}`);
    const { category: _sharedCat, ...rest } = shared;
    rules.set(cat, { category: cat, ...rest, _sharedFrom: shared.category });
  }
  return [...rules.values()].sort((a, b) => catRank(a.category) - catRank(b.category));
}

// グリッド (日付 → 略称トークン列) → 日付 → 正典語彙の集合
export function gridToCategories(grid) {
  const out = new Map();
  for (const [date, tokens] of Object.entries(grid)) {
    const cats = new Set();
    for (const tok of tokens) {
      const cat = TOKEN_TO_CATEGORY[tok];
      if (!cat) throw new Error(`未知の略称トークン: "${tok}" (${date})`);
      cats.add(cat);
    }
    out.set(date, cats);
  }
  return out;
}

// rules 展開とグリッドの差分を overrides にする。
// - 実日付が空で規則がある日 → その日は全休 (cancelled)
// - 月次品目の集合だけが違う日 → 実日付の月次集合で再定義する override 群
//   (残る月次品目が無ければ category: null で月次を打ち消す)
// - 週次品目 (可燃) が規則と違う日は overrides では表せないので throw する
export function computeOverrides(rules, gridCats) {
  const expected = expandRange(PERIOD, rules, [], []);
  const weeklyCats = new Set(rules.filter((r) => r.pattern === 'weekly').map((r) => r.category));
  const overrides = [];
  const stats = { cancelled: 0, redefinedDays: 0, nullCategory: 0 };
  for (const date of periodDates(PERIOD)) {
    const e = new Set(expected.get(date) || []);
    const a = new Set(gridCats.get(date) || []);
    if (e.size === a.size && [...e].every((c) => a.has(c))) continue;
    if (a.size === 0) {
      overrides.push({ date, cancelled: true, note: '収集なし' });
      stats.cancelled++;
      continue;
    }
    const eW = [...e].filter((c) => weeklyCats.has(c));
    const aW = [...a].filter((c) => weeklyCats.has(c));
    if (eW.length !== aW.length || !eW.every((c) => aW.includes(c))) {
      throw new Error(`${date}: 週次品目が規則と違う (規則=${eW} 実日付=${aW})。overrides では表せない`);
    }
    const aMonthly = [...a].filter((c) => !weeklyCats.has(c)).sort((x, y) => catRank(x) - catRank(y));
    if (!aMonthly.length) {
      overrides.push({ date, category: null, note: 'カレンダー実日付' });
      stats.nullCategory++;
    } else {
      for (const cat of aMonthly) overrides.push({ date, category: cat, note: 'カレンダー実日付' });
    }
    stats.redefinedDays++;
  }
  return { overrides, stats };
}

// --- 町名索引の見出し → area 名・読み -----------------------------------------
const KANJI_NUM = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9,
  '十': 10, '十一': 11, '十二': 12, '十三': 13, '十四': 14, '十五': 15 };
const CHOME_READING = /(いっちょうめ|にちょうめ|さんちょうめ|よんちょうめ|ごちょうめ|ろくちょうめ|ななちょうめ|はっちょうめ|きゅうちょうめ|じゅうちょうめ|じゅういっちょうめ|じゅうにちょうめ)$/;

// 見出しは「相生町（あいおいちょう）」「呉羽（くれは）つつじが丘（おか）」のように
// 漢字部分ごとに読み括弧が付く。名前 = 括弧の外側の連結、読み = 括弧内と
// 括弧外のひらがな・数字 (区/丁目) を元の位置で混ぜたもの。
// 丁目は漢字数字 → 算用数字に直し、読み末尾の「〜ちょうめ」は数字に置き換える。
export function parseTownH3(h3) {
  const src = h3.trim();
  let name = '', hasParen = false, rest = src;
  while (rest) {
    const m = rest.match(/^([^（）]*)(?:（([^）]*)）)?/);
    name += m[1];
    if (m[2] !== undefined) hasParen = true;
    rest = rest.slice(m[0].length);
    if (!m[0]) break;
  }
  const chomeMatch = name.match(/([一二三四五六七八九十]+)丁目$/);
  let chomeNum = null;
  if (chomeMatch) {
    chomeNum = KANJI_NUM[chomeMatch[1]];
    name = name.replace(/([一二三四五六七八九十]+)丁目$/, `${chomeNum}丁目`);
  }
  if (!hasParen) {
    // 読み括弧が無い町名でも、名前自体がカタカナだけなら読みはそのひらがな化
    if (/^[ァ-ヶー0-9]+区?$/.test(name)) {
      const yomi = name.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
        .replace(/区$/, 'く');
      return { name, yomi };
    }
    return { name, yomi: null };
  }
  let yomi = '';
  rest = src;
  while (rest) {
    const m = rest.match(/^([^（）]*)(?:（([^）]*)）)?/);
    const text = m[1];
    // 括弧外テキストの読み寄与: 漢字は読みが括弧側にあるので落とすが、
    // ひらがなと、カタカナの語 (2 文字以上の連続) はそれ自体が読みになる
    // (カタカナはひらがな化して入れる)。ヶ・ケ のような 1 文字のカタカナは
    // 漢字表記の一部 (秋ヶ島の ヶ) で、読みは括弧側にあるので入れない。
    // ただしカタカナの語の読みが括弧と一致する場合は括弧がその読みなので
    // 二重に入れない (グリーンコア（ぐりーんこあ）型)。
    const textYomi = text
      .replace(/[ァ-ヶー]+/g, (run) => (run.length >= 2
        ? run.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
        : ''))
      .replace(/[^ぁ-んー0-9]/g, '');
    if (m[2] !== undefined) {
      if (textYomi && textYomi !== m[2]) yomi += textYomi;
      yomi += m[2];
    } else {
      yomi += textYomi;
    }
    rest = rest.slice(m[0].length);
    if (!m[0]) break;
  }
  if (chomeNum !== null) {
    yomi = yomi.replace(CHOME_READING, String(chomeNum));
    if (!yomi.endsWith(String(chomeNum))) yomi += String(chomeNum);
  }
  // 〜N区 で終わる町名の読みは「〜Nく」 (区の読みが数字の後ろに付く)
  if (/\d区$/.test(name) && yomi && !yomi.endsWith('く')) yomi += 'く';
  return { name, yomi };
}

// 索引の町名群 + ABR → 地区番号 → areas。
// ABR の引き方: (1) 大字・町名 + 丁目番号 (2) 小字 (名前を NFKC + ケ/ヶ で
// 揃えて一意に当たるとき。区分割の固有 ID もここで当たる) (3) 区分割の親町
// (machiaza_id を共有)。読みは ABR を正とするが、違いが小書き仮名の大小だけ
// なら索引の読みを使う (ABR 側に拗音・促音の誤りがあるため)。
// 複数地区にまたがる町には note を付ける: 索引に地区を限定する文言
// (qualifier) があればそれを、無ければ「町内の一部（地区により異なる）」。
const normKey = (s) => (s || '').normalize('NFKC').replace(/ヶ/g, 'ケ').replace(/ヵ/g, 'カ');
const foldSmallKana = (s) => (s || '').replace(/[ぁぃぅぇぉゃゅょっゎ]/g,
  (c) => 'あいうえおやゆよつわ'['ぁぃぅぇぉゃゅょっゎ'.indexOf(c)]);

export function buildAreas(towns, abrTowns, abrKoaza) {
  const oazaByKey = new Map(); // `${oaza}|${chome_number ?? ''}` -> {id, kana}
  for (const t of abrTowns) {
    oazaByKey.set(`${t.oaza}|${t.chome_number ?? ''}`, {
      id: `${t.lg}-${t.id}`,
      kana: (t.kana || '') + (t.chome_number ?? ''),
    });
  }
  const koazaByName = new Map();
  for (const t of abrKoaza) {
    const key = normKey(t.name);
    if (!koazaByName.has(key)) koazaByName.set(key, []);
    koazaByName.get(key).push({ id: `${t.lg}-${t.id}`, kana: (t.kana || '').normalize('NFKC') });
  }
  const byDistrict = new Map();
  const diag = { oaza: 0, kuParent: 0, koaza: 0, indexOnly: 0, yomiDiffs: [], smallKanaFixed: 0 };
  for (const town of towns) {
    const { name, yomi: indexYomi } = parseTownH3(town.h3);
    let hit = null, how = null;
    const chome = name.match(/^(.*?)(\d+)丁目$/);
    if (chome && oazaByKey.has(`${chome[1]}|${chome[2]}`)) {
      hit = oazaByKey.get(`${chome[1]}|${chome[2]}`); how = 'oaza';
    } else if (oazaByKey.has(`${name}|`)) {
      hit = oazaByKey.get(`${name}|`); how = 'oaza';
    } else if (koazaByName.get(normKey(name))?.length === 1) {
      hit = koazaByName.get(normKey(name))[0]; how = 'koaza';
    } else {
      const ku = name.match(/^(.*?)(\d+)区/);
      if (ku && oazaByKey.has(`${ku[1]}|`)) {
        hit = oazaByKey.get(`${ku[1]}|`); how = 'kuParent';
      }
    }
    // 読みの決定: 区分割で親町を借りた場合は索引側 (区番号を含む)。
    // それ以外は ABR を正とするが、小書き仮名の大小だけの違いなら索引を採る
    let yomi;
    if (how === 'kuParent') {
      yomi = indexYomi || hit?.kana;
    } else if (hit?.kana) {
      if (indexYomi && foldSmallKana(indexYomi) === hit.kana && indexYomi !== hit.kana) {
        yomi = indexYomi;
        diag.smallKanaFixed++;
      } else {
        yomi = hit.kana;
        if (indexYomi && hit.kana !== indexYomi) {
          diag.yomiDiffs.push({ name, abr: hit.kana, index: indexYomi });
        }
      }
    } else {
      yomi = indexYomi;
    }
    diag[how || 'indexOnly']++;
    const multi = town.districts.length > 1;
    for (const d of town.districts) {
      const num = typeof d === 'object' ? d.num : d;
      const area = { name };
      if (yomi) area.yomi = yomi;
      if (hit) area.machiaza_id = hit.id;
      const qualifier = typeof d === 'object' ? d.qualifier : null;
      if (qualifier) area.note = qualifier;
      else if (multi) area.note = '町内の一部（地区により異なる）';
      if (!byDistrict.has(num)) byDistrict.set(num, []);
      // 市の索引が同じ町名を同じ地区に二重に載せる例がある (婦中町細谷)。
      // 同名・同地区は 1 area に畳む (違う町が同名で衝突したら build の検査が拾う)
      if (byDistrict.get(num).some((a) => a.name === area.name)) {
        diag.duplicates = (diag.duplicates || 0) + 1;
        continue;
      }
      byDistrict.get(num).push(area);
    }
  }
  const byYomi = (a, b) => {
    const ka = a.yomi || a.name, kb = b.yomi || b.name;
    return ka < kb ? -1 : ka > kb ? 1 : a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
  };
  for (const areas of byDistrict.values()) areas.sort(byYomi);
  return { byDistrict, diag };
}
