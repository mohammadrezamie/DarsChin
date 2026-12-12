import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

function resolveBuildConfig(command: 'build' | 'serve', mode: string, nodeEnv?: string) {
  const env = { ...process.env };
  if (nodeEnv === undefined) delete env.NODE_ENV;
  else env.NODE_ENV = nodeEnv;
  // Vite can set NODE_ENV during config resolution. Keep it separate from
  // Vitest and from every other case, including a forgotten shell export.
  return spawnSync(process.execPath, ['--input-type=module', '--eval', `
    import { resolveConfig } from 'vite';
    const config = await resolveConfig(
      { configFile: 'vite.config.ts', mode: ${JSON.stringify(mode)} },
      ${JSON.stringify(command)}, 'production', 'production'
    );
    console.log(JSON.stringify({ isProduction: config.isProduction, mode: config.mode }));
  `], { env, encoding: 'utf8', timeout: 10_000 });
}

describe('DarsChin production frontend build policy', () => {
  it.each(['test', 'development'])('rejects a build with NODE_ENV=%s', nodeEnv => {
    const result = resolveBuildConfig('build', 'production', nodeEnv);
    expect(result.error).toBeUndefined();
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('DarsChin build requires NODE_ENV=production');
  });

  it.each([undefined, 'production'])('accepts a production build with NODE_ENV=%s', nodeEnv => {
    const result = resolveBuildConfig('build', 'production', nodeEnv);
    expect(result.error).toBeUndefined();
    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({ isProduction: true, mode: 'production' });
  });

  it('does not enforce deployment mode on the Vitest development server', () => {
    const result = resolveBuildConfig('serve', 'test', 'test');
    expect(result.error).toBeUndefined();
    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({ isProduction: false, mode: 'test' });
  });
});
