"""年間収集カレンダー 倉渕地域 (37137.pdf、日めくり型) を読む。

使い方: python3 -I parse_kurabuchi.py <37137.pdf> <出力 kurabuchi.json> [<不燃マスの貼り合わせ画像 .png>]

- 日と曜日は文字層 (日の数字と曜日の字の並び)。暦の曜日と一致することを assert。
- 収集の種類はマスの塗り (rect の色): 桃 = 可燃 1・2・4・6区、水色 = 可燃 3・5・7・8区、紫 = 不燃ごみ、濃い青の帯 = 資源物収集。
  凡例 (ページ上の「※可燃ごみ収集区域」) と列見出しは画像で確かめた。
- 不燃ごみのマスの中の区名 (「1区 2区」など) は図形なので、紫のマス 48 個を日付順に貼り合わせた画像を目視して KU に写した。
"""
import sys, json, re, datetime
import pdfplumber

COL = {(0.945, 0.62, 0.761): 'burn_1246', (0.493, 0.807, 0.956): 'burn_3578', (0.77, 0.565, 0.747): 'nonburn', (0.0, 0.409, 0.717): 'resource'}
MONTHS = [(2026, m) for m in range(4, 13)] + [(2027, m) for m in (1, 2, 3)]
WD = '月火水木金土日'

def main(src, out, montage=None):
    with pdfplumber.open(src) as pdf:
        page = pdf.pages[0]
        ws = page.extract_words(extra_attrs=['size'])
        days = [w for w in ws if re.fullmatch(r'\d{1,2}', w['text']) and abs(w['size'] - 8.8) < 0.3]
        wds = [w for w in ws if w['text'] in WD and abs(w['size'] - 8.8) < 0.3]
        # 月の表: 上段 6・下段 6。日の数字の x で列、top で上下段を分ける
        xs = sorted({round(w['x1'] / 10) for w in days})
        cols = []
        for w in sorted(days, key=lambda w: w['x1']):
            if cols and abs(cols[-1][-1]['x1'] - w['x1']) < 20: cols[-1].append(w)
            else: cols.append([w])
        assert len(cols) == 6, len(cols)
        cells = {}  # date -> (x_left, top, bottom)
        for ci, col in enumerate(cols):
            col.sort(key=lambda w: w['top'])
            # 上下段の切れ目 = 日が 1 に戻るところ
            k = next(i for i in range(1, len(col)) if int(col[i]['text']) == 1)
            for half, part in enumerate((col[:k], col[k:])):
                y, m = MONTHS[half * 6 + ci]
                assert [int(w['text']) for w in part] == list(range(1, len(part) + 1)), (y, m)
                nd = (datetime.date(y + (m == 12), m % 12 + 1, 1) - datetime.date(y, m, 1)).days
                assert len(part) == nd, (y, m, len(part))
                for w in part:
                    d = datetime.date(y, m, int(w['text']))
                    wd = [v for v in wds if abs(v['top'] - w['top']) < 2 and 0 < v['x0'] - w['x1'] < 12]
                    assert len(wd) == 1 and wd[0]['text'] == WD[d.weekday()], (d, wd)
                    cells[d] = (w['x1'], w['top'], w['bottom'])
        cal = {d.isoformat(): [] for d in cells}
        boxes = []
        used = 0
        for r in page.rects:
            c = r.get('non_stroking_color')
            if not r.get('fill') or not c or len(c) != 3: continue
            key = tuple(round(x, 3) for x in c)
            if key not in COL or r['top'] < 160 or r['height'] < 15 or r['height'] > 17: continue
            mid = (r['top'] + r['bottom']) / 2
            hit = [d for d, (x1, t, b) in cells.items() if t - 4 < mid < b + 4 and 0 < r['x0'] - x1 < 100]
            assert len(hit) == 1, (r['x0'], r['top'], hit)
            cal[hit[0].isoformat()].append(COL[key]); used += 1
            if COL[key] == 'nonburn': boxes.append((hit[0], (r['x0'], r['top'], r['x1'], r['bottom'])))
        from collections import Counter
        cnt = Counter(c for v in cal.values() for c in v)
        print('日', len(cal), '塗り', used, dict(cnt))
        assert len(cal) == 365
        json.dump(cal, open(out, 'w'), ensure_ascii=False, indent=0)
        if montage:
            import pypdfium2 as pdfium
            from PIL import Image, ImageDraw
            sc = 3
            im = pdfium.PdfDocument(src)[0].render(scale=sc).to_pil().convert('RGB')
            boxes.sort()
            W, H = 220, 60
            sheet = Image.new('RGB', (W * 6, H * 8), 'white'); dr = ImageDraw.Draw(sheet)
            for i, (d, (x0, t, x1, b)) in enumerate(boxes):
                crop = im.crop((int(x0 * sc), int(t * sc), int(x1 * sc), int(b * sc)))
                x, y = (i % 6) * W, (i // 6) * H
                dr.text((x + 4, y + 20), d.strftime('%m/%d'), fill='black')
                sheet.paste(crop, (x + 60, y + 5))
            sheet.save(montage)

if __name__ == '__main__':
    main(*sys.argv[1:])
