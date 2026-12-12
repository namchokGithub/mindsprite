import {
  Boxes,
  Crop,
  Film,
  FolderOpen,
  PackageOpen,
  BookOpen,
} from 'lucide-react';
import { Link } from 'react-router';
import { ExampleProjects } from '@/features/examples/example-projects';
import { Button } from '@/shared/components/ui/button';

const workflow = [
  {
    icon: FolderOpen,
    name: 'Import',
    detail: 'Bring your sprite sheets.',
  },
  {
    icon: Crop,
    name: 'Slice & refine',
    detail: 'Give every frame its space.',
  },
  {
    icon: Film,
    name: 'Animate',
    detail: 'Find the right rhythm.',
  },
  {
    icon: PackageOpen,
    name: 'Export',
    detail: 'Take your assets into a game.',
  },
];

export function HomePage() {
  return (
    <div className="page-container">
      <section className="welcome-layout" aria-labelledby="welcome-heading">
        <div className="welcome-copy">
          <span className="status-badge">
            <span className="size-1.5 rounded-full bg-primary" />
            Browser workspace
          </span>
          <h1 id="welcome-heading">
            A little space
            <br />
            for every sprite.
          </h1>
          <p className="intro">
            From the first frame to the final sprite sheet. A private workspace
            for the assets that bring your games to life.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button asChild>
              <Link to="/projects">
                <Boxes aria-hidden="true" />
                View projects
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/getting-started">
                <BookOpen aria-hidden="true" />
                Getting started
              </Link>
            </Button>
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            No account. No uploads. Your work stays in this browser.
          </p>
        </div>
        <div
          className="mascot-stage"
          role="img"
          aria-label="Mindsprite lime slime mascot on a checkerboard background"
        >
          <div className="mascot-frame">
            <img
              src={`${import.meta.env.BASE_URL}images/mindsprite.png`}
              alt=""
              width="1280"
              height="1280"
            />
          </div>
          <span className="stage-caption">A home for your next character</span>
        </div>
      </section>
      <section className="mt-12" aria-labelledby="workflow-heading">
        <div className="section-heading">
          <h2 id="workflow-heading">From sheet to sprite</h2>
          <span>Your workflow</span>
        </div>
        <div className="workflow-grid">
          {workflow.map(({ icon: Icon, name, detail }) => (
            <div key={name} className="workflow-step">
              <Icon size={20} aria-hidden="true" />
              <h3>{name}</h3>
              <p>{detail}</p>
            </div>
          ))}
        </div>
      </section>
      <ExampleProjects />
    </div>
  );
}
