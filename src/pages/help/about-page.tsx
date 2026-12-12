import { Link } from 'react-router';
import { Button } from '@/shared/components/ui/button';
export function AboutPage() {
  return (
    <div className="page-container">
      <div className="page-heading">
        <h1>About Mindsprite</h1>
        <p>Slice. Animate. Export.</p>
      </div>
      <div className="max-w-2xl space-y-6 text-sm leading-7 text-muted-foreground">
        <p>
          A browser workspace for game developers and pixel artists. Turn sprite
          sheets into aligned frames, test animations, and export assets without
          an account.
        </p>
        <p>
          Images and projects are processed on your device. Mindsprite has no
          upload service or cloud synchronization. Fonts and application assets
          are bundled locally; offline caching keeps the tools available after
          the first successful load.
        </p>
        <p>
          This public beta is intended for feedback. Keep project backups,
          especially before clearing browser data or moving to another device.
          Large workload benchmarks and full cross-browser release validation
          are still in progress.
        </p>
        <p>
          Mindsprite is open source under the MIT license. The built-in walker
          examples are original procedural artwork included with the app.
        </p>
      </div>
      <div className="mt-8 flex flex-wrap gap-3">
        <Button asChild>
          <Link to="/getting-started">Getting started</Link>
        </Button>
        <Button asChild variant="outline">
          <a
            href="https://github.com/namchokGithub/mindsprite/issues/new"
            target="_blank"
            rel="noreferrer"
          >
            Send feedback on GitHub
          </a>
        </Button>
      </div>
      <p className="mt-4 max-w-2xl text-xs leading-6 text-muted-foreground">
        GitHub opens separately and may require an account. Include browser,
        steps, and expected behavior. Do not attach private assets unless you
        choose to share them.
      </p>
    </div>
  );
}
