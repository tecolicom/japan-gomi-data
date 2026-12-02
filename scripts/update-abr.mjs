// デジタル庁 ABR 町字マスター (県版フルセット) 47 都道府県分を data/abr/ に取り直す。
// 同梱版は、配信元に届かない環境 (海外からの接続で 403 など) での予備。
// 取得の正本は tools/_lib/abr.mjs の downloadAbr で、これは配信元を先に試す。
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ABR_FULLSET_PREF, ABR_BUNDLE_DIR } from '../tools/_lib/abr.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, ABR_BUNDLE_DIR);
mkdirSync(OUT, { recursive: true });

const files = {};
for (let i = 1; i <= 47; i++) {
  const pref = String(i).padStart(2, '0');
  const url = ABR_FULLSET_PREF(pref);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`ABR fetch pref${pref}: HTTP ${res.status} (${url})`);
  const buf = Buffer.from(await res.arrayBuffer());
  const name = `mt_town_fullset_pref${pref}.csv.zip`;
  writeFileSync(join(OUT, name), buf);
  files[name] = { bytes: buf.length, last_modified: res.headers.get('last-modified') };
  process.stdout.write(`${pref} `);
}
const fetched = new Date().toISOString().slice(0, 10);
writeFileSync(join(OUT, 'manifest.json'), JSON.stringify({ fetched, source: ABR_FULLSET_PREF('NN'), files }, null, 1) + '\n');
console.log(`\nABR 47 都道府県分 -> ${ABR_BUNDLE_DIR}/ (取得日 ${fetched})`);
