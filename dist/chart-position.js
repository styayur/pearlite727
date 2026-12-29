// Pick a quadrant in CSS pixels, avoiding the pointer and a locked reading.
// The absolute child never participates in chart size or pointer dispatch.
export function placeTooltip(tip,chart,x,y,avoid=null){
  const w=chart.clientWidth,h=chart.clientHeight,tw=tip.offsetWidth,th=tip.offsetHeight;
  const plot=chart.closest('.pd-plot');
  const margin=plot&&tw+68<w?44:3;
  const bottom=plot&&th+64<h?37:3;
  let best=Infinity,position;
  const options=[x+16,x-tw-16];
  if(avoid)options.push(avoid[0]+18,avoid[0]-tw-18);
  for(const left of options)for(const top of [y-th-12,y+12]){
    const a=Math.max(margin,Math.min(w-tw-3,left)),b=Math.max(3,Math.min(h-th-bottom,top));
    const contains=(u,v)=>a-8<u&&u<a+tw+8&&b-8<v&&v<b+th+8;
    const score=Number(contains(x,y))*1e6+Number(avoid&&contains(...avoid))*1e4+
      Math.abs(a-left)+Math.abs(b-top)+Math.abs((a+tw/2)-x)*.04;
    if(score<best){best=score;position=[a,b]}
  }
  const host=tip.offsetParent.getBoundingClientRect(),rect=chart.getBoundingClientRect();
  tip.style.transform='translate('+Math.round(rect.left-host.left+position[0])+'px,'+
    Math.round(rect.top-host.top+position[1])+'px)';
}
