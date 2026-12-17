# 仙台市の区別 PDF「生活ごみ収集曜日一覧」から表の行を取り出す (verify の照合相手)。
# 使い方: python extract_pdf.py <pdf>  → JSON {title, date, rows: [[カナ, 住所, 家庭, プラ, 缶びん, 紙類], ...]}
import json
import sys

import pdfplumber

HEAD = ['50音', '住所', '家庭ごみ', 'プラスチック資源', '缶・びん・ペットボトル、廃乾電池類', '紙類']


def clean(s):
    return (s or '').replace('\n', '').strip()


def main(path):
    pdf = pdfplumber.open(path)
    first = pdf.pages[0].extract_text() or ''
    lines = first.split('\n')
    rows = []
    for page in pdf.pages:
        # 罫線から格子を作る (find_tables の自動検出は宮城野区・若林区の 1 ページ目で表を見つけない)
        vert = sorted({round(l['x0'], 1) for l in page.lines if abs(l['x1'] - l['x0']) < 1 and l['bottom'] - l['top'] > 100})
        blocks = [[x for x in vert if x < page.width / 2], [x for x in vert if x >= page.width / 2]]
        for xs in blocks:
            if not xs:
                continue
            if len(xs) != 7:
                raise SystemExit(f'{path} p{page.page_number}: 縦罫が {len(xs)} 本 {xs}')
            hs = sorted({round(l['top'], 1) for l in page.lines
                         if abs(l['bottom'] - l['top']) < 1 and l['x0'] <= xs[0] + 1 and l['x1'] >= xs[-1] - 1})
            table = page.find_tables(dict(vertical_strategy='explicit', horizontal_strategy='explicit',
                                          explicit_vertical_lines=xs, explicit_horizontal_lines=hs))
            if len(table) != 1:
                raise SystemExit(f'{path} p{page.page_number}: 表が {len(table)} 個')
            data = table[0].extract()
            head = [clean(c) for c in data[0]]
            if head != HEAD:
                raise SystemExit(f'{path} p{page.page_number}: 表の見出しが違う {head}')
            for r in data[1:]:
                r = [clean(c) for c in r]
                if len(r) != 6:
                    raise SystemExit(f'{path}: 列数が違う {r}')
                if not any(r):
                    continue
                rows.append(r)
    json.dump({'date': lines[0], 'title': lines[1], 'rows': rows}, sys.stdout, ensure_ascii=False)


main(sys.argv[1])
