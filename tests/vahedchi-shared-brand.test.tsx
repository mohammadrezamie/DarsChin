import React from 'react';
import {describe,it,expect} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {getBrandIdentity,brandCopy} from '../src/brand/brand-identity';
import {BrandMark} from '../src/components/BrandMark';
import {BrandWordmark} from '../src/components/BrandWordmark';
import {isPreviewSectionAnchor} from '../src/brand/preview-section-navigation';
describe('shared preview branding',()=>{
  it('retains the current brand without opt-in and shares one new icon',()=>{
    expect(getBrandIdentity(false).name).toBe('درس‌چین');
    expect(getBrandIdentity(true).name).toBe('واحدچی');
    expect(renderToStaticMarkup(<BrandMark preview={false}/>)).toContain('app-icon.svg');
    expect(renderToStaticMarkup(<BrandMark preview/>)).toContain('vahedchi-icon.svg');
    expect(renderToStaticMarkup(<BrandWordmark preview/>)).toContain('واحدچی');
    expect(renderToStaticMarkup(<BrandWordmark preview={false}/>)).toContain('درس‌چین');
    expect(brandCopy('درس‌چین / درس‌چین',true)).toBe('واحدچی / واحدچی');
    expect(brandCopy('درس‌چین',false)).toBe('درس‌چین');
  });
  it('recognizes section IDs but never hash-router routes or arbitrary URLs',()=>{
    for(const s of ['#hero','#workspaces','#darschin-page-content'])expect(isPreviewSectionAnchor(s)).toBe(true);
    for(const s of ['#/demo/student','https://example.com/#hero','#','javascript:alert(1)','#a b'])expect(isPreviewSectionAnchor(s)).toBe(false);
  });
});
