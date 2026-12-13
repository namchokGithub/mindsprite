# Mindsprite

**Slice. Animate. Export.**

![img](public/images/SCR-20261213-nuol.png)

_Template sheet from: [www.hiddenone-sprites.com/templates.html](https://www.hiddenone-sprites.com/templates.html)_

Mindsprite is a lightweight, privacy-first, browser-based sprite management toolkit designed for game developers, pixel artists, and digital creators.

Import sprite sheets, slice individual frames, refine and align them, organize animations, preview playback, and export game-ready assets directly from your browser.

## Project Status

The v1.0.0 code and release artifacts are prepared locally. M01–M06 provide the Import → Slice → Refine → Organize → Animate → Export workflow; M07 adds measured performance improvements, bounded lists/caches, recovery and conflict checks, production CSP, browser/accessibility checks and license notices.

Version `1.0.0` identifies the prepared build. No tag, GitHub Release or production deployment has been created by this work. Review the [validation record](docs/RELEASE_VALIDATION.md), [changelog](CHANGELOG.md) and [release handoff](docs/RELEASE.md) before publication; shipping Edge/Safari, assistive technology, real disk exhaustion and remote Pages verification remain owner checks.

## Core Features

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

## Additional tools

- Four-direction WASD Playground with Idle/Walk/Run mapping, speed and custom backgrounds
- Clipboard image paste and bounded animated GIF import preserving originals and per-entry timing
- Batch edits/slicing, custom guides, solid-background detection, trim, rectangle erase/restore, pixel color picker, pivots, onion skin, frame padding and animation presets
- Static WebP, APNG and animated WebP export; power-of-two textures, maximum texture sizes and action/direction grouping
- Saved export defaults, configurable mode/history/export shortcuts, project context menus and per-project storage management
- Offline application caching after the first successful production load, responsive panels and original editable walker examples
- Landing, About, Getting started and GitHub feedback entry points

See [Getting started](docs/GETTING_STARTED.md) for controls, workflow and operation limits. Cloud sync, accounts and AI generation services remain outside scope.

## Release hardening

Frame strips and animation timelines render only a viewport window; asset cards use pages of 24 and animation frame controls use pages of 64. Selection and move/jump commands still address the full frame set. Prepared playback timing avoids rebuilding sequences on every tick. Worker lifetime, caches and bitmap ownership are bounded and tested; see the validation record for the oversized-bitmap exception and measured memory scope.

Use **Review recovery draft** in Workspace or Assets to inspect an interrupted saved project-name draft. Restore/discard checks the reviewed snapshot, preserving newer edits from another tab. Production builds enforce CSP and bundle the MIT license plus third-party/font notices, available from About. CI runs the full unit suite and focused Chromium/Firefox/WebKit workflows; deployment remains manual.

## Current Asset Import

Open a project, choose **Manage assets**, then use **Choose images** or drop files into its Asset Library. Multiple files are checked and saved individually; a failed image does not roll back successful imports. Import accepts static PNG/JPEG/WebP up to 50 MB per file and 8192 × 8192 pixels. Original bytes are preserved; thumbnails are temporary previews.

Use **Paste image** or Ctrl/Cmd+V in the Asset Library. GIF import supports up to 512 frames / 32 million composited pixels and creates PNG sheets plus a timed animation in one transaction; original GIF bytes are retained. Both original and derived images count toward storage. Animated WebP/APNG import, duplicate-image detection and asset folders/tags remain planned.

## Workspace

Select a source image in the Project Explorer to preview it. Use Fit, 100%, the zoom selector, or the mouse wheel; the Pan tool and temporary Space-pan move the view. Keyboard shortcuts work only while the canvas is focused: V for Select, H for Pan, F for Fit, and +/− for zoom.

Explorer and Inspector can be collapsed; their desktop width handles support pointer dragging and Left/Right/Home/End keys. Panel widths and collapse state are saved per project in IndexedDB. Small screens stack the panels and canvas vertically. Viewport, tool, and selected-image state belong to the current session.

**Export PNG** downloads the selected source at original dimensions, preserving alpha independently of the current zoom, pan, checkerboard, or display DPI. The source asset stays unchanged.

## Animation Editor

After creating frames, choose **Animation** (shortcut **5**). Create a collection from selected frames, or all project frames when none are selected, then create an animation. Use the Inspector to name animations, assign actions/directions, configure 1–60 FPS and Loop/Once/Ping-pong, and save settings. Collections support single, four, eight, or custom directions.

The timeline reuses frame references: append any collection frame repeatedly, remove entries, or reorder using drag handles (Space, arrow keys, Space with a keyboard). Play/Pause/Stop and Previous/Next control the preview; the shared zoom, pan and background tools affect only the view. Playback pauses when leaving Animation mode or hiding the tab. Animation settings and sequences persist locally; playhead and viewport are session state.

Deleting a collection deletes its animations but keeps source frames. Deleting source frames or removing collection membership removes their sequence entries; frame undo does not restore those entries. Changing the direction set assigns unavailable directions to the first remaining direction. Empty sequences are saved as editable drafts. Each sequence entry can override FPS with a duration of 1–60000 ms. Presets configure Idle/Walk/Run starting settings.

## Export and Project Backup

Choose **Export Center** in a Workspace (Ctrl/Cmd+Shift+E outside text fields), or open `#/projects/:projectId/export`. Select all project frames, the Workspace selection, or a saved animation. Configure the grid/strip layout, cell dimensions, padding, spacing, scale, filename and background. Zero rows, columns or cell dimensions mean automatic sizing. Frames are centered in cells; cells must fit the rendered frame.

Choose **Generate export**, review the result, then **Download result**. Individual PNG exports the first selected frame; ZIP exports every sequence entry as a numbered PNG plus `metadata.json`. Sheet PNG and JSON use matching layout coordinates. GIF uses the saved animation FPS and Loop/Once/Ping-pong mode, with 256 colors, binary alpha and centisecond timing. PNG outputs preserve alpha when Transparent is selected. Preview images are limited to 1024 px on the longest side; this does not reduce exported dimensions. Use **Save as defaults** to persist export preferences for new sessions.

Use **Backup project** in Export Center to download a versioned `.mindsprite` archive. On **Projects**, choose **Restore project**, inspect the validated summary, then **Restore as new project**. Restore remaps IDs and retains existing projects. Backups include saved original sources, frames/edits, collections, animations and panel layout; recovery drafts, unsaved form changes and undo history are excluded.

Current operation safety limits are separate from the 888 MB persistent storage budget: image outputs are limited to 8192 px per side, export work to 128 million pixels, encoded exports to 128 MB, and archives to 256 MB compressed/expanded with an 8 MB manifest. These bounds are validation safeguards, not measured performance guarantees. See [Architecture](docs/architecture/README.md) for the export and archive contracts.

## Privacy First

Mindsprite is designed to process images, store project data, and generate exports entirely on your device. Original source assets remain unchanged. The application requires no backend, cloud storage, or user registration and does not upload user assets or project data to external services.

## Tech Stack

- **Frontend:** TypeScript, React, Vite, and React Router
- **UI:** Tailwind CSS v4, shadcn/ui, Radix UI, and Lucide React
- **State and persistence:** Zustand and IndexedDB with Dexie.js
- **Canvas and processing:** Konva.js, React Konva, native Canvas API, and Web Workers; OffscreenCanvas with fallbacks
- **Import and export:** Native Canvas API, gifuct-js, gifenc, and fflate
- **Testing and tooling:** Vitest, Playwright, ESLint, Prettier, and pnpm
- **Hosting and CI/CD:** GitHub Pages and GitHub Actions

The React application, routing, UI foundation, Zustand theme state, and development/test tools are installed. IndexedDB/Dexie, Konva/React Konva preview, and native source PNG export are installed. Image editing kernels, pixel/export/archive workers, gifenc 1.0.3 and fflate 0.8.4 are installed. gifuct-js 2.1.2 decodes GIF frames in a worker. Native Service Worker/Cache Storage provides offline caching without a PWA dependency. Inter and JetBrains Mono fonts are bundled locally. Hosting serves the static application; asset processing and project storage remain in the user's browser.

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

- [Getting started](docs/GETTING_STARTED.md) — Workflow, shortcuts, offline access and beta limits
- [Requirements](docs/requirement/REQUIREMENTS.md) — Product scope, technical decisions, architecture, UX, and MVP acceptance criteria
- [Implementation Plan](docs/requirement/PLAN.md) — Remaining release work and post-1.0 planning
- [Design System Colors](docs/design-system/colors.md) — Monochrome Lime palette and theme guidelines
- [Architecture](docs/architecture/README.md) — Current module boundaries and persistence/export contracts
- [Release validation](docs/RELEASE_VALIDATION.md) — Measured workloads, tested environments and limits
- [Release handoff](docs/RELEASE.md) — Local gates and owner publication steps
- [Development Guidelines](docs/DEVELOPMENT.md) — Local setup, commands, verification, and deployment handoff
- [Agent Instructions](AGENTS.md) — Repository conventions and implementation guidance

---

© 2026 Namchok Singhachai. Mindsprite is released under the [MIT License](LICENSE).
