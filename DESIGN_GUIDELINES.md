# Paisa — Design Guidelines

This project uses the **Paisa** theme, layout, colour palette, and typography adopted from `/Users/richard/Downloads/project`, powered by Next.js App Router, Tailwind v4, Base UI + shadcn, `next-themes`, `motion`, and Supabase.

---

## 1. Colours & Tokens (`app/globals.css`)

All colours use `oklch` CSS variables defined in `:root` (Light) and `.dark` (Dark) with `@custom-variant dark (&:where(.dark, .dark *));`. **Never hard-code hex values in components.**

Palette: **Ink + Indigo** — near-neutral cool greys (hue ~275, chroma ≤ 0.006) with a single indigo brand colour.

- **Light (`:root`)**:
  - Background `oklch(0.985 0.003 275)`, Card `oklch(1 0 0)`, Foreground `oklch(0.2 0.015 275)`
  - Primary indigo `oklch(0.51 0.22 277)`, Income `oklch(0.53 0.14 155)`, Expense `oklch(0.58 0.21 25)`, Gold `oklch(0.78 0.14 78)`
- **Dark (`.dark`)**:
  - Background `oklch(0.145 0.006 275)`, Card `oklch(0.185 0.007 275)`, Foreground `oklch(0.96 0.005 275)`
  - Primary indigo `oklch(0.7 0.17 280)`, Income `oklch(0.76 0.16 155)`, Expense `oklch(0.7 0.18 25)`, Gold `oklch(0.82 0.13 80)`
- **Rules**:
  - **Primary is the only call-to-action colour.** `Button variant="gold"` is kept as the name of the brand CTA variant and renders `bg-primary`.
  - Gold is a *highlight* only (savings, new-row flash, tips) — never a button.
  - Income / expense colours are semantic only — not decoration.
  - Every text/background pair must meet WCAG AA (4.5:1) in both themes.
- **Chart / category palette**: `--chart-1..8` + `--cat-9..16` share one lightness (~0.62 light / ~0.75 dark) and capped chroma (≤ 0.17) with evenly spaced hues; `--chart-1` is the brand indigo, `--chart-4` (transfers / accounts) is cyan. Plus `--sidebar*` tokens.

---

## 2. Typography & INR Formatting

Loaded via `next/font/google` in [layout.tsx](file:///Users/richard/Documents/code/money-snapshot/app/layout.tsx):
- **UI**: `Geist` (`--font-sans`)
- **Headings (`h1`, `h2`, `h3`, `.font-heading`)**: `Bricolage Grotesque` (`--font-heading`)
- **Monospace amounts**: `Geist Mono` (`--font-mono`, `.num`) with `tabular-nums`.
- **Indian Rupee formatting**: `Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" })` via [currency.ts](file:///Users/richard/Documents/code/money-snapshot/lib/format/currency.ts), plus compact labels (`₹1.2L`, `₹3.4Cr`) via `formatINRCompact`.

---

## 3. Layout & Shell

- **Desktop (`>=1024px`)**: Sticky `w-64` left sidebar (`bg-sidebar border-r border-sidebar-border`) with ₹ Paisa logo, circular `ThemeToggle`, indigo `+ Add transaction` CTA (`N` shortcut), 6 nav items (`Dashboard`, `Month view`, `Transactions`, `Budgets`, `Accounts`, `Profile`), and bottom user card.
- **Mobile (`<1024px`)**: Sticky top header (`Logo`, `ThemeToggle`, profile avatar), floating indigo `+` FAB (`bottom-24 right-5`), and 5-tab bottom bar (`bg-card/95 backdrop-blur`).
- **Auth (`app/(auth)/layout.tsx`)**: Desktop 2-column split with left form column and right full-bleed `bg-primary` panel featuring `/images/auth-still-life.png` and frosted quote card.

---

## 4. Motion & Theme Transitions

- `.press` utility (`active:scale-[0.96]`, `160ms` cubic-bezier) on interactive buttons/cards.
- `.stagger > *` entrance animation (`520ms`, `60ms` stagger).
- `.spring-sheet` (`480ms` spring) + `motion/react` sheets/dialogs (`MotionConfig reducedMotion="user"`).
- `ThemeToggle` uses `document.startViewTransition()` circular reveal (`550ms`) expanding from click coordinates, falling back when unsupported or `prefers-reduced-motion` is enabled.
