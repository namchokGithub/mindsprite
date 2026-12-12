import {
  Boxes,
  Crop,
  Film,
  FolderOpen,
  PackageOpen,
  Settings2,
} from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/shared/components/ui/button';

const workflow = [
  {
    icon: FolderOpen,
    name: 'Import',
    detail: 'Bring your sprite sheets.',
    milestone: 'M02',
  },
  {
    icon: Crop,
    name: 'Slice & refine',
    detail: 'Give every frame its space.',
    milestone: 'M03',
  },
  {
    icon: Film,
    name: 'Animate',
    detail: 'Find the right rhythm.',
    milestone: 'M04',
  },
  {
    icon: PackageOpen,
    name: 'Export',
    detail: 'Take your assets into a game.',
    milestone: 'M05',
  },
];

export function HomePage() {
  return (
    <div className="page-container">
      <section className="welcome-layout" aria-labelledby="welcome-heading">
        <div className="welcome-copy">
          <span className="status-badge">
            <span className="size-1.5 rounded-full bg-primary" />
            In development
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
              <Link to="/settings">
                <Settings2 aria-hidden="true" />
                Appearance
              </Link>
            </Button>
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            The foundation is ready to explore. Editing tools are coming next.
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
          <span>Planned workflow</span>
        </div>
        <div className="workflow-grid">
          {workflow.map(({ icon: Icon, name, detail, milestone }) => (
            <div key={name} className="workflow-step">
              <Icon size={20} aria-hidden="true" />
              <h3>{name}</h3>
              <p>{detail}</p>
              <span className="milestone">{milestone} / Planned</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
