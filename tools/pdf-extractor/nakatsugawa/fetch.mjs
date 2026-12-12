// 中津川市の一次ソースを cache/ へ取得する。使い方: node fetch.mjs [--force]
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { cachedFetch } from '../../_lib/fetch.mjs';
import { writeAbrTownJson } from '../../_lib/abr.mjs';
import { CACHE, INDEX_URL, YEAREND_URL, PDF } from './sources.mjs';

const force = process.argv.includes('--force');
const html = await cachedFetch(INDEX_URL, join(CACHE, 'index.html'), { encoding: 'utf-8', force });
for (const { url, file } of Object.values(PDF)) {
  if (!html.includes(url.replace('https:', ''))) throw new Error(`案内ページに ${file} へのリンクが無い (差し替わった?)`);
  const buf = await cachedFetch(url, join(CACHE, file), { encoding: null, force });
  console.log(`fetched: ${file} (${buf.length} bytes, sha256:${createHash('sha256').update(buf).digest('hex').slice(0, 16)})`);
}
const ye = await cachedFetch(YEAREND_URL, join(CACHE, 'yearend.html'), { encoding: 'utf-8', force });
console.log(`fetched: yearend.html (${ye.length} 字)`);
await writeAbrTownJson({ pref: '21', lgPrefix: '21206', cacheDir: CACHE, force, label: '中津川市' });
