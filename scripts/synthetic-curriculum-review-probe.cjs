'use strict';

const assert = require('node:assert/strict');

const scopeFields = ['universityId', 'campusId', 'degreeLevelId', 'majorId', 'entryYearId'];
const scope = chart => scopeFields.map(field => chart[field]);
const assignment = row => [row.courseId, row.trackId ?? null, row.classification,
  row.suggestedSemester, row.categoryOverride ?? null, row.active];
const comparable = rows => rows.map(assignment).map(row => JSON.stringify(row)).sort();

/**
 * Exercise the same full-detail HTTP receipts used by the comparison UI,
 * but only with the caller's disposable server and synthetic credentials.
 */
async function runCurriculumReviewProbe({chart, otherEntryYearId, request, authenticated, root, student, observer, academicState}) {
  const full = id => '/api/curriculum/' + encodeURIComponent(id) + '/full';
  const clone = '/api/curriculum/' + encodeURIComponent(chart.id) + '/clone';
  assert.ok(otherEntryYearId && otherEntryYearId !== chart.entryYearId, 'Missing synthetic negative scope');
  const beforeRejectedRevision = academicState();
  const rejected = await authenticated(clone, root, 'POST', {
    entryYearId: otherEntryYearId, version: 'smoke-review-wrong-scope', name: 'Synthetic wrong scope',
    copyRules: false, revision: true,
  });
  assert.equal(rejected.status, 400, 'A same-cohort revision must reject a different cohort');
  assert.deepEqual(academicState(), beforeRejectedRevision, 'A rejected revision must not mutate academic state');

  const revision = await authenticated(clone, root, 'POST', {
    entryYearId: chart.entryYearId, version: 'smoke-review-v2', name: 'Synthetic review candidate',
    copyRules: false, revision: true,
  });
  assert.equal(revision.status, 201, 'Disposable same-cohort revision was not created');
  const draft = revision.body?.data?.curriculum;
  assert.ok(draft && draft.id !== chart.id && draft.status === 'draft' &&
    draft.version === 'smoke-review-v2' && revision.body.data.copiedRules === 0,
    'Revision receipt must identify a separate draft');
  assert.deepEqual(scope(draft), scope(chart), 'Revision did not retain the exact approved scope');

  const before = academicState();
  const [publicChart, privateDraft, guestDraft, studentDraft, unprivilegedDraft] = await Promise.all([
    request(full(chart.id)),
    authenticated(full(draft.id), root),
    request(full(draft.id)),
    authenticated(full(draft.id), student),
    authenticated(full(draft.id), observer),
  ]);
  assert.equal(publicChart.status, 200, 'Published full detail should be readable');
  assert.equal(privateDraft.status, 200, 'Privileged exact draft should be readable');
  assert.match(privateDraft.cacheControl ?? '', /(?:^|,\s*)private\b/i, 'Draft response must be private');
  assert.match(privateDraft.cacheControl ?? '', /(?:^|,\s*)no-store\b/i, 'Draft response must not be stored');
  for (const denied of [guestDraft, studentDraft, unprivilegedDraft]) {
    assert.equal(denied.status, 404, 'The same draft must not be readable outside the authorized role');
    assert.ok(denied.body?.success === false && denied.body.data === undefined,
      'A denied draft response must not disclose a snapshot');
  }

  const original = publicChart.body?.data;
  const candidate = privateDraft.body?.data;
  assert.ok(original?.curriculum?.id === chart.id && original.curriculum.status === 'active' &&
    original.curriculum.version === chart.version, 'Baseline receipt must retain its active version');
  assert.ok(candidate?.curriculum?.id === draft.id && candidate.curriculum.status === 'draft' &&
    candidate.curriculum.version === draft.version, 'Candidate receipt must match the requested draft');
  assert.deepEqual(scope(original.curriculum), scope(candidate.curriculum), 'Full receipts disagree on cohort');
  for (const snapshot of [original, candidate]) {
    assert.ok(Array.isArray(snapshot.courses) && Array.isArray(snapshot.prerequisites) &&
      Array.isArray(snapshot.corequisites), 'Full detail must contain complete comparison collections');
    assert.ok(snapshot.courses.length > 0 && snapshot.courses.every(row =>
      row.curriculumId === snapshot.curriculum.id && typeof row.active === 'boolean' &&
      Number.isInteger(row.suggestedSemester)), 'Assignment rows must carry exact version identity and active status');
    assert.ok(snapshot.prerequisites.every(row => row.curriculumId === snapshot.curriculum.id &&
      row.relationshipType === 'PREREQUISITE') && snapshot.corequisites.every(row =>
      row.curriculumId === snapshot.curriculum.id && row.relationshipType === 'COREQUISITE'),
      'Rule rows must match the snapshot and relationship type');
  }
  assert.equal(candidate.prerequisites.length + candidate.corequisites.length, 0,
    'No-rule clone unexpectedly copied academic rules');
  assert.deepEqual(comparable(candidate.courses), comparable(original.courses.filter(row => row.active)),
    'Same-cohort draft did not preserve the active assignment fields');
  assert.deepEqual(academicState(), before, 'Full-detail reads must not mutate academic state');
}

module.exports = {runCurriculumReviewProbe};
