import { HashRouter, Link, Route, Routes } from 'react-router';
import { StoragePanel } from '@/features/storage/storage-panel';
import { AppLayout } from '@/app/layouts/app-layout';
import { HomePage } from '@/pages/home/home-page';
import { ProjectsPage } from '@/pages/projects/projects-page';
import { SettingsPage } from '@/pages/settings/settings-page';
import { Button } from '@/shared/components/ui/button';

export function AppRouter() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<HomePage />} />
          <Route path="projects" element={<ProjectsPage />} />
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
