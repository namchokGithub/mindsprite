# Mindsprite — Implementation Planning

## 1. Development Strategy

- Incremental Development + Vertical Slice
- Feature-based Modular Architecture
- Local-first and Privacy-first
- Non-destructive Image Processing
- Independent Processing Engines
- Test-driven development for critical processing logic
- Implement essential features before advanced features
- Avoid premature optimization and unnecessary dependencies

## 2. Development Roadmap

| Version | Milestone          | Scope                                   |
| ------- | ------------------ | --------------------------------------- |
| v0.0.1  | Project Foundation | Architecture, Setup, Design System      |
| v0.1.0  | Core Workspace     | Projects, Storage, Assets, Canvas       |
| v0.2.0  | Sprite Processing  | Slicing, Image Editing, Frame Alignment |
| v0.3.0  | Animation System   | Timeline, Playback, Directions          |
| v0.4.0  | MVP Release        | Sprite Builder, Export, Backup          |
| v0.5.0  | Public Beta        | Playground, Advanced Tools, UX Polish   |
| v1.0.0  | Stable Release     | Performance, Security, Accessibility    |

## 3. Technical Spike

Validate critical technologies before full implementation.

- [ ] Konva.js Canvas Rendering
- [ ] Canvas API and ImageData Processing
- [ ] Web Workers and OffscreenCanvas Compatibility
- [ ] IndexedDB Blob Storage Performance
- [ ] Browser Storage Quota and Persistence
- [ ] Large Image Processing (4096 × 4096 and 8192 × 8192)
- [ ] GIF Encoding with gifenc
- [ ] ZIP Compression with fflate
- [ ] Animation Playback Performance
- [ ] Memory Usage and Resource Cleanup
- [ ] Chrome, Edge, Firefox and Safari Compatibility

## 4. Development Milestones

### M01 — Project Foundation (v0.0.1)

- [X] Initialize React + Vite + TypeScript
- [X] Configure pnpm, ESLint and Prettier
- [X] Setup Tailwind CSS v4
- [X] Setup shadcn/ui and Lucide React
- [X] Implement Monochrome Lime Design Tokens
- [X] Implement Dark / Light / System Themes
- [X] Setup React Router
- [X] Setup Zustand
- [X] Create Application Layout
- [X] Setup Vitest and Playwright
- [ ] Setup GitHub Actions — workflow prepared; remote run verification pending
- [ ] Setup GitHub Pages Deployment — manual workflow prepared; repository setup and deployment verification pending
- [X] Create Architecture Documentation
- [X] Create AGENTS.md
- [X] Create Development Guidelines

Local verification:

- Formatting, ESLint, TypeScript checks, and production build pass.
- Vitest: 5 theme preference/persistence/error-handling tests pass.
- Playwright (Chromium): 2 routing and theme behavior tests pass against the production preview.
- Production preview under `/mindsprite/`: no runtime or asset-loading errors; desktop, light theme, and mobile views inspected.
- Frozen-lockfile offline install succeeds; no peer dependency conflicts.
- GitHub workflows have not been run and no site has been deployed. M01 exit criteria remain pending remote CI/Pages verification; see [Development Guidelines](../DEVELOPMENT.md).

Exit Criteria:

- Application foundation is ready.
- Design System and shared components are available.
- Development, testing and deployment workflows are functional.

### M02 — Core Workspace (v0.1.0)

#### Storage & Persistence

- [X] Implement Dexie Database
- [X] Implement Database Schema and Migrations — v1 retained; v2 adds project-scoped workspace layouts
- [X] Implement Repository Layer
- [X] Implement 888 MB Storage Limit
- [X] Implement Browser Quota Validation
- [X] Implement Storage Usage Tracking
- [X] Implement Storage Usage Indicator (Status Bar)
- [X] Implement Clear Project Data
- [X] Implement Autosave — metadata service; editor integration follows in later work
- [X] Implement Project Recovery — durable draft service; recovery UI follows with the editor

Storage verification:

- 8 targeted data-integrity tests cover reopen/Blob preservation, concurrent storage limits, browser quota rejection, transactional rollback, cascading clear, revision/session conflicts, recovery after failed save, and debounced autosave.
- An isolated Chromium context verified real IndexedDB persistence and recovery, source Blob preservation, clear-data cancellation/confirmation, reactive usage display, and mobile layout.
- 888 MB means 888,000,000 bytes of project/draft metadata and source Blob payloads; browser database overhead is additional and browser quota remains authoritative.
- The original storage implementation used schema v1; Workspace now adds schema v2, with a tested upgrade preserving existing records and accounting. Project Management is covered below; Asset Management is covered below; Workspace is covered below.

#### Project Management

- [X] Implement Project Dashboard
- [X] Create Project
- [X] Project Thumbnail (default image: `public/images/mindsprite*.png`)
- [X] Rename Project
- [X] Duplicate Project
- [X] Delete Project
- [X] Recent Projects
- [X] Project Search and Sorting

Project Management verification:

- Dashboard supports create, rename, duplicate, confirmed delete, name search, and sorting by modification time, creation time, or name. Recent shows up to six matching projects ordered by last modification.
- Project cards use the existing Mindsprite default thumbnail. `/projects/:projectId` shows saved project metadata and source image count; image import is implemented below; frame counts and the editing workspace remain later work.
- Three additional repository tests cover stale/draft-protected rename/delete, independent source asset duplication, and quota-failure rollback. All 11 storage/repository tests pass.
- Isolated Chromium verification covered public CRUD flows, persistence after refresh, search/sorting/recent views, dialog focus and cancellation, missing-project handling, and desktop/mobile layouts under a repository subpath.
- No dependencies or schema changes were required. Duplicate copies saved data and source assets, leaving recovery drafts with the original. Projects with recovery drafts cannot be renamed until the future editor recovery flow resolves them.

#### Asset Management

- [X] Import PNG, JPEG and WebP
- [X] Drag and Drop Import
- [X] Multiple File Import
- [X] File Validation (Type and Size)
- [X] Image File Signature Validation
- [X] Image Dimension and Pixel Limit Validation
- [X] Asset Library
- [X] Thumbnail Generation
- [X] Asset Metadata
- [X] Rename, Duplicate and Delete Assets
- [X] Preserve Original Assets

Asset Management verification:

- Static PNG/JPEG/WebP import supports file selection, multiple files, and drag/drop. Each file is validated and saved independently; failures are listed while valid files remain imported. Stop import or navigation stops subsequent files; an already-started database transaction may finish.
- Validation checks non-empty files up to 50,000,000 bytes, MIME/signature consistency, header dimensions up to 8192 per side / 67,108,864 pixels, and successful browser decode before persistence. APNG and animated WebP are explicitly rejected; GIF is unsupported.
- Asset Library provides on-demand PNG thumbnails, original preview, dimensions/type/size/import-date metadata, rename, duplicate, and confirmed delete. Display-name changes do not re-encode original pixels; each copy has its own ID and logical storage charge.
- Thumbnails are temporary, generated near the viewport, and released offscreen. Image work is serialized, ImageBitmaps are closed, object URLs revoked, and temporary canvases cleared. Persistent thumbnail caching is not implemented.
- Four new focused tests bring the targeted image-validation/repository total to 15 passing cases. Chromium verified all three formats, mixed-success batches, drag/drop, preview, original-byte preservation, source/project-copy isolation, URL cleanup, and the HTMLImageElement fallback.
- Not implemented in this step: clipboard paste, GIF/APNG/animated WebP import, duplicate-image detection, asset folders/tags, bulk selection/actions, editor/workspace tools, or Web Worker processing. Real-browser maximum-size benchmarks and Firefox/Safari verification remain pending.
- Asset Management itself introduced no schema or dependency changes; Workspace subsequently adds schema v2 and Konva dependencies. Asset mutations update project recency without changing the independent name-draft revision. Workspace is implemented and verified separately below.

#### Workspace

- [X] Implement Shared Workspace Layout
- [X] Implement Project Explorer
- [X] Implement Contextual Toolbar
- [X] Implement Inspector Panel
- [X] Implement Resizable and Collapsible Panels
- [X] Implement Konva Canvas
- [X] Implement Canvas Zoom and Pan
- [X] Implement Checkerboard Background
- [X] Implement Shared Empty / Loading / Error States
- [X] Implement Basic PNG Export

Workspace verification:

- Shared project Workspace includes top bar, Project Explorer, contextual canvas tools, Inspector, and storage/layout status. Asset management is retained at `/projects/:projectId/assets` with an Open workspace action.
- Konva preview supports source selection, fit/100%, pointer-anchored zoom (10–1600%), hand/temporary Space pan, and focused-canvas keyboard controls. Checkerboard is view-only decoration; small screens stack the panels and canvas.
- Desktop panels support pointer/keyboard resize (240–320 px), collapse, reset, and project-scoped layout persistence. Schema v2 adds an empty `workspaces` store without modifying v1 records; layouts are counted, copied, and cascade-deleted with projects.
- Shared empty/loading/error states cover missing projects, no selection, decode failures, canvas startup failures, and layout-save retry.
- Basic PNG export renders the original source at source resolution and preserves alpha, independently of viewport transforms, checkerboard, selection outlines, or device DPI.
- 17 targeted repository/viewport tests pass, including four new cases for migration/accounting and viewport invariants. One targeted Playwright regression passes for exact source PNG pixels/dimensions/alpha at DPI 2 and persisted panels after reload.
- Isolated Chromium checks verified rendered-pixel pan, wheel/keyboard zoom, pointer resize, collapse/background toggle, desktop/mobile layout, asset-route integration, themes/subpath loading, and Konva/object-URL cleanup. The browser regression additionally checks a rendered gradient background.

Exit Criteria:

- Users can create and manage projects.
- Users can import and preview assets.
- Projects persist after browser refresh.
- Basic PNG export is functional.
- Storage usage is tracked and limited.

### M03 — Sprite Processing (v0.2.0)

#### Processing Engine

- [X] Implement Independent Image Processing Engine
- [X] Implement Web Worker Runtime
- [X] Implement Processing Job Management
- [X] Implement Progress Tracking
- [X] Implement Job Cancellation
- [X] Implement Image Resource Cleanup

Processing Engine verification:

- Pure DOM-free kernels in `src/core/image/` and `src/core/sprite/` cover crop, flip, 90° rotation, nearest/bilinear resize, solid background removal (global/contiguous, tolerance), alpha bounds/trim, grid rects with margin/spacing, empty-cell detection, alpha connected-component auto slice, and center/bottom alignment. 34 deterministic unit tests.
- Schema v3 adds reference-based `frames` (source asset ID, source rect, edit list, placement) with budgeted transactions, dense ordering, asset/project cascade, and duplicate remapping. 7 repository tests.
- `src/infrastructure/workers/` runs auto-slice, background removal, and frame rendering in a module Web Worker with typed jobs, progress, cancellation (cooperative plus terminate fallback), typed failures, OffscreenCanvas/main-thread decode fallback, and a bounded bitmap cache. 15 unit tests.
- Measured (Apple M4, headless Chromium, scratch build, 5 runs): 4096² auto slice via worker kept max frame gap at 17–23 ms vs 65–114 ms on the main thread; no worker-attributable long tasks; cancel settles callers within 0.2 ms. The app build emits the worker only once the Slicer UI imports it; Firefox/Safari and the main-thread fallback remain unverified live.

#### Sprite Slicer

- [X] Grid Slicing
- [X] Row and Column Configuration
- [X] Custom Frame Dimensions
- [X] Margin and Spacing
- [X] Manual Rectangle Selection
- [X] Resize and Move Slice Regions
- [X] Auto Slice Transparent Regions
- [X] Skip Empty Frames
- [X] Live Slice Preview

Sprite Slicer verification: Slicer mode supports grid (rows/columns or cell size, margin, spacing, skip empty), worker auto slice with progress/cancel, and manual draw/move/resize with integer snapping and bounds clamping. Outlines preview before Apply; Apply creates frames in reading order as one undo step. 21 unit tests; Chromium check 31/31 (4×4 grid → 16 frames, sparse skip-empty 16 → 5, auto slice, manual edits, cancel, single Cmd+Z, reload).

#### Image Editor

- [X] Crop
- [X] Resize
- [X] Rotate
- [X] Flip Horizontal / Vertical
- [X] Solid Background Removal
- [X] Background Removal Tolerance
- [X] Nearest-neighbor Interpolation
- [X] Smooth Interpolation
- [X] Before / After Preview

Image Editor verification: crop, resize (nearest/smooth), 90° rotation, flip, and solid background removal (picker, tolerance, contiguous/global) are appended to the frame edit list with a draft preview and Original toggle; `validateFrameEdit` checks edits before commit. Batch apply is one atomic update and one undo step. 13 unit tests; Chromium check 35/35 compares rendered pixels with independent references and confirms the source Blob SHA-256 is unchanged.

#### Frame Editor

- [X] Frame Selection
- [X] Frame Reordering
- [X] Duplicate Frame
- [X] Delete Frame
- [X] Frame Canvas Normalization
- [X] Center Alignment
- [X] Bottom Alignment
- [X] Manual X/Y Offset
- [X] Batch Alignment

Frame Editor verification: the frame strip supports selection, pointer/keyboard reordering with announcements, duplicate (copies follow originals), and delete. Canvas normalization, center/bottom alignment, and manual offsets are previewed as a draft before one undoable update. 19 unit tests; Chromium check 29/29 (shared baseline after bottom alignment, single Cmd+Z, order after reload).

#### History

- [X] Implement Command-based History
- [X] Undo / Redo
- [X] Grouped Operations
- [X] History Memory Limit

History verification: `src/core/history/` provides a session-only, data-diff undo/redo engine with grouping, a 50-entry limit, serialized apply, and unchanged state on failed persistence (12 unit tests). Workspace Undo/Redo buttons and Cmd/Ctrl+Z, Shift+Cmd/Ctrl+Z apply each command atomically and reject stale changes (`FrameConflictError`). Undo history is session-only.

Exit Criteria:

- Users can convert raw sprite sheets into individual frames.
- Users can clean, resize and align frames.
- Original assets remain unchanged.
- Heavy processing does not block the main UI.

### M04 — Animation System (v0.3.0)

#### Animation Engine

- [x] Implement Sprite Collections
- [x] Implement Animation Data Model
- [x] Implement Frame References
- [x] Implement Animation Playback Engine
- [x] Implement requestAnimationFrame Playback
- [x] Implement Animation Sequence Validation

#### Animation Editor

- [x] Create Multiple Animations
- [x] Rename and Delete Animations
- [x] Animation Timeline
- [x] Drag and Drop Frame Reordering
- [x] Custom Frame Sequence
- [x] Play / Pause / Stop
- [x] Previous / Next Frame
- [x] FPS Configuration (1–60 FPS)
- [x] Loop Playback
- [x] Once Playback
- [x] Ping-pong Playback

#### Direction Management

- [x] Single Direction
- [x] Four Directions
- [x] Eight Directions
- [x] Custom Directions
- [x] Action and Direction Assignment

#### Animation Preview

- [x] Real-time Animation Preview
- [x] Preview Zoom
- [x] Preview Pan
- [x] Preview Background
- [x] Animation Duration Display
- [x] Frame Counter

Exit Criteria:

- Users can create multiple animations from existing frames.
- Animation playback is accurate and consistent.
- Frames can be reused without duplicating image data.
- Animation configurations persist locally.

### M05 — Export System & MVP (v0.4.0)

#### Sprite Sheet Builder

- [x] Uniform Grid Layout
- [x] Custom Rows and Columns
- [x] Custom Cell Dimensions
- [x] Padding and Spacing
- [x] Horizontal Strip
- [x] Vertical Strip
- [x] Transparent Background
- [x] Live Sheet Preview
- [x] Output Dimension Validation

#### Export Engine

- [x] Implement Export Adapter Interface
- [x] Individual PNG Export
- [x] Sprite Sheet PNG Export
- [x] GIF Export
- [x] ZIP Export
- [x] JSON Metadata Export
- [x] Export Scale Configuration
- [x] Export Naming Configuration
- [x] Export Frame Numbering
- [x] Export Background Configuration
- [x] Export Progress and Cancellation

#### Project Portability

- [x] Define .mindsprite Project Archive Format
- [x] Implement Project Backup
- [x] Implement Project Restore
- [x] Implement Archive Validation
- [x] Implement Schema Version Validation
- [x] Implement Archive Size and ZIP Bomb Protection
- [x] Implement Project Reference Validation
- [x] Implement Import Conflict Handling

#### Export Center

- [x] Format-specific Export Settings
- [x] Output Preview
- [x] Export Summary
- [x] Export Validation
- [x] Download Result
- [x] Export Error Handling

Exit Criteria:

- Complete Import → Slice → Edit → Animate → Export workflow.
- Users can export game-ready assets.
- Projects can be backed up and restored.
- All processing remains client-side.
- MVP is ready for internal testing.

### M06 — Public Beta (v0.5.0)

#### Animation Playground

- [x] WASD Movement
- [x] Four-direction Movement
- [x] Idle / Walk / Run Switching
- [x] Movement Speed Configuration
- [x] Custom Preview Background

#### Advanced Import

- [x] Paste Image from Clipboard
- [x] Animated GIF Import

#### Advanced Editing

- [x] Batch Operations
- [x] Multi-select Frames
- [x] Onion Skin
- [x] Custom Pivot Point
- [x] Transparent Area Trimming
- [x] Color Picker
- [x] Eraser Tool
- [x] Restore Erased Pixels
- [x] Per-frame Animation Duration
- [x] Custom Horizontal / Vertical Slice Guides
- [x] Auto-detect Solid Background
- [x] Batch Slicing
- [x] Frame Padding
- [x] Animation Presets

#### Advanced Export

- [x] WebP Export
- [x] APNG Export
- [x] Animated WebP Export
- [x] Power-of-two Texture Dimensions
- [x] Maximum Texture Size Configuration
- [x] Group Frames by Action and Direction

#### Application Experience

- [x] Keyboard Shortcuts
- [x] Keyboard Shortcut Settings
- [x] Context Menus
- [x] Settings Page
- [x] Storage Management UI
- [x] Default Export Preferences
- [x] Offline Support
- [x] Responsive Layout
- [x] Example Projects
- [x] Landing Page
- [x] About Page
- [x] Getting Started Documentation

Implementation notes (local verification): native offline caching replaces the proposed PWA plugin; gifuct-js 2.1.2 is the approved GIF decoder. Erase/restore use rectangles; see [Getting started](../GETTING_STARTED.md) for limits. Public deployment, large-workload and full browser-matrix verification remain pending; checked items represent implemented features, not a published release.

Exit Criteria:

- Application is ready for public beta.
- Core workflows are stable and discoverable.
- Users can work offline after initial application loading.
- Feedback can be collected for the stable release.

### M07 — Stable Release (v1.0.0)

#### Performance

- [x] Image Processing Benchmarks
- [x] Large Sprite Sheet Testing
- [x] Animation Playback Optimization
- [x] Memory Usage Audit
- [x] ImageBitmap Resource Cleanup
- [x] Render Cache Optimization
- [x] Thumbnail and List Virtualization
- [x] Worker Lifecycle Optimization

#### Reliability

- [x] Storage Quota Testing
- [x] Autosave Recovery Testing
- [x] Database Migration Testing
- [x] Backup and Restore Testing
- [x] Multi-tab Conflict Handling
- [x] Failed Processing Recovery
- [x] Failed Export Recovery

#### Security

- [x] Import and Archive Validation Regression Testing
- [x] Content Security Policy
- [x] Dependency Security Audit
- [x] Verify No User Asset Uploads

#### Quality Assurance

- [x] Unit Testing
- [x] Integration Testing
- [x] End-to-end Testing
- [x] Visual Regression Testing
- [x] Cross-browser Testing
- [x] Accessibility Testing
- [x] WCAG 2.2 AA Contrast Validation
- [x] Keyboard Navigation Testing
- [x] Responsive Layout Testing

#### Release

- [x] Complete README.md
- [x] Complete User Documentation
- [x] Complete Keyboard Shortcut Guide
- [x] Complete CHANGELOG.md
- [x] Review LICENSE
- [ ] Create GitHub Release
- [ ] Deploy Production Release

Local verification (2026-12-13): 33 of 35 items are implemented/checked locally. Full Vitest: 212 tests / 39 files; browser gate: 43 checks (Chromium 16, Chrome 9, Firefox 9, WebKit 9); semantic contrast: 44 pairs; responsive inspection: 36 route/theme/viewport states plus Workspace. Production build, formatting, lint, typecheck and dependency audit passed. Performance covers measured 4096px kernels and an 8192px/1024-frame native-resource workload; cache/bitmap limits and the oversized-entry exception are documented.

Visual checks are manual screenshots/layout inspection under the existing no-cosmetic-test policy. WebKit uses isolated persistent test profiles for the measured macOS driver Blob limitation; it is not shipping Safari certification. Actual Edge/Safari UI, assistive technology, physical disk exhaustion and remote CI/Pages verification remain owner gates. The two publication tasks remain unchecked; no remote release/deploy is performed. See [Validation record](../RELEASE_VALIDATION.md), [Release handoff](../RELEASE.md) and [Changelog](../../CHANGELOG.md).

Exit Criteria:

- Core features are production-ready.
- Critical workflows pass automated tests.
- No known critical security or data-loss issues.
- Performance and memory usage meet validated targets.
- Documentation is complete.

## 5. Implementation Dependencies

Project Foundation
→ Storage & Data Model
→ Project Management
→ Asset Management
→ Canvas & Image Processing Engines
→ Sprite Slicer
→ Image Editor
→ Frame Editor
→ Animation Engine
→ Animation Editor
→ Sprite Sheet Builder
→ Export Engine
→ Animation Playground
→ Production Optimization

Independent modules may be developed in parallel after their
interfaces and data contracts are established.

## 6. MVP Scope

Target Version: v0.4.0

Priority mapping:

- P0 → M01–M05 (MVP)
- P1 → M06 (Public Beta), except the approved MVP exceptions below
- P2–P3 → after v1.0.0

Approved P1 exceptions in MVP: PM06 Duplicate Project, PM07 Project Search & Sort, and AE10 Timeline Editor (the Timeline is the primary Animation Editor interface).

Included:

- Project Management
- Asset Management
- Local Storage (888 MB)
- Shared Editor Workspace
- Grid / Manual / Auto Slicing
- Basic Image Editing
- Background Removal
- Frame Management and Alignment
- Undo / Redo
- Animation Editor
- Animation Preview
- Direction Management
- Sprite Sheet Builder
- PNG / GIF / ZIP / JSON Export
- Project Backup and Restore

Excluded:

- AI Image Generation
- AI Background Removal
- Cloud Synchronization
- User Authentication
- Real-time Collaboration
- Asset Marketplace
- Advanced Drawing Tools
- Skeletal Animation
- 3D Asset Support
- Animation State Machine
- Advanced Texture Atlas Packing
- Game Engine-specific Exporters
- Full Mobile Editor

## 7. Testing Strategy

### Unit Tests

- Image Processing
- Sprite Slicing
- Frame Alignment
- Animation Timing
- Storage Calculations
- Data Validation
- Export Metadata
- Undo / Redo Commands

### Integration Tests

- Database and Repository
- Project Persistence
- Asset Import
- Worker Communication
- Processing Pipeline
- Export Pipeline
- Backup and Restore

### End-to-end Tests

- Create Project
- Import Sprite Sheet
- Slice Frames
- Remove Background
- Align Frames
- Create Animation
- Build Sprite Sheet
- Export Assets
- Restore Project
- Storage Limit Handling

### Performance Tests

- Large Image Processing
- Batch Frame Processing
- Animation Playback
- Memory Consumption
- IndexedDB Read / Write
- Export Encoding
- Resource Cleanup

### Testing Rules

- Run targeted tests during feature development.
- Test changed modules and affected dependencies.
- Do not run the full build unnecessarily.
- Run the complete test suite before milestone releases.
- Use deterministic image fixtures for processing tests.
- Add regression tests for confirmed bugs.

## 8. Git & Development Workflow

### Branch Naming

- feature/<feature-name></feature>
- fix/<issue-name></issue>
- refactor/<module-name></module>
- docs/<topic></topic>
- chore/<task-name></task>
- perf/<optimization-name></optimization>
- test/<module-name></module>

### Commit Convention

Use Conventional Commits.

- feat:
- fix:
- refactor:
- perf:
- docs:
- test:
- chore:
- style:
- ci:
- build:

### Development Workflow

1. Review Requirements and Acceptance Criteria.
2. Review Existing Architecture and Dependencies.
3. Create Implementation Plan.
4. Implement the smallest complete feature.
5. Add or update targeted tests.
6. Review Security, Performance and UX.
7. Update relevant documentation.
8. Commit changes.
9. Merge after validation.

## 9. Definition of Done

A feature is complete when:

- [ ] Requirements are implemented.
- [ ] Acceptance Criteria are satisfied.
- [ ] Architecture boundaries are respected.
- [ ] Design System is followed.
- [ ] Relevant tests pass.
- [ ] Error and loading states are handled.
- [ ] Resource cleanup is implemented.
- [ ] Original assets remain protected.
- [ ] Storage impact is considered.
- [ ] No unnecessary dependencies are introduced.
- [ ] Accessibility is considered.
- [ ] Documentation is updated where necessary.

## 10. Technical Risks

| Risk                        | Mitigation                                                |
| --------------------------- | --------------------------------------------------------- |
| High memory consumption     | Workers, lazy decoding, bounded cache, resource cleanup   |
| Browser storage limitations | Quota validation, persistence request, backup and restore |
| Data loss                   | Autosave, transactions, recovery, project archives        |
| Inaccurate auto slicing     | Manual correction and configurable detection              |
| Animation inconsistency     | Shared deterministic playback engine                      |
| GIF color limitations       | Document limitations and provide alternative formats      |
| Browser incompatibility     | Feature detection and fallback implementations            |
| Large ZIP archives          | Streaming or chunked processing and size validation       |
| UI complexity               | Contextual tools and progressive disclosure               |
| Scope creep                 | Milestone boundaries and strict MVP prioritization        |

## 11. Development Principles

- Keep processing engines independent from React.
- Keep original source assets immutable.
- Reference frames instead of duplicating image data.
- Use IndexedDB as the persistent source of truth.
- Use Zustand for application and editor session state.
- Avoid storing large image buffers in global UI state.
- Offload expensive processing to Web Workers.
- Prefer native browser APIs when sufficient.
- Introduce dependencies only when they provide clear benefits.
- Keep features modular, testable and maintainable.
- Never upload user assets to external services.
- Prioritize data integrity over convenience.
- Optimize based on measured bottlenecks.
- Maintain consistent Monochrome Lime Design System.
