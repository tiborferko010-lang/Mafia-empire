require('dotenv').config();
const path = require('path');
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { createClient } = require('@supabase/supabase-js');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'zmen-tento-tajny-kluc-na-renderi';
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const RANKS = [
  { minRespect: 0, name: 'Nováček' },
  { minRespect: 100, name: 'Vreckár' },
  { minRespect: 350, name: 'Vymáhač' },
  { minRespect: 800, name: 'Capo' },
  { minRespect: 2000, name: 'Kmotr podsvetia' }
];

function getRank(respect) {
  let current = RANKS[0].name;
  for (const r of RANKS) {
    if (respect >= r.minRespect) current = r.name;
  }
  return current;
}

function formatPlayer(row) {
  const now = Date.now();
  const jailMs = row.jail_until ? Math.max(0, new Date(row.jail_until).getTime() - now) : 0;
  return {
    id: row.id,
    username: row.username,
    role: row.role,
    cash: Number(row.cash),
    respect: Number(row.respect),
    energy: Number(row.energy),
    maxEnergy: Number(row.max_energy),
    weaponPower: Number(row.weapon_power),
    rank: getRank(Number(row.respect)),
    jailSecondsLeft: Math.ceil(jailMs / 1000)
  };
}

function authMiddleware(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Nie si prihlásený.' });

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.userId = payload.userId;
    next();
  } catch {
    return res.status(401).json({ error: 'Platnosť prihlásenia vypršala.' });
  }
}

async function requireAdmin(req, res, next) {
  const { data: player, error } = await supabase
    .from('players')
    .select('id, role')
    .eq('id', req.userId)
    .single();

  if (error || !player) return res.status(401).json({ error: 'Účet neexistuje.' });
  if (!['admin', 'owner'].includes(player.role)) {
    return res.status(403).json({ error: 'Na túto akciu nemáš oprávnenie.' });
  }
  next();
}

// Verejný prehľad sveta pre úvodnú obrazovku
app.get('/api/overview', async (req, res) => {
  const fifteenMinAgo = new Date(Date.now() - 15 * 60 * 1000).toISOString();

  const [{ count: totalPlayers }, { count: onlinePlayers }, { data: world }] = await Promise.all([
    supabase.from('players').select('*', { count: 'exact', head: true }),
    supabase.from('players').select('*', { count: 'exact', head: true }).gte('last_active', fifteenMinAgo),
    supabase.from('world_settings').select('*').eq('id', 1).single()
  ]);

  res.json({
    totalPlayers: totalPlayers || 0,
    onlinePlayers: onlinePlayers || 0,
    happyHour: Boolean(world?.happy_hour),
    announcement: world?.announcement || ''
  });
});

// Registrácia nového hráča
app.post('/api/register', async (req, res) => {
  const username = String(req.body.username || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  if (username.length < 3 || username.length > 20) {
    return res.status(400).json({ error: 'Herné meno musí mať 3 až 20 znakov.' });
  }
  if (!email.includes('@')) {
    return res.status(400).json({ error: 'Zadaj platný e-mail.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Heslo musí mať aspoň 6 znakov.' });
  }

  const { data: existing } = await supabase
    .from('players')
    .select('id')
    .or(`username.ilike.${username},email.eq.${email}`)
    .limit(1);

  if (existing && existing.length > 0) {
    return res.status(409).json({ error: 'Také meno alebo e-mail už v podsvetí existuje.' });
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const { data: created, error } = await supabase
    .from('players')
    .insert({
      username,
      email,
      password_hash: passwordHash,
      role: 'player'
    })
    .select('*')
    .single();

  if (error) {
    return res.status(500).json({ error: 'Nepodarilo sa vytvoriť účet.' });
  }

  const token = jwt.sign({ userId: created.id }, JWT_SECRET, { expiresIn: '14d' });
  res.json({ token, player: formatPlayer(created) });
});

// Prihlásenie podľa mena alebo e-mailu
app.post('/api/login', async (req, res) => {
  const login = String(req.body.login || '').trim();
  const password = String(req.body.password || '');
  const remember14d = Boolean(req.body.remember);

  if (!login || !password) {
    return res.status(400).json({ error: 'Vyplň meno/e-mail aj heslo.' });
  }

  const { data: player, error } = await supabase
    .from('players')
    .select('*')
    .or(`username.ilike.${login},email.eq.${login.toLowerCase()}`)
    .single();

  if (error || !player) {
    return res.status(401).json({ error: 'Nesprávne prihlasovacie údaje.' });
  }

  const valid = await bcrypt.compare(password, player.password_hash);
  if (!valid) {
    return res.status(401).json({ error: 'Nesprávne prihlasovacie údaje.' });
  }

  await supabase
    .from('players')
    .update({ last_active: new Date().toISOString() })
    .eq('id', player.id);

  const token = jwt.sign({ userId: player.id }, JWT_SECRET, {
    expiresIn: remember14d ? '14d' : '24h'
  });

  res.json({ token, player: formatPlayer(player) });
});

// Načítanie aktuálneho profilu
app.get('/api/me', authMiddleware, async (req, res) => {
  const { data: player, error } = await supabase
    .from('players')
    .select('*')
    .eq('id', req.userId)
    .single();

  if (error || !player) return res.status(404).json({ error: 'Hráč sa nenašiel.' });

  await supabase
    .from('players')
    .update({ last_active: new Date().toISOString() })
    .eq('id', player.id);

  res.json({ player: formatPlayer(player) });
});

// Vykonanie zločinu
app.post('/api/crime', authMiddleware, async (req, res) => {
  const crimes = {
    pocket: { name: 'Vrecková krádež', energy: 10, minCash: 60, maxCash: 150, respect: 8, failChance: 0.2, jailSec: 15 },
    car: { name: 'Krádež auta', energy: 25, minCash: 280, maxCash: 650, respect: 22, failChance: 0.35, jailSec: 30 },
    bank: { name: 'Prepad banky', energy: 50, minCash: 1400, maxCash: 3200, respect: 60, failChance: 0.5, jailSec: 60 }
  };

  const crime = crimes[req.body.type];
  if (!crime) return res.status(400).json({ error: 'Neznámy zločin.' });

  const { data: player } = await supabase
    .from('players')
    .select('*')
    .eq('id', req.userId)
    .single();

  if (!player) return res.status(404).json({ error: 'Hráč neexistuje.' });

  const now = Date.now();
  if (player.jail_until && new Date(player.jail_until).getTime() > now) {
    const left = Math.ceil((new Date(player.jail_until).getTime() - now) / 1000);
    return res.status(400).json({ error: `Sedíš v base! Zostáva ešte ${left} s.` });
  }

  if (player.energy < crime.energy) {
    return res.status(400).json({ error: 'Nemáš dosť energie na túto akciu.' });
  }

  const { data: world } = await supabase
    .from('world_settings')
    .select('happy_hour')
    .eq('id', 1)
    .single();

  const multiplier = world?.happy_hour ? 2 : 1;
  const newEnergy = player.energy - crime.energy;
  const weaponBonus = Math.min(0.15, (player.weapon_power - 1) * 0.01);
  const actualFailChance = Math.max(0.05, crime.failChance - weaponBonus);

  const failed = Math.random() < actualFailChance;

  if (failed) {
    const jailUntil = new Date(now + crime.jailSec * 1000).toISOString();
    const { data: updated } = await supabase
      .from('players')
      .update({
        energy: newEnergy,
        jail_until: jailUntil,
        last_active: new Date().toISOString()
      })
      .eq('id', player.id)
      .select('*')
      .single();

    return res.json({
      success: false,
      message: `Chytili ťa policajti pri akcii „${crime.name}“! Končíš v base na ${crime.jailSec} s.`,
      player: formatPlayer(updated)
    });
  }

  const rawCash = Math.floor(Math.random() * (crime.maxCash - crime.minCash + 1)) + crime.minCash;
  const gainedCash = rawCash * multiplier;
  const gainedRespect = crime.respect * multiplier;

  const { data: updated } = await supabase
    .from('players')
    .update({
      energy: newEnergy,
      cash: Number(player.cash) + gainedCash,
      respect: Number(player.respect) + gainedRespect,
      last_active: new Date().toISOString()
    })
    .eq('id', player.id)
    .select('*')
    .single();

  res.json({
    success: true,
    message: `Akcia „${crime.name}“ vyšla! Získal si $${gainedCash} a +${gainedRespect} rešpektu.`,
    player: formatPlayer(updated)
  });
});

// Admin akcia: pripísanie hotovosti
app.post('/api/admin/give-cash', authMiddleware, requireAdmin, async (req, res) => {
  const targetUsername = String(req.body.username || '').trim();
  const amount = Number(req.body.amount);

  if (!targetUsername || !Number.isFinite(amount) || amount <= 0 || amount > 10000000) {
    return res.status(400).json({ error: 'Zadaj platné meno hráča a kladnú sumu.' });
  }

  const { data: target } = await supabase
    .from('players')
    .select('id, username, cash')
    .ilike('username', targetUsername)
    .single();

  if (!target) return res.status(404).json({ error: 'Cieľový hráč neexistuje.' });

  const newCash = Number(target.cash) + amount;
  await supabase.from('players').update({ cash: newCash }).eq('id', target.id);

  res.json({ message: `Hráčovi ${target.username} bolo pripísaných $${amount}.` });
});

app.listen(PORT, () => {
  console.log(`Server beží na porte ${PORT}`);
});
