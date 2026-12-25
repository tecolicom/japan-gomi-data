// 柏崎市の一次ソースを cache/ へ取得する。使い方: node fetch.mjs [--force]
// 案内ページの「収集地区の一覧」から、地区ごとの日本語版・英語版 PDF のリンクを文言で見つける
// (URL の綴りは版で変わる。令和8年度の 2B 地区は差し替え版の「…hennkou.pdf」)。
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { cachedFetch } from '../../_lib/fetch.mjs';
import { writeAbrTownJson } from '../../_lib/abr.mjs';
import { CACHE, INDEX_URL, GUIDEBOOK_URL, pdfFile } from './sources.mjs';
import { parseIndex } from './parse.mjs';

const force = process.argv.includes('--force');
const html = await cachedFetch(INDEX_URL, join(CACHE, 'index.html'), { encoding: 'utf-8', force });
for (const d of parseIndex(html)) {
  for (const lang of ['ja', 'en']) {
    const buf = await cachedFetch(d[lang], join(CACHE, pdfFile(lang, d.id)), { encoding: null, force });
    console.log(`fetched: ${pdfFile(lang, d.id)} (${buf.length} bytes, sha256:${createHash('sha256').update(buf).digest('hex').slice(0, 16)})`);
  }
}
await cachedFetch(GUIDEBOOK_URL, join(CACHE, 'guidebook.html'), { encoding: 'utf-8', force });
await writeAbrTownJson({ pref: '15', lgPrefix: '15205', cacheDir: CACHE, force, label: '柏崎市' });
