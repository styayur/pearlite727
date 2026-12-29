import {fit,chain} from './metrology.js';
import {mountLab,choice,slider,slot,status,drawing,circle,line,fmt,tr,row,link} from './lab-kit.js';
import {chartProbe} from './chart-probe.js';
import {say} from './phase-dictionary.js';
export const fits={clearance:"间隙配合",transition:"过渡配合",interference:"过盈配合"};
const grades=[6,7,8].map(g=>[g,'IT'+g]);
const green='#316451',brown='#9c4f29';

function zones(g,p,r){
  const y=v=>114-v*1.18;
  const series=[];
  g.fillStyle=green;g.fillText('µm',4,22);
  line(g,16,y(0),298,y(0),'#59645e');g.fillText('0',0,118);
  for(const [x,part,actual,name,color] of [[46,r.hole,p.holeActual,'D',green],[182,r.shaft,p.shaftActual,'d',brown]]){
    g.fillStyle=color;
    g.fillRect(x,y(part.hi),90,part.width*1.18);
    g.fillText(name+'  '+part.hi,x,y(part.hi)-7);
    g.fillText(part.lo,x,y(part.lo)+17);
    line(g,x-8,y(actual),x+99,y(actual),'#191f20');
    circle(g,x-8,y(actual),3.5,'#171e1a',true);
    const keys=name==='D'?['ES','EI']:['es','ei'];
    for(const [title,v] of [[keys[0],part.hi],[keys[1],part.lo],[say('actual'),actual]]){
      const read=title+' = '+v+' µm · '+fmt(p.basic+v/1000)+' mm';
      series.push({name:name+' · T = '+part.width+' µm',points:[[x-8,y(v),read],[x+99,y(v),read]],interpolate:()=>read});
    }
  }
  const radius=68*p.basic/25;
  circle(g,418,112,radius+p.shaftActual*.28,brown,true);
  g.lineWidth=3;
  circle(g,418,112,radius+p.holeActual*.28,green);
  g.lineWidth=1.6;
  g.fillStyle=green;g.fillText('D − d = '+r.gap+' µm',352,234);
  const read='D − d = '+r.gap+' µm';
  series.push({name:say('gap'),points:[[418-radius,112,read],[418+radius,112,read]],interpolate:()=>read});
  chartProbe(g.canvas,{series,scope:'hFit',source:'Pearlite727 · metrology.js · IT6/7/8'});
}

function stack(g,p,limits){
  const y=52,x=25,k=15;
  const values=[p.basic,p.basic-p.spacer,p.basic-p.spacer-p.bearing];
  g.fillStyle=green;
  line(g,x,y,x+k*p.basic,y);
  for(const [i,v] of [0,...values].entries()){
    line(g,x+k*v,y-16,x+k*v,y+14);
    g.fillText(['0','A','A−B','X'][i],x+k*v-4,i===3?87:29);
  }
  g.fillStyle=brown;
  g.fillRect(x+k*values[1],y+3,k*p.spacer,9);
  g.fillRect(x+k*values[2],y+3,k*p.bearing,9);
  g.fillText('X = A − B − C     '+fmt(limits.min)+' … '+fmt(limits.max)+' mm',98,115);
  const series=values.map((v,i)=>({name:['A','A − B','X = A − B − C'][i],points:[[x+k*v,y,v+' mm']]}));
  chartProbe(g.canvas,{series,scope:'chain',source:'Pearlite727 · metrology.js'});
}
export function fitsLab(host){
  const p={basic:20,basis:'H',holeGrade:'7',shaftGrade:'6',offset:-5,holeActual:10,shaftActual:-8,spacer:8,bearing:7};
  return mountLab(host,()=>{
    const head=row(host);
    const form=slot(host,'lab-fields');
    const viz=slot(host);
    const result=status(host);
    const assembly=slot(host,'lab-fields');
    const chainBox=slot(host);
    const chainForm=slot(host,'lab-fields');
    const numbers=slot(host,'lab-note');
    const choose=(key,title,list)=>choice(head,title,list,p[key],v=>{p[key]=v;update()});
    choose('basis',"基准制",[['H',"基孔 H"],['h',"基轴 h"]]);
    choose('holeGrade',"孔公差",grades);
    choose('shaftGrade',"轴公差",grades);
    function adjust(parent,key,title,min,max,unit='µm'){
      const input=slider(parent,title,min,max,1,p[key],v=>{p[key]=v;update()},unit);
      input.name=key;
      return input;
    }
    adjust(form,'basic',"基本尺寸",19,30,'mm');
    adjust(form,'offset',"非基准件偏移 · H 调 es，h 调 EI",-40,40);
    adjust(assembly,'holeActual',"实际孔偏差",-75,75);
    adjust(assembly,'shaftActual',"实际轴偏差",-75,75);
    adjust(chainForm,'spacer',"尺寸链 B · 隔套 ±0.02 mm",5,9,'mm');
    adjust(chainForm,'bearing',"尺寸链 C · 轴承 ±0.01 mm",5,9,'mm');
    function update(){
      const r=fit(p);
      viz.replaceChildren();chainBox.replaceChildren();
      zones(drawing(viz,"公差带与装配截面",245),p,r);
      const part=(name,obj)=>name+' '+fmt(obj.min)+' … '+fmt(obj.max)+' mm  ('+obj.lo+' / '+obj.hi+' µm, T = '+obj.width+' µm) · '+
        fmt(obj.size)+' mm '+tr(obj.pass?"合格":"超差");
      result.textContent=[
        tr(fits[r.type])+' · '+tr("带符号间隙")+' '+r.min+' … '+r.max+' µm · '+
          tr("过盈量")+' '+Math.max(0,-r.max)+' … '+Math.max(0,-r.min)+' µm',
        part('D (EI/ES)',r.hole),part('d (ei/es)',r.shaft),
        tr("实际装配")+' '+r.gap+' µm · '+tr(r.gap>0?"有间隙":r.gap<0?"需过盈装配":"恰好重合"),
        tr("黑线为实际偏差，绿圈为孔，棕色为轴。尺寸偏差放大，仅示意。")
      ].join('\n');
      const chainLimits=chain([{...r.hole,sign:1},
        {sign:-1,min:p.spacer-.02,max:p.spacer+.02},{sign:-1,min:p.bearing-.01,max:p.bearing+.01}]);
      stack(drawing(chainBox,"轴向尺寸链",128),p,chainLimits);
      numbers.textContent=tr("独立轴向示例，槽长 A 借用孔的极限尺寸。最小余量用最短槽减最长两件。")+'\n'+
        tr("仅取大于 18 至 30 mm 的三个等级示例。H 下偏差为零，h 上偏差为零。另一件的带位置自由设定，无标准代号。");
    }
    update();link(row(host),'precision',"试制一批");
  });
}
