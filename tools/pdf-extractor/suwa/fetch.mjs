// 諏訪市の一次ソースを cache/ へ取得する。使い方: node fetch.mjs [--force]
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { cachedFetch } from '../../_lib/fetch.mjs';
import { CACHE, INDEX_URL, PDF_URL, PDF_FILE } from './sources.mjs';

const force = process.argv.includes('--force');
const html = await cachedFetch(INDEX_URL, join(CACHE, 'index.html'), { encoding: 'utf-8', force });
if (!html.includes(new URL(PDF_URL).pathname)) throw new Error(`案内ページに ${PDF_URL} へのリンクが無い (差し替わった?)`);
const buf = await cachedFetch(PDF_URL, join(CACHE, PDF_FILE), { encoding: null, force });
console.log(`fetched: ${PDF_FILE} (${buf.length} bytes, sha256:${createHash('sha256').update(buf).digest('hex').slice(0, 16)})`);
