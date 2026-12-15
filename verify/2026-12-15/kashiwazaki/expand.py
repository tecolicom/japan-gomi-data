#!/usr/bin/env python3 -I
"""parse_cal.py の出力を収録期間 2026-04-01〜2027-03-31 の全日に展開し、
日本語版と英語版の食い違い、曜日の規則からのずれを数える。
usage: python3 -I expand.py cal.json mine.json
mine.json: {地区: {cal: {日付: [区分]}, areas: 文字列}}
区分: burn (見出しの文「火・木・土、12/30・12/31・1/1 は回収しません」から) / nonburn / cans / pla (プラ容器包装とペットボトルは同じ 4 列) / paper / garden / sodai (戸別収集・申込制)
"""
import sys, json, datetime, collections
d = json.load(open(sys.argv[1]))
CATS = ['nonburn', 'cans', 'pla', 'paper', 'garden', 'sodai']
WD = '月火水木金土日'
HOL = {'2026-04-29':'昭和の日','2026-05-03':'憲法記念日','2026-05-04':'みどりの日','2026-05-05':'こどもの日','2026-05-06':'振替休日',
 '2026-07-20':'海の日','2026-08-11':'山の日','2026-09-21':'敬老の日','2026-09-22':'国民の休日','2026-09-23':'秋分の日','2026-10-12':'スポーツの日',
 '2026-11-03':'文化の日','2026-11-23':'勤労感謝の日','2027-01-01':'元日','2027-01-11':'成人の日','2027-02-11':'建国記念の日','2027-02-23':'天皇誕生日',
 '2027-03-21':'春分の日','2027-03-22':'振替休日'}

def expand(v):
    cal = collections.defaultdict(list)
    # 燃やすごみ: 見出しの文が全地区同じであることを確かめてから
    top = ' '.join(v['top'])
    assert '火・木・土曜日に収集します' in top and '12月30日（水）、12月31日（木）' in top and '1月1日（金）は回収しません' in top, top
    day = datetime.date(2026, 4, 1)
    while day <= datetime.date(2027, 3, 31):
        if day.weekday() in (1, 3, 5) and day.isoformat() not in ('2026-12-30', '2026-12-31', '2027-01-01'):
            cal[day.isoformat()].append('burn')
        day += datetime.timedelta(days=1)
    for mon, t in v['table'].items():
        y, m = map(int, mon.split('-'))
        for c in CATS:
            for dd in t.get(c, []):
                cal[datetime.date(y, m, dd).isoformat()].append(c)   # 無効な日付なら例外
    return dict(sorted(cal.items()))

def en_expand(v):
    cal = collections.defaultdict(list)
    for mon, t in v['table'].items():
        y, m = map(int, mon.split('-'))
        for c in CATS:
            for dd in t.get(c, []): cal[datetime.date(y, m, dd).isoformat()].append(c)
    return cal

out = {}; ndiff = 0; ncell = 0
for k, v in d['jp'].items():
    cal = expand(v)
    out[k] = dict(cal=cal, areas=v['areas'], deadline={m: t['deadline'] for m, t in v['table'].items()})
    e = d['en'][k]
    for mon in v['table']:
        for c in CATS + ['deadline']:
            a, b = v['table'][mon].get(c), e['table'][mon].get(c)
            ncell += len(a) if isinstance(a, list) else 1 if a else 0
            if a != b: ndiff += 1; print('JP≠EN', k, mon, c, a, b)
print('日本語版と英語版: 比べた数字', ncell, '食い違うマス', ndiff)

# 曜日の規則: 列ごとの曜日の分布と、最頻の曜日から外れる日
for k in sorted(out, key=lambda s: (int(s.rstrip('AB')), s)):
    cal = out[k]['cal']; line = []
    for c in CATS:
        ds = [x for x, cs in cal.items() if c in cs]
        wd = collections.Counter(datetime.date.fromisoformat(x).weekday() for x in ds)
        main = wd.most_common(1)[0][0]
        off = [x + '(' + WD[datetime.date.fromisoformat(x).weekday()] + ')' for x in ds if datetime.date.fromisoformat(x).weekday() != main]
        hol = [x[5:] + HOL[x] for x in ds if x in HOL]
        line.append('%s=%s×%d%s%s' % (c, WD[main], len(ds), ' 外れ' + ','.join(off) if off else '', ' 祝日' + ','.join(hol) if hol else ''))
    print(k, '; '.join(line))
json.dump(out, open(sys.argv[2], 'w'), ensure_ascii=False, indent=1)
