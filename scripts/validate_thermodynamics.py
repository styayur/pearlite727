"""Independent mole-balance and stationary-point reference in x, 72 decimal digits."""
from decimal import Decimal as D, localcontext
import json
import math
from pathlib import Path
import subprocess
import sys


def reference(temp, interaction, composition):
    # Unlike the browser implementation, find roots of dG/dx directly in x.
    with localcontext() as ctx:
        ctx.prec = 72
        t, omega, x = map(lambda v: D(str(v)), (temp, interaction, composition))
        rt = D('8.31446261815324') * t

        def energy(y):
            if y in (0, 1):
                return D(0)
            return rt * (y*y.ln() + (1-y)*(1-y).ln()) + omega*y*(1-y)

        if omega <= 2*rt:
            return None, float(energy(x)), 0.0
        low, high = D('1e-30'), (1-(1-2*rt/omega).sqrt())/2
        for _ in range(184):
            z = (low+high)/2
            if rt*(z/(1-z)).ln() + omega*(1-2*z) < 0:
                low = z
            else:
                high = z
        a = (low+high)/2
        if a < x < 1-a:
            m = (x-a)/(1-2*a)
            return float(a), float((1-m)*energy(a) + m*energy(1-a)), float(m)
        return float(a), float(energy(x)), 0.0


def main():
    root = Path(__file__).resolve().parents[1]
    inputs = [[t, w, x] for t in (350, 900, 1443.268, 1443.269, 2000)
              for w in (-12000, 0, 24000, 32000) for x in (0, .01, .3, .5, .97, 1)]
    program = """import {equilibrium} from './dist/thermodynamics.js';
    import {readFileSync} from 'node:fs';
    console.log(JSON.stringify(JSON.parse(readFileSync(0)).map(([T,omega,x])=>{
        const r=equilibrium({T,omega,x});
        return [r.gap.contacts?.[0]??null,r.G,r.phases[1]?.mole??0];
    })));"""
    output = subprocess.check_output(['node', '--input-type=module', '-e', program], cwd=root,
                                     input=json.dumps(inputs).encode('ascii'))
    rows = []
    for cond, tested in zip(inputs, json.loads(output), strict=True):
        ref = reference(*cond)
        assert (ref[0] is None) == (tested[0] is None)
        err = [abs((x or 0)-(y or 0)) for x, y in zip(ref, tested)]
        assert all(map(math.isfinite, err))
        rows.append(dict(inputs=cond, reference=ref, browserModule=tested, absoluteErrors=err))
    peaks = [max(row['absoluteErrors'][i] for row in rows) for i in range(3)]
    record = dict(inputs=['K', 'J/mol', 'xB'], outputs=['left contact', 'G (J/mol)', 'right molar fraction'],
                  precision=72, count=len(rows), maxAbsoluteError=peaks, rows=rows)
    target = Path(sys.argv[1])
    target.parent.mkdir(exist_ok=True, parents=True)
    target.write_text(json.dumps(record, indent=2), encoding='utf8')
    print(len(rows), peaks)
    assert peaks[0]<1e-10 and peaks[1]<1e-8 and peaks[2]<1e-9


if __name__ == '__main__':
    main()
