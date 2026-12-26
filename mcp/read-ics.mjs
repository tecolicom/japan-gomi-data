// 手元で作った ics/ を読む (local.mjs と check.mjs 用)
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const ICS_DIR = fileURLToPath(new URL('../ics/', import.meta.url));
export const readIcs = async (path) => (existsSync(ICS_DIR + path) ? JSON.parse(readFileSync(ICS_DIR + path, 'utf8')) : null);
