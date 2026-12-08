<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Design Guidelines

Follow [DESIGN_GUIDELINES.md](./DESIGN_GUIDELINES.md) (Paisa design system: `oklch` tokens in `app/globals.css`, `Bricolage Grotesque` / `Geist` / `Geist Mono`, `en-IN` INR formatting, `motion/react` & `.press` / `.stagger` rules, `@base-ui/react` `render` prop patterns, and reusable components in `components/ui/`).

## Supabase Migrations

- Store every schema or SQL change as a numbered migration file in `supabase/migrations/` (never rely on manual one-off edits in the dashboard without a matching migration file).
- After creating or modifying any SQL migration in `supabase/migrations/`, immediately push it to the linked remote Supabase project (`ilkjajawqpeuunlviydm`) using:
  `pnpm exec supabase --agent no db push --remote --yes`
- Always verify the push succeeds before concluding work that depends on the new schema.
