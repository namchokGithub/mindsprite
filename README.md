# Mindsprite

**Slice. Animate. Export.**

Mindsprite is a lightweight, privacy-first, browser-based sprite management toolkit designed for game developers, pixel artists, and digital creators.

The planned workflow is to import sprite sheets, slice individual frames, refine and align them, organize animations, preview playback, and export game-ready assets directly from your browser.

## Project Status

The M01 application foundation (v0.0.1) is implemented locally: navigation, the shared layout, Monochrome Lime tokens, Dark/Light/System preferences, and development tooling. The M02 storage foundation now adds IndexedDB/Dexie repositories, storage accounting and quota checks, a Storage settings page, and metadata autosave/recovery services. Project Management now supports project creation, renaming, duplication, confirmed deletion, search, sorting, recent projects, and default thumbnails. Projects now open in the shared Workspace at `#/projects/:projectId`, with asset management at `#/projects/:projectId/assets`; the Asset Library supports static PNG/JPEG/WebP import, drag/drop, thumbnails, original previews, metadata, rename, duplicate, and confirmed deletion. Workspace provides a Konva preview canvas, zoom/pan, Explorer/Inspector panels, persisted panel layout, and source-size PNG export. M03 adds slicing, image editing, frame alignment and session undo/redo. M04 adds sprite collections, animation timelines, playback and direction management. CI and manual GitHub Pages deployment workflows are prepared; remote execution and repository Pages settings remain to be verified.

The MVP target is **v0.4.0**, covering the complete Import → Slice → Refine → Organize → Animate → Export workflow. The list below describes the complete MVP scope; project/asset management, storage, Workspace preview, and basic PNG export are implemented, while sprite sheet generation, advanced export and project backup remain planned.

## Planned MVP Features

- Project creation, asset management, and autosave
- PNG, JPEG, and WebP image import
- Grid, manual, and automatic sprite slicing
- Basic image editing and solid background removal
- Frame management, alignment, and undo/redo
- Animation timeline, playback, FPS controls, and direction management
- Sprite sheet generation
- PNG, GIF, ZIP, and JSON export
- Project backup and restore through versioned `.mindsprite` archives
- IndexedDB persistence with an application-wide limit of 888 MB across all projects, subject to browser quota

Offline support and advanced editing tools are planned for public beta after the MVP. Cloud sync, user accounts, and AI generation services are outside the MVP scope.

## Current Asset Import

Open a project, choose **Manage assets**, then use **Choose images** or drop files into its Asset Library. Multiple files are checked and saved individually; a failed image does not roll back successful imports. Import accepts static PNG/JPEG/WebP up to 50 MB per file and 8192 × 8192 pixels. Original bytes are preserved; thumbnails are temporary previews.

Clipboard paste, animated formats, duplicate-image detection, asset folders/tags, and bulk selection/actions are not implemented. Advanced export and project backup/restore remain planned.

## Workspace

Select a source image in the Project Explorer to preview it. Use Fit, 100%, the zoom selector, or the mouse wheel; the Pan tool and temporary Space-pan move the view. Keyboard shortcuts work only while the canvas is focused: V for Select, H for Pan, F for Fit, and +/− for zoom.

Explorer and Inspector can be collapsed; their desktop width handles support pointer dragging and Left/Right/Home/End keys. Panel widths and collapse state are saved per project in IndexedDB. Small screens stack the panels and canvas vertically. Viewport, tool, and selected-image state belong to the current session.

**Export PNG** downloads the selected source at original dimensions, preserving alpha independently of the current zoom, pan, checkerboard, or display DPI. The source asset stays unchanged.

## Animation Editor

After creating frames, choose **Animation** (shortcut **5**). Create a collection from selected frames, or all project frames when none are selected, then create an animation. Use the Inspector to name animations, assign actions/directions, configure 1–60 FPS and Loop/Once/Ping-pong, and save settings. Collections support single, four, eight, or custom directions.

The timeline reuses frame references: append any collection frame repeatedly, remove entries, or reorder using drag handles (Space, arrow keys, Space with a keyboard). Play/Pause/Stop and Previous/Next control the preview; the shared zoom, pan and background tools affect only the view. Playback pauses when leaving Animation mode or hiding the tab. Animation settings and sequences persist locally; playhead and viewport are session state.

Deleting a collection deletes its animations but keeps source frames. Deleting source frames or removing collection membership removes their sequence entries; frame undo does not restore those entries. Changing the direction set assigns unavailable directions to the first remaining direction. Empty sequences are saved as editable drafts. Individual frame durations and animation export remain planned for later milestones.

## Privacy First

Mindsprite is designed to process images, store project data, and generate exports entirely on your device. Original source assets remain unchanged. The planned application requires no backend, cloud storage, or user registration and does not upload user assets or project data to external services.

## Tech Stack

- **Frontend:** TypeScript, React, Vite, and React Router
- **UI:** Tailwind CSS v4, shadcn/ui, Radix UI, and Lucide React
- **State and persistence:** Zustand and IndexedDB with Dexie.js
- **Canvas and processing:** Konva.js, React Konva, native Canvas API, and Web Workers; OffscreenCanvas with fallbacks
- **Export:** Native Canvas API, gifenc, and fflate
- **Testing and tooling:** Vitest, Playwright, ESLint, Prettier, and pnpm
- **Hosting and CI/CD:** GitHub Pages and GitHub Actions

The React application, routing, UI foundation, Zustand theme state, and development/test tools are installed. IndexedDB/Dexie, Konva/React Konva preview, and native source PNG export are installed. Image editing engines, workers, and advanced export libraries remain planned for later milestones. Inter and JetBrains Mono fonts are bundled locally. Hosting serves the static application; future asset processing and project storage will remain in the user's browser.

## Development

Use Node.js 24 LTS and pnpm 11.24.0.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
```

See [Development Guidelines](docs/DEVELOPMENT.md) for formatting, targeted checks, and GitHub Pages setup. The app uses hash routes (for example `#/settings`) so direct links and refresh work on static hosting. Deployment is manual-only; no site has been published by this setup.

## Documentation

- [Requirements](docs/requirement/REQUIREMENTS.md) — Product scope, technical decisions, architecture, UX, and MVP acceptance criteria
- [Implementation Plan](docs/requirement/PLAN.md) — Roadmap, milestones, exit criteria, and testing strategy
- [Design System Colors](docs/design-system/colors.md) — Monochrome Lime palette and theme guidelines
- [Architecture](docs/architecture/README.md) — Current foundation and planned module boundaries
- [Development Guidelines](docs/DEVELOPMENT.md) — Local setup, commands, verification, and deployment handoff
- [Agent Instructions](AGENTS.md) — Repository conventions and implementation guidance

---

© 2026 Namchok Singhachai. Mindsprite is released under the [MIT License](LICENSE).
