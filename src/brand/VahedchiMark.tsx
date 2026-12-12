import React from 'react';

/** Original coded recreation of the owner-approved calendar mark. */
export function VahedchiMark({className=''}:{className?:string}){
  return <img src={import.meta.env.BASE_URL+'vahedchi-icon.svg'} width={160} height={160} alt="" aria-hidden="true" draggable={false} className={className}/>;
}
export function VahedchiLockup({className=''}:{className?:string}){
  return <span className={'vc-lockup '+className}><VahedchiMark/><span className="vc-word"><strong>واحدچی</strong><i aria-hidden="true"/><small lang="en" dir="ltr">VAHEDCHI</small></span></span>;
}
