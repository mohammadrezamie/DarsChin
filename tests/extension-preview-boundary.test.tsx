import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {afterEach,describe,expect,it,vi} from 'vitest';
import {ExtensionDownload} from '../src/components/ExtensionDownload';
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();});
describe('extension distribution follows the common offline boundary',()=>{
  it.each([['true','false'],['false','true'],['true','true']])('denies ZIP on offline build flags %s %s',(pages,root)=>{
    vi.stubEnv('VITE_STATIC_PREVIEW',pages);
    vi.stubEnv('VITE_FRONTEND_ONLY_PREVIEW',root);
    const network=vi.fn();
    vi.stubGlobal('fetch',network);
    const html=renderToStaticMarkup(<ExtensionDownload className="fixture"/>);
    expect(html).toContain('دانلود افزونه در این نسخه در دسترس نیست.');
    expect(html).not.toContain('<button');
    expect(network).not.toHaveBeenCalled();
  });
  it('retains the live availability state without pretending the archive is ready',()=>{
    vi.stubEnv('VITE_STATIC_PREVIEW','false');
    vi.stubEnv('VITE_FRONTEND_ONLY_PREVIEW','false');
    const html=renderToStaticMarkup(<ExtensionDownload className="fixture"/>);
    expect(html).toContain('در حال بررسی دانلود افزونه');
    expect(html).not.toContain('<button');
  });
});
