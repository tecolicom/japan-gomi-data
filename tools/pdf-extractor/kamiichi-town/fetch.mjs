// 上市町: ABR (富山県版) を cache/ に用意し、町のサイトに届けば配布中の PDF が research/ と同じかを確かめる。
//
// build が読むのは research/ に置いた PDF (Kaz さんの Mac から取得、出典は research/README.md)。
// クラウドの作業環境からは町のサイトに届かないので、届かないときは警告だけ出して進む。
// 届いて中身が違えば止める: 町が PDF を差し替えたので、research/ を更新し、sources.mjs の地区の一覧を読み直す。
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cachedFetch } from '../../_lib/fetch.mjs';
import { downloadAbr } from '../../_lib/abr.mjs';
import { CACHE, RESEARCH, CALENDARS, GUIDE, PDF_URL } from './sources.mjs';

const force = process.argv.includes('--force');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha = (buf) => createHash('sha256').update(buf).digest('hex');

const { source } = await downloadAbr({ pref: '16', cacheDir: CACHE, force });
console.log(`ABR 富山県版: ${source}`);

let changed = 0, unreachable = 0;
for (const f of [...CALENDARS, GUIDE]) {
  const local = sha(readFileSync(join(RESEARCH, f.file)));
  if (local !== f.sha256) throw new Error(`research/${f.file} の SHA-256 が sources.mjs と違う (${local})`);
  let buf;
  try {
    buf = await cachedFetch(PDF_URL(f.file), join(CACHE, f.file), { encoding: null, force });
  } catch (e) {
    unreachable++;
    console.warn(`町のサイトに届かない: ${f.file} (${e.message})`);
    continue;
  }
  const s = sha(buf);
  if (s !== f.sha256) { changed++; console.error(`差し替えあり: ${f.file} (配布中 ${s} / research ${f.sha256})`); }
  else console.log(`同じ: ${f.file}`);
  await sleep(300);
}
if (changed) throw new Error(`${changed} 本の PDF が research/ と違う。research/ を更新し、地区の一覧を読み直す`);
if (unreachable) console.warn(`${unreachable} 本は確かめられなかった。build は research/ の PDF を読む`);
