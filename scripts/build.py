"""Reproducible portable static build, using the Python standard library."""
from pathlib import Path
from hashlib import sha256
import json
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

root = Path(__file__).resolve().parents[1]
version = json.loads((root / 'package.json').read_text(encoding='utf8'))['version']
out = root / 'release'
out.mkdir(exist_ok=True)
name = f'pearlite727-v{version}-web.zip'
instructions = """珠熹727 · 本地运行

将静态网页 ZIP 解压到一个新目录，在包含 index.html 的目录运行
python -m http.server 8000 --bind 127.0.0.1
浏览器打开 http://127.0.0.1:8000/ 。支持子路径和 #guide/ 章节链接。
指向对象按 E 操作，i 阅读，Esc 返回。触屏长按物品或空处。
"""
files = {p.name: p.read_bytes() for p in sorted((root / 'dist').iterdir())
         if p.is_file() and p.suffix in {'.html', '.js', '.css', '.svg'}}
files['LICENSE'] = (root / 'LICENSE').read_bytes()
files['RUN.txt'] = instructions.encode('utf8')
files['DATA-POLICY.md'] = (root / 'docs/DATA-POLICY.md').read_bytes()
with ZipFile(out / name, 'w') as archive:
    for path, data in sorted(files.items()):
        entry = ZipInfo(path, (2026, 1, 1, 0, 0, 0))
        entry.create_system = 3
        entry.external_attr = 0o100644 << 16
        archive.writestr(entry, data.replace(b'\r\n', b'\n'), compress_type=ZIP_DEFLATED, compresslevel=9)
(out / 'RUN.txt').write_bytes(files['RUN.txt'])
lines = [sha256((out / p).read_bytes()).hexdigest() + '  ' + p for p in [name, 'RUN.txt']]
(out / 'SHA256SUMS').write_bytes(('\n'.join(lines) + '\n').encode('ascii'))
print(f'{name} · {len(files)} files')
