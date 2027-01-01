"""Independent SI/charge checks and held-out measurements. Python 3.10+, Node 22.12+.

No browser code is translated into the reference solver. Use --samples to
repeat a comparison with frozen browser outputs on a Python-only machine.
"""
import argparse
from bisect import bisect_right
from decimal import Decimal as D
import json
import math
from pathlib import Path
from statistics import fmean
import subprocess

root=Path(__file__).resolve().parents[1]
sample_script="""
import {pairs,errors} from './dist/t-evidence.js'
import {loss} from './dist/t-materials.js'
import {cases,trial,inputs} from './dist/t-cases.js'
const charges=[];
for(const metal of ['Fe','Al','Zn'])for(const current of [0,.5,4.1])for(const exposed of [.5,10,100]){
  const input={metal,current,exposed,days:30,area:150}
  charges.push({input,result:loss(input)})
}
const runs=[];
for(const c of cases){
  for(const k of ['value','trial']){
    const x=inputs(c,k);
    runs.push({id:c.id,x,y:trial(c,x)})
  }
  for(const f of c.fields){
    const x=inputs(c);x[f.k]*=1.01;
    if(!x[f.k])x[f.k]=.001;
    runs.push({id:c.id,x,y:trial(c,x)})
  }
}
console.log(JSON.stringify({charges,runs,measurements:['KT','KQ'].map(k=>({key:k,rows:pairs(k),metrics:errors(pairs(k))}))}))
"""

def check(results,case,actual,reference):
    delta=actual-reference
    results.append(dict(case=case,actual=actual,reference=reference,absolute=abs(delta),passed=math.isclose(actual,reference,abs_tol=1e-9,rel_tol=1e-9)))

def audit(data):
    checks=[]
    for entry in data['charges']:
        x=entry['input']
        molecular,electrons,density={'Fe':('55.845',2,'7.87'),'Al':('26.98154',3,'2.70'),'Zn':('65.38',2,'7.14')}[x['metal']]
        area_m2=D(x['area'])*D(str(x['exposed']))/10**6
        charge=D(str(x['current']))*D('86.4')*x['days']
        kilograms=D(molecular)*charge/(electrons*D('96485.33212')*10**3)
        metres=kilograms/(D(density)*1000*area_m2)
        check(checks,x['metal']+' mass/g',entry['result']['mass'],float(kilograms*1000))
        check(checks,x['metal']+' depth/mm',entry['result']['depth'],float(metres*1000))
    source=json.loads((root/'dist/t-open-water.json').read_text())
    table=source['11F0394']
    measured=source['11F0395']
    x=[r[0] for r in table]
    validation=[]
    for series in data['measurements']:
        k=series['key']
        c,scale=(1,1) if k=='KT' else (2,10)
        observed=[]
        for row,test in zip(series['rows'],measured,strict=True):
            j=test[0]
            check(checks,k+' measured',row['y'],test[c]/scale)
            i=bisect_right(x,j)
            if i>=len(table):
                if not (j>x[-1] and row['ref'] is None):
                    raise ValueError('Unsupported extrapolation')
                continue
            a,b=table[i-1],table[i]
            prediction=((b[0]-j)*a[c]+(j-a[0])*b[c])/((b[0]-a[0])*scale)
            check(checks,k+' linear interpolation',row['ref'],prediction)
            observed.append(prediction-test[c]/scale)
        rms=math.hypot(*observed)/math.sqrt(len(observed))
        check(checks,k+' RMSE',series['metrics']['rmse'],rms)
        check(checks,k+' bias',series['metrics']['bias'],fmean(observed))
        validation.append(dict(coefficient=k,reference='SVA 3752 · 11F0394',holdout='11F0395',scope='same rig',residuals=observed,
                               excluded=[r for r in series['rows'] if r['ref'] is None],rmse=rms))
    # F1, F2, F6 and F7 have dedicated independent pressure, shaft, water
    # and network solvers in t_marine_validate.py. Check field identities
    # here in addition to those separate numerical comparisons.
    for item in data['runs']:
        case,x,y=item['id'],item['x'],item['y']
        if case=='F1':
            expected=y['loss_W']/(2000*850*x['oilFlow']/60000)
        elif case=='F2':
            mass=7850*math.pi/4*(.1**2*1.8+.11**2*1.2)
            expected=(mass+90)*9.80665+x['load']-sum(y['reactions_N'][1:])
            # Absolute force residual is the physically meaningful check when
            # a support is almost unloaded.
            checks.append(dict(case=case,actual=y['value'],reference=expected,absolute=abs(y['value']-expected),passed=abs(y['value']-expected)<.0001))
            continue
        elif case=='F3':
            expected=math.sqrt(math.pi*x['crack']*.001*(x['factor']*x['stress'])**2)
        elif case=='F4':
            expected=x['force']*1000/(x['hardness']*1e6)*x['coefficient']*1e9
        elif case=='F5':
            # Steady energy residual solved as a conductance-weighted mean.
            expected=(x['gas']/x['hot']+90/x['cooling'])/(1/x['hot']+1/x['cooling'])
        elif case=='F6':
            n=x['rpm']/60
            # Independent dimensional power consistency for the same pitch model.
            expected=1025*n**3*1.25**5*2*math.pi*.052*(1-.48*4/(1.25*n)-.15*(4/(1.25*n))**2)
            check(checks,case+' power',y['power_W'],expected)
            continue
        elif case=='F7':
            expected=12*math.sqrt((1-y['head_m']/x['shutoff'])/.32)
        elif case=='F8':
            angle=math.radians(20)
            expected=x['lash']+x['wear']+2*x['distance']*math.sin(angle)/math.cos(angle)
        else:
            raise ValueError(case)
        check(checks,case,y['value'],expected)
    return dict(comparisons=len(checks),failed=sum(not a['passed'] for a in checks),checks=checks,
                validation=validation,scope='Algebra and measured holdout. No certification or independent laboratory claim.')

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('output',type=Path)
    parser.add_argument('--samples',type=Path)
    options=parser.parse_args()
    target=options.output
    target.mkdir(parents=True,exist_ok=True)
    raw=options.samples.read_bytes() if options.samples else subprocess.check_output(['node','--input-type=module','-e',sample_script],cwd=root)
    (target/'fields-samples.json').write_bytes(raw)
    result=audit(json.loads(raw))
    (target/'fields-reference.json').write_text(json.dumps(result,indent=2)+'\n')
    print(result['comparisons'],'comparisons',result['failed'],'failed')
    if result['failed']:
        raise SystemExit(1)
if __name__=='__main__':
    main()
