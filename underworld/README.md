# Mafia Empire: Underworld

An isolated foundation for the new Mafia Empire game. This directory is separate from the existing production application.

## Current state

The Render preview is a hybrid alpha connected to its own Supabase project `rqmdheuxfycbwdfrtqxz` in `eu-west-1`.

Implemented:
- Email/password registration and login UI, per-user profile bootstrap, and persistent account sessions.
- PostgreSQL tables for profiles, player state, wallets, chat, organizations, missions, businesses, team membership and audit records.
- Row Level Security enabled on every exposed public table.
- Server-backed chat history with Supabase Realtime updates.
- Family creation, one-use invites, joining/leaving and leadership transfer are server-authoritative; family chat is restricted to organization membership.
- Server-authoritative game action endpoint for starting/completing safe missions, buying businesses and collecting business income.
- New accounts receive a €1,000 starter wallet and a ledger entry.\n- Owner panel is connected to server-side team roles, per-member permission grants/denies, world settings, wallet gifts, moderation, announcements, events and audit history. Owner authorization is checked from trusted app metadata on the server.
- Server-side action cooldown and energy regeneration are checked transactionally.
- Owner navigation is hidden unless the authenticated user's trusted app metadata identifies the owner.

Still prototype-only:
- Mission page presentation and mission buttons are still local demo UI; the server mission action primitives are not yet wired to that page.
- Energy timers, much of progression, inventory, vehicles, property, moderation and most owner-panel controls.
- Placeholder online counts and sample player cards are not real users.
- Family member directory, role permissions inside families and richer organization management.
- Owner identity bootstrap is intentionally last.

## Architecture and release gates

1. **Foundation:** isolated application, game domain, permission rules and UI prototype.
2. **Server foundation:** separate Supabase project, email/password Auth, core PostgreSQL schema, RLS, persisted chat and server action endpoint are in place. Remaining: email delivery/redirect configuration review and full browser registration/chat/business-action E2E.
3. **Core gameplay:** server-backed business purchases/income and mission transaction primitives are present; mission UI wiring, additional progression, inventory, properties and other game actions remain.
4. **Multiplayer:** chat foundation is connected; family member directory, presence, notifications, events and leaderboards remain.
5. **Owner operations:** server-side role assignment, individual permissions, world settings, moderation, wallet gifts, announcements, events and audit records are implemented. Remaining: full player search/history, bulk operations, backup/restore and recovery drills. Owner identity is configured last.
6. **Quality and launch:** automated tests, browser/device checks, abuse/security review, load checks, recovery drill and closed beta.

The game is not ready to recruit public players until the remaining server-backed systems and release gates are complete.

## Roles

| Role | Color | Scope |
|---|---|---|
| owner | #ef4444 | Full control; only role allowed to change global settings, assign/revoke team roles, or reset the world |
| deputy_owner | #a855f7 | Operational management; only explicitly delegated capabilities |
| administrator | #3b82f6 | Player support and account actions; only explicitly delegated capabilities |
| moderator | #22c55e | Chat moderation and reports; only explicitly delegated capabilities |
| player | default | Normal game access |

## Security invariants

1. Owner identity is read from trusted server-controlled app metadata, never from browser input or user-editable metadata.
2. A role supplied by the browser is never trusted.
3. Every privileged action must be authorized server-side.
4. Only the owner can change global settings, assign/revoke team roles, transfer owner identity, or perform destructive reset/restore operations.
5. Per-member permission denies take precedence over role defaults and grants.
6. Every privileged action must be audited with actor, target, action, before/after values, timestamp and reason.
7. Reset/restore require verified backups, typed confirmation, re-authentication and an audit record.

## Verification

- GitHub Actions RBAC tests passed.
- Static syntax checks for the current page scripts and backend module passed in the CI workflow before the latest UI changes; the workflow is being expanded to recheck all current modules.
- Supabase database migrations applied successfully.
- All public tables have RLS enabled.
- Supabase security/performance/health issue checks currently report no findings.
- The game action SQL function is executable by `service_role` only; anonymous and authenticated browser roles cannot call it directly. The signup trigger function is not directly executable by browser roles.
- A real browser signup/chat/business-action E2E test has not yet been completed.

Run `npm test` from this directory (Node.js 22+). Passing unit and syntax checks do not constitute full browser, multiplayer, load or production acceptance tests.
