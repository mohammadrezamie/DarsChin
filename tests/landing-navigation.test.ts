import {describe,expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {landingSections,landingSectionId} from '../src/pages/landing-sections/landing-navigation';
const source=(path:string)=>readFileSync(path,'utf8');
describe('public section navigation contract',()=>{
  it('accepts only known local section ids',()=>{
    expect(new Set(landingSections.map(item=>item.id)).size).toBe(6);
    for(const item of landingSections)expect(landingSectionId('#'+item.id)).toBe(item.id);
    for(const hash of ['','#/admin','#missing','#%65ligibility','https://example.com','#eligibility?x=1'])expect(landingSectionId(hash)).toBeUndefined();
  });
  it('provides one focusable heading for each mapped section',()=>{
    const names=['DashboardShowcaseSection','EligibilitySection','RecommendationSection','ScheduleSection','SyncSection','DemandShowcaseSection'];
    landingSections.forEach((item,index)=>{
      const code=source('src/pages/landing-sections/'+names[index]+'.tsx');
      expect(code).toContain('id="'+item.id+'"');
      expect(code).toContain('<h2 tabIndex={-1}');
    });
  });
  it('uses the same routing and native drawer for all public navigation',()=>{
    const page=source('src/pages/Landing.tsx');
    expect(page.match(/landingSections\.map\(/g)).toHaveLength(2);
    expect(page).toContain("hash: '#'+id");
    expect(page).toContain('dialog.showModal()');
    expect(page).toContain('document.body.style.overflow = oldOverflow');
    expect(page).toContain('focusSection(location.hash)');
  });
});
