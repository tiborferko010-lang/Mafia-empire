# Release and regression gates — Mafia Empire: Underworld

The purpose of these gates is to prevent a feature change from breaking another feature. They apply to the isolated Underworld project only.

## Change workflow

1. Make changes only on `foundation/underworld-owner-panel` or a dedicated feature branch based on it.
2. Keep changes small and scoped to one domain at a time.
3. Before editing shared navigation, layout, state or authorization code, identify all dependent screens.
4. Add or update tests in the same change as the behavior.
5. Run syntax checks and the complete automated test suite.
6. Review the diff for accidental changes outside `underworld/`.
7. Let the preview service auto-deploy from the branch; never manually deploy after an auto-deploying commit.
8. Verify the deployment reached `live`, then smoke-test the affected screen and at least one adjacent screen.
9. Keep the pull request unmerged until the release gates pass and the owner explicitly approves promotion.
10. Never use the production database or production Render service for Underworld testing.

## Required automated test layers

### Domain and authorization
- owner identity is resolved from trusted server configuration;
- browser-supplied role and user metadata cannot grant privileges;
- every role default is tested;
- individual grants and denies are tested, including deny precedence;
- owner-only permissions cannot be delegated;
- non-owner cannot assign roles, edit global settings, reset or restore;
- target/self-service rules are tested;
- revoked permission is denied on the next request.

### Economy and progression
- balances cannot become negative unless an explicit game rule allows it;
- every wallet change has a ledger entry;
- duplicate requests cannot grant rewards twice;
- mission completion and reward claim are atomic;
- invalid client-supplied reward amounts are ignored;
- concurrent purchases cannot overspend a wallet.

### Profiles and social
- private profile fields are not returned to unauthorized viewers;
- friend requests have pending/accepted/rejected states;
- duplicate and self friend requests are rejected;
- block rules prevent disallowed contact;
- owner moderation actions are audited.

### Chat, calls and moderation
- message limits and rate limits are enforced server-side;
- mute/ban expiry is calculated on the server;
- blocked users cannot bypass restrictions through another room;
- call invitations require both parties to be eligible and online;
- private call media is not stored in ordinary audit logs.

### World, missions and timers
- district access and mission prerequisites are server-validated;
- timers cannot be shortened by changing the browser clock;
- jail and cooldown expiry use server time;
- event rewards can only be claimed once;
- disabled content cannot be newly entered or purchased.

### Owner operations
- every privileged operation has an audit entry;
- bulk actions preview their targets and require explicit confirmation;
- destructive actions require re-authentication and verified backup;
- restore has a documented rollback and verification procedure;
- the owner cannot accidentally remove their own owner identity.

## Manual smoke-test checklist

- [ ] Sign in and sign out.
- [ ] Open every navigation item on desktop and mobile.
- [ ] Move between City, Chat, Profile and Owner Console; verify no screen disappears or duplicates.
- [ ] Verify chat stays in the central game area and typed text is visible in the actual browser.\n- [ ] Verify chat sender identity, server timestamp, slow mode and maximum length are enforced.
- [ ] Verify district cards remain responsive at desktop, tablet and mobile widths.
- [ ] Verify profile visibility and friend/enemy lists.
- [ ] Verify wallet display agrees with the ledger.
- [ ] Verify timer displays do not grant rewards by themselves.\n- [ ] Verify contracts, events, collectibles, district influence, checkpoint races and market/auction settlement end-to-end.
- [ ] Verify owner-only controls are hidden for non-owners and rejected by the server.
- [ ] Verify role colors are consistent in profile, chat, online list and team list.
- [ ] Verify an error in one screen does not break navigation to another screen.
- [ ] Verify a preview deployment does not change the existing production app.

## Release blockers

A public release is blocked until:
- a separate Underworld backend/database is approved and provisioned;
- authentication, server-side authorization and row-level security are active;
- persistent data and multiplayer events are server-backed;
- critical domain and integration tests pass;
- backup restore has been rehearsed;
- abuse, privacy and security checks pass;
- browser/device smoke tests pass;
- the owner approves the release.

## Current reality

The deployed Render preview is a front-end demonstration. Its localStorage state is per browser and is not shared with other players. Mock calls are not voice calls. Demo moderation is not a real ban system. Demo owner actions do not alter real player accounts. This must remain explicit in the UI until the server implementation is complete.
