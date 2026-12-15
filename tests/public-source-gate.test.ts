import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const gate: {
  isSensitivePath: (file: string) => boolean;
  findSecretKinds: (contents: string) => string[];
  scanTrackedFiles: (root: string, names: string[]) => { path: string; type: string }[];
} = require('../scripts/check-public-source.cjs');

describe('public source safety gate', () => {
  it('blocks tracked private databases and credential file names, not safe examples', () => {
    expect(gate.isSensitivePath('data/darschyn-db.json')).toBe(true);
    expect(gate.isSensitivePath('deploy/.env.production')).toBe(true);
    expect(gate.isSensitivePath('keys/root.pem')).toBe(true);
    expect(gate.isSensitivePath('.env.example')).toBe(false);
    expect(gate.isSensitivePath('docs/SECURITY.md')).toBe(false);
  });

  it('detects common credential signatures without needing real secrets', () => {
    const fakeGitHub = 'gh' + 'p_' + 'A'.repeat(36);
    const fakeAWS = 'AK' + 'IA' + 'A'.repeat(16);
    const fakeKeyHeader = '-----BEGIN ' + 'PRIVATE KEY-----';
    expect(gate.findSecretKinds(fakeGitHub)).toContain('github-token');
    expect(gate.findSecretKinds(fakeAWS)).toContain('aws-access-key');
    expect(gate.findSecretKinds(fakeKeyHeader)).toContain('private-key');
    expect(gate.findSecretKinds('JWT_SECRET is read only from process.env')).toEqual([]);
  });

  it('returns only path and category, not the value of a found secret', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'darschin-public-gate-'));
    const token = 'gh' + 'p_' + 'B'.repeat(36);
    try {
      fs.mkdirSync(path.join(root, 'src'), { recursive: true });
      fs.writeFileSync(path.join(root, 'src', 'leak.ts'), 'export const token = "' + token + '";');
      const findings = gate.scanTrackedFiles(root, ['src/leak.ts']);
      expect(findings).toEqual([{ path: 'src/leak.ts', type: 'github-token' }]);
      expect(JSON.stringify(findings)).not.toContain(token);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});


describe('removed unsafe legacy scripts', () => {
  it('rejects executable files in the legacy folder but permits a safety notice', () => {
    expect(gate.isSensitivePath('scripts/legacy/test_root_login.cjs')).toBe(true);
    expect(gate.isSensitivePath('scripts/legacy/print-secrets.py')).toBe(true);
    expect(gate.isSensitivePath('scripts/legacy/README.md')).toBe(false);
  });
});

describe('isolated Rust research public-source boundary',()=>{
  it('rejects generated targets and SQLite sidecars while allowing source and the pinned lock',()=>{
    for(const file of ['research/laravel-student-plan/target/debug/generated','research/laravel-student-plan/student.sqlite','research/laravel-student-plan/student.sqlite-wal','research/laravel-student-plan/student.sqlite-shm','research/laravel-student-plan/student.db-journal']){
      expect(gate.isSensitivePath(file)).toBe(true);
    }
    for(const file of ['research/laravel-student-plan/src/lib.rs','research/laravel-student-plan/Cargo.lock','scripts/research/sqlite-student-plan-schema.sql']){
      expect(gate.isSensitivePath(file)).toBe(false);
    }
  });
  it('scans Rust source and Cargo locks without returning credential values',()=>{
    const root=fs.mkdtempSync(path.join(os.tmpdir(),'darschin-rust-source-'));
    const token='gh'+'p_'+'C'.repeat(36);
    try{
      fs.mkdirSync(path.join(root,'research','sample','src'),{recursive:true});
      const names=['research/sample/src/lib.rs','research/sample/Cargo.lock'];
      for(const name of names)fs.writeFileSync(path.join(root,name),token);
      const findings=gate.scanTrackedFiles(root,names);
      expect(findings).toEqual(names.map(path=>({path,type:'github-token'})));
      expect(JSON.stringify(findings)).not.toContain(token);
    }finally{fs.rmSync(root,{recursive:true,force:true});}
  });
});
