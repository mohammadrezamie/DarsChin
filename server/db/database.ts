// ============================================================================
// DARSCHYN (درس‌چین) - Database Engine & Local Persistence Layer
// ============================================================================

import fs from 'fs';
import type {RefreshSession} from '../auth/refresh-session';
import type {SmsCampaign} from '../sms/queue';
import type { SmsConfiguration, SmsDelivery } from '../sms/service';
import bcrypt from 'bcryptjs';
import { getInitialSeedData } from './seed';
import path from 'path';
import { assertExistingDatabasePresent, readPersistedJson, writeDurableJson } from './durable-json';
import { resolveBootstrapRoot } from './root-identity';
import { calculateAcademicLimits } from '../utils/academic-limits';
import { prepareCatalogRestore } from './catalog-restore';
import type { StudentPlanReceipt } from './student-plan-repository';
import type { MultiCohortDraft } from '../../src/domain/demand-multi-cohort';
import {
  User,
  University,
  Province,
  Campus,
  DegreeLevel,
  Major,
  Track,
  EntryYear,
  Curriculum,
  Course,
  CurriculumCourse,
  AcademicRule,
  
  AcademicTerm,
  CourseOffering,
  StudentAcademicProfile,
  StudentPassedCourse,
  StudentPlan,
  DemandSurvey,
  DemandResponse,
  ImportBatch,
  ImportRecord,
  AcademicPolicySettings,
  AcademicLimitInfo,
  SupportTicket, SupportMessage, BugReport, AuditLog, ErrorLog, UserRole, OtpChallenge, CaptchaChallenge
} from '../../src/types';

export const DEFAULT_ACADEMIC_SETTINGS: AcademicPolicySettings = {
  normalMinUnits: 12,
  normalMaxUnits: 20,
  gpaBonusThreshold: 17.0,
  gpaBonusMaxUnits: 24,
  summerMinUnits: 1,
  summerMaxUnits: 8,
  finalSemesterMaxUnits: 24,
  finalSemesterThresholdUnits: 24,
  finalSemesterRuleEnabled: true,
};

export interface DatabaseSchema {
  syncJobs: any[];
  syncSnapshots: any[];
  users: User[];
  universities: University[];
  provinces: Province[];
  campuses: Campus[];
  degreeLevels: DegreeLevel[];
  majors: Major[];
  tracks: Track[];
  entryYears: EntryYear[];
  academicTerms: AcademicTerm[];
  curricula: Curriculum[];
  courses: Course[];
  curriculumCourses: CurriculumCourse[];
  academicRules: AcademicRule[];
  
  courseOfferings: CourseOffering[];
  studentProfiles: StudentAcademicProfile[];
  studentPassedCourses: StudentPassedCourse[];
  studentPlans?: StudentPlan[];
  studentPlanReceipts?: StudentPlanReceipt[];
  demandSurveys: DemandSurvey[];
  demandMultiCohortDrafts?: MultiCohortDraft[];
  demandResponses: DemandResponse[];
  importBatches: ImportBatch[];
  importRecords: ImportRecord[];
  academicSettings: AcademicPolicySettings;
  supportTickets: SupportTicket[];
  supportMessages: SupportMessage[];
  bugReports: BugReport[];
  auditLogs: AuditLog[];
  errorLogs: ErrorLog[];
  otpChallenges: OtpChallenge[];
  captchaChallenges: CaptchaChallenge[];
  smsSettings?: SmsConfiguration;
  refreshSessions?: RefreshSession[];
  smsHistory?: SmsDelivery[];
  smsCampaigns?: SmsCampaign[];
}

const DATA_DIR = process.env.DARSCHYN_DATA_DIR
  ? path.resolve(process.env.DARSCHYN_DATA_DIR)
  : path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'darschyn-db.json');

/**
 * Normalize only review/sync collections introduced after the original JSON
 * database format. Safe for loading old files and applying old admin backups:
 * retain valid arrays and never silently overwrite existing review decisions.
 */
export function ensureReviewCollections(data: Partial<DatabaseSchema>): void {
  if (!Array.isArray(data.demandSurveys)) data.demandSurveys = [];
  if (!Array.isArray(data.demandMultiCohortDrafts)) data.demandMultiCohortDrafts = [];
  if (!Array.isArray(data.smsHistory)) data.smsHistory = [];
  if (!Array.isArray(data.demandResponses)) data.demandResponses = [];
  if (!Array.isArray(data.importBatches)) data.importBatches = [];
  if (!Array.isArray(data.importRecords)) data.importRecords = [];
  if (!Array.isArray(data.syncJobs)) data.syncJobs = [];
  if (!Array.isArray(data.syncSnapshots)) data.syncSnapshots = [];
}

/** Demo seed accounts are never acceptable authentication identities on a public service. */
export function isKnownDemoSeedUser(user: Pick<User, 'id' | 'mobile'>): boolean {
  return (user.id === 'usr-admin-1' && user.mobile === '09121111111') ||
    (user.id === 'usr-student-1' && user.mobile === '09120000000');
}

export class LocalDatabase {
  public data: DatabaseSchema = {
    users: [],
    universities: [],
    provinces: [],
    campuses: [],
    degreeLevels: [],
    majors: [],
    tracks: [],
    entryYears: [],
    academicTerms: [],
    curricula: [],
    courses: [],
    curriculumCourses: [],
    academicRules: [],
    
    courseOfferings: [],
    studentProfiles: [],
    studentPassedCourses: [],
    demandSurveys: [],
    demandMultiCohortDrafts: [],
    demandResponses: [],
    importBatches: [],
    importRecords: [],
    academicSettings: { ...DEFAULT_ACADEMIC_SETTINGS },
    supportTickets: [],
    supportMessages: [],
    bugReports: [],
    auditLogs: [],
    errorLogs: [],
    otpChallenges: [],
    captchaChallenges: [],
    syncJobs: [],
    syncSnapshots: [],
  };

  // Keep legacy route accessors backed by the persisted schema. Separate arrays here
  // silently lost sync history whenever the process restarted.
  public get syncJobs(): any[] {
    return this.data.syncJobs || (this.data.syncJobs = []);
  }

  public set syncJobs(value: any[]) {
    this.data.syncJobs = Array.isArray(value) ? value : [];
  }

  public get syncSnapshots(): any[] {
    return this.data.syncSnapshots || (this.data.syncSnapshots = []);
  }

  public set syncSnapshots(value: any[]) {
    this.data.syncSnapshots = Array.isArray(value) ? value : [];
  }

  private isInitialized = false;

  constructor() {
    // A guarded startup must not even recreate the missing mountpoint.
    if (process.env.DARSCHYN_REQUIRE_EXISTING_DB !== 'true') {
      this.ensureDataDir();
    }
  }

  private ensureDataDir() {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    }
  }

  public async init(seedIfEmpty = true) {
    if (this.isInitialized) return;

    // Guard *before* mkdir: if a durable volume is detached, do not recreate
    // its mount path or bootstrap an empty database there.
    assertExistingDatabasePresent(DB_FILE, process.env.DARSCHYN_REQUIRE_EXISTING_DB === 'true');
    this.ensureDataDir();
    let loadedExisting = false;
    if (fs.existsSync(DB_FILE)) {
      try {
        this.data = readPersistedJson(DB_FILE) as DatabaseSchema;
        if (!this.data.provinces) this.data.provinces = [];
        // Invalid or duplicate user IDs were already rejected by the reader.
        // Do not silently discard accounts and orphan their academic records.
        this.data.users.forEach((u) => {
          if (!Array.isArray(u.roles)) {
            u.roles = u.roles ? [(u.roles as any)] : ['student'];
          }
        });

        
        
if (!this.data.supportTickets) this.data.supportTickets = [];
        if (!this.data.supportMessages) this.data.supportMessages = [];
        if (!this.data.bugReports) this.data.bugReports = [];
        if (!this.data.auditLogs) this.data.auditLogs = [];
        ensureReviewCollections(this.data);
        if (!this.data.errorLogs) this.data.errorLogs = [];
        if (!this.data.otpChallenges) this.data.otpChallenges = [];
        if (!this.data.captchaChallenges) this.data.captchaChallenges = [];
        if (!this.data.otpChallenges) this.data.otpChallenges = [];
        if (!this.data.captchaChallenges) this.data.captchaChallenges = [];
        if (process.env.NODE_ENV === 'production') {
          const beforeCount = this.data.users.length;
          this.data.users = this.data.users.filter(user => !isKnownDemoSeedUser(user));
          if (this.data.users.length !== beforeCount) this.save();
        }
        loadedExisting = true;
      } catch (err) {
        // Staging/development can contain real student data too. Never reset
        // damaged persisted data to sample accounts under ANY environment.
        throw new Error('Unable to load persisted database; keep the original file and restore a verified backup.', { cause: err });
      }
    }

    if (seedIfEmpty && !loadedExisting) {
      const { getInitialSeedData } = await import('./seed');
      this.data = getInitialSeedData();
      if (process.env.NODE_ENV === 'production') {
        // NEVER expose well-known sample users/passwords on a public VPS.
        // Academic seed content remains visibly synthetic until explicitly
        // replaced with verified pilot catalog/curriculum data.
        this.data.users = [];
        this.data.studentProfiles = [];
        this.data.studentPassedCourses = [];
        this.data.studentPlans = [];
        this.data.otpChallenges = [];
        this.data.captchaChallenges = [];
      }
      this.save();
    }
    
        const rootMobile = process.env.ROOT_OWNER_MOBILE;
        const rootPassword = process.env.ROOT_OWNER_PASSWORD; 
        const rootRecovery = process.env.ROOT_OWNER_RECOVERY_KEY;
        
        if (!rootMobile || !rootPassword) {
            console.error('CRITICAL: ROOT_OWNER_MOBILE and ROOT_OWNER_PASSWORD must be set in environment variables.');
            if (process.env.NODE_ENV === 'production') {
                 process.exit(1);
            }
            // For testing only, allow continuing without root if not provided, but do NOT set fallbacks
        }

        // Only the reserved root identity may ever receive bootstrap privileges.
        // Do not silently promote a student because ROOT_OWNER_MOBILE collides
        // with their number (e.g. a configuration typo or a rotated number).
        const superAdmin = resolveBootstrapRoot(this.data.users, rootMobile);
        
        const allRoles = ['super-admin', 'admin', 'student'];
        const allPerms = [
            'student.access', 'student.profile.read', 'student.plan.manage', 'student.academic.read',
            'admin.panel.access', 'course.read', 'course.create', 'course.update', 'course.delete',
            'prerequisite.manage', 'corequisite.manage', 'curriculum.manage', 'offering.manage',
            'academic-policy.manage', 'student-management.read', 'support.manage', 'import.manage',
            'admin.create', 'admin.manage', 'admin.remove', 'admin.permission.manage',
            'system.settings.manage', 'backup.manage', 'demand.manage', 'demand.export', 'sms.manage'
        ];

        // If this is not the first boot, never adopt an unrelated user as
        // root. Only the reserved usr-super row may be repaired/updated.
        if (superAdmin && !Array.isArray(superAdmin.roles)) {
            throw new Error('Root account has invalid roles; manual repair required.');
        }
        if (!superAdmin && rootMobile && rootPassword) {
            this.data.users.push({
                id: 'usr-super',
                mobile: rootMobile,
                password: bcrypt.hashSync(rootPassword, 10),
                // Only a one-way verifier may be written to the new root row.
                recoveryKey: rootRecovery ? bcrypt.hashSync(rootRecovery, 10) : undefined,
                name: 'مدیر ارشد سامانه (Root)',
                roles: allRoles as UserRole[],
                permissions: allPerms,
                createdAt: new Date().toISOString()
            });
            console.log("ROOT OWNER INJECTED IN LOCAL DATABASE");
            this.save();
        } else if (superAdmin && rootMobile) {
            // Do NOT silently overwrite an existing password
            superAdmin.mobile = rootMobile;
            superAdmin.roles = allRoles as UserRole[];
            superAdmin.permissions = allPerms;
            superAdmin.name = superAdmin.name || 'مدیر ارشد سامانه (Root)';
            this.save();
        }


        
        
this.isInitialized = true;
  }

  public save(onReplaced?: () => void) {
    this.ensureDataDir();
    writeDurableJson(DB_FILE, this.data, onReplaced);
  }

  /** Publish the candidate only after rename, including when directory fsync fails late. */
  public commitCurriculumProfilePins(profiles: StudentAcademicProfile[], audit: AuditLog): void {
    this.ensureDataDir();
    const candidate:DatabaseSchema={...this.data,studentProfiles:profiles,auditLogs:[...this.auditLogs,audit]};
    writeDurableJson(DB_FILE,candidate,()=>{this.data=candidate;});
  }

  /** Append a review audit without modifying profiles or course history. */
  public commitAcademicAudit(audit: AuditLog): void {
    this.ensureDataDir();
    const candidate:DatabaseSchema={...this.data,auditLogs:[...this.auditLogs,audit]};
    writeDurableJson(DB_FILE,candidate,()=>{this.data=candidate;});
  }

  public resetToSeed() {
    // Sample accounts have known credentials and sample university data.
    // This operation can never be used against a VPS holding real students.
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Reset to demo seed data is disabled in production.');
    }
    this.data = getInitialSeedData();
    this.save();
    return this.data;
  }

  public exportBackup(): DatabaseSchema {
    // Downloadable admin backups must not contain credentials or transient auth challenges.
    // Restoring a backup preserves the current users, so this does not block account recovery.
    const safeData: DatabaseSchema = JSON.parse(JSON.stringify(this.data));
    safeData.users = safeData.users.map(({ password, recoveryKey, ...user }) => user);
    safeData.otpChallenges = [];
    safeData.captchaChallenges = [];
    // Operation receipts are internal recovery metadata, not catalogue data.
    delete safeData.studentPlanReceipts;
    // Administrative backup downloads must never export SMS provider secrets.
    // SMS delivery history is personally identifying and is not required to
    // restore the academic catalogue.
    delete safeData.smsSettings;
    delete safeData.refreshSessions;
    safeData.smsHistory = [];
    delete safeData.smsCampaigns;
    return safeData;
  }

  public importBackup(importedData: unknown) {
    // Browser uploads are for verified academic catalogues only, not disaster
    // recovery. Never let a stale backup overwrite active students, passwords,
    // JWT session versions, demand responses, OTP or SMS provider settings.
    const candidate = prepareCatalogRestore(this.data, importedData);
    this.ensureDataDir();
    // The previous implementation mutated this.data BEFORE writing the file:
    // a disk/rename error left the live process serving unsaved, divergent data.
    // Publish the candidate only after atomic rename. A later directory-fsync
    // failure can signal an uncertain durable write, but live memory still
    // matches the new file visible on disk.
    writeDurableJson(DB_FILE, candidate, () => {
      this.data = candidate;
    });
    return this.data;
  }

  // --- Getters and CRUD Helpers ---

  get users() { return this.data.users; }
  get universities() { return this.data.universities; }
  get provinces() { return this.data.provinces || []; }
  get campuses() { return this.data.campuses; }
  get degreeLevels() { return this.data.degreeLevels; }
  get majors() { return this.data.majors; }
  get tracks() { return this.data.tracks; }
  get entryYears() { return this.data.entryYears; }
  get academicTerms() { return this.data.academicTerms; }
  get curricula() { return this.data.curricula; }
  get courses() { return this.data.courses; }
  get curriculumCourses() { return this.data.curriculumCourses; }
  get academicRules() { return this.data.academicRules; }
  
  get courseOfferings() { return this.data.courseOfferings; }
  get studentProfiles() { return this.data.studentProfiles; }
  get studentPassedCourses() { return this.data.studentPassedCourses; }
  get studentPlans() { return this.data.studentPlans || (this.data.studentPlans = []); }
  get demandSurveys() { return this.data.demandSurveys || (this.data.demandSurveys = []); }
  get demandResponses() { return this.data.demandResponses || (this.data.demandResponses = []); }
  get importBatches() { return this.data.importBatches || (this.data.importBatches = []); }
  get importRecords() { return this.data.importRecords || (this.data.importRecords = []); }
  get academicSettings(): AcademicPolicySettings {
    if (!this.data.academicSettings) {
      this.data.academicSettings = { ...DEFAULT_ACADEMIC_SETTINGS };
    }
    return this.data.academicSettings;
  }
  set academicSettings(settings: AcademicPolicySettings) {
    this.data.academicSettings = { ...this.data.academicSettings, ...settings };
    this.save();
  }
  get supportTickets() { return this.data.supportTickets || []; }
  get supportMessages() { return this.data.supportMessages || []; }
  get bugReports() { return this.data.bugReports || []; }

  get auditLogs() { return this.data.auditLogs || []; }
  get errorLogs() { return this.data.errorLogs || []; }
  get otpChallenges() { return this.data.otpChallenges || []; }
  get captchaChallenges() { return this.data.captchaChallenges || []; }


  /**
   * Deterministically calculates a student's graduation progress and academic limits,
   * evaluating whether they are in their final semester.
   */
  public calculateStudentAcademicLimits(userId: string): AcademicLimitInfo {
    return calculateAcademicLimits(userId,this);
  }
}

export const db = new LocalDatabase();
