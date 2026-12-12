import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'node-html-parser';
const KANJI = '一二三四五六七八九';
export function districtAreas(here, slug, towns) {
  const root = parse(readFileSync(join(here, 'cache', `${slug}.html`), 'utf8'));
  const heading = root.querySelectorAll('.h3bg').find(h => h.text === '対象地区');
  const raw = heading?.nextElementSibling?.text.trim();
  if (!raw) throw new Error(`${slug}: 対象地区がない`);
  const names = raw.split('、').flatMap(text => {
    const m = text.match(/^(.+?)([一二三四五六七八九])丁目(から|・)([一二三四五六七八九])丁目$/);
    if (!m) {
      if (/から|・/.test(text) && text !== '田村・芦原・大割・下西割・上割（西荒瀬）') throw new Error(`未対応の地区表記 ${text}`);
      if (text === '田村・芦原・大割・下西割・上割（西荒瀬）') return ['田村','芦原','大割','下西割','上割'].map(n => `${n}（西荒瀬）`);
      return [text];
    }
    const first = KANJI.indexOf(m[2]), last = KANJI.indexOf(m[4]);
    const indices = m[3] === 'から' ? Array.from({length:last-first+1},(_,i)=>first+i) : [first,last];
    return indices.map(i=>`${m[1]}${KANJI[i]}丁目`);
  });
  return names.map(name => {
    const area = { name };
    if (name === '西荒瀬地区') area.note = '地区3の田村・芦原・大割・下西割・上割および酒井新田（水口）を除く。公式の地区別ページも確認すること。';
    if (name === '郡鏡') area.note = '地区別ページ・PDFの原表記。住所別検索ページでは「平田地区郡境」と表記される。';
    const m = name.match(/^(.*?)([一二三四五六七八九])丁目$/);
    const matches = towns.filter(t => t.oaza === (m ? m[1] : name) && t.chome_number === (m ? KANJI.indexOf(m[2])+1 : null));
    if (matches.length === 1) {
      area.machiaza_id = `${matches[0].lg}-${matches[0].id}`;
      if (matches[0].kana) area.yomi = matches[0].kana + (m ? String(KANJI.indexOf(m[2])+1) : '');
    }
    if (!area.yomi) {
      // Multiple koaza may share one oaza reading; do not assign an ambiguous town ID.
      const base = name.replace(/地区$/, '');
      const candidates = towns.filter(t=>t.oaza===base && !t.chome_number);
      const readings = [...new Set(candidates.map(t=>t.kana).filter(Boolean))];
      if (readings.length===1 && candidates.every(t=>t.kana)) area.yomi = readings[0] + (name.endsWith('地区') ? 'ちく' : '');
    }
    return area;
  });
}
