// Short in-chapter experiments. Inputs here never edit a project or its lab.
import {gear,gearProfile} from './tech-geometry.js';
import {basicPair,chainDefault,fit,frameDefault,inspectFrame,rough,stack,uncertainty} from './t-draft-engine.js';
import {drawSheet,fmt,profiles,rebuild,sheet} from './t-draft-paper.js';
import {draw,el,input,line,note,path,points,row,svg,tag,text} from './t-draft-ui.js';
import {zoneView} from './t-draft-frame.js';

const green='#26644f',blue='#365d7a',red='#913c24',pale='#dbe9e0';
const dash={'stroke-dasharray':'7 3 1 3'};
export function figure(host,lesson,{t}){
  const id=lesson.id.slice(6);
  host.classList.add('dr-figure');
  const stage=el(host,'div'),controls=row(host),value=tag(el(host,'output'),'figure-result');
  const control=(label,start,min,max,fn,step=1)=>{
    const update=v=>{
      stage.replaceChildren();
      value.textContent=fn(v);
    };
    const bar=input(controls,'figure-value',label,start,min,max,update,step,true);
    bar.parentElement.classList.add('dr-slide');update(start);
  };
  const chart=(h=190)=>svg(stage,510,h,t(...lesson.title));
  const circle=(s,x,y,r,attr={})=>draw(s,'circle',{cx:x,cy:y,r,fill:'none',stroke:green,...attr});
  function interval(s,x,low,high,y,title,color){
    const a=x(low),b=x(high);
    line(s,a,y,b,y,{stroke:color,'stroke-width':7});
    for(const p of [a,b])line(s,p,y-9,p,y+9,{stroke:color,'stroke-width':2});
    text(s,(a+b)/2,y-16,title+'   '+fmt(low)+' … '+fmt(high));
  }
  if(['f1','f2','f3'].includes(id)){
    const thermal=id==='f3',spare=id==='f1';
    control(thermal?t('轴温 / °C','Shaft / °C'):spare?t('孔上偏差 / µm','Upper bore deviation / µm'):t('轴上偏差 / µm','Upper shaft deviation / µm'),
      thermal?60:spare?30:0,thermal?20:spare?12:-20,thermal?150:spare?45:35,v=>{
        const p={...basicPair(),...thermal?{tm:v}:spare?{EI:10,ES:v,ei:-10,es:5}:{ei:v-13,es:v}};
        const r=fit(p),x=n=>252+n*4.4,s=chart();
        line(s,x(0),5,x(0),163,dash);text(s,x(0),182,'0 µm');
        interval(s,x,p.EI,p.ES,58,'D',green);
        interval(s,x,p.ES-r.hotRange[1],p.EI-r.hotRange[0],132,'d',blue);
        return (thermal?v+' °C   ·   ':'')+'G = '+r.hotRange.map(n=>fmt(n)).join(' … ')+' µm';
      });
    note(host,t('零线为 25 mm。读出孔带 D 下界与轴带 d 上界的差，再核对最小间隙。','Zero represents 25 mm. Subtract the upper shaft edge d from the lower bore edge D and check the minimum gap.'));
  }else if(id==='f4'||id==='f5'){
    const bonus=id==='f5';
    control(bonus?t('轴实测偏差 / µm','Measured shaft deviation / µm'):t('中心偏移 / µm','Centre offset / µm'),bonus?-20:14,bonus?-40:-30,bonus?0:30,v=>{
      const f={...frameDefault(),...bonus?{modifier:'M',size:25+v/1000,dx:25}:{dx:v}};
      const r=inspectFrame(f);zoneView(stage,t,f,r);
      return fmt(v)+' µm   ·   '+fmt(r.error)+(r.pass?' ≤ ':' > ')+fmt(r.allowed)+' µm';
    });
    note(host,t('左为放大的轴线与圆柱公差带，右为端视。点对应等距截面。','Magnified axis and cylindrical zone at left, end view at right. Points sample equally spaced sections.'));
  }else if(id==='f6'){
    control(t('短波振幅 / µm','Short-wave amplitude / µm'),1,0,3,v=>{
      const r=rough({a:v,w:.6,cycles:8,window:0,length:4}),s=chart();
      line(s,10,92,500,92,dash);
      path(s,points(r.z.map((z,i)=>[10+i*490/511,92-z*21])),{stroke:green,'stroke-width':2});
      return 'a = '+v+' µm   ·   Ra = '+fmt(r.ra)+' µm   ·   Rq = '+fmt(r.rq)+' µm';
    },.1);
    note(host,t('固定 0.6 µm 长波分量，观察 4 mm 长度上的未滤波高度统计。','Unfiltered height statistics over 4 mm. The long-wave amplitude stays at 0.6 µm.'));
  }else if(id==='f7'){
    control(t('平均偏差 / µm','Mean deviation / µm'),9,-18,18,v=>{
      const s=chart(),x=n=>255+10*n;
      const r=uncertainty({samples:[v-.5,v+.5].map(m=>m/1000),step:.001,uCal:.001,offset:0,angle:0,k:2,lower:-.01,upper:.01});
      interval(s,x,-10,10,57,'T',green);
      interval(s,x,v-1000*r.U,v+1000*r.U,143,'k = 2',blue);
      return v+' ± '+fmt(r.U*1000)+' µm   ·   '+({review:t('复核','Review'),accept:t('接收','Accept'),reject:t('拒收','Reject')})[r.decision];
    });
    note(host,t('下方扩展区间须完全落在上方规格区间内，方可按本例规则接收。','This example accepts only when the lower expanded interval lies wholly within the upper specification interval.'));
  }else if(id==='f8'||id==='d9'){
    control(t('垫片增量 / µm','Shim increment / µm'),0,-100,300,v=>{
      const rows=chainDefault();rows[2].L+=v/1000;rows[2].actual+=v/1000;
      const r=stack(rows,true),s=chart(),x=n=>182+650*n;
      line(s,x(0),12,x(0),180,dash);
      interval(s,x,r.min,r.max,61,'Δ',green);
      interval(s,x,r.statistical.min,r.statistical.max,145,'±3σ',blue);
      return 'ΔL = '+v+' µm   ·   80 − 50 − '+fmt(rows[2].L)+' = '+fmt(r.nominal)+' mm';
    },5);
    note(host,t('上为极限间隙，下为居中独立正态假设的区间。虚线左侧发生干涉。','Worst-case gap above, centred independent normal model below. The region left of the dashed line has interference.'));
  }else if(id==='d7'||id==='f9'){
    control(t('齿数','Tooth count'),24,18,38,z=>{
      const g=gear(2,z),s=chart(248),h=110/(z+2);
      path(s,points(gearProfile(g,6).map(([x,y])=>[255+h*x,124+h*y]),true),{fill:pale,stroke:green});
      circle(s,255,124,h*z,{stroke:red,...dash});line(s,255,124,255+h*z,124);
      text(s,430,129,'d = '+2*z+' mm');
      return 'm = 2 mm   ·   z = '+z+'   ·   dₐ = '+2*(z+2)+' mm';
    });
    note(host,t('点画线标出分度圆。直齿外齿轮采用 20° 压力角和简化齿根过渡。','The chain line is the reference circle. External spur gear with 20° pressure angle and simplified root transition.'));
  }else if(id==='d2'){
    control(t('与投影面的夹角 / °','Inclination to projection plane / °'),35,0,90,v=>{
      const s=chart(246),a=v*Math.PI/180,x=150+200*Math.cos(a),y=213-200*Math.sin(a);
      line(s,50,213,460,213,dash);line(s,150,213,x,y,{stroke:blue,'stroke-width':3});
      line(s,x,y,x,213,dash);line(s,150,213,x,213,{stroke:red,'stroke-width':5});
      text(s,76,122,'100 mm');text(s,402,233,'π');
      return v+'°   ·   L cos θ = '+fmt(100*Math.cos(a))+' mm';
    });
  }else if(id==='d10'){
    control(t('曲柄转角 / °','Crank angle / °'),60,0,360,v=>{
      const s=chart(224),a=v*Math.PI/180,r=64,l=235,c=108,y=112;
      const x=c+r*Math.cos(a),h=y-r*Math.sin(a),u=x+Math.sqrt(l*l-(h-y)**2);
      circle(s,c,y,r,{...dash});line(s,18,y,490,y,dash);
      draw(s,'rect',{x:u-29,y:y-42,width:58,height:84,fill:pale,stroke:green});
      for(const side of [-1,1])line(s,224,y+43*side,484,y+43*side);
      line(s,c,y,x,h,{stroke:red,'stroke-width':6});line(s,x,h,u,y,{stroke:blue,'stroke-width':4});
      for(const [a,b] of [[c,y],[x,h],[u,y]])circle(s,a,b,6,{fill:'white'});
      return v+'°   ·   s = '+fmt(c+r+l-u)+' mm';
    });
    note(host,t('无偏置曲柄滑块，曲柄 64 mm，连杆 235 mm。位移从右止点起算。','Inline slider-crank with a 64 mm crank and 235 mm rod. Displacement starts at the right dead centre.'));
  }else{
    const g=rebuild(profiles[({d3:'stepped',d4:'spindle',d6:'flange'})[id]||'sleeve']);
    control(t('剖切位置 / mm','Cut position / mm'),Math.round(g.length*.4),0,g.length,v=>{
      const scene=sheet(g,{x:v,heading:'727   /   '+id.toUpperCase(),labels:{front:t('主视','Front'),left:t('左视','Left'),plan:t('俯视','Top')}});
      const paper=drawSheet(document,scene);
      paper.setAttribute('aria-label',t(...lesson.title));paper.setAttribute('role','img');stage.append(paper);
      return 'x = '+v+' mm   ·   Ø '+fmt(scene.cut.d)+' / Ø '+fmt(scene.cut.b)+' mm   ·   A = '+fmt(scene.cut.area,1)+' mm²';
    });
    note(host,t('第一角画法。剖切面穿过轴肩时，取沿长度正方向的一侧。','First-angle projection. At a shoulder the section uses the positive-length side.'));
  }
}
