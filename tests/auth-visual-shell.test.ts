import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
const read=(p:string)=>readFileSync(p,'utf8');
describe('shared accessible auth visual shell',()=>{
 it('uses the same brand and shell on all entry routes',()=>{
  for(const p of ['Login','Register','ForgotPassword']){
   const source=read('src/pages/auth/'+p+'.tsx');
   expect(source).toContain('<AuthPageFrame>');
   expect(source).toContain('<BrandWordmark');
   expect(source).toContain('htmlFor=');
  }
  expect(read('src/components/AuthPageFrame.tsx')).toContain('<ThemeToggle');
 });
 it('keeps decorative art text-free and locally hosted',()=>{
  expect(read('public/art/academic-layers.svg')).not.toMatch(/<text\b|<image\b|<foreignObject\b|[\u0600-\u06ff]/);
  expect(read('src/components/AuthPageFrame.tsx')).toContain("BASE_URL+'art/academic-layers.svg'");
 });
});
