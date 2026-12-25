// 黒部市の一次ソース (地区別カレンダー PDF 15 本) を cache/ へ用意する。
//   node fetch.mjs [--force]          市のサイトから取る
//   node fetch.mjs --from-research    municipalities/toyama/kurobe/research/ から写す
// 作業環境によっては市のサイトに届かない (2026-12-14 のクラウド環境はプロキシで 403)。
// そのときは research/ に置いた取得済みのファイル (取得日・出典は research/README.md) を使う。
// どちらの場合も、sources.mjs に書いた SHA-256 と違えば知らせる (build.mjs は違うと止まる)。
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cachedFetch } from '../../_lib/fetch.mjs';
import { writeAbrTownJson } from '../../_lib/abr.mjs';
import { CACHE, RESEARCH, INDEX_URL, DISTRICTS } from './sources.mjs';

const force = process.argv.includes('--force');
const fromResearch = process.argv.includes('--from-research');
const sha = (buf) => createHash('sha256').update(buf).digest('hex');
mkdirSync(CACHE, { recursive: true });

if (!fromResearch) {
  const index = await cachedFetch(INDEX_URL, join(CACHE, 'index.html'), { encoding: 'utf-8', force });
  for (const d of DISTRICTS) {
    if (!index.includes(`/attach/EDIT/050/${d.file}`)) throw new Error(`掲載ページに ${d.file} (${d.name}) へのリンクが無い (次の年度に差し替わった?)`);
  }
}
for (const d of DISTRICTS) {
  let buf;
  if (fromResearch) {
    copyFileSync(join(RESEARCH, d.file), join(CACHE, d.file));
    buf = readFileSync(join(CACHE, d.file));
  } else {
    buf = await cachedFetch(d.url, join(CACHE, d.file), { encoding: null, force });
  }
  const h = sha(buf);
  const mark = h === d.sha256 ? 'OK' : '!! sources.mjs の SHA-256 と違う (差し替わった?)';
  console.log(`${fromResearch ? 'copied' : 'fetched'}: ${d.file} ${d.name} (${buf.length} bytes, sha256:${h.slice(0, 16)}) ${mark}`);
}
// areas は地区名で、ABR の町字とは対応させていない (build.mjs)。ほかの自治体と同じく cache に置いておく
await writeAbrTownJson({ pref: '16', lgPrefix: '16207', cacheDir: CACHE, force, label: '黒部市' });
