import express from 'express';
import request from 'supertest';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { db, type DatabaseSchema } from '../server/db/database';
import { generateToken } from '../server/middleware/auth';
import { eligibilityRouter } from '../server/routes/eligibility';
import type { Course, CourseOffering, StudentAcademicProfile, User } from '../src/types';

const app = express();
app.use(express.json());
app.use('/api/eligibility', eligibilityRouter);
const userId = 'synthetic-active-recommendation';
let previous: DatabaseSchema | undefined;
beforeAll(async () => { await db.init(true); });
afterEach(() => {
  if (previous) db.data = previous;
});

describe('active curriculum paths in API recommendations', () => {
  it.each([
    { inactive: 'assignment', expected: ['B'] },
    { inactive: 'catalog course', expected: ['B'] },
    { inactive: 'none', expected: ['B', 'C', 'D'] },
    { inactive: 'none', scope: 'alternative', expected: ['B'] },
    { inactive: 'none', scope: 'official', expected: ['B'] },
    { inactive: 'none', scope: 'archived', expected: [] },
  ])('preserves active and isolated paths: $inactive / $scope', async ({ inactive, expected, scope }) => {
    previous = db.data;
    const curriculum = previous.curricula.find(row => row.status === 'active');
    const term = previous.academicTerms[0];
    if (!curriculum || !term) throw new Error('Missing synthetic curriculum fixture');
    const profile: StudentAcademicProfile = {
      userId, universityId: curriculum.universityId, campusId: curriculum.campusId,
      degreeLevelId: curriculum.degreeLevelId, majorId: curriculum.majorId,
      entryYearId: curriculum.entryYearId, isTrackSelected: false, desiredTrackIds: [],
      currentTermId: term.id, updatedAt: '',
    };
    if (scope === 'alternative') profile.desiredTrackIds = ['path-a', 'path-b'];
    if (scope === 'official' || scope === 'archived') {
      profile.isTrackSelected = true;
      profile.selectedTrackId = scope === 'official' ? 'path-a' : 'retired';
    }
    const user: User = { id: userId, name: 'Synthetic student', mobile: '09900009019', roles: ['student'], createdAt: '' };
    const ids = ['A', 'B', 'C', 'D'];
    const courses: Course[] = ids.map(id => ({
      id, code: id, name: id, units: 3, category: 'اصلی',
      active: !(id === 'C' && inactive === 'catalog course'),
    }));
    const group: CourseOffering = {
      id: 'group-a', courseId: 'A', termId: term.id, campusId: curriculum.campusId,
      groupCode: '01', instructor: 'Synthetic instructor', dayOfWeek: 'شنبه',
      startTime: '09:00', endTime: '10:00', capacity: 30, enrolledCount: 0, active: true, source: 'manual',
    };
    db.data = {
      ...previous,
      users: [user], studentProfiles: [profile], studentPassedCourses: [],
      curricula: [curriculum], courses, courseOfferings: [group],
      tracks: scope ? ['path-a', 'path-b', 'retired'].map(id => ({
        id, majorId: curriculum.majorId, code: id, name: id, active: id !== 'retired',
      })) : previous.tracks,
      curriculumCourses: ids.map(id => ({
        id: 'assignment-' + id, courseId: id, curriculumId: curriculum.id,
        suggestedSemester: 1, classification: 'MAJOR_REQUIRED',
        active: !(id === 'C' && inactive === 'assignment'),
      })),
      academicRules: ids.slice(1).map((id, i) => ({
        id: 'rule-' + id, targetCourseId: id, curriculumId: curriculum.id,
        relationshipType: 'PREREQUISITE', expression: { type: 'COURSE', courseId: ids[i] },
        ...(scope && i < 2 ? { trackId: i === 0 ? 'path-a' : 'path-b' } : {}),
      })),
    };
    const response = await request(app).post('/api/eligibility/evaluate')
      .set('Authorization', 'Bearer ' + generateToken(user)).send({});
    expect(response.status).toBe(200);
    expect(response.body.data.report.results[0].overallStatus).toBe('AVAILABLE');
    const [recommendation] = response.body.data.recommendations;
    expect(recommendation.unlockedCourseNames).toEqual(expected);
    expect(recommendation.unlockedFutureCoursesCount).toBe(expected.length);
    if (scope) expect(recommendation.trackPaths.map((item: { trackId: string | null; downstreamNames: string[] }) => [
      item.trackId, item.downstreamNames,
    ])).toEqual(scope === 'alternative' ? [['path-a', ['B']], ['path-b', []]]
      : scope === 'official' ? [['path-a', ['B']]] : [[null, []]]);
  });
});
