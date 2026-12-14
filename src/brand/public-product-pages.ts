/** Three public information routes and the existing help route. Old feature URLs
 * are compatibility redirects, not separate marketing pages. */
export const publicProductPages=[
 {path:'/features',label:'امکانات'},
 {path:'/for-universities',label:'دانشگاه‌ها'},
 {path:'/about',label:'درباره ما'},
] as const;
export const publicNavigation=[...publicProductPages,{path:'/help',label:'راهنما'}] as const;
export const publicFeatureAliases=[
 '/features/academic-record','/features/prerequisites','/features/recommendations','/features/schedule','/features/registration',
] as const;
export type PublicProductPath=typeof publicProductPages[number]['path'];
