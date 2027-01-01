"""Prepare and independently reproduce the four public assets from a clean checkout."""
from hashlib import sha256
import json
import os
from pathlib import Path
import subprocess
import sys

from verify_release import verify


def package():
    root = Path(__file__).resolve().parents[1]
    version = json.loads((root / 'package.json').read_text(encoding='utf8'))['version']
    revision = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=root, text=True).strip()
    if subprocess.check_output(['git', 'status', '--porcelain'], cwd=root):
        raise ValueError('Packaging requires a clean checkout')
    subprocess.run([sys.executable, 'scripts/build.py'], cwd=root, check=True)
    target = root / 'release' / f'v{version}'
    source = target / f'pearlite727-v{version}-source.zip'
    source.write_bytes(subprocess.check_output(['git', 'archive', '--format=zip', revision], cwd=root, env={**os.environ, 'TZ': 'UTC'}))
    assets = [target / f'pearlite727-v{version}-web.zip', target / 'RUN.txt', source]
    checks = ''.join(f'{sha256(p.read_bytes()).hexdigest()}  {p.name}\n' for p in assets)
    (target / 'SHA256SUMS').write_bytes(checks.encode('ascii'))
    verify(target, revision, False, version)


if __name__ == '__main__':
    package()
