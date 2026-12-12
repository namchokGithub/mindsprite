import { writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test('bounds a 1024-frame workspace and timeline and releases native resources after an 8192px import', async ({
  page,
  browserName,
}, testInfo) => {
  test.skip(
    browserName !== 'chromium',
    'Large native resource instrumentation is a Chromium benchmark, not a browser-wide memory guarantee.',
  );
  test.setTimeout(120_000);
  await page.addInitScript(() => {
    const bitmaps = new Set<ImageBitmap>();
    const workers = new Set<Worker>();
    const audit = {
      createdBitmaps: 0,
      closedBitmaps: 0,
      liveBitmaps: 0,
      peakBitmaps: 0,
      liveBitmapBytes: 0,
      peakBitmapBytes: 0,
      liveWorkers: 0,
      peakWorkers: 0,
    };
    Object.defineProperty(window, 'mindspriteResourceAudit', { value: audit });
    window.createImageBitmap = new Proxy(window.createImageBitmap, {
      async apply(target, owner, args) {
        const bitmap: ImageBitmap = await Reflect.apply(target, owner, args);
        bitmaps.add(bitmap);
        audit.createdBitmaps++;
        audit.liveBitmapBytes += bitmap.width * bitmap.height * 4;
        audit.peakBitmapBytes = Math.max(
          audit.peakBitmapBytes,
          audit.liveBitmapBytes,
        );
        audit.liveBitmaps = bitmaps.size;
        audit.peakBitmaps = Math.max(audit.peakBitmaps, bitmaps.size);
        bitmap.close = new Proxy(bitmap.close, {
          apply(close, value, parameters) {
            if (bitmaps.delete(bitmap)) {
              audit.closedBitmaps++;
              audit.liveBitmapBytes -= bitmap.width * bitmap.height * 4;
              audit.liveBitmaps = bitmaps.size;
            }
            return Reflect.apply(close, value, parameters);
          },
        });
        return bitmap;
      },
    });
    const NativeWorker = window.Worker;
    window.Worker = class extends NativeWorker {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        workers.add(this);
        audit.liveWorkers = workers.size;
        audit.peakWorkers = Math.max(audit.peakWorkers, workers.size);
      }
      terminate() {
        workers.delete(this);
        audit.liveWorkers = workers.size;
        super.terminate();
      }
    };
  });
  await page.goto('/#/projects');
  await page.getByRole('button', { name: 'New project', exact: true }).click();
  await page
    .getByRole('textbox', { name: 'Project name', exact: true })
    .fill('Large sheet benchmark');
  await page
    .getByRole('button', { name: 'Create project', exact: true })
    .click();
  await page.getByRole('link', { name: 'Manage assets', exact: true }).click();
  const fixture = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 8192;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#50b428';
    for (let row = 0; row < 32; row++)
      for (let column = 0; column < 32; column++)
        context.fillRect(column * 256 + 32, row * 256 + 32, 64, 64);
    const image = canvas.toDataURL('image/png').split(',')[1]!;
    canvas.width = canvas.height = 0;
    return image;
  });
  const source = Buffer.from(fixture, 'base64');
  const importStart = performance.now();
  await page.getByLabel('Choose image files').setInputFiles({
    name: 'large.png',
    mimeType: 'image/png',
    buffer: source,
  });
  await expect(
    page.getByText('1 imported, 0 failed.', { exact: true }),
  ).toBeVisible({ timeout: 30_000 });
  const importMs = performance.now() - importStart;
  await page.getByRole('link', { name: 'Open workspace', exact: true }).click();
  await page
    .getByRole('button', { name: 'Select image large.png', exact: true })
    .click();
  await expect(page.getByText('Image ready', { exact: true })).toHaveCount(1);
  await page.getByRole('button', { name: 'Slicer', exact: true }).click();
  await page.getByRole('spinbutton', { name: 'Rows', exact: true }).fill('32');
  await page
    .getByRole('spinbutton', { name: 'Columns', exact: true })
    .fill('32');
  await page.getByLabel('Skip empty frames', { exact: true }).uncheck();
  const sliceStart = performance.now();
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  const strip = page.getByRole('region', { name: 'Frames', exact: true });
  await expect(
    strip.getByText('1024 frames · 0 selected', { exact: true }),
  ).toBeVisible({ timeout: 30_000 });
  const sliceMs = performance.now() - sliceStart;
  const frameButtons = strip.getByRole('button', { name: /^Frame \d+$/ });
  expect(await frameButtons.count()).toBeLessThanOrEqual(32);
  const mountedFrames = await frameButtons.count();
  const initialFrameId = await strip
    .getByRole('button', { name: 'Frame 1', exact: true })
    .getAttribute('data-frame-id');
  await strip.getByRole('button', { name: 'Frame 1', exact: true }).click();
  await page
    .getByRole('spinbutton', { name: 'Frame number', exact: true })
    .fill('1024');
  await page.getByRole('button', { name: 'Show frame', exact: true }).click();
  await expect(
    strip.getByRole('button', { name: 'Frame 1024', exact: true }),
  ).toBeVisible();
  expect(await frameButtons.count()).toBeLessThanOrEqual(32);
  await page
    .getByRole('button', { name: 'Move active here', exact: true })
    .click();
  await expect(
    strip.getByRole('button', { name: 'Frame 1024', exact: true }),
  ).toHaveAttribute('data-frame-id', initialFrameId!);
  await strip
    .getByRole('button', { name: 'Frame 1024', exact: true })
    .click({ modifiers: ['ControlOrMeta'] });
  await expect(
    strip.getByText('1024 frames · 0 selected', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Animation', exact: true }).click();
  await page
    .getByRole('button', { name: 'New collection', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'New animation', exact: true })
    .click();
  const timeline = page.getByRole('region', {
    name: 'Animation timeline',
    exact: true,
  });
  await expect(timeline.getByText(/1024 entries/)).toBeVisible();
  expect(
    await timeline
      .getByRole('button', { name: /^Timeline frame \d+$/ })
      .count(),
  ).toBeLessThanOrEqual(24);
  const mountedTimelineEntries = await timeline
    .getByRole('button', { name: /^Timeline frame \d+$/ })
    .count();
  const firstTimelineId = await timeline
    .getByRole('button', { name: 'Timeline frame 1', exact: true })
    .getAttribute('data-frame-id');
  await page
    .getByRole('spinbutton', { name: 'Timeline entry number', exact: true })
    .fill('1024');
  await page.getByRole('button', { name: 'Show entry', exact: true }).click();
  await expect(
    timeline.getByRole('button', { name: 'Timeline frame 1024', exact: true }),
  ).toBeVisible();
  expect(
    await timeline
      .getByRole('button', { name: /^Timeline frame \d+$/ })
      .count(),
  ).toBeLessThanOrEqual(24);
  await page
    .getByRole('spinbutton', { name: 'Timeline entry number', exact: true })
    .fill('1');
  await page.getByRole('button', { name: 'Show entry', exact: true }).click();
  await page
    .getByRole('spinbutton', { name: 'Timeline entry number', exact: true })
    .fill('1024');
  await page
    .getByRole('button', { name: 'Move current here', exact: true })
    .click();
  await expect(
    timeline.getByRole('button', { name: 'Timeline frame 1024', exact: true }),
  ).toHaveAttribute('data-frame-id', firstTimelineId!);
  await page.getByRole('link', { name: 'All projects', exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(
        () => Reflect.get(window, 'mindspriteResourceAudit').liveWorkers,
      ),
    )
    .toBe(0);
  await expect
    .poll(() =>
      page.evaluate(
        () => Reflect.get(window, 'mindspriteResourceAudit').liveBitmaps,
      ),
    )
    .toBe(0);
  const resources: unknown = await page.evaluate(() =>
    Reflect.get(window, 'mindspriteResourceAudit'),
  );
  const report = {
    sourceDimensions: [8192, 8192],
    sourceRgbaBytes: 268435456,
    sourcePngBytes: source.byteLength,
    frames: 1024,
    mountedFrames,
    mountedTimelineEntries,
    importMs,
    sliceMs,
    resources,
    notes:
      'Headless Chromium. Bitmap counts cover window allocations, not worker-internal decode or GPU memory. Timing is observational and has no device-independent pass threshold.',
  };
  const reportPath = testInfo.outputPath('performance-workload.json');
  await writeFile(reportPath, JSON.stringify(report, null, 2));
  await testInfo.attach('performance-workload.json', {
    path: reportPath,
    contentType: 'application/json',
  });
  // Asset metadata is paged independently from the virtualized frame strips.
  await page
    .getByRole('link', { name: 'Open Large sheet benchmark', exact: true })
    .click();
  await page.getByRole('link', { name: 'Manage assets', exact: true }).click();
  const tiny = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const bytes = canvas.toDataURL('image/png').split(',')[1]!;
    canvas.width = canvas.height = 0;
    return bytes;
  });
  await page.getByLabel('Choose image files').setInputFiles(
    Array.from({ length: 25 }, (_, index) => ({
      name: `tiny-${index}.png`,
      mimeType: 'image/png',
      buffer: Buffer.from(tiny, 'base64'),
    })),
  );
  await expect(
    page.getByText('25 imported, 0 failed.', { exact: true }),
  ).toBeVisible({ timeout: 15_000 });
  const library = page.getByRole('region', {
    name: 'Asset library',
    exact: true,
  });
  await expect(library.getByRole('article')).toHaveCount(24);
  await page.getByRole('button', { name: 'Next images', exact: true }).click();
  await expect(library.getByRole('article')).toHaveCount(2);
});
