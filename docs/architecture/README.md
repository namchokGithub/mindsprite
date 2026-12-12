# Mindsprite Architecture

## Current implementation (M01 and M02 storage/projects/assets)

Mindsprite is a static React application built with Vite and TypeScript. It has no backend. The foundation provides an application shell, route navigation, shared UI primitives, design tokens, and theme preferences. The M02 storage foundation adds repositories, quotas, usage UI, and metadata autosave/recovery services. Project Management provides a dashboard and project detail routes. Asset Management adds validated static image import, thumbnail/preview UI, and source asset operations. The M02 Workspace adds a Konva preview canvas, Explorer/Inspector panels, viewport controls, project-scoped panel layout persistence, and original-size PNG export.

```text
src/
  app/
    layouts/       Application shell and navigation
    providers/     Theme synchronization and Zustand preference store
    router/        Route composition and missing-page fallback
  pages/
    home/          Overview and planned workflow
    projects/      Dashboard and asset management/details
    workspace/     Shared source-image preview workspace
    settings/      Working appearance preferences
  core/models/     Project, source asset, and recovery draft types
  core/image/      Static image header validation and resource limits
  core/workspace/  Viewport math and panel layout contracts
  infrastructure/  Dexie schema, repositories, and browser storage APIs
  features/storage/ Autosave service, live usage, and Storage settings
  features/projects/ Reactive metadata queries, action menus, and dialogs
  features/assets/ File import, source library, preview, and action dialogs
  features/workspace/ Konva canvas, session store, panels, and layout writes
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

## Module boundaries

- `features/`: Feature UI and orchestration for projects, assets, editing, animation, and export.
- `core/`: Domain models and processing engines independent of React, Zustand, and Konva UI components.
- `infrastructure/`: IndexedDB/Dexie, repositories, worker runtimes, and browser integrations.

Storage is the first implemented feature in these layers. Add further modules only when an approved feature needs them. UI coordinates operations through features; infrastructure adapts persistence and workers around independent core contracts. Core engines must not import presentation code.

IndexedDB is the source of truth for persisted project metadata, source assets, drafts, and storage accounting, with transactions, quota validation, recovery, and a combined 888 MB application limit subject to browser quota. Keep source assets immutable and reference frames instead of duplicating pixel data. Heavy processing belongs in cancellable workers with bounded resources and cleanup. No user asset or project data may be uploaded.

## Storage and persistence (M02)

`StorageDatabase` registers schema v2 in the `mindsprite` database, retaining the original v1 declaration:

| Table        | Key / indexes     | Purpose                                               |
| ------------ | ----------------- | ----------------------------------------------------- |
| `projects`   | `id`, `updatedAt` | Project name, timestamps, and revision                |
| `assets`     | `id`, `projectId` | Immutable source Blob and image metadata              |
| `drafts`     | `projectId`       | One durable draft with revision and session ownership |
| `workspaces` | `projectId`       | Per-project panel widths/collapse state               |
| `usage`      | `id`              | Transactional total of accounted payload bytes        |

v2 adds an initially empty `workspaces` store. Existing v1 projects, assets, drafts, and usage totals remain unchanged; no artificial data transformation is needed. Future schema changes must append versions rather than editing v1/v2 in place. A regression test opens a seeded v1 database through v2 and checks preserved records and accounting.

All repository writes include the usage ledger in a read/write transaction. Concurrent writers serialize around this ledger. If an operation would exceed 888,000,000 bytes, all its changes roll back. Accounting includes UTF-8 serialized record metadata and source `Blob.size`, including drafts and workspace layouts; the ledger and IndexedDB implementation overhead are excluded. This is an application payload budget, not a measurement of filesystem usage or memory.

Browser quota estimates are obtained before opening the transaction. Known concurrent application growth since the estimate is included conservatively. Estimates may be unavailable or approximate; an actual IndexedDB quota error is authoritative and rolls back the transaction. Status UI distinguishes unavailable storage from unavailable quota information. The optional persistence request runs only after a user action and cannot guarantee against manual clearing or all data loss.

The `/settings/storage` page and footer observe database usage through Dexie `liveQuery`, including cross-context invalidations. Clearing all project data requires confirmation and atomically removes projects, their source assets, and recovery drafts; theme preferences remain outside this database. The repository also supports clearing one project without touching other projects.

### Autosave and recovery contract

`AutosaveSession` currently saves **project name metadata**, not future frame/animation/editor content. The repository stores the original source Blob independently; import validation and asset editing are later milestones.

- Create a session with the saved project record and call `update(name)` for edits. The returned promise resolves after the draft is durably staged in IndexedDB.
- A 500 ms debounce commits the latest staged draft and increments the saved revision. Updates and flushes are serialized. States are `pending`, `saving`, `saved`, and `error`.
- Call and await `flush()` before leaving a completed session, then `dispose()` to remove its timer. Asynchronous writes cannot be guaranteed to finish during page unload; only successfully staged drafts can be recovered.
- Inspect `getDraft(projectId)` when opening a future editor. On explicit recovery, `AutosaveSession.recover()` transfers draft ownership to a new session; the interrupted writer can no longer commit it. Call `flush()` to commit recovered data, or use `discardDraft()` with its current owner ID to discard it.
- Failed commits retain the previous saved project and the durable draft for retry/recovery. Revision/session conflicts reject writes instead of overwriting newer work. A stale draft is retained for manual recovery.

Project Management uses the repository for explicit create/rename/duplicate/delete operations. Asset import persists original Blobs through its own atomic repository operations; editor screens will connect autosave/recovery services later. There is no hidden demo project or automatic recovery/clear operation on startup.

## Project management

The dashboard reads project metadata through a Dexie live query and does not load source Blobs. It supports case-insensitive name search, modification/creation/name sorting, and a Recent view of up to six matching projects ordered by modification time. Opening a project does not change `updatedAt`; Recent means recently modified, not recently opened.

`/projects/:projectId` is the Workspace route, while `/projects/:projectId/assets` provides project metadata and the Asset Library. It reads a consistent snapshot of the project, source asset count, and draft existence. Missing/deleted projects provide a route back to the dashboard. Project images use the existing default Mindsprite asset; there is no custom thumbnail storage or frame-count model yet. Project routes load lazily so their dialog/menu code is not part of the initial overview bundle.

Rename checks the expected saved revision and refuses to overwrite an unresolved recovery draft. Confirmed delete checks the expected revision and atomically removes the project's assets/draft with its usage accounting. Both operations reject a stale dialog rather than silently applying it to a changed project.

Duplicate copies the latest committed metadata and original source Blobs under new project/asset IDs in one budgeted transaction. Blob handles are reused without decoding pixel buffers, but each logical copy is fully counted toward the application limit. No recovery draft is copied. Panel layout is copied under the new project ID and included in accounting. Quota or write failure rolls back the entire copy; deleting it does not affect the original. Future frame/animation tables will need explicit reference remapping when introduced.

Forms and menus use existing Radix primitives, with labelled fields, trapped dialog focus, error feedback, cancel focus restoration, and initial focus on Cancel for destructive confirmation. No project schema or dependencies were added for this feature.

## Asset management

`core/image/image-validation.ts` reads PNG IHDR/chunk boundaries, JPEG frame headers, and WebP VP8/VP8L/VP8X headers. It checks MIME/signature agreement, declared dimensions, and static-format constraints before pixel decoding. The browser decoder then verifies that the payload is renderable and the actual dimensions agree (including JPEG EXIF rotation). This is bounded header inspection, not a custom image decoder or a promise that every malformed file is rejected identically by every browser.

The initial guards are 50,000,000 bytes per non-empty file, 8192 px per side, and 67,108,864 pixels. A missing MIME label is inferred from validated bytes; the MIME label may be normalized without changing the source byte sequence. Filename/display-name length follows the existing 200-character repository limit. APNG/animated WebP are explicitly refused and GIF is unsupported.

`asset-images.ts` serializes native decode work for imports and thumbnails, closes ImageBitmaps in `finally`, and provides an HTMLImageElement/object-URL fallback. Thumbnail canvases are at most 128 px on the longest side and are cleared after PNG encoding. The library observes lightweight metadata, then reads source Blobs only for near-viewport thumbnails or an explicit preview. Offscreen/unmounted thumbnail jobs are cancelled and their URLs revoked; thumbnails are regenerated rather than stored persistently. Pixel editing/worker engines remain M03 work.

Each import is a separate budgeted transaction. Failed files are reported without discarding successful ones. Stop/unmount aborts subsequent work, but cannot undo a transaction already started. No file is uploaded. Rename changes display metadata only; duplicate creates a new source ID with the original Blob; delete requires confirmation and affects only that project/asset. Mutations update project `updatedAt` and ledger accounting atomically while leaving the independent name-draft revision unchanged. Asset rename/delete check the expected name to reject stale dialogs. Future frame references will require explicit deletion/duplication handling once introduced.

Asset Management itself introduced no schema or dependency changes; the subsequent Workspace step adds schema v2 and Konva dependencies. Clipboard import, animated formats, folders/tags, duplicate-image detection, bulk selection/actions, persistent thumbnail caching, large-image performance benchmarks, and Firefox/Safari verification are not completed by this step.

## Workspace

Workspace uses a separate shell so the general application sidebar does not reduce the canvas area. A source-image Explorer, contextual viewport toolbar, Inspector, and storage/layout status surround the Konva stage. Asset management is retained at the `/assets` subroute. Missing projects, absent selection, image loading/decoding failures, canvas startup failures, and layout-save errors have shared recovery messages/actions.

A Zustand vanilla store is created per mounted project and contains only selected source ID, tool, checkerboard flag, and numeric viewport state. No pixel buffers are kept in UI stores. Pure `core/workspace/viewport.ts` functions implement pointer-anchored zoom and centered fit in the 10–1600% range. Fit respects those bounds, so very large images can still need pan at minimum zoom. Viewport size follows ResizeObserver; existing zoom/pan is preserved on resize. V/H/F/+/- and temporary Space-pan apply only to the focused canvas and ignore composing/modified keyboard events.

Panel handles clamp desktop widths to 240–320 px and support pointer capture plus arrow/Home/End keys. Panels stack on small screens and remain collapsible. `useWorkspaceLayout` debounces writes, serializes pending writes, reports failures with retry, and makes a best-effort flush on route unmount. Layout is project-scoped, payload-accounted, copied with the project, and removed by project/all-data deletion. It does not modify project content, name-draft revision, or recency. Selected asset, tool, background and viewport remain session state; panel layout is the persistent setting.

Source image URLs and load handlers are released on selection changes/unmount. React Konva owns and destroys its stage/layers. The checkerboard is CSS view decoration, never image data. `exportSourcePng` decodes the original Blob into a separate native Canvas at source size and returns PNG, independent of Konva, viewport scale/translation, selection outlines, and display DPI. Temporary canvases/bitmaps are released and download URLs are revoked after browser handoff. Source assets are never overwritten.

## Verification boundaries

Vitest covers theme persistence, invalid preferences, and storage failures. Playwright covers navigation, refresh recovery, and theme persistence/system synchronization against a production preview using Chromium. Fifteen targeted tests with fake-indexeddb cover storage/recovery and project/asset mutation integrity, plus two focused header-validation tests and two viewport math tests, and an isolated Chromium run checked the real IndexedDB/Blob and clear-data UI flows. The targeted Workspace Playwright regression verifies exported PNG dimensions, transparent pixels and colors at DPI 2 after pan/zoom, plus restored panel layout. These checks do not certify future processing engines, real disk-exhaustion behavior, accessibility compliance, or Firefox/Safari support. No processing performance targets have been validated yet.
