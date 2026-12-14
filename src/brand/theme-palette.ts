import {legacyCanvas,vahedchiArchiveCanvas,vahedchiProductCanvas} from './theme-palette-values.mjs';

/** Pure shared chrome colors for the build-time HTML and the running app. */
export function getBrandThemePalette(branded: boolean, product = false) {
  const {light,dark}=!branded?legacyCanvas:product?vahedchiProductCanvas:vahedchiArchiveCanvas;
  return {light,dark};
}
