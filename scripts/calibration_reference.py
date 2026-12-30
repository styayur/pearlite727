"""Reproduce empiria-plan-1 from source observations. Python 3.11+, standard library."""
import argparse
import json
import math
from pathlib import Path
import statistics as stats
import subprocess
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]


def observations(name):
    data = json.loads((ROOT/'dist/evidence-data.json').read_bytes())
    if name == 'thermal':
        for sample, *windows in data['expansion']:
            role = 'shift' if sample == 'S484' else 'fit' if int(sample[1:]) < 553 else 'hold'
            for midpoint, alpha in zip((62.5, 150, 250, 350, 450, 550), windows, strict=True):
                yield sample, role, midpoint, alpha
    else:
        for sample, peak, amplitude, cycles, _ in data['fatigue']:
            split = 'shift' if sample.startswith('6 days-') else 'hold' if peak in {500,520,540,560} else 'fit'
            yield sample, split, math.log10(amplitude), math.log10(cycles)


def reference(name, report):
    if report['kind'] != name or report['model'] != 'empiria-plan-1':
        raise ValueError('Wrong model or series')
    points = list(observations(name))
    ids = {}
    for sample, role, x, y in points:
        if ids.setdefault(sample, role) != role:
            raise ValueError('Specimen overlaps evaluation groups')
    train = [(x,y) for _,role,x,y in points if role == 'fit']
    xs, ys = zip(*train)
    slope, intercept = stats.linear_regression(xs, ys)
    constant = stats.fmean(ys)
    errors = [abs(slope-report['line']['b']), abs(intercept-report['line']['a'])]
    details = []
    for (sample, role, x, y), row in zip(points, report['points'], strict=True):
        if (sample,role) != (row['id'],row['role']):
            raise ValueError('Wrong sample or assignment')
        yhat = intercept + slope*x
        errors.extend([abs(x-row['x']),abs(y-row['y']),abs(yhat-row['predicted']),abs(yhat-y-row['residual'])])
        details.append(dict(sample=sample, role=role, x=x, y=y, predicted=yhat,
                            browser=row['predicted'], error=yhat-y, outside=x<min(xs) or x>max(xs)))
    result = dict(slope=slope, intercept=intercept, mean=constant, domain=[min(xs),max(xs)])
    for role in ('fit','hold','shift'):
        subset = [r for r in details if r['role']==role]
        actual = report['groups'][role]
        pred = [r['error'] for r in subset]
        base = [constant-r['y'] for r in subset]
        group = dict(n=len(pred),outside=sum(r['outside'] for r in subset))
        if any(actual[k] != v for k,v in group.items()):
            raise ValueError('Count mismatch')
        for key, values, other in [('model',pred,actual),('baseline',base,actual['baseline'])]:
            group[key] = dict(mae=stats.fmean(map(abs,values)),rmse=math.sqrt(stats.fmean(u*u for u in values)),
                              worst=max(map(abs,values)),bias=stats.fmean(values))
            errors.extend(abs(other[k]-v) for k,v in group[key].items())
        result[role] = group
    # Leave out the entire specimen on each fold, within the training set only.
    cv = []
    for identity in sorted(k for k,v in ids.items() if v=='fit'):
        b,a = stats.linear_regression(*zip(*[(x,y) for s,g,x,y in points if s!=identity and g=='fit']))
        cv.extend(a+b*x-y for s,g,x,y in points if s==identity)
    result['cv_mae'] = stats.fmean(map(abs,cv))
    errors.append(abs(result['cv_mae']-report['cv']['mae']))
    if not all(math.isfinite(err) and err < 1e-9 for err in errors):
        raise ArithmeticError(max(errors))
    return dict(**result,maximum_absolute_difference=max(errors),observations=details)


def svg(result):
    out = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 560" width="700" height="560">',
           '<rect width="700" height="560" fill="#fcfbf7"/><g fill="#243632" font-family="sans-serif" font-size="14">']
    for j,(name,study) in enumerate(result.items()):
        rows = study['observations']
        base = j*275
        title = 'S460NL · log₁₀(amplitude/MPa) → log₁₀ N' if name=='fatigue' else 'NBS · Tmid (°C) → α (µm/(m·K))'
        out.append(f'<text x="22" y="{base+23}">{title}</text>')
        xs = [r['x'] for r in rows]
        ys = [r[k] for r in rows for k in ['y','predicted']]
        def X(v):
            return 68+585*(v-min(xs))/(max(xs)-min(xs))
        def Y(v):
            return base+202-149*(v-min(ys))/(max(ys)-min(ys))
        for i in range(5):
            y = min(ys)+(max(ys)-min(ys))*i/4
            x = min(xs)+(max(xs)-min(xs))*i/4
            out += [f'<path d="M64 {Y(y)}H660" stroke="#cdd7d0"/>',
                    f'<text x="56" y="{Y(y)+5}" text-anchor="end">{y:.3g}</text>',
                    f'<text x="{X(x)}" y="{base+224}" text-anchor="middle">{x:.4g}</text>']
        coords = ' '.join(f"{X(r['x'])},{Y(r['predicted'])}" for r in sorted(rows,key=lambda r:r['x']))
        out.append(f'<polyline points="{coords}" stroke="#244f40" fill="none" stroke-width="2"/>')
        for r in rows:
            x,y = X(r['x']),Y(r['y'])
            color = dict(fit='#245e49',hold='#694b85',shift='#a34926')[r['role']]
            out += [f'<circle cx="{x}" cy="{y}" r="3.3" fill="{color}"/>',
                    f'<rect x="{x-3}" y="{Y(r["browser"])-3}" width="6" height="6" stroke="#243632" fill="none"/>']
        out.append(f'<text x="22" y="{base+254}">Line · Python     □ Browser     ● Measured   (green fit, purple holdout, rust transfer)</text>')
    return ''.join(out+['</g></svg>'])


def read_reports(directory=None, project=None):
    if project:
        with ZipFile(project) as z:
            entry = z.getinfo('processed/calibration.json')
            if entry.file_size > 4*1024**2:
                raise ValueError('Calibration record exceeds 4 MiB')
            report = json.loads(z.read(entry))
        return {report['kind']:report}
    if directory:
        return {k:json.loads((Path(directory)/f'validation-{k}.json').read_bytes()) for k in ['thermal','fatigue']}
    # Node only provides comparison targets when no browser export is supplied.
    js = """import {study} from './dist/calibration.js';
    console.log(JSON.stringify(Object.fromEntries(['thermal','fatigue'].map(k=>[k,{...study(k),model:'empiria-plan-1'}]))))"""
    return json.loads(subprocess.check_output(['node','--input-type=module','-e',js],cwd=ROOT))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parsers = parser.add_mutually_exclusive_group()
    parsers.add_argument('--browser',type=Path)
    parsers.add_argument('--project',type=Path)
    parser.add_argument('output',type=Path)
    options = parser.parse_args()
    reports = read_reports(options.browser, options.project)
    result = {k:reference(k,v) for k,v in reports.items()}
    options.output.parent.mkdir(parents=True, exist_ok=True)
    options.output.write_text(json.dumps(result,indent=2)+'\n',encoding='utf8')
    options.output.with_suffix('.svg').write_text(svg(result),encoding='utf8')
    print({k:v['maximum_absolute_difference'] for k,v in result.items()})
