import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test as base, type BrowserContext } from '@playwright/test';
export { expect } from '@playwright/test';
export type { Page } from '@playwright/test';

/**
 * macOS Playwright WebKit's ephemeral context rejects even memory-backed Blobs
 * in native IndexedDB. Use a fresh normal profile for its storage workflows.
 * This tests production data formats without changing the application schema.
 */
export const test = base.extend({
  context: async (
    {
      context: original,
      browserName,
      playwright,
      contextOptions,
      baseURL,
      viewport,
      deviceScaleFactor,
      userAgent,
      isMobile,
      hasTouch,
      locale,
      colorScheme,
      reducedMotion,
      timezoneId,
      permissions,
      acceptDownloads,
      serviceWorkers,
    },
    use,
    testInfo,
  ) => {
    if (browserName !== 'webkit') {
      await use(original);
      return;
    }
    const profile = await mkdtemp(join(tmpdir(), 'mindsprite-webkit-'));
    let persistent: BrowserContext | undefined;
    let ownsTrace = false;
    try {
      persistent = await playwright.webkit.launchPersistentContext(profile, {
        ...contextOptions,
        baseURL,
        viewport,
        deviceScaleFactor,
        userAgent,
        isMobile,
        hasTouch,
        locale,
        colorScheme,
        reducedMotion,
        timezoneId,
        permissions,
        acceptDownloads,
        serviceWorkers,
        headless: true,
      });
      try {
        await persistent.tracing.start({
          screenshots: true,
          snapshots: true,
          sources: true,
        });
        ownsTrace = true;
      } catch (error) {
        // Playwright's artifact recorder can already own tracing on this context.
        if (
          !(error instanceof Error) ||
          !error.message.includes('already started')
        )
          throw error;
      }
      await use(persistent);
    } finally {
      if (persistent) {
        if (ownsTrace) {
          const failed = testInfo.status !== testInfo.expectedStatus;
          const path = failed
            ? testInfo.outputPath('webkit-persistent-trace.zip')
            : undefined;
          await persistent.tracing.stop(path ? { path } : undefined);
          if (path)
            await testInfo.attach('webkit-persistent-trace', {
              path,
              contentType: 'application/zip',
            });
        }
        await persistent.close();
      }
      await rm(profile, { recursive: true, force: true });
    }
  },
});
