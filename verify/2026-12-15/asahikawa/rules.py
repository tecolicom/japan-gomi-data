# 書き起こし (a2.json) から、色ごとの曜日・隔週の交互・年末年始の休みを列挙する。
# 使い方: python3 -I rules.py <a2.json>
import sys, json, datetime as dt
from collections import Counter
WD = '月火水木金土日'
j = json.load(open(sys.argv[1]))
days = [dt.date(2026, 4, 1)+dt.timedelta(i) for i in range(365)]
for p, c in j.items():
    print('##', p)
    wk = {}
    for s in 'YBPGST':
        ds = [d for d in days if s in c[str(d)]]
        wds = Counter(WD[d.weekday()] for d in ds)
        wk[s] = set(d.weekday() for d in ds)
        print(' ', s, dict(wds), 'n', len(ds))
    # 毎週の色: その曜日で色の無い日
    for s in 'YBP':
        miss = [str(d) for d in days if d.weekday() in wk[s] and s not in c[str(d)]]
        print('  毎週', s, 'の抜け:', miss)
    assert all(('G' in c[str(d)]) == ('S' in c[str(d)]) for d in days)
    # 隔週: G と T の曜日が同じで、収集のある週だけ並べると交互
    assert wk['G'] == wk['T'] and len(wk['G']) == 1, (wk['G'], wk['T'])
    seq = [(d, 'G' if 'G' in c[str(d)] else 'T' if 'T' in c[str(d)] else '-') for d in days if d.weekday() in wk['G']]
    assert not any('G' in c[str(d)] and 'T' in c[str(d)] for d in days)
    print('  隔週の曜日', WD[next(iter(wk['G']))], '最初', seq[0], ' 無い週:', [str(d) for d, s in seq if s == '-'])
    act = [s for d, s in seq if s != '-']
    print('  交互が崩れる所:', [i for i in range(1, len(act)) if act[i] == act[i-1]])
    print('  12/14〜1/16:', ' '.join(f'{d.month}/{d.day}{s}' for d, s in seq if dt.date(2026, 12, 14) <= d <= dt.date(2027, 1, 16)))
    print('  年末年始 12/28〜1/5:', ' '.join(f"{d.month}/{d.day}({WD[d.weekday()]}){''.join(c[str(d)]) or '-'}" for d in days if dt.date(2026, 12, 28) <= d <= dt.date(2027, 1, 5)))
    print('  収集日', sum(1 for d in days if c[str(d)]))
