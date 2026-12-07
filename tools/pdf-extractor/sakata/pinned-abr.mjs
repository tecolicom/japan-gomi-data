// Reuse the common ABR parser, but never choose a different release based on network availability.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseAbrCsv } from '../../_lib/abr.mjs';
import { HERE, readJson } from './common.mjs';
export const abrLock = readJson(join(HERE,'abr-lock.json'));
export function checkAbrBytes(bytes) {
  assert.equal(createHash('sha256').update(bytes).digest('hex'),abrLock.sha256,'ABR release changed: review areas before updating abr-lock.json');
}
export function loadPinnedAbr() {
  const path = join(HERE,'../../..',abrLock.path);
  checkAbrBytes(readFileSync(path));
  const csv = execFileSync('unzip',['-p',path,abrLock.member],{encoding:'utf8',maxBuffer:32*1024*1024});
  const towns = parseAbrCsv(csv,'06204');
  assert.equal(towns.length,abrLock.towns,'Pinned ABR town coverage');
  return towns;
}
