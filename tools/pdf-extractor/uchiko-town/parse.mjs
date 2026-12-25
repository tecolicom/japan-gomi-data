// 「令和８年 ごみ収集日程表」のページ → 管内ごとの PDF のリンク。想定外の形は throw する。
import { parse } from 'node-html-parser';

// 「内子自治センター管内  [PDFファイル／117KB]」の形だけを受け付ける
export function parseCalendarLinks(html) {
  const out = [];
  for (const a of parse(html).querySelectorAll('a')) {
    const href = a.getAttribute('href') ?? '';
    if (!/\.pdf$/i.test(href)) continue;
    const text = a.text.replace(/\s+/g, ' ').trim();
    const m = /^(.+自治センター管内) \[PDFファイル／\d+KB\]$/.exec(text);
    if (!m) {
      if (/自治センター/.test(text)) throw new Error(`リンク文字列が想定外: ${text}`);
      continue; // Adobe Reader の案内などは無視
    }
    out.push({ name: m[1], href });
  }
  return out;
}
