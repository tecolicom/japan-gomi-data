# 砺波市 R8: 早分かり表 (2022) + 休止及び変更 (R8) + 冬期収集表 (R8) + ポスター (R6.3.1) から自分で読んだ規則で全日展開。
# 出力カテゴリ: burnable / RES (資源ごみの日) / plastic (プラの日、または資源ごみの日のプラ)
# PR のコードは使わない。単位のキーは PR の course 番号 (対応づけのラベルとしてだけ使う)。
import json,sys,datetime as dt
WD={'月':0,'火':1,'水':2,'木':3,'金':4,'土':5,'日':6}
D=lambda m,d: dt.date(2026 if m>=4 else 2027,m,d)
def nth(d): return (d.day-1)//7+1
def rule(s): # "第1・3土" -> ({1,3},5)
    s=s.replace('第','');return {int(x) for x in s[:-1].split('・')},WD[s[-1]]
# 地区: 可燃, 資源, プラ
DIST={'出町':('','第4金','第2金'),'庄下':('火金','第4水','第2水'),'中野':('日水','第3水','第1水'),'五鹿屋':('月木','第1水','第3水'),
'東野尻':('火金','第3水','第1水'),'鷹栖':('日水','第2水','第4水'),'若林':('日水','第2水','第4水'),'林':('日水','第2水','第4水'),'高波':('日水','第2水','第4水'),
'油田':('月木','第4水','第2水'),'南般若':('月木','第4水','第2水'),'柳瀬':('月木','第4水','第2水'),'太田':('火金','第1水','第3金'),'般若':('火金','第2金','第4金'),
'東般若':('火金','第2金','第4金'),'栴檀野':('火金','第2金','第4金'),'栴檀山':('火金','第2金','第4金'),'東山見':('月木','第1水','第1・3土'),'青島':('火金','第2水','第2・4土'),
'雄神':('火金','第3水','第1・3土'),'種田':('月木','第4水','第2・4土')}
# 冬期: (資源 {1:on/off,2:..}, プラ {..}, 特別)
N=(True,True);OFF=(False,False);J_OFF=(False,True);F_OFF=(True,False)
# unit: (label, 地区, 可燃(空なら地区既定), 冬資源, 冬プラ, special)
U=[('1','出町','火金',N,N,None),('2','出町','日火木',N,N,None),('3','出町','日火木',F_OFF,F_OFF,None),('4','出町','月水金',N,N,None),
('5','出町','日水',N,N,None),('6','出町','日水',N,N,None),('7','出町','日水',J_OFF,N,None),('8','出町','月木',N,N,None),
('9','庄下','',N,N,None),('10','中野','',N,N,None),('11','五鹿屋','',OFF,N,None),('12','五鹿屋','',OFF,OFF,None),
('13','東野尻','',OFF,N,'plast_1_3'),('14','東野尻','',OFF,N,None),('15','東野尻','',OFF,OFF,None),
('16','鷹栖','',OFF,OFF,None),('17','鷹栖','',N,N,None),('鷹栖その他','鷹栖','',None,None,None),('18','若林','',N,N,None),
('19','林','',N,N,None),('20','林','',OFF,N,None),('21','林','',OFF,OFF,None),('22','林','',OFF,J_OFF,None),('23','林','',OFF,N,None),
('24','高波','',N,N,None),('25','高波','',N,OFF,None),('26','高波','',N,OFF,'no_plastday'),
('27','油田','',OFF,OFF,None),('28','油田','日火木',OFF,N,None),('29','油田','',OFF,N,None),('30','油田','',J_OFF,N,None),('31','油田','',J_OFF,J_OFF,None),
('32','油田','',J_OFF,N,None),('33','油田','',N,N,None),('34','油田','',N,None,None),
('35','南般若','',OFF,N,'plast_4wed'),('36','南般若','',N,N,None),('37','南般若','',OFF,OFF,None),('38','柳瀬','',N,N,None),('39','柳瀬','',J_OFF,N,None),
('40','太田','',N,N,None),('41','般若','',OFF,N,None),('42','東般若','',OFF,N,None),('43','栴檀野','',J_OFF,J_OFF,None),('44','栴檀山','',OFF,N,None),
('45','東山見','',OFF,N,None),('46','青島','',OFF,N,None),('47','雄神','',OFF,N,None),('48','種田','',OFF,N,None)]
BURN_OFF={D(5,3),D(5,4),D(8,14),D(8,16),D(12,31),D(1,1),D(1,3)}
RES_MOVE={('五鹿屋',D(5,6)):D(5,7),('太田',D(5,6)):D(5,7),('東山見',D(5,6)):D(5,7),
 **{(k,D(8,14)):D(8,18) for k in ('般若','東般若','栴檀野','栴檀山')},**{(k,D(9,23)):D(9,24) for k in ('庄下','油田','南般若','柳瀬','種田')}}
PL_MOVE={('中野',D(5,6)):D(5,7),('東野尻',D(5,6)):D(5,7),('出町',D(8,14)):D(8,18),('東山見',D(8,15)):D(8,22),('雄神',D(8,15)):D(8,22),
 ('東山見',D(1,2)):D(1,9),('雄神',D(1,2)):D(1,9),**{(k,D(9,23)):D(9,24) for k in ('鷹栖','若林','林','高波')}}
start,end=D(4,1),D(3,31)
out={}
for lab,dist,burn,wres,wpl,sp in U:
    b=burn or DIST[dist][0]; bdays={WD[c] for c in b}
    rn,rw=rule(DIST[dist][1]); pn,pw=rule(DIST[dist][2])
    cal={};unk=[]
    def add(d,c): cal.setdefault(d.isoformat(),set()).add(c)
    d=start
    while d<=end:
        if d.weekday() in bdays and d not in BURN_OFF: add(d,'burnable')
        win=d.month in (1,2)
        # 資源ごみの日 (プラも出せる: ポスター)
        if d.weekday()==rw and nth(d) in rn:
            dd=RES_MOVE.get((dist,d),d)
            on = True if not win or wres is None else wres[d.month-1]
            if on: add(dd,'RES'); add(dd,'plastic')
        # プラの日
        if sp!='no_plastday' and d.weekday()==pw and nth(d) in pn:
            dd=PL_MOVE.get((dist,d),d)
            if win and sp in ('plast_4wed',): pass
            elif win and wpl is None and wres is not None: unk.append(dd.isoformat())
            elif not win or wpl is None or wpl[d.month-1]: add(dd,'plastic')
        if win and sp=='plast_1_3' and d.weekday()==2 and nth(d)==3: add(d,'plastic')
        if win and sp=='plast_4wed' and d.weekday()==2 and nth(d)==4: add(d,'plastic')
        d+=dt.timedelta(1)
    out[lab]={'cal':{k:sorted(v) for k,v in cal.items()},'unknown':unk}
json.dump(out,open(sys.argv[1],'w'),ensure_ascii=False)
print(len(out))
