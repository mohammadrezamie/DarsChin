// ============================================================================
// DARSCHYN (درس‌چین) - Authentication Context (Mobile Number + Password)
// ============================================================================

import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { User, UserRole } from '../types';
import { publicDemoEnabled } from '../config/demo-availability';
import { apiRequest, getStoredToken, TOKEN_STORAGE_KEY, isHostedAdminDemoEntry, refreshHostedAdminDemoSession, setStoredToken } from '../utils/api';
import { createRequestEpoch } from '../utils/request-epoch';

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  login: (mobile: string, password: string, captchaToken?: string) => Promise<{ success: boolean; error?: string; user?: User }>;
  register: (
    mobile: string,
    password: string,
    name: string,
    recoveryKey?: string,
    captchaToken?: string,
    otpChallengeId?: string,
    otpCode?: string,
    accountKind?: 'student' | import('../types').StaffRequestKind
  ) => Promise<{ success: boolean; error?: string; recoveryKey?: string; pendingApproval?: boolean }>;
  recoverPassword: (
    mobile: string,
    recoveryKey: string,
    newPassword: string
  ) => Promise<{ success: boolean; error?: string; message?: string }>;
  changePassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ success: boolean; error?: string; message?: string }>;
  logout: () => void;
  logoutWarning?: string;
  switchDemoRole: (role: UserRole) => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  isLoading: true,
  login: async () => ({ success: false }),
  register: async () => ({ success: false }),
  recoverPassword: async () => ({ success: false }),
  changePassword: async () => ({ success: false }),
  logout: () => {},
  switchDemoRole: async () => {},
  refreshUser: async () => {},
});


function decodeJwt(token: string) {
  try {
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(atob(base64).split('').map(function(c) {
        return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
    }).join(''));
    return JSON.parse(jsonPayload);
  } catch (e) {
    return null;
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    const token = getStoredToken();
    if (token) {
      const claims = decodeJwt(token);
      if (claims) {
        return {
          id: claims.id,
          mobile: claims.mobile,
          name: claims.name,
          roles: claims.roles || ['student'],
          permissions: claims.permissions || [],
        } as User;
      }
    }
    return null;
  });
  // A direct hosted admin-demo load must wait for the real session probe
  // before the route gate can redirect or mount the simulated workspace.
  const [isLoading, setIsLoading] = useState(true);
  const [logoutWarning,setLogoutWarning]=useState('');
  const authEpoch=useRef(createRequestEpoch());
  const logoutPending=useRef(false);
  const reconnectNeeded=useRef(false);
  const backgroundProbe=useRef(false);

  const fetchCurrentUser = async ():Promise<void> => {
    if(logoutPending.current)return;
    const epoch=authEpoch.current.begin();
    const token=getStoredToken();
    if(!token){reconnectNeeded.current=false;setUser(null);setIsLoading(false);return;}
    reconnectNeeded.current=false;
    setIsLoading(true);
    let res = await (isHostedAdminDemoEntry()
      ? refreshHostedAdminDemoSession<User & { token?: string }>()
      : apiRequest<User & { token?: string }>('/api/auth/me'));
    if(!authEpoch.current.isCurrent(epoch))return;
    if(getStoredToken()!==token){void fetchCurrentUser();return;}
    if(!res.success&&res.code==='AUTH_SESSION_REJECTED'&&!isHostedAdminDemoEntry()){
      const renew=async()=>{
        if(!authEpoch.current.isCurrent(epoch)||getStoredToken()!==token)return null;
        const refreshed=await apiRequest<{token:string;user:User}>('/api/auth/refresh',{method:'POST'});
        if(!authEpoch.current.isCurrent(epoch)||getStoredToken()!==token)return null;
        if(refreshed.success&&refreshed.data)setStoredToken(refreshed.data.token);
        return refreshed;
      };
      // Serialize rotation in browsers that support cross-tab Web Locks.
      const refreshed=typeof navigator!=='undefined'&&navigator.locks?await navigator.locks.request('vahedchi-session-renewal',renew):await renew();
      if(!authEpoch.current.isCurrent(epoch))return;
      if(!refreshed){void fetchCurrentUser();return;}
      if(refreshed.success&&refreshed.data){res={success:true,data:{...refreshed.data.user,token:refreshed.data.token}};}
      else res={success:false,error:refreshed.error,code:refreshed.code};
    }
    if (res.success && res.data) {
      if (res.data.token) {
        setStoredToken(res.data.token);
      }
      setUser(res.data);
    } else {
      setUser(null);
      if(res.code==='AUTH_SESSION_REJECTED')setStoredToken(null);
      else reconnectNeeded.current=true;
    }
    setIsLoading(false);
  };

  useEffect(() => {
    // Public demos stay offline. Only the hosted administrator gate needs
    // real session validation before its independent synthetic identity mounts.
    if (publicDemoEnabled && !isHostedAdminDemoEntry() && (
      window.location.pathname === '/demo' || window.location.pathname.startsWith('/demo/') ||
      (import.meta.env.VITE_STATIC_PREVIEW === 'true' && /^#\/demo(?:\/|$)/.test(window.location.hash))
    )) {
      setIsLoading(false);
      return;
    }
    const token = getStoredToken();
    if (token) {
      fetchCurrentUser();
    } else {
      setIsLoading(false);
    }
  }, []);

  useEffect(()=>{
    const check=()=>{
      if(document.visibilityState!=='visible'||logoutPending.current||backgroundProbe.current)return;
      if(import.meta.env.VITE_STATIC_PREVIEW==='true'||(publicDemoEnabled&&(window.location.pathname==='/demo'||window.location.pathname.startsWith('/demo/'))))return;
      const token=getStoredToken();if(!token)return;
      const claims=decodeJwt(token);
      if(reconnectNeeded.current||(typeof claims?.exp==='number'&&claims.exp*1000-Date.now()<86400000)){
        backgroundProbe.current=true;
        void fetchCurrentUser().finally(()=>{backgroundProbe.current=false;});
      }
    };
    const onStorage=(event:StorageEvent)=>{
      if(event.key!==TOKEN_STORAGE_KEY)return;
      if(!event.newValue){reconnectNeeded.current=false;authEpoch.current.invalidate();setUser(null);setIsLoading(false);return;}
      // Another tab may switch accounts. Never continue displaying the old
      // account's workspace while using a different browser bearer identity.
      const previous=event.oldValue?decodeJwt(event.oldValue):null,next=decodeJwt(event.newValue);
      if(previous?.id!==next?.id){
        setUser(null);setIsLoading(true);
        void fetchCurrentUser();
      }
    };
    const timer=window.setInterval(check,30*60*1000);
    document.addEventListener('visibilitychange',check);
    window.addEventListener('online',check);
    window.addEventListener('storage',onStorage);
    return()=>{window.clearInterval(timer);document.removeEventListener('visibilitychange',check);window.removeEventListener('online',check);window.removeEventListener('storage',onStorage);};
  },[]);

  const login = async (mobile: string, password: string, captchaToken?: string) => {
    if(logoutPending.current)return {success:false,error:'خروج از حساب هنوز تکمیل نشده است.'};
    const epoch=authEpoch.current.begin();
    const res = await apiRequest<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ mobile, password, captchaToken }),
    });
    if(!authEpoch.current.isCurrent(epoch))return {success:false,error:'درخواست ورود دیگر معتبر نیست.'};
    setIsLoading(false);
    if (res.success && res.data) {
      setLogoutWarning('');
      reconnectNeeded.current=false;
      setStoredToken(res.data.token);
      setUser(res.data.user);
      return { success: true, user: res.data.user };
    }
    return { success: false, error: res.error || 'خطا در ورود به حساب کاربری.' };
  };

  const register = async (mobile: string, password: string, name: string, recoveryKey?: string, captchaToken?: string, otpChallengeId?: string, otpCode?: string, accountKind:'student'|import('../types').StaffRequestKind='student') => {
    if(logoutPending.current)return {success:false,error:'خروج از حساب هنوز تکمیل نشده است.'};
    const epoch=authEpoch.current.begin();
    const res = await apiRequest<{ token?: string; user?: User & { recoveryKey?: string }; pendingApproval?: boolean }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ mobile, password, name, recoveryKey, captchaToken, otpChallengeId, otpCode, accountKind }),
    });
    if(!authEpoch.current.isCurrent(epoch))return {success:false,error:'درخواست ثبت‌نام دیگر معتبر نیست.'};
    setIsLoading(false);
    if(res.success&&res.data?.pendingApproval===true){
      setStoredToken(null);setUser(null);return {success:true,pendingApproval:true};
    }
    if (res.success && res.data?.token && res.data.user) {
      setLogoutWarning('');
      setStoredToken(res.data.token);
      setUser(res.data.user);
      return { success: true, recoveryKey: res.data.user.recoveryKey };
    }
    return { success: false, error: res.error || 'خطا در ثبت‌نام حساب کاربری.' };
  };

  const recoverPassword = async (mobile: string, recoveryKey: string, newPassword: string) => {
    const res = await apiRequest<{ message: string }>('/api/auth/recover-password', {
      method: 'POST',
      body: JSON.stringify({ mobile, recoveryKey, newPassword }),
    });
    if (res.success) {
      return { success: true, message: res.data?.message || 'رمز عبور با موفقیت بازنشانی شد.' };
    }
    return { success: false, error: res.error || 'خطا در بازنشانی رمز عبور.' };
  };

  const changePassword = async (currentPassword: string, newPassword: string) => {
    if(logoutPending.current)return {success:false,error:'خروج از حساب هنوز تکمیل نشده است.'};
    const epoch=authEpoch.current.begin();
    const res = await apiRequest<{ message: string; token: string; user?:User }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    if(!authEpoch.current.isCurrent(epoch))return {success:false,error:'درخواست تغییر رمز دیگر معتبر نیست.'};
    setIsLoading(false);
    if (res.success && typeof res.data?.token === 'string' && res.data.token) {
      // Keep this browser signed in; revoke the older token everywhere else.
      setStoredToken(res.data.token);
      if(res.data.user)setUser(res.data.user);
      return { success: true, message: res.data.message || 'رمز عبور با موفقیت تغییر یافت.' };
    }
    if (res.success) {
      // An old/API-incompatible response cannot leave a now-revoked token on
      // disk and misleadingly tell the student their session remains valid.
      setStoredToken(null);
      setUser(null);
      return { success: true, message: 'رمز عبور تغییر یافت. لطفاً دوباره وارد شوید.' };
    }
    return { success: false, error: res.error || 'خطا در تغییر رمز عبور.' };
  };

  const logout = async () => {
    if(logoutPending.current)return;
    logoutPending.current=true;
    authEpoch.current.invalidate();
    const token=getStoredToken();
    setLogoutWarning('');
    // Hide protected content while the authenticated revocation is pending.
    setIsLoading(true);
    let revoked=!token;
    try{
      if(token){
        const result=await apiRequest('/api/auth/logout',{method:'POST'});
        revoked=result.success===true;
      }
    }catch{
      revoked=false;
    }finally{
      // Local logout must still complete offline. Do not claim server
      // revocation unless the authenticated endpoint acknowledged it.
      authEpoch.current.invalidate();
      reconnectNeeded.current=false;
      setStoredToken(null);
      setUser(null);
      setLogoutWarning(revoked?'':'خروج از این مرورگر انجام شد؛ ابطال نشست‌های قبلی روی سرور تأیید نشد. در اولین فرصت با اتصال امن دوباره وارد و خارج شوید.');
      logoutPending.current=false;
      setIsLoading(false);
    }
  };

  const switchDemoRole = async (role: UserRole) => {
    if(logoutPending.current)return;
    const epoch=authEpoch.current.begin();
    setIsLoading(true);
    const res = await apiRequest<{ token: string; user: User }>('/api/auth/demo-switch', {
      method: 'POST',
      body: JSON.stringify({ role }),
    });
    if(!authEpoch.current.isCurrent(epoch))return;
    if (res.success && res.data) {
      setStoredToken(res.data.token);
      setUser(res.data.user);
    }
    setIsLoading(false);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        login,
        register,
        recoverPassword,
        changePassword,
        logout,
        logoutWarning,
        switchDemoRole,
        refreshUser: fetchCurrentUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);

/**
 * Isolated preview identity: no password, JWT, SMS or server-side authorization.
 * Wrapped around demo screens only. Real /dashboard and /admin stay protected.
 */
export const DemoAuthProvider: React.FC<{ role: 'student' | 'admin'; children: React.ReactNode }> = ({ role, children }) => {
  const realAuth = useAuth();
  const user: User = {
    id: 'demo-student',
    name: role === 'admin' ? 'مدیر آزمایشی' : 'دانشجوی آزمایشی',
    mobile: 'شمارهٔ ساختگی',
    createdAt: '2026-01-01T00:00:00.000Z',
    roles: role === 'admin' ? ['student', 'admin', 'super-admin'] : ['student'],
    permissions: role === 'admin'
      ? ['admin.panel.access', 'academic-policy.manage', 'system.settings.manage', 'student-management.read', 'curriculum.manage', 'prerequisite.manage',
        'support.manage', 'course.create', 'course.update', 'course.delete', 'backup.manage', 'import.manage']
      : [],
  };
  return (
    <AuthContext.Provider value={{
      ...realAuth,
      user,
      isLoading: false,
      logoutWarning: '',
      refreshUser: async () => {},
      logout: () => {
        if (import.meta.env.VITE_STATIC_PREVIEW === 'true') window.location.hash = '/demo';
        else window.location.assign('/demo');
      },
      switchDemoRole: async () => {},
      login: async () => ({ success: false, error: 'این حساب ساختگی است.' }),
      register: async () => ({ success: false, error: 'ثبت‌نام واقعی در دمو وجود ندارد.' }),
      recoverPassword: async () => ({ success: false, error: 'بازیابی واقعی در دمو وجود ندارد.' }),
      changePassword: async () => ({ success: false, error: 'رمز عبور واقعی در دمو وجود ندارد.' }),
    }}>
      {children}
    </AuthContext.Provider>
  );
};
