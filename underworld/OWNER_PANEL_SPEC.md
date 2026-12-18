# Owner Panel – functional specification

The owner panel is the central operations console. The preview currently demonstrates only selected flows locally; the server-backed implementation is a release requirement.

## Owner capabilities

- **Overview:** live online count, registrations, world health, active season, economy metrics, recent incidents and pending reports.
- **Players:** search/filter, profile and activity view, warnings, temporary mute/suspension, account restrictions, support notes and account history.
- **Team and access:** assign deputy/admin/moderator roles, remove team access, configure each member's delegable permissions independently, and inspect effective permissions.
- **Economy:** configure rewards and prices, inspect currency creation/spending, review transaction ledger, grant/revoke cash or credits individually or to a selected cohort, and enforce limits/confirmation.
- **Communications:** global or targeted broadcasts, maintenance notices, pinned announcements, templates, scheduled messages and delivery history.
- **Chat moderation:** review reports, delete content, timeout/mute users, block spam and inspect moderation history.
- **World/content:** manage districts, missions, NPCs, items, vehicles, properties, businesses, drop rates and unlock conditions.
- **Events/seasons:** create, schedule, publish, pause and end events; configure rewards, eligibility and leaderboards.
- **Operations:** maintenance mode, registration switch, season controls, feature flags, backups, restore, reset and audit history.

## Team permissions

The owner can customize each deputy owner, administrator and moderator independently. Role defaults are only starting points:
- grants add a delegable capability;
- denies remove a capability that the role would normally have;
- deny overrides take precedence over grants/defaults.

The editor must display the effective permission list and save changes to the member record on the server. Every update is owner-only and audited. The owner cannot be changed through ordinary role assignment.

## Delegable permissions

- View owner panel and team
- Manage players
- Moderate chat and reports
- Manage events
- Manage economy and player gifts
- Manage world content
- Manage announcements and broadcasts

## Permanently owner-only

- Change global game settings and security policy
- Assign, change or revoke team roles and permissions
- Reset the world or restore backups
- Change or transfer owner identity
- Configure trusted server secrets and production infrastructure

These protected permissions cannot be granted by custom overrides, API payloads, or database-stored member overrides. Only the authenticated owner identity from trusted server configuration receives them.

## Roles and defaults

- Owner: all permissions.
- Deputy owner: operational management defaults, customizable by owner.
- Administrator: player/account support defaults, customizable by owner.
- Moderator: chat and report moderation defaults, customizable by owner.
- Player: normal gameplay.

## Audit and safeguards

Every privileged action records actor, target, action, reason, timestamp, and before/after state. High-impact actions require re-authentication. Bulk grants require recipient preview, total-cost calculation, confirmation and idempotency protection. Broadcasts require a target audience preview and delivery result. Destructive reset/restore remain disabled until backup creation and restoration have been tested.

## Implementation constraints

- UI hiding is not authorization. Every endpoint enforces effective permissions server-side.
- Never trust user_metadata, client-supplied role names, balances or reward amounts.
- Keep service-role and secret keys server-side only.
- Use RLS for exposed tables and private Realtime channels for authenticated audiences.
- Use transactions and immutable ledger entries for all currency changes.
- Use rate limits, validation, abuse controls and audit logs for broadcasts and moderation.
- No reset endpoint is implemented until backup and restore are tested.

## Current implementation status

- [x] Static owner-panel preview and team color presentation.
- [x] Local preview permission toggles, individual/bulk demo gifts, broadcast draft, world-setting draft and event draft.
- [x] Local preview grant history.
- [ ] Real owner authentication and server-side authorization.
- [ ] Persistent database settings, accounts, balances, gifts, broadcasts and events.
- [ ] Real-time multiplayer chat and notification delivery.
- [ ] Audit log, backup/restore and security tests.
