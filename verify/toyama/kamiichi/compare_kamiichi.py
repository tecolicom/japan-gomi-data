# 上市町 PR の展開 (expand_courses.mjs の出力) を、暦のマスの札と凡例の枠から作った期待値と照合する。
# 使い方: python3 -I compare_kamiichi.py cal_a.json cal_b.json pr.json
import sys, json, datetime as dt, re
cal = {}
for f in sys.argv[1:3]: cal.update(json.load(open(f))['cells'])
cal = {d: [x for x in v if re.fullmatch(r'(可燃|不燃|プラ|資源)[A-E]|収集なし|のみ', x)] for d, v in cal.items()}
pr = json.load(open(sys.argv[3]))
RES = {'beverage_can','spray_can','metal','glass_bottle','pet_bottle','paper'}
def prcodes(course, cats):
    k = course.split('-'); out = set()
    L = {x[0]: x[1].upper() for x in k if len(x) == 2}
    for c in cats:
        if c == 'burnable': out.add('可燃'+L['k'])
        elif c == 'non_burnable': out.add('不燃'+L['f'])
        elif c == 'plastic': out.add('プラ'+L['p'])
        elif c in RES: out.add('資源'+L.get('s','?'))
        else: out.add('?'+c)
    return out
# 1) 暦の札が凡例の曜日どおりか (祝日などのずれの洗い出し)
WD = '月火水木金'
rule = {'可燃A':('月木',None),'可燃B':('火金',None),'不燃A':('水',(2,4)),'不燃B':('水',(1,3)),'不燃C':('木',(1,3)),
        'プラA':('月',None),'プラB':('火',None),'プラC':('水',None),'プラD':('木',None),'プラE':('金',None),
        '資源A':('水',(1,3)),'資源B':('水',(2,4)),'資源C':('木',(2,4))}
d = dt.date(2026,4,1); dev = []
while d <= dt.date(2027,3,31):
    exp = set()
    if d.weekday() < 5:
        n = (d.day-1)//7+1
        for code,(days,nth) in rule.items():
            if WD[d.weekday()] in days and (nth is None or n in nth): exp.add(code)
    got = set(x for x in cal[str(d)] if x not in ('収集なし','のみ'))
    if exp != got: dev.append((str(d), '欠:'+','.join(sorted(exp-got)), '増:'+','.join(sorted(got-exp)), ' '.join(cal[str(d)])))
    d += dt.timedelta(1)
print('凡例どおりでない日', len(dev))
for x in dev: print(' ', *x)
# 2) コースごとの照合
ok = ng = 0; bad = []
for course, v in pr.items():
    d = dt.date(2026,4,1)
    while d <= dt.date(2027,3,31):
        s = str(d); cell = cal[s]
        if course in ('shirahagi-tobu','oiwa-aso-shioya'):
            n = (d.day-1)//7+1
            on = d.weekday() == 4 and '収集なし' not in cell and (course == 'oiwa-aso-shioya' or n in (2,4))
            exp = {'ALL'} if on else set()
            got = {'ALL'} if set(v['cal'].get(s, [])) == {'burnable','non_burnable','plastic'} | RES else (set() if not v['cal'].get(s) else {'PART:'+','.join(v['cal'][s])})
        else:
            got = prcodes(course, v['cal'].get(s, []))
            L = {x[0]: x[1].upper() for x in course.split('-') if len(x) == 2}
            mine = {'可燃'+L['k'], '不燃'+L['f'], 'プラ'+L['p']} | ({'資源'+L['s']} if 's' in L else set())
            exp = set(cell) & mine
        if exp == got: ok += 1
        else: ng += 1; bad.append((course, s, sorted(exp), sorted(got)))
        d += dt.timedelta(1)
print('一致', ok, '不一致', ng)
for b in bad[:40]: print(' ', *b)
