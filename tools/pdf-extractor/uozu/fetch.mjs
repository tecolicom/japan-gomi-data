// 魚津市の一次ソースを cache/ へ取得する (地区別カレンダー PDF 11 本・住所と地区名の対照表・ABR 富山県版)。
//
// 市のサイトに届かない環境 (クラウドの作業環境はプロキシが拒否する) では PDF の取得に失敗する。
// そのときは、届く環境で取得して municipalities/toyama/uozu/research/ に置いた現物を使う
// (build.mjs が research/ か cache/ の PDF を SHA-256 で確かめて読む)。
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { cachedFetch } from '../../_lib/fetch.mjs';
import { downloadAbr } from '../../_lib/abr.mjs';
import { CALENDARS, TAISHO, CACHE } from './sources.mjs';

const force = process.argv.includes('--force');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

for (const { url, file } of [...CALENDARS, TAISHO]) {
  try {
    const buf = await cachedFetch(url, join(CACHE, file), { encoding: null, force });
    console.log(`fetched: ${file} (${buf.length} bytes, sha256:${createHash('sha256').update(buf).digest('hex')})`);
  } catch (e) {
    console.warn(`${file} を取得できない (${e.message})。research/ の現物を使う`);
  }
  await sleep(300);
}
const { source } = await downloadAbr({ pref: '16', cacheDir: CACHE, force });
console.log(`ABR 富山県版: ${source}`);
