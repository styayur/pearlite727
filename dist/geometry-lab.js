import {mountLab,choice,slider,slot,status,drawing,circle,line,fmt,tr,row,action,link} from './lab-kit.js';
import {chartProbe} from './chart-probe.js';
import {say} from './phase-dictionary.js';

import {features,oriented,evaluateFeature} from './geometry-model.js';
export {features,profileStats,evaluateFeature} from './geometry-model.js';

function renderFeature(g,p,r){
  const ideal='#73877e',boundary='#1e7159',actual='#a04824';
  const angular=['round','cylinder','runout'].includes(p.kind);
  const max=Math.max(1,p.tolerance/2,...r.traces.flat().map(Math.abs));
  const scale=p.magnify==='real'?.01:(angular?35:72)/max;
  const data=[],guides=[];
  const connect=(points,trace,j)=>{
    points.forEach((v,i)=>{if(i)line(g,...points[i-1],...v,actual)});
    const name=tr(features[p.kind][0])+(r.traces.length>1?' · '+say('trace')+' '+(j+1):'');
    data.push({name,points:points.map(([x,y],i)=>[x,y,
      (angular?fmt(360*i/(trace.length-1))+'°':'#'+(i+1))+' · '+fmt(trace[i],4)+' µm'])});
  };
  function guide(points,text,key='gaugeLine'){
    guides.push({name:say(key),points:points.map(point=>[...point,text]),interpolate:()=>text});
  }
  function ring(cx,cy,radius,text,key){
    guide(Array.from({length:49},(_,i)=>[cx+radius*Math.cos(i*Math.PI/24),cy+radius*Math.sin(i*Math.PI/24)]),text,key);
  }
  const active=!r.needsDatum||p.datum;
  if(p.kind==='position'){
    if(active){
      line(g,120,130,420,130,ideal);line(g,270,7,270,245,ideal);
      circle(g,270,130,p.tolerance*scale/2,boundary);
      ring(270,130,p.tolerance*scale/2,'Ø '+p.tolerance+' µm');
      line(g,270,130,270+p.a*scale,130-p.b*scale,actual);
    }
    circle(g,270+p.a*scale,130-p.b*scale,4,actual,true);
    data.push({name:tr(features[p.kind][0]),points:[[270+p.a*scale,130-p.b*scale,'Δx = '+p.a+' µm · Δy = '+p.b+' µm']]});
  }else if(angular){
    const R=p.magnify==='real'?100:81;
    if(active){
      circle(g,270,126,R,ideal);
      ring(270,126,R,'0 µm','ideal');
      for(const side of [-1,1]){
        circle(g,270,126,R+side*p.tolerance*scale/2,boundary);
        ring(270,126,R+side*p.tolerance*scale/2,side*p.tolerance/2+' µm');
      }
    }
    for(const [j,trace] of r.traces.entries())connect(trace.map((v,i)=>{
      const angle=2*Math.PI*i/(trace.length-1);
      return [270+(R+scale*v)*Math.cos(angle),126+(R+scale*v)*Math.sin(angle)];
    }),trace,j);
    if(p.kind==='runout'&&p.datum)line(g,270,126,270+R+p.a*scale,126,actual);
  }else{
    const flat=p.kind==='flat',rough=p.kind==='rough',perp=p.kind==='perpendicular';
    const values=r.traces.flat(),mid=rough?0:(Math.min(...values)+Math.max(...values))/2;
    const xy=(u,v,z)=>perp?[270+scale*z,220-195*u]:
      [52+u*(flat?330:430)+(flat?v*80:0),130-scale*z+(flat?(v-.5)*66:0)];
    for(const v of flat?[0,1]:[0]){
      line(g,...xy(0,v,0),...xy(1,v,0),ideal);
      guide([xy(0,v,0),xy(1,v,0)],'0 µm','ideal');
      if(!rough&&active)for(const side of [-1,1]){
        const z=mid+side*p.tolerance/2;
        line(g,...xy(0,v,z),...xy(1,v,z),boundary);
        guide([xy(0,v,z),xy(1,v,z)],fmt(z,4)+' µm');
        if(flat)line(g,...xy(v,0,z),...xy(v,1,z),boundary);
      }
    }
    if(p.datum&&r.needsDatum){
      line(g,25,232,506,232);g.fillStyle=boundary;g.fillText('A',12,235);
    }
    r.traces.forEach((trace,j)=>connect(trace.map((z,i)=>xy(i/(trace.length-1),j/8,z)),trace,j));
  }
  chartProbe(g.canvas,{series:[...data,...guides],scope:p.kind==='rough'?'heights':'shapes',
    source:'Pearlite727 · geometry-model.js'});
}

export function geometryLab(host){
  const p={kind:'straight',a:12,b:5,tolerance:25,datum:false,magnify:'auto'};
  return mountLab(host,refresh=>{
    const head=row(host);
    const type=choice(head,"评价项目",Object.entries(features).map(([id,[n]])=>[id,n]),p.kind,v=>{
      p.kind=v;p.datum=false;refresh();
    });
    type.id='feature';
    choice(head,"偏差显示",[['auto',"自动放大示意"],['real',"同尺度 · 10 px/mm"]],p.magnify,v=>{p.magnify=v;update()});
    if(oriented.includes(p.kind))action(head,p.datum?"撤去基准":"建立基准",()=>{
      p.datum=!p.datum;refresh();
    }).id='datum';
    const plot=slot(host),result=status(host),form=slot(host,'lab-fields'),note=slot(host,'lab-note');
    const params={
      straight:["弓高"],flat:["中心至角点高度差的一半"],
      cylinder:["三叶振幅","两端半径差"],
      round:["三叶振幅"],position:['Δx','Δy'],runout:["偏心量"],
      rough:["长周期振幅","短周期振幅"]
    }[p.kind]??["全长倾斜差","形状波动"];
    function add(key,title,max){
      slider(form,title,0,max,1,p[key],v=>{p[key]=v;update()},'µm').name=key;
    }
    add('a',params[0],40);if(params[1])add('b',params[1],40);
    add('tolerance',p.kind==='rough'?"Ra 上限":"公差带总宽或直径",100);
    function update(){
      const r=evaluateFeature(p);
      plot.replaceChildren();renderFeature(drawing(plot,features[p.kind][0],255),p,r);
      result.textContent=(r.stats?'Ra = '+fmt(r.stats.Ra)+' µm · Rq = '+fmt(r.stats.Rq):
        tr("所需公差")+' '+fmt(r.required))+' µm · '+
        tr(r.pass===null?"请先建立基准":r.pass?"合格":"不合格");
      note.textContent=tr(features[p.kind][1])+' '+tr("棕色为采样，灰色为理想几何，绿色为公差边界。数值按微米计算，绘图使用逻辑像素。");
    }
    update();link(row(host),'measurement',"动手测量");
  });
}
