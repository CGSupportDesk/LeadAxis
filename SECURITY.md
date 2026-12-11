# LeadAxis security model

## Authentication

- Passwords must be hashed with Argon2id and never logged or returned.
- Sessions must be random, stored as hashes, revocable, time-limited, and sent in HTTP-only secure cookies.
- Password resets revoke existing sessions and apply the administrator-selected password immediately; `forcePasswordChange` remains disabled for the internal-tool workflow.
- Account creation and reset flows must apply the shared password policy in `src/lib/password-policy.ts` before hashing.
- Login failures must use generic responses and persistent rate limiting.

## Authorization

Authorization is deny-by-default. The shared rules in `src/lib/authz.ts` enforce active-account checks, administrator scope, and employee ownership/division isolation. Frontend visibility is not a security boundary.

## Application controls

- Validate all request bodies and query parameters.
- Use Prisma parameters instead of string-built SQL.
- Set secure headers and private/no-store caching for authenticated data.
- The API middleware rejects browser mutations with a foreign Origin before route handlers execute; requests without an Origin are retained for server-to-server cron and tooling flows, which must authenticate independently.
- Treat uploads as untrusted; validate type, size, filename, and private access before storage.
- Validate server-only environment variables at startup with `src/lib/env.ts`; never mirror database, session, or cron secrets into `VITE_` variables.
- Write audit events for authentication, assignment, archive/restore, stage, target, and permission changes.

## Secrets and recovery

Secrets belong in Vercel/Neon secret stores and `.env` files that are ignored by Git. Do not commit credentials or production exports. Recovery procedures are documented in `BACKUP_RECOVERY.md`.
