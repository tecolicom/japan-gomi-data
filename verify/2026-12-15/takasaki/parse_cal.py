"""年間収集カレンダー (高崎・箕郷・群馬・榛名・吉井) の「燃やせないごみ・資源物収集日」の表を読む。

使い方: python3 -I parse_cal.py <PDF のあるディレクトリ> <出力 cal.json>

読み方 (PR の生成器・verify は見ずに書いた):
- 日の数字は文字層 (pdfplumber)。数字だけの語を段 (top) でまとめ、1 段 12 個の段の x から 12 列 (4月〜3月) を決める。
  2 段で 1 まとまり (月 2 回)。数字が 11 個の段は欠けた列を「収集なし」のマスとして None にする。
- 高崎地域: まとまりの見出し (「1・3月曜」) は x≒488 の縦書きの字、町内会名は左右いっぱいの横罫の間の行、
  燃やせるごみの曜日はページの見出し。すべて文字層。
- 箕郷・群馬・榛名・吉井: 見出し・町内会名は図形 (吉井の町内会名だけ文字層にもある)。
  画像 (pypdfium2 で 2 倍に描いたもの) を目視して下の MANUAL に上から順に写した。
- 月の並び (4月〜3月) は高崎地域は文字層の見出し、ほかは画像で確かめた。
"""
import sys, json, re, datetime, os
import pdfplumber

MONTHS = [(2026, m) for m in range(4, 13)] + [(2027, m) for m in (1, 2, 3)]
WD = '月火水木金土日'

def digit_rows(page, x0, x1, y0, y1, minsize=9):
    ws = [w for w in page.extract_words(extra_attrs=['size'])
          if re.fullmatch(r'\d{1,2}', w['text']) and x0 <= (w['x0'] + w['x1']) / 2 <= x1
          and y0 <= w['top'] <= y1 and w['size'] >= minsize]
    ws.sort(key=lambda w: w['top'])
    rows = []
    for w in ws:
        if rows and abs(rows[-1][0]['top'] - w['top']) < 4:
            rows[-1].append(w)
        else:
            rows.append([w])
    return [sorted(r, key=lambda w: w['x0']) for r in rows]

def to_grid(rows):
    full = [r for r in rows if len(r) == 12]
    assert full, 'no full row'
    cx = [sum((r[i]['x0'] + r[i]['x1']) / 2 for r in full) / len(full) for i in range(12)]
    pitch = (cx[-1] - cx[0]) / 11
    out = []
    for r in rows:
        assert len(r) in (11, 12), [w['text'] for w in r]
        line = [None] * 12
        for w in r:
            c = (w['x0'] + w['x1']) / 2
            i = min(range(12), key=lambda k: abs(cx[k] - c))
            assert abs(cx[i] - c) < pitch * 0.35, (w['text'], c, cx)
            assert line[i] is None
            line[i] = int(w['text'])
        out.append({'top': round(r[0]['top'], 1), 'days': line})
    return out

def blocks_from(grid):
    assert len(grid) % 2 == 0, len(grid)
    return [(grid[i], grid[i + 1]) for i in range(0, len(grid), 2)]

def dates_of(pair):
    """[(iso or None(収集なし), 月index, 段)]"""
    out = []
    for k, row in enumerate(pair):
        for i, d in enumerate(row['days']):
            y, m = MONTHS[i]
            out.append({'ym': f'{y}-{m:02d}', 'nth_row': k, 'date': None if d is None else datetime.date(y, m, d).isoformat()})
    return out

def takasaki(path):
    res = []
    with pdfplumber.open(path) as pdf:
        for pn, page in enumerate(pdf.pages):
            ws = page.extract_words(extra_attrs=['size'])
            # 月の見出し
            mh = [w['text'] for w in sorted((w for w in ws if re.fullmatch(r'\d{1,2}月', w['text']) and w['top'] < 185), key=lambda w: w['x0'])]
            assert mh == [f'{m}月' for _, m in MONTHS], mh
            head = [w for w in ws if abs(w['size'] - 21) < 0.5 and re.fullmatch(r'[月火水木金]・[月火水木金]', w['text'])]
            assert len(head) == 1
            burn = head[0]['text']
            hl = sorted({round(l['top'], 1) for l in page.lines if abs(l['top'] - l['bottom']) < 0.5 and l['x0'] < 40 and l['x1'] > 800})
            grid = to_grid(digit_rows(page, 500, 815, 190, 1075 if pn == 0 else 1190, 13))
            # 最後の罫 (下端) が lines に無いページは数字の最終段の下を下端にする
            bounds = [h for h in hl if h > 190]
            if bounds[-1] < grid[-1]['top']:
                bounds.append(grid[-1]['top'] + 40)
            for a, b in zip(bounds, bounds[1:]):
                rows = [g for g in grid if a < g['top'] < b]
                assert len(rows) == 2, (pn, a, b, rows)
                lab = ''.join(c['text'] for c in sorted((c for c in page.chars if 480 < c['x0'] < 500 and a < c['top'] < b), key=lambda c: c['top'])).replace(' ', '')
                assert re.fullmatch(r'[12]・[34][月火水木金]曜', lab), lab
                # 行をまとめ直す (top の近い字を 1 行に)
                cs = sorted((c for c in page.chars if 85 < c['x0'] < 480 and a < c['top'] < b), key=lambda c: (c['top'], c['x0']))
                tl = []
                for c in cs:
                    if tl and abs(tl[-1][0] - c['top']) < 3:
                        tl[-1][1].append(c)
                    else:
                        tl.append([c['top'], [c]])
                text = [''.join(c['text'] for c in sorted(l[1], key=lambda c: c['x0'])) for l in tl]
                res.append({'region': '高崎', 'page': pn + 1, 'burn': burn, 'label': lab, 'names_raw': text, 'dates': dates_of(rows)})
    return res

# 画像の目視で写した見出し (上から順)。names は画像の字のまま。
MANUAL = {
    '37139.pdf': ('箕郷', [(170, 600, 1e9)], [
        ('火・金', '1・3水曜', '本田上区 本田下区 新屋敷区 今宮区 生原1区 生原2区 生原中区 東区 金敷平区 風原 本村区 原山区 蟹沢区 下善地区 中善地区 上善地区 駒寄区 白川区 白川辻区 和田山区'),
        ('月・木', '2・4水曜', '第1区 第2区 第3区 第4区 第12区 第13区 第14区 第15区 南区 下芝区 新田上区 松之沢区 北松原区 西松原区 東松原区 卜神区 天神区 原中区 第9区 第10区 第11区北 第11区南'),
    ]),
    '37144.pdf': ('榛名', [(170, 600, 1e9)], [
        ('月・木', '1・3水曜', '下室田町 中室田町 上室田町 榛名山町 榛名湖町'),
        ('火・金', '2・4水曜', '上里見町 中里見町 下里見町 上大島町 高浜町 本郷町 白岩町 十文字町 宮沢町 三ツ子沢町 神戸町'),
    ]),
    '37141.pdf': ('群馬', [(160, 730, 1e9)], [
        ('火・金', '1・3木曜', '金古1区 金古2区 金古5区 金古町四ツ家愛宕 金古町土俵'),
        ('火・金', '1・3水曜', '金古町諏訪 金古6区 金古町王塚 足門9区 足門29区 足門町中央 足門町南 中里区'),
        ('火・金', '2・4木曜', '引間区 塚田区 稲荷台区 冷水区 後疋間区 東国分区 西国分区 北原区'),
        ('月・木', '1・3金曜', '保渡田区 井出区 三ツ寺区'),
        ('月・木', '2・4水曜', '棟高区 観音寺区 観音寺東区 菅谷区'),
        ('月・木', '2・4金曜', '中泉区 福島区'),
    ]),
    # 吉井: 左の表 (燃やせないごみ・資源物(飲料缶・びん類・乾電池など)) 8 まとまり、右の表 (資源物(紙類・ペットボトル)) 2 まとまり
    '37146.pdf': ('吉井', [(165, 480, 505), (165, 480, 1e9)], [
        ('月・木', '1・3火曜', '吉井川 吉井(かじ町を除く)'),
        ('月・木', '2・4火曜', '下長根 長根 西吉井団地'),
        ('月・木', '1・3金曜', '中島 馬庭 南陽台'),
        ('月・木', '2・4金曜', '多胡 高 神保 塩 東谷 大沢'),
        ('火・金', '1・3月曜', '岩崎 下奥平 上奥平 坂口 小根'),
        ('火・金', '2・4月曜', '矢田 多比良 深沢 石神 小串(東吉井団地を除く)'),
        ('火・金', '1・3木曜', '小棚(小根を除く) 片山 本郷(西吉井団地を除く) 塩川 かじ町 池'),
        ('火・金', '2・4木曜', '東吉井団地 黒熊 岩井 小暮'),
        ('月・木', '資源 1・3水曜', ''),
        ('火・金', '資源 2・4水曜', ''),
    ]),
}

def manual(path, key):
    region, areas, heads = MANUAL[key]
    res = []
    with pdfplumber.open(path) as pdf:
        page = pdf.pages[0]
        grids = []
        for k, (y0, y1, xmax) in enumerate(areas):
            xmin = {'37146.pdf': (205, 505), '37141.pdf': (320,)}.get(key, (380,))[k]
            grids += blocks_from(to_grid(digit_rows(page, xmin, min(xmax, 815), y0, y1, 9)))
        assert len(grids) == len(heads), (key, len(grids), len(heads))
        for pair, (burn, lab, names) in zip(grids, heads):
            res.append({'region': region, 'page': 1, 'burn': burn, 'label': lab, 'names_raw': names.split(), 'dates': dates_of(pair), 'top': pair[0]['top']})
    return res

def check_rule(b):
    """見出しの「第n・m X曜」と実日付を突き合わせ、ずれを返す"""
    m = re.search(r'([12])・([34])([月火水木金])曜', b['label'])
    ns = (int(m.group(1)), int(m.group(2))); wd = WD.index(m.group(3))
    dev = []
    for d in b['dates']:
        y, mo = map(int, d['ym'].split('-'))
        first = datetime.date(y, mo, 1)
        n = ns[d['nth_row']]
        exp = first + datetime.timedelta(days=(wd - first.weekday()) % 7 + 7 * (n - 1))
        if d['date'] != exp.isoformat():
            dev.append((exp.isoformat(), d['date']))
    return dev

if __name__ == '__main__':
    src, out = sys.argv[1], sys.argv[2]
    blocks = takasaki(os.path.join(src, '37135.pdf'))
    for k in MANUAL:
        blocks += manual(os.path.join(src, k), k)
    tot = 0
    for b in blocks:
        dev = check_rule(b)
        b['deviation'] = dev
        tot += len(b['dates'])
        print(b['region'], b['page'], b['burn'], b['label'], 'マス', len(b['dates']), 'ずれ', dev)
    print('まとまり', len(blocks), 'マス', tot)
    json.dump(blocks, open(out, 'w'), ensure_ascii=False, indent=1)
