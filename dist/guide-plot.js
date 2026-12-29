import {chartProbe} from './chart-probe.js';
import {say} from './phase-dictionary.js';
// The SVG uses its own coordinate system so pointer picking also works in scaled narrow layouts.
export const number = (n, digits = 1) => Number.isFinite(n) ? String(+n.toFixed(digits)) : '未定';
export const percent = n => Number.isFinite(n) ? number(100 * n) + '%' : '未定';
export function element(parent, tag, text, cls) {
  const el = parent.ownerDocument.createElement(tag);
  if (text) el.textContent = text;
  if (cls) el.className = cls;
  parent.append(el);
  return el;
}
export function control(parent, label, min, max, step, value, change) {
  const row = element(parent, 'label', label, 'pg-slider');
  const meter = element(row, 'output');
  const input = element(row, 'input');
  Object.assign(input, { type: 'range', min, max, step, value });
  input.setAttribute('aria-label', label);
  input.oninput = () => change(input.valueAsNumber);
  return { input, update(v, display = String(v)) { input.value = v; meter.textContent = display; } };
}
export function select(parent, label, pairs, value, change) {
  const row = element(parent, 'label', label, 'pg-select');
  const menu = element(row, 'select');
  for (const [id, name] of pairs) element(menu, 'option', name).value = id;
  menu.value = value;
  menu.onchange = () => change(menu.value);
  return menu;
}
export function button(parent, label, fn) {
  const b = element(parent, 'button', label);
  b.type = 'button';
  b.onclick = fn;
  return b;
}
export function plot(parent, { xRange, yRange, xticks, yticks, xlabel, ylabel, label, draw, pick, probe }) {
  const [xmin, xmax] = xRange, [ymin, ymax] = yRange;
  const left = 42, right = 410, top = 24, bottom = 191;
  const x = n => left + (n - xmin) / (xmax - xmin || 1) * (right - left);
  const y = n => bottom - (n - ymin) / (ymax - ymin || 1) * (bottom - top);
  const series=[];
  function line(coords,cls='pg-line'){
    if(probe&&['pg-line','pg-baseline'].includes(cls)){
      const read=(a,b)=>number(a,3)+' '+probe.unit+' · '+number(b,2)+' °C';
      series.push({get name(){return say(cls==='pg-baseline'?'baseline':'trial')},
        points:coords.map(([a,b])=>[x(a),y(b),read(a,b)]),
        interpolate:probe.scope==='ironCurve'?(i,w)=>read(...coords[i].map((v,j)=>v+w*(coords[i+1][j]-v))):null});
    }
    return '<polyline class="' + cls + '" points="' +
      coords.map(([a,b]) => x(a).toFixed(2) + ',' + y(b).toFixed(2)).join(' ') + '"/>';
  }
  const dot = (a,b,r=4) => '<circle class="pg-dot" cx="' + x(a) + '" cy="' + y(b) + '" r="' + r + '"/>';
  const labelAt = (a,b,text) => '<text x="' + x(a) + '" y="' + y(b) + '" text-anchor="middle">' + text + '</text>';
  // Only module-owned axis and diagram labels enter SVG markup. Item text is rendered with textContent.
  const axes = yticks.map(v => line([[xmin,v],[xmax,v]],'pg-grid') + '<text x="36" y="' + (y(v)+4) + '" text-anchor="end">' + number(v) + '</text>').join('')
    + xticks.map(v => '<text x="' + x(v) + '" y="208" text-anchor="middle">' + number(v,2) + '</text>').join('');
  parent.innerHTML = '<svg viewBox="0 0 438 228" role="img"><text x="8" y="15">' + ylabel +
    '</text><text x="412" y="225" text-anchor="end">' + xlabel + '</text>' + axes +
    line([[xmin,ymax],[xmin,ymin],[xmax,ymin]],'pg-axis') + draw({x,y,line,dot,labelAt}) + '</svg>';
  const svg = parent.firstElementChild;
  svg.setAttribute('aria-label', label);
  if(probe)chartProbe(svg,{series,...probe});
  svg.onclick = e => {
    const m = svg.getScreenCTM();
    if (!m || !pick) return;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const local = pt.matrixTransform(m.inverse());
    if (local.x < left-5 || local.x > right+5 || local.y < top-5 || local.y > bottom+5) return;
    const unit = n => Math.min(1,Math.max(0,n));
    pick(xmin + unit((local.x-left)/(right-left))*(xmax-xmin), ymin + unit((bottom-local.y)/(bottom-top))*(ymax-ymin));
  };
}
