# Project: AI Telecalling CRM (Outpero-style)

## Stack
- Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui, Lucide icons, Recharts
- PostgreSQL + Prisma
- Auth: NextAuth (email/password + Google), one workspace per business
- Queue: BullMQ + Redis for call scheduling and retries
- Payments: Razorpay (credits wallet, 1 credit = ₹1)
- Voice/telephony: behind a `CallProvider` interface, with a mock for now

## Rules
- Use TypeScript strict mode. No `any`.
- Validate all API input with zod.
- Never hardcode secrets. Read from .env and keep .env.example updated.
- Never expose RAZORPAY_KEY_SECRET to the browser.
- Credits are added ONLY from the verified Razorpay webhook, never from the
  frontend callback. Webhook handlers must be idempotent.
- Every wallet change writes a CreditLedger row.
- Phone numbers are stored in E.164 format and deduplicated per workspace.
- Respect calling hours, Do-Not-Disturb and consent flags before any call.
- Every query is scoped by workspaceId (multi-tenant safety).
- Add tests for billing, webhook and call-scheduling logic.
- After each task: run lint, typecheck and tests, then summarize what changed.
- Do only the task requested. Don't build ahead.

## UI style
Clean SaaS look (Stripe/Linear style). Light and dark mode, one accent colour,
rounded-xl cards, Inter font, responsive, loading skeletons, empty states,
toasts. Indian formats: ₹ with lakh/crore grouping, DD/MM/YYYY, IST.

## Commands
- dev: npm run dev
- lint: npm run lint
- typecheck: npx tsc --noEmit
- test: npm test

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
