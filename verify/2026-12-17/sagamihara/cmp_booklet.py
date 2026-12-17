import sys,re
def norm_mine(f):
    d={}
    for l in open(f,encoding='utf-8'):
        t=l.split()
        if not t: continue
        n=re.sub(r'【注\d】','',t[0]); v=[re.sub(r'曜日|・','',x) for x in t[-5:-1]]
        d[n]=v
    return d
def norm_b(f):
    return {t[0]:t[1:5] for t in (l.split() for l in open(f,encoding='utf-8')) if t}
m=norm_mine(sys.argv[1]); b=norm_b(sys.argv[2])
print('rows mine',len(m),'booklet',len(b))
print('names only mine',sorted(set(m)-set(b))); print('names only booklet',sorted(set(b)-set(m)))
bad=[(k,m[k],b[k]) for k in sorted(set(m)&set(b)) if m[k]!=b[k]]
print('value mismatches',len(bad)); [print(x) for x in bad]
