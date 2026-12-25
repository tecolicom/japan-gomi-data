// 前橋市の一次ソースを cache/ へ取得する。使い方: node fetch.mjs [--force]
// テキスト版 24 本・PDF 版 24 本 (各 4MB) と、町名の対応表のページ 2 つ、ABR 町字マスター。
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { cachedFetch } from '../../_lib/fetch.mjs';
import { writeAbrTownJson } from '../../_lib/abr.mjs';
import { CACHE, PDF_PAGE_URL, TXT_PAGE_URL, RULES_URL, NUMBERS, TXT, PDF } from './sources.mjs';

const force = process.argv.includes('--force');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha = (b) => createHash('sha256').update(b).digest('hex').slice(0, 16);

const pdfPage = await cachedFetch(PDF_PAGE_URL, join(CACHE, '51305.html'), { encoding: 'utf-8', force });
const txtPage = await cachedFetch(TXT_PAGE_URL, join(CACHE, '51306.html'), { encoding: 'utf-8', force });
await cachedFetch(RULES_URL, join(CACHE, '10371.html'), { encoding: 'utf-8', force });
console.log(`fetched: 51305.html (${pdfPage.length} 字) / 51306.html (${txtPage.length} 字) / 10371.html`);

// ページにリンクがある番号と NUMBERS が一致するか (版が変わったら止まる)
const linked = (html, re) => [...new Set([...html.matchAll(re)].map((m) => Number(m[1])))].sort((a, b) => a - b);
const t = linked(txtPage, /tekisutoshimohannki(\d+)\.txt/g);
const p = linked(pdfPage, /r8shimo(\d+)\.pdf/g);
for (const [name, got] of [['テキスト版', t], ['PDF 版', p]]) {
  if (got.join() !== NUMBERS.join()) throw new Error(`${name}のページのリンク先の番号 [${got}] が [${NUMBERS}] と違う`);
}

for (const n of NUMBERS) {
  for (const s of [TXT(n), PDF(n)]) {
    const fresh = force;
    const buf = await cachedFetch(s.url, join(CACHE, s.file), { encoding: null, force });
    console.log(`fetched: ${s.file} (${buf.length} bytes, sha256:${sha(buf)})`);
    if (fresh) await sleep(300);
  }
}

// 群馬県版フルセットから前橋市 (lg_code 102016) の町字だけを cache/abr-town.json へ
await writeAbrTownJson({ pref: '10', lgPrefix: '102016', cacheDir: CACHE, force, label: '前橋市' });
