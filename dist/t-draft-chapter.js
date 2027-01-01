// Authoring helpers for the two courses. No grading is performed on open
// design questions. Values in closed questions retain their physical unit.
export const para=(title,text,formula,variables,derivation,application,limit)=>({title,text,formula,variables,derivation,application,limit});
export const worked=(question,steps,answer)=>({question,steps,answer});
export const numeric=(type,prompt,value,unit,hint,solution,tolerance=.00001,digits=3)=>({
  type,prompt,value,unit,hint,solution,tolerance,digits,
  rubric:['先列控制关系，统一量纲后代入。数值、符号和单位均正确才通过，按题目位数作答。','Write the governing relation and use consistent dimensions. The signed value, unit and required significant digits must all agree.']
});
export const choice=(type,prompt,options,correct,hint,solution)=>({
  type,prompt,options,correct,hint,solution,rubric:['选出唯一与条件相符的解释。用一个反例排除最有迷惑性的选项。','Choose the explanation consistent with all assumptions. Give a counterexample to the strongest alternative.']
});
export const project=(type,prompt,hint,solution,rubric)=>({type,prompt,hint,solution,rubric});
export function chapter(id,title,lead,sections,example,boundary,mistake,task,variants,route,refs,related){
  const course=id.startsWith('f')?'fits':'drawing';
  return {id:'draft-'+id,course,lab:course,title,lead,sections,example,boundary,mistake,task,variants,
    route,atlas:course==='fits'?'atlas-11':'atlas-12',refs:refs.split(' ').map(s=>'draft-'+s),
    related:related.split(' ').map(k=>'draft-'+k)};
}
