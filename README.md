# LeadAxis

LeadAxis is an internal sales and lead-management workspace for the Studio and EdTech divisions.

## Current implementation

The repository is a Next.js App Router application with a responsive dashboard and server-side route handlers. Implemented slices include:

- LeadAxis branding, responsive dashboard, light/dark mode, search, filters, and empty states.
- Argon2id login verification, HTTP-only database-backed sessions, persistent login-attempt throttling, administrator-selected passwords, administrator resets, and logout.
- Prisma PostgreSQL schema plus the initial migration for divisions, users, leads, activities, follow-ups, targets, notifications, audit logs, and login attempts.
- Server-side lead ownership/division authorization, optimistic version checks, transactional activity/audit writes, and follow-up scheduling/completion.
- Administrator employee creation, account status controls, and last-active-administrator protection.
- Authorized Vercel Cron follow-up notification processing with deduplication.

Remaining product slices are tracked in [`DEVELOPMENT_STATUS.md`](DEVELOPMENT_STATUS.md). Neon, Blob, and production environment credentials are intentionally not fabricated in source control.

## Local development

```bash
npm install
npm run dev
```

For a configured isolated Neon database:

```bash
npx prisma generate
npm run db:migrate
npm run db:seed
npm run admin:create
```

To create an additional employee from an operator workstation connected to the intended database, run `npm run user:create`. The command is interactive, refuses duplicate usernames, hashes the password with Argon2id, and never exposes a public setup endpoint. Use the deployed production environment only after pulling its server-only variables securely.

For a deliberate one-time setup of the standard three internal accounts, set `LEADAXIS_ADMIN_PASSWORD`, `LEADAXIS_STUDIO_PASSWORD`, and `LEADAXIS_EDTECH_PASSWORD` in the operator shell and run `npm run users:bootstrap`. It applies only to the connected database, activates the accounts, and never stores those values in the repository.

`npm run db:seed` creates only the Studio and EdTech master data by default. Set `SEED_DEMO_DATA=1` only for fictional development data.

## Verification

```bash
npm run test
npm run typecheck
npm run build
npm run lint
# or: npm run verify
```

## Deployment

The intended runtime is Next.js on Vercel with Neon PostgreSQL through Prisma, Argon2id password hashing, server-side authorization, private Vercel Blob attachments, and Vercel Cron reminders. Configure `DATABASE_URL`, `DIRECT_URL`, `SESSION_SECRET`, `CRON_SECRET`, and `BLOB_READ_WRITE_TOKEN` as server-only Vercel variables. See [`DEPLOYMENT.md`](DEPLOYMENT.md), [`API.md`](API.md), and [`.env.example`](.env.example).

Do not call the app production-ready until the Neon migration, integration tests, required infrastructure variables, and remaining V1 workflows have been executed successfully.
