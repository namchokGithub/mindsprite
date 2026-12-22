// eslint-disable-next-line @typescript-eslint/triple-slash-reference -- Share the ambient declaration with the separate Node test project.
/// <reference path="../../src/infrastructure/export/gifenc.d.ts" />
import { expect, test } from './fixtures';
import { createRequire } from 'node:module';
const { GIFEncoder }: typeof import('gifenc') = createRequire(import.meta.url)(
  'gifenc',
);

test('GIF import preserves timed frames and clipboard images work with focused playground movement', async ({
  page,
}) => {
  await page.goto('/#/projects');
  await page.getByRole('button', { name: 'New project', exact: true }).click();
  await page
    .getByRole('textbox', { name: 'Project name' })
    .fill('Beta imports');
  await page
    .getByRole('button', { name: 'Create project', exact: true })
    .click();
  await page.getByRole('link', { name: 'Manage assets', exact: true }).click();
  const gif = GIFEncoder();
  for (let index = 0; index < 2; index++)
    gif.writeFrame(new Uint8Array([index]), 1, 1, {
      palette: [
        [255, 0, 0],
        [0, 255, 0],
      ],
      delay: 100 + index * 100,
      dispose: 1,
      transparent: false,
      transparentIndex: 0,
      repeat: 0,
    });
  gif.finish();
  await page.getByLabel('Choose image files').setInputFiles({
    name: 'idle.gif',
    mimeType: 'image/gif',
    buffer: Buffer.from(gif.bytes()),
  });
  await expect(
    page.getByRole('article', { name: 'idle.gif', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('article', { name: 'idle frames 1.png', exact: true }),
  ).toBeVisible();
  // Exercise the paste event path without requesting operating-system clipboard access.
  await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 2;
    canvas.height = 2;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#0000ff';
    context.fillRect(0, 0, 2, 2);
    const blob = await new Promise<Blob>((resolve) =>
      canvas.toBlob((blob) => resolve(blob!), 'image/png'),
    );
    const data = new DataTransfer();
    data.items.add(new File([blob], 'clipboard.png', { type: 'image/png' }));
    const event = new ClipboardEvent('paste', {
      bubbles: true,
      cancelable: true,
    });
    // Firefox ignores clipboardData in the synthetic ClipboardEvent constructor.
    // Supply the public native-event payload without requesting OS clipboard access.
    Object.defineProperty(event, 'clipboardData', { value: data });
    document.dispatchEvent(event);
  });
  await expect(
    page.getByRole('article', { name: 'clipboard.png', exact: true }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Open workspace', exact: true }).click();
  await page.getByRole('button', { name: 'Animation', exact: true }).click();
  await expect(page.getByLabel('Animation name', { exact: true })).toHaveValue(
    'idle',
  );
  await expect(page.getByLabel(/^Duration of timeline frame /)).toHaveCount(2);
  await expect(
    page.getByLabel(/^Duration of timeline frame /).nth(0),
  ).toHaveValue('100');
  await expect(
    page.getByLabel(/^Duration of timeline frame /).nth(1),
  ).toHaveValue('200');
  await page.getByRole('link', { name: 'Playground', exact: true }).click();
  const preview = page.getByRole('application', {
    name: /Playground movement/,
  });
  await expect(preview).toBeVisible();
  await expect(
    page.getByRole('status').filter({ hasText: 'Idle · down · idle' }),
  ).toBeVisible();
  const pivotX = () =>
    preview.evaluate((element) => {
      if (!(element instanceof HTMLCanvasElement))
        throw new Error('Expected canvas');
      const data = element
        .getContext('2d')!
        .getImageData(0, 0, element.width, element.height).data;
      let sum = 0,
        count = 0;
      for (let index = 0; index < data.length; index += 4)
        if (
          data[index] === 163 &&
          data[index + 1] === 230 &&
          data[index + 2] === 53
        ) {
          sum += (index / 4) % element.width;
          count++;
        }
      return count ? sum / count : 0;
    });
  await expect.poll(pivotX).toBeGreaterThan(395);
  await preview.focus();
  await page.keyboard.down('d');
  await expect(
    page.getByRole('status').filter({ hasText: 'Walk · right' }),
  ).toBeVisible();
  await expect.poll(pivotX).toBeGreaterThan(420);
  await page.keyboard.down('Shift');
  await expect(
    page.getByRole('status').filter({ hasText: 'Run · right' }),
  ).toBeVisible();
  await page.keyboard.up('d');
  await page.keyboard.up('Shift');
  await expect(
    page.getByRole('status').filter({ hasText: 'Idle · right' }),
  ).toBeVisible();
  await page.getByRole('spinbutton', { name: 'Movement speed (px/s)' }).focus();
  const before = await pivotX();
  await page.keyboard.press('a');
  await expect.poll(pivotX).toBe(before);
  const background = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 2;
    canvas.height = 2;
    return canvas.toDataURL('image/png').split(',')[1]!;
  });
  await page.getByLabel('Background image', { exact: true }).setInputFiles({
    name: 'background.png',
    mimeType: 'image/png',
    buffer: Buffer.from(background, 'base64'),
  });
  await expect(
    page.getByRole('button', { name: 'Remove background.png', exact: true }),
  ).toBeVisible();
  await expect(preview).toHaveCSS('background-image', /blob:/);
  await page
    .getByRole('button', { name: 'Remove background.png', exact: true })
    .click();
  await expect(preview).toHaveCSS('background-image', 'none');
});
