# Getting started

Use **Projects → Open Lime walker** or **Open Blue walker** to explore an editable example with eight original frames and four-direction Idle/Walk/Run animations. Each click creates a separate local project.

## Import to export

1. Create a project and open **Manage assets**. Choose/drop PNG, JPEG, WebP, or GIF files. **Paste image** requests clipboard permission; Ctrl/Cmd+V also works in the Asset Library outside text fields.
2. Choose **Slicer**. Use Grid, Guides (comma-separated pixel positions), Manual rectangles, or Auto detection. Auto can ignore a solid corner background within a tolerance. In **Batch slicing**, choose source images and use **Slice N images** to apply the current Grid/Guides/Auto settings as one undo step.
3. Choose **Image Editor**. Select frames and apply crop, resize, flip, rotation, or background removal. **Pick** samples any pixel on the displayed frame. Erase and Restore use a dragged or numeric rectangle followed by **Apply**. **Trim selected** removes transparent margins; wholly transparent frames remain unchanged. Operations preserve original sources.
4. Use **Frame Editor** to multi-select with Ctrl/Cmd-click or Shift ranges, reorder, align, add canvas padding, and set a normalized pivot. **Onion skin** displays the previous frame. Pivots default to bottom center.
5. In **Animation**, create a collection and animation, arrange sequence entries, and save. FPS supplies default timing; each entry can override it with 1–60000 ms. Presets provide Idle/Walk/Run starting settings. Repeated frame references can have different durations.
6. Open **Playground**, focus the preview, and use WASD; hold Shift to run. The last pressed held direction wins. Matching Idle/Walk/Run and Up/Down/Left/Right names map automatically; assign other names using the mapping selectors. Speed, scale, mappings and custom background are temporary.
7. Open **Export Center**. Choose frames or a saved animation, configure output, generate, then download. Static PNG/WebP exports the first frame; ZIP includes numbered PNGs and metadata. GIF/APNG/animated WebP use saved timing and loop settings. WebP encoding requires native browser support. Power-of-two pads the output; the maximum texture setting rejects oversized results. Action/direction grouping puts project-frame groups on separate sheet rows and records them in metadata; a shared frame belongs to the first matching action/direction alphabetically.

Large frame strips and timelines render only their visible window. Use frame jump/move controls to reach or reorder entries outside it; selection still covers the full sequence. Asset Library uses pages of 24 and animation frame controls use pages of 64.

If **Review recovery draft** appears in Workspace or Assets, inspect the saved project-name draft before restoring or discarding it. Cancel keeps it unchanged. A newer edit or saved revision blocks stale recovery; copy the name for manual recovery if necessary. This does not recover unsaved image/animation form fields or undo history.

## Preferences and keyboard controls

**Settings** contains theme, export defaults, shortcut bindings, and offline status. **Save as defaults** in Export Center saves all its current settings for new sessions. Browser preferences are separate from project backups and remain session-only when localStorage is blocked.

| Context           | Default controls                                                 |
| ----------------- | ---------------------------------------------------------------- |
| Workspace         | 1 Source, 2 Slicer, 3 Image Editor, 4 Frame Editor, 5 Animation  |
| Workspace history | Ctrl/Cmd+Z Undo, Ctrl/Cmd+Shift+Z Redo                           |
| Export            | Ctrl/Cmd+Shift+E                                                 |
| Focused canvas    | F Fit, H Pan, V Select, +/- Zoom, hold Space to pan              |
| Frame strip       | Ctrl/Cmd+A select all, Ctrl/Cmd+D duplicate, Delete remove       |
| Animation preview | Space play/pause                                                 |
| Playground        | WASD move, Shift run; touch direction buttons are also available |

Mode, history and Export shortcuts can be reassigned to unique letters/numbers with optional Ctrl/Cmd and Shift. Browser shortcuts and fixed contextual controls are reserved. Shortcuts do not intercept text entry, IME composition, dialogs, or menus. Right-click a project card (or use its keyboard context-menu key) for Rename/Duplicate/Delete; the visible Actions button provides the same commands.

## Offline access and backups

Open the production app online and wait for **Ready for offline use on this device** in Settings. All application chunks, workers, fonts and built-in images are cached, including unvisited tools. HTTPS or localhost and Service Worker/Cache Storage support are required; `pnpm dev` does not enable offline caching. When an update is downloaded, finish your work and choose **Apply downloaded update and reload** in Settings. A first visit or a failed cache install still requires internet access.

Projects stay in IndexedDB on this browser/device, within the shared 888 MB application budget and actual browser quota. Offline caches consume additional browser space. Clearing site data, browser eviction, and private browsing can remove data. Export `.mindsprite` backups regularly; **Projects → Restore project** validates a backup and creates a new project with fresh IDs, retaining existing projects. **Storage** shows per-project usage and links to backup and confirmed deletion.

Current safety limits are not performance guarantees:

- Static images: 50 MB each, at most 8192 px per side.
- GIF import: 50 MB, 512 frames, 32 million composited pixels; original GIF and derived PNG sheets both count toward storage.
- Slicing: 4096 regions per operation, including the full batch.
- Export: 8192 px per side, 128 million pixel work and 128 MB encoded output.
- Archives: 256 MB compressed/expanded and 8 MB manifest. Backups include saved sources, edits, pivots, per-entry timing and layout; unsaved forms, recovery drafts, undo history and preferences are excluded.

## Beta feedback

Use **About → Send feedback on GitHub** to open the issue form separately. Include browser/version, reproduction steps, expected result and any error message. Sharing private artwork is optional. No feedback or assets are automatically uploaded by the app.

See [release validation](RELEASE_VALIDATION.md) for measured large workloads, Chrome/Firefox/WebKit checks, and remaining owner validation. Shipping Safari/Edge and operating-system clipboard permissions still need manual checks on your target devices.
