# LeadAxis deployment contract

This document records the intended Vercel/Neon deployment steps. The repository now builds with Next.js App Router and contains server route handlers plus the initial Prisma migration. The current Vercel project, Neon resource, and private Blob store are recorded below; runtime verification is tracked separately from the remaining authenticated attachment and cron checks.

## Required services

1. Create a Neon PostgreSQL database and keep production, preview, and development databases isolated.
2. Configure `DATABASE_URL` for the pooled runtime connection and `DIRECT_URL` for Prisma migrations.
3. Configure `SESSION_SECRET` and `CRON_SECRET` as Vercel server-only environment variables.
4. Create a private Vercel Blob store and configure `BLOB_READ_WRITE_TOKEN` (or the compatibility name `VERCEL_BLOB_READ_WRITE_TOKEN`) when attachment handlers are enabled.
5. Connect the Git repository to Vercel and use the repository's supported Node.js version.

## Database initialization

```bash
npm install
npx prisma generate
npx prisma migrate deploy
npm run admin:create
```

Production initialization must create only the two divisions and master data. The first administrator must be created deliberately by the operator; no default credentials belong in source control.

## Verification checklist

- [ ] Production environment variables are configured in Vercel only.
- [x] Prisma migrations apply to an isolated production database.
- [x] Admin login and administrator-selected passwords work in the isolated CI environment.
- [x] Studio and EdTech employee isolation is verified with direct API requests.
- [x] Lead creation, follow-up scheduling, reminders, and audit events work in automated/local verification.
- [ ] Preview deployments cannot modify production data; a separate Neon preview branch/database still needs to be configured and verified.
- [x] Cron requests require `CRON_SECRET`.
- [x] Private Blob store and Production/Preview Blob variables are configured.
- [x] A rollback plan is documented separately from schema rollback.

## Current status

The intended Vercel project is `leadaxis369`, connected to `CGSupportDesk/LeadAxis` with `main` as its production branch. Vercel lists a Neon resource named `leadaxis-db` attached to that project. Production environment variables include the Neon connection values, `DIRECT_URL`, `SESSION_SECRET`, and `CRON_SECRET`; the database migrations through `0009_notification_related_lead` are applied and current.

Vercel now reports a Ready production deployment for `leadaxis369` using `vercel.json` (`npm run verify`, Next.js framework) with aliases including `https://leadaxis369.vercel.app`. Browser verification confirmed LeadAxis branding, the login boundary, generic invalid-credential handling, password visibility controls, and `GET /api/health` returning a reachable Neon database. The private `leadaxis-files` Blob store is configured and an authenticated production upload/download/delete round-trip passed with cleanup. The cron endpoint is protected and its isolated PostgreSQL notification/deduplication test passes; authorized live cron execution remains unverified because the production secret value is hidden.

GitHub Actions run 154 for commit `93fe838` is green across isolated PostgreSQL integration, typecheck, lint, production build, and the authenticated Playwright CRM smoke. Preview database isolation and an authorized production cron invocation remain intentionally unclaimed until their external configuration can be verified safely.
