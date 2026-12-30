// All coordinates are CSS pixels relative to the plot. Search on both sides
// of BOTH readings: a corner can be blocked even when a middle strip is free.
export function tipPlacement(width,height,w,h,x,y,avoid=null,phase=false){
  const left=phase?44:3,bottom=phase?37:3;
  const maxX=width-w-3,maxY=height-h-bottom;
  if(maxX<left||maxY<3)return null;
  const xs=[x+16,x-w-16],ys=[y-h-16,y+16];
  if(avoid){
    xs.push(avoid[0]+12,avoid[0]-w-12);
    ys.push(avoid[1]-h-12,avoid[1]+12);
  }
  let best=Infinity,result=null;
  for(const u of xs)for(const v of ys){
    const a=Math.min(maxX,Math.max(left,u)),b=Math.min(maxY,Math.max(3,v));
    const covers=(cx,cy,r)=>a-r<cx&&cx<a+w+r&&b-r<cy&&cy<b+h+r;
    // Phase picking can snap up to nine pixels from the mouse position.
    if(covers(x,y,phase?15:9)||avoid&&covers(...avoid,9))continue;
    const score=Math.abs(a-u)+Math.abs(b-v)+
      .06*(Math.abs(a+w/2-x)+Math.abs(b+h/2-y));
    if(score<best){best=score;result=[a,b]}
  }
  return result;
}

export function placeTooltip(tip,chart,x,y,avoid=null,compact){
  if(!tip.offsetParent){tip.hidden=true;return}
  const w=chart.clientWidth,h=chart.clientHeight,phase=!!chart.closest('.pd-plot');
  const locate=()=>tipPlacement(w,h,tip.offsetWidth,tip.offsetHeight,x,y,avoid,phase);
  let position=locate();
  if(!position&&compact){
    compact();
    position=locate();
  }
  const host=tip.offsetParent.getBoundingClientRect(),rect=chart.getBoundingClientRect();
  if(!position){
    // A small canvas can be shorter than two lines of text on each side of
    // the pointer. Put the reading in the margin instead of hiding its point.
    const room=rect.top-(chart.closest('article')?.getBoundingClientRect().top??0);
    position=[Math.max(0,Math.min(w-tip.offsetWidth,x-tip.offsetWidth/2)),
      room>=tip.offsetHeight+6?-tip.offsetHeight-6:h+6];
  }
  tip.style.transform='translate('+Math.round(rect.left-host.left+position[0])+'px,'+
    Math.round(rect.top-host.top+position[1])+'px)';
}
