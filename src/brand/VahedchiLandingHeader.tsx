import React,{useEffect,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {ArrowUpLeft,LogIn} from 'lucide-react';
import {VahedchiMark} from './VahedchiMark';
import {VahedchiThemeControl} from './VahedchiThemeControl';
import {scrollPreviewSection} from './preview-section-navigation';

/** Native links and a local reading indicator, never a second mobile menu. */
export function VahedchiLandingHeader({account='/login',accountLabel='ورود'}:{account?:string;accountLabel?:string}={}){
 const header=useRef<HTMLElement>(null),[active,setActive]=useState<string|null>(null);
 useEffect(()=>{
  let frame:number|null=null;
  const read=()=>{
   frame=null;
   const box=header.current?.getBoundingClientRect();
   const line=Math.max(0,box?.bottom??0)+28;
   const ids=['vh-intro','product','education','vh-questions'];
   let current:string|null=null;
   for(const id of ids){const node=document.getElementById(id);if(node&&node.getBoundingClientRect().top<=line)current=id;}
   setActive(current);
  };
  const queue=()=>{if(frame===null)frame=window.requestAnimationFrame(read);};
  window.addEventListener('scroll',queue,{passive:true});window.addEventListener('resize',queue,{passive:true});
  const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(queue);
  const main=document.getElementById('vh-main');if(main)observer?.observe(main);if(header.current)observer?.observe(header.current);
  queue();return()=>{if(frame!==null)window.cancelAnimationFrame(frame);observer?.disconnect();window.removeEventListener('scroll',queue);window.removeEventListener('resize',queue);};
 },[]);
 return <header ref={header} className="vh-header">
  <div className="vh-header-inner">
   <Link to="/" className="vh-brand" aria-label="صفحه اصلی واحدچی"><VahedchiMark/><span><strong translate="no">واحدچی</strong><small lang="en" dir="ltr">VAHEDCHI</small></span></Link>
   <nav aria-label="ناوبری صفحه" className="vh-nav">
    <a href="#product" aria-current={active==='product'?'location':undefined} onClick={scrollPreviewSection}>امکانات</a>
    <a href="#education" aria-current={active==='education'?'location':undefined} onClick={scrollPreviewSection}>برای دانشگاه</a>
    <Link to="/help">راهنما</Link>
   </nav>
   <div className="vh-header-actions"><VahedchiThemeControl segmented/><Link to={account} className="vh-login">{account==='/login'?<LogIn size={17} aria-hidden="true"/>:<ArrowUpLeft size={17} aria-hidden="true"/>}{accountLabel}</Link></div>
  </div>
 </header>;
}
