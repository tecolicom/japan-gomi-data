// 富山市の一次ソース・照合材料を cache/ へ取得する。
//
// - 地区ページ 60 本 (HTML): 令和8年度 Excel / PDF の href 解決用
// - 8eNN.xlsx 60 本: 一次ソース
// - 2026_NN.pdf 60 本: 同内容の別組版 (画像 PDF)。機械照合には使わず目視確認用
// - 町名索引 40 ページ (HTML): 町名 → 地区番号の対応 (areas の正典)
// - 一覧ページ (HTML): 控え
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cachedFetch } from '../../_lib/fetch.mjs';
import { CACHE, MASTER_URL, DISTRICT_PAGES, TOWN_INDEX_PAGES } from './sources.mjs';

const pad2 = (n) => String(n).padStart(2, '0');

export async function fetchAll({ force = false } = {}) {
  mkdirSync(CACHE, { recursive: true });
  const bin = (url, file) => cachedFetch(url, join(CACHE, file), { encoding: null, force });
  const txt = (url, file) => cachedFetch(url, join(CACHE, file), { force });

  await txt(MASTER_URL, 'master.html');
  console.log('fetched: master.html (地区別カレンダー一覧)');

  for (const { num, url } of DISTRICT_PAGES) {
    const html = await txt(url, `district-${pad2(num)}.html`);
    // 令和8年度の行から Excel / PDF のリンクを解決する (パスは地区ごとに異なり構成できない)
    let xlsxUrl = null, pdfUrl = null;
    for (const m of html.matchAll(/href="([^"]+)"[^>]*>([^<]*令和8年度[^<]*)</g)) {
      const full = new URL(m[1], url).href;
      if (m[2].includes('Excel')) xlsxUrl = full;
      if (m[2].includes('PDF')) pdfUrl = full;
    }
    if (!xlsxUrl || !pdfUrl) {
      throw new Error(`地区 (${num}): 令和8年度の Excel/PDF リンクが見つからない (${url})`);
    }
    writeFileSync(join(CACHE, `district-${pad2(num)}.urls.json`),
      JSON.stringify({ num, page: url, xlsx: xlsxUrl, pdf: pdfUrl }, null, 1) + '\n');
    await bin(xlsxUrl, `8e${pad2(num)}.xlsx`);
    await bin(pdfUrl, `2026_${pad2(num)}.pdf`);
    console.log(`fetched: 8e${pad2(num)}.xlsx / 2026_${pad2(num)}.pdf (地区 ${num})`);
  }

  for (let i = 0; i < TOWN_INDEX_PAGES.length; i++) {
    await txt(TOWN_INDEX_PAGES[i], `town-index-${pad2(i + 1)}.html`);
  }
  console.log(`fetched: 町名索引 ${TOWN_INDEX_PAGES.length} ページ`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await fetchAll({ force: process.argv.includes('--force') });
}
