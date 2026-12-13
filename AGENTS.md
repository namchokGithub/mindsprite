# AGENTS

Shared instructions for AI coding agents working in this repository, regardless of the model or tool being used.

## AGENTS.md Maintenance

- On initialization, inspect the repository, README, dependency manifests, lockfiles, configuration files, and relevant documentation.
- Populate project-specific sections using verified information. Replace placeholders and omit categories that do not apply.
- Distinguish existing implementation from planned features. Never invent files, dependencies, commands, or policies.
- Keep project context concise and update it when relevant facts change, within the approved scope.
- Preserve shared rules and existing user-defined policies. Obtain explicit approval before changing behavioral, testing, or approval policies.
- Report unresolved information rather than guessing.

## Project Summary

- **Project:** Mindsprite — Slice. Animate. Export.
- **Description:** A lightweight, privacy-first, browser-based sprite management toolkit for game developers, pixel artists, and AI-assisted game creators.
- **Current State:** M01 application foundation (v0.0.1) is implemented locally: the application shell, Overview/Projects/Appearance routes, semantic tokens, theme preferences, and tooling. Project Management now provides a reactive dashboard, create/rename/duplicate/delete, default thumbnails, search/sort/recent views, and project metadata routes. CI and manual Pages deployment workflows are prepared; remote runs and repository Pages setup remain unverified. M02 Storage & Persistence is implemented as repositories, quota/accounting, Storage UI, and metadata autosave/recovery services. Asset Management now supports validated static image import, library metadata, temporary thumbnails, original preview, and source rename/duplicate/delete. M02 Workspace now provides Konva preview, Explorer/Inspector, zoom/pan, saved panel layout, and original-size PNG export. M03 Sprite Processing is implemented locally: schema v3 reference-based frames, pure pixel/sprite kernels, a pixel Web Worker job runtime, session undo/redo, and Workspace Slicer, Image Editor, and Frame Editor modes with a shared frame strip. M04 Animation is implemented locally with sprite collections, reference timelines, deterministic playback, directions and schema v4 persistence. M05 adds the Export Center, uniform sheet layouts, PNG/GIF/ZIP/JSON adapters, and validated project archive backup/restore. M06 adds GIF/clipboard import, advanced editing, per-entry timing/pivots, movement Playground, WebP/APNG exports, preferences, examples and native offline caching. M07 prepares v1.0.0 locally with prepared timing, virtualized strips, bounded lists/caches/workers, reviewed draft recovery, production CSP/license notices and expanded release checks; publication remains an owner handoff. Persisting the editor mode per project, frame counts on project cards and custom project thumbnails remain planned.
- **Core Workflow:** Import → Slice → Refine → Organize → Animate → Export.
- **Implemented MVP roadmap scope (v0.4.0, local/internal testing):** Project and asset management, local persistence, shared editor workspace, grid/manual/auto slicing, basic image editing and background removal, frame alignment, undo/redo, animation and directions, sprite sheet generation, PNG/GIF/ZIP/JSON export, and project backup/restore.
- **Outside MVP:** AI image generation, local AI background removal, cloud sync, authentication, collaboration, marketplace, advanced drawing, skeletal animation, 3D assets, animation state machines, advanced atlas packing, engine-specific exporters, and a full mobile editor.
- **Requirements:** [docs/requirement/REQUIREMENTS.md](docs/requirement/REQUIREMENTS.md)
- **Implementation Plan:** [docs/requirement/PLAN.md](docs/requirement/PLAN.md)
- **Design Reference:** [docs/design-system/colors.md](docs/design-system/colors.md)

Use small vertical slices for ongoing development. Check the approved scope and acceptance criteria against REQUIREMENTS.md, the implementation history in FEATURE_LIST.md and the current PLAN.md before implementing a feature. P2–P3 requirements are post-1.0 candidates, not authorization to implement them; do not expand scope without approval.

## Tech Stack

Installed foundation dependencies are verified by `package.json` and `pnpm-lock.yaml`. Items marked planned are not installed yet and do not bypass the Dependency Rules.

- **Language & Frontend:** TypeScript, React, Vite, and React Router; static browser application with no backend.
- **UI & Styling:** Tailwind CSS v4, shadcn/ui with Radix UI, and Lucide React.
- **State Management:** Feature-based Zustand stores for application/editor session state.
- **Rendering & Processing:** Native Canvas thumbnails and ImageBitmap decoding (HTMLImageElement fallback) are implemented. Konva.js/React Konva are installed for Workspace preview and native Canvas exports source PNGs. Pure RGBA kernels live in `src/core/image/` and `src/core/sprite/`; `src/infrastructure/workers/` runs them in a module Web Worker with OffscreenCanvas decode and a main-thread decode fallback. Slicer, Image Editor, and Frame Editor use them through the Workspace provider.
- **Persistence:** IndexedDB + Dexie.js, schema v4 (earlier records preserved; `workspaces` in v2, `frames` in v3, `collections`/`animations` in v4), for projects, immutable source Blobs, recovery drafts, and a transactional usage ledger. Project metadata autosave/recovery is a service ready for future editor integration.
- **Validation & Interaction:** `@dnd-kit/core` and `@dnd-kit/sortable` are installed for the Frame Editor strip; Zod remains planned.
- **Playback & Export:** Deterministic requestAnimationFrame playback and native source PNG export are implemented. gifenc 1.0.3 and fflate 0.8.4 provide GIF and ZIP/project archive exports in dedicated module workers. Export Center is project-scoped and lazy-loaded; WebP uses native encoding and APNG uses fflate. gifuct-js 2.1.2 decodes GIF imports in a worker.
- **Authentication & External APIs:** None; user assets and project data stay on the user's device.
- **Testing & Tooling:** Vitest with jsdom (storage integration tests use Node and fake-indexeddb), Playwright (Chromium), ESLint, and Prettier. Testing Library is planned and not installed.
- **Runtime & Package Manager:** Node.js 24 LTS (Node.js 26+ also accepted) and pnpm 11.24.0. pnpm settings (including a consistent local virtual-store layout) live in `pnpm-workspace.yaml`; use the committed lockfile. TypeScript 5.9 is used for compatibility with the installed lint tooling.
- **Deployment & CI:** GitHub Actions CI and a separate manual-only GitHub Pages workflow are configured under `.github/workflows/`. Remote execution and Pages settings remain pending owner verification. Hash routing and relative Vite assets support static repository hosting.
- **Later/Evaluation:** Native Service Worker/Cache Storage offline support is implemented for production builds; installable PWA packaging remains an evaluation item; OPFS and PixiJS are evaluation items, not baseline dependencies.

## Commands

Use Node.js 24 LTS and pnpm 11.24.0. See [Development Guidelines](docs/DEVELOPMENT.md) for setup and targeted validation.

```sh
pnpm install --frozen-lockfile
pnpm dev
pnpm lint
pnpm typecheck
pnpm format:check
pnpm format
pnpm test
pnpm test:watch
pnpm build
pnpm benchmark
pnpm preview
pnpm exec playwright install chromium
pnpm test:e2e
```

For release gates, use docs/RELEASE.md and docs/RELEASE_VALIDATION.md. Routine changes retain the targeted testing rules below.

Build before browser tests; Playwright starts a production preview automatically. `pnpm preview` is a local verification server. Deployment has no local script and is a manual GitHub Actions handoff, not an automatic step.

- Use existing project scripts, tooling, package manager, and lockfile conventions.
- Respect project-specific testing and command restrictions.
- Do not deploy, publish, or run destructive commands without explicit approval, subject to the stricter Git Rules below.

## Project Structure

Existing project content:

```text
mindsprite/
  .github/workflows/        CI and manual Pages deployment
  src/
    app/                    Layout, providers/theme store, hash router
    pages/                  Overview, Projects dashboard/details, Appearance
    core/models/            Project, source asset, draft, and frame types
    core/image/             Header validation and pure RGBA image kernels
    core/sprite/            Grid/auto slicing and frame alignment math
    core/animation/         Deterministic frame-based playback timing
    core/export/            Layout, naming, adapter contracts and metadata
    core/archive/           Versioned manifest validation and bounded ZIP codec
    core/history/           Frame undo/redo engine
    core/workspace/         Viewport, panel layout and fixed-width window math
    infrastructure/         IndexedDB schema, repositories, browser APIs, pixel workers
    features/storage/       Autosave/recovery, usage display, Storage settings
    features/projects/      Metadata queries, project menus and dialogs
    features/assets/        Import, library, preview, source actions
    features/workspace/     Canvas, session state, panels, editor modes, frame strip, history
    features/slicer/        Slicer mode slots (image-editor/ and frame-editor/ likewise)
    features/animation/     Collections, animation settings, timeline and preview
    features/export/        Restore flow and cancellable export task state
    features/preferences/   Shortcut bindings and export defaults
    features/offline/       Production cache readiness and update handoff
    pages/playground/       Four-direction movement preview
    pages/help/             Getting started and About
    pages/export/           Project-scoped Export Center
    pages/workspace/        Shared project workspace route
    shared/                 Local shadcn/ui components and utilities
    styles/                 Tailwind v4 and semantic design tokens
    main.tsx                React entry point
  scripts/                 Offline/CSP/license build plugins and CPU benchmark
  tests/e2e/                Targeted workflow and behavior tests
  docs/
    requirement/            REQUIREMENTS.md, PLAN.md, and illustrations
    design-system/colors.md Monochrome Lime source palette
    architecture/README.md  Current and planned module boundaries
    DEVELOPMENT.md          Setup, verification, and Pages handoff
  public/images/            Existing brand images
  AGENTS.md                 Shared agent instructions
  README.md                 Product overview and local setup
  LICENSE                   MIT license
  package.json              Dependencies, engines, and scripts
  pnpm-lock.yaml            Resolved dependencies
  pnpm-workspace.yaml       pnpm project settings
```

Unit tests live beside the affected module as `*.test.ts`. Tool configuration lives at the repository root, including `components.json`, Vite, TypeScript, ESLint, Prettier, Vitest, and Playwright configuration.

The first core models, infrastructure, and storage feature now exist. Processing workers and M03/M04 editor modes exist; uniform atlas layouts, export adapters and backup/restore exist; advanced packing and later export formats remain planned. Create only directories required by approved work; see [Architecture](docs/architecture/README.md). Use the actual path `docs/requirement/`, not the illustrative `docs/requirements/` path in REQUIREMENTS.md.

## Architecture Rules

- Follow existing architecture, naming conventions, and established project patterns.
- Maintain separation of concerns, clear module boundaries, and appropriate dependency direction.
- Keep business logic independent of presentation and infrastructure where appropriate.
- Prefer simple, maintainable solutions over unnecessary abstractions.
- Reuse existing components, modules, and utilities before creating new ones.
- Keep related functionality together and create directories only when needed.
- Avoid circular dependencies and unnecessary coupling.
- Preserve backward compatibility unless explicitly required otherwise.
- Obtain approval before introducing new architectural patterns or performing major refactoring.
- Document significant architectural decisions and their trade-offs.

### Project-Specific Rules

These rules apply to the foundation and guide later milestones; processing engines and M03 editor modes exist:

- Keep image, sprite, animation, atlas, export, and history engines independent from React and UI components. Separate Konva interaction/rendering from native Canvas processing.
- Keep original source assets immutable. Represent frame edits through source references, rectangles, transforms, pivots, and operations; reuse frame references rather than duplicating image data.
- Use IndexedDB as the persistent source of truth through the database/repository layer. Use Zustand for session/UI state; avoid large image buffers in global UI stores.
- Treat 888 MB as the application-wide persistent storage limit across all projects, subject to actual browser quota. It is neither a RAM budget nor a maximum import file size. Account for quota failures, autosave, transactions, and recovery.
- Process assets and projects entirely on the client. Never upload them to external services; cloud storage and accounts are outside the planned architecture.
- Offload expensive processing to workers with job progress, cancellation, and failure handling. Feature-detect browser capabilities, including OffscreenCanvas; release ImageBitmap resources, object URLs, caches, and workers when no longer needed.
- Use a shared deterministic frame-based playback engine with requestAnimationFrame and elapsed-time timing. Use command-based undo/redo with grouped operations and bounded memory.
- Keep export formats behind adapters. Use a versioned `.mindsprite` archive with a JSON manifest; validate archive sizes, schema versions, and references before restoring data.
- Validate imported image signatures, dimensions, and resource usage, and protect archive imports against excessive decompression. Numerical limits other than the storage policy are proposed targets to validate through technical spikes, not measured guarantees.
- Follow the Monochrome Lime design reference: compact, canvas-first, desktop-first UI; Dark/Light/System themes; Inter and JetBrains Mono; restrained lime accents and semantic tokens. Reuse standard shadcn/ui components where appropriate.
- Workspace panel layouts are project-scoped in IndexedDB and count toward storage. Preserve them in project duplication and cascade deletion. Keep source PNG export independent from the Konva stage, viewport transforms, checkerboard, and device DPI. Canvas shortcuts must never intercept typing outside the focused viewport.
- Static image imports accept PNG/JPEG/WebP, up to 50,000,000 bytes and 8192 px per side / 67,108,864 pixels. Validate headers before decode and keep browser image work bounded; retain original Blob bytes. Thumbnails are transient and are not charged to persistent storage. GIF import is supported separately with original preservation, 512-frame / 32-million-composited-pixel limits and atomically stored derived PNG sheets; animated WebP/APNG imports remain planned. M03 processing uses pixel workers.
- Collections and animations store frame references only. Keep schema migrations additive, enforce project/collection ownership and optimistic revisions, and include metadata in the shared storage ledger. Preserve reference remapping on duplication and prune references transactionally on frame deletion. Frame undo does not restore pruned animation entries.
- Target Chrome, Edge, Firefox, and Safari compatibility and WCAG 2.2 AA accessibility. Keep shortcuts context-aware without interfering with text entry, preserve workspace state across editor modes, and provide recoverable loading/error states.

## Working Conventions

- Inspect relevant code and documentation before proposing changes.
- Think independently, identify risks, and explain significant assumptions and trade-offs.
- Small, low-risk changes with an obvious fix (for example cosmetic UI tweaks, typo fixes, or a local change in one or two files) may be made without prior approval; report them in the completion summary.
- For anything larger or riskier — multi-module changes, architectural or behavioral changes, native input/focus/IME logic, dependency additions, or policy changes — present the proposed scope and wait for explicit approval before making changes.
- Read-only inspection and analysis may be performed to prepare a recommendation.
- Once a scope is approved, proceed within that scope without requesting repeated approval.
- Ask before expanding scope or taking consequential actions not already approved, including destructive operations, dependency additions, and changes to external services or data outside the workspace.
- Ask for clarification when requirements, authority, access, or consequences are unclear. Do not force workarounds that change the requested outcome.
- Seek collaboration when it materially improves confidence.
- Prefer evidence and verification over assumptions. Acknowledge mistakes concisely and focus on resolving them.

## Scope Control

- Implement only what is required by the approved task.
- Prefer the smallest change that fully solves the problem, without sacrificing correctness or maintainability.
- Address root causes rather than hiding symptoms.
- Avoid unrelated refactoring, formatting, speculative features, and unnecessary restructuring.
- Preserve existing functionality and unrelated user changes.
- Report unrelated issues separately instead of fixing them without approval.

## Dependency Rules

- Verify installed dependencies against project manifests and lockfiles before use. Do not assume planned dependencies are installed.
- Prefer native APIs or existing dependencies when equally effective.
- Prefer established, well-maintained libraries over complex custom implementations; do not minimize dependency count at the expense of quality.
- Evaluate new dependencies based on security, maintainability, performance, bundle size where relevant, compatibility, and development cost.
- Explain benefits and trade-offs and obtain approval before adding or installing new dependencies.

## Security &amp; Data Safety

- Never expose secrets, credentials, or sensitive data in code, logs, or responses.
- Do not hardcode credentials or bypass authentication and authorization checks.
- Validate untrusted input at appropriate boundaries.
- Do not access or modify production data without explicit approval.
- Avoid destructive operations and unsafe workarounds. Report security risks discovered during work.

## Agent &amp; Skill Usage

- Use relevant available skills when applicable; avoid loading unrelated skills unnecessarily.
- Follow project instructions and approved scope when applying skill workflows.
- Delegate independent tasks to subagents when beneficial; avoid unnecessary delegation for simple tasks.
- Give subagents clear scope, relevant context, and applicable project rules.
- Subagents may execute delegated work within the parent's approved scope without requesting separate approval. Escalate scope changes and unresolved risks to the parent.
- Verify subagent results before integrating changes. The parent agent is responsible for the final result.

## Testing &amp; Verification

- Follow the project-specific testing policy and command restrictions.
- Test only what is necessary based on the scope and impact of the changes.
- Prioritize testing business logic, critical functionality, and affected behavior.
- Do not add or run automated tests for UI-only changes, such as styling, layout, or cosmetic adjustments.
- Run only relevant tests covering modified code and affected functionality.
- Do not run the full test suite unless changes have widespread impact or the user explicitly requests it.
- Run linting, type checking, and builds only when relevant to the changes.
- Do not weaken or remove tests merely to make changes pass.
- Never claim successful verification without evidence.
- Report failed, skipped, or unavailable checks with reasons.

### Project Testing Policy

Vitest is configured for colocated `src/**/*.test.ts` using jsdom. Current unit tests cover theme preferences, persistence, invalid values, and blocked storage. Playwright tests in `tests/e2e/` cover routing/refresh and theme persistence/system synchronization against a production preview in Chromium. Fifteen isolated storage/repository tests cover transactions, concurrent limits, quota errors, deletion, save conflicts, autosave, and recovery, with added checks for draft-protected rename and atomic duplication; two header-validation tests cover supported formats and rejected inputs, and two viewport tests check pointer anchoring, fit, and zoom limits. The Workspace browser regression checks source PNG pixels/alpha/dimensions at display DPI 2 and saved panel layout across reload. Real IndexedDB and asset import/preview flows were also checked in temporary Chromium contexts, including native-image decode fallback and URL cleanup. M04 adds targeted animation timing, schema/reference integrity, shared-render cancellation and bitmap cleanup tests, plus a Chromium import/slice/animation persistence regression. M05 adds targeted layout/metadata/GIF/worker/ZIP validation and transactional restore tests, with a Chromium export/backup/restore regression. M06 adds targeted advanced editing, variable timing, animated codecs/import, movement, preference validation and offline workflow regressions. M07 adds full-suite release validation, focused Chrome/Firefox/WebKit checks, recovery/failure/privacy regressions and reference large-workload/resource measurements. Shipping Safari/Edge, real disk exhaustion and assistive-technology verification remain manual owner gates. The strategy below does not replace the approval and UI-only restrictions above.

- Prioritize deterministic unit tests for critical image processing, slicing, alignment, animation timing, storage calculations, validation, export metadata, and history commands.
- Planned integration coverage includes database/repositories, persistence, imports, worker communication, processing/export pipelines, and backup/restore.
- Planned end-to-end coverage follows the import-to-export workflow, project restore, and storage-limit handling. Performance validation covers large images, batch processing, playback, memory, persistence, encoding, and cleanup.
- Use deterministic image fixtures and regression coverage for confirmed behavioral bugs when test changes are approved. Hand off manual verification where appropriate and report what remains unverified.
- Run the complete test suite before milestone releases, following the gates in docs/RELEASE.md. Routine work remains subject to targeted testing and the full-suite restrictions above. Builds are not routine validation for documentation changes.

Until a testing policy is established, ask before adding or updating automated tests or running tests that may affect external systems or data. Use safe, permitted local validation where available.

## Documentation &amp; Progress Tracking

- Keep affected documentation consistent with implementation when behavior, interfaces, architecture, or configuration changes.
- Follow existing progress tracking and completion-log conventions, if applicable.
- Do not create unnecessary documentation files or invent progress tracking requirements.

### Project Documentation Policy

- Use REQUIREMENTS.md for feature scope, architecture intent, UX and proposed limits; use PLAN.md for remaining publication work and approved future milestones. FEATURE_LIST.md records completed M01–M07 features; this document owns development rules and the Definition of Done. Use colors.md for palette and theme guidance.
- Keep planned, implemented, and verified status distinct. Update affected milestone checkboxes only when the corresponding work is complete and supported by evidence; do not mark the full foundation milestone complete merely because AGENTS.md exists.
- Current architecture and development guidance live in `docs/architecture/README.md` and `docs/DEVELOPMENT.md`. The requirements list additional proposed ADRs/design documents that are not created yet; create them only when required by approved work.
- Report conflicts between source documents instead of silently treating one as an implemented decision.
- Apply Git Rules even where the plan mentions committing, merging, deployment, or creating a GitHub Release; roadmap entries do not authorize those actions.

## Git Rules

- Preserve existing staged, unstaged, and untracked user changes. Do not stage unrelated changes.
- Never run `git commit` unless explicitly requested.
- Never run `git push` (including branches, tags, and force pushes) or create remote releases. Provide the exact command or instructions for the user instead.
- Do not rewrite Git history or perform destructive Git operations without explicit approval.
- Never add AI or agent attribution to commits, tags, pull requests, or release notes (including `Co-Authored-By` trailers or generated-by notices).

### Commit Message

- Use Conventional Commits: `<type>(<scope>): <summary>` (omit scope when not identifiable).
- Include a ticket reference when applicable, following the project's convention. Do not invent ticket references.
- Keep the subject line within 100 characters.
- Describe the actual purpose and impact of the change, not incidental syntax or whitespace noise. Use an appropriate type for intentionally formatting-only changes.
- When asked to generate a message for an upcoming commit, inspect Git status first. If staged changes exist, use only staged changes; otherwise inspect relevant unstaged changes and new files. Never mix staged and unstaged changes for a staged commit message.
- When suggesting a message at task completion, describe only changes made for the current task, excluding unrelated user changes, regardless of staging state.

Example: `fix(sync): preserve local drafts until remote writes succeed`

## Definition of Done

For each approved feature or fix:

- Requirements and acceptance criteria are satisfied within the approved scope.
- Architecture boundaries and the design system are respected.
- Relevant checks pass under the testing policy; unavailable verification and remaining limits are reported.
- Relevant loading, error and recovery states are handled, and resources are released.
- Original assets remain protected; storage impact and data integrity are considered.
- Dependencies are necessary and approved when newly introduced.
- Accessibility and browser compatibility are considered for affected behavior.
- Affected documentation is updated.

Measure suspected performance bottlenecks before optimizing. Reassess memory, quota, recovery, format limitations and browser capability risks when the affected workflow changes; previous release measurements are evidence for their recorded environment, not universal guarantees.

Completion does not authorize committing, merging, publishing or deploying; follow the Git Rules.

## Task Completion

After completing an implementation task:

- Summarize what changed and list important files affected.
- Report verification results, including failed or skipped checks and reasons.
- Mention unresolved issues, limitations, follow-up work, and significant assumptions or decisions.
- Suggest one concise Git commit message when code or other repository changes were made, following Git Rules. Do not commit automatically.

Subagents spawned by Superpowers must report their results to the parent agent without suggesting a Git commit message. The parent agent is responsible for reviewing the combined changes and providing the final summary, verification results, and suggested commit message.
