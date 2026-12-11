# LeadAxis administrator guide

## Initial setup

Create the first administrator through the controlled `admin:create` command after applying production migrations. Never add administrator credentials to source control or a public setup route.

Create additional administrators or division employees through the controlled `user:create` command. It prompts for the username, name, password, role, and division, refuses duplicate usernames, and keeps credentials out of source control.

For the standard internal setup, the deliberate `users:bootstrap` command can create or update `admin`, `kris` in Studio, and `sach` in EdTech from operator-shell environment variables. Run it only against the intended production database and never commit those variables.

## Team management

Administrators can create employees, choose usernames, assign Studio or EdTech, set targets, reset passwords, and activate or deactivate accounts. Keep historical employee records; do not delete users referenced by leads or audit logs.

When transferring an employee between divisions, resolve existing lead ownership explicitly. Historical leads must not be silently moved across divisions.

## Access review

Verify that:

- Admins can access both divisions.
- Studio employees can access only their own Studio leads.
- EdTech employees can access only their own EdTech leads.
- Deactivated accounts lose access and their sessions are revoked.
- Direct API requests cannot bypass the same rules enforced by the UI.

## Reporting and audit

Use private reports for targets, conversion, revenue, follow-ups, and employee performance. Review audit logs for assignment, stage, archive/restore, password, and permission changes.

Production data exports and attachments must be handled as confidential data and must not be published through public URLs.

Password resets take effect immediately. Users are not forced through a separate first-sign-in password-change step; they may voluntarily rotate their password from Settings.
