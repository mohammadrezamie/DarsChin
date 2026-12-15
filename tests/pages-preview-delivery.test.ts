import {describe,it,expect} from 'vitest';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pagesPreviewEnvironment,finalizePagesPreview,validatePagesOutput} from '../scripts/build-pages-preview.mjs';
import {applyProductCanvasMetadata} from '../src/brand/theme-palette-values.mjs';

describe('product browser chrome before React',()=>{
  const legacy='<meta name="theme-color" content="#f5f7fa" data-dark="#171c24">';
  const product='<meta name="theme-color" content="#f3f8fa" data-dark="#101b2c">';
  it('rewrites the canonical tag exactly once without changing other metadata',()=>{
    const source='<head><meta name="color-scheme" content="light">'+legacy+'</head>';
    const expected=source.replace(legacy,product);
    expect(applyProductCanvasMetadata(source)).toBe(expected);
    expect(applyProductCanvasMetadata(expected)).toBe(expected);
  });
  it.each([legacy+product,product+legacy,legacy+legacy,product+product])(
    'rejects duplicate theme-color tags instead of shipping ambiguous browser chrome',
    (html)=>expect(()=>applyProductCanvasMetadata(html)).toThrow(/theme-color meta/)
  );
  it('rejects a matching marker outside the actual metadata tag',()=>{
    expect(()=>applyProductCanvasMetadata('<head><!-- '+legacy+' --></head>')).toThrow(/theme-color meta/);
  });
});

function fixture(){
  const dir=mkdtempSync(join(tmpdir(),'pages-fixture-'));
  mkdirSync(join(dir,'assets'));mkdirSync(join(dir,'extension'));
  writeFileSync(join(dir,'assets','index.js'),'// synthetic');
  writeFileSync(join(dir,'extension','manifest.json'),'{}');
  writeFileSync(join(dir,'darschyn-extension-v1.zip'),'fixture');
  writeFileSync(join(dir,'app-icon.svg'),'<svg/>');
  writeFileSync(join(dir,'vahedchi-icon.svg'),'<svg/>');
  writeFileSync(join(dir,'manifest.webmanifest'),JSON.stringify({icons:[{src:'/app-icon.svg'}],shortcuts:[{name:'fixture'}]}));
  writeFileSync(join(dir,'index.html'),'<meta name="theme-color" content="#f5f7fa" data-dark="#171c24"><link rel="manifest" href="/manifest.webmanifest"><link rel="icon" href="/app-icon.svg"><script src="/DarsChin/assets/index.js"></script>');
  return dir;
}
describe('main-only manual Pages preview delivery',()=>{
  it('only enables explicit static identity flags and rejects unknown modes',()=>{
    const env={VITE_OTHER:'not-public',VITE_STATIC_PREVIEW:'false',VITE_VAHEDCHI_LANDING_PREVIEW:'true',VITE_TERMPA_COMPANION_PREVIEW:'true',VITE_VAHEDCHI_RESEARCH_LAB:'true',VITE_VAHEDCHI_CHARACTER_REVIEW:'true'};
    expect(pagesPreviewEnvironment('legacy',env)).toEqual({NODE_ENV:'production',VITE_STATIC_PREVIEW:'true',VITE_VAHEDCHI_LANDING_PREVIEW:'false',VITE_PASHO_COMPANION_PREVIEW:'false',VITE_VAHEDCHI_RESEARCH_LAB:'false',VITE_VAHEDCHI_CHARACTER_REVIEW:'false',VITE_VAHEDCHI_PRODUCT_DRAFT:'false'});
    expect(pagesPreviewEnvironment('vahedchi',env).VITE_VAHEDCHI_LANDING_PREVIEW).toBe('true');
    expect(pagesPreviewEnvironment('vahedchi',env).VITE_VAHEDCHI_PRODUCT_DRAFT).toBe('true');
    expect(()=>pagesPreviewEnvironment('other',env)).toThrow();
  });
  it('produces distinct legacy and brand metadata and removes extension copies',()=>{
    for(const brand of ['legacy','vahedchi']){
      const dir=fixture();try{
        finalizePagesPreview(dir,brand,'a'.repeat(40));
        const html=readFileSync(join(dir,'index.html'),'utf8');
        expect(html).toContain('/DarsChin/assets/');
        expect(html).toContain(brand==='legacy'
          ? 'name="theme-color" content="#f5f7fa" data-dark="#171c24"'
          : 'name="theme-color" content="#f3f8fa" data-dark="#101b2c"');

        expect(existsSync(join(dir,'extension'))).toBe(false);
        expect(existsSync(join(dir,'darschyn-extension-v1.zip'))).toBe(false);
        expect(existsSync(join(dir,'manifest.webmanifest'))).toBe(brand==='legacy');
        if(brand==='legacy'){
          expect(html).toContain('/DarsChin/manifest.webmanifest');
          expect(JSON.parse(readFileSync(join(dir,'manifest.webmanifest'),'utf8')).start_url).toBe('/DarsChin/#/demo/student');
        }else{expect(html).toContain('/DarsChin/vahedchi-icon.svg');expect(html).not.toContain('rel="manifest"');}
        expect(JSON.parse(readFileSync(join(dir,'preview-version.json'),'utf8'))).toEqual({brand,source:'a'.repeat(40),synthetic:true,api:'disabled'});
      }finally{rmSync(dir,{recursive:true,force:true});}
    }
  });
  it('fails closed on unexpected output and nested source maps',()=>{
    const dir=fixture();try{
      writeFileSync(join(dir,'server.cjs'),'fixture');
      expect(()=>validatePagesOutput(dir)).toThrow();
      rmSync(join(dir,'server.cjs'));rmSync(join(dir,'extension'),{recursive:true});rmSync(join(dir,'darschyn-extension-v1.zip'));
      writeFileSync(join(dir,'assets','debug.js.map'),'fixture');
      expect(()=>validatePagesOutput(dir)).toThrow(/Forbidden/);
      rmSync(join(dir,'assets','debug.js.map'));
      writeFileSync(join(dir,'assets','records.json'),'{}');
      expect(()=>validatePagesOutput(dir)).toThrow(/Forbidden/);
    }finally{rmSync(dir,{recursive:true,force:true});}
  });
  it('retains explicit owner dispatch and main-only publish boundary',()=>{
    const workflow=readFileSync('.github/workflows/pages-preview.yml','utf8');
    expect(workflow).toContain('workflow_dispatch:');expect(workflow).not.toMatch(/^  (push|pull_request):/m);
    expect(workflow.match(/github.ref == 'refs\/heads\/main'/g)).toHaveLength(2);
    expect(workflow).toContain('needs: build-preview');expect(workflow).toContain('default: vahedchi');
  });
});

describe('stacked redesign qualification without publication',()=>{
  it('runs the existing isolated quality and browser gates for the canonical review branch only',()=>{
    for(const file of ['main-quality-gate.yml','browser-preview-gate.yml']){
      const workflow=readFileSync('.github/workflows/'+file,'utf8');
      expect(workflow).toMatch(/push:\s*\n\s*branches: \[main\]/);
      expect(workflow).toMatch(/pull_request:\s*\n\s*branches: \[main, design\/living-student-brand-lab, integration\/rebrand-main-sync-20261215, design\/student-native-navigation-20261215\]/);
      expect(workflow).toContain('contents: read');
      expect(workflow).toContain('persist-credentials: false');
      expect(workflow).toContain('Candidate head:');
      expect(workflow).toContain('Tested integration checkout:');
      expect(workflow).not.toContain('pull_request_target:');
      expect(workflow).not.toContain('deploy-pages');
    }
    const browser=readFileSync('.github/workflows/browser-preview-gate.yml','utf8');
    for(const engine of ['chromium','firefox','webkit'])expect(browser).toContain('engine: '+engine);
    expect(browser).toContain('checkout-evidence.txt');
    const publish=readFileSync('.github/workflows/pages-preview.yml','utf8');
    expect(publish).not.toMatch(/^  (push|pull_request):/m);
    expect(publish.match(/github.ref == 'refs\/heads\/main'/g)).toHaveLength(2);
  });
});
