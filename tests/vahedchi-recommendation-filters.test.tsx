import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { filterRecommendationRows, RecommendationsPanel } from '../src/components/RecommendationsPanel';
import type { CourseRecommendation } from '../src/types';

const row = (courseId: string, offeringId: string | undefined, courseName: string, courseCode: string, priority: CourseRecommendation['priority']): CourseRecommendation => ({
  courseId, offeringId, courseName, courseCode, priority, units: 3, category: 'اصلی',
  score: 80, suggestedSemester: 4, unlockedFutureCoursesCount: 0, unlockedCourseNames: [], reasons: ['دلیل نمونه'],
});
const a = row('c1', 'g1', 'ریاضی مهندسی', '۱۲۰', 'HIGH');
const b = row('c1', 'g2', 'ریاضی مهندسی', '120', 'MEDIUM');
const c = row('c2', undefined, 'کنترل', 'C-10', 'LOW');
const rows = [a, b, c];

describe('student recommendation presentation filters', () => {
  it('preserves original ordering and offering identity without mutating engine rows', () => {
    expect(filterRecommendationRows(rows, ['g2'], '', 'all', 'all')).toEqual(rows);
    expect(filterRecommendationRows(rows, ['g2'], '', 'all', 'selected')).toEqual([b]);
    expect(filterRecommendationRows(rows, ['g2'], '', 'all', 'unselected')).toEqual([a, c]);
    expect(rows).toEqual([a, b, c]);
  });
  it('combines normalized Persian and mixed-digit search with priority and selection', () => {
    expect(filterRecommendationRows(rows, ['g2'], 'رياضي', 'HIGH', 'unselected')).toEqual([a]);
    expect(filterRecommendationRows(rows, ['g2'], '١٢٠', 'MEDIUM', 'selected')).toEqual([b]);
    expect(filterRecommendationRows(rows, [], 'ك نترل', 'all', 'all')).toEqual([]);
    expect(filterRecommendationRows(rows, [], 'كنترل', 'LOW', 'unselected')).toEqual([c]);
    expect(filterRecommendationRows(rows, ['g2'], 'not-found', 'all', 'all')).toEqual([]);
  });
  it('renders actual selection markers, visible filter labels, and no plan action for missing group', () => {
    const toggle = vi.fn();
    const html = renderToStaticMarkup(<RecommendationsPanel recommendations={rows} evaluations={[]} selectedOfferingIds={['g2']} onToggleScheduleOffering={toggle}/>);
    expect(html).toContain('جست‌وجوی پیشنهادها');
    expect(html).toContain('وضعیت در برنامه');
    expect(html.match(/data-recommendation-row=/g)).toHaveLength(3);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html.match(/aria-pressed="false"/g)).toHaveLength(1);
    expect(toggle).not.toHaveBeenCalled();
  });
});
