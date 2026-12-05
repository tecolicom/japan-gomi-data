import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { parse } from 'node-html-parser';
import { cachedFetch } from '../../_lib/fetch.mjs';
import { findPython } from '../../_lib/python.mjs';
const here = dirname(fileURLToPath(import.meta.url));
const indexUrl = 'https://www.city.sakata.lg.jp/kurashi/gomi/gomical/kensaku/index.html';
const html = await cachedFetch(indexUrl, join(here, 'cache/index.html'));
const urls = [...new Set(parse(html).querySelectorAll('a').map(a => new URL(a.getAttribute('href') || '', indexUrl).href).filter(u => /\/gomi_cl_[^/]+\.html$/.test(u)))];
if (urls.length !== 21) throw new Error(`Expected 21 district pages, got ${urls.length}`);
const sources = [];
for (const url of urls) {
  const slug = url.split('/').pop().replace('.html','');
  const page = await cachedFetch(url, join(here, `cache/${slug}.html`));
  const root = parse(page);
  const pdfs = [...new Set(root.querySelectorAll('a').map(a => new URL(a.getAttribute('href') || '', url).href).filter(u => /\.pdf$/.test(u)))];
  if (pdfs.length !== 1) throw new Error(`${slug}: expected one PDF, got ${pdfs.length}`);
  await cachedFetch(pdfs[0], join(here, `cache/${slug}.pdf`), { encoding: null });
  sources.push({slug, url, pdf_url: pdfs[0]});
}
writeFileSync(join(here, 'cache/sources.json'), JSON.stringify(sources, null, 2));
const result = execFileSync(findPython(['pdfplumber']), [join(here, 'inspect-sources.py')], {encoding:'utf8'});
writeFileSync(join(here, 'cache/inspection.json'), result);
console.log(readFileSync(join(here, 'cache/inspection.json'), 'utf8'));
