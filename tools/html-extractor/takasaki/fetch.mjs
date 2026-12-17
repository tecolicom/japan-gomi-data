// 高崎市の一次ソースを cache/ へ取得する。使い方: node fetch.mjs [--force]
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { cachedFetch } from '../../_lib/fetch.mjs';
import { writeAbrTownJson } from '../../_lib/abr.mjs';
import { CACHE, TABLE_URL, SHINMACHI_URL, YEAREND_URL, HOLIDAY_URL, KAWARABAN_PAGE_URL, REGIONS } from './sources.mjs';

const force = process.argv.includes('--force');
const sha = (b) => createHash('sha256').update(b).digest('hex').slice(0, 16);

const pages = {};
for (const url of [TABLE_URL, SHINMACHI_URL, YEAREND_URL, HOLIDAY_URL, KAWARABAN_PAGE_URL]) {
  const file = url.split('/').pop();
  pages[file] = await cachedFetch(url, join(CACHE, file), { encoding: 'utf-8', force });
  console.log(`fetched: ${file} (${pages[file].length} 字)`);
}

// 一覧ページのリンク先が REGIONS と一致するか (版が変わったら止まる)
for (const [region, { kawaraban, calendar }] of Object.entries(REGIONS)) {
  for (const s of [kawaraban, calendar].filter(Boolean)) {
    if (!pages['2171.html'].includes(`/uploaded/attachment/${s.file}`)) throw new Error(`2171.html に ${region} の ${s.file} へのリンクが無い`);
    const buf = await cachedFetch(s.url, join(CACHE, s.file), { encoding: null, force });
    console.log(`fetched: ${s.file} ${region} (${buf.length} bytes, sha256:${sha(buf)})`);
  }
}

// 群馬県版フルセットから高崎市 (lg_code 102024) の町字だけを cache/abr-town.json へ
await writeAbrTownJson({ pref: '10', lgPrefix: '102024', cacheDir: CACHE, force, label: '高崎市' });
