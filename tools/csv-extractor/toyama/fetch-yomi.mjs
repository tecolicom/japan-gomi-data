// 富山市の町名 → 読み (yomi)・町字ID (machiaza_id)。デジタル庁 ABR 町字マスター
// 富山県版 (pref16) から富山市 (lg_code 16201) 分を cache/abr-town.json へ書き出す。
// 取得と抽出の実体は tools/_lib/abr.mjs にある。配信元に届かない環境では
// 同梱版 data/abr/ が使われる (abr.mjs が自動で切り替える)。
//
// 富山市は合併した旧町村部に小字 (koaza) だけが町字として立つ地域があり、
// 市の町名索引も小字名を町名として載せる (例: 粟巣野・芋平)。_lib の
// parseAbrCsv は oaza_cho が空の行 (= 小字行) を落とすため、小字は同じ CSV から
// こちらで補って cache/abr-koaza.json に出す。
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { downloadAbr, kata2hira } from '../../_lib/abr.mjs';
import { writeAbrTownJson } from '../../_lib/abr.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const CACHE = join(HERE, 'cache');
const force = process.argv.includes('--force');

await writeAbrTownJson({
  pref: '16',
  lgPrefix: '16201',
  cacheDir: CACHE,
  force,
  label: '富山市',
});

// 小字の補完: oaza_cho が空で koaza がある行 (廃止を除く)
const { csvPath } = await downloadAbr({ pref: '16', cacheDir: CACHE, force: false });
const lines = readFileSync(csvPath, 'utf8').trim().split('\n');
const h = lines[0].split(',');
const col = (n) => h.indexOf(n);
const [iLg, iId, iOaza, iKoaza, iKoazaKana, iStatus] =
  ['lg_code', 'machiaza_id', 'oaza_cho', 'koaza', 'koaza_kana', 'status_flg'].map(col);
const koaza = [];
const seen = new Set();
const oazaLevelIds = new Set();
for (const line of lines.slice(1)) {
  const c = line.split(',');
  if (!c[iLg]?.startsWith('16201')) continue;
  if (c[iStatus] === '0') continue;
  if (c[iOaza] && !c[iKoaza]) oazaLevelIds.add(c[iId]);
  if (c[iOaza] || !c[iKoaza] || seen.has(c[iId])) continue;
  seen.add(c[iId]);
  koaza.push({ lg: c[iLg], id: c[iId], name: c[iKoaza], kana: c[iKoazaKana] ? kata2hira(c[iKoazaKana]) : null });
}
writeFileSync(join(CACHE, 'abr-koaza.json'), JSON.stringify({ koaza }, null, 1));
console.log(`ABR 富山市 小字 ${koaza.length} 件 -> cache/abr-koaza.json`);

// parseAbrCsv は koaza を持つ行 (大字の下の字) も oaza_cho で拾ってしまうため、
// 富山市では abr-town.json が字レベルの行まで含んでしまう (7252 件)。
// 大字・町名レベル (koaza が空の行) だけに絞り直す。
const townPath = join(CACHE, 'abr-town.json');
const towns = JSON.parse(readFileSync(townPath, 'utf8')).towns
  .filter((t) => oazaLevelIds.has(t.id));
writeFileSync(townPath, JSON.stringify({ towns }, null, 1));
console.log(`ABR 富山市 町字 (大字・町名レベル) ${towns.length} 件に絞り直した -> cache/abr-town.json`);
