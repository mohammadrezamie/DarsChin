import React from 'react';
import { brandIdentity, getBrandIdentity } from '../brand/brand-identity';

/** Brand lettering remains real, selectable Persian text, never an image. */
export function BrandWordmark({className='',preview}:{className?:string;preview?:boolean}){
  return <span lang="fa" dir="rtl" className={'dc-brand-wordmark '+className}>{(preview===undefined?brandIdentity:getBrandIdentity(preview)).name}</span>;
}
