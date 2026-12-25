// 五島市の一次ソースを cache/ へ取得する。使い方: node fetch.mjs [--force]
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { cachedFetch } from '../../_lib/fetch.mjs';
import { CACHE, INDEX_URL, PDF_BASE, PDF_FILES } from './sources.mjs';

const force = process.argv.includes('--force');
const html = await cachedFetch(INDEX_URL, join(CACHE, 'index.html'), { encoding: 'utf-8', force });
for (const f of PDF_FILES) {
  if (!html.includes(`./${f}.pdf`)) throw new Error(`案内ページに ${f}.pdf へのリンクが無い (差し替わった?)`);
  const buf = await cachedFetch(`${PDF_BASE}${f}.pdf`, join(CACHE, `${f}.pdf`), { encoding: null, force });
  console.log(`fetched: ${f}.pdf (${buf.length} bytes, sha256:${createHash('sha256').update(buf).digest('hex').slice(0, 16)})`);
}
