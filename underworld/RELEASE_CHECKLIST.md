# Underworld release checklist

This checklist is a hard gate. A green CI run or a live static preview is not a public-launch approval.

## Auth and account readiness
- [ ] Set the hosted Supabase Site URL to the Underworld preview/custom domain.
- [ ] Allow the exact signup and password-recovery redirect URLs.
- [ ] Configure a custom SMTP provider and verify signup, confirmation and recovery delivery.
- [ ] Keep email confirmation enabled.
- [ ] Enable leaked-password protection when the project plan supports it (Supabase Pro or above).
- [ ] Complete browser signup, confirmation, login, logout and password-reset tests.

## Gameplay acceptance
- [ ] Browser-test safe work missions, energy regeneration, action cooldowns, owner-configurable XP progression and skill training.
- [ ] Browser-test business purchase/income, garage purchase/selection, property purchase/rent and inventory purchase/use.
- [ ] Verify ledger balances against wallet balances after every purchase/reward.
- [ ] Browser-test profile privacy, friend requests, private enemy markers and leaderboard privacy.
- [ ] Browser-test family invite expiry/one-use behavior, membership, leadership transfer, directory privacy and family chat isolation.
- [ ] Browser-test announcements, events, daily/weekly contracts, collectible drops, district influence, checkpoint racing and marketplace/auction flows.\n- [ ] Browser-test chat typing visibility, sending, sender identity, slow mode, message length and family-room isolation.

## Owner and team
- [x] Assign the intended owner identity to FrankoNero in trusted Supabase app metadata.\n- [ ] Sign out/in with the owner account and browser-test full owner-panel access.
- [ ] Set the owner role using trusted server-side app metadata; refresh the owner's session and verify owner panel access.
- [ ] Verify each role and per-member grant/deny combination against server actions.
- [ ] Verify owner-only settings, XP curve, chat controls, catalog editors, wallet grants, moderation, broadcasts, all six new modules and event actions.
- [ ] Verify moderators cannot act on owner/team accounts.
- [ ] Verify audit records for all privileged actions.

## Reliability and launch
- [ ] Complete browser/device checks on desktop and mobile.
- [ ] Run abuse/rate-limit and concurrent transaction tests.
- [ ] Verify backup creation and restoration in a separate test environment.
- [ ] Run a recovery drill and confirm audit history.
- [ ] Run load checks and closed beta.
- [ ] Review Supabase security/performance/health findings and resolve all launch blockers.
- [ ] Keep the existing production game untouched until this checklist passes and a separate release decision is made.

## Current known blockers
- Auth redirect allowlist and custom SMTP are not yet configured/verified.\n- Owner role is assigned; a fresh sign-in is still required to refresh session claims and verify the full owner console.
- Leaked-password protection is disabled; the Supabase feature requires Pro or above.
- Full browser E2E, device, load, backup/restore and recovery tests remain outstanding.
- Owner account bootstrap is intentionally last.
