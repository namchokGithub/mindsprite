import type { Project } from '../../core/models/project';
import {
  ProjectRepository,
  SaveConflictError,
} from '../../infrastructure/repositories/project-repository';

export interface SaveState {
  status: 'saved' | 'pending' | 'saving' | 'error';
  error: string | null;
}
interface AutosaveOptions {
  delayMs?: number;
  onChange?: (state: SaveState) => void;
}

/** One controller per editor session. No React or image buffers are retained. */
export class AutosaveSession {
  private tail: Promise<unknown> = Promise.resolve();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private disposed = false;
  private generation = 0;
  private pending = false;
  private stageFailure: unknown = null;
  private readonly delayMs: number;
  private sessionId = crypto.randomUUID();
  private project: Project;
  name: string;
  state: SaveState = { status: 'saved', error: null };
  onChange?: (state: SaveState) => void;

  constructor(
    private readonly repository: ProjectRepository,
    project: Project,
    options: AutosaveOptions = {},
  ) {
    this.project = project;
    this.name = project.name;
    this.delayMs = options.delayMs ?? 500;
    this.onChange = options.onChange;
  }

  private notify(status: SaveState['status'], error: string | null = null) {
    this.state = { status, error };
    this.onChange?.(this.state);
  }

  private enqueue<T>(work: () => Promise<T>): Promise<T> {
    const result = this.tail.then(work);
    this.tail = result.catch(() => undefined);
    return result;
  }

  async update(name: string): Promise<void> {
    if (this.disposed) throw new Error('Save session is closed.');
    clearTimeout(this.timer);
    const generation = ++this.generation;
    this.name = name;
    this.notify('pending');
    return this.enqueue(async () => {
      try {
        await this.repository.stageDraft({
          projectId: this.project.id,
          sessionId: this.sessionId,
          baseRevision: this.project.revision,
          name,
          updatedAt: Date.now(),
        });
        this.pending = true;
        this.stageFailure = null;
        this.notify('pending');
        if (!this.disposed && generation === this.generation) {
          this.timer = setTimeout(() => {
            void this.flush().catch(() => undefined);
          }, this.delayMs);
        }
      } catch (error) {
        this.stageFailure = error;
        this.notify(
          'error',
          error instanceof Error ? error.message : 'Could not save the draft.',
        );
        throw error;
      }
    });
  }

  flush(): Promise<void> {
    clearTimeout(this.timer);
    return this.enqueue(async () => {
      if (this.stageFailure) throw this.stageFailure;
      if (!this.pending) return;
      this.notify('saving');
      try {
        this.project = await this.repository.commitDraft(
          this.project.id,
          this.sessionId,
        );
        this.pending = false;
        this.notify('saved');
      } catch (error) {
        this.notify(
          'error',
          error instanceof Error
            ? error.message
            : 'Could not save the project.',
        );
        throw error;
      }
    });
  }

  static async recover(
    repository: ProjectRepository,
    projectId: string,
    options?: AutosaveOptions,
  ): Promise<AutosaveSession | null> {
    const [project, draft] = await Promise.all([
      repository.getProject(projectId),
      repository.getDraft(projectId),
    ]);
    if (!draft) return null;
    if (!project || project.revision !== draft.baseRevision)
      throw new SaveConflictError(
        'The saved project changed. Keep the draft for manual recovery.',
      );
    const session = new AutosaveSession(repository, project, options);
    const claimed = await repository.claimDraft(
      projectId,
      draft.sessionId,
      session.sessionId,
    );
    session.name = claimed.name;
    session.pending = true;
    session.notify('pending');
    return session;
  }

  /** Cancel timers, retaining durable drafts. Call and await flush() first to save. */
  dispose(): void {
    this.disposed = true;
    clearTimeout(this.timer);
  }
}
