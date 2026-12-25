#!/usr/bin/env python3
"""諏訪市「令和８年度 家庭ごみ収集カレンダー」(冊子 PDF 16 ページ) から 2 つの表を読む。

  - 2 ページ「燃やすごみ／草類・剪定木」: 収集日 (月・木 / 火・金 / 水) × 収集町内会 (「・」区切り)
  - 3 ページ「資源物」: 曜日 × 収集町内会 (「、」区切り) × 第n × 4月〜3月の日付。
    振替収集日はマスに「（土）」のように曜日が添えてある

どちらも罫線のある表で、pdfplumber の find_tables() がそのまま行と列を返す。
表の上の注意書き (休みの日・蛍光管と乾電池の日) もテキストで返し、build が文言を確かめる。

出力 (stdout): {"burnable": {"page", "rows": [[収集日, 町内会]], "text"},
                "resource": {"page", "rows": [[...17 列]], "text"}}
使い方: python extract.py <PDF>
"""
import json
import sys

import pdfplumber


def main():
    pdf = pdfplumber.open(sys.argv[1])
    out = {}
    for i, page in enumerate(pdf.pages):
        p = page.dedupe_chars()
        text = p.extract_text() or ''
        for t in p.find_tables():
            rows = t.extract()
            if not rows or not rows[0]:
                continue
            head = [c or '' for c in rows[0]]
            if head[:3] == ['お住まい', '収集日', '収 集 町 内 会']:
                key = 'burnable'
            elif len(head) == 17 and head[3] == '収 集 町 内 会' and head[5] == '４月':
                key = 'resource'
            else:
                continue
            if key in out:
                # 冊子の面付けで同じページが 2 回入っていることがある。中身が同じなら 1 つにする
                if out[key]['rows'] != rows:
                    raise SystemExit(f'{key} の表が 2 つあり中身が違う (p{out[key]["page"]} と p{i + 1})')
                continue
            out[key] = {'page': i + 1, 'rows': rows, 'text': text}
    for k in ('burnable', 'resource'):
        if k not in out:
            raise SystemExit(f'{k} の表が見つからない')
    json.dump(out, sys.stdout, ensure_ascii=False)


if __name__ == '__main__':
    main()
