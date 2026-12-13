// 草案の試作 (未採用)。全町の survey.yaml を README.md に機械変換し、読み直して
// front matter の項目が 1 つも変わらないこと、notes が空白の違いを除いて同じことを確かめる。
// ファイルは書かない (メモリ上で比べるだけ)。
// 使い方: node docs/drafts/municipality-readme/roundtrip.mjs
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { parse as yamlParse } from 'yaml';
import { surveyYamlToReadme, parseFrontMatter } from './survey-record.mjs';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '../../..');
const MUNI = join(ROOT, 'municipalities');
const isDir = (p) => statSync(p).isDirectory();
const norm = (s) => String(s ?? '').replace(/\s+/g, '');
let n = 0, bad = 0;
for (const pref of readdirSync(MUNI).filter((p) => isDir(join(MUNI, p)))) {
  for (const h of readdirSync(join(MUNI, pref)).filter((h) => isDir(join(MUNI, pref, h)))) {
    const sp = join(MUNI, pref, h, 'survey.yaml');
    if (!existsSync(sp)) continue;
    n++;
    const text = readFileSync(sp, 'utf8');
    const { notes, ...orig } = yamlParse(text);
    const back = parseFrontMatter(surveyYamlToReadme(text));
    const body = back.body.split('\n').filter((l) => !l.startsWith('#')).join('\n');
    if (!isDeepStrictEqual(back.data, orig) || norm(body) !== norm(notes)) {
      bad++;
      console.log(`✗ ${pref}/${h}`);
    }
  }
}
console.log(`${n} 町を変換して読み直した。不一致 ${bad}`);
process.exit(bad ? 1 : 0);
