import {fmt} from './lab-ui.js';
import {bores,stationAt} from './continuity-geometry.js';
import {name,t} from './continuity-terms.js';

export const escape=text=>String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const n=x=>fmt(x,4);
export function sectionData(item,state,station=50){
  const g=state?.geometry;
  const [length,height,width]=g?.box??item.size.map(v=>v*10);
  const bore=g&&bores.includes(g.kind),base=g?.kind==='base';
  const probe=g&&!(!g.d0&&bore);
  const local=probe?stationAt(g,station):height;
  const kind=g?name(g.kind):name('stock');
  const actual=probe?(base?'H ':'Ø ')+n(local)+' mm':height.toFixed(2)+' mm';
  const gap=state?.service?.hotGap??state?.fit?.coldGap;
  return {g,length,height,width,bore,base,probe,local,kind,actual,gap};
}
// Fixed longitudinal scale on screen. Dimension labels, never pixel distances,
// carry numeric meaning. Station is measured from the shoulder, if present.
export function diagram(item,state,station=50,token='ct'){
  const {g,length,height,width,bore,base,probe,local,kind,actual,gap}=sectionData(item,state,station);
  const start=26,end=334,mid=100;
  const joint=start+(end-start)*(g?.land??0)/length;
  const x=joint+(end-joint)*station/100;
  const d0=(g?.d0??height)*44/height,d1=(g?.d1??height)*44/height;
  const y=probe?44*local/height:44;
  const label=[item.id,kind,'L '+n(length)+' mm',actual,probe?station+'%':''].join(' · ');
  const path=(d,stroke='#284940',fill='none',more='')=>'<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="1.35" '+more+'/>';
  const line=(x,y,u,v,color,extra)=>path('M'+x+' '+y+' L'+u+' '+v,color,'none',extra);
  const text=(x,y,value,align='middle',color='#243632')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+align+'" fill="'+color+'">'+escape(value)+'</text>';
  const rect=(a,b,w,h)=>'M'+a+' '+b+'h'+w+'v'+h+'h-'+w+'Z';
  const shape=!g||bore?rect(start,mid-44,end-start,88):
    'M'+joint+' '+(mid-d0)+'L'+end+' '+(mid-d1)+'V'+(mid+d1)+'L'+joint+' '+(mid+d0)+
    (g.land?'V144H26V56H'+joint:'')+'Z';
  const cavity=bore&&g.d0?'M26 '+(mid-d0)+'L334 '+(mid-d1)+'V'+(mid+d1)+'L26 '+(mid+d0)+'Z':'';
  const fill='url(#'+token+')';
  let content=path(shape+' '+cavity,'#264b43',fill,'fill-rule="evenodd"');
  if(state?.fit){
    const stop=end-(end-start)*Math.min(state.fit.mate.length/length,1);
    const spacing=gap<=0?-4:5;
    const blocked=gap<=0;
    for(const a of [28,mid+Math.max(d0,d1)+spacing]){
      const size=a===28?mid-Math.max(d0,d1)-28-spacing:172-a;
      content+=path(rect(stop,a,end-stop,size),blocked?'#952813':'#825333',blocked?'#edcab6':'#e9d7b7');
      if(blocked)content+=line(stop,a===28?a+size: a,end,a===28?a+size:a,'#7b1e10','stroke-dasharray="4 3"');
    }
  }
  content+=line(start-12,mid,end+12,mid,'#526a63','stroke-dasharray="12 3 2 3"');
  content+=line(start,20,end,20)+line(start,14,start,49)+line(end,14,end,49);
  content+=text(180,15,'L '+n(length)+' mm');
  if(g?.land)content+=text(26,164,'Ø '+n(g.shoulder),'start');
  if(probe){
    content+=line(x,mid-y-5,x,mid+y+5,'#993b24');
    for(const yy of [mid-y,mid+y])content+='<circle cx="'+x+'" cy="'+yy+'" r="3.2" fill="#993b24"/>';
  }
  const secondary=gap!=null?'Δ '+n(gap)+' µm':g?.outer?'Ø '+n(g.outer):base||g?.width?'W '+n(width):'';
  content+=text(start,193,probe?station+'% · '+actual:actual,'start','#8a3624')+text(end,193,secondary,'end');
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 204" role="img" aria-label="'+escape(label)+
    '" font-family="Segoe UI, sans-serif" font-size="14"><title>'+escape(label)+'</title><defs><pattern id="'+token+
    '" width="7" height="7" patternUnits="userSpaceOnUse"><rect width="7" height="7" fill="#d7e6dd"/>'+
    path('M0 7L7 0','#8ca99b','none')+'</pattern></defs>'+content+'</svg>';
}
export const stationFrom=(g,percentage)=>Math.max(0,Math.min(100,Math.round(
  ((percentage*360-26)/308*g.length-(g.land??0))/(g.length-(g.land??0))*100)));
export function legend(state){
  const g=state?.geometry;
  if(!g)return t('原料外包络，尺寸单位 mm。','Stock envelope in mm.');
  const parts=[t('斜线为实体，红线为测点。按标注读数。','Hatching shows metal. The probe line marks the station. Use labels for scale.')];
  if(g.kind==='gear')parts.push(t('分度圆等效环，未建齿廓。','Equivalent pitch ring. Teeth omitted.'));
  if(g.land)parts.push(t('位置从轴肩右侧起算。','Positions start at the shoulder.'));
  if(state.fit)parts.push(t('上下色块为孔件，间隙或干涉放大。Δ 为','Outer blocks show the mate. Gap or interference exaggerated. Δ is')+
    ' '+name(state.service?'running':'clearance'));
  return parts.join(' ');
}
