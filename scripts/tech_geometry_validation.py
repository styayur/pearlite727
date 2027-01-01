"""Validate analytical geometry against independent Python and serialized STL."""
from collections import Counter
import json
import math
from pathlib import Path
import struct
import subprocess
import sys
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parent.parent
OUT = Path(sys.argv[1]).resolve() if len(sys.argv)>1 else ROOT/'artifacts/geometry-audit'
DIR = OUT/'geometry'

NODE = """
import {writeFileSync} from 'node:fs';
import {geometryMesh,auditMesh} from './dist/tech-geometry-mesh.js';
import {binarySTL,svgDrawing,dxfDrawing} from './dist/tech-geometry-drawing.js';
import {cylinder,properties,sectionArea,gear,base,segment} from './dist/tech-geometry.js';
import {recipe,rebuild,feature} from './dist/tech-geometry-features.js';
import {solveSketch,shaftSketch} from './dist/tech-sketch.js';
const directory=process.argv[1]+'/';
const tube=cylinder(50,80,16);
const cases={
  tube,
  stepped:rebuild(recipe('stepped')),
  blind:rebuild(recipe('blind')),
  taper:{length:60,sections:[segment(0,60,32,20,6,8)]},
  array:feature(tube,{kind:'array',params:{count:6,circle:34,bore:5}}),
  keyway:feature(tube,{kind:'keyway',params:{x0:10,x1:50,width:8,depth:4}}),
  gear:gear(2,24,20,12,8),
  block:{...base(30,20,10),relief:{nx:3,ny:2,depths:[0,3,10,0,-3,10]}},
  fillet:feature(tube,{kind:'fillet',params:{r:3}})
};
const values={};
for(const [key,g] of Object.entries(cases)){
  values[key]={g,p:properties(g),A:sectionArea(g,g.length/2)};
  writeFileSync(directory+key+'.stl',new Uint8Array(binarySTL(g)));
  writeFileSync(directory+key+'.dxf',dxfDrawing(g));
  writeFileSync(directory+key+'.svg',svgDrawing(g));
}
const measure=(fn,n)=>{
  fn();global.gc();
  const start=process.memoryUsage(),samples=[];
  let peak=start.heapUsed;
  for(let i=0;i<n;i++){
    const t=performance.now();
    fn();samples.push(performance.now()-t);
    peak=Math.max(peak,process.memoryUsage().heapUsed);
  }
  global.gc();
  const stop=process.memoryUsage(),sorted=samples.slice().sort((a,b)=>a-b);
  return {samples,median:sorted[Math.floor(n/2)],max:sorted.at(-1),heapSamplePeak:peak-start.heapUsed,
    retained:stop.heapUsed-start.heapUsed,unit:'ms / bytes'};
};
const sketch=shaftSketch();
sketch.constraints[3].value=42;
const timing={
  regenerate:measure(()=>rebuild(recipe('revolve'),sketch),32),
  solve:measure(()=>solveSketch(sketch),32),
  gear:measure(()=>geometryMesh(cases.gear),15),
  milled:measure(()=>geometryMesh({...base(100,60,10),relief:{nx:128,ny:128,depths:Array.from({length:16384},(_,i)=>i%128<56?0:2)}}),6)
};
const resolution=[24,48,96,192].map(n=>{
  const audit=auditMesh(geometryMesh(tube,n));
  return {n,audit,bias:audit.volume/values.tube.p.volume-1,
    cost:measure(()=>geometryMesh(tube,n),16)};
});
console.log(JSON.stringify({values,timing,resolution,node:process.version}));
"""

def subtract(a,b):
    return tuple(x-y for x,y in zip(a,b))


def cross(a,b):
    return (a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])


def dot(a,b):
    return sum(x*y for x,y in zip(a,b))


def inspect_stl(path):
    """Tetrahedral signed moments, with the origin as fourth vertex."""
    raw=path.read_bytes()
    n=struct.unpack_from('<I',raw,80)[0]
    assert len(raw)==84+50*n
    edges=Counter()
    volume=area=0.
    first=[0.]*3
    second=[0.]*3
    minimum=1.
    for face in struct.iter_unpack('<12fH',raw[84:]):
        a,b,c=face[3:6],face[6:9],face[9:12]
        normal=cross(subtract(b,a),subtract(c,a))
        magnitude=math.hypot(*normal)
        minimum=min(minimum,dot(normal,face[:3])/magnitude)
        area+=magnitude/2
        v=dot(a,cross(b,c))/6
        volume+=v
        for i in range(3):
            sm=a[i]+b[i]+c[i]
            first[i]+=v*sm/4
            second[i]+=v*(a[i]**2+b[i]**2+c[i]**2+sm**2)/20
        edges.update([(a,b),(b,c),(c,a)])
    assert volume>0 and minimum>0.99999
    assert all(n==1 and edges[(v,u)]==1 for (u,v),n in edges.items())
    centroid=[f/volume for f in first]
    central=[m-f*t for m,f,t in zip(second,first,centroid)]
    ix,iy,iz=[7850e-15*(sum(central)-q) for q in central]
    return dict(volume=volume,area=area,cx=centroid[0],cy=centroid[1],cz=centroid[2],
                Ix=ix,Iy=iy,Iz=iz,mass=7850e-9*volume,faces=n,closed=True,normalCosMin=minimum)


def independent():
    # Midpoint integration deliberately does not use the section engine or GL nodes.
    pi=math.pi
    count=30000
    def integrate(fn,lo,hi):
        h=(hi-lo)/count
        return h*math.fsum(fn(lo+h*(i+.5)) for i in range(count))
    tube=pi*(25**2-8**2)*80
    keyArea=integrate(lambda y:math.sqrt(25**2-y*y)-21,-4,4)
    taper=integrate(lambda x:pi*((16-x/10)**2-(3+x/60)**2),0,60)
    # Independent radial integration of tooth angles with a radial root transition.
    pitch=24
    alpha=math.radians(20)
    rb=pitch*math.cos(alpha)
    root,tip=pitch-2.5,pitch+2
    def strip(r):
        a=math.acos(rb/r)
        return 2*(pi/48+math.tan(alpha)-alpha-math.tan(a)+a)*r
    gearArea=pi*(root**2-4**2)+24*(strip(rb)/rb*(rb**2-root**2)/2+integrate(strip,rb,tip))
    fillet=integrate(lambda t:pi*((22+math.sqrt(9-t*t))**2-64),0,3)+tube*77/80
    return dict(tube=tube,stepped=pi*(100*30+169*50),blind=pi*(256*48-100*35),
                taper=taper,keyway=tube-keyArea*40,array=tube-pi*2.5**2*6*80,
                gear=gearArea*12,block=4000,fillet=fillet)


def main():
    DIR.mkdir(parents=True,exist_ok=True)
    raw=json.loads(subprocess.check_output(['node','--expose-gc','--input-type=module','-e',NODE,str(DIR)],cwd=ROOT))
    try:
        import ezdxf
    except ImportError:
        ezdxf=None
    report=dict(node=raw['node'],timing=raw['timing'],resolution=raw['resolution'],values=raw['values'],
                units='mm, mm², mm³, kg/m³, kg, kg·m²',ezdxf=ezdxf.__version__ if ezdxf else None)
    failures=[]
    references=independent()
    for key,case in raw['values'].items():
        p=case['p']
        stl=inspect_stl(DIR/(key+'.stl'))
        case['stl']=stl
        case['pythonVolume']=references[key]
        case['volumeBias']=abs(p['volume']/references[key]-1)
        case['limit']=dict(gear=.003,fillet=.0001).get(key,1e-8)
        if case['volumeBias']>case['limit']:
            failures.append([key,'analytical or high-resolution reference'])
        case['stlRelativeError']={k:abs(stl[k]/p[k]-1) for k in ['volume','area','mass','Ix','Iy','Iz']}
        case['centroidErrorMm']=math.dist([p[k] for k in ['cx','cy','cz']],[stl[k] for k in ['cx','cy','cz']])
        if max(case['stlRelativeError'].values())>.004 or case['centroidErrorMm']>.01:
            failures.append([key,'serialized triangle moments'])
        svg=ET.parse(DIR/(key+'.svg')).getroot()
        assert svg.get('width').endswith('mm') and svg.get('height').endswith('mm')
        case['svg']=dict(width=svg.get('width'),height=svg.get('height'))
        if ezdxf:
            doc=ezdxf.readfile(DIR/(key+'.dxf'))
            case['dxf']=dict(units=doc.units,lines=len(doc.modelspace()),errors=doc.audit().has_errors)
            if doc.units!=4 or not len(doc.modelspace()) or case['dxf']['errors']:
                failures.append([key,'DXF'])
        print(key,'volume bias',case['volumeBias'],'mesh max',max(case['stlRelativeError'].values()),'centroid',case['centroidErrorMm'])
    report['failures']=failures
    (OUT/'geometry-validation.json').write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding='utf8')
    if failures:
        raise AssertionError(failures)


if __name__=='__main__':
    main()
