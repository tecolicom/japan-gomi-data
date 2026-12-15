#!/usr/bin/env python3 -I
"""地区別 PDF の文字 (位置・大きさ・フォント・塗り色) を JSON に書き出す (pdfplumber は 1 本 10 秒ほどかかるので 1 回だけ)。
使い方: python3 -I dump_chars.py <PDF のディレクトリ> <出力ディレクトリ>
"""
import sys, os, json, glob
from multiprocessing import Pool
import pdfplumber

def one(args):
    f, out = args
    pdf = pdfplumber.open(f)
    assert len(pdf.pages) == 1, (f, len(pdf.pages))
    p = pdf.pages[0]
    chars = [dict(x0=round(c['x0'], 2), x1=round(c['x1'], 2), top=round(c['top'], 2), bottom=round(c['bottom'], 2),
                  size=round(c['size'], 2), text=c['text'], font=c['fontname'].split('+')[-1],
                  fill=c.get('non_stroking_color')) for c in p.chars]
    name = os.path.basename(f)[:-4]
    json.dump(dict(width=float(p.width), height=float(p.height), chars=chars), open(os.path.join(out, name + '.json'), 'w'), ensure_ascii=False)
    return name, len(chars)

if __name__ == '__main__':
    src, out = sys.argv[1], sys.argv[2]
    os.makedirs(out, exist_ok=True)
    files = sorted(glob.glob(os.path.join(src, '2026*.pdf')))
    with Pool(4) as pool:
        for name, n in pool.imap(one, [(f, out) for f in files]):
            print(name, n, flush=True)
