// @vitest-environment node
import { expect, it } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import { decodeProjectArchive, encodeProjectArchive } from './archive-codec';
import { archiveManifest, type ProjectSnapshot } from './project-archive';
import { readBoundedZip } from './zip';

const png = Uint8Array.from(
  atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==',
  ),
  (c) => c.charCodeAt(0),
);
export function archiveFixture(): ProjectSnapshot {
  return {
    project: {
      id: 'project',
      name: 'Hero',
      createdAt: 1,
      updatedAt: 2,
      revision: 0,
    },
    assets: [
      {
        id: 'source',
        projectId: 'project',
        name: 'sprite.png',
        blob: new Blob([png], { type: 'image/png' }),
        width: 1,
        height: 1,
        createdAt: 1,
      },
    ],
    frames: [
      {
        id: 'frame',
        projectId: 'project',
        sourceAssetId: 'source',
        sourceRect: { x: 0, y: 0, width: 1, height: 1 },
        order: 0,
        edits: [],
        placement: null,
        createdAt: 1,
      },
    ],
    collections: [
      {
        id: 'collection',
        projectId: 'project',
        name: 'Hero',
        frameIds: ['frame'],
        directions: ['south'],
        revision: 1,
      },
    ],
    animations: [
      {
        id: 'animation',
        projectId: 'project',
        collectionId: 'collection',
        name: 'Idle',
        action: 'idle',
        direction: 'south',
        fps: 12,
        loopMode: 'ping-pong',
        frameIds: ['frame', 'frame'],
        revision: 1,
      },
    ],
    workspace: {
      projectId: 'project',
      explorerWidth: 260,
      inspectorWidth: 280,
      explorerCollapsed: false,
      inspectorCollapsed: true,
    },
  };
}
function zipManifest(
  snapshot: ProjectSnapshot,
  change: (value: ReturnType<typeof archiveManifest>) => unknown = (value) =>
    value,
  level: 0 | 6 = 0,
) {
  return new Blob([
    new Uint8Array(
      zipSync(
        {
          'manifest.json': strToU8(
            JSON.stringify(change(archiveManifest(snapshot))),
          ),
          'assets/source-0.bin': png,
        },
        { level },
      ),
    ),
  ]);
}
it('round-trips source bytes, edits, repeated references and layout through stored and deflated archives', async () => {
  const source = archiveFixture();
  source.frames[0]!.edits = [
    { type: 'flip', axis: 'horizontal' },
    { type: 'erase', rect: { x: 0, y: 0, width: 1, height: 1 } },
    { type: 'restore', rect: { x: 0, y: 0, width: 1, height: 1 } },
  ];
  source.frames[0]!.pivot = { x: 0.25, y: 0.75 };
  source.animations[0]!.frameDurationsMs = [50, 100];
  for (const archive of [
    await encodeProjectArchive(source),
    zipManifest(source, (value) => value, 6),
  ]) {
    const result = await decodeProjectArchive(archive);
    expect(result.project).toEqual(source.project);
    expect(result.frames).toEqual(source.frames);
    expect(result.animations[0]!.frameIds).toEqual(['frame', 'frame']);
    expect(result.animations[0]!.frameDurationsMs).toEqual([50, 100]);
    expect(result.workspace).toEqual(source.workspace);
    expect(new Uint8Array(await result.assets[0]!.blob.arrayBuffer())).toEqual(
      png,
    );
  }
});
it('rejects schema, references, source dimensions, playback and invalid edit operations', async () => {
  const fixture = archiveFixture();
  const mutations = [
    (v: ReturnType<typeof archiveManifest>) => ({
      ...v,
      frames: [{ ...v.frames[0], pivot: { x: 2, y: 0 } }],
    }),
    (v: ReturnType<typeof archiveManifest>) => ({
      ...v,
      animations: [{ ...v.animations[0], frameDurationsMs: [100] }],
    }),
    (v: ReturnType<typeof archiveManifest>) => ({ ...v, version: 99 }),
    (v: ReturnType<typeof archiveManifest>) => ({ ...v, schemaVersion: 99 }),
    (v: ReturnType<typeof archiveManifest>) => ({
      ...v,
      frames: [{ ...v.frames[0], sourceAssetId: 'missing' }],
    }),
    (v: ReturnType<typeof archiveManifest>) => ({
      ...v,
      assets: [{ ...v.assets[0], width: 2 }],
    }),
    (v: ReturnType<typeof archiveManifest>) => ({
      ...v,
      frames: [
        {
          ...v.frames[0],
          edits: [{ type: 'crop', rect: { x: 0, y: 0, width: 2, height: 1 } }],
        },
      ],
    }),
    (v: ReturnType<typeof archiveManifest>) => ({
      ...v,
      animations: [{ ...v.animations[0], fps: 0 }],
    }),
    (v: ReturnType<typeof archiveManifest>) => ({
      ...v,
      collections: [{ ...v.collections[0], projectId: 'foreign' }],
    }),
  ];
  for (const mutation of mutations)
    await expect(
      decodeProjectArchive(zipManifest(fixture, mutation)),
    ).rejects.toThrow();
});
it('rejects unsafe paths, dishonest sizes, checksum damage and directory mismatches before restore', async () => {
  const invalidPath = zipSync(
    { '../manifest.json': strToU8('{}') },
    { level: 0 },
  );
  expect(() => readBoundedZip(invalidPath)).toThrow(/path/);
  const original = new Uint8Array(
    await (await encodeProjectArchive(archiveFixture())).arrayBuffer(),
  );
  const change = (mutate: (view: DataView, bytes: Uint8Array) => void) => {
    const bytes = original.slice();
    mutate(new DataView(bytes.buffer), bytes);
    return bytes;
  };
  const central = new DataView(original.buffer).getUint32(
    original.length - 6,
    true,
  );
  expect(() =>
    readBoundedZip(
      change((view) => view.setUint32(central + 24, 0xffffffff, true)),
    ),
  ).toThrow(/size/);
  expect(() =>
    readBoundedZip(change((view) => view.setUint32(18, 1, true))),
  ).toThrow(/match/);
  expect(() =>
    readBoundedZip(
      change((_, bytes) => {
        bytes[45] = bytes[45]! ^ 1;
      }),
    ),
  ).toThrow(/checksum/);
  expect(() =>
    readBoundedZip(change((view) => view.setUint16(6, 1, true))),
  ).toThrow(/match/);
});
it('bounds actual inflation when declared sizes lie, rejects duplicate names, and honors cancellation', async () => {
  const compressed = zipSync(
    { 'manifest.json': strToU8('x'.repeat(1_000_000)) },
    { level: 9 },
  );
  const view = new DataView(compressed.buffer);
  const central = view.getUint32(compressed.length - 6, true);
  view.setUint32(22, 100, true);
  view.setUint32(central + 24, 100, true);
  expect(() => readBoundedZip(compressed)).toThrow(/declared size/);
  const source = new Uint8Array(
    await (await encodeProjectArchive(archiveFixture())).arrayBuffer(),
  );
  const duplicate = zipSync(
    { 'manifest.json': strToU8('{}'), 'manifest.jsox': strToU8('{}') },
    { level: 0 },
  );
  for (let i = 0; i < duplicate.length - 13; i++)
    if (
      new TextDecoder().decode(duplicate.subarray(i, i + 13)) ===
      'manifest.jsox'
    )
      duplicate[i + 12] = 110;
  expect(() => readBoundedZip(duplicate)).toThrow(/duplicate/);
  const controller = new AbortController();
  controller.abort();
  await expect(
    decodeProjectArchive(new Blob([source]), { signal: controller.signal }),
  ).rejects.toMatchObject({ name: 'AbortError' });
});
