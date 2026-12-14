import React,{useEffect,useRef,useState} from 'react';
import {Link,useLocation} from 'react-router-dom';
import {ArrowUpLeft,LogIn,Menu,X,Home} from 'lucide-react';
import {publicProductPages} from './public-product-pages';
import {VahedchiMark} from './VahedchiMark';
import {VahedchiThemeControl} from './VahedchiThemeControl';
import {landingReadingLine} from './landing-chapters';
import {scrollPreviewSection} from './preview-section-navigation';

/** Shared public header: local chapters on home and real routes elsewhere. The modal is a native navigation drawer. */
export function VahedchiLandingHeader({account='/login',accountLabel='ورود'}:{account?:string;accountLabel?:string}={}){
 const header=useRef<HTMLElement>(null),[active,setActive]=useState<string|null>(null);
 const {pathname}=useLocation(),isHome=pathname==='/';
 const drawer=useRef<HTMLDialogElement>(null),closeButton=useRef<HTMLButtonElement>(null),[open,setOpen]=useState(false);
 const close=()=>drawer.current?.close();
 const show=()=>{drawer.current?.showModal();setOpen(true);closeButton.current?.focus();};
 useEffect(()=>{drawer.current?.close();},[pathname]);
 useEffect(()=>{
  let frame:number|null=null;
  const read=()=>{
   frame=null;
   const box=header.current?.getBoundingClientRect();
   const root=document.scrollingElement??document.documentElement;
   const line=landingReadingLine(box?.bottom??0,parseFloat(getComputedStyle(root).scrollPaddingTop))+20;
   const ids=['vh-intro','try-plan','product','education','vh-questions'];
   let current:string|null=null;
   for(const id of ids){const node=document.getElementById(id);if(node){const margin=Math.max(0,parseFloat(getComputedStyle(node).scrollMarginTop)||0);if(node.getBoundingClientRect().top-margin<=line)current=id;}}
   setActive(current);
  };
  const queue=()=>{if(frame===null)frame=window.requestAnimationFrame(read);};
  window.addEventListener('scroll',queue,{passive:true});window.addEventListener('resize',queue,{passive:true});
  const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(queue);
  const main=document.getElementById('vh-main');if(main)observer?.observe(main);if(header.current)observer?.observe(header.current);
  queue();return()=>{if(frame!==null)window.cancelAnimationFrame(frame);observer?.disconnect();window.removeEventListener('scroll',queue);window.removeEventListener('resize',queue);};
 },[pathname]);
 return <><header ref={header} className="vh-header" data-brand-navigation="editorial">
  <div className="vh-header-inner">
   <div className="vh-brand-group"><button type="button" className="vh-menu-trigger" aria-label="باز کردن منوی سایت" aria-expanded={open} aria-haspopup="dialog" aria-controls="vh-public-menu" onClick={show}><Menu size={25} aria-hidden="true"/></button><Link to="/" className="vh-brand" aria-label="صفحه اصلی واحدچی"><VahedchiMark/><span><strong translate="no">واحدچی</strong><small lang="en" dir="ltr" translate="no">VAHEDCHI</small></span></Link></div>
   <nav aria-label="ناوبری صفحه" className="vh-nav">
    {isHome?<><a href="#try-plan" aria-current={active==='try-plan'?'location':undefined} onClick={scrollPreviewSection}>برنامه‌ریز</a>
    <a href="#product" aria-current={active==='product'?'location':undefined} onClick={scrollPreviewSection}>امکانات</a>
    <a href="#education" aria-current={active==='education'?'location':undefined} onClick={scrollPreviewSection}>برای دانشگاه</a>
    </>:<><Link to="/features" aria-current={pathname.startsWith('/features')?'page':undefined}>امکانات</Link><Link to="/features/schedule">برنامه‌ریز</Link><Link to="/for-universities" aria-current={pathname==='/for-universities'?'page':undefined}>برای دانشگاه</Link></>}
    <Link to="/help" aria-current={pathname==='/help'?'page':undefined}>راهنما</Link>
   </nav>
   <div className="vh-header-actions"><VahedchiThemeControl segmented/><Link to={account} className="vh-login">{account==='/login'?<LogIn size={17} aria-hidden="true"/>:<ArrowUpLeft size={17} aria-hidden="true"/>}{accountLabel}</Link></div>
  </div>
 </header>
 <dialog ref={drawer} id="vh-public-menu" className="vh-public-menu" aria-labelledby="vh-menu-title" onClose={()=>setOpen(false)}>
  <div className="vh-menu-head"><div><strong id="vh-menu-title">واحدچی</strong><small>انتخاب مسیر</small></div><button ref={closeButton} type="button" className="vh-menu-trigger" aria-label="بستن منوی سایت" onClick={close}><X size={25} aria-hidden="true"/></button></div>
  <nav aria-label="منوی اصلی سایت" data-public-menu-navigation><Link to="/" onClick={close} aria-current={isHome?'page':undefined}><Home size={21} aria-hidden="true"/><span><strong>صفحه اصلی</strong><small>شروع مسیر</small></span></Link>{publicProductPages.map(p=><Link key={p.path} to={p.path} onClick={close} aria-current={pathname===p.path?'page':undefined}><span><strong>{p.label}</strong><small>{p.description}</small></span><ArrowUpLeft size={18} aria-hidden="true"/></Link>)}<Link to="/help" onClick={close} aria-current={pathname==='/help'?'page':undefined}><span><strong>راهنما و پشتیبانی</strong><small>سؤال‌های پرتکرار و راهنمای کار</small></span><ArrowUpLeft size={18} aria-hidden="true"/></Link></nav>
  <Link className="vh-primary" to={account} onClick={close}>{accountLabel}<ArrowUpLeft size={18} aria-hidden="true"/></Link>
 </dialog></>;
}
