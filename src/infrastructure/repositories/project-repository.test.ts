// @vitest-environment node
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { StorageDatabase } from '../database/storage-database';
import { ProjectRepository } from './project-repository';
import { AutosaveSession } from '../../features/storage/autosave-session';

let db: StorageDatabase;
let repo: ProjectRepository;

beforeEach(() => {
  db = new StorageDatabase('mindsprite-test', {
    indexedDB: new IDBFactory(),
    IDBKeyRange,
  });
  repo = new ProjectRepository(db, { estimate: async () => null });
});
afterEach(async () => {
  await db.delete();
});

it('preserves projects, immutable source blobs, and accounting across database reopen', async () => {
  const project = await repo.createProject('Slime');
  await repo.addSourceAsset({
    id: 'source',
    projectId: project.id,
    name: 'slime.png',
    blob: new Blob(['original'], { type: 'image/png' }),
    width: 1,
    height: 1,
  });
  const usage = await repo.getUsage();
  db.close();
  await db.open();
  expect(await repo.getProject(project.id)).toEqual(project);
  expect(await (await repo.getSourceAsset('source'))?.blob.text()).toBe(
    'original',
  );
  await expect(
    repo.addSourceAsset({
      id: 'source',
      projectId: project.id,
      name: 'changed.png',
      blob: new Blob(['changed']),
      width: 1,
      height: 1,
    }),
  ).rejects.toThrow();
  expect(await repo.getUsage()).toEqual(usage);
  expect(usage.bytes).toBeGreaterThan(8);
});

it('serializes simultaneous writes so the combined application limit cannot be exceeded', async () => {
  repo = new ProjectRepository(db, {
    estimate: async () => null,
    limitBytes: 1_200,
  });
  const project = await repo.createProject('Slime');
  const writes = await Promise.allSettled(
    ['a', 'b'].map((id) =>
      repo.addSourceAsset({
        id,
        projectId: project.id,
        name: `${id}.png`,
        blob: new Blob(['x'.repeat(600)]),
        width: 1,
        height: 1,
      }),
    ),
  );
  expect(writes.filter((result) => result.status === 'fulfilled')).toHaveLength(
    1,
  );
  expect(writes.filter((result) => result.status === 'rejected')).toHaveLength(
    1,
  );
  expect(await db.assets.count()).toBe(1);
  const records = [
    ...(await db.projects.toArray()),
    ...(await db.assets.toArray()),
  ];
  expect((await repo.getUsage()).bytes).toBe(
    records.reduce((total, row) => total + row.bytes, 0),
  );
});

it('rejects a write when browser quota is exhausted without changing committed data', async () => {
  const project = await repo.createProject('Slime');
  const before = await repo.getUsage();
  repo = new ProjectRepository(db, {
    estimate: async () => ({ usage: 100, quota: 100 }),
  });
  await expect(
    repo.stageDraft({
      projectId: project.id,
      sessionId: 'editor',
      baseRevision: 0,
      name: 'Changed',
      updatedAt: Date.now(),
    }),
  ).rejects.toThrow(/browser/i);
  expect(await repo.getDraft(project.id)).toBeUndefined();
  expect(await repo.getUsage()).toEqual(before);
});

it('rolls back project deletion if a browser quota error occurs during the transaction', async () => {
  const project = await repo.createProject('Keep me');
  const before = await repo.getUsage();
  const fail = () => {
    throw new DOMException('Quota exceeded', 'QuotaExceededError');
  };
  db.usage.hook('updating', fail);
  await expect(repo.clearProjectData(project.id)).rejects.toThrow(/storage/i);
  db.usage.hook('updating').unsubscribe(fail);
  expect(await repo.getProject(project.id)).toEqual(project);
  expect(await repo.getUsage()).toEqual(before);
});

it('clears a project and its drafts/blobs atomically without deleting other projects', async () => {
  const a = await repo.createProject('A');
  const b = await repo.createProject('B');
  await repo.stageDraft({
    projectId: a.id,
    sessionId: 'editor',
    baseRevision: 0,
    name: 'Draft A',
    updatedAt: Date.now(),
  });
  await repo.addSourceAsset({
    id: 'source-a',
    projectId: a.id,
    name: 'a.png',
    blob: new Blob(['a']),
    width: 1,
    height: 1,
  });
  await repo.clearProjectData(a.id);
  expect(await repo.getProject(a.id)).toBeUndefined();
  expect(await repo.getDraft(a.id)).toBeUndefined();
  expect(await repo.getSourceAsset('source-a')).toBeUndefined();
  expect(await repo.getProject(b.id)).toEqual(b);
  expect((await repo.getUsage()).bytes).toBe(
    (await db.projects.get(b.id))?.bytes,
  );
  await repo.clearAllProjectData();
  expect(await repo.getUsage()).toMatchObject({ bytes: 0, projectCount: 0 });
});

it('prevents another session and stale revisions from overwriting saved work', async () => {
  const project = await repo.createProject('Original');
  const draft = {
    projectId: project.id,
    sessionId: 'first',
    baseRevision: 0,
    name: 'First',
    updatedAt: Date.now(),
  };
  await repo.stageDraft(draft);
  await expect(
    repo.stageDraft({ ...draft, sessionId: 'second', name: 'Second' }),
  ).rejects.toThrow(/another/i);
  const recovered = await AutosaveSession.recover(repo, project.id);
  await expect(repo.commitDraft(project.id, 'first')).rejects.toThrow(
    /another/i,
  );
  await recovered?.flush();
  recovered?.dispose();
  await expect(repo.stageDraft(draft)).rejects.toThrow(/changed/i);
  expect((await repo.getProject(project.id))?.name).toBe('First');
});

it('restores a staged draft after interruption and retains it when autosave fails', async () => {
  const project = await repo.createProject('Original');
  const session = new AutosaveSession(repo, project, { delayMs: 60_000 });
  await session.update('Recovered');
  session.dispose();
  db.close();
  await db.open();
  const recovered = await AutosaveSession.recover(repo, project.id, {
    delayMs: 60_000,
  });
  expect(recovered?.name).toBe('Recovered');
  const fail = () => {
    throw new Error('Write failed');
  };
  db.projects.hook('updating', fail);
  await expect(recovered?.flush()).rejects.toThrow('Write failed');
  expect(recovered?.state.status).toBe('error');
  expect((await repo.getProject(project.id))?.name).toBe('Original');
  expect((await repo.getDraft(project.id))?.name).toBe('Recovered');
  db.projects.hook('updating').unsubscribe(fail);
  await recovered?.flush();
  expect((await repo.getProject(project.id))?.name).toBe('Recovered');
  expect(await repo.getDraft(project.id)).toBeUndefined();
  recovered?.dispose();
});

it('autosaves the latest edit once after the debounce delay', async () => {
  const project = await repo.createProject('Original');
  const session = new AutosaveSession(repo, project, { delayMs: 5 });
  try {
    await Promise.all([session.update('First'), session.update('Latest')]);
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error('Autosave did not finish')),
        2_000,
      );
      session.onChange = (state) => {
        if (state.status === 'saved') {
          clearTimeout(timeout);
          resolve();
        }
        if (state.status === 'error') {
          clearTimeout(timeout);
          reject(new Error(state.error ?? 'Save failed'));
        }
      };
    });
    expect(await repo.getProject(project.id)).toMatchObject({
      name: 'Latest',
      revision: 1,
    });
  } finally {
    session.dispose();
  }
});
