# Owner Panel – functional specification

## Navigation
- Overview: live population, active sessions, economy health, reports and events.
- Players: search, profiles, restrictions, support history.
- Team: owner, deputy owner, administrators, moderators; role color preview.
- World settings: progression, economy, skill curves, cooldowns and feature flags.
- World content: districts, locations, missions, businesses and events.
- Seasons: schedules, rewards and leaderboards.
- Audit log: who changed what, when, and why.
- Backups: verified snapshots and restore workflow.
- Reset: owner-only, backup-first, typed confirmation, re-authentication and immutable audit record.

## Authority rules
- Owner: all permissions.
- Deputy owner: operational management only; no global configuration, role assignment, owner management, reset, or restore.
- Administrator: player/account support, reports and incidents.
- Moderator: chat and report moderation only.
- Player: normal gameplay.

## Implementation constraints
- UI hiding is not authorization. Every endpoint must enforce permissions on the server.
- Role changes must be owner-only and audited.
- Owner identity is sourced from a trusted server-side account identifier.
- No reset endpoint is implemented until backup and restore are tested.
- All high-impact actions require re-authentication and audit records.
