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
  return [...scene,...actor];
}
/** The floor stays still during entrance travel; the contact mark follows the actor. */
export function isFixedVachiStagePart(name:string):boolean{
  return name==='stage-base'||name==='stage-ring'||name==='stage-deck';
}
export function vachiSceneLayer(name:string):number{
  return isFixedVachiStagePart(name)?0:name==='stage-shadow'?1:2;
}
