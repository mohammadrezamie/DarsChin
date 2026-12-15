export function normalizeOrbit(value:number):number{
  if(!Number.isFinite(value))return .20;
  const turn=2*Math.PI;
  return ((value+Math.PI)%turn+turn)%turn-Math.PI;
}
export function orbitFromDrag(start:number,delta:number,width:number):number{
  if(!Number.isFinite(delta)||!Number.isFinite(width)||width<=0)return normalizeOrbit(start);
  return normalizeOrbit(start+Math.max(-2,Math.min(2,delta/width))*Math.PI);
}
