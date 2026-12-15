#!/usr/bin/env python3 -I
"""柏崎市 地区別カレンダー PDF (日本語版 *chiku*.pdf / 英語版 *area*.pdf) の文字層を読む。
PR の書き起こし・生成器は見ずに書いた。
usage: python3 -I parse_cal.py <research dir> <out.json>
出力: {jp: {地区: {...}}, en: {area: {...}}}
  table[月 'YYYY-MM'][列名] = [日, ...]   列は数字の x 中心で決める (見出しの位置は header に残す)
"""
import sys, re, json, glob, os, unicodedata
import pdfplumber

# 数字の x 中心 → 列。1地区の画像で見出しと対応を確かめた (左から)
COLS = [('nonburn', 88), ('nonburn', 123), ('cans', 157), ('cans', 191),
        ('pla', 226), ('pla', 260), ('pla', 295), ('pla', 329),
        ('paper', 364), ('paper', 398), ('garden', 433), ('garden', 467), ('sodai', 503)]
MONTHS = ['2026-%02d' % m for m in range(4, 13)] + ['2027-01', '2027-02', '2027-03']

def parse(path):
    pg = pdfplumber.open(path).pages[0]
    assert len(pdfplumber.open(path).pages) == 1
    ws = pg.extract_words()
    text = pg.extract_text()
    # 表の数字: 先頭の月行 (y>320) 以降、収集対象町内会の行より上
    foot = min(w['top'] for w in ws if w['text'].startswith('収集対象') or w['text'] == 'Collection' and w['x0'] < 100)
    nums = [w for w in ws if 322 < w['top'] < foot - 8 and re.fullmatch(r'\d{1,2}', w['text']) and w['x0'] > 72]
    dls = [w for w in ws if 322 < w['top'] < foot - 8 and re.fullmatch(r'\d{1,2}/\d{1,2}', w['text'])]
    # 行: top でクラスタ
    nums.sort(key=lambda w: w['top'])
    rows = []
    for w in nums:
        if rows and abs(rows[-1][0]['top'] - w['top']) < 8: rows[-1].append(w)
        else: rows.append([w])
    assert len(rows) == 12, (path, len(rows))
    table = {}
    for mon, r in zip(MONTHS, rows):
        t = {}
        for w in r:
            xc = (w['x0'] + w['x1']) / 2
            name, cx = min(COLS, key=lambda c: abs(c[1] - xc))
            assert abs(cx - xc) < 9, (path, mon, w['text'], xc)
            t.setdefault(name, []).append(int(w['text']))
        table[mon] = t
    dls.sort(key=lambda w: w['top'])
    assert len(dls) == 12, (path, len(dls))
    for mon, w in zip(MONTHS, dls): table[mon]['deadline'] = w['text']
    # 見出しの語と位置 (列の意味が全地区で同じか確かめる指紋)
    header = sorted((round((w['x0'] + w['x1']) / 2 / 5) * 5, round(w['top'] / 5) * 5, w['text'])
                    for w in ws if 150 < w['top'] < 322)
    top = [l for l in text.split('\n') if '●' in l or '回収' in l or '収集します' in l or 'ollected' in l or 'public' in l]
    # 町内会一覧 (最下段)
    fw = [w for w in ws if w['top'] >= foot - 14]
    lines = {}
    for w in fw: lines.setdefault(round(w['top'] / 4), []).append(w)
    areas = ''.join(''.join(x['text'] for x in sorted(l, key=lambda x: x['x0'])) + '\n' for k, l in sorted(lines.items()))
    return dict(table=table, header=header, top=top, areas=areas, title=pg.extract_text().split('\n')[2],
                created=pdfplumber.open(path).metadata.get('CreationDate'))

def main(rdir, out):
    res = {'jp': {}, 'en': {}}
    for f in sorted(glob.glob(os.path.join(rdir, '*.pdf'))):
        b = os.path.basename(f)
        m = re.match(r'2026_(\d+[AB]?)chiku', b)
        if m: res['jp'][m.group(1)] = parse(f); continue
        m = re.match(r'2026area(\d+[AB]?)', b)
        res['en'][m.group(1)] = parse(f)
    json.dump(res, open(out, 'w'), ensure_ascii=False, indent=1)
    for k in ('jp', 'en'):
        print(k, len(res[k]), 'files')

if __name__ == '__main__':
    main(*sys.argv[1:3])
