// 砺波市の一次ソースを cache/ へ取得し、転記に使った research/ の版と同じかを SHA-256 で確かめる。
// あわせて ABR 町字マスター富山県版から砺波市 (lg_code 162086) 分を cache/abr-town.json へ書き出す
// (配信元に届かない環境では同梱版 data/abr/ が使われる。tools/_lib/abr.mjs が切り替える)。
// 使い方: node fetch.mjs [--force]
//
// 市のサイト (www.city.tonami.lg.jp) はこのリポジトリを作ったクラウド環境から届かなかった。
// 転記に使った原本は Kazumasa Utashiro の Mac 上のエージェントが 2026-12-14 に取得し、
// municipalities/toyama/tonami/research/ に置いた。build.mjs と verify.mjs は research/ を読む。
// このスクリプトは、市のサイトに届く環境で原本が差し替わっていないかを確かめるためのもの。
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cachedFetch } from '../../_lib/fetch.mjs';
import { writeAbrTownJson } from '../../_lib/abr.mjs';
import { FILES, URLS } from './sources.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const CACHE = join(HERE, 'cache');
const force = process.argv.includes('--force');

await writeAbrTownJson({ pref: '16', lgPrefix: '162086', cacheDir: CACHE, force, label: '砺波市' });

const changed = [];
for (const [k, { file, sha256 }] of Object.entries(FILES)) {
  let buf;
  try {
    buf = await cachedFetch(URLS[k], join(CACHE, file), { encoding: null, force });
  } catch (e) {
    console.log(`取得できない: ${file} (${e.message})。research/ の原本を使う`);
    continue;
  }
  const got = createHash('sha256').update(buf).digest('hex');
  console.log(`fetched: ${file} (${buf.length} bytes) ${got === sha256 ? 'research/ と同じ' : `research/ と違う (sha256 ${got})`}`);
  if (got !== sha256) changed.push(file);
}
if (changed.length) throw new Error(`市のサイトの版が転記時と違う: ${changed.join('、')}。転記 (sources.mjs) を見直す`);
