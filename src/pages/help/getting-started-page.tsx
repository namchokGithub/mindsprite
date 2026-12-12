import { Link } from 'react-router';
import { ExampleProjects } from '@/features/examples/example-projects';
import { Button } from '@/shared/components/ui/button';
const steps = [
  [
    'Import your images',
    'Create a project, open Manage assets, and choose or drop PNG, JPEG, WebP, or GIF files. Paste copied images in the Asset Library. Sources stay unchanged.',
  ],
  [
    'Slice and refine',
    'Choose Slicer to create frames using a grid, guides, manual rectangles, or transparent-region detection. Image Editor applies crop, resize, background removal, and erase/restore operations to frame references.',
  ],
  [
    'Align and animate',
    'Frame Editor aligns selected frames, adds padding, and sets a pivot. Create a collection in Animation, add a sequence, choose FPS or individual durations, and save it.',
  ],
  [
    'Test movement',
    'Open Playground. Focus its stage and move with WASD. Hold Shift to run. Name actions Idle, Walk, and Run with directions Down, Left, Right, and Up to switch them automatically.',
  ],
  [
    'Export and back up',
    'Open Export Center to generate a sprite sheet, individual frame, animation, ZIP, or JSON metadata. Download a .mindsprite backup, and restore it from Projects as a new project.',
  ],
];
export function GettingStartedPage() {
  return (
    <div className="page-container">
      <div className="page-heading">
        <h1>Getting started</h1>
        <p>Take a character from its first sheet to a game-ready sprite.</p>
      </div>
      <ol className="max-w-3xl space-y-7">
        {steps.map(([title, text], index) => (
          <li key={title} className="flex gap-4">
            <span className="flex size-8 shrink-0 items-center justify-center rounded border font-mono text-sm text-accent-text">
              {index + 1}
            </span>
            <div>
              <h2 className="font-medium">{title}</h2>
              <p className="mt-2 text-sm leading-7 text-muted-foreground">
                {text}
              </p>
            </div>
          </li>
        ))}
      </ol>
      <ExampleProjects />
      <section className="settings-section mt-8">
        <h2>Keep a copy of your work</h2>
        <p className="mt-3 text-sm leading-7 text-muted-foreground">
          Projects are saved in this browser on this device. Clearing site data,
          private browsing, or browser eviction can remove them. Export backups
          regularly. Wait for offline readiness in Settings before
          disconnecting; a first visit requires internet access.
        </p>
        <p className="mt-3 text-sm leading-7 text-muted-foreground">
          Desktop is recommended for editing. Smaller screens stack the
          workspace panels. The application storage budget is 888 MB, subject to
          browser quota; file and processing limits are smaller and shown by
          each tool.
        </p>
      </section>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button asChild>
          <Link to="/projects">View projects</Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/settings">Settings and shortcuts</Link>
        </Button>
      </div>
    </div>
  );
}
