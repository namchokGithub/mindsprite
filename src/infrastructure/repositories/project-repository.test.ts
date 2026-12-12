// @vitest-environment node
import Dexie from 'dexie';
import { DEFAULT_WORKSPACE_LAYOUT } from '../../core/workspace/layout';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { StorageDatabase } from '../database/storage-database';
import { ProjectRepository } from './project-repository';
import { AutosaveSession } from '../../features/storage/autosave-session';

let db: StorageDatabase;
let factory: IDBFactory;
let repo: ProjectRepository;

beforeEach(() => {
  factory = new IDBFactory();
  db = new StorageDatabase('mindsprite-test', {
    indexedDB: factory,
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
  const savedProject = await repo.getProject(project.id);
  db.close();
  await db.open();
  expect(await repo.getProject(project.id)).toEqual(savedProject);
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

it('renames only the expected revision and preserves pending recovery drafts', async () => {
  const project = await repo.createProject('Original');
  const renamed = await repo.renameProject(
    project.id,
    'Renamed',
    project.revision,
  );
  expect(renamed).toMatchObject({ name: 'Renamed', revision: 1 });
  await expect(repo.renameProject(project.id, 'Stale edit', 0)).rejects.toThrow(
    /changed/i,
  );
  await repo.stageDraft({
    projectId: project.id,
    sessionId: 'editor',
    baseRevision: 1,
    name: 'Recover me',
    updatedAt: Date.now(),
  });
  const usage = await repo.getUsage();
  await expect(
    repo.renameProject(project.id, 'Overwrite draft', 1),
  ).rejects.toThrow(/draft/i);
  expect((await repo.getDraft(project.id))?.name).toBe('Recover me');
  expect((await repo.getProject(project.id))?.name).toBe('Renamed');
  expect(await repo.getUsage()).toEqual(usage);
  await expect(repo.clearProjectData(project.id, 0)).rejects.toThrow(
    /changed/i,
  );
  expect(await repo.getProject(project.id)).toBeDefined();
});

it('duplicates committed source assets with new identities and leaves the original draft untouched', async () => {
  const original = await repo.createProject('Original');
  await repo.addSourceAsset({
    id: 'original-source',
    projectId: original.id,
    name: 'slime.png',
    blob: new Blob(['pixels'], { type: 'image/png' }),
    width: 1,
    height: 1,
  });
  await repo.stageDraft({
    projectId: original.id,
    sessionId: 'editor',
    baseRevision: 0,
    name: 'Unsaved name',
    updatedAt: Date.now(),
  });
  const savedOriginal = await repo.getProject(original.id);
  const copy = await repo.duplicateProject(original.id, 'Copy');
  expect(copy.id).not.toBe(original.id);
  expect(copy).toMatchObject({ name: 'Copy', revision: 0 });
  expect(await repo.getDraft(copy.id)).toBeUndefined();
  const assets = await db.assets.where('projectId').equals(copy.id).toArray();
  expect(assets).toHaveLength(1);
  expect(assets[0]?.id).not.toBe('original-source');
  expect(await assets[0]?.blob.text()).toBe('pixels');
  await repo.clearProjectData(copy.id, copy.revision);
  expect(await repo.getProject(original.id)).toEqual(savedOriginal);
  expect(
    await (await repo.getSourceAsset('original-source'))?.blob.text(),
  ).toBe('pixels');
  expect((await repo.getDraft(original.id))?.name).toBe('Unsaved name');
  const rows = [
    ...(await db.projects.toArray()),
    ...(await db.assets.toArray()),
    ...(await db.drafts.toArray()),
  ];
  expect((await repo.getUsage()).bytes).toBe(
    rows.reduce((sum, row) => sum + row.bytes, 0),
  );
});

it('rolls back the entire duplicate when the storage budget cannot fit its assets', async () => {
  const project = await repo.createProject('Original');
  await repo.addSourceAsset({
    id: 'source',
    projectId: project.id,
    name: 'slime.png',
    blob: new Blob(['x'.repeat(500)]),
    width: 1,
    height: 1,
  });
  const before = await repo.getUsage();
  repo = new ProjectRepository(db, {
    estimate: async () => null,
    limitBytes: before.bytes + 1,
  });
  await expect(repo.duplicateProject(project.id, 'No space')).rejects.toThrow(
    /limit/i,
  );
  expect(await db.projects.count()).toBe(1);
  expect(await db.assets.count()).toBe(1);
  expect((await repo.getUsage()).bytes).toBe(before.bytes);
  expect((await repo.listProjects()).map((item) => item.id)).toEqual([
    project.id,
  ]);
});

it('renames, copies, and deletes assets without changing source pixels or other projects', async () => {
  const project = await repo.createProject('Assets');
  const other = await repo.createProject('Other');
  await repo.addSourceAsset({
    id: 'asset',
    projectId: project.id,
    name: 'original.png',
    blob: new Blob(['unchanged'], { type: 'image/png' }),
    width: 2,
    height: 1,
  });
  await repo.renameSourceAsset(project.id, 'asset', 'Renamed', 'original.png');
  const copy = await repo.duplicateSourceAsset(project.id, 'asset', 'Copy');
  expect(copy.id).not.toBe('asset');
  expect(await copy.blob.text()).toBe('unchanged');
  await repo.deleteSourceAsset(project.id, copy.id, 'Copy');
  expect(await (await repo.getSourceAsset('asset'))?.blob.text()).toBe(
    'unchanged',
  );
  expect(
    (await repo.listSourceAssets(project.id)).map((asset) => asset.name),
  ).toEqual(['Renamed']);
  expect(await repo.listSourceAssets(other.id)).toEqual([]);
  const rows = [
    ...(await db.projects.toArray()),
    ...(await db.assets.toArray()),
  ];
  expect((await repo.getUsage()).bytes).toBe(
    rows.reduce((sum, row) => sum + row.bytes, 0),
  );
});

it('rolls back asset copies/renames at quota and rejects stale or cross-project deletions', async () => {
  const project = await repo.createProject('Assets');
  const other = await repo.createProject('Other');
  await repo.addSourceAsset({
    id: 'asset',
    projectId: project.id,
    name: 'a.png',
    blob: new Blob(['pixels']),
    width: 1,
    height: 1,
  });
  const before = await repo.getUsage();
  repo = new ProjectRepository(db, {
    estimate: async () => null,
    limitBytes: before.bytes,
  });
  await expect(
    repo.duplicateSourceAsset(project.id, 'asset', 'Copy'),
  ).rejects.toThrow(/limit/i);
  await expect(
    repo.renameSourceAsset(project.id, 'asset', 'x'.repeat(200), 'a.png'),
  ).rejects.toThrow(/limit/i);
  await expect(
    repo.deleteSourceAsset(other.id, 'asset', 'a.png'),
  ).rejects.toThrow();
  await expect(
    repo.deleteSourceAsset(project.id, 'asset', 'Stale name'),
  ).rejects.toThrow(/changed/i);
  expect(await db.assets.count()).toBe(1);
  expect((await repo.getSourceAsset('asset'))?.name).toBe('a.png');
  expect((await repo.getUsage()).bytes).toBe(before.bytes);
});

it('upgrades a v1 database without changing saved data and accounts for copied/deleted workspace layouts', async () => {
  const legacy = new Dexie(db.name, { indexedDB: factory, IDBKeyRange });
  legacy.version(1).stores({
    projects: 'id, updatedAt',
    assets: 'id, projectId',
    drafts: 'projectId',
    usage: 'id',
  });
  const original = {
    id: 'legacy',
    name: 'Legacy project',
    createdAt: 1,
    updatedAt: 1,
    revision: 0,
    bytes: 123,
  };
  await legacy.table('projects').add(original);
  await legacy.table('assets').add({
    id: 'legacy-image',
    projectId: 'legacy',
    name: 'old.png',
    blob: new Blob(['old']),
    width: 1,
    height: 1,
    createdAt: 1,
    bytes: 55,
  });
  await legacy.table('usage').put({ id: 'total', bytes: 178 });
  legacy.close();
  await db.open();
  expect(db.verno).toBe(4);
  expect(await repo.getProject('legacy')).toEqual(original);
  expect(await (await repo.getSourceAsset('legacy-image'))?.blob.text()).toBe(
    'old',
  );
  expect((await repo.getUsage()).bytes).toBe(178);
  const layout = {
    ...DEFAULT_WORKSPACE_LAYOUT,
    explorerWidth: 300,
    inspectorCollapsed: true,
  };
  await repo.saveWorkspaceLayout('legacy', layout);
  db.close();
  await db.open();
  expect(await repo.getWorkspaceLayout('legacy')).toMatchObject(layout);
  const copy = await repo.duplicateProject('legacy', 'Copy');
  expect(await repo.getWorkspaceLayout(copy.id)).toMatchObject({
    projectId: copy.id,
    ...layout,
  });
  await repo.clearProjectData(copy.id);
  await repo.clearProjectData('legacy');
  expect(await db.workspaces.count()).toBe(0);
  expect((await repo.getUsage()).bytes).toBe(0);
});

it('rejects invalid/orphan layout writes and rolls back layout changes when storage is full', async () => {
  const project = await repo.createProject('Workspace');
  await expect(
    repo.saveWorkspaceLayout(project.id, {
      ...DEFAULT_WORKSPACE_LAYOUT,
      explorerWidth: NaN,
    }),
  ).rejects.toThrow();
  await expect(
    repo.saveWorkspaceLayout('missing', DEFAULT_WORKSPACE_LAYOUT),
  ).rejects.toThrow();
  await repo.saveWorkspaceLayout(project.id, DEFAULT_WORKSPACE_LAYOUT);
  const before = await repo.getUsage();
  const saved = await repo.getWorkspaceLayout(project.id);
  repo = new ProjectRepository(db, {
    estimate: async () => null,
    limitBytes: before.bytes,
  });
  // false is longer than true in JSON; this growth must be rolled back.
  await repo.saveWorkspaceLayout(project.id, {
    ...DEFAULT_WORKSPACE_LAYOUT,
    inspectorCollapsed: true,
  });
  const small = await repo.getUsage();
  repo = new ProjectRepository(db, {
    estimate: async () => null,
    limitBytes: small.bytes,
  });
  await expect(
    repo.saveWorkspaceLayout(project.id, DEFAULT_WORKSPACE_LAYOUT),
  ).rejects.toThrow(/limit/i);
  expect((await repo.getWorkspaceLayout(project.id))?.inspectorCollapsed).toBe(
    true,
  );
  expect((await repo.getProject(project.id))?.revision).toBe(0);
  expect(saved).toMatchObject(DEFAULT_WORKSPACE_LAYOUT);
  await repo.clearAllProjectData();
  expect(await db.workspaces.count()).toBe(0);
  expect((await repo.getUsage()).bytes).toBe(0);
});

it('serializes conflicting writes from separate database connections without losing the winner', async () => {
  const project = await repo.createProject('Original');
  const peer = new StorageDatabase('mindsprite-test', {
    indexedDB: factory,
    IDBKeyRange,
  });
  try {
    const other = new ProjectRepository(peer, { estimate: async () => null });
    const stale = await other.getProject(project.id);
    expect(stale?.revision).toBe(project.revision);
    const writes = await Promise.allSettled([
      repo.renameProject(project.id, 'First connection', project.revision),
      other.renameProject(project.id, 'Second connection', stale!.revision),
    ]);
    expect(
      writes.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    expect(
      writes.filter((result) => result.status === 'rejected'),
    ).toHaveLength(1);
    const winner = await repo.getProject(project.id);
    expect(winner?.revision).toBe(1);
    expect((await other.getProject(project.id))?.name).toBe(winner?.name);
    expect((await repo.getUsage()).bytes).toBe(
      (await db.projects.get(project.id))?.bytes,
    );
  } finally {
    peer.close();
  }
});

it('keeps newer recovery content when a reviewed draft is committed or discarded from a stale dialog', async () => {
  const project = await repo.createProject('Original');
  const original = {
    projectId: project.id,
    sessionId: 'editor',
    baseRevision: project.revision,
    name: 'Reviewed',
    updatedAt: Date.now(),
  };
  await repo.stageDraft(original);
  const newer = { ...original, name: 'A newer edit in the same millisecond' };
  await repo.stageDraft(newer);
  const before = await repo.getUsage();
  await expect(
    repo.commitDraft(project.id, original.sessionId, original),
  ).rejects.toThrow('draft changed');
  await expect(
    repo.discardDraft(project.id, original.sessionId, original),
  ).rejects.toThrow('draft changed');
  expect(await repo.getDraft(project.id)).toMatchObject(newer);
  expect((await repo.getProject(project.id))?.name).toBe('Original');
  expect(await repo.getUsage()).toEqual(before);
  await repo.commitDraft(project.id, newer.sessionId, newer);
  expect((await repo.getProject(project.id))?.name).toBe(newer.name);
  expect(await repo.getDraft(project.id)).toBeUndefined();
});

it('does not commit an older durable name after staging fails and can retry the latest edit', async () => {
  const project = await repo.createProject('Original');
  const session = new AutosaveSession(repo, project, { delayMs: 60_000 });
  try {
    await session.update('Durable first edit');
    const fail = () => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    };
    db.drafts.hook('updating', fail);
    await expect(session.update('Latest edit')).rejects.toThrow(/storage/i);
    await expect(session.flush()).rejects.toThrow(/storage/i);
    expect((await repo.getProject(project.id))?.name).toBe('Original');
    expect((await repo.getDraft(project.id))?.name).toBe('Durable first edit');
    db.drafts.hook('updating').unsubscribe(fail);
    await session.update('Latest edit');
    await session.flush();
    expect((await repo.getProject(project.id))?.name).toBe('Latest edit');
    expect(await repo.getDraft(project.id)).toBeUndefined();
  } finally {
    session.dispose();
  }
});
