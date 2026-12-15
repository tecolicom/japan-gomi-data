#!/usr/bin/env python3
"""東川町: 自分の書き起こし (read_cells.py の cells.json) から、区域ごとの規則を引く。

表の語 1 つずつを「どの町・丁目・番 (または号・線) を指すか」に手で直したもの (TERMS)。
語がそのマスにあることを cells.json で assert する (語を 1 つ残らず使うことも)。
PR の書き起こし・生成器を見る前に書いた。区域名の形だけは PR の展開 (yaml.json) の area 名に合わせて引けるようにした。

規則の読み (自分で決めたもの):
- 「月の n 回目」= その月の n 回目のその曜日。5 回目は収集なし
- 同じ表で丁目まるごとの語と番つきの語の両方に当たるときは番つきの語を採る
- 番つきの語が 2 つのマスで当たる・どの語にも当たらない → その区分は不明 (None)
- 「１号〜東１２号」= 1 号と東 2〜12 号 (ABR に東1号は無い)。「西２号〜西１２号」= 西 2〜12 号
"""
import json, re, unicodedata

N = lambda s: unicodedata.normalize('NFKC', s)
R = lambda a, b: set(range(a, b + 1))

# (表, マス, 語, 対象のリスト)。対象 = ('町', 町名, 丁目集合, 番集合 or None) / ('号', 名前集合, 区間 or None) / ('名', 名前)
B, NB, RS = 'burnable', 'nonburnable', 'resource'
TERMS = [
 # 燃やせるごみ: マス = 曜日 (上段 r2 / 下段 r3)
 (B, 'MO', 'c1r2', '東町１〜３丁目', [('町', '東町', R(1, 3), None)]),
 (B, 'MO', 'c1r2', '東町４丁目1〜７番', [('町', '東町', {4}, R(1, 7))]),
 (B, 'MO', 'c1r2', '南町３・４丁目', [('町', '南町', {3, 4}, None)]),
 (B, 'TU', 'c2r2', '南町１・２丁目', [('町', '南町', {1, 2}, None)]),
 (B, 'TU', 'c2r2', '西町１丁目', [('町', '西町', {1}, None)]),
 (B, 'TU', 'c2r2', '新栄団地', [('名', '新栄団地')]),
 (B, 'TU', 'c2r3', '西町６・７丁目', [('町', '西町', {6, 7}, None)]),
 (B, 'TU', 'c2r3', '西町１０〜１２丁目', [('町', '西町', R(10, 12), None)]),
 (B, 'TU', 'c2r3', '西町８丁目１１〜２９番', [('町', '西町', {8}, R(11, 29))]),
 (B, 'TU', 'c2r3', '西町９丁目８〜３０番', [('町', '西町', {9}, R(8, 30))]),
 (B, 'TU', 'c2r3', '北町６・７丁目', [('町', '北町', {6, 7}, None)]),
 (B, 'TU', 'c2r3', '北町１０〜１３丁目', [('町', '北町', R(10, 13), None)]),
 (B, 'TU', 'c2r3', '北町８丁目１１〜１５番', [('町', '北町', {8}, R(11, 15))]),
 (B, 'TU', 'c2r3', '北町９丁目１１〜１５番', [('町', '北町', {9}, R(11, 15))]),
 (B, 'TU', 'c2r3', '西７号〜西１２号', [('号', {f'西{n}号' for n in R(7, 12)}, None)]),
 (B, 'WE', 'c3r2', '西町２・３丁目', [('町', '西町', {2, 3}, None)]),
 (B, 'WE', 'c3r2', '西町４・５丁目', [('町', '西町', {4, 5}, None)]),
 (B, 'WE', 'c3r2', 'キトウシ西１丁目', [('町', 'キトウシ西', {1}, None)]),
 (B, 'WE', 'c3r2', 'キトウシ南１・２丁目', [('町', 'キトウシ南', {1, 2}, None)]),
 (B, 'WE', 'c3r2', '東町４丁目９〜１５番', [('町', '東町', {4}, R(9, 15))]),
 (B, 'WE', 'c3r3', '西２号〜西６号', [('号', {f'西{n}号' for n in R(2, 6)}, None)]),
 (B, 'WE', 'c3r3', '北７線（西２号〜東８号）', [('名', '北7線(西2号〜東8号)')]),
 (B, 'TH', 'c4r2', '北町１〜３丁目', [('町', '北町', R(1, 3), None)]),
 (B, 'TH', 'c4r2', '北町４丁目１〜１２番', [('町', '北町', {4}, R(1, 12))]),
 (B, 'TH', 'c4r2', '北町５丁目１〜１１番', [('町', '北町', {5}, R(1, 11))]),
 (B, 'TH', 'c4r3', '１号〜東１２号', [('号', {'1号'} | {f'東{n}号' for n in R(2, 12)}, None)]),
 (B, 'TH', 'c4r3', '東８号北１丁目', [('町', '東8号北', {1}, None)]),
 (B, 'TH', 'c4r3', '北５線（１号〜東１０号）', [('名', '北5線(1号〜東10号)')]),
 (B, 'FR', 'c5r2', '北町７丁目２〜５番', [('町', '北町', {7}, R(2, 5))]),
 (B, 'FR', 'c5r2', '北町８丁目１〜９番', [('町', '北町', {8}, R(1, 9))]),
 (B, 'FR', 'c5r2', '北町９丁目１〜９番', [('町', '北町', {9}, R(1, 9))]),
 (B, 'FR', 'c5r2', '西町７丁目２番', [('町', '西町', {7}, {2})]),
 (B, 'FR', 'c5r2', '西町８丁目１〜１０番', [('町', '西町', {8}, R(1, 10))]),
 (B, 'FR', 'c5r2', '西町９丁目１〜７番', [('町', '西町', {9}, R(1, 7))]),
 # 燃やせないゴミ: マス = (回, 曜日)
 (NB, '1-TU', 'c1r2', '西１１号・西１２号', [('号', {'西11号', '西12号'}, None)]),
 (NB, '1-WE', 'c2r2', '西町１０〜１２丁目', [('町', '西町', R(10, 12), None)]),
 (NB, '1-WE', 'c2r2', '西９号・西１０号', [('号', {'西9号', '西10号'}, None)]),
 (NB, '1-WE', 'c2r2', '北町１０〜１３丁目', [('町', '北町', R(10, 13), None)]),
 (NB, '1-WE', 'c2r2', '新栄団地（戸別収集）', [('名', '新栄団地')]),
 (NB, '1-TH', 'c3r2', '西町６・７丁目', [('町', '西町', {6, 7}, None)]),
 (NB, '1-TH', 'c3r2', '西町８丁目１１〜２９番', [('町', '西町', {8}, R(11, 29))]),
 (NB, '1-TH', 'c3r2', '西町９丁目８〜３０番', [('町', '西町', {9}, R(8, 30))]),
 (NB, '1-TH', 'c3r2', '北町６・７丁目', [('町', '北町', {6, 7}, None)]),
 (NB, '1-TH', 'c3r2', '西７号・西８号', [('号', {'西7号', '西8号'}, None)]),
 (NB, '1-TH', 'c3r2', '北町８丁目１１〜１５番', [('町', '北町', {8}, R(11, 15))]),
 (NB, '1-TH', 'c3r2', '北町９丁目９〜１１番', [('町', '北町', {9}, R(9, 11))]),
 (NB, '1-FR', 'c4r2', '東町１〜３丁目', [('町', '東町', R(1, 3), None)]),
 (NB, '1-FR', 'c4r2', '東町４丁目１〜７番', [('町', '東町', {4}, R(1, 7))]),
 (NB, '1-FR', 'c4r2', '南町３・４丁目', [('町', '南町', {3, 4}, None)]),
 (NB, '2-TU', 'c1r3', '西５号・西６号', [('号', {'西5号', '西6号'}, None)]),
 (NB, '2-TU', 'c1r3', '北町４丁目１２・１３番', [('町', '北町', {4}, {12, 13})]),
 (NB, '2-WE', 'c2r3', '西３号・西４号', [('号', {'西3号', '西4号'}, None)]),
 (NB, '2-WE', 'c2r3', 'キトウシ西１丁目', [('町', 'キトウシ西', {1}, None)]),
 (NB, '2-WE', 'c2r3', 'キトウシ南１・２丁目', [('町', 'キトウシ南', {1, 2}, None)]),
 (NB, '2-TH', 'c3r3', '西２号', [('号', {'西2号'}, None)]),
 (NB, '2-TH', 'c3r3', '北７線（西２号〜東８号）', [('名', '北7線(西2号〜東8号)')]),
 (NB, '2-FR', 'c4r3', '南町１・２丁目', [('町', '南町', {1, 2}, None)]),
 (NB, '2-FR', 'c4r3', '西町１丁目', [('町', '西町', {1}, None)]),
 (NB, '3-TU', 'c1r4', '１号', [('号', {'1号'}, None)]),
 (NB, '3-TU', 'c1r4', '北５線（１号〜東１０号）', [('名', '北5線(1号〜東10号)')]),
 (NB, '3-WE', 'c2r4', '東２号〜東５号（南〜北４線）', [('号', {f'東{n}号' for n in R(2, 5)}, '南〜北4線')]),
 (NB, '3-TH', 'c3r4', '東６号〜東１２号（南〜北２線）', [('号', {f'東{n}号' for n in R(6, 12)}, '南〜北2線')]),
 (NB, '3-TH', 'c3r4', '東８号北１丁目', [('町', '東8号北', {1}, None)]),
 (NB, '3-FR', 'c4r4', '西町２〜５丁目', [('町', '西町', R(2, 5), None)]),
 (NB, '3-FR', 'c4r4', '西町８丁目１〜１０番', [('町', '西町', {8}, R(1, 10))]),
 (NB, '3-FR', 'c4r4', '西町９丁目１〜７番', [('町', '西町', {9}, R(1, 7))]),
 (NB, '3-FR', 'c4r4', '北町７丁目２〜５番', [('町', '北町', {7}, R(2, 5))]),
 (NB, '3-FR', 'c4r4', '北町８・９丁目１〜９番', [('町', '北町', {8, 9}, R(1, 9))]),
 (NB, '4-FR', 'c4r5', '北町１〜３丁目', [('町', '北町', R(1, 3), None)]),
 (NB, '4-FR', 'c4r5', '北町４丁目１〜１２番', [('町', '北町', {4}, R(1, 12))]),
 (NB, '4-FR', 'c4r5', '北町５丁目１〜８番', [('町', '北町', {5}, R(1, 8))]),
 # 資源ごみ: マス = 1・3 回目 / 2・4 回目 (土)
 (RS, '13', 'c3r2', '西２号〜西１２号・１号〜東１２号',
  [('号', {f'西{n}号' for n in R(2, 12)} | {'1号'} | {f'東{n}号' for n in R(2, 12)}, None)]),
 (RS, '13', 'c3r2', '東町４丁目・西町４〜１２丁目', [('町', '東町', {4}, None), ('町', '西町', R(4, 12), None)]),
 (RS, '13', 'c3r2', '南町４丁目・北町４〜１３丁目', [('町', '南町', {4}, None), ('町', '北町', R(4, 13), None)]),
 (RS, '13', 'c3r2', 'キトウシ西１丁目・南１・２丁目', [('町', 'キトウシ西', {1}, None), ('町', 'キトウシ南', {1, 2}, None)]),
 (RS, '13', 'c3r2', '東８号北１丁目・新栄', [('町', '東8号北', {1}, None), ('名', '新栄団地')]),  # 「新栄」= 新栄団地と読む
 (RS, '24', 'c4r2', '東町１〜３丁目・西町１〜３丁目', [('町', '東町', R(1, 3), None), ('町', '西町', R(1, 3), None)]),
 (RS, '24', 'c4r2', '南町１〜３丁目・北町１〜３丁目', [('町', '南町', R(1, 3), None), ('町', '北町', R(1, 3), None)]),
]


def check_terms(cells):
    """TERMS の語がそのマスにあり、マスの語がすべて TERMS にあること。"""
    want = {}
    for t, slot, cell, term, _ in TERMS:
        want.setdefault((t, cell), []).append(term)
    skip = {B: {'c0r1', 'c0r2', 'c0r3', 'c1r1', 'c2r0', 'c2r1', 'c3r0', 'c3r1', 'c4r1', 'c5r1'},
            NB: {'c0r2', 'c0r3', 'c0r4', 'c0r5', 'c0r6', 'c1r1', 'c2r0', 'c2r1', 'c3r1', 'c4r1', 'c1r6', 'c2r6', 'c3r6', 'c4r6'},
            RS: {'c0r2', 'c1r2', 'c2r2', 'c3r0', 'c3r1', 'c4r1'}}
    n = 0
    for t in (B, NB, RS):
        for cell, lines in cells[t]['cells'].items():
            if cell in skip[t]:
                continue
            assert lines == want.get((t, cell)), (t, cell, lines, want.get((t, cell)))
            n += len(lines)
    assert n == len(TERMS), (n, len(TERMS))
    # 見出しの位置 (曜日・回) も確かめる
    c = cells[B]['cells']
    assert [c[f'c{i}r1'][0] for i in range(1, 6)] == ['月曜日', '火曜日', '水曜日', '木曜日', '金曜日']
    c = cells[NB]['cells']
    assert [c[f'c{i}r1'][0] for i in range(1, 5)] == ['火曜日', '水曜日', '木曜日', '金曜日']
    assert [c[f'c0r{j}'][0] for j in range(2, 6)] == ['月の１回目', '月の２回目', '月の３回目', '月の４回目']
    c = cells[RS]['cells']
    assert c['c3r1'] == ['月の１回目・３回目'] and c['c4r1'] == ['月の２回目・４回目'] and c['c2r2'] == ['土曜日']
    # マスと slot の対応
    col = {B: {1: 'MO', 2: 'TU', 3: 'WE', 4: 'TH', 5: 'FR'}, NB: {1: 'TU', 2: 'WE', 3: 'TH', 4: 'FR'}}
    for t, slot, cell, term, _ in TERMS:
        i, j = map(int, re.match(r'c(\d)r(\d)', cell).groups())
        if t == B: assert slot == col[B][i] and j in (2, 3)
        if t == NB: assert slot == f'{j - 1}-{col[NB][i]}'
        if t == RS: assert slot == {3: '13', 4: '24'}[i]
    return n


def parse_area(name):
    """PR の area 名 → ('町', 町, 丁目, ('all'|'in'|'ex', 番集合)) / ('号', 名, 区間) / ('名', 名)"""
    s = N(name)
    m = re.fullmatch(r'(東町|西町|南町|北町|キトウシ西|キトウシ南|東8号北)(\d+)丁目(?:\((.+)\))?', s)
    if m:
        town, ch, q = m.group(1), int(m.group(2)), m.group(3)
        if q is None:
            return ('町', town, ch, ('all', set()))
        ex = q.endswith('を除く')
        q2 = q[:-3] if ex else q
        mm = re.fullmatch(r'(\d+)(?:〜(\d+))?番', q2)
        assert mm, name
        a = int(mm.group(1)); b = int(mm.group(2) or a)
        return ('町', town, ch, ('ex' if ex else 'in', R(a, b)))
    m = re.fullmatch(r'((?:西|東)\d+号|1号)(?:\((.+)\))?', s)
    if m:
        return ('号', m.group(1), m.group(2))
    return ('名', s)


def lookup(area, table):
    """その表で area が当たる slot。戻り値 (slot or None, 理由)"""
    a = parse_area(area)
    spec, gen = set(), set()
    for t, slot, cell, term, targets in TERMS:
        if t != table: continue
        for tg in targets:
            if tg[0] != a[0]: continue
            if a[0] == '名':
                if tg[1] == a[1]: spec.add((slot, term))
            elif a[0] == '号':
                if a[1] in tg[1]:
                    if tg[2] is None: spec.add((slot, term))
                    elif a[2] == tg[2]: spec.add((slot, term))
                    elif a[2] is None: raise SystemExit(f'{area}: 表は区間つき {term}')
                    # 区間が違う (北n線より北) → 当たらない
            else:
                _, town, chs, bans = tg
                if town != a[1] or a[2] not in chs: continue
                kind, s = a[3]
                if bans is None: gen.add((slot, term))
                elif kind == 'in':
                    if s <= bans: spec.add((slot, term))
                    elif s & bans: raise SystemExit(f'{area}: {term} と一部だけ重なる (単位が粗い)')
                elif kind == 'ex':
                    if not bans <= s: raise SystemExit(f'{area}: 除く番が {term} を覆わない')
                else:
                    raise SystemExit(f'{area}: 丁目まるごとの area だが表は番つき {term}')
    slots = {s for s, _ in spec}
    if len(slots) == 1: return slots.pop(), 'ok'
    if len(slots) > 1: return None, '2 つのマス: ' + ' / '.join(f'{t}({s})' for s, t in sorted(spec))
    slots = {s for s, _ in gen}
    if len(slots) == 1: return slots.pop(), 'ok'
    if len(slots) > 1: return None, '2 つのマス: ' + ' / '.join(f'{t}({s})' for s, t in sorted(gen))
    return None, '表に無い'


if __name__ == '__main__':
    import sys
    cells = json.load(open(sys.argv[1]))
    print('語', check_terms(cells), '個がマスの読みと一致 (TERMS)')
