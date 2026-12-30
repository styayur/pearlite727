import {pair} from './i18n.js';
import {fmt} from './lab-ui.js';

// Each schematic has its own construction. No generic machine silhouette.
// Values are model geometry, the labelled hotspot is an inspection hypothesis.
export function drawing(c,p) {
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 360 205');
  svg.setAttribute('role','img');
  svg.setAttribute('aria-label',pair(...c.name)+' · '+pair(...c.part));
  function draw(tag,attributes,content){
    const el=document.createElementNS(svg.namespaceURI,tag);
    for(const [k,v] of Object.entries(attributes))el.setAttribute(k,v);
    if(content)el.textContent=content;
    svg.append(el);
  }
  const path=(d,cls='body',transform='')=>draw('path',{d,class:cls,transform});
  const ring=(r,cls='body',cx=156,cy=90)=>draw('circle',{cx,cy,r,class:cls});
  const line=(x,y,a,b,cls='line')=>path('M'+x+' '+y+'L'+a+' '+b,cls);
  let x,y,dimension;
  switch(c.id){
    case 'crank':{
      const r=12+p.diameter/19,f=p.radius/1.6;
      path('M18 '+(125-r)+'H72V43Q72 21 94 21H115V37Q115 '+(37+f)+' '+(115+f)+' '+(37+f)+
        'H201V21H229Q244 21 244 42V'+(125-r)+'H312V'+(125+r)+'H244V162H201V83H115V162H72V'+(125+r)+'H18Z');
      for(const dx of [72,115,201,244])line(dx,dx===115||dx===201?83:50,dx,153);
      line(10,125,333,125,'axis');line(90,62,225,62,'axis');
      ring(4,'bore',152,62);line(152,62,101,125,'axis');
      x=115+f*.7;y=37+f;dimension='Ø '+p.diameter+' mm   ·   R '+p.radius+' mm';break;
    }
    case 'liner':
      path('M45 27H82V161H60V45H45Z M231 27H268V45H253V161H231Z');
      path('M91 66H222V144H209V96H104V144H91Z');
      for(const dy of [72,82]){line(85,dy,228,dy);line(85,dy+3,228,dy+3)}
      for(const dx of [55,262])path('M'+dx+' 55v93','fluid');
      line(157,18,157,170,'axis');x=231;y=72;dimension='Ø '+p.bore+' mm   ·   ΔT '+p.rise+' K';break;
    case 'ring':{
      const gap=5+p.gap*6;
      ring(78,'line');path('M'+(156-gap)+' 23 A68 68 0 1 0 '+(156+gap)+' 23 l-2 14 A54 54 0 1 1 '+(158-gap)+' 37Z');
      line(156-gap,21,156+gap,21);x=156+gap;y=24;dimension='g₀ = '+fmt(p.gap)+' mm';break;
    }
    case 'valve':
      path('M139 15H173V98Q173 117 230 140L225 154H87L82 140Q139 117 139 98Z');
      path('M49 110H70L86 153H49Z M263 110H242L226 153H263Z');
      line(156,9,156,169,'axis');line(95,146,217,146,'heat');
      x=177;y=112;dimension=p.hot+' °C   ·   '+p.stem+' °C';break;
    case 'propeller':
      for(let n=0;n<4;n++)path('M147 82 Q86 50 128 18 Q151 0 197 32 Q208 47 170 79Z','body','rotate('+(90*n)+' 156 90)');
      ring(24);ring(10,'bore');x=183;y=57;dimension='v = '+fmt(p.speed)+' m/s';break;
    case 'stern':
      path('M57 31H244V59H57Z M57 121H244V149H57Z');
      path('M16 68H296V112H16Z');
      line(55,63,245,63,'fluid');line(55,117,245,117,'fluid');
      line(9,90,320,90,'axis');x=240;y=116;dimension='Ø '+p.diameter+' mm   ·   g₀ '+fmt(p.gap)+' mm';break;
    case 'tube':{
      const outer=60+Math.max(0,p.wall-p.loss)*6;
      ring(outer);ring(60,'bore');ring(60+p.wall*6,'axis');
      for(let i=0;i<12;i++)path('M156 45V35','heat','rotate('+(i*30)+' 156 90)');
      x=156+outer;y=90;dimension='Ø '+p.tube+' mm   ·   Δt '+fmt(p.loss)+' mm';break;
    }
    case 'pump':
      ring(78);ring(68,'bore');
      for(let i=0;i<7;i++)path('M147 83 Q100 51 150 25 Q117 54 164 73Z','body','rotate('+(i*360/7)+' 156 90)');
      ring(22);ring(13,'bore');x=177;y=82;dimension='A꜀ / Aₐ = '+fmt(p.area);break;
  }
  ring(6,'hotspot',x,y);line(x+6,y,303,19,'leader');
  draw('text',{x:306,y:21},'P');
  draw('text',{x:170,y:193,'text-anchor':'middle'},dimension);
  return svg;
}
