import yaml, datetime as dt, subprocess
src=subprocess.run(['git','show','HEAD:municipalities/toyama/kurobe/2026-04--2027-03/course-3.yaml'],capture_output=True,text=True).stdout
y=yaml.safe_load(src)
WD=['MO','TU','WE','TH','FR','SA','SU']
GROUP={'burnable':'もやせる','non_burnable':'ビニ・プラ','metal':'金属・粗大','oversized':'金属・粗大','hazardous':'金属・粗大','spray_can':'金属・粗大','glass_bottle':'資源物','beverage_can':'資源物','pet_bottle':'資源物','paper':'資源物','plastic':'資源物'}
def days():
    d=dt.date(2026,4,1)
    while d<=dt.date(2027,3,31):
        yield d; d+=dt.timedelta(1)
def expand():
    out={}
    for d in days():
        cats=set()
        for r in y['rules']:
            if WD[d.weekday()] not in r['days']: continue
            if r['pattern']=='weekly': cats.add(r['category'])
            elif r['pattern']=='monthly_nth':
                n=(d.day-1)//7+1
                if n in r['occurrences']: cats.add(r['category'])
            else: raise Exception(r)
        out[d]=cats
    for o in y.get('overrides',[]):
        d=o['date'] if isinstance(o['date'],dt.date) else dt.date.fromisoformat(o['date'])
        if o.get('cancelled'): out[d]=set()
        if 'category' in o: out[d]=out[d]|{o['category']}  # check semantics below
    return {d:sorted({GROUP[c] for c in cs}) for d,cs in out.items()}
