const express = require("express");
const http = require("http");
const path = require("path");
const session = require("express-session");
const SQLiteStore = require("better-sqlite3");
const bcrypt = require("bcryptjs");
const { Server } = require("socket.io");

const app = express();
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
const sessionMiddleware = session({
 secret: process.env.SESSION_SECRET || "change-this-secret-before-deploy",
 resave: false, saveUninitialized: false,
 cookie: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 7*24*60*60*1000 }
});
app.use(sessionMiddleware);
app.use(express.json({limit:"20kb"}));
app.use(express.static(path.join(__dirname,"public")));

function userById(id) {
 return db.prepare("SELECT id, username, cash, bank, level, xp, energy, wanted, jail_until FROM users WHERE id=?").get(id);
}
function auth(req,res,next) {
 if (!req.session.userId) return res.status(401).json({error:"Najprv sa prihlás."});
 next();
}
function publicPlayer(u) {
 return {id:u.id,username:u.username,cash:u.cash,bank:u.bank,level:u.level,xp:u.xp,energy:u.energy,wanted:u.wanted,jail_until:u.jail_until};
}
app.post("/api/register", async (req,res) => {
 const username=String(req.body.username||"").trim();
 const password=String(req.body.password||"");
 if (!/^[A-Za-z0-9_]{3,18}$/.test(username)) return res.status(400).json({error:"Prezývka musí mať 3–18 znakov (písmená, čísla, _)."});
 if (password.length<8 || password.length>100) return res.status(400).json({error:"Heslo musí mať aspoň 8 znakov."});
 try {
  const hash=await bcrypt.hash(password,12);
  const info=db.prepare("INSERT INTO users(username,password_hash,created_at) VALUES(?,?,?)").run(username,hash,Date.now());
  req.session.userId=info.lastInsertRowid;
  res.json({player:publicPlayer(userById(req.session.userId))});
 } catch(e) { res.status(409).json({error:"Táto prezývka už existuje."}); }
});
app.post("/api/login", async (req,res) => {
 const username=String(req.body.username||"").trim();
 const password=String(req.body.password||"");
 const row=db.prepare("SELECT * FROM users WHERE username=?").get(username);
 if (!row || !(await bcrypt.compare(password,row.password_hash))) return res.status(401).json({error:"Nesprávna prezývka alebo heslo."});
 req.session.userId=row.id;
 res.json({player:publicPlayer(userById(row.id))});
});
app.post("/api/logout",auth,(req,res)=>req.session.destroy(()=>res.json({ok:true})));
app.get("/api/me",auth,(req,res)=>res.json({player:publicPlayer(userById(req.session.userId))}));
app.get("/api/leaderboard",(req,res)=>{
 const rows=db.prepare("SELECT username,level,xp,cash FROM users ORDER BY level DESC,xp DESC LIMIT 20").all();
 res.json({players:rows});
});
app.get("/api/chat",auth,(req,res)=>{
 const rows=db.prepare("SELECT username,message,created_at FROM messages ORDER BY id DESC LIMIT 40").all().reverse();
 res.json({messages:rows});
});
app.post("/api/chat",auth,(req,res)=>{
 const message=String(req.body.message||"").trim();
 if (!message || message.length>240) return res.status(400).json({error:"Správa musí mať 1–240 znakov."});
 const player=userById(req.session.userId);
 db.prepare("INSERT INTO messages(username,message,created_at) VALUES(?,?,?)").run(player.username,message,Date.now());
 const item={username:player.username,message,created_at:Date.now()};
 io.emit("chat:message",item);
 res.json({ok:true});
});
app.post("/api/action/mission",auth,(req,res)=>{
 const p=userById(req.session.userId), now=Date.now();
 if (p.jail_until>now) return res.status(400).json({error:"Si vo väzení. Najprv si odpykaj trest."});
 if (p.energy<20) return res.status(400).json({error:"Nemáš dosť energie. Vráť sa neskôr."});
 const reward=500+Math.floor(Math.random()*501), xp=35;
 db.prepare("UPDATE users SET cash=cash+?,xp=xp+?,energy=energy-20,wanted=MIN(100,wanted+8),level=1+CAST((xp+?)/250 AS INTEGER) WHERE id=?").run(reward,xp,xp,p.id);
 res.json({player:publicPlayer(userById(p.id)),result:`Akcia vyšla! Získal si $${reward} a ${xp} XP. Pozor, stúpla ti hľadanosť.`});
});
app.post("/api/bank",auth,(req,res)=>{
 const amount=Math.floor(Number(req.body.amount));
 const direction=req.body.direction;
 const p=userById(req.session.userId);
 if (!Number.isFinite(amount)||amount<1||amount>100000000) return res.status(400).json({error:"Neplatná suma."});
 if(direction==="deposit" && amount<=p.cash) db.prepare("UPDATE users SET cash=cash-?,bank=bank+? WHERE id=?").run(amount,amount,p.id);
 else if(direction==="withdraw" && amount<=p.bank) db.prepare("UPDATE users SET cash=cash+?,bank=bank-? WHERE id=?").run(amount,amount,p.id);
 else return res.status(400).json({error:"Na účte nemáš dostatok peňazí."});
 res.json({player:publicPlayer(userById(p.id))});
});
app.post("/api/action/jail",auth,(req,res)=>{
 const p=userById(req.session.userId);
 if(p.jail_until>Date.now()) return res.status(400).json({error:"Už si vo väzení."});
 if(p.wanted<20) return res.status(400).json({error:"Polícia ťa zatiaľ nehľadá dostatočne intenzívne."});
 const until=Date.now()+60*1000;
 db.prepare("UPDATE users SET jail_until=?,wanted=0 WHERE id=?").run(until,p.id);
 res.json({player:publicPlayer(userById(p.id)),result:"Polícia ťa chytila. Trest trvá 60 sekúnd (v testovacej verzii)."});
});
app.get("*",(req,res)=>res.sendFile(path.join(__dirname,"public","index.html")));

io.on("connection",socket=>{
 socket.on("chat:typing",name=>socket.broadcast.emit("chat:typing",String(name||"hráč").slice(0,18)));
});
const PORT=process.env.PORT||3000;
server.listen(PORT,()=>console.log(`Mafia Empire beží na http://localhost:${PORT}`));
