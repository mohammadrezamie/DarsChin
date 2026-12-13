import {describe,it,expect} from 'vitest';
import {filterAdminNavigation,normalizeAdminSearch,recentAdminItems,rememberAdminDestination,type AdminRecentNavigation} from '../src/utils/admin-navigation-search';
import type {AdminTab} from '../src/utils/admin-navigation';
const groups:{title:string;items:{id:AdminTab;label:string}[]}[]=[{title:'ساختار تحصیلی',items:[{id:'curricula' as const,label:'چارت‌های تحصیلی'}]},{title:'داده‌های آموزشی و قوانین',items:[{id:'academic-rules' as const,label:'قوانین آموزشی'},{id:'demand' as const,label:'نیازسنجی و گزارش مدیر گروه'},{id:'offerings' as const,label:'ارائه‌های ترمی'}]}];
const allowed=groups.flatMap(g=>g.items);
const ids=(query:string)=>filterAdminNavigation(groups,query).flatMap(g=>g.items.map(i=>i.id));
describe('professional admin destination search',()=>{
  it('normalizes Arabic/Persian glyphs, half spaces, diacritics and digit forms',()=>{
    expect(normalizeAdminSearch('  كِلاس  يک\u200cبار ۱۲٣ ')).toBe('کلاس یک بار 123');
    expect(ids('نياز سنجي')).toEqual(['demand']);
    expect(ids('پيش نياز')).toEqual(['academic-rules']);
    expect(ids('پیشنیاز')).toEqual(['academic-rules']);
    expect(ids('برنامه کلاس')).toEqual(['offerings']);
    expect(ids('چارت تحصیلی')).toEqual(['curricula']);
  });
  it('preserves groups and never creates unlisted privileged destinations',()=>{
    expect(ids('')).toEqual(allowed.map(i=>i.id));expect(ids('---')).toEqual(allowed.map(i=>i.id));
    expect(ids('آموزشی')).toEqual(['academic-rules','demand','offerings']);
    expect(ids('سقف واحد')).toEqual([]);
    const demandOnly=[{title:'نیازسنجی',items:[allowed[2]]}];
    expect(filterAdminNavigation(demandOnly,'پیش نیاز')).toEqual([]);
  });
  it('keeps bounded, deduplicated recent destinations within the current scope and permission list',()=>{
    let recent:AdminRecentNavigation={scope:'',ids:[]};
    for(const id of ['curricula','academic-rules','demand','offerings','demand'] as const)recent=rememberAdminDestination(recent,'A',id,allowed);
    expect(recent.ids).toEqual(['demand','offerings','academic-rules']);
    expect(recentAdminItems(recent,'B',allowed)).toEqual([]);
    expect(recentAdminItems(recent,'A',[allowed[2]]).map(x=>x.id)).toEqual(['demand']);
    expect(rememberAdminDestination(recent,'A','users',allowed)).toEqual(recent);
    expect(rememberAdminDestination(recent,'B','offerings',allowed)).toEqual({scope:'B',ids:['offerings']});
  });
});
