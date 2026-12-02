// 大田区の町名 → 読み (yomi)・町字ID (machiaza_id)。
// デジタル庁 ABR 町字マスター東京都版 (pref13) から 大田区 (lg_code 131113) 分を
// cache/abr-town.json へ書き出す。取得と抽出の実体は tools/_lib/abr.mjs にある。
// 配信元に届かない環境では同梱版 data/abr/ が使われる (abr.mjs が自動で切り替える)。
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeAbrTownJson } from '../../_lib/abr.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
await writeAbrTownJson({
  pref: '13',
  lgPrefix: '131113',
  cacheDir: join(HERE, 'cache'),
  force: process.argv.includes('--force'),
  label: '大田区',
});
