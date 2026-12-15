import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HeroWeekPreview, groupPreviewDays, previewTimeSpan, type WeekPreviewOffering } from '../src/pages/landing-sections/HeroWeekPreview';

const a: WeekPreviewOffering = {id:'a',name:'ریاضی',units:3,day:'شنبه',time:'۰۸:۰۰ تا ۱۰:۰۰',start:'08:00',end:'10:00',tone:'blue'};
const b: WeekPreviewOffering = {...a,id:'b',name:'الکترونیک',start:'09:00',end:'11:00',tone:'amber'};
const c: WeekPreviewOffering = {...a,id:'c',day:'یکشنبه',name:'فیزیک',tone:'violet'};
describe('synthetic landing week preview', () => {
  it('orders days and times without mutating the selection', () => {
    const input=[c,b,a];
    expect(groupPreviewDays(input).map(g=>g.classes.map(item=>item.id))).toEqual([['a','b'],['c']]);
    expect(input.map(item=>item.id)).toEqual(['c','b','a']);
    expect(groupPreviewDays([])).toEqual([]);
  });
  it('scales positions to the advertised seven-hour interval', () => {
    expect(previewTimeSpan('08:00','15:00')).toEqual({offset:0,width:100});
    expect(previewTimeSpan('09:00','11:00')?.offset).toBeCloseTo(100/7);
    expect(previewTimeSpan('09:00','11:00')?.width).toBeCloseTo(200/7);
    for(const [start,end] of [['07:00','09:00'],['10:00','16:00'],['10:00','09:00'],['bad','11:00'],['09:60','11:00']]){
      expect(previewTimeSpan(start,end)).toBeNull();
    }
  });
  it('renders overlapping selections individually and labels both without relying on color', () => {
    const html=renderToStaticMarkup(<HeroWeekPreview offerings={[a,b,c]} conflictingIds={new Set(['a','b'])}/>);
    expect(html.match(/data-conflict="true"/g)).toHaveLength(2);
    expect(html.match(/تداخل زمانی/g)).toHaveLength(2);
    expect(html).toContain('data-preview-course="c" data-conflict="false"');
    expect(html).toContain('aria-label="شنبه"');
    expect(html).toContain('aria-label="یکشنبه"');
  });
  it('renders a meaningful empty state rather than a fabricated schedule', () => {
    const html=renderToStaticMarkup(<HeroWeekPreview offerings={[]} conflictingIds={new Set()}/>);
    expect(html).toContain('هنوز درسی انتخاب نکرده‌ای');
    expect(html).not.toContain('data-preview-course');
  });
});
