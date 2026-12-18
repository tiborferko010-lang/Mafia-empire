# Owner Panel – functional specification

## Team permissions
The owner can customize permissions for each individual deputy owner, administrator, and moderator. Permissions have a role default plus per-member overrides:
- grants add an allowed capability;
- denies remove a capability that the role would normally have;
- deny overrides take precedence over grants/defaults.

The permission editor must display the effective permission list and save changes to the member record on the server. Every update is owner-only and audited.

## Delegable permissions
- View owner panel
- View team
- Manage players
- Moderate chat
- Manage reports
- Manage events
- Manage economy
- Manage world content
- Manage announcements

## Permanently owner-only
- Change global game settings
- Assign, change, or revoke team roles
- Reset the world
- Restore backups
- Change or transfer owner identity

These protected permissions cannot be granted by custom overrides, API payloads, or database-stored member overrides. Only the authenticated owner identity from trusted server configuration receives them.

## Roles and defaults
- Owner: all permissions.
- Deputy owner: operational management defaults, customizable by owner.
- Administrator: player/account support defaults, customizable by owner.
- Moderator: chat and report moderation defaults, customizable by owner.
- Player: normal gameplay.

## Implementation constraints
- UI hiding is not authorization. Every endpoint enforces effective permissions server-side.
- The owner alone can edit member permission overrides and role assignments.
- Every permission change must be audited with actor, target, old value, new value, timestamp, and reason.
- No reset endpoint is implemented until backup and restore are tested.
- High-impact actions require re-authentication and audit records.
