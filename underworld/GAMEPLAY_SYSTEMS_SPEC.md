# Mafia Empire: Underworld — gameplay systems specification

This document defines the intended playable game, not a claim that these systems are already implemented. All features are scoped to the isolated Underworld project.

## Core player loop

1. Choose a district and discover available activities.
2. Accept a job, story mission, business task, race, or social activity.
3. Spend time, energy, equipment durability, or entry fees where appropriate.
4. Resolve the activity through a deterministic server-side result or a skill-based minigame.
5. Receive cash, respect, experience, items, or business materials.
6. Improve character skills, equipment, properties, and business operations.
7. Unlock new districts, story chapters, organizations, and higher-risk activities.

The loop must offer meaningful choices without requiring real-money purchases.

## Player identity and progression

- Character profile: display name, avatar, biography, level, experience, respect, reputation, district access, and account status.
- Attributes: strength, shooting, driving, intelligence, charisma, endurance, and stealth.
- Skills improve through relevant play and have visible caps, costs, and progression feedback.
- Level unlocks content; it must not automatically grant unrestricted power over other players.
- Energy and activity cooldowns must be server-authoritative and use UTC timestamps.
- New players receive a guided introduction and safe starter activities.

## Economy

Two separate balances:
- Cash (EUR display): earned and spent through ordinary gameplay, jobs, businesses, trading, vehicles, and property.
- Credits (CR): premium currency for cosmetics, convenience options, visual customizations, and clearly disclosed special offers.

Rules:
- Cash and credits are integer minor units, never floating-point amounts.
- Wallet changes are append-only ledger transactions; balance is derived or reconciled from the ledger.
- Every grant, purchase, reward, refund, and correction records actor, target, amount, currency, reason, source, and timestamp.
- The owner may grant cash or credits through a protected server operation; team members receive no wallet-grant right by default.
- Credits must not buy direct competitive combat power. No hidden odds or misleading offers.
- Client requests never submit an authoritative resulting balance; they request a transaction that the server validates.

## Districts and world

Initial districts:
1. Centrum — starter hub, safe services, shops, story introductions.
2. Prístav — logistics, deliveries, trade routes, maritime jobs.
3. Malá Itália — restaurants, social contacts, family-oriented storylines.
4. Priemyselná zóna — workshops, production, vehicle services.
5. Kasíno — games of chance only if separately reviewed and age/legal requirements are met; otherwise use skill-based tournaments and social venues.
6. Predmestie — housing, garages, lower-risk jobs, property progression.

Each district needs a distinct visual identity, NPC cast, services, unlock conditions, and activity pool.

## Businesses, property, and vehicles

- Businesses have ownership, level, operating costs, stock, staff slots, production cycles, and a transaction history.
- Property provides storage, customization, and progression utility.
- Vehicles have class, condition, handling, storage, and maintenance costs.
- Business and property income is calculated on the server with caps and anti-exploit checks.
- Market listings reserve inventory and currency atomically to prevent duplicate sales or double spending.

## Missions and minigames

- Story missions have prerequisites, objectives, outcomes, and replay rules.
- Repeatable jobs have cooldowns, risk bands, reward bands, and server-side anti-repeat limits.
- Minigames include driving, timing/precision, negotiation, and logic challenges.
- Skill checks must be transparent enough to understand and balanced through telemetry.
- A failed activity must return a clear outcome and must not silently consume rewards or duplicate costs.

## Organizations and social play

- Organizations have membership, ranks, shared goals, treasury ledger, upgrades, and an event calendar.
- Organization rank is separate from staff/admin role.
- Shared treasury actions require scoped permissions and auditable transactions.
- Global, organization, trade, and help chat rooms have independent moderation policies.
- Chat messages are persisted, rate-limited, reportable, and delivered in real time; the browser-only preview is not the multiplayer implementation.

## Live world

- Events and seasons have published start/end times, reward tables, and eligibility rules.
- NPC schedules and district activity can change by time of day.
- Leaderboards use defined scoring windows and anti-cheat validation.
- Daily/weekly challenges must be idempotent so retries cannot duplicate rewards.

## Release gates

A system is not considered complete until:
- server-side validation exists;
- data survives logout, refresh, and another device;
- authorization and economy tests pass;
- abuse cases and duplicate requests are tested;
- UI shows loading, success, and recoverable error states;
- telemetry and audit history are available for privileged actions;
- the feature is tested without changing the existing production game.
