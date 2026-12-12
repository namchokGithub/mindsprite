# Mindsprite — Color Palette

## Visual Identity

- Color Palette: Monochrome Lime
- Design Style: Modern Professional / Minimal
- Visual Identity: Creative Developer Tool
- Default Theme: Dark
- Supported Themes: Dark / Light / System
- UI Density: Compact
- Typography: Inter + JetBrains Mono
- Component Library: shadcn/ui
- Icon Library: Lucide React
- Mascot: Lime Pixel Slime
- Tagline: Slice. Animate. Export.

## Brand Colors

| Token              | Hex     |
| ------------------ | ------- |
| Primary            | #B5E853 |
| Primary Hover      | #D9F99D |
| Primary Active     | #96C93D |
| Primary Foreground | #141414 |

## Dark Theme

| Token            | Hex     |
| ---------------- | ------- |
| Background       | #141414 |
| Surface          | #202020 |
| Surface Elevated | #303030 |
| Border           | #383838 |
| Foreground       | #F5F5F5 |
| Muted Foreground | #A3A3A3 |

## Light Theme

| Token            | Hex     |
| ---------------- | ------- |
| Background       | #F5F5F5 |
| Surface          | #FFFFFF |
| Surface Elevated | #EAEAEA |
| Border           | #D4D4D4 |
| Foreground       | #171717 |
| Muted Foreground | #666666 |
| Accent Text      | #466914 |

## Semantic Colors

| Token   | CSS Variable    | Hex     |
| ------- | --------------- | ------- |
| Success | `--success`     | #22C55E |
| Warning | `--warning`     | #F59E0B |
| Error (Light) | `--destructive` | #B91C1C |
| Error (Dark) | `--destructive` | #F87171 |
| Info    | `--info`        | #60A5FA |
| Ring (Light) | `--ring` | #648E1C |
| Ring (Dark) | `--ring` | #B5E853 |
| Input boundary (Light) | `--input` | #858585 |
| Input boundary (Dark) | `--input` | #808080 |

## Editor-specific Colors

| Token             | CSS Variable             | Hex     |
| ----------------- | ------------------------ | ------- |
| Selection         | `--editor-selection`     | #B5E853 |
| Slice Region      | `--editor-slice-border`  | #B5E853 |
| Guides            | `--editor-guide`         | #38BDF8 |
| Grid              | `--editor-grid`          | #4A4A4A |
| Pivot Point       | `--editor-pivot`         | #F59E0B |
| Invalid Region    | `--editor-invalid`       | #EF4444 |
| Canvas Background | `--canvas-background`    | #181818 |
| Checkerboard A    | `--canvas-checker-dark`  | #292929 |
| Checkerboard B    | `--canvas-checker-light` | #353535 |

## Color Usage Ratio

- 80% Neutral Surfaces
- 15% Secondary & Foreground
- 5% Lime Accent

## Color Usage Guidelines

Use Lime Accent for:

- Primary Buttons
- Active Tools
- Selected Frames
- Active Navigation
- Selection Borders
- Focus Rings
- Progress Indicators
- Brand Identity

Avoid:

- Large Lime-colored backgrounds
- Excessive gradients
- Unnecessary decorative colors
- Colored shadows and glow effects
- Using accent colors for general body text
- UI colors that distract from sprite assets

## Accessibility

- Target WCAG 2.2 AA.
- Use dark foreground (#141414) on Lime buttons.
- Use darker Lime (#466914) for accent text in Light Theme.
- Do not rely on color alone to communicate states.
- Support prefers-reduced-motion.
- Validate contrast ratios before production release. M07 adjusts semantic text/focus/input colors while preserving the brand palette and decorative borders; see the release QA report for measured pairs and scope.
- Test canvas overlays against different sprite colors.

## Design Principles

- Neutral-first, accent-second.
- Canvas and sprite assets are the primary focus.
- Maintain consistent semantic color tokens.
- Separate application colors from editor-specific colors.
- Support theme switching through CSS Variables.
- Keep the interface compact, minimal, and professional.
- Prioritize usability, readability, and visual precision.
