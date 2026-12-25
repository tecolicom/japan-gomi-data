// 舟橋村: ABR (富山県版) を cache/ に用意し、村のサイトに届けば配布中の PDF が research/ と同じかを確かめる。
//
// build が読むのは research/ に置いた PDF (Kaz さんの Mac から取得、出典は research/README.md)。
// クラウドの作業環境からは村のサイトに届かないので、届かないときは警告だけ出して進む。
// 届いて中身が違えば止める: 村が PDF を差し替えたので、research/ を更新し、sources.mjs の凡例を読み直す。
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cachedFetch } from '../../_lib/fetch.mjs';
import { downloadAbr } from '../../_lib/abr.mjs';
import { CACHE, RESEARCH, CALENDAR } from './sources.mjs';

const force = process.argv.includes('--force');
const sha = (buf) => createHash('sha256').update(buf).digest('hex');

const { source } = await downloadAbr({ pref: '16', cacheDir: CACHE, force });
console.log(`ABR 富山県版: ${source}`);

const local = sha(readFileSync(join(RESEARCH, CALENDAR.file)));
if (local !== CALENDAR.sha256) throw new Error(`research/${CALENDAR.file} の SHA-256 が sources.mjs と違う (${local})`);
let buf;
try {
  buf = await cachedFetch(CALENDAR.url, join(CACHE, CALENDAR.file), { encoding: null, force });
} catch (e) {
  console.warn(`村のサイトに届かない: ${CALENDAR.file} (${e.message})。build は research/ の PDF を読む`);
}
if (buf) {
  const s = sha(buf);
  if (s !== CALENDAR.sha256) throw new Error(`差し替えあり: ${CALENDAR.file} (配布中 ${s} / research ${CALENDAR.sha256})。research/ を更新し、凡例を読み直す`);
  console.log(`同じ: ${CALENDAR.file}`);
}
