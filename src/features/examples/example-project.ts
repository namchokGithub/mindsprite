import type { ProjectSnapshot } from '@/core/archive/project-archive';
/** Original procedural artwork: two poses in each of four directions. */
export async function createExampleSnapshot(
  kind: 'lime' | 'blue',
): Promise<ProjectSnapshot> {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 16;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas is unavailable.');
  for (let frame = 0; frame < 8; frame++) {
    const x = frame * 16;
    const bob = frame % 2;
    context.fillStyle = kind === 'lime' ? '#b5e853' : '#60a5fa';
    context.fillRect(x + 4, 4 + bob, 8, 7);
    context.fillRect(x + 2, 7 + bob, 12, 6);
    context.fillRect(x + 3 + bob, 13, 4, 1);
    context.fillRect(x + 9 - bob, 13, 4, 1);
    context.fillStyle = '#141414';
    if (frame < 6) {
      const eye = frame < 2 ? 5 : frame < 4 ? 3 : 9;
      context.fillRect(x + eye, 8 + bob, 2, 2);
      if (frame < 2) context.fillRect(x + 9, 8 + bob, 2, 2);
    }
    context.fillStyle = '#ffffff';
    context.fillRect(x + 5, 5 + bob, 3, 1);
  }
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (value) =>
        value
          ? resolve(value)
          : reject(new Error('Could not create example image.')),
      'image/png',
    ),
  );
  canvas.width = canvas.height = 0;
  const projectId = 'example';
  const now = Date.now();
  const frames = Array.from({ length: 8 }, (_, order) => ({
    id: `frame-${order}`,
    projectId,
    sourceAssetId: 'sheet',
    order,
    sourceRect: { x: order * 16, y: 0, width: 16, height: 16 },
    edits: [],
    placement: null,
    createdAt: now,
  }));
  const directions = ['Down', 'Left', 'Right', 'Up'];
  return {
    project: {
      id: projectId,
      name: kind === 'lime' ? 'Lime walker' : 'Blue walker',
      createdAt: now,
      updatedAt: now,
      revision: 0,
    },
    assets: [
      {
        id: 'sheet',
        projectId,
        name: 'walker.png',
        blob,
        width: 128,
        height: 16,
        createdAt: now,
      },
    ],
    frames,
    collections: [
      {
        id: 'walker',
        projectId,
        name: 'Walker',
        frameIds: frames.map((f) => f.id),
        directions,
        revision: 1,
      },
    ],
    animations: directions.flatMap((direction, index) =>
      ['Idle', 'Walk', 'Run'].map((action, i) => ({
        id: `${action}-${direction}`,
        projectId,
        collectionId: 'walker',
        name: `${action} ${direction}`,
        action,
        direction,
        fps: [2, 6, 12][i] ?? 6,
        loopMode: 'loop' as const,
        frameIds:
          action === 'Idle'
            ? [`frame-${index * 2}`]
            : [`frame-${index * 2}`, `frame-${index * 2 + 1}`],
        revision: 1,
      })),
    ),
    workspace: null,
  };
}
