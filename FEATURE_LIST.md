# Mindsprite Feature List

Completed features extracted from [docs/requirement/PLAN.md](docs/requirement/PLAN.md) (223 of 227 milestone checklist items completed locally).

Pending items excluded from this list:

- M01: Setup GitHub Actions (remote run verification pending), Setup GitHub Pages Deployment (repository setup and deployment verification pending)
- M07: Create GitHub Release, Deploy Production Release

## [v1.0.0] M07 — Stable Release (33/35 completed locally)

### Performance

- Image Processing Benchmarks
- Large Sprite Sheet Testing
- Animation Playback Optimization
- Memory Usage Audit
- ImageBitmap Resource Cleanup
- Render Cache Optimization
- Thumbnail and List Virtualization
- Worker Lifecycle Optimization

### Reliability

- Storage Quota Testing
- Autosave Recovery Testing
- Database Migration Testing
- Backup and Restore Testing
- Multi-tab Conflict Handling
- Failed Processing Recovery
- Failed Export Recovery

### Security

- Import and Archive Validation Regression Testing
- Content Security Policy
- Dependency Security Audit
- Verify No User Asset Uploads

### Quality Assurance

- Unit Testing
- Integration Testing
- End-to-end Testing
- Visual Regression Testing
- Cross-browser Testing
- Accessibility Testing
- WCAG 2.2 AA Contrast Validation
- Keyboard Navigation Testing
- Responsive Layout Testing

### Release

- Complete README.md
- Complete User Documentation
- Complete Keyboard Shortcut Guide
- Complete CHANGELOG.md
- Review LICENSE

## [v0.5.0] M06 — Public Beta (39/39 completed)

### Animation Playground

- WASD Movement
- Four-direction Movement
- Idle / Walk / Run Switching
- Movement Speed Configuration
- Custom Preview Background

### Advanced Import

- Paste Image from Clipboard
- Animated GIF Import

### Advanced Editing

- Batch Operations
- Multi-select Frames
- Onion Skin
- Custom Pivot Point
- Transparent Area Trimming
- Color Picker
- Eraser Tool
- Restore Erased Pixels
- Per-frame Animation Duration
- Custom Horizontal / Vertical Slice Guides
- Auto-detect Solid Background
- Batch Slicing
- Frame Padding
- Animation Presets

### Advanced Export

- WebP Export
- APNG Export
- Animated WebP Export
- Power-of-two Texture Dimensions
- Maximum Texture Size Configuration
- Group Frames by Action and Direction

### Application Experience

- Keyboard Shortcuts
- Keyboard Shortcut Settings
- Context Menus
- Settings Page
- Storage Management UI
- Default Export Preferences
- Offline Support
- Responsive Layout
- Example Projects
- Landing Page
- About Page
- Getting Started Documentation

## [v0.4.0] M05 — Export System & MVP (34/34 completed)

### Sprite Sheet Builder

- Uniform Grid Layout
- Custom Rows and Columns
- Custom Cell Dimensions
- Padding and Spacing
- Horizontal Strip
- Vertical Strip
- Transparent Background
- Live Sheet Preview
- Output Dimension Validation

### Export Engine

- Implement Export Adapter Interface
- Individual PNG Export
- Sprite Sheet PNG Export
- GIF Export
- ZIP Export
- JSON Metadata Export
- Export Scale Configuration
- Export Naming Configuration
- Export Frame Numbering
- Export Background Configuration
- Export Progress and Cancellation

### Project Portability

- Define `.mindsprite` Project Archive Format
- Implement Project Backup
- Implement Project Restore
- Implement Archive Validation
- Implement Schema Version Validation
- Implement Archive Size and ZIP Bomb Protection
- Implement Project Reference Validation
- Implement Import Conflict Handling

### Export Center

- Format-specific Export Settings
- Output Preview
- Export Summary
- Export Validation
- Download Result
- Export Error Handling

## [v0.3.0] M04 — Animation System (28/28 completed)

### Animation Engine

- Implement Sprite Collections
- Implement Animation Data Model
- Implement Frame References
- Implement Animation Playback Engine
- Implement requestAnimationFrame Playback
- Implement Animation Sequence Validation

### Animation Editor

- Create Multiple Animations
- Rename and Delete Animations
- Animation Timeline
- Drag and Drop Frame Reordering
- Custom Frame Sequence
- Play / Pause / Stop
- Previous / Next Frame
- FPS Configuration (1–60 FPS)
- Loop Playback
- Once Playback
- Ping-pong Playback

### Direction Management

- Single Direction
- Four Directions
- Eight Directions
- Custom Directions
- Action and Direction Assignment

### Animation Preview

- Real-time Animation Preview
- Preview Zoom
- Preview Pan
- Preview Background
- Animation Duration Display
- Frame Counter

## [v0.2.0] M03 — Sprite Processing (37/37 completed)

### Processing Engine

- Implement Independent Image Processing Engine
- Implement Web Worker Runtime
- Implement Processing Job Management
- Implement Progress Tracking
- Implement Job Cancellation
- Implement Image Resource Cleanup

### Sprite Slicer

- Grid Slicing
- Row and Column Configuration
- Custom Frame Dimensions
- Margin and Spacing
- Manual Rectangle Selection
- Resize and Move Slice Regions
- Auto Slice Transparent Regions
- Skip Empty Frames
- Live Slice Preview

### Image Editor

- Crop
- Resize
- Rotate
- Flip Horizontal / Vertical
- Solid Background Removal
- Background Removal Tolerance
- Nearest-neighbor Interpolation
- Smooth Interpolation
- Before / After Preview

### Frame Editor

- Frame Selection
- Frame Reordering
- Duplicate Frame
- Delete Frame
- Frame Canvas Normalization
- Center Alignment
- Bottom Alignment
- Manual X/Y Offset
- Batch Alignment

### History

- Implement Command-based History
- Undo / Redo
- Grouped Operations
- History Memory Limit

## [v0.1.0] M02 — Core Workspace (39/39 completed)

### Storage & Persistence

- Implement Dexie Database
- Implement Database Schema and Migrations (v1 retained; v2 adds project-scoped workspace layouts)
- Implement Repository Layer
- Implement 888 MB Storage Limit
- Implement Browser Quota Validation
- Implement Storage Usage Tracking
- Implement Storage Usage Indicator (Status Bar)
- Implement Clear Project Data
- Implement Autosave (metadata service)
- Implement Project Recovery (durable draft service)

### Project Management

- Implement Project Dashboard
- Create Project
- Project Thumbnail (default image: `public/images/mindsprite*.png`)
- Rename Project
- Duplicate Project
- Delete Project
- Recent Projects
- Project Search and Sorting

### Asset Management

- Import PNG, JPEG and WebP
- Drag and Drop Import
- Multiple File Import
- File Validation (Type and Size)
- Image File Signature Validation
- Image Dimension and Pixel Limit Validation
- Asset Library
- Thumbnail Generation
- Asset Metadata
- Rename, Duplicate and Delete Assets
- Preserve Original Assets

### Workspace

- Implement Shared Workspace Layout
- Implement Project Explorer
- Implement Contextual Toolbar
- Implement Inspector Panel
- Implement Resizable and Collapsible Panels
- Implement Konva Canvas
- Implement Canvas Zoom and Pan
- Implement Checkerboard Background
- Implement Shared Empty / Loading / Error States
- Implement Basic PNG Export

## [v0.0.1] M01 — Project Foundation (13/15 completed locally)

- Initialize React + Vite + TypeScript
- Configure pnpm, ESLint and Prettier
- Setup Tailwind CSS v4
- Setup shadcn/ui and Lucide React
- Implement Monochrome Lime Design Tokens
- Implement Dark / Light / System Themes
- Setup React Router
- Setup Zustand
- Create Application Layout
- Setup Vitest and Playwright
- Create Architecture Documentation
- Create AGENTS.md
- Create Development Guidelines
