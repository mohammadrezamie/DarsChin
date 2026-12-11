import React from 'react';
import { productIdentity } from '../config/product-identity';

/** Single vector asset for product navigation, preview and installed app. */
export function BrandMark({className=''}:{className?:string}){
  return <img aria-hidden="true" alt="" width={96} height={96}
    src={import.meta.env.BASE_URL+productIdentity.iconPath} className={'dc-brand-mark '+className} draggable={false}/>;
}
