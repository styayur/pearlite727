"""Build the portable static site used by both Pages and Release."""
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

root = Path(__file__).resolve().parents[1]
version = json.loads((root / 'package.json').read_text(encoding='utf8'))['version']
out = root / 'release' / f'v{version}'
out.mkdir(parents=True, exist_ok=True)
name = f'pearlite727-v{version}-web.zip'

# Git substitutes the object name when creating a source archive, so that
# rebuilding its contents does not depend on a surrounding repository.
revision = (root / '.git_archival.txt').read_text(encoding='ascii').strip()
modified = False
if not re.fullmatch(r'[a-f0-9]{40}', revision):
    revision = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=root, text=True).strip()
    modified = bool(subprocess.check_output(
        ['git', 'status', '--porcelain', '--', 'dist', 'docs/DATA-POLICY.md',
         'scripts/build.py', 'package.json', 'LICENSE', 'LICENSES', 'LICENSING.md', 'licensing.json'], cwd=root))
if not re.fullmatch(r'[a-f0-9]{40}', revision):
    raise ValueError('A git checkout or a release source archive is required')

versions = json.loads(subprocess.check_output([
    'node', '--input-type=module', '-e',
    "import {materialVersion} from './dist/material-recipes.js';"
    "import {CONST} from './dist/science.js';"
    "import {modelVersion} from './dist/workshop.js';"
    "console.log(JSON.stringify({materialVersion, modelVersion, phaseDataset:CONST.DATASET}));",
], cwd=root, text=True))
metadata = {'version': version, 'commit': revision, 'modified': modified, **versions}
instructions = f"""珠熹727 v{version} · 运行说明

在线试玩 https://styayur.github.io/pearlite727/
本地运行请解压网页 ZIP，在包含 index.html 的目录执行
python -m http.server 8000 --bind 127.0.0.1
浏览器打开 http://127.0.0.1:8000/ 。支持子路径和 #guide/ 章节链接。
左上角选择探索、实验模式或沙盒。材料与计量实验可在手册目录“学习路径”进入。
按 B 打开创造物品栏。指向物品按 E 操作，i 进入手册，Esc 返回或取消挥动。触屏长按物品或空处。
点击物品拿起，空格或点空处放手。E 的移位与收纳、B 的个人收藏可回收原件和部件。本次现场可撤销最近回收。
version.json 记录本包的提交与模型版本。
"""
site = root / 'dist'
files = {p.relative_to(site).as_posix(): p.read_bytes()
         for p in sorted(site.rglob('*')) if p.is_file()}
for item in ('LICENSE', 'LICENSES/MIT.txt', 'LICENSING.md', 'licensing.json'):
    files[item] = (root / item).read_bytes()
url = 'https://github.com/styayur/pearlite727/archive/' + revision + '.zip'
instructions += 'Source / 对应源码 ' + url + '\n'
files['guide.js'] = files['guide.js'].replace(b'https://github.com/styayur/pearlite727/tree/main', url.encode())
files['RUN.txt'] = instructions.encode('utf8')
files['DATA-POLICY.md'] = (root / 'docs/DATA-POLICY.md').read_bytes()
files['version.json'] = (json.dumps(metadata, indent=2) + '\n').encode('utf8')
with ZipFile(out / name, 'w') as archive:
    for path, data in sorted(files.items()):
        entry = ZipInfo(path, (2026, 1, 1, 0, 0, 0))
        entry.create_system = 3
        entry.external_attr = 0o100644 << 16
        if Path(path).suffix in {'.js', '.mjs', '.css', '.html', '.svg', '.txt', '.md', '.json'} or path.endswith('LICENSE'):
            data = data.replace(b'\r\n', b'\n')
        archive.writestr(entry, data, compress_type=ZIP_DEFLATED, compresslevel=9)
(out / 'RUN.txt').write_bytes(files['RUN.txt'])
lines = [sha256((out / p).read_bytes()).hexdigest() + '  ' + p for p in [name, 'RUN.txt']]
(out / 'SHA256SUMS').write_bytes(('\n'.join(lines) + '\n').encode('ascii'))
print(f'{name} · {len(files)} files · {revision}')
