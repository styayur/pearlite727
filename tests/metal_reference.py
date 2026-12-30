"""Validation against public observations and geometric targets.

python tests/metal_reference.py OUTPUT [--source PRIVATE_CACHE]
Only aggregate test statistics are written. Requires Pillow.
"""
import argparse
import hashlib
import json
import math
import random
import subprocess
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile
from PIL import Image

root = Path(__file__).resolve().parents[1]


def run(data, *params):
    cmd = ['node', str(root / 'tests' / 'metal_vectors.mjs'), *map(str, params)]
    return json.loads(subprocess.check_output(cmd, input=data))


def hash_bytes(blob):
    return hashlib.sha256(blob).hexdigest()


def geometric():
    runs = []
    for k in (1, 2, 4):
        w, h = k * 120, k * 80
        for sigma, quality in ((0, None), (0, 55), (18, None), (28, 45)):
            gen = random.Random(727)
            # Analytic target masks, created directly at each resolution.
            values = bytes(max(0, min(255, round(gen.gauss(195 if
                10*k <= x < 90*k and 20*k <= y < 60*k else 55, sigma))))
                for y in range(h) for x in range(w))
            target = Image.frombytes('L', (w, h), values)
            if quality:
                jpeg = BytesIO()
                target.save(jpeg, format='JPEG', quality=quality)
                target = Image.open(BytesIO(jpeg.getvalue()))
            measured = run(target.convert('RGBA').tobytes(), 'threshold', w, h, 125)
            manual = 80 * 40 * k**2
            error = measured['px'] - manual
            assert abs(error) <= manual * .025
            if not quality and not sigma:
                assert error == 0
            runs.append({'width': w, 'height': h, 'noiseSd': sigma, 'jpegQuality': quality,
                         'idealPx': manual, 'measuredPx': measured['px'], 'errorPx': error,
                         'relativeError': error/manual})
    return runs


def scale_bars(cache):
    rows = []
    for i, length, pixels, expected in [
        (130, 1, 129, '42f0c67b111f9056eae560ea592a8b68f7a94c1dcd7735a1313b1eaa7215619f'),
        (251, 200, 103, '60dad1538e6c567f1f095ab5bbe3acd45d922ed04fd05d186d9af34eedfc7164')
    ]:
        name = f'micrograph{i}.tif'
        raw = (cache/name).read_bytes()
        assert hash_bytes(raw) == expected
        observed = run(raw, 'scale', 492, length)
        assert observed['rgbaSha256'] == hash_bytes(Image.open(BytesIO(raw)).convert('RGBA').tobytes())
        assert observed['pixels'] == pixels
        assert math.isclose(observed['scaleUmPerPixel'], length/pixels)
        rows.append({'id': i, 'sourceSha256': expected, 'nominalUm': length,
                     'metadataLengthPx': pixels, 'detected': observed})
    return rows


def metaldam(cache):
    # Aggregate a cross-tabulation. A threshold class is never equated to a phase.
    src = cache/'MetalDAM_labeled.zip'
    digest = hash_bytes(src.read_bytes())
    assert digest == 'ceb65afa2495edb2000e5b858beeaf6178c4a368d0c02ec56715402482b3197e'
    counts = [[0, 0] for _ in range(5)]
    with ZipFile(src) as z:
        names = sorted(s for s in z.namelist() if s.startswith('MetalDAM/images/') and s.endswith('.jpg'))
        assert len(names) == 42
        for name in names:
            photo = Image.open(BytesIO(z.read(name))).convert('RGBA')
            label = Image.open(BytesIO(z.read(name.replace('images/', 'labels/').replace('.jpg', '.png'))))
            # Published masks omit the SEM footer. Match the top rows exactly.
            if label.mode == 'RGB':
                channels = [ch.tobytes() for ch in label.split()]
                assert channels[0] == channels[1] == channels[2]
                label_bytes = channels[0]
            else:
                assert label.mode == 'L'
                label_bytes = label.tobytes()
            assert photo.width == label.width and photo.height - label.height in (65, 66)
            assert max(label_bytes) <= 4
            row = run(photo.tobytes()[:4*len(label_bytes)] + label_bytes, 'threshold', *label.size)
            assert row['px'] == sum(b for a, b in row['totals'])
            for j, (a, b) in enumerate(row['totals']):
                counts[j][0] += a
                counts[j][1] += b
    return {'credit': 'ArcelorMittal Global R&D / DaSCI, MetalDAM 1.0, CC BY-NC-ND 4.0',
            'doi': '10.1016/j.inffus.2021.09.018', 'sourceSha256': digest, 'n': len(names),
            'test': 'Per-image Otsu dark and bright counts grouped by original human class. No phase assignment.',
            'classCountsDarkBright': counts, 'fractionBrightByClass': [b/(a+b) for a, b in counts]}


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('output', type=Path)
    cli.add_argument('--source', type=Path)
    args = cli.parse_args()
    results = {'geometry': geometric()}
    if args.source:
        results.update(uhcs=scale_bars(args.source), metaldam=metaldam(args.source))
    args.output.write_text(json.dumps(results, indent=2)+'\n', encoding='utf8')
