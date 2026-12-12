# Mindsprite Architecture

## Current implementation (M01–M07)

Mindsprite is a static React application built with Vite and TypeScript. It has no backend. The foundation provides an application shell, route navigation, shared UI primitives, design tokens, and theme preferences. The M02 storage foundation adds repositories, quotas, usage UI, and metadata autosave/recovery services. Project Management provides a dashboard and project detail routes. Asset Management adds validated static image import, thumbnail/preview UI, and source asset operations. The M02 Workspace adds a Konva preview canvas, Explorer/Inspector panels, viewport controls, project-scoped panel layout persistence, and original-size PNG export.

```text
src/
  app/
    layouts/       Application shell and navigation
    providers/     Theme synchronization and Zustand preference store
    router/        Route composition and missing-page fallback
  pages/
    home/          Landing and current workflow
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
  features/workspace/ Konva canvas, session store, panels, layout writes,
                   editor modes, frame strip, history and pixel-job context
  features/slicer/, image-editor/, frame-editor/ Editor mode slots (placeholders)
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

`StorageDatabase` registers schema v4 in the `mindsprite` database, retaining the original v1 and v2 declarations:

| Table         | Key / indexes                                           | Purpose                                                          |
| ------------- | ------------------------------------------------------- | ---------------------------------------------------------------- |
| `projects`    | `id`, `updatedAt`                                       | Project name, timestamps, and revision                           |
| `assets`      | `id`, `projectId`                                       | Immutable source Blob and image metadata                         |
| `drafts`      | `projectId`                                             | One durable draft with revision and session ownership            |
| `workspaces`  | `projectId`                                             | Per-project panel widths/collapse state                          |
| `collections` | `id`, `projectId`                                       | Named frame membership and direction names                       |
| `animations`  | `id`, `projectId`, `collectionId`                       | Ordered frame references, action, direction, FPS, mode, revision |
| `frames`      | `id`, `projectId`, `sourceAssetId`, `[projectId+order]` | Frame references: source rect, edits, placement                  |
| `usage`       | `id`                                                    | Transactional total of accounted payload bytes                   |

v2 adds an initially empty `workspaces` store. Existing v1 projects, assets, drafts, and usage totals remain unchanged; no artificial data transformation is needed. v3 likewise adds an empty `frames` store. v4 adds empty `collections` and `animations` stores without transforming previous records or usage totals. Future schema changes must append versions rather than editing earlier declarations in place. Regression tests open seeded v1 and v2 databases through the current schema and check preserved records and accounting.

### Frames (M03)

A frame (`core/models/frame.ts`) references a rectangle of one immutable source asset plus an ordered edit list and optional canvas placement. It never copies pixels; renderers re-derive pixels from the source Blob. `FrameRepository` creates, updates, deletes, and reorders frames in batches. Each batch is one budgeted transaction charged as UTF-8 serialized frame metadata, and it updates project recency. Rectangles must be integer, non-empty, and inside a source asset of the same project. Edit lists are not validated by the repository yet. `order` is dense 0..n-1 per project. Delete and reorder rewrite it in the same transaction; reorder must name every frame once, so a stale list is rejected.

Deleting a source asset deletes its frames and closes the order gaps; the delete dialog shows how many frames will go. Project delete and clear-all remove frames. Project duplicate copies frames under new IDs with `projectId` and `sourceAssetId` remapped to the copied assets, counted in the same budget. A limit or quota failure rolls back the whole operation. The budgeted transaction (`storage-ledger.ts`) is shared by both repositories.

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

Duplicate copies the latest committed metadata and original source Blobs under new project/asset IDs in one budgeted transaction. Blob handles are reused without decoding pixel buffers, but each logical copy is fully counted toward the application limit. No recovery draft is copied. Panel layout and frames are copied under the new project ID and included in accounting; frames are remapped to the copied assets. Quota or write failure rolls back the entire copy; deleting it does not affect the original. Collections and animations are copied with remapped collection/frame references, including repeated sequence entries.

Forms and menus use existing Radix primitives, with labelled fields, trapped dialog focus, error feedback, cancel focus restoration, and initial focus on Cancel for destructive confirmation. No project schema or dependencies were added for this feature.

## Asset management

`core/image/image-validation.ts` reads PNG IHDR/chunk boundaries, JPEG frame headers, and WebP VP8/VP8L/VP8X headers. It checks MIME/signature agreement, declared dimensions, and static-format constraints before pixel decoding. The browser decoder then verifies that the payload is renderable and the actual dimensions agree (including JPEG EXIF rotation). This is bounded header inspection, not a custom image decoder or a promise that every malformed file is rejected identically by every browser.

The initial guards are 50,000,000 bytes per non-empty file, 8192 px per side, and 67,108,864 pixels. A missing MIME label is inferred from validated bytes; the MIME label may be normalized without changing the source byte sequence. Filename/display-name length follows the existing 200-character repository limit. APNG/animated WebP are explicitly refused and GIF is unsupported.

`asset-images.ts` serializes native decode work for imports and thumbnails, closes ImageBitmaps in `finally`, and provides an HTMLImageElement/object-URL fallback. Thumbnail canvases are at most 128 px on the longest side and are cleared after PNG encoding. The library observes lightweight metadata, then reads source Blobs only for near-viewport thumbnails or an explicit preview. Offscreen/unmounted thumbnail jobs are cancelled and their URLs revoked; thumbnails are regenerated rather than stored persistently. Pixel editing/worker engines remain M03 work.

Each import is a separate budgeted transaction. Failed files are reported without discarding successful ones. Stop/unmount aborts subsequent work, but cannot undo a transaction already started. No file is uploaded. Rename changes display metadata only; duplicate creates a new source ID with the original Blob; delete requires confirmation and affects only that project/asset. Mutations update project `updatedAt` and ledger accounting atomically while leaving the independent name-draft revision unchanged. Asset rename/delete check the expected name to reject stale dialogs. Asset delete also deletes frames that reference the asset; asset duplicate does not copy frames.

Asset Management itself introduced no schema or dependency changes; the subsequent Workspace step adds schema v2 and Konva dependencies. M06 adds clipboard and GIF import (below). Animated WebP/APNG import, folders/tags, duplicate-image detection, persistent thumbnail caching, large-image performance benchmarks and Firefox/Safari verification remain planned or unverified.

## Workspace

Workspace uses a separate shell so the general application sidebar does not reduce the canvas area. A source-image Explorer, contextual viewport toolbar, Inspector, and storage/layout status surround the Konva stage. Asset management is retained at the `/assets` subroute. Missing projects, absent selection, image loading/decoding failures, canvas startup failures, and layout-save errors have shared recovery messages/actions.

A Zustand vanilla store is created per mounted project and contains only selected source ID, tool, checkerboard flag, and numeric viewport state. No pixel buffers are kept in UI stores. Pure `core/workspace/viewport.ts` functions implement pointer-anchored zoom and centered fit in the 10–1600% range. Fit respects those bounds, so very large images can still need pan at minimum zoom. Viewport size follows ResizeObserver; existing zoom/pan is preserved on resize. V/H/F/+/- and temporary Space-pan apply only to the focused canvas and ignore composing/modified keyboard events.

Panel handles clamp desktop widths to 240–320 px and support pointer capture plus arrow/Home/End keys. Panels stack on small screens and remain collapsible. `useWorkspaceLayout` debounces writes, serializes pending writes, reports failures with retry, and makes a best-effort flush on route unmount. Layout is project-scoped, payload-accounted, copied with the project, and removed by project/all-data deletion. It does not modify project content, name-draft revision, or recency. Selected asset, tool, background and viewport remain session state; panel layout is the persistent setting.

Source image URLs and load handlers are released on selection changes/unmount. React Konva owns and destroys its stage/layers. The checkerboard is CSS view decoration, never image data. `exportSourcePng` decodes the original Blob into a separate native Canvas at source size and returns PNG, independent of Konva, viewport scale/translation, selection outlines, and display DPI. Temporary canvases/bitmaps are released and download URLs are revoked after browser handoff. Source assets are never overwritten.

## Editor modes and frames (M03)

`features/workspace/editor-modes.ts` is the mode registry: `source`, `slicer`, `image-editor`, `frame-editor` and `animation`, each with a label, icon, single-key shortcut (1–5) and three lazily loaded slots (`Toolbar`, `Inspector`, `CanvasOverlay`). Each mode lives in its own folder and exports those three components; `CanvasOverlay` renders inside the Konva Stage above the source image. The top bar switches modes. The mode, source selection and frame selection live in the per-project session store, so switching modes keeps them. The mode is not persisted across reloads.

`WorkspaceProvider` owns, per mounted project, the session store, a live query of the project's frames in order, one frame history, and one pixel-jobs instance that is disposed on unmount. Features read them through hooks in `workspace-context.ts`: `useFrames`, `useFrameCommands`, `useFrameHistory`, `usePixelJobs`, `useWorkspaceSession`. Frame selection is a set plus an active frame and a range anchor; `core/workspace/frame-selection.ts` implements click, Cmd/Ctrl toggle and Shift range as pure functions, and selection is pruned to existing frames on read.

Frame edits go through `useFrameCommands()` (create, update, remove, reorder, group). Each command reads the stored frames, builds before/after diffs and executes them on the history. `FrameRepository.applyFrameChanges` applies a diff in one budgeted transaction: every `before` must equal the stored record (or be absent for a create), otherwise the whole batch rejects with `FrameConflictError`; the result must keep `order` dense. Undo/Redo are top-bar buttons and Cmd/Ctrl+Z, Shift+Cmd/Ctrl+Z; shortcuts are ignored in text fields, dialogs, menus and during IME composition. History is session-only.

The bottom frame strip lists frames with thumbnails rendered through `renderFrame` and supports click/Shift/Cmd selection. Its actions and item layout are slots in `features/frame-editor/frame-strip-slots.tsx`. `FrameImage` draws a frame in Konva by borrowing the cached bitmap on every draw and requesting a render on a miss, so it never keeps an evicted bitmap.

Mode features live in `features/slicer/`, `features/image-editor/` and `features/frame-editor/` and keep their drafts (slice regions, pending edit, pending alignment) in per-workspace stores outside IndexedDB until Apply. Each Apply is one history entry. Image Editor checks edits with `core/image/frame-edit.ts` (`validateFrameEdit`) before commit. Frame-focused modes cover the source image with the canvas background, draw the active frame, select its source so the Stage renders, and set the session `fitTarget` so Fit and F fit the frame instead of the source image.

## Pixel workers (M03)

`infrastructure/workers/` runs heavy pixel work off the main thread with a hand-written message protocol and no added dependency. Each mounted Workspace owns one instance (see Editor modes and frames).

- `protocol.ts` defines `JobTable`, which maps each job kind (`auto-slice`, `remove-background`, `render-frame`) to its input and output. Requests, responses, and results derive from it. `jobs.ts` holds one worker-side handler per kind that calls the `core/` kernels. A new kind is one table entry plus one handler.
- `createJobManager` runs jobs one at a time on a single reusable module worker. Serializing bounds peak memory to one decoded source plus its output (a 4096² sheet is 64 MiB per copy), keeps results in submission order, and limits a terminate to the job holding the worker. Each job moves `queued → running → done | failed | cancelled`. Results always resolve: `done` with output, `failed` with a code (`decode-failed`, `job-failed`, `worker-crashed`), or `cancelled`. Progress is forwarded in worker order only while the job is running.
- Cancel (or an `AbortSignal`) settles the caller's job immediately and stops its progress. The worker receives a cancel flag, but kernels are synchronous, so it only sees the flag between awaits. If the worker is still busy after 250 ms, it is terminated and respawned for the next job. A shared-memory abort flag would need cross-origin isolation, which GitHub Pages cannot provide.
- The worker decodes Blobs with `createImageBitmap` and `OffscreenCanvas`, reading only a frame's source rect for `render-frame`. It closes bitmaps and zeroes canvases. Without `OffscreenCanvas`, the main thread decodes through the shared asset decode queue and transfers the buffer. Pixel buffers are transferred in both directions, so a sender loses its copy.
- `createPixelJobs` creates the Vite module worker (`new URL('./pixel.worker.ts', import.meta.url)`), which resolves under the relative `./` base. `renderFrame` caches rendered `ImageBitmap`s in a 64 MiB LRU keyed by source asset, rect, edits, and placement. Evicted bitmaps are closed, so callers draw a returned bitmap immediately and request it again for the next draw. `dispose()` cancels jobs, terminates the worker, and closes cached bitmaps.

Unit tests drive the manager through a fake worker (progress order, queued and running cancel, the terminate fallback, failures, crashes, main-thread decode transfer) and test LRU eviction and disposal. A scratch Chromium harness built with the same Vite settings measured auto-slice on 4096² sheets: no long tasks during worker jobs, and cancel stops progress.

## Animation system (M04)

`core/models/animation.ts` defines project-scoped sprite collections and animation sequences. Collections own unique frame references and an ordered direction set; animations contain an ordered sequence that can repeat references, a name, action, direction, FPS (1–60) and Loop/Once/Ping-pong mode. Empty sequences are valid editable drafts. No pixels are copied. `AnimationRepository` validates project ownership, collection membership, directions and playback settings, and rejects stale revisions. Writes share the transactional storage ledger, quota checks and project-recency update. Project duplication remaps all collection/frame IDs; collection/project/clear-all deletion cascades with exact accounting.

Frame deletion (including source-asset deletion) and collection membership removal prune sequence entries atomically. Frame history undo restores the frame only, not removed animation entries. Changing a collection's directions remaps unavailable assignments to its first direction. These changes increment affected revisions so stale animation forms cannot overwrite them.

`core/animation/playback.ts` samples elapsed milliseconds independently of React. Late callbacks skip missed positions, Once holds its final frame after its duration, and Ping-pong reverses without repeating endpoints. Duration means one cycle (or the full Once sequence). The Animation provider drives the sampler with requestAnimationFrame, preserves elapsed time through Pause, and resets on saved configuration changes. Leaving the mode or hiding the tab pauses playback. Only displayed-frame changes publish clock state; no image buffers live in Zustand.

The Workspace Animation mode shares zoom/pan/background controls and replaces the frame strip with a sequence timeline. Separate drag handles support pointer and keyboard sorting even when the same frame occurs multiple times. The preview uses edited frame bitmaps from the existing worker/cache, holds the last drawing while uncached work finishes, limits its pending renders, and ignores stale draws. Shared in-flight renders deduplicate repeated references; cancellation is per subscriber. Disposed/aborted bitmap-creation results are closed before caching. All scene transforms remain separate from persisted animation data.

## Export system (M05)

The project-scoped `#/projects/:projectId/export` route loads a consistent read-only IndexedDB snapshot. The Workspace link carries selected frame IDs; users can choose all frames or one saved animation, including repeated sequence entries. Export settings initialize from validated browser preferences and can be saved as defaults. Operations capture their snapshot/settings; later edits do not mutate generated files. The last completed result stays available with a notice when settings or source data change. Source-size **Export PNG** remains a separate Workspace action.

`core/export/` defines the `ExportAdapter` contract, settings, deterministic grid/strip layout, naming, GIF sequence/timing and JSON metadata. Rows/columns/cell size zero means auto; explicit rows/columns must contain the selection, and cells must fit every edited/placed frame. Frames are centered in their cells. Scale rounds destination edges; metadata uses those exact output rectangles. `infrastructure/export/` renders through the existing pixel worker/cache and native Canvas, without viewport transforms or display DPI. Short-lived canvases and workers are released in failure/cancellation paths. Previews cap their longest side at 1024 px independently of output resolution.

| Format         | Output contract                                                                                                                                                                                      |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Individual PNG | First selected frame at its edited/placed dimensions and requested scale                                                                                                                             |
| Sheet PNG      | Uniform grid, horizontal strip or vertical strip with outer padding and spacing                                                                                                                      |
| GIF            | Saved animation sequence/FPS; Once or repeating Loop/Ping-pong; common maximum frame canvas                                                                                                          |
| ZIP            | Every selected occurrence as a uniquely numbered PNG plus `metadata.json`                                                                                                                            |
| JSON           | Version 1 `mindsprite-export` metadata with sheet filename/dimensions, ordered frame rectangles/sizes, source references/edits/placement, and the selected animation when all references are present |

Filenames are sanitized basenames with configurable numbering. Transparent PNG preserves RGBA; solid backgrounds are composited before encoding. GIF uses gifenc 1.0.3 in a dedicated incremental worker, with up to 256 colors, alpha threshold 127, disposal to background and cumulative centisecond delay rounding. Ping-pong adds reversed interior positions without repeated endpoints. ZIP uses fflate 0.8.4 in a worker with stored entries because PNG is already compressed. Abort terminates CPU-bound encoders; progress reports sequential render/encode work. These adapters do not write project data.

Export validation caps output at 8192 px per side / 67,108,864 pixels, 4096 sequence entries, 128 million cumulative pixel work and 128 MB encoded output. These are conservative operation safeguards, separate from storage accounting and not measured browser guarantees. Pixel dimensions, metadata rectangles and cancellation have targeted regression coverage; maximum-workload performance remains unverified.

## Project archives (M05)

A `.mindsprite` file is a ZIP containing UTF-8 `manifest.json` and original source bytes at `assets/source-<index>.bin`. The manifest has `format: "mindsprite"`, `version: 1`, `schemaVersion: 4`, plus `project`, `assets`, `frames`, `collections`, `animations` and nullable `workspace`. Asset entries include their ZIP path, MIME type, byte size and dimensions. Blob data is separate; frame and animation references remain IDs. No database migration is introduced by this archive format. Unknown archive/schema versions are rejected.

Backup and archive reading run in a module worker. Backup validates the same manifest contract as restore. ZIP parsing checks both central/local headers, exact paths, unique names, non-overlapping ranges, compression flags, declared and actual expanded sizes and CRC32. Raw DEFLATE is fed in bounded chunks and stops if output exceeds the declared size. Stored/DEFLATE entries are accepted; encrypted, data-descriptor, ZIP64 and multi-disk archives are rejected. The manifest parser creates fresh typed objects and checks image signatures/dimensions, edit/placement bounds, dense frame order, ownership, unique IDs, collection membership, playback settings and all references.

Archive limits: 256 MB compressed and expanded, 8 MB manifest, 4096 ZIP files (including manifest), 10,000 records per entity category and 128 edit operations per frame. Each source must also meet the existing 50 MB/image-dimension validation. A project beyond these safety bounds cannot be backed up/restored by this MVP codec. These limits do not redefine the 888 MB persistence budget.

Restore is an explicit new-project operation: show the validated summary, then assign fresh project/asset/frame/collection/animation IDs and remap every reference. The name gets a `(restored)` suffix; existing projects are never overwritten. All rows, optional panel layout and exact UTF-8 metadata/Blob usage are written by one `budgetedWriter` transaction. Validation, quota, write or cancellation failure rolls back the whole import. The abort listener remains attached to the active transaction until its commit settles. Recovery drafts, session history, theme and uncommitted form changes are excluded from backups.

## Public beta extensions (M06)

No database migration is needed. Frames add optional normalized `pivot: {x,y}` (default bottom center) and rectangle erase/restore edits. An unerased baseline follows geometry and color operations so restore removes eraser effects without reviving a removed background. Animation `frameDurationsMs` is optional and aligned with sequence entries, not frame IDs; values are whole milliseconds from 1 to 60000. Reorder, duplicate and reference pruning keep timing aligned. Legacy records use FPS timing. Repositories, history and archive validation preserve the new data; version-1 archives accept both old and new records.

Guide slicing creates reading-order rectangles from sorted unique pixel cuts. Grid/Guides/Auto batches prepare sequentially with progress/cancellation, then create frames in one history transaction. Total regions are capped at 4096 before commit. Solid-background auto detection uses opaque-corner consensus and tolerance for segmentation, without changing source pixels. Trim uses measured alpha bounds and leaves wholly transparent frames unchanged. Multiselect, padding and previous-frame ghost rendering are reused by the beta tools.

GIF import uses approved gifuct-js 2.1.2 in a dedicated worker. Block preflight bounds dimensions, frame count (512) and cumulative full-canvas work (32 million pixels) before decompression. The compositor handles transparency and disposal 2/3. It packs full rendered frames into PNG sheets using the shared pure PNG encoder. Original GIF, derived sources, frames, collection and timed animation commit atomically through the existing ledger; cancellation/quota failures roll back. Derived PNGs are capped at 50 MB each / 128 MB combined. Archive validation accepts bounded original GIF sources as well as static images. Clipboard APIs run only on user action and have paste/file-input fallbacks.

The lazy Playground route renders with the existing bounded pixel jobs and deterministic sampler. Focused WASD input chooses the last pressed held direction; Shift doubles configured movement speed and selects Run instead of Walk. Key release selects Idle. Movement deltas cap at 100 ms; blur/visibility changes clear held input. Normalized pivots anchor drawing. Mappings, background and movement controls are session state; no image buffers enter global stores. Unassigned actions display the anchor with a clear message.

Export adds native Canvas WebP (unsupported encoders are rejected), worker APNG using existing fflate zlib compression, and animated WebP RIFF multiplexing of native encoded frame chunks. APNG/WebP preserve alpha and per-entry timing; Once uses one play, Loop/Ping-pong repeat. Power-of-two adds empty canvas space without resampling; the configured maximum rejects oversized textures. Project-frame action/direction groups occupy separate grid rows; shared frames belong to the first action/direction alphabetically and metadata records groups. Saved animation sequences retain their explicit order.

`features/preferences/` stores validated UI preferences in localStorage, separate from project data and backups. Mode/history/export bindings are unique and reject reserved browser/context controls; existing text/IME/dialog guards apply. Blocked storage leaves session preferences usable and reports that they were not saved. Project context menus reuse the existing confirmed dialogs. Storage-by-project sums persisted counters within a consistent read transaction; deletion uses the established cascade path. Procedural examples restore through the same validated atomic repository boundary as user backups.

`scripts/offline-plugin.ts` generates a versioned Service Worker precache from all built chunks/workers/fonts and public assets. It supports the repository subpath through relative registration/scope URLs. Cache versions include build content, public bytes and cache implementation. Installation must finish before offline readiness; failed installation removes only the new cache. Same-origin build-owned requests ignore server `Vary` when matching their exact static URLs (module imports can send an Origin header absent during precaching). Navigation tries network, then cached index. No user images, project records or external URLs enter this cache. Updates wait for explicit activation in Settings; cache cleanup keeps the active build, and project IndexedDB data is untouched. HTTPS/localhost and native Service Worker/Cache Storage support are required. Development mode skips registration.

## Stable release hardening (M07)

Prepared animation samplers validate and compile cumulative timing once, then binary-search per sample. Animation/Playground keep frame and animation maps outside the tick loop. Horizontal frame and timeline lists use fixed-width windows with overscan and retain dragged items; full IDs remain available to DnD, selection and explicit jump/move controls. Asset and collection control pagination bounds mounted content without pretending every selector or the project dashboard is virtualized.

Workspace source reads are capped by 16 entries / 64 MiB; failures remove only their own pending cache entry. Rendered bitmap ownership retains the existing 64 MiB LRU and newest-oversized-entry exception. Thumbnails clear backing canvases on unmount. Pixel workers retain warm reuse for 30 seconds of idleness, then terminate; epoch guards ignore callbacks from discarded worker instances. Bitmap-construction failures become typed recoverable results, with disposal/stale-generation checks preserved.

Recovery review uses an optional exact draft snapshot in `commitDraft`/`discardDraft`. The repository compares identity, owner, base revision, name and timestamp inside the existing budgeted transaction; stale review cannot consume a newer draft. UI cancellation does not write, and failures retain the draft. No schema migration or recovery of arbitrary unsaved form state is implied. Duplicate frame projection now includes its optional pivot.

Production Vite plugins add a meta CSP and installed runtime license artifacts before offline precache collection. Small fonts are emitted as files to preserve self-only font loading. Inline styles remain permitted for layout/canvas libraries; inline scripts, objects and external connections are blocked. HTTP-header-only restrictions remain a hosting boundary. The application header receives the package version during the package build script; a version value alone is not a published release.

## Verification boundaries

Vitest covers theme persistence, invalid preferences, and storage failures. Playwright covers navigation, refresh recovery, and theme persistence/system synchronization against a production preview using Chromium. Fifteen targeted tests with fake-indexeddb cover storage/recovery and project/asset mutation integrity, plus two focused header-validation tests and two viewport math tests, and an isolated Chromium run checked the real IndexedDB/Blob and clear-data UI flows. The targeted Workspace Playwright regression verifies exported PNG dimensions, transparent pixels and colors at DPI 2 after pan/zoom, plus restored panel layout. M06 targeted checks cover advanced editing, timing, GIF disposal/import, animated codecs, movement, preferences and offline example-to-export flows. These checks do not certify real disk-exhaustion behavior, accessibility compliance, or Firefox/Safari support. M07 measures reference CPU/native-resource workloads and semantic contrast; see [Validation record](../RELEASE_VALIDATION.md) for environment and remaining limits.
