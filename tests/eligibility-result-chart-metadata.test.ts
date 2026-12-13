import express from 'express';
import request from 'supertest';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { db, type DatabaseSchema } from '../server/db/database';
import { generateToken } from '../server/middleware/auth';
import { eligibilityRouter } from '../server/routes/eligibility';
import type { Course, CurriculumCourse, StudentAcademicProfile, Track, User } from '../src/types';

const app = express();
app.use(express.json());
app.use('/api/eligibility', eligibilityRouter);
const user: User = { id: 'chart-metadata-student', name: 'Synthetic student', mobile: '09900009815', roles: ['student'], createdAt: '' };
const course: Course = { id: 'chart-metadata-course', name: 'Synthetic course', code: 'SCOPE01', units: 2, category: 'پایه', active: true };
const term = 'chart-metadata-term';
const chart = 'chart-metadata-chart';
const base = { curriculumId: chart, courseId: course.id, active: true };
const rowA: CurriculumCourse = { ...base, id: 'row-a', trackId: 'track-a', classification: 'TRACK_REQUIRED', suggestedSemester: 5, categoryOverride: 'تخصصی' };
const rowB: CurriculumCourse = { ...base, id: 'row-b', trackId: 'track-b', classification: 'TRACK_ELECTIVE', suggestedSemester: 7, categoryOverride: 'اختیاری' };
const common: CurriculumCourse = { ...base, id: 'row-common', classification: 'MAJOR_REQUIRED', suggestedSemester: 2, categoryOverride: 'عمومی' };
let previous: DatabaseSchema;
let profile: StudentAcademicProfile;
const evaluate = async () => {
  const res = await request(app).post('/api/eligibility/evaluate').set('Authorization', 'Bearer ' + generateToken(user)).send({});
  expect(res.status).toBe(200);
  expect(res.headers['cache-control']).toBe('no-store');
  expect(res.body.data.report.results).toHaveLength(1);
  return res.body.data.report.results[0];
};

beforeAll(async () => { await db.init(true); });
beforeEach(() => {
  previous = db.data;
  const source = previous.curricula.find(c => c.status === 'active')!;
  const template = previous.courseOfferings[0]!;
  profile = {
    userId: user.id, universityId: source.universityId, campusId: source.campusId,
    degreeLevelId: source.degreeLevelId, majorId: source.majorId, entryYearId: source.entryYearId,
    isTrackSelected: true, selectedTrackId: 'track-a', desiredTrackIds: [], currentTermId: term, updatedAt: '',
  };
  const tracks: Track[] = ['track-a', 'track-b'].map(id => ({
    ...previous.tracks[0], id, name: id, majorId: profile.majorId, active: true,
  }));
  db.data = {
    ...previous, users: [user], studentProfiles: [profile], studentPassedCourses: [],
    curricula: [{ ...source, id: chart }], curriculumCourses: [rowB, rowA],
    courses: [course], academicRules: [], tracks,
    academicTerms: [{ ...previous.academicTerms[0], id: term, active: true, isCurrent: true }],
    courseOfferings: [{ ...template, id: 'chart-metadata-offering', courseId: course.id, campusId: profile.campusId, termId: term, active: true }],
  };
});
afterEach(() => { db.data = previous; });

describe('eligibility report chart metadata follows the evaluated tracks', () => {
  it('prefers the exact official track over shared and other-track rows in either order', async () => {
    for (const rows of [[rowB, common, rowA], [rowA, common, rowB]]) {
      db.data.curriculumCourses = rows;
      const result = await evaluate();
      expect(result).toMatchObject({
        overallStatus: 'AVAILABLE', canSelect: true, classification: rowA.classification,
        suggestedSemester: rowA.suggestedSemester, category: rowA.categoryOverride,
        curriculumContext: { curriculumId: chart, classification: rowA.classification, suggestedSemester: rowA.suggestedSemester },
      });
    }
  });

  it('inherits shared metadata when the selected track assignment is disabled', async () => {
    db.data.curriculumCourses = [rowB, { ...rowA, active: false }, common];
    const result = await evaluate();
    expect(result).toMatchObject({ canSelect: true, classification: common.classification, suggestedSemester: 2, category: common.categoryOverride });
  });

  it('does not disclose another track assignment as metadata for a course outside the selected track', async () => {
    db.data.curriculumCourses = [rowB];
    const result = await evaluate();
    expect(result).toMatchObject({ overallStatus: 'NOT_IN_CURRICULUM', canSelect: false, category: course.category });
    expect(result).not.toHaveProperty('classification');
    expect(result.curriculumContext).not.toHaveProperty('suggestedSemester');
  });

  it('returns only agreed metadata across undeclared tracks without making the course ineligible', async () => {
    profile.isTrackSelected = false;
    profile.desiredTrackIds = ['track-a', 'track-b'];
    db.data.curriculumCourses = [rowB, { ...rowA, suggestedSemester: rowB.suggestedSemester }, common];
    const result = await evaluate();
    expect(result).toMatchObject({ canSelect: true, suggestedSemester: 7, category: course.category, curriculumContext: { suggestedSemester: 7 } });
    expect(result).not.toHaveProperty('classification');
    expect(result.curriculumContext).not.toHaveProperty('classification');
    expect(result.trackBreakdowns).toHaveLength(2);
  });

  it('uses the single desired track and never substitutes an unrelated chart record', async () => {
    profile.isTrackSelected = false;
    profile.desiredTrackIds = ['track-a'];
    db.data.curriculumCourses = [{ ...rowB, curriculumId: 'other-chart', trackId: 'track-a' }, rowB, rowA];
    expect(await evaluate()).toMatchObject({ canSelect: true, classification: rowA.classification, suggestedSemester: 5, category: rowA.categoryOverride });
  });

  it('does not choose a conflicting legacy duplicate from the same track', async () => {
    db.data.curriculumCourses = [common, rowA, { ...rowA, id: 'legacy-duplicate', suggestedSemester: 8 }];
    const result = await evaluate();
    expect(result).toMatchObject({ canSelect: true, classification: rowA.classification, category: rowA.categoryOverride });
    expect(result).not.toHaveProperty('suggestedSemester');
    expect(result.curriculumContext).not.toHaveProperty('suggestedSemester');
  });

  it('keeps shared metadata for an archived official track without falling back to another track', async () => {
    db.data.tracks = db.tracks.map(track => track.id === 'track-a' ? { ...track, active: false } : track);
    db.data.curriculumCourses = [rowA, rowB, common];
    expect(await evaluate()).toMatchObject({ canSelect: true, classification: common.classification, suggestedSemester: 2, category: common.categoryOverride });
  });
});
