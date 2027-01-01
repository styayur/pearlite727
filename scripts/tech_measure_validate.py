"""Independent Technē metrology and assembly checks, Python 3.11+ stdlib.

python scripts/tech_measure_validate.py OUT.json [--project browser-export.zip]
With a project, only project.json is read. No code in the archive is executed.
"""
import argparse
from decimal import Decimal, localcontext
from itertools import product
import hashlib
import json
import math
from pathlib import Path
from statistics import fmean,stdev
import subprocess
from zipfile import ZipFile

ROOT=Path(__file__).resolve().parents[1]

class Checks:
    def __init__(self):
        self.rows=[]
    def close(self,quantity,actual,expected,unit,limit=1e-8):
        tolerance=limit*max(1,abs(expected))
        error=abs(actual-expected)
        if not math.isfinite(error) or error>tolerance:
            raise AssertionError((quantity,actual,expected,error,tolerance))
        self.rows.append(dict(quantity=quantity,observed=actual,reference=expected,error=error,unit=unit,tolerance=tolerance))
    def summary(self):
        result={}
        for r in self.rows:
            q=result.setdefault(r['quantity'],dict(count=0,unit=r['unit'],maxAbs=0,maxScaled=0))
            q['count']+=1
            q['maxAbs']=max(q['maxAbs'],r['error'])
            q['maxScaled']=max(q['maxScaled'],r['error']/max(1,abs(r['reference'])))
        return result

def thermal(d,alpha,temp):
    with localcontext() as ctx:
        ctx.prec=32
        return float(Decimal(str(d))*(1+Decimal(str(alpha))*(Decimal(str(temp))-20)))

def involute(case,check):
    """Unwind a tangent from the base circle. Rotation offsets the flank at the pitch point."""
    m,z=case['m'],case['z']
    p=math.radians(case['angle'])
    b=m*z*math.cos(p)/2
    a=math.pi/(2*z)+math.tan(p)-p
    count=0
    for x,y in case['profile']:
        rho=math.hypot(x,y)
        if rho<b-1e-10: # straight radial root extension, not the active flank
            continue
        roll=math.sqrt(max(0,(rho/b)**2-1))
        # Foot on base circle, plus a tangent segment of length b*roll.
        ux,uy=math.cos(roll-a),math.sin(roll-a)
        X=b*(ux+roll*uy)
        Y=b*(uy-roll*ux)
        check('flank',math.hypot(X-x,Y-y),0,'mm')
        count+=1
    assert count==25, (m,z,count)

def fixture_checks(v,results):
    check=results.close
    for data in v['teeth']:involute(data,check)
    for data in v['pairs']:
        a,b,m,r=data['z'],data['count'],data['m'],data['observed']
        center=(m*a+m*b)/2
        check('centre',r['center'],center,'mm')
        check('ratio',r['ratio'],(m*b)/(m*a),'1')
        # At standard centres, square and cancel the larger base circle.
        # This tooth-count criterion is independent of the JS radius construction.
        small,large=sorted((a,b))
        reachable=small*(small+2*large)*math.sin(math.radians(data['angle']))**2 >= 4*(large+1)
        assert r['pass']==reachable and ('profile' in r['problems'])!=reachable
        driven=-data['rpm']*a/b if reachable else 0
        check('output speed',r['outputRpm'],driven,'rpm')
        check('mesh roll',data['after']['input']*a+(data['after']['output']-math.pi+math.pi/b)*b,0,'rad')
    for data in v['temperatures']:
        d,gap,r=data['d'],data['gap'],data['observed']
        shaft=thermal(d,12e-6,data['ts'])
        hole=thermal(d+gap,18e-6,data['tb'])
        check('expanded shaft',r['shaft'],shaft,'mm')
        check('diametral clearance',r['gap'],hole-shaft,'mm')
        check('radial clearance',r['radialGap'],(hole-shaft)/2,'mm')
        assert r['pass']==(hole>shaft)
        if r['pass']:check('sliding power',r['power'],.013*240*math.pi*shaft*780/60000,'W')
        else:assert r['power'] is None and not r['movable']
    for data in v['measures']:
        q=data['observed']
        values=q['readings']
        target=thermal(data['d'],12e-6,data['ts'])
        check('thermal geometry',q['actual'],target,'mm')
        # Check the realised contact errors, not a second copy of the production PRNG.
        for err,vv in zip(q['errors'],values,strict=True):
            assert abs(err)<=.005
            check('instrument indication',vv,.001*math.floor((target-.003+err)*1000+.5),'mm')
        check('temperature correction',q['value'],(fmean(values)+.003)/(target/data['d']),'mm')
        check('repeat std. uncertainty',q['uA'],stdev(values)/math.sqrt(len(values)),'mm')
    for data in v['chains']:
        q=data['observed'];rows=data['members']
        # Exhaustively enumerate limit combinations. No production sign switching.
        points=[sum(x) for x in product(*[(d['sign']*d['min'],d['sign']*d['max']) for d in rows])]
        check('chain min',q['worst']['min'],min(points),'mm')
        check('chain max',q['worst']['max'],max(points),'mm')
        check('chain centre',q['statistical']['mean'],fmean(points),'mm')
        # The RMS of corner deviations is the three-sigma band half width.
        check('chain three sigma',3*q['statistical']['sigma'],math.sqrt(fmean((x-fmean(points))**2 for x in points)),'mm')
    for data in v['turns']:
        q=data['observed'];f=data['feed'];R=data['radius']
        # Equivalent arc construction avoids subtracting nearly equal radii.
        check('scallop peak',q['peak'],1000*(f/2)**2/(R+math.sqrt(R*R-(f/2)**2)),'µm')
        check('Ra approximation',q['theoreticalRa'],(f/2)**2/(8*R)*1000,'µm')
        z=q['filtered'];mid=fmean(z)
        check('profile Ra',q['Ra'],fmean(abs(h-mid) for h in z),'µm')
        check('profile Rq',q['Rq'],math.sqrt(fmean((h-mid)**2 for h in z)),'µm')
    for data in v['limits']:
        d,offset,q=data['d'],data['offset'],data['observed']
        # Limited IT7/IT6 educational pair only.
        hole=[d,d+.021];shaft=[d+offset*.001-.013,d+offset*.001]
        gaps=[1000*(D-x) for D,x in product(hole,shaft)]
        check('fit min',q['min'],min(gaps),'µm')
        check('fit max',q['max'],max(gaps),'µm')
    for data in v['bolts']:
        check('preload',data['observed']['preload'],20/.2/(data['d']/1000),'N')

def value(s,x,bore):
    left,right=(s['b0'],s['b1']) if bore else (s['d0'],s['d1'])
    return ((s['x1']-x)*left+(x-s['x0'])*right)/(s['x1']-s['x0'])

def full_gap(g,h,offset,scale1,scale2):
    """Brute-force segment intersections on physical coordinates, including both sides of steps."""
    candidates=[]
    for a,b in product(g['sections'],h['sections']):
        start=max(a['x0']*scale1,offset*scale1+b['x0']*scale2)
        end=min(a['x1']*scale1,offset*scale1+b['x1']*scale2)
        if end-start<=1e-10:continue
        for point in (start,end):
            y=(point-offset*scale1)/scale2
            x=point/scale1
            candidates.append(value(b,y,True)*scale2-value(a,x,False)*scale1)
    return min(candidates)

def project_checks(path,results):
    with ZipFile(path) as archive:
        info=archive.getinfo('project.json')
        if info.file_size>32*1024**2:raise ValueError('Project too large')
        raw=archive.read(info)
        project=json.loads(raw)
    if project['schema']!='techne-project/1':raise ValueError('Unsupported schema')
    parts={p['id']:p for p in project['parts']}
    check=results.close
    skipped=[]
    for p in parts.values():
        g=p['actual']
        for q in p['measurements']:
            if q['stale'] or q['type'] not in ('outer','inner','length') or g.get('keyway'):
                skipped.append(q['id']);continue
            for row in q['stations']:
                x=row['x']
                section=next((s for s in g['sections'] if s['x1']>x),g['sections'][-1])
                expected=g['length'] if q['type']=='length' else value(section,x,q['type']=='inner')
                check('project probe geometry',row['truth'],expected,'mm')
                actual=thermal(expected,p['material']['alpha'],q['temperature'])
                check('project thermal reading',row['actual'],actual,'mm')
                corrected=(fmean(row['readings'])+row['reference']-q['zero'])/thermal(1,p['material']['alpha'],q['temperature'])
                check('project corrected mean',row['value'],corrected,'mm')
    for r in project['assemblies']:
        if r['stale']:
            skipped.append(r['id']);continue
        a,b=parts[r['partId']],parts[r['mateId']]
        if r['type'] in ('gear','reducer') and 'ratio' in r and r['ratio'] is not None:
            z1,z2=a['actual']['gear']['z'],b['actual']['gear']['z']
            check('project mesh ratio',r['ratio'],z2/z1,'1')
            check('project output speed',r['outputRpm'],-r['rpm']*z1/z2 if r['pass'] else 0,'rpm')
        elif 'gap' in r:
            s1=thermal(1,a['material']['alpha'],r['temperature'])
            s2=thermal(1,b['material']['alpha'],r['mateTemperature'])
            check('project seat',r['gap'],full_gap(a['actual'],b['actual'],r['op'].get('offset',0),s1,s2),'mm')
        else:skipped.append(r['id'])
    return dict(name=path.name,sha256=hashlib.sha256(raw).hexdigest(),scope='Current OD/ID/length, clearances and gears only',skipped=skipped)

def validate(project=None):
    checks=Checks()
    if project is None:
        raw=subprocess.check_output(['node','tests/tech-assembly-vectors.mjs'],cwd=ROOT)
        vectors=json.loads(raw)
        fixture_checks(vectors,checks)
        source={'sha256':hashlib.sha256(raw).hexdigest(),'counts':{k:len(v) for k,v in vectors.items()}}
    else:
        source=project_checks(Path(project),checks)
    if not checks.rows:raise ValueError('No supported comparisons')
    return dict(source=source,criterion='absolute error / max(1, abs(reference)) <= 1e-8',count=len(checks.rows),
                summary=checks.summary(),comparisons=checks.rows)

if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('out',type=Path)
    cli.add_argument('--project',type=Path)
    args=cli.parse_args()
    report=validate(args.project)
    args.out.parent.mkdir(parents=True,exist_ok=True)
    args.out.write_text(json.dumps(report,allow_nan=False,indent=2)+'\n',encoding='utf8')
    print('comparisons',report['count'],'max scaled',max(r['maxScaled'] for r in report['summary'].values()))
