# Mafia Empire: Underworld

An isolated foundation for the new Mafia Empire game. This directory is separate from the existing production application.

## Current state

The Render preview is a hybrid alpha connected to its own Supabase project `rqmdheuxfycbwdfrtqxz` in `eu-west-1`.

Implemented:
- Email/password registration, login and password recovery UI, per-user profile bootstrap, persistent account sessions, editable profile fields, public/private visibility, friend requests and private enemy markers.
- PostgreSQL tables for profiles, player state, wallets, chat, organizations, missions, businesses, team membership, moderation, announcements, events and audit records.
- Row Level Security enabled on every exposed public table, with least-privilege browser grants.
- Server-backed chat history with Supabase Realtime updates and visible high-contrast message/input text.
- Family creation, one-use invites, joining/leaving, leadership transfer and a member-only family directory are server-authoritative; family chat is restricted to organization membership.
- Public leaderboard is server-backed through a least-privilege projection table; private profiles stay out of public rankings.
- Server-authoritative game actions for safe mission start/completion, business purchases/income, vehicle purchases/selection, property purchases/rent collection and inventory purchases/item use.
- New accounts receive a €1,000 starter wallet and a ledger entry.
- Server-side action cooldown and energy regeneration are checked transactionally.
- Owner panel is connected to server-side team roles, per-member permission grants/denies, world settings, wallet gifts, moderation, announcements, events and audit history.
- Owner actions are authorized using trusted app metadata on the server. The owner UI is hidden until an account receives the trusted owner role.

Still prototype-only:
- Additional mission categories, branching story missions and deeper progression remain; the separate safe work page, garage and property page use server-authoritative actions.
- Business/jail timer displays and some progression, player search/history, bulk operations and advanced social systems.
- Placeholder online counts and sample player cards are not real users.
- Richer organization management and additional family roles.
- Owner identity bootstrap is intentionally last.

## Architecture and release gates

1. **Foundation:** isolated application, game domain, permission rules and UI prototype.
2. **Server foundation:** separate Supabase project, email/password Auth, core PostgreSQL schema, RLS, persisted chat, family membership and authenticated Edge Functions are in place. Remaining: email delivery/redirect configuration review and full browser registration/chat/business-action E2E.
3. **Core gameplay:** server-backed business purchases/income and safe mission start/completion are wired to the work page; branching missions, additional progression, inventory, properties and other game actions remain.
4. **Multiplayer:** chat and family membership are connected; presence, notifications, events delivery and leaderboards remain.
5. **Owner operations:** team roles, individual permissions, world settings, moderation, wallet gifts, announcements, events and audit records are implemented. Remaining: full player history, bulk operations, backup/restore and recovery drills. Owner identity is configured last.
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
3. Every privileged action is authorized server-side.
4. Only the owner can change global settings, assign/revoke team roles, transfer owner identity, or perform destructive reset/restore operations.
5. Per-member permission denies take precedence over role defaults and grants.
6. Every privileged action records actor, target, action, before/after values, timestamp and reason.
7. Reset/restore require verified backups, typed confirmation, re-authentication and an audit record.

## Slovak player and owner manual

See [`MANUAL_SK.md`](./MANUAL_SK.md) for the full player guide, module instructions, owner controls, safety notes, and clearly labelled roadmap modules. The owner panel exposes a module catalogue and a direct manual link; roadmap modules are not represented as active gameplay until their server implementation and tests exist.

## Verification

- GitHub Actions passed the full check job: standalone JavaScript modules, all inline page scripts, all Edge Function TypeScript, and RBAC unit tests.
- Transactional SQL smoke tests passed for mission start/completion, business purchase/income, family creation/invite/leader protection, owner world settings, announcements and event publishing; all test writes were rolled back.
- Supabase database migrations applied successfully.
- All public tables have RLS enabled; anonymous access and unnecessary browser write grants are revoked.
- Supabase security/performance/health checks show one remaining warning: leaked-password protection is disabled. Supabase documents this control as available on Pro and above; no paid upgrade has been made.
- Game, organization and owner SQL action functions are executable by `service_role` only; browser roles cannot call them directly.
- Owner Edge Function verifies the account's trusted owner metadata before executing administrative actions.
- RLS/grant checks confirm browser roles cannot edit wallets, progression, moderation, invitations or owner operations directly.
- Auth email redirect and custom SMTP delivery still need production configuration/verification; Supabase's default email sender is best-effort and rate-limited.
- A real browser signup/chat/business-action E2E test has not yet been completed.

Run `npm test` from this directory (Node.js 22+). Passing unit, SQL security and syntax checks do not constitute full browser, multiplayer, load or production acceptance tests.
