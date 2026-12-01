#!/usr/bin/env python3
"""Build readable project notes and a portable source archive, using only stdlib."""
from pathlib import Path
import html
import re
import zipfile

ROOT = Path(__file__).resolve().parents[1]

def inline(text):
    text = html.escape(text)
    text = re.sub(r'`([^`]+)`', r'<code>\1</code>', text)
    text = re.sub(r'\*\*([^*]+)\*\*', r'<strong>\1</strong>', text)
    text = re.sub(r'\[([^\]]+)\]\((https?://[^\s)]+)\)', r'<a href="\2" target="_blank" rel="noreferrer">\1</a>', text)
    return text

def markdown(source):
    lines = source.splitlines(); parts=[]; i=0
    while i < len(lines):
        line=lines[i]
        if not line.strip(): i+=1; continue
        if line.startswith('```'):
            block=[]; i+=1
            while i<len(lines) and not lines[i].startswith('```'): block.append(lines[i]); i+=1
            parts.append('<pre><code>'+html.escape('\n'.join(block))+'</code></pre>');i+=1;continue
        head=re.match(r'^(#{1,3}) (.*)',line)
        if head:
            n=len(head[1]);parts.append('<h'+str(n)+'>'+inline(head[2])+'</h'+str(n)+'>');i+=1;continue
        if line.startswith('|'):
            rows=[]
            while i<len(lines) and lines[i].startswith('|'):
                row=lines[i].strip().strip('|').split('|')
                if not all(re.fullmatch(r'\s*:?-+:?\s*',c) for c in row):rows.append([inline(c.strip()) for c in row])
                i+=1
            parts.append('<div class="table-scroll"><table>'+''.join('<tr>'+''.join('<'+('th' if n==0 else 'td')+'>'+c+'</'+('th' if n==0 else 'td')+'>' for c in row)+'</tr>' for n,row in enumerate(rows))+'</table></div>');continue
        if re.match(r'^(- |\d+\. )',line):
            ordered=bool(re.match(r'^\d+\. ',line));items=[]
            while i<len(lines) and re.match(r'^(- |\d+\. )',lines[i]):items.append('<li>'+inline(re.sub(r'^(- |\d+\. )','',lines[i]))+'</li>');i+=1
            tag='ol' if ordered else 'ul';parts.append('<'+tag+'>'+''.join(items)+'</'+tag+'>');continue
        block=[line];i+=1
        while i<len(lines) and lines[i].strip() and not re.match(r'^(#|\||```|- |\d+\. )',lines[i]):block.append(lines[i]);i+=1
        parts.append('<p>'+inline(' '.join(block))+'</p>')
    return '\n'.join(parts)

CSS='''body{margin:0;background:#10161b;color:#dce3e4;font:16px/1.85 system-ui,"Noto Sans CJK SC",sans-serif}main{max-width:1100px;margin:0 auto;padding:36px 28px 90px}nav{display:flex;gap:24px;flex-wrap:wrap;border-bottom:1px solid #35434d;padding:0 0 20px;font-size:14px}a{color:#ddbc8d;text-underline-offset:4px}h1,h2,h3{font-weight:500;line-height:1.5}h1{font-size:30px;margin:36px 0 12px}h2{font-size:24px;margin:45px 0 14px}h3{font-size:19px;color:#dcc2a1;margin:28px 0 10px}p,li{max-width:900px}th,td{border-bottom:1px solid #33414a;padding:13px 12px;text-align:left;vertical-align:top;min-width:140px}th{color:#b8c7cf;font-weight:500}table{border-collapse:collapse;width:100%;font-size:14px}.table-scroll{overflow:auto}code{color:#dbc399;background:#1d2931;padding:2px 4px;border-radius:3px;font-size:.88em}pre{background:#17232b;padding:20px;border-radius:8px;overflow:auto}pre code{padding:0;background:none}strong{font-weight:600}li{margin:9px 0}footer{border-top:1px solid #33414a;margin-top:55px;padding-top:18px;color:#91a0a8;font-size:14px}@media(max-width:600px){main{padding:22px 18px 65px}h1{font-size:25px}h2{font-size:21px}}'''

for name,title in [('ROADMAP','研发路线与已知边界'),('DATA-POLICY','数据与科学边界')]:
    content=markdown((ROOT/'docs'/(name+'.md')).read_text())
    page='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PearLite727 · '+title+'</title><style>'+CSS+'</style></head><body><main><nav><a href="./">返回实验室</a><a href="./roadmap.html">研发路线</a><a href="./data-policy.html">数据规范</a><a href="./pearlite727-v0.1.0-source.zip" download>下载源码</a></nav>'+content+'<footer>PearLite727 · 珠熹727 · v0.1.0</footer></main></body></html>'
    (ROOT/'dist'/('roadmap.html' if name=='ROADMAP' else 'data-policy.html')).write_text(page)

target=ROOT/'dist'/'pearlite727-v0.1.0-source.zip'
files=[ROOT/n for n in ['README.md','LICENSE','package.json','package-lock.json','.gitignore'] if (ROOT/n).exists()]
for directory in ['dist','docs','tests','scripts']:
    files += [p for p in (ROOT/directory).rglob('*') if p.is_file() and p.suffix!='.zip' and not p.name.startswith('qa-') and '__pycache__' not in p.parts]
with zipfile.ZipFile(target,'w',zipfile.ZIP_DEFLATED) as archive:
    for path in sorted(files):archive.write(path,Path('pearlite727')/path.relative_to(ROOT))
print('Source archive: '+str(target))
print('Files: '+str(len(files))+'; bytes: '+str(target.stat().st_size))
