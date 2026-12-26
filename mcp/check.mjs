// 窓口の答えを、配信する .ics の中身と全コース・全日で突き合わせる。先に npm run build:ics。
//   node mcp/check.mjs          手元の ics/ で全部
//   node mcp/check.mjs --live   公開中のファイルを読んで、町名からその日のごみまでを数件
import { readFileSync, readdirSync } from 'node:fs';
import { answerDay, findPlace, getSchedule } from './gomi.mjs';
import { ICS_DIR, readIcs } from './read-ics.mjs';

const addDays = (iso, n) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10);
let failures = 0;
const fail = (message) => { if (failures++ < 10) console.error(`✗ ${message}`); };

// .ics → { 日付: 品目の文字列 } と、確認できていない区間
function parseIcs(text) {
  const days = {};
  const unknown = [];
  for (const event of text.split('BEGIN:VEVENT').slice(1)) {
    const day = (key) => event.match(new RegExp(`${key};VALUE=DATE:(\\d{4})(\\d\\d)(\\d\\d)`)).slice(1).join('-');
    const title = event.match(/SUMMARY:(.*)/)[1].trim();
    if (title.startsWith('⚠')) unknown.push([day('DTSTART'), day('DTEND')]);
    else days[day('DTSTART')] = title.replace(/^🗑 /, '').replace(/\\(.)/g, '$1');
  }
  return { days, unknown };
}

async function checkAll() {
  const counts = {};
  const { cities } = await readIcs('cities.json');
  let areas = 0;
  let courses = 0;
  for (const { handle, name } of cities) {
    for (const file of readdirSync(ICS_DIR + handle).filter((f) => f.endsWith('.ics'))) {
      courses++;
      const want = parseIcs(readFileSync(`${ICS_DIR}${handle}/${file}`, 'utf8'));
      const cal = await readIcs(`${handle}/${file.replace('.ics', '.json')}`);
      const dates = [...Object.keys(want.days), ...want.unknown.map(([from]) => from)].sort();
      const [from, to] = [addDays(dates[0], -40), addDays(dates.at(-1), 40)];
      for (let d = from; d <= to; d = addDays(d, 1)) {
        const got = answerDay(cal, d, '2000-01-01');
        counts[got.status] = (counts[got.status] ?? 0) + 1;
        const expected = want.days[d] !== undefined ? 'collection'
          : want.unknown.some(([a, b]) => a <= d && d < b) ? 'unknown' : null;
        const ok = expected ? got.status === expected : ['none', 'out_of_range'].includes(got.status);
        if (!ok || (expected === 'collection' && got.items.join('、') !== want.days[d])) fail(`${handle}/${file} ${d}: ${got.status} ${got.items} (.ics は ${want.days[d] ?? expected})`);
        if (!got.say || /undefined|null/.test(got.say)) fail(`${handle}/${file} ${d}: 文がおかしい「${got.say}」`);
      }
    }
    // 一覧にある地区の名前をそのまま言えば、その地区が候補に入る
    for (const area of (await readIcs(`${handle}/places.json`)).areas) {
      areas++;
      const got = await findPlace(async (p) => (p === 'cities.json' ? { cities } : cache(p)), { city: name, area: (area.ward ?? '') + area.name });
      const ids = got.id ? [got.id] : got.candidates.map((c) => c.id);
      if (!ids.includes(`${handle}/${area.slug}`) && !(got.total > got.candidates?.length)) fail(`${name} ${area.name}: ${got.status}`);
    }
  }
  console.log(`${courses} コース、延べ ${Object.values(counts).reduce((a, b) => a + b, 0)} 日`, counts);
  console.log(`${areas} 地区を名前で検索`);
}
const memo = new Map();
const cache = async (path) => { if (!memo.has(path)) memo.set(path, await readIcs(path)); return memo.get(path); };

async function checkLive() {
  const base = 'https://tecolicom.github.io/japan-gomi-data/ics/';
  const read = async (path) => {
    const res = await fetch(base + path);
    if (!res.ok) throw new Error(`${res.status} ${path}`);
    return res.json();
  };
  for (const [city, area, want] of [['飯能市', '南町', 'hanno/a2'], ['高岡市', '石瀬', 'takaoka/1'], ['横浜市', '青葉区青葉台1丁目', 'yokohama/aoba6']]) {
    const place = await findPlace(read, { city, area });
    if (place.id !== want) { fail(`${city} ${area}: ${place.status} ${place.id}`); continue; }
    const answer = await getSchedule(read, { id: place.id }, Date.now());
    console.log(`${city} ${area} (${place.id}): ${answer.say}`);
  }
}

await (process.argv.includes('--live') ? checkLive() : checkAll());
if (failures) { console.error(`✗ 食い違い ${failures} 件`); process.exit(1); }
console.log('✓ 食い違いなし');
