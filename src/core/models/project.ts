/** Minimal persisted model for M02. Editor content is added by later schemas. */
export interface Project {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  revision: number;
}

export interface SourceAsset {
  id: string;
  projectId: string;
  name: string;
  blob: Blob;
  width: number;
  height: number;
  createdAt: number;
}

export interface ProjectDraft {
  projectId: string;
  sessionId: string;
  baseRevision: number;
  name: string;
  updatedAt: number;
}

export type AssetMetadata = Omit<SourceAsset, 'blob'> & {
  type: string;
  size: number;
};

export type Stored<T> = T & { bytes: number };
