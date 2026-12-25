// 南砺市の一次資料 (地域別カレンダー PDF 7 本と福野地域の地区名一覧) を research/ に取得する。
// 2026-12-14 時点で作業環境 (クラウド) からは市のサイトに接続できず、PDF は手元の Mac から取得して置いた。
// 接続できる環境で取り直し、SHA-256 が sources.mjs の値と違えば知らせる (build も止まる)。
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { cachedFetch } from '../../_lib/fetch.mjs';
import { PDFS, FUKUNO_LIST, RESEARCH, urlOf } from './sources.mjs';

const force = process.argv.includes('--force');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let changed = 0;
for (const { file, sha256 } of [...Object.values(PDFS), FUKUNO_LIST]) {
  const buf = await cachedFetch(urlOf(file), join(RESEARCH, file), { encoding: null, force });
  const sha = createHash('sha256').update(buf).digest('hex');
  const same = sha === sha256;
  if (!same) changed++;
  console.log(`${same ? 'same' : 'CHANGED'}: ${file} (${buf.length} bytes, sha256:${sha})`);
  await sleep(300);
}
if (changed) console.log(`${changed} 本が取得時と違う。地区の表の書き起こし (sources.mjs) を見直してから sha256 を更新する`);
