"""Analytical checks on a browser's unmodified default 12-run Technē export.

python scripts/tech_validation.py complete.zip checks.json
The ZIP is read only as data. Node supplies the numerical diffusion field,
never the expected solution, which integrates the Neumann eigenfunction.
"""
import json,math,sys,hashlib,subprocess
from pathlib import Path
from zipfile import ZipFile

source=Path(sys.argv[1])
with ZipFile(source) as z:
    assert z.testzip() is None
    for row in z.read('SHA256SUMS').decode().splitlines():
        digest,name=row.split()
        assert hashlib.sha256(z.read(name)).hexdigest()==digest
    p=json.loads(z.read('project.json'))
    exported=json.loads(z.read('report.json'))
rows=[]
def verify(name,value,reference,unit,absolute=1e-8,relative=1e-9):
    discrepancy=abs(value-reference)
    rows.append(dict(name=name,unit=unit,value=value,reference=reference,error=discrepancy,
        absolute=absolute,relative=relative,passed=math.isclose(value,reference,abs_tol=absolute,rel_tol=relative)))
runs=p['missions']
assert [m['result']['pass'] for m in runs]==[False,True]*6
pi=math.pi
a,b,c,d,e,f=[m['result'] for m in runs[1::2]]
for part,report in zip(p['parts'],exported['parts'],strict=True):
    name=part['name']
    verify(name+' mass balance',part['mass']+part['chips'],part['stockMass'],'g',1e-7,1e-7)
    g=part['actual']
    if set(g)-{'length','sections'}:continue
    volume=0
    for s in g['sections']:
        # Two-point Gauss quadrature integrates annular frustum areas exactly.
        for root in [-1/math.sqrt(3),1/math.sqrt(3)]:
            def r(k):return (s[k+'0']*(1-root)+s[k+'1']*(1+root))/4
            volume+=pi*(r('d')**2-r('b')**2)*(s['x1']-s['x0'])/2
    verify(name+' remaining mass',part['mass'],volume*part['material']['density']*(1-part['structure'].get('porosity',0))/1000,'g',1e-6)
    section=report['areaMoments']
    x=g['length']/2
    s=next(s for s in g['sections'] if s['x0']<=x<s['x1'])
    def rad(k):
        return (s[k+'0']+(s[k+'1']-s[k+'0'])*(x-s['x0'])/(s['x1']-s['x0']))/2
    inner,outer=rad('b'),rad('d')
    # Direct quadrature of r^2 dA over rings, dA = 2 pi r dr.
    delta=(outer-inner)/2
    J=delta*sum(2*pi*(inner+delta*(1+t/math.sqrt(3)))**3 for t in [-1,1])
    verify(name+' polar area moment',section['Jp'],J,'mm^4')
    verify(name+' bending area moment',section['Iy'],J/2,'mm^4')
verify('M1 journal and shoulder mass',runs[1]['metrics'][0]['mass'],pi*(30*10**2+50*13**2)*.0078,'g')
verify('M1 fit',a['gap'],.032,'mm')
verify('M2 centre',b['center'],2*(20+40)/2,'mm')
verify('M2 speed',b['outputRpm'],-600*20/40,'rpm')
verify('M3 seizure',runs[4]['result']['gap'],.04-20*280*12e-6,'mm')
hot=20*(1+12e-6*40)
verify('M3 hot fit',c['gap'],20.04-hot,'mm')
verify('M3 pressure',c['pressure'],500/(24*hot),'MPa')
verify('M3 friction',c['frictionW'],2*pi*(750/60)*.012*500*hot/2000,'W')
verify('M4 thermal bore',d['hotBore'],80+80*11e-6*110,'mm')
verify('M5 section modulus',e['tau'],16*210000/(pi*42**3),'MPa')
verify('M5 pin load',e['pinForce'],210/.024,'N')
lost=86**2*.29*4*8.8/1000*.008
verify('M6 balance mass',f['correction'],lost,'g')
verify('M6 unbalance',f['moment'],lost*(26+43),'g mm')
verify('M6 rotating force',f['force'],lost/1000*.069*(420*2*pi/60)**2,'N')
verify('M6 tip',f['tipSpeed'],.112*2*pi*420/60,'m/s')
code="""import {solve} from './dist/diffusion.js'
const f=solve({boundary:'cosine',mode:'manual',manual:50,hours:1,cells:80,ratio:.2,initial:.2,surface:.8});
console.log(JSON.stringify(Array.from(f.u)))"""
field=json.loads(subprocess.check_output(['node','--input-type=module','-e',code],cwd=Path(__file__).resolve().parents[1]))
assert len(field)==80
for i,y in enumerate(field):
    k=pi/80
    expect=.5+.3*math.exp(-5e-11*(pi/.003)**2*3600)*(math.sin(k*(i+1))-math.sin(k*i))/k
    verify('cosine cell '+str(i),y,expect,'wt% C',2e-6,0)
result=dict(inputSha256=hashlib.sha256(source.read_bytes()).hexdigest(),checks=len(rows),failures=[q for q in rows if not q['passed']],rows=rows)
Path(sys.argv[2]).write_text(json.dumps(result,allow_nan=False,indent=2)+'\n')
print(len(rows),'checks, failures',len(result['failures']),'peak diffusion error',max(q['error'] for q in rows[-80:]))
if result['failures']:raise ValueError(result['failures'][0])
