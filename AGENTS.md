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
- **Current State:** Planning and design assets only. Application source code, dependency manifests, lockfiles, automated tests, and build/CI configuration are not present yet. Roadmap features and README feature descriptions are not evidence of completed implementation.
- **Planned Core Workflow:** Import → Slice → Refine → Organize → Animate → Export.
- **Planned MVP (v0.4.0):** Project and asset management, local persistence, shared editor workspace, grid/manual/auto slicing, basic image editing and background removal, frame alignment, undo/redo, animation and directions, sprite sheet generation, PNG/GIF/ZIP/JSON export, and project backup/restore.
- **Outside MVP:** AI image generation, local AI background removal, cloud sync, authentication, collaboration, marketplace, advanced drawing, skeletal animation, 3D assets, animation state machines, advanced atlas packing, engine-specific exporters, and a full mobile editor.
- **Requirements:** [docs/requirement/REQUIREMENTS.md](docs/requirement/REQUIREMENTS.md)
- **Implementation Plan:** [docs/requirement/PLAN.md](docs/requirement/PLAN.md)
- **Design Reference:** [docs/design-system/colors.md](docs/design-system/colors.md)

Follow the incremental vertical-slice roadmap: foundation → core workspace → sprite processing → animation → MVP export/backup → public beta → stable release. Check the relevant PLAN.md milestone exit criteria and the REQUIREMENTS.md MVP Acceptance Criteria before implementing a feature; do not pull later features into the current scope without approval.

## Tech Stack

The following stack is specified in the requirements and plan, but is not installed or configured in this repository yet. A planned dependency does not bypass the Dependency Rules.

- **Language & Frontend:** TypeScript, React, Vite, and React Router; static browser application with no backend.
- **UI & Styling:** Tailwind CSS v4, shadcn/ui with Radix UI, and Lucide React.
- **State Management:** Feature-based Zustand stores for application/editor session state.
- **Rendering & Processing:** Konva.js + React Konva for canvas interaction; native Canvas API and ImageData for image processing; Web Workers and OffscreenCanvas with feature detection and fallbacks.
- **Persistence:** IndexedDB + Dexie.js for project data and image Blobs.
- **Validation & Interaction:** Zod and dnd-kit.
- **Playback & Export:** Custom requestAnimationFrame playback, native Canvas PNG export, gifenc for GIF, and fflate for ZIP/project archives.
- **Authentication & External APIs:** None; user assets and project data stay on the user's device.
- **Testing & Tooling:** Vitest, Testing Library, Playwright, ESLint, and Prettier.
- **Package Manager:** pnpm, planned for the foundation milestone.
- **Deployment & CI:** GitHub Pages for static hosting and GitHub Actions for CI/CD are planned. No deployment configuration exists yet.
- **Later/Evaluation:** Offline/PWA support is planned for public beta; OPFS and PixiJS are evaluation items, not baseline dependencies.

## Commands

No install, development, build, test, lint, format, or deployment commands are currently configured. After foundation setup, document only commands verified against the actual package scripts and configuration; do not assume script names from the planned tooling.

- Use existing project scripts, tooling, package manager, and lockfile conventions.
- Respect project-specific testing and command restrictions.
- Do not deploy, publish, or run destructive commands without explicit approval, subject to the stricter Git Rules below.

## Project Structure

Existing project content:

```text
mindsprite/
  .gitignore                # Git ignore rules
  AGENTS.md                 # Shared agent instructions
  README.md                 # Product overview
  LICENSE                   # MIT license
  docs/
    requirement/
      REQUIREMENTS.md       # Product, technical, architecture, UX requirements, and MVP acceptance criteria
      PLAN.md               # Roadmap, milestones, exit criteria, and testing strategy
      image/REQUIREMENTS/   # Embedded requirement illustrations
    design-system/
      colors.md             # Monochrome Lime palette and design guidelines
  public/images/            # Existing brand images
```

Planned application boundaries from REQUIREMENTS.md (not created yet):

- `src/app/`: Providers, router, and layouts.
- `src/pages/`: Landing, dashboard, workspace, and settings screens.
- `src/features/`: Projects, assets, slicer, image editor, frame editor, animation, playground, sprite builder, export, and storage.
- `src/core/`: Domain models and independent canvas, image, sprite, animation, atlas, export, and history engines.
- `src/infrastructure/`: Database, repositories, workers, and browser integration.
- `src/shared/` and `src/styles/`: Shared components/utilities and application styles.
- `tests/`: Fixtures, integration tests, end-to-end tests, and benchmarks.

Create only directories needed for approved work. Use the actual documentation path `docs/requirement/`; the illustrative requirements tree uses `docs/requirements/`, which does not exist.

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

These rules describe the intended implementation, not existing modules:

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

No test runner, fixtures, or automated checks are configured yet. PLAN.md defines the intended strategy below; it does not establish that these checks currently exist or replace the approval and UI-only restrictions above.

- Prioritize deterministic unit tests for critical image processing, slicing, alignment, animation timing, storage calculations, validation, export metadata, and history commands.
- Planned integration coverage includes database/repositories, persistence, imports, worker communication, processing/export pipelines, and backup/restore.
- Planned end-to-end coverage follows the import-to-export workflow, project restore, and storage-limit handling. Performance validation covers large images, batch processing, playback, memory, persistence, encoding, and cleanup.
- Use deterministic image fixtures and regression coverage for confirmed behavioral bugs when test changes are approved. Hand off manual verification where appropriate and report what remains unverified.
- PLAN.md calls for a complete suite before milestone releases; routine work remains subject to targeted testing and the full-suite restrictions above. Builds are not routine validation for documentation changes.

Until a testing policy is established, ask before adding or updating automated tests or running tests that may affect external systems or data. Use safe, permitted local validation where available.

## Documentation &amp; Progress Tracking

- Keep affected documentation consistent with implementation when behavior, interfaces, architecture, or configuration changes.
- Follow existing progress tracking and completion-log conventions, if applicable.
- Do not create unnecessary documentation files or invent progress tracking requirements.

### Project Documentation Policy

- Use REQUIREMENTS.md for feature scope, architecture intent, UX, and proposed limits; use PLAN.md for milestone sequencing, exit criteria, and the Definition of Done; use colors.md for palette and theme guidance.
- Keep planned, implemented, and verified status distinct. Update affected milestone checkboxes only when the corresponding work is complete and supported by evidence; do not mark the full foundation milestone complete merely because AGENTS.md exists.
- The requirements list proposed ADRs and design documents; these are not existing files. Create architecture/decision records only when required by the approved work, rather than generating the entire planned documentation tree.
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

## Task Completion

After completing an implementation task:

- Summarize what changed and list important files affected.
- Report verification results, including failed or skipped checks and reasons.
- Mention unresolved issues, limitations, follow-up work, and significant assumptions or decisions.
- Suggest one concise Git commit message when code or other repository changes were made, following Git Rules. Do not commit automatically.

Subagents spawned by Superpowers must report their results to the parent agent without suggesting a Git commit message. The parent agent is responsible for reviewing the combined changes and providing the final summary, verification results, and suggested commit message.
