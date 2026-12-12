# M07 validation record

Local release preparation on 2026-12-13 (Asia/Bangkok), Apple M4, macOS arm64, Node.js 26.7.0 and pnpm 11.24.0. This is a record of tested workloads and boundaries, not a general browser certification or a publication record.

## Final local gate

- Full unit/integration suite: 212 tests in 39 files passed.
- Browser gate: 43 passed (16 Chromium workflows plus 9 each in Chrome, Firefox and WebKit).
- All maintained-file formatting, repository ESLint, TypeScript and production build checks passed.
- Dependency audit: zero reported advisories; no runtime dependency additions or schema migrations in M07.
- Manual semantic audit: 44 contrast pairs and 36 route/theme/viewport states passed; 320px Workspace wrapping was also inspected.

Commands included `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, `pnpm build`, `pnpm audit --json`, and:

```sh
MINDSPRITE_CROSS_BROWSER=1 MINDSPRITE_BROWSER_CHANNELS=chrome PLAYWRIGHT_BROWSERS_PATH=/tmp/mindsprite-playwright pnpm test:e2e --workers=3 --output=/tmp/mindsprite-stable-final-results
```

The browser-path/output overrides isolate this local environment; clean installations can use their normal Playwright cache. Earlier failures were investigated: selectors were scoped to both pivot forms after duplication, synthetic clipboard data was made explicit in Firefox, WebKit profiles were isolated, and preview-loading waits stabilized download clicks. No assertions were removed to accept corrupted outputs. The final gate above has no failed or skipped cases.

## Performance and resource ownership

Reproduce CPU checks with `pnpm benchmark`. The script loads the application's TypeScript kernels, warms each operation, consumes a checksum and reports three timing samples (five for the simulated LRU). `node scripts/performance-benchmark.mjs --baseline` loads HEAD playback read-only to compare the uncommitted optimization; after the change is committed, use an earlier reviewed revision for a historical comparison instead of treating HEAD as the old implementation.

| Workload                                                     | Local median |
| ------------------------------------------------------------ | -----------: |
| Auto-slice 4096×4096 / 1024 isolated sprites                 |    30.051 ms |
| Crop 4096×4096 to 2048×2048                                  |     2.172 ms |
| Nearest resize 4096×4096 to 2048×2048                        |    12.596 ms |
| Global background removal on 4096×4096                       |    64.079 ms |
| 10,000 variable-duration samples / 4096 entries, old sampler |  1960.856 ms |
| Same workload with a prepared sampler                        |     0.975 ms |

These observations came from individual local runs; competing browser processes, warmup and GC change timings. Prepared sampling builds cumulative durations once and uses binary search on each tick; it does not speed up image decoding or prove a particular rendered FPS. The script prints current measurements rather than asserting machine-specific latency thresholds. RSS/ArrayBuffer deltas are observational and do not measure a whole-process peak. The LRU scenario uses simulated byte weights, not 10,000 real one-megabyte native allocations.

The Chromium production workload imports one 8192×8192 PNG (1,289,858 compressed bytes), creates 1024 grid frames, navigates/reorders across frame/timeline windows, and exits the workspace. A recorded run measured 1044.4 ms for import and 824.7 ms for grid commit. At a 1280px viewport, only 20 frame entries and 17 timeline entries were mounted. Instrumentation observed 25 main-thread ImageBitmaps created/25 closed and one peak worker/zero retained after leaving. The maximum observed main-thread bitmap allocation was 256 MiB; worker-internal decoding, compositor/GPU buffers and browser internals are outside this instrumentation. Asset pagination was checked with 25 sources and at most 24 cards mounted.

Operational bounds:

- Frame/timeline virtualization retains four overscan items plus a dragged item; full IDs and selection remain project-scoped. Jump and move controls preserve access and ordering outside the visible window.
- Asset cards use pages of 24; collection membership/library controls use pages of 64. These are bounded pagination, not claims of a fully virtualized project dashboard or every selector.
- Frame bitmap cache uses a 64 MiB soft budget, with the newest single oversized bitmap retained so a completed result stays usable. An 8192² bitmap alone is 256 MiB. Workspace source caching is bounded at 16 entries / 64 MiB. The 888 MB persistence budget is not a RAM cap.
- Idle pixel workers terminate after 30 seconds; active/cancelled work keeps its existing failure/cancellation contract. Disposal is explicit. Epoch guards ignore callbacks from terminated workers after a restart.

This workload establishes accepted maximum source dimensions for the exercised path. It does not establish that every possible 8192² multi-edit/export batch fits every browser/device, nor validate universal GPU/RAM/latency targets. Work-limit validation remains separate from performance measurements.

## Reliability

Repository tests cover storage ledger arithmetic, concurrent small injected budgets, simulated quota failures, atomic mutations/restore, additive v1/v2/v3→v4 migrations, optimistic frame/animation/project revisions, autosave, and durable draft recovery. Browser checks use two actual pages to reject a stale rename while preserving the winning save. Injected processing/encoder failures leave saved data intact and permit retry. A reviewed recovery snapshot cannot restore/discard a newer draft even when timestamps are equal; the UI offers review, cancel, restore or discard without modifying source images.

An injected quota failure is not physical disk exhaustion. Recovery currently covers persisted project-name drafts, not arbitrary unsaved form values. Frame command history remains session-only. Duplicate frame operations preserve normalized pivots; reference pruning retains the established animation timing behavior.

## Browsers and accessibility

The focused release matrix exercises installed Chrome, Playwright Firefox and Playwright WebKit: navigation/theme, original source PNG pixels and layout, advanced edits/pivots/timing, GIF/clipboard pipeline, keyboard navigation, portable exports/native WebP capability, production CSP and local-only requests. Engine coverage does not replace a run in shipping Edge or Safari, which remains an owner gate.

On this macOS WebKit driver, nonpersistent contexts reject Blob/File IndexedDB writes with UnknownError, while byte-array writes and fresh persistent profiles work. The test fixture therefore creates a separate temporary persistent WebKit profile per case and deletes it afterward; app storage is unchanged. This is a measured driver/context limitation, not a certification about all Safari private windows. Clipboard event fixtures supply explicit data across drivers; they do not automate operating-system permission prompts. Keyboard checks account for the macOS WebKit Option+Tab convention for links.

Manual native browser inspection passed 44 finite contrast pairs and 36 route/theme/viewport combinations, plus workspace checks. Minimum normal text contrast was 4.771:1 and minimum tested input/focus contrast was 3.067:1. Inspection covers both themes, 320/768/1440px viewports, six application routes, workspace layouts, missing labels, page errors and horizontal overflow. The 320px frame-strip toolbar now wraps. Screenshots were inspected locally; no cosmetic golden-image tests were added. Contrast calculations check semantic normal text at 4.5:1 and input/focus indicators at 3:1 against their exercised adjacent surfaces. Light accent text is #466914, light ring #648E1C, inputs #858585/#808080, destructive text #B91C1C/#F87171. Decorative borders and user artwork are not treated as text. This scoped audit is not full WCAG 2.2 AA certification, assistive-technology testing or a guarantee for every possible sprite color.

## Security and publication

Production CSP blocks injected inline script and an external synthetic connection probe. Import, rendering, export and backup are observed to make only same-origin GET/HEAD static requests and no request bodies. Source review finds no upload client; the only external product link is an explicit GitHub feedback navigation. Dependency audit reported zero advisories at the local check; repeat before publication. Runtime license texts and font OFL notices are included in the artifact.

See [release handoff](RELEASE.md). Actual disk exhaustion, assistive-technology verification, shipping Safari/Edge, remote CI/Pages configuration, GitHub Release creation and production deployment are not established by these local checks.
