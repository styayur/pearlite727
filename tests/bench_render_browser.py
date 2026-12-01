"""Chrome renderer benchmark. Run with python tests/bench_render_browser.py."""
import functools
import json
import platform
import threading
from http.server import ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright
from ui021_browser import Site, chrome


BENCHMARK = """async count => {
  const {createBench} = await import('./bench-view.js');
  const {freshScene} = await import('./workshop.js');
  const scene = freshScene(), stock = scene.items;
  const columns = Math.ceil(Math.sqrt(count*1.45));
  const rows = Math.ceil(count/columns);
  if (count > 3) scene.items = Array.from({length:count}, (_,i) => {
    const p = structuredClone(stock[i%3]);
    p.id='sample'+i;
    p.position=[(i%columns-(columns-1)/2)*8.5,(Math.floor(i/columns)-(rows-1)/2)*5];
    return p;
  });
  const bench=createBench(document.querySelector('canvas'));
  bench.setCamera({zoom: count===3?1:2.6/columns});
  const poses=new Map(scene.items.map(p=>[p.id,{
    position:[p.position[0],p.size[1]/2,p.position[1]],
    rotation:[0,0,0,1], linear:[0,0,0], angular:[0,0,0], sleeping:false
  }]));
  bench.setPoseSource?.(id=>poses.get(id));
  const cpu=[], interval=[];
  let last;
  for(let i=0;i<85;i++) {
    const frame=await new Promise(requestAnimationFrame);
    const start=performance.now();
    for (const p of scene.items) {
      p.position[0]+=.015*Math.cos(i*.08);
      poses.get(p.id).position[0]=p.position[0];
    }
    bench.draw(scene);
    if(i>=15) {cpu.push(performance.now()-start);interval.push(frame-last)}
    last=frame;
  }
  bench.destroy();
  const percentile=(a,f)=>[...a].sort((x,y)=>x-y)[Math.floor((a.length-1)*f)];
  return {count,drawP50:percentile(cpu,.5),drawP95:percentile(cpu,.95),
    frameP50:percentile(interval,.5),frameP95:percentile(interval,.95),
    fps:1000*interval.length/interval.reduce((a,b)=>a+b,0)};
}"""


def section_menu(page, base):
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(base, wait_until='networkidle')
    page.set_default_timeout(5000)

    def click(name):
        page.get_by_role('button', name=name, exact=True).click()

    def copper():
        page.mouse.move(23, 25)
        page.keyboard.press('e')
        click('选择物品')
        click('铜 · p2')

    # Exercise the shipped menu and frame scheduler. Count visible pixel
    # differences, with the pointer in a stationary, empty part of the canvas.
    def pixels():
        page.mouse.move(23, 25)
        page.wait_for_timeout(750)
        return page.locator('#bench').evaluate("""c => {
          const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
          return Array.from({length:Math.floor(d.length/64)},(_,i)=>d[i*64]);
        }""")

    copper()
    click('剖视')
    initial = pixels()
    previous = initial
    for direction in ['沿长度正向', '沿长度反向', '沿宽度反向', '沿宽度正向']:
        copper()
        click('改变剖视方向')
        click(direction)
        after = pixels()
        assert sum(abs(a-b)>10 for a,b in zip(previous,after))>25, direction
        previous = after
    assert sum(abs(a-b)>10 for a,b in zip(initial,previous))<25, 'repeat section changed'
    copper()
    click('合上剖面')
    assert sum(abs(a-b)>10 for a,b in zip(previous,pixels()))>25
    assert not errors, errors
    print('Chrome menu: four oriented slices, repeatability and closure passed', flush=True)


def main():
    root = Path(__file__).resolve().parents[1] / 'dist'
    with ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Site, directory=root)) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as pw, chrome(pw) as browser:
                page = browser.new_page(viewport={'width': 960, 'height': 640}, device_scale_factor=1)
                page.route('**/bench-test.html', lambda r: r.fulfill(content_type='text/html',
                    body='<style>*{margin:0}canvas{width:100vw;height:100vh}</style><canvas></canvas>'))
                page.goto(f'http://127.0.0.1:{server.server_port}/bench-test.html')
                print('Chrome', browser.version, platform.platform(), platform.processor(), '960x640 DPR 1', flush=True)
                for count in (3, 16, 60):
                    print(json.dumps(page.evaluate(BENCHMARK, count)), flush=True)
                section_menu(page, f'http://127.0.0.1:{server.server_port}/')
        finally:
            server.shutdown()


if __name__ == '__main__':
    main()
