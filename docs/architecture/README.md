# Mindsprite Architecture

## Current foundation (M01)

Mindsprite is a static React application built with Vite and TypeScript. It has no backend. The foundation provides an application shell, route navigation, shared UI primitives, design tokens, and theme preferences. Project management and editing are not implemented yet.

```text
src/
  app/
    layouts/       Application shell and navigation
    providers/     Theme synchronization and Zustand preference store
    router/        Route composition and missing-page fallback
  pages/
    home/          Overview and planned workflow
    projects/      Core workspace milestone placeholder
    settings/      Working appearance preferences
  shared/
    components/ui/ Locally owned shadcn/ui primitives
    lib/           Shared class-name utility
  styles/          Tailwind v4, semantic tokens, application styles
```

## Routing and hosting

React Router uses `HashRouter`. URLs such as `/mindsprite/#/settings` remain available after refresh on GitHub Pages without server rewrites. These hash URLs are the current hosting adaptation of the logical routes in REQUIREMENTS.md. Unknown routes provide a recovery link.

Vite uses a relative asset base (`./`) so the same build can be served under a repository subpath or a custom domain. Public images use `import.meta.env.BASE_URL`. Inter and JetBrains Mono are bundled through Fontsource rather than fetched from a font service.

CI validates the source and production build. The separate GitHub Pages workflow runs only through `workflow_dispatch`, validates the selected revision, builds an artifact, and deploys it. It does not push commits or create releases. Remote execution and Pages repository configuration still need owner verification.

## Theme state

Zustand stores the selected `dark`, `light`, or `system` preference. Only this small UI preference uses localStorage (`mindsprite:theme`); it does not contain project data. Dark is the default. Invalid saved values fall back to Dark, and blocked storage does not prevent an in-memory selection.

The theme provider synchronizes the root class and `color-scheme` before React paints and listens for system appearance changes. The listener is removed on cleanup. Semantic CSS variables map to Tailwind utilities; the source palette is [colors.md](../design-system/colors.md). Canvas tokens remain separate from application theme tokens.

## Planned boundaries (M02 and later)

- `features/`: Feature UI and orchestration for projects, assets, editing, animation, and export.
- `core/`: Domain models and processing engines independent of React, Zustand, and Konva UI components.
- `infrastructure/`: IndexedDB/Dexie, repositories, worker runtimes, and browser integrations.

Do not create these folders until an approved feature needs them. UI coordinates operations through features; infrastructure adapts persistence and workers around independent core contracts. Core engines must not import presentation code.

IndexedDB will be the source of truth for project data, with transactions, quota validation, recovery, and a combined 888 MB application limit subject to browser quota. Keep source assets immutable and reference frames instead of duplicating pixel data. Heavy processing belongs in cancellable workers with bounded resources and cleanup. No user asset or project data may be uploaded.

## Verification boundaries

Vitest covers theme persistence, invalid preferences, and storage failures. Playwright covers navigation, refresh recovery, and theme persistence/system synchronization against a production preview using Chromium. These checks do not certify future processing engines, accessibility compliance, or Firefox/Safari support. No processing performance targets have been validated yet.
