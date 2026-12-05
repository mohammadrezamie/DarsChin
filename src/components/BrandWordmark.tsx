import React from 'react';

/** Brand lettering remains real, selectable Persian text, never an image. */
export function BrandWordmark({className=''}:{className?:string}){
  return <span lang="fa" dir="rtl" className={'dc-brand-wordmark '+className}>درس‌چین</span>;
}
