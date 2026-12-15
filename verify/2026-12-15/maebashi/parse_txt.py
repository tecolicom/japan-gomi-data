#!/usr/bin/env python3
"""前橋市 テキスト版カレンダー (tekisutoshimohannkiNN.txt、市が配っている文字のカレンダー) を読む。

使い方: python3 -I parse_txt.py <テキストのディレクトリ> <out txt.json>

- 「N月」の行で月を切る。「可燃ごみは X曜日とY曜日 [※N日は除く]」は曜日 − 除く日、ほかの行は「区分は N日 N日 …」
- 見出し「令和8年度下半期ごみ収集カレンダー №N」が 1 回。別の年度の見出しが出たらそこで読むのをやめて報告する
- 知らない行・知らない区分・その月に無い日・同じ区分の 2 重書きは止まる
出力: {No: {"YYYY-MM-DD": [区分, …]}} (9 月〜3 月の全日。収集なしは [])
"""
import sys, os, re, json, datetime, calendar

YEAR = {9: 2026, 10: 2026, 11: 2026, 12: 2026, 1: 2027, 2: 2027, 3: 2027}
WD = {'月': 0, '火': 1, '水': 2, '木': 3, '金': 4, '土': 5, '日': 6}
KINDS = {'プラ容器': ['プラ容器'], '不燃ごみ': ['不燃'], '資源ごみ': ['資源'], '紙・衣類等': ['紙衣類'],
         'かん': ['かん'], 'ペットボトル': ['ペット'], 'びん': ['びん'], '資源ごみと紙・衣類等': ['資源と紙衣類']}


def parse(path, n):
    raw = open(path, 'rb').read()
    t = raw.decode('utf-8-sig')
    t = t.replace('\r\n', '\n')
    notes = []
    # 見出し
    heads = [(m.start(), m.group(0)) for m in re.finditer(r'令和\d+年度.半期ごみ収集カレンダー\s*[№No.]+\s*\d+', t)]
    assert heads and re.fullmatch(r'令和8年度下半期ごみ収集カレンダー\s*№%d' % n, heads[0][1]), (path, heads)
    if len(heads) > 1:
        notes.append('2 つ目の見出し %r (%d 文字目) 以降を捨てた (%d 文字)' % (heads[1][1], heads[1][0], len(t) - heads[1][0]))
        t = t[:heads[1][0]]
    t = t[heads[0][0] + len(heads[0][1]):]
    cal = {}
    mon = None
    seen = None
    order = []
    for line in t.split('\n'):
        s = re.sub(r'[\s　]+', ' ', line).strip()
        if not s:
            continue
        m = re.fullmatch(r'(\d+)月', s)
        if m:
            mon = int(m.group(1))
            assert mon in YEAR and mon not in order, (path, s)
            order.append(mon)
            seen = set()
            y = YEAR[mon]
            for d in range(1, calendar.monthrange(y, mon)[1] + 1):
                cal['%04d-%02d-%02d' % (y, mon, d)] = []
            continue
        assert mon is not None, (path, s)
        y = YEAR[mon]
        nd = calendar.monthrange(y, mon)[1]
        m = re.fullmatch(r'可燃ごみは ?(.)曜日と(.)曜(日?) ?(?:※(\d+)日は除く)?', s)
        if m:
            if not m.group(3):
                notes.append('%d月の可燃の行が「%s」(「日」が無い)' % (mon, s))
            m = re.fullmatch(r'可燃ごみは ?(.)曜日と(.)曜日? ?(?:※(\d+)日は除く)?', s)
            assert '可燃' not in seen, (path, mon, s)
            seen.add('可燃')
            wds = {WD[m.group(1)], WD[m.group(2)]}
            ex = int(m.group(3)) if m.group(3) else None
            if ex is not None:
                assert 1 <= ex <= nd and datetime.date(y, mon, ex).weekday() in wds, (path, mon, s, '除く日が可燃の曜日でない')
            for d in range(1, nd + 1):
                if datetime.date(y, mon, d).weekday() in wds and d != ex:
                    cal['%04d-%02d-%02d' % (y, mon, d)].append('可燃')
            cal.setdefault('_wd', {})[str(mon)] = [sorted(wds), ex]
            continue
        m = re.fullmatch(r'(.+?)は((?: ?\d+日)+)', s)
        assert m and m.group(1) in KINDS, (path, mon, s)
        k = m.group(1)
        assert k not in seen, (path, mon, s)
        seen.add(k)
        ds = [int(x) for x in re.findall(r'(\d+)日', m.group(2))]
        assert ds == sorted(set(ds)) and all(1 <= d <= nd for d in ds), (path, mon, s)
        for d in ds:
            cal['%04d-%02d-%02d' % (y, mon, d)] += KINDS[k]
    assert order == [9, 10, 11, 12, 1, 2, 3], (path, order)
    return cal, notes


def main():
    src, outp = sys.argv[1], sys.argv[2]
    res = {}
    for f in sorted(os.listdir(src)):
        m = re.fullmatch(r'tekisutoshimohannki(\d+)\.txt', f)
        if not m:
            continue
        n = int(m.group(1))
        cal, notes = parse(os.path.join(src, f), n)
        wd = cal.pop('_wd')
        res[str(n)] = cal
        w = {tuple(v[0]) for v in wd.values()}
        assert len(w) == 1, (f, wd)
        print(n, '可燃の曜日', ''.join('月火水木金土日'[i] for i in w.pop()), '除く', {k: v[1] for k, v in wd.items() if v[1]}, *notes)
    json.dump(res, open(outp, 'w'), ensure_ascii=False, indent=0, sort_keys=True)


main()
