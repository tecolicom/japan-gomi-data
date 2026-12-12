#!/usr/bin/env python3
"""truth.json の日付そのものの妥当性 (曜日・祝日・年末年始休業との重なり)。"""
import json, sys, datetime as dt
from collections import Counter
HOL = {'2026-04-29','2026-05-03','2026-05-04','2026-05-05','2026-05-06','2026-07-20','2026-08-11','2026-09-21',
       '2026-09-22','2026-09-23','2026-10-12','2026-11-03','2026-11-23','2027-01-01','2027-01-11','2027-02-11',
       '2027-02-23','2027-03-21','2027-03-22'}
CLOSED = {'2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03'}  # 燃えない・資源の休業 (PDF 下欄)
W = '月火水木金土日'
for t in json.load(open(sys.argv[1]))['courses']:
    for r in t['rows']:
        ds = []
        for i, d in enumerate(r['days']):
            if d is None: continue
            mo = (i + 3) % 12 + 1; y = 2026 if mo >= 4 else 2027
            ds.append(dt.date(y, mo, d))
        wd = Counter(W[x.weekday()] for x in ds)
        flags = [f'{x}({W[x.weekday()]}){"祝" if x.isoformat() in HOL else ""}{"休業" if x.isoformat() in CLOSED else ""}'
                 for x in ds if x.weekday() >= 5 or x.isoformat() in HOL or x.isoformat() in CLOSED]
        print(f"c{t['course']:>2} {r['kind']:<5} 曜日{dict(wd)} " + (' 注意:' + ' '.join(flags) if flags else ''))
