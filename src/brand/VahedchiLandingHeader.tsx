import React,{useEffect,useRef,useState} from 'react';
import {Link,useLocation} from 'react-router-dom';
import {Menu,X} from 'lucide-react';
import {publicNavigation} from './public-product-pages';
import {VahedchiMark} from './VahedchiMark';
import {VahedchiThemeControl} from './VahedchiThemeControl';

/** Visible desktop links; native modal navigation only at the compact breakpoint. */
export function VahedchiLandingHeader({account='/login',accountLabel='ورود'}:{account?:string;accountLabel?:string}={}){
 const {pathname}=useLocation(),drawer=useRef<HTMLDialogElement>(null),[open,setOpen]=useState(false);
 const close=()=>drawer.current?.close();
 const show=()=>{drawer.current?.showModal();setOpen(true);};
 useEffect(()=>{drawer.current?.close();},[pathname]);
 useEffect(()=>{
  const media=window.matchMedia('(min-width:768px)');
  const onChange=()=>{if(media.matches)drawer.current?.close();};
  media.addEventListener('change',onChange);
  return()=>media.removeEventListener('change',onChange);
 },[]);
 return <><header className="vh-header" data-brand-navigation="editorial">
  <div className="vh-header-inner">
   <div className="vh-brand-group"><button type="button" className="vh-menu-trigger vh-mobile-menu-trigger" aria-label="باز کردن منوی سایت" aria-expanded={open} aria-haspopup="dialog" aria-controls="vh-public-menu" onClick={show}><Menu size={24} aria-hidden="true"/></button><Link to="/" className="vh-brand" aria-label="صفحه اصلی واحدچی"><VahedchiMark/><strong translate="no">واحدچی</strong></Link></div>
   <nav aria-label="ناوبری اصلی" className="vh-nav">{publicNavigation.map(p=><Link key={p.path} to={p.path} aria-current={pathname===p.path?'page':undefined}>{p.label}</Link>)}</nav>
   <div className="vh-header-actions"><VahedchiThemeControl segmented/><Link to={account} className="vh-login">{accountLabel}</Link></div>
  </div>
 </header>
 <dialog ref={drawer} id="vh-public-menu" className="vh-public-menu" aria-labelledby="vh-menu-title" onClose={()=>setOpen(false)}>
  <div className="vh-menu-head"><strong id="vh-menu-title">واحدچی</strong><button type="button" autoFocus className="vh-menu-trigger" aria-label="بستن منوی سایت" onClick={close}><X size={24} aria-hidden="true"/></button></div>
  <nav aria-label="منوی اصلی سایت" data-public-menu-navigation><Link to="/" onClick={close} aria-current={pathname==='/'?'page':undefined}>صفحه اصلی</Link>{publicNavigation.map(p=><Link key={p.path} to={p.path} onClick={close} aria-current={pathname===p.path?'page':undefined}>{p.label}</Link>)}</nav>
 </dialog></>;
}
