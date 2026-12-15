import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
const read=(path:string)=>readFileSync(path,'utf8');
describe('auth challenge visibility and static preview separation',()=>{
  it('renders the password and challenge in the only login form instead of a second step',()=>{
    const login=read('src/pages/auth/Login.tsx');
    expect(login.match(/<form\b/g)).toHaveLength(1);
    expect(login).toContain('id="login-mobile"');
    expect(login).toContain('id="login-password"');
    expect(login).toContain('action="login"');
    expect(login).not.toContain('handleNext');
    expect(login).toContain('if (!captchaToken)');
  });
  it('keeps real account fields off all static auth routes',()=>{
    for(const page of ['Login','Register','ForgotPassword']){
      const code=read('src/pages/auth/'+page+'.tsx');
      expect(code).toContain('staticAuthPreview ? <AuthPreviewNotice />');
    }
    const notice=read('src/components/AuthPreviewNotice.tsx');
    expect(notice).toContain('isOfflinePreview()');
    const boundary=read('src/config/preview-boundary.ts');
    expect(boundary).toContain("VITE_STATIC_PREVIEW === 'true'");
    expect(boundary).toContain("VITE_FRONTEND_ONLY_PREVIEW === 'true'");
    expect(notice).not.toMatch(/<input\b|<form\b|<img\b/);
  });
  it('preserves fail-closed challenge loading and bounded provider retry',()=>{
    const challenge=read('src/components/GuestHumanCheck.tsx');
    expect(challenge).toContain('staticAuthPreview ? <AuthPreviewNotice />');
    expect(challenge).toContain('aria-labelledby={headingId}');
    expect(challenge).toContain('controller.abort()');
    expect(challenge).toContain('setTimeout(fail, 15000)');
    expect(challenge).toContain('onToken(\'\')');
    expect(challenge).toContain('encodeURIComponent(localCaptcha.svg)');
    expect(read('server/routes/auth.ts')).toContain("requireGuestChallenge('login')");
  });
});
