// 相模原市の町名 → 読み(yomi)・町字ID(machiaza_id)。
// デジタル庁 ABR 町字マスター神奈川県版 (pref14) から 相模原市 3 区
// (lg_code 141518 緑区 / 141526 中央区 / 141534 南区) を cache/abr-town.json へ書き出す。
//
// 区ごとに parseAbrCsv を呼んでつなぐ。parseAbrCsv は machiaza_id だけで重複を除くので、
// 前方一致 '1415' で 3 区をまとめて渡すと、別の区の同じ machiaza_id (区ごとに 0001001 から振られる)
// が先に読んだ区の行として落ちる (中央区の鹿沼台などが消えた)。共通部品は変えずにここで避ける。
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { downloadAbr, parseAbrCsv } from '../../_lib/abr.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const cacheDir = join(HERE, 'cache');
const WARD_LG = ['141518', '141526', '141534'];
const { csvPath, source } = await downloadAbr({ pref: '14', cacheDir, force: process.argv.includes('--force') });
const csv = readFileSync(csvPath, 'utf8');
const towns = WARD_LG.flatMap((lg) => parseAbrCsv(csv, lg));
writeFileSync(join(cacheDir, 'abr-town.json'), JSON.stringify({ towns }, null, 1));
console.log(`ABR 相模原市 町字 ${towns.length} 件 (${WARD_LG.map((lg) => `${lg}:${towns.filter((t) => t.lg === lg).length}`).join(' ')}) -> cache/abr-town.json (${source})`);
