import { expect, test } from './fixtures';

test('beta editing batches guide slices, trims, erases and restores pixels, and saves pivots and entry timing', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.goto('/#/projects');
  await page.getByRole('button', { name: 'New project', exact: true }).click();
  await page
    .getByRole('textbox', { name: 'Project name' })
    .fill('Beta editing fixture');
  await page
    .getByRole('button', { name: 'Create project', exact: true })
    .click();
  await page.getByRole('link', { name: 'Manage assets', exact: true }).click();
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 8;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ff0000';
    ctx.fillRect(1, 1, 6, 6);
    ctx.fillStyle = '#00ff00';
    ctx.fillRect(9, 1, 6, 6);
    return canvas.toDataURL('image/png').split(',')[1]!;
  });
  await page.locator('input[type=file]').setInputFiles(
    ['a', 'b'].map((name) => ({
      name: `${name}.png`,
      mimeType: 'image/png',
      buffer: Buffer.from(base64, 'base64'),
    })),
  );
  await expect(
    page.getByText('2 imported, 0 failed.', { exact: true }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Open workspace', exact: true }).click();
  await page
    .getByRole('button', { name: 'Select image a.png', exact: true })
    .click();
  await page.getByRole('button', { name: 'Slicer', exact: true }).click();
  await page.getByRole('button', { name: 'Guides', exact: true }).click();
  await page.getByLabel('Vertical guides (X)', { exact: true }).fill('8');
  await page.getByLabel('a.png', { exact: true }).check();
  await page.getByLabel('b.png', { exact: true }).check();
  await page
    .getByRole('button', { name: 'Slice 2 images', exact: true })
    .click();
  const strip = page.getByRole('region', { name: 'Frames', exact: true });
  await expect(strip.getByRole('button', { name: /^Frame \d+$/ })).toHaveCount(
    4,
  );
  // The whole batch is one undo step.
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(strip.getByRole('button', { name: /^Frame \d+$/ })).toHaveCount(
    0,
  );
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(strip.getByRole('button', { name: /^Frame \d+$/ })).toHaveCount(
    4,
  );
  await strip.getByRole('button', { name: 'Frame 1', exact: true }).click();
  await strip
    .getByRole('button', { name: 'Frame 2', exact: true })
    .click({ modifiers: ['Shift'] });
  await page.getByRole('button', { name: 'Image Editor', exact: true }).click();
  // The background's initial corner is transparent black; pick an interior
  // green pixel to prove the pipette samples arbitrary canvas coordinates.
  await page.getByRole('button', { name: 'Background', exact: true }).click();
  await expect(page.getByText('#000000', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Pick', exact: true }).click();
  const editCanvas = page
    .getByRole('region', { name: 'Sprite canvas', exact: true })
    .locator('canvas')
    .last();
  const canvasBox = await editCanvas.boundingBox();
  if (!canvasBox) throw new Error('Image editor canvas unavailable');
  await editCanvas.click({
    position: { x: canvasBox.width / 2, y: canvasBox.height / 2 },
  });
  await expect(page.getByText('#00ff00', { exact: true })).toBeVisible();
  await page
    .getByRole('button', { name: 'Trim 2 selected frames', exact: true })
    .click();
  await expect(
    page.getByText('6 × 6 px · 1 edit', { exact: true }),
  ).toBeVisible();
  await strip.getByRole('button', { name: 'Frame 1', exact: true }).click();
  const alpha = () =>
    strip
      .getByRole('button', { name: 'Frame 1', exact: true })
      .locator('canvas')
      .evaluate(
        (canvas) =>
          (canvas as HTMLCanvasElement)
            .getContext('2d')!
            .getImageData(0, 0, 1, 1).data[3],
      );
  await expect.poll(alpha).toBe(255);
  await page.getByRole('button', { name: 'Eraser', exact: true }).click();
  await page.getByRole('spinbutton', { name: 'Width', exact: true }).fill('2');
  await page.getByRole('spinbutton', { name: 'Height', exact: true }).fill('2');
  await page
    .getByRole('button', { name: 'Apply to frame 1', exact: true })
    .click();
  await expect.poll(alpha).toBe(0);
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  await page.getByRole('spinbutton', { name: 'Width', exact: true }).fill('2');
  await page.getByRole('spinbutton', { name: 'Height', exact: true }).fill('2');
  await page
    .getByRole('button', { name: 'Apply to frame 1', exact: true })
    .click();
  await expect.poll(alpha).toBe(255);
  await page.getByRole('button', { name: 'Frame Editor', exact: true }).click();
  await page
    .getByRole('spinbutton', { name: 'Pivot X (%)', exact: true })
    .fill('25');
  await page
    .getByRole('spinbutton', { name: 'Pivot Y (%)', exact: true })
    .fill('75');
  await page.getByRole('button', { name: 'Set pivot', exact: true }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Pivot saved.' }).first(),
  ).toBeVisible();
  // Duplicating a frame must retain its normalized pivot in both the active
  // frame form and the selected-frames form.
  await strip.getByRole('button', { name: 'Duplicate', exact: true }).click();
  await expect(
    strip.getByRole('button', { name: 'Frame 2', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  const copiedPivots = page.getByRole('group', {
    name: 'Frame pivot',
    exact: true,
  });
  await expect(copiedPivots).toHaveCount(2);
  for (const group of await copiedPivots.all()) {
    await expect(
      group.getByRole('spinbutton', { name: 'Pivot X (%)', exact: true }),
    ).toHaveValue('25');
    await expect(
      group.getByRole('spinbutton', { name: 'Pivot Y (%)', exact: true }),
    ).toHaveValue('75');
  }
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(strip.getByRole('button', { name: /^Frame \d+$/ })).toHaveCount(
    4,
  );
  await strip.getByRole('button', { name: 'Frame 1', exact: true }).click();
  await strip
    .getByRole('button', { name: 'Frame 2', exact: true })
    .click({ modifiers: ['Shift'] });
  await page.getByRole('button', { name: 'Animation', exact: true }).click();
  await page
    .getByRole('button', { name: 'New collection', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'New animation', exact: true })
    .click();
  await page
    .getByRole('combobox', { name: 'Animation preset', exact: true })
    .click();
  await page.getByRole('option', { name: 'Walk · 8 FPS', exact: true }).click();
  await page
    .getByRole('button', { name: 'Save animation', exact: true })
    .click();
  await expect(page.getByLabel('FPS', { exact: true })).toHaveValue('8');
  const firstDuration = page.getByRole('spinbutton', {
    name: 'Duration of timeline frame 1',
    exact: true,
  });
  await firstDuration.fill('150');
  await page.getByRole('heading', { name: 'Collections', exact: true }).click();
  await expect(firstDuration).toHaveValue('150');
  await expect(
    page.getByRole('status').filter({ hasText: 'Saved locally.' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Slicer', exact: true }).click();
  await page.getByRole('button', { name: 'Auto', exact: true }).click();
  await page.getByLabel('a.png', { exact: true }).check();
  await page.getByLabel('b.png', { exact: true }).check();
  await page
    .getByRole('button', { name: 'Slice 2 images', exact: true })
    .click();
  await expect(strip.getByRole('button', { name: /^Frame \d+$/ })).toHaveCount(
    8,
  );
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(strip.getByRole('button', { name: /^Frame \d+$/ })).toHaveCount(
    4,
  );
  await page.reload();
  await page.getByRole('button', { name: 'Frame Editor', exact: true }).click();
  await page
    .getByRole('region', { name: 'Frames', exact: true })
    .getByRole('button', { name: 'Frame 1', exact: true })
    .click();
  await expect(
    page.getByRole('spinbutton', { name: 'Pivot X (%)', exact: true }),
  ).toHaveValue('25');
  await expect(
    page.getByRole('spinbutton', { name: 'Pivot Y (%)', exact: true }),
  ).toHaveValue('75');
  await page.getByRole('button', { name: 'Animation', exact: true }).click();
  await expect(firstDuration).toHaveValue('150');
  await expect(page.getByLabel('Action', { exact: true })).toHaveValue('walk');
});
