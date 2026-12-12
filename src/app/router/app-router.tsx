import { lazy, Suspense } from 'react';
import { HashRouter, Link, Route, Routes } from 'react-router';
import { StoragePanel } from '@/features/storage/storage-panel';
import { AppLayout } from '@/app/layouts/app-layout';
import { HomePage } from '@/pages/home/home-page';
import { SettingsPage } from '@/pages/settings/settings-page';
import { Button } from '@/shared/components/ui/button';

// Keep project dialogs and menus out of the initial overview bundle.
const ProjectsPage = lazy(() =>
  import('@/pages/projects/projects-page').then((module) => ({
    default: module.ProjectsPage,
  })),
);
const ProjectPage = lazy(() =>
  import('@/pages/projects/project-page').then((module) => ({
    default: module.ProjectPage,
  })),
);
const WorkspacePage = lazy(() =>
  import('@/pages/workspace/workspace-page').then((module) => ({
    default: module.WorkspacePage,
  })),
);
const ExportPage = lazy(() =>
  import('@/pages/export/export-page').then((module) => ({
    default: module.ExportPage,
  })),
);
const PlaygroundPage = lazy(() =>
  import('@/pages/playground/playground-page').then((module) => ({
    default: module.PlaygroundPage,
  })),
);
const GettingStartedPage = lazy(() =>
  import('@/pages/help/getting-started-page').then((module) => ({
    default: module.GettingStartedPage,
  })),
);
const AboutPage = lazy(() =>
  import('@/pages/help/about-page').then((module) => ({
    default: module.AboutPage,
  })),
);
const projectFallback = (
  <div className="page-container" role="status">
    Loading projects…
  </div>
);

export function AppRouter() {
  return (
    <HashRouter>
      <Routes>
        <Route
          path="projects/:projectId"
          element={
            <Suspense fallback={projectFallback}>
              <WorkspacePage />
            </Suspense>
          }
        />
        <Route element={<AppLayout />}>
          <Route index element={<HomePage />} />
          <Route
            path="projects"
            element={
              <Suspense fallback={projectFallback}>
                <ProjectsPage />
              </Suspense>
            }
          />
          <Route
            path="projects/:projectId/assets"
            element={
              <Suspense fallback={projectFallback}>
                <ProjectPage />
              </Suspense>
            }
          />
          <Route
            path="projects/:projectId/export"
            element={
              <Suspense fallback={projectFallback}>
                <ExportPage />
              </Suspense>
            }
          />
          <Route
            path="projects/:projectId/playground"
            element={
              <Suspense fallback={projectFallback}>
                <PlaygroundPage />
              </Suspense>
            }
          />
          <Route
            path="getting-started"
            element={
              <Suspense fallback={projectFallback}>
                <GettingStartedPage />
              </Suspense>
            }
          />
          <Route
            path="about"
            element={
              <Suspense fallback={projectFallback}>
                <AboutPage />
              </Suspense>
            }
          />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="settings/storage" element={<StoragePanel />} />
          <Route
            path="*"
            element={
              <div className="page-container">
                <div className="page-heading">
                  <h1>Page not found</h1>
                  <p>
                    This page is unavailable. Return to the overview to
                    continue.
                  </p>
                </div>
                <Button asChild>
                  <Link to="/">Back to overview</Link>
                </Button>
              </div>
            }
          />
        </Route>
      </Routes>
    </HashRouter>
  );
}
