import { FolderOpen } from 'lucide-react';

export function ProjectsPage() {
  return (
    <div className="page-container">
      <div className="page-heading">
        <h1>Projects</h1>
        <p>Your sprite work will live here.</p>
      </div>
      <section className="empty-state" aria-labelledby="projects-heading">
        <FolderOpen size={36} strokeWidth={1.25} aria-hidden="true" />
        <h2 id="projects-heading">Your workspace is taking shape</h2>
        <p>
          Project creation, image import, and local saving are planned for the
          next milestone. Check back once the core workspace is ready.
        </p>
        <span className="status-badge">Coming in M02</span>
      </section>
    </div>
  );
}
