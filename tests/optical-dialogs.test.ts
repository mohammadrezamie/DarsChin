import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
const read=(p:string)=>readFileSync(p,'utf8');
describe('optical modal surfaces',()=>{
 it('uses the same bounded frame on four existing modal entry points',()=>{
  for(const name of ['AcademicProfileModal','ImportOfferingsModal','PasswordChangeModal','ExtensionModal']){
   const source=read('src/components/'+name+'.tsx');
   expect(source).toContain('dc-optical-dialog');
   expect(source).toContain('dc-modal-backdrop');
   expect(source).toContain('dc-dialog-close');
   expect(source).toContain('aria-modal="true"');
  }
 });
 it('keeps focus and solid surfaces and tests real reduced motion duration',()=>{
  const css=read('src/index.css');
  expect(css).toContain('.dc-dialog-field:focus-visible');
  expect(css).toContain('prefers-reduced-transparency: reduce');
  const smoke=read('scripts/browser-preview-smoke.mjs');
  expect(smoke).toContain('ms<=0.1');
  expect(smoke).toContain('03c-profile-dark');
 });
});
