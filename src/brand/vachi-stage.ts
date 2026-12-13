import type {Part,Vec3} from './pasho-model';

export const VACHI_DECK_Y=-1.35;
const disc=(name:string,center:Vec3,scale:Vec3,color:Vec3):Part=>({name,center,scale,color,mesh:'disc',roll:0,pitch:0});
/** Hero-only scene furniture shares the actor's 3D camera, not a CSS overlay. */
export function withVachiStage(actor:Part[],enabled:boolean):Part[]{
  if(!enabled)return actor;
  const scene=[
    disc('stage-base',[0,-1.455,0],[1.10,.055,.70],[.059,.122,.361]),
    disc('stage-ring',[0,-1.407,0],[1.12,.025,.72],[0,.70,.65]),
    disc('stage-deck',[0,VACHI_DECK_Y-.035,0],[1.07,.035,.68],[.55,.86,.84]),
    disc('stage-shadow',[0,VACHI_DECK_Y+.006,.12],[.50,.006,.30],[.13,.34,.36]),
  ];
  // Narrow independent bands create a layered podium silhouette. Keep all
  // bands under the deck surface so shoe contact and the books are unchanged.
  scene.push(disc('stage-light-trim',[0,-1.419,0],[1.126,.008,.724],[.32,.96,.92]));
  scene.push(disc('stage-gold-trim',[0,-1.481,0],[1.106,.010,.706],[.88,.47,.12]));
  // A small fixed stack of books on the deck, in the same camera as the fox.
  const bookColors:Vec3[]=[[0,.56,.52],[1,.43,.075],[.059,.122,.361]];
  for(let i=0;i<3;i++){
    const y=VACHI_DECK_Y+.044+i*.09,x=.76-i*.018,z=-.10;
    const book=(name:string,center:Vec3,scale:Vec3,color:Vec3):Part=>({name,center,scale,color,mesh:'box',roll:0,pitch:0});
    scene.push(book('stage-book-cover-bottom'+i,[x,y-.034,z],[.205,.008,.16],bookColors[i]));
    scene.push(book('stage-book-pages'+i,[x+.008,y,z],[.18,.026,.148],[.95,.93,.87]));
    scene.push(book('stage-book-spine'+i,[x-.181,y,z],[.024,.033,.16],bookColors[i]));
    scene.push(book('stage-book-cover-top'+i,[x,y+.034,z],[.205,.008,.16],bookColors[i]));
  }
  // Contact patches follow the actual solved feet and soften when airborne.
  for(const side of [-1,1]){
    const sole=actor.find(part=>part.name==='shoe-sole'+side);
    if(!sole)continue;
    const clearance=Math.max(0,sole.center[1]-sole.scale[1]-VACHI_DECK_Y);
    const contact=1-Math.min(1,clearance/.14);
    const shade:Vec3=[.24+.29*(1-contact),.52+.28*(1-contact),.52+.27*(1-contact)];
    scene.push(disc('stage-shadow-foot'+side,[sole.center[0],VACHI_DECK_Y+.012,sole.center[2]],[.19+.035*(1-contact),.003,.24+.025*(1-contact)],shade));
  }
  return [...scene,...actor];
}
/** The floor stays still during entrance travel; the contact mark follows the actor. */
export function isFixedVachiStagePart(name:string):boolean{
  return name==='stage-base'||name==='stage-ring'||name==='stage-deck'||name==='stage-light-trim'||name==='stage-gold-trim'||name.startsWith('stage-book-');
}
export function vachiSceneLayer(name:string):number{
  return isFixedVachiStagePart(name)?0:name.startsWith('stage-shadow')?1:2;
}
