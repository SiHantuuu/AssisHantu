# DESIGN.md: AssistHantu

## Design Read
Reading this as: private personal finance, investment, calendar, and career productivity PWA for daily mobile and desktop use, in a calm Notion-inspired minimalist editorial style (explicitly requested by owner), dial **ENERGY 1 / RHYTHM 2 / MOTION 1**.

Dial: ENERGY 1 / RHYTHM 2 / MOTION 1

## Visual Direction
- **Identity:** Calm, paper-and-ink personal workspace inspired by Notion's clarity and structural restraint. Content and numbers take precedence over chrome.
- **Identity Motif:** Warm neutral surfaces (`#FFFFFF` / `#F7F7F5` in light, `#191919` / `#202020` in dark), 1px hairline dividers, crisp `tabular-nums` financial metrics, and flat cards without decorative glows or blur orbs.
- **Themes:** Both Dark Mode (default) and Light Mode are first-class citizens and must pass WCAG AA in every component.

## Color Tokens (WCAG AA Verified via `contrast-check.py`)

| Token | Light Mode | Dark Mode | Purpose & Verified Contrast |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#FFFFFF` | `#191919` | Primary workspace canvas |
| `--bg-surface` | `#F7F7F5` | `#202020` | Sidebar, grouped sections, secondary panels |
| `--bg-elevated` | `#FFFFFF` | `#252525` | Cards, modals, dropdowns |
| `--border-subtle` | `#E9E9E7` | `#2F2F2F` | Hairline container and row dividers |
| `--border-strong` | `#D4D4D0` | `#404040` | Input borders and hover edges |
| `--text-primary` | `#1F1F1F` | `#ECECEC` | Primary copy & headings (16.48:1 light / 14.88:1 dark) |
| `--text-secondary` | `#5C5C57` | `#9B9B97` | Metadata & labels (6.72:1 light / 5.84:1 dark) |
| `--accent` | `#2563EB` | `#2563EB` | Primary CTA fill with `#FFFFFF` text (5.17:1) |
| `--accent-text` | `#2563EB` | `#60A5FA` | Active links & markers (5.17:1 light / 6.41:1 dark) |
| `--semantic-pos` | `#047857` | `#34D399` | Income / gain (5.48:1 light / 8.48:1 dark) |
| `--semantic-neg` | `#E11D48` | `#FB7185` | Expense / loss / error (4.70:1 light / 6.05:1 dark) |
| `--semantic-warn` | `#B45309` | `#FBBF24` | Warnings / limits (5.02:1 light / 9.76:1 dark) |

### Accent Discipline
- Use `--accent` (`#2563EB` / `#60A5FA`) strictly for primary CTA buttons, active navigation state, and keyboard focus rings.
- Secondary tags, filters, and neutral badges use stone/neutral fills (`--bg-surface` with `--border-subtle`) instead of repeating the accent color.

## Typography
- **Font Family:** System UI sans (`-apple-system, BlinkMacSystemFont, "Segoe UI", "Inter", sans-serif`) for native iOS/desktop legibility and zero web-font layout shift.
- **Scale:** Clear hierarchy with `h1` (`24px` / `font-semibold tracking-tight`), section headings (`14px` / `font-semibold`), body (`14px`), and compact metadata (`12px`, never smaller than `11px`).
- **Numbers:** `tabular-nums` on every monetary figure, stock price, percentage, and date countdown.

## Radius, Elevation & Motion
- **Radius Scale:** `8px` (`rounded-lg`) for buttons, inputs, and chips; `12px` (`rounded-xl`) for cards and panels; `16px` (`rounded-t-2xl` / `rounded-xl`) for sheets and dialogs. Avoid pill-shaping every element.
- **Elevation:** Cards sit flat on the canvas with hairline borders. Shadow is reserved only for floating overlays (Modal, Bottom Sheet, Mobile FAB).
- **Glassmorphism Cap:** `backdrop-blur` is restricted to 1 element only (Modal backdrop overlay). Top bars, bottom nav, cards, and sticky panels remain solid surfaces.
- **Motion (Dial 1):** Subtle hover/active color transitions and brief modal enter/exit only; all non-essential transitions and animations stop under `prefers-reduced-motion: reduce`.

## Accessibility & Mobile Standards
- Viewport allows user zoom (`width=device-width, initial-scale=1.0, viewport-fit=cover`).
- Base CSS sets `cursor: pointer` on enabled interactive controls, `cursor: not-allowed` on disabled controls, and a high-contrast `:focus-visible` outline (`2px solid var(--accent-text)`).
- Mobile interactive targets meet a minimum `44x44px` touch area with spacing between adjacent buttons.
- Every modal uses `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, Escape-to-close, and returns focus on close.
