import React,{useId} from 'react';
import {Moon,Sun,Monitor,ChevronDown} from 'lucide-react';
import {useTheme,type ThemeMode} from '../context/ThemeContext';
const choices=[{value:'light',label:'روز',icon:Sun},{value:'system',label:'خودکار',icon:Monitor},{value:'dark',label:'شب',icon:Moon}] as const;
/** Same persisted theme preference in all workspaces. Native radio semantics
 * for the visible landing switch; compact native select for existing forms. */
export function VahedchiThemeControl({segmented=false}:{segmented?:boolean}={}){
  const {theme,setTheme}=useTheme(),id=useId();
  if(segmented)return <div className="vh-theme-switch" role="radiogroup" aria-label="انتخاب حالت نمایش">
    {choices.map(({value,label,icon:Icon})=><label key={value} className="vh-theme-option" data-theme-option={value} title={label}>
      <input type="radio" name={id} value={value} checked={theme===value} aria-label={label} onChange={()=>setTheme(value)}/>
      <span className="vh-theme-face"><Icon size={18} aria-hidden="true"/><span className="vh-theme-text">{label}</span></span>
    </label>)}
  </div>;
  const Icon=theme==='dark'?Moon:theme==='light'?Sun:Monitor;
  return <label className="vh-theme-control"><Icon aria-hidden="true" size={18}/><select aria-label="انتخاب حالت نمایش" title="حالت نمایش" value={theme} onChange={event=>setTheme(event.currentTarget.value as ThemeMode)}><option value="system">خودکار</option><option value="light">روز</option><option value="dark">شب</option></select><ChevronDown size={13} aria-hidden="true"/></label>;
}
