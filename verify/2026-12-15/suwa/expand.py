"""自分の書き起こし (p2.json = parse_p2.py、p3.json = parse_p3.py) を町内会ごとの全日に展開し、規則と実日付を突き合わせる。
 usage: python3 -I expand.py p2.json p3.json mine.json
 解釈 (自分で決めたもの):
  - 燃やすごみ = 2 ページの曜日に毎週。祝日・振替休日も収集。休みは 8/15、12/30〜1/3 (2 ページの赤枠)
  - 資源物 = 3 ページの表の日付そのもの (振替収集日は印刷の日付)。月の列 4月〜12月 = 2026、1月〜3月 = 2027
  - 3 ページの「大和1・2・3・5」などは 2 ページの「大和１」…に開く。「弁天1・3」は 1 つ (2 ページも「弁天１･３」)。
    「北小路1・2」は 2 ページに「北小路」しか無いので北小路 1 つ
"""
import sys, json, re, datetime, unicodedata, collections
nf=lambda s: unicodedata.normalize('NFKC', s).replace('･','・')
p2=json.load(open(sys.argv[1])); p3=json.load(open(sys.argv[2]))
WD='月火水木金土日'
D0=datetime.date(2026,4,1); DAYS=[D0+datetime.timedelta(i) for i in range(365)]
assert DAYS[-1]==datetime.date(2027,3,31)
# 令和8年度の祝日・振替休日・国民の休日 (祝日法から自分で並べた)
HOL={'2026-04-29':'昭和の日','2026-05-03':'憲法記念日','2026-05-04':'みどりの日','2026-05-05':'こどもの日','2026-05-06':'振替休日',
 '2026-07-20':'海の日','2026-08-11':'山の日','2026-09-21':'敬老の日','2026-09-22':'国民の休日','2026-09-23':'秋分の日',
 '2026-10-12':'スポーツの日','2026-11-03':'文化の日','2026-11-23':'勤労感謝の日','2027-01-01':'元日','2027-01-11':'成人の日',
 '2027-02-11':'建国記念の日','2027-02-23':'天皇誕生日','2027-03-21':'春分の日','2027-03-22':'振替休日'}
REST_R={'2026-08-12','2026-08-13','2026-08-14','2026-08-15','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03'}
REST_B={'2026-08-15','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03'}
# --- 燃やすごみ
burn={}
for g in p2['groups']:
    for t in g['towns']:
        assert nf(t) not in burn; burn[nf(t)]=g['days']
assert len(burn)==93
# --- 資源物: 町内会の書き方を 2 ページの名前へ
def towns_of(lines):
    s=nf('、'.join(lines)).replace(' ','')   # 行末に読点の無い行がある
    out=[]
    for tok in [t for t in s.split('、') if t]:
        m=re.fullmatch(r'(.+?)(\d(?:・\d)+)',tok)
        if tok=='弁天1・3': out.append(tok)                      # 2 ページでも 1 つの町内会
        elif tok=='北小路1・2': out.append('北小路')             # 2 ページは「北小路」1 つ
        elif m: out+= [m.group(1)+n for n in m.group(2).split('・')]
        else: out.append(tok)
    return out
res={}; rowinfo=[]
n_plain=n_furi=0; shifts=[]
def nth_wd(y,m,wd,n):
    ds=[d for d in DAYS if d.year==y and d.month==m and d.weekday()==wd]
    return ds[n-1] if n<=len(ds) else None
for b in p3['blocks']:
    wd=WD.index(b['wd']); dates=[]
    for i in b['rows']:
        r=p3['rows'][i]
        for c in r['cells']:
            y=2026 if c['month']>=4 else 2027
            d=datetime.date(y,c['month'],c['day'])
            rule=nth_wd(y,c['month'],wd,r['nth'])
            if c['furikae']:
                n_furi+=1
                assert WD[d.weekday()]==c['wd'],(d,c)          # 添えた曜日 = 実際の曜日
                assert d!=rule
                why=HOL.get(rule.isoformat()) or ('休み' if rule.isoformat() in REST_R else '理由なし')
                shifts.append((b['wd'],r['nth'],rule,d,why))
            else:
                n_plain+=1
                assert d==rule,(b['wd'],r['nth'],d,rule)          # 印の無いマス = 第n曜日そのもの
                assert d.isoformat() not in HOL and d.isoformat() not in REST_R,(d,)
            dates.append(d.isoformat())
    assert len(set(dates))==len(dates)
    ts=towns_of(b['towns'])
    rowinfo.append((b['wd'],[p3['rows'][i]['nth'] for i in b['rows']],ts))
    for t in ts:
        assert t not in res,t; res[t]=(b['wd'],[p3['rows'][i]['nth'] for i in b['rows']],sorted(dates))
print('資源物: 印なし',n_plain,'マスはすべて第n曜日どおり (祝日・休みに当たるものなし)。振替',n_furi,'マス:')
for s in shifts: print(f'  第{s[1]}{s[0]}  本来 {s[2]} ({WD[s[2].weekday()]}) → {s[3]} ({WD[s[3].weekday()]})  {s[4]}')
# 逆向き: 第n曜日が祝日・休みに当たるのに振替の印が無いマスは無い (上の assert)。
print('2 ページ 93 と 3 ページの町内会:', len(res), '差', sorted(set(burn)^set(res)))
assert set(burn)==set(res)
RES=['紙類','古着','プラスチック類','ペットボトル','カン類','ビン類','金属類','ガラスくず・陶磁器くず','蛍光管・電球','乾電池']
mine={}
for t in burn:
    cal=collections.defaultdict(list)
    for d in DAYS:
        if WD[d.weekday()] in burn[t] and d.isoformat() not in REST_B: cal[d.isoformat()].append('燃やすごみ')
    ds=res[t][2]
    bym=collections.defaultdict(list)
    for d in ds: bym[d[:7]].append(d)
    for m,l in bym.items():
        for k,d in enumerate(sorted(l)):
            cal[d]+= ['資源物'] + (['蛍光管・電球'] if k==0 else []) + (['乾電池'] if k==1 else [])
    mine[t]={'burn':burn[t],'res':[res[t][0],res[t][1]],'cal':cal}
# 燃やすごみと資源物が同じ日になる町内会
both=collections.Counter()
for t,v in mine.items():
    for d,c in v['cal'].items():
        if '燃やすごみ' in c and '資源物' in c: both[(t,d)]+=1
print('燃やすごみと資源物が同じ日:', len(both), sorted(both)[:12])
combos=collections.Counter((''.join(v['burn']),v['res'][0],tuple(v['res'][1])) for v in mine.values())
print('組み合わせ',len(combos))
for k,v in sorted(combos.items(),key=lambda kv:(kv[0][2],WD.index(kv[0][1]),kv[0][0])): print(' ',k,v)
# 燃やすごみの休みが平日に当たる日
print('燃やすごみの休み:', [(d,WD[datetime.date.fromisoformat(d).weekday()]) for d in sorted(REST_B)])
print('祝日 (月〜金) :', [(d,WD[datetime.date.fromisoformat(d).weekday()],n) for d,n in HOL.items() if datetime.date.fromisoformat(d).weekday()<5])
json.dump(mine,open(sys.argv[3],'w'),ensure_ascii=False)
