#!/usr/bin/env python3
"""自分の全日展開 (mine.json) と PR の全日展開 (yaml.json) を比べる。

使い方: python3 -I compare.py mine.json yaml.json
"""
import sys, json, datetime

mine = json.load(open(sys.argv[1]))
pr = json.load(open(sys.argv[2]))
assert sorted(mine) == sorted(pr), (sorted(mine), sorted(pr))
days = []
d = datetime.date(2026, 10, 1)
while d <= datetime.date(2027, 3, 31):
    days.append(d.isoformat())
    d += datetime.timedelta(days=1)
assert len(days) == 182
nday = ncol = npair = nbad = nunk = 0
for n in sorted(mine, key=int):
    c = pr[n]
    assert all(days[0] <= x <= days[-1] for x in c['cal']), n
    unk = set()
    for u in c['unknown']:
        x = datetime.date.fromisoformat(u['from'])
        while x <= datetime.date.fromisoformat(u['to']):
            unk.add(x.isoformat())
            x += datetime.timedelta(days=1)
    for d in days:
        nday += 1
        p = sorted(c['cal'].get(d, []))
        if d in mine[n]['conflict']:
            nunk += 1
            ok = d in unk
            print('No.%s %s: 資料が食い違う日 (PDF %s / テキスト %s)。PR: %s %s → %s' % (
                n, d, mine[n]['conflict'][d]['pdf'], mine[n]['conflict'][d]['txt'], '不明' if d in unk else '不明でない', p,
                '扱いは妥当' if ok else '要確認'))
            if not ok:
                nbad += 1
            continue
        m = mine[n]['cal'].get(d, [])
        if d in unk:
            print('No.%s %s: PR は不明、資料は一致 %s' % (n, d, m))
            nbad += 1
            continue
        if m:
            ncol += 1
            npair += len(m)
        if m != p:
            nbad += 1
            print('不一致 No.%s %s: 資料 %s / PR %s' % (n, d, m, p))
print('%d コース × %d 日 = %d 日、収集日 %d、(日付, 種別) %d 組、不一致 %d、資料どうしが食い違う日 %d' % (
    len(mine), len(days), nday, ncol, npair, nbad, nunk))
