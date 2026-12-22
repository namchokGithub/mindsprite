import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { unzipSync } from 'fflate';

declare const ImageDecoder: {
  new (options: { data: Uint8Array; type: string }): {
    tracks: {
      ready: Promise<void>;
      selectedTrack: { frameCount: number } | null;
    };
    decode(options: { frameIndex: number }): Promise<{ image: VideoFrame }>;
    close(): void;
  };
};
async function animationFrames(page: Page, bytes: Uint8Array, mime: string) {
  return page.evaluate(
    async ({ data, type }) => {
      const decoder = new ImageDecoder({ data: new Uint8Array(data), type });
      try {
        await decoder.tracks.ready;
        const results = [];
        for (
          let index = 0;
          index < (decoder.tracks.selectedTrack?.frameCount ?? 0);
          index++
        ) {
          const { image } = await decoder.decode({ frameIndex: index });
          try {
            const canvas = document.createElement('canvas');
            canvas.width = image.displayWidth;
            canvas.height = image.displayHeight;
            const context = canvas.getContext('2d');
            if (!context) throw new Error('Canvas unavailable');
            context.drawImage(image, 0, 0);
            results.push({
              width: canvas.width,
              height: canvas.height,
              rgba: Array.from(context.getImageData(2, 2, 1, 1).data),
              alpha: context.getImageData(0, 0, 1, 1).data[3],
            });
          } finally {
            image.close();
          }
        }
        return results;
      } finally {
        decoder.close();
      }
    },
    { data: Array.from(bytes), type: mime },
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function record(value: unknown): Record<string, unknown> {
  if (!isRecord(value)) throw new Error('Expected a metadata record');
  return value;
}
function records(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) throw new Error('Expected metadata records');
  return value.map(record);
}
function json(bytes: Uint8Array): Record<string, unknown> {
  const value: unknown = JSON.parse(new TextDecoder().decode(bytes));
  return record(value);
}
async function generatedDownload(page: Page, expectedFilename?: string) {
  await page
    .getByRole('button', { name: 'Generate export', exact: true })
    .click();
  const link = page.getByRole('link', { name: 'Download result', exact: true });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('href', /^blob:/);
  if (expectedFilename)
    await expect(link).toHaveAttribute('download', expectedFilename);
  const waiting = page.waitForEvent('download');
  await link.click();
  const download = await waiting;
  const path = await download.path();
  if (!path) throw new Error('Export has no local download path');
  return {
    bytes: await readFile(path),
    filename: download.suggestedFilename(),
  };
}
async function decoded(
  page: Page,
  bytes: Uint8Array,
  type: string,
  points: [number, number][],
) {
  return page.evaluate(
    async ({ data, mime, positions }) => {
      const bitmap = await createImageBitmap(
        new Blob([new Uint8Array(data)], { type: mime }),
      );
      try {
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas is unavailable');
        ctx.drawImage(bitmap, 0, 0);
        return {
          width: bitmap.width,
          height: bitmap.height,
          pixels: positions.map(([x, y]) =>
            Array.from(ctx.getImageData(x, y, 1, 1).data),
          ),
        };
      } finally {
        bitmap.close();
      }
    },
    { data: Array.from(bytes), mime: type, positions: points },
  );
}

test('exports rendered PNG, sheet, ZIP, JSON, GIF, WebP and APNG then restores a project without replacing its source', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.goto('/#/projects');
  await page.getByRole('button', { name: 'New project', exact: true }).click();
  await page
    .getByRole('textbox', { name: 'Project name', exact: true })
    .fill('Export fixture');
  await page
    .getByRole('button', { name: 'Create project', exact: true })
    .click();
  await expect(page).toHaveURL(/#\/projects\/[^/]+$/);
  const originalWorkspace = page.url();
  await page.getByRole('link', { name: 'Manage assets', exact: true }).click();
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 8;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is unavailable');
    ctx.fillStyle = '#ff0000';
    ctx.fillRect(1, 1, 6, 6);
    ctx.fillStyle = '#00ff00';
    ctx.fillRect(9, 1, 6, 6);
    const encoded = canvas.toDataURL('image/png').split(',')[1];
    if (!encoded) throw new Error('Fixture was not encoded');
    return encoded;
  });
  const originalImage = Buffer.from(base64, 'base64');
  await page.locator('input[type=file]').setInputFiles({
    name: 'two-frames.png',
    mimeType: 'image/png',
    buffer: originalImage,
  });
  await expect(
    page.getByText('1 imported, 0 failed.', { exact: true }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Open workspace', exact: true }).click();
  await page
    .getByRole('button', { name: 'Select image two-frames.png', exact: true })
    .click();
  await page.getByRole('button', { name: 'Slicer', exact: true }).click();
  await page.getByRole('spinbutton', { name: 'Rows', exact: true }).fill('1');
  await page
    .getByRole('spinbutton', { name: 'Columns', exact: true })
    .fill('2');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(
    page
      .getByRole('region', { name: 'Frames', exact: true })
      .locator('[data-frame-id]'),
  ).toHaveCount(2);
  await page.getByRole('button', { name: 'Animation', exact: true }).click();
  await page
    .getByRole('button', { name: 'New collection', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'New animation', exact: true })
    .click();
  await expect(
    page
      .getByRole('region', { name: 'Animation timeline', exact: true })
      .locator('[data-frame-id]'),
  ).toHaveCount(2);
  const separator = page.getByRole('separator', {
    name: 'Resize Project Explorer',
    exact: true,
  });
  await separator.focus();
  await page.keyboard.press('ArrowRight');
  await expect(separator).toHaveAttribute('aria-valuenow', '270');
  await expect(page.getByText('Layout saved', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Export Center', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Export Center', exact: true }),
  ).toBeVisible();
  await page
    .getByRole('combobox', { name: 'Export frames', exact: true })
    .click();
  await page
    .getByRole('option', { name: 'All project frames', exact: true })
    .click();
  await page
    .getByRole('textbox', { name: 'File name', exact: true })
    .fill('hero');
  await page
    .getByRole('combobox', { name: 'Sheet layout', exact: true })
    .click();
  await page
    .getByRole('option', { name: 'Horizontal strip', exact: true })
    .click();
  await page
    .getByRole('spinbutton', { name: 'Outer padding', exact: true })
    .fill('1');
  await page
    .getByRole('spinbutton', { name: 'Cell spacing', exact: true })
    .fill('1');
  await page.getByRole('spinbutton', { name: 'Scale', exact: true }).fill('2');
  await expect(
    page.getByRole('img', { name: 'Export output preview', exact: true }),
  ).toBeVisible();
  const sheet = await generatedDownload(page, 'hero.png');
  expect(sheet.filename).toBe('hero.png');
  expect(
    await decoded(page, sheet.bytes, 'image/png', [
      [0, 0],
      [4, 4],
      [22, 4],
    ]),
  ).toEqual({
    width: 38,
    height: 20,
    pixels: [
      [0, 0, 0, 0],
      [255, 0, 0, 255],
      [0, 255, 0, 255],
    ],
  });

  const format = page.getByRole('combobox', {
    name: 'Export format',
    exact: true,
  });
  const selectFormat = async (option: string) => {
    await format.click();
    await page.getByRole('option', { name: option, exact: true }).click();
  };
  await selectFormat('Individual PNG (first frame)');
  await page
    .getByRole('spinbutton', { name: 'Start number', exact: true })
    .fill('7');
  await page
    .getByRole('spinbutton', { name: 'Number digits', exact: true })
    .fill('3');
  const png = await generatedDownload(page, 'hero_007.png');
  expect(png.filename).toBe('hero_007.png');
  expect(
    await decoded(page, png.bytes, 'image/png', [
      [0, 0],
      [2, 2],
    ]),
  ).toEqual({
    width: 16,
    height: 16,
    pixels: [
      [0, 0, 0, 0],
      [255, 0, 0, 255],
    ],
  });

  await selectFormat('ZIP of PNG frames + JSON');
  const zip = await generatedDownload(page, 'hero.zip');
  expect(zip.filename).toBe('hero.zip');
  const files = unzipSync(zip.bytes);
  expect(Object.keys(files).sort()).toEqual([
    'hero_007.png',
    'hero_008.png',
    'metadata.json',
  ]);
  const zippedGreen = files['hero_008.png'];
  if (!zippedGreen) throw new Error('ZIP frame is missing');
  expect(
    await decoded(page, zippedGreen, 'image/png', [
      [0, 0],
      [2, 2],
    ]),
  ).toEqual({
    width: 16,
    height: 16,
    pixels: [
      [0, 0, 0, 0],
      [0, 255, 0, 255],
    ],
  });
  const zipMetadata = files['metadata.json'];
  if (!zipMetadata) throw new Error('ZIP metadata is missing');
  expect(
    records(json(zipMetadata).frames).map((frame) => frame.filename),
  ).toEqual(['hero_007.png', 'hero_008.png']);

  await selectFormat('JSON metadata');
  const metadataOutput = await generatedDownload(page, 'hero.json');
  expect(metadataOutput.filename).toBe('hero.json');
  const metadata = json(metadataOutput.bytes);
  expect(metadata).toMatchObject({
    format: 'mindsprite-export',
    version: 1,
    scale: 2,
    sheet: { width: 38, height: 20, columns: 2, rows: 1 },
  });
  const originalFrames = records(metadata.frames);
  expect(originalFrames.map((frame) => frame.rect)).toEqual([
    {
      frameId: originalFrames[0]?.frameId,
      index: 0,
      x: 2,
      y: 2,
      width: 16,
      height: 16,
    },
    {
      frameId: originalFrames[1]?.frameId,
      index: 1,
      x: 20,
      y: 2,
      width: 16,
      height: 16,
    },
  ]);
  expect(originalFrames.map((frame) => frame.sourceRect)).toEqual([
    { x: 0, y: 0, width: 8, height: 8 },
    { x: 8, y: 0, width: 8, height: 8 },
  ]);

  await selectFormat('Animated GIF');
  const gif = await generatedDownload(page, 'hero.gif');
  expect(gif.filename).toBe('hero.gif');
  expect(
    await decoded(page, gif.bytes, 'image/gif', [
      [0, 0],
      [2, 2],
    ]),
  ).toEqual({
    width: 16,
    height: 16,
    pixels: [
      [0, 0, 0, 0],
      [255, 0, 0, 255],
    ],
  });

  await selectFormat('Individual WebP (first frame)');
  const webp = await generatedDownload(page, 'hero_007.webp');
  const still = await decoded(page, webp.bytes, 'image/webp', [
    [0, 0],
    [4, 4],
  ]);
  expect(still).toMatchObject({ width: 16, height: 16 });
  expect(still.pixels[0]?.[3]).toBe(0);
  expect(still.pixels[1]?.[0]).toBeGreaterThan(220);
  expect(still.pixels[1]?.[3]).toBe(255);
  await selectFormat('Animated PNG (APNG)');
  const apng = await generatedDownload(page, 'hero.apng');
  expect(await animationFrames(page, apng.bytes, 'image/png')).toEqual([
    { width: 16, height: 16, rgba: [255, 0, 0, 255], alpha: 0 },
    { width: 16, height: 16, rgba: [0, 255, 0, 255], alpha: 0 },
  ]);
  await selectFormat('Animated WebP');
  const animatedWebp = await generatedDownload(page, 'hero.webp');
  const webpFrames = await animationFrames(
    page,
    animatedWebp.bytes,
    'image/webp',
  );
  expect(webpFrames).toHaveLength(2);
  expect(
    webpFrames.map((frame) => [frame.width, frame.height, frame.alpha]),
  ).toEqual([
    [16, 16, 0],
    [16, 16, 0],
  ]);
  expect(webpFrames[0]?.rgba[0]).toBeGreaterThan(220);
  expect(webpFrames[1]?.rgba[1]).toBeGreaterThan(220);

  const backupWaiting = page.waitForEvent('download');
  await page
    .getByRole('button', { name: 'Backup project', exact: true })
    .click();
  const backup = await backupWaiting;
  expect(backup.suggestedFilename()).toBe('Export fixture.mindsprite');
  const backupPath = await backup.path();
  if (!backupPath) throw new Error('Backup has no path');
  const archive = await readFile(backupPath);
  const archivedFiles = unzipSync(archive);
  const manifestFile = archivedFiles['manifest.json'];
  if (!manifestFile) throw new Error('Archive manifest is missing');
  const manifest = json(manifestFile);
  expect(manifest).toMatchObject({
    format: 'mindsprite',
    version: 1,
    schemaVersion: 4,
    workspace: { explorerWidth: 270 },
  });
  expect(records(manifest.frames)).toHaveLength(2);
  expect(records(manifest.collections)).toHaveLength(1);
  expect(records(manifest.animations)).toHaveLength(1);
  const sourcePath = records(manifest.assets)[0]?.path;
  if (typeof sourcePath !== 'string')
    throw new Error('Archive source path is missing');
  expect(Buffer.from(archivedFiles[sourcePath] ?? [])).toEqual(originalImage);

  await page.goto('/#/projects');
  await page.getByLabel('Project archive', { exact: true }).setInputFiles({
    name: 'restore.mindsprite',
    mimeType: 'application/x-mindsprite',
    buffer: archive,
  });
  await expect(
    page.getByRole('region', { name: 'Restore preview', exact: true }),
  ).toContainText('1 images · 2 frames · 1 animations');
  await page
    .getByRole('button', { name: 'Restore as new project', exact: true })
    .click();
  await expect(
    page.getByRole('heading', {
      name: 'Export fixture (restored)',
      exact: true,
    }),
  ).toBeVisible();
  const restoredWorkspace = page.url();
  expect(restoredWorkspace).not.toBe(originalWorkspace);
  await expect(
    page.getByRole('separator', {
      name: 'Resize Project Explorer',
      exact: true,
    }),
  ).toHaveAttribute('aria-valuenow', '270');
  await page.getByRole('button', { name: 'Animation', exact: true }).click();
  await expect(
    page
      .getByRole('region', { name: 'Animation timeline', exact: true })
      .locator('[data-frame-id]'),
  ).toHaveCount(2);
  await page.getByRole('link', { name: 'Export Center', exact: true }).click();
  await page
    .getByRole('combobox', { name: 'Export frames', exact: true })
    .click();
  await page
    .getByRole('option', { name: 'All project frames', exact: true })
    .click();
  await page
    .getByRole('combobox', { name: 'Export format', exact: true })
    .click();
  await page
    .getByRole('option', { name: 'JSON metadata', exact: true })
    .click();
  const restoredMetadata = json((await generatedDownload(page)).bytes);
  const restoredFrames = records(restoredMetadata.frames);
  expect(restoredFrames).toHaveLength(2);
  expect(restoredFrames.map((frame) => frame.frameId)).not.toEqual(
    originalFrames.map((frame) => frame.frameId),
  );
  expect(restoredFrames[0]?.sourceAssetId).not.toBe(
    originalFrames[0]?.sourceAssetId,
  );
  expect(restoredFrames.map((frame) => frame.sourceRect)).toEqual(
    originalFrames.map((frame) => frame.sourceRect),
  );
  await page.goto('/#/projects');
  await expect(
    page.getByRole('link', { name: 'Export fixture', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Export fixture (restored)', exact: true }),
  ).toBeVisible();
});
