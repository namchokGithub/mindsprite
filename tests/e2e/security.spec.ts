import { expect, test } from './fixtures';

test('production CSP blocks inline scripts and external connections', async ({
  page,
}) => {
  await page.goto('/#/about');
  const policy = page.locator('meta[http-equiv="Content-Security-Policy"]');
  await expect(policy).toHaveAttribute('content', /script-src 'self'/);
  const result = await page.evaluate(async () => {
    const violations: string[] = [];
    document.addEventListener('securitypolicyviolation', (event) =>
      violations.push(event.effectiveDirective),
    );
    const script = document.createElement('script');
    script.textContent = 'window.__mindspriteInlineProbe = true';
    document.head.append(script);
    let blocked = false;
    try {
      await fetch('https://example.invalid/mindsprite-security-probe', {
        method: 'POST',
        body: 'synthetic-probe',
      });
    } catch {
      blocked = true;
    }
    // Violation events are queued after the blocked operation.
    await new Promise((resolve) => setTimeout(resolve, 0));
    script.remove();
    return {
      ran: Reflect.get(window, '__mindspriteInlineProbe') === true,
      blocked,
      violations,
    };
  });
  expect(result.ran).toBe(false);
  expect(result.blocked).toBe(true);
  expect(result.violations).toContain('script-src-elem');
  expect(result.violations).toContain('connect-src');
});

test('local asset import, rendering, export and backup send no user data requests', async ({
  page,
  context,
}) => {
  const requests: { method: string; url: string; body: string | null }[] = [];
  context.on('request', (request) =>
    requests.push({
      method: request.method(),
      url: request.url(),
      body: request.postData(),
    }),
  );
  await page.goto('/#/projects');
  await page
    .getByRole('button', { name: 'Open Lime walker', exact: true })
    .click();
  await page
    .getByRole('link', { name: 'Manage assets', exact: true })
    .waitFor();
  await page.getByRole('link', { name: 'Manage assets', exact: true }).click();
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 2;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.fillStyle = '#b5e853';
    ctx.fillRect(0, 0, 2, 2);
    return canvas.toDataURL('image/png').split(',')[1]!;
  });
  await page.getByLabel('Choose image files', { exact: true }).setInputFiles({
    name: 'private-upload-probe.png',
    mimeType: 'image/png',
    buffer: Buffer.from(base64, 'base64'),
  });
  await expect(
    page.getByText('1 imported, 0 failed.', { exact: true }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Open workspace', exact: true }).click();
  await page.getByRole('link', { name: 'Export Center', exact: true }).click();
  await page.getByRole('combobox', { name: 'Export format' }).click();
  await page
    .getByRole('option', { name: 'Individual PNG (first frame)', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Generate export', exact: true })
    .click();
  await expect(
    page.getByRole('link', { name: 'Download result', exact: true }),
  ).toHaveAttribute('href', /^blob:/);
  const backup = page.waitForEvent('download');
  await page
    .getByRole('button', { name: 'Backup project', exact: true })
    .click();
  expect((await backup).suggestedFilename()).toMatch(/\.mindsprite$/);
  const origin = new URL(page.url()).origin;
  const network = requests.filter((request) => /^https?:/.test(request.url));
  expect(network.length).toBeGreaterThan(0);
  for (const request of network) {
    expect(new URL(request.url).origin).toBe(origin);
    expect(['GET', 'HEAD']).toContain(request.method);
    expect(request.body).toBeNull();
    expect(request.url).not.toContain('private-upload-probe');
  }
});
