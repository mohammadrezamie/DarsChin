import { brandIdentity, brandCopy } from '../brand/brand-identity';
import React from 'react';
import { vahedchiBrandActive,vahedchiProduct } from '../brand/vahedchi-preview';
import { BrandMark } from './BrandMark';
import { ExternalLink, GraduationCap,ShieldCheck } from 'lucide-react';
import {Link,useLocation} from 'react-router-dom';
import {publicNavigation} from '../brand/public-product-pages';
import {VahedchiMark} from '../brand/VahedchiMark';
import {landingEntry} from '../brand/landing-entry';
import {publicDemoEnabled} from '../config/demo-availability';
import {useAuth} from '../context/AuthContext';
import '../brand/public-journey.css';

/** Canonical footer shared by every DarsChin route, including both isolated demos. */
export const COMPANY_WEBSITE = 'https://tnacompany.ir/';
export const COMPANY_NAME_FA = 'تکین نوآوران آینده';

function copyrightYear(): string {
  // Keep the notice current in the Persian calendar without a yearly source edit.
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', { year: 'numeric' })
    .format(new Date());
}

export function ProductFooter({withMobileDock=false}:{withMobileDock?:boolean}){
 const {pathname}=useLocation(),publicPage=pathname==='/'||publicNavigation.some(page=>page.path===pathname);
 const {user,isLoading}=useAuth(),entry=landingEntry(publicDemoEnabled,user,isLoading);
 return <footer dir="rtl" aria-label="مالکیت و اطلاعات شرکت سازندهٔ واحدچی" className={"vh-product-footer mt-auto"+(publicPage?" vh-public-footer":"")} data-product-footer="editorial" data-mobile-dock={withMobileDock?'true':undefined}><div className={'vh-product-footer-inner'+(withMobileDock?' pb-28 md:pb-6':'')}>
  <div className="vh-product-footer-main"><div><Link to="/" className="vh-product-footer-brand" aria-label="بازگشت به صفحه اصلی واحدچی" aria-current={pathname==='/'?'page':undefined}><VahedchiMark/><span><strong translate="no">واحدچی</strong></span></Link><p>همراه دانشجویان و تیم آموزش برای برنامه‌ریزی ترم، مرور سوابق و انتخاب آگاهانه درس.</p></div>
   <nav className="vh-product-footer-column" aria-label="پیوندهای واحدچی"><h2>پیوندهای کاربردی</h2>{publicNavigation.filter(page=>page.path!=="/about").map(page=><Link key={page.path} to={page.path} aria-current={pathname===page.path?'page':undefined}>{page.path==="/help"?"راهنما و پشتیبانی":page.label}</Link>)}{!publicPage&&<Link to={entry.account}>{entry.account==='/login'?'حساب کاربری':entry.accountLabel}</Link>}</nav>
   <div className="vh-product-footer-column"><h2>تکین‌پرو</h2><Link to="/about" aria-current={pathname==='/about'?'page':undefined}>درباره ما</Link><a href={COMPANY_WEBSITE} target="_blank" rel="noopener noreferrer" aria-label="بازدید از وب‌سایت شرکت تکین نوآوران آینده، در زبانهٔ جدید">وب‌سایت شرکت <ExternalLink size={15} aria-hidden="true"/></a></div></div>
  <div className="vh-product-footer-boundary"><ShieldCheck size={19} aria-hidden="true"/><p>واحدچی ابزار برنامه‌ریزی و تصمیم‌گیری تحصیلی است؛ ثبت نهایی درس در سامانه رسمی دانشگاه انجام می‌شود.</p></div>
  <div className="vh-product-footer-bottom"><span>کلیهٔ حقوق مادی و معنوی سامانهٔ واحدچی متعلق به شرکت {COMPANY_NAME_FA} است.</span><span dir="ltr">© {copyrightYear()}</span></div>
 </div></footer>;
}
export const SiteFooter: React.FC<{ withMobileDock?: boolean }> = ({ withMobileDock = false }) => vahedchiProduct?<ProductFooter withMobileDock={withMobileDock}/>:(
  <footer
    dir="rtl"
    aria-label={brandCopy("مالکیت و اطلاعات شرکت سازندهٔ درس‌چین")}
    className="mt-auto w-full border-t border-slate-800 bg-slate-950 text-slate-300"
  >
    <div className={`mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-6 text-center md:flex-row md:gap-8 md:px-6 ${withMobileDock ? 'pb-28 md:pb-6' : ''}`}>
      <div className="min-w-0 shrink-0 text-center md:text-right">
        <p className="inline-flex items-center justify-center gap-2 text-base font-black text-white md:justify-start">
          {vahedchiBrandActive?<BrandMark className="h-8 w-8"/>:<GraduationCap aria-hidden="true" className="h-5 w-5 text-teal-400" />}
          {brandIdentity.name}
        </p>
        <p className="mt-1 text-xs leading-6 text-slate-400">
          پروژه‌ای از شرکت {COMPANY_NAME_FA}
        </p>
      </div>

      <p className="max-w-xl text-center text-xs leading-7 text-slate-300">
        <span dir="ltr" className="inline-block whitespace-nowrap">© {copyrightYear()}</span>
        <span aria-hidden="true" className="mx-2 text-slate-500">·</span>
        کلیهٔ حقوق مادی و معنوی سامانهٔ {brandIdentity.name} متعلق به شرکت {COMPANY_NAME_FA} است.
      </p>

      <a
        href={COMPANY_WEBSITE}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="بازدید از وب‌سایت شرکت تکین نوآوران آینده، در زبانهٔ جدید"
        className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-700 px-4 py-2 text-xs font-bold text-white transition-colors hover:border-teal-600 hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
      >
        <span>وب‌سایت شرکت</span>
        <span dir="ltr" className="text-[11px] text-teal-200">tnacompany.ir</span>
        <ExternalLink aria-hidden="true" className="h-4 w-4 text-teal-300" />
      </a>
    </div>
  </footer>
);
