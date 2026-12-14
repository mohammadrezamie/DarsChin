import { vahedchiBrandActive, vahedchiProduct } from './vahedchi-preview';
import { getBrandThemePalette } from './theme-palette';

/** Presentation only: never use this identity to select an API, account or storage namespace. */
export function getBrandIdentity(preview:boolean,product=false){
  return preview
    ? {name:'واحدچی',latin:'VAHEDCHI',icon:'vahedchi-icon.svg',...getBrandThemePalette(preview,product)}
    : {name:'درس‌چین',latin:'DarsChin',icon:'app-icon.svg',...getBrandThemePalette(false)};
}
export const brandIdentity=getBrandIdentity(vahedchiBrandActive,vahedchiProduct);
export function brandCopy(value:string,preview=vahedchiBrandActive):string{
  return preview?value.replaceAll('درس‌چین',getBrandIdentity(true).name):value;
}
