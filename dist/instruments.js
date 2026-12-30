import {divisions,scale,circleThrough,gauge,summarize,seeded} from './metrology.js';
import {mountLab,choice,action,row,slider,slot,status,drawing,circle,line,fmt,tr,link} from './lab-kit.js';
import {chartProbe} from './chart-probe.js';
import {say} from './phase-dictionary.js';

export const names={caliper:"游标卡尺",micrometer:"外径千分尺",
 dial:"百分表",plug:"塞规",ring:"环规",cmm:"三坐标 · 定高截圆"};
const tips={
 caliper:"合拢量爪校零，夹住外圆。主尺取游标零线左侧的整毫米，加上重合格数乘 0.05 mm。",
 micrometer:"合拢测砧调零，用棘轮接触。套筒读至半毫米，再加微分筒基线格数乘 0.01 mm。",
 dial:"先在 20 mm 量块上预压调零。换工件后读相对位移，顺时针为正，每格 0.01 mm。",
 plug:"通端按最小孔径，止端按最大孔径。理想检验要求通端通过、止端不通过。",
 ring:"通端按最大轴径，止端按最小轴径。忽略量规制造公差和磨损，按工件极限含等号判定。",
 cmm:"建立坐标系，在 Z = 5 mm 逐点触测外圆。三个已补偿测头半径的点确定截面圆，不能据此评定圆柱度。"};
const settings={caliper:150,micrometer:70,dial:60,cmm:12,plug:10,ring:10};
const units=' mm';

export function contactReading(tool,offset,trial,zeroed){
  if(!Object.hasOwn(divisions,tool)||!Number.isFinite(offset)||Math.abs(offset)>200||
      !Number.isInteger(trial)||trial<0)throw RangeError('contact');
  const step=divisions[tool],bias=zeroed?0:step*2;
  const random=seeded((727+Math.imul(trial,2654435761))>>>0);
  const error=()=>step*(random()+random()-1)*1.5;
  const nominal=20+offset/1000;
  if(tool==='cmm'){
    const points=[0,2,4].map(i=>{
      const a=i*Math.PI/3;
      return [12+Math.cos(a)*nominal/2+error(),12+Math.sin(a)*nominal/2+error()].map(v=>+v.toFixed(3));
    });
    const fit=circleThrough(points);
    return {...scale(tool,fit.diameter),points,fit};
  }
  return scale(tool,(tool==='dial'?nominal-20:nominal)+error()+bias);
}

function markings(g,tool,read,contacts,loaded){
  const dark='#315a4b',copper='#9b4820';
  let avoid;
  const series=[];
  function points(key){
    const points=[];
    series.push({name:say(key),points,scatter:true});
    return points;
  }
  g.fillStyle=dark;g.textAlign='center';
  g.font='20px system-ui';g.lineWidth=2;
  if(tool==='dial'){
    const dial=points('dial');
    circle(g,270,103,90,dark);
    for(let j=-50;j<50;j++){
      const a=Math.PI*j/50;
      const xy=r=>[270+Math.sin(a)*r,103-Math.cos(a)*r];
      line(g,...xy(j%5?83:76),...xy(88));
      dial.push([...xy(82),j+' × 0.01 = '+fmt(j*.01)+' mm']);
      if(j%10===0)g.fillText(j,...xy(59));
    }
    const angle=read.reading*2*Math.PI;
    const needle=r=>[270+Math.sin(angle)*r,103-Math.cos(angle)*r];
    // Leave a gap for the dial numerals, including a negative reading.
    avoid=needle(82);
    line(g,270,103,...needle(43),copper);
    line(g,...needle(73),...avoid,copper);
    circle(g,270,103,4,copper,true);
    g.fillText('0.01 mm/div',94,100);
  }else if(tool==='caliper'){
    const main=points('main'),fine=points('vernier');
    line(g,25,83,515,83);
    for(let i=-2;i<=21;i++){
      if(read.main+i<0)continue;
      const x=68+20*i;
      const major=i%5===0;
      line(g,x,83,x,major?53:63);
      // Keep the main reading labelled even on narrow screens. Each minor
      // division is still drawn and independently accessible in the probe.
      if(major)g.fillText(fmt(read.main+i),x,43);
      main.push([x,70,fmt(read.main+i)+' mm']);
    }
    const start=68+read.tick;
    avoid=[68+read.tick*20,87];
    line(g,start,91,start+380,91,copper);
    for(let j=0;j<=20;j++){
      const x=start+j*19;
      line(g,x,91,x,j%5?114:126,copper);
      if(j===read.tick){
        g.save();
        g.lineWidth=3.6;
        line(g,x,63,x,114,copper);
        g.restore();
      }
      fine.push([x,105,j+' × 0.05 = '+fmt(j*.05)+' mm']);
      if(j%5===0)g.fillText(j,x,149);
    }
    g.fillText('20 × 0.95 mm',266,181);
  }else if(tool==='micrometer'){
    const main=points('spindle'),fine=points('thimble');
    const x=266+read.tick*40/50;
    avoid=[x+65,100];
    line(g,40,100,x+43,100);
    for(let i=0;i<6;i++){
      const value=read.main-i*.5,u=266-i*40;
      if(value<0)break;
      line(g,u,100,u,value%1?129:72);
      main.unshift([u,value%1?115:85,fmt(value)+' mm']);
      g.fillText(fmt(value),u-(i===0?19:0),value%1?151:62);
    }
    line(g,x,8,x,192,copper);
    for(let i=-4;i<=4;i++){
      const y=100+i*21;
      line(g,x,y,x+40,y,copper);
      const n=(read.tick-i+50)%50;
      g.fillStyle=i?dark:copper;
      g.fillText(n,x+65,y+7);
      fine.unshift([x+23,y,n+' × 0.01 = '+fmt(n*.01)+' mm']);
    }
    g.fillText('0.5 mm / 50',456,181);
  }else if(tool==='cmm'){
    const data=points('sampleNo');
    if(!contacts)data.push([125,185,'X = 0 · Y = 0 · Z = 5 mm']);
    line(g,125,185,125,9);line(g,125,185,487,185);
    g.fillText('Y',106,23);g.fillText('X',496,182);
    if(loaded)circle(g,221,89,80,'#91a49d');
    for(const [x,y] of read.points?.slice(0,contacts)??[]){
      circle(g,125+x*8,185-y*8,5,copper,true);
      data.push([125+x*8,185-y*8,'X = '+x+' · Y = '+y+' · Z = 5 mm']);
    }
    if(contacts===3)circle(g,125+read.fit.x*8,185-read.fit.y*8,read.fit.diameter*4,dark);
    g.fillText('Z = 5 mm',419,37);
  }
  chartProbe(g.canvas,{series,avoid,scope:tool==='cmm'?'cmm':'contact',source:'Pearlite727 · metrology.js'});
}
function gaugeSketch(g,plug,actual,stage,check){
  const size=80+(actual-20)*75;
  g.font='19px system-ui';g.textAlign='center';g.lineWidth=2;
  const series=[];
  for(const [i,pass] of [check.go,check.noGo].entries()){
    const x=140+i*260;
    const limit=(plug?i:1-i)*.04+19.98;
    const r=80+(limit-20)*75;
    circle(g,x,96,plug?size:r,'#346655');
    if(stage>i)circle(g,x+(pass?0:28),96,plug?r:size,'#a5502b',true);
    g.fillStyle='#263f36';g.fillText((i?'NO-GO ':'GO ')+fmt(limit)+' mm',x,195);
    const name=i?'NO-GO':'GO';
    const value=fmt(limit)+' mm'+(stage>i?' · '+tr(pass?"通过":"不通过"):'');
    series.push({name,points:[[x-r,96,value],[x+r,96,value]],interpolate:()=>value});
  }
  chartProbe(g.canvas,{series,scope:'gauge',source:'Pearlite727 · metrology.js'});
}

export function instruments(host){
  let tool='caliper',offset=settings[tool],zeroed=false,loaded=false,stage=0,reads=[],checked=false;
  const reset=()=>{loaded=false;stage=0;reads=[];checked=false};
  return mountLab(host,refresh=>{
    const cmm=tool==='cmm',limit=['ring','plug'].includes(tool),dial=tool==='dial';
    const step=divisions[tool],actual=20+offset/1000;
    const measured=dial?offset/1000:actual;
    const head=row(host);
    choice(head,"选择量具",Object.entries(names),tool,v=>{
      tool=v;offset=settings[v];zeroed=false;reset();refresh();
    }).id='instrument';
    link(head,'fits',"检查配合");
    const instruction=slot(host,'lab-note');
    instruction.textContent=tr(tips[tool]);
    const box=slot(host);
    const controls=row(host);
    const feedback=status(host);
    const history=slot(host,'lab-note');
    const valid=limit?gauge(tool,actual,19.98,20.02):null;
    const read=limit?null:contactReading(tool,offset,reads.length,zeroed);
    const complete=stage===(limit?2:cmm?3:1);
    const zero=action(controls,limit?"核对极限":cmm?"建立坐标系":dial?"预压调零":"闭合调零",()=>{
      zeroed=true;reset();refresh();
    });
    zero.id='zero';zero.disabled=loaded||zeroed;
    const load=action(controls,loaded?"取下工件":"装入工件",()=>{
      loaded=!loaded;stage=0;checked=false;refresh();
    });
    load.id='load-part';load.disabled=!zeroed&&(limit||cmm);
    const touch=action(controls,limit?(stage===0?"试通端":"试止端"):
      cmm?"触测一点":dial?"测头接触":tool==='micrometer'?"棘轮夹持":"轻合量爪",()=>{
      checked=false;stage++;refresh();
    });
    touch.id='contact';touch.disabled=!loaded||complete;
    const record=action(controls,limit?"记录判定":"记录并松开",()=>{
      reads.push(limit?valid.pass:read.reading);stage=0;checked=true;refresh();
    });
    record.disabled=!complete;record.id='record';
    const g=drawing(box,names[tool]);
    if(limit){
      gaugeSketch(g,tool==='plug',actual,stage,valid);
      const passes=v=>tr(v?"通过":"不通过");
      feedback.textContent='19.980 … 20.020 mm · '+(stage||checked?'GO '+passes(valid.go):'')+
        (complete||checked?' · NO-GO '+passes(valid.noGo)+' · '+tr(valid.pass?"合格":"不合格"):'');
      history.textContent=tr("检验次数")+' '+reads.length+' · '+tr("量规只判断能否通过，不输出尺寸。");
    }else{
      const reference=scale(tool,zeroed?0:2*step);
      markings(g,tool,stage?read:reference,stage,loaded);
      const value=stage?read:reference;
      feedback.textContent=tr("分度或显示步长")+' '+step+' mm · '+
        tr(cmm?(zeroed?"坐标系已建立":"请先建立坐标系"):zeroed?"已校零":"未校零，有两格零偏");
      if(cmm&&stage)feedback.textContent+='\n'+read.points.slice(0,stage).map(([x,y])=>'('+x+', '+y+', 5)').join(' ');
      if(complete||(!loaded&&!cmm)){
        feedback.textContent+='\n'+(dial?'Δ = ':cmm?'Ø = ':fmt(value.main)+' + '+value.tick+' × '+step+' = ')+fmt(value.reading)+units;
      }else if(!stage&&loaded)feedback.textContent+=' · '+tr("等待接触");
      if(!limit&&reads.length){
        const s=summarize(reads,step);
        history.textContent='n = '+reads.length+' · '+reads.slice(-6).map(v=>fmt(v)).join(' / ')+' mm\n'+
          tr("均值")+' '+fmt(s.mean,5)+' mm · '+tr("均值误差")+' '+fmt((s.mean-measured)*1000,2)+' µm\n'+
          (s.uc===null?tr("再测一次才能估计重复性。"):'uA = '+fmt(s.uA*1000,2)+' µm · uB = '+fmt(s.uB*1000,2)+' µm · uc = '+fmt(s.uc*1000,2)+' µm');
      }
      const note=slot(host,'lab-note');
      note.textContent=tr("假定均值重复性与独立读数分辨力分量。uA = s/√n，uB = 分度/√12，合成取平方和开方。未含零偏与校准。");
    }
    const adjust=slider(host,limit?"相对 20 mm 的实际偏差":"更换试件 · 相对 20 mm 的偏差",-200,200,1,offset,n=>{offset=n},'µm');
    adjust.disabled=loaded;
    adjust.onchange=()=>{reset();refresh()};
    action(row(host),"清除读数并重新调零",()=>{zeroed=false;reset();refresh()});
  });
}
