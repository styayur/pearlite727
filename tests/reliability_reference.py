"""Independent SI reference values for the maritime teaching models.

Uses standard-library Python 3.10+ and Node 22.12+ only. Node returns the
implementation's default inputs and observed values. No implementation output
is used by the SI reference calculation. Outputs absolute and scaled errors.
"""
import json
import math
import statistics
import subprocess
import sys
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
PI=math.pi

def reference(kind,p):
    if kind in ('stern','crank'):
        # Moment divided by the elastic section modulus, all quantities in SI.
        radius=p['diameter']/2000
        moment=PI*radius**4/4
        bend=p['moment']*1000*radius/moment/1e6
        shear=p['torque']*1000*radius/(2*moment)/1e6
        eq=math.sqrt(bend*bend+3*shear*shear)
        local=p['kt']*eq
        if kind=='crank':
            return dict(original=bend,nominal=eq,local=local)
        damage=0
        for cycles,stress in [(p['n1'],local),(p['n2'],p['ratio']*local)]:
            if stress>0:
                logn=6-p['m']*(math.log10(stress)-math.log10(p['s0']))
                damage+=cycles/10**logn
        a=p['depth']
        b=math.sqrt(a*p['root'])
        cold=p['diameter']/1000
        bearing=(cold+p['gap']/1000)*(1+p['linerAlpha']*p['mateRise']/1e6)
        shaft=cold*(1+p['alpha']*p['rise']/1e6)
        return dict(bending=bend,shear=shear,amplitude=local,damage=damage,
                    ellipse=1+2*a/b if a else 1,original=1000*(bearing-shaft))
    if kind=='liner':
        diameters=[(p['x'+str(i)],p['y'+str(i)]) for i in (1,2,3)]
        means=list(map(statistics.fmean,diameters))
        top=means[0]
        diff=top-p['d1']
        return dict(maximum=max(max(v)-min(v) for v in diameters),change=diff,
                    spread=math.hypot(p['u'],p['u']),taper=top-means[-1],
                    trend=diff/(p['interval']/1000),hot=top+top*p['rise']*p['alpha']/1e6)
    if kind=='valve':
        inc=(p['hot']-p['stem'])*p['alpha']*1e-6
        # Use the ratio of two rates rather than exponentiating a reciprocal-temperature difference.
        rate=lambda c:math.exp(-p['Q']*1000/(8.31446261815324*(c+273.15)))
        ratio=rate(p['hot'])/rate(650)
        dwell=p['hours']*p['hotFraction']
        return dict(original=inc*1e6,gradient=(p['hot']-p['stem'])/p['distance'],
                    stress=inc*p['E']*1e9*p['constraint']/1e6,dwell=dwell,
                    relative=ratio,exposure=ratio*dwell)
    if kind=='ring':
        bore=PI*p['bore']
        wall=bore*(1+p['linerAlpha']*p['mateRise']/1e6)
        arc=1+p['alpha']*p['rise']/1e6
        gap=wall-(bore-p['gap'])*arc
        return dict(original=gap,margin=gap-p['reserve'],cold=bore-(wall-p['reserve'])/arc)
    if kind=='tube':
        force=p['deltaP']*1e6*p['tube']/1000
        def hoop(extra):
            area=2*(p['wall']-p['loss']-extra)/1000
            return force/area/1e6 if area>1e-13 else None
        return dict(original=hoop(0),thinner=hoop(p['deposit']))
    value=(p['pressure']-p['vapor'])*1000/(.5*p['density']*p['speed']**2)
    if kind=='pump':
        return dict(original=value,anode=p['jc']*p['area'])
    assert kind=='propeller'
    return dict(original=value,stagnation=p['pressure']-p['dip']-p['vapor'] if p['pressure']>=p['dip'] else None)

def steel():
    data=json.loads((ROOT/'dist/evidence-data.json').read_text())
    def select(role):
        return [(math.log10(row[2]),math.log10(row[3])) for row in data['fatigue'] if row[4]==role]
    x,y=zip(*select('fit'))
    line=statistics.linear_regression(x,y)
    shifted=select('shift')
    return dict(mae=statistics.mean(abs(line.slope*u+line.intercept-v) for u,v in shifted),
                baseline=statistics.mean(abs(statistics.mean(y)-v) for _,v in shifted),
                count=len(shifted),miss=sum(u<min(x) or u>max(x) for u,_ in shifted))

trials={
    'stern':[{},dict(moment=0,torque=0),dict(depth=0),dict(depth=.8,root=.8),
             dict(depth=.8,root=.2),dict(moment=90,kt=5,m=5.2),dict(torque=75,water=0)]
            +[dict(diameter=d) for d in range(60,401,10)],
    'liner':[{},dict(x1=420.24,bottom=55),dict(x2=420.056,y2=420.2,interval=1500),dict(rise=0,bottom=0)],
    'valve':[{},dict(hours=2400,hot=690),dict(constraint=0),dict(constraint=1),dict(hotFraction=0)]
            +[dict(hot=c,hours=800) for c in range(420,781,5)],
    'crank':[{},dict(radius=7,kt=2)],'ring':[{},dict(gap=0)],
    'propeller':[{},dict(dip=200)],'tube':[{},dict(deposit=2.5),dict(loss=2.5,wall=2.5)],
    'pump':[{},dict(area=4,jc=3.5)]
}
driver="""
import {setup,calculate,evidence} from './dist/reliability-model.js';
import {readFileSync} from 'node:fs';
const runs=[];
for(const [id,variants] of Object.entries(JSON.parse(readFileSync(0,'utf8')))){
  for(const change of variants){
    const p={...setup(id),...change};
    const actual=calculate(id,p).metrics;
    runs.push([id,p,Object.fromEntries(Object.entries(actual).map(([k,m])=>[k,m.value]))]);
  }
}
console.log(JSON.stringify({runs,evidence}));
"""
def evaluate():
    actual=json.loads(subprocess.check_output(['node','--input-type=module','-e',driver],
                      cwd=ROOT,input=json.dumps(trials).encode()))
    results={'method':'Independent Python SI equations and statistics.linear_regression',
             'tolerance':'abs(a−b)/max(1,abs(b)) ≤ 1e-10','cases':{}}
    def compare(key,observed,expected):
        r=results['cases'].setdefault(key,dict(variants=0,comparisons=0,maxAbsoluteError=0,maxScaledError=0,stopped=0))
        r['variants']+=1
        if r['variants']==1:
            r['referenceAtDefault']=expected
        for k,v in expected.items():
            a=observed[k]
            if v is None:
                assert a is None,(key,k,a)
                r['stopped']+=1
            else:
                difference=abs(a-v)
                scaled=difference/max(1,abs(v))
                assert scaled<=1e-10,(key,k,a,v,scaled)
                r['comparisons']+=1
                r['maxAbsoluteError']=max(r['maxAbsoluteError'],difference)
                r['maxScaledError']=max(r['maxScaledError'],scaled)
    for kind,p,observed in actual['runs']:
        expected=reference(kind,p)
        assert set(observed)==set(expected)
        compare(kind,observed,expected)
    compare('S460NL',actual['evidence'],steel())
    return results

if __name__=='__main__':
    result=json.dumps(evaluate(),indent=2,ensure_ascii=False)+'\n'
    if len(sys.argv)>1:
        Path(sys.argv[1]).write_text(result)
    else:
        print(result,end='')
