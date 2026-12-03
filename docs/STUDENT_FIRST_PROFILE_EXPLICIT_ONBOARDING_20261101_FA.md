# Explicit academic profile setup for new students

**Original record: November 1, 2026.** This note describes the first step of guided student onboarding. It does not establish a university regulation.

## What failed

On the first `GET /api/student/profile` for a new account, the server previously saved the first university, campus, degree, major, and cohort in the database without asking the student. This could show the wrong chart, miscalculate prerequisites or academic progress, and make an incomplete profile look complete. Even reading the profile caused a database write.

`PUT /api/student/profile` could also fill missing values from the first database row without checking that the campus belongs to the university or the major belongs to the degree. The profile dialog made a preferred track mandatory even for a student without an official track, contrary to the onboarding design.

## Corrected contract

1. **Read without writing.** If the account has no profile, `GET /api/student/profile` returns HTTP 200 with `{profile:null,curriculum:null,needsSetup:true}` and `Cache-Control: private, no-store`. It does not create a record, call `db.save()`, or guess a chart.
2. **Start at step one.** The dashboard treats a missing profile as normal, clears stale state from a previous account, presents the first of the seven steps, and prompts the student to complete their academic profile. Later stages remain unavailable until valid data is saved.
3. **Create only from valid choices.** `PUT /api/student/profile` requires the new account to supply a valid university, campus, degree, major, cohort, and term. The campus must belong to that university and the major to that degree. Unknown or inactive IDs are rejected.
4. **Preserve unrelated fields in partial updates.** Updating GPA or other profile fields keeps existing valid values and the student number when not changed. A write failure restores the prior state in memory.
5. **Keep the track optional.** A student who does not have an official track is not required to provide a preferred one. A submitted track must be active and belong to that major. An official track is recorded only with a valid ID in that major.
6. **Require one chart.** If multiple active charts match the same scope, the service does not pick the first. A manager must resolve the ambiguity.

## Acceptance and boundaries

`tests/student-first-profile-explicit-onboarding.test.tsx` uses a synthetic student token to cover reads without writes, reading the plan before setup, rejecting invalid academic IDs or tracks, allowing optional tracks, preserving fields in a partial GPA update, rolling back disk errors, and rendering the correct first-step action.

No new Islamic Azad University or general-education rule is inferred, and no real student data is migrated, reset, or deleted. Work on the live server or its GitHub integration requires separate authorization. Official rule validation still needs authoritative sources and an owner decision.
