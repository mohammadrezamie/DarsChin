import { brandCopy } from './brand/brand-identity';
import { scrollPreviewSection } from './brand/preview-section-navigation';
import { vahedchiLandingPreview, vahedchiBrandActive, vahedchiProduct } from './brand/vahedchi-preview';
import React, { lazy, Suspense, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { Navbar } from './components/Navbar';
import { SessionRecoveryNotice } from './components/SessionRecoveryNotice';
import { FirstLoginPassword } from './pages/auth/FirstLoginPassword';
import { PasswordChangeModal } from './components/PasswordChangeModal';
import { ExtensionModal } from './components/ExtensionModal';

import { BrowserRouter, HashRouter, Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom';
import { publicDemoEnabled } from './config/demo-availability';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { SiteFooter } from './components/SiteFooter';
import { publicProductPages,publicFeatureAliases } from './brand/public-product-pages';
import { adminWorkspaceAccess } from './utils/admin-navigation';
import { getStoredToken } from './utils/api';
import { demandSurveyIdFromSearch } from './utils/demand-survey-link';
import { PashoPreviewFrame } from './brand/PashoPreviewFrame';
import { isPashoPreviewEnabled } from './brand/pasho-state';
const Landing = lazy(() => import('./pages/Landing').then((module) => ({ default: module.Landing })));
const VahedchiPublicPage = lazy(() => import('./pages/VahedchiPublicPage').then(module=>({default:module.VahedchiPublicPage})));
const PlannerDemo = publicDemoEnabled ? lazy(() => import('./pages/PlannerDemo').then((module) => ({ default: module.PlannerDemo }))) : null;
const StudentDemoWorkspace = publicDemoEnabled ? lazy(() => import('./pages/StudentDemoWorkspace').then((module) => ({ default: module.StudentDemoWorkspace }))) : null;
const AdminDemoWorkspace = publicDemoEnabled ? lazy(() => import('./pages/AdminDemoWorkspace').then((module) => ({ default: module.AdminDemoWorkspace }))) : null;
const Login = lazy(() => import('./pages/auth/Login').then((module) => ({ default: module.Login })));
const Register = lazy(() => import('./pages/auth/Register').then((module) => ({ default: module.Register })));
const ForgotPassword = lazy(() => import('./pages/auth/ForgotPassword').then((module) => ({ default: module.ForgotPassword })));
const StudentGuide = lazy(() => import('./pages/StudentGuide').then((module) => ({ default: module.StudentGuide })));
const StudentDashboard = lazy(() => import('./components/StudentDashboard').then((module) => ({ default: module.StudentDashboard })));
const AdminDashboard = lazy(() => import('./components/AdminDashboard').then((module) => ({ default: module.AdminDashboard })));

// GitHub Pages is a standalone, hash-routed synthetic preview, never the real app.
const PreviewRouter = import.meta.env.VITE_STATIC_PREVIEW === 'true' ? HashRouter : BrowserRouter;

const ProtectedRoute = ({ allowedRoles }: { allowedRoles?: string[] }) => {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) return <div className="min-h-screen flex items-center justify-center">درحال بارگذاری...</div>;

  if(!user&&getStoredToken())return <SessionRecoveryNotice/>;
  if (!user) {
    // Preserve only a recognized student demand invitation, never a generic redirect.
    const demandSurveyId = location.pathname === '/dashboard' ? demandSurveyIdFromSearch(location.search) : null;
    return <Navigate to="/login" replace state={demandSurveyId ? { demandSurveyId } : undefined} />;
  }

  if(user.mustChangePassword)return <Navigate to="/first-login" replace/>;
  if(user.staffAccessRequest&&user.staffAccessRequest.status!=='approved')return <Navigate to="/login" replace/>;
  if(allowedRoles?.includes('admin')&&!adminWorkspaceAccess(user).isAdmin)
    return <Navigate to={user.roles?.includes('student')?'/dashboard':'/login'} replace/>;
  if(allowedRoles?.includes('student')&&!user.roles?.includes('student')&&!user.roles?.includes('super-admin'))
    return <Navigate to={adminWorkspaceAccess(user).isAdmin?'/admin':'/login'} replace/>;

  return <Outlet />;
};

/** A linkless route is not private by itself. Guard the synthetic admin demo too. */
const AdminDemoGate: React.FC = () => {
  const { user, isLoading } = useAuth();
  // Only the synthetic admin workspace is accessible on the static Pages preview.
  if (!AdminDemoWorkspace) return <Navigate to="/" replace />;
  if (import.meta.env.VITE_STATIC_PREVIEW === 'true') return <AdminDemoWorkspace />;
  if (isLoading) return <div role="status" className="flex min-h-[65dvh] items-center justify-center p-6">در حال بررسی دسترسی…</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (!adminWorkspaceAccess(user).isAdmin) return <Navigate to="/dashboard" replace />;
  return <AdminDemoWorkspace />;
};

const DashboardLayout: React.FC = () => {
  const { user } = useAuth();
  const [isPasswordChangeOpen, setPasswordChangeOpen] = useState(false);
  const [isExtModalOpen, setExtModalOpen] = useState(false);
  if(user?.mustChangePassword)return <Navigate to="/first-login" replace/>;

  return (
    <div className="min-h-screen bg-transparent font-sans text-slate-900 dark:text-slate-100 transition-colors">
      <Navbar
        activeTab={window.location.pathname.includes('/admin') ? 'admin' : 'student'}
        setActiveTab={() => {}}
        onOpenAuth={() => {}}
        onOpenProfile={() => {}}
        onOpenPasswordChange={() => setPasswordChangeOpen(true)}
      />
      <main className="max-w-7xl mx-auto px-3 py-3 sm:px-6 sm:py-6 lg:px-8">
        <Outlet />
      </main>

      <PasswordChangeModal
        isOpen={isPasswordChangeOpen}
        onClose={() => setPasswordChangeOpen(false)}
      />
      <ExtensionModal
        isOpen={isExtModalOpen}
        onClose={() => setExtModalOpen(false)}
        onOpenMockPortal={() => {}}
      />
    </div>
  );
};

const AppRouteShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  // These public pages always extend below the fold. Reserve their first
  // viewport while the lazy route loads instead of painting a moving footer.
  const fullViewportPlaceholder = ['/', '/demo', '/demo/student', '/demo/admin'].includes(location.pathname);

  const routeContent = (
      <div id="darschin-page-content" tabIndex={-1} className="min-w-0 flex-1">
        <AppErrorBoundary resetKey={location.pathname}>
          <Suspense fallback={
            <div dir="rtl" role="status" aria-live="polite" className={`mx-auto flex max-w-6xl flex-col justify-center gap-5 px-4 py-16 sm:px-6 ${fullViewportPlaceholder ? 'min-h-dvh' : 'min-h-[65dvh]'}`}>
              <div className="darschin-loading-pulse h-4 w-28 rounded-full bg-teal-200 dark:bg-teal-900" aria-hidden="true" />
              <div className="darschin-loading-pulse h-10 w-[min(75%,340px)] rounded-xl bg-slate-200 dark:bg-slate-800" aria-hidden="true" />
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
                <div className="darschin-loading-pulse h-40 rounded-3xl bg-slate-200 dark:bg-slate-800" />
                <div className="darschin-loading-pulse h-40 rounded-3xl bg-slate-200 dark:bg-slate-800" />
                <div className="darschin-loading-pulse hidden h-40 rounded-3xl bg-slate-200 dark:bg-slate-800 lg:block" />
              </div>
              <span className="text-sm font-bold text-slate-600 dark:text-slate-300">{brandCopy('در حال آماده‌سازی فضای درس‌چین…')}</span>
            </div>
          }>
            {children}
          </Suspense>
        </AppErrorBoundary>
      </div>
  );
  const pathname = location.pathname;
  const publicProductMain = vahedchiProduct && (pathname === '/' || pathname === '/help' || publicProductPages.some(page => page.path === pathname));
  return (
    <div dir="rtl" className={"darschin-app-shell flex min-h-dvh flex-col"+(vahedchiBrandActive?" vc-app-shell"+(vahedchiProduct?" vh-product-shell":""):"")}>
      <a href={publicProductMain ? "#vh-main" : "#darschin-page-content"} onClick={event => scrollPreviewSection(event, "darschin-page-content")} className="darschin-skip-link">رفتن به محتوای اصلی</a>
      {!vahedchiProduct&&!(pathname==='/'&&vahedchiLandingPreview)&&isPashoPreviewEnabled(import.meta.env.VITE_STATIC_PREVIEW, import.meta.env.VITE_PASHO_COMPANION_PREVIEW ?? import.meta.env.VITE_TERMPA_COMPANION_PREVIEW, pathname)
        ? <PashoPreviewFrame pathname={pathname}>{routeContent}</PashoPreviewFrame>
        : routeContent}
      <SiteFooter withMobileDock={location.pathname === '/dashboard' || location.pathname === '/demo/student'} />
    </div>
  );
};

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <PreviewRouter>
          <AppRouteShell>
            <Routes>
              <Route path="/" element={<Landing />} />
              {vahedchiProduct&&publicProductPages.map(p=><Route key={p.path} path={p.path} element={<VahedchiPublicPage/>}/>)}
              {vahedchiProduct&&publicFeatureAliases.map(path=><Route key={path} path={path} element={<Navigate to="/features" replace/>}/>)}
              {/* حالت بازبینی موقت؛ با خاموش‌شدن پرچم، این مسیرها نیز غیرفعال می‌شوند. */}
              {PlannerDemo && StudentDemoWorkspace && AdminDemoWorkspace && <>
                <Route path="/demo" element={<PlannerDemo />} />
                <Route path="/demo/student" element={<StudentDemoWorkspace />} />
                <Route path="/demo/admin" element={<AdminDemoGate />} />
              </>}
              <Route path="/help" element={<StudentGuide />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/first-login" element={<FirstLoginPassword/>}/>
              <Route path="/forgot-password" element={<ForgotPassword />} />

              <Route element={<DashboardLayout />}>
                <Route element={<ProtectedRoute allowedRoles={['student']} />}>
                  <Route path="/dashboard" element={<StudentDashboard />} />
                </Route>
                <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
                  <Route path="/admin" element={<AdminDashboard />} />
                </Route>
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </AppRouteShell>
        </PreviewRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
