// 射水市の一次資料 (令和8年度 地区別カレンダー PDF 14 本) を research/ に取得する。
// 2026-12-14 時点で作業環境 (クラウド) からは市のサイト (opendata.city.imizu.toyama.jp) に接続できず、
// PDF は手元の Mac から取得して置いた。接続できる環境で取り直し、SHA-256 が sources.mjs の値と違えば知らせる (build も止まる)。
// 放生津地区② は配布名が「.pdf」、大島地区①・② は配布名が同じなので、research/ では付け替えた名前で置く (research/README.md)。
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { cachedFetch } from '../../_lib/fetch.mjs';
import { PDFS, RESEARCH } from './sources.mjs';

const force = process.argv.includes('--force');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let changed = 0;
for (const { file, sha256, url } of Object.values(PDFS)) {
  const buf = await cachedFetch(url, join(RESEARCH, file), { encoding: null, force });
  const sha = createHash('sha256').update(buf).digest('hex');
  const same = sha === sha256;
  if (!same) changed++;
  console.log(`${same ? 'same' : 'CHANGED'}: ${file} (${buf.length} bytes, sha256:${sha})`);
  await sleep(300);
}
if (changed) console.log(`${changed} 本が取得時と違う。行 → 地区の書き起こし (sources.mjs) と pdf-samples.json を見直してから sha256 を更新する`);
