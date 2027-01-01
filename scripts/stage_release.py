"""Stage four verified files on the selected draft. Cannot publish, delete or replace."""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess


def require(ok, message):
    if not ok:
        raise ValueError(message)


def check_draft(data, tag, sha, checks):
    require(data['draft'] is True and data['prerelease'] is False and data['tag_name'] == tag
            and data['target_commitish'] == sha, 'Wrong draft, target or tag')
    present = {}
    for asset in data['assets']:
        key = asset['name']
        require(key in checks and key not in present and asset['state'] == 'uploaded'
                and asset['digest'] == 'sha256:' + checks[key], 'Unexpected asset or changed digest')
        present[key] = asset['digest']
    return sorted(set(checks) - present.keys())


def upload():
    repo, sha, draft, expected = [os.environ[k] for k in
                                 ('GITHUB_REPOSITORY', 'GITHUB_SHA', 'DRAFT_ID', 'EXPECTED_SUM')]
    require(re.fullmatch(r'[0-9]+', draft) and re.fullmatch(r'[a-f0-9]{40}', sha), 'Invalid input')
    tag = 'v'+json.loads(Path('package.json').read_text())['version']
    require(re.fullmatch(r'v[0-9]+\.[0-9]+\.[0-9]+', tag), 'Stable tag required')
    require(subprocess.check_output(['git', 'rev-parse', 'HEAD'], text=True).strip() == sha, 'Checkout changed')
    directory = Path('release') / tag
    files = [f'pearlite727-{tag}-{k}.zip' for k in ['source', 'web']]+['RUN.txt', 'SHA256SUMS']
    checks = {name: hashlib.sha256((directory / name).read_bytes()).hexdigest() for name in files}
    require(checks['SHA256SUMS'] == expected, 'Local and runner manifests differ')
    subprocess.run(['sha256sum', '--check', '--strict', 'SHA256SUMS'], cwd=directory, check=True)

    def get(path):
        return json.loads(subprocess.check_output(['gh', 'api', f'repos/{repo}/'+path]))

    def missing():
        for ref in ['heads/main', 'tags/'+tag]:
            obj = get('git/ref/'+ref)['object']
            require(obj['type'] == 'commit' and obj['sha'] == sha, 'Main or tag changed')
        return check_draft(get('releases/'+draft), tag, sha, checks)

    for name in missing():
        if name not in missing():
            continue
        # Pin the numeric draft ID. No --clobber, even on retries.
        url = f'https://uploads.github.com/repos/{repo}/releases/{draft}/assets?name={name}'
        response = subprocess.check_output(['gh', 'api', url, '--method', 'POST',
                                            '-H', 'Content-Type: application/octet-stream',
                                            '--input', str(directory / name)])
        require(json.loads(response)['digest'] == 'sha256:'+checks[name], 'Upload digest mismatch')
    require(not missing(), 'Incomplete draft')
    print(json.dumps(checks, sort_keys=True))


if __name__ == '__main__':
    upload()
