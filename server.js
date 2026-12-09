
const express = require("express");
const http = require("http");
const path = require("path");
const session = require("express-session");
const Database = require("better-sqlite3");
const bcrypt = require("bcryptjs");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;
const OWNER_USERNAME = "Fero";
const OWNER_PASSWORD = Sabinov69;

const db = new Database(
  process.env.DB_PATH || path.join(__dirname, "mafia-empire.db")
);

db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

app.use(express.json({ limit: "20kb" }));
app.use(express.static(path.join(__dirname, "public")));

app.use(session({
  secret: process.env.SESSION_SECRET || "change-this-secret-before-deploy",
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 7 * 24 * 60 * 60 * 1000
  }
}));

// --------------------------------------------------
// DATABÁZA A MIGRÁCIE
// --------------------------------------------------

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    cash INTEGER DEFAULT 2500,
    bank INTEGER DEFAULT 0,
    level INTEGER DEFAULT 1,
    xp INTEGER DEFAULT 0,
    energy INTEGER DEFAULT 100,
    wanted INTEGER DEFAULT 0,
    jail_until INTEGER DEFAULT 0,
    created_at INTEGER DEFAULT (strftime('%s','now') * 1000)
  );

  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    username TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at INTEGER DEFAULT (strftime('%s','now') * 1000)
  );

  CREATE TABLE IF NOT EXISTS gangs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    owner_id INTEGER
  );

  CREATE TABLE IF NOT EXISTS gang_members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    gang_id INTEGER,
    user_id INTEGER
  );

  CREATE TABLE IF NOT EXISTS admin_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    admin_id INTEGER NOT NULL,
    player_id INTEGER NOT NULL,
    description TEXT NOT NULL,
    created_at INTEGER DEFAULT (strftime('%s','now') * 1000)
  );
`);

function addColumn(table, column, definition) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!columns.some(item => item.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

// Staršie účty dostanú nové herné údaje automaticky.
addColumn("users", "credits", "INTEGER DEFAULT 0");
addColumn("users", "strength", "INTEGER DEFAULT 10");
addColumn("users", "defense", "INTEGER DEFAULT 10");
addColumn("users", "health", "INTEGER DEFAULT 100");
addColumn("users", "rank", "TEXT DEFAULT 'Nováčik'");
addColumn("users", "country", "TEXT DEFAULT 'Nezaradený'");
addColumn("users", "role", "TEXT DEFAULT 'player'");
addColumn("users", "is_banned", "INTEGER DEFAULT 0");

// --------------------------------------------------
// MAJITEĽSKÝ ÚČET
// --------------------------------------------------

async function setupOwner() {
  if (!OWNER_PASSWORD || OWNER_PASSWORD.length < 10) {
    console.error(
      "OWNER_PASSWORD nie je nastavené alebo má menej než 10 znakov. Majiteľský účet nebol vytvorený."
    );
    return;
  }

  const existing = db.prepare(
    "SELECT * FROM users WHERE username = ? COLLATE NOCASE"
  ).get(OWNER_USERNAME);

  if (!existing) {
    const hash = await bcrypt.hash(OWNER_PASSWORD, 12);

    db.prepare(`
      INSERT INTO users
      (username, password_hash, role, cash, bank, credits, strength, defense, health, rank)
      VALUES (?, ?, 'owner', 2500, 0, 0, 10, 10, 100, 'Majiteľ')
    `).run(OWNER_USERNAME, hash);

    console.log("Majiteľský účet Fero bol vytvorený.");
    return;
  }

  // Existujúci účet Fero sa povýši iba vtedy,
  // ak sa zadané OWNER_PASSWORD zhoduje s jeho heslom.
  const passwordMatches = await bcrypt.compare(
    OWNER_PASSWORD,
    existing.password_hash
  );

  if (passwordMatches) {
    db.prepare("UPDATE users SET role = 'owner' WHERE id = ?")
      .run(existing.id);

    console.log("Majiteľské oprávnenia účtu Fero boli aktivované.");
  } else {
    console.error(
      "Účet Fero už existuje, ale OWNER_PASSWORD sa nezhoduje. Oprávnenia neboli zmenené."
    );
  }
}

// --------------------------------------------------
// POMOCNÉ FUNKCIE
// --------------------------------------------------

function getPlayer(id) {
  return db.prepare(`
    SELECT
      id, username, cash, bank, level, xp,
      wanted, jail_until, credits, strength,
      defense, health, rank, country, role
    FROM users
    WHERE id = ?
  `).get(id);
}

function publicPlayer(player) {
  if (!player) return null;

  return {
    ...player,
    is_owner: player.role === "owner"
  };
}

function requireLogin(req, res, next) {
  if (!req.session.userId) {
    return res.status(401).json({ error: "Najskôr sa prihlás." });
  }

  const user = db.prepare(
    "SELECT id, is_banned FROM users WHERE id = ?"
  ).get(req.session.userId);

  if (!user || user.is_banned) {
    req.session.destroy(() => {});
    return res.status(401).json({ error: "Prístup zamietnutý." });
  }

  next();
}

function requireOwner(req, res, next) {
  const user = db.prepare(
    "SELECT role FROM users WHERE id = ?"
  ).get(req.session.userId);

  if (!user || user.role !== "owner") {
    return res.status(403).json({
      error: "Túto funkciu môže používať iba majiteľ hry."
    });
  }

  next();
}

function validNumber(value, min = 0, max = 1000000000) {
  return Number.isSafeInteger(Number(value)) &&
    Number(value) >= min &&
    Number(value) <= max;
}

function addXP(userId, amount) {
  db.prepare(
    "UPDATE users SET xp = xp + ? WHERE id = ?"
  ).run(amount, userId);
}

// --------------------------------------------------
// REGISTRÁCIA
// --------------------------------------------------

app.post("/api/register", async (req, res) => {
  try {
    const username = String(req.body.username || "").trim();
    const password = String(req.body.password || "");

    if (!/^[a-zA-Z0-9_]{3,18}$/.test(username)) {
      return res.status(400).json({
        error: "Meno musí mať 3 až 18 znakov. Použi písmená, čísla alebo podčiarkovník."
      });
    }

    if (username.toLowerCase() === OWNER_USERNAME.toLowerCase()) {
      return res.status(403).json({
        error: "Toto používateľské meno je rezervované."
      });
    }

    if (password.length < 6 || password.length > 100) {
      return res.status(400).json({
        error: "Heslo musí mať aspoň 6 znakov."
      });
    }

    const existing = db.prepare(
      "SELECT id FROM users WHERE username = ? COLLATE NOCASE"
    ).get(username);

    if (existing) {
      return res.status(409).json({
        error: "Toto meno už existuje."
      });
    }

    const hash = await bcrypt.hash(password, 12);

    const result = db.prepare(`
      INSERT INTO users (username, password_hash)
      VALUES (?, ?)
    `).run(username, hash);

    req.session.userId = result.lastInsertRowid;

    res.json({
      player: publicPlayer(getPlayer(result.lastInsertRowid))
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Registrácia sa nepodarila." });
  }
});

// --------------------------------------------------
// PRIHLÁSENIE
// --------------------------------------------------

app.post("/api/login", async (req, res) => {
  try {
    const username = String(req.body.username || "").trim();
    const password = String(req.body.password || "");

    const user = db.prepare(
      "SELECT * FROM users WHERE username = ? COLLATE NOCASE"
    ).get(username);

    if (!user || user.is_banned || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({
        error: "Nesprávne meno alebo heslo."
      });
    }

    req.session.regenerate(error => {
      if (error) {
        return res.status(500).json({ error: "Prihlásenie sa nepodarilo." });
      }

      req.session.userId = user.id;

      res.json({
        player: publicPlayer(getPlayer(user.id))
      });
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Prihlásenie sa nepodarilo." });
  }
});

// --------------------------------------------------
// ODHLÁSENIE A PROFIL
// --------------------------------------------------

app.post("/api/logout", (req, res) => {
  req.session.destroy(() => {
    res.clearCookie("connect.sid");
    res.json({ success: true });
  });
});

app.get("/api/me", requireLogin, (req, res) => {
  res.json({
    player: publicPlayer(getPlayer(req.session.userId))
  });
});

// --------------------------------------------------
// REBRÍČEK
// --------------------------------------------------

app.get("/api/leaderboard", requireLogin, (req, res) => {
  const players = db.prepare(`
    SELECT username, level, xp, rank
    FROM users
    WHERE is_banned = 0
    ORDER BY level DESC, xp DESC
    LIMIT 30
  `).all();

  res.json({ players });
});

// --------------------------------------------------
// MISIE - BEZ ENERGIE
// --------------------------------------------------

app.post("/api/action/mission", requireLogin, (req, res) => {
  const user = getPlayer(req.session.userId);

  if (user.jail_until > Date.now()) {
    return res.status(400).json({ error: "Momentálne si vo väzení." });
  }

  const reward = Math.floor(Math.random() * 401) + 300;

  db.prepare(`
    UPDATE users
    SET cash = cash + ?,
        wanted = MIN(wanted + 5, 100),
        xp = xp + 20
    WHERE id = ?
  `).run(reward, user.id);

  res.json({
    result: `Misia dokončená! Získal si ${reward} € a 20 XP.`,
    player: publicPlayer(getPlayer(user.id))
  });
});

// --------------------------------------------------
// ÚTEK Z VÄZENIA
// --------------------------------------------------

app.post("/api/action/jail", requireLogin, (req, res) => {
  const user = getPlayer(req.session.userId);

  if (user.jail_until <= Date.now()) {
    return res.status(400).json({ error: "Nie si vo väzení." });
  }

  if (Math.random() < 0.65) {
    db.prepare(`
      UPDATE users
      SET wanted = MAX(wanted - 20, 0),
          jail_until = 0,
          xp = xp + 25
      WHERE id = ?
    `).run(user.id);

    return res.json({
      result: "Útek sa podaril! Získal si 25 XP.",
      player: publicPlayer(getPlayer(user.id))
    });
  }

  db.prepare(`
    UPDATE users
    SET jail_until = ?,
        wanted = MIN(wanted + 15, 100)
    WHERE id = ?
  `).run(Date.now() + 60000, user.id);

  res.json({
    result: "Útek sa nepodaril. Vo väzení zostávaš dlhšie.",
    player: publicPlayer(getPlayer(user.id))
  });
});

// --------------------------------------------------
// BANKA
// --------------------------------------------------

app.post("/api/bank", requireLogin, (req, res) => {
  const direction = req.body.direction;
  const amount = Number(req.body.amount);

  if (!validNumber(amount, 1, 100000000)) {
    return res.status(400).json({ error: "Neplatná suma." });
  }

  const user = getPlayer(req.session.userId);

  if (direction === "deposit") {
    if (user.cash < amount) {
      return res.status(400).json({ error: "Nemáš dostatok hotovosti." });
    }

    db.prepare(`
      UPDATE users SET cash = cash - ?, bank = bank + ? WHERE id = ?
    `).run(amount, amount, user.id);

  } else if (direction === "withdraw") {
    if (user.bank < amount) {
      return res.status(400).json({ error: "V banke nemáš dostatok peňazí." });
    }

    db.prepare(`
      UPDATE users SET bank = bank - ?, cash = cash + ? WHERE id = ?
    `).run(amount, amount, user.id);

  } else {
    return res.status(400).json({ error: "Neplatný typ transakcie." });
  }

  res.json({
    player: publicPlayer(getPlayer(user.id))
  });
});

// --------------------------------------------------
// CHAT
// --------------------------------------------------

app.get("/api/chat", requireLogin, (req, res) => {
  const messages = db.prepare(`
    SELECT username, message, created_at
    FROM messages
    ORDER BY id DESC
    LIMIT 50
  `).all().reverse();

  res.json({ messages });
});

app.post("/api/chat", requireLogin, (req, res) => {
  const message = String(req.body.message || "").trim();

  if (!message || message.length > 300) {
    return res.status(400).json({ error: "Správa musí mať 1 až 300 znakov." });
  }

  const user = getPlayer(req.session.userId);
  const createdAt = Date.now();

  db.prepare(`
    INSERT INTO messages (user_id, username, message, created_at)
    VALUES (?, ?, ?, ?)
  `).run(user.id, user.username, message, createdAt);

  io.emit("chat:message", {
    username: user.username,
    message,
    created_at: createdAt
  });

  res.json({ success: true });
});

// --------------------------------------------------
// OWNER API - ZOZNAM HRÁČOV
// --------------------------------------------------

app.get("/api/admin/players", requireLogin, requireOwner, (req, res) => {
  const players = db.prepare(`
    SELECT
      id, username, cash, bank, credits, level, xp,
      strength, defense, health, rank, country, role, is_banned
    FROM users
    ORDER BY id ASC
  `).all();

  res.json({ players });
});

// --------------------------------------------------
// OWNER API - ÚPRAVA HRÁČA
// --------------------------------------------------

app.post("/api/admin/player/update", requireLogin, requireOwner, (req, res) => {
  const data = req.body;
  const playerId = Number(data.playerId);

  if (!validNumber(playerId, 1, 2147483647)) {
    return res.status(400).json({ error: "Neplatný hráč." });
  }

  const target = db.prepare(
    "SELECT * FROM users WHERE id = ?"
  ).get(playerId);

  if (!target) {
    return res.status(404).json({ error: "Hráč neexistuje." });
  }

  const fields = {
    cash: ["cash", 0, 1000000000],
    bank: ["bank", 0, 1000000000],
    credits: ["credits", 0, 1000000000],
    level: ["level", 1, 100000],
    xp: ["xp", 0, 1000000000],
    strength: ["strength", 0, 1000000],
    defense: ["defense", 0, 1000000],
    health: ["health", 0, 100],
  };

  const updates = [];
  const values = [];

  for (const [key, config] of Object.entries(fields)) {
    if (data[key] === undefined) continue;

    const [column, min, max] = config;

    if (!validNumber(data[key], min, max)) {
      return res.status(400).json({
        error: `Neplatná hodnota: ${key}`
      });
    }

    updates.push(`${column} = ?`);
    values.push(Number(data[key]));
  }

  if (data.rank !== undefined) {
    const rank = String(data.rank).trim();

    if (!rank || rank.length > 40) {
      return res.status(400).json({ error: "Neplatná hodnosť." });
    }

    updates.push("rank = ?");
    values.push(rank);
  }

  if (data.country !== undefined) {
    const country = String(data.country).trim();

    if (country.length > 40) {
      return res.status(400).json({ error: "Neplatná krajina." });
    }

    updates.push("country = ?");
    values.push(country);
  }

  if (data.is_banned !== undefined) {
    if (target.role === "owner") {
      return res.status(403).json({
        error: "Majiteľský účet nemožno zablokovať týmto panelom."
      });
    }

    updates.push("is_banned = ?");
    values.push(data.is_banned ? 1 : 0);
  }

  if (!updates.length) {
    return res.status(400).json({ error: "Nebola zadaná žiadna zmena." });
  }

  values.push(playerId);

  const transaction = db.transaction(() => {
    db.prepare(`
      UPDATE users SET ${updates.join(", ")} WHERE id = ?
    `).run(...values);

    const description = JSON.stringify(
      Object.keys(data).filter(key => key !== "playerId")
    );

    db.prepare(`
      INSERT INTO admin_logs (admin_id, player_id, description)
      VALUES (?, ?, ?)
    `).run(req.session.userId, playerId, description);
  });

  transaction();

  res.json({
    success: true,
    player: publicPlayer(getPlayer(playerId))
  });
});

// --------------------------------------------------
// HISTÓRIA ADMINISTRÁTORSKÝCH ZMIEN
// --------------------------------------------------

app.get("/api/admin/logs", requireLogin, requireOwner, (req, res) => {
  const logs = db.prepare(`
    SELECT
      admin_logs.id,
      admin_logs.player_id,
      admin_logs.description,
      admin_logs.created_at,
      users.username
    FROM admin_logs
    LEFT JOIN users ON users.id = admin_logs.player_id
    ORDER BY admin_logs.id DESC
    LIMIT 100
  `).all();

  res.json({ logs });
});

// --------------------------------------------------
// ZDRAVOTNÝ TEST SERVERA
// --------------------------------------------------

app.get("/health", (req, res) => {
  res.json({ status: "ok", game: "Mafia Empire" });
});

// --------------------------------------------------
// SPUSTENIE
// --------------------------------------------------

async function start() {
  await setupOwner();

  server.listen(PORT, () => {
    console.log(`Mafia Empire beží na porte ${PORT}`);
  });
}

start().catch(error => {
  console.error("Server sa nepodarilo spustiť:", error);
  process.exit(1);
});
