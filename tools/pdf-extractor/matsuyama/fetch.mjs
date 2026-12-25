// 松山市の一次ソースを cache/ へ取得する。使い方: node fetch.mjs [--force]
// (地区別カレンダー PDF 43 本・一覧ページ・町別地区検索一覧 8 ページ・照合用の英語版一覧表・ABR)
import { createHash } from 'node:crypto';
import { join, basename } from 'node:path';
import { cachedFetch } from '../../_lib/fetch.mjs';
import { writeAbrTownJson } from '../../_lib/abr.mjs';
import { CACHE, CALENDAR_PAGE, FOREIGN_PAGE, FOREIGN_LINK_TEXT, TOWN_PAGES, FILES } from './sources.mjs';
import { parseCalendarLinks, findLink } from './parse.mjs';

const force = process.argv.includes('--force');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const show = (file, buf) =>
  console.log(`fetched: ${file} (${buf.length} bytes, sha256:${createHash('sha256').update(buf).digest('hex').slice(0, 16)})`);

const page = await cachedFetch(CALENDAR_PAGE, join(CACHE, FILES.calendarPage), { encoding: 'utf-8', force });
// 同じ PDF に複数の地区のリンクがある (浅海・難波・正岡 など)。PDF は 1 回だけ取る
const hrefs = [...new Set(parseCalendarLinks(page).map((l) => l.href))];
for (const href of hrefs) {
  const url = new URL(href, CALENDAR_PAGE).href;
  const buf = await cachedFetch(url, join(CACHE, basename(href)), { encoding: null, force });
  show(basename(href), buf);
  if (force) await sleep(300);
}
const foreign = await cachedFetch(FOREIGN_PAGE, join(CACHE, FILES.foreignPage), { encoding: 'utf-8', force });
const enUrl = new URL(findLink(foreign, FOREIGN_LINK_TEXT), FOREIGN_PAGE).href;
show(FILES.english, await cachedFetch(enUrl, join(CACHE, FILES.english), { encoding: null, force }));
for (const { url, file } of TOWN_PAGES) {
  const html = await cachedFetch(url, join(CACHE, file), { encoding: 'utf-8', force });
  console.log(`fetched: ${file} (${html.length} 字)`);
}
await writeAbrTownJson({ pref: '38', lgPrefix: '382019', cacheDir: CACHE, force, label: '松山市' });
