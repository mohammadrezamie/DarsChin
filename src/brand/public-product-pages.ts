/** Public product information only. No entry grants workspace permissions. */
export const publicProductPages=[
 {path:'/features',label:'معرفی امکانات',description:'همه ابزارهای انتخاب واحد'},
 {path:'/features/academic-record',label:'پرونده و سوابق تحصیلی',description:'درس‌های گذرانده و مسیر باقی‌مانده'},
 {path:'/features/prerequisites',label:'پیش‌نیاز و شرایط آموزشی',description:'دلیل و مسیر هر درس'},
 {path:'/features/recommendations',label:'پیشنهاد درس و انتخاب استاد',description:'از چارت تا گروه و اولویت'},
 {path:'/features/schedule',label:'برنامه هفتگی و تداخل‌سنج',description:'کلاس‌ها و هم‌پوشانی ساعت‌ها'},
 {path:'/features/registration',label:'صف ثبت و اولویت‌ها',description:'آماده‌سازی برای ثبت دستی در معیار'},
 {path:'/for-universities',label:'برای دانشگاه‌ها',description:'نیازسنجی، چارت و ارائه دروس'},
 {path:'/about',label:'درباره ما',description:'داستان واحدچی و تکین‌پرو'},
] as const;
export type PublicProductPath=typeof publicProductPages[number]['path'];
