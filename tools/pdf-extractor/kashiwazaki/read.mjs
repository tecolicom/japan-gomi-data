// extract.py を呼んで 1 本の PDF (日本語版・英語版) を読む。build.mjs と verify.mjs が共有する。
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { HERE, COLUMNS } from './sources.mjs';
import { parseTable, parseBurnable, checkLabels } from './parse.mjs';

export function readTable(py, file, lang, where) {
  const raw = execFileSync(py, [join(HERE, 'extract.py'), file], { encoding: 'utf8', maxBuffer: 1 << 24, stdio: ['ignore', 'pipe', 'ignore'] });
  const t = JSON.parse(raw);
  checkLabels(t.labels, lang, COLUMNS, where);
  return { burnable: parseBurnable(t.header, lang, where), months: parseTable(t, lang, where), areasText: t.areas };
}
