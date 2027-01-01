"""Verify release checksums, rebuild in isolation, optionally compare every Pages file."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import time
from zipfile import ZipFile


# Rendered by the pinned Pages action. Bind both forms of the revision.
DISCLOSURE = '254f9c817556f31cfd03ea4f2f51ad059fb18d75168e024e96f40174c3a921b6'


def fetch(url, expected=None, commit=None):
    for attempt in range(5):
        result = subprocess.run(['curl', '-fsSL', '--compressed', '--max-time', '40', url],
                                stdout=subprocess.PIPE)
        if result.returncode == 0 and commit:
            revision = commit.encode()
            template = result.stdout.replace(revision, b'COMMIT').replace(revision[:12], b'SHORT')
            if sha256(template).hexdigest() == DISCLOSURE:
                return url, sha256(result.stdout).hexdigest()
        if result.returncode == 0 and result.stdout == expected:
            return url, sha256(expected).hexdigest()
        time.sleep(2 ** attempt)
    raise ValueError(f'Production mismatch {url}')


def pages_payload(archive, commit):
    """Require the exact Pages disclosure inserted by pfgav/actions/pages@7ee9c3e.

    Every other archive byte must still match. Also bind the generated receipt
    to this index, this repository and this release commit.
    """
    files = {path: archive.read(path) for path in archive.namelist()}
    index = files['index.html']
    if index.count(b'</body>') != 1:
        raise ValueError('Expected a single closing body tag')
    link = ('<a href="./source-info.html" aria-label="Source and licenses · 源码与许可" '
            'title="Source and licenses · 源码与许可" style="position:fixed;right:8px;'
            'bottom:calc(8px + env(safe-area-inset-bottom));z-index:30;display:grid;place-items:center;'
            'width:24px;height:24px;border-radius:50%;background:#253142dc;color:white;'
            'text-decoration:none;font:italic bold 16px Georgia,serif">i</a>').encode()
    files['index.html'] = index.replace(b'</body>', link + b'</body>')
    files['source-info.json'] = json.dumps(dict(
        repository='styayur/pearlite727', commit=commit,
        source=f'https://github.com/styayur/pearlite727/tree/{commit}',
        indexSha256=sha256(files['index.html']).hexdigest())).encode()
    return files


def verify(directory, commit, live, version):
    if not re.fullmatch('[0-9a-f]{40}', commit):
        raise ValueError('Full commit ID required')
    sums = (directory / 'SHA256SUMS').read_text().splitlines()
    assets = {}
    for line in sums:
        digest, name = line.split()
        if not re.fullmatch(r'pearlite727-v\d+\.\d+\.\d+(-rc\.\d+)?-(web|source)\.zip|RUN\.txt', name):
            raise ValueError(name)
        if name in assets or not re.fullmatch('[a-f0-9]{64}', digest):
            raise ValueError('Invalid or duplicate manifest entry '+name)
        if sha256((directory / name).read_bytes()).hexdigest() != digest:
            raise ValueError('Checksum mismatch '+name)
        assets[name] = digest
        print('verified', digest, name, flush=True)
    source, = [f for f in assets if f.endswith('-source.zip')]
    name = source.replace('-source.zip', '-web.zip')
    if name != f'pearlite727-v{version}-web.zip':
        raise ValueError('Unexpected version in archive name')
    if set(assets) != {source, name, 'RUN.txt'}:
        raise ValueError('Incomplete asset manifest')
    with ZipFile(directory / name) as archive:
        metadata = json.loads(archive.read('version.json'))
        if (metadata['commit'] != commit or metadata['modified'] is not False
                or metadata['version'] != version):
            raise ValueError(metadata)
        if live:
            site = 'https://styayur.github.io/pearlite727/'
            payload = pages_payload(archive, commit)
            with ThreadPoolExecutor(6) as pool:
                jobs = [pool.submit(fetch, site + f + '?rev=' + commit, data)
                        for f, data in payload.items()]
                jobs.append(pool.submit(fetch, site+'source-info.html?rev='+commit, commit=commit))
                jobs.append(pool.submit(fetch, site, payload['index.html']))
                jobs.append(pool.submit(fetch, site+'version.json', archive.read('version.json')))
                for job in jobs:
                    print(*job.result(), flush=True)
            print(f'Pages matched {len(payload)+1} distinct paths and two unversioned entry requests')
            return
    # Only run the source package after checking it against the local release commit.
    # ZIP timestamps in git archive are local to the packaging process.
    zone = 'Asia/Shanghai' if version == '0.17.0' else 'UTC'
    tracked = subprocess.check_output(['git', 'archive', '--format=zip', commit], env={**os.environ, 'TZ': zone})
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
    package = Path(__file__).resolve().parents[1] / 'package.json'
    parser.add_argument('--version', default=json.loads(package.read_text(encoding='utf8'))['version'])
    args = parser.parse_args()
    verify(args.directory, args.commit, args.live, args.version)
