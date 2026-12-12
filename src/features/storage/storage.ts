import { StorageDatabase } from '../../infrastructure/database/storage-database';
import { AnimationRepository } from '../../infrastructure/repositories/animation-repository';
import { FrameRepository } from '../../infrastructure/repositories/frame-repository';
import { ProjectRepository } from '../../infrastructure/repositories/project-repository';

// Constructing the database does not open it or create projects.
export const storageDatabase = new StorageDatabase();
export const projectRepository = new ProjectRepository(storageDatabase);
export const frameRepository = new FrameRepository(storageDatabase);
export const animationRepository = new AnimationRepository(storageDatabase);
