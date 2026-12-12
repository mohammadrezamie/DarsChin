import type { MouseEvent } from 'react';
import { vahedchiLandingPreview } from './vahedchi-preview';

/** A hash-routed preview must not interpret an in-page anchor as a route. */
export function isPreviewSectionAnchor(href:string):boolean{
  return /^#[a-z][a-z0-9-]*$/.test(href);
}
export function scrollPreviewSection(event:MouseEvent<HTMLAnchorElement>){
  if(!vahedchiLandingPreview||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  const href=event.currentTarget.getAttribute('href')||'';
  if(!isPreviewSectionAnchor(href))return;
  const target=document.getElementById(href.slice(1));
  if(!target)return;
  event.preventDefault();
  const temporary=!target.hasAttribute('tabindex');
  if(temporary){target.setAttribute('tabindex','-1');target.addEventListener('blur',()=>target.removeAttribute('tabindex'),{once:true});}
  target.focus({preventScroll:true});
  target.scrollIntoView({block:'start',behavior:'auto'});
}
