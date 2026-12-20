"""Verify release checksums, rebuild in isolation, optionally compare every Pages file."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import time
from zipfile import ZipFile


def fetch(url, expected):
    for attempt in range(5):
        result = subprocess.run(['curl', '-fsSL', '--compressed', '--max-time', '40', url],
                                stdout=subprocess.PIPE)
        if result.returncode == 0 and result.stdout == expected:
            return url, sha256(expected).hexdigest()
        time.sleep(2 ** attempt)
    raise ValueError(f'Production mismatch {url}')


def verify(directory, commit, live):
    if not re.fullmatch('[0-9a-f]{40}', commit):
        raise ValueError('Full commit ID required')
    sums = (directory / 'SHA256SUMS').read_text().splitlines()
    assets = {}
    for line in sums:
        digest, name = line.split()
        if not re.fullmatch(r'pearlite727-v\d+\.\d+\.\d+(-rc\.\d+)?-(web|source)\.zip|RUN\.txt', name):
            raise ValueError(name)
        if sha256((directory / name).read_bytes()).hexdigest() != digest:
            raise ValueError('Checksum mismatch '+name)
        assets[name] = digest
        print('verified', digest, name, flush=True)
    source, = [f for f in assets if f.endswith('-source.zip')]
    name = source.replace('-source.zip', '-web.zip')
    if set(assets) != {source, name, 'RUN.txt'}:
        raise ValueError('Incomplete asset manifest')
    with ZipFile(directory / name) as archive:
        metadata = json.loads(archive.read('version.json'))
        if metadata['commit'] != commit or metadata['modified']:
            raise ValueError(metadata)
        if live:
            site = 'https://styayur.github.io/pearlite727/'
            with ThreadPoolExecutor(6) as pool:
                jobs = [pool.submit(fetch, site + f + '?rev=' + commit, archive.read(f))
                        for f in archive.namelist()]
                jobs.append(pool.submit(fetch, site, archive.read('index.html')))
                jobs.append(pool.submit(fetch, site+'version.json', archive.read('version.json')))
                for job in jobs:
                    print(*job.result(), flush=True)
            return
    # Only run the source package after checking it against the local release commit.
    tracked = subprocess.check_output(['git', 'archive', '--format=zip', commit])
    if sha256(tracked).hexdigest() != assets[source]:
        raise ValueError('Source archive differs from the selected Git commit')
    with tempfile.TemporaryDirectory() as tmp:
        with ZipFile(directory / source) as archive:
            archive.extractall(tmp)
        subprocess.run([sys.executable, 'scripts/build.py'], cwd=tmp, check=True)
        output = Path(tmp) / 'release' / ('v'+metadata['version'])
        for file in [name, 'RUN.txt']:
            if sha256((output / file).read_bytes()).hexdigest() != assets[file]:
                raise ValueError('Independent build differs '+file)
        print('reproducible', metadata, flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('directory', type=Path)
    parser.add_argument('commit')
    parser.add_argument('--live', action='store_true')
    args = parser.parse_args()
    verify(args.directory, args.commit, args.live)
