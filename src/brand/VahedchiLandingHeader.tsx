import React,{useEffect,useRef,useState} from 'react';
import {Link,useLocation} from 'react-router-dom';
import {Menu,X} from 'lucide-react';
import {publicNavigation} from './public-product-pages';
import {VahedchiMark} from './VahedchiMark';
import {VahedchiThemeControl} from './VahedchiThemeControl';

/** Visible desktop links; native modal navigation only at the compact breakpoint. */
export function VahedchiLandingHeader({account='/login',accountLabel='ورود'}:{account?:string;accountLabel?:string}={}){
 const {pathname}=useLocation(),drawer=useRef<HTMLDialogElement>(null),desktopNav=useRef<HTMLElement>(null),brandLink=useRef<HTMLAnchorElement>(null),[open,setOpen]=useState(false);
 const close=()=>drawer.current?.close();
 const closeForLink=(event:React.MouseEvent<HTMLAnchorElement>)=>{if(!event.defaultPrevented&&event.button===0&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey)close();};
 const show=()=>{const dialog=drawer.current;if(!dialog||dialog.open||window.matchMedia('(min-width:768px)').matches)return;dialog.showModal();setOpen(true);};
 useEffect(()=>{drawer.current?.close();},[pathname]);
 useEffect(()=>{
  const media=window.matchMedia('(min-width:768px)');
  // Native media events may be coalesced by mobile WebKit during viewport
  // changes. Observe the actual desktop navigation as well as the media query.
  const nav=desktopNav.current;
  const onChange=()=>{
   const dialog=drawer.current;
   if(!dialog?.open||!nav)return;
   if(!media.matches&&getComputedStyle(nav).display==='none')return;
   dialog.close();
   (nav.querySelector<HTMLAnchorElement>('a[aria-current=page]')??brandLink.current)?.focus();
  };
  media.addEventListener('change',onChange);
  window.addEventListener('resize',onChange);
  const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(onChange);
  if(nav)observer?.observe(nav);
  onChange();
  return()=>{media.removeEventListener('change',onChange);window.removeEventListener('resize',onChange);observer?.disconnect();};
 },[open]);
 return <><header className="vh-header" data-brand-navigation="editorial">
  <div className="vh-header-inner">
   <div className="vh-brand-group"><button type="button" className="vh-menu-trigger vh-mobile-menu-trigger" aria-label="باز کردن منوی سایت" aria-expanded={open} aria-haspopup="dialog" aria-controls="vh-public-menu" onClick={show}><Menu size={24} aria-hidden="true"/></button><Link ref={brandLink} to="/" className="vh-brand" aria-label="صفحه اصلی واحدچی" aria-current={pathname==='/'?'page':undefined}><VahedchiMark/><strong translate="no">واحدچی</strong></Link></div>
   <nav ref={desktopNav} aria-label="ناوبری اصلی" className="vh-nav">{publicNavigation.map(p=><Link key={p.path} to={p.path} aria-current={pathname===p.path?'page':undefined}>{p.label}</Link>)}</nav>
   <div className="vh-header-actions"><VahedchiThemeControl segmented/><Link to={account} className="vh-login">{accountLabel}</Link></div>
  </div>
 </header>
 <dialog ref={drawer} id="vh-public-menu" className="vh-public-menu" aria-labelledby="vh-menu-title" onClose={()=>setOpen(false)} onClick={event=>{if(event.target===event.currentTarget){const bounds=event.currentTarget.getBoundingClientRect();if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)close();}}}>
  <div className="vh-menu-head"><strong id="vh-menu-title">واحدچی</strong><button type="button" autoFocus className="vh-menu-trigger" aria-label="بستن منوی سایت" onClick={close}><X size={24} aria-hidden="true"/></button></div>
  <nav aria-label="منوی اصلی سایت" data-public-menu-navigation><Link to="/" onClick={closeForLink} aria-current={pathname==='/'?'page':undefined}>صفحه اصلی</Link>{publicNavigation.map(p=><Link key={p.path} to={p.path} onClick={closeForLink} aria-current={pathname===p.path?'page':undefined}>{p.label}</Link>)}</nav>
 </dialog></>;
}
