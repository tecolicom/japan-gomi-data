// 仙台市の一次ソースを cache/ へ取得する (区別の収集曜日一覧 HTML・PDF、年末年始のお知らせ、品目ごとの出し方)。
// 使い方: node fetch.mjs [--force]
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { cachedFetch } from '../../_lib/fetch.mjs';
import { CACHE, INDEX_URL, WARDS, wardHtmlUrl, wardPdfUrl, YEAREND_URL, RULE_PAGES } from './sources.mjs';

const force = process.argv.includes('--force');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const index = await cachedFetch(INDEX_URL, join(CACHE, 'ichiran.html'), { encoding: 'utf-8', force });
for (const w of WARDS) {
  if (!index.includes(`yobi/${w.html}`) || !index.includes(`documents/${w.pdf}`)) throw new Error(`一覧ページに ${w.ward} のリンクが無い (差し替わった?)`);
}
const list = [
  ...WARDS.flatMap((w) => [[wardHtmlUrl(w), w.html], [wardPdfUrl(w), w.pdf]]),
  [YEAREND_URL, 'nenmatu.html'],
  ...RULE_PAGES.map((p) => [p.url, p.file]),
];
for (const [url, file] of list) {
  const buf = await cachedFetch(url, join(CACHE, file), { encoding: null, force });
  console.log(`fetched: ${file} (${buf.length} bytes, sha256:${createHash('sha256').update(buf).digest('hex').slice(0, 16)})`);
  await sleep(200);
}
