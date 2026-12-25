// 立山町: ABR (富山県版) を cache/ に用意し、町のサイトに届けば配布中の PDF が research/ と同じかを確かめる。
//
// build が読むのは research/ に置いた PDF (Kaz さんの Mac から取得、出典は research/README.md)。
// クラウドの作業環境からは町のサイトに届かない (プロキシが 403) ので、届かないときは警告だけ出して進む。
// 届いて中身が違えば止める: 町が PDF を差し替えたので、research/ を更新し、UNITS・STRAY・PDF_SAMPLES を見直す。
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cachedFetch } from '../../_lib/fetch.mjs';
import { downloadAbr } from '../../_lib/abr.mjs';
import { CACHE, RESEARCH, PDF_URL, CALENDAR, VILLAGE_LIST, WAKEKATA } from './sources.mjs';

const force = process.argv.includes('--force');
const sha = (buf) => createHash('sha256').update(buf).digest('hex');

const { source } = await downloadAbr({ pref: '16', cacheDir: CACHE, force });
console.log(`ABR 富山県版: ${source}`);

let changed = 0, unreachable = 0;
for (const s of [CALENDAR, VILLAGE_LIST, WAKEKATA]) {
  const local = sha(readFileSync(join(RESEARCH, s.file)));
  if (local !== s.sha256) throw new Error(`research/${s.file} の SHA-256 が sources.mjs と違う (${local})`);
  let buf;
  try {
    buf = await cachedFetch(PDF_URL(s.file), join(CACHE, s.file), { encoding: null, force });
  } catch (e) {
    unreachable++;
    console.warn(`町のサイトに届かない: ${s.file} (${e.message})`);
    continue;
  }
  const h = sha(buf);
  if (h !== s.sha256) { changed++; console.error(`差し替えあり: ${s.file} (配布中 ${h} / research ${s.sha256})`); }
  else console.log(`同じ: ${s.file}`);
}
if (changed) throw new Error(`${changed} 本の PDF が research/ と違う。research/ を更新し、UNITS・STRAY・見本を見直す`);
if (unreachable) console.warn(`${unreachable} 本は確かめられなかった。build は research/ の PDF を読む`);
