# Paisa — Design Guidelines

This project uses the **Paisa** theme, layout, colour palette, and typography adopted from `/Users/richard/Downloads/project`, powered by Next.js App Router, Tailwind v4, Base UI + shadcn, `next-themes`, `motion`, and Supabase.

---

## 1. Colours & Tokens (`app/globals.css`)

All colours use `oklch` CSS variables defined in `:root` (Light) and `.dark` (Dark) with `@custom-variant dark (&:where(.dark, .dark *));`. **Never hard-code hex values in components.**

- **Light (`:root`)**:
  - Background `oklch(0.975 0.008 155)`, Card `oklch(0.995 0.003 155)`, Foreground `oklch(0.22 0.025 195)`
  - Primary emerald `oklch(0.44 0.095 168)`, Gold `oklch(0.8 0.15 80)`, Income `oklch(0.5 0.11 165)`, Expense `oklch(0.6 0.19 30)`
- **Dark (`.dark`)**:
  - Background `oklch(0.17 0.014 205)`, Card `oklch(0.21 0.016 205)`, Foreground `oklch(0.95 0.01 155)`
  - Primary emerald `oklch(0.76 0.13 165)`, Gold `oklch(0.82 0.15 82)`, Income `oklch(0.78 0.13 165)`, Expense `oklch(0.72 0.16 32)`
- **Chart palette**: `--chart-1` through `--chart-8` + `--sidebar*` tokens.

---

## 2. Typography & INR Formatting

Loaded via `next/font/google` in [layout.tsx](file:///Users/richard/Documents/code/money-snapshot/app/layout.tsx):
- **UI**: `Geist` (`--font-sans`)
- **Headings (`h1`, `h2`, `h3`, `.font-heading`)**: `Bricolage Grotesque` (`--font-heading`)
- **Monospace amounts**: `Geist Mono` (`--font-mono`, `.num`) with `tabular-nums`.
- **Indian Rupee formatting**: `Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" })` via [currency.ts](file:///Users/richard/Documents/code/money-snapshot/lib/format/currency.ts), plus compact labels (`₹1.2L`, `₹3.4Cr`) via `formatINRCompact`.

---

## 3. Layout & Shell

- **Desktop (`>=1024px`)**: Sticky `w-64` left sidebar (`bg-sidebar border-r border-sidebar-border`) with ₹ Paisa logo, circular `ThemeToggle`, gold `+ Add transaction` CTA (`N` shortcut), 6 nav items (`Dashboard`, `Month view`, `Transactions`, `Budgets`, `Accounts`, `Profile`), and bottom user card.
- **Mobile (`<1024px`)**: Sticky top header (`Logo`, `ThemeToggle`, profile avatar), floating gold `+` FAB (`bottom-24 right-5`), and 5-tab bottom bar (`bg-card/95 backdrop-blur`).
- **Auth (`app/(auth)/layout.tsx`)**: Desktop 2-column split with left form column and right full-bleed `bg-primary` panel featuring `/images/auth-still-life.png` and frosted quote card.

---

## 4. Motion & Theme Transitions

- `.press` utility (`active:scale-[0.96]`, `160ms` cubic-bezier) on interactive buttons/cards.
- `.stagger > *` entrance animation (`520ms`, `60ms` stagger).
- `.spring-sheet` (`480ms` spring) + `motion/react` sheets/dialogs (`MotionConfig reducedMotion="user"`).
- `ThemeToggle` uses `document.startViewTransition()` circular reveal (`550ms`) expanding from click coordinates, falling back when unsupported or `prefers-reduced-motion` is enabled.
