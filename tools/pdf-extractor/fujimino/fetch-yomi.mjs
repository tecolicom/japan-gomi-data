// ふじみ野市の町名 → 読み (yomi)・町字ID (machiaza_id)。
// デジタル庁 ABR 町字マスター埼玉県版 (pref11) から ふじみ野市 (lg_code 11245) 分を
// cache/abr-town.json へ書き出す。取得と抽出の実体は tools/_lib/abr.mjs にある。
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeAbrTownJson } from '../../_lib/abr.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
await writeAbrTownJson({
  pref: '11',
  lgPrefix: '11245',
  cacheDir: join(HERE, 'cache'),
  force: process.argv.includes('--force'),
  label: 'ふじみ野市',
});
