import type { WorkspaceRecord } from '../../core/workspace/layout';
import Dexie, { type DexieOptions, type Table } from 'dexie';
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
    this.workspaces = this.table('workspaces');
    this.projects = this.table('projects');
    this.assets = this.table('assets');
    this.drafts = this.table('drafts');
    this.usage = this.table('usage');
  }
}
