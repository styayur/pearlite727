"""S10 single-tab investigation and replay. Run with URL OUTPUT.jsonl [SECONDS [PERIOD]].

Use "-" for stdout. The default run lasts at least 3600 seconds with a
12-second interval between starts. OUTPUT is a new file, one row per cycle.
The historical "bytes" field is the JS string length in UTF-16 code units.
"""
import argparse
from contextlib import nullcontext
from datetime import datetime, timezone
import json
import math
import os
from pathlib import Path
import sys
from time import monotonic, sleep

from playwright.sync_api import sync_playwright


CYCLE = """async i => {
  const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
  const wait = async selector => {
    const deadline = performance.now() + 30000;
    let target;
    while (!(target = document.querySelector(selector))) {
      if (performance.now() > deadline) throw Error('Timeout waiting for ' + selector);
      await frame();
    }
    return target;
  };
  const chapter = async (key, selector) => {
    document.querySelector('.pg-list [data-chapter="' + key + '"]').click();
    return wait(selector);
  };

  document.querySelector('#learn-go').click();
  await wait('.lexicon');
  const svg = await chapter('phase-diagram', '.pd-plot svg');
  const rect = svg.getBoundingClientRect();
  for (let j = 0; j < 12; j++) {
    svg.dispatchEvent(new PointerEvent('pointermove', {
      bubbles: true, pointerType: 'mouse',
      clientX: rect.left + rect.width * (.14 + .04*j),
      clientY: rect.top + rect.height * .52
    }));
    await frame();
  }
  const slider = await chapter('atlas-' + (i%12+1), '.at-derivation input');
  slider.closest('details').open = true;
  slider.value = slider.max;
  slider.dispatchEvent(new Event('input', {bubbles: true}));
  await frame();
  await chapter('engineering', '#engineering-case');
  const play = document.querySelectorAll('.eng-nav button')[2];
  play.click();
  await new Promise(resolve=>setTimeout(resolve,1400));
  if(Number(document.querySelector('#engineering-stage').value)<1)throw Error('No replay');
  await chapter('dossier', '.ds-workbench');
  const tx=await chapter('thermodynamics','input[data-input=x][type=range]');
  tx.value=(i%100)/100;
  tx.dispatchEvent(new Event('input',{bubbles:true}));
  for(const page of ['crystal','diffusion','grains','continuity']){
    await chapter(page,'figure.ep-lab:not([aria-busy])');
    const input=document.querySelector('figure.ep-lab input[type=range]');
    if(input){input.stepUp();input.dispatchEvent(new Event('input',{bubbles:true}))}
    await frame();
  }
  const material=await chapter('validation','.ev-bar select');
  material.selectedIndex=i%5;
  material.dispatchEvent(new Event('change'));
  const ship=await chapter('marine','#sea-case');
  ship.selectedIndex=i%8;
  ship.dispatchEvent(new Event('change'));
  document.querySelector('.sea-next').click();
  if(!document.querySelector('.sea-reading strong').textContent)throw Error('Marine readout');
  await frame();

  const {Workshop} = await import('./workshop.js');
  const {defaults} = await import('./engineering-input.js');
  const {exportReport} = await import('./dossier-report.js');
  const world = new Workshop();
  const id = ['shaft','gear','bearing','base'][i%4];
  world.run('archive', {id, params: defaults(id), time: new Date().toISOString()});
  const bytes = exportReport(world.scene.casebook.runs[0], 'html').length;
  document.querySelector('.pg-guide [data-close]').click();
  await frame();
  return {origin: performance.timeOrigin, bytes,
    reader: document.querySelectorAll('.pg-guide').length,
    canvas: document.querySelectorAll('canvas').length};
}"""


def run(browser, url, output, seconds, period):
    page = browser.new_page(viewport=dict(width=1280, height=720), device_scale_factor=1)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(url, wait_until='domcontentloaded', timeout=60000)
    page.wait_for_selector('#bench[data-ready=true]', timeout=60000)
    origin = page.evaluate('performance.timeOrigin')
    cdp = page.context.new_cdp_session(page)
    start = monotonic()
    cycle = 0
    while True:
        tick = monotonic()
        result = page.evaluate(CYCLE, cycle)
        now = monotonic()
        elapsed = now - start
        last = elapsed >= seconds
        row = dict(utc=datetime.now(timezone.utc).isoformat(), browser=browser.version,
                   origin=result['origin'], cycle=cycle, elapsed=round(elapsed, 2),
                   duration=round(now-tick, 3), bytes=result['bytes'],
                   reader=result['reader'], canvas=result['canvas'], errors=errors)
        if cycle % 5 == 0 or last:
            cdp.send('HeapProfiler.collectGarbage')
            row.update(cdp.send('Memory.getDOMCounters'))
            row.update(cdp.send('Runtime.getHeapUsage'))
        print(json.dumps(row, ensure_ascii=False), file=output, flush=True)
        if output is not sys.stdout and 'usedSize' in row:
            print(row, flush=True)
        assert result['origin'] == origin, row
        assert not errors and not result['reader'] and result['bytes'] > 0, row
        if last:
            break
        cycle += 1
        sleep(max(0, tick + period - monotonic()))
    page.close()


def positive(value):
    seconds = float(value)
    if not math.isfinite(seconds) or seconds <= 0:
        raise argparse.ArgumentTypeError('Expected a positive finite interval in seconds')
    return seconds


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url')
    parser.add_argument('output', help='New JSONL path, or - to print every row')
    parser.add_argument('seconds', nargs='?', type=positive, default=3600)
    parser.add_argument('period', nargs='?', type=positive, default=12)
    args = parser.parse_args()
    if args.output == '-':
        stream = nullcontext(sys.stdout)
    else:
        path = Path(args.output)
        path.parent.mkdir(parents=True, exist_ok=True)
        stream = path.open('x', encoding='utf8')
    with stream as output, sync_playwright() as pw:
        with pw.chromium.launch(**({'executable_path':os.environ['CHROME_PATH']} if os.getenv('CHROME_PATH') else {'channel':'chrome'})) as browser:
            run(browser, args.url, output, args.seconds, args.period)


if __name__ == '__main__':
    main()
