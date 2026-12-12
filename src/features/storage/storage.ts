import { StorageDatabase } from '../../infrastructure/database/storage-database';
import { ProjectRepository } from '../../infrastructure/repositories/project-repository';

// Constructing the database does not open it or create projects.
export const storageDatabase = new StorageDatabase();
export const projectRepository = new ProjectRepository(storageDatabase);
