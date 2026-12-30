"""Independent measurement replay. Python 3.11+, standard library only.

python scripts/metal_reference.py PACKAGE.zip [--out comparison.json]
python scripts/metal_reference.py metallography.json  # include marks when exporting
"""
import argparse
import hashlib
import json
import math
from pathlib import Path
from zipfile import ZipFile, is_zipfile

LIMIT = 64 * 1024**2


def distance(pair):
    (x, y), (u, v) = pair
    return math.sqrt((x-u)**2 + (y-v)**2)


def scale_of(bar):
    if not bar:
        return None
    length = bar['length'] * {'µm': 1, 'mm': 1000, 'nm': 0.001}[bar['unit']]
    pixels = distance(bar['points'])
    if length <= 0 or pixels < 1:
        raise ValueError('invalid calibration')
    return length / pixels


def read_mark(mark, scale=None):
    pts, tool = mark['points'], mark['tool']
    k = 1 if scale is None else scale
    unit = 'px' if scale is None else 'µm'
    values = {'unit': unit}
    if tool in ('area', 'grain', 'inclusion', 'pore'):
        # Green's theorem, sum the edge contributions to the integral of x dy
        edges = zip(pts, pts[1:] + pts[:1])
        value = abs(math.fsum((q[1]-p[1]) * (p[0]+q[0]) / 2 for p, q in edges)) * k**2
        values.update(unit=unit+'²', diameter=math.sqrt(4*value/math.pi), diameterUnit=unit)
    elif tool == 'angle':
        a, b = distance(pts[:2]), distance(pts[1:])
        c = distance([pts[0], pts[2]])
        cosine = (a*a+b*b-c*c) / (2*a*b)
        value = math.degrees(math.acos(min(1, max(-1, cosine))))
        values['unit'] = '°'
    elif tool in ('intercept', 'lamella', 'line', 'boundary', 'polyline'):
        value = math.fsum(distance(pair) for pair in zip(pts, pts[1:])) * k
        if tool in ('intercept', 'lamella'):
            count = mark['count']
            values.update(length=value, count=count)
            value = value/count if count else None
    else:
        raise ValueError('unknown mark type')
    return {**values, 'value': value, 'id': mark['id'], 'tool': tool}


def load(path):
    path = Path(path)
    if path.stat().st_size > 96 * 1024**2:
        raise ValueError('size limit')
    if is_zipfile(path):
        with ZipFile(path) as archive:
            name = 'processed/metal.json'
            if len(archive.namelist()) > 64 or archive.getinfo(name).file_size > LIMIT:
                raise ValueError('package size')
            if archive.getinfo('SHA256SUMS').file_size > 8192:
                raise ValueError('manifest limit')
            data = archive.read(name)
            if hashlib.sha256(data).hexdigest() + '  ' + name not in archive.read('SHA256SUMS').decode().splitlines():
                raise ValueError('digest mismatch')
            return json.loads(data)
    return json.loads(path.read_bytes())


def replay(project):
    if project.get('model') != 'metallography-1' or not project.get('fields'):
        raise ValueError('export with annotations selected')
    rows = []
    for idx, field in enumerate(project['fields']):
        reference = project['summary'][idx] if 'history' in field else field
        steps = field['history'][:field['cursor']] if 'history' in field else field.get('steps')
        if steps is None:
            raise ValueError('export with marks selected')
        if len(steps) > 500:
            raise ValueError('operation limit')
        current, scale = {}, None
        for step in steps:
            if step['tool'] == 'scale':
                scale = scale_of(step['bar'])
            elif step['tool'] == 'delete':
                current.pop(step['id'])
            elif step['tool'] in ('line', 'polyline', 'angle', 'area', 'grain', 'boundary',
                                  'inclusion', 'pore', 'intercept', 'lamella'):
                current[step['id']] = step
        actual = [read_mark(m, scale) for m in current.values()]
        expected = reference.get('measurements', reference.get('results'))
        errors = {}
        for a, b in zip([{'scale': scale}] + actual, [{'scale': reference['scaleUmPerPixel']}] + expected, strict=True):
            if a.keys() != b.keys():
                raise ValueError('missing output')
            for key, v in a.items():
                if isinstance(v, (float, int)):
                    diff = abs(v-b[key])
                    if not math.isclose(v, b[key], rel_tol=1e-9, abs_tol=5e-6):
                        raise ValueError(f'field {idx}, {key} mismatch: {v} vs {b[key]}')
                    errors[key] = max(diff, errors.get(key, 0))
                elif v != b[key]:
                    raise ValueError(f'field {idx}, unit or type mismatch')
        rows.append({'field': idx, 'sha256': field['sha256'], 'scaleUmPerPixel': scale,
                     'measurements': actual, 'maxAbsoluteDifferences': errors})
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('input', type=Path)
    parser.add_argument('--out', type=Path)
    args = parser.parse_args()
    data = json.dumps(replay(load(args.input)), ensure_ascii=False, indent=2, allow_nan=False)
    if args.out:
        args.out.write_text(data+'\n', encoding='utf-8')
    else:
        print(data)


if __name__ == '__main__':
    main()
