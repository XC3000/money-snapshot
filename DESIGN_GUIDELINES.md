# Money Snapshot — "Vault" Design Guidelines

"Vault" is a tactile, premium design system in the spirit of CRED, supporting both **Light** and **Dark** themes via CSS variables in [globals.css](file:///Users/richard/Documents/code/money-snapshot/app/globals.css): layered surfaces, physically pressable `.raised` cards, a restrained gold accent, confident tabular numbers, and slow, weighty motion.

> **Priority rule:** Keep the theme locked to the tokens and components below and focus engineering time on transaction-entry speed and snapshot accuracy.

---

## 1. Visual Language & Tokens (`app/globals.css`)

All colours, radii, fonts, and easing curves live in `app/globals.css` under `:root` (Light) and `.dark` (Dark), with `@custom-variant dark (&:where(.dark, .dark *));`. **Never hard-code hex values in components** — always reference CSS variables or Tailwind theme utilities (`bg-bg`, `bg-surface-1`, `text-ink`, `text-gold`, etc.).

### Surfaces
- **Dark (`.dark`)**: `--color-bg: #0B0B0D`, `--color-surface-1: #141417`, `--color-surface-2: #1C1C20`, `--color-surface-3: #26262B`, `--color-line: #2A2A30`
- **Light (`:root`)**: `--color-bg: #EEEBE5`, `--color-surface-1: #F6F4F0`, `--color-surface-2: #FFFFFF`, `--color-surface-3: #E4E0D8`, `--color-line: #DAD5CC`

### Ink & Contrast (`>= 4.5:1` across both themes)
- **Dark**: `--color-ink: #F4F2EE`, `--color-ink-2: #A3A1A8`, `--color-ink-3: #6B6970`
- **Light**: `--color-ink: #17161A`, `--color-ink-2: #55535A`, `--color-ink-3: #8A8790`
- Use `--color-ink` and `--color-ink-2` for all readable text/labels so every text/background pair passes `>= 4.5:1`.

### Accent & Money Semantics
- **Gold**: `#D9B97A` (dark) / `#A8843F` (light) with `--primary-foreground` `#0B0B0D` (dark) / `#17161A` (light) for `>= 4.5:1` CTA contrast.
  - **Max 1–2 gold elements per screen**: primary CTA and at most one highlight. Never use gold for body text.
- **Money semantics**: `--color-in` (`#5FD39A` dark / `#1F9D62` light), `--color-out` (`#F07A6A` dark / `#D2513F` light), `--color-warn` (`#E8B45A` dark / `#B7801F` light).
  - **Green and red appear only on money amounts and delta indicators**, never on backgrounds or icons.

### Elevation & Theme Switching
- `.raised` and `.pressed` have both Light (`6px 6px 16px #D3CEC4, -6px -6px 16px #FFFFFF`) and Dark (`6px 6px 16px #050506, -4px -4px 12px #1F1F24`) soft-shadow rules.
- `ThemeToggle` (`components/ui/theme-toggle.tsx`) uses `next-themes` (`defaultTheme="system"`) and the View Transitions API circular reveal (`500ms`) from the button origin, falling back to a `200ms` cross-fade when unsupported or `prefers-reduced-motion` is set.

---

## 2. Typography & INR Formatting

Fonts are loaded via `next/font/google` in `app/layout.tsx`:
- **Display** (`font-display`): `Instrument Serif` — hero balance (`56px / 60px`) and page titles.
- **Sans** (`font-sans`): `Geist` — section titles (`20px / 28px`, medium) and body (`15px / 22px`).
- **Mono** (`font-mono` / `.num`): `Geist Mono` with `font-variant-numeric: tabular-nums` — every currency amount and numeric input.
- Format all INR amounts via `lib/format/currency.ts` (`Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" })`), rendering paise smaller in `--color-ink-2`, and compact chart labels via `formatINRCompact` (`₹1.2L`, `₹3.4Cr`).

---

## 3. Motion (`motion/react`, `lib/motion.ts`)

Wrap app trees in `<MotionConfig reducedMotion="user">`:
- Net-worth hero count-up: `0` -> value over `900ms`, ease `[0.22, 1, 0.36, 1]` on first view.
- Pressables: `whileTap={{ scale: 0.97 }}` + `.pressed`, spring back (`stiffness: 400, damping: 25`).
- Cards & list items: fade + `12px` rise, `60ms` stagger, `400ms` duration.
- Bottom sheets & dialogs: spring (`stiffness: 300, damping: 30`) + backdrop blur.
- Page transitions: `200ms` fade + `8px` rise.
- `prefers-reduced-motion`: plain `150ms` opacity fade.

---

## 4. Architecture, Primitives & Fallbacks

- **Folder layout**: `app/(auth)/...`, `app/(app)/...`, `components/ui/`, `components/features/`, `lib/supabase/`, `lib/format/`, `lib/validation/`, `lib/actions/`, `supabase/migrations/`.
- **Base UI**: Use `@base-ui/react` `render` prop + `nativeButton={false}` for links instead of Radix `asChild`.
- **Required fallbacks**: `.vault-skeleton` (`Skeleton`) loading states (spinners only inside submitting buttons), `EmptyState`, `ErrorState`, `OfflineBanner`, `sonner` toasts, `error.tsx`, `not-found.tsx`, and `global-error.tsx`.
