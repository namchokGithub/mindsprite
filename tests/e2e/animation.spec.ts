import { expect, test, type Page } from '@playwright/test';

async function selectOption(page: Page, label: string, option: string) {
  await page.getByRole('combobox', { name: label, exact: true }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

test('animation sequences reuse sliced frames, play, reorder and persist settings', async ({
  page,
}) => {
  await page.goto('/#/projects');
  await page.getByRole('button', { name: 'New project', exact: true }).click();
  await page
    .getByRole('textbox', { name: 'Project name' })
    .fill('Animation fixture');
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
  await page.locator('input[type=file]').setInputFiles({
    name: 'two-frames.png',
    mimeType: 'image/png',
    buffer: Buffer.from(base64, 'base64'),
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
      .getByRole('button', { name: /^Frame \d+$/ }),
  ).toHaveCount(2);
  await page.getByRole('button', { name: 'Animation', exact: true }).click();
  await page
    .getByRole('button', { name: 'New collection', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'New animation', exact: true })
    .click();
  const timeline = page.getByRole('region', { name: 'Animation timeline' });
  await expect(
    timeline.getByRole('button', { name: /^Timeline frame \d+$/ }),
  ).toHaveCount(2);
  await page.getByLabel('Animation name', { exact: true }).fill('Walk');
  await page.getByLabel('Action', { exact: true }).fill('walk');
  await page.getByLabel('FPS', { exact: true }).fill('4');
  await selectOption(page, 'Playback mode', 'Once');
  await page
    .getByRole('button', { name: 'Save animation', exact: true })
    .click();
  await expect(page.getByText('Saved locally.', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Save animation', exact: true }),
  ).toBeDisabled();
  await page.getByRole('button', { name: 'Frame 1', exact: true }).click();
  await expect(
    timeline.getByRole('button', { name: /^Timeline frame \d+$/ }),
  ).toHaveCount(3);
  const entries = timeline.locator('[data-frame-id]');
  const original = await entries.evaluateAll((nodes) =>
    nodes.map((n) => n.getAttribute('data-frame-id')),
  );
  expect(original[0]).toBe(original[2]);
  await page
    .getByRole('button', { name: 'Move timeline frame 1', exact: true })
    .focus();
  await page.keyboard.press('Space');
  await expect(
    page.getByRole('button', { name: 'Move timeline frame 1', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  // Allow the sensor's deferred listener and droppable measurements to mount.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await page.keyboard.press('ArrowRight');
  await expect(timeline.getByRole('status')).toContainText('position 2');
  await page.keyboard.press('Space');
  await expect
    .poll(() =>
      entries.evaluateAll((nodes) =>
        nodes.map((n) => n.getAttribute('data-frame-id')),
      ),
    )
    .toEqual([original[1], original[0], original[2]]);
  await expect(
    page.getByText('Animation preview ready', { exact: true }),
  ).toBeAttached();
  const preview = page.getByRole('region', {
    name: 'Animation preview',
    exact: true,
  });
  const previewColor = () =>
    preview.locator('canvas').evaluate((node) => {
      if (!(node instanceof HTMLCanvasElement))
        throw new Error('Preview is not a canvas');
      const context = node.getContext('2d');
      if (!context) throw new Error('Preview canvas is unavailable');
      const data = context.getImageData(0, 0, node.width, node.height).data;
      for (let i = 0; i < data.length; i += 4)
        if (data[i + 3]) return Array.from(data.slice(i, i + 4));
      return [];
    });
  await expect.poll(previewColor).toEqual([0, 255, 0, 255]);
  const counter = page.getByRole('status', { name: 'Animation frame counter' });
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Play', exact: true }),
  ).toBeVisible();
  await expect(counter).toHaveText('3 / 3 · 0.75 s');
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(counter).toHaveText('1 / 3 · 0.75 s');
  await page.getByRole('button', { name: 'Next frame', exact: true }).click();
  await expect(counter).toHaveText('2 / 3 · 0.75 s');
  await expect.poll(previewColor).toEqual([255, 0, 0, 255]);
  await page.getByText('Collection settings', { exact: true }).click();
  await selectOption(page, 'Directions', 'Eight directions');
  await page
    .getByRole('button', { name: 'Save collection', exact: true })
    .click();
  await expect(
    page.getByRole('combobox', { name: 'Direction', exact: true }),
  ).toHaveText('north');
  await selectOption(page, 'Direction', 'south-east');
  await page
    .getByRole('button', { name: 'Save animation', exact: true })
    .click();
  await expect(page.getByText('Saved locally.', { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Animation', exact: true }).click();
  await expect(page.getByLabel('Animation name', { exact: true })).toHaveValue(
    'Walk',
  );
  await expect(
    page.getByRole('combobox', { name: 'Direction', exact: true }),
  ).toHaveText('south-east');
  await expect(page.getByLabel('FPS', { exact: true })).toHaveValue('4');
  await expect(
    page.getByRole('combobox', { name: 'Playback mode', exact: true }),
  ).toHaveText('Once');
  await expect(timeline.locator('[data-frame-id]')).toHaveCount(3);
  await expect
    .poll(() =>
      entries.evaluateAll((nodes) =>
        nodes.map((n) => n.getAttribute('data-frame-id')),
      ),
    )
    .toEqual([original[1], original[0], original[2]]);
  await page
    .getByRole('button', { name: 'New animation', exact: true })
    .click();
  const animationSelect = page.getByRole('combobox', {
    name: 'Animation',
    exact: true,
  });
  await expect(animationSelect).toHaveText(/New animation/);
  await animationSelect.click();
  await expect(page.getByRole('option')).toHaveCount(2);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  const paused = await counter.textContent();
  await page.clock.install();
  await page.clock.runFor(500);
  await expect(counter).toHaveText(paused!);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.getByRole('button', { name: 'Source', exact: true }).click();
  await page.getByRole('button', { name: 'Animation', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Play', exact: true }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Delete animation', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Confirm delete animation', exact: true })
    .click();
  await expect(animationSelect).toHaveText(/Walk/);
  await animationSelect.click();
  await expect(page.getByRole('option')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('Animation name', { exact: true })).toHaveValue(
    'Walk',
  );
  await page.getByText('Collection settings', { exact: true }).click();
  await page
    .getByRole('button', { name: 'Delete collection', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Confirm delete collection', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'New animation', exact: true }),
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Frame Editor', exact: true }).click();
  await expect(
    page
      .getByRole('region', { name: 'Frames', exact: true })
      .getByRole('button', { name: /^Frame \d+$/ }),
  ).toHaveCount(2);
});
