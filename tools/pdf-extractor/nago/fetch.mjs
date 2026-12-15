// 名護市の一次ソースを cache/ へ取得する (ハンドブック PDF・案内ページ・年末年始のお知らせ・内閣府の祝日 CSV)。
// 使い方: node fetch.mjs [--force]
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { cachedFetch } from '../../_lib/fetch.mjs';
import { CACHE, FILES, INDEX_URL, HANDBOOK_URL, YEAREND_URL, HOLIDAY_CSV } from './sources.mjs';

const force = process.argv.includes('--force');
const html = await cachedFetch(INDEX_URL, join(CACHE, FILES.index), { encoding: 'utf-8', force });
if (!html.includes('file_contents/_9326_marked.pdf')) throw new Error('案内ページにハンドブック PDF へのリンクが無い (差し替わった?)');
for (const [url, file] of [[HANDBOOK_URL, FILES.handbook], [YEAREND_URL, FILES.yearend], [HOLIDAY_CSV, FILES.holiday]]) {
  const buf = await cachedFetch(url, join(CACHE, file), { encoding: null, force });
  console.log(`fetched: ${file} (${buf.length} bytes, sha256:${createHash('sha256').update(buf).digest('hex').slice(0, 16)})`);
}
