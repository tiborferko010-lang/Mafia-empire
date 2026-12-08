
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
`);


app.set("trust proxy", 1);

const server = http.createServer(app);
const io = new Server(server);
const db = new SQLiteStore(process.env.DB_PATH || "mafia-empire.db");

const sessionMiddleware = session({
 secret: process.env.SESSION_SECRET || "change-this-secret-before-deploy",
 resave: false,
 saveUninitialized: false,
 cookie: {
  httpOnly: true,
  sameSite: "lax",
  secure: true,
  maxAge: 7*24*60*60*1000
 }
});

app.use(sessionMiddleware);
app.use(express.json({limit:"20kb"}));
app.use(express.static(path.join(__dirname,"public")));

