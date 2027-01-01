"""Independent check of saved S04–09 artefacts. Uses the Python standard library only."""
import datetime
import hashlib
import json
import math
import sys
from pathlib import Path
from xml.etree import ElementTree


def check_engine(path):
    raw = json.loads((path/'result.json').read_text())
    assert raw['ok'] and not raw['errors']
    assert len(raw['figures']) == 19 and len(raw['320px']) == 33 and max(raw['320px'].values()) <= 320
    hot = (30.012 - 30 * (1 + 80 * 12e-6)) * 1000
    assert f'{hot:.1f} µm' in raw['S04']['limits']
    assert f'{80 - 50.01 - 29.82:+.2f} mm' in raw['S05']
    assert f'{2 * math.hypot(25 + 2,7):.3f} / 60' in raw['S06']['result']
    volume = math.pi / 4 * (12*54**2 + 38*36**2 + 4*(36**2+36*32+32**2)/3 - 54*16**2)
    assert f'{volume:.3f} mm³' in raw['S07']['rebuilt']
    assert f'{560 * math.pi:.3f} mm²' in raw['S08']['section']
    assert raw['S09']['solved'].startswith('4 / 4')
    checks={}
    for name,width,height in [('A4',297,210), ('A3',420,297)]:
        file = path/(name+'.svg')
        svg = ElementTree.parse(file).getroot()
        assert svg.attrib['width']==f'{width}mm' and svg.attrib['height']==f'{height}mm'
        section = [n for n in svg if n.get('data-view')=='section']
        rings = [n for n in section if n.tag.endswith('circle')]
        assert sorted(float(r.get('r')) for r in rings) == [13,27]
        x,y=map(float,(rings[0].get('cx'),rings[0].get('cy')))
        checks[name]=dict(sha256=hashlib.sha256(file.read_bytes()).hexdigest(),chords=0)
        for n in section:
            if n.get('data-hatch') is None:
                continue
            a,b,c,d = map(float,(n.get(k) for k in ('x1','y1','x2','y2')))
            a-=x
            c-=x
            b-=y
            d-=y
            u,v=c-a,d-b
            assert abs(u+v)<1e-7
            f=max(0,min(1,-(a*u+b*v)/(u*u+v*v)))
            assert math.hypot(a+u*f,b+v*f)>=13-1e-7
            assert max(math.hypot(a,b),math.hypot(c,d))<=27+1e-7
            checks[name]['chords']+=1
        assert checks[name]['chords']>10
        info=raw['exports'][name]
        assert info['dxf_errors']==info['dxf_fixes']==0
        if 'pages' in info:
            assert info['pages']==1 and 'ISO 1101:2017' in info['text']
            assert all(abs(a-b)<.55 for a,b in zip((width,height),info['mm']))
    return dict(engine=raw['engine'],version=raw['version'],s04_to_s09=True,sheets=checks)


if __name__=='__main__':
    folder=Path(sys.argv[1])
    checks=[check_engine(folder/name) for name in sys.argv[2:]]
    assert checks
    print(json.dumps(dict(utc=datetime.datetime.now(datetime.timezone.utc).isoformat(),checks=checks),indent=2))
