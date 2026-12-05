// 一次ソース (日本語版 地域別カレンダー PDF) と照合用 (英語版 PDF) の取得。
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cachedFetch } from '../../_lib/fetch.mjs';
import { COURSES, pdfUrl, enPdfUrl, pdfFile, enPdfFile } from './sources.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));

const SOURCES = COURSES.flatMap((c) => [
  { url: pdfUrl(c), file: pdfFile(c) },
  { url: enPdfUrl(c), file: enPdfFile(c) },
]);

for (const s of SOURCES) {
  await cachedFetch(s.url, join(HERE, 'cache', s.file), { encoding: null, force: process.argv.includes('--force') });
  console.log('fetched:', s.file);
}
