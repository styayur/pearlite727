// Binary fixture runner. No access to the network or the user's project store.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {analyse,gray8} from '../dist/metal-analysis.js';
import {decodeTIFF} from '../dist/metal-codec.js';
import {measure,scaleOf} from '../dist/metal-model.js';

const [mode,w,h,level]=process.argv.slice(2);
const bytes=readFileSync(0);
if(mode==='scale'){
  const {width,height,rgba}=decodeTIFF(bytes);
  const pixels=gray8(rgba);
  const y=Number(w),runs=[];
  let left;
  for(let x=0;x<=width;x++){
    if(x<width&&pixels[y*width+x]>180){left??=x}
    else if(left!=null){runs.push([[left,y],[x,y]]);left=null}
  }
  const length=points=>measure({tool:'line',points}).value;
  const points=runs.sort((a,b)=>length(b)-length(a))[0];
  console.log(JSON.stringify({width,height,pixels:length(points),points,scaleUmPerPixel:scaleOf({points,length:Number(h),unit:'µm'}),
    rgbaSha256:createHash('sha256').update(rgba).digest('hex')}));
}else{
  const width=+w,height=+h,n=width*height;
  const steps=[{tool:'threshold',mode:level?'manual':'otsu',level:level?Number(level):127}];
  const {result,mask,level:chosen}=analyse(bytes.subarray(0,n*4),width,height,steps);
  const totals=Array.from({length:5},()=>[0,0]);
  if(bytes.length===5*n){
    for(let i=0;i<n;i++)totals[bytes[4*n+i]][mask[i]]++;
  }
  console.log(JSON.stringify({threshold:chosen,px:result.total,count:result.count,edge:result.edge,totals}));
}
