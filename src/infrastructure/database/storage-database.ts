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
    this.projects = this.table('projects');
    this.assets = this.table('assets');
    this.drafts = this.table('drafts');
    this.usage = this.table('usage');
  }
}
