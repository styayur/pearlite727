// The full validation catalogue owns the formulas and source limits. A reader
// should fetch only derivations belonging to the chapter currently on screen.
import {readFile,writeFile} from 'node:fs/promises';
import {atlasIndex} from '../dist/guide-atlas-index.js';
import {exercises} from '../dist/guide-atlas-models.js';
import proofs from '../dist/guide-atlas-derivations.json' with {type:'json'};

for(const {id} of atlasIndex){
  const file=new URL('../dist/textbook-'+id.slice(6)+'.json',import.meta.url);
  const chapter=JSON.parse(await readFile(file,'utf8'));
  if(chapter.id!==id)throw Error(id);
  chapter.proofs=Object.fromEntries(exercises.filter(e=>e.chapter===id).map(e=>{
    if(!Object.hasOwn(proofs,e.id))throw Error(e.id);
    return [e.id,proofs[e.id]];
  }));
  await writeFile(file,JSON.stringify(chapter,null,2)+'\n');
}
