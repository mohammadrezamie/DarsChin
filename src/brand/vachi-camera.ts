/** Local bounded hero framing shared by both render paths. */
export const VACHI_STUDIO_PITCH=.115;
export const vachiCameraPresets={
  full:{pitch:VACHI_STUDIO_PITCH,zoom:1,focusY:0},
  portrait:{pitch:.025,zoom:1.55,focusY:.48},
  elevated:{pitch:.36,zoom:.90,focusY:0},
} as const;
export type VachiCameraPreset=keyof typeof vachiCameraPresets;
export type VachiCameraFrame={pitch:number;zoom:number;focusY:number};
const ordinaryFrame:VachiCameraFrame={pitch:0,zoom:1,focusY:0};
export const vachiCameraKeys=['full','portrait','elevated'] as const;
export function vachiCameraFrame(studio:boolean,preset:VachiCameraPreset='full'):VachiCameraFrame{
  return studio?vachiCameraPresets[preset]??vachiCameraPresets.full:ordinaryFrame;
}
export function vachiProjectPoint(point:readonly [number,number,number],travel:number,aspect:number,frame:VachiCameraFrame):[number,number]{
  const [x,y,z]=point,f=1/(1-z*.1);
  return [(x*f+travel)*frame.zoom/(1.65*Math.max(1,aspect)),(y*f-.1-frame.focusY)*frame.zoom*Math.min(1,aspect)/1.82];
}
