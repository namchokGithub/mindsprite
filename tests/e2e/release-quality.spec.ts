import { readFile } from 'node:fs/promises';
import { expect, test } from './fixtures';

test('keyboard users can skip navigation, cancel a trapped dialog and open an editable example', async ({
  page,
  browserName,
}) => {
  await page.goto('/#/projects');
  await expect(
    page.getByRole('heading', { name: 'Projects', exact: true }),
  ).toBeVisible();
  // macOS Safari uses Option+Tab to include links in keyboard navigation.
  await page.keyboard.press(
    browserName === 'webkit' && process.platform === 'darwin'
      ? 'Alt+Tab'
      : 'Tab',
  );
  await expect(
    page.getByRole('link', { name: 'Skip to content', exact: true }),
  ).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();

  const create = page.getByRole('button', { name: 'New project', exact: true });
  await create.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'New project', exact: true });
  await expect(dialog).toBeVisible();
  const name = dialog.getByRole('textbox', {
    name: 'Project name',
    exact: true,
  });
  await expect(name).toBeFocused();
  await name.fill('Keyboard fixture');
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press('Tab');
    await expect
      .poll(() =>
        dialog.evaluate((element) => element.contains(document.activeElement)),
      )
      .toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(create).toBeFocused();

  const example = page.getByRole('button', {
    name: 'Open Lime walker',
    exact: true,
  });
  await example.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/projects\/[^/]+$/);
  await expect(
    page.getByRole('button', { name: 'Animation', exact: true }),
  ).toBeVisible();
  await page.keyboard.press('5');
  await expect(
    page.getByRole('button', { name: 'Animation', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('link', { name: 'Playground', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('heading', { name: 'Animation playground', exact: true }),
  ).toBeVisible();
  const preview = page.getByRole('application', {
    name: /Playground movement/,
  });
  await preview.focus();
  await page.keyboard.down('d');
  await expect(
    page.getByRole('status').filter({ hasText: /Walk · right/ }),
  ).toBeVisible();
  await page.keyboard.up('d');
  await expect(
    page.getByRole('status').filter({ hasText: /Idle · right/ }),
  ).toBeVisible();
});

test('exports portable PNG, GIF and APNG and reports native WebP capability', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.goto('/#/projects');
  await page
    .getByRole('button', { name: 'Open Lime walker', exact: true })
    .click();
  await page.getByRole('link', { name: 'Export Center', exact: true }).click();
  const decoded = async (bytes: Uint8Array, type: string) =>
    page.evaluate(
      async ({ data, mime }) => {
        const url = URL.createObjectURL(
          new Blob([new Uint8Array(data)], { type: mime }),
        );
        const image = new Image();
        try {
          await new Promise<void>((resolve, reject) => {
            image.onload = () => resolve();
            image.onerror = () =>
              reject(new Error('Could not decode exported image'));
            image.src = url;
          });
          const canvas = document.createElement('canvas');
          canvas.width = image.naturalWidth;
          canvas.height = image.naturalHeight;
          const context = canvas.getContext('2d');
          if (!context) throw new Error('Canvas unavailable');
          context.drawImage(image, 0, 0);
          return {
            width: canvas.width,
            height: canvas.height,
            alpha: context.getImageData(8, 10, 1, 1).data[3],
            transparent: context.getImageData(0, 0, 1, 1).data[3],
          };
        } finally {
          URL.revokeObjectURL(url);
        }
      },
      { data: Array.from(bytes), mime: type },
    );
  const formatLabels = {
    png: 'Individual PNG (first frame)',
    gif: 'Animated GIF',
    apng: 'Animated PNG (APNG)',
    webp: 'Individual WebP (first frame)',
  } as const;
  for (const format of ['png', 'gif', 'apng'] as const) {
    await page.getByRole('combobox', { name: 'Export format' }).click();
    await page
      .getByRole('option', { name: formatLabels[format], exact: true })
      .click();
    if (format !== 'png') {
      await page.getByRole('combobox', { name: 'Export frames' }).click();
      await page
        .getByRole('option', { name: 'Walk Down · Walk / Down', exact: true })
        .click();
    }
    await page
      .getByLabel('File name', { exact: true })
      .fill(`release-${format}`);
    await page
      .getByRole('button', { name: 'Generate export', exact: true })
      .click();
    const link = page.getByRole('link', {
      name: 'Download result',
      exact: true,
    });
    await expect(link).toHaveAttribute(
      'download',
      format === 'png' ? 'release-png_000.png' : `release-${format}.${format}`,
    );
    const preview = page.getByRole('img', {
      name: 'Encoded image preview',
      exact: true,
    });
    if (format !== 'png')
      await expect
        .poll(() =>
          preview.evaluate(
            (element) =>
              element instanceof HTMLImageElement &&
              element.complete &&
              element.naturalWidth > 0,
          ),
        )
        .toBe(true);
    const waiting = page.waitForEvent('download', { timeout: 10000 });
    await link.click();
    const download = await waiting;
    const path = await download.path();
    if (!path) throw new Error('Missing downloaded export');
    const bytes = await readFile(path);
    expect(await decoded(bytes, `image/${format}`)).toEqual({
      width: 16,
      height: 16,
      alpha: 255,
      transparent: 0,
    });
    if (format === 'apng') {
      const offset = bytes.indexOf('acTL');
      expect(offset).toBeGreaterThan(0);
      expect(bytes.readUInt32BE(offset + 4)).toBe(2);
    }
  }
  const canEncodeWebp = await page.evaluate(() =>
    document
      .createElement('canvas')
      .toDataURL('image/webp')
      .startsWith('data:image/webp;'),
  );
  await page.getByRole('combobox', { name: 'Export format' }).click();
  await page
    .getByRole('option', { name: formatLabels.webp, exact: true })
    .click();
  await page.getByLabel('File name', { exact: true }).fill('release-webp');
  await page
    .getByRole('button', { name: 'Generate export', exact: true })
    .click();
  if (canEncodeWebp) {
    await expect(
      page.getByRole('link', { name: 'Download result', exact: true }),
    ).toHaveAttribute('download', 'release-webp_000.webp');
  } else {
    await expect(
      page.getByText(/This browser does not support image\/webp encoding/),
    ).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Download result', exact: true }),
    ).not.toHaveAttribute('download', /\.webp$/);
  }
});
