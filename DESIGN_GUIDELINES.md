# Money Snapshot — "Vault" Design Guidelines

"Vault" is a dark, tactile, premium design system in the spirit of CRED: layered near-black surfaces, physically pressable `.raised` cards, a restrained champagne-gold accent, confident tabular numbers, and slow, weighty motion.

> **Priority rule:** Keep the theme locked to the tokens and components below and focus engineering time on transaction-entry speed and snapshot accuracy.

---

## 1. Visual Language & Tokens (`app/globals.css`)

All colours, radii, fonts, and easing curves live in `app/globals.css`. **Never hard-code hex values in components** — always reference CSS variables or Tailwind theme utilities (`bg-bg`, `bg-surface-1`, `text-ink`, `text-gold`, etc.).

### Surfaces (layered near-blacks, never pure `#000`)
- `--color-bg`: `#0B0B0D` (app background)
- `--color-surface-1`: `#141417` (cards, bottom bar, sheet)
- `--color-surface-2`: `#1C1C20` (raised / hover / loading skeletons)
- `--color-surface-3`: `#26262B` (inputs, chips, icon circles)
- `--color-line`: `#2A2A30` (hairline borders)

### Ink & Contrast
- `--color-ink`: `#F4F2EE` (primary warm white, never pure `#FFF`)
- `--color-ink-2`: `#A3A1A8` (secondary body copy, paise)
- `--color-ink-3`: `#6B6970` (uppercase labels, metadata captions)

### Accent & Money Semantics
- `--color-gold`: `#D9B97A`, `--color-gold-soft`: `#D9B97A1F`
  - **Max 1–2 gold elements per screen**: the primary CTA and at most one highlight (e.g. active chip or brief save glow). Never use gold for body text.
- `--color-in`: `#5FD39A` (income / positive delta)
- `--color-out`: `#F07A6A` (spend / negative delta)
- `--color-warn`: `#E8B45A`
  - **Green and red appear only on money amounts and delta arrows**, never on card backgrounds, button fills, or category icons.

### Elevation & Spacing
- `.raised`: `linear-gradient(145deg, #18181C, #111114)` with dual shadow + subtle top inset highlight + `1px solid var(--color-line)`.
- `.pressed`: inset physical press shadow applied on active press.
- **No Tailwind drop-shadow presets** and **no gradients other than `.raised`**.
- **Spacing**: `24px` (`p-6`) card padding, `16px` (`gap-4`) gaps, `20px` (`px-5`) mobile screen margins.
- **Radii**: `--radius-card: 24px`, `--radius-btn: 16px`, `--radius-chip: 999px`.

---

## 2. Typography & INR Formatting

Fonts are loaded via `next/font/google` in `app/layout.tsx`:
- **Display** (`font-display`): `Instrument Serif` — hero balance (`56px / 60px`) and page titles.
- **Sans** (`font-sans`): `Geist` — section titles (`20px / 28px`, medium) and body (`15px / 22px`).
- **Mono** (`font-mono` / `.num`): `Geist Mono` with `font-variant-numeric: tabular-nums` — every currency amount and numeric input.
- **Labels** (`.vault-label`): `12px / 16px`, uppercase, `0.08em` letter-spacing, `--color-ink-3`.

### Indian Rupee Formatting (`lib/format.ts`, `components/ui/money-amount.tsx`)
- Format all currency with `Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" })` so lakh/crore grouping is exact.
- Render the paise suffix smaller (`0.72em`) in `--color-ink-2`.

---

## 3. Motion (`motion/react`, `lib/motion.ts`)

Use the `motion` package (`motion/react`), wrapped in `<MotionConfig reducedMotion="user">` inside `AppShell`.

| Moment | Behaviour |
| --- | --- |
| Net-worth on load | Counts up from `0` over `900ms` with `[0.22, 1, 0.36, 1]` (`tabular-nums` prevents layout shift) |
| Pressable buttons & cards | `whileTap={{ scale: 0.97 }}` + `.pressed` shadow, spring back (`stiffness: 400, damping: 25`) |
| Dashboard cards & lists | Fade + `12px` rise, `400ms` each, staggered `60ms` apart |
| Bottom sheets | Slide up from bottom with spring (`stiffness: 300, damping: 30`) and `40%` `--color-bg` backdrop blur |
| Saving a transaction | Amount briefly glows `--color-gold` (`300ms`), then new row slides in from top |
| Charts | Lines draw left-to-right over `800ms`, once per visit (not on every data update) |
| `prefers-reduced-motion` | Replace motion with a plain `150ms` opacity fade |

---

## 4. UI Primitives & Core Components

- **Base UI + shadcn (`base-nova`)**: `components/ui/*` uses `@base-ui/react`. Use Base UI's `render` prop (and `nativeButton={false}` when rendering `<Link>`) instead of Radix `asChild`.
- **Core Vault components** in `components/ui/`:
  - `AppShell` (`components/ui/app-shell.tsx`) — mobile-first shell + 5-item bottom bar with centered raised gold Add button.
  - `NetWorthCard` (`components/ui/net-worth-card.tsx`) — hero INR balance count-up + monthly delta.
  - `TransactionRow` (`components/ui/transaction-row.tsx`) — `surface-3` category icon circle, title, date in `ink-3`, right-aligned `MoneyAmount`.
  - `AddTransactionSheet` (`components/ui/add-transaction-sheet.tsx`) — Base UI Dialog bottom sheet with large display-font amount input, expense/income toggle, category chips, date, note, and gold Save button.
  - `EmptyState` (`components/ui/empty-state.tsx`) — concise copy + single gold CTA.
  - `MoneyAmount` (`components/ui/money-amount.tsx`) & `Skeleton` (`components/ui/skeleton.tsx`).

---

## 5. Quality & Accessibility Bar

- Maintain `>= 4.5:1` contrast for readable text (`--color-ink` and `--color-ink-2` on `--color-surface-1`).
- Keep visible `--color-gold` focus rings (`:focus-visible`).
- Every icon-only button **must** have an explicit `aria-label`.
- Use `.vault-skeleton` (`Skeleton`) in `--color-surface-2` for loading states — **never spinners**.
