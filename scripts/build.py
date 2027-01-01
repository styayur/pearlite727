"""Build the portable static site used by both Pages and Release."""
from base64 import b64encode
from hashlib import sha256
import json
from pathlib import Path
import posixpath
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
        ['git', 'status', '--porcelain', '--', 'dist',
         'docs', 'scripts/build.py', 'package.json', 'LICENSE', 'LICENSES', 'LICENSING.md', 'licensing.json'], cwd=root))
if not re.fullmatch(r'[a-f0-9]{40}', revision):
    raise ValueError('A git checkout or a release source archive is required')

versions = json.loads(subprocess.check_output([
    'node', '--input-type=module', '-e',
    "import {materialVersion} from './dist/material-recipes.js';"
    "import {CONST} from './dist/science.js';"
    "import {modelVersion} from './dist/workshop.js';"
    "console.log(JSON.stringify({materialVersion, modelVersion, phaseDataset:CONST.DATASET}));",
], cwd=root, text=True))
metadata = {'version': version, 'commit': revision, 'modified': modified, **versions,
            'evidenceDataset': json.loads((root / 'dist/evidence-data.json').read_bytes())['version']}
metadata.update(thalassaArchive='thalassa-zip/1', thalassaModel='thalassa-1',
                engineering='techne-project/1', engineeringArchive='techne-zip/2', engineeringIndex='engineering-index/1', specimenLink='engineering-link/1', engineeringModel='techne-1',
                projectSchema='pearlite-project/2', projectArchive='empiria-zip/2',
                researchModels=['empiria-sources-1', 'empiria-plan-1', 'personal-1',
                                'metallography-1', 'fields-1', 'marine-research-1'],
                registrySha256=sha256((root / 'dist/dataset-registry.json').read_bytes()).hexdigest())
instructions = f"""珠熹727 v{version} · 运行说明

在线试玩 https://styayur.github.io/pearlite727/
本地运行请解压网页 ZIP，在包含 index.html 的目录执行
python -m http.server 8000 --bind 127.0.0.1
浏览器打开 http://127.0.0.1:8000/ 。支持子路径和 #guide/ 章节链接。
左上角选择探索、实验模式或沙盒。材料与计量实验可在手册目录“学习路径”进入。
按 B 打开创造物品栏。指向物品按 E 操作，i 进入手册，Esc 返回或取消挥动。触屏长按物品或空处。
点击物品拿起，空格或点空处放手。E 的移位与收纳、B 的个人收藏可回收原件和部件。本次现场可撤销最近回收。
访问 #guide/atlas-1 阅读学术手册，资料区可下载 BibTeX 与 JSON。#guide/engineering 提供四个案例。
从 #guide/dossier 复制工件、记录方案并导出报告。复原现场请使用保存与载入中的现场 JSON。
Offline: serve this directory with the command above. Append ?lang=en#guide/engineering for English.
Use #guide/dossier for reports. To restore the bench, keep a separate scene JSON.
Use the i button for controls, licensing and model limits. The Source link on Pages opens the deployed revision.
从 #guide/curriculum 选学习路线。#guide/thermodynamics 生成教学相图，#guide/marine 进入轮机案例。
打开 research.html 选择真实数据、个人实验、数字金相、模型标定、数值实验或轮机研究。项目菜单导出 ZIP。
Open research.html for local data, microscopy, numerical experiments and project backups.
打开 thalassa.html 学习工程课程、导入工坊副本并复算轴系调查。
Open thalassa.html for engineering courses, labs and project replay.
打开 techne.html 从毛坯开始制造。工件库导入或导出工程 ZIP。模拟数据仅供教学。
Open techne.html for the manufacturing workshop. Use Library for local project archives.
See docs/COHESION.md for copying workpieces, resuming a specimen and comparing branches.
See docs/TECHNE.md for the manufacturing scope and limits.
See docs/CONSOLIDATION.md for specimens, docs/EMPIRIA.md for the experiments and docs/SAVE-MIGRATION.md for older scenes.
version.json 记录本包的提交与模型版本。
"""
site = root / 'dist'
files = {p.relative_to(site).as_posix(): p.read_bytes()
         for p in sorted(site.rglob('*')) if p.is_file()}
# Avoid repeat HTTP requests on each chapter hash change.
inline_icon = b'data:image/svg+xml;base64,' + b64encode(files['icon.svg'].replace(b'\r\n', b'\n'))
for page in ('research.html', 'techne.html', 'thalassa.html'):
    files[page] = files[page].replace(b'./icon.svg', inline_icon)
for page in ('index.html', 'guide.html', 'research.html', 'techne.html', 'thalassa.html'):
    if inline_icon not in files[page]:
        raise ValueError('Update inline copy of icon.svg in ' + page)
    expected = f'<meta name="application-version" content="v{version} · '
    if expected.encode() not in files[page]:
        raise ValueError('Update application-version in ' + page)
# Preserve modules as separate files, but bind their URL identities to this
# HTML release, including dynamic chapter imports and their bounded retry.
# A fresh entry point must not mix a previous Pages cache with new code.
# Module workers do not inherit the page's import map. A distinct worker
# module graph pins every import; the page keeps a single copy of each module.
workers = {
    'tech-geometry-worker.js': ('tech-geometry.js', 'tech-geometry-drawing.js', 'tech-geometry-mesh.js'),
    't-mech-worker.js': ('t-mech-linear.js', 't-mech-beam.js', 't-mech-fields.js', 't-mech-solve.js')
}
for worker, worker_deps in workers.items():
    for original in (worker, *worker_deps):
        body = files[original]
        for dep in worker_deps:
            body = body.replace(('./'+dep).encode(), ('./worker-'+dep+'?rev='+revision).encode())
        files[original if original == worker else 'worker-'+original] = body
imports = {}
for path in sorted(files):
    if path.endswith(('.js', '.mjs', '.json')):
        key = './' + path
        imports[key] = key + '?rev=' + revision
        if path.endswith(('.js', '.json')):
            imports[key + '?retry'] = imports[key] + '&retry'
    if path.endswith(('.html', '.js', '.css')):
        files[path] = re.sub(rb'((?:\./)?[\w/-]+\.css)(?=["\'])',
                             rb'\1?rev=' + revision.encode(), files[path])
# Some engines cache a failed dependency even when its parent is retried.
# Give the retry graph one alternate URL for lesson-local imports only.
# Shared runtime modules (notably language, guide and workshop) keep identity.
local = ('datasets', 'dataset-', 'research-', 'charpy-', 'empiria-', 'personal-', 'metal-', 'calibration', 'fields-', 'reliability-', 'tabular', 'nist-', 'marine', 'crystal', 'diffusion', 'grains', 'microstructure-', 'validation-',
         'evidence', 'episteme-research', 'thermodynamics', 'lab-plot', 'lab-ui',
         'textbook-', 'guide-atlas-', 'continuity-report', 'continuity-terms',
         'continuity-research', 'continuity-panels', 'continuity-section')
scopes = {}
for path in sorted(files):
    if not path.endswith('.js') or not path.startswith(local + ('knowledge-map', 'guide-atlas.', 'continuity-view')):
        continue
    deps = re.findall(rb'''from\s*['"](\./[\w-]+\.(?:js|json))['"]''', files[path])
    links = {d.decode(): imports[d.decode() + '?retry'] for d in deps if d.decode()[2:].startswith(local)}
    if links:
        scopes[imports['./' + path + '?retry']] = links
mapping = json.dumps({'imports': imports, 'scopes': scopes}, separators=(',', ':')).encode()
for page in ('index.html', 'guide.html', 'research.html', 'techne.html', 'thalassa.html'):
    marker = b'<script type="module"'
    if files[page].count(marker) != 1:
        raise ValueError('Missing or duplicated module entry')
    files[page] = files[page].replace(marker, b'<script type="importmap">' + mapping + b'</script>' + marker)
files['index.html'] = files['index.html'].replace(
    b'src="./app.js"', b'src="./app.js?rev=' + revision.encode() + b'"')
files['research.html'] = files['research.html'].replace(
    b'src="./research.js"', b'src="./research.js?rev=' + revision.encode() + b'"')
files['techne.html'] = files['techne.html'].replace(
    b'src="./techne.js"', b'src="./techne.js?rev=' + revision.encode() + b'"')
files['thalassa.html'] = files['thalassa.html'].replace(
    b'src="./thalassa.js"', b'src="./thalassa.js?rev=' + revision.encode() + b'"')
files['research.js'] = files['research.js'].replace(b'https://github.com/styayur/pearlite727/tree/main',
    b'https://github.com/styayur/pearlite727/tree/' + revision.encode())
for item in ('LICENSE', 'LICENSES/MIT.txt', 'LICENSING.md', 'licensing.json'):
    files[item] = (root / item).read_bytes()
url = 'https://github.com/styayur/pearlite727/archive/' + revision + '.zip'
instructions += 'Source / 对应源码 ' + url + '\n'
files['guide.js'] = files['guide.js'].replace(b'https://github.com/styayur/pearlite727/tree/main', url.encode())
files['RUN.txt'] = instructions.encode('utf8')
# The static site flattens dist. Source-only links must still identify this build.
source_base = ('https://github.com/styayur/pearlite727/blob/' + revision + '/').encode()
for doc in sorted((root / 'docs').glob('*.md')):
    if doc.stem not in {'ROADMAP', 'ROADMAP-031-060', 'PROGRESS'}:
        body = doc.read_bytes().replace(b'](../dist/', b'](../')
        files['docs/' + doc.name] = body.replace(b'](../tests/', b'](' + source_base + b'tests/')
# Keep the public data-policy URL used by earlier releases.
files['DATA-POLICY.md'] = re.sub(rb'\]\(([A-Z0-9-]+\.md)', rb'](docs/\1', files['docs/DATA-POLICY.md'])
files['DATA-POLICY.md'] = files['DATA-POLICY.md'].replace(b'](../', b'](./')
files['version.json'] = (json.dumps(metadata, indent=2) + '\n').encode('utf8')
# Check document links after moving files from dist/ and duplicating the
# policy at the old public URL, where ../ would leave the application.
for path in sorted(files):
    if not path.endswith('.md'):
        continue
    for link in re.findall(rb'\]\(([^)\s]+)\)', files[path]):
        if link.startswith((b'#', b'https://', b'http://', b'mailto:')):
            continue
        target = posixpath.normpath(posixpath.join(posixpath.dirname(path), link.decode().partition('#')[0].partition('?')[0]))
        if target not in files:
            raise ValueError(f'Unresolved documentation link from {path} to {target}')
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
