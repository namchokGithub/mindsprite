import { readFile } from 'node:fs/promises';
import { expect, test } from './fixtures';

test.use({ deviceScaleFactor: 2 });

test('workspace preserves source PNG pixels independently of viewport and restores panel layout', async ({
  page,
}) => {
  await page.goto('/#/projects');
  const create = page.getByRole('button', { name: 'New project', exact: true });
  await expect(create).toBeEnabled();
  await create.click();
  await page
    .getByRole('textbox', { name: 'Project name' })
    .fill('Export fixture');
  await page
    .getByRole('button', { name: 'Create project', exact: true })
    .click();
  await page.getByRole('link', { name: 'Manage assets', exact: true }).click();
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 12;
    canvas.height = 8;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas is unavailable');
    context.fillStyle = '#ff0000';
    context.fillRect(2, 2, 4, 3);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  if (!base64) throw new Error('Fixture PNG was not encoded');
  await page.locator('input[type=file]').setInputFiles({
    name: 'sprite.png',
    mimeType: 'image/png',
    buffer: Buffer.from(base64, 'base64'),
  });
  await expect(
    page.getByText('1 imported, 0 failed.', { exact: true }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Open workspace', exact: true }).click();
  await page
    .getByRole('button', { name: 'Select image sprite.png', exact: true })
    .click();
  await expect(page.getByText('Image ready', { exact: true })).toBeAttached();
  await page.getByRole('combobox', { name: 'Canvas zoom' }).click();
  await page.getByRole('option', { name: '200%', exact: true }).click();
  await page.getByRole('button', { name: 'Pan tool', exact: true }).click();
  const canvas = page.getByRole('region', {
    name: 'Sprite canvas',
    exact: true,
  });
  await expect(canvas.locator('canvas').first()).toBeVisible();
  await expect
    .poll(() =>
      canvas.evaluate((element) => getComputedStyle(element).backgroundImage),
    )
    .toContain('gradient');
  const bounds = await canvas.boundingBox();
  if (!bounds) throw new Error('Canvas has no bounds');
  await page.mouse.move(
    bounds.x + bounds.width / 2,
    bounds.y + bounds.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    bounds.x + bounds.width / 2 + 37,
    bounds.y + bounds.height / 2 + 21,
    { steps: 5 },
  );
  await page.mouse.up();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export PNG', exact: true }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('sprite.png');
  const file = await download.path();
  if (!file) throw new Error('PNG download has no path');
  const bytes = await readFile(file);
  const exported = await page.evaluate(
    async (data) => {
      const bitmap = await createImageBitmap(
        new Blob([new Uint8Array(data)], { type: 'image/png' }),
      );
      try {
        const output = document.createElement('canvas');
        output.width = bitmap.width;
        output.height = bitmap.height;
        const context = output.getContext('2d');
        if (!context) throw new Error('Canvas is unavailable');
        context.drawImage(bitmap, 0, 0);
        return {
          width: bitmap.width,
          height: bitmap.height,
          transparent: [...context.getImageData(0, 0, 1, 1).data],
          red: [...context.getImageData(2, 2, 1, 1).data],
        };
      } finally {
        bitmap.close();
      }
    },
    [...bytes],
  );
  expect(exported).toEqual({
    width: 12,
    height: 8,
    transparent: [0, 0, 0, 0],
    red: [255, 0, 0, 255],
  });
  const resize = page.getByRole('separator', {
    name: 'Resize Project Explorer',
  });
  await resize.focus();
  await page.keyboard.press('ArrowRight');
  await expect(resize).toHaveAttribute('aria-valuenow', '270');
  await page.getByRole('button', { name: 'Inspector', exact: true }).click();
  await expect(page.getByText('Layout saved', { exact: true })).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole('separator', { name: 'Resize Project Explorer' }),
  ).toHaveAttribute('aria-valuenow', '270');
  await expect(
    page.getByRole('button', { name: 'Inspector', exact: true }),
  ).toHaveAttribute('aria-expanded', 'false');
});
