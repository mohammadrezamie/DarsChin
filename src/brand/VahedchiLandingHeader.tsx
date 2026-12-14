import React,{useEffect,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {ArrowUpLeft,LogIn} from 'lucide-react';
import {VahedchiMark} from './VahedchiMark';
import {VahedchiThemeControl} from './VahedchiThemeControl';
import {landingReadingLine} from './landing-chapters';
import {scrollPreviewSection} from './preview-section-navigation';

/** Native links and a local reading indicator, never a second mobile menu. */
export function VahedchiLandingHeader({account='/login',accountLabel='ورود'}:{account?:string;accountLabel?:string}={}){
 const header=useRef<HTMLElement>(null),[active,setActive]=useState<string|null>(null);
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
 },[]);
 return <header ref={header} className="vh-header" data-brand-navigation="editorial">
  <div className="vh-header-inner">
   <Link to="/" className="vh-brand" aria-label="صفحه اصلی واحدچی"><VahedchiMark/><span><strong translate="no">واحدچی</strong><small lang="en" dir="ltr" translate="no">VAHEDCHI</small></span></Link>
   <nav aria-label="ناوبری صفحه" className="vh-nav">
    <a href="#try-plan" aria-current={active==='try-plan'?'location':undefined} onClick={scrollPreviewSection}>برنامه‌ریز</a>
    <a href="#product" aria-current={active==='product'?'location':undefined} onClick={scrollPreviewSection}>امکانات</a>
    <a href="#education" aria-current={active==='education'?'location':undefined} onClick={scrollPreviewSection}>برای دانشگاه</a>
    <Link to="/help">راهنما</Link>
   </nav>
   <div className="vh-header-actions"><VahedchiThemeControl segmented/><Link to={account} className="vh-login">{account==='/login'?<LogIn size={17} aria-hidden="true"/>:<ArrowUpLeft size={17} aria-hidden="true"/>}{accountLabel}</Link></div>
  </div>
 </header>;
}
