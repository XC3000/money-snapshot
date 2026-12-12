# Paisa — Design Guidelines

This project uses the **Paisa** theme, layout, colour palette, and typography adopted from `/Users/richard/Downloads/project`, powered by Next.js App Router, Tailwind v4, Base UI + shadcn, `next-themes`, `motion`, and Supabase.

---

## 1. Colours & Tokens (`app/globals.css`)

All colours use `oklch` CSS variables defined in `:root` (Light) and `.dark` (Dark) with `@custom-variant dark (&:where(.dark, .dark *));`. **Never hard-code hex values in components.**

Palette: **Neutral ink + Emerald** — base surfaces are **achromatic** (chroma 0) in both themes; the green brand hue (OKLCH **152**) appears only where it carries meaning: primary buttons, active nav, focus rings, "Today" badges.

Colour-science rules used to derive the tokens:
- Pick the hue once in OKLCH (perceptually uniform), then set **lightness from contrast** (white text on light primary needs L ≈ 0.52; dark text on dark primary L ≈ 0.78) and push **chroma to the sRGB gamut edge** at that lightness.
- Semantic colours near the brand must stay ≥ 0.06 ΔE (OKLab) away from it (≈ 3× a just-noticeable difference) — hence **income is mint-teal (hue 178)**, not brand green.
- Never tint neutrals with the brand hue.

- **Light (`:root`)**:
  - Background `oklch(0.985 0 0)`, Card `oklch(1 0 0)`, Foreground `oklch(0.2 0 0)`, Border `oklch(0.92 0 0)`
  - Primary `oklch(0.52 0.135 152)` (≈ `#067e3f`), Income `oklch(0.5 0.09 178)`, Expense `oklch(0.55 0.2 25)`, Gold `oklch(0.78 0.14 78)`
- **Dark (`.dark`)** — **AMOLED black**: page and sidebar are true black `oklch(0 0 0)` (OLED pixels off); raised surfaces are neutral greys stepping up in lightness:
  - Card `oklch(0.17 0 0)`, Popover `oklch(0.22 0 0)`, Muted `oklch(0.24 0 0)`. Keep raised surfaces ≥ L 0.17 to avoid OLED "black smear" while scrolling.
  - Foreground `oklch(0.96 0 0)`, Muted fg `oklch(0.7 0 0)`, Border / Input white at 12% / 16%, sidebar border 10% (it is the only thing separating the sidebar).
  - Primary `oklch(0.78 0.15 152)`, active-nav/secondary `oklch(0.27 0.05 152)`, Income `oklch(0.8 0.115 178)`, Expense `oklch(0.72 0.17 25)`, Gold `oklch(0.82 0.13 80)`
  - Shadows are invisible on black — depth comes from surface lightness, borders and `inset-shadow-edge`. Active segmented-control pills use `bg-popover` so they sit above their track.
- **Rules**:
  - **Primary is the only call-to-action colour.** `Button variant="gold"` is kept as the name of the brand CTA variant and renders `bg-primary`.
  - Gold is a *highlight* only (savings, new-row flash, tips) — never a button.
  - Income / expense colours are semantic only — not decoration.
  - Every text/background pair must meet WCAG AA (4.5:1) in both themes.
  - **Elevation**: raised surfaces (`Card`, popovers, menus, dialogs, sheets) use `inset-shadow-edge` — a faint top highlight that is transparent in light and `--edge` in dark — and floating ones add `dark:shadow-black/40`. Modal overlays are `bg-black/40 dark:bg-black/60`.
  - **Custom category colours** pass through `resolveCategoryColor`, which mixes them toward white by `--cat-lift` (0% light, 25% dark) so dark user-picked hues stay visible. Never render a raw `category.color` directly.
- **Chart / category palette**: `--chart-1..8` + `--cat-9..16` share one lightness (~0.62 light / ~0.75 dark) and capped chroma (≤ 0.17) with evenly spaced hues; `--chart-1` is the brand green, `--chart-6` is indigo (kept as the old brand colour, also used for the 50/30/20 "Needs" slot), `--chart-4` (transfers / accounts) is cyan. Plus `--sidebar*` tokens.

---

## 2. Typography & INR Formatting

Loaded via `next/font/google` in [layout.tsx](file:///Users/richard/Documents/code/money-snapshot/app/layout.tsx):
- **UI**: `Geist` (`--font-sans`)
- **Headings (`h1`, `h2`, `h3`, `.font-heading`)**: `Bricolage Grotesque` (`--font-heading`)
- **Monospace amounts**: `Geist Mono` (`--font-mono`, `.num`) with `tabular-nums`.
- **Indian Rupee formatting**: `Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" })` via [currency.ts](file:///Users/richard/Documents/code/money-snapshot/lib/format/currency.ts), plus compact labels (`₹1.2L`, `₹3.4Cr`) via `formatINRCompact`.

---

## 3. Layout & Shell

- **Desktop (`>=1024px`)**: Sticky `w-64` left sidebar (`bg-sidebar border-r border-sidebar-border`) with ₹ Paisa logo, circular `ThemeToggle`, green `+ Add transaction` CTA (`N` shortcut), 6 nav items (`Dashboard`, `Month view`, `Transactions`, `Budgets`, `Accounts`, `Profile`), and bottom user card.
- **Mobile (`<1024px`)**: Sticky top header (`Logo`, `ThemeToggle`, profile avatar), floating green `+` FAB (`bottom-24 right-5`), and 5-tab bottom bar (`bg-card/95 backdrop-blur`).
- **Auth (`app/(auth)/layout.tsx`)**: Desktop 2-column split with left form column and right full-bleed `bg-primary` panel featuring `/images/auth-still-life.png` and frosted quote card.

---

## 4. Motion & Theme Transitions

- `.press` utility (`active:scale-[0.96]`, `160ms` cubic-bezier) on interactive buttons/cards.
- `.stagger > *` entrance animation (`520ms`, `60ms` stagger).
- `.spring-sheet` (`480ms` spring) + `motion/react` sheets/dialogs (`MotionConfig reducedMotion="user"`).
- `ThemeToggle` uses `document.startViewTransition()` circular reveal (`550ms`) expanding from click coordinates, falling back when unsupported or `prefers-reduced-motion` is enabled.
