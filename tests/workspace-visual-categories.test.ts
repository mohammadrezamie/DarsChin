import {describe,it,expect} from 'vitest';
import {workspaceTone} from '../src/domain/workspace-tone';
import {readFileSync} from 'node:fs';
describe('shared workspace visual categories',()=>{
  it('distinguishes modules without changing access or status logic',()=>{
    expect(workspaceTone('demand')).toBe('aqua');
    expect(workspaceTone('schedule')).toBe('violet');
    expect(workspaceTone('registration')).toBe('amber');
    expect(workspaceTone('offerings')).toBe('blue');
    expect(workspaceTone('support')).toBe('rose');
    expect(workspaceTone('unknown')).toBe('blue');
    expect(workspaceTone('__proto__')).toBe('blue');
  });
  it('applies shared primitives to both student and manager views',()=>{
    for(const file of ['StudentDashboard','AdminDashboard','StudentMobileDock']){
      expect(readFileSync('src/components/'+file+'.tsx','utf8')).toContain('dc-workspace-tab');
    }
    const script=readFileSync('scripts/browser-preview-smoke.mjs','utf8');
    expect(script).toContain('03b-student-dark');expect(script).toContain('05a-admin-dark');
  });
});
