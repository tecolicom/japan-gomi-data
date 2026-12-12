// 片品村の一次ソースを cache/ へ取得する
// (日程表 PDF・広報 12 月号・内閣府の祝日 CSV・照合用の一般廃棄物処理実施計画・ABR)。
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { cachedFetch } from '../../_lib/fetch.mjs';
import { downloadAbr } from '../../_lib/abr.mjs';
import { SCHEDULE_PDF, YEAREND_PDF, HOLIDAY_CSV, JISSHI_PDF, CACHE, FILES } from './sources.mjs';

const force = process.argv.includes('--force');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

for (const [url, file] of [
  [SCHEDULE_PDF, FILES.schedule],
  [YEAREND_PDF, FILES.yearend],
  [HOLIDAY_CSV, FILES.holiday],
  [JISSHI_PDF, FILES.jisshi],
]) {
  const buf = await cachedFetch(url, join(CACHE, file), { encoding: null, force });
  const sha = createHash('sha256').update(buf).digest('hex');
  console.log(`fetched: ${file} (${buf.length} bytes, sha256:${sha})`);
  await sleep(300);
}
const { source } = await downloadAbr({ pref: '10', cacheDir: CACHE, force });
console.log(`ABR 群馬県版: ${source}`);
