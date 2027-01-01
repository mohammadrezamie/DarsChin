import React from 'react';
import { productIdentity } from '../config/product-identity';

/** Brand lettering remains real, selectable Persian text, never an image. */
export function BrandWordmark({className=''}:{className?:string}){
  return <span lang={productIdentity.locale} dir={productIdentity.direction} className={'dc-brand-wordmark '+className}>{productIdentity.nameFa}</span>;
}
