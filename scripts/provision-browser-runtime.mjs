import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const noHostLibraries = /Host system is missing dependencies(?: to run browsers\.|!)/;

export async function provisionBrowser(engine, { cli, configureArchive, probeChromium }) {
  if (!['chromium', 'firefox', 'webkit'].includes(engine)) throw new Error('Unsupported browser engine');
  if (engine !== 'chromium') {
    configureArchive();
    cli(['install', '--with-deps', engine]);
    return 'with-deps';
  }

  // The actual browser proves whether system libraries are usable. The
  // hosted image often has them already, so an unrelated APT mirror outage
  // need not prevent the pinned browser from running.
  cli(['install', engine]);
  try {
    await probeChromium();
    return 'chromium-ready';
  } catch (error) {
    if (!(error instanceof Error) || !noHostLibraries.test(error.message)) throw error;
  }
  configureArchive();
  cli(['install-deps', engine]);
  await probeChromium();
  return 'chromium-repaired';
}

async function probeChromium(chromium) {
  const browser = await chromium.launch({ timeout: 15_000 });
  try {
    const page = await browser.newPage({ offline: true });
    await page.setContent('<title>Local Chromium readiness</title>', { timeout: 5_000 });
    if (await page.title() !== 'Local Chromium readiness') throw new Error('Pinned Chromium could not render a local document');
  } finally {
    await browser.close();
  }
}

async function main() {
  const [engine, runtime, ...extra] = process.argv.slice(2);
  if (!runtime || extra.length) throw new Error('Usage: provision-browser-runtime.mjs ENGINE ISOLATED_RUNTIME');
  const root = path.resolve(runtime);
  const localRequire = createRequire(path.join(root, 'package.json'));
  const cliPath = path.join(path.dirname(localRequire.resolve('playwright/package.json')), 'cli.js');
  const result = await provisionBrowser(engine, {
    cli: args => execFileSync(process.execPath, [cliPath, ...args], { stdio: 'inherit' }),
    configureArchive: () => execFileSync('bash', ['scripts/configure-browser-apt.sh'], { stdio: 'inherit' }),
    probeChromium: () => probeChromium(localRequire('playwright').chromium),
  });
  console.log(`Pinned browser provisioned: ${engine} (${result}).`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
