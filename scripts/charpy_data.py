"""Keep both orientations of one unirradiated heat in the Materials Cloud compilation."""
from hashlib import sha256
import json
from pathlib import Path
from sys import argv
from openpyxl import load_workbook

url = 'https://archive.materialscloud.org/records/eny5v-www93/files/Charpy_Impact_Test_Dataset.xlsx?download=1'
digest = '37bc6526218e2260b9d11f15d09e8ebf5d01e863242aed520d28bdb4c5cb89db'
source = Path(argv[1])
if sha256(source.read_bytes()).hexdigest() != digest:
    raise ValueError('Check workbook version')
workbook = load_workbook(source, read_only=True, data_only=True)
rows = [['Temperature (°C)', 'Energy (J)', 'Orientation', 'Source row', 'USE (J)', 'DBTT (°C)', 'Curve ID']]
for i, r in enumerate(workbook['Charpy Data'].values, 1):
    if r[0] != 1 or r[54] not in (1, 2):
        continue
    assert r[1]=='SA533B-1' and r[36]=='No' and r[40:47]==(55,10,10,2,45,.25,'V')
    assert (r[49],r[54]) in [('L',1),('T',2)]
    rows.append([r[48],r[51],r[49],i,*r[52:55]])
print(len(rows)-1,'points from rows', rows[1][3],rows[-1][3])
out = Path(argv[2]) if len(argv)>2 else Path(__file__).resolve().parents[1]/'dist'/'charpy-data.json'
out.write_bytes((json.dumps(dict(doi='10.24435/materialscloud:gh-za', sha256=digest, source=url, rows=rows,
    license='CC BY 4.0 · https://creativecommons.org/licenses/by/4.0/',
    credit='Lee et al. (2024), Charpy Data, ref. 1 (Server et al., 1981, DOI 10.2172/6609271). Curves 1 and 2, selected columns with source row numbers.'),ensure_ascii=False,indent=2)+'\n').encode())
