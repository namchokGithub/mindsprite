import type { WorkspaceRecord } from '../../core/workspace/layout';
import Dexie, { type DexieOptions, type Table } from 'dexie';
import type { Frame } from '../../core/models/frame';
import type {
  SpriteAnimation,
  SpriteCollection,
} from '../../core/models/animation';
import type {
  Project,
  ProjectDraft,
  SourceAsset,
  Stored,
} from '../../core/models/project';

export class StorageDatabase extends Dexie {
  projects: Table<Stored<Project>, string>;
  assets: Table<Stored<SourceAsset>, string>;
  drafts: Table<Stored<ProjectDraft>, string>;
  workspaces: Table<Stored<WorkspaceRecord>, string>;
  frames: Table<Stored<Frame>, string>;
  collections: Table<Stored<SpriteCollection>, string>;
  animations: Table<Stored<SpriteAnimation>, string>;
  usage: Table<{ id: string; bytes: number }, string>;

  constructor(name = 'mindsprite', options?: DexieOptions) {
    super(name, options);
    // Initial schema. Future migrations must append versions, never rewrite v1.
    this.version(1).stores({
      projects: 'id, updatedAt',
      assets: 'id, projectId',
      drafts: 'projectId',
      usage: 'id',
    });
    // v2 adds a new empty store; v1 records and usage totals remain untouched.
    this.version(2).stores({ workspaces: 'projectId' });
    // v3 adds an empty frames store; frames reference source assets by ID.
    this.version(3).stores({
      frames: 'id, projectId, sourceAssetId, [projectId+order]',
    });
    // v4 adds reference-only animation data; existing records remain unchanged.
    this.version(4).stores({
      collections: 'id, projectId',
      animations: 'id, projectId, collectionId',
    });
    this.collections = this.table('collections');
    this.animations = this.table('animations');
    this.frames = this.table('frames');
    this.workspaces = this.table('workspaces');
    this.projects = this.table('projects');
    this.assets = this.table('assets');
    this.drafts = this.table('drafts');
    this.usage = this.table('usage');
  }
}
