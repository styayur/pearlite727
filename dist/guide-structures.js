import { control, element, select } from './guide-plot.js';

const palette = { host:'#748e99', center:'#b87951', solute:'#ae5c38', ferrite:'#b7cbd2', cementite:'#804322', gamma:'#8fbdb6' };
const models = {
  bcc:['BCC · 体心立方','八个角点围着一个体心。铜色用来标出体心位置，所有球代表同一种原子。'],
  delta:['δ 铁 · 体心立方','高温 δ 铁与低温 α 铁同属 BCC。体心和角点是同种原子。'],
  fcc:['FCC · 面心立方','六个面各有一个面心原子，晶胞内部没有体心原子。高亮表示面心位置。'],
  hcp:['HCP · 密排六方','上、下两层 A 的位置对齐，中间的 B 层错开。转动六棱柱，观察中间三颗原子的位置。'],
  substitution:['置换固溶体','铜色原子替代了一颗基体原子，占据正常晶格位置。颜色仅区分类别。'],
  interstitial:['间隙固溶体','小的铜色球位于 FCC 晶胞的八面体间隙，可类比奥氏体中的碳。此图未按碳浓度或原子半径配比。'],
  compound:['渗碳体 · Fe₃C','浅灰表示铁，深铜色表示碳。每三颗铁对应一颗碳；数比示意没有给出正交晶胞的原子坐标。'],
};
export function crystalGeometry(kind) {
  const sites=[], edges=[];
  const add=(x,y,z,color=palette.host,r=8)=>sites.push({xyz:[x,y,z],color,r});
  if (kind==='compound') {
    [-1.5,-.5,.5].forEach(x=>add(x,0,0));
    add(1.5,0,0,palette.solute,6);
  } else if (kind==='hcp') {
    // Unit nearest-neighbour spacing, ideal close-packed height. The middle layer occupies alternating holes.
    const height=Math.sqrt(8/3)/2;
    for (const z of [-height,height]) {
      add(0,0,z);
      for(let i=0;i<6;i++) {
        const a=i*Math.PI/3, b=(i+1)*Math.PI/3;
        const p=[Math.cos(a),Math.sin(a),z];
        add(...p);
        edges.push([p,[Math.cos(b),Math.sin(b),z]]);
        if(z<0) edges.push([p,[p[0],p[1],height]]);
        if(z<0 && i%2===0) add(Math.cos(a+Math.PI/6)/Math.sqrt(3),Math.sin(a+Math.PI/6)/Math.sqrt(3),0,palette.center);
      }
    }
  } else {
    for (const x of [-1,1]) for (const y of [-1,1]) for (const z of [-1,1]) {
      add(x,y,z);
      if(x<0)edges.push([[x,y,z],[1,y,z]]);
      if(y<0)edges.push([[x,y,z],[x,1,z]]);
      if(z<0)edges.push([[x,y,z],[x,y,1]]);
    }
    if (kind==='bcc' || kind==='delta') add(0,0,0,palette.center);
    else {
      for (const v of [-1,1]) {
        const color = kind==='fcc'?palette.center:palette.host;
        add(v,0,0,color); add(0,v,0,color); add(0,0,v,kind==='substitution'&&v===1?palette.solute:color);
      }
      if (kind==='interstitial') add(0,0,0,palette.solute,4.5);
    }
  }
  return {sites,edges};
}
function lattice(host,entry) {
  const choices = Object.keys(models).filter(id => entry==='solution'||entry==='compound' ? ['substitution','interstitial','compound'].includes(id) : ['bcc','fcc','hcp','delta'].includes(id));
  let kind=({solution:'substitution',lattice:'bcc'})[entry]??entry;
  let angle=32;
  select(host,'选择结构',choices.map(id=>[id,models[id][0]]),kind,v=>{kind=v;draw();});
  const picture=element(host,'div','','pg-lattice');
  const rotation=control(host,'绕竖轴旋转',0,360,1,angle,v=>{angle=v;draw();});
  const note=element(host,'figcaption');
  function draw() {
    const {sites,edges}=crystalGeometry(kind);
    const a=angle*Math.PI/180;
    const project=([x,y,z])=>{
      const side=x*Math.cos(a)-y*Math.sin(a), depth=x*Math.sin(a)+y*Math.cos(a);
      return [175+side*48,104-z*44+depth*18, depth*.92+z*.38];
    };
    const lines=edges.map(([from,to])=>{
      const p=project(from), q=project(to);
      return '<line x1="'+p[0]+'" y1="'+p[1]+'" x2="'+q[0]+'" y2="'+q[1]+'"/>';
    });
    const atoms=sites.map(s=>({...s,p:project(s.xyz)})).sort((a,b)=>a.p[2]-b.p[2]).map(s=>
      '<circle cx="'+s.p[0]+'" cy="'+s.p[1]+'" r="'+s.r+'" fill="'+s.color+'"/>');
    picture.innerHTML='<svg viewBox="0 0 350 200" role="img" aria-label="'+models[kind][0]+' 示意"><g stroke="#99a4a5" stroke-width="1.3">'+lines.join('')+'</g><g stroke="#fff9ed" stroke-width="1.2">'+atoms.join('')+'</g></svg>';
    note.textContent=models[kind][1];
    rotation.update(angle,angle+'°');
  }
  draw();
}

function microstructure(host,kind) {
  const pearlite=kind==='pearlite';
  let mode='all';
  const options=pearlite?[['all','完整珠光体团'],['alpha','突出铁素体'],['cementite','突出渗碳体']]:
    [['all','共晶刚形成'],['cold','缓冷至共析温度以下']];
  select(host,pearlite?'选择观察相':'选择冷却阶段',options,mode,v=>{mode=v;draw();});
  const diagram=element(host,'div','','pg-micro');
  const key=element(host,'div','','pg-phase-key');
  const caption=element(host,'figcaption');
  element(host,'small','程序绘制的组织示意，层片间距与面积均未标定。');
  function draw() {
    // One curved colony. Adjacent lamellae follow a common field, taper
    // locally and sometimes terminate. No size or volume fraction is encoded.
    const bands=Array.from({length:41},(_,i)=>{
      const x=i*11-55+1.7*Math.sin(i*1.7);
      const edge=(y,side)=>{
        const center=x+.19*y+12*Math.sin(y/41+x/98)+1.7*Math.sin(y/12+i*.74);
        return (center+side*(1.4+.48*Math.sin(y/25+i*3))).toFixed(2)+' '+y;
      };
      const ys=Array.from({length:i%9===4?16:31},(_,k)=>k*6-10);
      return '<path d="M'+ys.map(y=>edge(y,1)).join('L')+'L'+ys.reverse().map(y=>edge(y,-1)).join('L')+'Z"/>';
    }).join('');
    let drawing;
    if(pearlite) {
      const base=mode==='cementite'?'#eeeae1':palette.ferrite;
      const accent=mode==='alpha'?'#ddd9d0':palette.cementite;
      drawing='<rect width="350" height="155" fill="'+base+'"/><g fill="'+accent+'">'+bands+'</g>';
      caption.textContent=({all:'浅蓝灰为铁素体，褐线为渗碳体。两相交替形成一个层片团。',alpha:'浅蓝灰区域为贫碳的 α 铁素体。另一相淡出以显示分布。',cementite:'褐色层片为富碳的渗碳体。线条的宽度仅为识别形貌。'})[mode];
    } else {
      const islands=Array.from({length:32},(_,i)=>{
        const x=8+(i%8)*47+10*Math.cos(i*7),y=12+Math.floor(i/8)*43+7*Math.sin(i*4);
        return '<path transform="translate('+x+' '+y+') rotate('+(-23+26*Math.sin(i*1.3))+') scale('+
          (.88+.22*Math.cos(i))+' '+(.91+.3*Math.sin(i*1.7))+')" d="M-21 0 Q-15 -13 1 -9 T22 -2 Q19 10 6 10 T-21 0Z"/>';
      }).join('');
      drawing='<rect width="350" height="155" fill="'+palette.cementite+'"/><g fill="'+(mode==='cold'?palette.ferrite:palette.gamma)+'">'+islands+'</g>';
      if(mode==='cold') drawing+='<clipPath id="pg-islands">'+islands+'</clipPath><g clip-path="url(#pg-islands)" fill="'+palette.cementite+'">'+bands+'</g>';
      caption.textContent=mode==='cold'?'原奥氏体区出现珠光体层片，其周围仍有渗碳体。图示追踪组织来源，未定量面积。':'青绿岛为奥氏体，褐色连续区域为渗碳体。这里呈现高温莱氏体的两相形貌示意。';
    }
    diagram.innerHTML='<svg viewBox="0 0 350 155" role="img" aria-label="'+options.find(p=>p[0]===mode)[1]+'">'+drawing+'</svg>';
    key.replaceChildren();
    const alpha=pearlite||mode==='cold';
    for(const [symbol,name,color] of [
      [alpha?'α':'γ',alpha?'铁素体':'奥氏体',mode==='cementite'?'#eeeae1':alpha?palette.ferrite:palette.gamma],
      ['Fe₃C','渗碳体',mode==='alpha'?'#ddd9d0':palette.cementite]
    ]){
      const item=element(key,'span');
      item.append(symbol,' · ',name);
      item.style.setProperty('--phase-color',color);
    }
  }
  draw();
}
export function structureFigure(host,kind) {
  if(kind==='pearlite'||kind==='ledeburite') microstructure(host,kind);
  else lattice(host,kind);
}
