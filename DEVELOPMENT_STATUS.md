# LeadAxis development status

## Current state

- The repository now uses Next.js App Router, React, TypeScript, Prisma, PostgreSQL-compatible route handlers, Argon2id, Zod, and Lucide React.
- The LeadAxis dashboard UI is implemented in `src/App.tsx` and `src/App.css`.
- The dashboard includes responsive navigation, overview metrics, lead search and division filtering, a daily focus checklist, dark mode, and an API-backed add-lead flow.
- The document below is the first persistent PostgreSQL model for the target product: `prisma/schema.prisma`.
- Shared authorization rules and lead validation are defined in `src/lib/authz.ts` and `src/lib/lead-validation.ts` for reuse by future server handlers.
- Secure session-token generation, hashing, expiry, cookie options, and audit-event copying are defined in `src/lib/session.ts` and `src/lib/audit.ts`; database-backed session lifecycle is implemented in `src/server/auth.ts`.
- Pipeline stage changes, conversion/lost requirements, follow-up date checks, ownership checks, and optimistic version conflicts are defined in `src/lib/lead-workflow.ts`.
- Overview metrics are derived through `src/lib/analytics.ts` from the current lead collection rather than using separate display constants.

## Implemented and verified

- LeadAxis branding and metadata.
- Responsive dashboard layout.
- Interactive lead table search and division filter.
- Add-lead modal wired to `POST /api/leads` and refreshed from the authenticated server scope.
- Admin lead entry can select an active division and owner through the protected divisions API; all roles can capture lead source and service interest.
- Administrator-managed lead source and service-interest lists are persisted in workspace settings, validated server-side, and offered as lead-entry suggestions.
- Light/dark mode toggle.
- `npm run build` passes.
- `npm run lint` passes.
- Shared authorization and lead validation modules compile with the application.
- Session and audit utility modules compile with the application.
- Pipeline workflow rules compile with the application.
- Data-derived overview analytics compile with the application.
- Vitest coverage now verifies authorization isolation, lead validation, stage workflow rules, optimistic conflicts, analytics, and session helpers.
- The lead API uses the shared validator, requires a contact path, normalizes phone/email input, and returns validation errors before saving.
- CSV serialization and strict header/row parsing are implemented and covered; administrator import/export route handlers are database-backed and permission-checked.
- User and administrator operating guidance is documented in `USER_GUIDE.md` and `ADMIN_GUIDE.md`.
- Password handling accepts any non-empty value (up to 256 characters) and is covered by Vitest; passwords remain Argon2id-hashed server-side.
- Server-only environment validation is implemented in `src/lib/env.ts` and covered by Vitest.
- Next App Router login gate and route handlers are implemented under `app/api`.
- Argon2id login, administrator-selected passwords, administrator resets, session revocation, persistent login-attempt records, and last-active-admin protection are implemented.
- Lead list/create/detail/update routes enforce server-side owner and division scope and write transactional audit/activity records.
- Follow-up schedule/complete routes and an authorized, deduplicated `/api/cron/follow-ups` reminder job are implemented.
- Audit log, notification, sales target, and private Vercel Blob attachment route handlers are implemented with authorization and no-store responses.
- Administrator target management is now available in Reports/Team performance, with division- or employee-scoped monthly lead, conversion, and revenue targets persisted through the secured targets API.
- Administrator user-management UI is implemented against the secured user/division APIs, including account creation, division/role assignment, password reset, activation and deactivation actions.
- Lead detail, activity history, contact logging, stage/classification updates, follow-up scheduling, and private attachment controls are implemented.
- Lead creation rejects matching active records within the permitted division by business name, email, or normalized phone; the matching predicate is covered by tests.
- Administrator archive and restore controls are implemented with server-side role checks, optimistic versioning, and audit events.
- Administrator lead transfer is implemented as a same-division, active-recipient transaction with version increments and an audit event; the UI prevents cross-division targets.
- Administrator employee editing is implemented with guarded name/contact/role/division updates; division changes are refused until active leads are transferred and last-admin demotion is prevented.
- Administrator account creation now accepts optional current-month lead, conversion, and revenue targets and creates the user plus target and audit event in one transaction.
- Employee profiles now support an optional joining date through additive migration `0006_joining_date`; the admin form and edit API persist it without changing existing records.
- Persistent Kanban pipeline board is implemented with drag-and-drop and stage validation through the transactional lead API.
- User-scoped saved lead filters are persisted in PostgreSQL and exposed through a protected API with create, apply, and delete controls.
- Strict Excel (`.xlsx`/`.xls`) lead import is implemented alongside CSV with the same template validation, row limits, authorization, and transactional persistence.
- Administrator-only import preview and CSV template endpoints now support write-free validation before the existing confirmed import transaction, including division-safe duplicate detection (business, email, or normalized phone), classification, and pipeline-stage checks; the write route repeats those checks server-side.
- Import history is visible in administrator settings; completed batches can be safely rolled back by archiving their leads, with audit records for both actions.
- Administrator-managed, division-scoped message templates are persisted in PostgreSQL with protected CRUD APIs, audit events, and a functional settings screen.
- Administrator workspace settings are persisted in PostgreSQL with validated organization, timezone, currency, date-format, working-day, reminder, and notification preferences.
- Login includes an explicit Remember me control with server-side 8-hour default sessions and optional 30-day remembered sessions.
- All mutating API requests now pass through a centralized same-origin guard when browsers provide an Origin header; cross-origin browser writes are rejected before route handlers execute.
- The installable mobile shell now registers a minimal service worker; authenticated API responses are explicitly excluded from caching.
- Follow-up calendar/action-center, performance reports with CSV export, notifications, audit-log UI, and role-aware navigation are implemented.
- Configurable contact outcomes are now selectable when recording calls or messages, stored in activity metadata, rendered in lead history, and included in the corresponding audit event.
- Active message templates are now available inside lead interaction forms, filtered by channel, with `{{businessName}}`, `{{phone}}`, and `{{email}}` substitutions before recording the activity.
- Lead detail now exposes an optimistic-version-protected edit form for business name, contact details, link, source, service interest, and estimated value.
- Lead detail now provides complete, reschedule, and cancel actions for the earliest pending follow-up, keeping the calendar and lead record synchronized through the same transactional API.
- Calendar follow-up cards now provide an explicit authorized “Open lead” action, and follow-up controls are explicitly non-submitting buttons so calendar interactions cannot accidentally trigger surrounding forms.
- Closing a lead by conversion, loss, or archive now transactionally cancels its pending follow-ups, clears the derived next-follow-up field, and records the cancelled count in the audit event so closed leads cannot keep generating active reminders.
- Reminder processing now uses the Asia/Kolkata business-day boundary and excludes archived, converted, and lost leads before creating deduplicated notifications.
- New-lead and lead-detail scheduling forms now accept an explicit optional follow-up time instead of silently forcing every appointment to 09:00.
- Attachment upload failures now run compensating Blob cleanup after a database error and return a controlled response, preventing orphaned private objects.
- The primary lead modal now supports Save lead, Save and add another, and Save and schedule actions; the latter requires a follow-up date before submission.
- Lead-table rows now expose authorized call, WhatsApp, email, and Instagram quick links when contact data exists; opening those links does not falsely record an interaction.
- Help center is now an in-app Quick help panel with actionable guidance for lead entry, follow-ups, activity logging, and administrator operations instead of a toast-only placeholder.
- Follow-up scheduling and calendar reads now reject or hide archived, converted, and lost leads at the server boundary, protecting the active queue even if legacy pending records exist.
- Dashboard and performance-report follow-up counts now use the same Asia/Kolkata business-day window and active-lead scope as the calendar and reminder job.
- CSV, Excel, and performance report exports now neutralize spreadsheet formula prefixes to prevent formula injection when files are opened in spreadsheet software.
- Administrator duplicate review is now available with division-safe grouping by business, email, or normalized phone; transactional merge preserves activities, follow-ups, attachments, and audit history while archiving the duplicate.
- Notifications now retain an optional related lead, are individually markable as read, and open the matching lead search when clicked; additive migration `0009_notification_related_lead` is applied in production.
- Performance reports now export both filter-respecting CSV and Excel workbooks from the same authorized report scope.
- Performance reports now also provide a server-generated PDF export with the same date, division, employee, and authorization scope.
- Dashboard “Today’s focus” actions now complete the corresponding persisted follow-up through `PATCH /api/follow-ups/:id` and refresh the live queue; the calendar shortcut is also actionable.
- Lead creation and import now create assigned pending follow-up records whenever a future follow-up date is entered; completion and rescheduling keep `Lead.nextFollowUpAt`, dashboard counts, notifications, and activity history synchronized.
- Follow-up ownership is assigned to the lead owner even when an administrator creates or schedules the follow-up, so employee dashboards and reminders receive the correct records.
- Lead detail stage changes now collect required lost reasons and optional converted values before submitting the server-validated transition.
- The dashboard lead table now uses server-side search, division/classification/stage filters, 25-row pagination, total counts, and real previous/next controls; dashboard metrics load from the authorized summary endpoint rather than the current page.
- The primary lead entry form now exposes and validates the required Owner name field alongside the other original lead-entry fields.
- Lead search now also matches lead links, websites, and exact tag values through the authorized server-side query.
- Reports now passes the authenticated role into its UI and shows sales-target management controls only to administrators; the API permission check remains authoritative.
- The authenticated Playwright smoke now also opens Team performance and asserts the administrator-only Save target control.
- The division-isolation smoke also asserts that sales users do not receive Users or Team performance navigation controls.
- Settings is now a functional account/security screen with password rotation and active-session revocation.
- The Prisma initial migration and safe master-data seed are committed; `npm run admin:create` is a deliberate interactive bootstrap command.
- `npm run user:create` now provides the same deliberate, duplicate-safe operator workflow for creating additional administrators or division employees without committing credentials.
- Node.js 22 is pinned in `.nvmrc`; `npm run verify` is the combined local verification gate.
- `npm run test:integration` now targets an isolated PostgreSQL test suite; GitHub Actions provisions PostgreSQL 16, applies migrations, and runs transactional persistence plus real division/ownership query-isolation tests without production credentials.
- GitHub Actions run 46 for commit `dce8d5b` completed successfully, including the isolated PostgreSQL migration and integration test, typecheck, lint, and production build; public Playwright steps were correctly skipped because no E2E base URL variable is configured.
- GitHub Actions run 51 for commit `d89c3cf` completed successfully, including both real PostgreSQL persistence and division/ownership isolation tests, typecheck, lint, and production build; public Playwright steps remained correctly skipped without an E2E base URL.
- GitHub Actions run 63 for commit `b3f7d4e` completed successfully, including migrations, both PostgreSQL integration tests, typecheck, lint, and production build; Playwright steps remained correctly skipped without an isolated public E2E target.
- GitHub Actions run 66 for commit `2f033bb` completed successfully, including migrations, both PostgreSQL integration tests, typecheck, lint, and production build; Playwright steps remained correctly skipped without an isolated public E2E target.
- GitHub Actions run 73 for commit `9d2c480` completed successfully, including the isolated PostgreSQL checks and local authenticated Playwright smoke flow through first-password change, lead creation, Pipeline, Calendar, and logout.
- GitHub Actions run 76 for commit `1b71ff0` completed successfully with all six Playwright tests, including Studio/EdTech employee division isolation after logout and re-login.
- GitHub Actions run 78 for commit `2d61661` completed successfully with the PostgreSQL import-batch rollback/audit integration test plus all six Playwright tests.
- Playwright authentication smoke coverage is configured in `qa/e2e/auth.spec.ts`; the last deployed public build passed all four pre-Remember-me smoke tests.
- The opt-in authenticated Playwright smoke now covers login, lead creation, pipeline/calendar navigation, and logout when `E2E_USERNAME`/`E2E_PASSWORD` are supplied for an isolated deployment.
- The scheduled reminder helper is covered by unit tests for exact bearer authorization and stable daily deduplication; live Vercel cron execution still depends on deployment verification.
- The production cron contract is `/api/cron/reminders` at 03:00 UTC (08:30 IST), with `/api/cron/follow-ups` retained as a compatibility route; follow-up rescheduling now preserves the prior record and writes a replacement plus activity metadata transactionally.
- The scheduled reminder route now performs the protected, deduplicated notification scan at `/api/cron/reminders`; the compatibility route delegates to the same implementation instead of exposing the calendar query handler.
- The GitHub Actions browser job is opt-in through the `LEADAXIS_E2E_BASE_URL` repository variable; the current Vercel alias is manually verified, while public CI remains opt-in until an isolated target is configured.
- `vercel.json` now uses the unified verification build and LeadAxis-specific security headers without legacy external media or form endpoints.
- Vercel confirms the intended `leadaxis369` project is connected to `CGSupportDesk/LeadAxis` on `main`, with a Neon resource named `leadaxis-db` attached and production connection variables present.
- GitHub Actions run 86 (`48697304327`) for commit `6c86649` completed successfully with unit tests, PostgreSQL integration tests, typecheck, lint, production build, and the full local Playwright smoke suite; the optional public smoke step was skipped because no isolated public target is configured.
- The current follow-up consistency fixes are on `main` (`051749d`): lead creation/import creates owner-assigned pending follow-ups, follow-up completion/rescheduling synchronizes the lead’s next date, and closed follow-ups cannot be updated again.
- The latest public Playwright authentication run completed with 5 passing boundary tests; the 3 authenticated mutation/isolation cases remain intentionally skipped because no isolated public credentials are configured.
- GitHub Actions run 154 (`48898250620`) for commit `93fe838` completed successfully with isolated PostgreSQL integration, typecheck, lint, production build, and the authenticated Playwright smoke through lead creation, Pipeline, Calendar Agenda, Team performance, and logout.

## Remaining work

- Broader authenticated API coverage for every route and a separately isolated Neon preview/test database still require dedicated infrastructure verification.
- Larger-file processing beyond the bounded 1,000-row import limit remains future work; import preview, batch history, and safe archive-based rollback are now implemented.

## Verification notes and remaining checks

- Neon production migration verification is green: `npx prisma migrate deploy` applied through `0009_notification_related_lead`, and `npx prisma migrate status` reports the database schema is up to date. Authenticated production provisioning remains required for end-to-end account testing.
- Direct authenticated `/api/leads` isolation is now verified for Studio and EdTech employees in the local seeded Playwright suite, alongside isolated PostgreSQL authorization tests and multi-role UI smoke coverage. Broader authenticated route coverage remains incomplete; the public authentication boundary smoke suite is verified.
- The latest production alias has been manually verified for LeadAxis branding, password visibility, and generic invalid-credential handling; the public alias is not used for authenticated CI because no safe test credentials are configured there.
- Production provisioning is now verified: the admin dashboard lists `admin` in Studio, `kris` in Studio, and `sach` in EdTech; administrator-selected passwords are used immediately, with voluntary password changes still available from Settings.
- Authenticated production Blob upload/download/delete behavior is now verified with a controlled temporary lead; the private `leadaxis-files` store and its Vercel Blob variables are configured for Production and Preview, and the test lead was archived after cleanup.
- A live temporary-lead smoke also verified the main mutation chain: contact normalization on edit, interaction logging, follow-up scheduling, follow-up completion, and archive cleanup all succeeded against the production API.
- The earlier local Blob round-trip was rejected because the workspace token did not match the store; the production round-trip is now the authoritative verification.
- Vercel production environment configuration: Neon connection, `DIRECT_URL`, `SESSION_SECRET`, `CRON_SECRET`, and Blob variables are configured; end-to-end cron execution remains unverified.
- Preview database isolation is not yet proven: the current Vercel environment configuration must be reviewed against a separate Neon branch/database before preview deployments can be considered safe for production data.
- A live `GET /api/cron/reminders` invocation with the workspace-configured cron secret returned `401 Unauthorized`; the live secret/deployment pairing requires external configuration review.
- Browser verification against `https://leadaxis369.vercel.app` now reaches the current LeadAxis CRM login shell, and `https://leadaxis369.vercel.app/api/health` reports `{ ok: true, app: "LeadAxis", database: "reachable" }`.
- Live authenticated smoke verification now succeeds for `admin` (ADMIN/Studio), `kris` (SALES_EXECUTIVE/Studio), and `sach` (SALES_EXECUTIVE/EdTech); each session reached `/api/auth/me`, logout revoked the session, and sales users received 403 from `/api/users` while lead listing remained authorized.
- Vercel inspection reports a current Ready production deployment for `leadaxis369` using the repository's `vercel.json`, with the intended CRM alias assigned. Authenticated Blob access is verified; live cron execution remains unverified.
- Browser verification shows `https://leadaxis.vercel.app` currently serves a separate marketing site, while `https://leadaxis369.vercel.app` serves the LeadAxis CRM login shell. The successful `leadaxis` status therefore does not establish that the CRM is deployed at the intended public URL.
- Earlier deployment attempts were rejected by Vercel's daily quota, but a later production deployment completed successfully and is now serving the intended CRM alias.

## Honest deployment status

The GitHub code path is synchronized, Neon migrations are applied, CI and the Next production build are green, and the intended Vercel CRM alias is serving a Ready deployment with a reachable Neon database. Private Blob access and cleanup are verified; the application must not be described as fully production-ready until live cron execution is verified.
