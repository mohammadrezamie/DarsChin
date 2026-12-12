import { productIdentity } from '../config/product-identity';
import { BrandMark } from './BrandMark';
import { BrandWordmark } from './BrandWordmark';
import React, { useEffect, useRef, useState } from 'react';
import { LogOut, UserCheck, Shield, KeyRound, Menu, X, GraduationCap, LayoutDashboard, CircleHelp, Puzzle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ThemeToggle } from './ThemeToggle';
import { Link, useLocation } from 'react-router-dom';
import { ExtensionModal } from './ExtensionModal';
import { adminWorkspaceAccess } from '../utils/admin-navigation';
import { workspaceNavigation, workspaceRouteIsCurrent } from '../utils/workspace-navigation';

interface NavbarProps {
  onOpenPasswordChange?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onOpenPasswordChange }) => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const canManage = adminWorkspaceAccess(user).isAdmin;
  const navigation = workspaceNavigation(canManage);
  const navIcons = { student: GraduationCap, admin: LayoutDashboard, help: CircleHelp };
  const [isExtModalOpen, setExtModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const mobileNavRef = useRef<HTMLDialogElement>(null);
  const desktopNavRef = useRef<HTMLElement>(null);
  const mobileCloseRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!mobileMenuOpen || !user) return;
    const dialog = mobileNavRef.current;
    if (!dialog) return;
    const oldOverflow = document.body.style.overflow;
    // Native modal top layer makes all content outside the drawer inert.
    dialog.showModal();
    document.body.style.overflow = 'hidden';
    mobileCloseRef.current?.focus();
    const desktop = window.matchMedia('(min-width: 1280px)');
    const onDesktop = () => {
      if (!desktop.matches) return;
      if (dialog.open) dialog.close();
      setMobileMenuOpen(false);
      const navigation = desktopNavRef.current;
      const target = navigation?.querySelector<HTMLElement>('[aria-current="page"]')
        ?? navigation?.querySelector<HTMLElement>('a[href]');
      target?.focus();
    };
    desktop.addEventListener('change', onDesktop);
    onDesktop();
    return () => {
      desktop.removeEventListener('change', onDesktop);
      if (dialog.open) dialog.close();
      document.body.style.overflow = oldOverflow;
    };
  }, [mobileMenuOpen, Boolean(user)]);
  useEffect(() => { setMobileMenuOpen(false); }, [location.pathname]);
  const closeMenu = () => {
    // Close synchronously before opening a different dialog or navigating.
    if (mobileNavRef.current?.open) mobileNavRef.current.close();
    setMobileMenuOpen(false);
  };
  const dismissMenu = () => {
    closeMenu();
    triggerRef.current?.focus();
  };
  const trapDrawerTab = (event: React.KeyboardEvent<HTMLDialogElement>) => {
    if (event.key !== 'Tab') return;
    const elements = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )).filter(element => element.getClientRects().length > 0 && element.tabIndex >= 0);
    if (!elements.length) return;
    const first = elements[0], last = elements[elements.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <>
      <header className="darschin-global-nav sticky top-0 z-40 bg-liquid-glass !rounded-none !border-x-0 !border-t-0 border-b transition-colors print:hidden">
        <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between gap-2">
            {/* RTL: the first flex item appears at the RIGHT edge. */}
            <div className="flex min-w-0 items-center gap-2 sm:gap-6">
              {user && (
                <button
                  ref={triggerRef}
                  type="button"
                  aria-label="بازکردن منوی اصلی"
                  aria-expanded={mobileMenuOpen}
                  aria-controls="mobile-main-navigation"
                  onClick={() => setMobileMenuOpen(true)}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 xl:hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <Menu aria-hidden="true" className="h-5 w-5" />
                </button>
              )}
              <Link to={user ? '/dashboard' : '/'} className="group flex min-w-0 items-center gap-2 sm:gap-3">
                <BrandMark className="h-10 w-10 shrink-0"/>
                <span className="flex min-w-0 flex-col">
                  <strong className="text-lg font-black dc-brand-name sm:text-xl"><BrandWordmark/></strong>
                  <span className="hidden text-[11px] font-medium text-slate-500 sm:block dark:text-slate-400">دستیار برنامه‌ریزی تحصیلی</span>
                </span>
              </Link>
              {user && (
                <nav ref={desktopNavRef} aria-label="ناوبری اصلی دسکتاپ" className="hidden items-center gap-1 rounded-xl border border-black/5 bg-black/5 p-1 xl:flex dark:border-white/10 dark:bg-white/5">
                  {navigation.map(item => {
                    const Icon = navIcons[item.id];
                    const current = workspaceRouteIsCurrent(location.pathname, item);
                    return <Link key={item.id} to={item.path} aria-current={current ? 'page' : undefined}
                      className={`inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs font-bold focus-visible:ring-2 focus-visible:ring-teal-600 ${current ? 'bg-white text-teal-800 shadow-sm dark:bg-slate-800 dark:text-teal-300' : 'text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-800'}`}>
                      <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />{item.label}
                    </Link>;
                  })}
                  <button type="button" onClick={() => setExtModalOpen(true)} className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs font-bold text-slate-700 hover:bg-white focus-visible:ring-2 focus-visible:ring-teal-600 dark:text-slate-200 dark:hover:bg-slate-800"><Puzzle aria-hidden="true" className="h-4 w-4" />افزونه کروم</button>
                </nav>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1 sm:gap-3">
              <ThemeToggle />
              {user ? (
                <div className="hidden items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 px-2 py-1 xl:flex dark:border-slate-700 dark:bg-slate-800">
                  <Link to="/dashboard" className="flex min-h-9 items-center gap-2">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300">
                      {canManage ? <Shield aria-hidden="true" className="h-4 w-4" /> : <UserCheck aria-hidden="true" className="h-4 w-4" />}
                    </span>
                    <span className="hidden max-w-[110px] truncate text-xs font-semibold text-slate-800 lg:inline dark:text-slate-100">{user.name}</span>
                  </Link>
                  {onOpenPasswordChange && (
                    <button type="button" onClick={onOpenPasswordChange} aria-label="تغییر رمز عبور" className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg text-slate-500 hover:text-teal-800 dark:hover:text-teal-300"><KeyRound aria-hidden="true" className="h-4 w-4" /></button>
                  )}
                  <button type="button" onClick={logout} aria-label="خروج از حساب" title="خروج و ابطال نشست‌های قبلی حساب" className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg text-slate-500 hover:text-rose-700 dark:hover:text-rose-300"><LogOut aria-hidden="true" className="h-4 w-4" /></button>
                </div>
              ) : (
                <div className="hidden gap-2 sm:flex">
                  <Link to="/login" className="rounded-xl px-4 py-2 text-sm font-bold text-slate-800 dark:text-white">ورود</Link>
                  <Link to="/register" className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white">ثبت‌نام</Link>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>
      {user && (
        <dialog ref={mobileNavRef} id="mobile-main-navigation" aria-modal="true" aria-label="منوی اصلی موبایل"
          dir="rtl" className="dc-workspace-drawer-dialog"
          onCancel={event => { event.preventDefault(); dismissMenu(); }}
          onKeyDown={trapDrawerTab}
          onClick={event => { if (event.target === event.currentTarget) dismissMenu(); }}>
          <div className="darschin-drawer absolute inset-y-0 right-0 flex w-[min(90vw,360px)] flex-col overflow-y-auto border-l border-slate-200 bg-white p-4 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-700">
              <div className="flex min-w-0 items-center gap-3">
                <BrandMark className="h-10 w-10 shrink-0" />
                <div className="min-w-0">
                  <strong className="block text-lg font-black text-slate-900 dark:text-white">منوی {productIdentity.nameFa}</strong>
                  <span className="block truncate text-xs text-slate-600 dark:text-slate-300">{user.name}</span>
                </div>
              </div>
              <button ref={mobileCloseRef} type="button" aria-label="بستن منوی اصلی" onClick={dismissMenu}
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 focus-visible:ring-2 focus-visible:ring-teal-600 dark:bg-slate-800">
                <X aria-hidden="true" className="h-5 w-5" />
              </button>
            </div>
            <nav aria-label="ناوبری اصلی موبایل" className="space-y-2 text-sm font-bold">
              {navigation.map(item => {
                const Icon = navIcons[item.id];
                const current = workspaceRouteIsCurrent(location.pathname, item);
                return <Link key={item.id} to={item.path} onClick={closeMenu} aria-current={current ? 'page' : undefined}
                  className={`flex min-h-12 items-center gap-3 rounded-xl px-4 focus-visible:ring-2 focus-visible:ring-teal-600 ${current ? 'bg-teal-50 text-teal-800 dark:bg-teal-950 dark:text-teal-300' : 'text-slate-800 hover:bg-teal-50 dark:text-white dark:hover:bg-slate-800'}`}>
                  <Icon aria-hidden="true" className="h-5 w-5 shrink-0" />{item.label}
                </Link>;
              })}
              <button type="button" onClick={() => { closeMenu(); setExtModalOpen(true); }}
                className="flex min-h-12 w-full items-center gap-3 rounded-xl px-4 text-right text-slate-800 hover:bg-teal-50 focus-visible:ring-2 focus-visible:ring-teal-600 dark:text-white dark:hover:bg-slate-800"><Puzzle aria-hidden="true" className="h-5 w-5" />افزونه کروم</button>
            </nav>
            <div className="mt-4 space-y-2 border-t border-slate-200 pt-4 text-sm font-bold dark:border-slate-700">
              {onOpenPasswordChange && <button type="button" onClick={() => { closeMenu(); onOpenPasswordChange(); }}
                className="flex min-h-12 w-full items-center gap-3 rounded-xl px-4 text-right text-slate-800 hover:bg-teal-50 focus-visible:ring-2 focus-visible:ring-teal-600 dark:text-white dark:hover:bg-slate-800"><KeyRound aria-hidden="true" className="h-5 w-5 shrink-0" />تغییر رمز عبور</button>}
              <button type="button" onClick={() => { closeMenu(); logout(); }}
                title="خروج و ابطال نشست‌های قبلی حساب" className="flex min-h-12 w-full items-center gap-3 rounded-xl px-4 text-right text-rose-700 hover:bg-rose-50 focus-visible:ring-2 focus-visible:ring-rose-600 dark:text-rose-300 dark:hover:bg-rose-950/30"><LogOut aria-hidden="true" className="h-5 w-5 shrink-0" />خروج از حساب</button>
            </div>
          </div>
        </dialog>
      )}
      <ExtensionModal
        isOpen={isExtModalOpen}
        onClose={() => setExtModalOpen(false)}
        onOpenMockPortal={() => {}}
      />
    </>
  );
};
