require('dotenv').config();

const path = require('path');
const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { createClient } = require('@supabase/supabase-js');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '32kb' }));
app.use(express.static(path.join(__dirname, 'public')));

const PORT = Number(process.env.PORT || 3000);
const JWT_SECRET = process.env.JWT_SECRET;
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!JWT_SECRET || JWT_SECRET.length < 32) {
  throw new Error('Nastav JWT_SECRET (aspoň 32 znakov) v prostredí servera.');
}
if (!SUPABASE_URL || !SUPABASE_KEY) {
  throw new Error('Nastav SUPABASE_URL a SUPABASE_SECRET_KEY na serveri.');
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
});

const COOKIE_NAME = 'mafia_session';
const RANKS = [
  { xp: 0, name: 'Nováčik' }, { xp: 100, name: 'Pouličný zlodej' },
  { xp: 350, name: 'Kapsár' }, { xp: 1000, name: 'Gangster' },
  { xp: 2500, name: 'Pistolník' }, { xp: 5000, name: 'Vymahač' },
  { xp: 9000, name: 'Soldato' }, { xp: 15000, name: 'Capo' },
  { xp: 25000, name: 'Consigliere' }, { xp: 40000, name: 'Underboss' },
  { xp: 65000, name: 'Kmotr' }, { xp: 95000, name: 'Boss' },
  { xp: 150000, name: 'Don' }, { xp: 220000, name: 'Barón podsvetia' },
  { xp: 300000, name: 'Šéf kartelu' }, { xp: 400000, name: 'Kráľ podsvetia' },
  { xp: 520000, name: 'Boss všetkých bossov' }, { xp: 650000, name: 'Cisár podsvetia' },
  { xp: 800000, name: 'Nedotknuteľný' }, { xp: 1000000, name: 'Legenda' }
];

function rankForXp(xp) {
  let rank = RANKS[0].name;
  for (const item of RANKS) if (xp >= item.xp) rank = item.name;
  return rank;
}

function protectionRankMultiplier(xp, settings) {
  const index = RANKS.reduce((current, rank, i) => Number(xp || 0) >= rank.xp ? i : current, 0);
  const multipliers = settings?.protection_pricing?.rank_multipliers;
  const tier = index <= 3 ? 0 : index <= 7 ? 1 : index <= 11 ? 2 : index <= 15 ? 3 : 4;
  const value = Number(Array.isArray(multipliers) ? multipliers[tier] : NaN);
  return Number.isFinite(value) && value >= 1 && value <= 10 ? value : [1, 1.2, 1.4, 1.7, 2][tier];
}

function exchangeItemPrice(item, player, settings) {
  const base = Number(settings.exchange_prices[item.key] ?? item.price);
  if (!item.protectionHours) return base;
  return Math.ceil(base * protectionRankMultiplier(player?.xp, settings));
}

function readCookies(req) {
  const header = req.headers.cookie || '';
  const result = {};
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    try { result[key] = decodeURIComponent(value); } catch {}
  }
  return result;
}

function cookieIsSecure(req) {
  return req.secure || String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https' || process.env.NODE_ENV === 'production';
}
function setSessionCookie(res, token, req) {
  const secure = cookieIsSecure(req) ? '; Secure' : '';
  res.setHeader('Set-Cookie',
    COOKIE_NAME + '=' + encodeURIComponent(token) +
    '; HttpOnly; Path=/; SameSite=Lax; Max-Age=7776000' + secure
  );
}
function clearSessionCookie(res, req) {
  const secure = cookieIsSecure(req) ? '; Secure' : '';
  res.setHeader('Set-Cookie',
    COOKIE_NAME + '=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0' + secure
  );
}

// Jednoduchá serverová ochrana proti automatizovanému zahlcovaniu citlivých endpointov.
// Limity sú nezávislé pre jednotlivé IP adresy alebo prihlásené účty.
const rateLimitBuckets = new Map();
const chatSubscribers = new Set();
const activeActionLocks = new Set();
function publishChatMessage(message) {
  const event = 'data: ' + JSON.stringify(message) + '\n\n';
  for (const subscriber of chatSubscribers) {
    if (subscriber.writableEnded || subscriber.destroyed) {
      chatSubscribers.delete(subscriber);
      continue;
    }
    try { subscriber.write(event); }
    catch { chatSubscribers.delete(subscriber); }
  }
}
function rateLimit({ windowMs, max, key }) {
  return (req, res, next) => {
    const identity = String(key ? key(req) : (req.ip || req.socket?.remoteAddress || 'unknown'));
    const bucketKey = identity.slice(0, 180);
    const now = Date.now();
    let bucket = rateLimitBuckets.get(bucketKey);
    if (!bucket || now >= bucket.resetAt) {
      bucket = { count: 0, resetAt: now + windowMs };
      rateLimitBuckets.set(bucketKey, bucket);
    }
    if (bucket.count >= max) {
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))));
      return res.status(429).json({ error: 'Príliš veľa pokusov. Skús to znova o chvíľu.' });
    }
    bucket.count += 1;
    if (rateLimitBuckets.size > 5000) {
      for (const [storedKey, stored] of rateLimitBuckets) {
        if (now >= stored.resetAt) rateLimitBuckets.delete(storedKey);
      }
    }
    next();
  };
}

async function auth(req, res, next) {
  const token = readCookies(req)[COOKIE_NAME];
  if (!token) return res.status(401).json({ error: 'Nie si prihlásený.' });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.username = payload.username;
    const { data: account, error } = await supabase.from('players').select('is_banned, ban_until, ban_reason').eq('username', req.username).maybeSingle();
    if (error) throw error;
    if (!account) { clearSessionCookie(res, req); return res.status(401).json({ error: 'Hráčsky účet sa nenašiel.' }); }
    if (account.is_banned && (!Number(account.ban_until || 0) || Number(account.ban_until) > Date.now())) {
      clearSessionCookie(res, req);
      return res.status(403).json({ error: 'Tento účet je zablokovaný. Dôvod: ' + (account.ban_reason || 'Bez uvedenia dôvodu') });
    }
    if (account.is_banned) await supabase.from('players').update({ is_banned: false, ban_until: 0, ban_reason: '' }).eq('username', req.username);
    setSessionCookie(res, jwt.sign({ username: req.username }, JWT_SECRET, { expiresIn: '90d' }), req);
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') { clearSessionCookie(res, req); return res.status(401).json({ error: 'Prihlásenie vypršalo. Prihlás sa znova.' }); }
    console.error('Overenie relácie:', error.message);
    return res.status(503).json({ error: 'Prihlásenie sa dočasne nepodarilo overiť.' });
  }
}

const DEFAULT_ADVENT_GIFTS=Array.from({length:27},(_,i)=>({day:i+1,cash:1500+(i+1)*500,credits:[5,10,15,20,24,27].includes(i+1)?1:0,ammo:[3,8,13,18,23].includes(i+1)?25:0}));
const DEFAULT_GAME_SETTINGS = {
  site_content: { team: [], rules: 'Dodržiavaj pravidlá hry, správaj sa férovo k ostatným hráčom a nezneužívaj chyby systému.', info: 'Vitaj v Mafia Empire. Vybuduj si meno, získaj rešpekt a ovládni mesto.' },
  registration_rewards: { cash: 1000000, bank: 3000000, credits: 0, ammo: 100, vip_days: 3 },
  exchange_prices: { health: 20, rename: 500, vip2: 50, vip15: 300, vip30: 500, bank1m: 60, bank5m: 275, bank15m: 700, bankActions5: 10, bankActions30: 30, stone: 100, protection1: 30, protection12: 180, protection24: 300, protection48: 480, ammo500: 200, ammo5000: 1500, groupRobbery5: 35, doubleAttack: 760 },
  protection_pricing: { rank_multipliers: [1, 1.2, 1.4, 1.7, 2] },
  shooting: { session_seconds: 40, xp_per_level: 100, points_min: 1, points_max: 3, civilian_penalty: 3 },
  combat: { attack_ammo_cost: 10, attack_damage: 20, double_attack_damage: 40, attack_min_chance: 8, attack_max_chance: 92, failed_health_loss: 5, attack_xp: 20, attack_respect: 5, max_attacks_per_target_day: 5 },
  criminality_features: {"crimes":true,"group_robbery":true,"shooting":true,"player_murder":true,"car_theft":true,"racing":true,"drugs":true,"human_trade":true,"truck_robbery":true,"personal_goals":true,"missions":true,"red_light":true,"mafia_work":true,"daily_tasks":true,"advent_calendar":true,"mystery_package":true,"pharaoh":true,"pope":true},
  group_robbery: { enabled: true, daily_limit: 5, extra_attempts: 5, min_players: 3, reward_min: 3000, reward_max: 12000, fail_jail_seconds: 300, success_base_chance: 35, rank_bonus: 3, xp_reward: 40, roles: [{key:'leader',name:'Veliteľ',percent:40},{key:'driver',name:'Šofér',percent:35},{key:'hacker',name:'Technik',percent:25}] },
  rewards: { mission_cash_min: 70, mission_cash_max: 180, mission_xp_min: 12, mission_xp_max: 25 },
  difficulty: 'medium',
  player_robbery: { enabled:true, success_chance:42, steal_percent_min:5, steal_percent_max:15, jail_seconds:300, max_reward:25000 },
  player_car_theft: { enabled:true, success_chance:32, jail_seconds:480, wanted:12 },
  families: { enabled:true, creation_cost:100000, max_members:20, invite_only:false },
  jail: { bail_base:0, bail_per_minute:50, bail_max:50000 },
  mission_catalog: [
    {key:'courier',name:'Nočný kuriér',description:'Doruč tajnú zásielku cez mesto.',level:1,successChance:82,rewardMin:120,rewardMax:280,xpMin:8,xpMax:14,jail:120,enabled:true},
    {key:'warehouse',name:'Vykradnúť sklad',description:'Prenikni do skladu a odnes cenný tovar.',level:2,successChance:62,rewardMin:250,rewardMax:650,xpMin:12,xpMax:20,jail:300,enabled:true},
    {key:'escort',name:'Ozbrojený sprievod',description:'Ochráň zásielku pred konkurenčným gangom.',level:4,successChance:55,rewardMin:600,rewardMax:1200,xpMin:18,xpMax:28,jail:420,enabled:true},
    {key:'pharaoh',name:'Faraónova výprava',description:'Riskantná výprava za starobylým pokladom.',level:6,successChance:38,rewardMin:1200,rewardMax:2600,xpMin:24,xpMax:36,jail:600,enabled:true}
  ],
  crime_catalog: [
    { key:'candy', name:'Ukradnúť dieťaťu sladkosti', level:1, baseChance:67, rewardMin:20, rewardMax:55, jail:90, wanted:1, enabled:true },
    { key:'beggar', name:'Okradnúť žobráka', level:1, baseChance:35, rewardMin:45, rewardMax:100, jail:180, wanted:2, enabled:true },
    { key:'pickpocket', name:'Vrecková krádež na ulici', level:2, baseChance:30, rewardMin:100, rewardMax:240, jail:300, wanted:4, enabled:true },
    { key:'scooter', name:'Ukradnúť skúter', level:3, baseChance:26, rewardMin:250, rewardMax:500, jail:420, wanted:6, enabled:true },
    { key:'atm', name:'Vykradnúť bankomat', level:5, baseChance:22, rewardMin:600, rewardMax:1100, jail:600, wanted:10, enabled:true },
    { key:'jewels', name:'Ukradnúť šperky', level:7, baseChance:18, rewardMin:1200, rewardMax:2200, jail:900, wanted:14, enabled:true },
    { key:'museum', name:'Ukradnúť umenie z múzea', level:9, baseChance:16, rewardMin:2500, rewardMax:4500, jail:1200, wanted:20, enabled:true },
    { key:'president', name:'Uniesť prezidenta', level:12, baseChance:15, rewardMin:6000, rewardMax:10000, jail:1800, wanted:35, enabled:true }
  ],
  timers: { attack_seconds: 60, mission_seconds: 1800, crime_seconds: 90, surrender_jail_seconds: 600, car_theft_seconds: 180, race_seconds: 180, shooting_seconds: 390, boxing_seconds: 300, hi_lo_seconds: 300, safe_seconds: 300, case_seconds: 1800, truck_robbery_seconds: 900, flight_seconds: 900, gym_seconds: 43200 },
  vip: { bank_actions: 25, stock_fee: 0.015, construction_speed: 1.15, construction_discount: 0.10, junkyard_hours: 18, garage_slots: 3 },
  garage: { cars: [{model:'compact',name:'Mestský kompakt',price:18000,speed:5},{model:'sedan',name:'Rodinný sedan',price:32000,speed:6},{model:'sport',name:'Športové kupé',price:85000,speed:8},{model:'supercar',name:'Superšport',price:180000,speed:10}], repair_per_percent:120, sale_percent:65, max_cars:5 },
  racing: { reward_min:500, reward_max:2500, xp_min:8, xp_max:22, track_length:1000, minimum_seconds:12 },
  pharaoh: { enabled:true, stone_cost:100, success_chance:65, credits_min:50, credits_max:150, cash_min:5000, cash_max:25000, cooldown_days:7 },
  mystery_package: { enabled:true, cooldown_hours:6, cash_min:10000, cash_max:3000000, credits_min:1, credits_max:20, ammo_min:20, ammo_max:60 },
  drugs: { enabled:true, cooldown_seconds:600, buy_cost:2500, reward_min:4000, reward_max:12000, success_chance:60, fail_jail_seconds:300, wanted:5, xp_min:8, xp_max:18 },
  human_trade: { enabled:true, cooldown_hours:24, demand_refresh_hours:6, fail_jail_seconds:600, cash_per_person:5000, credits_per_person:1, ships:[{key:'skiff',name:'Rýchly čln',rent:10000,capacity:2,risk:12},{key:'coaster',name:'Pobrežná loď',rent:22000,capacity:5,risk:23},{key:'freighter',name:'Nákladná loď',rent:40000,capacity:10,risk:38}] },
  truck_robbery: { enabled:true, base_chance:38, reward_min:12000, reward_max:35000, fail_jail_seconds:900 },
  red_light: { enabled:true, open_cost:50000, max_staff:12, hire_cost:5000, income_per_staff_hour:1200, upkeep_per_staff_hour:250, base_income_per_level_hour:2500, upgrade_cost_base:30000, pope_sale_base:40000, pope_sale_per_level:25000, pope_sale_per_staff:3500, pope_cooldown_hours:168 },
  pope: { enabled:true, cooldown_hours:24, reward_per_hostess:12000, max_per_visit:5 },
  mafia_work: { enabled:true, cooldown_minutes:30, weekly_hours:24, reward_per_hour_base:1500, reward_per_rank_step:250 },
  daily_tasks: { enabled:true, reward_per_task:2500, completion_bonus:10000 },
  advent_calendar: { enabled:true, gifts:DEFAULT_ADVENT_GIFTS },
  personal_goals: { enabled:true, goals:[{"key":"level","name":"Rastúca legenda","description":"Dosiahni vyššiu hráčsku úroveň.","metric":"level","tiers":{"bronze":{"threshold":5,"cash":5000,"credits":0},"silver":{"threshold":15,"cash":20000,"credits":1},"gold":{"threshold":30,"cash":75000,"credits":3}}},{"key":"xp","name":"Skúsený veterán","description":"Nazbieraj skúsenosti a vybuduj si meno.","metric":"xp","tiers":{"bronze":{"threshold":1000,"cash":0,"credits":1},"silver":{"threshold":10000,"cash":0,"credits":3},"gold":{"threshold":50000,"cash":0,"credits":10}}},{"key":"respect","name":"Rešpekt ulíc","description":"Získaj rešpekt ostatných mafiánov.","metric":"respect","tiers":{"bronze":{"threshold":100,"cash":2500,"credits":0},"silver":{"threshold":500,"cash":10000,"credits":0},"gold":{"threshold":2000,"cash":30000,"credits":1}}},{"key":"race_wins","name":"Kráľ asfaltu","description":"Vyhraj mestské automobilové preteky.","metric":"race_wins","tiers":{"bronze":{"threshold":1,"cash":3000,"credits":0},"silver":{"threshold":10,"cash":12000,"credits":1},"gold":{"threshold":30,"cash":40000,"credits":3}}},{"key":"shooting_skill","name":"Ostré oko","description":"Zlepši svoju streleckú zručnosť.","metric":"shooting_skill","tiers":{"bronze":{"threshold":5,"cash":3000,"credits":0},"silver":{"threshold":20,"cash":12000,"credits":0},"gold":{"threshold":50,"cash":40000,"credits":2}}}] },
  balance: { minimum_success_chance:15, maximum_success_chance:90, pity_after_failures:3 }
};
async function getGameSettings() {
  const { data, error } = await supabase.from('config').select('settings').eq('id', 1).maybeSingle();
  if (error) throw error;
  const stored = data?.settings || {};
  return { ...DEFAULT_GAME_SETTINGS, ...stored,
    registration_rewards: { ...DEFAULT_GAME_SETTINGS.registration_rewards, ...(stored.registration_rewards || {}) },
    exchange_prices: { ...DEFAULT_GAME_SETTINGS.exchange_prices, ...(stored.exchange_prices || {}) },
    protection_pricing: { ...DEFAULT_GAME_SETTINGS.protection_pricing, ...(stored.protection_pricing || {}) },
    rewards: { ...DEFAULT_GAME_SETTINGS.rewards, ...(stored.rewards || {}) },
    difficulty: ['easy','medium','hard'].includes(stored.difficulty) ? stored.difficulty : DEFAULT_GAME_SETTINGS.difficulty,
    crime_catalog: (Array.isArray(stored.crime_catalog) ? stored.crime_catalog : DEFAULT_GAME_SETTINGS.crime_catalog).map(c => ({ ...c, baseChance: Math.max(0, Number(c.baseChance ?? 15)) })),
    
    shooting: { ...DEFAULT_GAME_SETTINGS.shooting, ...(stored.shooting || {}) },
    combat: { ...DEFAULT_GAME_SETTINGS.combat, ...(stored.combat || {}) },
    criminality_features: { ...DEFAULT_GAME_SETTINGS.criminality_features, ...(stored.criminality_features || {}) },
    group_robbery: { ...DEFAULT_GAME_SETTINGS.group_robbery, ...(stored.group_robbery || {}) },
    timers: { ...DEFAULT_GAME_SETTINGS.timers, ...(stored.timers || {}) },
    vip: { ...DEFAULT_GAME_SETTINGS.vip, ...(stored.vip || {}) },
    garage: { ...DEFAULT_GAME_SETTINGS.garage, ...(stored.garage || {}) },
    racing: { ...DEFAULT_GAME_SETTINGS.racing, ...(stored.racing || {}) },
    pharaoh: { ...DEFAULT_GAME_SETTINGS.pharaoh, ...(stored.pharaoh || {}) },
    mystery_package: { ...DEFAULT_GAME_SETTINGS.mystery_package, ...(stored.mystery_package || {}) },
    drugs: { ...DEFAULT_GAME_SETTINGS.drugs, ...(stored.drugs || {}) },
    human_trade: { ...DEFAULT_GAME_SETTINGS.human_trade, ...(stored.human_trade || {}), ships: Array.isArray(stored.human_trade?.ships) ? stored.human_trade.ships : DEFAULT_GAME_SETTINGS.human_trade.ships },
    truck_robbery: { ...DEFAULT_GAME_SETTINGS.truck_robbery, ...(stored.truck_robbery || {}) },
    personal_goals: { ...DEFAULT_GAME_SETTINGS.personal_goals, ...(stored.personal_goals || {}), goals:Array.isArray(stored.personal_goals?.goals)?stored.personal_goals.goals:DEFAULT_GAME_SETTINGS.personal_goals.goals },
    red_light: { ...DEFAULT_GAME_SETTINGS.red_light, ...(stored.red_light || {}) },
    pope: { ...DEFAULT_GAME_SETTINGS.pope, ...(stored.pope || {}) },
    mafia_work: { ...DEFAULT_GAME_SETTINGS.mafia_work, ...(stored.mafia_work || {}) },
    daily_tasks: { ...DEFAULT_GAME_SETTINGS.daily_tasks, ...(stored.daily_tasks || {}) },
    advent_calendar: { ...DEFAULT_GAME_SETTINGS.advent_calendar, ...(stored.advent_calendar || {}), gifts:Array.isArray(stored.advent_calendar?.gifts)?stored.advent_calendar.gifts:DEFAULT_ADVENT_GIFTS },
    balance: { ...DEFAULT_GAME_SETTINGS.balance, ...(stored.balance || {}) },
    countries: Array.isArray(stored.countries) ? stored.countries : DEFAULT_COUNTRIES,
    player_robbery: { ...DEFAULT_GAME_SETTINGS.player_robbery, ...(stored.player_robbery || {}) },
    player_car_theft: { ...DEFAULT_GAME_SETTINGS.player_car_theft, ...(stored.player_car_theft || {}) },
    families: { ...DEFAULT_GAME_SETTINGS.families, ...(stored.families || {}) },
    jail: { ...DEFAULT_GAME_SETTINGS.jail, ...(stored.jail || {}) },
    mission_catalog: Array.isArray(stored.mission_catalog) ? stored.mission_catalog : DEFAULT_GAME_SETTINGS.mission_catalog,
    car_theft_catalog: (Array.isArray(stored.car_theft_catalog) ? stored.car_theft_catalog : CAR_THEFT_CATALOG).map(c => ({ ...c, baseChance: Math.max(0, Number(c.baseChance ?? 15)) }))
  };
}

function publicPlayer(row) {
  const xp = Number(row.xp || 0);
  return {
    username: row.username,
    role: row.role || 'player',
    is_owner: row.role === 'owner',
    is_vip: row.role === 'owner' || Number(row.vip_until || 0) > Date.now(),
    health: Number(row.health ?? 100),
    ammo: Number(row.ammo || 0),
    bank_actions: Number(row.bank_actions ?? 20),
    miracle_stones: Number(row.miracle_stones || 0),
    protection_until: Number(row.protection_until || 0),
    cash: Number(row.cash || 0),
    bank: Number(row.bank || 0),
    level: Math.max(1, Number(row.level || 1), Math.floor(xp / 1000) + 1),
    xp,
    respect: Number(row.respect || 0),
    weapon_power: Number(row.weapon_power || 1),
    strength: Number(row.strength || 1),
    vip_until: Number(row.vip_until || 0),
    wanted: Number(row.wanted || 0),
    credits: Number(row.credits || 0),
    country: row.country || 'Nezaradený',
    rank: rankForXp(xp),
    jail_until: Number(row.jail_until || 0),
    shooting_skill: Number(row.shooting_skill || 0), shooting_xp: Number(row.shooting_xp || 0),
    double_attack_charges: Number(row.double_attack_charges || 0),
    personal_goal_badges: row.personal_goal_badges && typeof row.personal_goal_badges==='object' ? row.personal_goal_badges : {},
    show_personal_goals: row.show_personal_goals !== false
  };
}

async function loadPlayer(username) {
  const { data, error } = await supabase
    .from('players').select('*').eq('username', username).maybeSingle();
  if (error) throw error;
  if (data?.role === 'owner' && Number(data.vip_until || 0) < 8640000000000000) {
    const { error: vipError } = await supabase.from('players')
      .update({ vip_until: 8640000000000000 }).eq('username', username);
    if (vipError) throw vipError;
    data.vip_until = 8640000000000000;
  }
  return data;
}

async function currentPlayer(req, res) {
  try {
    const row = await loadPlayer(req.username);
    if (!row) {
      clearSessionCookie(res, req);
      res.status(401).json({ error: 'Hráčsky účet sa nenašiel.' });
      return null;
    }
    await supabase.from('players')
      .update({ last_active: new Date().toISOString() })
      .eq('username', req.username);
    return row;
  } catch (error) {
    console.error('Načítanie hráča zlyhalo:', error.message);
    res.status(500).json({ error: 'Nepodarilo sa načítať hráča.' });
    return null;
  }
}


async function writeAudit(actorUsername, action, targetUsername = null, details = {}) {
  try {
    const actor = await supabase.from('players').select('role').eq('username', actorUsername).maybeSingle();
    const { error } = await supabase.from('game_audit_logs').insert({
      actor_username: actorUsername,
      actor_role: actor.data?.role || 'player',
      action,
      target_username: targetUsername,
      details
    });
    if (error) console.error('Audit zápis:', error.message);
  } catch (error) {
    console.error('Audit zápis:', error.message);
  }
}

function safeAmount(value) {
  const amount = Math.floor(Number(value));
  return Number.isSafeInteger(amount) && amount > 0 && amount <= 10000000 ? amount : null;
}

app.get('/api/site-content', async (_req, res) => {
  try {
    const settings = await getGameSettings();
    const content = settings.site_content || DEFAULT_GAME_SETTINGS.site_content;
    const team = Array.isArray(content.team) ? content.team : [];
    const { data: staffRows, error: staffError } = await supabase.from('players')
      .select('username, staff_color, role').in('role', ['owner', 'admin', 'moderator', 'team']).limit(500);
    if (staffError) throw staffError;
    const staffByName = new Map((staffRows || []).map(member => [String(member.username).toLocaleLowerCase('sk'), member]));
    const publicTeam = team.map(member => {
      const staff = staffByName.get(String(member.name || '').toLocaleLowerCase('sk'));
      return { ...member, color: staff && /^#[0-9a-fA-F]{6}$/.test(String(staff.staff_color || '')) ? staff.staff_color : (staff?.role === 'owner' ? '#ff4b5c' : '#b88a43') };
    });
    res.json({ site_content: { team: publicTeam, rules: String(content.rules || ''), info: String(content.info || '') } });
  } catch (error) {
    console.error('Obsah stránky:', error.message);
    res.status(500).json({ error: 'Obsah stránky sa nepodarilo načítať.' });
  }
});

app.get('/api/overview', async (_req, res) => {
  try {
    const onlineSince = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const activeSince = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const [{ count: totalPlayers, error: totalError }, { count: onlinePlayers, error: onlineError }, { count: activePlayers, error: activeError }, { data: config, error: configError }] = await Promise.all([
      supabase.from('players').select('username', { count: 'exact', head: true }),
      supabase.from('players').select('username', { count: 'exact', head: true }).gte('last_active', onlineSince),
      supabase.from('players').select('username', { count: 'exact', head: true }).gte('last_active', activeSince),
      supabase.from('config').select('*').eq('id', 1).maybeSingle()
    ]);
    if (totalError || onlineError || activeError || configError) throw totalError || onlineError || activeError || configError;
    res.json({
      totalPlayers: totalPlayers || 0,
      activePlayers: activePlayers || 0,
      onlinePlayers: onlinePlayers || 0,
      happyHour: Number(config?.happy_hour_multiplier || 1) > 1,
      announcement: config?.announcement || ''
    });
  } catch (error) {
    console.error('Overview:', error.message);
    res.status(500).json({ error: 'Svet sa nepodarilo načítať.' });
  }
});

app.post('/api/register', rateLimit({ windowMs: 60 * 60 * 1000, max: 5, key: req => 'register:' + (req.ip || req.socket?.remoteAddress || 'unknown') }), async (req, res) => {
  try {
    const username = String(req.body.username || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    if (!/^[\p{L}\p{N}_-]{3,20}$/u.test(username)) {
      return res.status(400).json({ error: 'Meno musí mať 3–20 znakov (písmená, čísla, _ alebo -).' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return res.status(400).json({ error: 'Zadaj platnú e-mailovú adresu.' });
    }
    if (password.length < 8 || password.length > 72) {
      return res.status(400).json({ error: 'Heslo musí mať 8 až 72 znakov.' });
    }

    const { data: existing, error: findError } = await supabase
      .from('players').select('username').ilike('username', username).limit(1);
    if (findError) throw findError;
    if (existing?.length) return res.status(409).json({ error: 'Toto mafiánske meno už niekto používa.' });

    const { data: existingEmail, error: emailError } = await supabase
      .from('players').select('username').eq('email', email).limit(1);
    if (emailError) throw emailError;
    if (existingEmail?.length) return res.status(409).json({ error: 'Tento e-mail už má vytvorený účet.' });

    const password_hash = await bcrypt.hash(password, 12);
    const ownerName = String(process.env.OWNER_USERNAME || '').trim().toLowerCase();
    const role = ownerName && username.toLowerCase() === ownerName ? 'owner' : 'player';
    const now = Date.now();
    const settings = await getGameSettings();
    const start = settings.registration_rewards;

    const { data: created, error } = await supabase.from('players').insert({
      username, email, password_hash, role,
      cash: Number(start.cash), bank: Number(start.bank), credits: Number(start.credits || 0), respect: 0, energy: 100, max_energy: 100,
      health: 100, ammo: Number(start.ammo), bank_actions: Number(start.vip_days) > 0 ? Number(settings.vip.bank_actions || 25) : 20, miracle_stones: 0, protection_until: 0, registration_ip: req.ip || null,
      weapon_power: 1, strength: 1, vip_until: Date.now() + Number(start.vip_days) * 86400000,
      jail_until: 0, last_energy_update: now,
      level: 1, xp: 0, wanted: 0, country: 'Slovensko',
      last_active: new Date().toISOString()
    }).select('*').single();

    if (error) {
      if (error.code === '23505') return res.status(409).json({ error: 'Toto mafiánske meno alebo e-mail už niekto používa.' });
      throw error;
    }
    const token = jwt.sign({ username: created.username }, JWT_SECRET, { expiresIn: '90d' });
    setSessionCookie(res, token, req);
    res.status(201).json({ player: publicPlayer(created) });
  } catch (error) {
    console.error('Registrácia:', error.message);
    res.status(500).json({ error: 'Registrácia sa nepodarila. Skontroluj nastavenie servera.' });
  }
});

app.post('/api/login', rateLimit({ windowMs: 15 * 60 * 1000, max: 12, key: req => 'login:' + (req.ip || req.socket?.remoteAddress || 'unknown') }), async (req, res) => {
  try {
    const identifier = String(req.body.identifier || req.body.username || '').trim();
    const password = String(req.body.password || '');
    if (!identifier || !password) return res.status(400).json({ error: 'Vyplň e-mail alebo mafiánske meno a heslo.' });

    const isEmail = identifier.includes('@');
    if (isEmail && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier) || identifier.length > 254)) {
      return res.status(400).json({ error: 'Zadaj platný e-mail alebo mafiánske meno.' });
    }
    if (!isEmail && !/^[\p{L}\p{N}_-]{3,20}$/u.test(identifier)) {
      return res.status(400).json({ error: 'Zadaj platný e-mail alebo mafiánske meno.' });
    }
    const playerQuery = supabase.from('players').select('*');
    const { data: player, error } = await (isEmail
      ? playerQuery.eq('email', identifier.toLowerCase())
      : playerQuery.ilike('username', identifier)).maybeSingle();
    if (error) throw error;
    if (!player || !(await bcrypt.compare(password, player.password_hash))) return res.status(401).json({ error: 'Nesprávne meno alebo heslo.' });
    if (player.is_banned && (!Number(player.ban_until || 0) || Number(player.ban_until) > Date.now())) return res.status(403).json({ error: 'Tento účet je zablokovaný. Dôvod: ' + (player.ban_reason || 'Bez uvedenia dôvodu') });
    if (player.is_banned) await supabase.from('players').update({ is_banned: false, ban_until: 0, ban_reason: '' }).eq('username', player.username);

    const token = jwt.sign({ username: player.username }, JWT_SECRET, { expiresIn: '90d' });
    setSessionCookie(res, token, req);
    await supabase.from('players')
      .update({ last_active: new Date().toISOString() })
      .eq('username', player.username);
    res.json({ player: publicPlayer(player) });
  } catch (error) {
    console.error('Prihlásenie:', error.message);
    res.status(500).json({ error: 'Prihlásenie sa nepodarilo.' });
  }
});


app.post('/api/password-reset/request', rateLimit({ windowMs: 60 * 60 * 1000, max: 4, key: req => 'password-reset:' + (req.ip || req.socket?.remoteAddress || 'unknown') }), async (req, res) => {
  const genericMessage = 'Ak účet s touto e-mailovou adresou existuje, bol odoslaný odkaz na obnovu hesla.';
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return res.status(200).json({ message: genericMessage });
    }
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) return res.status(503).json({ error: 'Obnova hesla ešte nie je aktivovaná. Chýba nastavenie e-mailovej služby.' });

    const { data: account, error } = await supabase.from('players')
      .select('username,email').eq('email', email).maybeSingle();
    if (error) throw error;
    if (!account) return res.json({ message: genericMessage });

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    await supabase.from('password_reset_tokens').delete().eq('username', account.username).is('used_at', null);
    const { error: insertError } = await supabase.from('password_reset_tokens').insert({
      username: account.username, token_hash: tokenHash, expires_at: expiresAt
    });
    if (insertError) throw insertError;

    const baseUrl = String(process.env.PUBLIC_APP_URL || 'https://mafia-empire.onrender.com').replace(/\/$/, '');
    const resetUrl = baseUrl + '/?reset=' + encodeURIComponent(rawToken);
    const from = process.env.RESEND_FROM || 'Mafia Empire <onboarding@resend.dev>';
    const mail = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from, to: [account.email], subject: 'Obnovenie hesla – Mafia Empire',
        html: '<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#222"><h2>Obnovenie hesla</h2><p>Dostali sme žiadosť o zmenu hesla účtu Mafia Empire.</p><p><a href="' + resetUrl + '" style="display:inline-block;padding:12px 20px;background:#b88a43;color:#111;text-decoration:none;border-radius:6px;font-weight:bold">Nastaviť nové heslo</a></p><p>Odkaz platí 30 minút a možno ho použiť iba raz. Ak si o obnovu nežiadal, tento e-mail ignoruj.</p></div>'
      })
    });
    if (!mail.ok) {
      await supabase.from('password_reset_tokens').delete().eq('token_hash', tokenHash);
      const detail = await mail.text();
      console.error('Resend password reset failed:', mail.status, detail.slice(0, 500));
      return res.status(502).json({ error: 'E-mail sa nepodarilo odoslať. Skontroluj nastavenie Resend.' });
    }
    return res.json({ message: genericMessage });
  } catch (error) {
    console.error('Žiadosť o obnovu hesla:', error.message);
    return res.status(500).json({ error: 'Obnovu hesla sa nepodarilo pripraviť.' });
  }
});

app.post('/api/password-reset/confirm', rateLimit({ windowMs: 15 * 60 * 1000, max: 8, key: req => 'password-reset-confirm:' + (req.ip || req.socket?.remoteAddress || 'unknown') }), async (req, res) => {
  try {
    const token = String(req.body.token || '');
    const password = String(req.body.password || '');
    if (!/^[a-f0-9]{64}$/.test(token)) return res.status(400).json({ error: 'Odkaz na obnovu hesla je neplatný alebo vypršal.' });
    if (password.length < 8 || password.length > 72) return res.status(400).json({ error: 'Heslo musí mať 8 až 72 znakov.' });

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const { data: reset, error } = await supabase.from('password_reset_tokens')
      .select('id,username,expires_at,used_at').eq('token_hash', tokenHash).maybeSingle();
    if (error) throw error;
    if (!reset || reset.used_at || new Date(reset.expires_at).getTime() <= Date.now()) {
      return res.status(400).json({ error: 'Odkaz na obnovu hesla je neplatný alebo vypršal. Požiadaj o nový.' });
    }

    const password_hash = await bcrypt.hash(password, 12);
    const { error: updateError } = await supabase.from('players').update({ password_hash }).eq('username', reset.username);
    if (updateError) throw updateError;
    const { error: usedError } = await supabase.from('password_reset_tokens')
      .update({ used_at: new Date().toISOString() }).eq('id', reset.id).is('used_at', null);
    if (usedError) throw usedError;
    await supabase.from('password_reset_tokens').delete().eq('username', reset.username).neq('id', reset.id);
    return res.json({ success: true, message: 'Heslo bolo zmenené. Teraz sa môžeš prihlásiť.' });
  } catch (error) {
    console.error('Potvrdenie obnovy hesla:', error.message);
    return res.status(500).json({ error: 'Nové heslo sa nepodarilo uložiť.' });
  }
});

app.post('/api/logout', (req, res) => {
  clearSessionCookie(res, req);
  res.json({ success: true });
});

// Majiteľský centrálny prepínač pre všetky položky sekcie KRIMINALITA.
app.use('/api', async (req, res, next) => {
  try {
    const token = readCookies(req)[COOKIE_NAME];
    if (!token) return next();
    let payload;
    try { payload = jwt.verify(token, JWT_SECRET); } catch { return next(); }
    const p = req.path;
    let key = null;
    if (p === '/crimes' || p === '/crimes/commit') key = 'crimes';
    else if (p.startsWith('/group-robbery')) key = 'group_robbery';
    else if (p.startsWith('/shooting')) key = 'shooting';
    else if (p === '/player/action' && String(req.body?.action || '') === 'attack') key = 'player_murder';
    else if (p.startsWith('/car-thefts') || p.startsWith('/player-car-theft')) key = 'car_theft';
    else if (p.startsWith('/racing')) key = 'racing';
    else if (p.startsWith('/drugs')) key = 'drugs';
    else if (p.startsWith('/human-trade')) key = 'human_trade';
    else if (p.startsWith('/truck-robbery')) key = 'truck_robbery';
    else if (p.startsWith('/personal-goals')) key = 'personal_goals';
    else if (p.startsWith('/missions') || p === '/action/mission') key = 'missions';
    else if (p.startsWith('/red-light')) key = 'red_light';
    else if (p.startsWith('/mafia-work')) key = 'mafia_work';
    else if (p.startsWith('/daily-tasks')) key = 'daily_tasks';
    else if (p.startsWith('/advent-calendar')) key = 'advent_calendar';
    else if (p.startsWith('/mystery-package')) key = 'mystery_package';
    else if (p.startsWith('/pharaoh')) key = 'pharaoh';
    else if (p.startsWith('/pope')) key = 'pope';
    else if (p.startsWith('/families') || p.startsWith('/family')) key = 'families';
    if (!key) return next();
    const settings = await getGameSettings();
    if (key === 'families' && settings.families?.enabled === false) return res.status(403).json({ error: 'Rodiny sú momentálne vypnuté majiteľom hry.' });
    if (key !== 'families' && settings.criminality_features?.[key] === false) {
      return res.status(403).json({ error: 'Túto funkciu momentálne vypol majiteľ hry.' });
    }
    return next();
  } catch (error) {
    console.error('Kontrola povolenia funkcie:', error.message);
    return res.status(503).json({ error: 'Nastavenia hry sa dočasne nepodarilo overiť.' });
  }
});

// Zamedzí súbežnému dvojitému odoslaniu rovnakej hernej akcie jedným účtom.
app.use('/api', (req, res, next) => {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();
  if (['/register', '/login', '/logout', '/chat'].includes(req.path)) return next();
  const token = readCookies(req)[COOKIE_NAME];
  if (!token) return next();
  let payload;
  try { payload = jwt.verify(token, JWT_SECRET); }
  catch { return next(); }
  const lockKey = String(payload.username || '').toLocaleLowerCase('sk') + ':' + req.method + ':' + req.path;
  if (activeActionLocks.has(lockKey)) {
    return res.status(409).json({ error: 'Táto akcia sa už spracúva. Počkaj na jej dokončenie.' });
  }
  activeActionLocks.add(lockKey);
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    activeActionLocks.delete(lockKey);
  };
  res.on('finish', release);
  res.on('close', release);
  next();
});

app.get('/api/me', auth, async (req, res) => {
  try{
    let row=await currentPlayer(req,res);if(!row)return;
    const settings=await getGameSettings();
    const awarded=settings.criminality_features?.personal_goals===false?{row,rewards:{cash:0,credits:0},unlocked:[]}:await awardPersonalGoals(row,settings.personal_goals,req.username);
    row=awarded.row||row;
    res.json({player:publicPlayer(row),personalGoalRewards:awarded.rewards,personalGoalsUnlocked:awarded.unlocked});
  }catch(error){console.error('Načítanie hráča:',error.message);res.status(500).json({error:'Údaje hráča sa nepodarilo načítať.'});}
});

app.get('/api/missions',auth,async(req,res)=>{
 try{const [row,settings]=await Promise.all([loadPlayer(req.username),getGameSettings()]);if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});if(!countryFeatureEnabled(settings,row.country||'Slovensko','missions'))return res.status(403).json({error:'Misie sú v tejto krajine vypnuté.'});res.json({missions:settings.mission_catalog.filter(m=>m.enabled!==false).map(m=>({...m,unlocked:Number(row.level||1)>=Number(m.level||1),in_jail:Number(row.jail_until||0)>Date.now()})),remaining:Math.max(0,Math.ceil((Number(row.next_mission_at||0)-Date.now())/1000))});}
 catch(e){res.status(500).json({error:'Misie sa nepodarilo načítať.'});}
});
app.post('/api/action/mission', auth, async (req, res) => {
 try{
  const [row,settings]=await Promise.all([loadPlayer(req.username),getGameSettings()]);if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});
  const now=Date.now();if(!countryFeatureEnabled(settings,row.country||'Slovensko','missions'))return res.status(403).json({error:'Misie sú v tejto krajine vypnuté.'});if(Number(row.jail_until||0)>now)return res.status(400).json({error:'Si vo väzení. Najprv si odpykaj trest.'});
  if(Number(row.next_mission_at||0)>now)return res.status(429).json({error:'Ďalšiu misiu môžeš vykonať po uplynutí časovača.'});
  const mission=settings.mission_catalog.find(m=>m.key===String(req.body.mission_key||'' )&&m.enabled!==false);if(!mission)return res.status(400).json({error:'Vyber platnú misiu.'});
  if(Number(row.level||1)<Number(mission.level||1))return res.status(400).json({error:'Na túto misiu potrebuješ úroveň '+mission.level+'.'});
  const difficultyBonus=settings.difficulty==='easy'?12:settings.difficulty==='hard'?-12:0;
  const chance=Math.max(5,Math.min(95,Number(mission.successChance||50)+difficultyBonus+Math.max(0,Math.floor((Number(row.level||1)-Number(mission.level||1))/3))));
  const success=Math.random()*100<chance,caught=!success&&Math.random()<0.65;
  const reward=success?Math.floor(Number(mission.rewardMin)+Math.random()*(Number(mission.rewardMax)-Number(mission.rewardMin)+1)):0;
  const xp=success?Math.floor(Number(mission.xpMin)+Math.random()*(Number(mission.xpMax)-Number(mission.xpMin)+1)):0;
  const jailSeconds=caught?Math.round(Number(mission.jail||300)*(settings.difficulty==='hard'?1.25:settings.difficulty==='easy'?.8:1)):0;
  const xpTotal=Number(row.xp||0)+xp;
  const patch={cash:Number(row.cash||0)+reward,xp:xpTotal,level:Math.max(Number(row.level||1),Math.floor(xpTotal/1000)+1),respect:Number(row.respect||0)+(success?Math.max(1,Math.floor(xp/3)):0),wanted:Math.min(100,Number(row.wanted||0)+(success?2:5)),jail_until:caught?now+jailSeconds*1000:Number(row.jail_until||0),last_mission_at:now,next_mission_at:now+Number(settings.timers.mission_seconds||1800)*1000,last_active:new Date().toISOString()};
  const {data:updated,error}=await supabase.from('players').update(patch).eq('username',req.username).select('*').single();if(error)throw error;
  await writeAudit(req.username,'mission_completed',req.username,{mission:mission.key,success,caught,reward,xp,jailSeconds,chance});
  const result=success?'Misia „'+mission.name+'“ úspešná! Získal si '+reward.toLocaleString('sk-SK')+' € a '+xp+' XP.':caught?'Misia „'+mission.name+'“ zlyhala. Polícia ťa chytila, stratil si čas a ideš do väzenia na '+jailSeconds+' sekúnd. Odmena: 0 €.':'Misia „'+mission.name+'“ sa nepodarila, ale unikol si polícii. Odmena: 0 €.';
  res.json({player:publicPlayer(updated),success,caught,reward,xp,jailSeconds,result});
 }catch(error){console.error('Misia:',error.message);res.status(500).json({error:'Misiu sa nepodarilo dokončiť.'});}
});


const CRIMES = [
  { key: 'candy', name: 'Ukradnúť dieťaťu sladkosti', level: 1, baseChance: 67, reward: [20, 55], xp: [4, 8], wanted: 1, jail: 90, description: 'Malá pouličná krádež s nízkym výnosom.' },
  { key: 'beggar', name: 'Okradnúť žobráka', level: 1, baseChance: 14, reward: [45, 100], xp: [6, 10], wanted: 2, jail: 180, description: 'Riziková krádež drobnej hotovosti.' },
  { key: 'pickpocket', name: 'Vrecková krádež na ulici', level: 2, baseChance: 7, reward: [100, 240], xp: [8, 14], wanted: 4, jail: 300, description: 'Skús okradnúť nič netušiaceho chodca.' },
  { key: 'scooter', name: 'Ukradnúť skúter', level: 3, baseChance: 0, reward: [250, 500], xp: [12, 20], wanted: 6, jail: 420, description: 'Zmocni sa zaparkovaného skútra.' },
  { key: 'atm', name: 'Vykradnúť bankomat', level: 5, baseChance: 0, reward: [600, 1100], xp: [20, 32], wanted: 10, jail: 600, description: 'Pokús sa dostať k hotovosti z bankomatu.' },
  { key: 'jewels', name: 'Ukradnúť šperky', level: 7, baseChance: 0, reward: [1200, 2200], xp: [30, 48], wanted: 14, jail: 900, description: 'Vykradni klenotníctvo.' },
  { key: 'museum', name: 'Ukradnúť umenie z múzea', level: 9, baseChance: 0, reward: [2500, 4500], xp: [45, 65], wanted: 20, jail: 1200, description: 'Veľká lúpež s vysokým rizikom.' },
  { key: 'president', name: 'Uniesť prezidenta', level: 12, baseChance: 5, reward: [6000, 10000], xp: [70, 100], wanted: 35, jail: 1800, description: 'Najnebezpečnejšia akcia v meste.' }
];

app.get('/api/timers', auth, async (req, res) => {
  try {
    const row = await loadPlayer(req.username);
    if (!row) return res.status(404).json({ error: 'Hráč sa nenašiel.' });
    const now = Date.now();
    const settings = await getGameSettings();
    const pharaohLast = await supabase.from('game_audit_logs').select('created_at').eq('actor_username',req.username).eq('action','pharaoh_attempt').order('created_at',{ascending:false}).limit(1).maybeSingle();
    if (pharaohLast.error) throw pharaohLast.error;
    const pharaohReadyAt = pharaohLast.data ? new Date(pharaohLast.data.created_at).getTime() + Number(settings.pharaoh.cooldown_days||7)*86400000 : 0;
    const systemCarReadyAt = Number(row.next_car_theft_at || 0) > now ? Number(row.next_car_theft_at) : 0;
        const [humanTradeLast,truckLast,drugsLast,mysteryLast]=await Promise.all([
      supabase.from('game_audit_logs').select('created_at').eq('actor_username',req.username).eq('action','human_trade_run').order('created_at',{ascending:false}).limit(1).maybeSingle(),
      supabase.from('game_audit_logs').select('created_at').eq('actor_username',req.username).eq('action','truck_robbery_run').order('created_at',{ascending:false}).limit(1).maybeSingle(),
      supabase.from('game_audit_logs').select('created_at').eq('actor_username',req.username).eq('action','drug_deal').order('created_at',{ascending:false}).limit(1).maybeSingle(),
      supabase.from('game_audit_logs').select('created_at').eq('actor_username',req.username).eq('action','mystery_package_open').order('created_at',{ascending:false}).limit(1).maybeSingle(),
    ]);
    for(const result of [humanTradeLast,truckLast,drugsLast,mysteryLast])if(result.error)throw result.error;
    const lastAt=result=>result.data?.created_at?new Date(result.data.created_at).getTime():0;
    const mafiaCfg=settings.mafia_work||DEFAULT_GAME_SETTINGS.mafia_work,redCfg=settings.red_light||DEFAULT_GAME_SETTINGS.red_light,redState=redLightState(row);
    const redSaleReadyAt=redState.sold_at+Number(redCfg.pope_cooldown_hours||168)*3600000;
    const popeCfg=settings.pope||DEFAULT_GAME_SETTINGS.pope,popeState=row.pope_state&&typeof row.pope_state==='object'?row.pope_state:{},popeReadyAt=Number(popeState.last_sent_at||0)+Number(popeCfg.cooldown_hours||24)*3600000;
    const timers = [
      { key:'jail', icon:'🔒', name:'Väzenie', readyAt:Number(row.jail_until || 0) },
      { key:'crime', icon:'🕵️', name:'Zločin', readyAt:Number(row.next_crime_at || 0) },
      { key:'group-robbery', icon:'♟', name:'Skupinová lúpež – otvor sekciu', readyAt:0 },
      { key:'car', icon:'🚗', name:'Krádež áut', readyAt:systemCarReadyAt },
      { key:'attack', icon:'🎯', name:'Útok na hráča', readyAt:Number(row.next_attack_at || 0) },
      { key:'shooting', icon:'🎯', name:'Strelnica', readyAt:Number(row.next_shooting_at || 0) },
      { key:'race', icon:'🏁', name:'Preteky', readyAt:Number(row.next_race_at || 0) },
      { key:'boxing', icon:'🥊', name:'Boxerský klub', readyAt:Number(row.next_boxing_at || 0) },
      { key:'mission', icon:'📋', name:'Misie', readyAt:Number(row.next_mission_at || 0) },
      { key:'daily-tasks', icon:'📅', name:'Denné úlohy – reset', readyAt:Date.UTC(new Date(now).getUTCFullYear(),new Date(now).getUTCMonth(),new Date(now).getUTCDate()+1) },
      ...(adventWindow(now).active?[{key:'advent-calendar',icon:'🎄',name:'Adventný kalendár – ďalšie okienko',readyAt:Date.UTC(new Date(now).getUTCFullYear(),11,new Date(now).getUTCDate()+1)}]:[]),
      { key:'pharaoh', icon:'𓂀', name:'Faraón', readyAt:pharaohReadyAt },
      { key:'truck-robbery', icon:'🚛', name:'Lúpež kamiónu', readyAt:lastAt(truckLast)+Number(settings.timers.truck_robbery_seconds||900)*1000 },
      { key:'human-trade', icon:'🚢', name:'Námorná udalosť', readyAt:lastAt(humanTradeLast)+Number(settings.human_trade.cooldown_hours||24)*3600000 },
      { key:'drugs', icon:'📦', name:'Drogová aktivita', readyAt:lastAt(drugsLast)+Number(settings.drugs.cooldown_seconds||600)*1000 },
      { key:'mystery-package', icon:'🎁', name:'Záhadný balíček', readyAt:lastAt(mysteryLast)+Number(settings.mystery_package.cooldown_hours||6)*3600000 },
      { key:'mafia-work', icon:'💼', name:'Práca pre mafiu', readyAt:mafiaWorkSummary(row,mafiaCfg,now).readyAt },
      ...(redState.level>0?[{key:'red-light-income',icon:'🌹',name:'Príjem nočného podniku',readyAt:redState.last_income_at+3600000}]:[]),
      { key:'red-light-sale', icon:'🌹', name:'Dohoda s pápežom – predaj podniku', readyAt:redSaleReadyAt },
      { key:'pope-delegation', icon:'👑', name:'Pápežova spoločenská delegácia', readyAt:popeReadyAt }
    ].filter(t => t.key !== 'jail' || t.readyAt > now).map(t => ({ ...t, remaining:Math.max(0, Math.ceil((t.readyAt-now)/1000)), ready:t.readyAt <= now }));
    res.json({ timers, serverNow:now, jailUntil:Number(row.jail_until || 0) });
  } catch (error) {
    console.error('Čakacie doby:', error.message);
    res.status(500).json({ error:'Čakacie doby sa nepodarilo načítať.' });
  }
});

app.get('/api/pharaoh', auth, async (req,res)=>{
 try{
  const [row,settings]=await Promise.all([loadPlayer(req.username),getGameSettings()]);
  if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});
  const cfg=settings.pharaoh, country=row.country||'Slovensko';
  if(!countryFeatureEnabled(settings,country,'pharaoh')) return res.json({enabled:false,stones:Number(row.miracle_stones||0),used:false,remaining:0,settings:cfg,disabledReason:'Faraón nie je v tejto krajine dostupný.'});
  const since=new Date(Date.now()-Number(cfg.cooldown_days||7)*86400000).toISOString();
  const {data:last,error}=await supabase.from('game_audit_logs').select('created_at').eq('actor_username',req.username).eq('action','pharaoh_attempt').gte('created_at',since).order('created_at',{ascending:false}).limit(1).maybeSingle();
  if(error)throw error;
  const readyAt=last?new Date(last.created_at).getTime()+Number(cfg.cooldown_days||7)*86400000:0;
  res.json({enabled:cfg.enabled!==false,stones:Number(row.miracle_stones||0),used:readyAt>Date.now(),remaining:Math.max(0,Math.ceil((readyAt-Date.now())/1000)),settings:cfg});
 }catch(e){console.error('Faraón:',e.message);res.status(500).json({error:'Faraóna sa nepodarilo načítať.'});}
});
app.post('/api/pharaoh/attack', auth, async(req,res)=>{
 try{
  const [row,settings]=await Promise.all([loadPlayer(req.username),getGameSettings()]);
  if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});
  const cfg=settings.pharaoh,now=Date.now();
  if(cfg.enabled===false || !countryFeatureEnabled(settings,row.country||'Slovensko','pharaoh'))return res.status(403).json({error:'Faraón nie je v tejto krajine dostupný alebo je vypnutý.'});
  if(Number(row.jail_until||0)>now)return res.status(400).json({error:'Z väzenia nemôžeš zaútočiť na Faraóna.'});
  if(Number(row.miracle_stones||0)<1)return res.status(400).json({error:'Potrebuješ zázračný kameň. Kúpiš ho v zmenárni.'});
  const since=new Date(now-Number(cfg.cooldown_days||7)*86400000).toISOString();
  const {count,error:countError}=await supabase.from('game_audit_logs').select('id',{count:'exact',head:true}).eq('actor_username',req.username).eq('action','pharaoh_attempt').gte('created_at',since);
  if(countError)throw countError;
  if(Number(count||0)>0)return res.status(429).json({error:'Faraóna môžeš napadnúť raz za '+Number(cfg.cooldown_days||7)+' dní.'});
  const success=Math.random()*100<Number(cfg.success_chance||65);
  const credits=success?Math.floor(Number(cfg.credits_min||50)+Math.random()*(Number(cfg.credits_max||150)-Number(cfg.credits_min||50)+1)):0;
  const cash=success?Math.floor(Number(cfg.cash_min||5000)+Math.random()*(Number(cfg.cash_max||25000)-Number(cfg.cash_min||5000)+1)):0;
  const patch={miracle_stones:Number(row.miracle_stones)-1,credits:Number(row.credits||0)+credits,cash:Number(row.cash||0)+cash,wanted:Math.min(100,Number(row.wanted||0)+(success?8:15)),last_active:new Date().toISOString()};
  if(!success)patch.jail_until=now+Number(cfg.fail_jail_seconds||600)*1000;
  const {data:updated,error}=await supabase.from('players').update(patch).eq('username',req.username).select('*').single();
  if(error)throw error;
  await writeAudit(req.username,'pharaoh_attempt',req.username,{success,credits,cash,stoneUsed:true});
  const result=success?'Faraóna si porazil! Získal si '+credits+' kreditov a '+cash.toLocaleString('sk-SK')+' €.': 'Faraón ťa premohol! Stratil si zázračný kameň a ideš do väzenia na '+Number(cfg.fail_jail_seconds||600)+' sekúnd.';
  res.json({player:publicPlayer(updated),success,credits,cash,result});
 }catch(e){console.error('Útok na Faraóna:',e.message);res.status(400).json({error:e.message||'Útok na Faraóna sa nepodaril.'});}
});





function personalGoalMetric(row, metric) {
 const xp=Number(row.xp||0),values={level:Math.max(1,Number(row.level||1),Math.floor(xp/1000)+1),xp,respect:Number(row.respect||0),race_wins:Number(row.race_wins||0),shooting_skill:Number(row.shooting_skill||0)};
 return Number(values[metric]||0);
}
function personalGoalView(goal,row,badges) {
 const progress=personalGoalMetric(row,goal.metric),tiers=['bronze','silver','gold'];
 return {...goal,progress,tiers:tiers.map(tier=>({key:tier,...goal.tiers[tier],completed:Boolean(badges?.[goal.key]?.[tier]),completed_at:badges?.[goal.key]?.[tier]?.completed_at||null}))};
}
async function awardPersonalGoals(row,cfg,username){
 if(!row||!cfg||cfg.enabled===false)return {row,rewards:{cash:0,credits:0},unlocked:[]};
 const rawBadges=row.personal_goal_badges&&typeof row.personal_goal_badges==='object'?row.personal_goal_badges:{};
 const badges={...rawBadges};let cashReward=0,creditReward=0;const unlocked=[];
 for(const goal of cfg.goals||[]){
  if(goal.enabled===false)continue;
  const progress=personalGoalMetric(row,goal.metric);
  badges[goal.key]=badges[goal.key]&&typeof badges[goal.key]==='object'?{...badges[goal.key]}:{};
  for(const tier of ['bronze','silver','gold']){
   const rule=goal.tiers?.[tier];
   if(rule&&progress>=Number(rule.threshold||0)&&!badges[goal.key][tier]){
    badges[goal.key][tier]={completed_at:new Date().toISOString()};
    cashReward+=Number(rule.cash||0);creditReward+=Number(rule.credits||0);
    unlocked.push({goal:goal.name,tier,cash:Number(rule.cash||0),credits:Number(rule.credits||0)});
   }
  }
 }
 if(!unlocked.length)return {row,rewards:{cash:0,credits:0},unlocked:[]};
 const {data,error}=await supabase.from('players').update({personal_goal_badges:badges,cash:Number(row.cash||0)+cashReward,credits:Number(row.credits||0)+creditReward}).eq('username',username).eq('personal_goal_badges',JSON.stringify(rawBadges)).select('*').maybeSingle();
 if(error)throw error;
 if(!data)return {row:await loadPlayer(username),rewards:{cash:0,credits:0},unlocked:[]};
 await writeAudit(username,'personal_goals_claimed',username,{unlocked,cashReward,creditReward});
 return {row:data,rewards:{cash:cashReward,credits:creditReward},unlocked};
}
function adventWindow(now=Date.now()){const d=new Date(now),year=d.getUTCFullYear(),month=d.getUTCMonth()+1,day=d.getUTCDate();return {year,month,day,active:month===12&&day>=1&&day<=27,expired:month===12&&day>27};}
function adventPayload(row,cfg,now=Date.now()){const w=adventWindow(now),raw=row.advent_calendar_state&&typeof row.advent_calendar_state==='object'?row.advent_calendar_state:{},state=Number(raw.year)===w.year?raw:{year:w.year,claimed:[]},claimed=new Set(state.claimed||[]),gifts=(cfg.gifts||DEFAULT_ADVENT_GIFTS).map(g=>({day:Number(g.day),cash:Number(g.cash||0),credits:Number(g.credits||0),ammo:Number(g.ammo||0),claimed:claimed.has(Number(g.day)),available:w.active&&Number(g.day)<=w.day})),nextReset=w.active?Date.UTC(w.year,11,Math.min(w.day+1,28)):0;return {enabled:cfg.enabled!==false,active:w.active&&cfg.enabled!==false,expired:w.expired,year:w.year,day:w.day,gifts,claimedCount:gifts.filter(g=>g.claimed).length,availableCount:gifts.filter(g=>g.available).length,nextReset,claimedDays:[...claimed]};}
app.get('/api/advent-calendar',auth,async(req,res)=>{try{const [row,settings]=await Promise.all([loadPlayer(req.username),getGameSettings()]);if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});res.json(adventPayload(row,settings.advent_calendar||DEFAULT_GAME_SETTINGS.advent_calendar));}catch(e){console.error('Adventný kalendár:',e.message);res.status(500).json({error:'Adventný kalendár sa nepodarilo načítať.'});}});
app.post('/api/advent-calendar/claim',auth,async(req,res)=>{try{
 const [row,settings]=await Promise.all([loadPlayer(req.username),getGameSettings()]);if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});
 const cfg=settings.advent_calendar||DEFAULT_GAME_SETTINGS.advent_calendar,now=Date.now(),payload=adventPayload(row,cfg,now),day=Number(req.body.day);
 if(cfg.enabled===false)return res.status(403).json({error:'Adventný kalendár je vypnutý.'});
 if(!payload.active)return res.status(403).json({error:payload.expired?'Adventný kalendár sa skončil 27. decembra.':'Adventný kalendár je dostupný od 1. do 27. decembra.'});
 if(!Number.isInteger(day)||day<1||day>27)return res.status(400).json({error:'Neplatné adventné okienko.'});
 const gift=payload.gifts.find(g=>g.day===day);if(!gift)return res.status(400).json({error:'Darček pre tento deň nie je nastavený.'});
 if(day>payload.day)return res.status(400).json({error:'Toto okienko sa ešte neodomklo.'});if(gift.claimed)return res.status(409).json({error:'Tento darček si už vyzdvihol.'});
 const raw=row.advent_calendar_state&&typeof row.advent_calendar_state==='object'?row.advent_calendar_state:{},state=Number(raw.year)===payload.year?raw:{year:payload.year,claimed:[]},next={year:payload.year,claimed:[...(state.claimed||[]),day].sort((a,b)=>a-b)};
 const patch={cash:Number(row.cash||0)+gift.cash,credits:Number(row.credits||0)+gift.credits,ammo:Number(row.ammo||0)+gift.ammo,advent_calendar_state:next,last_active:new Date().toISOString()};
 const {data,error}=await supabase.from('players').update(patch).eq('username',req.username).eq('advent_calendar_state',JSON.stringify(raw)).select('*').single();if(error)throw error;
 await writeAudit(req.username,'advent_gift_claimed',req.username,{year:payload.year,day,cash:gift.cash,credits:gift.credits,ammo:gift.ammo});
 res.json({result:'Darček za '+day+'. december bol vyzdvihnutý.',gift,player:publicPlayer(data),...adventPayload(data,cfg,now)});
 }catch(e){console.error('Vyzdvihnutie adventného darčeka:',e.message);res.status(400).json({error:e.message||'Darček sa nepodarilo vyzdvihnúť.'});}});
const DAILY_TASK_DEFS=[{key:'crimes',name:'Pouličný rozruch',description:'Vykonaj 3 zločiny.',action:'crime_committed',target:3,icon:'🕵️'},{key:'missions',name:'Spoľahlivý kuriér',description:'Dokonči 1 misiu.',action:'mission_completed',target:1,icon:'📋'},{key:'races',name:'Kráľ asfaltu',description:'Dokonči 1 automobilové preteky.',action:'race_completed',target:1,icon:'🏁'}];
function dailyTaskDate(now=Date.now()){return new Date(now).toISOString().slice(0,10);}
async function dailyTasksPayload(row,cfg,now=Date.now()){
 const day=dailyTaskDate(now),start=new Date(day+'T00:00:00.000Z').toISOString();
 const {data:logs,error}=await supabase.from('game_audit_logs').select('action').eq('actor_username',row.username).gte('created_at',start).in('action',DAILY_TASK_DEFS.map(t=>t.action));if(error)throw error;
 const counts={};for(const log of logs||[])counts[log.action]=(counts[log.action]||0)+1;
 const raw=row.daily_tasks_state&&typeof row.daily_tasks_state==='object'?row.daily_tasks_state:{},state=raw.date===day?raw:{date:day,claimed:[],bonusClaimed:false};
 const tasks=DAILY_TASK_DEFS.map(t=>({key:t.key,name:t.name,description:t.description,icon:t.icon,progress:Math.min(t.target,counts[t.action]||0),target:t.target,completed:(counts[t.action]||0)>=t.target,claimed:(state.claimed||[]).includes(t.key),reward:Number(cfg.reward_per_task||0)}));
 const allClaimed=tasks.every(t=>t.claimed),bonusClaimed=state.bonusClaimed===true,nextReset=Date.UTC(new Date(now).getUTCFullYear(),new Date(now).getUTCMonth(),new Date(now).getUTCDate()+1);
 return {enabled:cfg.enabled!==false,date:day,tasks,claimedCount:tasks.filter(t=>t.claimed).length,bonusClaimed,bonusReady:allClaimed&&!bonusClaimed,bonusReward:Number(cfg.completion_bonus||0),bank:Number(row.bank||0),nextReset};
}
app.get('/api/daily-tasks',auth,async(req,res)=>{try{const [row,settings]=await Promise.all([loadPlayer(req.username),getGameSettings()]);if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});res.json(await dailyTasksPayload(row,settings.daily_tasks||DEFAULT_GAME_SETTINGS.daily_tasks));}catch(e){console.error('Denné úlohy:',e.message);res.status(500).json({error:'Denné úlohy sa nepodarilo načítať.'});}});
app.post('/api/daily-tasks/claim',auth,async(req,res)=>{try{
 const [row,settings]=await Promise.all([loadPlayer(req.username),getGameSettings()]);if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});
 const cfg=settings.daily_tasks||DEFAULT_GAME_SETTINGS.daily_tasks,now=Date.now(),payload=await dailyTasksPayload(row,cfg,now),key=String(req.body.task_key||'');
 if(cfg.enabled===false)return res.status(403).json({error:'Denné úlohy sú momentálne vypnuté.'});
 const task=payload.tasks.find(t=>t.key===key);if(!task)return res.status(400).json({error:'Neznáma denná úloha.'});
 if(task.claimed)return res.status(409).json({error:'Odmenu za túto úlohu si už dnes prevzal.'});if(!task.completed)return res.status(400).json({error:'Táto úloha ešte nie je dokončená.'});
 const raw=row.daily_tasks_state&&typeof row.daily_tasks_state==='object'?row.daily_tasks_state:{},state=raw.date===payload.date?raw:{date:payload.date,claimed:[],bonusClaimed:false},claimed=[...(state.claimed||[]),key];
 const bonusReady=DAILY_TASK_DEFS.every(t=>claimed.includes(t.key))&&!state.bonusClaimed,reward=Number(cfg.reward_per_task||0),bonus=bonusReady?Number(cfg.completion_bonus||0):0,next={date:payload.date,claimed,bonusClaimed:state.bonusClaimed===true||bonusReady};
 const {data,error}=await supabase.from('players').update({bank:Number(row.bank||0)+reward+bonus,daily_tasks_state:next}).eq('username',req.username).eq('daily_tasks_state',raw).select('*').single();if(error)throw error;
 await writeAudit(req.username,'daily_task_claimed',req.username,{task:key,reward,bonus,date:payload.date});
 res.json({result:'Odmena pripísaná do banky: '+(reward+bonus).toLocaleString('sk-SK')+' €.',reward,bonus,player:publicPlayer(data),...(await dailyTasksPayload(data,cfg,now))});
 }catch(e){console.error('Prevzatie dennej úlohy:',e.message);res.status(400).json({error:e.message||'Odmenu sa nepodarilo prevziať.'});}});
app.get('/api/personal-goals',auth,async(req,res)=>{
 try{
  const [row,settings]=await Promise.all([loadPlayer(req.username),getGameSettings()]);
  if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});
  const cfg=settings.personal_goals||DEFAULT_GAME_SETTINGS.personal_goals;
  if(cfg.enabled===false)return res.status(403).json({error:'Osobné ciele sú momentálne vypnuté.'});
  const awarded=await awardPersonalGoals(row,cfg,req.username),updated=awarded.row||row;
  const badges=updated.personal_goal_badges&&typeof updated.personal_goal_badges==='object'?updated.personal_goal_badges:{};
  const goals=(cfg.goals||[]).filter(g=>g.enabled!==false).map(g=>personalGoalView(g,updated,badges));
  res.json({enabled:true,goals,badges,showOnProfile:updated.show_personal_goals!==false,player:publicPlayer(updated),rewards:awarded.rewards,unlocked:awarded.unlocked});
 }catch(e){console.error('Osobné ciele:',e.message);res.status(500).json({error:'Osobné ciele sa nepodarilo načítať.'});}
});
app.patch('/api/personal-goals/visibility',auth,async(req,res)=>{
 try{
  const visible=req.body.visible===true;
  const {data,error}=await supabase.from('players').update({show_personal_goals:visible}).eq('username',req.username).select('*').single();
  if(error)throw error;
  await writeAudit(req.username,'personal_goals_visibility',req.username,{visible});
  res.json({showOnProfile:visible,player:publicPlayer(data)});
 }catch(e){console.error('Viditeľnosť cieľov:',e.message);res.status(500).json({error:'Viditeľnosť cieľov sa nepodarilo uložiť.'});}
});



function mafiaWorkState(row){const raw=row.mafia_work_state&&typeof row.mafia_work_state==='object'?row.mafia_work_state:{};return {shifts:Array.isArray(raw.shifts)?raw.shifts.filter(x=>x&&Number.isFinite(Number(x.startedAt))&&Number.isFinite(Number(x.durationHours))).slice(-50):[]};}
function mafiaWorkSummary(row,cfg,now=Date.now()){
 const state=mafiaWorkState(row),weekAgo=now-7*86400000,shifts=state.shifts.filter(x=>Number(x.startedAt)>=weekAgo),used=shifts.reduce((n,x)=>n+Number(x.durationHours),0),active=state.shifts.find(x=>!x.claimed&&Number(x.endsAt)>now),last=state.shifts.reduce((best,x)=>!best||Number(x.endsAt)>Number(best.endsAt)?x:best,null),rankIndex=RANKS.reduce((n,x,i)=>Number(row.xp||0)>=x.xp?i:n,0),hourly=Number(cfg.reward_per_hour_base||1500)+rankIndex*Number(cfg.reward_per_rank_step||250),cooldownMs=Number(cfg.cooldown_minutes||30)*60000;
 return {enabled:cfg.enabled!==false,rank:rankForXp(row.xp||0),rankIndex,weeklyLimit:Number(cfg.weekly_hours||24),weeklyUsed:used,weeklyRemaining:Math.max(0,Number(cfg.weekly_hours||24)-used),activeShift:active||null,readyAt:(last?Number(last.endsAt):0)+cooldownMs,now,hourlyReward:hourly,cash:Number(row.cash||0),availableDurations:[1,2,4,8].filter(n=>n<=Math.max(0,Number(cfg.weekly_hours||24)-used))};
}
app.get('/api/mafia-work',auth,async(req,res)=>{
 try{const [row,settings]=await Promise.all([loadPlayer(req.username),getGameSettings()]);if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});res.json(mafiaWorkSummary(row,settings.mafia_work||DEFAULT_GAME_SETTINGS.mafia_work));}
 catch(e){console.error('Práca pre mafiu:',e.message);res.status(500).json({error:'Pracovný plán sa nepodarilo načítať.'});}
});
app.post('/api/mafia-work/start',auth,async(req,res)=>{
 try{
  const [row,settings]=await Promise.all([loadPlayer(req.username),getGameSettings()]);if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});
  const cfg=settings.mafia_work,now=Date.now(),state=mafiaWorkState(row),summary=mafiaWorkSummary(row,cfg,now),hours=Number(req.body.hours);
  if(cfg.enabled===false)return res.status(403).json({error:'Práca pre mafiu je momentálne vypnutá.'});
  if(Number(row.jail_until||0)>now)return res.status(400).json({error:'Vo väzení nemôžeš nastúpiť na zmenu.'});
  if(summary.activeShift)return res.status(409).json({error:'Už máš rozpracovanú zmenu.'});
  if(summary.readyAt>now)return res.status(429).json({error:'Pred ďalšou zmenou si musíš oddýchnuť ešte '+Math.ceil((summary.readyAt-now)/60000)+' minút.'});
  if(![1,2,4,8].includes(hours)||hours>summary.weeklyRemaining)return res.status(400).json({error:'Zvolená zmena prekračuje tvoj zostávajúci týždenný limit.'});
  const shift={id:crypto.randomUUID(),startedAt:now,endsAt:now+hours*3600000,durationHours:hours,claimed:false,reward:hours*summary.hourlyReward};
  const next={shifts:[...state.shifts.filter(x=>Number(x.startedAt)>now-7*86400000||!x.claimed),shift].slice(-50)};
  const {data,error}=await supabase.from('players').update({mafia_work_state:next}).eq('username',req.username).select('*').single();if(error)throw error;
  await writeAudit(req.username,'mafia_work_started',req.username,{hours,endsAt:shift.endsAt,reward:shift.reward,rank:summary.rank});
  res.json({result:'Nastúpil si na '+hours+'-hodinovú zmenu.',...mafiaWorkSummary(data,cfg)});
 }catch(e){console.error('Nástup na zmenu:',e.message);res.status(400).json({error:e.message||'Zmenu sa nepodarilo spustiť.'});}
});
app.post('/api/mafia-work/claim',auth,async(req,res)=>{
 try{
  const [row,settings]=await Promise.all([loadPlayer(req.username),getGameSettings()]);if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});
  const cfg=settings.mafia_work,now=Date.now(),state=mafiaWorkState(row),shift=state.shifts.find(x=>x.id===String(req.body.shift_id||'')&&!x.claimed);
  if(!shift)return res.status(404).json({error:'Neexistujúca alebo už vyplatená zmena.'});
  if(Number(shift.endsAt)>now)return res.status(400).json({error:'Zmena ešte nie je dokončená.'});
  const reward=Math.max(0,Number(shift.reward||0)),next={shifts:state.shifts.map(x=>x.id===shift.id?{...x,claimed:true,claimedAt:now}:x)};
  const {data,error}=await supabase.from('players').update({cash:Number(row.cash||0)+reward,mafia_work_state:next}).eq('username',req.username).select('*').single();if(error)throw error;
  await writeAudit(req.username,'mafia_work_claimed',req.username,{hours:shift.durationHours,reward,shift_id:shift.id});
  res.json({result:'Zmena dokončená. Získal si '+reward.toLocaleString('sk-SK')+' €.',reward,...mafiaWorkSummary(data,cfg)});
 }catch(e){console.error('Vyplatenie zmeny:',e.message);res.status(400).json({error:e.message||'Odmenu sa nepodarilo vyplatiť.'});}
});

function redLightState(row){
 const raw=row.red_light_state&&typeof row.red_light_state==='object'?row.red_light_state:{};
 return {level:Math.max(0,Math.min(5,Number(raw.level||0))),staff:Math.max(0,Number(raw.staff||0)),last_income_at:Math.max(0,Number(raw.last_income_at||0)),sold_at:Math.max(0,Number(raw.sold_at||0))};
}
function redLightEconomy(state,cfg){
 const gross=state.level>0?state.level*Number(cfg.base_income_per_level_hour||0)+state.staff*Number(cfg.income_per_staff_hour||0):0;
 const upkeep=state.level>0?state.staff*Number(cfg.upkeep_per_staff_hour||0):0;
 return {grossPerHour:gross,upkeepPerHour:upkeep,netPerHour:Math.max(0,gross-upkeep)};
}
function redLightPayload(row,cfg){
 const state=redLightState(row),rates=redLightEconomy(state,cfg),elapsed=state.level>0?Math.max(0,Date.now()-state.last_income_at):0;
 const hours=Math.min(24,Math.floor(elapsed/3600000)),claimable=hours*rates.netPerHour;
 const saleReadyAt=state.sold_at+Number(cfg.pope_cooldown_hours||168)*3600000;
 const saleValue=Number(cfg.pope_sale_base||0)+state.level*Number(cfg.pope_sale_per_level||0)+state.staff*Number(cfg.pope_sale_per_staff||0);
 return {enabled:cfg.enabled!==false,state,rates,claimable,hoursUntilCollect:Math.max(0,Math.ceil((3600000-elapsed)/60000)),saleReadyAt,saleValue,openCost:Number(cfg.open_cost||0),maxStaff:Number(cfg.max_staff||0),hireCost:Number(cfg.hire_cost||0),upgradeCost:Number(cfg.upgrade_cost_base||0)*Math.max(1,state.level),cash:Number(row.cash||0)};
}
app.get('/api/red-light',auth,async(req,res)=>{
 try{const [row,settings]=await Promise.all([loadPlayer(req.username),getGameSettings()]);if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});res.json(redLightPayload(row,settings.red_light||DEFAULT_GAME_SETTINGS.red_light));}
 catch(e){console.error('Nočný podnik:',e.message);res.status(500).json({error:'Nočný podnik sa nepodarilo načítať.'});}
});
app.post('/api/red-light/open',auth,async(req,res)=>{
 try{
  const [row,settings]=await Promise.all([loadPlayer(req.username),getGameSettings()]);if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});
  const cfg=settings.red_light,now=Date.now(),state=redLightState(row);
  if(cfg.enabled===false)return res.status(403).json({error:'Nočný podnik je momentálne vypnutý.'});
  if(state.level>0)return res.status(400).json({error:'Už vlastníš nočný podnik.'});
  const readyAt=state.sold_at+Number(cfg.pope_cooldown_hours||168)*3600000;if(readyAt>now)return res.status(429).json({error:'Nový podnik môžeš otvoriť až po skončení pápežovej zmluvy.'});
  const cost=Number(cfg.open_cost||0);if(Number(row.cash||0)<cost)return res.status(400).json({error:'Na otvorenie podniku nemáš dosť hotovosti.'});
  const next={level:1,staff:0,last_income_at:now,sold_at:state.sold_at};
  const {data,error}=await supabase.from('players').update({cash:Number(row.cash||0)-cost,red_light_state:next}).eq('username',req.username).select('*').single();if(error)throw error;
  await writeAudit(req.username,'red_light_open',req.username,{cost});res.json({result:'Nočný podnik je otvorený.',player:publicPlayer(data),...redLightPayload(data,cfg)});
 }catch(e){console.error('Otvorenie podniku:',e.message);res.status(400).json({error:e.message||'Podnik sa nepodarilo otvoriť.'});}
});
app.post('/api/red-light/hire',auth,async(req,res)=>{
 try{
  const [row,settings]=await Promise.all([loadPlayer(req.username),getGameSettings()]);if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});
  const cfg=settings.red_light,state=redLightState(row),now=Date.now();if(cfg.enabled===false||state.level<1)return res.status(400).json({error:'Najprv otvor nočný podnik.'});
  if(Number(row.jail_until||0)>now)return res.status(400).json({error:'Počas väzenia nemôžeš spravovať podnik.'});
  if(state.staff>=Number(cfg.max_staff||0))return res.status(400).json({error:'Dosiahol si maximálny počet zamestnancov.'});
  const cost=Number(cfg.hire_cost||0);if(Number(row.cash||0)<cost)return res.status(400).json({error:'Na prijatie zamestnanca nemáš dosť hotovosti.'});
  const next={...state,staff:state.staff+1};
  const {data,error}=await supabase.from('players').update({cash:Number(row.cash||0)-cost,red_light_state:next}).eq('username',req.username).select('*').single();if(error)throw error;
  await writeAudit(req.username,'red_light_hire',req.username,{staff:next.staff,cost});res.json({result:'Zamestnanec bol prijatý.',player:publicPlayer(data),...redLightPayload(data,cfg)});
 }catch(e){console.error('Personál podniku:',e.message);res.status(400).json({error:e.message||'Personál sa nepodarilo upraviť.'});}
});
app.post('/api/red-light/upgrade',auth,async(req,res)=>{
 try{
  const [row,settings]=await Promise.all([loadPlayer(req.username),getGameSettings()]);if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});
  const cfg=settings.red_light,state=redLightState(row),now=Date.now();if(cfg.enabled===false||state.level<1)return res.status(400).json({error:'Najprv otvor nočný podnik.'});
  if(Number(row.jail_until||0)>now)return res.status(400).json({error:'Počas väzenia nemôžeš vylepšovať podnik.'});
  if(state.level>=5)return res.status(400).json({error:'Podnik už dosiahol maximálnu úroveň.'});
  const cost=Number(cfg.upgrade_cost_base||0)*state.level;if(Number(row.cash||0)<cost)return res.status(400).json({error:'Na vylepšenie podniku nemáš dosť hotovosti.'});
  const next={...state,level:state.level+1};
  const {data,error}=await supabase.from('players').update({cash:Number(row.cash||0)-cost,red_light_state:next}).eq('username',req.username).select('*').single();if(error)throw error;
  await writeAudit(req.username,'red_light_upgrade',req.username,{level:next.level,cost});res.json({result:'Podnik bol vylepšený.',player:publicPlayer(data),...redLightPayload(data,cfg)});
 }catch(e){console.error('Vylepšenie podniku:',e.message);res.status(400).json({error:e.message||'Podnik sa nepodarilo vylepšiť.'});}
});
app.post('/api/red-light/collect',auth,async(req,res)=>{
 try{
  const [row,settings]=await Promise.all([loadPlayer(req.username),getGameSettings()]);if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});
  const cfg=settings.red_light,state=redLightState(row),now=Date.now();if(cfg.enabled===false||state.level<1)return res.status(400).json({error:'Nemáš otvorený nočný podnik.'});
  if(Number(row.jail_until||0)>now)return res.status(400).json({error:'Počas väzenia nemôžeš vyberať príjem.'});
  const elapsed=Math.max(0,now-state.last_income_at),hours=Math.min(24,Math.floor(elapsed/3600000));if(hours<1)return res.status(429).json({error:'Príjem bude dostupný po celej hodine prevádzky.'});
  const rates=redLightEconomy(state,cfg),amount=hours*rates.netPerHour;if(amount<1)return res.status(400).json({error:'Podnik zatiaľ nevytvoril kladný príjem.'});
  const next={...state,last_income_at:elapsed>=24*3600000?now:state.last_income_at+hours*3600000};
  const {data,error}=await supabase.from('players').update({cash:Number(row.cash||0)+amount,red_light_state:next}).eq('username',req.username).select('*').single();if(error)throw error;
  await writeAudit(req.username,'red_light_collect',req.username,{hours,amount,staff:state.staff,level:state.level});res.json({result:'Vybral si '+amount.toLocaleString('sk-SK')+' € za '+hours+' hodín.',amount,player:publicPlayer(data),...redLightPayload(data,cfg)});
 }catch(e){console.error('Príjem podniku:',e.message);res.status(400).json({error:e.message||'Príjem sa nepodarilo vybrať.'});}
});
app.post('/api/red-light/pope-sale',auth,async(req,res)=>{
 try{
  const [row,settings]=await Promise.all([loadPlayer(req.username),getGameSettings()]);if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});
  const cfg=settings.red_light,state=redLightState(row),now=Date.now();if(cfg.enabled===false||state.level<1)return res.status(400).json({error:'Nemáš podnik, ktorý by si mohol ponúknuť pápežovi.'});
  if(Number(row.jail_until||0)>now)return res.status(400).json({error:'Počas väzenia nemôžeš uzavrieť obchodnú dohodu.'});
  const readyAt=state.sold_at+Number(cfg.pope_cooldown_hours||168)*3600000;if(readyAt>now)return res.status(429).json({error:'Dohoda s pápežom ešte nie je dostupná.'});
  const value=Number(cfg.pope_sale_base||0)+state.level*Number(cfg.pope_sale_per_level||0)+state.staff*Number(cfg.pope_sale_per_staff||0);
  const next={level:0,staff:0,last_income_at:0,sold_at:now};
  const {data,error}=await supabase.from('players').update({cash:Number(row.cash||0)+value,red_light_state:next}).eq('username',req.username).select('*').single();if(error)throw error;
  await writeAudit(req.username,'red_light_pope_sale',req.username,{value,level:state.level,staff:state.staff});res.json({result:'Podnik si odovzdal v rámci fiktívnej dohody s pápežom za '+value.toLocaleString('sk-SK')+' €.',value,player:publicPlayer(data),...redLightPayload(data,cfg)});
 }catch(e){console.error('Dohoda s pápežom:',e.message);res.status(400).json({error:e.message||'Dohodu sa nepodarilo uzavrieť.'});}
});

function popeState(row){const raw=row.pope_state&&typeof row.pope_state==='object'?row.pope_state:{};return {last_sent_at:Math.max(0,Number(raw.last_sent_at||0)),total_assigned:Math.max(0,Number(raw.total_assigned||0)),total_reward:Math.max(0,Number(raw.total_reward||0))};}
function popePayload(row,cfg,now=Date.now()){const state=popeState(row),readyAt=state.last_sent_at+Number(cfg.cooldown_hours||24)*3600000;return {enabled:cfg.enabled!==false,state,readyAt,remaining:Math.max(0,Math.ceil((readyAt-now)/1000)),cooldownHours:Number(cfg.cooldown_hours||24),rewardPerHostess:Number(cfg.reward_per_hostess||0),maxPerVisit:Number(cfg.max_per_visit||5),cash:Number(row.cash||0)};}
app.get('/api/pope',auth,async(req,res)=>{try{const [row,settings]=await Promise.all([loadPlayer(req.username),getGameSettings()]);if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});res.json(popePayload(row,settings.pope||DEFAULT_GAME_SETTINGS.pope));}catch(e){console.error('Pápež:',e.message);res.status(500).json({error:'Pápežovu udalosť sa nepodarilo načítať.'});}});
app.post('/api/pope/delegate',auth,async(req,res)=>{try{
 const [row,settings]=await Promise.all([loadPlayer(req.username),getGameSettings()]);if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});
 const cfg=settings.pope||DEFAULT_GAME_SETTINGS.pope,now=Date.now(),state=popeState(row),count=Number(req.body.count),readyAt=state.last_sent_at+Number(cfg.cooldown_hours||24)*3600000;
 if(cfg.enabled===false)return res.status(403).json({error:'Pápežova udalosť je momentálne vypnutá.'});
 if(Number(row.jail_until||0)>now)return res.status(400).json({error:'Počas väzenia nemôžeš vybaviť pápežovu delegáciu.'});
 if(!Number.isInteger(count)||count<1||count>Number(cfg.max_per_visit||5))return res.status(400).json({error:'Vyber platný počet hostesiek.'});
 if(readyAt>now)return res.status(429).json({error:'Ďalšiu delegáciu môžeš vybaviť o '+Math.ceil((readyAt-now)/60000)+' minút.'});
 const reward=count*Number(cfg.reward_per_hostess||0),raw=row.pope_state&&typeof row.pope_state==='object'?row.pope_state:{},next={last_sent_at:now,total_assigned:state.total_assigned+count,total_reward:state.total_reward+reward};
 const {data,error}=await supabase.from('players').update({cash:Number(row.cash||0)+reward,pope_state:next,last_active:new Date().toISOString()}).eq('username',req.username).eq('pope_state',JSON.stringify(raw)).select('*').single();if(error)throw error;
 await writeAudit(req.username,'pope_delegation_sent',req.username,{count,reward});
 res.json({result:'Pápežova spoločenská delegácia bola vybavená. Odmena: '+reward.toLocaleString('sk-SK')+' €.',count,reward,player:publicPlayer(data),...popePayload(data,cfg,now)});
}catch(e){console.error('Pápežova delegácia:',e.message);res.status(400).json({error:e.message||'Delegáciu sa nepodarilo vybaviť.'});}});

const TRUCK_ROBBERY_LOADOUTS = {
  gear: [
    { key:'basic', name:'Základná výstroj', cost:3000, bonus:0 },
    { key:'pro', name:'Profesionálna výstroj', cost:9000, bonus:9 },
    { key:'elite', name:'Špecializovaná výstroj', cost:18000, bonus:16 }
  ],
  vehicle: [
    { key:'van', name:'Nenápadná dodávka', cost:5000, bonus:0 },
    { key:'suv', name:'Výkonné SUV', cost:12000, bonus:7 },
    { key:'armored', name:'Obrnený transport', cost:24000, bonus:13 }
  ],
  investment: [
    { key:'small', name:'Malá investícia', cost:5000, bonus:0, reward:0.8 },
    { key:'medium', name:'Stredná investícia', cost:15000, bonus:7, reward:1 },
    { key:'large', name:'Veľká investícia', cost:30000, bonus:13, reward:1.35 }
  ]
};
async function getTruckRobberyState(username, settings) {
  const cfg=settings.truck_robbery, timer=Math.max(1,Number(settings.timers.truck_robbery_seconds||900));
  const last=await supabase.from('game_audit_logs').select('created_at').eq('actor_username',username).eq('action','truck_robbery_run').order('created_at',{ascending:false}).limit(1).maybeSingle();
  if(last.error)throw last.error;
  const lastAt=last.data?.created_at?new Date(last.data.created_at).getTime():0;
  return {readyAt:lastAt+timer*1000,cooldownSeconds:timer};
}
app.get('/api/truck-robbery',auth,async(req,res)=>{
  try{
    const [row,settings]=await Promise.all([loadPlayer(req.username),getGameSettings()]);
    if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});
    const state=await getTruckRobberyState(req.username,settings);
    res.json({enabled:settings.truck_robbery.enabled!==false,...state,cash:Number(row.cash||0),level:Number(row.level||1),baseChance:Number(settings.truck_robbery.base_chance||38),rewardMin:Number(settings.truck_robbery.reward_min||12000),rewardMax:Number(settings.truck_robbery.reward_max||35000),failJailSeconds:Number(settings.truck_robbery.fail_jail_seconds||900),loadouts:TRUCK_ROBBERY_LOADOUTS});
  }catch(e){console.error('Lúpež kamiónu:',e.message);res.status(500).json({error:'Lúpež kamiónu sa nepodarilo načítať.'});}
});
app.post('/api/truck-robbery/run',auth,async(req,res)=>{
  try{
    const [row,settings]=await Promise.all([loadPlayer(req.username),getGameSettings()]);
    if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});
    const cfg=settings.truck_robbery,now=Date.now();
    if(cfg.enabled===false)return res.status(403).json({error:'Táto aktivita je momentálne vypnutá.'});
    if(Number(row.jail_until||0)>now)return res.status(400).json({error:'Počas pobytu vo väzení nemôžeš plánovať akciu.'});
    const state=await getTruckRobberyState(req.username,settings);
    if(state.readyAt>now)return res.status(429).json({error:'Ďalšiu akciu môžeš vykonať o '+Math.ceil((state.readyAt-now)/1000)+' sekúnd.'});
    const pick=(group,key)=>TRUCK_ROBBERY_LOADOUTS[group].find(item=>item.key===String(key||''));
    const gear=pick('gear',req.body.gear),vehicle=pick('vehicle',req.body.vehicle),investment=pick('investment',req.body.investment);
    if(!gear||!vehicle||!investment)return res.status(400).json({error:'Vyber výstroj, vozidlo aj výšku investície.'});
    const totalCost=gear.cost+vehicle.cost+investment.cost;
    if(!Number.isSafeInteger(totalCost)||Number(row.cash||0)<totalCost)return res.status(400).json({error:'Na zvolenú výbavu a investíciu nemáš dosť hotovosti.'});
    const levelBonus=Math.min(12,Math.floor(Math.max(0,Number(row.level||1)-1)/2));
    const chance=Math.max(5,Math.min(90,Number(cfg.base_chance||38)+gear.bonus+vehicle.bonus+investment.bonus+levelBonus));
    const success=Math.random()*100<chance;
    const reward=success?Math.floor((Number(cfg.reward_min||12000)+Math.random()*(Number(cfg.reward_max||35000)-Number(cfg.reward_min||12000)+1))*investment.reward):0;
    const jailSeconds=success?0:Number(cfg.fail_jail_seconds||900);
    const xp=success?Math.floor(10+Math.random()*16):0;
    const xpTotal=Number(row.xp||0)+xp;
    const patch={cash:Number(row.cash||0)-totalCost+reward,xp:xpTotal,level:Math.max(Number(row.level||1),Math.floor(xpTotal/1000)+1),wanted:Math.min(100,Number(row.wanted||0)+(success?4:12)),respect:Number(row.respect||0)+(success?Math.max(1,Math.floor(xp/4)):0),jail_until:success?Number(row.jail_until||0):now+jailSeconds*1000,last_active:new Date().toISOString()};
    const {data:updated,error}=await supabase.from('players').update(patch).eq('username',req.username).select('*').single();
    if(error)throw error;
    await writeAudit(req.username,'truck_robbery_run',req.username,{gear:gear.key,vehicle:vehicle.key,investment:investment.key,totalCost,chance,success,reward,xp,jailSeconds});
    const result=success?'Akcia sa podarila! Získal si '+reward.toLocaleString('sk-SK')+' €, '+xp+' XP. Náklady: '+totalCost.toLocaleString('sk-SK')+' €.':'Akcia zlyhala. Prišiel si o investovaných '+totalCost.toLocaleString('sk-SK')+' € a dostávaš trest väzenia na '+jailSeconds+' sekúnd.';
    res.json({player:publicPlayer(updated),success,reward,xp,chance,totalCost,result});
  }catch(e){console.error('Lúpež kamiónu:',e.message);res.status(400).json({error:e.message||'Akciu sa nepodarilo dokončiť.'});}
});

function humanTradeDemand(settings, now = Date.now()) {
  const refreshMs = Math.max(1, Number(settings.demand_refresh_hours || 6)) * 3600000;
  const slot = Math.floor(now / refreshMs);
  const ports = ['Šanghaj', 'Ning-po', 'Šen-čen', 'Čching-tao'];
  let seed = (slot * 1103515245 + 12345) >>> 0;
  seed = (seed ^ (seed >>> 16)) >>> 0;
  return { port: ports[seed % ports.length], count: 4 + (seed % 7), refreshAt: (slot + 1) * refreshMs };
}
app.get('/api/human-trade', auth, async (req, res) => {
  try {
    const [row, settings] = await Promise.all([loadPlayer(req.username), getGameSettings()]);
    if (!row) return res.status(404).json({ error: 'Hráč sa nenašiel.' });
    const cfg = settings.human_trade, now = Date.now();
    const last = await supabase.from('game_audit_logs').select('created_at').eq('actor_username', req.username).eq('action', 'human_trade_run').order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (last.error) throw last.error;
    const lastAt = last.data?.created_at ? new Date(last.data.created_at).getTime() : 0;
    res.json({ enabled: cfg.enabled !== false, country: row.country || 'Slovensko', readyAt: lastAt + Number(cfg.cooldown_hours || 24) * 3600000, now, demand: humanTradeDemand(cfg, now), ships: cfg.ships, cash: Number(row.cash || 0), credits: Number(row.credits || 0), cashPerPerson: Number(cfg.cash_per_person || 5000), creditsPerPerson: Number(cfg.credits_per_person || 1) });
  } catch (error) { console.error('Námorná udalosť:', error.message); res.status(500).json({ error: 'Námornú udalosť sa nepodarilo načítať.' }); }
});
app.post('/api/human-trade/run', auth, async (req, res) => {
  try {
    const [row, settings] = await Promise.all([loadPlayer(req.username), getGameSettings()]);
    if (!row) return res.status(404).json({ error: 'Hráč sa nenašiel.' });
    const cfg = settings.human_trade, now = Date.now();
    if (cfg.enabled === false) return res.status(403).json({ error: 'Táto udalosť je momentálne vypnutá.' });
    if (row.country !== 'Čína') return res.status(403).json({ error: 'Táto udalosť je dostupná iba v Číne.' });
    if (Number(row.jail_until || 0) > now) return res.status(400).json({ error: 'Počas pobytu vo väzení nemôžeš vyplávať.' });
    const last = await supabase.from('game_audit_logs').select('created_at').eq('actor_username', req.username).eq('action', 'human_trade_run').order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (last.error) throw last.error;
    const lastAt = last.data?.created_at ? new Date(last.data.created_at).getTime() : 0;
    const readyAt = lastAt + Number(cfg.cooldown_hours || 24) * 3600000;
    if (readyAt > now) return res.status(429).json({ error: 'Ďalšia plavba bude možná o ' + Math.ceil((readyAt-now)/1000) + ' sekúnd.' });
    const ship = (Array.isArray(cfg.ships) ? cfg.ships : []).find(item => item.key === String(req.body.ship || ''));
    if (!ship) return res.status(400).json({ error: 'Vyber platnú loď.' });
    const rewardType = req.body.reward_type === 'credits' ? 'credits' : req.body.reward_type === 'cash' ? 'cash' : null;
    if (!rewardType) return res.status(400).json({ error: 'Vyber typ odmeny.' });
    const rent = Number(ship.rent || 0);
    if (!Number.isSafeInteger(rent) || rent < 0 || Number(row.cash || 0) < rent) return res.status(400).json({ error: 'Nemáš dostatok hotovosti na prenájom tejto lode.' });
    const demand = humanTradeDemand(cfg, now);
    const bonus = Math.min(15, Math.floor(Math.max(0, Number(row.level || 1)-1)/3));
    const successChance = Math.max(5, Math.min(95, 100 - Number(ship.risk || 0) + bonus));
    const success = Math.random() * 100 < successChance;
    const passengers = success ? Math.min(Number(ship.capacity || 1), demand.count) : 0;
    const cashReward = success && rewardType === 'cash' ? passengers * Number(cfg.cash_per_person || 5000) : 0;
    const creditReward = success && rewardType === 'credits' ? passengers * Number(cfg.credits_per_person || 1) : 0;
    const jailSeconds = success ? 0 : Number(cfg.fail_jail_seconds || 0);
    const patch = { cash: Number(row.cash || 0) - rent + cashReward, credits: Number(row.credits || 0) + creditReward, wanted: Math.min(100, Number(row.wanted || 0) + (success ? 2 : 12)), jail_until: success ? Number(row.jail_until || 0) : now + jailSeconds*1000, last_active: new Date().toISOString() };
    const { data: updated, error } = await supabase.from('players').update(patch).eq('username', req.username).select('*').single();
    if (error) throw error;
    await writeAudit(req.username, 'human_trade_run', req.username, { ship: ship.key, rent, success, successChance, demand: demand.count, port: demand.port, passengers, rewardType, cashReward, creditReward, jailSeconds });
    const result = success
      ? 'Plavba sa podarila! Úspešne si prepravil ' + passengers + ' osôb. Odmena: ' + (rewardType === 'cash' ? cashReward.toLocaleString('sk-SK') + ' €.' : creditReward + ' kreditov.')
      : 'Plavba zlyhala. Prenájom lode prepadol a končíš vo väzení na ' + jailSeconds + ' sekúnd.';
    res.json({ player: publicPlayer(updated), success, passengers, cashReward, creditReward, result });
  } catch (error) { console.error('Námorná udalosť:', error.message); res.status(400).json({ error: error.message || 'Plavbu sa nepodarilo dokončiť.' }); }
});
app.get('/api/drugs', auth, async (req, res) => {
  try {
    const [row, settings] = await Promise.all([loadPlayer(req.username), getGameSettings()]);
    if (!row) return res.status(404).json({ error: 'Hráč sa nenašiel.' });
    const cfg = settings.drugs;
    const last = await supabase.from('game_audit_logs').select('created_at').eq('actor_username', req.username).eq('action', 'drug_deal').order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (last.error) throw last.error;
    const lastAt = last.data?.created_at ? new Date(last.data.created_at).getTime() : 0;
    res.json({ enabled: cfg.enabled !== false, readyAt: lastAt + Number(cfg.cooldown_seconds || 600) * 1000, cash: Number(row.cash || 0), cost: Number(cfg.buy_cost || 0), rewardMin: Number(cfg.reward_min || 0), rewardMax: Number(cfg.reward_max || 0), successChance: Number(cfg.success_chance || 0) });
  } catch (error) { console.error('Drogy:', error.message); res.status(500).json({ error: 'Hernú aktivitu sa nepodarilo načítať.' }); }
});
app.post('/api/drugs/deal', auth, async (req, res) => {
  try {
    const [row, settings] = await Promise.all([loadPlayer(req.username), getGameSettings()]);
    if (!row) return res.status(404).json({ error: 'Hráč sa nenašiel.' });
    const cfg = settings.drugs, now = Date.now();
    if (cfg.enabled === false) return res.status(403).json({ error: 'Táto aktivita je momentálne vypnutá.' });
    if (Number(row.jail_until || 0) > now) return res.status(400).json({ error: 'Počas pobytu vo väzení túto aktivitu nemôžeš vykonať.' });
    const last = await supabase.from('game_audit_logs').select('created_at').eq('actor_username', req.username).eq('action', 'drug_deal').order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (last.error) throw last.error;
    const lastAt = last.data?.created_at ? new Date(last.data.created_at).getTime() : 0, readyAt = lastAt + Number(cfg.cooldown_seconds || 600) * 1000;
    if (readyAt > now) return res.status(429).json({ error: 'Ďalšiu akciu môžeš vykonať o ' + Math.ceil((readyAt-now)/1000) + ' sekúnd.' });
    const cost = Number(cfg.buy_cost || 0);
    if (Number(row.cash || 0) < cost) return res.status(400).json({ error: 'Nemáš dostatok hotovosti na vstupnú investíciu (' + cost.toLocaleString('sk-SK') + ' €).' });
    const chance = Math.max(1, Math.min(95, Number(cfg.success_chance || 60) + Math.min(20, Math.max(0, Math.floor((Number(row.level || 1)-1)/2)))));
    const success = Math.random() * 100 < chance;
    const reward = success ? Math.floor(Number(cfg.reward_min || 0) + Math.random() * (Number(cfg.reward_max || 0) - Number(cfg.reward_min || 0) + 1)) : 0;
    const xp = success ? Math.floor(Number(cfg.xp_min || 0) + Math.random() * (Number(cfg.xp_max || 0) - Number(cfg.xp_min || 0) + 1)) : 0;
    const jailSeconds = success ? 0 : Number(cfg.fail_jail_seconds || 0), newXp = Number(row.xp || 0) + xp;
    const patch = { cash: Number(row.cash || 0) - cost + reward, xp: newXp, level: Math.max(Number(row.level || 1), Math.floor(newXp/1000)+1), wanted: Math.min(100, Number(row.wanted || 0) + Number(cfg.wanted || 0)), jail_until: success ? Number(row.jail_until || 0) : now + jailSeconds*1000, last_active: new Date().toISOString() };
    const { data: updated, error } = await supabase.from('players').update(patch).eq('username', req.username).select('*').single();
    if (error) throw error;
    await writeAudit(req.username, 'drug_deal', req.username, { success, cost, reward, xp, chance, jailSeconds });
    const result = success ? 'Obchod vyšiel! Po investícii ' + cost.toLocaleString('sk-SK') + ' € získavaš ' + reward.toLocaleString('sk-SK') + ' € a ' + xp + ' XP.' : 'Akcia nevyšla. Prišiel si o investíciu ' + cost.toLocaleString('sk-SK') + ' € a skončil si vo väzení na ' + jailSeconds + ' sekúnd.';
    res.json({ player: publicPlayer(updated), success, result });
  } catch (error) { console.error('Obchodná akcia:', error.message); res.status(400).json({ error: error.message || 'Akciu sa nepodarilo vykonať.' }); }
});

app.get('/api/crimes', auth, async (req, res) => {
  try {
    const row = await loadPlayer(req.username);
    if (!row) return res.status(404).json({ error: 'Hráč sa nenašiel.' });
    const settings = await getGameSettings();
    if (!countryFeatureEnabled(settings,row.country||'Slovensko','crimes')) return res.status(403).json({error:'Zločiny sú v tejto krajine vypnuté.'});
    const catalog = settings.crime_catalog || DEFAULT_GAME_SETTINGS.crime_catalog;
    const levelBonus = Math.max(0, Math.floor((Number(row.level || 1) - 1) / 3));
    const difficultyBonus = settings.difficulty === 'easy' ? 15 : settings.difficulty === 'hard' ? -15 : 0;
    res.json({ playerRobberyReadyAt: 0, crimeRemaining: Math.max(0, Math.ceil((Number(row.next_crime_at || 0) - Date.now()) / 1000)), crimes: catalog.filter(c => c.enabled !== false).map(c => {
      const base = Math.max(0, Math.min(95, Number(c.baseChance ?? 0)));
      const chance = Math.max(Number(settings.balance.minimum_success_chance||15), Math.min(Number(settings.balance.maximum_success_chance||90), base + levelBonus + Math.min(10, Number(row.weapon_power || 1) - 1) + difficultyBonus));
      return {
        ...c, description: c.description || 'Kriminálna akcia v meste.',
        reward: Number(c.rewardMin || 0) + '-' + Number(c.rewardMax || 0),
        unlocked: Number(row.level || 1) >= Number(c.level || 1),
        success_chance: chance, in_jail: Number(row.jail_until || 0) > Date.now()
      };
    }) });
  } catch (error) {
    console.error('Zločiny:', error.message);
    res.status(500).json({ error: 'Zločiny sa nepodarilo načítať.' });
  }
});

app.post('/api/crimes/commit', auth, async (req, res) => {
  try {
    const settings = await getGameSettings();
    const crime = (settings.crime_catalog || DEFAULT_GAME_SETTINGS.crime_catalog).find(item => item.key === String(req.body.crime_key || '') && item.enabled !== false);
    if (!crime) return res.status(400).json({ error: 'Tento zločin neexistuje alebo je vypnutý.' });
    const countryPlayer = await loadPlayer(req.username);
    if (!countryPlayer) return res.status(404).json({ error: 'Hráč sa nenašiel.' });
    if (!countryFeatureEnabled(settings,countryPlayer.country||'Slovensko','crimes')) return res.status(403).json({ error: 'Zločiny sú v tejto krajine vypnuté.' });
    const row = await loadPlayer(req.username);
    if (!row) return res.status(404).json({ error: 'Hráč sa nenašiel.' });
    if (Number(row.jail_until || 0) > Date.now()) return res.status(400).json({ error: 'Si vo väzení. Počkaj na koniec trestu.' });
    const now = Date.now();
    const isVip = Number(row.vip_until || 0) > now;
    const isCarTheft = false;
    const cooldownField = isCarTheft ? 'next_car_theft_at' : 'next_crime_at';
    const baseCrimeCooldown = Number(isCarTheft ? settings.timers.car_theft_seconds : settings.timers.crime_seconds) * 1000;
    const vipCrimeCooldown = isCarTheft ? Math.round(baseCrimeCooldown * 8 / 9) : Math.round(baseCrimeCooldown * 8 / 9);
    const crimeCooldown = isVip ? vipCrimeCooldown : baseCrimeCooldown;
    if (Number(row[cooldownField] || 0) > now) {
      const remaining = Math.ceil((Number(row[cooldownField]) - now) / 1000);
      return res.status(429).json({ error: 'Ďalšiu akciu môžeš vykonať o ' + remaining + ' sekúnd.' });
    }
    if (Number(row.level || 1) < Number(crime.level || 1)) return res.status(400).json({ error: 'Na tento zločin potrebuješ úroveň ' + crime.level + '.' });

    const difficultyBonus = settings.difficulty === 'easy' ? 15 : settings.difficulty === 'hard' ? -15 : 0;
    const successChance = Math.max(Number(settings.balance.minimum_success_chance||15), Math.min(Number(settings.balance.maximum_success_chance||90), Number(crime.baseChance || 0) + Math.max(0, Math.floor((Number(row.level || 1) - 1) / 3)) + Math.min(10, Number(row.weapon_power || 1) - 1) + difficultyBonus));
    const { data: recentCrimeAttempts, error: recentCrimeError } = await supabase.from('game_audit_logs').select('details').eq('actor_username', req.username).eq('action', 'crime_committed').order('created_at', { ascending: false }).limit(Number(settings.balance.pity_after_failures||3));
    if (recentCrimeError) throw recentCrimeError;
    const guaranteedCrimeSuccess = recentCrimeAttempts?.length === Number(settings.balance.pity_after_failures||3) && recentCrimeAttempts.every(entry => entry.details?.success === false);
    const success = guaranteedCrimeSuccess || Math.random() * 100 < successChance;
    const xpMin = Number(crime.xpMin ?? Math.max(3, Math.floor(Number(crime.level || 1) * 3)));
    const xpMax = Number(crime.xpMax ?? xpMin + 6);
    const xpMultiplier = settings.difficulty === 'hard' ? 0.55 : settings.difficulty === 'easy' ? 1 : 0.75;
    const gainedXp = success ? Math.max(0, Math.floor((xpMin + Math.random() * (xpMax - xpMin + 1)) * xpMultiplier)) : 0;
    const rewardMin = Number(crime.rewardMin || 0), rewardMax = Number(crime.rewardMax || rewardMin);
    const reward = success ? Math.floor(rewardMin + Math.random() * (rewardMax - rewardMin + 1)) : 0;
    const caught = !success;
    const jailSeconds = caught
      ? Math.max(0, Math.round(Number(crime.jail ?? 300) * (settings.difficulty === 'hard' ? 1.25 : settings.difficulty === 'easy' ? 0.8 : 1) * (1.25 - successChance / 100)))
      : 0;
    const newXp = Number(row.xp || 0) + gainedXp;
    const patch = {
      cash: Number(row.cash || 0) + reward,
      xp: newXp,
      level: Math.max(Number(row.level || 1), Math.floor(newXp / 1000) + 1),
      respect: Number(row.respect || 0) + (success ? Math.max(1, Math.floor(gainedXp / 3)) : 0),
      wanted: Math.min(100, Number(row.wanted || 0) + (success ? Number(crime.wanted ?? 1) : Number(crime.wanted || 1) * 2)),
      jail_until: caught ? now + jailSeconds * 1000 : Number(row.jail_until || 0),
      last_crime_at: now,
      [cooldownField]: now + crimeCooldown,
      last_active: new Date().toISOString()
    };
    const { data: updated, error } = await supabase.from('players')
      .update(patch).eq('username', req.username).select('*').single();
    if (error) throw error;
    await writeAudit(req.username, 'crime_committed', req.username, { crime: crime.key, success, caught, reward, gainedXp });
    const message = success
      ? 'Zločin vyšiel! Získal si ' + reward.toLocaleString('sk-SK') + ' € a ' + gainedXp + ' XP.'
      : 'Policie tě chytila při činu! Jdeš do vězení na ' + Math.floor(jailSeconds / 60) + ':' + String(jailSeconds % 60).padStart(2, '0') + '.';
    res.json({ player: publicPlayer(updated), success, caught, jail_seconds: jailSeconds, result: message });
  } catch (error) {
    console.error('Vykonanie zločinu:', error.message);
    res.status(500).json({ error: 'Zločin sa nepodarilo vykonať.' });
  }
});


const CAR_THEFT_CATALOG = [
{key:'compact',name:'Ukradnúť malé mestské auto',level:1,baseChance:68,rewardMin:180,rewardMax:420,xpMin:5,xpMax:9,jail:120,wanted:2,description:'Jednoduchá krádež staršieho mestského auta.'},
{key:'sedan',name:'Ukradnúť rodinný sedan',level:2,baseChance:54,rewardMin:450,rewardMax:850,xpMin:8,xpMax:13,jail:240,wanted:4,description:'Bežné auto s vyšším rizikom odhalenia.'},
{key:'van',name:'Ukradnúť dodávku',level:4,baseChance:42,rewardMin:800,rewardMax:1500,xpMin:12,xpMax:18,jail:360,wanted:6,description:'Väčšie vozidlo, ktoré sa dá výhodne speňažiť.'},
{key:'sport',name:'Ukradnúť športové auto',level:6,baseChance:32,rewardMin:1800,rewardMax:3200,xpMin:17,xpMax:25,jail:600,wanted:10,description:'Drahšie vozidlo s lepším zabezpečením.'},
{key:'luxury',name:'Ukradnúť luxusné auto',level:9,baseChance:24,rewardMin:3500,rewardMax:6000,xpMin:24,xpMax:34,jail:900,wanted:15,description:'Veľká odmena, ale vysoké riziko.'},
{key:'supercar',name:'Ukradnúť superšport',level:13,baseChance:18,rewardMin:7000,rewardMax:11000,xpMin:32,xpMax:45,jail:1500,wanted:22,description:'Veľmi náročná krádež pre skúsených mafiánov.'}
];
app.get('/api/car-thefts',auth,async(req,res)=>{
try{const row=await loadPlayer(req.username);if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});const settings=await getGameSettings();if(!countryFeatureEnabled(settings,row.country||'Slovensko','car_thefts'))return res.status(403).json({error:'Krádeže áut sú v tejto krajine vypnuté.'});const now=Date.now();const difficultyBonus=settings.difficulty==='easy'?15:settings.difficulty==='hard'?-15:0;const levelBonus=Math.max(0,Math.floor((Number(row.level||1)-1)/3));res.json({thefts:(settings.car_theft_catalog||CAR_THEFT_CATALOG).filter(item=>item.enabled!==false).map(item=>({...item,success_chance:Math.max(Number(settings.balance.minimum_success_chance||15),Math.min(Number(settings.balance.maximum_success_chance||90),item.baseChance+levelBonus+Math.min(10,Number(row.weapon_power||1)-1)+difficultyBonus)),unlocked:Number(row.level||1)>=item.level,in_jail:Number(row.jail_until||0)>now})),remaining:Math.max(0,Math.ceil((Number(row.next_car_theft_at||0)-now)/1000))});}catch(error){console.error('Krádeže áut:',error.message);res.status(500).json({error:'Krádeže áut sa nepodarilo načítať.'});}
});
app.post('/api/car-thefts/commit',auth,async(req,res)=>{
try{const [row,settings]=await Promise.all([loadPlayer(req.username),getGameSettings()]);const item=(settings.car_theft_catalog||CAR_THEFT_CATALOG).find(entry=>entry.key===String(req.body.theft_key||'')&&entry.enabled!==false);if(!item)return res.status(400).json({error:'Táto krádež auta neexistuje alebo je vypnutá.'});if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});const now=Date.now();if(Number(row.jail_until||0)>now)return res.status(400).json({error:'Si vo väzení. Počkaj na koniec trestu.'});if(Number(row.next_car_theft_at||0)>now)return res.status(429).json({error:'Na ďalšiu krádež auta ešte čakáš.'});if(Number(row.level||1)<item.level)return res.status(400).json({error:'Na túto krádež potrebuješ úroveň '+item.level+'.'});const difficultyBonus=settings.difficulty==='easy'?15:settings.difficulty==='hard'?-15:0;const levelBonus=Math.max(0,Math.floor((Number(row.level||1)-1)/3));const chance=Math.max(Number(settings.balance.minimum_success_chance||15),Math.min(Number(settings.balance.maximum_success_chance||90),item.baseChance+levelBonus+Math.min(10,Number(row.weapon_power||1)-1)+difficultyBonus));const {data:recentCarAttempts,error:recentCarError}=await supabase.from('game_audit_logs').select('details').eq('actor_username',req.username).eq('action','system_car_theft').order('created_at',{ascending:false}).limit(Number(settings.balance.pity_after_failures||3));if(recentCarError)throw recentCarError;const guaranteedCarSuccess=recentCarAttempts?.length===Number(settings.balance.pity_after_failures||3)&&recentCarAttempts.every(entry=>entry.details?.success===false);const success=guaranteedCarSuccess||Math.random()*100<chance;const caught=!success&&Math.random()<0.65;const reward=success?Math.floor(item.rewardMin+Math.random()*(item.rewardMax-item.rewardMin+1)):0;let stolenCar=null;if(success){const modelByTheft={compact:"compact",sedan:"sedan",van:"sedan",sport:"sport",luxury:"sport",supercar:"supercar"};const model=modelByTheft[item.key]||"compact";const garageCount=await supabase.from("garage_cars").select("id",{count:"exact",head:true}).eq("owner_username",req.username);if(garageCount.error)throw garageCount.error;if(Number(garageCount.count||0)>=Number(settings.garage.max_cars||5))return res.status(400).json({error:"Garáž je plná. Najprv uvoľni miesto, potom môžeš skúsiť krádež."});const garageModel=(settings.garage.cars||[]).find(car=>car.model===model);if(!garageModel)return res.status(400).json({error:"Pre toto ukradnuté auto nie je dostupný model v garáži."});const created=await supabase.from("garage_cars").insert({owner_username:req.username,model:garageModel.model,car_name:item.name.replace(/^Ukradnúť /i,""),condition:100}).select("*").single();if(created.error)throw created.error;stolenCar=garageCarView(created.data);}const xpMultiplier=settings.difficulty==='hard'?0.55:settings.difficulty==='easy'?1:0.75;const gainedXp=success?Math.max(1,Math.floor((item.xpMin+Math.random()*(item.xpMax-item.xpMin+1))*xpMultiplier)):0;const newXp=Number(row.xp||0)+gainedXp;const baseCooldown=Number(settings.timers.car_theft_seconds||180)*1000;const cooldown=Number(row.vip_until||0)>now?Math.round(baseCooldown*8/9):baseCooldown;const jailMultiplier=settings.difficulty==='hard'?1.25:settings.difficulty==='easy'?0.8:1;const jailSeconds=Math.round(item.jail*jailMultiplier*(1.25-chance/100));const patch={cash:Number(row.cash||0)+reward,xp:newXp,level:Math.max(Number(row.level||1),Math.floor(newXp/1000)+1),respect:Number(row.respect||0)+(success?Math.max(1,Math.floor(gainedXp/3)):0),wanted:Math.min(100,Number(row.wanted||0)+item.wanted*(success?1:2)),jail_until:caught?now+jailSeconds*1000:Number(row.jail_until||0),next_car_theft_at:now+cooldown,last_active:new Date().toISOString()};const {data:updated,error}=await supabase.from('players').update(patch).eq('username',req.username).select('*').single();if(error)throw error;await writeAudit(req.username,'system_car_theft',req.username,{theft:item.key,success,caught,reward,gainedXp,chance});const result=success?'Krádež sa podarila! Auto je v tvojej garáži. Získal si '+reward.toLocaleString('sk-SK')+' € a '+gainedXp+' XP.':caught?'Polícia ťa chytila pri krádeži auta. Dostal si trest '+jailSeconds+' sekúnd.':'Krádež sa nepodarila, ale unikol si polícii.';res.json({player:publicPlayer(updated),success,caught,chance,reward,gainedXp,car:stolenCar,result});}catch(error){console.error('Vykonanie krádeže auta:',error.message);res.status(500).json({error:'Krádež auta sa nepodarilo vykonať.'});}
});


const garageCarView = c => ({id:c.id,model:c.model,name:c.car_name,condition:Number(c.condition||100),listed_price:c.listed_price==null?null:Number(c.listed_price),owner:c.owner_username});
app.get('/api/garage',auth,async(req,res)=>{
 try{
  const [settings,own,market]=await Promise.all([getGameSettings(),supabase.from('garage_cars').select('*').eq('owner_username',req.username).order('created_at',{ascending:true}),supabase.from('garage_cars').select('*').not('listed_price','is',null).neq('owner_username',req.username).order('created_at',{ascending:false}).limit(40)]);
  if(own.error||market.error)throw own.error||market.error;
  res.json({cars:(own.data||[]).map(garageCarView),market:(market.data||[]).map(garageCarView),catalog:settings.garage.cars,repair_per_percent:settings.garage.repair_per_percent,max_cars:settings.garage.max_cars});
 }catch(e){console.error('Garáž:',e.message);res.status(500).json({error:'Garáž sa nepodarilo načítať.'});}
});
app.post('/api/garage/buy',auth,async(req,res)=>{
 try{
  const settings=await getGameSettings(),car=settings.garage.cars.find(c=>c.model===String(req.body.model||''));if(!car)return res.status(400).json({error:'Tento model auta nie je v ponuke.'});
  const [row,owned]=await Promise.all([loadPlayer(req.username),supabase.from('garage_cars').select('id',{count:'exact',head:true}).eq('owner_username',req.username)]);
  if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});if(Number(owned.count||0)>=settings.garage.max_cars)return res.status(400).json({error:'Garáž je plná.'});if(Number(row.cash||0)<car.price)return res.status(400).json({error:'Nemáš dosť hotovosti.'});
  const {data:created,error}=await supabase.from('garage_cars').insert({owner_username:req.username,model:car.model,car_name:car.name,condition:100}).select('*').single();if(error)throw error;
  const {data:updated,error:cashError}=await supabase.from('players').update({cash:Number(row.cash)-car.price}).eq('username',req.username).select('*').single();if(cashError)throw cashError;
  await writeAudit(req.username,'garage_car_bought',null,{model:car.model,price:car.price});res.json({player:publicPlayer(updated),car:garageCarView(created),result:'Kúpil si '+car.name+' za '+car.price.toLocaleString('sk-SK')+' €.'});
 }catch(e){console.error('Nákup auta:',e.message);res.status(400).json({error:e.message||'Auto sa nepodarilo kúpiť.'});}
});
app.post('/api/garage/list',auth,async(req,res)=>{
 try{
  const price=safeAmount(req.body.price),id=String(req.body.car_id||'');if(!price||!id)return res.status(400).json({error:'Zadaj platnú cenu.'});
  const {data,error}=await supabase.from('garage_cars').update({listed_price:price}).eq('id',id).eq('owner_username',req.username).select('*').maybeSingle();if(error)throw error;if(!data)return res.status(404).json({error:'Auto sa nenašlo v tvojej garáži.'});
  await writeAudit(req.username,'garage_car_listed',null,{carId:id,price});res.json({car:garageCarView(data),result:'Auto je vystavené na trhu za '+price.toLocaleString('sk-SK')+' €.'});
 }catch(e){res.status(400).json({error:e.message||'Auto sa nepodarilo vystaviť.'});}
});
app.post('/api/garage/unlist',auth,async(req,res)=>{
 const {data,error}=await supabase.from('garage_cars').update({listed_price:null}).eq('id',String(req.body.car_id||'')).eq('owner_username',req.username).select('*').maybeSingle();if(error)return res.status(400).json({error:error.message});if(!data)return res.status(404).json({error:'Auto sa nenašlo.'});res.json({car:garageCarView(data),result:'Ponuka auta bola stiahnutá.'});
});
app.post('/api/garage/buy-listing',auth,async(req,res)=>{
 try{
  const id=String(req.body.car_id||''),{data:car,error}=await supabase.from('garage_cars').select('*').eq('id',id).not('listed_price','is',null).maybeSingle();if(error)throw error;if(!car||car.owner_username===req.username)return res.status(404).json({error:'Ponuka už nie je dostupná.'});
  const [buyer,settings,count]=await Promise.all([loadPlayer(req.username),getGameSettings(),supabase.from('garage_cars').select('id',{count:'exact',head:true}).eq('owner_username',req.username)]);if(!buyer)return res.status(404).json({error:'Hráč sa nenašiel.'});if(Number(count.count||0)>=settings.garage.max_cars)return res.status(400).json({error:'Garáž je plná.'});const price=Number(car.listed_price);if(Number(buyer.cash||0)<price)return res.status(400).json({error:'Nemáš dosť hotovosti.'});
  const {data:moved,error:moveError}=await supabase.from('garage_cars').update({owner_username:req.username,listed_price:null}).eq('id',id).eq('owner_username',car.owner_username).select('*').maybeSingle();if(moveError)throw moveError;if(!moved)return res.status(409).json({error:'Niekto auto kúpil pred tebou.'});
  const {data:updated,error:buyErr}=await supabase.from('players').update({cash:Number(buyer.cash)-price}).eq('username',req.username).select('*').single();if(buyErr)throw buyErr;
  const seller=await loadPlayer(car.owner_username);if(seller){const {error:e}=await supabase.from('players').update({cash:Number(seller.cash||0)+price}).eq('username',car.owner_username);if(e)throw e;}
  await writeAudit(req.username,'garage_car_market_bought',car.owner_username,{carId:id,price});res.json({player:publicPlayer(updated),result:'Kúpil si '+car.car_name+' od hráča '+car.owner_username+'.'});
 }catch(e){console.error('Trh áut:',e.message);res.status(400).json({error:e.message||'Auto sa nepodarilo kúpiť.'});}
});
app.post('/api/garage/repair',auth,async(req,res)=>{
 try{const id=String(req.body.car_id||''),carResult=await supabase.from('garage_cars').select('*').eq('id',id).eq('owner_username',req.username).maybeSingle();if(carResult.error)throw carResult.error;if(!carResult.data)return res.status(404).json({error:'Auto sa nenašlo.'});const car=carResult.data,settings=await getGameSettings(),row=await loadPlayer(req.username);if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});const missing=100-Number(car.condition),cost=missing*Number(settings.garage.repair_per_percent);if(!missing)return res.status(400).json({error:'Auto je v perfektnom stave.'});if(Number(row.cash)<cost)return res.status(400).json({error:'Na opravu nemáš dosť hotovosti.'});const [{data:updated,error:e1},{error:e2}]=await Promise.all([supabase.from('players').update({cash:Number(row.cash)-cost}).eq('username',req.username).select('*').single(),supabase.from('garage_cars').update({condition:100}).eq('id',id).eq('owner_username',req.username)]);if(e1||e2)throw e1||e2;await writeAudit(req.username,'garage_car_repaired',null,{carId:id,cost});res.json({player:publicPlayer(updated),result:'Auto je opravené. Zaplatil si '+cost.toLocaleString('sk-SK')+' €.'});}catch(e){res.status(400).json({error:e.message||'Oprava sa nepodarila.'});}
});
app.post('/api/racing/start',auth,async(req,res)=>{
 try{const row=await loadPlayer(req.username);if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});const now=Date.now();if(Number(row.jail_until||0)>now)return res.status(400).json({error:'Vo väzení nemôžeš pretekať.'});if(Number(row.next_race_at||0)>now)return res.status(429).json({error:'Na ďalšie preteky ešte čakáš.'});const settings=await getGameSettings();if(!countryFeatureEnabled(settings,row.country||'Slovensko','racing'))return res.status(403).json({error:'Preteky sú v tejto krajine vypnuté.'});const cars=await supabase.from('garage_cars').select('*').eq('owner_username',req.username).order('condition',{ascending:false}).limit(1);if(cars.error)throw cars.error;if(!cars.data?.length)return res.status(400).json({error:'Najprv si kúp auto v garáži.'});if(Number(cars.data[0].condition)<10)return res.status(400).json({error:'Auto je príliš poškodené. Najprv ho oprav.'});const cooldown=Number(settings.timers.race_seconds||180)*1000;const {data,error}=await supabase.from('players').update({race_session_started_at:now,next_race_at:now+cooldown}).eq('username',req.username).select('*').single();if(error)throw error;res.json({player:publicPlayer(data),startedAt:now,car:garageCarView(cars.data[0]),trackLength:Number(settings.racing.track_length||1000),result:'Preteky odštartovali! Ovládaj auto šípkami.'});}catch(e){res.status(400).json({error:e.message||'Preteky sa nepodarilo spustiť.'});}
});
app.post('/api/racing/finish',auth,async(req,res)=>{
 try{const row=await loadPlayer(req.username);if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});const started=Number(row.race_session_started_at||0),now=Date.now(),elapsed=(now-started)/1000;if(!started)return res.status(400).json({error:'Preteky ešte neboli dokončené.'});const settings=await getGameSettings();if(!countryFeatureEnabled(settings,row.country||'Slovensko','racing'))return res.status(403).json({error:'Preteky sú v tejto krajine vypnuté.'});if(elapsed<Number(settings.racing.minimum_seconds||12))return res.status(400).json({error:'Preteky musia trvať aspoň '+Number(settings.racing.minimum_seconds||12)+' sekúnd.'});const claimed=Math.max(0,Math.min(Number(settings.racing.track_length||1000),Number(req.body.distance||0))),maxDistance=elapsed*26;if(claimed>maxDistance+80)return res.status(400).json({error:'Neplatný výsledok pretekov.'});if(claimed<Number(settings.racing.track_length||1000)*0.85)return res.status(400).json({error:'Ešte nie si v cieli.'});const [carResult]=await Promise.all([supabase.from('garage_cars').select('*').eq('owner_username',req.username).order('condition',{ascending:false}).limit(1)]);if(carResult.error)throw carResult.error;const car=carResult.data?.[0];if(!car)return res.status(400).json({error:'Nemáš auto.'});const reward=Math.floor(Number(settings.racing.reward_min)+Math.random()*(Number(settings.racing.reward_max)-Number(settings.racing.reward_min)+1)),xp=Math.floor(Number(settings.racing.xp_min)+Math.random()*(Number(settings.racing.xp_max)-Number(settings.racing.xp_min)+1)),newXp=Number(row.xp||0)+xp;const damage=Math.min(25,Math.max(3,Math.floor(elapsed/12)));const [{data:updated,error:e1},{error:e2}]=await Promise.all([supabase.from('players').update({cash:Number(row.cash||0)+reward,xp:newXp,level:Math.max(Number(row.level||1),Math.floor(newXp/1000)+1),race_wins:Number(row.race_wins||0)+1,race_distance:Number(row.race_distance||0)+Math.floor(claimed),race_session_started_at:0}).eq('username',req.username).select('*').single(),supabase.from('garage_cars').update({condition:Math.max(0,Number(car.condition)-damage)}).eq('id',car.id)]);if(e1||e2)throw e1||e2;await writeAudit(req.username,'race_completed',req.username,{reward,xp,distance:claimed,damage});res.json({player:publicPlayer(updated),result:'Cieľ! Získal si '+reward.toLocaleString('sk-SK')+' € a '+xp+' XP. Auto utrpelo '+damage+' % poškodenia.'});}catch(e){res.status(400).json({error:e.message||'Preteky sa nepodarilo ukončiť.'});}
});

app.post('/api/player-robbery/commit',auth,async(req,res)=>{
 try{const [actor,settings]=await Promise.all([loadPlayer(req.username),getGameSettings()]);if(!actor)return res.status(404).json({error:'Hráč sa nenašiel.'});const cfg=settings.player_robbery,now=Date.now();if(!countryFeatureEnabled(settings,actor.country||'Slovensko','player_robbery'))return res.status(403).json({error:'Lúpeže hráčov sú v tejto krajine vypnuté.'});if(!cfg.enabled)return res.status(403).json({error:'Okrádanie hráčov je momentálne vypnuté.'});if(Number(actor.jail_until||0)>now)return res.status(400).json({error:'Vo väzení nemôžeš nikoho okradnúť.'});if(Number(actor.level||1)<10)return res.status(403).json({error:'Lúpež hráča sa odomkne na 10. úrovni.'});
  const {data:candidates,error}=await supabase.from('players').select('username,cash,role,country,jail_until,protection_until,last_active,level,xp').neq('username',req.username).neq('role','owner').eq('country',actor.country||'Slovensko').gt('cash',0).limit(200);if(error)throw error;
  const eligible=(candidates||[]).filter(p=>Number(p.jail_until||0)<=now&&Number(p.protection_until||0)<=now&&(!p.last_active||Date.now()-new Date(p.last_active).getTime()<30*86400000));if(!eligible.length)return res.status(400).json({error:'V meste momentálne nie je vhodný cieľ na lúpež.'});
  const target=eligible[Math.floor(Math.random()*eligible.length)],chance=Math.max(5,Math.min(95,Number(cfg.success_chance||42)+Math.max(-10,Math.min(10,Number(actor.level||1)-Number(target.level||1))))),success=Math.random()*100<chance,caught=!success;
  const percent=Number(cfg.steal_percent_min)+Math.random()*(Number(cfg.steal_percent_max)-Number(cfg.steal_percent_min)),stolen=success?Math.min(Number(cfg.max_reward||25000),Math.floor(Number(target.cash)*percent/100)):0,jailSeconds=caught?Number(cfg.jail_seconds||300):0;
  if(success&&stolen>0){const {data:targetUpdated,error:e1}=await supabase.from('players').update({cash:Math.max(0,Number(target.cash)-stolen)}).eq('username',target.username).gte('cash',stolen).select('username').maybeSingle();if(e1)throw e1;if(!targetUpdated)return res.status(409).json({error:'Cieľ práve minul svoju hotovosť. Skús to znova.'});}
  const patch={next_player_robbery_at:0,wanted:Math.min(100,Number(actor.wanted||0)+(success?4:8)),jail_until:caught?now+jailSeconds*1000:Number(actor.jail_until||0),cash:Number(actor.cash||0)+stolen};if(success){patch.xp=Number(actor.xp||0)+10;patch.level=Math.max(Number(actor.level||1),Math.floor(patch.xp/1000)+1);}
  const {data:updated,error:e2}=await supabase.from('players').update(patch).eq('username',req.username).select('*').single();if(e2)throw e2;
  await writeAudit(req.username,'random_player_robbery',target.username,{success,caught,stolen,chance,jailSeconds});
  const result=success?'Lúpež sa podarila! Okradol si hráča '+target.username+' a získal '+stolen.toLocaleString('sk-SK')+' €.': 'Lúpež sa nepodarila! Polícia ťa chytila. Ideš do väzenia na '+Math.ceil(jailSeconds/60)+' min. Vykúpenie stojí 50 € za každú začatú minútu.';
  res.json({player:publicPlayer(updated),success,caught,stolen,result});
 }catch(e){console.error('Náhodná lúpež hráča:',e.message);res.status(500).json({error:'Lúpež sa nepodarila vykonať.'});}
});
app.post('/api/player-car-theft/commit',auth,async(req,res)=>{
 try{const [actor,settings]=await Promise.all([loadPlayer(req.username),getGameSettings()]);if(!actor)return res.status(404).json({error:'Hráč sa nenašiel.'});const cfg=settings.player_car_theft,now=Date.now();if(!countryFeatureEnabled(settings,actor.country||'Slovensko','car_thefts'))return res.status(403).json({error:'Krádeže áut sú v tejto krajine vypnuté.'});if(!cfg.enabled)return res.status(403).json({error:'Krádeže áut hráčom sú vypnuté.'});if(Number(actor.jail_until||0)>now)return res.status(400).json({error:'Vo väzení nemôžeš kradnúť autá.'});if(Number(actor.level||1)<15)return res.status(403).json({error:'Krádež auta hráčovi sa odomkne na 15. úrovni.'});
  const [players,owned]=await Promise.all([supabase.from('players').select('username,role,country,jail_until,protection_until,last_active,level').neq('username',req.username).neq('role','owner').eq('country',actor.country||'Slovensko').limit(200),supabase.from('player_cars').select('car_key').eq('username',req.username)]);if(players.error||owned.error)throw players.error||owned.error;const myCars=new Set((owned.data||[]).map(c=>c.car_key));
  const candidates=(players.data||[]).filter(p=>Number(p.jail_until||0)<=now&&Number(p.protection_until||0)<=now&&(!p.last_active||Date.now()-new Date(p.last_active).getTime()<30*86400000));if(!candidates.length)return res.status(400).json({error:'V okolí nie je vhodný cieľ.'});
  const shuffled=candidates.sort(()=>Math.random()-.5);let target=null,car=null;for(const p of shuffled){const q=await supabase.from('player_cars').select('id,car_key').eq('username',p.username).eq('is_active',true).limit(10);if(q.error)throw q.error;const eligible=(q.data||[]).filter(c=>!myCars.has(c.car_key));if(eligible.length){target=p;car=eligible[Math.floor(Math.random()*eligible.length)];break;}}
  if(!target||!car)return res.status(400).json({error:'Nenašiel sa vhodný hráč s autom, ktoré ešte nevlastníš.'});
  const chance=Math.max(5,Math.min(95,Number(cfg.success_chance||32)+Math.max(-10,Math.min(10,Number(actor.level||1)-Number(target.level||1))))),success=Math.random()*100<chance,caught=!success&&Math.random()<.7,jailSeconds=caught?Number(cfg.jail_seconds||480):0;
  if(success){const {data:moved,error}=await supabase.from('player_cars').update({username:req.username,is_active:true}).eq('id',car.id).eq('username',target.username).select('id').maybeSingle();if(error)throw error;if(!moved)return res.status(409).json({error:'Auto už niekto stihol ukradnúť. Skús to znova.'});const stolenName=({compact:'Mestský kompakt',sedan:'Luxusný sedan',suv:'Terénne SUV',sports:'Športové kupé',luxury:'Mafiánska limuzína'})[car.car_key]||car.car_key;const garageModel=({compact:'compact',sedan:'sedan',suv:'sport',sports:'sport',luxury:'supercar'})[car.car_key]||'compact';const {error:garageError}=await supabase.from('garage_cars').insert({owner_username:req.username,model:garageModel,car_name:stolenName,condition:Math.max(35,100-Number(cfg.wanted||12)*2)});if(garageError)console.error('Zápis ukradnutého auta do garáže:',garageError.message);}
  const patch={next_player_car_theft_at:0,wanted:Math.min(100,Number(actor.wanted||0)+Number(cfg.wanted||12)),jail_until:caught?now+jailSeconds*1000:Number(actor.jail_until||0)};if(success){patch.xp=Number(actor.xp||0)+15;patch.level=Math.max(Number(actor.level||1),Math.floor(patch.xp/1000)+1);}
  const {data:updated,error}=await supabase.from('players').update(patch).eq('username',req.username).select('*').single();if(error)throw error;const carName=({compact:'Mestský kompakt',sedan:'Luxusný sedan',suv:'Terénne SUV',sports:'Športové kupé',luxury:'Mafiánska limuzína'})[car.car_key]||car.car_key;
  await writeAudit(req.username,'random_player_car_theft',target.username,{success,caught,car:car.car_key,chance,jailSeconds});const result=success?'Podarilo sa! Ukradol si '+carName+' hráčovi '+target.username+'. Auto je teraz tvoje.':caught?'Krádež auta sa nepodarila. Polícia ťa chytila a väzenie ťa čaká '+jailSeconds+' sekúnd.':'Krádež auta sa nepodarila, ale unikol si polícii.';
  res.json({player:publicPlayer(updated),success,caught,result});
 }catch(e){console.error('Náhodná krádež auta:',e.message);res.status(500).json({error:'Krádež auta sa nepodarila vykonať.'});}
});
app.post('/api/jail/bail',auth,async(req,res)=>{
 try{const [row,settings]=await Promise.all([loadPlayer(req.username),getGameSettings()]);if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});const now=Date.now(),remaining=Math.max(0,Math.ceil((Number(row.jail_until||0)-now)/1000));if(!remaining)return res.status(400).json({error:'Nie si vo väzení.'});const fee=Math.min(Number(settings.jail.bail_max),Math.ceil(remaining/60)*50);if(Number(row.cash||0)<fee)return res.status(400).json({error:'Na vykúpenie potrebuješ '+fee.toLocaleString('sk-SK')+' €.'});const {data:updated,error}=await supabase.from('players').update({cash:Number(row.cash)-fee,jail_until:0}).eq('username',req.username).select('*').single();if(error)throw error;await writeAudit(req.username,'jail_bailout',req.username,{fee,remaining});res.json({player:publicPlayer(updated),fee,result:'Vykúpil si sa z väzenia za '+fee.toLocaleString('sk-SK')+' €. Si na slobode.'});}catch(e){res.status(400).json({error:e.message||'Vykúpenie sa nepodarilo.'});}
});

const WEAPON_SHOP = [
  { level: 2, name: 'Vystužený boxer', price: 1200, power: 2, description: 'Základná ochrana v pouličných konfliktoch.' },
  { level: 3, name: 'Teleskopický obušok', price: 3500, power: 3, description: 'Spoľahlivá výbava pre mestské akcie.' },
  { level: 4, name: 'Profesionálna výbava', price: 8000, power: 4, description: 'Silnejšia výbava pre skúsených hráčov.' },
  { level: 5, name: 'Mafiánsky arzenál', price: 18000, power: 5, description: 'Špičková výbava pre rešpektované meno.' }
];

app.get('/api/shop', auth, async (req, res) => {
  try {
    const row = await loadPlayer(req.username);
    if (!row) return res.status(404).json({ error: 'Hráč sa nenašiel.' });
    res.json({ items: WEAPON_SHOP.map(item => ({
      ...item,
      owned: Number(row.weapon_power || 1) >= item.power,
      current: Number(row.weapon_power || 1)
    })) });
  } catch (error) {
    console.error('Obchod:', error.message);
    res.status(500).json({ error: 'Obchod sa nepodarilo načítať.' });
  }
});

app.post('/api/shop/buy', auth, async (req, res) => {
  try {
    const item = WEAPON_SHOP.find(entry => entry.power === Number(req.body.power));
    if (!item) return res.status(400).json({ error: 'Táto výbava nie je v ponuke.' });
    const row = await loadPlayer(req.username);
    if (!row) return res.status(404).json({ error: 'Hráč sa nenašiel.' });
    if (Number(row.weapon_power || 1) >= item.power) return res.status(409).json({ error: 'Túto výbavu už vlastníš alebo máš lepšiu.' });
    if (Number(row.weapon_power || 1) !== item.power - 1) return res.status(400).json({ error: 'Najprv si kúp predchádzajúci stupeň výbavy.' });
    if (Number(row.cash || 0) < item.price) return res.status(400).json({ error: 'Nemáš dostatok hotovosti.' });
    const { data: updated, error } = await supabase.from('players').update({
      cash: Number(row.cash) - item.price,
      weapon_power: item.power
    }).eq('username', req.username).select('*').single();
    if (error) throw error;
    await writeAudit(req.username, 'shop_purchase', req.username, { item: item.name, price: item.price });
    res.json({ player: publicPlayer(updated), result: 'Kúpil si: ' + item.name + '.' });
  } catch (error) {
    console.error('Nákup v obchode:', error.message);
    res.status(500).json({ error: 'Nákup sa nepodarilo dokončiť.' });
  }
});


const DEFAULT_COUNTRIES = [{"name":"Slovensko","fee":0,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Česko","fee":500,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Poľsko","fee":700,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Rakúsko","fee":900,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Nemecko","fee":1200,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Maďarsko","fee":1100,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Ukrajina","fee":1400,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Rumunsko","fee":1500,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Bulharsko","fee":1600,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Chorvátsko","fee":1700,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Slovinsko","fee":1800,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Taliansko","fee":2000,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Francúzsko","fee":2300,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Španielsko","fee":2500,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Portugalsko","fee":2700,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Grécko","fee":2800,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Turecko","fee":3000,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Egypt","fee":3200,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Maroko","fee":3400,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Tunisko","fee":3500,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Spojené kráľovstvo","fee":3800,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Írsko","fee":4000,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Švajčiarsko","fee":4200,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Holandsko","fee":4300,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Belgicko","fee":4400,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Švédsko","fee":4800,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Nórsko","fee":5000,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Fínsko","fee":5200,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Dánsko","fee":4900,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"USA","fee":6000,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Kanada","fee":6200,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Mexiko","fee":6500,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Brazília","fee":7000,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Argentina","fee":7200,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Japonsko","fee":8000,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Čína","fee":8200,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Južná Kórea","fee":8300,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Thajsko","fee":8500,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"India","fee":8700,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Austrália","fee":9000,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}},{"name":"Nový Zéland","fee":9200,"enabled":true,"features":{"mystery_packages":true,"pharaoh":true,"missions":true,"crimes":true,"player_robbery":true,"car_thefts":true,"group_robbery":true,"racing":true,"shooting":true}}];
const COUNTRY_FEATURES = ["mystery_packages","pharaoh","missions","crimes","player_robbery","car_thefts","group_robbery","racing","shooting"];
const COUNTRIES = DEFAULT_COUNTRIES;
function countryFeatureEnabled(settings, country, feature) {
  const entry = (settings.countries || DEFAULT_COUNTRIES).find(c => c.name === country);
  return !!entry && entry.enabled !== false && (!entry.features || entry.features[feature] !== false);
}

function groupRobberyDay(now=new Date()){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Bratislava',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const get=t=>parts.find(p=>p.type===t)?.value||'00';
 return get('year')+'-'+get('month')+'-'+get('day');
}
app.get('/api/group-robbery', auth, async (req,res)=>{
 try{
  const row=await loadPlayer(req.username);if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});
  const settings=await getGameSettings(),today=groupRobberyDay();
  const used=String(row.group_robbery_day||'')===today?Number(row.group_robbery_count||0):0;
  const extra=String(row.group_robbery_extra_day||'')===today?Number(row.group_robbery_extra_count||0):0;
  const baseLimit=Math.max(0,Number(settings.group_robbery.daily_limit??5)),limit=baseLimit+extra;
  const {data:rooms,error}=await supabase.from('group_robbery_rooms').select('id,country,participants,status,created_at,result').eq('country','Medzinárodná sieť').eq('status','waiting').order('created_at',{ascending:true}).limit(20);
  if(error)throw error;
  const {data:lastRoom,error:lastError}=await supabase.from('group_robbery_rooms').select('id,result,finished_at').eq('status','completed').contains('participants',[req.username]).order('finished_at',{ascending:false}).limit(1).maybeSingle();
  if(lastError)throw lastError;
  res.json({used,limit,baseLimit,extra,minPlayers:3,roles:settings.group_robbery.roles||DEFAULT_GAME_SETTINGS.group_robbery.roles,rooms:rooms||[],lastResult:lastRoom||null,country:row.country||'Slovensko',resetAt:Date.now()+Math.max(0,Date.parse(today+'T23:59:59+01:00')-Date.now())});
 }catch(error){console.error('Skupinová lúpež – načítanie:',error.message);res.status(500).json({error:'Skupinové lúpeže sa nepodarilo načítať.'});}
});
app.post('/api/group-robbery/join', auth, async (req,res)=>{
 try{
  const row=await loadPlayer(req.username);if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});
  const now=Date.now();if(Number(row.jail_until||0)>now)return res.status(400).json({error:'Z väzenia sa skupinovej lúpeže zúčastniť nemôžeš.'});
  const settings=await getGameSettings(),today=groupRobberyDay();
  if(settings.group_robbery.enabled===false)return res.status(403).json({error:'Skupinové lúpeže sú momentálne vypnuté majiteľom.'});
  const extra=String(row.group_robbery_extra_day||'')===today?Number(row.group_robbery_extra_count||0):0;
  const limit=Math.max(0,Number(settings.group_robbery.daily_limit??5))+extra;
  const {data:room,error}=await supabase.rpc('join_group_robbery_global',{p_username:req.username,p_min_players:3,p_day:today,p_daily_limit:limit});
  if(error)throw error;
  const participants=Array.isArray(room.participants)?room.participants:[];
  const minPlayers=3;
  if(room.status==='ready'&&participants.length===3){
   const {data:crew,error:crewError}=await supabase.from('players').select('username,xp,strength,shooting_skill').in('username',participants);
   if(crewError)throw crewError;
   if(!Array.isArray(crew)||crew.length!==3)throw new Error('Údaje všetkých troch členov skupiny sa nepodarilo načítať.');
   const avgRank=crew.reduce((sum,p)=>sum+RANKS.reduce((n,r,i)=>Number(p.xp||0)>=r.xp?i:n,0),0)/3;
   const avgStrength=crew.reduce((sum,p)=>sum+Math.max(1,Number(p.strength||1)),0)/3;
   const avgShooting=crew.reduce((sum,p)=>sum+Math.max(0,Number(p.shooting_skill||0)),0)/3;
   const rankContribution=avgRank*Number(settings.group_robbery.rank_bonus??3);
   const strengthContribution=Math.floor(avgStrength/10);
   const shootingContribution=Math.floor(avgShooting/10);
   const baseChance=Number(settings.group_robbery.success_base_chance??35);
   const chance=Math.max(10,Math.min(85,baseChance+rankContribution+strengthContribution+shootingContribution));
   const success=Math.random()*100<chance;
   const rewardMin=Number(settings.group_robbery.reward_min??3000),rewardMax=Number(settings.group_robbery.reward_max??12000);
   const total=success?Math.floor(rewardMin+Math.random()*(rewardMax-rewardMin+1)):0;
   const configuredRoles=Array.isArray(settings.group_robbery.roles)&&settings.group_robbery.roles.length===3?settings.group_robbery.roles:DEFAULT_GAME_SETTINGS.group_robbery.roles;
   const roles=configuredRoles.map((role,index)=>({key:String(role.key||'role_'+index),name:String(role.name||('Úloha '+(index+1))).slice(0,40),percent:Number(role.percent)}));
   if(roles.some(role=>!Number.isSafeInteger(role.percent)||role.percent<0||role.percent>100)||roles.reduce((sum,role)=>sum+role.percent,0)!==100)throw new Error('Percentuálne podiely úloh musia mať spolu presne 100 %.');
   const shuffledRoles=[...roles];
   for(let i=shuffledRoles.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[shuffledRoles[i],shuffledRoles[j]]=[shuffledRoles[j],shuffledRoles[i]];}
   const xpReward=Math.max(0,Number(settings.group_robbery.xp_reward??40));
   const allocations=[];let distributed=0;
   for(let i=0;i<3;i++){
    const name=participants[i],member=crew.find(p=>p.username===name),role=shuffledRoles[i];
    const share=success?(i===2?total-distributed:Math.floor(total*role.percent/100)):0;
    distributed+=share;
    const playerRow=await loadPlayer(name);
    if(!playerRow)throw new Error('Hráč '+name+' sa nenašiel.');
    const patch=success?{bank:Number(playerRow.bank||0)+share,xp:Number(member?.xp||0)+xpReward}:{jail_until:now+Number(settings.group_robbery.fail_jail_seconds??300)*1000};
    const {error:updateError}=await supabase.from('players').update(patch).eq('username',name);
    if(updateError)throw updateError;
    allocations.push({username:name,role:role.name,percent:role.percent,share,xp:success?xpReward:0});
   }
   const target=['Večerka','Banka','Klenotníctvo','Kasíno','Čerpacia stanica'][Math.floor(Math.random()*5)];
   const result={success,chance:Math.round(chance),chanceBreakdown:{base:baseChance,rank:Math.round(rankContribution*10)/10,strength:strengthContribution,shooting:shootingContribution,cap:85},total,xp:success?xpReward:0,target,participants,allocations,finishedAt:now};
   const {error:roomError}=await supabase.from('group_robbery_rooms').update({status:'completed',result,finished_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq('id',room.id).eq('status','ready');
   if(roomError)throw roomError;
   await writeAudit(req.username,'group_robbery_completed',null,result);
   const own=allocations.find(item=>item.username===req.username);
   return res.json({room:{...room,status:'completed',result},result:success?'Skupinová lúpež vyšla! Tvoj podiel '+Number(own?.share||0).toLocaleString('sk-SK')+' € bol pripísaný do banky.':'Lúpež sa nepodarila. Celá skupina skončila vo väzení.'});
  }
  await writeAudit(req.username,'group_robbery_joined',null,{roomId:room.id,participants});
  res.json({room,result:'Pridal si sa do medzinárodnej skupiny ('+participants.length+'/3). Lúpež sa spustí automaticky po pripojení tretieho hráča.'});
 }catch(error){console.error('Skupinová lúpež:',error.message);res.status(400).json({error:error.message||'Do skupinovej lúpeže sa nepodarilo pridať.'});}
});

app.get('/api/shooting', auth, async (req, res) => {
  try {
    const row=await loadPlayer(req.username); if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});
    const settings=await getGameSettings();
    if(!countryFeatureEnabled(settings,row.country||'Slovensko','shooting'))return res.status(403).json({error:'Strelnica je v tejto krajine vypnutá.'});
    res.json({skill:Number(row.shooting_skill||0),xp:Number(row.shooting_xp||0),xpToNext:Number(settings.shooting.xp_per_level||100),ammo:Number(row.ammo||0),sessionUntil:Number(row.shooting_session_until||0),nextAt:Number(row.next_shooting_at||0),serverNow:Date.now()});
  } catch(error){res.status(500).json({error:'Strelnicu sa nepodarilo načítať.'});}
});
app.post('/api/shooting/start', auth, async (req,res)=>{
  try{
    const row=await loadPlayer(req.username);if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});
    const now=Date.now();
    const settings=await getGameSettings();
    if(!countryFeatureEnabled(settings,row.country||'Slovensko','shooting'))return res.status(403).json({error:'Strelnica je v tejto krajine vypnutá.'});
    if(Number(row.jail_until||0)>now)return res.status(400).json({error:'Vo väzení nemôžeš strieľať.'});
    if(Number(row.shooting_session_until||0)>now)return res.status(409).json({error:'Streľba už prebieha.'});
    if(Number(row.next_shooting_at||0)>now)return res.status(429).json({error:'Na ďalšiu streľbu ešte čakáš.'});
    if(Number(row.ammo||0)<1)return res.status(400).json({error:'Nemáš žiadne náboje.'});
    const duration=Math.max(10,Number(settings.shooting.session_seconds||40))*1000;
    const baseCooldown=Math.max(0,Number(settings.timers.shooting_seconds||390))*1000;
    const cooldown=Number(row.vip_until||0)>now?Math.round(baseCooldown*270/390):baseCooldown;
    const until=now+duration;
    const {data,error}=await supabase.from('players').update({shooting_session_until:until,next_shooting_at:until+cooldown}).eq('username',req.username).select('*').single();
    if(error)throw error;
    await writeAudit(req.username,'shooting_started',req.username,{durationSeconds:duration/1000});
    res.json({player:publicPlayer(data),sessionUntil:until,result:'Priama streľba sa začala. Máš '+Math.ceil(duration/1000)+' sekúnd.'});
  }catch(error){res.status(400).json({error:error.message||'Streľbu sa nepodarilo spustiť.'});}
});
app.post('/api/shooting/fire', auth, async (req,res)=>{
  try{
    const row=await loadPlayer(req.username);if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});
    const now=Date.now();
    if(Number(row.jail_until||0)>now)return res.status(400).json({error:'Vo väzení nemôžeš strieľať.'});
    if(Number(row.shooting_session_until||0)<=now)return res.status(400).json({error:'Streľba nie je aktívna.'});
    if(Number(row.ammo||0)<1)return res.status(400).json({error:'Došli ti náboje.'});
    const settings=await getGameSettings();
    if(!countryFeatureEnabled(settings,row.country||'Slovensko','shooting'))return res.status(403).json({error:'Strelnica je v tejto krajine vypnutá.'});
    const targetType=String(req.body?.targetType||'miss');
    const targetValues={large:1,medium:2,small:3,tiny:4,credit:0};
    if(targetType!=='miss'&&!Object.prototype.hasOwnProperty.call(targetValues,targetType))return res.status(400).json({error:'Neplatný typ terča.'});
    const hit=targetType!=='miss';
    const points=hit?targetValues[targetType]:-1;
    const earned=hit?Math.max(1,points):0, threshold=Math.max(1,Number(settings.shooting.xp_per_level||100));
    let xp=Number(row.shooting_xp||0)+earned, skill=Number(row.shooting_skill||0);
    while(skill<100&&xp>=threshold){xp-=threshold;skill++;}
    if(skill>=100)xp=Math.min(xp,threshold-1);
    const patch={ammo:Number(row.ammo||0)-1,shooting_xp:xp,shooting_skill:skill};
    if(targetType==='credit')patch.credits=Number(row.credits||0)+1;
    const {data,error}=await supabase.from('players').update(patch).eq('username',req.username).select('*').single();
    if(error)throw error;
    res.json({player:publicPlayer(data),hit,points,credit:targetType==='credit'?1:0,skill,xp,ammo:patch.ammo,remaining:Math.max(0,Math.ceil((Number(row.shooting_session_until)-now)/1000)),result:!hit?'Netrafil si! −1 bod a −1 náboj.':targetType==='credit'?'Presný zásah! +1 kredit.':'Zásah! +'+points+' bodov.'});
  }catch(error){res.status(400).json({error:error.message||'Výstrel sa nepodaril.'});}
});

app.get('/api/boxing', auth, async (_req, res) => {
  try {
    const { data, error } = await supabase.from('players')
      .select('username, strength, weapon_power').order('strength', { ascending: false }).limit(30);
    if (error) throw error;
    res.json({ fighters: data || [] });
  } catch (error) { res.status(500).json({ error: 'Boxerský klub sa nepodarilo načítať.' }); }
});

app.post('/api/boxing/train', auth, async (req, res) => {
  try {
    const { data, error } = await supabase.rpc('train_player_box', { p_username: req.username });
    if (error) throw error;
    await writeAudit(req.username, 'boxing_training', req.username, { cost: 250, strength: data.strength });
    const row = await loadPlayer(req.username);
    res.json({ player: publicPlayer(row), result: 'Tréning hotový. Sila sa zvýšila o 1 bod.' });
  } catch (error) { res.status(400).json({ error: error.message || 'Tréning sa nepodaril.' }); }
});

app.post('/api/boxing/fight', auth, async (req, res) => {
  try {
    const target = String(req.body.username || '').trim();
    if (!target || target.toLowerCase() === req.username.toLowerCase()) return res.status(400).json({ error: 'Vyber iného hráča.' });
    const [attacker, defender] = await Promise.all([loadPlayer(req.username), loadPlayer(target)]);
    if (!attacker || !defender) return res.status(404).json({ error: 'Hráč sa nenašiel.' });
    const now = Date.now();
    if (Number(attacker.jail_until || 0) > now) return res.status(400).json({ error: 'Z väzenia nemôžeš vstúpiť do ringu.' });
    const boxingSettings = await getGameSettings();
    if (Number(attacker.next_boxing_at || 0) > now) {
      const remaining = Math.ceil((Number(attacker.next_boxing_at) - now) / 1000);
      return res.status(429).json({ error: 'Do ďalšieho boxerského súboja zostáva ' + remaining + ' sekúnd.' });
    }
    const boxingBase = Number(boxingSettings.timers.boxing_seconds || 300) * 1000;
    const boxingCooldown = Number(attacker.vip_until || 0) > now ? Math.round(boxingBase * 4 / 5) : boxingBase;
    const aPower = Number(attacker.strength || 1) + Number(attacker.weapon_power || 1) * 3;
    const dPower = Number(defender.strength || 1) + Number(defender.weapon_power || 1) * 3;
    const aScore = aPower * (0.8 + Math.random() * 0.4);
    const dScore = dPower * (0.8 + Math.random() * 0.4);
    const winner = aScore >= dScore ? attacker.username : defender.username;
    const { error: logError } = await supabase.from('player_fights').insert({
      attacker_username: attacker.username, defender_username: defender.username,
      winner_username: winner, attacker_strength: aPower, defender_strength: dPower
    });
    if (logError) throw logError;
    const { error: cooldownError } = await supabase.from('players')
      .update({ next_boxing_at: now + boxingCooldown }).eq('username', attacker.username);
    if (cooldownError) throw cooldownError;
    const loser = winner === attacker.username ? defender : attacker;
    const { error: rewardError } = await supabase.from('players').update({
      respect: Number((winner === attacker.username ? attacker : defender).respect || 0) + 10
    }).eq('username', winner);
    if (rewardError) throw rewardError;
    await writeAudit(req.username, 'boxing_fight', target, { winner });
    res.json({ winner, result: winner === req.username ? 'Vyhral si súboj! Získavaš 10 rešpektu.' : 'Súper ťa porazil. Nabudúce potrénuj.' });
  } catch (error) { res.status(500).json({ error: error.message || 'Súboj sa nepodarilo dokončiť.' }); }
});

const mysteryPackageCooldownMs = settings => Math.max(1,Math.min(168,Number(settings.mystery_package.cooldown_hours||6)))*60*60*1000;

app.get('/api/mystery-package', auth, async (req,res)=>{
  try{
    const [row,settings]=await Promise.all([loadPlayer(req.username),getGameSettings()]);
    if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});
    const country=row.country||'Slovensko';
    if(settings.mystery_package.enabled===false||!countryFeatureEnabled(settings,country,'mystery_packages'))return res.status(403).json({error:'Záhadné balíčky nie sú v tejto krajine dostupné.'});
    const packageState=row.mystery_package_state&&typeof row.mystery_package_state==='object'?row.mystery_package_state:{};
    const readyAt=Number(packageState.last_open_at||0)+mysteryPackageCooldownMs(settings);
    res.json({readyAt,remaining:Math.max(0,Math.ceil((readyAt-Date.now())/1000)),cooldownSeconds:mysteryPackageCooldownMs(settings)/1000,rewards:settings.mystery_package,country});
  }catch(error){console.error('Záhadný balíček:',error.message);res.status(500).json({error:'Záhadný balíček sa nepodarilo načítať.'});}
});

app.post('/api/mystery-package/open', auth, async (req,res)=>{
  try{
    const [row,settings]=await Promise.all([loadPlayer(req.username),getGameSettings()]);
    if(!row)return res.status(404).json({error:'Hráč sa nenašiel.'});
    const now=Date.now(),country=row.country||'Slovensko';
    if(settings.mystery_package.enabled===false||!countryFeatureEnabled(settings,country,'mystery_packages'))return res.status(403).json({error:'Záhadné balíčky nie sú v tejto krajine dostupné.'});
    if(Number(row.jail_until||0)>now)return res.status(400).json({error:'Vo väzení nemôžeš otvárať záhadné balíčky.'});
    const rawPackageState=row.mystery_package_state&&typeof row.mystery_package_state==='object'?row.mystery_package_state:{};
    const readyAt=Number(rawPackageState.last_open_at||0)+mysteryPackageCooldownMs(settings);
    if(readyAt>now)return res.status(429).json({error:'Ďalší záhadný balíček môžeš otvoriť o '+Math.ceil((readyAt-now)/60000)+' minút.'});
    const kinds=['cash','credits','ammo'].sort(()=>Math.random()-.5).slice(0,1+Math.floor(Math.random()*3));
    const rewards={cash:0,credits:0,ammo:0};
    if(kinds.includes('cash'))rewards.cash=Number(settings.mystery_package.cash_min)+Math.floor(Math.random()*(Number(settings.mystery_package.cash_max)-Number(settings.mystery_package.cash_min)+1));
    if(kinds.includes('credits'))rewards.credits=Number(settings.mystery_package.credits_min)+Math.floor(Math.random()*(Number(settings.mystery_package.credits_max)-Number(settings.mystery_package.credits_min)+1));
    if(kinds.includes('ammo'))rewards.ammo=Number(settings.mystery_package.ammo_min)+Math.floor(Math.random()*(Number(settings.mystery_package.ammo_max)-Number(settings.mystery_package.ammo_min)+1));
    const patch={cash:Number(row.cash||0)+rewards.cash,credits:Number(row.credits||0)+rewards.credits,ammo:Number(row.ammo||0)+rewards.ammo,mystery_package_state:{last_open_at:now},last_active:new Date()};
    const {data,error}=await supabase.from('players').update(patch).eq('username',req.username).eq('mystery_package_state',JSON.stringify(rawPackageState)).select('*').maybeSingle();
    if(error)throw error;
    if(!data)return res.status(409).json({error:'Balíček sa práve otvára v inom okne. Odmenu si nemôžeš vyzdvihnúť dvakrát.'});
    await writeAudit(req.username,'mystery_package_open',req.username,{country,rewards});
    const labels=[];
    if(rewards.cash)labels.push(rewards.cash.toLocaleString('sk-SK')+' €');
    if(rewards.credits)labels.push(rewards.credits+' kreditov');
    if(rewards.ammo)labels.push(rewards.ammo+' nábojov');
    res.json({player:publicPlayer(data),rewards,result:'V záhadnom balíčku si našiel: '+labels.join(' + ')+'.',readyAt:now+mysteryPackageCooldownMs(settings)});
  }catch(error){console.error('Otvorenie záhadného balíčka:',error.message);res.status(400).json({error:error.message||'Balíček sa nepodarilo otvoriť.'});}
});

app.get('/api/world', auth, async (req, res) => {
  try {
    const row = await loadPlayer(req.username);
    const settings = await getGameSettings();
    const countries = (settings.countries || DEFAULT_COUNTRIES).filter(c => c.enabled !== false);
    res.json({ country: row?.country || 'Slovensko', countries });
  } catch (error) { res.status(500).json({ error: 'Svet sa nepodarilo načítať.' }); }
});

app.post('/api/world/travel', auth, async (req, res) => {
  try {
    const settings = await getGameSettings();
    const country = (settings.countries || DEFAULT_COUNTRIES).find(item => item.name === String(req.body.country || '') && item.enabled !== false);
    if (!country) return res.status(400).json({ error: 'Vybraná krajina neexistuje.' });
    const row = await loadPlayer(req.username);
    if (!row) return res.status(404).json({ error: 'Hráč sa nenašiel.' });
    if (Number(row.cash || 0) < country.fee) return res.status(400).json({ error: 'Nemáš dosť hotovosti na cestu.' });
    const { data, error } = await supabase.from('players').update({
      country: country.name, cash: Number(row.cash || 0) - country.fee
    }).eq('username', req.username).select('*').single();
    if (error) throw error;
    await writeAudit(req.username, 'country_travel', req.username, { country: country.name, fee: country.fee });
    res.json({ player: publicPlayer(data), result: 'Pricestoval si do krajiny ' + country.name + '.' });
  } catch (error) { res.status(500).json({ error: error.message || 'Cestu sa nepodarilo dokončiť.' }); }
});

const CREDIT_ITEMS = [
  { key: 'health', name: 'Plné zdravie (100 %)', description: 'Okamžite obnoví zdravie na 100 %.', price: 20, health: 100 },
  { key: 'rename', name: 'Zmena herného mena', description: 'Zmeň si prezývku v celej hre.', price: 500, rename: true },
  { key: 'vip2', name: 'VIP účet na 2 dni', description: 'VIP výhody na ďalšie dva dni.', price: 50, vipDays: 2 },
  { key: 'vip15', name: 'VIP účet na 15 dní', description: 'VIP výhody na ďalších 15 dní.', price: 300, vipDays: 15 },
  { key: 'vip30', name: 'VIP účet na 30 dní', description: 'VIP výhody na ďalších 30 dní.', price: 500, vipDays: 30 },
  { key: 'bank1m', name: '1 000 000 € na bankový účet', description: 'Pripíše peniaze priamo do banky.', price: 60, bank: 1000000 },
  { key: 'bank5m', name: '5 000 000 € na bankový účet', description: 'Pripíše peniaze priamo do banky.', price: 275, bank: 5000000 },
  { key: 'bank15m', name: '15 000 000 € na bankový účet', description: 'Pripíše peniaze priamo do banky.', price: 700, bank: 15000000 },
  { key: 'bankActions5', name: '5 bankových akcií navyše', description: 'Pridá päť bankových operácií.', price: 10, bankActions: 5 },
  { key: 'bankActions30', name: '30 bankových akcií navyše', description: 'Pridá tridsať bankových operácií.', price: 30, bankActions: 30 },
  { key: 'stone', name: '1 Zázračný kameň', description: 'Vzácny predmet do špeciálnych udalostí.', price: 100, stones: 1 },
  { key: 'protection1', name: '1 hodina ochrany', description: 'Počas ochrany na teba nikto nemôže zaútočiť.', price: 30, protectionHours: 1 },
  { key: 'protection12', name: '12 hodín ochrany', description: 'Počas ochrany na teba nikto nemôže zaútočiť.', price: 180, protectionHours: 12 },
  { key: 'protection24', name: '24 hodín ochrany', description: 'Počas ochrany na teba nikto nemôže zaútočiť.', price: 300, protectionHours: 24 },
  { key: 'protection48', name: '48 hodín ochrany', description: 'Počas ochrany na teba nikto nemôže zaútočiť.', price: 480, protectionHours: 48 },
  { key: 'ammo500', name: '500 nábojov', description: 'Pridá 500 nábojov do zásoby.', price: 200, ammo: 500 },
  { key: 'ammo5000', name: '5 000 nábojov', description: 'Pridá 5 000 nábojov do zásoby.', price: 1500, ammo: 5000 },
  { key: 'groupRobbery5', name: 'Skupinové lúpeže navyše', description: 'Pridá ďalšie pokusy do dnešnej polnoci. Základný limit sa obnovuje každý deň.', price: 35, groupRobberyExtra: 5 },
  { key: 'doubleAttack', name: 'Dvojitý útok', description: 'Najbližší útok spôsobí dvojnásobný zásah. Jednorazové použitie.', price: 760, doubleAttack: 1 }
];

app.get('/api/exchange', auth, async (req, res) => {
  try { const [settings, player] = await Promise.all([getGameSettings(), loadPlayer(req.username)]); res.json({ items: CREDIT_ITEMS.map(item => ({ ...item, ...(item.key==='groupRobbery5'?{groupRobberyExtra:Number(settings.group_robbery.extra_attempts??5),description:'Pridá '+Number(settings.group_robbery.extra_attempts??5)+' ďalších pokusov do dnešnej polnoci.'}:{}), price: exchangeItemPrice(item, player, settings) })) }); }
  catch (error) { res.status(500).json({ error: 'Zmenáreň sa nepodarilo načítať.' }); }
});

app.post('/api/exchange/buy', auth, async (req, res) => {
  try {
    const settings = await getGameSettings();
    const baseItem = CREDIT_ITEMS.find(entry => entry.key === String(req.body.item || ''));
    if (!baseItem) return res.status(400).json({ error: 'Táto ponuka neexistuje.' });
    const row = await loadPlayer(req.username);
    const item = { ...baseItem, ...(baseItem.key==='groupRobbery5'?{groupRobberyExtra:Number(settings.group_robbery.extra_attempts??5)}:{}), price: exchangeItemPrice(baseItem, row, settings) };
    if (!row) return res.status(404).json({ error: 'Hráč sa nenašiel.' });
    if (Number(row.credits || 0) < item.price) return res.status(400).json({ error: 'Nemáš dostatok kreditov.' });
    if (item.rename) {
      const newUsername = String(req.body.newUsername || '').trim();
      if (!/^[\p{L}\p{N}_-]{3,20}$/u.test(newUsername)) return res.status(400).json({ error: 'Meno musí mať 3–20 znakov (písmená, čísla, _ alebo -).' });
      const { error: renameError } = await supabase.rpc('rename_player_account', {
        p_old_username: req.username, p_new_username: newUsername, p_cost: item.price
      });
      if (renameError) return res.status(400).json({ error: renameError.message });
      setSessionCookie(res, jwt.sign({ username: newUsername }, JWT_SECRET, { expiresIn: '90d' }), req);
      const renamed = await loadPlayer(newUsername);
      await writeAudit(newUsername, 'player_name_changed', newUsername, { oldUsername: req.username, newUsername });
      return res.json({ player: publicPlayer(renamed), result: 'Herné meno bolo zmenené na ' + newUsername + '.' });
    }
    if(item.groupRobberyExtra){
      const today=groupRobberyDay(),currentExtra=String(row.group_robbery_extra_day||'')===today?Number(row.group_robbery_extra_count||0):0;
      const {data,error}=await supabase.from('players').update({credits:Number(row.credits)-item.price,group_robbery_extra_count:currentExtra+item.groupRobberyExtra,group_robbery_extra_day:today}).eq('username',req.username).eq('credits',Number(row.credits)).eq('group_robbery_extra_count',Number(row.group_robbery_extra_count||0)).select('*').maybeSingle();
      if(error)throw error;
      if(!data)return res.status(409).json({error:'Účet sa práve zmenil. Obnov stránku a skús nákup znova.'});
      await writeAudit(req.username,'credit_exchange_purchase',req.username,{item:item.key,price:item.price,extraAttempts:item.groupRobberyExtra,day:today});
      const baseLimit=Math.max(0,Number(settings.group_robbery.daily_limit??5));
      return res.json({player:publicPlayer(data),result:'Zakúpených '+item.groupRobberyExtra+' skupinových lúpeží navyše. Dnešný limit je teraz '+(baseLimit+currentExtra+item.groupRobberyExtra)+'.'});
    }
    const patch = { credits: Number(row.credits) - item.price };
    if (item.health) patch.health = item.health;
    if (item.bank) patch.bank = Number(row.bank || 0) + item.bank;
    if (item.bankActions) {
      patch.bank_actions_bonus = Number(row.bank_actions_bonus || 0) + item.bankActions;
      const today = new Date().toISOString().slice(0, 10);
      const baseActions = Number(row.vip_until || 0) > Date.now() ? Number(settings.vip.bank_actions || 25) : 20;
      const currentActions = String(row.bank_actions_day || today) === today ? Number(row.bank_actions ?? baseActions) : baseActions + Number(row.bank_actions_bonus || 0);
      patch.bank_actions = currentActions + item.bankActions;
      patch.bank_actions_day = today;
    }
    if (item.stones) patch.miracle_stones = Number(row.miracle_stones || 0) + item.stones;
    if (item.ammo) patch.ammo = Number(row.ammo || 0) + item.ammo;
    if (item.doubleAttack) patch.double_attack_charges = Number(row.double_attack_charges || 0) + item.doubleAttack;
    if (item.protectionHours) patch.protection_until = Math.max(Date.now(), Number(row.protection_until || 0)) + item.protectionHours * 3600000;
    if (item.vipDays) {
      const wasVip = Number(row.vip_until || 0) > Date.now();
      patch.vip_until = Math.max(Date.now(), Number(row.vip_until || 0)) + item.vipDays * 86400000;
      const today = new Date().toISOString().slice(0, 10);
      if (!wasVip && String(row.bank_actions_day || today) === today) {
        patch.bank_actions = Number(row.bank_actions || 20) + Math.max(0, Number(settings.vip.bank_actions || 25) - 20);
      }
    }
    const { data, error } = await supabase.from('players').update(patch).eq('username', req.username).select('*').single();
    if (error) throw error;
    await writeAudit(req.username, 'credit_exchange_purchase', req.username, { item: item.key, price: item.price });
    res.json({ player: publicPlayer(data), result: 'Zakúpené: ' + item.name });
  } catch (error) { res.status(500).json({ error: error.message || 'Nákup sa nepodaril.' }); }
});

app.post('/api/bank', auth, async (req, res) => {
  try {
    const amount = safeAmount(req.body.amount);
    const direction = req.body.direction;
    if (!amount || !['deposit', 'withdraw'].includes(direction)) return res.status(400).json({ error: 'Zadaj platnú sumu a operáciu.' });
    const row = await loadPlayer(req.username);
    if (!row) return res.status(404).json({ error: 'Hráč sa nenašiel.' });
    const today = new Date().toISOString().slice(0, 10);
    const vip = Number(row.vip_until || 0) > Date.now();
    const settings = await getGameSettings();
    const baseActions = vip ? Number(settings.vip.bank_actions || 25) : 20;
    const availableBankActions = String(row.bank_actions_day || today) === today
      ? Number(row.bank_actions ?? baseActions)
      : baseActions + Number(row.bank_actions_bonus || 0);
    if (availableBankActions <= 0) return res.status(400).json({ error: 'Vyčerpal si dnešné bankové operácie. Dokúpiť ich môžeš v zmenárni.' });
    if (direction === 'deposit' && Number(row.cash) < amount) return res.status(400).json({ error: 'Nemáš toľko hotovosti.' });
    if (direction === 'withdraw' && Number(row.bank) < amount) return res.status(400).json({ error: 'Na účte nemáš toľko peňazí.' });

    const patch = direction === 'deposit'
      ? { cash: Number(row.cash) - amount, bank: Number(row.bank) + amount, bank_actions: availableBankActions - 1, bank_actions_day: today }
      : { cash: Number(row.cash) + amount, bank: Number(row.bank) - amount, bank_actions: availableBankActions - 1, bank_actions_day: today };
    const { data: updated, error } = await supabase.from('players').update(patch).eq('username', req.username).select('*').single();
    if (error) throw error;
    await writeAudit(req.username, 'bank_transfer', req.username, { direction, amount });
    res.json({ player: publicPlayer(updated) });
  } catch (error) {
    console.error('Banka:', error.message);
    res.status(500).json({ error: 'Bankovú operáciu sa nepodarilo vykonať.' });
  }
});

app.post('/api/action/surrender', auth, async (req, res) => {
  try {
    const row = await loadPlayer(req.username);
    if (!row) return res.status(404).json({ error:'Hráč sa nenašiel.' });
    const now = Date.now();
    if (Number(row.jail_until || 0) > now) return res.status(400).json({ error:'Už si vo väzení.' });
    const settings = await getGameSettings();
    const seconds = Math.max(60, Math.min(86400, Number(settings.timers.surrender_jail_seconds || 600)));
    const { data: updated, error } = await supabase.from('players').update({ jail_until:now+seconds*1000 }).eq('username',req.username).select('*').single();
    if (error) throw error;
    await writeAudit(req.username,'voluntary_jail',req.username,{seconds});
    res.json({player:publicPlayer(updated),result:'Dobrovoľne si nastúpil do väzenia na '+Math.floor(seconds/60)+' minút.'});
  } catch(error) {
    console.error('Dobrovoľné väzenie:',error.message);
    res.status(500).json({error:'Nástup do väzenia sa nepodaril.'});
  }
});

app.post('/api/action/jail', auth, async (req, res) => {
  try {
    const row = await loadPlayer(req.username);
    if (!row) return res.status(404).json({ error: 'Hráč sa nenašiel.' });
    const left = Math.max(0, Math.ceil((Number(row.jail_until || 0) - Date.now()) / 1000));
    res.json({ player: publicPlayer(row), result: left > 0 ? 'Vo väzení zostávaš ešte ' + left + ' sekúnd.' : 'Si na slobode. Dávaj si pozor na políciu.' });
  } catch (error) {
    console.error('Väzenie:', error.message);
    res.status(500).json({ error: 'Stav väzenia sa nepodarilo načítať.' });
  }
});


const CAR_CATALOG = [
  { key: 'compact', name: 'Mestský kompakt', type: 'Základné vozidlo', price: 2500, power: 80, description: 'Nenápadné auto do mestských ulíc.' },
  { key: 'sedan', name: 'Luxusný sedan', type: 'Komfort', price: 7500, power: 120, description: 'Elegantný sedan pre rešpektovaných hráčov.' },
  { key: 'suv', name: 'Terénne SUV', type: 'Odolné vozidlo', price: 15000, power: 160, description: 'Robustné vozidlo na každú cestu.' },
  { key: 'sports', name: 'Športové kupé', type: 'Športové vozidlo', price: 40000, power: 240, description: 'Rýchle auto, ktoré pritiahne pozornosť.' },
  { key: 'luxury', name: 'Mafiánska limuzína', type: 'Prémiové vozidlo', price: 90000, power: 300, description: 'Vrchol luxusu a postavenia v meste.' }
];

app.get('/api/cars', auth, async (req, res) => {
  try {
    const { data, error } = await supabase.from('player_cars')
      .select('car_key, purchased_at, is_active')
      .eq('username', req.username);
    if (error) throw error;
    const owned = data || [];
    res.json({
      cars: CAR_CATALOG.map(car => ({
        ...car,
        owned: owned.some(item => item.car_key === car.key),
        active: owned.some(item => item.car_key === car.key && item.is_active),
        purchased_at: owned.find(item => item.car_key === car.key)?.purchased_at || null
      }))
    });
  } catch (error) {
    console.error('Garáž:', error.message);
    res.status(500).json({ error: 'Garáž sa nepodarilo načítať.' });
  }
});

app.post('/api/cars/buy', auth, async (req, res) => {
  try {
    const carKey = String(req.body.car_key || '');
    if (!CAR_CATALOG.some(car => car.key === carKey)) {
      return res.status(400).json({ error: 'Vybrané vozidlo neexistuje.' });
    }
    const { data, error } = await supabase.rpc('purchase_player_car', {
      p_username: req.username,
      p_car_key: carKey
    });
    if (error) {
      const message = error.message || '';
      if (message.includes('NOT_ENOUGH_CASH')) return res.status(400).json({ error: 'Nemáš dostatok hotovosti.' });
      if (message.includes('CAR_ALREADY_OWNED')) return res.status(409).json({ error: 'Toto vozidlo už vlastníš.' });
      if (message.includes('INVALID_CAR')) return res.status(400).json({ error: 'Vybrané vozidlo neexistuje.' });
      throw error;
    }
    const [row, carsResult] = await Promise.all([
      loadPlayer(req.username),
      supabase.from('player_cars').select('car_key, purchased_at, is_active').eq('username', req.username)
    ]);
    if (carsResult.error) throw carsResult.error;
    res.json({ player: publicPlayer(row), cars: CAR_CATALOG.map(car => ({
      ...car,
      owned: (carsResult.data || []).some(item => item.car_key === car.key),
      active: (carsResult.data || []).some(item => item.car_key === car.key && item.is_active)
    })), result: 'Kúpil si vozidlo: ' + CAR_CATALOG.find(car => car.key === carKey).name + '.' });
  } catch (error) {
    console.error('Kúpa auta:', error.message);
    res.status(500).json({ error: 'Vozidlo sa nepodarilo kúpiť.' });
  }
});

app.post('/api/cars/select', auth, async (req, res) => {
  try {
    const carKey = String(req.body.car_key || '');
    if (!CAR_CATALOG.some(car => car.key === carKey)) {
      return res.status(400).json({ error: 'Vybrané vozidlo neexistuje.' });
    }
    const { error } = await supabase.rpc('set_active_player_car', {
      p_username: req.username,
      p_car_key: carKey
    });
    if (error) {
      if ((error.message || '').includes('CAR_NOT_OWNED')) {
        return res.status(400).json({ error: 'Toto vozidlo nevlastníš.' });
      }
      throw error;
    }
    const { data, error: carsError } = await supabase.from('player_cars')
      .select('car_key, purchased_at, is_active').eq('username', req.username);
    if (carsError) throw carsError;
    res.json({ cars: CAR_CATALOG.map(car => ({
      ...car,
      owned: (data || []).some(item => item.car_key === car.key),
      active: (data || []).some(item => item.car_key === car.key && item.is_active)
    })), result: 'Aktívne vozidlo: ' + CAR_CATALOG.find(car => car.key === carKey).name + '.' });
  } catch (error) {
    console.error('Výber auta:', error.message);
    res.status(500).json({ error: 'Vozidlo sa nepodarilo vybrať.' });
  }
});

app.get('/api/profile', auth, async (req, res) => {
  try {
    const row = await loadPlayer(req.username);
    if (!row) return res.status(404).json({ error: 'Hráč sa nenašiel.' });
    const { count: carCount, error: carError } = await supabase.from('player_cars')
      .select('id', { count: 'exact', head: true }).eq('username', req.username);
    if (carError) throw carError;
    res.json({ profile: {
      ...publicPlayer(row),
      cars: carCount || 0,
      joined: row.created_at || null,
      weapon_power: Number(row.weapon_power || 1)
    }});
  } catch (error) {
    console.error('Profil:', error.message);
    res.status(500).json({ error: 'Profil sa nepodarilo načítať.' });
  }
});

app.get('/api/player/:username', auth, async (req, res) => {
  try {
    const username = String(req.params.username || '').trim();
    const row = await loadPlayer(username);
    if (!row) return res.status(404).json({ error: 'Hráč sa nenašiel.' });
    const xp = Number(row.xp || 0);
    const rankIndex = RANKS.reduce((n, item, i) => xp >= item.xp ? i : n, 0);
    const settings=await getGameSettings();
    const publicGoals=row.show_personal_goals===false||settings.personal_goals?.enabled===false||settings.criminality_features?.personal_goals===false?[]:(settings.personal_goals?.goals||[]).filter(g=>g.enabled!==false).map(g=>personalGoalView(g,row,row.personal_goal_badges||{})).filter(g=>g.tiers.some(t=>t.completed));
    res.json({ profile: {
      username: row.username, role: row.role || 'player', staff_title: row.staff_title || '', staff_color: row.staff_color || '#b88a43', rank: rankForXp(xp), rankIndex,
      level: Math.max(1, Number(row.level || 1), Math.floor(xp / 1000) + 1), xp,
      health: Number(row.health ?? 100), cash: Number(row.cash || 0), bank: Number(row.bank || 0),
      respect: Number(row.respect || 0), credits: Number(row.credits || 0),
      country: row.country || 'Slovensko', strength: Number(row.strength || 1),
      weapon_power: Number(row.weapon_power || 1), ammo: Number(row.ammo || 0),
      vip: Number(row.vip_until || 0) > Date.now(), protection_until: Number(row.protection_until || 0), personal_goals:publicGoals
    }});
  } catch (error) {
    console.error('Profil hráča:', error.message);
    res.status(500).json({ error: 'Profil hráča sa nepodarilo načítať.' });
  }
});

app.post('/api/player/action', auth, async (req, res) => {
  try {
    const username = String(req.body.username || '').trim();
    const action = String(req.body.action || '');
    const amount = Math.floor(Number(req.body.amount || 0));
    if (!username || username.toLowerCase() === req.username.toLowerCase()) return res.status(400).json({ error: 'Vyber iného hráča.' });
    const [actor, target] = await Promise.all([loadPlayer(req.username), loadPlayer(username)]);
    if (!actor || !target) return res.status(404).json({ error: 'Hráč sa nenašiel.' });
    if (target.role === 'owner') return res.status(403).json({ error: 'Účet majiteľa je chránený pred hráčskymi akciami.' });
    const actorRank = RANKS.reduce((n, item, i) => Number(actor.xp || 0) >= item.xp ? i : n, 0);
    const targetRank = RANKS.reduce((n, item, i) => Number(target.xp || 0) >= item.xp ? i : n, 0);
    const respectLimit = 100 + actorRank * 50;
    if (action === 'attack') {
      const now = Date.now();
      if (target.role === 'owner') return res.status(403).json({ error: 'Majiteľ hry je chránený pred útokmi.' });
      if (Number(actor.protection_until || 0) > now || Number(target.protection_until || 0) > now) return res.status(400).json({ error: 'Aktívna ochrana bráni útoku.' });
      if (Number(actor.jail_until || 0) > now || Number(target.jail_until || 0) > now) return res.status(400).json({ error: 'Hráč vo väzení nemôže bojovať ani byť napadnutý.' });
      if ((actor.country || '') !== (target.country || '')) return res.status(400).json({ error: 'Musíte byť v rovnakej krajine.' });
      if (actorRank - targetRank > 3) return res.status(403).json({ error: 'Môžeš útočiť najviac na hráča o tri hodnosti nižšie.' });
      if (Number(actor.health ?? 100) < 20) return res.status(400).json({ error: 'Máš príliš málo zdravia.' });
      const settings = await getGameSettings();
      const targetLimit = Math.max(1, Number(settings.combat.max_attacks_per_target_day ?? 5));
      const since = new Date(now - 24 * 60 * 60 * 1000).toISOString();
      const { count: recentAttacks, error: attackCountError } = await supabase.from('game_audit_logs')
        .select('id', { count: 'exact', head: true })
        .eq('actor_username', actor.username).eq('target_username', target.username)
        .eq('action', 'player_attack').gte('created_at', since);
      if (attackCountError) throw attackCountError;
      if (Number(recentAttacks || 0) >= targetLimit) return res.status(429).json({ error: 'Na tohto hráča môžeš zaútočiť najviac ' + targetLimit + '× za 24 hodín.' });
      const attackAmmoCost = Number(settings.combat.attack_ammo_cost || 10);
      if (Number(actor.ammo || 0) < attackAmmoCost) return res.status(400).json({ error: 'Na útok potrebuješ ' + attackAmmoCost + ' nábojov.' });
      const attackCooldown = Number(settings.timers.attack_seconds || 0) * 1000;
      if (Number(actor.next_attack_at || 0) > now) return res.status(429).json({ error: 'Ďalší útok môžeš vykonať po uplynutí časovača.' });
      const attackPower = Number(actor.strength || 1) + Number(actor.weapon_power || 1) * 3;
      const defensePower = Number(target.strength || 1) + Number(target.weapon_power || 1) * 3;
      const chance = Math.max(Number(settings.combat.attack_min_chance), Math.min(Number(settings.combat.attack_max_chance), 100 * attackPower / (attackPower + defensePower)));
      const success = Math.random() * 100 < chance;
      const doubleAttack = Number(actor.double_attack_charges || 0) > 0;
      const damage = doubleAttack ? Number(settings.combat.double_attack_damage || 40) : Number(settings.combat.attack_damage || 20);
      const actorPatch = { ammo: Number(actor.ammo || 0) - attackAmmoCost, last_attack_at: now, next_attack_at: now + attackCooldown };
      if (doubleAttack) actorPatch.double_attack_charges = Number(actor.double_attack_charges || 0) - 1;
      if (success) {
        actorPatch.xp = Number(actor.xp || 0) + Number(settings.combat.attack_xp || 20);
        actorPatch.level = Math.max(Number(actor.level || 1), Math.floor(actorPatch.xp / 1000) + 1);
        actorPatch.respect = Number(actor.respect || 0) + Number(settings.combat.attack_respect || 5);
        await supabase.from('players').update({
          health: Math.max(0, Number(target.health ?? 100) - damage),
          wanted: Math.min(100, Number(target.wanted || 0) + 5)
        }).eq('username', target.username);
      } else {
        actorPatch.health = Math.max(1, Number(actor.health ?? 100) - Number(settings.combat.failed_health_loss || 5));
      }
      const { error } = await supabase.from('players').update(actorPatch).eq('username', actor.username);
      if (error) throw error;
      await writeAudit(actor.username, 'player_attack', target.username, { success, chance: Math.round(chance), ammo: attackAmmoCost, doubleAttack });
      const updatedActor = await loadPlayer(actor.username);
      return res.json({ player: publicPlayer(updatedActor), success, chance: Math.round(chance),
        result: success ? 'Útok sa podaril! ' + (doubleAttack ? 'Dvojitý zásah: súper stratil ' + damage + ' % zdravia. ' : 'Súper stratil ' + damage + ' % zdravia. ') + 'Získal si odmenu za útok.' : 'Útok sa nepodaril. Stratil si zdravie a náboje.' });
    }
    if (action === 'steal_car') return res.status(400).json({ error: 'Krádeže áut sa vykonávajú cez systémovú ponuku.' });
    if (action === 'steal_cash') {
      const now = Date.now();
      if (Number(actor.jail_until || 0) > now || Number(target.jail_until || 0) > now) return res.status(400).json({ error:'Hráč vo väzení nemôže kradnúť ani byť okradnutý.' });
      if (Number(actor.protection_until || 0) > now || Number(target.protection_until || 0) > now) return res.status(400).json({ error:'Aktívna ochrana bráni krádeži.' });
      if ((actor.country || '') !== (target.country || '')) return res.status(400).json({ error:'Musíte byť v rovnakej krajine.' });
      if (Number(actor.next_crime_at || 0) > now) return res.status(429).json({ error:'Na ďalší zločin ešte čakáš.' });
      const settings = await getGameSettings();
      const chance = Math.max(5, Math.min(75, 35 + (actorRank-targetRank)*4 + Number(actor.weapon_power || 1)*2));
      const success = Math.random()*100 < chance;
      const stolen = success ? Math.min(Number(target.cash || 0), Math.max(1, Math.floor(Number(target.cash || 0) * (0.05 + Math.random()*0.10)), 100)) : 0;
      const caught = !success && Math.random() < 0.65;
      const cooldown = Number(settings.timers.crime_seconds || 90)*1000;
      const actorPatch = { next_crime_at:now+cooldown, last_crime_at:now, wanted:Math.min(100,Number(actor.wanted||0)+(success?5:10)), jail_until:caught?now+300000:Number(actor.jail_until||0) };
      if (success && stolen > 0) {
        const { error: targetError } = await supabase.from('players').update({ cash:Math.max(0,Number(target.cash||0)-stolen) }).eq('username',target.username);
        if (targetError) throw targetError;
        actorPatch.cash = Number(actor.cash||0)+stolen;
        actorPatch.xp = Number(actor.xp||0)+12;
        actorPatch.level = Math.max(Number(actor.level||1),Math.floor(actorPatch.xp/100)+1);
      }
      const { error } = await supabase.from('players').update(actorPatch).eq('username',actor.username);
      if (error) throw error;
      await writeAudit(actor.username,'player_robbery',target.username,{success,chance,stolen,caught});
      const updatedActor = await loadPlayer(actor.username);
      return res.json({player:publicPlayer(updatedActor),success,result:success?'Okradol si hráča '+target.username+' a získal '+stolen.toLocaleString('sk-SK')+' €.':caught?'Krádež sa nepodarila. Polícia ťa chytila na 5 minút.':'Krádež sa nepodarila, ale unikol si polícii.'});
    }
    if (!Number.isSafeInteger(amount) || amount < 1 || amount > 1000000000) return res.status(400).json({ error: 'Zadaj platnú sumu.' });
    if (action === 'cash') {
      if (amount > Number(actor.cash || 0)) return res.status(400).json({ error: 'Nemáš dostatok hotovosti.' });
      await supabase.from('players').update({ cash: Number(actor.cash) - amount }).eq('username', actor.username);
      await supabase.from('players').update({ cash: Number(target.cash || 0) + amount }).eq('username', target.username);
    } else if (action === 'respect') {
      if (amount > respectLimit || amount > Number(actor.respect || 0)) return res.status(400).json({ error: 'Suma rešpektu prekračuje tvoj limit podľa hodnosti alebo zásobu.' });
      await supabase.from('players').update({ respect: Number(actor.respect) - amount }).eq('username', actor.username);
      await supabase.from('players').update({ respect: Number(target.respect || 0) + amount }).eq('username', target.username);
    } else if (action === 'remove_respect') {
      if (amount > respectLimit || amount > Number(target.respect || 0)) return res.status(400).json({ error: 'Môžeš odobrať najviac ' + respectLimit + ' rešpektu podľa svojej hodnosti.' });
      await supabase.from('players').update({ respect: Number(target.respect || 0) - amount }).eq('username', target.username);
    } else {
      return res.status(400).json({ error: 'Neznáma akcia.' });
    }
    await writeAudit(actor.username, 'player_' + action, target.username, { amount });
    const updatedActor = await loadPlayer(actor.username);
    res.json({ player: publicPlayer(updatedActor), result: action === 'cash' ? 'Peniaze boli odoslané.' : action === 'respect' ? 'Rešpekt bol odoslaný.' : 'Rešpekt bol odobratý.' });
  } catch (error) {
    console.error('Akcia hráča:', error.message);
    res.status(500).json({ error: 'Akciu sa nepodarilo vykonať.' });
  }
});

app.get('/api/players/search', auth, async (req, res) => {
  try {
    const query = String(req.query.q || '').trim().slice(0, 20);
    if (query.length < 2) return res.json({ players: [] });
    const { data, error } = await supabase.from('players')
      .select('username, role, level, xp, vip_until')
      .ilike('username', '%' + query + '%')
      .order('xp', { ascending: false }).limit(20);
    if (error) throw error;
    res.json({ players: (data || []).map(p => ({ ...p, is_vip: p.role === 'owner' || Number(p.vip_until || 0) > Date.now() })) });
  } catch (error) {
    console.error('Vyhľadávanie hráčov:', error.message);
    res.status(500).json({ error: 'Hráčov sa nepodarilo vyhľadať.' });
  }
});

const FAMILY_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

app.get('/api/families', async (_req, res) => {
  try {
    const { data: families, error } = await supabase.from('families')
      .select('id,name,tag,description,leader_username,created_at')
      .order('created_at', { ascending: false }).limit(50);
    if (error) throw error;
    const ids = (families || []).map(f => f.id);
    const members = ids.length ? await supabase.from('family_members').select('family_id,username,role').in('family_id', ids) : { data: [], error: null };
    if (members.error) throw members.error;
    const counts = new Map();
    for (const member of members.data || []) counts.set(member.family_id, (counts.get(member.family_id) || 0) + 1);
    res.json({ families: (families || []).map(f => ({ ...f, member_count: counts.get(f.id) || 0 })) });
  } catch (error) {
    console.error('Zoznam rodín:', error.message);
    res.status(500).json({ error: 'Rodiny sa nepodarilo načítať.' });
  }
});

app.get('/api/family', auth, async (req, res) => {
  try {
    const settings = await getGameSettings();
    const familySettings = settings.families || DEFAULT_GAME_SETTINGS.families;
    const [membership, inviteResult] = await Promise.all([
      supabase.from('family_members').select('family_id,role,contribution,joined_at').eq('username', req.username).maybeSingle(),
      supabase.from('family_invites').select('id,family_id,invited_by,created_at').eq('invited_username', req.username).eq('status', 'pending').order('created_at', { ascending: false })
    ]);
    if (membership.error || inviteResult.error) throw membership.error || inviteResult.error;
    const invites = inviteResult.data || [];
    const inviteFamilyIds = [...new Set(invites.map(i => i.family_id))];
    const inviteFamilies = inviteFamilyIds.length ? await supabase.from('families').select('id,name,tag,leader_username').in('id', inviteFamilyIds) : { data: [], error: null };
    if (inviteFamilies.error) throw inviteFamilies.error;
    const familyById = new Map((inviteFamilies.data || []).map(f => [f.id, f]));
    const invitations = invites.map(i => ({ ...i, family: familyById.get(i.family_id) || null }));
    if (!membership.data) return res.json({ family: null, invitations, applications: [], messages: [], settings: { families: familySettings } });

    const familyId = membership.data.family_id;
    const [familyResult, memberResult, messageResult] = await Promise.all([
      supabase.from('families').select('id,name,tag,description,leader_username,treasury,created_at').eq('id', familyId).single(),
      supabase.from('family_members').select('family_id,username,role,contribution,joined_at').eq('family_id', familyId).order('joined_at', { ascending: true }),
      supabase.from('family_chat_messages').select('id,username,message,created_at').eq('family_id', familyId).order('created_at', { ascending: false }).limit(40)
    ]);
    if (familyResult.error || memberResult.error || messageResult.error) throw familyResult.error || memberResult.error || messageResult.error;
    const usernames = (memberResult.data || []).map(m => m.username);
    const players = usernames.length ? await supabase.from('players').select('username,level,xp,respect,role,vip_until').in('username', usernames) : { data: [], error: null };
    if (players.error) throw players.error;
    const playerByName = new Map((players.data || []).map(p => [p.username, p]));
    const isManagement = ['leader', 'officer'].includes(membership.data.role);
    const applications = isManagement ? await supabase.from('family_applications')
      .select('id,username,message,created_at').eq('family_id', familyId).eq('status', 'pending').order('created_at', { ascending: true }) : { data: [], error: null };
    if (applications.error) throw applications.error;
    const result = {
      ...familyResult.data,
      member_count: (memberResult.data || []).length,
      my_role: membership.data.role,
      my_contribution: Number(membership.data.contribution || 0),
      members: (memberResult.data || []).map(m => ({ ...m, player: playerByName.get(m.username) || null })),
      applications: applications.data || [],
      messages: (messageResult.data || []).reverse()
    };
    res.json({ family: result, invitations, applications: result.applications, messages: result.messages, settings: { families: familySettings } });
  } catch (error) {
    console.error('Moja rodina:', error.message);
    res.status(500).json({ error: 'Údaje rodiny sa nepodarilo načítať.' });
  }
});

app.post('/api/families/create', auth, async (req, res) => {
  try {
    const settings = await getGameSettings();
    if (settings.families?.enabled === false) return res.status(403).json({ error: 'Zakladanie rodín je vypnuté.' });
    const name = String(req.body.name || '').trim();
    const tag = String(req.body.tag || '').trim().toUpperCase();
    const description = String(req.body.description || '').trim().slice(0, 240);
    if (name.length < 3 || name.length > 32) return res.status(400).json({ error: 'Názov rodiny musí mať 3 až 32 znakov.' });
    if (!/^[A-Z0-9]{2,5}$/.test(tag)) return res.status(400).json({ error: 'Skratka musí mať 2 až 5 písmen alebo číslic.' });
    const { data, error } = await supabase.rpc('create_family', {
      p_username: req.username, p_name: name, p_tag: tag, p_description: description,
      p_cost: Number(settings.families.creation_cost || 0)
    });
    if (error) return res.status(400).json({ error: error.message || 'Rodinu sa nepodarilo založiť.' });
    const player = await loadPlayer(req.username);
    await writeAudit(req.username, 'family_created', req.username, { family_id: data.family_id, name, tag });
    res.status(201).json({ family_id: data.family_id, player: publicPlayer(player), result: 'Rodina [' + tag + '] ' + name + ' bola založená.' });
  } catch (error) {
    console.error('Založenie rodiny:', error.message);
    res.status(500).json({ error: 'Rodinu sa nepodarilo založiť.' });
  }
});

app.post('/api/family/apply', auth, async (req, res) => {
  try {
    const familyId = String(req.body.family_id || '');
    const message = String(req.body.message || '').trim().slice(0, 240);
    if (!FAMILY_ID_PATTERN.test(familyId)) return res.status(400).json({ error: 'Vyber platnú rodinu.' });
    const settings = await getGameSettings();
    if (settings.families?.invite_only) return res.status(403).json({ error: 'Rodiny prijímajú nových členov iba cez pozvánky.' });
    const member = await supabase.from('family_members').select('family_id').eq('username', req.username).maybeSingle();
    if (member.error) throw member.error;
    if (member.data) return res.status(400).json({ error: 'Už si členom rodiny.' });
    const [family, existing] = await Promise.all([
      supabase.from('families').select('id').eq('id', familyId).maybeSingle(),
      supabase.from('family_applications').select('id,status').eq('family_id', familyId).eq('username', req.username).maybeSingle()
    ]);
    if (family.error || existing.error) throw family.error || existing.error;
    if (!family.data) return res.status(404).json({ error: 'Rodina sa nenašla.' });
    if (existing.data?.status === 'pending') return res.status(409).json({ error: 'Žiadosť už čaká na schválenie.' });
    const payload = { family_id: familyId, username: req.username, message, status: 'pending', updated_at: new Date().toISOString() };
    const saved = existing.data
      ? await supabase.from('family_applications').update(payload).eq('id', existing.data.id).select('id').single()
      : await supabase.from('family_applications').insert(payload).select('id').single();
    if (saved.error) throw saved.error;
    res.status(201).json({ success: true, result: 'Žiadosť o vstup do rodiny bola odoslaná.' });
  } catch (error) {
    console.error('Žiadosť do rodiny:', error.message);
    res.status(400).json({ error: error.message || 'Žiadosť sa nepodarilo odoslať.' });
  }
});

app.post('/api/family/invite', auth, async (req, res) => {
  try {
    const target = String(req.body.username || '').trim();
    if (!/^[\p{L}\p{N}_-]{3,20}$/u.test(target) || target.toLowerCase() === req.username.toLowerCase()) return res.status(400).json({ error: 'Zadaj platné meno iného hráča.' });
    const [membership, targetPlayer] = await Promise.all([
      supabase.from('family_members').select('family_id,role').eq('username', req.username).maybeSingle(),
      supabase.from('players').select('username').ilike('username', target).maybeSingle()
    ]);
    if (membership.error || targetPlayer.error) throw membership.error || targetPlayer.error;
    if (!membership.data || !['leader', 'officer'].includes(membership.data.role)) return res.status(403).json({ error: 'Pozývať hráčov môže iba vedenie rodiny.' });
    if (!targetPlayer.data) return res.status(404).json({ error: 'Hráč sa nenašiel.' });
    const alreadyMember = await supabase.from('family_members').select('username').eq('username', targetPlayer.data.username).maybeSingle();
    if (alreadyMember.error) throw alreadyMember.error;
    if (alreadyMember.data) return res.status(400).json({ error: 'Hráč už patrí do rodiny.' });
    const invite = await supabase.from('family_invites').upsert({
      family_id: membership.data.family_id, invited_username: targetPlayer.data.username,
      invited_by: req.username, status: 'pending', updated_at: new Date().toISOString()
    }, { onConflict: 'family_id,invited_username' }).select('id').single();
    if (invite.error) throw invite.error;
    res.status(201).json({ success: true, result: 'Pozvánka bola odoslaná hráčovi ' + targetPlayer.data.username + '.' });
  } catch (error) {
    console.error('Pozvánka do rodiny:', error.message);
    res.status(400).json({ error: error.message || 'Pozvánku sa nepodarilo odoslať.' });
  }
});

app.post('/api/family/invite/respond', auth, async (req, res) => {
  try {
    const inviteId = Number(req.body.invite_id);
    const accept = req.body.accept === true;
    if (!Number.isSafeInteger(inviteId) || inviteId <= 0) return res.status(400).json({ error: 'Neplatná pozvánka.' });
    if (accept) {
      const settings = await getGameSettings();
      const { data, error } = await supabase.rpc('family_accept_invite', { p_username: req.username, p_invite_id: inviteId, p_max_members: Number(settings.families.max_members || 20) });
      if (error) return res.status(400).json({ error: error.message });
      await writeAudit(req.username, 'family_joined', req.username, { family_id: data.family_id, invite_id: inviteId });
      return res.json({ success: true, result: 'Pridal si sa do rodiny.' });
    }
    const { data, error } = await supabase.from('family_invites').update({ status: 'declined', updated_at: new Date().toISOString() })
      .eq('id', inviteId).eq('invited_username', req.username).eq('status', 'pending').select('id').maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'Pozvánka sa nenašla alebo už nie je aktívna.' });
    res.json({ success: true, result: 'Pozvánka bola odmietnutá.' });
  } catch (error) {
    console.error('Odpoveď na pozvánku:', error.message);
    res.status(400).json({ error: error.message || 'Pozvánku sa nepodarilo spracovať.' });
  }
});

app.post('/api/family/application/respond', auth, async (req, res) => {
  try {
    const applicationId = Number(req.body.application_id);
    const accept = req.body.accept === true;
    if (!Number.isSafeInteger(applicationId) || applicationId <= 0) return res.status(400).json({ error: 'Neplatná žiadosť.' });
    const application = await supabase.from('family_applications').select('id,family_id,username,status').eq('id', applicationId).maybeSingle();
    if (application.error) throw application.error;
    if (!application.data || application.data.status !== 'pending') return res.status(404).json({ error: 'Žiadosť sa nenašla alebo už nie je aktívna.' });
    const membership = await supabase.from('family_members').select('role').eq('family_id', application.data.family_id).eq('username', req.username).maybeSingle();
    if (membership.error) throw membership.error;
    if (!membership.data || !['leader', 'officer'].includes(membership.data.role)) return res.status(403).json({ error: 'Na vybavovanie žiadostí nemáš oprávnenie.' });
    if (accept) {
      const settings = await getGameSettings();
      const { error } = await supabase.rpc('family_accept_application', { p_actor: req.username, p_application_id: applicationId, p_max_members: Number(settings.families.max_members || 20) });
      if (error) return res.status(400).json({ error: error.message });
      await writeAudit(req.username, 'family_application_accepted', application.data.username, { family_id: application.data.family_id });
      return res.json({ success: true, result: 'Hráč bol prijatý do rodiny.' });
    }
    const { error } = await supabase.from('family_applications').update({ status: 'rejected', updated_at: new Date().toISOString() }).eq('id', applicationId).eq('status', 'pending');
    if (error) throw error;
    res.json({ success: true, result: 'Žiadosť bola odmietnutá.' });
  } catch (error) {
    console.error('Vybavenie žiadosti:', error.message);
    res.status(400).json({ error: error.message || 'Žiadosť sa nepodarilo vybaviť.' });
  }
});

app.post('/api/family/treasury', auth, async (req, res) => {
  try {
    const amount = safeAmount(req.body.amount);
    const direction = String(req.body.direction || '');
    if (!amount || !['deposit', 'withdraw'].includes(direction)) return res.status(400).json({ error: 'Zadaj platnú sumu a operáciu.' });
    const { data, error } = await supabase.rpc('family_treasury', { p_username: req.username, p_direction: direction, p_amount: amount });
    if (error) return res.status(400).json({ error: error.message });
    const player = await loadPlayer(req.username);
    await writeAudit(req.username, 'family_treasury_' + direction, req.username, { amount, family_id: data.family_id });
    res.json({ player: publicPlayer(player), treasury: data.treasury, result: direction === 'deposit' ? 'Príspevok bol vložený do rodinnej pokladnice.' : 'Peniaze boli vybraté z rodinnej pokladnice.' });
  } catch (error) {
    console.error('Rodinná pokladnica:', error.message);
    res.status(400).json({ error: error.message || 'Transakciu sa nepodarilo vykonať.' });
  }
});

app.post('/api/family/leave', auth, async (req, res) => {
  try {
    const { error } = await supabase.rpc('family_leave', { p_username: req.username });
    if (error) return res.status(400).json({ error: error.message });
    await writeAudit(req.username, 'family_left', req.username, {});
    res.json({ success: true, result: 'Opustil si rodinu.' });
  } catch (error) {
    res.status(400).json({ error: error.message || 'Rodinu sa nepodarilo opustiť.' });
  }
});

app.post('/api/family/leadership', auth, async (req, res) => {
  try {
    const target = String(req.body.username || '').trim();
    if (!/^[\p{L}\p{N}_-]{3,20}$/u.test(target)) return res.status(400).json({ error: 'Vyber platného člena rodiny.' });
    const { error } = await supabase.rpc('family_transfer_leadership', { p_actor: req.username, p_target: target });
    if (error) return res.status(400).json({ error: error.message });
    await writeAudit(req.username, 'family_leadership_transferred', target, {});
    res.json({ success: true, result: 'Vedenie rodiny bolo odovzdané.' });
  } catch (error) {
    res.status(400).json({ error: error.message || 'Vedenie sa nepodarilo odovzdať.' });
  }
});

app.post('/api/family/role', auth, async (req, res) => {
  try {
    const target = String(req.body.username || '').trim();
    const role = String(req.body.role || '');
    if (!/^[\p{L}\p{N}_-]{3,20}$/u.test(target) || !['officer', 'member'].includes(role)) return res.status(400).json({ error: 'Neplatná zmena hodnosti.' });
    const { error } = await supabase.rpc('family_set_role', { p_actor: req.username, p_target: target, p_role: role });
    if (error) return res.status(400).json({ error: error.message });
    await writeAudit(req.username, 'family_role_changed', target, { role });
    res.json({ success: true, result: 'Hodnosť člena bola zmenená.' });
  } catch (error) {
    res.status(400).json({ error: error.message || 'Hodnosť sa nepodarilo zmeniť.' });
  }
});

app.post('/api/family/disband', auth, async (req, res) => {
  try {
    const { error } = await supabase.rpc('family_disband', { p_actor: req.username });
    if (error) return res.status(400).json({ error: error.message });
    await writeAudit(req.username, 'family_disbanded', req.username, {});
    res.json({ success: true, result: 'Rodina bola rozpustená.' });
  } catch (error) {
    res.status(400).json({ error: error.message || 'Rodinu sa nepodarilo rozpustiť.' });
  }
});

app.post('/api/family/kick', auth, async (req, res) => {
  try {
    const target = String(req.body.username || '').trim();
    if (!/^[\p{L}\p{N}_-]{3,20}$/u.test(target) || target.toLowerCase() === req.username.toLowerCase()) return res.status(400).json({ error: 'Vyber platného člena rodiny.' });
    const [actor, targetMember] = await Promise.all([
      supabase.from('family_members').select('family_id,role').eq('username', req.username).maybeSingle(),
      supabase.from('family_members').select('family_id,role').eq('username', target).maybeSingle()
    ]);
    if (actor.error || targetMember.error) throw actor.error || targetMember.error;
    if (!actor.data || !['leader', 'officer'].includes(actor.data.role)) return res.status(403).json({ error: 'Členov môžu odobrať iba vedúci a dôstojníci.' });
    if (!targetMember.data || targetMember.data.family_id !== actor.data.family_id) return res.status(404).json({ error: 'Hráč nie je členom tvojej rodiny.' });
    if (targetMember.data.role === 'leader' || (actor.data.role === 'officer' && targetMember.data.role !== 'member')) return res.status(403).json({ error: 'Na odobratie tohto člena nemáš oprávnenie.' });
    const { error } = await supabase.from('family_members').delete().eq('family_id', actor.data.family_id).eq('username', target);
    if (error) throw error;
    await writeAudit(req.username, 'family_member_removed', target, { family_id: actor.data.family_id });
    res.json({ success: true, result: 'Člen bol odstránený z rodiny.' });
  } catch (error) {
    res.status(400).json({ error: error.message || 'Člena sa nepodarilo odstrániť.' });
  }
});

app.get('/api/family/chat', auth, async (req, res) => {
  try {
    const membership = await supabase.from('family_members').select('family_id').eq('username', req.username).maybeSingle();
    if (membership.error) throw membership.error;
    if (!membership.data) return res.status(403).json({ error: 'Nie si členom rodiny.' });
    const { data, error } = await supabase.from('family_chat_messages').select('id,username,message,created_at')
      .eq('family_id', membership.data.family_id).order('created_at', { ascending: false }).limit(50);
    if (error) throw error;
    res.json({ messages: (data || []).reverse() });
  } catch (error) {
    res.status(500).json({ error: 'Rodinný chat sa nepodarilo načítať.' });
  }
});

app.post('/api/family/chat', auth, rateLimit({ windowMs: 10 * 1000, max: 5, key: req => 'family-chat:' + req.username }), async (req, res) => {
  try {
    const message = String(req.body.message || '').trim();
    if (!message || message.length > 240) return res.status(400).json({ error: 'Správa musí mať 1 až 240 znakov.' });
    const [membership, player] = await Promise.all([
      supabase.from('family_members').select('family_id').eq('username', req.username).maybeSingle(),
      loadPlayer(req.username)
    ]);
    if (membership.error) throw membership.error;
    if (!membership.data) return res.status(403).json({ error: 'Nie si členom rodiny.' });
    if (Number(player?.muted_until || 0) > Date.now()) return res.status(403).json({ error: 'Máš umlčaný chat.' });
    const { data, error } = await supabase.from('family_chat_messages')
      .insert({ family_id: membership.data.family_id, username: req.username, message })
      .select('id,username,message,created_at').single();
    if (error) throw error;
    res.status(201).json({ message: data });
  } catch (error) {
    res.status(400).json({ error: error.message || 'Správu sa nepodarilo odoslať.' });
  }
});

app.get('/api/leaderboard', async (_req, res) => {
  try {
    const { data, error } = await supabase.from('players')
      .select('username, role, staff_title, staff_color, level, xp, respect, vip_until').order('xp', { ascending: false }).limit(20);
    if (error) throw error;
    res.json({ players: (data || []).map(p => ({
      username: p.username,
      role: p.role || 'player', staff_title:p.staff_title||'', staff_color:p.staff_color||'#b88a43',
      level: Math.max(1, Number(p.level || 1), Math.floor(Number(p.xp || 0) / 1000) + 1),
      xp: Number(p.xp || 0),
      respect: Number(p.respect || 0),
      is_vip: Number(p.vip_until || 0) > Date.now()
    })) });
  } catch (error) {
    console.error('Rebríček:', error.message);
    res.status(500).json({ error: 'Rebríček sa nepodarilo načítať.' });
  }
});

app.get('/api/chat/stream', auth, (req, res) => {
  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
  res.write('retry: 3000\n\n');
  chatSubscribers.add(res);
  const heartbeat = setInterval(() => {
    if (!res.writableEnded && !res.destroyed) res.write(': keep-alive\n\n');
  }, 25000);
  res.on('close', () => {
    clearInterval(heartbeat);
    chatSubscribers.delete(res);
  });
});

app.get('/api/chat', auth, async (_req, res) => {
  try {
    const { data, error } = await supabase.from('chat_messages')
      .select('id, username, message, created_at').order('created_at', { ascending: false }).limit(50);
    if (error) throw error;
    const messages = (data || []).reverse();
    const names = [...new Set(messages.map(m => m.username).filter(Boolean))];
    let staffByName = {};
    if (names.length) {
      const { data: staff, error: staffError } = await supabase.from('players')
        .select('username, role, staff_title, staff_color, vip_until').in('username', names);
      if (staffError) throw staffError;
      staffByName = Object.fromEntries((staff || []).map(p => [p.username, p]));
    }
    res.json({ messages: messages.map(m => {
      const p = staffByName[m.username] || {};
      return { ...m, role: p.role || 'player', staff_title: p.staff_title || '',
        staff_color: /^#[0-9a-fA-F]{6}$/.test(String(p.staff_color || '')) ? p.staff_color : '',
        is_vip: p.role === 'owner' || Number(p.vip_until || 0) > Date.now() };
    }) });
  } catch (error) {
    console.error('Chat načítanie:', error.message);
    res.status(500).json({ error: 'Chat sa nepodarilo načítať.' });
  }
});

app.post('/api/chat', auth, rateLimit({ windowMs: 10 * 1000, max: 5, key: req => 'chat:' + req.username }), async (req, res) => {
  try {
    const message = String(req.body.message || '').trim();
    if (!message || message.length > 240) return res.status(400).json({ error: 'Správa musí mať 1 až 240 znakov.' });
    const sender = await loadPlayer(req.username);
    if (Number(sender?.muted_until || 0) > Date.now()) return res.status(403).json({ error: 'Máš umlčaný chat do ' + new Date(sender.muted_until).toLocaleString('sk-SK') + '. Dôvod: ' + (sender.mute_reason || 'Bez uvedenia dôvodu') });
    const { data, error } = await supabase.from('chat_messages')
      .insert({ username: req.username, message }).select('id, username, message, created_at').single();
    if (error) throw error;
    const liveMessage = { ...data, role: sender?.role || 'player', staff_title: sender?.staff_title || '', staff_color: sender?.staff_color || '', is_vip: sender?.role === 'owner' || Number(sender?.vip_until || 0) > Date.now() };
    publishChatMessage(liveMessage);
    await writeAudit(req.username, 'chat_message', null, { message_id: data.id, message });
    res.status(201).json({ message: liveMessage });
  } catch (error) {
    console.error('Chat odoslanie:', error.message);
    res.status(500).json({ error: 'Správu sa nepodarilo odoslať.' });
  }
});


async function ownerOnly(req, res, next) {
  try {
    const { data, error } = await supabase.from('players').select('role').eq('username', req.username).maybeSingle();
    if (error) throw error;
    if (!data || data.role !== 'owner') return res.status(403).json({ error: 'Na túto funkciu nemáš oprávnenie.' });
    next();
  } catch (error) {
    console.error('Overenie majiteľa:', error.message);
    res.status(500).json({ error: 'Oprávnenie sa nepodarilo overiť.' });
  }
}

app.get('/api/owner/players', auth, ownerOnly, async (_req, res) => {
  try {
    const { data, error } = await supabase.from('players')
      .select('username, role, cash, bank, credits, level, xp, wanted, jail_until, country, health, ammo, strength, weapon_power, respect, vip_until, miracle_stones, protection_until, bank_actions, bank_actions_bonus, is_banned, ban_until, ban_reason, muted_until, mute_reason, registration_ip, created_at, last_active')
      .order('username', { ascending: true }).limit(200);
    if (error) throw error;
    res.json({ players: data || [] });
  } catch (error) {
    console.error('Majiteľ - hráči:', error.message);
    res.status(500).json({ error: 'Zoznam hráčov sa nepodarilo načítať.' });
  }
});

app.patch('/api/owner/player', auth, ownerOnly, async (req, res) => {
  try {
    const username = String(req.body.username || '').trim();
    const allowed = ['cash', 'bank', 'credits', 'level', 'xp', 'wanted', 'jail_until', 'health', 'ammo', 'strength', 'weapon_power', 'respect', 'vip_until', 'miracle_stones', 'protection_until', 'bank_actions', 'bank_actions_bonus', 'shooting_skill', 'shooting_xp', 'double_attack_charges', 'energy', 'max_energy'];
    const patch = {};
    for (const key of allowed) {
      if (req.body[key] === undefined) continue;
      const value = Number(req.body[key]);
      const maxValue = ['vip_until', 'protection_until', 'jail_until'].includes(key) ? Number.MAX_SAFE_INTEGER : (['health', 'wanted'].includes(key) ? 100 : 1000000000);
      if (!Number.isSafeInteger(value) || value < 0 || value > maxValue) {
        return res.status(400).json({ error: 'Neplatná hodnota pre ' + key + '.' });
      }
      patch[key] = value;
    }
    if (req.body.country !== undefined) {
      const country = String(req.body.country || '').trim();
      if (!country || country.length > 40) return res.status(400).json({ error: 'Neplatná krajina.' });
      patch.country = country;
    }
    if (!username || !Object.keys(patch).length) return res.status(400).json({ error: 'Vyber hráča a aspoň jednu hodnotu.' });
    const { data, error } = await supabase.from('players').update(patch).eq('username', username)
      .select('username, role, cash, bank, credits, level, xp, wanted, jail_until, country, health, ammo, strength, weapon_power, respect, vip_until, miracle_stones, protection_until, bank_actions, bank_actions_bonus, is_banned, ban_until, ban_reason, muted_until, mute_reason, registration_ip, created_at, last_active').maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'Hráč sa nenašiel.' });
    await writeAudit(req.username, 'player_update', username, patch);
    res.json({ player: data });
  } catch (error) {
    console.error('Majiteľ - úprava hráča:', error.message);
    res.status(500).json({ error: 'Zmenu hráča sa nepodarilo uložiť.' });
  }
});


app.post('/api/owner/reset-player', auth, ownerOnly, async (req, res) => {
  try {
    const username = String(req.body.username || '').trim();
    if (!username) return res.status(400).json({ error: 'Vyber hráča.' });
    const target = await loadPlayer(username);
    if (!target) return res.status(404).json({ error: 'Hráč sa nenašiel.' });
    if (target.role === 'owner') return res.status(403).json({ error: 'Účet majiteľa nemožno resetovať.' });
    const patch = {
      cash: 1000000, bank: 3000000, credits: 0, level: 1, xp: 0, respect: 0,
      health: 100, energy: 100, max_energy: 100, ammo: 100, bank_actions: 20, bank_actions_bonus: 0, bank_actions_day: new Date().toISOString().slice(0, 10), miracle_stones: 0,
      strength: 1, weapon_power: 1, wanted: 0, jail_until: 0, vip_until: 0,
      protection_until: 0, last_attack_at: 0, last_crime_at: 0, last_mission_at: 0, next_attack_at: 0, next_crime_at: 0, next_car_theft_at: 0, next_boxing_at: 0, next_mission_at: 0, shooting_skill: 0, shooting_xp: 0, shooting_session_until: 0, next_shooting_at: 0, double_attack_charges: 0, group_robbery_count: 0, group_robbery_day: new Date().toISOString().slice(0,10), country: 'Slovensko'
    };
    const { error } = await supabase.from('players').update(patch).eq('username', username);
    if (error) throw error;
    const { error: carsError } = await supabase.from('player_cars').delete().eq('username', username);
    if (carsError) throw carsError;
    await writeAudit(req.username, 'player_reset', username, patch);
    res.json({ success: true, result: 'Účet hráča bol resetovaný na základné hodnoty.' });
  } catch (error) {
    console.error('Reset hráča:', error.message);
    res.status(500).json({ error: 'Reset hráča sa nepodaril.' });
  }
});

app.get('/api/owner/team', auth, ownerOnly, async (_req, res) => {
  try {
    const { data, error } = await supabase.from('players')
      .select('username, role, staff_permissions, staff_color, staff_title').in('role', ['admin', 'moderator', 'team'])
      .order('username', { ascending: true }).limit(200);
    if (error) throw error;
    res.json({ members: data || [] });
  } catch (error) {
    console.error('Majiteľ - tím:', error.message);
    res.status(500).json({ error: 'Tím sa nepodarilo načítať.' });
  }
});

app.patch('/api/owner/staff', auth, ownerOnly, async (req, res) => {
  try {
    const username = String(req.body.username || '').trim();
    const role = String(req.body.role || 'player');
    const allowedRoles = ['player', 'admin', 'moderator', 'team'];
    const permissionKeys = ['player_management', 'chat_moderation', 'view_logs', 'game_settings'];
    const staffColor = /^#[0-9a-fA-F]{6}$/.test(String(req.body.staff_color||'')) ? String(req.body.staff_color) : '#b88a43';
    const staffTitle = String(req.body.staff_title||'').trim().slice(0,32);
    const permissions = {};
    for (const key of permissionKeys) permissions[key] = req.body.permissions?.[key] === true;
    if (!username || !allowedRoles.includes(role)) return res.status(400).json({ error: 'Vyber hráča a platnú rolu.' });
    const { data: target, error: findError } = await supabase.from('players').select('role').eq('username', username).maybeSingle();
    if (findError) throw findError;
    if (!target) return res.status(404).json({ error: 'Hráč sa nenašiel.' });
    if (target.role === 'owner') return res.status(400).json({ error: 'Majiteľský účet nemožno meniť cez správu tímu.' });
    const { data, error } = await supabase.from('players').update({
      role, staff_permissions: role === 'player' ? {} : permissions, staff_color: staffColor, staff_title: role === 'player' ? '' : staffTitle
    }).eq('username', username).select('username, role, staff_permissions, staff_color').single();
    if (error) throw error;
    await writeAudit(req.username, 'staff_permissions_changed', username, { role, permissions, staffColor, staffTitle });
    res.json({ member: data });
  } catch (error) {
    console.error('Majiteľ - práva tímu:', error.message);
    res.status(500).json({ error: 'Práva člena tímu sa nepodarilo uložiť.' });
  }
});

app.get('/api/owner/audit', auth, ownerOnly, async (req, res) => {
  try {
    const { data, error } = await supabase.from('game_audit_logs')
      .select('id, actor_username, actor_role, action, target_username, details, created_at')
      .order('created_at', { ascending: false }).limit(150);
    if (error) throw error;
    res.json({ logs: data || [] });
  } catch (error) {
    console.error('Majiteľ - záznamy:', error.message);
    res.status(500).json({ error: 'Záznamy sa nepodarilo načítať.' });
  }
});

app.post('/api/owner/delete-chat-message', auth, ownerOnly, async (req, res) => {
  try {
    const id = Number(req.body.id);
    if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: 'Neplatná správa.' });
    const { data, error } = await supabase.from('chat_messages').delete().eq('id', id).select('id, username, message').maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'Správa už neexistuje.' });
    await writeAudit(req.username, 'chat_message_deleted', data.username, { message_id: data.id, message: data.message });
    publishChatMessage({ type: 'delete', id: data.id });
    res.json({ success: true, result: 'Správa bola odstránená z chatu.' });
  } catch (error) {
    console.error('Majiteľ - mazanie správy:', error.message);
    res.status(500).json({ error: 'Správu sa nepodarilo odstrániť.' });
  }
});

app.get('/api/owner/chat-history', auth, ownerOnly, async (_req, res) => {
  try {
    const { data, error } = await supabase.from('chat_messages')
      .select('id, username, message, created_at')
      .order('created_at', { ascending: false }).limit(150);
    if (error) throw error;
    res.json({ messages: data || [] });
  } catch (error) {
    console.error('Majiteľ - história chatu:', error.message);
    res.status(500).json({ error: 'Históriu chatu sa nepodarilo načítať.' });
  }
});


app.get('/api/owner/settings', auth, ownerOnly, async (_req, res) => {
  try { res.json({ settings: await getGameSettings() }); }
  catch (error) { res.status(500).json({ error: 'Nastavenia sa nepodarilo načítať.' }); }
});

app.patch('/api/owner/settings', auth, ownerOnly, async (req, res) => {
  try {
    const input = req.body.settings || {};
    const current = await getGameSettings();
    const next = { ...current };
    const numberField = (obj, key, min, max, integer = true) => {
      const n = Number(obj[key]);
      if (!Number.isFinite(n) || n < min || n > max || (integer && !Number.isSafeInteger(n))) throw new Error('Neplatná hodnota: ' + key);
      return n;
    };
    if (input.criminality_features !== undefined) {
      const keys = Object.keys(DEFAULT_GAME_SETTINGS.criminality_features);
      next.criminality_features = { ...current.criminality_features };
      for (const key of keys) if (input.criminality_features[key] !== undefined) {
        if (typeof input.criminality_features[key] !== 'boolean') throw new Error('Prepínač funkcie musí mať hodnotu zapnuté alebo vypnuté.');
        next.criminality_features[key] = input.criminality_features[key];
      }
    }
    if (input.site_content !== undefined) {
      const content = input.site_content || {};
      if (!Array.isArray(content.team) || content.team.length > 30) throw new Error('Tím môže obsahovať najviac 30 členov.');
      next.site_content = {
        team: content.team.map(member => ({ name: String(member.name || '').trim().slice(0, 40), title: String(member.title || '').trim().slice(0, 80) })).filter(member => member.name && member.title),
        rules: String(content.rules || '').trim().slice(0, 12000),
        info: String(content.info || '').trim().slice(0, 12000)
      };
    }
    if (input.difficulty !== undefined) {
      if (!['easy','medium','hard'].includes(input.difficulty)) throw new Error('Vyber ľahkú, strednú alebo ťažkú obtiažnosť.');
      next.difficulty = input.difficulty;
    }
    if (input.registration_rewards) {
      next.registration_rewards = {
        cash: numberField(input.registration_rewards, 'cash', 0, 1000000000),
        bank: numberField(input.registration_rewards, 'bank', 0, 1000000000),
        credits: numberField(input.registration_rewards, 'credits', 0, 1000000),
        ammo: numberField(input.registration_rewards, 'ammo', 0, 1000000),
        vip_days: numberField(input.registration_rewards, 'vip_days', 0, 365)
      };
    }
    if (input.rewards) {
      next.rewards = {
        mission_cash_min: numberField(input.rewards, 'mission_cash_min', 0, 1000000000),
        mission_cash_max: numberField(input.rewards, 'mission_cash_max', 0, 1000000000),
        mission_xp_min: numberField(input.rewards, 'mission_xp_min', 0, 1000000),
        mission_xp_max: numberField(input.rewards, 'mission_xp_max', 0, 1000000)
      };
      if (next.rewards.mission_cash_max < next.rewards.mission_cash_min || next.rewards.mission_xp_max < next.rewards.mission_xp_min) throw new Error('Maximálna odmena musí byť aspoň taká veľká ako minimálna.');
    }
    if (input.crime_catalog) {
      if (!Array.isArray(input.crime_catalog) || input.crime_catalog.length > 30) throw new Error('Zoznam zločinov musí byť pole s najviac 30 položkami.');
      const keys = new Set();
      next.crime_catalog = input.crime_catalog.map(c => {
        const key = String(c.key || '').trim().slice(0,32);
        const name = String(c.name || '').trim().slice(0,80);
        if (!/^[a-z0-9_-]+$/.test(key) || !name || keys.has(key)) throw new Error('Každý zločin musí mať jedinečný kľúč a názov.');
        keys.add(key);
        const n = (v, min, max) => { const x=Number(v); if(!Number.isSafeInteger(x)||x<min||x>max) throw new Error('Neplatná hodnota pri zločine '+name); return x; };
        return { key, name, level:n(c.level,1,1000), baseChance:n(c.baseChance,0,95), rewardMin:n(c.rewardMin,0,100000000), rewardMax:n(c.rewardMax,0,100000000), jail:n(c.jail,0,86400), wanted:n(c.wanted,0,100), description:String(c.description||'').slice(0,240), xpMin:n(c.xpMin??Math.max(3,Number(c.level||1)*3),0,100000), xpMax:n(c.xpMax??Math.max(9,Number(c.level||1)*3+6),0,100000), enabled:c.enabled !== false };
      });
      if (next.crime_catalog.some(c=>c.rewardMax<c.rewardMin||c.xpMax<c.xpMin)) throw new Error('Maximálna odmena a XP zločinu musia byť aspoň minimálne.');
    }
    if(input.car_theft_catalog){if(!Array.isArray(input.car_theft_catalog)||input.car_theft_catalog.length>20)throw new Error('Zadaj najviac 20 druhov krádeží áut.');const keys=new Set();next.car_theft_catalog=input.car_theft_catalog.map(c=>{const key=String(c.key||'').trim().slice(0,32),name=String(c.name||'').trim().slice(0,80);if(!/^[a-z0-9_-]+$/.test(key)||!name||keys.has(key))throw new Error('Každá krádež auta musí mať jedinečný kľúč a názov.');keys.add(key);const n=(v,min,max)=>{const x=Number(v);if(!Number.isSafeInteger(x)||x<min||x>max)throw new Error('Neplatná hodnota pri aute '+name);return x;};return {key,name,description:String(c.description||'').slice(0,240),level:n(c.level,1,1000),baseChance:n(c.baseChance,0,95),rewardMin:n(c.rewardMin,0,100000000),rewardMax:n(c.rewardMax,0,100000000),xpMin:n(c.xpMin,0,100000),xpMax:n(c.xpMax,0,100000),jail:n(c.jail,0,86400),wanted:n(c.wanted,0,100),enabled:c.enabled!==false};});if(next.car_theft_catalog.some(c=>c.rewardMax<c.rewardMin||c.xpMax<c.xpMin))throw new Error('Skontroluj odmeny pri krádežiach áut.');}
    if(input.mission_catalog){if(!Array.isArray(input.mission_catalog)||input.mission_catalog.length>30)throw new Error('Zadaj najviac 30 misií.');const keys=new Set();next.mission_catalog=input.mission_catalog.map(m=>{const key=String(m.key||'').trim().slice(0,32),name=String(m.name||'').trim().slice(0,80);if(!/^[a-z0-9_-]+$/.test(key)||!name||keys.has(key))throw new Error('Každá misia musí mať jedinečný kľúč a názov.');keys.add(key);const n=(v,min,max)=>{const x=Number(v);if(!Number.isSafeInteger(x)||x<min||x>max)throw new Error('Neplatná hodnota pri misii '+name);return x;};return {key,name,description:String(m.description||'').slice(0,240),level:n(m.level,1,1000),successChance:n(m.successChance,1,99),rewardMin:n(m.rewardMin,0,100000000),rewardMax:n(m.rewardMax,0,100000000),xpMin:n(m.xpMin,0,100000),xpMax:n(m.xpMax,0,100000),jail:n(m.jail,0,86400),enabled:m.enabled!==false};});if(next.mission_catalog.some(m=>m.rewardMax<m.rewardMin||m.xpMax<m.xpMin))throw new Error('Skontroluj rozsah odmien misií.');}
    for(const [section,keys] of [['player_robbery',['success_chance','steal_percent_min','steal_percent_max','jail_seconds','max_reward']],['player_car_theft',['success_chance','jail_seconds','wanted']],['jail',['bail_base','bail_per_minute','bail_max']]]){if(input[section]){next[section]={...current[section]};for(const key of keys)if(input[section][key]!==undefined)next[section][key]=numberField(input[section],key,0,100000000);if(input[section].enabled!==undefined)next[section].enabled=input[section].enabled===true;}}
    if(next.player_robbery.steal_percent_max<next.player_robbery.steal_percent_min||next.player_robbery.steal_percent_max>100||next.player_robbery.success_chance>95||next.player_car_theft.success_chance>95||next.jail.bail_max<next.jail.bail_base)throw new Error('Skontroluj nastavenia krádeží a väzenia.');
    if (input.group_robbery) {
      next.group_robbery = { ...current.group_robbery };
      if(input.group_robbery.enabled!==undefined) next.group_robbery.enabled=input.group_robbery.enabled===true;
      for (const key of ['daily_limit','extra_attempts','reward_min','reward_max','fail_jail_seconds','success_base_chance','rank_bonus','xp_reward']) if(input.group_robbery[key]!==undefined) next.group_robbery[key]=numberField(input.group_robbery,key,0,100000);
      next.group_robbery.min_players=3;
      if(next.group_robbery.reward_max<next.group_robbery.reward_min||next.group_robbery.success_base_chance>95) throw new Error('Skontroluj nastavenia skupinovej lúpeže.');
      if(input.group_robbery.roles!==undefined){
        if(!Array.isArray(input.group_robbery.roles)||input.group_robbery.roles.length!==3)throw new Error('Skupinová lúpež musí mať presne tri úlohy.');
        const roleKeys=new Set();
        next.group_robbery.roles=input.group_robbery.roles.map((role,index)=>{
          const key=String(role.key||('role_'+index)).trim().slice(0,32),name=String(role.name||'').trim().slice(0,40),percent=Number(role.percent);
          if(!key||!name||roleKeys.has(key)||!Number.isSafeInteger(percent)||percent<0||percent>100)throw new Error('Skontroluj názvy a percentá troch úloh.');
          roleKeys.add(key);return {key,name,percent};
        });
        if(next.group_robbery.roles.reduce((sum,role)=>sum+role.percent,0)!==100)throw new Error('Percentá troch úloh musia mať spolu presne 100 %.');
      }
    }
    if (input.combat) {
      next.combat = { ...current.combat };
      for (const key of ['attack_ammo_cost','attack_damage','double_attack_damage','attack_min_chance','attack_max_chance','failed_health_loss','attack_xp','attack_respect','max_attacks_per_target_day']) if(input.combat[key]!==undefined) next.combat[key]=numberField(input.combat,key,0,100000);
      if(next.combat.max_attacks_per_target_day>100) throw new Error('Limit útokov na hráča môže byť najviac 100 za 24 hodín.');
      if(next.combat.attack_min_chance>next.combat.attack_max_chance||next.combat.attack_max_chance>100) throw new Error('Skontroluj šance útoku.');
    }
    if(input.countries!==undefined){
      if(!Array.isArray(input.countries)||input.countries.length<1||input.countries.length>100)throw new Error('Zoznam krajín musí obsahovať 1 až 100 krajín.');
      const seen=new Set();
      next.countries=input.countries.map(c=>{
        const name=String(c.name||'').trim().slice(0,60);
        if(!name||seen.has(name))throw new Error('Každá krajina musí mať jedinečný názov.');
        seen.add(name);
        const fee=Number(c.fee);
        if(!Number.isSafeInteger(fee)||fee<0||fee>100000000)throw new Error('Neplatná cena cestovania pre '+name+'.');
        const features={};
        for(const key of COUNTRY_FEATURES)features[key]=!c.features||c.features[key]!==false;
        return {name,fee,enabled:c.enabled!==false,features};
      });
      if(!next.countries.some(c=>c.name==='Slovensko'&&c.enabled))throw new Error('Slovensko musí zostať zapnuté.');
    }
    if(input.mystery_package){next.mystery_package={...current.mystery_package};for(const key of ['cooldown_hours','cash_min','cash_max','credits_min','credits_max','ammo_min','ammo_max'])if(input.mystery_package[key]!==undefined)next.mystery_package[key]=numberField(input.mystery_package,key,key==='cooldown_hours'?1:0,key==='cooldown_hours'?168:key.startsWith('cash')?3000000:key.startsWith('credits')?20:200);if(input.mystery_package.enabled!==undefined)next.mystery_package.enabled=input.mystery_package.enabled===true;if(next.mystery_package.cash_max<next.mystery_package.cash_min||next.mystery_package.credits_max<next.mystery_package.credits_min||next.mystery_package.ammo_max<next.mystery_package.ammo_min)throw new Error('Skontroluj rozsahy odmien záhadného balíčka.');}




    if(input.mafia_work){next.mafia_work={...current.mafia_work};for(const [key,min,max] of [['cooldown_minutes',1,1440],['weekly_hours',1,24],['reward_per_hour_base',0,10000000],['reward_per_rank_step',0,1000000]])if(input.mafia_work[key]!==undefined)next.mafia_work[key]=numberField(input.mafia_work,key,min,max);if(input.mafia_work.enabled!==undefined)next.mafia_work.enabled=input.mafia_work.enabled===true;}
    if(input.red_light){
      next.red_light={...current.red_light};
      const bounds={open_cost:[0,100000000],max_staff:[1,100],hire_cost:[0,10000000],income_per_staff_hour:[0,10000000],upkeep_per_staff_hour:[0,10000000],base_income_per_level_hour:[0,10000000],upgrade_cost_base:[0,100000000],pope_sale_base:[0,100000000],pope_sale_per_level:[0,100000000],pope_sale_per_staff:[0,10000000],pope_cooldown_hours:[1,720]};
      for(const [key,[min,max]] of Object.entries(bounds))if(input.red_light[key]!==undefined)next.red_light[key]=numberField(input.red_light,key,min,max);
      if(input.red_light.enabled!==undefined)next.red_light.enabled=input.red_light.enabled===true;
    }
    if(input.pope){next.pope={...current.pope};for(const [key,min,max] of [['cooldown_hours',1,720],['reward_per_hostess',0,100000000],['max_per_visit',1,20]])if(input.pope[key]!==undefined)next.pope[key]=numberField(input.pope,key,min,max);if(input.pope.enabled!==undefined)next.pope.enabled=input.pope.enabled===true;}
    if(input.daily_tasks){
      next.daily_tasks={...current.daily_tasks};
      next.daily_tasks.reward_per_task=numberField(input.daily_tasks,'reward_per_task',0,100000000);
      next.daily_tasks.completion_bonus=numberField(input.daily_tasks,'completion_bonus',0,100000000);
      if(input.daily_tasks.enabled!==undefined)next.daily_tasks.enabled=input.daily_tasks.enabled===true;
    }
    if(input.advent_calendar){next.advent_calendar={...current.advent_calendar};if(input.advent_calendar.enabled!==undefined)next.advent_calendar.enabled=input.advent_calendar.enabled===true;if(input.advent_calendar.gifts!==undefined){if(!Array.isArray(input.advent_calendar.gifts)||input.advent_calendar.gifts.length!==27)throw new Error('Adventný kalendár musí mať presne 27 darčekov.');const days=new Set();next.advent_calendar.gifts=input.advent_calendar.gifts.map(g=>{const day=numberField(g,'day',1,27);if(days.has(day))throw new Error('Každý adventný deň musí byť jedinečný.');days.add(day);return {day,cash:numberField(g,'cash',0,100000000),credits:numberField(g,'credits',0,1000000),ammo:numberField(g,'ammo',0,1000000)};}).sort((a,b)=>a.day-b.day);if(days.size!==27)throw new Error('V kalendári chýba niektorý deň.');}}
    if(input.personal_goals){
      const goals=input.personal_goals.goals;
      if(!Array.isArray(goals)||goals.length<1||goals.length>30)throw new Error('Osobné ciele musia obsahovať 1 až 30 položiek.');
      const keys=new Set(),metrics=['level','xp','respect','race_wins','shooting_skill'];
      next.personal_goals={enabled:input.personal_goals.enabled!==false,goals:goals.map(goal=>{
       const key=String(goal.key||'').trim().slice(0,32),name=String(goal.name||'').trim().slice(0,80),metric=String(goal.metric||'');
       if(!/^[a-z0-9_-]+$/.test(key)||!name||keys.has(key)||!metrics.includes(metric))throw new Error('Každý cieľ musí mať jedinečný kľúč, názov a podporovanú metriku.');
       keys.add(key);const tiers={};
       for(const tier of ['bronze','silver','gold']){const rule=goal.tiers?.[tier];if(!rule)throw new Error('Každý cieľ potrebuje bronzovú, striebornú aj zlatú úroveň.');tiers[tier]={threshold:numberField(rule,'threshold',1,1000000000),cash:numberField(rule,'cash',0,100000000),credits:numberField(rule,'credits',0,1000000)};}
       if(!(tiers.bronze.threshold<tiers.silver.threshold&&tiers.silver.threshold<tiers.gold.threshold))throw new Error('Prahy bronzovej, striebornej a zlatej úrovne musia postupne rásť.');
       return {key,name,description:String(goal.description||'').slice(0,240),metric,enabled:goal.enabled!==false,tiers};
      })};
    }
    if(input.truck_robbery){
      next.truck_robbery={...current.truck_robbery};
      for(const key of ['base_chance','reward_min','reward_max','fail_jail_seconds'])if(input.truck_robbery[key]!==undefined)next.truck_robbery[key]=numberField(input.truck_robbery,key,0,key==='base_chance'?85:key==='fail_jail_seconds'?86400:100000000);
      if(input.truck_robbery.enabled!==undefined)next.truck_robbery.enabled=input.truck_robbery.enabled===true;
      if(next.truck_robbery.reward_max<next.truck_robbery.reward_min)throw new Error('Maximálna odmena za lúpež kamiónu musí byť aspoň minimálna.');
    }
    if(input.human_trade){
      next.human_trade={...current.human_trade};
      for(const key of ['cooldown_hours','demand_refresh_hours','fail_jail_seconds','cash_per_person','credits_per_person'])if(input.human_trade[key]!==undefined)next.human_trade[key]=numberField(input.human_trade,key,key==='cooldown_hours'||key==='demand_refresh_hours'?1:0,key==='cooldown_hours'?168:key==='demand_refresh_hours'?24:key==='fail_jail_seconds'?86400:10000000);
      if(input.human_trade.enabled!==undefined)next.human_trade.enabled=input.human_trade.enabled===true;
      if(Array.isArray(input.human_trade.ships)){
        const defaults=new Map(DEFAULT_GAME_SETTINGS.human_trade.ships.map(ship=>[ship.key,ship]));
        if(input.human_trade.ships.length!==3)throw new Error('Nastav presne tri triedy lodí.');
        next.human_trade.ships=input.human_trade.ships.map(ship=>{
          const base=defaults.get(String(ship.key||''));if(!base)throw new Error('Neznáma trieda lode.');
          return {key:base.key,name:base.name,rent:numberField(ship,'rent',0,100000000),capacity:numberField(ship,'capacity',1,30),risk:numberField(ship,'risk',1,95)};
        });
      }
    }
    if(input.drugs){
      next.drugs={...current.drugs};
      for(const key of ['cooldown_seconds','buy_cost','reward_min','reward_max','success_chance','fail_jail_seconds','wanted','xp_min','xp_max'])if(input.drugs[key]!==undefined)next.drugs[key]=numberField(input.drugs,key,key==='cooldown_seconds'?1:0,key==='success_chance'?95:key==='wanted'?100:key==='cooldown_seconds'||key==='fail_jail_seconds'?86400:100000000);
      if(input.drugs.enabled!==undefined)next.drugs.enabled=input.drugs.enabled===true;
      if(next.drugs.reward_max<next.drugs.reward_min||next.drugs.xp_max<next.drugs.xp_min)throw new Error('Skontroluj rozsahy odmien v sekcii Drogy.');
    }
    if(input.balance){next.balance={...current.balance};for(const key of ['minimum_success_chance','maximum_success_chance','pity_after_failures'])if(input.balance[key]!==undefined)next.balance[key]=numberField(input.balance,key,key==='pity_after_failures'?1:1,key==='pity_after_failures'?10:95);if(next.balance.minimum_success_chance>next.balance.maximum_success_chance)throw new Error('Minimálna šanca nesmie byť vyššia ako maximálna.');}
    if(input.pharaoh){next.pharaoh={...current.pharaoh};for(const key of ['stone_cost','success_chance','credits_min','credits_max','cash_min','cash_max','cooldown_days','fail_jail_seconds'])if(input.pharaoh[key]!==undefined)next.pharaoh[key]=numberField(input.pharaoh,key,0,key==='cash_max'?1000000000:1000000);if(input.pharaoh.enabled!==undefined)next.pharaoh.enabled=input.pharaoh.enabled===true;if(input.pharaoh.stone_cost!==undefined)next.exchange_prices.stone=next.pharaoh.stone_cost;if(next.pharaoh.success_chance>100||next.pharaoh.credits_max<next.pharaoh.credits_min||next.pharaoh.cash_max<next.pharaoh.cash_min||next.pharaoh.cooldown_days<1||next.pharaoh.cooldown_days>365)throw new Error('Skontroluj nastavenia Faraóna.');}
    if (input.shooting) {
      next.shooting = { ...current.shooting };
      for (const key of ['session_seconds','xp_per_level','points_min','points_max','civilian_penalty']) if (input.shooting[key] !== undefined) next.shooting[key] = numberField(input.shooting,key,1,10000);
      if(next.shooting.session_seconds<10||next.shooting.session_seconds>120||next.shooting.points_max<next.shooting.points_min) throw new Error('Skontroluj nastavenia strelnice.');
    }
    if (input.protection_pricing) {
      const values = input.protection_pricing.rank_multipliers;
      if (!Array.isArray(values) || values.length !== 5) throw new Error('Cenník ochrany musí mať päť násobiteľov hodností.');
      next.protection_pricing = { rank_multipliers: values.map((value, index) => numberField({ value }, 'value', 1, 10, false)) };
      if (next.protection_pricing.rank_multipliers.some((value, index, list) => index > 0 && value < list[index - 1])) throw new Error('Násobiteľ vyššej hodnosti nesmie byť nižší.');
    }
    if (input.exchange_prices) {
      next.exchange_prices = { ...current.exchange_prices };
      for (const key of Object.keys(current.exchange_prices)) if (input.exchange_prices[key] !== undefined)
        next.exchange_prices[key] = numberField(input.exchange_prices, key, 0, 100000000);
    }
    if (input.timers) {
      next.timers = { ...current.timers };
      for (const key of Object.keys(current.timers)) if (input.timers[key] !== undefined)
        next.timers[key] = numberField(input.timers, key, 0, 86400);
    }
    if(input.garage){next.garage={...current.garage};for(const key of ['repair_per_percent','sale_percent','max_cars'])if(input.garage[key]!==undefined)next.garage[key]=numberField(input.garage,key,1,1000000);if(input.garage.cars!==undefined){if(!Array.isArray(input.garage.cars)||input.garage.cars.length<1||input.garage.cars.length>12)throw new Error('Garáž musí mať 1 až 12 modelov áut.');next.garage.cars=input.garage.cars.map(c=>({model:String(c.model||'').slice(0,24),name:String(c.name||'').trim().slice(0,60),price:numberField(c,'price',1,1000000000),speed:numberField(c,'speed',1,20)}));if(next.garage.cars.some(c=>!c.model||!c.name))throw new Error('Každé auto musí mať názov a model.');}}
    if(input.racing){next.racing={...current.racing};for(const key of ['reward_min','reward_max','xp_min','xp_max','track_length','minimum_seconds'])if(input.racing[key]!==undefined)next.racing[key]=numberField(input.racing,key,1,10000000);if(next.racing.reward_max<next.racing.reward_min||next.racing.xp_max<next.racing.xp_min)throw new Error('Skontroluj rozsah odmien za preteky.');}
    if (input.families) {
      next.families = { ...current.families };
      if (input.families.enabled !== undefined) {
        if (typeof input.families.enabled !== 'boolean') throw new Error('Prepínač rodín musí byť zapnutý alebo vypnutý.');
        next.families.enabled = input.families.enabled;
      }
      if (input.families.invite_only !== undefined) {
        if (typeof input.families.invite_only !== 'boolean') throw new Error('Režim pozvánok musí byť zapnutý alebo vypnutý.');
        next.families.invite_only = input.families.invite_only;
      }
      if (input.families.creation_cost !== undefined) next.families.creation_cost = numberField(input.families, 'creation_cost', 0, 1000000000);
      if (input.families.max_members !== undefined) next.families.max_members = numberField(input.families, 'max_members', 2, 100);
    }
    if (input.vip) {
      next.vip = { ...current.vip };
      for (const key of ['bank_actions','junkyard_hours','garage_slots']) if (input.vip[key] !== undefined)
        next.vip[key] = numberField(input.vip, key, 0, 1000);
      for (const key of ['stock_fee','construction_speed','construction_discount']) if (input.vip[key] !== undefined)
        next.vip[key] = numberField(input.vip, key, 0, 10, false);
    }
    const { error } = await supabase.from('config').update({ settings: next }).eq('id', 1);
    if (error) throw error;
    await writeAudit(req.username, 'game_settings_updated', null, next);
    res.json({ settings: next, result: 'Nastavenia hry boli uložené.' });
  } catch (error) { res.status(400).json({ error: error.message || 'Nastavenia sa nepodarilo uložiť.' }); }
});

app.post('/api/owner/gift', auth, ownerOnly, async (req, res) => {
  try {
    const username = String(req.body.username || '').trim();
    const target = await loadPlayer(username);
    if (!target) return res.status(404).json({ error: 'Hráč sa nenašiel.' });
    if (target.role === 'owner') return res.status(403).json({ error: 'Majiteľovi nemožno posielať dar cez tento formulár.' });
    const allowed = ['cash','bank','credits','xp','respect','ammo','miracle_stones','vip_days'];
    const patch = {};
    for (const key of allowed) {
      const value = Number(req.body[key] || 0);
      const maxGift = key === 'vip_days' ? 3650 : 1000000000;
      if (!Number.isSafeInteger(value) || value < 0 || value > maxGift) return res.status(400).json({ error: 'Neplatný dar: ' + key });
      if (!value) continue;
      const column = key === 'vip_days' ? 'vip_until' : key;
      patch[column] = key === 'vip_days' ? Math.max(Date.now(), Number(target.vip_until || 0)) + value * 86400000 : Number(target[column] || 0) + value;
    }
    if (patch.xp) patch.level = Math.max(Number(target.level || 1), Math.floor((Number(target.xp || 0) + Number(req.body.xp || 0)) / 1000) + 1);
    if (!Object.keys(patch).length) return res.status(400).json({ error: 'Zadaj aspoň jeden dar.' });
    const { error } = await supabase.from('players').update(patch).eq('username', username);
    if (error) throw error;
    await writeAudit(req.username, 'owner_gift', username, patch);
    res.json({ success: true, result: 'Dar bol odoslaný hráčovi ' + username + '.' });
  } catch (error) { res.status(400).json({ error: error.message || 'Dar sa nepodarilo odoslať.' }); }
});

app.post('/api/owner/ban', auth, ownerOnly, async (req, res) => {
  try {
    const username = String(req.body.username || '').trim();
    const hours = Number(req.body.hours || 0);
    const reason = String(req.body.reason || '').trim().slice(0, 240);
    const target = await loadPlayer(username);
    if (!target) return res.status(404).json({ error: 'Hráč sa nenašiel.' });
    if (target.role === 'owner') return res.status(403).json({ error: 'Majiteľa nemožno zabanovať.' });
    if (!Number.isSafeInteger(hours) || hours < 0 || hours > 87600) return res.status(400).json({ error: 'Čas banu musí byť 0 (navždy) alebo počet hodín.' });
    const until = hours === 0 ? 0 : Date.now() + hours * 3600000;
    const { error } = await supabase.from('players').update({ is_banned: true, ban_until: until, ban_reason: reason || 'Porušenie pravidiel' }).eq('username', username);
    if (error) throw error;
    await writeAudit(req.username, 'player_banned', username, { hours, reason });
    res.json({ success: true, result: hours ? 'Hráč bol zabanovaný na ' + hours + ' hodín.' : 'Hráč dostal permanentný ban.' });
  } catch (error) { res.status(400).json({ error: error.message || 'Ban sa nepodarilo nastaviť.' }); }
});

app.post('/api/owner/unban', auth, ownerOnly, async (req, res) => {
  const username = String(req.body.username || '').trim();
  if (!username) return res.status(400).json({ error: 'Vyber hráča.' });
  const target = await loadPlayer(username);
  if (!target) return res.status(404).json({ error: 'Hráč sa nenašiel.' });
  if (target.role === 'owner') return res.status(403).json({ error: 'Majiteľský účet nemožno meniť.' });
  const { error } = await supabase.from('players').update({ is_banned: false, ban_until: 0, ban_reason: '' }).eq('username', username);
  if (error) return res.status(500).json({ error: 'Ban sa nepodarilo zrušiť.' });
  await writeAudit(req.username, 'player_unbanned', username, {});
  res.json({ success: true, result: 'Ban hráča bol zrušený.' });
});

app.post('/api/owner/mute', auth, ownerOnly, async (req, res) => {
  try {
    const username = String(req.body.username || '').trim();
    const hours = Number(req.body.hours);
    const reason = String(req.body.reason || '').trim().slice(0, 240);
    const target = await loadPlayer(username);
    if (!target) return res.status(404).json({ error: 'Hráč sa nenašiel.' });
    if (target.role === 'owner') return res.status(403).json({ error: 'Majiteľovi nemožno vypnúť chat.' });
    if (!Number.isSafeInteger(hours) || hours < 1 || hours > 87600) return res.status(400).json({ error: 'Mute musí byť od 1 hodiny do 10 rokov.' });
    const until = Date.now() + hours * 3600000;
    const { error } = await supabase.from('players').update({ muted_until: until, mute_reason: reason || 'Nevhodné správanie v chate' }).eq('username', username);
    if (error) throw error;
    await writeAudit(req.username, 'player_muted', username, { hours, reason });
    res.json({ success: true, result: 'Chat hráča bol umlčaný na ' + hours + ' hodín.' });
  } catch (error) { res.status(400).json({ error: error.message || 'Mute sa nepodarilo nastaviť.' }); }
});

app.post('/api/owner/unmute', auth, ownerOnly, async (req, res) => {
  const username = String(req.body.username || '').trim();
  if (!username) return res.status(400).json({ error: 'Vyber hráča.' });
  const target = await loadPlayer(username);
  if (!target) return res.status(404).json({ error: 'Hráč sa nenašiel.' });
  if (target.role === 'owner') return res.status(403).json({ error: 'Majiteľský účet nemožno meniť.' });
  const { error } = await supabase.from('players').update({ muted_until: 0, mute_reason: '' }).eq('username', username);
  if (error) return res.status(500).json({ error: 'Mute sa nepodarilo zrušiť.' });
  await writeAudit(req.username, 'player_unmuted', username, {});
  res.json({ success: true, result: 'Mute hráča bol zrušený.' });
});

app.get('/api/owner/multi-accounts', auth, ownerOnly, async (_req, res) => {
  try {
    const { data, error } = await supabase.from('players').select('username, registration_ip, created_at, last_active, role').not('registration_ip', 'is', null).order('registration_ip').limit(500);
    if (error) throw error;
    const grouped = new Map();
    for (const row of data || []) {
      if (!row.registration_ip) continue;
      if (!grouped.has(row.registration_ip)) grouped.set(row.registration_ip, []);
      grouped.get(row.registration_ip).push({ username: row.username, created_at: row.created_at, last_active: row.last_active, role: row.role });
    }
    const groups = [...grouped.entries()].filter(([, players]) => players.length > 1).map(([ip, players]) => ({ ip, players }));
    res.json({ groups, checked: (data || []).length, note: 'Rovnaká IP je iba podozrivý signál (napr. spoločná domácnosť), nie automatický dôkaz multiúčtu.' });
  } catch (error) { res.status(500).json({ error: 'Kontrolu multiúčtov sa nepodarilo načítať.' }); }
});

app.post('/api/owner/reset-chat', auth, ownerOnly, async (req, res) => {
  try {
    const { error } = await supabase.from('chat_messages').delete().gt('id', 0);
    if (error) throw error;
    await writeAudit(req.username, 'chat_reset', null, {});
    res.json({ success: true, result: 'História mestského chatu bola vymazaná.' });
  } catch (error) { res.status(500).json({ error: 'Chat sa nepodarilo vymazať.' }); }
});

app.post('/api/owner/reset-game', auth, ownerOnly, async (req, res) => {
  try {
    const settings = await getGameSettings();
    const start = settings.registration_rewards;
    const patch = {
      cash: Number(start.cash), bank: Number(start.bank), credits: Number(start.credits || 0), level: 1, xp: 0, respect: 0,
      health: 100, energy: 100, max_energy: 100, ammo: Number(start.ammo), bank_actions: Number(start.vip_days) > 0 ? Number(settings.vip.bank_actions || 25) : 20, bank_actions_bonus: 0, bank_actions_day: new Date().toISOString().slice(0, 10),
      miracle_stones: 0, strength: 1, weapon_power: 1, wanted: 0, jail_until: 0, vip_until: Date.now() + Number(start.vip_days) * 86400000,
      protection_until: 0, last_attack_at: 0, last_crime_at: 0, last_mission_at: 0, next_attack_at: 0, next_crime_at: 0, next_car_theft_at: 0, next_boxing_at: 0, next_mission_at: 0, shooting_skill: 0, shooting_xp: 0, shooting_session_until: 0, next_shooting_at: 0, double_attack_charges: 0, group_robbery_count: 0, group_robbery_day: new Date().toISOString().slice(0,10), country: 'Slovensko'
    };
    const { error } = await supabase.from('players').update(patch).neq('role', 'owner');
    if (error) throw error;
    await writeAudit(req.username, 'game_reset', null, { resetPlayers: true, keptGameSettings: true, keptCarsAndHistory: true });
    res.json({ success: true, result: 'Herný postup všetkých hráčov bol resetovaný. Účty a heslá zostali zachované.' });
  } catch (error) { res.status(500).json({ error: 'Reset hry sa nepodaril.' }); }
});

app.get('/health', (_req, res) => res.json({ ok: true }));
app.get('/ready', async (_req, res) => {
  try {
    const { data, error } = await supabase.from('config').select('id').eq('id', 1).maybeSingle();
    if (error || !data) throw error || new Error('Game configuration row is missing');
    res.json({ ok: true, database: 'connected' });
  } catch (error) {
    console.error('Readiness check failed:', error.message);
    res.status(503).json({ ok: false, database: 'unavailable' });
  }
});

app.use((error, _req, res, _next) => {
  console.error('Nezachytená chyba:', error);
  res.status(500).json({ error: 'Interná chyba servera.' });
});

app.listen(PORT, () => console.log('Mafia Empire beží na porte ' + PORT));