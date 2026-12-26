// 町名の索引がどれだけ引けるかを測る。デジタル庁の町字の一覧 (ABR 同梱版) にある今の町名を
// 「利用者が言う町名」とみなし、収録済みの市区町村で 1 件ずつ引いて、結果を数える。
// 使い方: npm run build:ics のあと node scripts/check-places.mjs [--kana] [--miss <handle>]
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readAbrBundle } from '../tools/_lib/abr.mjs';
import { placeStatus, searchPlaces } from '../tools/_lib/places.mjs';

const ICS = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'ics');
const readJson = (p) => JSON.parse(readFileSync(join(ICS, p), 'utf8'));
const kana = process.argv.includes('--kana');
const missOf = process.argv.includes('--miss') ? process.argv[process.argv.indexOf('--miss') + 1] : null;
const LABEL = {
  ok: '1 コースに決まる', confirm: '決まるが町の一部だけの日程', split: '複数のコースに分かれる',
  near: '似た名前だけ', none: '見つからない',
};

const { cities } = readJson('cities.json');
const abr = new Map();
for (const pref of new Set(cities.map((c) => c.code.slice(0, 2)))) {
  for (const r of readAbrBundle(pref)) {
    // 廃止された町字と、小字だけの行は除く
    if (!r.oaza_cho || r.koaza || r.status_flg === '0' || r.ablt_date) continue;
    const key = pref + r.city;
    if (!abr.has(key)) abr.set(key, new Set());
    abr.get(key).add((kana ? r.oaza_cho_kana : r.ward + r.oaza_cho) + r.chome);
  }
}
const total = Object.fromEntries(Object.keys(LABEL).map((k) => [k, 0]));
const low = [];
for (const c of cities) {
  const places = readJson(`${c.handle}/places.json`);
  const names = [...(abr.get(c.code.slice(0, 2) + c.name) ?? [])];
  let found = 0;
  const miss = [];
  for (const name of names) {
    const status = placeStatus(searchPlaces(places, name));
    total[status]++;
    if (status === 'near' || status === 'none') miss.push(name); else found++;
  }
  if (found < names.length / 2) low.push(`${c.name} ${found}/${names.length}`);
  if (missOf === c.handle) console.log(`${c.name} で見つからない町名 (${miss.length}): ${miss.join('、')}`);
}
const n = Object.values(total).reduce((a, b) => a + b, 0);
console.log(`${kana ? '読み' : '町名'} ${n} 件`);
for (const [k, v] of Object.entries(total)) console.log(`  ${LABEL[k]}: ${v} (${((v / n) * 100).toFixed(1)}%)`);
console.log(`町名の半分も見つからない市区町村 (${low.length}): ${low.join('、')}`);
