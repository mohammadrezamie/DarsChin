import { execFileSync, spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

describe.skipIf(process.platform !== 'linux')('hosted Ubuntu browser archive configuration', () => {
  const script = 'scripts/configure-browser-apt.sh';
  const rewrite = (input: string) =>
    execFileSync('bash', [script, '--rewrite'], { input, encoding: 'utf8' });

  it('uses the canonical HTTPS archive for exact Azure and EC2 Ubuntu mirrors', () => {
    const input = [
      'http://azure.archive.ubuntu.com/ubuntu/',
      '  https://azure.archive.ubuntu.com/ubuntu priority:1',
      'http://us-east-1.ec2.archive.ubuntu.com/ubuntu/',
      'https://ec2.archive.ubuntu.com/ubuntu',
      'https://archive.ubuntu.com/ubuntu/',
      '',
    ].join('\n');
    const expected = [
      'https://archive.ubuntu.com/ubuntu/',
      '  https://archive.ubuntu.com/ubuntu/ priority:1',
      'https://archive.ubuntu.com/ubuntu/',
      'https://archive.ubuntu.com/ubuntu/',
      'https://archive.ubuntu.com/ubuntu/',
      '',
    ].join('\n');
    expect(rewrite(input)).toBe(expected);
    expect(rewrite(expected)).toBe(expected);
  });

  it('leaves security, other archives, comments and lookalike names intact', () => {
    const input = [
      'https://security.ubuntu.com/ubuntu/',
      'https://packages.microsoft.com/ubuntu/24.04/prod',
      '# http://azure.archive.ubuntu.com/ubuntu/',
      'http://azure.archive.ubuntu.com.example.test/ubuntu/',
      'http://azure.archive.ubuntu.com/ubuntu-ports/',
      'http://tenant.azure.archive.ubuntu.com/ubuntu/',
      'http://azure.archive.ubuntu.com/ubuntu/?release=noble',
      '',
    ].join('\n');
    expect(rewrite(input)).toBe(input);
  });

  it('refuses to edit local and self-hosted machines', () => {
    for (const runner of ['','self-hosted']) {
      const result = spawnSync('bash', [script], {
        env: { ...process.env, GITHUB_ACTIONS: 'true', RUNNER_OS: 'Linux', RUNNER_ENVIRONMENT: runner },
        encoding: 'utf8',
      });
      expect(result.status).toBe(1);
      expect(result.stderr).toMatch(/only changes the disposable GitHub-hosted Linux runner/);
    }
  });
});
