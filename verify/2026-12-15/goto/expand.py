#!/usr/bin/env python3 -I
"""parse_cal.py の生の読み (札の文字 / マスの色) を種別の集合に直し、2 通りの読みを全日で突き合わせ、
規則 (曜日・第n曜日) を推定して規則からのずれを列挙する。

  python3 -I expand.py mine_raw.json mine.json

出力 mine.json: {pdf: {title, cal: {日付: [種別]}}}  種別は凡例の名前
(燃やすごみ / 燃やせないごみ / 有害ごみ / 資源ごみ1〜4 / すべて)。収集の無い日は載せない。
"""
import sys, json, datetime, collections

TEXT = {
    '燃やすごみ': ['燃やすごみ'], '燃やせないごみ': ['燃やせないごみ'], '有害ごみ': ['有害ごみ'],
    'かん、びん、ペットボトル': ['資源ごみ1'], '発泡スチロール製品': ['資源ごみ2'],
    '古紙類、古布類': ['資源ごみ3'], '金属製品': ['資源ごみ4'],
    '燃やせないごみ・有害ごみ': ['燃やせないごみ', '有害ごみ'],
    '有害ごみ・金属製品': ['有害ごみ', '資源ごみ4'],
    '資源ごみ2・3・4': ['資源ごみ2', '資源ごみ3', '資源ごみ4'],
    '分別をしたすべてのごみ': ['すべて'],
    '分分別別ををししたたすすべべててののごごみみ': ['すべて'],   # 半泊 2027-01-04: 同じ札が 2 回重ねて置いてある (画像で確認)
}
COLOR = {'全種別(3)': ['資源ごみ2', '資源ごみ3', '資源ごみ4'], '全種別(7)': ['すべて']}
WD = '月火水木金土日'


def main():
    raw = json.load(open(sys.argv[1]))
    out = {}
    for fn, v in raw.items():
        cal = {}; mism = []
        for dt, x in v['cal'].items():
            t = sorted({c for l in x['text'] for c in TEXT[l]})      # 未知の札は KeyError で止まる
            c = sorted({k for l in x['color'] for k in COLOR.get(l, [l])})
            if t != c:
                mism.append((dt, t, c))
            if t:
                cal[dt] = t
        for s in v['splits']:
            assert not s['labels'] and not s['colors'], (fn, s)      # 2 日入りのマス (日曜 24/31・土曜 1/8) に札も色も無い
        print(f"\n== {fn} {v['title']}  収集日 {len(cal)}  文字と色の食い違い {len(mism)}")
        for m in mism:
            print('   食い違い', m)
        rules(cal)
        out[fn] = {'title': v['title'], 'cal': cal}
    json.dump(out, open(sys.argv[2], 'w'), ensure_ascii=False, indent=1)


def nth(d):
    return (d.day - 1) // 7 + 1


def rules(cal):
    """種別ごとに「曜日 × 月の n 回目」の組で、年間を通じて大半 (7 割以上) 収集のある組を規則とみなし、
    規則の日なのに収集が無い日 / 規則に無いのに収集がある日を列挙する。"""
    d0 = datetime.date(2026, 4, 1)
    days = [d0 + datetime.timedelta(i) for i in range(365)]
    cats = sorted({c for v in cal.values() for c in v})
    for cat in cats:
        hit = collections.Counter(); tot = collections.Counter()
        for d in days:
            k = (d.weekday(), nth(d)); tot[k] += 1
            if cat in cal.get(d.isoformat(), []):
                hit[k] += 1
        rule = {k for k in tot if hit[k] / tot[k] >= 0.7}
        byw = collections.defaultdict(list)
        for w, n in sorted(rule):
            byw[w].append(n)
        desc = ' '.join(WD[w] + ('毎週' if ns == [1, 2, 3, 4, 5] else '第' + '・'.join(map(str, ns))) for w, ns in byw.items())
        miss = [d.isoformat() + WD[d.weekday()] for d in days if (d.weekday(), nth(d)) in rule and cat not in cal.get(d.isoformat(), [])]
        extra = [d.isoformat() + WD[d.weekday()] + f'(第{nth(d)})' for d in days if (d.weekday(), nth(d)) not in rule and cat in cal.get(d.isoformat(), [])]
        n = sum(cat in v for v in cal.values())
        print(f'   {cat}: {n} 日  規則 {desc}  規則の日で収集なし {miss}  規則外の収集 {extra}')


if __name__ == '__main__':
    main()
