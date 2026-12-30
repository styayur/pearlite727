import {analyze,demoRows,setupFor} from '../dist/personal-model.js';
import {replay} from '../dist/personal-table.js';
import data from '../dist/nist-tension.json' with {type:'json'};

const output={};
for(const [id,raw,params] of [
  ['measure',demoRows('measure'),{uB:.003,k:2,rho:.25}],
  ['tension',data.rows,{mode:'gauge',L0:data.gauge,A0:data.width*data.thickness,fitMin:.0004,fitMax:.002}]
]){
  const {stats,fit,proof,values}=analyze(replay({raw,header:0,initial:setupFor(id,raw[0],params)}));
  output[id]=id==='measure'?stats:{E:fit.slope,Rm:values['Rₘ / MPa'],Rp:proof.y,intercept:fit.intercept,n:fit.n};
}
console.log(JSON.stringify(output));
