"""Recalculate the two group holdouts without using the UI's fitting code."""
from pathlib import Path
import statistics as stats
import json
import math
import sys
import subprocess

root = Path(__file__).resolve().parents[1]
data = json.loads((root/'dist/evidence-data.json').read_bytes())
module = json.loads(subprocess.check_output(['node','--input-type=module','-e',
    "import {experiments} from './dist/evidence.js';console.log(JSON.stringify(experiments()))"],cwd=root))
out = {}
for key in ('thermal','fatigue'):
    split = {'fit': [], 'hold': [], 'shift': []}
    if key=='thermal':
        for lab,*row in data['expansion']:
            role='shift' if lab=='S484' else 'hold' if int(lab[1:])>552 else 'fit'
            split[role].extend(zip((62.5,150,250,350,450,550),row,strict=True))
    else:
        for lab,stress,amplitude,n,_ in data['fatigue']:
            role='shift' if not lab.startswith('Pure-') else 'hold' if stress%20==0 else 'fit'
            split[role].append((math.log(amplitude,10),math.log(n,10)))
    x,y=zip(*split['fit'])
    slope,intercept=stats.linear_regression(x,y)
    mean=stats.fmean(y)
    result=dict(slope=slope,intercept=intercept,training_mean=mean)
    for role,rows in split.items():
        errors=[intercept+slope*u-v for u,v in rows]
        def metrics(err):
            return dict(mae=stats.fmean(map(abs,err)),rmse=math.sqrt(stats.fmean(e**2 for e in err)),
                        bias=stats.fmean(err),worst=max(map(abs,err)))
        fit=metrics(errors)
        naive=metrics([mean-v for _,v in rows])
        result[role]=dict(n=len(rows),residuals=errors,model=fit,baseline=naive)
        js=module[key]['groups'][role]
        assert len(rows)==js['n']
        for group,ref in [(fit,js),(naive,js['baseline'])]:
            for k,v in group.items():
                assert abs(v-ref[k])<1e-10
    out[key]=result
for key in ('tensile','hardness'):
    rows=module[key]
    if key=='hardness':
        expected=[1.8543677091335748e6 / d**2 for sheet in data['hardness'].values() for d,_ in sheet]
        assert max(abs(a-b['predicted']) for a,b in zip(expected,rows,strict=True))<1e-10
    out[key]={'n':len(rows),'maxError':max(abs(r['residual']) for r in rows)}
dest=Path(sys.argv[1])
dest.parent.mkdir(exist_ok=True,parents=True)
dest.write_text(json.dumps(out,indent=2),encoding='utf8')
print('Two group fits, all baseline metrics, HV1 and tensile comparisons verified')
