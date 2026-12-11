# Mindsprite — Color Palette

## Visual Identity

- Color Palette: Monochrome Lime
- Design Style: Modern Gaming Utility × Professional Creative Tool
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
| Accent Text      | #527A16 |

## Semantic Colors

| Token   | Hex     |
| ------- | ------- |
| Success | #22C55E |
| Warning | #F59E0B |
| Error   | #EF4444 |
| Info    | #60A5FA |

## Editor-specific Colors

| Token             | Hex     |
| ----------------- | ------- |
| Selection         | #B5E853 |
| Slice Region      | #B5E853 |
| Guides            | #38BDF8 |
| Pivot Point       | #F59E0B |
| Invalid Region    | #EF4444 |
| Canvas Background | #181818 |
| Checkerboard A    | #292929 |
| Checkerboard B    | #353535 |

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
- Use darker Lime (#527A16) for accent text in Light Theme.
- Do not rely on color alone to communicate states.
- Support prefers-reduced-motion.
- Validate contrast ratios before production release.
- Test canvas overlays against different sprite colors.

## Design Principles

- Neutral-first, accent-second.
- Canvas and sprite assets are the primary focus.
- Maintain consistent semantic color tokens.
- Separate application colors from editor-specific colors.
- Support theme switching through CSS Variables.
- Keep the interface compact, minimal, and professional.
- Prioritize usability, readability, and visual precision.
