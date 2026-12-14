# セルの記号を、表の「第 n 曜日」の文と突き合わせる。ずれは★注記で説明できるかを目で確かめるために並べる。
import json, sys, datetime as dt, unicodedata
D = sys.argv[1]
def cal(n): return {dt.date.fromisoformat(k): [unicodedata.normalize('NFKC', x) for x in v] for k, v in json.load(open(f'{D}/cal_{n}.json'))['cells'].items()}
S = dt.date(2026, 4, 1); days = [S + dt.timedelta(i) for i in range(365)]
nth = lambda d: (d.day-1)//7+1
def check(name, rules):
    c = cal(name); print('==', name)
    for lab, (wd, ns) in rules.items():
        want = {d for d in days if d.weekday() == wd and nth(d) in ns}
        got = {d for d, v in c.items() if any(lab in x.replace('・', '/').split('/') for x in v)}
        print(f'  {lab}: 規則{len(want)} 記号{len(got)}  規則だけ {sorted(str(d) for d in want-got)}  記号だけ {sorted(str(d) for d in got-want)}')
check('jyouhana', {'不1': (1, (2, 4)), '資1': (1, (1, 3)), '不2': (4, (2, 4)), '資2': (4, (1, 3)),
                   'A': (2, (1,)), 'B': (2, (2,)), 'C': (2, (3,)), 'D': (2, (4,)),
                   'Aプラ': (3, (3,)), 'Bプラ': (3, (4,)), 'Cプラ': (3, (1,)), 'Dプラ': (3, (2,))})
check('tairakamitaira', {'平不': (2, (1,)), '平資': (2, (4,)), '平プラ': (2, (2,)), '上平不': (2, (2,)), '上平資': (2, (3,)), '上平プラ': (2, (1,))})
check('toga', {'不A': (2, (1,)), '資A': (2, (3,)), '不B': (2, (2,)), '資B': (2, (4,))})
check('inami', {'A': (2, (1,)), 'Bプラ': (2, (1,)), 'B': (2, (3,)), 'Aプラ': (2, (3,))})
check('fukuno', {'A': (4, (1,)), 'Bプラ': (4, (1,)), 'B': (4, (3,)), 'Aプラ': (4, (3,))})
fm = json.load(open(f'{D}/fm_tables.json'))
print('== fukumitu')
for i, r in enumerate(fm):
    ds = [dt.date.fromisoformat(x) for x in r['dates']]
    import re
    wd = '月火水木金'.index(re.search(r'([月火水木金])曜', r['label']).group(1))
    ns = tuple(int(x) for x in re.findall(r'第([1-4１-４])', unicodedata.normalize('NFKC', r['label'])))
    want = {d for d in days if d.weekday() == wd and nth(d) in ns}
    dev = sorted(str(d) for d in set(ds)-want)
    print(f'  {i:2d} {r["label"][-20:]}: 規則だけ {sorted(str(d) for d in want-set(ds))} 表だけ {dev}', '赤=ずれ' if dev == r['red'] else f'赤 {r["red"]}')
