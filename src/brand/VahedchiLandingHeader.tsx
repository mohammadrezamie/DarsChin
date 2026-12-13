import React from 'react';
import {Link} from 'react-router-dom';
import {LogIn} from 'lucide-react';
import {VahedchiMark} from './VahedchiMark';
import {VahedchiThemeControl} from './VahedchiThemeControl';
import {scrollPreviewSection} from './preview-section-navigation';

/** One navigation hierarchy. Keep the approved mark, no cloned mobile menu. */
export function VahedchiLandingHeader(){
  return <header className="vh-header">
    <div className="vh-header-inner">
      <Link to="/" className="vh-brand" aria-label="صفحه اصلی واحدچی"><VahedchiMark/><span><strong translate="no">واحدچی</strong><small lang="en" dir="ltr">VAHEDCHI</small></span></Link>
      <nav aria-label="ناوبری صفحه" className="vh-nav">
        <a href="#product" onClick={scrollPreviewSection}>امکانات</a>
        <a href="#education" onClick={scrollPreviewSection}>برای دانشگاه</a>
        <Link to="/help">راهنما</Link>
      </nav>
      <div className="vh-header-actions"><VahedchiThemeControl segmented/><Link to="/login" className="vh-login"><LogIn size={17} aria-hidden="true"/>ورود</Link></div>
    </div>
  </header>;
}
