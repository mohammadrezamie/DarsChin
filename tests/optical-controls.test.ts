import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
const css=readFileSync('src/index.css','utf8');
const rgb=(hex:string)=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
const lum=(c:number[])=>c.map(x=>x/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
const ratio=(a:number[],b:number[])=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
const blend=(a:number[],b:number[],alpha:number)=>a.map((v,i)=>v*alpha+b[i]*(1-alpha));
describe('optical control contrast and fallbacks',()=>{
 for(const mode of ['light','dark'] as const)it(mode+' worst-case translucent control text contrast',()=>{
  const dark=mode==='dark';
  const fg=rgb(dark?'#edf4ff':'#203d78');
  // Both glass states, both extreme backdrops, plus the edge shading.
  for(const [hex,alpha] of dark?[['#304365',.94],['#3a5077',.96]] as const:[['#dae8fc',.94],['#cdddf6',.96]] as const)
   for(const backdrop of [[0,0,0],[255,255,255]]){
    const fill=blend(rgb(hex),backdrop,alpha);
    const worst=dark?blend(rgb('#dbeaff'),fill,.12):blend(rgb('#4863a1'),fill,.12);
    expect(ratio(fg,fill)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(fg,worst)).toBeGreaterThanOrEqual(4.5);
   }
 });
 it('keeps focus, solid fallbacks and reduced-motion handling',()=>{
  expect(css).toContain('--dc-action-glass');
  expect(css).toContain('min-block-size: 44px');
  expect(css).toContain('prefers-reduced-transparency: reduce');
  expect(css).toContain('.dc-primary-action:focus-visible');
  expect(css).toContain('prefers-reduced-motion: reduce');
 });
});
