import { vahedchiLandingPreview, vahedchiProduct } from './vahedchi-preview';

/** Presentation only: never use this identity to select an API, account or storage namespace. */
export function getBrandIdentity(preview:boolean,product=false){
  return preview
    ? {name:'واحدچی',latin:'VAHEDCHI',icon:'vahedchi-icon.svg',light:product?'#f5f8f8':'#f2fafb',dark:product?'#101b2b':'#081426'}
    : {name:'درس‌چین',latin:'DarsChin',icon:'app-icon.svg',light:'#f5f7fa',dark:'#171c24'};
}
export const brandIdentity=getBrandIdentity(vahedchiLandingPreview,vahedchiProduct);
export function brandCopy(value:string,preview=vahedchiLandingPreview):string{
  return preview?value.replaceAll('درس‌چین',getBrandIdentity(true).name):value;
}
