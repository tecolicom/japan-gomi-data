// 高岡市の一次ソースを cache/ へ用意する。
//   node fetch.mjs [--force]          市のサイトから取る
//   node fetch.mjs --from-research    municipalities/toyama/takaoka/research/ から写す
// 作業環境によっては市のサイトに届かない (2026-12-14 のクラウド環境はプロキシで 403)。
// そのときは research/ に置いた取得済みのファイル (取得日・出典は research/README.md) を使う。
// どちらの場合も、sources.mjs に書いた SHA-256 と違えば知らせる (build.mjs は違うと止まる)。
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cachedFetch } from '../../_lib/fetch.mjs';
import { writeAbrTownJson } from '../../_lib/abr.mjs';
import { CACHE, RESEARCH, INDEX_URL, PDF, TOWN_PAGES, townPageUrl } from './sources.mjs';

const force = process.argv.includes('--force');
const fromResearch = process.argv.includes('--from-research');
const sha = (buf) => createHash('sha256').update(buf).digest('hex');
mkdirSync(CACHE, { recursive: true });

const files = [
  ...Object.values(PDF).map((p) => ({ url: p.url, file: p.file, sha256: p.sha256, binary: true })),
  ...Object.entries(TOWN_PAGES).map(([id, p]) => ({ url: townPageUrl(id), file: `${id}.html`, sha256: p.sha256 })),
];
if (!fromResearch) {
  const index = await cachedFetch(INDEX_URL, join(CACHE, 'index.html'), { encoding: 'utf-8', force });
  for (const p of Object.values(PDF)) {
    if (!index.includes(p.url.replace('https://www.city.takaoka.toyama.jp', ''))) {
      throw new Error(`案内ページに ${p.file} へのリンクが無い (次の年度に差し替わった?)`);
    }
  }
}
for (const f of files) {
  let buf;
  if (fromResearch) {
    copyFileSync(join(RESEARCH, f.file), join(CACHE, f.file));
    buf = readFileSync(join(CACHE, f.file));
  } else {
    const got = await cachedFetch(f.url, join(CACHE, f.file), { encoding: f.binary ? null : 'utf-8', force });
    buf = Buffer.isBuffer(got) ? got : Buffer.from(got);
  }
  const h = sha(buf);
  const mark = h === f.sha256 ? 'OK' : '!! sources.mjs の SHA-256 と違う (差し替わった?)';
  console.log(`${fromResearch ? 'copied' : 'fetched'}: ${f.file} (${buf.length} bytes, sha256:${h.slice(0, 16)}) ${mark}`);
}
await writeAbrTownJson({ pref: '16', lgPrefix: '16202', cacheDir: CACHE, force, label: '高岡市' });
