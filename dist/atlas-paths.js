// Each item links to an application and a worked relation. A relation may
// live in another chapter. It is a companion exercise, not a definition.
const map=[
  'slip:density slip:density gibbs:nucleus slip:hall slip:packing slip:packing slip:packing',
  'time:arrhenius time:flux slip:hall slip:strain slip:hall time:arrhenius time:fick slip:hall',
  'gibbs:nucleus gibbs:nucleus gibbs:flux gibbs:phase gibbs:lever gibbs:phase gibbs:lever time:jmak',
  'gibbs:nucleus gibbs:nucleus time:diffusion time:flux time:balance gibbs:phase gibbs:lever gibbs:phase gibbs:phase time:jmak',
  'time:diffusion time:lever time:jmak time:hardness time:arrhenius time:jmak time:jmak ndt:uncertainty',
  'time:diffusion time:hall time:hardness time:arrhenius time:hardness surface:hardness surface:diffusion time:hardness weld:expand',
  'mech-section:stress slip:hooke slip:true surface:hardness fracture:stress transfer:miner transfer:arrhenius fracture:stress weld:expand',
  'selection:balance time:hardness selection:lever cell:flux selection:expand surface:hardness selection:stress fracture:hooke selection:strain selection:mixture',
  'gibbs:nucleus slip:strain slip:rolling slip:true slip:strain slip:strain weld:expand time:diffusion ndt:uncertainty',
  'cut:cut cut:cut cut:expand cut:cut cut:cut cut:cut surface:hardness datum:chain surface:uncertainty datum:chain',
  'draft-f1:fit draft-f2:fit draft-f2:fit draft-f2:fit draft-f2:fit datum:chain draft-f1:uncertainty surface:uncertainty ndt:uncertainty ndt:uncertainty',
  'selection:mixture datum:chain cut:cut datum:fit surface:hardness cell:flux cell:miner transfer:miner fracture:stress transfer:uncertainty'
].map(s=>s.split(' '));
export function application(id,i){
  const [lesson,formula]=map[+id.slice(6)-1][i].split(':');
  return {lesson:lesson.includes('-')?lesson:'mat-'+lesson,formula};
}
