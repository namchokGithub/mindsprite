# Changelog

## 1.0.0 — Unreleased

Initial release preparation. M01–M06 version labels in the roadmap describe development milestones; they are not a history of published releases. Production publication and the v1.0.0 tag remain owner actions after the release checks pass.

### Added

- Private browser projects, validated static-image and GIF import, clipboard paste, and immutable original assets.
- Grid/manual/auto/guide slicing, reference-based frame edits, background removal, rectangle erase/restore, trim, alignment, padding, pivots, and undo/redo.
- Collections, directions, variable-duration animation timelines, deterministic playback, presets, and four-direction movement Playground.
- PNG, sprite sheet, GIF, ZIP, JSON, WebP, APNG and animated WebP exports, texture settings and validated `.mindsprite` backup/restore.
- Dark/Light/System appearance, configurable shortcuts, export defaults, local storage management, examples, documentation, and production offline caching.

### Changed

- Prepared animation timing avoids rebuilding a full sequence on every playback tick.
- Frame lists render a bounded viewport; asset cards use bounded pages while retaining project-wide selection and ordering operations.
- Source Blob caching and worker idle lifetime are bounded, with cleanup on disposal.
- Production artifacts include the MIT license and third-party notices, including bundled font licenses.

### Fixed

- Added a reviewed recovery flow for interrupted project-name drafts, with snapshot conflict checks before restore/discard.
- Normalized bitmap-construction failures into recoverable processing results.
- Preserved pivots when duplicating frames and ignored stale callbacks from replaced workers.
- Improved interface text, input-boundary and focus-indicator contrast for light and dark themes.

### Security

- Production CSP restricts scripts, workers, connections and embedded content to the required local sources; inline styles remain allowed for the canvas/layout UI.
- Dependency audit, import/archive regressions, and local-only asset-flow checks are included in release validation.

See [release checks and handoff](docs/RELEASE.md) for verified environments, operation limits and remaining publication gates.
