import React,{useEffect,useRef,useState} from 'react';
import {Link,useLocation} from 'react-router-dom';
import {Menu,X} from 'lucide-react';
import {publicNavigation} from './public-product-pages';
import {VahedchiMark} from './VahedchiMark';
import {VahedchiThemeControl} from './VahedchiThemeControl';

/** Visible desktop links; native modal navigation only at the compact breakpoint. */
export function VahedchiLandingHeader({account='/login',accountLabel='ورود'}:{account?:string;accountLabel?:string}={}){
 const {pathname}=useLocation(),drawer=useRef<HTMLDialogElement>(null),desktopNav=useRef<HTMLElement>(null),brandLink=useRef<HTMLAnchorElement>(null),trigger=useRef<HTMLButtonElement>(null),outsidePress=useRef(false),[open,setOpen]=useState(false);
 const close=()=>drawer.current?.close();
 const isOutside=(event:React.MouseEvent<HTMLDialogElement>|React.PointerEvent<HTMLDialogElement>)=>{
  if(event.target!==event.currentTarget)return false;
  const bounds=event.currentTarget.getBoundingClientRect();
  return event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom;
 };
 const closeForLink=(event:React.MouseEvent<HTMLAnchorElement>)=>{if(!event.defaultPrevented&&event.button===0&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey)close();};
 const show=()=>{const dialog=drawer.current;if(!dialog||dialog.open||window.matchMedia('(min-width:768px)').matches)return;dialog.showModal();setOpen(true);};
 useEffect(()=>{drawer.current?.close();},[pathname]);
 useEffect(()=>{
  const media=window.matchMedia('(min-width:768px)');
  // Native media events may be coalesced by mobile WebKit during viewport
  // changes. Observe the actual desktop navigation as well as the media query.
  const nav=desktopNav.current,menuTrigger=trigger.current;
  if(!nav||!menuTrigger)return;
  // Remember only navigation focus, never transfer focus from page content.
  // Some engines move focus to body before delivering the resize event.
  let lastFocus:'desktop'|'compact'|null=null;
  const remember=(target:EventTarget|null)=>{
   if(!(target instanceof Node)||target===document.body||target===document.documentElement)return;
   lastFocus=nav.contains(target)?'desktop':menuTrigger.contains(target)?'compact':null;
  };
  remember(document.activeElement);
  const onFocus=(event:FocusEvent)=>remember(event.target);
  const onPointer=(event:PointerEvent)=>{
   if(event.target instanceof Node&&!nav.contains(event.target)&&!menuTrigger.contains(event.target))lastFocus=null;
  };
  document.addEventListener('focusin',onFocus);
  document.addEventListener('pointerdown',onPointer,true);
  let desktop=getComputedStyle(nav).display!=='none';
  const focusDesktop=()=>(nav.querySelector<HTMLAnchorElement>('a[aria-current=page]')??brandLink.current)?.focus({preventScroll:true});
  const onChange=()=>{
   const nextDesktop=getComputedStyle(nav).display!=='none';
   const dialog=drawer.current;
   if(nextDesktop&&dialog?.open){dialog.close();desktop=nextDesktop;focusDesktop();return;}
   if(desktop===nextDesktop)return;
   desktop=nextDesktop;
   const active=document.activeElement,unfocused=active===document.body||active===document.documentElement||active===null;
   if(nextDesktop&&(active===menuTrigger||unfocused&&lastFocus==='compact'))focusDesktop();
   else if(!nextDesktop&&(nav.contains(active)||unfocused&&lastFocus==='desktop'))menuTrigger.focus({preventScroll:true});
  };
  media.addEventListener('change',onChange);
  window.addEventListener('resize',onChange);
  const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(onChange);
  observer?.observe(nav);
  onChange();
  return()=>{
   media.removeEventListener('change',onChange);window.removeEventListener('resize',onChange);observer?.disconnect();
   document.removeEventListener('focusin',onFocus);document.removeEventListener('pointerdown',onPointer,true);
  };
 },[]);
 return <><header className="vh-header" data-brand-navigation="editorial">
  <div className="vh-header-inner">
   <div className="vh-brand-group"><button ref={trigger} type="button" className="vh-menu-trigger vh-mobile-menu-trigger" aria-label="باز کردن منوی سایت" aria-expanded={open} aria-haspopup="dialog" aria-controls="vh-public-menu" onClick={show}><Menu size={24} aria-hidden="true"/></button><Link ref={brandLink} to="/" className="vh-brand" aria-label="صفحه اصلی واحدچی" aria-current={pathname==='/'?'page':undefined}><VahedchiMark/><strong translate="no">واحدچی</strong></Link></div>
   <nav ref={desktopNav} aria-label="ناوبری اصلی" className="vh-nav">{publicNavigation.map(p=><Link key={p.path} to={p.path} aria-current={pathname===p.path?'page':undefined}>{p.label}</Link>)}</nav>
   <div className="vh-header-actions"><VahedchiThemeControl segmented/><Link to={account} className="vh-login">{accountLabel}</Link></div>
  </div>
 </header>
 <dialog ref={drawer} id="vh-public-menu" className="vh-public-menu" aria-labelledby="vh-menu-title" onClose={()=>{outsidePress.current=false;setOpen(!!drawer.current?.open);}} onPointerDown={event=>{outsidePress.current=event.isPrimary&&event.button===0&&isOutside(event);}} onPointerCancel={()=>{outsidePress.current=false;}} onClick={event=>{const dismiss=outsidePress.current&&isOutside(event);outsidePress.current=false;if(dismiss)close();}}>
  <div className="vh-menu-head"><strong id="vh-menu-title">واحدچی</strong><button type="button" autoFocus className="vh-menu-trigger" aria-label="بستن منوی سایت" onClick={close}><X size={24} aria-hidden="true"/></button></div>
  <nav aria-label="منوی اصلی سایت" data-public-menu-navigation><Link to="/" onClick={closeForLink} aria-current={pathname==='/'?'page':undefined}>صفحه اصلی</Link>{publicNavigation.map(p=><Link key={p.path} to={p.path} onClick={closeForLink} aria-current={pathname===p.path?'page':undefined}>{p.label}</Link>)}</nav>
 </dialog></>;
}
