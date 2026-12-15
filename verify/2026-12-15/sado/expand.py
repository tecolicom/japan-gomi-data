#!/usr/bin/env python3 -I
"""parse_cal.py の cells.json から、PDF ごとの全日の暦 (mine.json) を作る。

  1. 斜線マス (23/30・24/31) を割り当てる。帯の位置で決め、注記 (※…) と合うことを確かめる。
       上の帯 (マスの上端から)        → 上の日 (24 日)
       下の帯 (マスの下端まで)        → 下の日 (31 日)
       中ほどの帯 (17.2〜31.4pt)      → 両方の日  ← 資料に説明は無い。凡例 (毎週月曜) と合う読み方
  2. 色の読み (方法 A) と字の読み (方法 B) が全日で同じことを確かめる (色だけの斜線マスは色のみ)。
  3. 凡例 (品目ごとの曜日) を読み、凡例どおりの暦とマスの暦を全日で比べ、ずれを列挙する。

使い方: expand.py cells.json mine.json
"""
import sys, json, re, datetime, collections

cells = json.load(open(sys.argv[1]))
KEY = {'burn': ['burnable'], 'nonburn': ['non_burnable'], 'sodai': ['oversized'], 'hakka': ['spray_can'],
       'can': ['beverage_can', 'glass_bottle'], 'pet': ['pet_bottle'], 'pla': ['plastic'], 'paper': ['paper']}
HD = ['燃やすごみ', '燃やさないごみ', '発火性危険ごみ', '粗大ごみ', '空缶・空びん', 'ペットボトル', '廃プラスチック', '古紙回収', '廃乾電池']
HK = ['burn', 'nonburn', 'hakka', 'sodai', 'can', 'pet', 'pla', 'paper']
WD = '月火水木金土日'
Z2H = str.maketrans('０１２３４５６７８９', '0123456789')
D0, D1 = datetime.date(2026, 4, 1), datetime.date(2027, 3, 31)


def days():
    d = D0
    while d <= D1:
        yield d
        d += datetime.timedelta(1)


def nth(d):
    return (d.day - 1) // 7 + 1


def legend(hw):
    """凡例 → {品目: ('weekly', [曜日]) | ('nth', [n], 曜日, 月 or None) | ('shitei', [月])}"""
    heads = sorted([w for w in hw if w[2] in HD and 205 < w[1] < 250], key=lambda w: w[0])
    assert [h[2] for h in heads] == HD, heads
    rules, raw = {}, {}
    for i, k in enumerate(HK):
        x0, x1 = heads[i][0] - 12, heads[i + 1][0] - 12
        if k == 'paper':
            x0 -= 30     # 「毎月」が見出しより左に出る
        if k == 'pla':
            x1 -= 30
        ws = sorted([w for w in hw if 240 < w[1] < 335 and x0 <= w[0] < x1], key=lambda w: (w[1], w[0]))
        t = ''.join(w[2] for w in ws).translate(Z2H)
        raw[k] = t
        m = re.search(r'毎週(?:.*?)([月火水木金土])(?:・([月火水木金土]))?曜日', t)
        if k in ('burn', 'pla'):
            assert m, (k, t)
            rules[k] = ('weekly', [WD.index(x) for x in m.groups() if x])
            continue
        if '指定日' in t:
            months = [int(x) for x in re.findall(r'(\d+)月(?!曜)', t)]
            rules[k] = ('shitei', months)
            continue
        m = re.search(r'第(\d)(?:・第?(\d))?(?:・第?(\d))?([月火水木金土])曜日', t)
        if not m:  # 「毎月第2・第4」と「木曜日」が離れている組版
            m = re.search(r'第(\d)(?:・第?(\d))?(?:・第?(\d))?.*?([月火水木金土])曜日', t)
        assert m, (k, t)
        ns = [int(x) for x in m.groups()[:3] if x]
        months = None
        if '年5回' in t:
            months = [int(x) for x in re.findall(r'(\d+)月(?!曜)', t)]
            assert len(months) == 5, t
        else:
            assert '毎月' in t, (k, t)
        rules[k] = ('nth', ns, WD.index(m.group(4)), months)
    return rules, raw


def rule_cal(rules):
    cal = {}
    for d in days():
        s = set()
        for k, r in rules.items():
            if r[0] == 'weekly' and d.weekday() in r[1]:
                s.add(k)
            if r[0] == 'nth' and d.weekday() == r[2] and nth(d) in r[1] and (r[3] is None or d.month in r[3]):
                s.add(k)
        cal[d.isoformat()] = s
    return cal


out = {}
alldev = collections.defaultdict(list)
n_ab = 0
for f, r in sorted(cells.items()):
    assert not r['problems'], (f, r['problems'])
    A = {k: set(v) for k, v in r['cal_color'].items()}
    B = {k: set(v) for k, v in r['cal_text'].items()}
    notes = ' '.join(n[2] for n in r['notes'])
    split_log = []
    for s in r['splits']:
        d1, d2 = [f"{s['month']}-{d:02d}" for d in s['days']]
        A[d1], A[d2], B[d1], B[d2] = set(), set(), set(), set()
        for cat, x0, y0, x1, y1 in s['rects']:
            if abs(y0 - 17.2) < 0.5 and abs(y1 - 31.4) < 0.5:
                where, tg = '中', [d1, d2]
            elif y0 < 1 and y1 < 29:
                where, tg = '上', [d1]
            elif y1 > 44:
                where, tg = '下', [d2]
            else:
                raise SystemExit(f'{f} {s["month"]} {s["days"]} 帯の位置が未知 {cat} {y0} {y1}')
            for t in tg:
                A[t].add(cat)
                if cat in s['text_cats']:
                    B[t].add(cat)
                else:
                    B[t].add(cat)   # 色だけの帯 (字が無い)。方法 B では読めないので色に従う
                    split_log.append(f'{t} {cat} は色だけ')
            split_log.append(f'{s["month"]} {s["days"]} {cat} {where} → {[t[-2:] for t in tg]}')
        if set(s['text_cats']) - set(s['color_cats']):
            raise SystemExit(f'{f} 斜線マスに帯の無い字 {s}')
    # 注記と割り当てが合うこと (注記のある PDF は必ずここを通る)
    if '燃やさないは、24日のみ' in notes:
        assert 'nonburn' in A['2026-08-24'] and 'nonburn' not in A['2026-08-31']
    elif 'ペペッットト' in notes:   # 重ね刷り「※24日が「ペットボトル」31日が「空缶・空びん」」
        assert A['2026-08-24'] == {'pet'} and A['2026-08-31'] == {'can'}
    elif '古紙回収は、24日です' in notes:
        assert 'paper' in A['2026-08-24'] and 'paper' not in A['2026-08-31']
    elif '粗大ごみ、発火性危険ごみは23日・24日です' in notes:
        assert {'sodai', 'hakka'} <= A['2026-05-24'] and not A['2026-05-31'] and {'sodai', 'hakka'} <= A['2026-05-23']
    else:
        rest = [n[2] for n in r['notes'] if '松ケ崎' not in n[2] and '持込み' not in n[2]]
        assert not rest, (f, rest)
    assert len(A) == 365
    for d in A:
        if A[d] != B[d]:
            n_ab += 1
            print('色≠字', f, d, sorted(A[d]), sorted(B[d]))
    rules, raw = legend(r['header_words'])
    R = rule_cal(rules)
    dev = []
    for d in sorted(A):
        for k in HK:
            if rules[k][0] == 'shitei':
                continue
            a, b = k in A[d], k in R[d]
            if a != b:
                dev.append((d, k, 'マスにあり凡例に無い' if a else '凡例にありマスに無い'))
                alldev[(d, 'マス+' if a else 'マス-')].append(f'{f[:5]}:{k}')
    hw = r['header_words']
    title = ' | '.join(w[2] for w in sorted([w for w in hw if w[1] < 110], key=lambda w: (w[1] // 12, w[0])))
    caution = [w[2] for w in hw if 110 <= w[1] < 205 and '１月２３日' in w[2]]
    out[f] = {
        'title': title, 'caution': caution, 'legend_raw': raw,
        'rules': {k: list(v) for k, v in rules.items()},
        'notes': [n[2] for n in r['notes']], 'split_log': split_log,
        'deviations': dev,
        'shitei': {k: sorted(d for d in A if k in A[d]) for k in HK if rules[k][0] == 'shitei'},
        'cal': {d: sorted(set(x for k in A[d] for x in KEY[k])) for d in sorted(A)},
    }
    print(f, title)
    print('   凡例', {k: v for k, v in rules.items()})
    print('   斜線', split_log)
    print('   ずれ', len(dev), dev)
    if out[f]['shitei']:
        print('   指定日', out[f]['shitei'])
print('色と字の食い違い (全日):', n_ab)
print('--- 凡例とマスのずれ (日付ごと)')
for (d, s), v in sorted(alldev.items()):
    print(d, WD[datetime.date.fromisoformat(d).weekday()], s, len(v), ' '.join(v))
json.dump(out, open(sys.argv[2], 'w'), ensure_ascii=False, indent=0)
