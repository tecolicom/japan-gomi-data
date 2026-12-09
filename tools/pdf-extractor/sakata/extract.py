"""Read calibrated raster calendar cells, including the two half-height sixth-week cells."""
import calendar
import hashlib
import json
import subprocess
from pathlib import Path
import numpy as np
from PIL import Image

HERE = Path(__file__).parent
REFS = {'R': (0,160,220), 'E': (230,0,80), 'T': (0,155,80), 'P': (240,145,0), 'H': (255,235,0)}


def extract(slug):
    png = HERE / 'cache' / slug
    digest = hashlib.sha256(png.with_suffix('.pdf').read_bytes()).hexdigest()
    stamp = png.with_suffix('.render-sha256')
    if not png.with_suffix('.png').exists() or not stamp.exists() or stamp.read_text() != digest:
        subprocess.run(['pdftoppm', '-scale-to', '1800', '-f', '1', '-singlefile', '-png', str(png.with_suffix('.pdf')), str(png)], check=True)
        stamp.write_text(digest)
    a = np.array(Image.open(png.with_suffix('.png')).convert('RGB')).astype(np.int16)
    assert a.shape == (1800,1273,3), (slug,a.shape)
    result = {}
    for mi in range(12):
        month = (mi+3)%12+1
        year = 2026 if month >= 4 else 2027
        weeks = calendar.Calendar(firstweekday=6).monthdayscalendar(year,month)
        for day in range(1,calendar.monthrange(year,month)[1]+1):
            wi,col = next((i,j) for i,w in enumerate(weeks) for j,d in enumerate(w) if d==day)
            cx = 36 + (mi%4)*320 + col*40.8
            cy = 984 + (mi//4)*282 + min(wi,4)*39.6
            split = len(weeks)==6 and weeks[5][col]!=0 and wi>=4
            if split:
                cy += -9 if wi==4 else 10
                cx += -8 if wi==4 else 9
            half = 8 if split else 18
            width = 11 if split else 17
            sub = a[round(cy-half):round(cy+half),round(cx-width):round(cx+width)]
            scores = {k:int((np.abs(sub-np.array(rgb)).sum(2)<95).sum()) for k,rgb in REFS.items()}
            scores['B'] = int(((sub.max(2)-sub.min(2)<25)&(sub.mean(2)>90)&(sub.mean(2)<190)).sum())
            thresholds = {'B':150 if split else 350,'E':140 if split else 350,'H':140 if split else 350,'R':50 if split else 65,'T':40 if split else 110,'P':65 if split else 110}
            hits = [k for k,v in scores.items() if v>thresholds[k]]
            assert len(hits)<=1 or set(hits)=={'R','P'},(slug,month,day,scores)
            result[f'{year}-{month:02}-{day:02}'] = ''.join(sorted(hits)) if hits else '-'
    return result

if __name__ == '__main__':
    manifest = json.loads((HERE / 'source-sha256.json').read_text())
    for filename, expected in manifest.items():
        actual = hashlib.sha256((HERE / 'cache' / filename).read_bytes()).hexdigest()
        if actual != expected:
            raise ValueError(f'{filename}: source changed; recheck edition, layout, colors and visual samples before updating the manifest')
    sources=json.loads((HERE/'cache/sources.json').read_text())
    print(json.dumps({s['slug']:extract(s['slug']) for s in sources if 'tobishima' not in s['slug']},ensure_ascii=False))
