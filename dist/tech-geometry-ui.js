import {btn,choose,field} from './tech-ui.js';
export function mark(node,id){node.dataset.geo=id;return node}
export function button(p,key,label,fn,primary=false){
  return mark(btn(p,'geo-'+key,label,fn,primary),key);
}
export function menu(p,label,key,options,value,change){
  const node=mark(choose(p,label,'geo-'+key,options,value,change),key);
  node.oninput=()=>node.title=node.selectedOptions[0]?.text??'';
  node.oninput();return node;
}
export function input(p,label,key,value,type='number'){
  const node=mark(field(p,label,'geo-'+key,value,type),key);
  if(type==='number')node.required=true;
  return node;
}
export function reason(t,e){
  const warnings={
    conflict:['矛盾约束。删除冲突项或修改尺寸。','Conflicting constraints. Adjust a dimension or remove its constraint.'],
    redundant:['过约束。请移除重复条件。','Over-constrained. Remove a redundant equation.'],
    convergence:['求解未收敛。缩小改变量。','No convergence. Try a smaller step.'],
    point:['请检查坐标与重合点。','Check coordinates and coincident vertices.'],
    points:['检查顶点数，每条轮廓 2–64 个。','Use 2–64 vertices per contour.'],
    segment:['请选择有下一顶点的线段。','Choose an edge with a second vertex.'],
    reference:['检查对象编号和顶点。','Check entity and vertex indices.'],
    circles:['相切需要圆与线或两个圆，同心需要两个圆。','Use circle and line or two circles for tangency, two circles for concentricity.'],
    intersection:['轮廓自交、折返或相切。','The contour crosses, doubles back or touches itself.'],
    profile:['旋转轮廓从左向右绘制，半径为正，首末段保留长度。','Draw the profile left to right above X, with nonvertical end segments.'],
    extrusion:['请选择矩形、圆或简单轮廓。','Select a rectangle, circle or simple contour.'],
    saddle:['相邻凸起只沿竖边接触。请调整槽宽或深度。','Raised cells meet only at an edge. Adjust slot width or depth.'],
    disconnected:['工件会分离。请减小切深或保留连接面。','This would split the workpiece. Reduce the depth or leave a connecting face.'],
    array:['请检查孔数、孔径和分布圆。','Check count, bore and pitch circle.'],
    overlap:['孔阵列重叠或穿出外壁。','Overlapping holes or insufficient wall.'],
    gear:['检查齿数 8–240、压力角 14–30° 与齿根壁厚。','Check 8–240 teeth, 14–30° and wall at the root.'],
    undercut:['齿顶或齿根宽度不足。','Insufficient tooth-tip or root width.'],
    keyway:['键槽必须位于同一直段内，两端留肩，底部不得碰孔。','Keep a closed keyway within one straight land, clear of the bore.'],
    combination:['该特征与当前实体不兼容。','This feature is incompatible with the current body.'],
    shoulder:['肩径必须大于轴径。','The shoulder must exceed the journal diameter.'],
    wall:['剩余壁厚不足 0.0001 mm。','Wall below 0.0001 mm.'],
    removal:['切除特征必须减料。','A cut must remove material.'],
    mesh:['网格含开口、奇异边或法向错误。已停止导出。','Export stopped. Check open edges, non-manifold contacts or normals.'],
    precision:['STL 单精度会合并顶点。请放大微小特征。','STL precision merges vertices. Enlarge small features.'],
    size:['每张草图最多 48 个实体、96 个约束。','Limit each sketch to 48 entities and 96 constraints.']
  };
  const key=String(e.message).split('/').at(-1);
  return t(...(warnings[key]??['检查尺寸、起止点和特征顺序。','Check dimensions, intervals and feature order.']))+
    ' '+t('保留上次有效状态。','Last valid state retained.');
}
