// 大田区の一次ソース・照合ソースを cache/ へ取得する。
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cachedFetch } from '../../_lib/fetch.mjs';
import {
  CACHE, XLSX_URL, FUNEN_XLS_URL, INDEX_URL, PDF_URL, FUNEN_PAGE_URL,
  NENMATSU_URL, SHIGEN_URL, OFFICE_PDFS,
} from './sources.mjs';

export async function fetchAll({ force = false } = {}) {
  mkdirSync(CACHE, { recursive: true });
  const bin = (url, file) => cachedFetch(url, join(CACHE, file), { encoding: null, force });
  const txt = (url, file) => cachedFetch(url, join(CACHE, file), { force });

  await bin(XLSX_URL, 'shigen.xlsx');
  console.log('fetched: shigen.xlsx (一次ソース)');
  await bin(FUNEN_XLS_URL, 'funen.xls');
  console.log('fetched: funen.xls (不燃 令和8年度実日付)');
  await bin(PDF_URL, 'shuushuuyoubi.pdf');
  console.log('fetched: shuushuuyoubi.pdf (照合: 同表の別組版)');
  for (const o of OFFICE_PDFS) {
    await bin(o.url, o.file);
    console.log(`fetched: ${o.file} (照合: 令和8年度 ${o.office}事務所)`);
  }
  await txt(INDEX_URL, 'gomishigen.html');
  await txt(FUNEN_PAGE_URL, 'funen.html');
  await txt(NENMATSU_URL, 'nenmatsu.html');
  await txt(SHIGEN_URL, 'shigen.html');
  console.log('fetched: HTML 4 ページ');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await fetchAll({ force: process.argv.includes('--force') });
}
