import { readFileSync } from 'node:fs';
import { describe,expect,it } from 'vitest';
const read=(p:string)=>readFileSync(p,'utf8');
describe('root frontend-only preview distribution',()=>{
  it('uses the dedicated frontend-only build with no production server bundling',()=>{
    const config=JSON.parse(read('vercel.json'));
    expect(config.buildCommand).toBe('node scripts/build-vercel-preview.mjs');
    expect(config.outputDirectory).toBe('dist');
    expect(config.rewrites.some((r:{source:string,destination:string})=>r.source==='/help'&&r.destination==='/index.html')).toBe(true);
    const build=read('scripts/build-vercel-preview.mjs');
    expect(build).toContain("VITE_STATIC_PREVIEW:'false'");
    expect(build).toContain("VITE_FRONTEND_ONLY_PREVIEW:'true'");
    expect(build).toContain("manifest.start_url='/demo/student'");
    expect(build).not.toContain('esbuild');
  });
  it('keeps hosted administrator preview gated without changing Pages routing',()=>{
    const app=read('src/App.tsx');
    expect(app).toContain("VITE_STATIC_PREVIEW === 'true' ? HashRouter : BrowserRouter");
    expect(app).toContain('if (isFrontendOnlyPreview()) return <Navigate to="/login" replace />');
    expect(app).toContain('if (isOfflinePreview()) return <Navigate to="/login" replace />');
    expect(app).toContain('if (!adminWorkspaceAccess(user).isAdmin)');
    expect(read('src/pages/auth/Login.tsx')).toContain('!isFrontendOnlyPreview() && <Link to="/demo/admin"');
  });
});
