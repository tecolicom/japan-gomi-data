// 越谷市の一次ソースを cache/ へ取得する。
//
//   index.html                 地区別 PDF の一覧 + 収集地区割り表
//   R8-01.pdf … R8-10.pdf      地区別カレンダー (各 9.4MB 前後)
//   onsei-YYYYMM-chikuNN.html  音声対応版 (照合用)。市は当月分しか置かないので、
//                              取得した月のものを cache に溜めていく。過去の月は取り直せない
//
// 使い方: node fetch.mjs [--force]
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { cachedFetch } from '../../_lib/fetch.mjs';
import { writeAbrTownJson } from '../../_lib/abr.mjs';
import {
  CACHE, INDEX_URL, INDEX_FILE, PDF_URL, PDF_FILE, DISTRICTS,
  ONSEI_INDEX_URL, ONSEI_URL, ONSEI_FILE,
} from './sources.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const force = process.argv.includes('--force');

const html = await cachedFetch(INDEX_URL, join(CACHE, INDEX_FILE), { encoding: 'utf-8', force });
console.log(`fetched: ${INDEX_FILE} (${html.length} 字)`);

for (const d of DISTRICTS) {
  const buf = await cachedFetch(PDF_URL(d), join(CACHE, PDF_FILE(d)), { encoding: null, force });
  const sha = createHash('sha256').update(buf).digest('hex').slice(0, 16);
  console.log(`fetched: ${PDF_FILE(d)} (第${d}地区, ${buf.length} bytes, sha256:${sha})`);
  await sleep(300);
}

// areas の yomi / machiaza_id 用 (ABR 町字マスター 埼玉県版 → 越谷市 112224 だけ抜く)
await writeAbrTownJson({ pref: '11', lgPrefix: '11222', cacheDir: CACHE, force, label: '越谷市' });

// 音声対応版の一覧は毎回取り直す (置かれている月が入れ替わる)。月別ページは月ごとに溜める
const onsei = await cachedFetch(ONSEI_INDEX_URL, join(CACHE, 'onsei-index.html'), { encoding: 'utf-8', force: true });
const months = [...new Set([...onsei.matchAll(/onsei_calendar\/(\d{6})chiku\d{2}\.html/g)].map((m) => m[1]))];
if (months.length === 0) throw new Error('音声対応版の一覧に月別ページへのリンクが無い (構造が変わった?)');
for (const ym of months) {
  for (const d of DISTRICTS) {
    await cachedFetch(ONSEI_URL(ym, d), join(CACHE, ONSEI_FILE(ym, d)), { encoding: 'utf-8', force });
    await sleep(200);
  }
  console.log(`fetched: 音声対応版 ${ym} (${DISTRICTS.length} 地区)`);
}
