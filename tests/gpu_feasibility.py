"""Bounded WebGL2 geometry replay, isolated from production.

Usage: python tests/gpu_feasibility.py candidate-url
Measures actual captured app triangles and explicit missing shader parity.
CPU timing includes upload, draw and synchronous readback. It is not an
end-to-end application FPS comparison or a GPU-only timer.
"""
import json
import sys
from playwright.sync_api import sync_playwright
from bench_foundry import instrument_foundry, FOUNDRY

CAPTURE = """
      window.gpuCapture.faces.push({
        points:[a.screen,b.screen,c.screen],
        color:[red*rGain+emitR,green*gGain+emitG,blue*bGain+emitB,opacity*255],
        label, section:!!exposed
      });
"""
REPLAY = """()=> {
  const snapshot=window.gpuCapture,canvas=document.createElement('canvas');
  canvas.width=snapshot.width;canvas.height=snapshot.height;
  const gl=canvas.getContext('webgl2',{antialias:false,preserveDrawingBuffer:true});
  if(!gl)return {supported:false};
  const ext=gl.getExtension('WEBGL_debug_renderer_info');
  const renderer=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
  const compile=(type,source)=>{
    const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    return shader;
  };
  const vs=compile(gl.VERTEX_SHADER,`#version 300 es
    in vec3 position; in vec4 color; out vec4 tint;
    void main(){gl_Position=vec4(position,1.0);tint=color;}`);
  const fs=compile(gl.FRAGMENT_SHADER,`#version 300 es
    precision highp float; in vec4 tint; out vec4 outputColor;
    void main(){outputColor=tint;}`);
  const program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
  const values=[];
  for(const face of snapshot.faces)for(const p of face.points)
    values.push(2*p[0]/canvas.width-1,1-2*p[1]/canvas.height,-p[2]/1000,
      ...face.color.map(v=>Math.min(255,Math.max(0,v))/255));
  const vertices=new Float32Array(values),buffer=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  for(const [name,size,offset] of [['position',3,0],['color',4,12]]) {
    const location=gl.getAttribLocation(program,name);
    gl.enableVertexAttribArray(location);gl.vertexAttribPointer(location,size,gl.FLOAT,false,28,offset);
  }
  const pixels=new Uint8Array(canvas.width*canvas.height*4),times=[];
  for(let i=0;i<33;i++) {
    const start=performance.now();
    gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STREAM_DRAW);
    gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES,0,values.length/7);
    gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    if(i>=3)times.push(performance.now()-start);
  }
  let occupied=0,coverageMismatch=0,colorError=0,common=0;
  const cpu=snapshot.image.data;
  for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++) {
    const a=(y*canvas.width+x)*4,b=((canvas.height-y-1)*canvas.width+x)*4;
    const ca=cpu[a+3]>0,ga=pixels[b+3]>0;
    if(ca||ga)occupied++;
    if(ca!==ga)coverageMismatch++;
    if(ca&&ga){common++;for(let k=0;k<3;k++)colorError+=Math.abs(cpu[a+k]-pixels[b+k]);}
  }
  times.sort((a,b)=>a-b);
  const result={supported:true,renderer,triangles:snapshot.faces.length,
    sectionTriangles:snapshot.faces.filter(f=>f.section).length,
    width:canvas.width,height:canvas.height,coverageMismatch,occupied,
    meanColorError:colorError/(common*3),
    uploadDrawReadbackMs:{mean:times.reduce((a,b)=>a+b)/times.length,p95:times[28]},
    productionEligible:false,
    missing:['grain and edge shader','curved lighting','section atlas','held pick-through','opacity blending']};
  gl.deleteBuffer(buffer);gl.deleteProgram(program);gl.deleteShader(vs);gl.deleteShader(fs);
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return result;
}"""

with sync_playwright() as pw:
    for name, engine, options in [('chrome', pw.chromium, {'channel': 'chrome'}),
                                  ('firefox', pw.firefox, {}), ('webkit', pw.webkit, {})]:
        browser = engine.launch(**options)
        page = browser.new_page(viewport={'width': 1100, 'height': 730})
        for module in ('app.js', 'physics.js', 'bench-view.js'):
            page.route('**/' + module, instrument_foundry)
        def capture(route):
            response = route.fetch()
            source = response.text().replace(
                'bounds.clear();dirtyLeft=w;',
                'window.gpuCapture={width:w,height:h,faces:[],image};bounds.clear();dirtyLeft=w;'
            ).replace('const data=image.data;', CAPTURE + '\n      const data=image.data;')
            # Force every triangle through paint, including settled bodies.
            source = source.replace('function reuseStatic(bodies,key) {',
                                    'function reuseStatic(bodies,key) {return false;')
            source = source.replace('function reuse(bodies,key) {',
                                    'function reuse(bodies,key) {return false;')
            route.fulfill(response=response, body=source)
        page.route('**/bench-raster.js', capture)
        page.goto(sys.argv[1], wait_until='networkidle')
        for scenario in ('multi-container-pour', 'liquid-surfaces'):
            page.evaluate(FOUNDRY, {'scenario': scenario, 'frameCount': 240})
            # Pause the production loop during isolated replay.
            page.evaluate('probe.world.scene.paused=true')
            print(json.dumps({'browser': name, 'version': browser.version,
                              'scenario': scenario, **page.evaluate(REPLAY)}), flush=True)
            page.evaluate('probe.world.scene.paused=false')
        page.evaluate("""()=>{
          const id=probe.world.run('supply',{material:'medium',hold:false});
          probe.world.run('section',{id});probe.rebuild();probe.redraw();
        }""")
        page.wait_for_timeout(600)
        page.evaluate('probe.world.scene.paused=true')
        result = page.evaluate(REPLAY)
        assert not result['supported'] or result['sectionTriangles'] > 0
        print(json.dumps({'browser': name, 'version': browser.version,
                          'scenario': 'section', **result}), flush=True)
        browser.close()
