# Underworld backend architecture

## Isolation boundary

Underworld is a separate application under `underworld/` and must use its own backend project, credentials, auth configuration, storage, and deployment settings. It must never point to the existing production game's database or service.

The preview site is a static prototype. Its localStorage state, mock accounts, sample online counts, and chat messages are not authoritative game data.

## Proposed runtime

- Browser client: presentation, navigation, input validation for usability, and realtime subscriptions.
- Authentication: managed identity provider with verified sessions; display names are not identity.
- Game API: trusted server-side handlers for rewards, wallet transactions, mission completion, role changes, and other privileged operations.
- PostgreSQL: durable game state, ledger, content, audit history, and moderation records.
- Realtime: publish only room-authorized chat and presence updates.
- Object storage: avatars and approved player media, with strict ownership and file-size/type limits.
- Scheduled jobs: cooldown expiry, business cycles, events, and season transitions.

## Identity and authorization

- Resolve the authenticated account from the verified server session, never from a submitted user ID.
- Bootstrap the owner from a server-controlled secret/configuration value; do not create an owner by allowing a browser to choose a role.
- Store staff role and individual permission overrides in protected server-side records.
- Ignore or reject role/permission claims submitted in user-editable profile metadata.
- Every privileged operation checks the actor's current effective permissions on the server.
- Protected owner-only capabilities remain impossible to grant through overrides: owner identity changes, staff role assignment, global settings, world reset, and backup restore.
- Deputy owner, administrator, and moderator are operational roles, not alternate owners.
- Permission denials are logged without leaking private account information.

## Data domains

Expected entities, subject to migration review:
- accounts and public player profiles;
- staff assignments and permission overrides;
- character progression, skills, energy, unlocks;
- wallets and immutable wallet ledger;
- missions, mission attempts, reward claims;
- districts, NPCs, shops, businesses, properties, vehicles;
- inventory, market listings, reservations, trades;
- organizations, memberships, treasury ledger;
- chat rooms, room membership, messages, reports, moderation actions;
- events, seasons, challenges, achievements, leaderboard snapshots;
- audit events, backups, and operational configuration.

## Database security

- Enable row-level security on every table exposed through the public API.
- Keep owner-only records, ledgers, audit logs, and sensitive moderation data out of broad public read access.
- Policies must check both authentication and row/room ownership or membership; authenticated status alone is not sufficient.
- Never expose service-role or secret keys to the browser.
- Use database constraints and transactions for uniqueness, wallet invariants, inventory reservations, and idempotent rewards.
- Use server-only operations for sensitive multi-row transactions.
- Avoid privileged database functions unless strictly necessary; any such function must have a narrow execution grant, fixed search_path, explicit identity checks, and security review.
- Realtime subscriptions must be scoped to authorized rooms and tested against cross-account access.

## Wallet transaction contract

A wallet operation accepts a currency, positive integer amount, target account, reason, and idempotency key. The server derives the actor from the verified session and validates the operation's permission and limits.

The operation atomically:
1. validates actor, target, currency, amount, and reason;
2. checks the idempotency key;
3. appends a ledger entry with before/after accounting metadata;
4. updates or reconciles the wallet balance;
5. writes an audit event for privileged grants;
6. returns the committed transaction identifier and balance.

Clients cannot directly update wallet balances or insert ledger entries.

## Chat contract

- Every send checks authenticated sender, room membership, message length, rate limits, and moderation status.
- A client cannot choose another sender ID.
- Message history is fetched only for rooms the user can access.
- Realtime events are delivered only to authorized room subscribers.
- Moderation actions preserve evidence and audit who acted, when, and why.

## Operational safeguards

- No production database is provisioned or modified as part of this design.
- Creating a separate hosted backend may incur cost and requires choosing the correct organization and reviewing the quoted price.
- Before first public beta: backup/restore drill, permission penetration tests, wallet concurrency tests, account recovery checks, and abuse/rate-limit tests.
- World reset remains disabled until backup and restore are proven and re-authentication plus explicit confirmation are implemented.
