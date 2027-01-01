// Standalone audit of archived observations and the integrated shaft run.
// This reference uses measured pairs, scalar identities and compliance
// integration. It does not call a browser model or load a JS library.
export const reference=String.raw`"""Run python -I replay.py next to records.json and workshop.zip."""
import io
import json
import math
from pathlib import Path
from statistics import fmean
from zipfile import ZipFile

def compare(name, measured, expected):
    if not math.isclose(measured, expected, rel_tol=2e-8, abs_tol=2e-7):
        raise ValueError((name, measured, expected))
    print(name, 'OK', format(expected, '.10g'))

def matched(d):
    rows=d['inputs']['rows']
    observed=[a for a in rows if a['ref'] is not None]
    e=[a['ref']-a['y'] for a in observed]
    for k,v in dict(n=len(e), excluded=len(rows)-len(e), bias=fmean(e), mae=fmean(map(abs,e)),
                    rmse=math.hypot(*e)/math.sqrt(len(e)), max=max(map(abs,e))).items():
        compare(k,d['outputs'][k],v)

def charge(d):
    p=d['inputs']
    seconds=p['days']*24*60*60
    electrons=seconds*(p['current']/1000)/96485.33212
    loss=electrons/p['z']*p['M']
    area=p['area']*p['exposed']*.01
    compare('mass/g',d['outputs']['mass'],loss)
    compare('penetration/mm',d['outputs']['depth'],loss/p['rho']/area*10)

def drive(d,parts):
    for report in d['outputs']:
        bar=parts[report['shaft']]
        print('shaft',bar['id'],'r',report['log'][-1]['revision'])
        sections=bar['actual']['sections']
        volumes=[(s['x1']-s['x0'])*math.pi*(s['d0']/2)**2 for s in sections]
        compare('mass/g',bar['mass'],sum(volumes)*bar['material']['density']/1000)
        compare('ledger/g',bar['stockMass'],bar['chips']+bar['mass'])
        if 'fem' in report:
            f=report['fem']
            F=d['inputs']['load']
            compliance=sum((s['x1']-s['x0'])**2/v/206000 for s,v in zip(sections,volumes))
            compare('extension/mm',f['end'],F*compliance)
            compare('reaction/N',f['left'],-F)
            compare('strain energy/Nmm',f['energy'],.5*F*F*compliance)
        if 'line' in report:
            sleeve=parts[report['bush']]
            D=sleeve['actual']['sections'][0]['b0']
            shaft=sections[0]['d0']
            a=report['line']
            compare('clearance/mm',report['assembly']['cold'],D-shaft)
            change=D*sleeve['material']['alpha']*(a['sleeveTemp']-20)
            change-=shaft*bar['material']['alpha']*(d['inputs']['temp']-20)
            compare('hot/mm',a['hot'],D-shaft+change)
            compare('power/kW',a['power'],math.tau*d['inputs']['rpm']*a['torque']/60000)
            tail=math.pi*(shaft/2)**2*560*bar['material']['density']/1e6
            compare('supports/N',sum(a['reactions']),420+9.80665*(bar['mass']/1000+tail+12))
        if 'film' in report:
            out=report['film']
            a=out['input']
            # Solve the analytic short-journal force relation in e^2.
            R=a['diameter']*.0005
            c=a['clearance']*.0005
            mu=.045*math.exp(-.025*(a['temp']-40))
            K=mu*(a['rpm']*math.tau/60)*R*(a['ratio']*2*R)**3/(2*c*c)
            lo,hi=0,.95**2
            for _ in range(65):
                x=(lo+hi)/2
                delta=4*a['load']**2*(1-x)**4-K*K*x*(16*x+math.pi**2*(1-x))
                if delta>0:
                    lo=x
                else:
                    hi=x
            compare('hMin/um',out['hMin'],1e6*c*(1-math.sqrt(x)))

records=json.loads(Path('records.json').read_text(encoding='utf-8'))
with ZipFile('workshop.zip') as z:
    if z.getinfo('project.json').file_size>32*1024**2:
        raise ValueError('Project too large')
    project=json.loads(z.read('project.json'))
parts={a['id']:a for a in project['parts']}
for record in records:
    d=record['data']
    print(record['station'],record['at'])
    if d.get('method')=='voyage':
        drive(d,parts)
    elif d.get('method')=='pairs':
        matched(d)
    elif d.get('method')=='anode':
        charge(d)
    else:
        print('Snapshot only. See module validation in the source archive.')
print('Records read',len(records))
`;
export const notebook={nbformat:4,nbformat_minor:5,metadata:{kernelspec:{name:'python3',display_name:'Python 3',language:'python'}},
  cells:[{cell_type:'markdown',id:'scope',metadata:{},source:['# Thalassa · independent checks\n','Keep records.json and workshop.zip in the notebook directory. Review code before running. Other modules have dedicated validators in Source.']},
    {cell_type:'code',id:'replay',execution_count:null,metadata:{},outputs:[],source:[reference]}]};
