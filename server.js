
const express = require("express");
const http = require("http");
const path = require("path");
const session = require("express-session");
const SQLiteStore = require("better-sqlite3");
const bcrypt = require("bcryptjs");
const { Server } = require("socket.io");

const app = express();
app.set("trust proxy", 1);

const server = http.createServer(app);
const io = new Server(server);
const db = new SQLiteStore(process.env.DB_PATH || "mafia-empire.db");

db.pragma("journal_mode = WAL");

db.exec(`
CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 username TEXT UNIQUE NOT NULL,
 password_hash TEXT NOT NULL,
 cash INTEGER NOT NULL DEFAULT 2500,
 bank INTEGER NOT NULL DEFAULT 0,
 level INTEGER NOT NULL DEFAULT 1,
 xp INTEGER NOT NULL DEFAULT 0,
 energy INTEGER NOT NULL DEFAULT 100,
 wanted INTEGER NOT NULL DEFAULT 0,
 jail_until INTEGER NOT NULL DEFAULT 0,
 created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS messages (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 username TEXT NOT NULL,
 message TEXT NOT NULL,
 created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS gangs (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 name TEXT UNIQUE NOT NULL,
 leader_id INTEGER NOT NULL,
 created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS gang_members (
 user_id INTEGER PRIMARY KEY,
 gang_id INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_logs (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 owner_id INTEGER NOT NULL,
 target_id INTEGER NOT NULL,
 action TEXT NOT NULL,
 details TEXT NOT NULL,
 created_at INTEGER NOT NULL
);
`);

function ensureColumn(table, column, definition) {
 const columns = db.prepare(`PRAGMA table_info(${table})`).all();
 if (!columns.some(c => c.name === column)) {
  db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
 }
}

// Bezpečné doplnenie nových polí do existujúcej databázy.
ensureColumn("users", "role", "TEXT NOT NULL DEFAULT 'PLAYER'");
ensureColumn("users", "credits", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("users", "strength", "INTEGER NOT NULL DEFAULT 10");
ensureColumn("users", "health", "INTEGER NOT NULL DEFAULT 100");
ensureColumn("users", "ammo", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("users", "rank", "TEXT NOT NULL DEFAULT 'Nováčik'");
ensureColumn("users", "vip", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("users", "is_banned", "INTEGER NOT NULL DEFAULT 0");

const sessionMiddleware = session({
 secret: process.env.SESSION_SECRET || "CHANGE-THIS-SESSION-SECRET-IN-RENDER",
 resave: false,
 saveUninitialized: false,
 cookie: {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  maxAge: 7 * 24 * 60 * 60 * 1000
 }
});

app.use(sessionMiddleware);
app.use(express.json({ limit: "20kb" }));
app.use(express.static(path.join(__dirname, "public")));
io.engine.use(sessionMiddleware);

function getPlayer(id) {
 return db.prepare(`
  SELECT id, username, cash, bank, level, xp, wanted,
   jail_until, role, credits, strength, health, ammo,
   rank, vip, is_banned
  FROM users WHERE id = ?
 `).get(id);
}

function requireLogin(req, res, next) {
 if (!req.session.userId) {
  return res.status(401).json({ error: "Najprv sa prihlás." });
 }
 next();
}

function requireOwner(req, res, next) {
 const user = db.prepare(
  "SELECT role FROM users WHERE id = ?"
 ).get(req.session.userId);

 if (!user || user.role !== "OWNER") {
  return res.status(403).json({
   error: "Na túto funkciu nemáš oprávnenie."
  });
 }
 next();
}

function addXP(id, amount) {
 const user = db.prepare(
  "SELECT xp, level FROM users WHERE id = ?"
 ).get(id);

 if (!user) return;

 let xp = user.xp + amount;
 let level = user.level;

 while (xp >= level * 100) {
  xp -= level * 100;
  level++;
 }

 db.prepare(
  "UPDATE users SET xp = ?, level = ? WHERE id = ?"
 ).run(xp, level, id);
}

// Vytvorenie majiteľského účtu z Render Environment.
// Heslo sa nikdy nevypisuje do logov.
async function setupOwner() {
 const password = process.env.OWNER_PASSWORD;

 if (!password || password.length < 12) {
  console.error("CHÝBA OWNER_PASSWORD alebo má menej ako 12 znakov. Účet Fero nebol vytvorený.");
  return;
 }

 const existing = db.prepare(
  "SELECT id, role FROM users WHERE username = ? COLLATE NOCASE"
 ).get("Fero");

 if (existing) {
  if (existing.role !== "OWNER") {
   console.error("Účet Fero už existuje, ale nie je OWNER. Automaticky ho nepreberám.");
  } else {
   console.log("Majiteľský účet Fero je pripravený.");
  }
  return;
 }

 const hash = await bcrypt.hash(password, 12);

 db.prepare(`
  INSERT INTO users
   (username, password_hash, role, rank, created_at)
  VALUES ('Fero', ?, 'OWNER', 'Majiteľ', ?)
 `).run(hash, Date.now());

 console.log("Majiteľský účet Fero bol vytvorený.");
}

app.post("/api/register", async (req, res) => {
 try {
  const username = String(req.body.username || "").trim();
  const password = String(req.body.password || "");

  if (!/^[a-zA-Z0-9_]{3,18}$/.test(username)) {
   return res.status(400).json({
    error: "Meno musí mať 3 až 18 znakov."
   });
  }

  if (username.toLowerCase() === "fero") {
   return res.status(403).json({
    error: "Toto používateľské meno je rezervované."
   });
  }

  if (password.length < 6 || password.length > 100) {
   return res.status(400).json({
    error: "Heslo musí mať 6 až 100 znakov."
   });
  }

  const hash = await bcrypt.hash(password, 12);

  const result = db.prepare(`
   INSERT INTO users (username, password_hash, created_at)
   VALUES (?, ?, ?)
  `).run(username, hash, Date.now());

  const userId = Number(result.lastInsertRowid);

  req.session.regenerate(err => {
   if (err) {
    console.error(err);
    return res.status(500).json({ error: "Session sa nepodarilo vytvoriť." });
   }

   req.session.userId = userId;
   req.session.save(saveErr => {
    if (saveErr) {
     console.error(saveErr);
     return res.status(500).json({ error: "Prihlásenie sa nepodarilo." });
    }
    res.json({ player: getPlayer(userId) });
   });
  });
 } catch (error) {
  if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
   return res.status(409).json({ error: "Toto meno už existuje." });
  }
  console.error(error);
  res.status(500).json({ error: "Registrácia zlyhala." });
 }
});

app.post("/api/login", async (req, res) => {
 try {
  const username = String(req.body.username || "").trim();
  const password = String(req.body.password || "");

  const user = db.prepare(
   "SELECT * FROM users WHERE username = ? COLLATE NOCASE"
  ).get(username);

  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
   return res.status(401).json({ error: "Nesprávne meno alebo heslo." });
  }

  if (user.is_banned) {
   return res.status(403).json({ error: "Tento účet je zablokovaný." });
  }

  req.session.regenerate(err => {
   if (err) {
    console.error(err);
    return res.status(500).json({ error: "Prihlásenie zlyhalo." });
   }

   req.session.userId = user.id;
   req.session.save(saveErr => {
    if (saveErr) {
     console.error(saveErr);
     return res.status(500).json({ error: "Prihlásenie zlyhalo." });
    }
    res.json({ player: getPlayer(user.id) });
   });
  });
 } catch (error) {
  console.error(error);
  res.status(500).json({ error: "Prihlásenie zlyhalo." });
 }
});

app.post("/api/logout", requireLogin, (req, res) => {
 req.session.destroy(() => {
  res.clearCookie("connect.sid");
  res.json({ ok: true });
 });
});

app.get("/api/me", requireLogin, (req, res) => {
 const player = getPlayer(req.session.userId);
 if (!player) return res.status(404).json({ error: "Hráč sa nenašiel." });
 res.json({ player });
});

app.get("/api/leaderboard", (req, res) => {
 const players = db.prepare(`
  SELECT username, level, xp
  FROM users
  WHERE is_banned = 0
  ORDER BY level DESC, xp DESC
  LIMIT 20
 `).all();

 res.json({ players });
});

app.post("/api/action/mission", requireLogin, (req, res) => {
 const id = req.session.userId;
 const user = getPlayer(id);

 if (!user) return res.status(404).json({ error: "Hráč sa nenašiel." });

 if (user.jail_until > Date.now()) {
  return res.status(400).json({ error: "Si vo väzení." });
 }

 const reward = 300 + Math.floor(Math.random() * 401);

 db.prepare(`
  UPDATE users
  SET cash = cash + ?, wanted = MIN(100, wanted + 5)
  WHERE id = ?
 `).run(reward, id);

 addXP(id, 20);

 res.json({
  player: getPlayer(id),
  result: `Misia úspešná! Získal si ${reward} € a 20 XP.`
 });
});

app.post("/api/action/jail", requireLogin, (req, res) => {
 const id = req.session.userId;
 const user = getPlayer(id);

 if (!user) return res.status(404).json({ error: "Hráč sa nenašiel." });

 if (user.jail_until > Date.now()) {
  return res.status(400).json({ error: "Už si vo väzení." });
 }

 const success = Math.random() < 0.65;

 if (success) {
  db.prepare(`
   UPDATE users SET wanted = MAX(0, wanted - 20)
   WHERE id = ?
  `).run(id);
  addXP(id, 25);
 } else {
  db.prepare(`
   UPDATE users
   SET jail_until = ?, wanted = MIN(100, wanted + 15)
   WHERE id = ?
  `).run(Date.now() + 60000, id);
 }

 res.json({
  player: getPlayer(id),
  result: success
   ? "Podarilo sa ti uniknúť!"
   : "Neúspech! Polícia ťa chytila na 60 sekúnd."
 });
});

app.post("/api/bank", requireLogin, (req, res) => {
 const id = req.session.userId;
 const direction = req.body.direction;
 const amount = Math.floor(Number(req.body.amount));

 if (!["deposit", "withdraw"].includes(direction)) {
  return res.status(400).json({ error: "Neplatná transakcia." });
 }

 if (!Number.isSafeInteger(amount) || amount < 1 || amount > 100000000) {
  return res.status(400).json({ error: "Neplatná suma." });
 }

 const user = getPlayer(id);
 if (!user) return res.status(404).json({ error: "Hráč sa nenašiel." });

 if (direction === "deposit") {
  if (user.cash < amount) {
   return res.status(400).json({ error: "Nemáš dosť hotovosti." });
  }

  db.prepare(`
   UPDATE users SET cash = cash - ?, bank = bank + ?
   WHERE id = ?
  `).run(amount, amount, id);
 } else {
  if (user.bank < amount) {
   return res.status(400).json({ error: "Nemáš dosť peňazí v banke." });
  }

  db.prepare(`
   UPDATE users SET bank = bank - ?, cash = cash + ?
   WHERE id = ?
  `).run(amount, amount, id);
 }

 res.json({ player: getPlayer(id) });
});

// MAJITEĽSKÝ PANEL: zoznam hráčov.
app.get("/api/admin/players", requireLogin, requireOwner, (req, res) => {
 const players = db.prepare(`
  SELECT id, username, cash, bank, credits, level, xp,
   strength, health, ammo, rank, vip, role, is_banned
  FROM users
  ORDER BY id DESC
 `).all();

 res.json({ players });
});

// MAJITEĽSKÝ PANEL: úprava vlastností hráča.
app.post("/api/admin/player/:id", requireLogin, requireOwner, (req, res) => {
 const targetId = Number(req.params.id);

 if (!Number.isSafeInteger(targetId) || targetId < 1) {
  return res.status(400).json({ error: "Neplatné ID hráča." });
 }

 const target = db.prepare(
  "SELECT id, username, role FROM users WHERE id = ?"
 ).get(targetId);

 if (!target) {
  return res.status(404).json({ error: "Hráč sa nenašiel." });
 }

 if (target.role === "OWNER") {
  return res.status(403).json({
   error: "Majiteľský účet nemožno upravovať cez tento panel."
  });
 }

 const fields = {
  cash: { min: 0, max: 1000000000 },
  bank: { min: 0, max: 1000000000 },
  credits: { min: 0, max: 1000000000 },
  level: { min: 1, max: 100000 },
  xp: { min: 0, max: 1000000000 },
  strength: { min: 0, max: 1000000 },
  health: { min: 0, max: 1000000 },
  ammo: { min: 0, max: 1000000 },
  vip: { min: 0, max: 1 },
  is_banned: { min: 0, max: 1 }
 };

 const updates = [];
 const values = [];

 for (const [field, limits] of Object.entries(fields)) {
  if (req.body[field] === undefined) continue;

  const value = Number(req.body[field]);

  if (!Number.isSafeInteger(value) || value < limits.min || value > limits.max) {
   return res.status(400).json({ error: "Neplatná hodnota: " + field });
  }

  updates.push(`${field} = ?`);
  values.push(value);
 }

 if (req.body.rank !== undefined) {
  const rank = String(req.body.rank).trim();

  if (!rank || rank.length > 40) {
   return res.status(400).json({ error: "Neplatná hodnosť." });
  }

  updates.push("rank = ?");
  values.push(rank);
 }

 if (req.body.role !== undefined) {
  const role = String(req.body.role);

  if (!["PLAYER", "MODERATOR"].includes(role)) {
   return res.status(400).json({ error: "Neplatná rola." });
  }

  updates.push("role = ?");
  values.push(role);
 }

 if (!updates.length) {
  return res.status(400).json({ error: "Nezadali sa žiadne zmeny." });
 }

 values.push(targetId);

 db.prepare(`
  UPDATE users SET ${updates.join(", ")}
  WHERE id = ?
 `).run(...values);

 const details = JSON.stringify(req.body);

 db.prepare(`
  INSERT INTO admin_logs (owner_id, target_id, action, details, created_at)
  VALUES (?, ?, ?, ?, ?)
 `).run(req.session.userId, targetId, "Úprava hráča", details, Date.now());

 res.json({
  ok: true,
  player: getPlayer(targetId)
 });
});

// História zásahov majiteľa.
app.get("/api/admin/logs", requireLogin, requireOwner, (req, res) => {
 const logs = db.prepare(`
  SELECT admin_logs.*, 
   owner.username AS owner_name,
   target.username AS target_name
  FROM admin_logs
  LEFT JOIN users AS owner ON owner.id = admin_logs.owner_id
  LEFT JOIN users AS target ON target.id = admin_logs.target_id
  ORDER BY admin_logs.id DESC
  LIMIT 100
 `).all();

 res.json({ logs });
});

app.get("/api/chat", requireLogin, (req, res) => {
 const messages = db.prepare(`
  SELECT username, message, created_at
  FROM messages ORDER BY id DESC LIMIT 50
 `).all().reverse();

 res.json({ messages });
});

app.post("/api/chat", requireLogin, (req, res) => {
 const message = String(req.body.message || "").trim();

 if (!message || message.length > 300) {
  return res.status(400).json({
   error: "Správa musí mať 1 až 300 znakov."
  });
 }

 const user = getPlayer(req.session.userId);
 if (!user) return res.status(404).json({ error: "Hráč sa nenašiel." });

 const created_at = Date.now();

 db.prepare(`
  INSERT INTO messages (username, message, created_at)
  VALUES (?, ?, ?)
 `).run(user.username, message, created_at);

 io.emit("chat:message", {
  username: user.username,
  message,
  created_at
 });

 res.json({ ok: true });
});

io.on("connection", socket => {
 const userId = socket.request.session?.userId;
 if (!userId) return;
 socket.join("players");
});

app.get("/health", (req, res) => {
 res.json({ status: "ok" });
});

const PORT = process.env.PORT || 10000;

setupOwner()
 .catch(error => {
  console.error("Chyba pri príprave majiteľského účtu:", error);
 })
 .finally(() => {
  server.listen(PORT, "0.0.0.0", () => {
   console.log("Mafia Empire beží na porte " + PORT);
  });
 });
