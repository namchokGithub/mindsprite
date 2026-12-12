# Development Guidelines

## Prerequisites

Use Node.js 24 LTS (see `.node-version`) and pnpm 11.24.0 (see `package.json`). Node.js 26 or newer is also accepted by the manifest. If pnpm is not already available, install the pinned version using your preferred Node tooling, for example `npm install --global pnpm@11.24.0`.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Vite prints the local development URL. Install dependencies with pnpm and preserve `pnpm-lock.yaml`. Project pnpm settings live in `pnpm-workspace.yaml`.

## Commands

| Command             | Purpose                                             |
| ------------------- | --------------------------------------------------- |
| `pnpm dev`          | Start the development server                        |
| `pnpm typecheck`    | Check app, tooling, and test TypeScript             |
| `pnpm lint`         | Run ESLint                                          |
| `pnpm format:check` | Check formatting of maintained files                |
| `pnpm format`       | Format maintained files; inspect the diff afterward |
| `pnpm test`         | Run the current unit tests                          |
| `pnpm test:watch`   | Watch unit tests during development                 |
| `pnpm benchmark`    | Measure deterministic image/timing kernels locally  |
| `pnpm build`        | Type-check and build the static site into `dist/`   |
| `pnpm preview`      | Preview the existing production build locally       |
| `pnpm test:e2e`     | Run Playwright against the production preview       |

Before the first browser test run:

```sh
pnpm exec playwright install chromium
pnpm build
pnpm test:e2e
```

Playwright starts the preview server automatically on `127.0.0.1:4173`. On Linux, browser system dependencies may also be needed; CI installs them with `pnpm exec playwright install --with-deps chromium`.

Run checks relevant to the change. For example, `pnpm test src/app/providers/theme-store.test.ts` targets theme logic and `pnpm test:e2e tests/e2e/foundation.spec.ts` targets foundation behavior. Do not add automated tests for purely visual changes. Existing requirements and the palette document are excluded from mass formatting to preserve their original content.

## Implementation conventions

- Read [AGENTS.md](../AGENTS.md), requirements, and the current milestone before changes. Preserve approval, test, and Git rules.
- Use English identifiers and technical documentation, strict TypeScript, and the `@/` alias for `src/` imports.
- Keep page composition in `pages/`, application wiring in `app/`, and shared primitives in `shared/`. Future engines and persistence follow the [architecture boundaries](architecture/README.md).
- Use semantic theme tokens from `src/styles/index.css`. Keep the palette consistent with [colors.md](design-system/colors.md).
- shadcn/ui is configured through `components.json`; its local Button uses Radix Slot, class-variance-authority, and `cn`. Review any CLI-generated diff and obtain approval before it adds dependencies.
- Keep project data out of localStorage; its use is limited to appearance, shortcuts and export UI preferences. Write projects, source Blobs, and drafts through `ProjectRepository` so transactions, revision checks, and storage accounting remain consistent.
- Handle keyboard focus, recovery paths, cleanup, and browser capability limits. Do not show unfinished editing tools as functional features.

## Storage verification

Run `pnpm test src/infrastructure/repositories/project-repository.test.ts` for the 15 data-integrity and project/asset/workspace mutation cases. These tests opt into Node and create a fresh fake IndexedDB factory for each case; they do not touch real browser project data or allocate an 888 MB fixture. Small injected limits exercise concurrent budget enforcement.

For manual browser verification, use an isolated browser profile/context and synthetic project data. Open `#/settings/storage` to check quota reporting, the usage meter, and the explicit persistence request. Project Management is available at `#/projects`, with Workspace at `#/projects/:projectId` and asset management/details at `#/projects/:projectId/assets`. Asset import is available through Manage assets; processing/editing tools are implemented; future features use the repository and autosave contract documented in [Architecture](architecture/README.md). Verify confirmation cancellation before accepting any clear operation. A storage estimate cannot substitute for testing true disk exhaustion on target browsers.

## Project Management verification

Use a clean browser context for a short functional check: create a project, reload its detail URL, rename it, duplicate it, then confirm that search/sorting and the Recent view update. Cancel deletion once before confirming deletion of the copy; verify the original remains. Check missing project URLs and keyboard focus returning from dialogs. The existing default thumbnail must load under a repository subpath. Custom thumbnails and project-card frame counts remain planned; editor and archive checks are described below.

## Asset Management verification

Run `pnpm test src/core/image/image-validation.test.ts src/infrastructure/repositories/project-repository.test.ts` for the 17 image-validation/repository cases (viewport tests are separate). Header fixtures are intentionally small and test inspection rather than browser decoding. Actual decoding and Canvas behavior are checked in an isolated browser context with synthetic PNG/JPEG/WebP images.

Import several valid images together with a damaged file and a MIME/signature mismatch; verify partial-success feedback. Drop an image, preview the original, reload, and check metadata and unchanged source bytes. Rename, duplicate, cancel deletion, then delete the copy and verify the original is still present. Duplicate the project and verify asset-copy isolation. Scroll thumbnails into/out of view, close previews, and leave the project to check URL cleanup. Also verify the ImageBitmap-unavailable fallback and mobile drop-zone layout.

Maximum-size performance, true disk exhaustion, Firefox/Safari behavior, animated WebP/APNG import, folders/tags, duplicate-image detection, bulk selection/actions, and persistent thumbnail caching remain unverified or unimplemented as recorded in PLAN.md. These import checks do not establish Workspace or M03 processing behavior; see the separate Workspace checks below.

## Workspace verification

- `pnpm test src/core/workspace/viewport.test.ts src/infrastructure/repositories/project-repository.test.ts` runs 17 targeted cases covering viewport invariants, real v1→v2 schema upgrade, layout persistence, quota rollback, copied/deleted layout accounting, and existing repository behavior.
- Build first, then run `pnpm test:e2e tests/e2e/workspace.spec.ts`. This single browser regression creates a tiny transparent PNG, changes the viewport, downloads it at display DPI 2, checks exact source dimensions/pixels/alpha, and reloads persisted panel settings. Node/tooling TypeScript includes DOM types for browser-evaluated test callbacks.
- Manual browser checks cover rendered-pixel pan, wheel and focused-keyboard zoom, pointer resize, collapse/restore, checkerboard toggle, small-screen stacking, themes, asset subroute navigation, and Konva/object-URL cleanup.

Konva and react-konva are the only dependencies added for Workspace. Schema v2 only introduces `workspaces`; do not drop or rewrite existing user records when changing schema. Width/collapse changes save after a short debounce; asynchronous unload flushing is best effort.

## Animation verification (M04)

- Run targeted logic and storage checks: `pnpm test src/core/animation/playback.test.ts src/infrastructure/repositories/animation-repository.test.ts src/infrastructure/repositories/frame-repository.test.ts src/infrastructure/repositories/project-repository.test.ts src/features/workspace/workspace-pixels.test.ts src/infrastructure/workers/pixel-jobs.test.ts`.
- Build before `pnpm test:e2e tests/e2e/animation.spec.ts`. The regression uses the public import/slicing flow, creates an animation, repeats and keyboard-reorders frame references, checks rendered frame colors, Once playback, pause and navigation, changes direction assignments, verifies settings/sequence persistence across reload, and deletes animations/collections while retaining source frames.
- Schema v4 appends collections/animations; migration tests preserve seeded v3 records and usage. Do not edit historical schema declarations. Test fixture data is local to isolated databases/browser contexts.
- Maximum-size animation performance and Firefox/Safari behavior remain unverified. Preview rendering uses the shared bounded worker cache; frame timing is deterministic, but decoding/rendering may drop visual frames on slower devices.

## Export and archive verification (M05)

- `pnpm test src/core/export/export.test.ts src/infrastructure/export/codec.test.ts src/infrastructure/export/worker-codec.test.ts src/core/archive/archive-codec.test.ts src/infrastructure/repositories/project-portability.test.ts` targets layout/scale/naming/metadata, GIF timing/alpha, encoder cancellation, bounded ZIP validation and atomic restore/accounting.
- Build first, then run `pnpm test:e2e tests/e2e/export.spec.ts tests/e2e/workspace.spec.ts`. The export regression follows public import/slicing/animation controls, decodes downloaded PNG/GIF pixels, inspects ZIP/JSON and original archive source bytes, and restores a new project with remapped IDs while retaining the original. Workspace coverage keeps the existing original-size source PNG path protected.
- Native PNG output is independent of zoom, pan, guides and display DPI. GIF binary alpha, 256-color palettes and centisecond delays differ from PNG RGBA output. Export previews cap display images at 1024 px; output limits and archive format are documented in Architecture.
- gifenc 1.0.3 has a minimal local declaration for the public API used by its worker; fflate 0.8.4 provides its own types. Keep the locked dependency versions and avoid introducing a codec dependency for tests.
- Schema v4 remains unchanged. Archive version 1 is a portable application format, not a serialized IndexedDB database. Test malformed/oversized inputs before testing restore writes. Never drop existing data to resolve an import conflict.

## Public beta verification (M06)

- Target critical new logic with `pnpm test src/core/image/beta-editing.test.ts src/core/image/gif.test.ts src/core/playground/movement.test.ts src/infrastructure/repositories/animated-import.test.ts src/infrastructure/export/animated-codec.test.ts src/features/preferences/preferences-store.test.ts`. Include existing affected playback/repository/archive tests when changing optional fields or references.
- Build, then run `pnpm test:e2e tests/e2e/beta-editing.spec.ts tests/e2e/beta-import-playground.spec.ts tests/e2e/beta-experience.spec.ts tests/e2e/export.spec.ts`. These create isolated synthetic data through public UI. They cover batch undo, picked pixels/erase/restore, pivots/timing, clipboard event/GIF import, focused WASD, native animated export decoding, and offline example creation/export. Clipboard event coverage does not claim operating-system clipboard permission coverage.
- Offline support is build-only. In `pnpm preview`, visit Settings online and wait for readiness, disconnect, reload, open previously unvisited tools and export. Reconnect and review downloaded updates before activating/reloading. Verify under the deployed GitHub repository path too; no remote deployment is part of local implementation.
- Native WebP encoding may be absent in a target browser; the adapter reports an error instead of disguising a PNG. APNG uses existing fflate. gifuct-js 2.1.2 (MIT, with js-binary-schema-parser) is the only added beta runtime dependency. Do not substitute native ImageDecoder without considering browser support.
- If running separate Playwright processes concurrently, give each a distinct `--output=/tmp/<task-results>` and coordinate the preview lifecycle/build. Rebuilding `dist/` during browser checks can invalidate chunks. The normal single-process command needs no override.
- See [Getting started](GETTING_STARTED.md) for user-facing limits and controls. Large-workload, full browser-matrix and remote Pages verification remain pending; local tests do not establish beta deployment or stable release readiness.

## Stable release validation (M07)

Use [Release handoff](RELEASE.md) for the complete gate and publication commands and [Validation record](RELEASE_VALIDATION.md) for evidence boundaries. M07 authorizes the full suite before release; routine changes continue to use targeted checks.

- `pnpm test` checks current unit/integration modules; `pnpm test:e2e` runs the full Chromium workflows, including the 8192px/1024-frame resource workload, multi-tab conflicts, recovery and failure retries.
- `MINDSPRITE_CROSS_BROWSER=1 pnpm test:e2e --project=firefox --project=webkit` runs the focused release matrix. Install these engines first. Installed browser channels can be selected with `MINDSPRITE_BROWSER_CHANNELS=chrome,msedge` and `--project=chrome`/`--project=msedge`; no channel is silently substituted.
- `tests/e2e/fixtures.ts` creates an isolated temporary persistent profile for WebKit to avoid the observed macOS driver's nonpersistent Blob/IndexedDB limitation. It preserves project device options and removes test profiles afterward. Other engines use ordinary isolated contexts. This does not introduce a storage fallback in the product.
- `pnpm benchmark` reports checksum-consumed CPU kernel observations, not universal thresholds. `--baseline` is a read-only HEAD comparison while optimization is uncommitted; do not treat an optimized HEAD as a historical baseline.
- `pnpm audit --audit-level high` is a release gate; a clean result is a point-in-time advisory check. The build copies installed production license text into the artifact, including fonts; no runtime dependencies were added for M07.
- pnpm global virtual storage is explicitly disabled in `pnpm-workspace.yaml` to keep the local node_modules layout consistent in development and CI. Refresh exact dependencies with `pnpm install --frozen-lockfile` after changing the project version; do not disable freshness checks or update dependency versions to fix workspace metadata.
- CSP and license generation apply to production builds. All font assets are emitted instead of inlined, so `font-src` stays self-only. Vite embeds the package script version into the application header; use `pnpm build` for release artifacts.

## CI and GitHub Pages handoff

`.github/workflows/ci.yml` runs formatting, lint, type checks, unit tests, an advisory audit, a production build, and Chromium plus focused Firefox/WebKit behavior tests on pushes and pull requests. It can also be run manually or reused by the deploy workflow.

`.github/workflows/deploy.yml` is manual-only. After the reviewed changes are committed and pushed by the owner:

1. Open repository **Settings → Pages**, and select **GitHub Actions** as the source.
2. Review the `github-pages` environment and its deployment protection rules.
3. Run **Deploy GitHub Pages** from Actions for the intended revision.
4. Verify the resulting site, images/fonts, direct `#/settings` navigation, refresh behavior, and theme selection at the deployed repository URL.

The workflow re-runs CI before uploading/deploying `dist/`. The build job has read-only repository permissions; only the deploy job receives Pages and OIDC write permissions. No remote workflow, repository setting, or deployment is executed as part of local release preparation.
