// Shared by isolated material trials and workpiece records. The Vickers
// impression has equal diagonals. Feed volume is available before contraction.
export function indent({force,diagonal}){
  return {value:.1891*force/diagonal**2,force,diagonal};
}
export function casting({cavity,shrink,feed}){
  const need=cavity/(1-shrink/100)-cavity;
  return {value:Math.max(0,cavity-(cavity+feed)*(1-shrink/100)),need,cavity,feed};
}
