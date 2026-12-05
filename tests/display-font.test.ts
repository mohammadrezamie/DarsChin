import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
describe('local Persian display typeface',()=>{
 it('pins the exact upstream licensed WOFF2 without external runtime requests',()=>{
  const bytes=readFileSync('assets/fonts/estedad/Estedad-variable.woff2');
  expect(bytes.length).toBe(128304);
  expect(bytes.subarray(0,4).toString()).toBe('wOF2');
  const hash=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
  expect(hash).toBe('9fe77153f4b5fb25a3d32219edfc09c534eec361');
  expect(readFileSync('assets/fonts/estedad/OFL.txt','utf8')).toContain('SIL OPEN FONT LICENSE');
  const css=readFileSync('src/fonts.css','utf8');
  expect(css).toContain("font-family: 'Estedad'");
  expect(css).toContain('../assets/fonts/estedad/Estedad-variable.woff2');
  expect(css).not.toMatch(/url\(\s*['"]?https?:/);
 });
 it('keeps the display and reading families distinct',()=>{
  const css=readFileSync('src/index.css','utf8');
  expect(css).toContain("--dc-font-display: 'Estedad', 'Vazirmatn'");
  expect(css).toContain("--dc-font-reading: 'Vazirmatn'");
 });
});
