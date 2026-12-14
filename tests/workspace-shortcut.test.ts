import {describe,it,expect} from 'vitest';
import {shouldOpenWorkspaceSearch,type WorkspaceShortcutEvent} from '../src/utils/workspace-shortcut';
const event:WorkspaceShortcutEvent={key:'k',metaKey:false,ctrlKey:true,altKey:false,shiftKey:false,defaultPrevented:false,isComposing:false,repeat:false};
describe('management navigation keyboard safety',()=>{
 it('accepts explicit shortcuts outside editing and modal surfaces',()=>{
  expect(shouldOpenWorkspaceSearch(event,false,false)).toBe(true);
  expect(shouldOpenWorkspaceSearch({...event,ctrlKey:false,metaKey:true},false,false)).toBe(true);
  expect(shouldOpenWorkspaceSearch({...event,key:'/',ctrlKey:false},false,false)).toBe(true);
 });
 it('never steals editable, modal, IME, repeated, already handled or modified input',()=>{
  expect(shouldOpenWorkspaceSearch(event,true,false)).toBe(false);
  expect(shouldOpenWorkspaceSearch(event,false,true)).toBe(false);
  for(const key of ['altKey','shiftKey','defaultPrevented','isComposing','repeat'] as const)expect(shouldOpenWorkspaceSearch({...event,[key]:true},false,false)).toBe(false);
  expect(shouldOpenWorkspaceSearch({...event,ctrlKey:false},false,false)).toBe(false);
  expect(shouldOpenWorkspaceSearch({...event,key:'/'},false,false)).toBe(false);
 });
});
