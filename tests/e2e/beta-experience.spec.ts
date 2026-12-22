import { expect, test } from '@playwright/test';

test('keeps preferences, creates an example and exports through cached lazy routes offline', async ({
  page,
  context,
}) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/#/settings');
  await expect(
    page.getByText('Ready for offline use on this device.', { exact: true }),
  ).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller))
    .toBe(true);
  await page
    .getByRole('textbox', { name: 'Animation mode shortcut', exact: true })
    .focus();
  await page.keyboard.press('9');
  await page
    .getByRole('combobox', { name: 'Default export format', exact: true })
    .click();
  await page.getByRole('option', { name: 'PNG frame', exact: true }).click();
  await page.getByLabel('Scale', { exact: true }).fill('2');
  await page.reload();
  await expect(
    page.getByRole('textbox', { name: 'Animation mode shortcut', exact: true }),
  ).toHaveValue('9');
  await expect(page.getByLabel('Scale', { exact: true })).toHaveValue('2');
  await context.setOffline(true);
  await page.goto('/#/getting-started');
  await expect(
    page.getByRole('heading', { name: 'Getting started', exact: true }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Open Lime walker', exact: true })
    .click();
  await expect(page).toHaveURL(/#\/projects\/[^/]+$/);
  const workspace = page.url();
  await expect(
    page.getByRole('button', { name: 'Animation', exact: true }),
  ).toBeVisible();
  await page.keyboard.press('9');
  await expect(
    page.getByRole('button', { name: 'Animation', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Control+Shift+e');
  await expect(page).toHaveURL(/\/export$/);
  await expect(
    page.getByRole('combobox', { name: 'Export format', exact: true }),
  ).toHaveText('Individual PNG (first frame)');
  await expect(page.getByLabel('Scale', { exact: true })).toHaveValue('2');
  await page
    .getByRole('button', { name: 'Generate export', exact: true })
    .click();
  const download = page.getByRole('link', {
    name: 'Download result',
    exact: true,
  });
  await expect(download).toHaveAttribute('href', /^blob:/);
  const size = await download.evaluate(async (element) => {
    const image = await createImageBitmap(
      await (await fetch((element as HTMLAnchorElement).href)).blob(),
    );
    try {
      return [image.width, image.height];
    } finally {
      image.close();
    }
  });
  expect(size).toEqual([32, 32]);
  await page.goto('/#/projects');
  const card = page.getByRole('article', {
    name: 'Lime walker (restored)',
    exact: true,
  });
  await card.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Rename', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.goto('/#/settings/storage');
  await expect(
    page.getByRole('heading', { name: 'Storage by project', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Lime walker (restored)', exact: true }),
  ).toHaveAttribute('href', new URL(workspace).hash);
  await expect(
    page.getByRole('button', {
      name: 'Delete Lime walker (restored)',
      exact: true,
    }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
