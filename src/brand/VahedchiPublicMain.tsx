import React,{useLayoutEffect,useRef,type ReactNode} from 'react';
import {useLocation,useNavigationType} from 'react-router-dom';

/** Focus the named destination after a link navigation, not a direct load or
 * history restoration. Query-only changes must not steal an active control. */
export function VahedchiPublicMain({children}:{children:ReactNode}){
 const {pathname}=useLocation(),navigation=useNavigationType();
 const main=useRef<HTMLElement>(null),previousPath=useRef<string>(null);
 useLayoutEffect(()=>{
  if(previousPath.current===pathname)return;
  previousPath.current=pathname;
  if(navigation==='POP')return;
  window.scrollTo(0,0);
  main.current?.focus({preventScroll:true});
 },[pathname,navigation]);
 return <main id="vh-main" aria-labelledby="vh-title" ref={main} tabIndex={-1}>{children}</main>;
}
