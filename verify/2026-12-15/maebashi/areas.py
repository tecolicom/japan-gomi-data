#!/usr/bin/env python3
"""町名の表 (51305.html / 51306.html) を読む。

使い方: python3 -I areas.py <html> <out rows.json>

表の行 = (町名, 番号の欄, 地区名)。番号の欄は「…No.N(…)」と括弧書きの例外「（○○は…No.M(…)）」。
出力: [{"table": 表の見出し, "town": 町名, "main": N, "exc": [[説明, M], …], "chiku": 地区名, "raw": 番号の欄の文字}]
表の外の文 (注記) は notes に入れる。
"""
import sys, re, json, html
from html.parser import HTMLParser


class P(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tables = []
        self.cur = None
        self.row = None
        self.cell = None
        self.cap = None
        self.text_outside = []
        self.skip = 0

    def handle_starttag(self, tag, attrs):
        if tag in ('script', 'style'):
            self.skip += 1
        if tag == 'table':
            self.cur = {'caption': '', 'rows': []}
        elif tag == 'caption':
            self.cap = []
        elif tag == 'tr' and self.cur is not None:
            self.row = []
        elif tag in ('td', 'th') and self.row is not None:
            self.cell = []

    def handle_endtag(self, tag):
        if tag in ('script', 'style'):
            self.skip -= 1
        if tag == 'table':
            self.tables.append(self.cur)
            self.cur = None
        elif tag == 'caption':
            self.cur['caption'] = ''.join(self.cap).strip()
            self.cap = None
        elif tag == 'tr' and self.row is not None:
            self.cur['rows'].append(self.row)
            self.row = None
        elif tag in ('td', 'th') and self.cell is not None:
            self.row.append(re.sub(r'\s+', '', ''.join(self.cell)))
            self.cell = None

    def handle_data(self, data):
        if self.skip:
            return
        if self.cap is not None:
            self.cap.append(data)
        elif self.cell is not None:
            self.cell.append(data)
        elif self.cur is None and data.strip():
            self.text_outside.append(data.strip())


def main():
    t = open(sys.argv[1], encoding='utf-8').read()
    p = P()
    p.feed(t)
    rows = []
    for tb in p.tables:
        for r in tb['rows']:
            if len(r) < 2 or r[0] in ('町名', '自治会名') or '番号' in r[1] and 'No.' not in r[1]:
                print('見出し行:', tb['caption'], r)
                continue
            raw = r[1]
            nums = re.findall(r'No\.?(\d+)', raw)
            if not nums and len(r) >= 3 and r[0].startswith('赤城白川'):
                # 富士見町の表: (西/東, 町名の列挙, 番号)
                m = re.search(r'No\.(\d+)', r[2])
                rows.append({'table': tb['caption'], 'town': r[1], 'main': int(m.group(1)), 'exc': [],
                             'chiku': r[3] if len(r) > 3 else '', 'raw': r[2], 'fujimi': r[0]})
                continue
            if not nums:
                print('番号の無い行:', tb['caption'], r)
                continue
            # 主の番号 = 括弧の外の最初の No.
            m = re.match(r'[^（(]*?No\.(\d+)(?:\(PDFファイル:[\d.]+MB\)|\(テキストファイル:[\d.]+KB\)|\([^)]*\))?', raw)
            assert m, r
            main_no = int(m.group(1))
            rest = raw[m.end():]
            exc = []
            if rest:
                assert rest[0] in '（(' and rest[-1] in '）)', (r, rest)
                body = rest[1:-1]
                pos = 0
                for mm in re.finditer(r'(.*?)(?:では|は、|は)?(?:資*資源・)?ごみ収集カレンダーNo\.(\d+)(?:\([^)]*\))?、?', body):
                    assert mm.start() == pos, (r, body[pos:])
                    pos = mm.end()
                    # 説明の無い番号 (「南部の一部は…No.7、…No.19」) は前の説明の続き
                    desc = mm.group(1) or (exc[-1][0] if exc else None)
                    assert desc, (r, body)
                    exc.append([desc, int(mm.group(2))])
                assert pos == len(body), (r, body[pos:])
            assert len(nums) == 1 + len(exc), (r, nums)
            rows.append({'table': tb['caption'], 'town': r[0], 'main': main_no, 'exc': exc,
                         'chiku': r[2] if len(r) > 2 else '', 'raw': raw})
    notes = [s for s in p.text_outside if re.search(r'No\.\d|自治会|赤城白川|元総社中', s)]
    print(len(p.tables), '表', len(rows), '行')
    for s in notes:
        print('表の外:', s)
    json.dump({'rows': rows, 'notes': notes}, open(sys.argv[2], 'w'), ensure_ascii=False, indent=1)


main()
