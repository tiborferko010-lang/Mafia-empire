# Mafia Empire: Underworld

A clean, isolated foundation for the new Mafia Empire game. This directory is intentionally separate from the existing production application.

## Current state

The Render preview is a **front-end prototype**, not a live multiplayer game. It currently demonstrates:
- dashboard and navigation across the planned game areas;
- local demo missions, wallet and progression;
- local chat rooms, emoji picker, message reactions and pinned city notice;
- owner-panel prototypes for individual team permissions, individual and bulk gifts, broadcast messages, editable world-setting drafts, event drafts and grant history.

Prototype state is stored in the visitor's browser (localStorage). It is not shared between users, does not update real player accounts, and is not authoritative. Placeholder online/player counts and demo characters are not real users.

## Architecture and release gates

1. **Foundation:** isolated application, game domain, permission rules and UI prototype.
2. **Server foundation:** separate Supabase project, authentication, PostgreSQL schema, row-level security, private Realtime channels and server-authoritative game actions. This requires explicit owner approval for project creation and any costs.
3. **Core gameplay:** persistent characters, progression, missions, inventory, economy, properties and businesses.
4. **Multiplayer:** server-backed chat, organizations, player presence, notifications, events and leaderboards.
5. **Owner operations:** persistent owner settings, player management, broadcasts, gifts, event/content management, audit log and tested backups.
6. **Quality and launch:** automated tests, browser/device checks, abuse/security review, load checks, recovery drill and closed beta.

The game is not ready to recruit public players until the server-backed systems and release gates are complete.

## Roles

| Role | Color | Scope |
|---|---|---|
| owner | #ef4444 | Full control; only role allowed to change global settings, assign/revoke team roles, or reset the world |
| deputy_owner | #a855f7 | Operational management; only explicitly delegated capabilities |
| administrator | #3b82f6 | Player support and account actions; only explicitly delegated capabilities |
| moderator | #22c55e | Chat moderation and reports; only explicitly delegated capabilities |
| player | default | Normal game access |

## Security invariants

1. Owner identity is bootstrapped from trusted server configuration, never from browser input or user-editable metadata.
2. A role supplied by the browser is never trusted.
3. Every privileged action is authorized server-side, even if the UI hides the control.
4. Only the owner can change global settings, assign/revoke team roles, transfer owner identity, or perform destructive reset/restore operations.
5. Per-member permission denies take precedence over role defaults and grants.
6. Every privileged action must be audited with actor, target, action, before/after values, timestamp and reason.
7. Reset/restore require verified backups, typed confirmation, re-authentication and an audit record.

## Local checks

Run `npm test` from this directory (Node.js 20+). Tests currently cover the RBAC domain foundation. They do not constitute browser, multiplayer, database or production acceptance tests.
