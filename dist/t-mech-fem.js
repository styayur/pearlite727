import {defaults} from './t-mech-solve.js';
import {el,fmt,button,select,edit,details,link,reading,grid,matrix,partInputs,reportError} from './t-mech-ui.js';
import {scene} from './t-mech-scene.js';

const names={bar:['轴向杆','Axial bar'],beam:['梁','Beam'],plate:['平板','Plate'],tube:['厚壁筒','Cylinder'],heat:['导热','Heat'],mode:['模态','Modes']};
const models={bar:'mech-element',beam:'mech-beam',plate:'mech-plate',tube:'mech-cylinder',heat:'mech-heat',mode:'mech-mode'};
const labels={
  L:['长度 L','Length L','mm'],H:['高度 H','Depth H','mm'],t:['板厚 t','Thickness t','mm'],r:['孔半径 r','Hole radius r','mm'],
  A:['面积 A','Area A','mm²'],A2:['面积 A₂','Area A₂','mm²'],I:['惯性矩 I','Second moment I','mm⁴'],E:['模量 E','Modulus E','MPa'],
  E2:['模量 E₂','Modulus E₂','MPa'],nu:['泊松比 ν','Poisson ratio ν'],F:['集中力 F','Point force F','N'],middle:['中点力 P','Centre force P','N'],
  q:['均布力 q','Line load q','N/mm'],M:['力矩 M','Moment M','N·mm'],traction:['端面应力','End traction','MPa'],
  alpha:['膨胀系数 α','Expansion α','1/K'],alpha2:['膨胀系数 α₂','Expansion α₂','1/K'],dT:['温差 ΔT','Rise ΔT','K'],dT2:['温差 ΔT₂','Rise ΔT₂','K'],
  a:['内半径 a','Inner radius a','mm'],b:['外半径 b','Outer radius b','mm'],pi:['内压 pᵢ','Internal pᵢ','MPa'],po:['外压 pₒ','External pₒ','MPa'],
  interference:['直径过盈','Diametral fit','mm'],shaftE:['实心轴模量','Hub shaft E','MPa'],shaftNu:['轴泊松比','Shaft ν'],
  coreT:['轴温升','Shaft ΔT','K'],coreAlpha:['轴膨胀系数','Shaft α','1/K'],rho:['密度 ρ','Density ρ','kg/m³'],rho2:['密度 ρ₂','Density ρ₂','kg/m³'],
  k:['热导率 k','Conductivity k','W/(m·K)'],k2:['热导率 k₂','Conductivity k₂','W/(m·K)'],cp:['比热容 c','Heat capacity c','J/(kg·K)'],
  cp2:['比热容 c₂','Heat capacity c₂','J/(kg·K)'],left:['左端温度','Left T','°C'],right:['右端或环境温度','Right or ambient T','°C'],
  flux:['右端向内热流','Inward flux','W/m²'],h:['对流系数 h','Convection h','W/(m²·K)'],initial:['初始温度','Initial T','°C'],
  duration:['时长','Duration','s'],steps:['时间步数','Time steps'],mode:['弯曲阶次','Bending order']
};
const choices={
  simple:['简支','Simply supported'],cantilever:['悬臂','Cantilever'],continuous:['两跨连续','Two spans'],shaft:['外伸轴','Overhung shaft'],
  free:['无支承','Free'],clamped:['两端固支','Clamped ends'],left:['左端固定','Fixed left'],both:['两端固定','Fixed ends'],
  stress:['平面应力','Plane stress'],strain:['平面应变','Plane strain'],plain:['整板','Plain'],hole:['中心圆孔','Circular hole'],notch:['双侧缺口','Notched'],
  auto:['自动','Auto'],band:['带状分解','Band factorization'],cg:['稀疏共轭梯度','Sparse CG'],
  convection:['对流','Convection'],temperature:['指定温度','Prescribed T'],flux:['热流密度','Heat flux']
};
const fields={
  bar:{stress:['应力 σ','Stress σ'],force:['轴力 N','Axial force N'],strain:['总应变 ε','Total strain ε']},
  plate:{first:['最大主应力','Max principal'],vm:['等效应力','von Mises'],sx:'σx',sy:'σy',sz:'σz',txy:'τxy',ex:'εx',ey:'εy',gxy:'γxy'},
  tube:{st:'σθ',sr:'σᵣ',sz:'σz',er:'εᵣ',et:'εθ'},heat:{mean:['温度 T','Temperature T'],flux:['热流密度 q','Heat flux q']}
};
const metrics={
  bar:[['end','右端位移','End displacement','mm'],['expected','解析位移','Exact u','mm'],['stress','左段应力','Stress 1','MPa'],
    ['stress2','右段应力','Stress 2','MPa'],['left','左反力','Left reaction','N'],['right','右反力','Right reaction','N'],
    ['balance','合力残差','Force imbalance','N'],['energy','弹性能','Elastic energy','N·mm']],
  beam:[['deflection','加载点位移','Load deflection','mm'],['expected','解析位移','Exact u','mm'],['rotation','加载点转角','Load rotation','rad'],
    ['left','首支反力','First reaction','N'],['maxNodalMoment','节点 |M| 最大值','Max nodal |M|','N·mm'],
    ['rootMoment','根部反力矩','Root couple','N·mm'],['balance','合力残差','Force imbalance','N'],['balanceMoment','合矩残差','Moment imbalance','N·mm']],
  plate:[['peak','最大主应力','Max principal','MPa'],['coeff','峰值 / 拉应力','Peak / tension',''],['vmMax','最大等效应力','Max von Mises','MPa'],
    ['maxDisplacement','最大位移','Max displacement','mm'],['quality','最低形状质量','Minimum quality',''],['energyGap','能量差','Energy gap','N·mm']],
  tube:[['inner','孔壁位移','Bore displacement','mm'],['exactInner','孔壁解析位移','Exact bore value','mm'],
    ['midHoop','首环中心 σθ','First ring σθ','MPa'],['wallHoop','孔壁解析 σθ','Exact wall σθ','MPa'],
    ['maxError','最大节点误差','Max nodal error','mm'],['pi','内压','Internal p','MPa'],['clearance','径向余隙','Radial gap','mm']],
  heat:[['leftHeat','左端输入热功率','Left heat','W'],['steady','稳态解析热功率','Exact steady rate','W'],
    ['mid','中点温度','Midpoint T','°C'],['end','右端温度','End T','°C'],['storage','储能速率','Storage rate','W'],['balance','能量平衡差','Heat imbalance','W']],
  mode:[['freq','固有频率','Frequency','Hz'],['exact','解析频率','Exact frequency','Hz'],['relative','相对误差','Relative error',''],
    ['rigid','跳过的刚体模态','Skipped rigid modes',''],['residual','相对残差','Relative residual',''],['modalMass','归一化模态质量','Normalized mass','']]
};
const law={
  bar:['N = [1−ξ, ξ],   B = [−1, 1]/ℓ','k = EAℓ BᵀB,   fₜ = EA α ΔT [−1, 1]ᵀ','σ = E(Bu − α ΔT)'],
  beam:['N = [1−3ξ²+2ξ³, ℓξ(1−ξ)², 3ξ²−2ξ³, ℓξ²(ξ−1)]','k = ∫ EI N″ᵀN″ dx,   g = ∫ Nᵀq dx','M = EI v″,   V = dM/dx'],
  plate:['Nᵢ = (aᵢ+bᵢx+cᵢy)/(2A),   ε = B u','k = t A Bᵀ D B,   γxy = u,y + v,x','σ = Dε,   U = Σ t A εᵀσ/2'],
  tube:['N = [1−ξ, ξ],   B = [dN/dr, N/r]ᵀ','k = ∫ 2πr Bᵀ D B dr','σᵣ = A − B/r²,   σθ = A + B/r²'],
  heat:['N = [1−ξ, ξ],   B = [−1, 1]/ℓ','K = ∫ k A BᵀB dx,   C = ∫ ρ c A NᵀN dx','q = −k dT/dx'],
  mode:['N = [1−3ξ²+2ξ³, ℓξ(1−ξ)², 3ξ²−2ξ³, ℓξ²(ξ−1)]','K = ∫ EI N″ᵀN″ dx,   M = ∫ ρ A NᵀN dx','f = √λ/(2π),   λ = φᵀKφ / φᵀMφ']
};
const scope={
  bar:['两等长分段，中心拉压与均匀温升。向右为正。忽略失稳与端部效应。','Two equal segments. Positive loads point right. Uniform temperature rise per segment. End effects and buckling excluded.'],
  beam:['细长等截面梁，小挠度，无剪切变形。向上、逆时针为正。集中力和矩位于简支跨中、连续梁首跨中点或悬臂及外伸轴右端。','Slender prismatic beam, small deflection, no shear deformation. Positive upwards and CCW. Point force and couple act at midspan, first span centre or free tip.'],
  plate:['等厚各向同性板。两端施加平衡面力，左中点固定两向、右中点只限竖向。尖角理论应力可能奇异，峰值仅对应当前网格。','Isotropic sheet with balanced end tractions. Pin the left midpoint and fix vertical motion at the right midpoint. Sharp corners can be singular. Peaks describe this mesh only.'],
  tube:['径向位移，均匀温升，每毫米轴向长度。过盈按光滑同轴、实心轴、开口端的线性柔度计算，不含摩擦和塑性。','Radial displacement, uniform temperature rise, per millimetre of length. Interference uses elastic compliance for a smooth solid shaft with open ends, without friction or plasticity.'],
  heat:['两等长均匀材料段，侧面绝热，温度与热流连续，时间积分用后向欧拉。左端恒温，右端输入热流为正。','Two equal regions, insulated sides, continuity of temperature and heat flux. Backward Euler in time. Fixed left temperature, inward right flux positive.'],
  mode:['细长等截面梁，无阻尼线性弯曲，一致质量。自由梁跳过平移和刚体转动。形状幅度归一化。','Slender prismatic beam in undamped bending. Consistent mass. Free beams omit rigid translation and rotation. Display amplitude normalized.']
};
const rowUnits={E:'MPa',A:'mm²',thermal:'1',strain:'1',stress:'MPa',force:'N',exact:'MPa',sx:'MPa',sy:'MPa',sz:'MPa',txy:'MPa',
  ex:'1',ey:'1',gxy:'1',vm:'MPa',first:'MPa',r:'mm',sr:'MPa',st:'MPa',er:'1',et:'1',exactR:'MPa',exactT:'MPa',
  flux:'W/m²',mean:'°C',shear:'N',moment:'N·mm',theta:'rad',y:'mm',rotation:'rad'};
const text=(t,a)=>typeof a==='string'?a:t(...a);

export function mount(host,ctx){
  const {t,state,signal}=ctx;
  host.classList.add('me-lab');
  let kind=Object.hasOwn(defaults,ctx.sub)?ctx.sub:Object.hasOwn(defaults,state.kind)?state.kind:'bar';
  const bar=el(host,'div',null,'me-row');
  const chooser=select(bar,'model',t('模型','Model'),Object.entries(names).map(([k,v])=>[k,t(...v)]),kind,key=>{
    ctx.go('fem/'+key);
  });
  const caption=el(bar,'small','L2');
  const source=el(bar,'small');
  const theory=link(bar,t('原理和例题','Theory and example'),'#');theory.className='me-end';
  const status=el(host,'p',null,'me-alert');status.setAttribute('role','status');
  const layout=el(host,'div',null,'me-layout'),article=el(layout,'section'),panel=el(layout,'aside');
  const controls=el(article,'div',null,'me-row'),viewer=el(article,'div');
  const probe=el(article,'div',null,'me-range'),readout=el(article,'p',null,'me-note');
  const capture=el(article,'div',null,'me-readings');
  const work=el(host,'section'),progress=el(panel,'div',null,'me-row'),actions=el(panel,'div',null,'me-row'),params=el(panel,'div');
  const help=el(panel,'p',null,'me-note');
  let p,r,view,element=0,field,sourceRef,thread,serial=0,dirty=false,play=false,mesh=true,gain=false,lastInputs,step=0;
  const history=[];
  const start=button(progress,'solve',t('求解','Solve'),()=>compute());start.className='tech-main';
  const stop=button(progress,'stop',t('取消','Cancel'),()=>{cancel();status.textContent=t('已取消。可修改输入并重试。','Cancelled. Edit inputs and retry.')});
  const spinner=el(progress,'progress');spinner.setAttribute('aria-label',t('求解中','Solving'));
  const bound=button(actions,'part',t('取实际工件','Use actual part'),()=>{
    try{
      const part=kind==='tube'&&ctx.sleeve?ctx.sleeve:ctx.part;
      Object.assign(p,partInputs(part,kind));
      sourceRef={id:part.id,revision:part.revision,name:part.name};
      form();compute();
    }catch(e){status.textContent=reportError(t,e)}
  });
  button(actions,'reset',t('恢复示例','Reset example'),()=>load(false));
  const refine=button(actions,'refine',t('网格加密','Refine mesh'),()=>{
    p.n=nextN();form();compute();
  });
  function nextN(){
    return ({plate:[4,8,12,16,20],beam:[4,8,12,16,24,32,48,64,96,128],mode:[4,8,12,16,24,32]})[kind]?.find(n=>n>p.n)??
      (['beam','plate','mode'].includes(kind)?undefined:[4,8,16,32,64,128].find(n=>n>p.n));
  }
  function load(restore=true){
    state.kind=kind;chooser.value=kind;
    const base=defaults[kind],saved=restore?state[kind]:null;
    p={...base};sourceRef=null;
    for(const [k,v] of Object.entries(base)){
      const old=saved?.params?.[k];
      if(typeof v===typeof old&&(typeof v!=='number'||Number.isFinite(old)&&Math.abs(old)<=1e16)&&
        (typeof v!=='string'||Object.hasOwn(choices,old)))p[k]=old;
    }
    const part=kind==='tube'&&ctx.sleeve?ctx.sleeve:ctx.part;
    if(saved?.source?.id===part?.id&&saved?.source?.revision===part?.revision&&part){
      const replace=partInputs(part,kind);
      if(Object.keys(replace).every(k=>p[k]===replace[k]))sourceRef={id:part.id,name:part.name,revision:part.revision};
    }
    field=Object.keys(fields[kind]??{})[0];play=false;gain=false;mesh=true;
    theory.href='#read/'+models[kind];
    help.textContent=t(...scope[kind]);
    bound.textContent=kind==='tube'&&ctx.sleeve?t('取实际轴套','Use selected sleeve'):t('取实际工件','Use actual part');
    form();compute();
  }
  function dirtyInput(){
    cancel();dirty=true;
    status.textContent=t('参数已改变。求解后更新图与记录。','Inputs changed. Solve to update the figure and record.');
    if(r)article.classList.add('me-stale');
    refine.disabled=nextN()==null;
  }
  function form(){
    params.replaceChildren();
    const box=el(params,'div',null,'me-fields');
    function pick(k,zh,en,values){
      select(box,k,t(zh,en),values.map(v=>[v,t(...choices[v])]),p[k],v=>{
        p[k]=v;
        if(k==='shape')sourceRef=null;
        if(k==='support'&&kind==='beam'&&p.n%4)p.n=12;
        if(k==='shape'&&v==='notch'&&p.n%4)p.n=8;
        form();compute();
      });
    }
    function flag(k,zh,en){
      select(box,k,t(zh,en),[[0,t('否','No')],[1,t('是','Yes')]],+p[k],v=>{
        p[k]=v==='1';
        if(k==='fit'&&p.fit){p.state='stress';p.po=0}
        form();compute();
      });
    }
    function nums(keys,more=box){
      for(const k of keys.split(' ').filter(Boolean)){
        const [zh,en,u]=labels[k];
        const e=edit(more,k,t(zh,en),p[k],v=>{
          p[k]=v;
          if(sourceRef&&['L','A','I','A2','alpha','alpha2','rho','rho2','a','b','t','H'].includes(k))sourceRef=null;
          dirtyInput();
        },u);
        e.onkeydown=evt=>{if(evt.key==='Enter'){evt.preventDefault();compute()}};
      }
    }
    const extra=(zh,en,keys)=>nums(keys,el(details(params,t(zh,en)),'div',null,'me-fields'));
    if(kind==='bar')pick('support','支承','Support',['left','both','free']);
    if(kind==='beam')pick('support','支承','Support',['simple','cantilever','continuous','shaft','free']);
    if(kind==='mode')pick('support','支承','Support',['cantilever','simple','clamped','free']);
    if(kind==='plate')pick('shape','几何','Shape',['plain','hole','notch']);
    if(kind==='tube')flag('fit','过盈配合','Interference fit');
    if(kind==='plate'||kind==='tube'&&!p.fit)pick('state','状态','State',['stress','strain']);
    if(kind==='heat'){
      pick('boundary','右端','Right end',['temperature','flux','convection']);
      flag('transient','瞬态','Transient');
    }
    const options=kind==='plate'?[4,8,12,16,20]:kind==='mode'?[4,8,12,16,24,32]:
      kind==='beam'?[4,8,12,16,24,32,48,64,96,128]:[4,8,16,32,64,128];
    select(box,'n',kind==='plate'?t('基准划分 n','Mesh n'):t('单元数','Elements'),options.map(n=>[n,n]),p.n,v=>{
      p.n=Number(v);form();compute();
    });
    if(kind==='bar'){
      nums('L F middle E A dT');
      extra('第二段与热膨胀','Second region and expansion','E2 A2 dT2 alpha alpha2');
    }else if(kind==='beam')nums('L E I F q M');
    else if(kind==='plate'){
      nums('L H t '+(p.shape==='hole'?'r ':'')+'traction E nu');
      pick('method','求解器','Solver',['auto','cg','band']);
    }else if(kind==='tube'){
      nums('a b '+(p.fit?'interference':'pi po')+' E nu alpha dT');
      if(p.fit)extra('配套实心轴','Solid mating shaft','shaftE shaftNu coreT coreAlpha');
    }else if(kind==='heat'){
      nums('L A k k2 left '+(p.boundary==='flux'?'flux':'right')+(p.boundary==='convection'?' h':''));
      if(p.transient){
        nums('initial duration steps');
        extra('储热参数','Thermal storage','rho cp rho2 cp2');
      }
    }else{
      select(box,'mode',t('弯曲模态','Bending mode'),[1,2,3].map(i=>[i,i]),p.mode,v=>{p.mode=Number(v);compute()});
      nums('L A I E rho');
    }
    el(params,'p',t('实际件只提供等截面尺寸、密度或膨胀系数。模量、热物性与载荷请核对。','The part supplies prismatic dimensions and, where relevant, density or expansion. Verify modulus, thermal data and loads.'),'me-note');
    refine.disabled=nextN()==null;
  }
  function cancel(){
    serial++;thread?.terminate();thread=null;
    stop.hidden=spinner.hidden=true;
  }
  function compute(at=0){
    delete host.dataset.solution;
    cancel();
    const token=serial;
    function fail(e){
      if(signal.aborted||token!==serial)return;
      cancel();dirty=true;status.textContent=reportError(t,e);
      if(r)article.classList.add('me-stale');
    }
    try{
      if(Object.values(p).some(z=>typeof z==='number'&&!Number.isFinite(z)))throw RangeError('fem/nonfinite');
      status.textContent=t('正在装配与求解…','Assembling and solving…');
      dirty=true;
      if(r)article.classList.add('me-stale');
      stop.hidden=spinner.hidden=false;
      const url=new URL('./t-mech-worker.js',import.meta.url);
      url.search=new URL(import.meta.url).search;
      try{thread=new Worker(url,{type:'module'})}catch{throw Error('fem/worker')}
      thread.onerror=e=>{e.preventDefault();fail(Error('fem/worker'))};
      thread.onmessageerror=()=>fail(Error('fem/worker'));
      thread.onmessage=({data})=>{
        if(token!==serial||signal.aborted)return;
        if(data.error){fail(Error(data.error));return}
        try{
          thread.terminate();thread=null;stop.hidden=spinner.hidden=true;
          r=data.result;dirty=false;element=at;lastInputs={...p};
          const output=r.outputs;
          const signature=JSON.stringify({...p,n:0});
          if(history.at(-1)?.signature!==signature)history.length=0;
          if(history.at(-1)?.n!==p.n)history.push({signature,n:p.n,output});
          if(history.length>10)history.shift();
          status.textContent='';
          article.classList.remove('me-stale');
          source.textContent=sourceRef?sourceRef.name+' · r'+sourceRef.revision:t('手动参数','Manual model');
          caption.textContent='L2 · '+r.stats.free+' '+t('自由未知量','free DOFs');
          state[kind]={params:{...p},source:sourceRef};
          state.last={kind,outputs:output,source:sourceRef};
          ctx.record({title:t(...names[kind]),level:'L2',scope:t(...scope[kind]),inputs:{...p,element:at,kind,source:sourceRef},
            outputs:output,units:Object.fromEntries(metrics[kind].map(([k,,,u])=>[k,u||'1'])),solver:r.stats});
          render();host.dataset.solution=kind;
        }catch(e){fail(e)}
      };
      thread.postMessage({kind,params:{...p,element:at}});
    }catch(e){fail(e)}
  }
  function render(){
    controls.replaceChildren();
    const o=fields[kind];
    if(o)select(controls,'field',t('物理场','Field'),Object.entries(o).map(([k,v])=>[k,text(t,v)]),field,v=>{field=v;paint()});
    const toggle=(key,zh,en,get,swap)=>{
      const b=button(controls,key,t(zh,en),()=>{swap();b.setAttribute('aria-pressed',get());paint()});
      b.setAttribute('aria-pressed',get());
    };
    if(kind==='plate'){
      toggle('mesh','网格','Mesh',()=>mesh,()=>mesh=!mesh);
      toggle('gain','放大变形','Exaggerate deformation',()=>gain,()=>gain=!gain);
      button(controls,'peak',t('定位峰值','Peak element'),()=>pick(r.peakElement));
    }
    if(kind==='mode')toggle('play','演示振型','Animate mode',()=>play,()=>play=!play);
    if(kind==='beam')el(controls,'strong',t('载荷、挠曲线与内力','Loads, deflection and internal forces'));
    if(kind==='mode')el(controls,'small',t('仅显示形状','Shape only'));
    probe.replaceChildren();capture.replaceChildren();
    edit(probe,'element',t('单元位置','Element position'),element+1,v=>pick(v-1),'',[1,r.field.length,1]);
    const id=edit(probe,'index',t('选中单元','Selected element'),element+1,v=>{
      if(Number.isInteger(v)&&v>=1&&v<=r.field.length)pick(v-1);
    });
    id.min=1;id.max=r.field.length;id.step=1;
    for(const [k,zh,en,unit] of metrics[kind]){
      const x=r.outputs[k];
      if(x==null)continue;
      reading(capture,t(zh,en),x,unit);
      capture.lastChild.dataset.result=k;
    }
    paint();teaching();
  }
  function paint(){
    view?.dispose();viewer.replaceChildren();
    view=scene(viewer,r,lastInputs,{t,field,mesh,gain,play,signal,pick,hover});
    hover(null);
  }
  function hover(i){
    const j=i??element;
    view.select(j);
    const z=r.field[j],values=kind==='beam'?z.mid:z;
    readout.textContent=(i==null?t('选中','Pinned'):t('预览','Preview'))+' #'+(j+1)+' · '+
      Object.entries(values).map(([k,x])=>k+' '+fmt(x)+' '+(kind==='mode'?'':rowUnits[k]??'')).join(' · ');
  }
  function pick(i){
    element=i;
    for(const input of probe.querySelectorAll('input'))if(input.valueAsNumber!==i+1)input.value=i+1;
    hover(null);
  }
  function teaching(){
    work.replaceChildren();
    el(work,'h3',t('从单元到场','From elements to fields'));
    const tools=el(work,'div',null,'me-row');
    const steps=[['单元与自由度','Element DOFs'],['插值','Interpolation'],['局部矩阵','Local matrices'],['装配','Assembly'],['约束','Constraints'],['求解','Solve'],['后处理','Recover']];
    const page=select(tools,'step',t('步骤','Step'),steps.map((v,i)=>[i,(i+1)+' · '+t(...v)]),step,v=>{step=Number(v);explain()});
    const previous=button(tools,'previous',t('上一步','Previous'),()=>{step--;explain()});
    const next=button(tools,'next',t('下一步','Next'),()=>{step++;explain()});
    const inspect=button(tools,'trace',t('跟踪选中单元','Trace selected element'),()=>{
      if(dirty){status.textContent=t('请先求解新参数。','Solve the new parameters first.');return}
      compute(element);
    });
    const box=el(work,'div');
    const {dofs,k,global,rhs,solution,fixed,B,D,g,mass,globalM,conductivity}=r.trace;
    const title=kind==='heat'?t('温度','T'):kind==='plate'?'ux, uy':['beam','mode'].includes(kind)?'v, θ':'u';
    function explain(){
      box.replaceChildren();page.value=step;next.disabled=step===steps.length-1;previous.disabled=step===0;
      el(box,'strong','#'+(traceIndex+1)+'  ·  '+title+'  ·  DOF '+dofs.map(j=>j+1).join(', '));
      const info=(zh,en)=>el(box,'p',t(zh,en));
      const formula=text=>el(box,'p',text,'me-formula');
      const matrices=()=>el(box,'div',null,'me-matrices');
      if(step===0){
        info('节点是相邻单元共享的未知量所在。上方为本单元映射到全局方程的编号，从 1 开始。改变选点后按“跟踪选中单元”。','Nodes hold unknowns shared across elements. Above are the global equation numbers starting at one. After moving the probe, choose Trace selected element.');
        if(kind==='plate')grid(box,['i','x / mm','y / mm'],r.cells[traceIndex].map(i=>[i+1,...r.nodes[i]]));
        else grid(box,['i','x / mm'],[traceIndex,traceIndex+1].map(i=>[i+1,r.x[i]]));
      }else if(step===1){
        formula(law[kind][0]);
        info('ξ 为距左端的相对位置。三角形用面积坐标，B 把节点位移转换为单元应变。梁同时插值挠度和斜率。','ξ is fractional distance from the left end. Triangles use area coordinates. B maps nodal displacement to strain. Beams interpolate both displacement and slope.');
        if(B)matrix(matrices(),'B',B);
      }else if(step===2){
        formula(law[kind][1]);
        const m=matrices();
        if(D)matrix(m,'D',D);
        matrix(m,kind==='heat'&&p.transient?'K+C/Δt':'k',k);
        if(mass)matrix(m,kind==='heat'?'C':'M',mass);
        if(conductivity)matrix(m,'K',conductivity);
        if(g)matrix(m,'g',[g]);
      }else if(step===3){
        info('按自由度映射累加。这里抽取全局矩阵中与本单元相关的行列，相邻单元的贡献已经加在共享节点上。','Add by DOF number. This submatrix shows global rows and columns for the element, including its neighbours at shared nodes.');
        formula('K = Σ Aₑᵀ kₑ Aₑ');
        const m=matrices();matrix(m,'K',global);
        if(globalM)matrix(m,'M',globalM);
      }else if(step===4){
        formula('Kff uf = Ff − Kfc uc');
        info('已知量移到右端再消元。无本质约束的径向环由环向应变提供刚度。自由梁明确保留两个零频刚体模态。','Eliminate prescribed values after shifting their contribution to the right. Hoop strain restrains a free ring. A free beam retains two rigid zero modes.');
        if(fixed.length)grid(box,['DOF',title],fixed.map(([i,v])=>[i+1,v]));
      }else if(step===5){
        formula(kind==='mode'?'Kφ = λMφ':kind==='heat'&&p.transient?'(K+C/Δt)Tⁿ⁺¹ = fⁿ⁺¹ + CTⁿ/Δt':'Ku = F');
        const a=r.stats;
        info('下列向量按上方自由度顺序列出。静力约束处由原方程 Ku − F 求反力，模态右端为 λMφ。','Vectors follow the DOF order above. Recover reactions from the original Ku − F at restrained nodes. Modal right side is λMφ.');
        formula(a.method+' · '+a.free+' DOF'+(a.nnz!=null?' · nnz '+a.nnz+' · '+a.bytes+' B · '+a.iterations+' iter':''));
        const m=matrices();matrix(m,'f',[rhs]);matrix(m,'u',[solution]);
      }else{
        formula(law[kind][2]);
        info('检查边界值、能量与整体平衡，再细化网格。应力场用单元值，不在缺口处平滑。','Check boundaries, energy and global balance before refinement. Element stresses are not smoothed at notches.');
        link(box,t('核对推导','Inspect the derivation'),'#read/'+models[kind]);
      }
    }
    const traceIndex=element;
    explain();
    const values=details(work,t('节点和反力','Nodal values and reactions'));
    if(kind==='plate'){
      const first=r.cells[element];
      grid(values,['i','x','y','ux / mm','uy / mm'],first.map(i=>[i+1,...r.nodes[i],r.u[2*i],r.u[2*i+1]]));
      el(values,'p',t('表中为最近跟踪的三角形。','Table for the last traced triangle.'));
    }else{
      const columns=['i','x / mm',kind==='heat'?'T / °C':kind==='mode'?'φ':'u / mm'];
      if(r.rotation)columns.push('θ / rad');
      if(r.reaction)columns.push('R / N');
      if(r.reactionM)columns.push('M / N·mm');
      if(r.exact)columns.push('u* / mm');
      grid(values,columns,r.x.map((x,i)=>[i+1,x,r.u[i],...[r.rotation,r.reaction,r.reactionM,r.exact].filter(Boolean).map(a=>a[i])])).classList.add('me-table');
      if(r.history?.length>1)grid(values,['t / s','T½ / °C','T₁ / °C'],r.history).classList.add('me-table');
    }
    if(history.length>1){
      el(work,'h3',t('同工况的网格记录','Mesh history at fixed conditions'));
      const key=({bar:'end',beam:'deflection',plate:'peak',heat:'mid',tube:'maxError',mode:'freq'})[kind];
      grid(work,['n',key,t('相邻差','Change')],history.map(({n,output},i)=>[n,output[key],i?output[key]-history[i-1].output[key]:'—']));
    }
  }
  load();
  function dispose(){cancel();view?.dispose()}
  signal.addEventListener('abort',dispose,{once:true});
  return dispose;
}
