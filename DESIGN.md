# NightCamp Dual — Design System

Source of truth for the app UI (not the game page). Tokens live in `styles.css`;
theme presets live in `lib/theme.js` and are injected as CSS variables at runtime.
Mode: **Operate** — scanability and consistency beat expression.

## Color tokens
| Token | Default | Use |
|---|---|---|
| `--bg` | `#080a0f` | App background |
| `--panel` | `#10141c` | Cards, bars |
| `--panel-2` | `#141926` | Raised rows, inputs |
| `--border` | `#1f2637` | 1px dividers |
| `--text` | `#e9edf7` | Primary text |
| `--muted` | `#8b95ab` | Secondary text (6.1:1 on panel) |
| `--dim` | `#77839b` | Tertiary text (4.8:1 on panel) |
| `--accent` | `#6d5efc` | Primary action, focus, active tab |
| `--accent-2` | `#22d3ee` | Secondary highlight, telemetry head |
| `--gold` | `#ffd184` | Headings, labels, brand warmth — themed |
| `--good` / `--warn` / `--danger` / `--sleep` | `#3ddc97` / `#ffb020` / `#ff5d73` / `#a78bfa` | Status only |

**Theming:** switching a theme sets `--accent`, `--accent-2`, `--accent-3`,
`--gold`, and their `-rgb` variants on `<html>` for `file://` app windows only.
Gold must never be hardcoded in new CSS; use `var(--gold)` so all five themes
(violet, cyan, emerald, rose, amber) affect tabs, headings, chips and borders.

Contrast rules: body text ≥ 4.5:1 on `--bg`/`--panel`; status colors only on dark
surfaces; never use color alone to convey state (pair with icon/label).

## Typography
- UI stack: `Mitr`, `Segoe UI`, sans-serif; display accents: `Baloo 2`, `Lilita One` (main window only).
- Scale: 12px labels/chips, 13px body in cards, 15–18px section titles, 22px dialog titles.
- Smallest allowed text is 11px and only for dense chrome (tab counts, badges).
- Thai text needs `line-height` ≥ 1.5 in paragraphs; avoid all-caps for Thai.

## Spacing and shape
- Base unit 4px; common gaps 4 / 6 / 8 / 12 / 16.
- Top bar height `--topbar-h: 42px`; slot header 24–32px.
- Radius: 6px chips, 9–10px cards/inputs, 14–18px dialogs.
- Elevation: one soft shadow for floating tool windows and dialogs; no nested cards.

## Surfaces and components
- **Top bar:** brand, workspace tabs, screen chips, tool menu, Night Mode toggle.
- **Slot:** header (name, RAM, status, menu), game view, sleep overlay, error state with retry.
- **Night Mode:** summary cards per screen with telemetry stats and capture toggle.
- **Tool window:** draggable header, resize handles on all edges, close button.
- **Dialog/overlay:** dimmed backdrop, single card, one primary action.
- **Toast:** short, bottom, auto-dismiss; errors persist longer.
- Buttons: one primary style per view; icon-only buttons require `aria-label`/`title`.
- Icons: inline SVG sprite for chrome; emoji only for game-flavored content and status.

## Motion
- 120–180ms for hover/press; 200–260ms for panel/dialog entrance.
- No infinite decorative animation in Night Mode; all transitions disabled there.
- Honor `prefers-reduced-motion: reduce` (already global).

## Accessibility
- Keyboard: every interactive control reachable by Tab; visible `:focus-visible` ring.
- Dialogs use `role="dialog"`/`aria-modal`, close on Escape and backdrop click.
- Icon-only controls need an accessible name; status text needs a text label.
- Minimum hit target 28×28 in dense chrome, 36×36 for primary actions (desktop).
- Contrast checked for `--text`, `--muted`, `--dim`, `--gold` against `--bg`/`--panel`.

## Copy
- Thai-first, plain, no marketing voice. Buttons are verbs ("เปิดจอ", "บันทึก", "เริ่มเลย").
- Version numbers always come from `app.getVersion()` — never hardcode them.
- Telemetry wording must say "อ่านอย่างเดียว" and that it is auto-enabled for Rich Presence.

## MR.Camp helper panel (injected into the game page)
The helper runs inside the game's own page, so it cannot read the theme variables set on
the app window. It keeps a fixed copy of the palette below, scoped to `.settings`.

| Token | Value | Use |
|---|---|---|
| `--dash-bg` | `#080a0f` | Panel background, input fields |
| `--dash-panel` | `#10141c` | Top bar, bottom tabs |
| `--dash-panel-2` | `#141926` | Rows, secondary buttons |
| `--dash-line` / `--dash-line-soft` | `#1f2637` / `#171d29` | 1px borders |
| `--dash-ink` / `--dash-muted` / `--dash-faint` | `#e9edf7` / `#ccd7e8` / `#c0cce0` | Text steps (≥4.7:1 on frosted glass over white; ≥12.2:1 on `--dash-bg`) |
| `--dash-gold` | `#ffd184` | Primary action, active tab, checked box, focus ring |
| `--dash-green` / `--dash-red` | `#3ddc97` / `#ff5d73` | Run state, double-boss warning only |

Panel-specific rules:
- Surface: frosted glass — translucent dark-blue gradient (alpha 0.62→0.72) with `backdrop-filter: blur(22px) saturate(160%) brightness(.62)`, a 1px light edge and a soft inset highlight. Keep rows, fields and status boxes opaque so text stays readable; fall back to the opaque `--dash-bg` when backdrop-filter is unsupported or reduced transparency is requested.
- Structure: status top bar, scrolling content, fixed bottom tabs. One border per box.
- Radii: 9px rows and cards, 8px inputs and icon buttons, 16px dialogs, 10px panel.
- Type: 13px body, 12px labels and status, 14px panel title, `line-height` 1.5.
- Hit targets: 34px tabs, 42px primary action, 32px rows, 28px chrome buttons.
- Motion 140ms for hover, 240ms for the fold and unfold.

## Do not
- Add violet/lavender gradients outside the violet preset.
- Hardcode gold or amber hex values in new components.
- Add a new font, radius scale, button style or card style without updating this file.
