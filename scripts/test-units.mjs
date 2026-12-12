#!/usr/bin/env node
// 単体テストを集めて node --test で回す。
//
// なぜ要るか: package.json にテストファイルを列挙していたため、extractor に
// parse.test.mjs を足しても誰も回していなかった (2026-12 時点で 18 本中 15 本が対象外)。
// tools/ と scripts/ の *.test.mjs をここで集め、追加の手間を無くす。
//
// 2 つのタイムゾーンで回す。日付を Date で扱う箇所 (schedule.mjs 等) は
// 実行環境の TZ に依存しうる。CI (UTC) と手元 (多くは Asia/Tokyo) の片方でしか
// 通らない誤りを、どちらで回しても捕まえるため。
// node 20 の --test はファイルの glob を受けないので、ここで列挙して渡す。
import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const SKIP_DIRS = new Set(['node_modules', 'cache', '.git']);

function collect(dir, out = []) {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) { if (!SKIP_DIRS.has(e)) collect(p, out); }
    else if (e.endsWith('.test.mjs')) out.push(relative(ROOT, p));
  }
  return out;
}

const files = ['tools', 'scripts'].flatMap((d) => collect(join(ROOT, d))).sort();
if (!files.length) { console.error('テストファイルが見つからない'); process.exit(1); }

const zones = process.argv.slice(2).length ? process.argv.slice(2) : ['UTC', 'Asia/Tokyo'];
let failed = false;
for (const tz of zones) {
  console.log(`\n=== node --test (TZ=${tz}, ${files.length} files)`);
  const r = spawnSync(process.execPath, ['--test', '--test-reporter=dot', ...files], {
    cwd: ROOT, stdio: 'inherit', env: { ...process.env, TZ: tz },
  });
  if (r.status !== 0) { console.error(`✗ TZ=${tz} で失敗`); failed = true; }
}
process.exit(failed ? 1 : 0);
