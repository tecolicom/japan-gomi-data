// 内子町の一次ソースを cache/ へ取得する。使い方: node fetch.mjs [--force]
// (「令和８年 ごみ収集日程表」のページと、そこからリンクされた管内ごとの PDF 5 本)
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { cachedFetch } from '../../_lib/fetch.mjs';
import { CACHE, SCHEDULE_URL, FILES, CENTERS } from './sources.mjs';
import { parseCalendarLinks } from './parse.mjs';

const force = process.argv.includes('--force');
const page = await cachedFetch(SCHEDULE_URL, join(CACHE, FILES.page), { encoding: 'utf-8', force });
const links = parseCalendarLinks(page);
for (const c of CENTERS) {
  const l = links.filter((x) => x.name === c.link);
  if (l.length !== 1) throw new Error(`ページに「${c.link}」のリンクが ${l.length} 本`);
  const buf = await cachedFetch(new URL(l[0].href, SCHEDULE_URL).href, join(CACHE, c.file), { encoding: null, force });
  console.log(`fetched: ${c.file} (${buf.length} bytes, sha256:${createHash('sha256').update(buf).digest('hex')})`);
}
if (links.length !== CENTERS.length) throw new Error(`ページの PDF のリンクが ${links.length} 本 (CENTERS は ${CENTERS.length})`);
