import { describe, expect, it, vi } from 'vitest';
import { provisionBrowser } from '../scripts/provision-browser-runtime.mjs';

function tools(){
  return {
    cli: vi.fn(),
    configureArchive: vi.fn(),
    probeChromium: vi.fn(async () => {}),
  };
}

describe('isolated pinned browser runtime', () => {
  it('uses the pinned Chromium only and skips APT only after launch succeeds', async () => {
    const driver = tools();
    await expect(provisionBrowser('chromium', driver)).resolves.toBe('chromium-ready');
    expect(driver.cli.mock.calls).toEqual([[['install', 'chromium']]]);
    expect(driver.probeChromium).toHaveBeenCalledTimes(1);
    expect(driver.configureArchive).not.toHaveBeenCalled();
  });

  it('installs missing libraries once and requires the same Chromium probe again', async () => {
    const driver = tools();
    driver.probeChromium.mockRejectedValueOnce(new Error('browserType.launch: Host system is missing dependencies to run browsers.'));
    await expect(provisionBrowser('chromium', driver)).resolves.toBe('chromium-repaired');
    expect(driver.cli.mock.calls).toEqual([[['install', 'chromium']], [['install-deps', 'chromium']]]);
    expect(driver.configureArchive).toHaveBeenCalledTimes(1);
    expect(driver.probeChromium).toHaveBeenCalledTimes(2);
  });

  it('does not reclassify a browser crash, download failure, or failed repair as success', async () => {
    const crash = tools();
    crash.probeChromium.mockRejectedValueOnce(new Error('Browser closed unexpectedly'));
    await expect(provisionBrowser('chromium', crash)).rejects.toThrow('Browser closed unexpectedly');
    expect(crash.configureArchive).not.toHaveBeenCalled();
    const download = tools();
    download.cli.mockImplementationOnce(() => { throw new Error('Download failed'); });
    await expect(provisionBrowser('chromium', download)).rejects.toThrow('Download failed');
    expect(download.probeChromium).not.toHaveBeenCalled();
    const failed = tools();
    failed.probeChromium.mockRejectedValue(new Error('Host system is missing dependencies to run browsers.'));
    await expect(provisionBrowser('chromium', failed)).rejects.toThrow('Host system is missing dependencies');
    expect(failed.configureArchive).toHaveBeenCalledTimes(1);
    expect(failed.probeChromium).toHaveBeenCalledTimes(2);
  });

  it('preserves explicit dependency provisioning for Firefox and WebKit and refuses unknown engines', async () => {
    for (const engine of ['firefox', 'webkit']) {
      const driver = tools();
      await expect(provisionBrowser(engine, driver)).resolves.toBe('with-deps');
      expect(driver.configureArchive).toHaveBeenCalledTimes(1);
      expect(driver.cli.mock.calls).toEqual([[['install', '--with-deps', engine]]]);
      expect(driver.probeChromium).not.toHaveBeenCalled();
    }
    const driver = tools();
    await expect(provisionBrowser('--help', driver)).rejects.toThrow('Unsupported browser');
    expect(driver.cli).not.toHaveBeenCalled();
  });
});
