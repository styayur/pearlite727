// Independent standard-library calculations for exported projects. Always
// reconstruct from axial stations rather than reading displayed quantities.
export const referencePython=String.raw`from pathlib import Path
import json, math
p = json.loads(Path('project.json').read_text(encoding='utf-8'))

def disk(d):
    return math.pi * d**2 / 4

def volume(s):
    # Simpson integration is exact for quadratic cross-sectional area.
    outer, inner = (s['d0'], s['d1']), (s['b0'], s['b1'])
    def A(t):
        def at(v):
            return v[0]*(1-t)+v[1]*t
        return disk(at(outer))-disk(at(inner))
    return (s['x1']-s['x0'])*(A(0)+4*A(.5)+A(1))/6

for item in p['parts']:
    g = item['actual']
    assert math.isclose(item['stockMass'], item['mass'] + item['chips'], rel_tol=1e-7)
    print(item['id'], item['name'], 'g', item['mass'], 'chips g', item['chips'])
    if set(g) - {'length', 'sections'}:
        print('Additional features: axial integral skipped, see geometry validation')
        continue
    V = sum(map(volume, g['sections']))
    m = V*item['material']['density']*(1-item['structure'].get('porosity', 0))/1000
    print('mm^3', V, 'g', m, 'difference g', m-item['mass'])
    assert math.isclose(m, item['mass'], rel_tol=1e-7)
    for cut in item['history']:
        if cut['action'] != 'process':
            continue
        op = cut['op']
        if op['type'] in ('turn','finish','step','profile','bore'):
            print(op['type'], 'ideal Ra micrometres', 1000*op.get('feed',.08 if op['type']=='finish' else .2)**2/(32*op.get('radius',.8)))
`;
export const notebook={nbformat:4,nbformat_minor:5,metadata:{kernelspec:{display_name:'Python 3',language:'python',name:'python3'}},cells:[
  {id:'scope',cell_type:'markdown',metadata:{},source:['# Technē · Stock, chips and mass\nExtract this archive to its own folder. Check all code before execution. Analytical profiles only.']},
  {id:'balance',cell_type:'code',metadata:{},execution_count:null,outputs:[],source:[referencePython]}
]};
