# Mafia Empire: Underworld

A clean, isolated foundation for the new Mafia Empire game. This directory is intentionally separate from the existing production application.

## First milestone
- Isometric 2.5D browser game direction.
- Server-authoritative role and permission model.
- Owner-only global configuration, role assignment, and destructive reset operations.
- Distinct team identity colors.
- Automated authorization tests.

## Roles
| Role | Color | Scope |
|---|---|---|
| owner | #ef4444 | Full control; only role allowed to change global settings, assign/revoke team roles, or reset the world |
| deputy_owner | #a855f7 | Operational management and player support; cannot grant roles or change owner settings |
| administrator | #3b82f6 | Player support, account actions, reports |
| moderator | #22c55e | Chat moderation and reports |
| player | default | Normal game access |

## Security invariants
1. The owner identity is bootstrapped from the server environment (OWNER_ACCOUNT_ID), never from client input.
2. A role supplied by the browser is never trusted.
3. Only the owner can change global settings, assign/revoke team roles, or reset game state.
4. The owner cannot be demoted or removed through ordinary team-management operations.
5. Every privileged action must be audited by the eventual persistence adapter.
6. Reset operations must require a backup, typed confirmation, and a separate server-side confirmation step.

## Local checks
Run `npm test` from this directory. The first milestone is a domain foundation, not a deployed game. Database adapters, authentication integration, and production hosting are deliberately not connected yet.
