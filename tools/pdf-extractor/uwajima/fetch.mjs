// 宇和島市の一次ソースを cache/ へ取得する。使い方: node fetch.mjs [--force]
// (4 地区の収集日一覧のページと、そこからリンクされたカレンダー PDF、ABR)
import { createHash } from 'node:crypto';
import { join, basename } from 'node:path';
import { cachedFetch } from '../../_lib/fetch.mjs';
import { writeAbrTownJson } from '../../_lib/abr.mjs';
import { CACHE, DISTRICTS, LG_CODE } from './sources.mjs';
import { parseScheduleTable } from './parse.mjs';

const force = process.argv.includes('--force');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const seen = new Set();
for (const d of DISTRICTS) {
  const html = await cachedFetch(d.url, join(CACHE, d.file), { encoding: 'utf-8', force });
  for (const r of parseScheduleTable(html, d.key)) {
    if (!r.href) { console.log(`PDF なし: ${d.key} ${r.name}`); continue; }
    const url = new URL(r.href, d.url).href;
    if (seen.has(url)) continue;
    seen.add(url);
    const buf = await cachedFetch(url, join(CACHE, 'pdf', basename(url)), { encoding: null, force });
    console.log(`fetched: ${d.key} ${r.name} ${basename(url)} (${buf.length} bytes, sha256:${createHash('sha256').update(buf).digest('hex').slice(0, 16)})`);
    if (force) await sleep(300);
  }
}
await writeAbrTownJson({ pref: '38', lgPrefix: LG_CODE, cacheDir: CACHE, force, label: '宇和島市' });
console.log(`PDF ${seen.size} 本`);
