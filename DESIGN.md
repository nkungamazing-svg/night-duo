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

## Do not
- Add violet/lavender gradients outside the violet preset.
- Hardcode gold or amber hex values in new components.
- Add a new font, radius scale, button style or card style without updating this file.
