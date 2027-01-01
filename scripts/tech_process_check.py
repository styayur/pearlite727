"""Independent analytic checks for Technē. Only the candidate runs JavaScript.
Usage: python scripts/tech_process_check.py [OUT_DIR]
"""
from pathlib import Path
import json
import math
import subprocess
import sys

ROOT=Path(__file__).resolve().parents[1]
OUT=Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/'artifacts/Techne-v0.17.0/manufacturing'
OUT.mkdir(exist_ok=True,parents=True)
# Frozen before collecting the production readings. Analytical tolerances for
# scalar values, absolute error for cell-centre temperatures; circular milling
# uses the exact area of the possible pixel-boundary band.
SCALAR_TOL=1e-8
COOLING_TOL_K=3.0
probe=r"""
import {makePart} from './dist/tech-project.js';
import {base,cylinder} from './dist/tech-geometry.js';
import {processPart} from './dist/tech-process.js';
const fresh=(actual,design=actual)=>makePart({actual,design});
const p=fresh(cylinder(48,130,12),cylinder(39,130,12));
const turn=processPart(p,{type:'turn',diameter:40,x0:10,x1:110,rpm:1200,feed:.16,radius:.8,kc:1400});
const q=fresh(cylinder(30,100));
const heat=processPart(q,{type:'heat',temperature:850,cooling:'water'});
const forging=[];
for(const type of ['upset','forge','draw','elongate','extrude','roll']){
  const r=fresh(type==='roll'?base(90,40,12):cylinder(26,90,10));
  const out=processPart(r,{type,reduction:.25});
  forging.push({type,L:r.actual.length,D:r.actual.sections[0].d0,b:r.actual.sections[0].b0,mass:r.mass,strain:out.strain});
}
const disks=[4,8,12,16].map(tool=>{
  const r=fresh(base(64,32,12));
  return processPart(r,{type:'spot',tool,x0:32,y0:0,depth:6});
});
const cast=processPart(fresh(cylinder(70,120),cylinder(62,120,42)),
  {type:'cast',allowance:2,shrink:.02,compensation:.01,porosity:.025,fill:.9});
const bench={};
for(const [type,op,g] of [['turn',{diameter:20},cylinder(30,80)],
  ['pocket',{x0:12,x1:62,y0:-12,y1:12,tool:5,depth:3},base(80,40,12)],
  ['heat',{cooling:'oil',temperature:870},cylinder(32,100)]]){
  const raw=fresh(g),elapsed=[];let bytes=0;
  for(let i=0;i<25;i++){
    const s=structuredClone(raw),start=performance.now();
    processPart(s,{type,...op});elapsed.push(performance.now()-start);
    bytes=Buffer.byteLength(JSON.stringify(s.actual));
  }
  bench[type]={elapsed,bytes};
}
console.log(JSON.stringify({turn,heat,forging,disks,cast,bench,node:process.version}));
"""
run=subprocess.run(['node','--input-type=module'],cwd=ROOT,input=probe,text=True,capture_output=True,check=True)
data=json.loads(run.stdout)
(OUT/'independent-observations.json').write_text(json.dumps(data,indent=2)+'\n')
checks=[]
def verify(name,value,reference,tolerance=None):
    error=abs(reference-value)
    cap=SCALAR_TOL*max(1,abs(reference)) if tolerance is None else tolerance
    checks.append(dict(name=name,actual=value,reference=reference,error=error,tolerance=cap,passed=error<=cap))

# Volumes use radii and lengths directly. Machining calculations use per-second
# rotation and distance throughout, converting back to displayed units last.
pi=math.pi
r=data['turn']
removal=pi*(24**2-20**2)*100
before=pi*(24**2-6**2)*130
verify('turn volume mm³',r['removedVolume'],removal)
verify('turn remaining g',r['mass'],(before-removal)*.0078)
verify('turn chips g',r['chipMass'],removal*.0078)
verify('mass balance g',r['mass']+r['chips'],before*.0078)
verify('radial stock mm',r['allowance'],20-19.5)
verify('cutting speed m/min',r['cuttingSpeed'],2*pi*.024*20*60)
verify('feed seconds',r['seconds'],100/.16/20)
# A common cusp estimate uses one quarter of the parabolic peak-to-valley
# height. This verifies that convention, not an experimental surface profile.
parabolic_height=(.16/2)**2/(2*.8)
verify('ideal feed marks µm',r['ra'],parabolic_height*1000/4)
verify('cutting force N',r['force'],4*.16*1400)
verify('power W',r['power'],4*.16*1400*2*pi*.024*20)
cast=data['cast']
as_cast=pi*(33**2-19**2)*120*(98/99)**3*.9
verify('as-cast g',cast['mass'],as_cast*.0078*.975)
for a in data['forging']:
    name=a['type']
    if name=='roll':
        verify(name+' volume',a['L']*40*a['D'],90*40*12)
        strain=math.sqrt((math.log(120/90)**2+math.log(9/12)**2)*2/3)
        verify(name+' equivalent true strain',a['strain'],strain)
        verify(name+' mass',a['mass'],90*40*12*.0078)
    else:
        area=pi*(13**2-5**2)
        new_area=pi*(a['D']**2-a['b']**2)/4
        verify(name+' volume',a['L']*new_area,90*area)
        verify(name+' mass',a['mass'],90*area*.0078)
        verify(name+' true strain',a['strain'],math.log(4/3))
        verify(name+' length',a['L'],67.5 if name in ['forge','upset'] else 120.)
for d in data['disks']:
    radius=d['tool']/2
    delta=math.hypot(64/128,32/128)/2
    verify('milled Ø'+str(d['tool'])+' mm³',d['removedVolume'],6*pi*radius**2,
           6*pi*((radius+delta)**2-(radius-delta)**2))

# Analytic product solution for uniform initial temperature in an infinitely
# long square with all four faces exposed to the same convective reservoir.
# Each 1-D eigenvalue solves mu*tan(mu)=Bi. This does not reuse any JS stencil.
def slab(x,sec):
    half=.015
    Bi=6500*half/32
    Fo=(32/(7800*510))*sec/half**2
    total=0
    for n in range(30):
        lo,hi=n*pi,n*pi+pi/2
        for _ in range(54):
            m=(lo+hi)/2
            if m*math.tan(m)>Bi:hi=m
            else:lo=m
        total+=(4*math.sin(m)/(2*m+math.sin(2*m)))*math.cos(m*x)*math.exp(-m*m*Fo)
    return total
t,*observed=data['heat']['trace'][-1]
for i,value in zip([0,3,7],observed):
    x=1-(2*i+1)/16
    exact=20+(850-20)*slab(x,t)*slab(1/16,t)
    verify('square Robin temperature cell '+str(i)+' °C',value,exact,COOLING_TOL_K)
resources={}
for name,b in data['bench'].items():
    values=sorted(b['elapsed'])
    resources[name]={'n':len(values),'p50Ms':values[12],'p95Ms':values[23],
                     'maximumMs':values[-1],'geometryJsonBytes':b['bytes']}
failed=[x for x in checks if not x['passed']]
report=dict(node=data['node'],checked=len(checks),failures=failed,results=checks,resources=resources)
(OUT/'independent-results.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n')
print(json.dumps(dict(checked=len(checks),failed=failed,resources=resources),ensure_ascii=False,indent=2))
if failed:sys.exit(1)
