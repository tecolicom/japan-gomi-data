import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { findPython } from '../../_lib/python.mjs';
export const HERE = dirname(fileURLToPath(import.meta.url));
export const OUT = join(HERE, '../../../municipalities/yamagata/sakata');
export const PERIOD = '2026-04--2027-03';
export const CODES = {B:['burnable'],R:['beverage_can','glass_bottle','spray_can','metal'],E:['non_burnable'],T:['pet_bottle'],P:['paper'],H:['hazardous']};
export const CAT_ORDER = [...new Set(Object.values(CODES).flat())];
export const readJson = path => JSON.parse(readFileSync(path,'utf8'));
export function categories(code) {
  if (code === '-') return [];
  return [...code].flatMap(c => {
    if (!CODES[c]) throw new Error(`Unknown category code: ${code}`);
    return CODES[c];
  });
}
export function extract() {
  return JSON.parse(execFileSync(findPython(['PIL','numpy']),[join(HERE,'extract.py')],{encoding:'utf8',maxBuffer:8*1024*1024}));
}
