# Owner control matrix — Mafia Empire: Underworld

This is the product contract for the new game. It applies only to Underworld and must never be implemented by changing the existing production game.

## Current implementation status

The matrix below is the target product contract, not a claim that every row is already complete.

### Server-backed owner controls currently present in the preview
- Trusted owner identity and owner-only server authorization.
- Team roles and per-member permission grants/denies.
- Player moderation, private report queue with owner resolution, and audited profile corrections.
- Wallet grants and economy ledger visibility.
- World settings: energy cap/regen, action cooldown, XP per level, maximum level, chat availability/slow mode/message length, and event pause.
- Player skill training and owner-managed skill catalog (price, XP, cooldown, level cap).
- Core catalog editors: missions, businesses, vehicles, properties and inventory items.
- Six new modules: contracts, live events, collectibles, district influence, checkpoint racing and marketplace/auctions, each with owner controls and a dedicated Slovak manual.
- Announcements, event lifecycle and audit records.

### Still partial or not implemented as a server-authoritative owner workflow
- District catalog editing and skill bonuses integrated into all mission, vehicle and business calculations.
- Full organization/family administration and territory policy controls.
- A dedicated jail/appeals system, voice/video calling, moderator assignment for reports, report attachments and advanced player-history tooling.
- Scheduled announcement delivery, safe bulk operations, backup/restore and destructive world maintenance.
- Some demo screens and reset utilities remain local-only; they must not be presented as real account/world operations.

Only controls with a server action, authorization check, persistence and audit are considered implemented. A visible UI control alone is not sufficient.

## One authorization boundary

Every write operation must pass through the same server-side authorization service. UI visibility is not authorization. The server derives the actor from the authenticated session, resolves the trusted owner identity, loads the actor's current role and individual overrides, checks the requested capability, validates the target and records an audit event.

The browser must never be trusted to supply its own role, owner status, permissions, wallet balance, reward amount, ban status, timer completion or audit identity.

## Role hierarchy and immutable owner boundary

| Role | Color | Default responsibility |
|---|---|---|
| owner | red | All game and operational controls |
| deputy_owner | purple | Delegated operations only |
| administrator | blue | Delegated player support and game operations |
| moderator | green | Delegated chat/community moderation |
| player | standard | Normal player actions |

Only the trusted owner identity can:
- assign, revoke or change team roles;
- grant or revoke individual team permissions;
- change global game configuration and security settings;
- transfer owner identity;
- reset the world, restore a backup or perform destructive maintenance;
- change the owner-only permission policy.

The owner cannot be demoted or modified by another team member. No role or permission override can grant owner-only capabilities. Explicit denies take precedence over role defaults and grants.

## System-by-system control coverage

| Game system | Player capabilities | Owner controls | Required audit |
|---|---|---|---|
| Accounts and characters | Register, sign in, manage own character | Search, suspend, restore, rename under policy, reset individual character | Account/character changes |
| Profiles and privacy | Edit own bio, motto, avatar, visibility | Edit any profile, enforce privacy/safety, restore profile | Profile before/after |
| Friends and enemies | Request, accept, reject, remove, block/report | Resolve abuse reports; never silently impersonate a player | Relationship/moderation actions |
| Chat and messages | Send, react, report, mute locally | Room settings, slow mode, pin notices, mute/timeout/ban, review reports | Message moderation |
| Voice/calls | Request, accept, reject, block | Configure availability and safety controls; review abuse reports | Call metadata and moderation, not private call content by default |
| City and districts | Explore, travel, use district services | Create/edit/disable districts, descriptions, access and district events | World-content changes |
| Missions and story | Accept, progress, claim valid rewards | Create/edit/publish/archive missions and balance rewards | Mission and reward changes |
| Skills and progression | Train and unlock skills | Configure XP curves, caps, skill bonus rates and progression rules | Balance changes |
| Inventory and equipment | Earn, use, trade eligible items | Create items, configure drop rates and item availability | Item grants/removals |
| Vehicles and garage | Own, maintain and customize vehicles | Catalog, prices, stats and availability | Catalog/balance changes |
| Businesses and properties | Buy, operate, collect legitimate income | Catalog, ownership policy, costs, yields and suspensions | Ownership and economy changes |
| Economy and wallets | Earn/spend through validated actions | Configure economy, issue/revoke cash or credits with reason and limits | Immutable ledger entries |
| Market and trading | List, buy and sell permitted items | Fees, listing rules, market freezes and abuse resolution | Trade/market actions |
| Families and organizations | Create/apply/join, manage permitted roles | Edit, suspend/restore, member limit, remove members, transfer leadership | Membership/organization changes |
| Jail and penalties | View status, appeal where enabled | Set/release timeouts and penalties under policy | Actor, reason, duration, appeal |
| Timers and cooldowns | View and complete eligible timers | Configure timer rules and controlled corrections | Manual timer overrides |
| Events and seasons | Join events and claim earned rewards | Schedule, publish, pause, configure rewards and close events | Event lifecycle/reward changes |
| Leaderboards and achievements | View rankings and earn achievements | Configure seasons and correct proven data errors | Corrections |
| Rules, information and announcements | Read current published content | Draft, approve, publish and archive content | Content publication |
| Team and permissions | View public team identities | Assign roles and individual grants/denies | Every role/permission change |
| Reports and support | Submit and track own reports | Assign, investigate, resolve and escalate reports | Full case history |
| Backups and recovery | No direct access | Create/verify backups, restore with re-authentication and typed confirmation | Backup/restore lifecycle |
| Global configuration | No direct access | Feature flags, rates, limits, maintenance and security settings | Before/after configuration |

## Permission model

- Capabilities are named constants, not free-form strings.
- Currently delegable and server-enforced capabilities are `players:manage` and `chat:moderate`; all other high-impact controls remain owner-only until their separate team endpoints and UI are complete.
- Every endpoint and background job uses the same policy function.
- A permission check includes actor, capability, target and context.
- Target ownership and self-service boundaries are checked separately from team permissions.
- Owner-only capabilities are excluded from all delegable override lists.
- Permission changes take effect on the next authorized request; stale browser state cannot preserve revoked access.
- Sensitive actions require a reason and may require fresh authentication.

## Owner console navigation

1. Overview and service health
2. Players and character support
3. Profiles, friends, blocks and reports
4. Team, roles and per-member permission editor
5. Chat, calls and community safety
6. City, districts and world content
7. Missions, skills and progression
8. Inventory, vehicles, properties and businesses
9. Economy, wallets, market and ledger
10. Families, territory and organizations
11. Timers, jail and penalties
12. Events, seasons, rankings and achievements
13. Rules, information and announcements
14. Audit log
15. Backups, restore and maintenance
16. Global settings and feature flags

## Dangerous actions

World reset, restore, mass grants, mass bans and bulk account changes must be protected by:
- a capability check on the server;
- fresh owner authentication for destructive actions;
- a typed confirmation containing the exact target;
- a preview of the affected records;
- a verified recent backup where data could be lost;
- an immutable audit record;
- an idempotency key to prevent duplicate execution;
- a post-operation verification report.

A reset must never be implemented as a browser-side localStorage clear. A preview-only button must be labelled as a demo and must not imply a real account or world change.
