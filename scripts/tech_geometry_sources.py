"""Record geometry design references without vendoring source code."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import hashlib
import html
import json
from pathlib import Path
import re
import subprocess
import sys

SOURCES = {
    "FreeCAD": "https://raw.githubusercontent.com/FreeCAD/FreeCAD/main/README.md",
    "OCCT Boolean": "https://dev.opencascade.org/doc/overview/html/specification__boolean_operations.html",
    "OCCT Mesh": "https://dev.opencascade.org/doc/overview/html/occt_user_guides__mesh.html",
    "CadQuery": "https://raw.githubusercontent.com/CadQuery/cadquery/master/README.md",
    "CadQuery Sketch": "https://cadquery.readthedocs.io/en/latest/sketch.html",
    "build123d": "https://raw.githubusercontent.com/gumyr/build123d/dev/README.md",
    "Manifold": "https://raw.githubusercontent.com/elalish/manifold/master/README.md",
    "SolveSpace": "https://solvespace.com/constraints.pl",
    "SolveSpace docs": "https://solvespace.com/ref.pl",
    "JSCAD": "https://raw.githubusercontent.com/jscad/OpenJSCAD.org/master/README.md",
    "Three": "https://threejs.org/docs/#api/en/core/BufferGeometry",
    "Three README": "https://raw.githubusercontent.com/mrdoob/three.js/dev/README.md",
    "MeshLab": "https://raw.githubusercontent.com/cnr-isti-vclab/meshlab/main/README.md",
    "Earcut": "https://raw.githubusercontent.com/mapbox/earcut/main/README.md",
    "KHK gears": "https://khkgears.net/new/gear_knowledge/gear_technical_reference/calculation_gear_dimensions.html",
    "Mirtich mass": "https://people.eecs.berkeley.edu/~jfc/mirtich/massProps.html",
    "Shewchuk predicates": "https://www.cs.cmu.edu/~quake/robust.html",
    "Library of Congress STL": "https://www.loc.gov/preservation/digital/formats/fdd/fdd000506.shtml",
    "STL binary": "https://www.fabbers.com/tech/STL_Format",
    "OCCT licensing":"https://dev.opencascade.org/license",
    "FreeCAD licensing": "https://raw.githubusercontent.com/FreeCAD/FreeCAD/main/LICENSE",
    "MeshLab licensing": "https://raw.githubusercontent.com/cnr-isti-vclab/meshlab/main/LICENSE.txt",
    "SolveSpace licensing": "https://raw.githubusercontent.com/solvespace/solvespace/master/COPYING.txt",
    "Manifold licensing": "https://raw.githubusercontent.com/elalish/manifold/master/LICENSE",
    "Three licensing": "https://raw.githubusercontent.com/mrdoob/three.js/dev/LICENSE",
    "Earcut licensing": "https://raw.githubusercontent.com/mapbox/earcut/main/LICENSE",
    "DXF": "https://ezdxf.readthedocs.io/en/stable/concepts/units.html",
}

def inspect(row):
    topic,url = row
    p = subprocess.run(['curl','--max-time','20','--max-filesize','8000000','-fsSL',url], capture_output=True)
    body = p.stdout.decode('utf8','replace')
    title = re.search(r'<title[^>]*>(.*?)</title>', body, re.S|re.I)
    body = re.sub(r'<(script|style)\b.*?</\1>', '', body, flags=re.S|re.I)
    body = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]*>', ' ', body)))
    hits = re.findall(r'.{0,40}(?:constraint|license|parametric|mesh|approximation|volume|involute|triangulat|assembly|units|boolean|WebAssembly|tolerance).{0,85}',body,flags=re.I)
    print(topic,p.returncode,(hits[:5] + hits[-2:]) if hits else body[:60],flush=True)
    return dict(topic=topic,url=url,checked=datetime.now(timezone.utc).isoformat(),
                title=html.unescape(title[1].strip()) if title else None,
                sha256=hashlib.sha256(p.stdout).hexdigest() if p.returncode==0 else None,
                status=p.returncode,error=p.stderr.decode('utf8','replace')[:400])


if __name__ == '__main__':
    with ThreadPoolExecutor(max_workers=6) as pool:
        result = list(pool.map(inspect,SOURCES.items()))
    out = Path(sys.argv[1]) if len(sys.argv)>1 else Path('artifacts/geometry-audit/geometry')
    out.mkdir(exist_ok=True,parents=True)
    (out/'sources.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
