"""Independent standard-library check for personal-1. Python 3.11+.

The built-in cases use the local NIST table and a synthetic repeat exercise.
Node only supplies browser-side outputs to compare, never reference values.
An exported personal-report.json can instead be checked without Node.
"""
import argparse
from collections import deque
import json
import math
from pathlib import Path
import statistics as stats
import subprocess

ROOT = Path(__file__).resolve().parents[1]


def quantile(df):
    """Integrate the t density by Simpson quadrature, not the JS recurrence."""
    density = math.exp(math.lgamma((df+1)/2)-math.lgamma(df/2))/math.sqrt(df*math.pi)
    lo, hi = 0., 14.
    steps = 1024
    for _ in range(48):
        middle = (lo+hi)/2
        h = middle/steps
        area = density*h/3*math.fsum(
            (1 if i in (0, steps) else 4 if i % 2 else 2)
            * (1+(h*i)**2/df)**(-(df+1)/2) for i in range(steps+1)
        )
        if area > .475:
            hi = middle
        else:
            lo = middle
    return (lo+hi)/2


def repeats(y, uB=0., k=2., rho=0.):
    n = len(y)
    if n < 2:
        raise ValueError('Independent repeat check requires at least two observations.')
    uA = stats.stdev(y)/math.sqrt(n)
    uc = math.sqrt(max(0, uA*uA+uB*uB+2*uA*uB*rho))
    q1, median, q3 = stats.quantiles(y, method='inclusive')
    mean = stats.mean(y)
    half = quantile(n-1)*uA
    return dict(n=n, mean=mean, sd=stats.stdev(y), variance=stats.variance(y), range=max(y)-min(y),
                q1=q1, median=median, q3=q3, uA=uA, uc=uc, U=k*uc, lower=mean-half, upper=mean+half)


def tensile(points, lo=.0004, hi=.002, offset=.002):
    window = [(x, y) for x, y in points if lo <= x <= hi]
    strain, stress = zip(*window)
    e, intercept = stats.linear_regression(strain, stress)
    peak_index = max(range(len(points)), key=lambda i: points[i][1])
    result = dict(E=e, intercept=intercept, n=len(window), Rm=points[peak_index][1])
    last_fit = max(strain)
    for (x0, y0), (x1, y1) in zip(points, points[1:peak_index+1]):
        if x1 <= x0 or x0 < last_fit:
            continue
        if y0 > intercept+e*(x0-offset) and y1 <= intercept+e*(x1-offset):
            slope = (y1-y0)/(x1-x0)
            x_cross = (intercept-e*offset-y0+slope*x0)/(slope-e)
            result['Rp'] = y0+(x_cross-x0)*slope
            break
    return result


def replay(exp):
    """Rebuild edits and exclusion masks from ordered JSON operations only."""
    header, raw = exp['header'], exp['raw']
    if not -1 <= header < len(raw)-1 or len(raw) > 100000 or len(exp['steps']) > 1000:
        raise ValueError('Invalid table or operation limit')
    width = max(map(len, raw))
    if width > 256 or width*len(raw) > 2_000_000:
        raise ValueError('Table expands beyond safety limit')
    table = {i: r+[None]*(width-len(r)) for i, r in enumerate(raw, 1) if i >= header+2}
    order, excluded = list(table), set()
    config = exp['initial']
    steps = exp['steps'][:exp['cursor']]
    start = max((i+1 for i, s in enumerate(steps) if s['op'] == 'reset'), default=0)

    def value(i, col):
        cell = table[i][col]
        if isinstance(cell, str):
            if exp['decimal'] == ',':
                if '.' in cell:
                    return None
                cell = cell.replace(',', '.')
            cell = cell.replace('−', '-')
            if '_' in cell:
                return None
        try:
            x = float(cell)
        except (TypeError, ValueError):
            return None
        return x if x == 0 or 1e-100 <= abs(x) <= 1e100 else None

    for step in steps[start:]:
        op = step['op']
        col = step.get('col')
        if op == 'setup':
            config = step['value']
        elif op == 'edit':
            table[step['id']][col] = step['value']
        elif op == 'exclude':
            (excluded.add if step['excluded'] else excluded.discard)(step['id'])
        elif op == 'sort':
            sign = -1 if step.get('reverse') else 1
            order.sort(key=lambda i: (value(i, col) is None, sign*(value(i, col) or 0)))
        elif op == 'filter':
            excluded.update(i for i in order if value(i, col) is None or not step['min'] <= value(i, col) <= step['max'])
        elif op in ('derive', 'smooth'):
            width += 1
            if width > 256 or width*len(raw) > 2_000_000:
                raise ValueError('Derived table too large.')
            queue = deque(maxlen=step.get('window', 1))
            for i in order:
                x = value(i, col)
                if op == 'smooth':
                    if x is None or i in excluded:
                        queue.clear()
                    else:
                        queue.append(x)
                    x = stats.mean(queue) if len(queue) == queue.maxlen else None
                elif x is not None:
                    x = step['scale']*x+step['offset']
                table[i].append(x)
        else:
            raise ValueError('Unsupported operation')
    pairs = []
    a, b = config['columns'][:2]
    for i in (sorted(order) if config['template']=='tension' else order):
        x, y = i if a == -1 else value(i, a), value(i, b)
        if x is not None and y is not None and i not in excluded:
            pairs.append((x, y))
    return config, pairs


def report_values(report):
    s, pairs = replay(report['experiment'])
    p = s['params']
    if s['template'] == 'measure':
        if not p.get('repeats'):
            raise ValueError('Confirm independent repeats before checking uncertainty.')
        return dict(measure=repeats([y for x, y in pairs], p['uB'], p['k'], p['rho'])), dict(measure=report['result']['stats']), []
    if s['template'] != 'tension' or p['mode'] == 'crosshead':
        raise ValueError('Use an extensometer or engineering tension report, or repeated measurements.')
    factors = {'mm': 1, 'm': 1000, 'µm': .001, 'cm': 10, 'N': 1, 'kgf': 9.80665, 'kN': 1000,
               '1': 1, 'mm/mm': 1, '%': .01, 'µε': 1e-6, 'mV/V': .001,
               'MPa': 1, 'N/mm²': 1, 'Pa': 1e-6, 'kPa': .001, 'GPa': 1e3}
    fx, fy = (factors[u] for u in s['units'])
    if p['mode'] == 'gauge':
        fx, fy = fx/p['L0'], fy/p['A0']
    points = [(x*fx, y*fy) for x, y in pairs if y >= 0 and x*fx > -1]
    expected = tensile(points, p['fitMin'], p['fitMax'], p['offset'])
    result = report['result']
    fit = result['fit']
    observed = dict(E=fit['slope'], intercept=fit['intercept'], n=fit['n'], Rm=result['values']['Rₘ / MPa'])
    if result.get('proof'):
        observed['Rp'] = result['proof']['y']
    if ('Rp' in expected) != ('Rp' in observed):
        raise AssertionError('Proof intersection mismatch')
    return dict(tension=expected), dict(tension=observed), points


def plot(path, points, expected, observed):
    """Make an offline SVG in which independent and browser fits can be compared."""
    if points:
        points = [(x, y) for x, y in points if x <= .003]
        yaxis, xaxis = 'σ (MPa)', 'ε'
        xmax, ymax = max(x for x, y in points), max(y for x, y in points)
        def fit(d):
            return [(x, d['tension']['intercept']+d['tension']['E']*x) for x in (0, xmax)]
    else:
        yaxis, xaxis, xmax = 'mean ± U', 'method', 3
        ymax = max(abs(d['measure']['mean'])+d['measure']['U'] for d in (expected, observed))
        def fit(d):
            x = 1 if d is expected else 2
            m, u = d['measure']['mean'], d['measure']['U']
            return [(x, m-u), (x, m+u)]
    def project(x, y):
        return 55+475*x/(xmax or 1), 266-220*y/(ymax or 1)
    body = ['<svg xmlns="http://www.w3.org/2000/svg" width="600" height="320">',
            '<path d="M55 32V266H540" stroke="#243632" fill="none"/>',
            f'<text x="5" y="22">{yaxis}</text><text x="546" y="270">{xaxis}</text>']
    for p in points[::max(1, len(points)//220)]:
        x, y = project(*p)
        body.append(f'<circle cx="{x:.3f}" cy="{y:.3f}" r="1.5" fill="#798b80"/>')
    for i, (d, color, name) in enumerate([(expected, '#245e49', 'Python'), (observed, '#8d4231', 'JS')]):
        path_data = ' '.join('%.3f,%.3f' % project(*pt) for pt in fit(d))
        dash = 'stroke-dasharray="6 4"' if i else ''
        body.append(f'<polyline points="{path_data}" stroke="{color}" stroke-width="2" {dash}/>')
        body.append(f'<text x="{160+170*i}" y="300" fill="{color}">{name}</text>')
    Path(path).write_text(''.join(body)+'</svg>', encoding='utf8')


def reference(report=None, figure=None):
    if report is None:
        data = json.loads((ROOT/'dist/nist-tension.json').read_bytes())
        area = data['width']*data['thickness']
        points = [(float(r[0])/data['gauge'], float(r[1])/area) for r in data['rows'][1:]]
        y = [19.99, 20.01, 20., 20.02, 20.01, 19.98, 20., 20.01]
        expected = dict(measure=repeats(y, .003, 2, .25), tension=tensile(points))
        observed = json.loads(subprocess.check_output(['node', 'tests/personal_vectors.mjs'], cwd=ROOT))
    else:
        expected, observed, points = report_values(json.loads(Path(report).read_bytes()))
    absolute, relative = {}, {}
    for case, fields in expected.items():
        for key, value in fields.items():
            name = case+'.'+key
            actual = observed[case][key]
            absolute[name] = abs(actual-value)
            relative[name] = absolute[name]/max(abs(value), 1e-12)
            if not math.isclose(value, actual, rel_tol=1e-8, abs_tol=2e-9):
                raise AssertionError((name, value, actual))
    if figure:
        plot(figure, points, expected, observed)
    return dict(quantities=expected, maximum_abs_error=max(absolute.values()),
                absolute_error=absolute, relative_error=relative, n_curve=len(points))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('report', nargs='?')
    parser.add_argument('--figure')
    args = parser.parse_args()
    print(json.dumps(reference(args.report, args.figure), indent=2, allow_nan=False))
