// 町名からコースを引くための索引を作る。build-ics.mjs の後に動かす (ics/<handle>/courses.json を読む)。
// 出力: ics/cities.json (収録している市区町村の一覧) と ics/<handle>/places.json (町ごとの索引)。
// 名前をそろえる計算をここで済ませておくので、引く側は小さなファイルを 2 つ読んで照らすだけでよい。
import { readFileSync, readdirSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as yamlParse } from 'yaml';
import { kata2hira, readAbrBundle } from '../tools/_lib/abr.mjs';
import { buildPlaces } from '../tools/_lib/places.mjs';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const OUT = join(ROOT, 'ics');
const isDir = (p) => statSync(p).isDirectory();

// 市区町村名の読みと、政令指定都市の区。ABR の同梱版から引く
const abr = new Map();
function cityInfo(code, name) {
  const pref = code.slice(0, 2);
  if (!abr.has(pref)) {
    const byCity = new Map();
    for (const r of readAbrBundle(pref)) {
      if (!byCity.has(r.city)) byCity.set(r.city, { yomi: kata2hira(r.city_kana), wards: new Map() });
      if (r.ward) byCity.get(r.city).wards.set(r.ward, r.ward_roma.toLowerCase().replace(/-ku$/, ''));
    }
    abr.set(pref, byCity);
  }
  const info = abr.get(pref).get(name);
  if (!info) throw new Error(`ABR に市区町村名が無い: ${code} ${name}`);
  return { yomi: info.yomi, wards: [...info.wards].map(([ward, roma]) => ({ ward, roma })) };
}

const cities = [];
let areaCount = 0;
const muniDir = join(ROOT, 'municipalities');
for (const pref of readdirSync(muniDir).filter((p) => isDir(join(muniDir, p)))) {
  for (const handle of readdirSync(join(muniDir, pref))) {
    const coursesPath = join(OUT, handle, 'courses.json');
    if (!existsSync(coursesPath)) continue; // 調査のみ (未収録)
    const meta = yamlParse(readFileSync(join(muniDir, pref, handle, 'meta.yaml'), 'utf8'));
    const { courses: listed, undetermined = [] } = JSON.parse(readFileSync(coursesPath, 'utf8'));
    // 曜日が決められない地区も、町名で引けるようにする (分かっている区分の日は、その slug の .json にある)
    const courses = [...listed, ...undetermined].sort((a, b) => a.course.localeCompare(b.course, 'ja', { numeric: true }));
    const { yomi, wards } = cityInfo(meta.code, meta.name_ja);
    const places = buildPlaces(courses, wards);
    areaCount += places.areas.length;
    writeFileSync(join(OUT, handle, 'places.json'), JSON.stringify({ city: meta.name_ja, handle, ...places }) + '\n');
    cities.push({
      handle, name: meta.name_ja, yomi, pref: meta.region_ja, code: meta.code,
      official_url: meta.source?.index_url || '',
      ...(meta.notices?.length ? { notices: meta.notices.map((n) => n.text ?? n) } : {}),
    });
  }
}
cities.sort((a, b) => a.code.localeCompare(b.code));
writeFileSync(join(OUT, 'cities.json'), JSON.stringify({ cities }) + '\n');
console.log(`places: ${cities.length} 自治体、${areaCount} 地区 → ics/cities.json、ics/<handle>/places.json`);
