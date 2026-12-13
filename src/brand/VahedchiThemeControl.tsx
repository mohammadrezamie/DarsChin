import React from 'react';
import {Moon,Sun,Monitor} from 'lucide-react';
import {useTheme,type ThemeMode} from '../context/ThemeContext';
/** One compact native control; no separate technical settings. */
export function VahedchiThemeControl(){
  const {theme,setTheme}=useTheme();
  const Icon=theme==='dark'?Moon:theme==='light'?Sun:Monitor;
  return <label className="vh-theme-control"><Icon aria-hidden="true" size={20}/><select aria-label="انتخاب حالت نمایش" title="حالت نمایش" value={theme} onChange={event=>setTheme(event.currentTarget.value as ThemeMode)}><option value="system">خودکار</option><option value="light">روز</option><option value="dark">شب</option></select></label>;
}
