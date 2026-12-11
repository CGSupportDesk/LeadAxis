# LeadAxis architecture

LeadAxis is a Next.js App Router application with a browser dashboard, server-side route handlers, Prisma persistence, and PostgreSQL as the system of record.

## Request flow

```text
Browser UI
  -> same-origin middleware (mutation guard)
  -> App Router API handler
  -> session/auth + role/division authorization
  -> Prisma transaction
  -> Neon PostgreSQL
```

The browser never receives database credentials. Session tokens are stored as hashed records and exposed through an HTTP-only cookie. Mutating browser requests are checked for same-origin `Origin` headers before reaching route handlers.

## Domain boundaries

- `src/server/auth.ts` owns session lookup, password verification, login attempts, and session lifecycle.
- `src/server/authorization.ts` defines visibility and role checks for divisions, owners, and administrators.
- `app/api/**` contains authenticated HTTP contracts for leads, activities, follow-ups, users, reports, targets, notifications, imports, exports, attachments, and settings.
- `prisma/schema.prisma` and `prisma/migrations/**` define the persistent model and additive schema history.
- `src/lib/**` contains validation, workflow, analytics, audit, CSV, duplicate-detection, cron, and environment helpers that can be tested without a browser.
- `src/*.tsx` contains the client dashboard and feature panels; it calls the protected API rather than Prisma directly.

## Deployment topology

Vercel hosts the Next.js application and scheduled follow-up route. Neon provides PostgreSQL using a pooled `DATABASE_URL` at runtime and a direct `DIRECT_URL` for migrations. Vercel Blob is an optional private attachment store, enabled only when its server-side token is configured.

Production and preview databases must remain isolated. Credentials and bootstrap passwords belong in Vercel environment variables or an operator's secret manager, never in source control.

## Verification boundaries

Local verification covers typecheck, lint, production build, unit tests, and isolated PostgreSQL integration tests in CI. Authenticated browser tests are opt-in because they require an isolated deployment and test account. The public Vercel alias has been verified for the LeadAxis login boundary and database health; authenticated production behavior still requires a provisioned test account.
