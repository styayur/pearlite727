import {run} from './t-mech-solve.js';
self.onmessage=({data:{kind,params}})=>{
  try{self.postMessage({result:run(kind,params)})}
  catch(error){self.postMessage({error:error.message})}
};
