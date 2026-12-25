// 入善町の一次ソース (地区別カレンダー PDF 12 本) を cache/ へ取得する。
//
// 町のサイトに届かない環境 (クラウドの作業環境はプロキシが拒否する) では取得に失敗する。
// そのときは、届く環境で取得して municipalities/toyama/nyuzen-town/research/ に置いた現物を使う
// (build.mjs が research/ か cache/ の PDF を SHA-256 で確かめて読む)。
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { cachedFetch } from '../../_lib/fetch.mjs';
import { DISTRICTS, CACHE } from './sources.mjs';

const force = process.argv.includes('--force');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

for (const { url, file } of DISTRICTS) {
  try {
    const buf = await cachedFetch(url, join(CACHE, file), { encoding: null, force });
    console.log(`fetched: ${file} (${buf.length} bytes, sha256:${createHash('sha256').update(buf).digest('hex')})`);
  } catch (e) {
    console.warn(`${file} を取得できない (${e.message})。research/ の現物を使う`);
  }
  await sleep(300);
}
