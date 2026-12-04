"""Complete-app alternating comparison. Usage: baseline-url candidate-url."""
import json
import sys
from playwright.sync_api import sync_playwright
from bench_foundry import instrument_foundry, FOUNDRY, CYCLES
from bench_consolidation import STRESS
from bench_plasticity import MEASURE
from bench_metallogenesis import EMPTY

# The same geometry, temperature and incoming mass as the Foundry fixture.
# Only the candidate's input compositions differ. The original production
# RAF, physical holding, pouring controller and render loop stay active.
ALLOY = FOUNDRY.replace(
    "material:'iron'", "material:'high'"
).replace(
    "sources.push(source);targets.push(target);",
    """const initial=w.run('supply',{material:'low',temperature:1600,size:[3,1,2],hold:false});
    w.run('load',{id:target,other:initial});
    sources.push(source);targets.push(target);"""
).replace(
    "pouring.stop();",
    """const batches=w.scene.items.flatMap(x=>x.container?.batches??[]);
  const carbon=batches.reduce((sum,b)=>sum+b.flow.mass*b.recipe.carbon/100,0);
  const expectedCarbon=3*3*1*2*7.8*(.18+.9)/100;
  if(Math.abs(carbon-expectedCarbon)>1e-8)throw Error('carbon balance changed');
  if(!batches.some(b=>b.flow.alloy))throw Error('alloy never committed');
  pouring.stop();"""
)

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome')
    page = browser.new_page(viewport={'width': 1100, 'height': 730})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('requestfailed', lambda r: errors.append(f'{r.url} {r.failure}'))
    for name in ('app.js', 'physics.js', 'bench-view.js'):
        page.route('**/' + name, instrument_foundry)
    for run in range(1, 4):
        order = list(zip(['0.6.1', '0.7.0'], sys.argv[1:3]))
        if run % 2 == 0:
            order.reverse()
        for version, url in order:
            def emit(result):
                print(json.dumps({'round': run, 'version': version,
                                  'chrome': browser.version, **result}), flush=True)
            page.goto('about:blank')
            emit({'scenario': 'empty', **page.evaluate(EMPTY, 900)})
            workloads = [
                (FOUNDRY, {'scenario': 'multi-container-pour'}),
                (STRESS, {'scenario': 'full-containers-64'}),
                (MEASURE, {'continuous': True}),
            ]
            if version == '0.7.0':
                workloads.append((ALLOY, {'scenario': 'multi-container-pour'}))
            for script, args in workloads:
                page.goto(url, wait_until='networkidle')
                result = page.evaluate(script, {**args, 'frameCount': 900})
                if script == ALLOY:
                    result['scenario'] = 'alloy-mixing'
                elif script == MEASURE:
                    result['scenario'] = 'continuous-work'
                emit(result)
    page.goto(sys.argv[2], wait_until='networkidle')
    counts = page.evaluate(CYCLES)
    assert all(row == counts[0] for row in counts)
    print(json.dumps({'scenario': 'resource-cycles', 'counts': counts}), flush=True)
    assert not errors, errors
    browser.close()
