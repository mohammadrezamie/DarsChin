import React from 'react';
import { brandIdentity, getBrandIdentity } from '../brand/brand-identity';

/** Single vector asset for product navigation, preview and installed app. */
export function BrandMark({className='',preview}:{className?:string;preview?:boolean}){
  return <img aria-hidden="true" alt="" width={96} height={96}
    src={import.meta.env.BASE_URL+(preview===undefined?brandIdentity:getBrandIdentity(preview)).icon} className={'dc-brand-mark '+className} draggable={false}/>;
}
