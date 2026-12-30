"""Independent numerical reference for Empiria fields-1. Python >=3.11, stdlib.

Run on processed/fields.json from a local project without Node or network.
With no input, Node supplies only the fixed cases and outputs under test.
"""
import argparse
import json
import math
from pathlib import Path
import subprocess

R = 8.31446261815324
ROOT = Path(__file__).resolve().parents[1]


def equilibrium(p):
    """Coarse monotone chain then refine both contact compositions in x."""
    t, x, omega, asym = (p[k] for k in ('T', 'x', 'omega', 'asym'))
    ta, tb, name = (1420, 1570, 'L') if p['mode'] == 'eutectic' else (1070, 1220, 'γ')
    phases = {'α': (0, 18000, 0, 0), 'β': (20000, 0, 0, 0),
              name: (13000*(1-t/ta), 16500*(1-t/tb), omega, asym)}

    def value(phase, y):
        a, b, u, v = phases[phase]
        if y == 0 or y == 1:
            return a if y == 0 else b
        ideal = R*t*(y*math.log(y)+(1-y)*math.log(1-y))
        return a+(b-a)*y+ideal+y*(1-y)*(u+v*(1-2*y))

    def deriv(phase, y):
        a, b, u, v = phases[phase]
        first = (b-a)+R*t*math.log(y/(1-y))+u*(1-2*y)+v*(1-6*y+6*y*y)
        second = R*t/(y*(1-y))-2*u+v*(12*y-6)
        return first, second

    n = 2048
    hull = []
    for i in range(n+1):
        y = i/n
        # At an end-member tie the parent wins on the adjacent open interval.
        energy, phase = min(((value(k, y), k) for k in phases), key=lambda r: (r[0], r[1] != name))
        while len(hull) > 1:
            a, ga, _ = hull[-2]
            b, gb, _ = hull[-1]
            if (gb-ga)*(y-b) < (energy-gb)*(b-a):
                break
            hull.pop()
        hull.append((y, energy, phase))

    def tangent(a, b, left, right):
        a, b = max(1e-12, a), min(1-1e-12, b)
        for _ in range(35):
            if b <= a:
                break
            m = (value(right, b)-value(left, a))/(b-a)
            da, d2a = deriv(left, a)
            db, d2b = deriv(right, b)
            a = min(1-1e-14, max(1e-14, a+(m-da)/d2a))
            b = min(1-1e-14, max(1e-14, b+(m-db)/d2b))
            if max(abs(da-m), abs(db-m)) < 1e-8:
                break
        return a, b

    for (a, _, left), (b, _, right) in zip(hull, hull[1:]):
        if left == right or x < a-1/n or x > b+1/n:
            continue
        a, b = tangent(a, b, left, right)
        if b <= a:
            continue
        # Just above the three-phase temperature, the parent may be stable
        # between two grid points. Test the entire α–β chord for support.
        if left == 'α' and right == 'β':
            m = (value(right, b)-value(left, a))/(b-a)
            lo, hi = a, b
            for _ in range(54):
                y = (lo+hi)/2
                if deriv(name, y)[0] < m:
                    lo = y
                else:
                    hi = y
            if value(name, y) < value(left, a) + m*(y-a) - 1e-8:
                if x <= y:
                    b, right = y, name
                else:
                    a, left = y, name
                a, b = tangent(a, b, left, right)
        if a < x < b:
            f = (x-a)/(b-a)
            return dict(G=(1-f)*value(left, a)+f*value(right, b), x=[a, b], fractions=[1-f, f])
    return dict(G=min(value(k, x) for k in phases), x=[x], fractions=[1.0])


def field(cp):
    """Form a separate neighbour stencil for every cell, including wall faces."""
    p, kind = cp['p'], cp['kind']
    n, dim, steps = p['n'], p['dimension'], cp['steps']
    if not (8 <= n <= 128 and dim in [1, 2] and 0 <= steps <= 10000000 and n**dim*steps <= 12_000_000):
        raise ValueError('Reference run exceeds grid or update limit')
    heat, phase = kind == 'heat', kind == 'phase'
    cap = p['rho']*p['cp'] if heat else 1
    a = p['k']/cap if heat else p['kappa'] if phase else p['D0']*math.exp(-p['Q']/(R*p['T']))
    dx = p['length']/n/(1 if phase else 1000)
    u = list(cp['start'])
    if len(u) != n**dim or len(cp['u']) != len(u):
        raise ValueError('Invalid field size')
    d = [a if i % n < n//2 else a*p.get('ratio', 1) for i in range(len(u))]
    rows = []
    for i, local in enumerate(d):
        y, x = divmod(i, n)
        edges = [(x-1, y), (x+1, y)]
        if dim == 2:
            edges.extend([(x, y-1), (x, y+1)])
        weights, wall = [], 0
        for j, k in edges:
            if p['boundary'] == 'periodic':
                j, k = j % n, k % n
            if 0 <= j < n and 0 <= k < n:
                to = k*n+j
                coeff = 2/(1/local+1/d[to])/dx**2
                weights.append((to, coeff))
            elif p['boundary'] == 'fixed':
                wall += 2*local/dx**2
            elif p['boundary'] == 'film' and p['h'] > 0:
                wall += 1/(1/p['h']+dx/(2*cap*local))/(dx*cap)
        rows.append((weights, wall))
    bound = max(sum(w for _, w in weights)+wall for weights, wall in rows)
    dt = p['cfl']/(bound+2*p.get('W', 0))
    progress = [0.0]*len(u)
    for _ in range(steps):
        future = []
        for i, (v, (weights, wall)) in enumerate(zip(u, rows, strict=True)):
            rate = sum((u[j]-v)*c for j, c in weights)+wall*(p.get('reservoir', 0)-v)
            if phase:
                rate -= p['W']*(v**3-v)
            if heat:
                progress[i] += dt*.55*math.exp(-((v-780)/120)**2)
            future.append(v+dt*rate)
        u = future
    errors = dict(maxFieldError=max(abs(a-b) for a, b in zip(u, cp['u'], strict=True)))
    if heat:
        errors['maxConversionError'] = max(abs(1-math.exp(-a)-b) for a, b in zip(progress, cp['progress'], strict=True))
    if not phase:
        expected = (math.fsum(u)-math.fsum(cp['start']))*cap*dx**dim
        errors['relativeBudgetError'] = abs(expected-cp['transferred'])/max(1e-30, abs(math.fsum(cp['start'])*cap*dx**dim), abs(expected))
    return dict(kind=kind, n=n, dimension=dim, boundary=p['boundary'], steps=steps, dt=dt,
                mean=math.fsum(u)/len(u), **errors)


def analytic(case):
    p, kind = case['p'], case['kind']
    n, t = p['n'], case['time']
    temporal = case.get('temporal', False)
    x = [(i+.5)/n for i in range(n)]
    if kind == 'phase':
        if temporal:
            exact = [1/math.sqrt(1+15*math.exp(-2*p['W']*t))]*n
        else:
            # Stationary infinite-domain front. The finite-domain Neumann
            # residual at either boundary is < 4e-11 in nondimensional units.
            exact = [math.tanh((u-.5)/math.sqrt(2*p['kappa']/p['W'])) for u in x]
    else:
        d = p['k']/(p['rho']*p['cp']) if kind == 'heat' else p['D0']*math.exp(-p['Q']/(R*p['T']))
        L = p['length']/1000
        if p['boundary'] == 'film':
            mu = .7
            assert abs(mu*math.tan(mu)-p['h']*L/(2*p['k'])) < 1e-12
            decay = math.exp(-8*mu**2*d*t/L**2)
            exact = [p['reservoir']+600*decay*math.cos(mu/n)*math.cos(2*mu*(u-.5)) for u in x]
        else:
            freq = 8*math.pi**2/L**2
            if temporal:
                # Compare to the exact-in-time semidiscrete eigenmode.
                freq = 8*(n*math.sin(math.pi/n)/L)**2
            decay = math.exp(-freq*d*t)
            exact = [(p['high']+p['low'])/2+(p['high']-p['low'])/2*decay*
                     math.cos(2*math.pi*u)*math.cos(math.pi+math.pi/n) for u in x]
    error = max(abs(a-b) for a, b in zip(case['line'], exact, strict=True))
    return dict(kind=kind, refinement='dt' if temporal else 'grid', n=n, t=t, dt=case['dt'],
                steps=case['steps'], maxError=error, actual=case['line'], reference=exact)


def compare(vectors, convergence):
    result = {'fields': [], 'equilibrium': [], 'convergence': []}
    for case in vectors:
        if case['kind'] == 'equilibrium':
            p, out = case['parameters'], case['output']
            expected = equilibrium(p)
            error = abs(expected['G']-out['G'])
            row = dict(inputs=p, G=expected['G'], energyError=error)
            if out['fractions'] is not None:
                row['maxFractionError'] = max(abs(a-b) for a, b in zip(
                    expected['fractions'], out['fractions'], strict=True))
                row['maxContactError'] = max(abs(a-b['x']) for a, b in zip(
                    expected['x'], out['contacts'], strict=True))
            result['equilibrium'].append(row)
        else:
            result['fields'].append(field(case['checkpoint']))
    for case in convergence:
        result['convergence'].append(analytic(case))
    errors = {}
    for values in result.values():
        for row in values:
            for k, value in row.items():
                if k.endswith('Error') and k != 'maxError':
                    if not math.isfinite(value) or value > 1e-7:
                        raise AssertionError((k, row))
                    errors[k] = max(errors.get(k, 0), value)
    result['maxima'] = errors
    previous = {}
    for row in result['convergence']:
        key = row['kind'], row['refinement']
        if key in previous:
            ratio = previous[key]/row['maxError']
            row['order'] = math.log2(ratio)
            if ratio < (1.6 if key[1] == 'dt' else 2):
                raise AssertionError((key, row))
        previous[key] = row['maxError']
    return result


def compute(state=None):
    if state:
        path = Path(state)
        if path.stat().st_size > 8*1024**2:
            raise ValueError('State exceeds 8 MiB')
        data = json.loads(path.read_text(encoding='utf-8'))
        if data.get('model') != 'fields-1':
            raise ValueError('Unknown model')
        return compare([dict(v, kind=k) for k, v in data['records'].items()], [])
    data = subprocess.check_output(['node', 'tests/fields_vectors.mjs'], cwd=ROOT)
    return compare(**json.loads(data))


def svg(result):
    panels = [r for r in result['convergence'] if r['refinement'] == 'grid' and r['n'] == 32]
    lines = ['<svg xmlns="http://www.w3.org/2000/svg" width="810" height="262" viewBox="0 0 810 262">',
             '<rect width="100%" height="100%" fill="#fcfbf7"/>',
             '<g font-family="sans-serif" font-size="13" fill="#243632">',
             '<text x="20" y="24">N = 32 · horizontal section at row 17 · line = analytic · circles = JS</text>']
    for i, panel in enumerate(panels):
        y = panel['reference']+panel['actual']
        lo, hi = min(y), max(y)
        offset = 18+270*i
        points = [(offset+(j % 32+.5)*7.4, 188-(v-lo)*124/(hi-lo)) for j, v in enumerate(y)]
        label = ['C (kg/m³)', 'T (K)', 'φ'][i]
        lines.append(f'<text x="{offset}" y="48">{label} · {lo:.4g} to {hi:.4g}</text>')
        path = ' '.join(f'{a:.2f},{b:.2f}' for a, b in points[:32])
        lines.append(f'<polyline fill="none" stroke="#205543" stroke-width="2" points="{path}"/>')
        lines.extend(f'<circle cx="{a:.2f}" cy="{b:.2f}" r="2.2" stroke="#924121" fill="#fff"/>'
                     for a, b in points[32:])
        lines.append(f'<text x="{offset}" y="212">0 ≤ x/L ≤ 1</text>')
        lines.append(f'<text x="{offset}" y="237">max |Δ| = {panel["maxError"]:.3g}</text>')
    return ''.join(lines+['</g></svg>'])


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('output', type=Path)
    parser.add_argument('--state', type=Path, help='Extracted processed/fields.json')
    args = parser.parse_args()
    report = compute(args.state)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, indent=2, allow_nan=False), encoding='utf-8')
    if not args.state:
        args.output.with_suffix('.svg').write_text(svg(report), encoding='utf-8')
    print(report['maxima'])
