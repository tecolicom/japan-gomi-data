#!/usr/bin/env python3
"""前橋市 PDF 版カレンダー (r8shimoNN.pdf) の 1 ページ目を、文字層の位置で読む。

使い方: python3 -I parse_cal.py <PDF のディレクトリ> <out cal.json> [<out pos.json>]

読み方 (PR の生成器・書き起こしは見ずに作成):
- 月の見出し = 大きい数字 (size 約 29.8) と「月」。曜日見出し「日 SUN」の行でブロックを区切る
- 日の数字 = MyriadPro-Bold size 16.7。同じブロックの中で 1..末日 が 1 回ずつ出ることを確かめる
- 列 (曜日) = 数字の右端 x1 を 7 つの列位置に当てる。列の曜日が実際の暦の曜日と合うことを全日で確かめる
- マスの札 = 日の数字の右、次の列の数字の左までにある英語 (size 8.1)・日本語 (13.5)・㊡ (18.9)
  英語と日本語の札が同じ区分を指さなければ止まる。知らない札は止まる
出力: {No: {"YYYY-MM-DD": 区分 または "㊡" または null}} と表紙の No.
"""
import sys, os, re, json, datetime, calendar
import pdfplumber

EN = {
    'Burnable': '可燃', 'PlasticPackaging': 'プラ容器', 'Non-Burnable': '不燃', 'Recyclable': '資源',
    'Paper・Clothes': '紙衣類',
}
PAIR = {
    ('Burnable', '可燃'): '可燃', ('PlasticPackaging', 'プラ容器'): 'プラ容器', ('Non-Burnable', '不燃'): '不燃',
    ('Recyclable', '資源'): '資源', ('Paper・Clothes', '紙･衣類等'): '紙衣類',
    # 富士見地区 (No.23・24): 英語は Recyclable のまま、日本語が品目
    ('Recyclable・Paper・Clothes', '資源･紙･衣類等'): '資源と紙衣類',
    ('Recyclable', 'ペット'): 'ペット', ('Recyclable', 'かん'): 'かん', ('Recyclable', 'びん'): 'びん',
}
JA = {'可燃': '可燃', 'プラ容器': 'プラ容器', '不燃': '不燃', '資源': '資源', '紙･衣類等': '紙衣類'}
YEAR = {9: 2026, 10: 2026, 11: 2026, 12: 2026, 1: 2027, 2: 2027, 3: 2027}


def near(a, b, t=0.6):
    return abs(a - b) <= t


def parse(path, extra_en, extra_ja):
    pdf = pdfplumber.open(path)
    assert len(pdf.pages) == 2, (path, len(pdf.pages))
    pg = pdf.pages[0]
    ws = pg.extract_words(extra_attrs=['size', 'fontname'], keep_blank_chars=False)
    # 表紙の番号
    no = [w['text'] for w in ws if re.fullmatch(r'№\d+', w['text'])]
    assert len(set(no)) == 1, no
    title = ' '.join(w['text'] for w in ws if w['top'] < 60 and w['x0'] < 420)
    # ブロック: 「日」(size 10.8) の見出し。同じ場所に 2 重に置かれているのでまとめる
    heads = sorted({(round(w['x0']), round(w['top'])) for w in ws if w['text'] == '日' and near(w['size'], 10.8, 0.3)})
    assert len(heads) == 7, heads
    months = [w for w in ws if w['size'] > 25 and re.fullmatch(r'\d+', w['text'])]
    # 斜線で 2 日を入れた日曜のマス (1 月の 24/31) は数字が小さい (size 13.5)
    days = [w for w in ws if 'Myriad' in w['fontname'] and re.fullmatch(r'\d+', w['text'])
            and (near(w['size'], 16.7, 0.3) or near(w['size'], 13.5, 0.3))]
    # 札の候補 = 日の数字以外のすべての語 (大きさで絞らない。知らない語がマスにあれば止まる)
    labels = [w for w in ws if 'Myriad' not in w['fontname']]
    out = {}
    pos = {}
    used = set()
    for hx, hy in heads:
        left = hx < 600
        nexty = min([y for x, y in heads if (x < 600) == left and y > hy] or [pg.height])
        ms = [m for m in months if (m['x0'] < 600) == left and hy - 5 <= m['top'] < nexty - 5 and m['x0'] < hx]
        assert len(ms) == 1, (path, hx, hy, [m['text'] for m in ms])
        mon = int(ms[0]['text'])
        y = YEAR[mon]
        nd = calendar.monthrange(y, mon)[1]
        ds = [d for d in days if (d['x0'] < 600) == left and hy < d['top'] < nexty - 3 and d['x0'] > hx - 5]
        nums = sorted(int(d['text']) for d in ds)
        assert nums == list(range(1, nd + 1)), (path, mon, nums)
        # 列: 日曜の 1 日目の x1 から各曜日の列を割り出す。列ごとの x1 を集める
        col_x1 = {}
        for d in ds:
            wd = datetime.date(y, mon, int(d['text'])).weekday()  # 月=0
            if near(d['size'], 13.5, 0.3):
                assert wd == 6, (path, mon, d['text'])  # 斜線のマスは日曜だけ
                continue
            col = (wd + 1) % 7  # 日=0
            col_x1.setdefault(col, set()).add(round(d['x1'], 0))
        # 同じ列の数字は右端がそろう (許容 5pt。1 桁と 2 桁で x1 が 4pt ほどずれる)
        for c, xs in col_x1.items():
            assert max(xs) - min(xs) <= 5, (path, mon, c, xs)
        cx = [None] * 7
        for c in range(7):
            cx[c] = sum(col_x1[c]) / len(col_x1[c])
        assert all(cx[i] < cx[i + 1] - 30 for i in range(6)), (path, mon, cx)
        # 同じ行 (top が同じ) の数字は左から右へ曜日順
        for d in ds:
            dn = int(d['text'])
            wd = (datetime.date(y, mon, dn).weekday() + 1) % 7
            x_lo = d['x1'] - 1
            if near(d['size'], 13.5, 0.3):
                x_lo = cx[0] - 20
            x_hi = (cx[wd + 1] - 18) if wd < 6 else d['x1'] + 60
            cell = [l for l in labels if x_lo <= l['x0'] < x_hi and d['top'] - 2 <= l['top'] <= d['top'] + 25]
            for l in cell:
                key = (round(l['x0'], 1), round(l['top'], 1), l['text'])
                assert key not in used, (path, mon, dn, key)
                used.add(key)
            cell.sort(key=lambda l: (round(l['top']), l['x0']))
            en = ''.join(l['text'] for l in cell if re.fullmatch(r'[A-Za-z・\-]+', l['text']))
            kyu = [l['text'] for l in cell if l['text'] == '㊡']
            ja = ''.join(l['text'] for l in cell if not re.fullmatch(r'[A-Za-z・\-]+', l['text']) and l['text'] != '㊡')
            date = '%04d-%02d-%02d' % (y, mon, dn)
            pos[date] = [round(x_lo + 1, 1), round(d['top'], 1), round(x_hi, 1), near(d['size'], 13.5, 0.3)]
            if kyu:
                assert kyu == ['㊡'] and not en and not ja, (path, date, kyu, en, ja)
                out[date] = '㊡'
            elif en or ja:
                # 英語と日本語の組で区分を決める。知らない組は止まる
                assert (en, ja) in PAIR, (path, date, en, ja)
                out[date] = PAIR[(en, ja)]
            else:
                out[date] = None
    # 札の語 (PAIR に出る語と㊡) で、どのマスにも入らなかったものが無いこと
    vocab = {'㊡', '可', '燃', '不', '資', '源'} | {x for p in PAIR for x in p} | {'Plastic', 'Packaging'}
    rest = sorted((round(l['x0'], 1), round(l['top'], 1), l['text']) for l in labels
                  if l['text'] in vocab and l['top'] > 150
                  and (round(l['x0'], 1), round(l['top'], 1), l['text']) not in used)
    return no[0], title, out, rest, pos


def main():
    src, outp = sys.argv[1], sys.argv[2]
    extra_en = {'Bottles': 'びん', 'Cans': 'かん', 'PETBottles': 'ペット', 'PETbottles': 'ペット'}
    extra_ja = {}
    res = {}
    allpos = {}
    for f in sorted(os.listdir(src)):
        m = re.fullmatch(r'r8shimo(\d+)\.pdf', f)
        if not m:
            continue
        no, title, cal, rest, pos = parse(os.path.join(src, f), extra_en, extra_ja)
        assert int(no[1:]) == int(m.group(1)), (f, no)
        n = str(int(m.group(1)))
        res[n] = cal
        allpos[n] = pos
        cnt = {}
        for v in cal.values():
            cnt[v] = cnt.get(v, 0) + 1
        print(n, no, len(cal), cnt, 'マス外の札:', rest)
    json.dump(res, open(outp, 'w'), ensure_ascii=False, indent=0, sort_keys=True)
    if len(sys.argv) > 3:  # マスの位置 (色で読む colors.py 用)
        json.dump(allpos, open(sys.argv[3], 'w'))


main()
