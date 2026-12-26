// 町名から収集コースを引くための索引 (ics/<handle>/places.json) の作り方と引き方。
// 作る側 (scripts/build-places.mjs) と引く側が同じ「名前のそろえ方」を使うために、1 か所に置く。
// 引く側は依存なしで動く (Node 固有の API を使わない)。

// 書き方の揺れとして同じ字とみなすもの。町名に出る旧字・異体字だけを挙げる
const VARIANT = {
  澤: '沢', 邊: '辺', 邉: '辺', 﨑: '崎', 齋: '斎', 齊: '斎', 斉: '斎', 濱: '浜', 冨: '富', 龍: '竜', 嶋: '島',
  檜: '桧', 曾: '曽', 藪: '薮', 舘: '館', 條: '条', 壽: '寿', 廣: '広', 國: '国', 櫻: '桜', 瀧: '滝', 淵: '渕',
  萬: '万', 圓: '円', 槇: '槙', 籠: '篭', 會: '会', 鹽: '塩', 德: '徳',
};
const KANJI_DIGIT = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
function kanjiNumber(s) {
  if (!s.includes('十')) return KANJI_DIGIT[s];
  const [tens, ones] = s.split('十');
  return (tens ? KANJI_DIGIT[tens] : 1) * 10 + (ones ? KANJI_DIGIT[ones] : 0);
}

// 名前をそろえる: 全角半角、漢数字の丁目、ヶ・ケ・が、之・ノ、旧字、カタカナとひらがな、大字・字、空白
export function normalizePlace(s) {
  return String(s ?? '').normalize('NFKC')
    .replace(/[一二三四五六七八九十][一二三四五六七八九十・、,~〜～]*(?=丁目)/g,
      (m) => m.replace(/[一二三四五六七八九十]+/g, (k) => String(kanjiNumber(k))))
    .replace(/(\d)(丁目)?から(\d)/g, '$1~$3')
    .replace(/[ヶケ](?=[^ァ-ヴー])/g, 'け')
    .replace(/が(?=[丘谷崎峰原])/g, 'け')
    .replace(/ヵ/g, 'か')
    .replace(/[之ノ](?=.)/g, 'の')
    .replace(/[ァ-ヴ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(/./gu, (c) => VARIANT[c] ?? c)
    .replace(/^(大字|字|おおあざ)/, '')
    .replace(/[~〜～]/g, '~')
    .replace(/[‐‑–—−ー－](?=\d)/g, '-')
    .replace(/[\s・･,、]/g, (c) => (/\s/.test(c) ? '' : '・'))
    .toLowerCase();
}

// 「1~3」「2・3」→ [1, 2, 3] / [2, 3]
function chomeList(text, name) {
  const out = new Set();
  for (const part of text.split('・').filter(Boolean)) {
    const [a, b = a] = part.split('~').map(Number);
    if (!(a > 0 && b >= a && b - a < 100)) throw new Error(`丁目の範囲を読めない: ${name}`);
    for (let i = a; i <= b; i++) out.add(i);
  }
  return [...out];
}

const MAX_BARE_CHOME = 30;

// 地区の名前 → { stem: 丁目より前の町名, chome: 丁目の一覧か null, partial: 町の一部だけか }
export function parseAreaName(name) {
  const paren = /[（(]/.test(name);
  // 「こま武蔵台（1〜3丁目）」のように、括弧の中身が丁目だけなら丁目として読む
  const inner = normalizePlace(name.match(/[（(]([^）)]*)/)?.[1] ?? '').match(/^([\d~・]+)丁目$/);
  const base = normalizePlace(name.replace(/[（(].*$/, '')).replace(/の一部$/, '');
  // 「岡津町1500〜3200番地台」のように番地で区切った区分は、番地の前までを町名にする
  const lot = !inner && base.match(/^(.*?[^\d~・])\d[\d~・-]*番/);
  if (lot && !/丁目/.test(base)) return { stem: lot[1], chome: null, partial: true };
  const m = inner ? [null, base, inner[1], ''] : base.match(/^(.*?[^\d~・])([\d~・]+)(?:丁目(.*))?$/);
  const partial = (paren && !inner) || /一部/.test(name) || Boolean(m?.[3]);
  // 「上郷町1〜199の一部」のように「丁目」と書かれていない大きな数は番地。丁目としては読まない
  if (m && m[3] === undefined && Math.max(...m[2].split(/[~・]/).map(Number)) > MAX_BARE_CHOME) {
    return { stem: m[1], chome: null, partial: true };
  }
  return { stem: m ? m[1] : base, chome: m ? chomeList(m[2], name) : null, partial };
}

// 注記が「町の一部だけ」を表しているか (「7の一部」「1〜6番」「…を除く」など)
const PARTIAL_NOTE = /一部|除く|番|から/;

// 政令指定都市の区。地区の注記 (仙台市)、コース名 (相模原市)、コースの記号 (横浜市・川崎市の「aoba-1」) のどれかから分かる
const wardOf = (wards, { slug, name }, note) => wards.find(({ ward, roma }) => String(note ?? '').startsWith(ward)
  || name.startsWith(ward) || slug.replace(/[-\d].*$/, '') === roma)?.ward;

// ics/<handle>/courses.json の courses → 索引。値が無い項目は書かない。
// wards は政令指定都市の区の一覧 [{ ward: '青葉区', roma: 'aoba' }]
export function buildPlaces(courses, wards = []) {
  return {
    courses: courses.map(({ slug, course, name }) => ({ slug, course, name })),
    areas: courses.flatMap((course) => course.areas.map(([name, yomi, note]) => {
      const { slug } = course;
      const ward = wardOf(wards, course, note);
      const { stem, chome, partial } = parseAreaName(name);
      const y = normalizePlace(yomi).replace(/[\d\-~・]+$/, '');
      return {
        name, slug, stem,
        ...(ward ? { ward } : {}),
        ...(chome ? { chome } : {}),
        ...(y && y !== stem ? { yomi: y } : {}),
        ...(partial || PARTIAL_NOTE.test(note) ? { partial: true } : {}),
        ...(note ? { note } : {}),
      };
    })),
  };
}

// 利用者の言った町名を分ける。「石瀬123」の 123 は丁目とは限らないが、丁目の一覧がある町では丁目として照らす
function parseQuery(text) {
  const q = normalizePlace(text);
  const m = q.match(/^(.*?)(\d+)/);
  return m ? { stem: m[1], n: Number(m[2]) } : { stem: q, n: null };
}

// 索引を町名で引く。
//   how: 'exact' 町名 (または読み) が合った / 'near' 似た名前だけ / 'none' 見つからない
//   hits: 合った areas (コース名そのもので合ったときは { name, slug })
// 'exact' でも hits の slug が複数なら、収集日の違う地区に分かれている。引く側は決めずに利用者に聞く。
export function searchPlaces(places, text) {
  const q = parseQuery(text);
  const { courses, areas } = places;
  const whole = normalizePlace(text);
  // 候補の名前をそのまま言われたとき (「五福3区」「福岡町荒屋敷（表元町）」)
  // 「日野4丁目」は、「日野3・4丁目」が別のコースにもあるので、ここでは決めずに下で丁目を照らす
  const plainChome = /^\D+[\d~・]+(丁目)?$/.test(whole);
  const own = /[（(]/.test(text) ? areas.filter((a) => normalizePlace(a.name) === whole)
    : q.n === null || plainChome ? []
      : areas.filter((a) => a.stem.startsWith(q.stem) && (a.stem === whole || normalizePlace(a.name) === whole));
  if (own.length) return { how: 'exact', hits: own };
  // 「五福」と言われたら、五福1区・五福2区… も同じ町の中の区分として一緒に返す。数まで言われたら、その数の区分だけ
  const startsWithPart = (long, short) => long.startsWith(short) && /^\d/.test(long.slice(short.length));
  const isPart = (a) => (q.n === null ? startsWithPart(a.stem, q.stem)
    : /\d/.test(a.stem) && whole.startsWith(a.stem) && !/^\d/.test(whole.slice(a.stem.length)));
  const same = q.stem || q.n !== null ? areas.filter((a) => (q.stem && (a.stem === q.stem || a.yomi === q.stem)) || isPart(a)) : [];
  if (same.length) {
    const hits = same.filter((a) => q.n === null || !a.chome || a.chome.includes(q.n));
    if (hits.length) return { how: 'exact', hits };
  }
  // 名前の途中に数が入る区分 (「永山7条・8条の2丁目から21丁目」) は、名前全体で照らす
  const full = whole ? areas.filter((a) => normalizePlace(a.name) === whole) : [];
  if (full.length) return { how: 'exact', hits: full };
  if (same.length) return { how: 'near', hits: same }; // 町名は合うが、その丁目が一覧に無い
  const named = courses.filter((c) => whole && (normalizePlace(c.name) === whole || normalizePlace(c.course) === whole));
  if (named.length) return { how: 'exact', hits: named.map((c) => ({ name: c.name || c.course, slug: c.slug })) };
  // 政令指定都市で区の名前が付いている (「青葉区木町」「若林区六丁目字…」)
  const ward = whole.match(/^(\D+?区)(.+)$/)?.[1];
  if (ward) {
    const r = searchPlaces(places, whole.slice(ward.length));
    // 同じ町名がほかの区にもある (横浜市の末広町は鶴見区と中区)。区が違うと分かるものは、決めずに候補として返す
    const inWard = r.hits.filter((a) => !a.ward || a.ward === ward);
    if (inWard.length) return { how: r.how, hits: inWard };
    if (r.hits.length) return { how: 'near', hits: r.hits };
  }
  if (!q.stem) return { how: 'none', hits: [] };
  const long = q.stem.length >= 2;
  const hits = areas.filter((a) => a.stem.startsWith(q.stem)
    || (a.stem.length >= 2 && q.stem.startsWith(a.stem))
    || (long && (a.stem.includes(q.stem) || a.yomi?.startsWith(q.stem))));
  return { how: hits.length ? 'near' : 'none', hits };
}

// 引いた結果の分類。'ok' 1 コースに決まる / 'confirm' 決まるが町の一部だけの日程 / 'split' 複数のコース / 'near' / 'none'
export function placeStatus({ how, hits }) {
  if (how !== 'exact') return how;
  if (new Set(hits.map((a) => a.slug)).size > 1) return 'split';
  return hits.every((a) => a.partial) ? 'confirm' : 'ok';
}
