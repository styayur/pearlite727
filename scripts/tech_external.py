"""Reproduce two independent evidence panels. NASA input is a locally supplied
mill.zip; no raw signals or micrographs are redistributed. Python + SciPy.
Run: python scripts/tech_external.py /path/to/mill.zip artifacts/external.json
"""
from pathlib import Path
import sys, json, hashlib, math, statistics as st
from io import BytesIO
from zipfile import ZipFile
from scipy.io import loadmat

NASA='https://data.nasa.gov/dataset/milling-wear'
NIST='https://trc.nist.gov/cryogenics/materials/304Stainless/304Stainless_rev.htm'
expected='de9c8685cb0e07b4f39459dc282b49192a3ad660e9577ff99b68dc9994e35d27'
root=Path(__file__).resolve().parents[1]
f=Path(sys.argv[1])
h=hashlib.sha256(f.read_bytes()).hexdigest()
if h!=expected:raise ValueError('Review upstream changes before replacing this fixed test set')
with ZipFile(f) as z:
    raw=z.read('mill.mat')
    data=loadmat(BytesIO(raw),squeeze_me=True)['mill']
    assert data.shape==(167,)
def read(q):
    if getattr(q,'size',None)==0:return None
    return float(q) if math.isfinite(float(q)) else None
runs=[]
for i in range(1,17):
    rows=[r for r in data if r['case']==i]
    vb=[read(row['VB']) for row in rows]
    valid=[x for x in vb if x is not None]
    settings={(int(x['material']),float(x['DOC']),float(x['feed'])) for x in rows}
    if len(settings)!=1:raise ValueError('Inconsistent metadata')
    mat,doc,feed=settings.pop()
    runs.append(dict(case=i,material=mat,depth=doc,feed=feed,n=len(vb),valid=len(valid),
        missing=len(vb)-len(valid),mean=st.mean(valid),peak=max(valid),
        reversals=sum(x>y for x,y in zip(valid,valid[1:]))))
# Geometry check deliberately retains the nominal speed disagreement in the PDF.
nasa=dict(source=NASA,credit='K. Goebel and A. Agogino, Documentation for Mill Data Set, Tables 1–2 and Fig. 6',
          sha256=h,matrixSha256=hashlib.sha256(raw).hexdigest(),n=len(data),valid=sum(g['valid'] for g in runs),
          cases=runs,reportedSpeed=200,fromDiameter=math.pi*70*826/1000,
          scope='VB mm. No time-axis fit. Different stopping points and irregular observations.')
evidence=json.loads((root/'dist/evidence-data.json').read_bytes())
fit=[((a+b)/2,y) for key,*row in evidence['expansion'] if key!='S484' and int(key[1:])<=552
     for a,b,y in zip(evidence['intervals'],evidence['intervals'][1:],row)]
x,y=zip(*fit)
slope,intercept=st.linear_regression(x,y)
def deformation(t):
    # Table 304 stainless steel, linear expansion versus 293 K, T > 23 K.
    return sum(c*t**i for i,c in enumerate([-295.54,-.39811,.0092683,-.000020261,.000000017127]))/1e5
def evaluate(a,b):
    observed=(deformation(b)-deformation(a))/(b-a)*1e6
    pred=intercept+slope*((a+b)/2-273.15)
    return dict(kelvin=[a,b],observed=observed,predicted=pred,baseline=st.mean(y),residual=pred-observed)
rows=[evaluate(k,k+20) for k in range(100,280,20)]
def metrics(k):
    v=[p[k]-p['observed'] for p in rows]
    return {'mae':st.mean(map(abs,v)),'rmse':math.sqrt(st.mean(x*x for x in v))}
linear,baseline=metrics('predicted'),metrics('baseline')
nist=dict(source=NIST,trained=len(fit),rows=rows,linear=linear,baseline=baseline,
          better=all(linear[k]<baseline[k] for k in linear),
          scope='NIST reference fit, 304, 100–280 K. All nine intervals outside training range. Reference strain uses L293. No L4.')
out=dict(milling=nasa,expansion=nist)
Path(sys.argv[2]).write_text(json.dumps(out,indent=2,allow_nan=False)+'\n')
print(len(runs),nasa['n'],nasa['valid'],nasa['fromDiameter'],linear,baseline,nist['better'])
