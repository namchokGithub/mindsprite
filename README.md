# Mindsprite

**Slice. Animate. Export.**

Mindsprite is a lightweight, privacy-first, browser-based sprite management toolkit designed for game developers, pixel artists, and digital creators.

The planned workflow is to import sprite sheets, slice individual frames, refine and align them, organize animations, preview playback, and export game-ready assets directly from your browser.

## Project Status

Mindsprite is in the planning and design stage. This repository currently contains requirements, an implementation plan, design guidelines, and brand assets. Application code, dependencies, automated tests, and deployment workflows have not been set up yet.

The MVP target is **v0.4.0**, covering the complete Import → Slice → Refine → Organize → Animate → Export workflow. The features below are planned, not currently available.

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

## Privacy First

Mindsprite is designed to process images, store project data, and generate exports entirely on your device. Original source assets remain unchanged. The planned application requires no backend, cloud storage, or user registration and does not upload user assets or project data to external services.

## Planned Tech Stack

- **Frontend:** TypeScript, React, Vite, and React Router
- **UI:** Tailwind CSS v4, shadcn/ui, Radix UI, and Lucide React
- **State and persistence:** Zustand and IndexedDB with Dexie.js
- **Canvas and processing:** Konva.js, React Konva, native Canvas API, and Web Workers; OffscreenCanvas with fallbacks
- **Export:** Native Canvas API, gifenc, and fflate
- **Testing and tooling:** Vitest, Playwright, ESLint, Prettier, and pnpm
- **Hosting and CI/CD:** GitHub Pages and GitHub Actions

These tools are specified in the plan and are not installed or configured yet. Hosting will serve the static application; asset processing and project storage will remain in the user's browser.

## Development

There are no configured install, development, build, or test commands yet. Setup instructions will be added when the application foundation and package scripts exist.

## Documentation

- [Requirements](docs/requirement/REQUIREMENTS.md) — Product scope, technical decisions, architecture, UX, and MVP acceptance criteria
- [Implementation Plan](docs/requirement/PLAN.md) — Roadmap, milestones, exit criteria, and testing strategy
- [Design System Colors](docs/design-system/colors.md) — Monochrome Lime palette and theme guidelines
- [Agent Instructions](AGENTS.md) — Repository conventions and implementation guidance

---

© 2026 Namchok Singhachai. Mindsprite is released under the [MIT License](LICENSE).
