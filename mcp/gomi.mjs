// 町名 → 地区 → その日のごみ。配信中の静的ファイル (ics/) を読んで、読み上げられる短い文にする。
// 依存は町名の索引の引き方 (tools/_lib/places.mjs) だけで、Cloudflare にも Node にも依らない。
// read(path) は ics/ からの相対パスを受けて JSON を返す関数。無いファイルなら null を返す。
import { normalizePlace, placeStatus, searchPlaces } from '../tools/_lib/places.mjs';

// 利用者の側で直せる誤り。message はそのまま返してよい
export class InputError extends Error {}

// ---- 市区町村を探す ----
const CITY_SUFFIX = /[市区町村]$/;
const YOMI_SUFFIX = /(し|く|まち|ちょう|むら|そん)$/;
export async function findCity(read, text) {
  const { cities } = await read('cities.json');
  const q = normalizePlace(text);
  if (!q) return { hits: [], rest: '' };
  const strip = (c) => { const p = normalizePlace(c.pref); return q.startsWith(p) ? q.slice(p.length) : q; };
  // 「横浜市青葉区青葉台」のように続きがあれば、残りは町名として返す
  const full = cities.filter((c) => strip(c).startsWith(normalizePlace(c.name)));
  if (full.length) return { hits: full, rest: strip(full[0]).slice(normalizePlace(full[0].name).length) };
  const bare = cities.filter((c) => {
    const yomi = normalizePlace(c.yomi);
    return c.handle === q || [normalizePlace(c.name).replace(CITY_SUFFIX, ''), yomi, yomi.replace(YOMI_SUFFIX, '')].includes(strip(c));
  });
  return { hits: bare, rest: '' };
}

// ---- 地区を探す ----
const MAX_CANDIDATES = 8;
// status:
//   ok              1 つに決まった
//   confirm         決まったが、町の一部だけの日程。場所が合っているか利用者に確かめる
//   ambiguous       候補が複数、または似た名前だけ。利用者に選んでもらう
//   need_area / area_not_found / city_not_found
export async function findPlace(read, { city, area = '' }) {
  const { hits, rest } = await findCity(read, city);
  if (!hits.length) return { status: 'city_not_found', say: `${city}の日程は、まだ収録されていません。`, candidates: [] };
  if (hits.length > 1) {
    const names = hits.map((c) => c.pref + c.name);
    return { status: 'ambiguous', say: `${names.join('と')}があります。どちらですか。`, candidates: names.map((name) => ({ city: name })) };
  }
  const [town] = hits;
  const places = await read(`${town.handle}/places.json`);
  const { courses } = places;
  const nameOf = new Map(courses.map((c) => [c.slug, c.name || c.course]));
  const show = (a) => ({
    id: `${town.handle}/${a.slug}`, area: (a.ward ?? '') + a.name, course: nameOf.get(a.slug), ...(a.note ? { note: a.note } : {}),
  });
  const base = { city: town.name, official_url: town.official_url, ...(town.notices ? { notices: town.notices } : {}) };
  const wanted = `${rest}${area}`;
  if (!wanted && courses.length > 1) return { status: 'need_area', ...base, say: `${town.name}のどの町ですか。`, candidates: [] };

  const found = wanted ? searchPlaces(places, wanted)
    : { how: 'exact', hits: [{ slug: courses[0].slug, name: nameOf.get(courses[0].slug) }] };
  const status = placeStatus(found);
  const candidates = found.hits.slice(0, MAX_CANDIDATES).map(show);
  const top = candidates.slice(0, 3).map((c) => c.area).join('、');
  if (status === 'ok') return { status, ...base, ...candidates[0], say: `${town.name}の${candidates[0].area}ですね。` };
  if (status === 'confirm') {
    return { status, ...base, ...candidates[0], say: `${town.name}の「${candidates[0].area}」の日程が見つかりました。町の一部だけの日程なので、場所が合っているか確かめてください。` };
  }
  if (status === 'split' || status === 'near') {
    return {
      status: 'ambiguous', ...base, total: found.hits.length, candidates,
      say: status === 'split' ? `${town.name}の${wanted}は、場所によって収集日が違います。${top}のどれですか。`
        : `同じ名前の町は見つかりませんでした。近いのは、${top}です。`,
    };
  }
  // 町名が載っていない自治体 (「A地区」だけなど) では、地区の一覧を見せる
  if (courses.length <= MAX_CANDIDATES) {
    const names = courses.map((c) => nameOf.get(c.slug));
    return {
      status: 'area_not_found', ...base, candidates: courses.map((c) => show({ slug: c.slug, name: nameOf.get(c.slug) })),
      say: `${town.name}は、${names.slice(0, 4).join('、')}${names.length > 4 ? 'など' : ''}に分かれています。どこに入るか分かりますか。`,
    };
  }
  return { status: 'area_not_found', ...base, candidates: [], say: `${town.name}に「${wanted}」が見つかりません。別の言い方か、読みがなで教えてください。` };
}

// ---- 日付 ----
const DAY_MS = 864e5;
const WEEKDAY = '日月火水木金土';
const toUtc = (iso) => new Date(`${iso}T00:00:00Z`);
const addDays = (iso, n) => new Date(toUtc(iso).getTime() + n * DAY_MS).toISOString().slice(0, 10);
const weekday = (iso) => WEEKDAY[toUtc(iso).getUTCDay()];
const spoken = (iso) => `${Number(iso.slice(5, 7))}月${Number(iso.slice(8))}日${weekday(iso)}曜日`;
// 日本時間の今日。日本には夏時間が無いので、9 時間ずらすだけでよい
export const todayInJapan = (now) => new Date(now + 9 * 36e5).toISOString().slice(0, 10);
export function resolveDate(text, now) {
  const today = todayInJapan(now);
  if (!text || text === 'today') return today;
  if (text === 'tomorrow') return addDays(today, 1);
  if (/^\d{4}-\d\d-\d\d$/.test(text) && !Number.isNaN(toUtc(text).getTime()) && addDays(text, 0) === text) return text;
  throw new InputError('date は today、tomorrow、YYYY-MM-DD のどれかで指定してください');
}
// 「2026-04--2027-03」→ 最初の日と最後の日
function periodRange(cal) {
  const [from, to] = cal.period.split('--');
  const [y, m] = to.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  // period は新しい版の期間だけを表す。前の版の日付も入っているときは、そこから答えられる
  const first = [`${from}-01`, ...Object.keys(cal.days).slice(0, 1)].sort()[0];
  return { first, last };
}

// ---- その日のごみ ----
// 読み上げでは、括弧の中の説明を省く。「その他（不燃）」は省くと意味が消えるので「その他の不燃」と読む
const plain = (label) => (label.startsWith('その他') ? label.replace(/[（(]/g, 'の').replace(/[）)]/g, '')
  : label.replace(/\s*[（(].*?[）)]/g, ''));
function sayItems(cal, cats) {
  let rest = cats;
  const names = [];
  // 自治体がまとめて呼ぶ名前 (「資源ごみ」など) があり、全部そろう日は、その名前で読む。
  // 「第n曜ごみ」のような表の上だけの名前は使わない
  for (const g of cal.groups ?? []) {
    if (/第n/.test(g.label) || !g.members.every((c) => rest.includes(c))) continue;
    names.push(plain(g.label));
    rest = rest.filter((c) => !g.members.includes(c));
  }
  return [...new Set([...rest.map((c) => plain(cal.labels[c].label)), ...names])].join('と');
}

// status:
//   collection    収集がある
//   none          日程表に収集がない (closed: true なら、休みと書かれている日)
//   unknown       収集があるか確認できていない。「収集なし」と言い換えてはいけない
//   out_of_range  日程の期間の外。同じく「収集なし」ではない
export function answerDay(cal, date, today) {
  const { first, last } = periodRange(cal);
  const when = (date === today ? '今日、' : date === addDays(today, 1) ? '明日、' : '') + spoken(date);
  const unknownAt = (d) => (cal.unknown ?? []).find((u) => u.from <= d && d <= u.to);
  const labels = (d) => cal.days[d].map((c) => cal.labels[c].label);
  const head = { date, weekday: weekday(date), valid_until: last };
  if (date < first || date > last) {
    return { status: 'out_of_range', ...head, items: [], say: `${when}の日程は、まだデータがありません。${cal.city}の案内を見てください。` };
  }
  const unknown = unknownAt(date);
  if (unknown && !cal.days[date]) {
    return { status: 'unknown', ...head, items: [], reason: unknown.reason, say: `${when}は、収集があるかどうか確認できていません。${cal.city}の案内を見てください。` };
  }
  let next = null;
  let skippedUnknown = false; // 次の収集日までの間に、確認できていない日がある
  for (let d = addDays(date, 1); d <= last && !next; d = addDays(d, 1)) {
    if (cal.days[d]) next = d; else if (unknownAt(d)) skippedUnknown = true;
  }
  const nextField = next ? { next: { date: next, items: labels(next) } } : {};
  if (cal.days[date]) {
    return {
      status: 'collection', ...head, items: labels(date), ...nextField,
      ...(unknown ? { partly_unknown: unknown.reason } : {}),
      say: `${when}は、${sayItems(cal, cal.days[date])}の日です。${unknown ? `ほかの収集があるかどうかは確認できていません。${cal.city}の案内を見てください。` : ''}`,
    };
  }
  const closed = (cal.closed ?? []).includes(date);
  return {
    status: 'none', ...head, items: [], ...(closed ? { closed } : {}), ...nextField,
    say: `${when}は、${closed ? '収集が休みです。' : '日程表では収集がありません。'}`
      + (next ? `${skippedUnknown ? '次に確認できている収集は' : '次は'}、${spoken(next)}、${sayItems(cal, cal.days[next])}です。` : ''),
  };
}

const MAX_DAYS = 14;
export async function getSchedule(read, { id, date, days = 1 }, now) {
  const cal = /^[a-z0-9-]+\/[a-z0-9-]+$/.test(id ?? '') ? await read(`${id}.json`) : null;
  if (!cal?.period) throw new InputError('その id の日程はありません。find_place が返した id を渡してください');
  const n = Number(days);
  if (!Number.isInteger(n) || n < 1 || n > MAX_DAYS) throw new InputError(`days は 1 から ${MAX_DAYS} の整数で指定してください`);
  const today = todayInJapan(now);
  const first = resolveDate(date, now);
  const answers = Array.from({ length: n }, (_, i) => answerDay(cal, addDays(first, i), today));
  const head = { id, city: cal.city, course: cal.course_name_ja || cal.course };
  if (n === 1) return { ...head, ...answers[0], source_url: cal.source_url };
  const spokenDays = answers.filter((a) => a.status !== 'none' || a.closed).map((a) => (a.closed ? `${spoken(a.date)}は、収集が休みです。` : a.say));
  return { ...head, say: spokenDays.join('') || `${n}日間、日程表では収集がありません。`, days: answers, source_url: cal.source_url };
}
