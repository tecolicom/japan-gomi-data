// 手元で作った ics/ と、窓口の設定を読む (local.mjs と check.mjs 用)
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const ICS_DIR = fileURLToPath(new URL('../ics/', import.meta.url));
export const readIcs = async (path) => (existsSync(ICS_DIR + path) ? JSON.parse(readFileSync(ICS_DIR + path, 'utf8')) : null);

// wrangler.jsonc の vars。注釈は行ごと書く決まりにして、行ごと外す
const config = JSON.parse(readFileSync(new URL('wrangler.jsonc', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, ''));
export const SITE = { title: config.vars.TITLE, yomi: config.vars.YOMI, url: config.vars.SITE_URL, credit: config.vars.CREDIT };
