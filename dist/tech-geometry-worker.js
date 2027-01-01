import {binarySTL} from './tech-geometry-drawing.js';
import {geometryMesh} from './tech-geometry-mesh.js';
self.onmessage=({data})=>{
  try{
    if(data.kind==='build-mesh'){
      const mesh=geometryMesh(data.g,data.n);
      self.postMessage({mesh});return;
    }
    const bytes=binarySTL(data);
    self.postMessage({bytes},[bytes]);
  }catch(e){self.postMessage({error:String(e.message)})}
};
