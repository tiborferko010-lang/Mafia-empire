alter table public.world_settings
 add column if not exists skill_bonuses_enabled boolean not null default true,
 add column if not exists driving_reward_bonus_percent_per_level numeric(5,2) not null default 1.00 check(driving_reward_bonus_percent_per_level between 0 and 5),
 add column if not exists driving_reward_bonus_max_percent numeric(5,2) not null default 20.00 check(driving_reward_bonus_max_percent between 0 and 100),
 add column if not exists negotiation_fee_discount_percent_per_level numeric(5,2) not null default 0.10 check(negotiation_fee_discount_percent_per_level between 0 and 1),
 add column if not exists negotiation_fee_discount_max_percent numeric(5,2) not null default 2.00 check(negotiation_fee_discount_max_percent between 0 and 20);
