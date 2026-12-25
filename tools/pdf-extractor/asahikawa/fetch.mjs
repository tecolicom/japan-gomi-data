// 旭川市の一次ソースを cache/ へ取得する
// (カレンダーのページ・A2 年間版 PDF 22 本・月別のページ・A4 月別 PDF 96 本・ABR 北海道版)。
// 使い方: node fetch.mjs [--force]
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { cachedFetch } from '../../_lib/fetch.mjs';
import { writeAbrTownJson } from '../../_lib/abr.mjs';
import {
  CACHE, INDEX_URL, MONTHLY_URL, A2_URL, MONTHLY_PDF_URL, PATTERNS, MONTHLY_PATTERNS, a2File, monthlyFile,
} from './sources.mjs';

const force = process.argv.includes('--force');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha = (buf) => createHash('sha256').update(buf).digest('hex').slice(0, 16);

const index = await cachedFetch(INDEX_URL, join(CACHE, 'p005710.html'), { encoding: 'utf-8', force });
for (const pat of PATTERNS) {
  for (const side of ['t', 'b']) {
    const file = a2File(pat, side);
    if (!index.includes(`p005710_d/fil/${file}`)) throw new Error(`カレンダーのページに ${file} へのリンクが無い (差し替わった?)`);
    const buf = await cachedFetch(A2_URL(pat, side), join(CACHE, file), { encoding: null, force });
    console.log(`fetched: ${file} (${buf.length} bytes, sha256:${sha(buf)})`);
    if (force) await sleep(300);
  }
}
const monthly = await cachedFetch(MONTHLY_URL, join(CACHE, 'p005911.html'), { encoding: 'utf-8', force });
for (const pat of MONTHLY_PATTERNS) {
  for (let m = 1; m <= 12; m++) {
    const file = monthlyFile(pat, m);
    if (!monthly.includes(`p005911_d/fil/${file}`)) throw new Error(`月別のページに ${file} へのリンクが無い`);
    await cachedFetch(MONTHLY_PDF_URL(pat, m), join(CACHE, 'monthly', file), { encoding: null, force });
    if (force) await sleep(200);
  }
}
console.log(`fetched: 月別 PDF ${MONTHLY_PATTERNS.length * 12} 本`);
await writeAbrTownJson({ pref: '01', lgPrefix: '012041', cacheDir: CACHE, force, label: '旭川市' });
