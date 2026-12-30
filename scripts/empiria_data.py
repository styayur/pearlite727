"""Extract one preselected, complete machine trace from NIST AM Bench 2022."""
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
from sys import argv
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
DIGEST = '9c4c9452b927fe83338b96caeb284ec77b10f39386b0047aeaa8b4b0cdd31907'
SOURCE = 'https://data.nist.gov/od/ds/mds2-2588/ANSWERS%20Macroscale_CHAL-AMB2022-04-MaTTO.zip'
MEMBER = 'raw data/0-X.01-1/specimen.dat'


def extract(data):
    if sha256(data).hexdigest() != DIGEST:
        raise ValueError('Check source SHA-256 and version')
    with ZipFile(BytesIO(data)) as outer:
        body = outer.read('ANSWERS Macroscale_CHAL-AMB2022-04-MaTTO/raw tensile data ENGINEERING.zip')
    with ZipFile(BytesIO(body)) as archive:
        raw = archive.read(MEMBER)
    lines = raw.decode('ascii').splitlines()
    assert lines[5:9] == ['Specimen ID\t0-X.01-1', 'Material\tPBF-L Inconel 625',
                          'Specimen Width\t2.55\tmm', 'Specimen Thickness\t1.53\tmm']
    assert lines[13:15] == ['Time\tAxial Displacement\tAxial Extensometer\tAxial Force', 'Sec\tmm\tmm\tN']
    rows = [['Extension (mm)', 'Force (N)', 'Time (s)', 'Crosshead (mm)']]
    for line in lines[15:]:
        time, crosshead, extension, force = line.split('\t')
        rows.append([extension, force, time, crosshead])
    print(len(rows)-1, 'observations, peak engineering MPa', max(float(r[1]) for r in rows[1:])/(2.55*1.53))
    return dict(id='0-X.01-1', doi='10.18434/mds2-2588', version='1.1.1', source=SOURCE,
                credit='Benzing, Moser, Kafka, Weaver, Derimow & Hrabe (2022), NIST AM Bench. Columns reordered. See LICENSING.md.',
                terms='https://www.nist.gov/open/license#data', archiveSha256=DIGEST,
                member=MEMBER, sha256=sha256(raw).hexdigest(), width=2.55, thickness=1.53,
                gauge=3, rows=rows)


if __name__ == '__main__':
    data = extract(Path(argv[1]).read_bytes())
    out = Path(argv[2]) if len(argv)>2 else ROOT/'dist'/'nist-tension.json'
    out.write_bytes((json.dumps(data, separators=(',', ':'))+'\n').encode())
