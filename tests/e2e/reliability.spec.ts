import { expect, test, type Page } from '@playwright/test';

async function rename(page: Page, current: string) {
  await page
    .getByRole('button', { name: `Actions for ${current}`, exact: true })
    .click();
  await page.getByRole('menuitem', { name: 'Rename', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
}

test('two tabs reject a stale rename and preserve the committed winner', async ({
  page,
  context,
}) => {
  await page.goto('/#/projects');
  await page.getByRole('button', { name: 'New project', exact: true }).click();
  await page
    .getByRole('textbox', { name: 'Project name', exact: true })
    .fill('Two tabs');
  await page
    .getByRole('button', { name: 'Create project', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Actions for Two tabs', exact: true }),
  ).toBeVisible();
  const other = await context.newPage();
  await other.goto(page.url());
  await rename(page, 'Two tabs');
  await rename(other, 'Two tabs');
  await other
    .getByRole('textbox', { name: 'Project name', exact: true })
    .fill('Other tab saved');
  await other.getByRole('button', { name: 'Save name', exact: true }).click();
  await expect(other.getByRole('dialog')).toHaveCount(0);
  await page
    .getByRole('textbox', { name: 'Project name', exact: true })
    .fill('Stale edit');
  await page.getByRole('button', { name: 'Save name', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('changed');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Other tab saved', exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Other tab saved', exact: true }),
  ).toBeVisible();
});

test('processing and export failures can be retried without changing saved frames', async ({
  page,
}) => {
  test.setTimeout(60_000);
  // Fault injection is isolated to this browser context and exercises the public
  // controls against a genuine worker on the retry; no production hook is added.
  await page.addInitScript(() => {
    const NativeWorker = window.Worker;
    let failProcessing = true;
    let failEncoding = true;
    window.Worker = class extends NativeWorker {
      constructor(url: string | URL, options?: WorkerOptions) {
        if (String(url).includes('encode.worker') && failEncoding) {
          failEncoding = false;
          throw new Error('Injected encoder start failure');
        }
        super(url, options);
      }
      postMessage(
        message: unknown,
        transfer: Transferable[] | StructuredSerializeOptions = [],
      ) {
        if (
          failProcessing &&
          message &&
          typeof message === 'object' &&
          'kind' in message &&
          message.kind === 'auto-slice' &&
          'id' in message
        ) {
          failProcessing = false;
          const id = message.id;
          queueMicrotask(() =>
            this.dispatchEvent(
              new MessageEvent('message', {
                data: {
                  type: 'failed',
                  id,
                  error: {
                    code: 'job-failed',
                    message: 'Injected processing failure',
                  },
                },
              }),
            ),
          );
          return;
        }
        if (Array.isArray(transfer)) super.postMessage(message, transfer);
        else super.postMessage(message, transfer);
      }
    };
  });
  await page.goto('/#/projects');
  await page
    .getByRole('button', { name: 'Open Lime walker', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Select image walker.png', exact: true })
    .click();
  await page.getByRole('button', { name: 'Slicer', exact: true }).click();
  await page.getByRole('button', { name: 'Auto', exact: true }).click();
  await page
    .getByRole('button', { name: 'Detect sprites', exact: true })
    .click();
  await expect(
    page
      .getByText(
        'Sprite detection failed. Adjust the settings and try again.',
        { exact: true },
      )
      .first(),
  ).toBeVisible();
  const strip = page.getByRole('region', { name: 'Frames', exact: true });
  await expect(strip.getByRole('button', { name: /^Frame \d+$/ })).toHaveCount(
    8,
  );
  await page
    .getByRole('button', { name: 'Detect sprites', exact: true })
    .click();
  await expect(page.getByText(/8 regions outlined/).first()).toBeVisible();
  await expect(strip.getByRole('button', { name: /^Frame \d+$/ })).toHaveCount(
    8,
  );
  await page.getByRole('link', { name: 'Export Center', exact: true }).click();
  await page
    .getByRole('combobox', { name: 'Export format', exact: true })
    .click();
  await page.getByRole('option', { name: 'Animated GIF', exact: true }).click();
  await page
    .getByRole('button', { name: 'Generate export', exact: true })
    .click();
  await expect(
    page.getByText('Injected encoder start failure', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Generate export', exact: true }),
  ).toBeEnabled();
  await page
    .getByRole('button', { name: 'Generate export', exact: true })
    .click();
  await expect(
    page.getByRole('link', { name: 'Download result', exact: true }),
  ).toHaveAttribute('download', /\.gif$/);
});

/** Seed an interrupted durable draft in this isolated browser, including its ledger. */
async function interruptedDraft(page: Page, projectId: string, name: string) {
  await page.evaluate(
    async ({ projectId, name }) => {
      const read = <T>(request: IDBRequest<T>) =>
        new Promise<T>((resolve, reject) => {
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
      const db = await read(indexedDB.open('mindsprite'));
      try {
        const transaction = db.transaction(
          ['projects', 'drafts', 'usage'],
          'readwrite',
        );
        const done = new Promise<void>((resolve, reject) => {
          transaction.oncomplete = () => resolve();
          transaction.onabort = () => reject(transaction.error);
          transaction.onerror = () => reject(transaction.error);
        });
        const project: unknown = await read(
          transaction.objectStore('projects').get(projectId),
        );
        const usage: unknown = await read(
          transaction.objectStore('usage').get('total'),
        );
        if (
          !project ||
          typeof project !== 'object' ||
          !('revision' in project) ||
          typeof project.revision !== 'number' ||
          !usage ||
          typeof usage !== 'object' ||
          !('bytes' in usage) ||
          typeof usage.bytes !== 'number'
        )
          throw new Error('Missing fixture project or ledger');
        const draft = {
          projectId,
          sessionId: 'interrupted-editor',
          baseRevision: project.revision,
          name,
          updatedAt: Date.now(),
        };
        const bytes = new TextEncoder().encode(
          JSON.stringify(draft),
        ).byteLength;
        transaction.objectStore('drafts').add({ ...draft, bytes });
        transaction
          .objectStore('usage')
          .put({ id: 'total', bytes: usage.bytes + bytes });
        await done;
      } finally {
        db.close();
      }
    },
    { projectId, name },
  );
}

test('reviews interrupted recovery names and explicitly restores or discards without losing the saved project', async ({
  page,
}) => {
  await page.goto('/#/projects');
  await page.getByRole('button', { name: 'New project', exact: true }).click();
  await page
    .getByRole('textbox', { name: 'Project name', exact: true })
    .fill('Saved name');
  await page
    .getByRole('button', { name: 'Create project', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Saved name', exact: true }),
  ).toBeVisible();
  const projectId = new URL(page.url()).hash.split('/')[2];
  if (!projectId) throw new Error('Project URL has no ID');
  await interruptedDraft(page, projectId, 'Recovered name');
  await page.reload();
  await page
    .getByRole('button', { name: 'Review recovery draft', exact: true })
    .click();
  await expect(
    page.getByRole('textbox', { name: 'Recovery draft name', exact: true }),
  ).toHaveValue('Recovered name');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Saved name', exact: true }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Review recovery draft', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Restore draft name', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Recovered name', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Review recovery draft', exact: true }),
  ).toHaveCount(0);
  await interruptedDraft(page, projectId, 'Discard this name');
  await page.reload();
  await page
    .getByRole('button', { name: 'Review recovery draft', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Discard reviewed draft', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Review recovery draft', exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Recovered name', exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Recovered name', exact: true }),
  ).toBeVisible();
});
