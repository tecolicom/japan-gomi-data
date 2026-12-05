"""Feasibility probe only: district 1, April and May 2026. No schedule output.
Geometry measured from the rendered official sheet, never inferred from collection frequency.
"""
import calendar
import json
import subprocess
from pathlib import Path
from PIL import Image
import numpy as np

HERE = Path(__file__).parent
PDF = HERE / 'cache/gomi_cl_s01.pdf'
PNG = HERE / 'cache/probe-s01'
subprocess.run(['pdftoppm', '-scale-to', '1800', '-f', '1', '-singlefile', '-png', str(PDF), str(PNG)], check=True)
a = np.array(Image.open(str(PNG) + '.png').convert('RGB')).astype(np.int16)
assert a.shape == (1800, 1273, 3), a.shape
# Distinct saturated label colors; grey is the filled burnable label.
refs = {'B': (150,150,150), 'R': (0,160,220), 'E': (230,0,80), 'T': (0,155,80), 'P': (240,145,0)}
# Independent visual transcription of all calendar cells in the two selected months.
EXPECTED = {
 4: {'B':[3,7,10,14,17,21,24,28], 'R':[6,20], 'E':[27], 'T':[13], 'P':[1]},
 5: {'B':[1,5,8,12,15,19,22,26,29], 'R':[11,25], 'E':[], 'T':[4,18], 'P':[13]},
}
result = {}
for month in (4,5):
    offset = 320 * (month-4)
    weeks = calendar.Calendar(firstweekday=6).monthdayscalendar(2026,month)
    found = {}
    for day in range(1, calendar.monthrange(2026,month)[1]+1):
        wi, col = next((i,j) for i,w in enumerate(weeks) for j,d in enumerate(w) if d==day)
        # Last Sunday in May shares the cell with the preceding Sunday; both have no collection.
        if wi == 5:
            assert col == 0
            wi = 4
        cx,cy = 36 + offset + col*40.8, 984 + wi*39.6
        sub = a[round(cy-18):round(cy+18),round(cx-17):round(cx+17)]
        scores = {k:int((np.abs(sub-np.array(rgb)).sum(2)<95).sum()) for k,rgb in refs.items()}
        scores['B'] = int(((sub.max(2)-sub.min(2)<25) & (sub.mean(2)>90) & (sub.mean(2)<190)).sum())
        hits = [k for k,v in scores.items() if v>(350 if k in ('B','E') else 110)]
        assert len(hits)<=1,(month,day,scores)
        found[day] = hits[0] if hits else '-'
    expected={d:'-' for d in found}
    for cat,days in EXPECTED[month].items():
        for d in days: expected[d]=cat
    diffs=[{'day':d,'expected':expected[d],'actual':found[d]} for d in found if expected[d]!=found[d]]
    result[str(month)]={'days':len(found),'collection_days':sum(v!='-' for v in found.values()),'diffs':diffs,'cells':found}
print(json.dumps(result,ensure_ascii=False,indent=2))
if any(r['diffs'] for r in result.values()): raise SystemExit('Probe mismatches')
