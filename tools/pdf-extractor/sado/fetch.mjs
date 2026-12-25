// 佐渡市の一次ソースを cache/ へ取得する。使い方: node fetch.mjs [--force]
// 案内ページの地区の表から、地区ごとの PDF のリンクを見つける。
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { cachedFetch } from '../../_lib/fetch.mjs';
import { writeAbrTownJson } from '../../_lib/abr.mjs';
import { CACHE, INDEX_URL, pdfFile } from './sources.mjs';
import { parseIndex } from './parse.mjs';

const force = process.argv.includes('--force');
const html = await cachedFetch(INDEX_URL, join(CACHE, 'index.html'), { encoding: 'utf-8', force });
for (const d of parseIndex(html)) {
  const buf = await cachedFetch(d.url, join(CACHE, pdfFile(d.pdfId)), { encoding: null, force });
  console.log(`fetched: ${d.name} ${pdfFile(d.pdfId)} (${buf.length} bytes, sha256:${createHash('sha256').update(buf).digest('hex').slice(0, 16)})`);
}
await writeAbrTownJson({ pref: '15', lgPrefix: '15224', cacheDir: CACHE, force, label: '佐渡市' });
