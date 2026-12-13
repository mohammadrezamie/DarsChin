/** Animate only a noninteractive ornament. No DOM snapshots, navigation delay,
 * layout movement, state reset, device fingerprint or private data. */
export function playStudentSectionMotion(element:HTMLElement,preference:Pick<MediaQueryList,'matches'>,forcedColors:Pick<MediaQueryList,'matches'>):Animation|null{
  if(preference.matches||forcedColors.matches||typeof element.animate!=='function')return null;
  try{
    return element.animate(
      [{opacity:.55,transform:'scaleX(.25)'},{opacity:1,transform:'scaleX(1)'}],
      {duration:220,easing:'cubic-bezier(.2,.8,.2,1)',fill:'none'},
    );
  }catch{return null;}
}
