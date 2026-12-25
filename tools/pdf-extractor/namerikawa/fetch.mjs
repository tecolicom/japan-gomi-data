// 滑川市: ABR (富山県版) を cache/ に用意し、市のサイトに届けば配布中の PDF が research/ と同じかを確かめる。
//
// build が読むのは research/ に置いた PDF (Kaz さんの Mac から取得、出典は research/README.md)。
// クラウドの作業環境からは市のサイトに届かない (プロキシが 403) ので、届かないときは警告だけ出して進む。
// 届いて中身が違えば止める: 市が PDF を差し替えたので、research/ を更新し、注記の書き写し
// (sources.mjs の NOTES・PDF_SAMPLES) をやり直す。
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cachedFetch } from '../../_lib/fetch.mjs';
import { downloadAbr } from '../../_lib/abr.mjs';
import { CACHE, RESEARCH, DISTRICTS, PDF_URL } from './sources.mjs';

const force = process.argv.includes('--force');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha = (buf) => createHash('sha256').update(buf).digest('hex');

const { source } = await downloadAbr({ pref: '16', cacheDir: CACHE, force });
console.log(`ABR 富山県版: ${source}`);

let changed = 0, unreachable = 0;
for (const d of DISTRICTS) {
  const local = sha(readFileSync(join(RESEARCH, d.file)));
  if (local !== d.sha256) throw new Error(`research/${d.file} の SHA-256 が sources.mjs と違う (${local})`);
  let buf;
  try {
    buf = await cachedFetch(PDF_URL(d.file), join(CACHE, d.file), { encoding: null, force });
  } catch (e) {
    unreachable++;
    console.warn(`市のサイトに届かない: ${d.file} (${e.message})`);
    continue;
  }
  const s = sha(buf);
  if (s !== d.sha256) { changed++; console.error(`差し替えあり: ${d.file} (配布中 ${s} / research ${d.sha256})`); }
  else console.log(`同じ: ${d.file}`);
  await sleep(300);
}
if (changed) throw new Error(`${changed} 本の PDF が research/ と違う。research/ を更新し、注記と見本の書き写しをやり直す`);
if (unreachable) console.warn(`${unreachable} 本は確かめられなかった。build は research/ の PDF を読む`);
