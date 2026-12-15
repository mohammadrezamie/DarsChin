import {readFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
import {getBrandIdentity} from '../src/brand/brand-identity';

const css=readFileSync('src/index.css','utf8');
const readPalette=(selector:string)=>{
  const blocks=[...css.matchAll(new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\s*\\{([^}]*)\\}','g'))];
  const values=new Map<string,string>();
  for(const block of blocks)for(const m of block[1].matchAll(/(--[\w-]+):\s*(#[\da-f]{6})\s*;/gi))values.set(m[1],m[2]);
  return (key:string)=>{const v=values.get(key);if(!v)throw Error('Missing palette token '+key);return v;};
};
const luminance=(hex:string)=>{
  const channels=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
  return channels[0]*.2126+channels[1]*.7152+channels[2]*.0722;
};
const contrast=(a:string,b:string)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
describe('eye-comfort palette',()=>{
  for(const mode of ['light','dark'] as const)it(mode+' core reading and accent contrast',()=>{
    const token=readPalette(mode==='dark'?':root.dark':':root');
    expect(token('--dc-canvas')).toBe(mode==='dark'?'#171c24':'#f5f7fa');
    for(const surface of ['--dc-canvas','--darschin-surface','--darschin-subtle'])
      for(const text of ['--darschin-text','--darschin-muted','--darschin-brand'])
        expect(contrast(token(surface),token(text))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(mode==='dark'?'#2c5eaa':'#2455a6','#ffffff')).toBeGreaterThanOrEqual(4.5);
  });
  it('aligns bootstrap and runtime chrome with the actual canvas',()=>{
    for(const p of ['index.html']){
      const source=readFileSync(p,'utf8');
      expect(source).toContain('#171c24');expect(source).toContain('#f5f7fa');
    }
    const old=getBrandIdentity(false),next=getBrandIdentity(true);
    expect(old.dark).toBe('#171c24');expect(old.light).toBe('#f5f7fa');
    expect(next.dark).toBe('#081426');expect(next.light).toBe('#f2fafb');
    expect(readFileSync('src/context/ThemeContext.tsx','utf8')).toContain('isDark ? brandIdentity.dark : brandIdentity.light');
    const manifest=JSON.parse(readFileSync('public/manifest.webmanifest','utf8'));
    expect(manifest.background_color).toBe('#f5f7fa');
  });
});
