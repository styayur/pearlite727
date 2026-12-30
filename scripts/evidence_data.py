"""Regenerate selected CC BY 4.0 laboratory data. Use Python + openpyxl.
Pass a directory with the original Zenodo spreadsheets or --fetch to obtain them.
No workbook code, images or private paths are exported.
"""
import argparse
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile
from urllib.parse import quote
from urllib.request import urlopen
import openpyxl

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('directory', type=Path)
parser.add_argument('--fetch', action='store_true')
parser.add_argument('--out', type=Path, default=root / 'dist' / 'evidence-data.json')
args = parser.parse_args()
args.directory.mkdir(parents=True, exist_ok=True)
manifest = {}


def public_file(record, name):
    path = args.directory / name
    meta = args.directory / (str(record)+'.json')
    if args.fetch:
        if not meta.exists():
            with urlopen(f'https://zenodo.org/api/records/{record}', timeout=60) as req:
                meta.write_bytes(req.read())
        if not path.exists():
            with urlopen(f'https://zenodo.org/records/{record}/files/'+quote(name)+'?download=1', timeout=90) as req:
                path.write_bytes(req.read())
    info = json.loads(meta.read_bytes())
    if info['metadata']['license']['id'] != 'cc-by-4.0':
        raise ValueError('Check redistribution terms')
    item, = [f for f in info['files'] if f['key']==name]
    raw = path.read_bytes()
    if len(raw)!=item['size'] or 'md5:'+hashlib.md5(raw,usedforsecurity=False).hexdigest()!=item['checksum']:
        raise ValueError('Source differs '+name)
    manifest[name]=dict(record=record, sha256=hashlib.sha256(raw).hexdigest(), license='CC BY 4.0')
    return path


def book(record,name):
    return openpyxl.load_workbook(public_file(record,name),read_only=True,data_only=True)


cooling = {}
with ZipFile(public_file(3628209, 'Grade3_900_DIL_output_asc_files.zip')) as z:
    for rate, name in [(1,'Steel_900_5mins_1cool.asc'),(10,'Steel_900_5mins_10cool_new.asc'),
                       (50,'Steel_900_5mins_50cool.asc')]:
        lines=z.read(name).decode('latin1').splitlines()
        assert 'Change in Length' in lines[3]
        values=[list(map(float,row.split()[1:])) for row in lines[5:] if row.strip()]
        end=max(i for i,v in enumerate(values) if v[1]>875)
        # Keep first downward crossing of each temperature after the hold.
        # Retain observed time, temperature and change in length, no interpolation.
        target=850
        samples=[]
        for t,temp,length in values[end:]:
            if temp<=target:
                samples.append([t,temp,length])
                target-=10
            if target<100:
                break
        assert len(samples)==76
        cooling[rate]=dict(file=name,rows=len(values),samples=samples)


tensile = book(19813205, 'Tensile tests.xlsx')
hard = book(19813205, 'Hardness.xlsx')
raw_fatigue = list(book(15862656, 'Data_corrosion_S460.xlsx')['S460'].values)
fatigue = []
for condition, start in [('Pure', 1),('6 days',17)]:
    assert raw_fatigue[0][start] == condition
    keys = raw_fatigue[2][start:start+4]
    for row in raw_fatigue[4:]:
        specimen=row[start]
        if specimen is None:
            continue
        r=dict(zip(keys,row[start:start+4]))
        if not all(r.values()) or r['N']>=10000000:
            continue
        role = 'shift' if condition!='Pure' else 'hold' if r['σmax'] in (500,520,540,560) else 'fit'
        fatigue.append([condition+'-'+str(specimen),r['σmax'],r['σa'],r['N'],role])

steel = []
for sheet,summary in zip(tensile.worksheets[1:], (3,4,5,11,12,13),strict=True):
    rows=list(sheet.values)[1:]
    peak=max(row[2] for row in rows)
    reported=tensile['vysledky']['G'+str(summary)].value
    if abs(reported-peak)>.005:
        raise ValueError('Check specimen pairing')
    steel.append([sheet.title,reported,peak,len(rows)])
indents = {}
for sheet in hard:
    rows=[r for r in list(sheet.values)[1:] if r[7] and r[10]]
    assert all(r[2]=='HV 1' for r in rows)
    indents[sheet.title]=[[float(str(r[7]).replace(',','.')),r[10]] for r in rows]

# Souder & Hidnert, US Bureau of Standards Scientific Paper 433, Table 3,
# Part 2 (p.616). Heating averages, first six intervals only. Number is the
# NBS specimen label. Independent of the cooling data in Part 4.
expansion = [
    ['S546',12.4,12.8,14.4,15.1,15.9,15.9],
    ['S547',11.3,12.2,14.2,16.3,17.7,15.4],
    ['S548',11.1,12.2,14.3,15.8,15.7,16.0],
    ['S549',11.2,12.4,14.3,15.4,16.4,16.5],
    ['S550',11.1,12.5,14.6,15.4,16.1,16.8],
    ['S551',11.0,12.3,14.8,15.6,15.9,16.5],
    ['S552',11.8,12.6,14.4,15.1,16.0,16.6],
    ['S553',10.8,11.7,13.5,14.0,14.5,14.4],
    ['S554',11.6,11.9,14.0,16.2,15.7,16.5],
    ['S555',11.2,12.6,13.8,15.6,15.6,16.0],
    ['S556',11.1,12.0,14.2,15.5,15.9,16.6],
    ['S557',11.3,11.8,13.9,15.3,15.7,16.6],
    ['S484',3.7,8.4,14.1,16.6,18.4,18.8]
]
manifest['NBS-SP-433']=dict(page=616,table='3, Part 2',license='US federal work, 1922')
data = dict(version='episteme-data-1', manifest=manifest, fatigue=fatigue,
            tensile=steel, hardness=indents, expansion=expansion, intervals=[25,100,200,300,400,500,600],cooling=cooling)
args.out.write_bytes((json.dumps(data,ensure_ascii=False,indent=2)+'\n').encode())
print(len(steel), sum(map(len,indents.values())),len(expansion),len(fatigue))
