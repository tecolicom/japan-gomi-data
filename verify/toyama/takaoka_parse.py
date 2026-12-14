# 高岡市の町名別ごみ出しカレンダー HTML (research/*.html) を読み、町名→(地区, 燃やせる, 燃やせない) を JSON に
import re,html,json,sys,glob,os
rows=[]
for f in sorted(glob.glob(os.path.join(sys.argv[1],'*.html'))):
    s=open(f,encoding='utf-8').read()
    for tr in re.findall(r'<tr>(.*?)</tr>',s,re.S):
        cells=[html.unescape(re.sub(r'<[^>]+>','',c)).strip() for c in re.findall(r'<t[hd][^>]*>(.*?)</t[hd]>',tr,re.S)]
        if len(cells)>=5 and cells[0]!='町名': rows.append([os.path.basename(f)]+cells[:5]+cells[5:])
json.dump(rows,open(sys.argv[2],'w'),ensure_ascii=False,indent=0)
print(len(rows))
