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

it('uses the product semantic accent on account actions with a forced-colors fallback',()=>{
 const css=read('src/brand/vahedchi-product.css');
 expect(css).toContain('html[data-design-system=vahedchi] .vh-auth .dc-auth-form .dc-primary-action{');
 expect(css).toContain('background:var(--vh-accent);color:var(--vh-on-accent);border:1px solid var(--vh-accent)');
 expect(css).toContain('background:ButtonFace;color:ButtonText;border-color:ButtonText;filter:none');
});
