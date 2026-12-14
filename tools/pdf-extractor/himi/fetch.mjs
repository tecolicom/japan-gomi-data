// 氷見市の一次ソースを cache/ へ取得する (日程表 PDF・ABR 富山県版)。
//
// 市のサイトに届かない環境 (クラウドの作業環境はプロキシが拒否する) では日程表 PDF の取得に失敗する。
// そのときは、届く環境で取得して municipalities/toyama/himi/research/ に置いた現物を使う
// (verify.mjs が research/ か cache/ のどちらかにある PDF を照合する)。
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { cachedFetch } from '../../_lib/fetch.mjs';
import { downloadAbr } from '../../_lib/abr.mjs';
import { SCHEDULE_PDF, CACHE, FILES } from './sources.mjs';

const force = process.argv.includes('--force');

try {
  const buf = await cachedFetch(SCHEDULE_PDF, join(CACHE, FILES.schedule), { encoding: null, force });
  console.log(`fetched: ${FILES.schedule} (${buf.length} bytes, sha256:${createHash('sha256').update(buf).digest('hex')})`);
} catch (e) {
  console.warn(`日程表 PDF を取得できない (${e.message})。research/ の現物を使う`);
}
const { source } = await downloadAbr({ pref: '16', cacheDir: CACHE, force });
console.log(`ABR 富山県版: ${source}`);
