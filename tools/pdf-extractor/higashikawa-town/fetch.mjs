// 東川町の一次ソースを cache/ へ取得する
// (町のごみのページ・収集日一覧 PDF・ごみ分別一覧 PDF・内閣府の祝日 CSV・ABR 北海道版)。
// 使い方: node fetch.mjs [--force]
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { cachedFetch } from '../../_lib/fetch.mjs';
import { writeAbrTownJson } from '../../_lib/abr.mjs';
import { CACHE, FILES, INDEX_URL, SCHEDULE_PDF, BUNBETSU_PDF, HOLIDAY_CSV } from './sources.mjs';

const force = process.argv.includes('--force');
const html = await cachedFetch(INDEX_URL, join(CACHE, FILES.index), { encoding: 'utf-8', force });
for (const [url, file] of [[SCHEDULE_PDF, FILES.schedule], [BUNBETSU_PDF, FILES.bunbetsu]]) {
  const path = new URL(url).pathname;
  if (!html.includes(path)) throw new Error(`町のページに ${path} へのリンクが無い (差し替わった?)`);
  const buf = await cachedFetch(url, join(CACHE, file), { encoding: null, force });
  console.log(`fetched: ${file} (${buf.length} bytes, sha256:${createHash('sha256').update(buf).digest('hex')})`);
}
const hol = await cachedFetch(HOLIDAY_CSV, join(CACHE, FILES.holiday), { encoding: null, force });
console.log(`fetched: ${FILES.holiday} (${hol.length} bytes)`);
await writeAbrTownJson({ pref: '01', lgPrefix: '014583', cacheDir: CACHE, force, label: '東川町' });
