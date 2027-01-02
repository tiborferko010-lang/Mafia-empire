let shootingSessionUntil=0,shootingScore=0,shootingTimerHandle=null,shootingMoveHandle=null,shootingFinished=false,shootingBusy=false;

let mode = "login";
let player = null;
let selectedPlayer = "";
let crimeReadyAt = 0;
let crimeCooldownTick = null;

const $ = id => document.getElementById(id);

const money = n =>
  Number(n || 0).toLocaleString("sk-SK", {
    maximumFractionDigits: 0
  }) + " €";

async function api(url, body) {
  const response = await fetch(url, {
    credentials: "same-origin",
    cache: "no-store",
    method: url.startsWith("/api/owner/") && ["/api/owner/player","/api/owner/staff","/api/owner/settings"].includes(url) ? "PATCH" : (body !== undefined ? "POST" : "GET"),
    headers: body !== undefined
      ? { "Content-Type": "application/json" }
      : {},
    body: body !== undefined ? JSON.stringify(body) : undefined
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "Nastala chyba.");
  }

  return data;
}

function toast(message) {
  const element = $("toast");
  if (!element) return;

  element.textContent = message;
  element.classList.add("show");

  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => {
    element.classList.remove("show");
  }, 2800);
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function setText(id, value) {
  const element = $(id);
  if (element) element.textContent = value;
}

const RANK_XP_THRESHOLDS = [0,100,350,1000,2500,5000,9000,15000,25000,40000,65000,95000,150000,220000,300000,400000,520000,650000,800000,1000000];

function renderGameStatus(p) {
  const xp = Math.max(0, Number(p.xp || 0));
  const index = RANK_XP_THRESHOLDS.reduce((current, threshold, i) => xp >= threshold ? i : current, 0);
  const currentXp = RANK_XP_THRESHOLDS[index] || 0;
  const nextXp = RANK_XP_THRESHOLDS[index + 1];
  const progress = nextXp ? Math.max(0, Math.min(100, (xp - currentXp) / (nextXp - currentXp) * 100)) : 100;
  const health = Math.max(0, Math.min(100, Number(p.health ?? 100)));
  setText("statusStrength", p.strength ?? 1);
  setText("statusCredits", Number(p.credits || 0).toLocaleString("sk-SK"));
  setText("statusRank", p.rank || "Nováčik");
  setText("statusHealth", health + " %");
  setText("statusCash", money(p.cash));
  setText("statusBank", money(p.bank));
  setText("statusCountry", p.country || "Nezaradený");
  setText("statusXpText", nextXp ? xp.toLocaleString("sk-SK") + " / " + nextXp.toLocaleString("sk-SK") + " XP" : xp.toLocaleString("sk-SK") + " XP · MAX");
  setText("statusXpPercent", Math.round(progress) + " %");
  const healthBar = $("statusHealthBar");
  const xpBar = $("statusXpBar");
  if (healthBar) healthBar.style.width = health + "%";
  if (xpBar) xpBar.style.width = progress + "%";
}

function render(p) {
  if (!p) return;
  const firstRender = $("game").hidden;

  player = p;
  renderGameStatus(p);

  $("auth").hidden = true;
  $("game").hidden = false;
  if ($("miniChat")) $("miniChat").hidden = false;
  if (firstRender) activatePage("timers");

  if ($("logout")) $("logout").hidden = false;

  $("welcomeName").innerHTML =
    'DON, <em>' + esc(p.username.toUpperCase()) + '</em>' + (p.is_vip ? ' <span class="vip-star" title="VIP účet">★</span>' : '') + (p.role && p.role !== 'player' ? ' <span class="role-tag role-' + esc(p.role) + '">' + esc(({owner:'MAJITEĽ',admin:'ADMIN',moderator:'MODERÁTOR',team:'TÍM'})[p.role] || 'HRÁČ') + '</span>' : '');

  setText("cash", money(p.cash));
  setText("bank", money(p.bank));
  setText("sideCash", money(p.cash));
  setText("sideBank", money(p.bank));

  setText("level", p.level ?? 1);
  setText("levelCard", p.level ?? 1);
  setText("xp", (p.xp ?? 0) + " XP");
  setText("respect", p.respect ?? 0);
  setText("boxingStrength", p.strength ?? 1);
  setText("profileStrength", p.strength ?? 1);
  setText("exchangeCredits", p.credits ?? 0);
  setText("wanted", (p.wanted ?? 0) + "%");
  setText("profileWanted", (p.wanted ?? 0) + " %");
  setText("profileHealth", (p.health ?? 100) + " %");
  setText("profileAttack", (p.strength ?? 1) + Number(p.weapon_power ?? 1) * 3);
  setText("profileDefense", (p.strength ?? 1) + Number(p.weapon_power ?? 1) * 4);
  setText("profileAmmo", p.ammo ?? 0);
  setText("profileVip", p.role === "owner" || Number(p.vip_until || 0) > Date.now() ? (p.role === "owner" ? "Áno · NAVŽDY ⭐" : "Áno · do " + new Date(Number(p.vip_until)).toLocaleString("sk-SK")) : "Nie");

  setText("credits", p.credits ?? 0);
  setText("playerRank", p.rank || "Nováčik");
  setText("playerCountry", p.country || "Nezaradený");

  const jail = $("jailStatus");

  if (jail) {
    jail.textContent = p.jail_until > Date.now()
      ? "Vo väzení do " +
        new Date(p.jail_until).toLocaleTimeString("sk-SK")
      : "";
  }

  // Majiteľský panel sa zobrazí iba na základe
  // oprávnenia potvrdeného serverom.
  const ownerPanel = $("ownerPanel");

  if (ownerPanel) {
    const isOwner = p.role === "owner" || p.is_owner === true;
    ownerPanel.hidden = !isOwner;
    const ownerNav = $("ownerNav");
    if (ownerNav) ownerNav.hidden = !isOwner;
  }

  loadPublicSiteContent();
  loadBoard();
  loadCars();
  loadCrimes();
  loadShop();
  loadProfile();
  loadBoxing();
  loadWorld();
  loadExchange();
  if (p.role === "owner" || p.is_owner === true) loadOwnerPlayers();
}

document.querySelectorAll(".tab").forEach(button => {
  button.onclick = () => {
    mode = button.dataset.mode;

    document.querySelectorAll(".tab").forEach(tab => {
      tab.classList.toggle("active", tab === button);
    });

    const registering = mode === "register";
    $("usernameLabel").firstChild.textContent = registering ? "MAFIÁNSKA PREZÝVKA" : "MAFIÁNSKE MENO ALEBO E-MAIL";
    $("emailLabel").hidden = !registering;
    $("confirmPasswordLabel").hidden = !registering;
    $("email").required = registering;
    $("confirmPassword").required = registering;
    $("password").setAttribute("autocomplete", registering ? "new-password" : "current-password");
    $("authSubmit").innerHTML = registering
      ? 'VYTVORIŤ ÚČET <span>↗</span>'
      : 'VSTÚPIŤ DO MESTA <span>↗</span>';
  };
});

$("authForm").onsubmit = async event => {
  event.preventDefault();
  $("authNotice").textContent = "";

  try {
    const password = $("password").value;
    if (mode === "register" && password !== $("confirmPassword").value) {
      throw new Error("Zadané heslá sa nezhodujú.");
    }
    const data = await api(
      "/api/" + (mode === "login" ? "login" : "register"),
      mode === "login"
        ? { identifier: $("username").value.trim(), password }
        : { username: $("username").value.trim(), email: $("email").value.trim(), password }
    );

    render(data.player);
    loadChat();
    loadMiniChat();
    startChatStream();
    toast("Vitaj v Nočnom podsvetí!");
  } catch (error) {
    $("authNotice").textContent = error.message;
  }
};


if ($("forgotPasswordButton")) $("forgotPasswordButton").onclick = () => {
  if (mode !== "login") {
    document.querySelector('[data-mode="login"]').click();
  }
  $("authForm").hidden = true;
  $("forgotPasswordForm").hidden = false;
  $("resetEmail").value = $("username").value.includes("@") ? $("username").value.trim() : "";
  $("forgotNotice").textContent = "";
};
if ($("backToLogin")) $("backToLogin").onclick = () => {
  $("forgotPasswordForm").hidden = true;
  $("authForm").hidden = false;
};
if ($("forgotPasswordForm")) $("forgotPasswordForm").onsubmit = async event => {
  event.preventDefault();
  $("forgotNotice").textContent = "Odosielam žiadosť…";
  try {
    const result = await api("/api/password-reset/request", { email: $("resetEmail").value.trim() });
    $("forgotNotice").textContent = result.message || "Ak účet existuje, odkaz bol odoslaný.";
  } catch (error) {
    $("forgotNotice").textContent = error.message;
  }
};
const resetTokenFromUrl = new URLSearchParams(location.search).get("reset");
if (resetTokenFromUrl) {
  $("authForm").hidden = true;
  $("forgotPasswordForm").hidden = true;
  $("newPasswordForm").hidden = false;
}
if ($("newPasswordForm")) $("newPasswordForm").onsubmit = async event => {
  event.preventDefault();
  $("newPasswordNotice").textContent = "";
  const password = $("newPassword").value;
  if (password !== $("newPasswordConfirm").value) {
    $("newPasswordNotice").textContent = "Zadané heslá sa nezhodujú.";
    return;
  }
  try {
    const result = await api("/api/password-reset/confirm", { token: resetTokenFromUrl, password });
    $("newPasswordNotice").textContent = result.message || "Heslo bolo zmenené.";
    if (result.success) {
      history.replaceState(null, "", "/");
      setTimeout(() => {
        $("newPasswordForm").hidden = true;
        $("authForm").hidden = false;
        $("username").value = $("resetEmail").value || "";
        $("password").value = "";
      }, 1800);
    }
  } catch (error) {
    $("newPasswordNotice").textContent = error.message;
  }
};

$("logout").onclick = async () => {
  try {
    await api("/api/logout", {});
  } catch (error) {
    console.error(error);
  }

  location.reload();
};

if ($("mission")) $("mission").onclick = async () => {
  try {
    const data = await api("/api/action/mission", {});
    render(data.player);
    toast(data.result || "Misia dokončená.");
  } catch (error) {
    toast(error.message);
  }
};

async function bank(direction) {
  const amount = $("amount").value;

  if (!amount || Number(amount) <= 0) {
    toast("Zadaj platnú sumu.");
    return;
  }

  try {
    const data = await api("/api/bank", {
      direction,
      amount
    });

    render(data.player);
    $("amount").value = "";
    toast("Banková transakcia prebehla úspešne.");
  } catch (error) {
    toast(error.message);
  }
}

$("deposit").onclick = () => bank("deposit");
$("withdraw").onclick = () => bank("withdraw");

$("jail").onclick = async () => {
  try {
    const data = await api("/api/action/jail", {});
    render(data.player);
    toast(data.result || "Akcia dokončená.");
  } catch (error) {
    toast(error.message);
  }
};

async function loadBoard() {
  try {
    const data = await api("/api/leaderboard");
    const board = $("leaderboard");

    if (!board) return;

    board.innerHTML = data.players.map((p, index) => `
      <div class="leader-row">
        <span class="rank">#${index + 1}</span>
        <button class="player-link role-text-${esc(p.role || 'player')}" data-player-profile="${esc(p.username)}" type="button">${esc(p.username)}${p.is_vip ? " ★" : ""}</button>
        <span>LVL ${esc(p.level)}</span>
        <span>${esc(p.xp)} XP</span>
      </div>
    `).join("") || "Zatiaľ tu nikto nie je.";

  } catch (error) {
    console.error("Rebríček sa nepodarilo načítať:", error);
  }
}

async function searchPlayers() {
  const q = $("playerSearchInput").value.trim();
  if (q.length < 2) { $("playerSearchResults").textContent = "Zadaj aspoň 2 znaky."; return; }
  try {
    const data = await api("/api/players/search?q=" + encodeURIComponent(q));
    $("playerSearchResults").innerHTML = (data.players || []).map(p =>
      '<div class="leader-row"><button class="player-link role-text-' + esc(p.role || 'player') + '" data-player-profile="' + esc(p.username) + '" type="button">' + esc(p.username) + (p.is_vip ? ' ★' : '') + '</button><span>' + esc(p.role || 'player') + '</span><span>LVL ' + esc(p.level || 1) + '</span><span>' + esc(p.xp || 0) + ' XP</span></div>'
    ).join("") || "Hráč sa nenašiel.";
  } catch(e) { $("playerSearchResults").textContent = e.message; }
}
if ($("playerSearchButton")) $("playerSearchButton").onclick = searchPlayers;
if ($("playerSearchInput")) $("playerSearchInput").addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();searchPlayers();}});

function addMessage(message, targetId = "messages") {
  const container = $(targetId);
  if (!container) return;

  const element = document.createElement("div");
  element.className = "message";
  if (message.id !== undefined && message.id !== null) element.dataset.messageId = String(message.id);

  const role = message.role || "player";
  const roleLabels = { owner: "MAJITEĽ", admin: "ADMIN", moderator: "MODERÁTOR", team: "TÍM" };
  const username = document.createElement("b");
  username.textContent = message.username;
  if (message.is_vip || role === "owner" || String(message.username).toLowerCase() === "sergio") {
    const star = document.createElement("span");
    star.className = "vip-star";
    star.textContent = " ★";
    star.title = "VIP účet";
    username.appendChild(star);
  }
  if (["owner", "admin", "moderator", "team"].includes(role)) {
    username.classList.add("chat-staff-name");
    const color = role === "owner" ? "#ff5757" : role === "admin" ? "#55d68b" : role === "moderator" ? "#65a9ff" : (/^#[0-9a-fA-F]{6}$/.test(message.staff_color || "") ? message.staff_color : "#d7b16c");
    username.style.color = color;
    const badge = document.createElement("small");
    badge.className = "chat-role-badge";
    badge.textContent = message.staff_title || roleLabels[role] || "TÍM";
    badge.style.color = color;
    badge.style.borderColor = color;
    element.append(username, badge);
  } else {
    element.append(username);
  }

  const content = document.createElement("span");
  content.textContent = message.message;

  const time = document.createElement("time");
  time.textContent = new Date(message.created_at).toLocaleTimeString(
    "sk-SK",
    { hour: "2-digit", minute: "2-digit" }
  );

  element.append(content, time);
  container.appendChild(element);

  container.scrollTop = container.scrollHeight;
}

async function loadChat() {
  try {
    const data = await api("/api/chat");
    const container = $("messages");
    if (!container) return;
    container.innerHTML = "";
    data.messages.forEach(message => addMessage(message, "messages"));
  } catch (error) {
    console.error("Chat sa nepodarilo načítať:", error);
  }
}
async function loadMiniChat() {
  try {
    const data = await api("/api/chat");
    const container = $("miniMessages");
    if (!container) return;
    container.innerHTML = "";
    (data.messages || []).slice(-30).forEach(message => addMessage(message, "miniMessages"));
  } catch (error) {
    console.error("Mini chat sa nepodarilo načítať:", error);
  }
}
if ($("miniChatForm")) $("miniChatForm").onsubmit = async event => {
  event.preventDefault();
  const input = $("miniChatInput");
  const message = input.value.trim();
  if (!message) return;
  try {
    await api("/api/chat", { message });
    input.value = "";
    if (!chatStream) { await loadMiniChat(); await loadChat(); }
  } catch (error) {
    toast(error.message);
  }
};

$("chatForm").onsubmit = async event => {
  event.preventDefault();

  const input = $("chatInput");
  const message = input.value.trim();

  if (!message) return;

  try {
    await api("/api/chat", { message });
    input.value = "";
  } catch (error) {
    toast(error.message);
  }
};

// Živý chat sa pripája až po overení prihlásenia, aby anonymní návštevníci
// nevytvárali opakované neautorizované EventSource požiadavky.
let chatStream = null;
let chatFallbackTimer = null;
function startChatStream() {
  if (!player || chatStream || chatFallbackTimer) return;
  if (typeof EventSource === "function") {
    chatStream = new EventSource("/api/chat/stream");
    chatStream.onmessage = event => {
      try {
        const message = JSON.parse(event.data);
        if (message?.type === "delete" && message.id !== undefined) {
          document.querySelectorAll('[data-message-id="' + String(message.id).replace(/["\\\\]/g, "") + '"]').forEach(el => el.remove());
          return;
        }
        addMessage(message, "messages");
        addMessage(message, "miniMessages");
      } catch (error) {
        console.error("Neplatná živá správa:", error);
      }
    };
    chatStream.onerror = () => {
      // EventSource sa automaticky znovu pripojí po krátkom výpadku.
    };
  } else {
    chatFallbackTimer = setInterval(() => {
      if (player) { loadChat(); loadMiniChat(); }
    }, 7000);
  }
}

api("/api/me")
  .then(data => {
    render(data.player);
    loadChat();
    loadMiniChat();
    startChatStream();
  })
  .catch(() => {
    // Hráč nie je prihlásený.
  });

// Herný prehľad zostáva aktuálny aj pri prepínaní medzi stránkami.
let gameStatusRefreshBusy = false;
setInterval(async () => {
  if (!player || $("game").hidden || gameStatusRefreshBusy) return;
  gameStatusRefreshBusy = true;
  try {
    const data = await api("/api/me");
    if (data.player) {
      player = data.player;
      renderGameStatus(data.player);
    }
  } catch (error) {
    // Pri dočasnom výpadku zostanú zobrazené posledné známe údaje.
  } finally {
    gameStatusRefreshBusy = false;
  }
}, 3000);




async function loadGarage(){
 try{const d=await api('/api/garage');const own=$('garageOwned'),market=$('garageMarket');if(!own||!market)return;
 own.innerHTML=d.cars.map(c=>'<article class="car-card"><div class="car-art">🚗</div><div class="car-info"><h4>'+esc(c.name)+'</h4><p>Stav vozidla: '+c.condition+' %</p>'+(c.listed_price?'<p>Vystavené za '+money(c.listed_price)+'</p><button data-garage-unlist="'+c.id+'" class="ghost">STIAHNUŤ Z TRHU</button>':'<button data-garage-list="'+c.id+'" class="ghost">PONÚKNUŤ NA TRHU</button>')+'<button data-garage-repair="'+c.id+'" class="primary">OPRAVIŤ</button></div></article>').join('')||'<p class="owner-help">Zatiaľ nemáš žiadne auto.</p>';
 market.innerHTML=d.market.map(c=>'<article class="car-card"><div class="car-art">🏎️</div><div class="car-info"><h4>'+esc(c.name)+'</h4><p>Predajca: '+esc(c.owner)+'</p><p>Stav: '+c.condition+' %</p><strong>'+money(c.listed_price)+'</strong><button class="primary" data-market-buy="'+c.id+'">KÚPIŤ OD HRÁČA</button></div></article>').join('')||'<p class="owner-help">Na trhu zatiaľ nie sú žiadne autá.</p>';
 }catch(e){$('garageOwned').textContent=e.message;}
}
for(const id of ['garageOwned','garageMarket'])if($(id))$(id).addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;try{let d;if(b.dataset.garageList){const price=prompt('Predajná cena v €:','15000');if(!price)return;d=await api('/api/garage/list',{car_id:b.dataset.garageList,price:Number(price)});}else if(b.dataset.garageUnlist)d=await api('/api/garage/unlist',{car_id:b.dataset.garageUnlist});else if(b.dataset.garageRepair)d=await api('/api/garage/repair',{car_id:b.dataset.garageRepair});else if(b.dataset.marketBuy)d=await api('/api/garage/buy-listing',{car_id:b.dataset.marketBuy});else return;if(d.player)render(d.player);toast(d.result);loadGarage();}catch(err){toast(err.message);}});
let race={active:false,distance:0,lane:0,speed:0,last:0,frame:0,started:0,track:1000,keys:{}};
const raceCanvas=$('raceCanvas'),raceCtx=raceCanvas?.getContext('2d');
function drawRace(){if(!raceCtx)return;const c=raceCanvas,w=c.width,h=c.height;raceCtx.clearRect(0,0,w,h);raceCtx.fillStyle='#18251c';raceCtx.fillRect(0,0,w,h);raceCtx.fillStyle='#343434';raceCtx.fillRect(130,0,460,h);raceCtx.strokeStyle='#eee';raceCtx.setLineDash([22,18]);raceCtx.lineWidth=4;for(let x of [280,440]){raceCtx.beginPath();raceCtx.moveTo(x,0);raceCtx.lineTo(x,h);raceCtx.stroke();}raceCtx.setLineDash([]);raceCtx.fillStyle='#e8bd68';raceCtx.fillRect(135,25,450,7);raceCtx.fillRect(135,h-32,450,7);raceCtx.fillStyle='#fff';raceCtx.font='bold 14px Arial';raceCtx.fillText('CIEĽ',340,18);const x=360+race.lane*75,y=h-62;raceCtx.fillStyle='#a92f2a';raceCtx.fillRect(x-19,y,38,58);raceCtx.fillStyle='#eee';raceCtx.fillRect(x-13,y+8,26,14);raceCtx.fillStyle='#111';raceCtx.fillRect(x-23,y+8,5,14);raceCtx.fillRect(x+18,y+8,5,14);raceCtx.fillRect(x-23,y+39,5,14);raceCtx.fillRect(x+18,y+39,5,14);raceCtx.fillStyle='#fff';raceCtx.font='14px Arial';raceCtx.fillText(Math.floor(race.distance)+' / '+race.track+' m',15,24);raceCtx.fillStyle='#e0b76c';raceCtx.fillRect(15,35,Math.min(690,race.distance/race.track*690),8);}
function raceLoop(t){if(!race.active)return;const dt=Math.min(.05,(t-race.last)/1000||.016);race.last=t;if(race.keys.ArrowUp)race.speed=Math.min(18,race.speed+dt*9);else race.speed=Math.max(3,race.speed-dt*3);if(race.keys.ArrowLeft)race.lane=Math.max(-2,race.lane-dt*2);if(race.keys.ArrowRight)race.lane=Math.min(2,race.lane+dt*2);race.distance+=race.speed*dt*4;drawRace();if(race.distance>=race.track){race.active=false;api('/api/racing/finish',{distance:race.distance}).then(d=>{render(d.player);$('raceStatus').textContent=d.result;loadTimers();loadGarage();}).catch(e=>$('raceStatus').textContent=e.message);return;}race.frame=requestAnimationFrame(raceLoop);}
if(raceCanvas){drawRace();window.addEventListener('keydown',e=>{if(race.active&&['ArrowUp','ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();race.keys[e.key]=true;}});window.addEventListener('keyup',e=>{race.keys[e.key]=false;});$('raceStart').onclick=async()=>{try{const d=await api('/api/racing/start',{});render(d.player);race={...race,active:true,distance:0,lane:0,speed:4,last:performance.now(),started:Date.now(),track:d.trackLength,keys:{}};$('raceStatus').textContent='Pretekáš! Šípky ← → a ↑';drawRace();race.frame=requestAnimationFrame(raceLoop);loadTimers();}catch(e){$('raceStatus').textContent=e.message;}};}

async function loadCars() {
 const box=$("carGrid");if(!box||!player)return;
 try {
  const data=await api("/api/car-thefts"),cooldown=Number(data.remaining||0);
  carTheftCooldownRemaining=cooldown;updateActionCooldownNotices();
  updatePlayerCarTheftButton();
  box.innerHTML=(data.thefts||[]).map(item=>'<article class="crime-card '+(item.unlocked?'':'locked')+'"><div class="crime-top"><span class="crime-symbol">🚗</span><span class="crime-risk">ÚSPECH '+esc(item.success_chance)+'%</span></div><span class="eyebrow">OD ÚROVNE '+esc(item.level)+'</span><h4>'+esc(item.name)+'</h4><p>'+esc(item.description)+'</p><div class="crime-reward"><span>MOŽNÁ ODMENA</span><b>'+money(item.rewardMin)+' – '+money(item.rewardMax)+'</b></div><div class="crime-reward"><span>ODOMKNUTIE</span><b>Úroveň '+esc(item.level)+'</b></div><button class="primary small" data-car-theft="'+esc(item.key)+'" '+(item.unlocked&&!item.in_jail&&cooldown<=0?'':'disabled')+'>'+(item.in_jail?'VO VÄZENÍ':!item.unlocked?'ZAMKNUTÉ':cooldown>0?'ČAKAJ '+formatCountdown(cooldown):'UKRADNÚŤ AUTO →')+'</button></article>').join("");
 } catch(error){box.textContent=error.message;}
}
if($("carGrid"))$("carGrid").addEventListener("click",async event=>{
 const key=event.target.closest("[data-car-theft]")?.dataset.carTheft;if(!key)return;event.target.disabled=true;
 try{const data=await api("/api/car-thefts/commit",{theft_key:key});render(data.player);setText("carTheftActionResult",(data.success?"✅ ÚSPECH — ":"❌ NEÚSPECH — ")+data.result+(data.car?" Získané auto: "+data.car.name+". Nájdeš ho v garáži.":""));$("carTheftActionResult")?.scrollIntoView({behavior:"smooth",block:"start"});toast(data.result);loadCars();loadTimers();loadGarage();}
 catch(error){setText("carTheftActionResult","❌ Krádež sa nevykonala: "+error.message);$("carTheftActionResult")?.scrollIntoView({behavior:"smooth",block:"start"});toast(error.message);loadCars();}
});

let ownerPlayers = [];
async function loadOwnerPlayers() {
  const panel = $("ownerPanel");
  if (!panel || !player || player.role !== "owner") return;
  try {
    const data = await api("/api/owner/players");
    ownerPlayers = data.players || [];
    for (const id of ["giftPlayer", "moderationPlayer"]) {
      const target = $(id);
      if (!target) continue;
      const previousValue = target.value;
      target.innerHTML = '<option value="">Vyber hráča</option>' + ownerPlayers.map(p => '<option value="' + esc(p.username) + '">' + esc(p.username) + (p.role === "owner" ? " (MAJITEĽ)" : "") + '</option>').join("");
      if (ownerPlayers.some(p => p.username === previousValue)) target.value = previousValue;
    }
    const select = $("ownerPlayer");
    const previous = select.value;
    select.innerHTML = '<option value="">Vyber hráča</option>' + ownerPlayers.map(p =>
      '<option value="' + esc(p.username) + '">' + esc(p.username) + (p.role === "owner" ? " (MAJITEĽ)" : "") + '</option>'
    ).join("");
    if (ownerPlayers.some(p => p.username === previous)) select.value = previous;
    fillOwnerFields();
  } catch (error) {
    $("ownerNotice").textContent = error.message;
  }
}
function fillOwnerFields() {
  const p = ownerPlayers.find(item => item.username === $("ownerPlayer").value);
  if (!p) return;
  $("ownerCash").value = p.cash ?? 0;
  $("ownerBank").value = p.bank ?? 0;
  $("ownerCredits").value = p.credits ?? 0;
  $("ownerLevel").value = p.level ?? 1;
  $("ownerXp").value = p.xp ?? 0;
  $("ownerWanted").value = p.wanted ?? 0;
  $("ownerHealth").value = p.health ?? 100;
  $("ownerAmmo").value = p.ammo ?? 0;
  $("ownerStrength").value = p.strength ?? 1;
  $("ownerWeapon").value = p.weapon_power ?? 1;
  $("ownerRespect").value = p.respect ?? 0;
  $("ownerVip").value = p.vip_until ?? 0;
  $("ownerStones").value = p.miracle_stones ?? 0;
  $("ownerBankActions").value = p.bank_actions ?? 20;
  $("ownerBankActionsBonus").value = p.bank_actions_bonus ?? 0;
  $("ownerJail").value = p.jail_until ?? 0;
  $("ownerProtection").value = p.protection_until ?? 0;
  $("ownerCountry").value = p.country ?? "Slovensko";
}
if ($("ownerPlayer")) $("ownerPlayer").onchange = fillOwnerFields;
if ($("ownerRefresh")) $("ownerRefresh").onclick = loadOwnerPlayers;
if ($("ownerSave")) $("ownerSave").onclick = async () => {
  const username = $("ownerPlayer").value;
  if (!username) { $("ownerNotice").textContent = "Najprv vyber hráča."; return; }
  const body = { username };
  for (const [field,id] of [["cash","ownerCash"],["bank","ownerBank"],["credits","ownerCredits"],["level","ownerLevel"],["xp","ownerXp"],["wanted","ownerWanted"],["health","ownerHealth"],["ammo","ownerAmmo"],["strength","ownerStrength"],["weapon_power","ownerWeapon"],["respect","ownerRespect"],["vip_until","ownerVip"],["miracle_stones","ownerStones"],["bank_actions","ownerBankActions"],["bank_actions_bonus","ownerBankActionsBonus"],["jail_until","ownerJail"],["protection_until","ownerProtection"]]) {
    const value = Number($(id).value);
    if (!Number.isSafeInteger(value) || value < 0) { $("ownerNotice").textContent = "Skontroluj zadané hodnoty."; return; }
    body[field] = value;
  }
  body.country = $("ownerCountry").value.trim();
  try {
    await api("/api/owner/player", body);
    $("ownerNotice").textContent = "Zmeny boli uložené.";
    toast("Hráč bol upravený.");
    await loadOwnerPlayers();
    $("ownerPlayer").value = username;
    fillOwnerFields();
  } catch (error) { $("ownerNotice").textContent = error.message; }
};

if ($("ownerResetPlayer")) $("ownerResetPlayer").onclick = async () => {
  const username = $("ownerPlayer").value;
  if (!username) return toast("Najprv vyber hráča.");
  if (!confirm("Naozaj resetovať celý herný účet hráča " + username + "?")) return;
  try {
    const data = await api("/api/owner/reset-player", { username });
    $("ownerNotice").textContent = data.result;
    toast(data.result);
    await loadOwnerPlayers();
    $("ownerPlayer").value = username;
    fillOwnerFields();
  } catch(e) { $("ownerNotice").textContent = e.message; }
};
function renderGroupRobberyResult(result){
  const box=$("groupRobberyLastResult");if(!box)return;
  if(!result){box.innerHTML="";return;}
  const members=Array.isArray(result.participants)?result.participants:[];
  const allocations=Array.isArray(result.allocations)?result.allocations:[];
  const own=allocations.find(item=>item.username===player?.username);
  const success=!!result.success;
  box.innerHTML='<div class="group-result-timeline">'
    +'<div class="group-result-step"><span class="group-result-icon">✓</span><b>Všetci účastníci sú pripravení</b></div>'
    +'<div class="group-result-step"><span class="group-result-icon">🚨</span><b>Skupinová lúpež začína</b></div>'
    +'<div class="group-result-step"><span class="group-result-icon">🎯</span><span>Cieľ… <strong>'+esc(result.target||"Neznámy cieľ")+'</strong></span></div>'
    +'<div class="group-result-step '+(success?"is-success":"is-failed")+'"><span class="group-result-icon">'+(success?"✓":"✕")+'</span><b>'+(success?"Skupinová lúpež sa vydarila!":"Skupinová lúpež sa nepodarila!")+'</b></div>'
    +'<div class="group-result-reward">'+(success?'Tvoja úloha: <strong>'+esc(own?.role||'pridelená posádke')+'</strong> ('+Number(own?.percent||0)+' %). Tvoj podiel do banky: <strong>'+Number(own?.share||0).toLocaleString("sk-SK")+' €</strong>. <strong>+'+Number(own?.xp??result.xp??40)+' XP</strong>':'Polícia skupinu zatkla. Trest odňatia slobody.')+'</div>'
    +'<div class="group-result-meta">Šanca skupiny na úspech bola <strong>'+Number(result.chance||0)+' %</strong>. '+(allocations.length?'Úlohy: '+allocations.map(item=>esc(item.username)+' – '+esc(item.role)+' ('+Number(item.percent||0)+' %)').join(' · '):'')+' Členovia: '+members.map(esc).join(", ")+'.</div>'
    +'</div>';
}
async function loadGroupRobbery(){
  if(!player||!$("groupRobberyRooms"))return;
  try{
    const d=await api("/api/group-robbery");
    const remaining=Math.max(0,Number(d.limit||5)-Number(d.used||0));
    setText("groupRobberyDaily",Number(d.used||0)+" / "+Number(d.limit||5));
    setText("groupRobberyRemaining",remaining);
    setText("groupRobberyMinPlayers","3");
    $("groupRobberyRooms").innerHTML=(d.rooms||[]).map(r=>{
      const count=Array.isArray(r.participants)?r.participants.length:0;
      const pct=Math.min(100,Math.round(count/Math.max(1,Number(d.minPlayers||3))*100));
      return '<article class="group-heist-room"><div class="group-heist-room-icon">♟</div><div class="group-heist-room-info"><b>POSÁDKA #'+esc(r.id)+'</b><span>'+count+' / '+esc(d.minPlayers)+' členovia • MEDZINÁRODNÁ SIEŤ</span><div class="group-heist-progress"><i style="width:'+pct+'%"></i></div></div><span class="group-heist-room-status">'+(count>=Number(d.minPlayers||3)?'PRIPRAVENÁ':'HĽADÁ ČLENOV')+'</span></article>';
    }).join("")||'<div class="group-heist-empty"><span>♧</span><b>Zatiaľ sa nikto nezhromaždil</b><p>Buď prvý a založ novú posádku. Ďalší hráči z celého sveta sa môžu pridať.</p></div>';
    if(d.lastResult?.result)renderGroupRobberyResult(d.lastResult.result);else renderGroupRobberyResult(null);
    $("groupRobberyJoin").disabled=remaining<=0;
    $("groupRobberyJoin").textContent=remaining>0?"♟ PRIDAŤ SA DO LÚPEŽE":"DNES UŽ NEMÁŠ VOĽNÝ POKUS";
  }catch(e){$("groupRobberyRooms").textContent=e.message;}
}
setInterval(()=>{if(document.querySelector('[data-page-panel="group-robbery"]')?.classList.contains("active"))loadGroupRobbery();},15000);
if($("groupRobberyJoin"))$("groupRobberyJoin").onclick=async()=>{
  $("groupRobberyJoin").disabled=true;
  try{
    const d=await api("/api/group-robbery/join",{});
    setText("groupRobberyNotice",d.result);
    if(d.room?.result?.participants)renderGroupRobberyResult(d.room.result);
    toast(d.result);await loadGroupRobbery();await loadTimers();
  }catch(e){setText("groupRobberyNotice",e.message);loadGroupRobbery();}
};


async function loadMurderPlayers(){
  const box=$("murderPlayerList");if(!box||!player)return;
  try{
    const d=await api("/api/leaderboard");
    const players=(d.players||[]).filter(p=>p.username.toLowerCase()!==player.username.toLowerCase());
    box.innerHTML=players.map(p=>'<article class="murder-player card"><div><b class="role-text-'+esc(p.role||'player')+'">'+esc(p.username)+'</b><small>LVL '+esc(p.level||1)+' · '+esc(p.xp||0)+' XP</small></div><button class="danger-btn" data-murder-target="'+esc(p.username)+'" '+(p.role==='owner'?'disabled':'')+'>'+(p.role==='owner'?'CHRÁNENÝ ÚČET':'ZAÚTOČIŤ')+'</button></article>').join("")||'<p class="owner-help">Zatiaľ tu nie sú žiadni súperi.</p>';
    filterMurderPlayers();
  }catch(e){box.textContent=e.message;}
}
function filterMurderPlayers(){const q=String($("murderSearch")?.value||"").trim().toLocaleLowerCase("sk");document.querySelectorAll(".murder-player").forEach(card=>{card.hidden=!card.textContent.toLocaleLowerCase("sk").includes(q);});}
if($("murderSearch"))$("murderSearch").addEventListener("input",filterMurderPlayers);
if($("murderPlayerList"))$("murderPlayerList").addEventListener("click",async event=>{
  const button=event.target.closest("[data-murder-target]");if(!button)return;
  const username=button.dataset.murderTarget;button.disabled=true;
  try{
    const d=await api("/api/player/action",{username,action:"attack"});
    if(d.player)render(d.player);
    setText("murderResult",d.result);toast(d.result);await Promise.all([loadMurderPlayers(),loadTimers()]);
  }catch(e){setText("murderResult",e.message);toast(e.message);button.disabled=false;}
});

async function loadMissions(){const box=$("missionGrid");if(!box||!player)return;try{const d=await api("/api/missions");box.innerHTML=(d.missions||[]).map(m=>'<article class="crime-card '+(m.unlocked?'':'locked')+'"><div class="crime-top"><span class="crime-symbol">📜</span><span class="crime-risk">ÚSPECH '+esc(m.successChance)+'%</span></div><span class="eyebrow">OD ÚROVNE '+esc(m.level)+'</span><h4>'+esc(m.name)+'</h4><p>'+esc(m.description)+'</p><div class="crime-reward"><span>ODMENA</span><b>'+money(m.rewardMin)+' – '+money(m.rewardMax)+'</b></div><div class="crime-reward"><span>PRI NEÚSPECHU</span><b>Väzenie '+esc(m.jail)+' s</b></div><button class="primary small" data-mission="'+esc(m.key)+'" '+(m.unlocked&&!m.in_jail&&d.remaining<=0?'':'disabled')+'>'+(m.in_jail?'VO VÄZENÍ':!m.unlocked?'ZAMKNUTÉ':d.remaining>0?'ČAKAJ '+formatCountdown(d.remaining):'ZAČAŤ MISIU →')+'</button></article>').join('')||'<p class="owner-help">Momentálne nie sú dostupné žiadne misie.</p>';}catch(e){box.textContent=e.message;}}
if($("missionGrid"))$("missionGrid").addEventListener("click",async e=>{const key=e.target.closest("[data-mission]")?.dataset.mission;if(!key)return;e.target.disabled=true;try{const d=await api("/api/action/mission",{mission_key:key});render(d.player);setText("missionActionResult",(d.success?"✅ ÚSPECH — ":"❌ NEÚSPECH — ")+d.result);toast(d.result);loadMissions();loadTimers();}catch(err){setText("missionActionResult","❌ MISIA SA NEVYKONALA: "+err.message);toast(err.message);loadMissions();}});




const goalTierLabels={bronze:"BRONZ",silver:"STRIEBRO",gold:"ZLATO"};
function personalGoalCard(goal){
 const tiers=(goal.tiers||[]).map(t=>'<div class="goal-tier '+(t.completed?'earned':'')+'"><span>'+goalTierLabels[t.key]+'</span><b>'+Number(t.threshold).toLocaleString("sk-SK")+'</b><small>'+(t.completed?'ZÍSKANÉ':'CIEĽ')+'</small><small>+'+Number(t.cash||0).toLocaleString("sk-SK")+' € · +'+Number(t.credits||0)+' kreditov</small></div>').join("");
 const next=(goal.tiers||[]).find(t=>!t.completed),max=Number(next?.threshold||goal.tiers?.[2]?.threshold||1),pct=Math.min(100,Math.floor(Number(goal.progress||0)/Math.max(1,max)*100));
 return '<article class="personal-goal-card"><div class="personal-goal-title"><span>🏅</span><div><b>'+esc(goal.name)+'</b><small>'+esc(goal.description||"")+'</small></div></div><div class="goal-progress"><span style="width:'+pct+'%"></span></div><small class="goal-progress-label">POSTUP: '+Number(goal.progress||0).toLocaleString("sk-SK")+'</small><div class="goal-tiers">'+tiers+'</div></article>';
}
function renderOwnGoalBadges(goals){
 const box=$("profilePersonalGoals");if(!box)return;
 const earned=goals.map(g=>({...g,tiers:g.tiers.filter(t=>t.completed)})).filter(g=>g.tiers.length);
 box.innerHTML=earned.length?earned.map(g=>'<div class="profile-goal-badge"><b>🏅 '+esc(g.name)+'</b><small>'+g.tiers.map(t=>goalTierLabels[t.key]).join(" · ")+'</small></div>').join(""):'<p class="owner-help">Zatiaľ nemáš získané žiadne odznaky.</p>';
}
let adventCalendarTimer=null;
function renderAdventCalendar(d){const grid=$("adventCalendarGrid");if(!grid)return;if(d.player)render(d.player);if(!d.active){grid.innerHTML='<div class="advent-inactive">'+(d.enabled===false?'Adventný kalendár je momentálne vypnutý.':d.expired?'Tohtoročný adventný kalendár sa skončil 27. decembra. Vráť sa opäť budúci rok.':'Adventný kalendár sa otvorí 1. decembra.')+'</div>';setText("adventCalendarStatus","Udalosť nie je aktívna.");return;}grid.innerHTML=(d.gifts||[]).map(g=>'<article class="advent-gift '+(g.claimed?'claimed':g.available?'available':'locked')+'"><div class="advent-gift-day">DEŇ '+g.day+'</div><div class="advent-gift-icon">'+(g.claimed?'🎁':g.available?'🎄':'🔒')+'</div><div class="advent-gift-rewards">'+(g.cash?'<span>💶 '+Number(g.cash).toLocaleString("sk-SK")+' €</span>':'')+(g.credits?'<span>💎 '+g.credits+' kredit</span>':'')+(g.ammo?'<span>🔸 '+g.ammo+' nábojov</span>':'')+'</div><button class="primary-btn" data-advent-claim="'+g.day+'" '+(!g.available||g.claimed?'disabled':'')+'>'+(g.claimed?'VYZDVIHNUTÉ':g.available?'VYZDVIHNUŤ':'ZAMKNUTÉ')+'</button></article>').join("");setText("adventCalendarCount",Number(d.claimedCount||0)+" / 27");setText("adventCalendarAvailable",Number(d.availableCount||0)+" dostupných okienok");const left=Math.max(0,Math.ceil((Number(d.nextReset||0)-Date.now())/1000));setText("adventCalendarReset",formatCountdown(left));setText("adventCalendarStatus","Môžeš vyzdvihnúť aj všetky zmeškané darčeky od 1. decembra.");if(adventCalendarTimer)clearInterval(adventCalendarTimer);adventCalendarTimer=setInterval(()=>{const remain=Math.max(0,Math.ceil((Number(d.nextReset||0)-Date.now())/1000));setText("adventCalendarReset",formatCountdown(remain));if(!remain)loadAdventCalendar();},1000);}
async function loadAdventCalendar(){if(!player)return;const grid=$("adventCalendarGrid");if(!grid)return;try{renderAdventCalendar(await api("/api/advent-calendar"));}catch(e){grid.textContent=e.message;setText("adventCalendarStatus",e.message);}}
if($("adventCalendarGrid"))$("adventCalendarGrid").addEventListener("click",async e=>{const b=e.target.closest("[data-advent-claim]");if(!b)return;b.disabled=true;try{const d=await api("/api/advent-calendar/claim",{day:Number(b.dataset.adventClaim)});renderAdventCalendar(d);if(d.player)render(d.player);toast(d.result);setText("adventCalendarStatus",d.result);loadTimers();}catch(err){toast(err.message);setText("adventCalendarStatus",err.message);loadAdventCalendar();}});
let dailyTasksTimer=null;
function renderDailyTasks(d){const grid=$("dailyTasksGrid");if(!grid)return;if(d.player)render(d.player);
 grid.innerHTML=(d.tasks||[]).map(t=>'<article class="daily-task-card"><div class="daily-task-title"><span>'+esc(t.icon)+'</span><div><b>'+esc(t.name)+'</b><small>'+esc(t.description)+'</small></div></div><div class="daily-task-progress"><div><span>POSTUP</span><b>'+Number(t.progress)+' / '+Number(t.target)+'</b></div><i><span style="width:'+Math.min(100,Math.floor(t.progress/Math.max(1,t.target)*100))+'%"></span></i></div><div class="daily-task-footer"><strong>'+Number(t.reward).toLocaleString("sk-SK")+' € DO BANKY</strong><button class="primary-btn" data-daily-claim="'+esc(t.key)+'" '+(!t.completed||t.claimed||d.enabled===false?'disabled':'')+'>'+(t.claimed?'PREVZATÉ':t.completed?'PREVZIAŤ ODMENU':'NESPLNENÉ')+'</button></div></article>').join("");
 setText("dailyTasksCount",Number(d.claimedCount||0)+" / 3");setText("dailyTasksBonus",Number(d.bonusReward||0).toLocaleString("sk-SK")+" €");setText("dailyTasksBonusValue",Number(d.bonusReward||0).toLocaleString("sk-SK")+" €");
 if($("dailyTasksBonusCard"))$("dailyTasksBonusCard").hidden=!d.bonusClaimed;
 if(d.enabled===false)setText("dailyTasksNotice","Denné úlohy sú momentálne vypnuté.");
 const remaining=Math.max(0,Math.ceil((Number(d.nextReset||0)-Date.now())/1000));setText("dailyTasksReset",formatCountdown(remaining));
 if(dailyTasksTimer)clearInterval(dailyTasksTimer);dailyTasksTimer=setInterval(()=>{const left=Math.max(0,Math.ceil((Number(d.nextReset||0)-Date.now())/1000));setText("dailyTasksReset",formatCountdown(left));if(!left)loadDailyTasks();},1000);
}
async function loadDailyTasks(){if(!player)return;const grid=$("dailyTasksGrid");if(!grid)return;try{const d=await api("/api/daily-tasks");renderDailyTasks(d);}catch(e){grid.textContent=e.message;setText("dailyTasksNotice",e.message);}}
if($("dailyTasksGrid"))$("dailyTasksGrid").addEventListener("click",async e=>{const button=e.target.closest("[data-daily-claim]");if(!button)return;button.disabled=true;try{const d=await api("/api/daily-tasks/claim",{task_key:button.dataset.dailyClaim});renderDailyTasks(d);if(d.player)render(d.player);setText("dailyTasksNotice",d.result);toast(d.result);loadTimers();}catch(err){setText("dailyTasksNotice",err.message);toast(err.message);loadDailyTasks();}});
async function loadPersonalGoals(){
 if(!player)return;const grid=$("personalGoalsGrid");if(!grid)return;
 try{
  const d=await api("/api/personal-goals");if(d.player)render(d.player);
  grid.innerHTML=(d.goals||[]).map(g=>personalGoalCard(g)).join("")||'<p class="owner-help">Momentálne nie sú nastavené žiadne osobné ciele.</p>';
  const total=(d.goals||[]).reduce((n,g)=>n+(g.tiers||[]).filter(t=>t.completed).length,0);
  setText("personalGoalsEarned",total+" / "+((d.goals||[]).length*3));
  setText("personalGoalsRewards",Number(d.rewards.cash||0).toLocaleString("sk-SK")+" € · "+Number(d.rewards.credits||0)+" kreditov");
  if(d.unlocked?.length)setText("personalGoalsNotice","Nové odznaky: "+d.unlocked.map(x=>x.goal+" – "+goalTierLabels[x.tier]).join(", "));
  if($("showPersonalGoals"))$("showPersonalGoals").checked=d.showOnProfile;
  renderOwnGoalBadges(d.goals||[]);
 }catch(e){grid.textContent=e.message;setText("personalGoalsNotice",e.message);}
}
if($("showPersonalGoals"))$("showPersonalGoals").addEventListener("change",async e=>{try{const d=await api("/api/personal-goals/visibility",{visible:e.target.checked});toast(d.showOnProfile?"Odznaky sú viditeľné na tvojom profile.":"Odznaky sú skryté.");}catch(err){e.target.checked=!e.target.checked;toast(err.message);}});



let mafiaWorkData=null,mafiaWorkTicker=null;
function renderMafiaWork(d){
 mafiaWorkData=d;if(d.player)render(d.player);
 setText("mafiaWorkRank",d.rank||"-");setText("mafiaWorkUsed",Number(d.weeklyUsed||0)+" / "+d.weeklyLimit+" h");setText("mafiaWorkRemaining",Number(d.weeklyRemaining||0)+" h");setText("mafiaWorkHourly",Number(d.hourlyReward||0).toLocaleString("sk-SK")+" €");
 const active=d.activeShift,activeBox=$("mafiaWorkActive"),idle=$("mafiaWorkIdle");if(activeBox)activeBox.hidden=!active;if(idle)idle.hidden=!!active;
 if(active){const left=Math.max(0,Math.ceil((active.endsAt-Date.now())/1000));setText("mafiaWorkCountdown",formatCountdown(left));setText("mafiaWorkShiftReward","Odmena po dokončení: "+Number(active.reward||0).toLocaleString("sk-SK")+" €");if($("mafiaWorkClaim"))$("mafiaWorkClaim").disabled=left>0;}
 else{setText("mafiaWorkCooldown",d.readyAt>Date.now()?"Ďalšia zmena bude dostupná o "+formatCountdown(Math.ceil((d.readyAt-Date.now())/1000))+".":"Môžeš nastúpiť na zmenu.");document.querySelectorAll("[data-work-hours]").forEach(b=>{const hours=Number(b.dataset.workHours);b.disabled=!d.enabled||d.readyAt>Date.now()||hours>d.weeklyRemaining;});}
}
async function loadMafiaWork(){if(!player)return;try{renderMafiaWork(await api("/api/mafia-work"));}catch(e){setText("mafiaWorkResult",e.message);}}
async function mafiaWorkAction(action,body={}){try{const d=await api("/api/mafia-work/"+action,body);renderMafiaWork(d);setText("mafiaWorkResult",d.result||"Hotovo.");toast(d.result||"Hotovo.");}catch(e){setText("mafiaWorkResult",e.message);toast(e.message);await loadMafiaWork();}}
document.querySelectorAll("[data-work-hours]").forEach(b=>b.addEventListener("click",()=>mafiaWorkAction("start",{hours:Number(b.dataset.workHours)})));
if($("mafiaWorkClaim"))$("mafiaWorkClaim").addEventListener("click",()=>mafiaWorkAction("claim",{shift_id:mafiaWorkData?.activeShift?.id}));
if(mafiaWorkTicker)clearInterval(mafiaWorkTicker);mafiaWorkTicker=setInterval(()=>{if(mafiaWorkData&&$("mafiaWorkActive")&&!$("mafiaWorkActive").hidden)renderMafiaWork(mafiaWorkData);},1000);

let redLightData=null;
function redLightMoney(n){return Number(n||0).toLocaleString("sk-SK")+" €";}
function renderRedLight(d){
 redLightData=d;const state=d.state||{},owned=Number(state.level||0)>0;
 if(d.player)render(d.player);
 if($("redLightClosed"))$("redLightClosed").hidden=owned;
 if($("redLightManagement"))$("redLightManagement").hidden=!owned;
 setText("redLightOpenCost",redLightMoney(d.openCost));
 setText("redLightLevel",state.level+" / 5");setText("redLightStaff",state.staff+" / "+d.maxStaff);
 setText("redLightNet",redLightMoney(d.rates?.netPerHour));setText("redLightCash",redLightMoney(d.cash));
 setText("redLightClaimable",redLightMoney(d.claimable));setText("redLightHours",d.hoursUntilCollect>0?"Ďalší výber o približne "+d.hoursUntilCollect+" min.":"Príjem je pripravený na výber.");
 setText("redLightStaffInfo",""+state.staff+" zamestnancov · príjem "+redLightMoney(d.rates?.grossPerHour)+"/h · náklady "+redLightMoney(d.rates?.upkeepPerHour)+"/h");
 setText("redLightHireCost","Cena prijatia: "+redLightMoney(d.hireCost));
 setText("redLightUpgradeCost","Cena vylepšenia: "+redLightMoney(d.upgradeCost));
 setText("redLightSaleValue",redLightMoney(d.saleValue));
 setText("redLightSaleLock",d.saleReadyAt>Date.now()?"Nový podnik bude možné otvoriť po skončení zmluvnej prestávky.":"");
 setText("redLightPopeCooldown",d.saleReadyAt>Date.now()?"Dohoda dostupná o "+formatCountdown(Math.ceil((d.saleReadyAt-Date.now())/1000)):"Dohoda je dostupná.");
 if($("redLightOpen"))$("redLightOpen").disabled=!d.enabled||d.cash<d.openCost||d.saleReadyAt>Date.now();
 if($("redLightHire"))$("redLightHire").disabled=!d.enabled||!owned||state.staff>=d.maxStaff||d.cash<d.hireCost;
 if($("redLightUpgrade"))$("redLightUpgrade").disabled=!d.enabled||!owned||state.level>=5||d.cash<d.upgradeCost;
 if($("redLightCollect"))$("redLightCollect").disabled=!d.enabled||!owned||Number(d.claimable)<1;
 if($("redLightPopeSale"))$("redLightPopeSale").disabled=!d.enabled||!owned||d.saleReadyAt>Date.now();
}
async function loadRedLight(){if(!player)return;try{const d=await api("/api/red-light");renderRedLight(d);}catch(e){setText("redLightResult",e.message);}}
async function redLightAction(action){
 const ids={open:"redLightOpen",hire:"redLightHire",upgrade:"redLightUpgrade",collect:"redLightCollect","pope-sale":"redLightPopeSale"},button=$(ids[action]);if(button)button.disabled=true;
 try{const d=await api("/api/red-light/"+action,{});renderRedLight(d);setText("redLightResult",d.result||"Hotovo.");toast(d.result||"Hotovo.");}
 catch(e){setText("redLightResult",e.message);toast(e.message);await loadRedLight();}
}
for(const [id,action] of [["redLightOpen","open"],["redLightHire","hire"],["redLightUpgrade","upgrade"],["redLightCollect","collect"],["redLightPopeSale","pope-sale"]])if($(id))$(id).addEventListener("click",()=>redLightAction(action));

let truckRobberyData=null,truckRobberyReadyAt=0,truckRobberyTick=null;
let truckSelections={gear:"basic",vehicle:"van",investment:"small"};
function truckLoadoutCard(group,item,selected){return '<button type="button" class="truck-choice '+(selected?'selected':'')+'" data-truck-group="'+group+'" data-truck-key="'+esc(item.key)+'"><b>'+esc(item.name)+'</b><small>Cena: '+Number(item.cost).toLocaleString('sk-SK')+' €</small><small>Bonus šance: +'+esc(item.bonus)+' %</small>'+(item.reward!==undefined?'<small>Bonus odmeny: ×'+esc(item.reward)+'</small>':'')+'</button>';}
function updateTruckRobberyPreview(){
 if(!truckRobberyData)return;
 const d=truckRobberyData,find=(group)=>d.loadouts[group].find(x=>x.key===truckSelections[group]);
 const chosen={gear:find("gear"),vehicle:find("vehicle"),investment:find("investment")};
 const cost=chosen.gear.cost+chosen.vehicle.cost+chosen.investment.cost;
 const bonus=Math.min(12,Math.floor(Math.max(0,Number(player?.level||1)-1)/2));
 const chance=Math.max(5,Math.min(90,Number(d.baseChance)+chosen.gear.bonus+chosen.vehicle.bonus+chosen.investment.bonus+bonus));
 setText("truckRobberyTotal","Celkové náklady: "+cost.toLocaleString("sk-SK")+" €");
 setText("truckRobberyChancePreview","Predpokladaná šanca: "+chance+" % (vrátane bonusu úrovne)");
 const b=$("truckRobberyRun");if(b)b.disabled=!d.enabled||Date.now()<truckRobberyReadyAt||Number(d.cash)<cost||Number(player?.jail_until||0)>Date.now();
}
async function loadTruckRobbery(){
 if(!player)return;
 try{
  const d=await api("/api/truck-robbery");truckRobberyData=d;truckRobberyReadyAt=Number(d.readyAt||0);
  setText("truckRobberyCash",Number(d.cash||0).toLocaleString("sk-SK")+" €");
  setText("truckRobberyChance",d.baseChance+" %");
  for(const [group,id] of [["gear","truckGearChoices"],["vehicle","truckVehicleChoices"],["investment","truckInvestmentChoices"]]){
   const box=$(id);if(box)box.innerHTML=d.loadouts[group].map(item=>truckLoadoutCard(group,item,item.key===truckSelections[group])).join("");
  }
  if(truckRobberyTick)clearInterval(truckRobberyTick);
  const tick=()=>{const left=Math.max(0,Math.ceil((truckRobberyReadyAt-Date.now())/1000));setText("truckRobberyCooldown",!d.enabled?"AKTIVITA VYPNUTÁ":left?formatCountdown(left):"PRIPRAVENÉ");updateTruckRobberyPreview();};
  tick();truckRobberyTick=setInterval(tick,1000);
 }catch(e){setText("truckRobberyResult",e.message);}
}
for(const id of ["truckGearChoices","truckVehicleChoices","truckInvestmentChoices"]){if($(id))$(id).addEventListener("click",e=>{const b=e.target.closest("[data-truck-group]");if(!b)return;truckSelections[b.dataset.truckGroup]=b.dataset.truckKey;loadTruckRobbery();});}
if($("truckRobberyRun"))$("truckRobberyRun").onclick=async()=>{
 const b=$("truckRobberyRun");b.disabled=true;setText("truckRobberyResult","Server vyhodnocuje hernú akciu…");
 try{const d=await api("/api/truck-robbery/run",truckSelections);render(d.player);setText("truckRobberyResult",(d.success?"✅ ÚSPECH — ":"🚨 NEÚSPECH — ")+d.result);toast(d.result);await loadTruckRobbery();loadTimers();}
 catch(e){setText("truckRobberyResult",e.message);toast(e.message);loadTruckRobbery();}
};

let drugsReadyAt = 0, drugsTick = null;

let humanTradeReadyAt=0,humanTradeRefreshAt=0,humanTradeTick=null,humanTradeShipKey="skiff";
async function loadHumanTrade(){
  if(!player)return;
  try{
    const d=await api("/api/human-trade");humanTradeReadyAt=Number(d.readyAt||0);humanTradeRefreshAt=Number(d.demand?.refreshAt||0);
    const inChina=d.country==="Čína";if($("humanTradeLocked"))$("humanTradeLocked").hidden=inChina;
    setText("humanTradePort",d.demand?.port||"—");setText("humanTradeDemand",String(d.demand?.count||0)+" osôb");
    setText("humanTradeCash","Hotovosť: "+Number(d.cash||0).toLocaleString("sk-SK")+" € · Kredity: "+Number(d.credits||0));
    const ships=$("humanTradeShips");if(ships){ships.innerHTML=(d.ships||[]).map(ship=>'<button type="button" class="human-trade-ship '+(ship.key===humanTradeShipKey?'selected':'')+'" data-trade-ship="'+esc(ship.key)+'"><span>🚢</span><b>'+esc(ship.name)+'</b><small>Kapacita: '+esc(ship.capacity)+' osôb</small><small>Riziko: '+esc(ship.risk)+' %</small><strong>'+Number(ship.rent).toLocaleString("sk-SK")+' €</strong></button>').join("");}
    if(humanTradeTick)clearInterval(humanTradeTick);
    const tick=()=>{const left=Math.max(0,Math.ceil((humanTradeReadyAt-Date.now())/1000));const refresh=Math.max(0,Math.ceil((humanTradeRefreshAt-Date.now())/1000));setText("humanTradeCooldown",!d.enabled?"UDALOSŤ JE VYPNUTÁ":!inChina?"DOSTUPNÉ IBA V ČÍNE":left?"ĎALŠIA PLAVBA O "+formatCountdown(left):"PLAVBA JE PRIPRAVENÁ");setText("humanTradeRefresh",formatCountdown(refresh));const ship=(d.ships||[]).find(x=>x.key===humanTradeShipKey);const b=$("humanTradeRun");if(b)b.disabled=!d.enabled||!inChina||left>0||Number(player.jail_until||0)>Date.now()||!ship||Number(d.cash)<Number(ship.rent);};
    tick();humanTradeTick=setInterval(tick,1000);
  }catch(e){setText("humanTradeResult",e.message);}
}
if($("humanTradeShips"))$("humanTradeShips").addEventListener("click",e=>{const b=e.target.closest("[data-trade-ship]");if(!b)return;humanTradeShipKey=b.dataset.tradeShip;loadHumanTrade();});
if($("humanTradeRun"))$("humanTradeRun").onclick=async()=>{const b=$("humanTradeRun");b.disabled=true;setText("humanTradeResult","Loď vypláva… server vyhodnocuje výsledok.");const reward=document.querySelector('input[name="humanTradeReward"]:checked')?.value||"cash";try{const d=await api("/api/human-trade/run",{ship:humanTradeShipKey,reward_type:reward});render(d.player);setText("humanTradeResult",(d.success?"✅ ÚSPECH — ":"🚨 NEÚSPECH — ")+d.result);toast(d.result);await loadHumanTrade();loadTimers();}catch(e){setText("humanTradeResult",e.message);toast(e.message);loadHumanTrade();}};

async function loadDrugs(){
  if(!player)return;
  try{const d=await api("/api/drugs");drugsReadyAt=Number(d.readyAt||0);setText("drugsCash",money(d.cash));setText("drugsCost",money(d.cost));setText("drugsReward",money(d.rewardMin)+" – "+money(d.rewardMax));setText("drugsChance",d.successChance+" % + bonus úrovne");
    const b=$("drugsDeal");const tick=()=>{const left=Math.max(0,Math.ceil((drugsReadyAt-Date.now())/1000));setText("drugsCooldown",!d.enabled?"AKTIVITA JE VYPNUTÁ":left?"ĎALŠÍ OBCHOD O "+formatCountdown(left):"AKCIA JE PRIPRAVENÁ");if(b)b.disabled=!d.enabled||left>0||Number(d.cash)<Number(d.cost)||Number(player.jail_until||0)>Date.now();};if(drugsTick)clearInterval(drugsTick);tick();drugsTick=setInterval(tick,1000);
  }catch(e){setText("drugsResult",e.message);}
}
if($("drugsDeal"))$("drugsDeal").onclick=async()=>{const b=$("drugsDeal");b.disabled=true;setText("drugsResult","Prebieha vyhodnotenie akcie…");try{const d=await api("/api/drugs/deal",{});render(d.player);setText("drugsResult",(d.success?"✅ ÚSPECH — ":"🚨 NEÚSPECH — ")+d.result);toast(d.result);await loadDrugs();loadTimers();}catch(e){setText("drugsResult",e.message);toast(e.message);loadDrugs();}};

function updateCrimeCooldownButtons() {
  const box = $("crimeGrid");
  if (!box) return;
  const remaining = Math.max(0, Math.ceil((crimeReadyAt - Date.now()) / 1000));
  box.querySelectorAll("[data-crime]").forEach(button => {
    const locked = button.dataset.locked === "true";
    const jailed = button.dataset.jailed === "true";
    if (remaining > 0) {
      button.disabled = true;
      button.textContent = "ČAKAJ " + formatCountdown(remaining);
    } else {
      button.disabled = locked || jailed;
      button.textContent = jailed ? "VO VÄZENÍ" : locked ? "ZAMKNUTÉ" : "SPÁCHAŤ ZLOČIN →";
    }
  });
}

async function loadCrimes() {
  const box = $("crimeGrid");
  if (!box || !player) return;
  try {
    const data = await api("/api/crimes");
    crimeReadyAt = Date.now() + Number(data.crimeRemaining || 0) * 1000;
    if (crimeCooldownTick) clearInterval(crimeCooldownTick);
    updateCrimeCooldownButtons();
    crimeCooldownTick = setInterval(updateCrimeCooldownButtons, 250);
    playerRobberyReadyAt = Number(data.playerRobberyReadyAt || 0);
    updatePlayerRobberyButton();updatePlayerCarTheftButton();
    loadGroupRobbery();
    loadPharaoh();
    box.innerHTML = (data.crimes || []).map(crime => `
      <article class="crime-list-row ${crime.unlocked ? "" : "locked"}">
        <div class="crime-list-main">
          <div class="crime-list-heading">
            <h4>${esc(crime.name)}</h4>
            <span class="crime-risk">ÚSPECH ${esc(crime.success_chance ?? (100-crime.risk))}%</span>
          </div>
          <p>${esc(crime.description)}</p>
          <div class="crime-list-details">
            <span>OD ÚROVNE <b>${esc(crime.level)}</b></span>
            <span>MOŽNÁ ODMENA <b>${esc(crime.reward)} €</b></span>
          </div>
        </div>
        <button class="primary small crime-list-action" data-crime="${esc(crime.key)}" data-locked="${!crime.unlocked}" data-jailed="${!!crime.in_jail}" ${crime.unlocked && !crime.in_jail && Number(data.crimeRemaining || 0) <= 0 ? "" : "disabled"}>${Number(data.crimeRemaining || 0) > 0 ? "ČAKAJ " + formatCountdown(Number(data.crimeRemaining)) : crime.in_jail ? "VO VÄZENÍ" : crime.unlocked ? "SPÁCHAŤ ZLOČIN →" : "ZAMKNUTÉ"}</button>
      </article>
    `).join("");
  } catch (error) { box.textContent = error.message; }
}
async function loadPharaoh(){if(!player)return;try{const d=await api("/api/pharaoh");setText("pharaohStones",d.stones);setText("pharaohReward",(d.settings.credits_min||50)+"–"+(d.settings.credits_max||150)+" kreditov + "+(d.settings.cash_min||0)+"–"+(d.settings.cash_max||0)+" €");const b=$("pharaohAttack");if(b){b.disabled=!d.enabled||d.used||d.stones<1||Number(player.jail_until||0)>Date.now();b.textContent=d.used?"POKUS UŽ VYUŽITÝ":d.stones<1?"POTREBUJEŠ ZÁZRAČNÝ KAMEŇ":"POUŽIŤ KAMEŇ A ZAÚTOČIŤ";}}catch(e){setText("pharaohResult",e.message);}}
if($("pharaohAttack"))$("pharaohAttack").onclick=async()=>{const b=$("pharaohAttack");b.disabled=true;try{const d=await api("/api/pharaoh/attack",{});render(d.player);setText("pharaohResult",d.result);toast(d.result);loadPharaoh();loadTimers();}catch(e){setText("pharaohResult",e.message);toast(e.message);loadPharaoh();}};
if ($("crimeGrid")) $("crimeGrid").addEventListener("click", async event => {
  const key = event.target.closest("[data-crime]")?.dataset.crime;
  if (!key) return;
  event.target.disabled = true;
  try {
    const data = await api("/api/crimes/commit", { crime_key: key });
    render(data.player);
    const resultBox = $("crimeActionResult");
    const resultText = data.success
      ? "✅ ZLOČIN SA PODARIL — " + data.result
      : "🚨 NEÚSPECH — " + data.result;
    if (resultBox) {
      resultBox.textContent = resultText;
      resultBox.classList.toggle("crime-failed", !data.success);
      resultBox.classList.toggle("crime-succeeded", !!data.success);
      resultBox.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    const timerResultBox = $("crimeTimerResult");
    if (timerResultBox) {
      timerResultBox.textContent = resultText;
      timerResultBox.classList.toggle("crime-failed", !data.success);
      timerResultBox.classList.toggle("crime-succeeded", !!data.success);
    }
    toast(data.result);
    loadCrimes();
    loadTimers();
    // Najprv nechaj hráča zobraziť výsledok, potom otvor hlavnú stránku s časovačmi.
    await new Promise(resolve => setTimeout(resolve, 2200));
    activatePage("timers");
  } catch (error) {
    toast(error.message);
    loadCrimes();
  }
});

if($("randomPlayerRobbery"))$("randomPlayerRobbery").onclick=async()=>{const b=$("randomPlayerRobbery");b.disabled=true;try{const d=await api("/api/player-robbery/commit",{});render(d.player);$("randomRobberyResult").textContent=(d.success?"✅ ÚSPECH — ":"❌ NEÚSPECH — ")+d.result;toast(d.result);loadTimers();}catch(e){$("randomRobberyResult").textContent="❌ LÚPEŽ SA NEVYKONALA — "+e.message;toast(e.message);}finally{updatePlayerRobberyButton();}};
if($("randomPlayerCarTheft"))$("randomPlayerCarTheft").onclick=async()=>{const b=$("randomPlayerCarTheft");b.disabled=true;try{const d=await api("/api/player-car-theft/commit",{});render(d.player);$("randomCarTheftResult").textContent=(d.success?"✅ ÚSPECH — ":"❌ NEÚSPECH — ")+d.result;toast(d.result);loadTimers();loadCars();}catch(e){$("randomCarTheftResult").textContent="❌ KRÁDEŽ SA NEVYKONALA — "+e.message;toast(e.message);}finally{updatePlayerCarTheftButton();}};
if($("jailBail"))$("jailBail").onclick=async()=>{try{const d=await api("/api/jail/bail",{});render(d.player);setText("jailStatus",d.result);toast(d.result);}catch(e){setText("jailStatus",e.message);toast(e.message);}};

async function loadShop() {
  const box = $("shopGrid");
  if (!box || !player) return;
  try {
    const data = await api("/api/shop");
    box.innerHTML = (data.items || []).map(item => `
      <article class="shop-card ${item.owned ? "owned" : ""}">
        <div class="shop-icon">⚒</div><span class="eyebrow">STUPEŇ ${esc(item.level)}</span>
        <h4>${esc(item.name)}</h4><p>${esc(item.description)}</p>
        <div class="shop-power">SILA VÝBAVY <b>${esc(item.power)}</b></div>
        <strong class="shop-price">${money(item.price)}</strong>
        <button class="gold-btn" data-shop-buy="${esc(item.power)}" ${item.owned || item.current !== item.power - 1 ? "disabled" : ""}>${item.owned ? "ZAKÚPENÉ" : item.current !== item.power - 1 ? "KÚP PREDCHÁDZAJÚCU" : "KÚPIŤ VÝBAVU"}</button>
      </article>
    `).join("");
  } catch (error) { box.textContent = error.message; }
}
if ($("shopGrid")) $("shopGrid").addEventListener("click", async event => {
  const power = Number(event.target.closest("[data-shop-buy]")?.dataset.shopBuy);
  if (!power) return;
  event.target.disabled = true;
  try {
    const data = await api("/api/shop/buy", { power });
    render(data.player);
    toast(data.result);
    loadShop();
  } catch (error) { toast(error.message); loadShop(); }
});
async function openPlayerProfile(username) {
  if (!username || !player) return;
  selectedPlayer = username;
  $("playerModal").hidden = false;
  $("modalPlayerName").textContent = username;
  $("modalPlayerDetails").textContent = "Načítavam profil…";
  $("playerActionNotice").textContent = "";
  try {
    const data = await api("/api/player/" + encodeURIComponent(username));
    const p = data.profile;
    const roleName = p.staff_title || ({owner:"MAJITEĽ",admin:"ADMINISTRÁTOR",moderator:"MODERÁTOR",team:"TÍM"})[p.role] || "HRÁČ";
    $("modalPlayerName").innerHTML = esc(p.username) + ' <span class="role-tag role-' + esc(p.role) + '">' + roleName + '</span>';
    const goalBox=$("modalPersonalGoals");if(goalBox){const goals=p.personal_goals||[];goalBox.innerHTML=goals.length?'<h4>OSOBNÉ ODZNAKY</h4>'+goals.map(g=>personalGoalCard(g)).join(""):"";}
    $("modalPlayerDetails").innerHTML = [
      ["Hodnosť",p.rank],["Úroveň",p.level],["XP",Number(p.xp).toLocaleString("sk-SK")],
      ["Zdravie",p.health+" %"],["Krajina",p.country],["Hotovosť",money(p.cash)],
      ["Banka",money(p.bank)],["Kredity",p.credits],["Rešpekt",p.respect],
      ["Sila / box",p.strength],["Výbava",p.weapon_power],["Munícia",p.ammo],
      ["VIP",p.vip?"Áno":"Nie"]
    ].map(([k,v])=>'<div class="profile-meta"><span>'+esc(k)+'</span><b>'+esc(v)+'</b></div>').join("");
    const blocked = p.role === "owner" || p.username.toLowerCase() === player.username.toLowerCase();
    ["playerAttack","playerGiveCash","playerGiveRespect","playerRemoveRespect","playerStealCash","playerStealCar"].forEach(id=>$(id).disabled=blocked);
    if (blocked) $("playerActionNotice").textContent = "Tento profil je len na zobrazenie.";
  } catch(e) { $("modalPlayerDetails").textContent = e.message; }
}
async function runPlayerAction(action) {
  if (!selectedPlayer) return;
  const amount = Number($("playerActionAmount").value);
  if (!["attack","steal_cash","steal_car"].includes(action) && (!Number.isSafeInteger(amount) || amount < 1)) return toast("Zadaj platnú sumu.");
  try {
    const data = await api("/api/player/action",{username:selectedPlayer,action,amount});
    if (data.player) render(data.player);
    $("playerActionNotice").textContent = data.result;
    toast(data.result);
    await openPlayerProfile(selectedPlayer);
    loadBoard();
  } catch(e) { $("playerActionNotice").textContent = e.message; toast(e.message); }
}
if ($("leaderboard")) $("leaderboard").addEventListener("click",event=>{
  const username=event.target.closest("[data-player-profile]")?.dataset.playerProfile;
  if(username) openPlayerProfile(username);
});
if ($("playerSearchResults")) $("playerSearchResults").addEventListener("click",event=>{
  const username=event.target.closest("[data-player-profile]")?.dataset.playerProfile;
  if(username) openPlayerProfile(username);
});
if ($("closePlayerModal")) $("closePlayerModal").onclick=()=>{$("playerModal").hidden=true;selectedPlayer="";};
if ($("playerAttack")) $("playerAttack").onclick=()=>runPlayerAction("attack");
if ($("playerGiveCash")) $("playerGiveCash").onclick=()=>runPlayerAction("cash");
if ($("playerGiveRespect")) $("playerGiveRespect").onclick=()=>runPlayerAction("respect");
if ($("playerRemoveRespect")) $("playerRemoveRespect").onclick=()=>runPlayerAction("remove_respect");
if ($("playerStealCash")) $("playerStealCash").onclick=()=>runPlayerAction("steal_cash");
if ($("playerStealCar")) $("playerStealCar").onclick=()=>runPlayerAction("steal_car");

async function loadProfile() {
  if (!player) return;
  try {
    const data = await api("/api/profile");
    const p = data.profile;
    setText("profileWeapon", p.weapon_power);
    setText("profileStrength", p.strength ?? 1);
    setText("profileCars", p.cars);
    setText("profileXp", Number(p.xp).toLocaleString("sk-SK"));
    setText("profileJoined", p.joined ? new Date(p.joined).toLocaleDateString("sk-SK") : "—");
    if($("showPersonalGoals"))$("showPersonalGoals").checked=p.show_personal_goals!==false;
    if(p.personal_goal_badges&&Object.keys(p.personal_goal_badges).length){const goals=await api("/api/personal-goals");renderOwnGoalBadges(goals.goals||[]);}
  } catch (error) { console.error("Profil:", error); }
}



let ownerCountriesEditor = [];
const countryFeatureLabels = {
  mystery_packages:"Záhadné balíčky", pharaoh:"Faraón", missions:"Misie",
  crimes:"Zločiny", player_robbery:"Lúpeže hráčov", car_thefts:"Krádeže áut",
  group_robbery:"Skupinové lúpeže", racing:"Preteky", shooting:"Strelnica"
};
function renderOwnerCountries() {
  const root=$("countriesEditor"); if(!root)return;
  root.innerHTML=ownerCountriesEditor.map((c,i)=>'<div class="country-editor-card" data-country-card="'+i+'"><div class="country-editor-head"><strong>'+esc(c.name)+'</strong><label class="country-enabled"><input type="checkbox" data-country-enabled="'+i+'" '+(c.enabled!==false?'checked':'')+'> Dostupná krajina</label><button type="button" class="danger-btn" data-country-remove="'+i+'" '+(c.name==="Slovensko"?'disabled':'')+'>Odstrániť</button></div><label class="country-fee">Cena cestovania (€)<input type="number" min="0" max="100000000" data-country-fee="'+i+'" value="'+Number(c.fee||0)+'"></label><div class="country-feature-grid">'+Object.entries(countryFeatureLabels).map(([key,label])=>'<label><input type="checkbox" data-country-feature="'+i+'" data-feature-key="'+key+'" '+(c.features?.[key]!==false?'checked':'')+'> '+label+'</label>').join("")+'</div></div>').join("") || '<p class="owner-help">Zatiaľ nie sú pridané žiadne krajiny.</p>';
  root.querySelectorAll("[data-country-enabled]").forEach(el=>el.addEventListener("change",()=>{ownerCountriesEditor[Number(el.dataset.countryEnabled)].enabled=el.checked;}));
  root.querySelectorAll("[data-country-fee]").forEach(el=>el.addEventListener("change",()=>{ownerCountriesEditor[Number(el.dataset.countryFee)].fee=Math.max(0,Math.floor(Number(el.value)||0));}));
  root.querySelectorAll("[data-country-feature]").forEach(el=>el.addEventListener("change",()=>{const c=ownerCountriesEditor[Number(el.dataset.countryFeature)];c.features=c.features||{};c.features[el.dataset.featureKey]=el.checked;}));
  root.querySelectorAll("[data-country-remove]").forEach(el=>el.addEventListener("click",()=>{const i=Number(el.dataset.countryRemove);if(ownerCountriesEditor[i]?.name==="Slovensko")return;if(!confirm("Odstrániť krajinu "+ownerCountriesEditor[i].name+"?"))return;ownerCountriesEditor.splice(i,1);renderOwnerCountries();}));
}
if($("addCountryButton"))$("addCountryButton").onclick=()=>{
  const name=$("newCountryName").value.trim();
  const fee=Math.max(0,Math.floor(Number($("newCountryFee").value)||0));
  if(!name){$("ownerSettingsNotice").textContent="Zadaj názov krajiny.";return;}
  if(ownerCountriesEditor.some(c=>c.name.toLocaleLowerCase("sk")===name.toLocaleLowerCase("sk"))){$("ownerSettingsNotice").textContent="Táto krajina už existuje.";return;}
  if(ownerCountriesEditor.length>=100){$("ownerSettingsNotice").textContent="Môžeš pridať najviac 100 krajín.";return;}
  ownerCountriesEditor.push({name,fee,enabled:true,features:Object.fromEntries(Object.keys(countryFeatureLabels).map(k=>[k,true]))});
  $("newCountryName").value="";$("newCountryFee").value="0";$("ownerSettingsNotice").textContent="Krajina pridaná. Nezabudni uložiť nastavenia.";renderOwnerCountries();
};
async function loadOwnerSettings() {
  try {
    const data = await api("/api/owner/settings");
    const s = data.settings;
    const set = (id, value) => { if ($(id)) $(id).value = value ?? 0; };
    if ($("setDifficulty")) $("setDifficulty").value = s.difficulty || "medium";
    const familySettings=s.families||{};if($("familyEnabled"))$("familyEnabled").checked=familySettings.enabled!==false;if($("familyInviteOnly"))$("familyInviteOnly").checked=familySettings.invite_only===true;set("familyCreationCost",familySettings.creation_cost??100000);set("familyMaxMembers",familySettings.max_members??20);
    const featureSettings=s.criminality_features||{};if($("feature_crimes"))$("feature_crimes").checked=featureSettings.crimes!==false;if($("feature_group_robbery"))$("feature_group_robbery").checked=featureSettings.group_robbery!==false;if($("feature_shooting"))$("feature_shooting").checked=featureSettings.shooting!==false;if($("feature_player_murder"))$("feature_player_murder").checked=featureSettings.player_murder!==false;if($("feature_car_theft"))$("feature_car_theft").checked=featureSettings.car_theft!==false;if($("feature_racing"))$("feature_racing").checked=featureSettings.racing!==false;if($("feature_drugs"))$("feature_drugs").checked=featureSettings.drugs!==false;if($("feature_human_trade"))$("feature_human_trade").checked=featureSettings.human_trade!==false;if($("feature_truck_robbery"))$("feature_truck_robbery").checked=featureSettings.truck_robbery!==false;if($("feature_personal_goals"))$("feature_personal_goals").checked=featureSettings.personal_goals!==false;if($("feature_missions"))$("feature_missions").checked=featureSettings.missions!==false;if($("feature_red_light"))$("feature_red_light").checked=featureSettings.red_light!==false;if($("feature_mafia_work"))$("feature_mafia_work").checked=featureSettings.mafia_work!==false;if($("feature_daily_tasks"))$("feature_daily_tasks").checked=featureSettings.daily_tasks!==false;if($("feature_advent_calendar"))$("feature_advent_calendar").checked=featureSettings.advent_calendar!==false;if($("feature_mystery_package"))$("feature_mystery_package").checked=featureSettings.mystery_package!==false;if($("feature_pharaoh"))$("feature_pharaoh").checked=featureSettings.pharaoh!==false;if($("feature_pope"))$("feature_pope").checked=featureSettings.pope!==false;
    const drugs=s.drugs||{};if($("toggleDrugs"))$("toggleDrugs").checked=drugs.enabled!==false;set("setDrugsCooldown",drugs.cooldown_seconds??600);set("setDrugsCost",drugs.buy_cost??2500);set("setDrugsRewardMin",drugs.reward_min??4000);set("setDrugsRewardMax",drugs.reward_max??12000);set("setDrugsChance",drugs.success_chance??60);set("setDrugsJail",drugs.fail_jail_seconds??300);set("setDrugsWanted",drugs.wanted??5);set("setDrugsXpMin",drugs.xp_min??8);set("setDrugsXpMax",drugs.xp_max??18);
    const rl=s.red_light||{};if($("toggleRedLight"))$("toggleRedLight").checked=rl.enabled!==false;for(const [key,id] of [["open_cost","setRedLightOpenCost"],["max_staff","setRedLightMaxStaff"],["hire_cost","setRedLightHireCost"],["income_per_staff_hour","setRedLightStaffIncome"],["upkeep_per_staff_hour","setRedLightStaffUpkeep"],["base_income_per_level_hour","setRedLightBaseIncome"],["upgrade_cost_base","setRedLightUpgradeCost"],["pope_sale_base","setRedLightPopeBase"],["pope_sale_per_level","setRedLightPopeLevel"],["pope_sale_per_staff","setRedLightPopeStaff"],["pope_cooldown_hours","setRedLightPopeCooldown"]])set(id,rl[key]??({open_cost:50000,max_staff:12,hire_cost:5000,income_per_staff_hour:1200,upkeep_per_staff_hour:250,base_income_per_level_hour:2500,upgrade_cost_base:30000,pope_sale_base:40000,pope_sale_per_level:25000,pope_sale_per_staff:3500,pope_cooldown_hours:168}[key]));
    const pp=s.pope||{};if($("togglePope"))$("togglePope").checked=pp.enabled!==false;set("setPopeCooldown",pp.cooldown_hours??24);set("setPopeReward",pp.reward_per_hostess??12000);set("setPopeMax",pp.max_per_visit??5);
    const mw=s.mafia_work||{};if($("toggleMafiaWork"))$("toggleMafiaWork").checked=mw.enabled!==false;set("setMafiaWorkCooldown",mw.cooldown_minutes??30);set("setMafiaWorkWeekly",mw.weekly_hours??24);set("setMafiaWorkBase",mw.reward_per_hour_base??1500);set("setMafiaWorkRankStep",mw.reward_per_rank_step??250);
    const ac=s.advent_calendar||{};if($("toggleAdventCalendar"))$("toggleAdventCalendar").checked=ac.enabled!==false;if($("setAdventGiftsJson"))$("setAdventGiftsJson").value=JSON.stringify(ac.gifts||[],null,2);
    const dt=s.daily_tasks||{};if($("toggleDailyTasks"))$("toggleDailyTasks").checked=dt.enabled!==false;set("setDailyTaskReward",dt.reward_per_task??2500);set("setDailyTaskBonus",dt.completion_bonus??10000);
    const pg=s.personal_goals||{};if($("togglePersonalGoals"))$("togglePersonalGoals").checked=pg.enabled!==false;if($("setPersonalGoalsJson"))$("setPersonalGoalsJson").value=JSON.stringify(pg.goals||[],null,2);
    const tr=s.truck_robbery||{};if($("toggleTruckRobbery"))$("toggleTruckRobbery").checked=tr.enabled!==false;set("setTruckRobberyCooldown",s.timers.truck_robbery_seconds??900);set("setTruckRobberyChance",tr.base_chance??38);set("setTruckRobberyRewardMin",tr.reward_min??12000);set("setTruckRobberyRewardMax",tr.reward_max??35000);set("setTruckRobberyJail",tr.fail_jail_seconds??900);
    const ht=s.human_trade||{};if($("toggleHumanTrade"))$("toggleHumanTrade").checked=ht.enabled!==false;set("setHumanTradeCooldown",ht.cooldown_hours??24);set("setHumanTradeRefresh",ht.demand_refresh_hours??6);set("setHumanTradeJail",ht.fail_jail_seconds??600);set("setHumanTradeCash",ht.cash_per_person??5000);set("setHumanTradeCredits",ht.credits_per_person??1);const hs=ht.ships||[];for(const ship of hs){const prefix=ship.key==="skiff"?"Skiff":ship.key==="coaster"?"Coaster":"Freighter";set("setTrade"+prefix+"Rent",ship.rent);set("setTrade"+prefix+"Capacity",ship.capacity);set("setTrade"+prefix+"Risk",ship.risk);}
    set("setMysteryCooldown",s.mystery_package.cooldown_hours);set("setMysteryCashMin",s.mystery_package.cash_min);set("setMysteryCashMax",s.mystery_package.cash_max);set("setMysteryCreditsMin",s.mystery_package.credits_min);set("setMysteryCreditsMax",s.mystery_package.credits_max);set("setMysteryAmmoMin",s.mystery_package.ammo_min);set("setMysteryAmmoMax",s.mystery_package.ammo_max);if($("toggleMysteryPackage"))$("toggleMysteryPackage").checked=s.mystery_package.enabled!==false;
    set("setMinSuccessChance",s.balance.minimum_success_chance);set("setMaxSuccessChance",s.balance.maximum_success_chance);set("setPityFailures",s.balance.pity_after_failures);
    const siteContent=s.site_content||{};
    if($("siteTeamEditor"))$("siteTeamEditor").value=(siteContent.team||[]).map(m=>m.name+", "+m.title).join("\n");
    if($("siteRulesEditor"))$("siteRulesEditor").value=siteContent.rules||"";
    if($("siteInfoEditor"))$("siteInfoEditor").value=siteContent.info||"";
    set("setPharaohStoneCost",s.pharaoh.stone_cost);set("setPharaohChance",s.pharaoh.success_chance);set("setPharaohCreditsMin",s.pharaoh.credits_min);set("setPharaohCreditsMax",s.pharaoh.credits_max);set("setPharaohCashMin",s.pharaoh.cash_min);set("setPharaohCashMax",s.pharaoh.cash_max);set("setPharaohCooldown",s.pharaoh.cooldown_days);set("setPharaohJail",s.pharaoh.fail_jail_seconds);if($("togglePharaoh"))$("togglePharaoh").checked=s.pharaoh.enabled!==false;
     set("setRegCash",s.registration_rewards.cash); set("setRegBank",s.registration_rewards.bank);
    set("setRegCredits",s.registration_rewards.credits); set("setRegAmmo",s.registration_rewards.ammo); set("setRegVip",s.registration_rewards.vip_days);
    set("setMissionCashMin",s.rewards.mission_cash_min); set("setMissionCashMax",s.rewards.mission_cash_max); set("setMissionXpMin",s.rewards.mission_xp_min); set("setMissionXpMax",s.rewards.mission_xp_max);
    set("setAttackTimer",s.timers.attack_seconds); set("setMissionTimer",s.timers.mission_seconds); set("setSurrenderJail",s.timers.surrender_jail_seconds);
    const timerIds={car_theft_seconds:"setCarTheftTimer",race_seconds:"setRaceTimer",shooting_seconds:"setShootingTimer",boxing_seconds:"setBoxingTimer",hi_lo_seconds:"setHiLoTimer",safe_seconds:"setSafeTimer",case_seconds:"setCaseTimer",truck_robbery_seconds:"setTruckTimer",flight_seconds:"setFlightTimer",gym_seconds:"setGymTimer"};
    for(const [key,id] of Object.entries(timerIds))set(id,s.timers[key]);
    set("setVipBank",s.vip.bank_actions); set("setVipStock",Number(s.vip.stock_fee)*100);
    if($("toggleGroupRobbery"))$("toggleGroupRobbery").checked=s.group_robbery.enabled!==false;set("setGroupLimit",s.group_robbery.daily_limit);set("setGroupExtraAttempts",s.group_robbery.extra_attempts??5);set("priceGroupRobbery5",s.exchange_prices.groupRobbery5??35);set("setGroupMinPlayers",s.group_robbery.min_players);set("setGroupRewardMin",s.group_robbery.reward_min);set("setGroupRewardMax",s.group_robbery.reward_max);set("setGroupFailJail",s.group_robbery.fail_jail_seconds);set("setGroupChance",s.group_robbery.success_base_chance);set("setGroupRankBonus",s.group_robbery.rank_bonus);set("priceDoubleAttack",s.exchange_prices.doubleAttack);set("setAttackAmmoCost",s.combat.attack_ammo_cost);set("setAttackDamage",s.combat.attack_damage);set("setDoubleAttackDamage",s.combat.double_attack_damage);set("setAttackMinChance",s.combat.attack_min_chance);set("setAttackMaxChance",s.combat.attack_max_chance);set("setFailedHealthLoss",s.combat.failed_health_loss);set("setAttackXp",s.combat.attack_xp);set("setAttackRespect",s.combat.attack_respect);set("setAttackTargetLimit",s.combat.max_attacks_per_target_day ?? 5);set("setShootingDuration",s.shooting.session_seconds);set("setShootingXp",s.shooting.xp_per_level);set("setShootingMin",s.shooting.points_min);set("setShootingMax",s.shooting.points_max);set("setShootingPenalty",s.shooting.civilian_penalty);
    set("setVipBuildSpeed",s.vip.construction_speed); set("setVipBuildDiscount",Number(s.vip.construction_discount)*100);
    set("setVipJunkyard",s.vip.junkyard_hours); set("setVipGarage",s.vip.garage_slots);
    set("setPlayerRobberyChance",s.player_robbery.success_chance);set("setPlayerRobberyMin",s.player_robbery.steal_percent_min);set("setPlayerRobberyMax",s.player_robbery.steal_percent_max);set("setPlayerRobberyCap",s.player_robbery.max_reward);set("setPlayerRobberyJail",s.player_robbery.jail_seconds);set("setPlayerCarChance",s.player_car_theft.success_chance);set("setPlayerCarJail",s.player_car_theft.jail_seconds);set("setBailBase",s.jail.bail_base);set("setBailMinute",s.jail.bail_per_minute);set("setBailMax",s.jail.bail_max);if($("missionCatalogJson"))$("missionCatalogJson").value=JSON.stringify(s.mission_catalog||[],null,2);ownerCountriesEditor=(s.countries||[]).map(c=>({...c,features:{...(c.features||{})}}));renderOwnerCountries();if($("carTheftCatalogJson"))$("carTheftCatalogJson").value=JSON.stringify(s.car_theft_catalog||[],null,2);if($("togglePlayerRobbery"))$("togglePlayerRobbery").checked=s.player_robbery.enabled!==false;if($("togglePlayerCarTheft"))$("togglePlayerCarTheft").checked=s.player_car_theft.enabled!==false;
    set("setGarageRepair",s.garage.repair_per_percent);set("setGarageSalePercent",s.garage.sale_percent);set("setGarageMaxCars",s.garage.max_cars);set("setRaceRewardMin",s.racing.reward_min);set("setRaceRewardMax",s.racing.reward_max);set("setRaceXpMin",s.racing.xp_min);set("setRaceXpMax",s.racing.xp_max);set("setRaceTrack",s.racing.track_length);set("setRaceMinSeconds",s.racing.minimum_seconds);if($("garageCatalogJson"))$("garageCatalogJson").value=JSON.stringify(s.garage.cars,null,2);
    const priceIds={health:"priceHealth",rename:"priceRename",vip2:"priceVip2",vip15:"priceVip15",vip30:"priceVip30",bank1m:"priceBank1m",bank5m:"priceBank5m",bank15m:"priceBank15m",bankActions5:"priceBankActions5",bankActions30:"priceBankActions30",stone:"priceStone",protection12:"priceProtection12",protection24:"priceProtection24",protection48:"priceProtection48",ammo500:"priceAmmo500",ammo5000:"priceAmmo5000"};
    for(const [key,id] of Object.entries(priceIds))set(id,s.exchange_prices[key]);
    $("ownerSettingsNotice").textContent="";
  } catch(e) { $("ownerSettingsNotice").textContent=e.message; }
}
if ($("ownerSaveSettings")) $("ownerSaveSettings").onclick = async () => {
  const num = id => Number($(id).value);
  const fields=["setPopeCooldown","setPopeReward","setPopeMax","setMysteryCooldown","setMysteryCashMin","setMysteryCashMax","setMysteryCreditsMin","setMysteryCreditsMax","setMysteryAmmoMin","setMysteryAmmoMax","setMinSuccessChance","setMaxSuccessChance","setPityFailures","setPharaohStoneCost","setPharaohChance","setPharaohCreditsMin","setPharaohCreditsMax","setPharaohCashMin","setPharaohCashMax","setPharaohCooldown","setPharaohJail","setRegCash","setRegBank","setRegCredits","setRegAmmo","setRegVip","setMissionCashMin","setMissionCashMax","setMissionXpMin","setMissionXpMax","setAttackTimer","setMissionTimer" ,"setSurrenderJail","setCarTheftTimer","setRaceTimer","setShootingTimer","setBoxingTimer","setHiLoTimer","setSafeTimer","setCaseTimer","setTruckTimer","setFlightTimer","setGymTimer","setVipBank","setVipStock","setVipBuildSpeed","setVipBuildDiscount","setVipJunkyard","setVipGarage","priceHealth","priceRename","priceVip2","priceVip15","priceVip30","priceBank1m","priceBank5m","priceBank15m","priceBankActions5","priceBankActions30","priceStone","priceProtection12","priceProtection24","priceProtection48","priceAmmo500","priceAmmo5000","priceDoubleAttack","setGroupLimit","setGroupExtraAttempts","priceGroupRobbery5","setGroupMinPlayers","setGroupRewardMin","setGroupRewardMax","setGroupFailJail","setGroupChance","setGroupRankBonus","setAttackAmmoCost","setAttackDamage","setDoubleAttackDamage","setAttackMinChance","setAttackMaxChance","setFailedHealthLoss","setAttackXp","setAttackRespect","setAttackTargetLimit","setShootingDuration","setShootingXp","setShootingMin","setShootingMax","setShootingPenalty","setPlayerRobberyChance","setPlayerRobberyMin","setPlayerRobberyMax","setPlayerRobberyCap","setPlayerRobberyJail","setPlayerCarChance","setPlayerCarJail","setGarageSalePercent","setBailBase","setBailMinute","setBailMax","setDrugsCooldown","setDrugsCost","setDrugsRewardMin","setDrugsRewardMax","setDrugsChance","setDrugsJail","setDrugsWanted","setDrugsXpMin","setDrugsXpMax","setHumanTradeCooldown","setHumanTradeRefresh","setHumanTradeJail","setHumanTradeCash","setHumanTradeCredits","setTradeSkiffRent","setTradeSkiffCapacity","setTradeSkiffRisk","setTradeCoasterRent","setTradeCoasterCapacity","setTradeCoasterRisk","setTradeFreighterRent","setTradeFreighterCapacity","setTradeFreighterRisk"];
  if(fields.some(id=>!Number.isFinite(num(id))||num(id)<0)){ $("ownerSettingsNotice").textContent="Skontroluj všetky hodnoty."; return; }
  const prices={health:num("priceHealth"),rename:num("priceRename"),vip2:num("priceVip2"),vip15:num("priceVip15"),vip30:num("priceVip30"),bank1m:num("priceBank1m"),bank5m:num("priceBank5m"),bank15m:num("priceBank15m"),bankActions5:num("priceBankActions5"),bankActions30:num("priceBankActions30"),stone:num("priceStone"),protection12:num("priceProtection12"),protection24:num("priceProtection24"),protection48:num("priceProtection48"),ammo500:num("priceAmmo500"),ammo5000:num("priceAmmo5000"),doubleAttack:num("priceDoubleAttack"),groupRobbery5:num("priceGroupRobbery5")};
  let carTheftCatalog, missionCatalog, garageCars, countriesConfig;
  try { missionCatalog=JSON.parse($("missionCatalogJson").value); if(!Array.isArray(missionCatalog)) throw new Error(); }
  catch(e) { $("ownerSettingsNotice").textContent="Zoznam misií nie je platný JSON."; return; }
  try { carTheftCatalog=JSON.parse($("carTheftCatalogJson").value); if(!Array.isArray(carTheftCatalog)) throw new Error(); }
  catch(e) { $("ownerSettingsNotice").textContent="Katalóg krádeží áut nie je platný JSON."; return; }
  try { garageCars=JSON.parse($("garageCatalogJson").value); if(!Array.isArray(garageCars)) throw new Error(); }
  catch(e) { $("ownerSettingsNotice").textContent="Katalóg garáže nie je platný JSON."; return; }
  countriesConfig=ownerCountriesEditor.map(c=>({...c,fee:Math.floor(Number(c.fee)||0),features:{...(c.features||{})}}));
  const teamLines=($("siteTeamEditor")?.value||"").split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
  const team=teamLines.map(line=>{const separator=line.includes(",")?",":"|";const parts=line.split(separator);return {name:(parts[0]||"").trim(),title:(parts.slice(1).join(separator)||"Člen tímu").trim()};}).filter(member=>member.name);
  if(team.length>30){$("ownerSettingsNotice").textContent="Tím môže obsahovať najviac 30 členov.";return;}
  let adventGiftsConfig;try{adventGiftsConfig=JSON.parse($("setAdventGiftsJson")?.value||"[]");if(!Array.isArray(adventGiftsConfig))throw new Error();}catch(e){$("ownerSettingsNotice").textContent="JSON adventných darčekov nie je platný.";return;}
  let personalGoalsConfig;try{personalGoalsConfig=JSON.parse($("setPersonalGoalsJson")?.value||"[]");}catch(e){$("ownerSettingsNotice").textContent="JSON osobných cieľov nie je platný.";return;}
  const settings={criminality_features:{crimes:$("feature_crimes").checked,group_robbery:$("feature_group_robbery").checked,shooting:$("feature_shooting").checked,player_murder:$("feature_player_murder").checked,car_theft:$("feature_car_theft").checked,racing:$("feature_racing").checked,drugs:$("feature_drugs").checked,human_trade:$("feature_human_trade").checked,truck_robbery:$("feature_truck_robbery").checked,personal_goals:$("feature_personal_goals").checked,missions:$("feature_missions").checked,red_light:$("feature_red_light").checked,mafia_work:$("feature_mafia_work").checked,daily_tasks:$("feature_daily_tasks").checked,advent_calendar:$("feature_advent_calendar").checked,mystery_package:$("feature_mystery_package").checked,pharaoh:$("feature_pharaoh").checked,pope:$("feature_pope").checked},site_content:{team,rules:$("siteRulesEditor")?.value||"",info:$("siteInfoEditor")?.value||""},families:{enabled:$("familyEnabled").checked,invite_only:$("familyInviteOnly").checked,creation_cost:num("familyCreationCost"),max_members:num("familyMaxMembers")},mafia_work:{enabled:$("toggleMafiaWork").checked,cooldown_minutes:num("setMafiaWorkCooldown"),weekly_hours:num("setMafiaWorkWeekly"),reward_per_hour_base:num("setMafiaWorkBase"),reward_per_rank_step:num("setMafiaWorkRankStep")},pope:{enabled:$("togglePope").checked,cooldown_hours:num("setPopeCooldown"),reward_per_hostess:num("setPopeReward"),max_per_visit:num("setPopeMax")},red_light:{enabled:$("toggleRedLight").checked,open_cost:num("setRedLightOpenCost"),max_staff:num("setRedLightMaxStaff"),hire_cost:num("setRedLightHireCost"),income_per_staff_hour:num("setRedLightStaffIncome"),upkeep_per_staff_hour:num("setRedLightStaffUpkeep"),base_income_per_level_hour:num("setRedLightBaseIncome"),upgrade_cost_base:num("setRedLightUpgradeCost"),pope_sale_base:num("setRedLightPopeBase"),pope_sale_per_level:num("setRedLightPopeLevel"),pope_sale_per_staff:num("setRedLightPopeStaff"),pope_cooldown_hours:num("setRedLightPopeCooldown")},personal_goals:{enabled:$("togglePersonalGoals").checked,goals:personalGoalsConfig},daily_tasks:{enabled:$("toggleDailyTasks").checked,reward_per_task:num("setDailyTaskReward"),completion_bonus:num("setDailyTaskBonus")},advent_calendar:{enabled:$("toggleAdventCalendar").checked,gifts:adventGiftsConfig},countries:countriesConfig,truck_robbery:{enabled:$("toggleTruckRobbery").checked,base_chance:num("setTruckRobberyChance"),reward_min:num("setTruckRobberyRewardMin"),reward_max:num("setTruckRobberyRewardMax"),fail_jail_seconds:num("setTruckRobberyJail")},human_trade:{enabled:$("toggleHumanTrade").checked,cooldown_hours:num("setHumanTradeCooldown"),demand_refresh_hours:num("setHumanTradeRefresh"),fail_jail_seconds:num("setHumanTradeJail"),cash_per_person:num("setHumanTradeCash"),credits_per_person:num("setHumanTradeCredits"),ships:[{key:"skiff",rent:num("setTradeSkiffRent"),capacity:num("setTradeSkiffCapacity"),risk:num("setTradeSkiffRisk")},{key:"coaster",rent:num("setTradeCoasterRent"),capacity:num("setTradeCoasterCapacity"),risk:num("setTradeCoasterRisk")},{key:"freighter",rent:num("setTradeFreighterRent"),capacity:num("setTradeFreighterCapacity"),risk:num("setTradeFreighterRisk")}]},drugs:{enabled:$("toggleDrugs").checked,cooldown_seconds:num("setDrugsCooldown"),buy_cost:num("setDrugsCost"),reward_min:num("setDrugsRewardMin"),reward_max:num("setDrugsRewardMax"),success_chance:num("setDrugsChance"),fail_jail_seconds:num("setDrugsJail"),wanted:num("setDrugsWanted"),xp_min:num("setDrugsXpMin"),xp_max:num("setDrugsXpMax")},mystery_package:{enabled:$("toggleMysteryPackage").checked,cooldown_hours:num("setMysteryCooldown"),cash_min:num("setMysteryCashMin"),cash_max:num("setMysteryCashMax"),credits_min:num("setMysteryCreditsMin"),credits_max:num("setMysteryCreditsMax"),ammo_min:num("setMysteryAmmoMin"),ammo_max:num("setMysteryAmmoMax")},balance:{minimum_success_chance:num("setMinSuccessChance"),maximum_success_chance:num("setMaxSuccessChance"),pity_after_failures:num("setPityFailures")},pharaoh:{enabled:$("togglePharaoh").checked,stone_cost:num("setPharaohStoneCost"),success_chance:num("setPharaohChance"),credits_min:num("setPharaohCreditsMin"),credits_max:num("setPharaohCreditsMax"),cash_min:num("setPharaohCashMin"),cash_max:num("setPharaohCashMax"),cooldown_days:num("setPharaohCooldown"),fail_jail_seconds:num("setPharaohJail")},difficulty:$("setDifficulty").value,mission_catalog:missionCatalog,car_theft_catalog:carTheftCatalog,player_robbery:{enabled:$("togglePlayerRobbery").checked,success_chance:num("setPlayerRobberyChance"),steal_percent_min:num("setPlayerRobberyMin"),steal_percent_max:num("setPlayerRobberyMax"),max_reward:num("setPlayerRobberyCap"),jail_seconds:num("setPlayerRobberyJail")},player_car_theft:{enabled:$("togglePlayerCarTheft").checked,success_chance:num("setPlayerCarChance"),jail_seconds:num("setPlayerCarJail")},jail:{bail_base:num("setBailBase"),bail_per_minute:num("setBailMinute"),bail_max:num("setBailMax")},registration_rewards:{cash:num("setRegCash"),bank:num("setRegBank"),credits:num("setRegCredits"),ammo:num("setRegAmmo"),vip_days:num("setRegVip")},rewards:{mission_cash_min:num("setMissionCashMin"),mission_cash_max:num("setMissionCashMax"),mission_xp_min:num("setMissionXpMin"),mission_xp_max:num("setMissionXpMax")},timers:{attack_seconds:num("setAttackTimer"),mission_seconds:num("setMissionTimer"),surrender_jail_seconds:num("setSurrenderJail"),car_theft_seconds:num("setCarTheftTimer"),race_seconds:num("setRaceTimer"),shooting_seconds:num("setShootingTimer"),boxing_seconds:num("setBoxingTimer"),hi_lo_seconds:num("setHiLoTimer"),safe_seconds:num("setSafeTimer"),case_seconds:num("setCaseTimer"),truck_robbery_seconds:num("setTruckRobberyCooldown"),flight_seconds:num("setFlightTimer"),gym_seconds:num("setGymTimer")},vip:{bank_actions:num("setVipBank"),stock_fee:num("setVipStock")/100,construction_speed:num("setVipBuildSpeed"),construction_discount:num("setVipBuildDiscount")/100,junkyard_hours:num("setVipJunkyard"),garage_slots:num("setVipGarage")},exchange_prices:prices,group_robbery:{enabled:$("toggleGroupRobbery").checked,daily_limit:num("setGroupLimit"),extra_attempts:num("setGroupExtraAttempts"),min_players:num("setGroupMinPlayers"),reward_min:num("setGroupRewardMin"),reward_max:num("setGroupRewardMax"),fail_jail_seconds:num("setGroupFailJail"),success_base_chance:num("setGroupChance"),rank_bonus:num("setGroupRankBonus")},combat:{attack_ammo_cost:num("setAttackAmmoCost"),attack_damage:num("setAttackDamage"),double_attack_damage:num("setDoubleAttackDamage"),attack_min_chance:num("setAttackMinChance"),attack_max_chance:num("setAttackMaxChance"),failed_health_loss:num("setFailedHealthLoss"),attack_xp:num("setAttackXp"),attack_respect:num("setAttackRespect"),max_attacks_per_target_day:num("setAttackTargetLimit")},shooting:{session_seconds:num("setShootingDuration"),xp_per_level:num("setShootingXp"),points_min:num("setShootingMin"),points_max:num("setShootingMax"),civilian_penalty:num("setShootingPenalty")},garage:{repair_per_percent:num("setGarageRepair"),sale_percent:num("setGarageSalePercent"),max_cars:num("setGarageMaxCars"),cars:garageCars},racing:{reward_min:num("setRaceRewardMin"),reward_max:num("setRaceRewardMax"),xp_min:num("setRaceXpMin"),xp_max:num("setRaceXpMax"),track_length:num("setRaceTrack"),minimum_seconds:num("setRaceMinSeconds")}};
  try { const data=await api("/api/owner/settings",{settings});$("ownerSettingsNotice").textContent=data.result;toast(data.result); }
  catch(e){$("ownerSettingsNotice").textContent=e.message;}
};
if ($("ownerSendGift")) $("ownerSendGift").onclick = async () => {
  const username=$("giftPlayer").value;if(!username){$("ownerGiftNotice").textContent="Vyber hráča.";return;}
  const body={username,cash:Number($("giftCash").value),bank:Number($("giftBank").value),credits:Number($("giftCredits").value),xp:Number($("giftXp").value),respect:Number($("giftRespect").value),ammo:Number($("giftAmmo").value),miracle_stones:Number($("giftStones").value),vip_days:Number($("giftVip").value)};
  try{const d=await api("/api/owner/gift",body);$("ownerGiftNotice").textContent=d.result;toast(d.result);await loadOwnerPlayers();}
  catch(e){$("ownerGiftNotice").textContent=e.message;}
};
if ($("ownerFillAll")) $("ownerFillAll").onclick = async () => {
  const username=$("giftPlayer").value;if(!username){$("ownerGiftNotice").textContent="Vyber hráča.";return;}
  if(!confirm("Doplniť hráčovi hotovosť, banku, kredity, zdravie, náboje, energiu a VIP?"))return;
  try{const d=await api("/api/owner/player",{username,cash:1000000000,bank:1000000000,credits:1000000,health:100,ammo:1000000,energy:100,max_energy:100,strength:1000,weapon_power:1000,respect:1000000,miracle_stones:1000,bank_actions:1000,bank_actions_bonus:1000,vip_until:Date.now()+365*86400000});$("ownerGiftNotice").textContent="Hráč bol doplnený.";toast("Hodnoty boli doplnené.");await loadOwnerPlayers();}
  catch(e){$("ownerGiftNotice").textContent=e.message;}
};
async function ownerModeration(action,body) {
  const username=$("moderationPlayer").value;if(!username){$("ownerModerationNotice").textContent="Vyber hráča.";return;}
  try{const d=await api("/api/owner/"+action,{username,...body});$("ownerModerationNotice").textContent=d.result||"Hotovo.";toast(d.result||"Hotovo.");await loadOwnerPlayers();}
  catch(e){$("ownerModerationNotice").textContent=e.message;}
}
if($("ownerBan"))$("ownerBan").onclick=()=>ownerModeration("ban",{hours:Number($("moderationBanHours").value),reason:$("moderationReason").value});
if($("ownerPermanentBan"))$("ownerPermanentBan").onclick=()=>{if(confirm("Naozaj udeliť permanentný ban?"))ownerModeration("ban",{hours:0,reason:$("moderationReason").value});};
if($("ownerUnban"))$("ownerUnban").onclick=()=>ownerModeration("unban",{});
if($("ownerMute"))$("ownerMute").onclick=()=>ownerModeration("mute",{hours:Number($("moderationMuteHours").value),reason:$("moderationReason").value});
if($("ownerUnmute"))$("ownerUnmute").onclick=()=>ownerModeration("unmute",{});
async function loadMultiAccounts(){
  try{const d=await api("/api/owner/multi-accounts");$("multiAccountNote").textContent=d.note+" Skontrolovaných registrácií: "+d.checked+".";
    $("ownerMultiList").innerHTML=(d.groups||[]).map(g=>'<div class="owner-log-row"><b>Spoločná IP: '+esc(g.ip)+'</b><span>'+g.players.map(p=>esc(p.username)+" ("+new Date(p.created_at).toLocaleDateString("sk-SK")+")").join(", ")+'</span></div>').join("")||'<p class="owner-help">Nenašli sa účty so zhodnou uloženou IP.</p>';
  }catch(e){$("ownerMultiList").textContent=e.message;}
}
if($("ownerCheckMulti"))$("ownerCheckMulti").onclick=loadMultiAccounts;
if($("ownerResetChat"))$("ownerResetChat").onclick=async()=>{
  if(!confirm("Naozaj vymazať všetky správy v mestskom chate?"))return;
  try{const d=await api("/api/owner/reset-chat",{});$("ownerResetNotice").textContent=d.result;toast(d.result);loadChat();}
  catch(e){$("ownerResetNotice").textContent=e.message;}
};
if($("ownerResetGame"))$("ownerResetGame").onclick=async()=>{
  if(!confirm("POZOR: resetovať postup všetkých hráčov okrem majiteľa? Účty zostanú, ale peniaze a postup sa vrátia na začiatok."))return;
  if(!confirm("Posledné potvrdenie: táto akcia sa nedá vrátiť. Pokračovať?"))return;
  try{const d=await api("/api/owner/reset-game",{});$("ownerResetNotice").textContent=d.result;toast(d.result);await loadOwnerPlayers();}
  catch(e){$("ownerResetNotice").textContent=e.message;}
};


let ownerCrimeCatalog = [];
function renderOwnerCrimes() {
  const host = $("ownerCrimeRewards");
  if (!host) return;
  host.innerHTML = ownerCrimeCatalog.map((crime, index) => {
    const field = (label, key, type, min, max, value) => '<label>' + label + '<input type="' + type + '"' + (min !== null ? ' min="' + min + '"' : '') + (max !== null ? ' max="' + max + '"' : '') + ' data-owner-crime-index="' + index + '" data-owner-crime-field="' + key + '" value="' + esc(value ?? '') + '"></label>';
    return '<div class="card" style="padding:14px;min-width:0"><div class="owner-toolbar" style="justify-content:space-between"><b>' + esc(crime.name || crime.key) + '</b><button type="button" class="danger-btn" data-owner-crime-remove="' + index + '">ODSTRÁNIŤ</button></div><div class="owner-fields">' +
      field('INTERNÝ KĽÚČ','key','text',null,null,crime.key) +
      field('NÁZOV ZLOČINU','name','text',null,null,crime.name) +
      '<label>POPIS<textarea rows="2" maxlength="240" data-owner-crime-index="' + index + '" data-owner-crime-field="description">' + esc(crime.description || '') + '</textarea></label>' +
      field('MINIMÁLNA ÚROVEŇ','level','number',1,1000,crime.level ?? 1) +
      field('ZÁKLADNÁ ŠANCA (%)','baseChance','number',0,95,crime.baseChance ?? 15) +
      field('MIN. ODMENA (€)','rewardMin','number',0,100000000,crime.rewardMin ?? 0) +
      field('MAX. ODMENA (€)','rewardMax','number',0,100000000,crime.rewardMax ?? 0) +
      field('MIN. XP','xpMin','number',0,100000,crime.xpMin ?? 3) +
      field('MAX. XP','xpMax','number',0,100000,crime.xpMax ?? 9) +
      field('VÄZENIE PRI NEÚSPECHU (s)','jail','number',0,86400,crime.jail ?? 0) +
      field('PRÍRASTOK HĽADANOSTI','wanted','number',0,100,crime.wanted ?? 0) +
      '<label><input type="checkbox" data-owner-crime-index="' + index + '" data-owner-crime-field="enabled" ' + (crime.enabled !== false ? 'checked' : '') + '> POVOLIŤ TENTO ZLOČIN</label></div></div>';
  }).join('') || '<p class="owner-help">Zatiaľ nie sú vytvorené žiadne zločiny.</p>';
  host.querySelectorAll('[data-owner-crime-index]').forEach(input => {
    const update = () => {
      const index = Number(input.dataset.ownerCrimeIndex), key = input.dataset.ownerCrimeField;
      if (!ownerCrimeCatalog[index]) return;
      ownerCrimeCatalog[index][key] = input.type === 'checkbox' ? input.checked : (input.type === 'number' ? Number(input.value) : input.value);
    };
    input.addEventListener('input', update);
    input.addEventListener('change', update);
  });
  host.querySelectorAll('[data-owner-crime-remove]').forEach(button => button.addEventListener('click', () => {
    const index = Number(button.dataset.ownerCrimeRemove);
    const crime = ownerCrimeCatalog[index];
    if (!crime || !confirm('Naozaj odstrániť zločin "' + crime.name + '"?')) return;
    ownerCrimeCatalog.splice(index, 1);
    renderOwnerCrimes();
  }));
}
async function loadOwnerCrimes() {
  const notice = $('ownerCrimesNotice');
  if (notice) notice.textContent = 'Načítavam nastavenia zločinov…';
  try {
    const data = await api('/api/owner/settings');
    const settings = data.settings || {};
    ownerCrimeCatalog = Array.isArray(settings.crime_catalog) ? settings.crime_catalog.map(crime => ({...crime})) : [];
    if ($('ownerCrimesEnabled')) $('ownerCrimesEnabled').checked = settings.criminality_features?.crimes !== false;
    if ($('ownerCrimeCooldown')) $('ownerCrimeCooldown').value = Number(settings.timers?.crime_seconds ?? 90);
    if ($('ownerCrimeMinChance')) $('ownerCrimeMinChance').value = Number(settings.balance?.minimum_success_chance ?? 15);
    if ($('ownerCrimeMaxChance')) $('ownerCrimeMaxChance').value = Number(settings.balance?.maximum_success_chance ?? 90);
    if ($('ownerCrimePityFailures')) $('ownerCrimePityFailures').value = Number(settings.balance?.pity_after_failures ?? 3);
    renderOwnerCrimes();
    if (notice) notice.textContent = 'Načítané. Uprav jednotlivé polia a ulož všetky zmeny.';
  } catch (error) {
    if (notice) notice.textContent = error.message;
  }
}
if ($('ownerAddCrime')) $('ownerAddCrime').onclick = () => {
  const input = $('ownerNewCrimeName');
  const name = input?.value.trim() || '';
  if (!name) { $('ownerCrimesNotice').textContent = 'Najprv zadaj názov nového zločinu.'; return; }
  if (ownerCrimeCatalog.length >= 30) { $('ownerCrimesNotice').textContent = 'Môžeš mať najviac 30 zločinov.'; return; }
  const key = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 32);
  if (!key || ownerCrimeCatalog.some(crime => crime.key === key)) { $('ownerCrimesNotice').textContent = 'Z tohto názvu vznikol prázdny alebo už použitý kľúč. Zmeň názov.'; return; }
  ownerCrimeCatalog.push({key,name,description:'',level:1,baseChance:15,rewardMin:0,rewardMax:0,xpMin:3,xpMax:9,jail:300,wanted:1,enabled:true});
  input.value = '';
  renderOwnerCrimes();
  $('ownerCrimesNotice').textContent = 'Zločin pridaný. Nezabudni uložiť zmeny.';
};
if ($('ownerSaveCrimeRewards')) $('ownerSaveCrimeRewards').onclick = async () => {
  const notice = $('ownerCrimesNotice'), button = $('ownerSaveCrimeRewards');
  try {
    const updated = ownerCrimeCatalog.map((crime, index) => {
      const read = key => document.querySelector('[data-owner-crime-index="' + index + '"][data-owner-crime-field="' + key + '"]');
      const value = key => read(key)?.value ?? '';
      const number = key => Number(value(key));
      const integer = (key, min, max) => {
        const n = number(key);
        if (!Number.isSafeInteger(n) || n < min || n > max) throw new Error('Neplatná hodnota poľa "' + key + '" pri zločine ' + (value('name') || crime.key) + '.');
        return n;
      };
      const key = String(value('key')).trim(), name = String(value('name')).trim();
      if (!/^[a-z0-9_-]{1,32}$/.test(key) || !name || name.length > 80) throw new Error('Skontroluj interný kľúč a názov zločinu.');
      const rewardMin = integer('rewardMin',0,100000000), rewardMax = integer('rewardMax',0,100000000);
      const xpMin = integer('xpMin',0,100000), xpMax = integer('xpMax',0,100000);
      if (rewardMax < rewardMin || xpMax < xpMin) throw new Error('Maximálna odmena a XP musia byť aspoň minimálne pri zločine ' + name + '.');
      return {key,name,description:String(value('description')).slice(0,240),level:integer('level',1,1000),baseChance:integer('baseChance',0,95),rewardMin,rewardMax,xpMin,xpMax,jail:integer('jail',0,86400),wanted:integer('wanted',0,100),enabled:!!read('enabled')?.checked};
    });
    const keys = new Set();
    for (const crime of updated) {
      if (keys.has(crime.key)) throw new Error('Interný kľúč "' + crime.key + '" je použitý viackrát.');
      keys.add(crime.key);
    }
    const cooldown = Number($('ownerCrimeCooldown')?.value), minChance = Number($('ownerCrimeMinChance')?.value);
    const maxChance = Number($('ownerCrimeMaxChance')?.value), pity = Number($('ownerCrimePityFailures')?.value);
    if (!Number.isSafeInteger(cooldown) || cooldown < 0 || cooldown > 86400) throw new Error('Čakacia doba musí byť od 0 do 86 400 sekúnd.');
    if (!Number.isSafeInteger(minChance) || minChance < 1 || minChance > 95 || !Number.isSafeInteger(maxChance) || maxChance < minChance || maxChance > 95) throw new Error('Skontroluj minimálnu a maximálnu účinnú šancu (1–95 %).');
    if (!Number.isSafeInteger(pity) || pity < 1 || pity > 10) throw new Error('Garantovaný úspech nastav od 1 do 10 neúspechov.');
    button.disabled = true;
    if (notice) notice.textContent = 'Ukladám kompletné nastavenia zločinov…';
    await api('/api/owner/settings', {settings:{crime_catalog:updated,balance:{minimum_success_chance:minChance,maximum_success_chance:maxChance,pity_after_failures:pity},timers:{crime_seconds:cooldown},criminality_features:{crimes:!!$('ownerCrimesEnabled')?.checked}}});
    ownerCrimeCatalog = updated;
    if (notice) notice.textContent = 'Všetky nastavenia zločinov boli uložené.';
    toast('Nastavenia zločinov boli uložené.');
  } catch (error) {
    if (notice) notice.textContent = error.message;
  } finally { button.disabled = false; }
};

const OWNER_TIMER_FIELDS=[["timers.attack_seconds","Útok na hráča","sekundy",1,86400],["timers.mission_seconds","Misie – čakacia doba","sekundy",1,86400],["timers.surrender_jail_seconds","Väzenie po vzdaní","sekundy",0,86400],["timers.car_theft_seconds","Systémová krádež auta","sekundy",1,86400],["timers.race_seconds","Preteky – čakacia doba","sekundy",1,86400],["timers.shooting_seconds","Strelnica – čakacia doba","sekundy",1,86400],["timers.boxing_seconds","Boxerský klub","sekundy",1,86400],["timers.hi_lo_seconds","Hi-Lo","sekundy",1,86400],["timers.safe_seconds","Trezor","sekundy",1,86400],["timers.case_seconds","Otváranie kufríka","sekundy",1,86400],["timers.truck_robbery_seconds","Lúpež kamiónu","sekundy",1,86400],["timers.flight_seconds","Let","sekundy",1,86400],["timers.gym_seconds","Posilňovňa","sekundy",1,86400],["shooting.session_seconds","Dĺžka streleckej hry","sekundy",10,120],["racing.minimum_seconds","Minimálny čas pretekov","sekundy",1,10000000],["drugs.cooldown_seconds","Drogová aktivita – čakanie","sekundy",1,86400],["human_trade.cooldown_hours","Námorná udalosť – čakanie","hodiny",1,168],["human_trade.demand_refresh_hours","Obnova dopytu námornej udalosti","hodiny",1,24],["mystery_package.cooldown_hours","Záhadný balíček – čakanie","hodiny",1,168],["pharaoh.cooldown_days","Faraón – čakanie","dni",1,365],["pope.cooldown_hours","Pápež – čakanie","hodiny",1,720],["red_light.pope_cooldown_hours","Predaj v červenej zóne – čakanie","hodiny",1,720],["mafia_work.cooldown_minutes","Práca pre mafiu – čakanie","minúty",1,1440]].map(([path,label,unit,min,max])=>({path,label,unit,min,max}));
function ownerTimerValue(settings,path){return path.split(".").reduce((value,key)=>value?.[key],settings);}
async function loadOwnerTimers(){
 const host=$("ownerTimerFields"),notice=$("ownerTimerNotice");if(!host)return;
 if(notice)notice.textContent="Načítavam časovače…";
 try{
  const data=await api("/api/owner/settings"),settings=data.settings||{};
  host.innerHTML=OWNER_TIMER_FIELDS.map(field=>'<label>'+esc(field.label)+' ('+esc(field.unit)+')<input type="number" step="1" min="'+field.min+'" max="'+field.max+'" data-owner-timer="'+esc(field.path)+'" value="'+Number(ownerTimerValue(settings,field.path)??0)+'"></label>').join("");
  if(notice)notice.textContent="Upravené hodnoty sa použijú pri ďalšom spustení časovača. Aktuálne bežiace časovače hráčov sa spätne nemenia. Zločiny zostávajú bez zásahu.";
 }catch(error){if(notice)notice.textContent=error.message;}
}
if($("ownerSaveTimers"))$("ownerSaveTimers").onclick=async()=>{
 const button=$("ownerSaveTimers"),notice=$("ownerTimerNotice");
 try{
  const settings={};
  for(const field of OWNER_TIMER_FIELDS){
   const input=document.querySelector('[data-owner-timer="'+field.path+'"]'),value=Number(input?.value);
   if(!Number.isSafeInteger(value)||value<field.min||value>field.max)throw new Error("Skontroluj čas: "+field.label+". Povolený rozsah je "+field.min+" až "+field.max+" "+field.unit+".");
   const [section,key]=field.path.split(".");if(!settings[section])settings[section]={};settings[section][key]=value;
  }
  button.disabled=true;if(notice)notice.textContent="Ukladám časovače…";
  await api("/api/owner/settings",{settings});
  if(notice)notice.textContent="Časovače boli úspešne uložené. Zločiny a ostatné nastavenia zostali nezmenené.";
 }catch(error){if(notice)notice.textContent=error.message;}
 finally{button.disabled=false;}
};

async function loadOwnerGroupRobbery(){
 const notice=$("ownerGroupNotice");if(notice)notice.textContent="Načítavam nastavenia…";
 try{
  const {settings:s}=await api("/api/owner/settings"),g=s.group_robbery||{},roles=Array.isArray(g.roles)?g.roles:[{name:"Veliteľ",percent:40},{name:"Šofér",percent:35},{name:"Technik",percent:25}];
  $("ownerGroupEnabled").checked=g.enabled!==false;
  for(const [id,value] of [["ownerGroupDaily",g.daily_limit??5],["ownerGroupExtra",g.extra_attempts??5],["ownerGroupPrice",s.exchange_prices?.groupRobbery5??35],["ownerGroupMin",g.reward_min??3000],["ownerGroupMax",g.reward_max??12000],["ownerGroupChance",g.success_base_chance??35],["ownerGroupRankBonus",g.rank_bonus??3],["ownerGroupJail",g.fail_jail_seconds??300],["ownerGroupXp",g.xp_reward??40]])$(id).value=value;
  for(let i=0;i<3;i++){const role=roles[i]||{};$("ownerGroupRole"+(i+1)+"Name").value=role.name||"";$("ownerGroupRole"+(i+1)+"Percent").value=role.percent??0;}
  if(notice)notice.textContent="Nastavenia načítané. Posádka zostáva pevne trojčlenná.";
 }catch(error){if(notice)notice.textContent=error.message;}
}
if($("ownerGroupReload"))$("ownerGroupReload").onclick=loadOwnerGroupRobbery;
if($("ownerGroupSave"))$("ownerGroupSave").onclick=async()=>{
 const button=$("ownerGroupSave"),notice=$("ownerGroupNotice");
 try{
  const number=id=>{const n=Number($(id).value);if(!Number.isSafeInteger(n)||n<0)throw new Error("Skontroluj číselné nastavenia skupinovej lúpeže.");return n;};
  const roles=[1,2,3].map(i=>({key:["leader","driver","hacker"][i-1],name:$("ownerGroupRole"+i+"Name").value.trim(),percent:number("ownerGroupRole"+i+"Percent")}));
  if(roles.some(role=>!role.name)||roles.reduce((sum,role)=>sum+role.percent,0)!==100)throw new Error("Vyplň tri názvy úloh a nastav percentá tak, aby spolu tvorili presne 100 %.");
  const daily=number("ownerGroupDaily"),extra=number("ownerGroupExtra"),price=number("ownerGroupPrice"),min=number("ownerGroupMin"),max=number("ownerGroupMax"),chance=number("ownerGroupChance"),rank=number("ownerGroupRankBonus"),jail=number("ownerGroupJail"),xp=number("ownerGroupXp");
  if(daily>100||extra>100||price>1000000||max<min||chance>95||rank>100||jail>86400||xp>100000)throw new Error("Niektorá hodnota je mimo povoleného rozsahu.");
  button.disabled=true;if(notice)notice.textContent="Ukladám nastavenia skupinovej lúpeže…";
  const data=await api("/api/owner/settings",{settings:{group_robbery:{enabled:$("ownerGroupEnabled").checked,daily_limit:daily,extra_attempts:extra,min_players:3,reward_min:min,reward_max:max,success_base_chance:chance,rank_bonus:rank,fail_jail_seconds:jail,xp_reward:xp,roles},exchange_prices:{groupRobbery5:price}}});
  if(notice)notice.textContent=data.result||"Nastavenia uložené.";toast("Nastavenia skupinovej lúpeže boli uložené.");
 }catch(error){if(notice)notice.textContent=error.message;}
 finally{button.disabled=false;}
};
const ownerTabButtons = document.querySelectorAll("[data-owner-tab]");
ownerTabButtons.forEach(button => button.onclick = () => {
  const tab = button.dataset.ownerTab;
  document.querySelectorAll(".owner-tab").forEach(el => el.hidden = true);
  const target = $("owner" + tab[0].toUpperCase() + tab.slice(1) + "Tab");
  if (target) target.hidden = false;
  if (tab === "settings") loadOwnerSettings();
  if (tab === "groupRobbery") loadOwnerGroupRobbery();
  if (tab === "crimes") loadOwnerCrimes();
  if (tab === "timers") loadOwnerTimers();
  if (tab === "team") loadOwnerTeam();
  if (tab === "audit") loadOwnerAudit();
  if (tab === "multi") loadMultiAccounts();
  if (tab === "chat") loadOwnerChatHistory();
});
async function loadOwnerTeam() {
  try {
    const [players, team] = await Promise.all([api("/api/owner/players"), api("/api/owner/team")]);
    const select = $("staffPlayer");
    const previous = select.value;
    select.innerHTML = '<option value="">Vyber hráča</option>' + (players.players || []).map(p => '<option value="' + esc(p.username) + '">' + esc(p.username) + '</option>').join("");
    if ([...select.options].some(o => o.value === previous)) select.value = previous;
    const selectedMember=(team.members||[]).find(m=>m.username===select.value);if(selectedMember&&$("staffColor"))$("staffColor").value=/^#[0-9a-fA-F]{6}$/.test(selectedMember.staff_color||"")?selectedMember.staff_color:"#b88a43";if($("staffTitle"))$("staffTitle").value=selectedMember?.staff_title||"";
    $("ownerTeamList").innerHTML = (team.members || []).map(m => '<div class="owner-log-row"><b style="color:'+(/^#[0-9a-fA-F]{6}$/.test(m.staff_color||"")?m.staff_color:"#b88a43")+'">'+esc(m.username)+'</b><span>'+esc(m.staff_title||m.role)+'</span><small>'+esc(Object.entries(m.staff_permissions||{}).filter(x=>x[1]).map(x=>x[0]).join(", ")||"bez práv")+'</small></div>').join("") || '<p class="owner-help">Tím zatiaľ nemá členov.</p>';
  } catch(e) { $("ownerTeamList").textContent = e.message; }
}
if($("staffPlayer"))$("staffPlayer").onchange=async()=>{try{const d=await api("/api/owner/team");const m=(d.members||[]).find(x=>x.username===$("staffPlayer").value);if(m){$("staffRole").value=m.role;$("staffColor").value=/^#[0-9a-fA-F]{6}$/.test(m.staff_color||"")?m.staff_color:"#b88a43";$("staffTitle").value=m.staff_title||"";for(const [id,key] of [["permPlayers","player_management"],["permChat","chat_moderation"],["permLogs","view_logs"],["permSettings","game_settings"]])$(id).checked=!!m.staff_permissions?.[key];}}catch(e){toast(e.message);}};
if ($("staffSave")) $("staffSave").onclick = async () => {
  const username = $("staffPlayer").value;
  if (!username) { toast("Najprv vyber hráča."); return; }
  const permissions = {
    player_management: $("permPlayers").checked,
    chat_moderation: $("permChat").checked,
    view_logs: $("permLogs").checked,
    game_settings: $("permSettings").checked
  };
  try {
    await api("/api/owner/staff", { username, role: $("staffRole").value, permissions, staff_color: $("staffColor").value, staff_title: $("staffTitle").value });
    toast("Rola a práva boli uložené.");
    loadOwnerTeam();
  } catch(e) { toast(e.message); }
};
async function loadOwnerAudit() {
  try {
    const data = await api("/api/owner/audit");
    $("ownerAuditList").innerHTML = (data.logs || []).map(log => '<div class="owner-log-row"><b>' + esc(log.action) + '</b><span>' + esc(log.actor_username) + ' (' + esc(log.actor_role) + ')</span><small>' + esc(log.target_username || "—") + ' · ' + new Date(log.created_at).toLocaleString("sk-SK") + '</small><small>' + esc(JSON.stringify(log.details || {})) + '</small></div>').join("") || '<p class="owner-help">Zatiaľ bez záznamov.</p>';
  } catch(e) { $("ownerAuditList").textContent = e.message; }
}
async function loadOwnerChatHistory() {
  try {
    const data = await api("/api/owner/chat-history");
    $("ownerChatList").innerHTML = (data.messages || []).map(m => '<div class="owner-log-row"><b>' + esc(m.username) + '</b><span>' + esc(m.message) + '</span><small>' + new Date(m.created_at).toLocaleString("sk-SK") + '</small><button type="button" class="danger-btn" data-owner-chat-delete="' + esc(m.id) + '">VYMAZAŤ SPRÁVU</button></div>').join("") || '<p class="owner-help">Chat je zatiaľ prázdny.</p>';
  } catch(e) { $("ownerChatList").textContent = e.message; }
}
if ($("ownerChatList")) $("ownerChatList").addEventListener("click", async event => {
  const button = event.target.closest("[data-owner-chat-delete]");
  if (!button) return;
  if (!confirm("Naozaj chceš odstrániť túto správu z verejného chatu?")) return;
  button.disabled = true;
  try {
    const data = await api("/api/owner/delete-chat-message", { id: Number(button.dataset.ownerChatDelete) });
    toast(data.result || "Správa bola odstránená.");
    await loadOwnerChatHistory();
  } catch (error) { toast(error.message); button.disabled = false; }
});

function formatCountdown(seconds) {
  const s=Math.max(0,Number(seconds||0));
  const h=String(Math.floor(s/3600)).padStart(2,"0");
  const m=String(Math.floor((s%3600)/60)).padStart(2,"0");
  const sec=String(s%60).padStart(2,"0");
  return h+":"+m+":"+sec;
}
let timerData=[];
let carTheftCooldownRemaining=0;
let playerRobberyReadyAt=0;
function updatePlayerRobberyButton(){const b=$("randomPlayerRobbery");if(!b)return;const jailed=Number(player?.jail_until||0)>Date.now(),level=Number(player?.level||1);b.disabled=jailed||level<10;b.textContent=jailed?"VO VÄZENÍ":level<10?"OD ÚROVNE 10":"OKRADNÚŤ NÁHODNÉHO HRÁČA";}
function updatePlayerCarTheftButton(){const b=$("randomPlayerCarTheft");if(!b)return;const jailed=Number(player?.jail_until||0)>Date.now(),level=Number(player?.level||1);b.disabled=jailed||level<15;b.textContent=jailed?"VO VÄZENÍ":level<15?"OD ÚROVNE 15":"POKÚSIŤ SA UKRADNÚŤ AUTO";}
async function loadTimers() {
  if(!player || !$("timerGrid")) return;
  try {
    const data=await api("/api/timers");
    timerData=(data.timers||[]);
    renderTimers();
  } catch(e) { $("timerGrid").textContent=e.message; }
}
function updateActionCooldownNotices(){const car=$("carTheftCooldownInfo");if(car)car.textContent=carTheftCooldownRemaining>0?"ĎALŠIA KRÁDEŽ AUTA BUDE DOSTUPNÁ O "+formatCountdown(carTheftCooldownRemaining):"KRÁDEŽ AUTA JE PRIPRAVENÁ";}
function renderTimers() {
  const box=$("timerGrid"); if(!box) return;
  box.innerHTML=timerData.map(t=>'<article class="timer-row card" data-timer-action="'+esc(t.key)+'" title="Otvoriť akciu"><span class="timer-icon">'+esc(t.icon)+'</span><b>'+esc(t.name)+'</b><strong class="'+(t.remaining>0?'waiting':'ready')+'" data-timer-key="'+esc(t.key)+'">'+(t.remaining>0?formatCountdown(t.remaining):'PRIPRAVENÉ')+'</strong></article>').join("");
}
setInterval(()=>{
  if(!timerData.length) return;
  timerData=timerData.map(t=>({...t,remaining:Math.max(0,t.remaining-1)}));
  renderTimers();
  carTheftCooldownRemaining=Math.max(0,carTheftCooldownRemaining-1);updateActionCooldownNotices();updatePlayerRobberyButton();
},1000);

const adventNavButton=document.querySelector('[data-page="advent"]');
if(adventNavButton){const today=new Date();adventNavButton.hidden=!(today.getUTCMonth()===11&&today.getUTCDate()>=1&&today.getUTCDate()<=27);}
function activatePage(page) {
  if(page==="advent"&&adventNavButton?.hidden)return;
  document.querySelectorAll("[data-page]").forEach(item => item.classList.toggle("active", item.dataset.page === page));
  document.querySelectorAll("[data-page-panel]").forEach(panel => panel.classList.toggle("active", panel.dataset.pagePanel === page));
  if (page === "timers") { loadTimers(); loadGroupRobbery(); }
  if (["public-team","public-rules","public-info"].includes(page)) loadPublicSiteContent();
  if (page === "crimes") loadCrimes();
  if (page === "drugs") loadDrugs();
  if (page === "human-trade") loadHumanTrade();
  if (page === "truck-robbery") loadTruckRobbery();
  if (page === "personal-goals") loadPersonalGoals();
  if (page === "red-light") loadRedLight();
  if (page === "pope") loadPope();
  if (page === "mafia-work") loadMafiaWork();
  if (page === "daily-tasks") loadDailyTasks();
  if (page === "advent") loadAdventCalendar();
  if (page === "pharaoh") loadPharaoh();
  if (page === "group-robbery") loadGroupRobbery();
  if (page === "murder") loadMurderPlayers();
  if (page === "pharaoh") loadPharaoh();
  if (page === "missions") loadMissions();
  if (page === "cars") loadGarage();
  if (page === "racing") loadGarage();
  if (page === "car-thefts") loadCars();
  if (page === "boxing") loadBoxing();
  if (page === "shooting") loadShooting();
  if (page === "world") loadWorld();
  if (page === "mystery-package") loadMysteryPackage();
  if (page === "exchange") loadExchange();
  if (page === "family") loadFamily();
}
document.querySelectorAll("[data-page]").forEach(button => button.addEventListener("click", () => activatePage(button.dataset.page)));
async function loadPublicSiteContent(){
  try{
    const data=await api("/api/site-content");const content=data.site_content||{};
    const team=$("publicTeamList");if(team){const members=Array.isArray(content.team)?content.team:[];team.innerHTML=members.map(member=>{const color=/^#[0-9a-fA-F]{6}$/.test(member.color||"")?member.color:"#b88a43";const owner=member.title==="Majiteľ hry";return '<article class="public-team-card" style="--team-member-color:'+color+';border-color:'+color+';box-shadow:0 0 14px '+color+'55,inset 0 0 18px '+color+'18"><span class="team-avatar" style="background:'+color+'33;border:1px solid '+color+';color:'+color+';box-shadow:0 0 12px '+color+'66">♟</span><div><b style="color:'+color+';text-shadow:0 0 10px '+color+'88">'+esc(member.name)+'</b><small class="'+(owner?"team-role-owner":"")+'" style="'+(!owner?"color:"+color+";text-shadow:0 0 8px "+color+"66;":"")+'">'+esc(member.title)+'</small></div></article>';}).join("")||'<p class="owner-help">Informácie o členoch tímu budú doplnené.</p>';}
    if($("publicRulesText"))$("publicRulesText").textContent=content.rules||"Pravidlá zatiaľ nie sú nastavené.";
    if($("publicInfoText"))$("publicInfoText").textContent=content.info||"Informácie o hre zatiaľ nie sú nastavené.";
  }catch(error){if($("publicTeamList"))$("publicTeamList").textContent=error.message;}
}
if ($("timerGrid")) $("timerGrid").addEventListener("click", event => {
  const key = event.target.closest("[data-timer-action]")?.dataset.timerAction;
  if (key === "jail") activatePage("profile");
  else if (key === "crime") activatePage("crimes");
  else if (key === "group-robbery") activatePage("group-robbery");
  else if (key === "car") activatePage("car-thefts");
  else if (key === "attack") activatePage("profile");
  else if (key === "shooting") activatePage("shooting");
  else if (key === "boxing") activatePage("boxing");
  else if (key === "mission") activatePage("missions");
  else if (key === "player_robbery") activatePage("crimes");
  else if (key === "player_car") activatePage("car-thefts");
  else if (key === "truck-robbery") activatePage("truck-robbery");
  else if (key === "human-trade") activatePage("human-trade");
  else if (key === "drugs") activatePage("drugs");
  else if (key === "mystery-package") activatePage("mystery-package");
  else if (key === "mafia-work") activatePage("mafia-work");
  else if (key === "red-light-sale") activatePage("red-light");
  else if (key === "race") activatePage("cars");
});

function updateMysteryPackageClock(){const button=$("mysteryPackageOpen");if(!button||!mysteryPackageReadyAt)return;const left=Math.max(0,Math.ceil((mysteryPackageReadyAt-Date.now())/1000));button.disabled=left>0;button.textContent=left>0?"BALÍČEK O "+formatCountdown(left):"OTVORIŤ ZÁHADNÝ BALÍČEK";}
function updateGameClock() {
  const el = $("gameClock");
  if (el) el.textContent = new Date().toLocaleTimeString("sk-SK", {hour12:false});
  updateMysteryPackageClock();
}
updateGameClock();
setInterval(updateGameClock, 1000);

const shootingTargets=()=>Array.from(document.querySelectorAll(".range-target"));
function shootingRankName(skill){const level=Number(skill||0);return level>=75?'Legenda strelnice':level>=50?'Majster streľby':level>=30?'Elitný strelec':level>=15?'Ostrostrelec':level>=5?'Strelec':'Začiatočník';}
function setShootingTargetSpeed(skill){const level=Math.max(0,Number(skill||0));shootingTargets().forEach((target,index)=>{target.dataset.speed=String(Math.max(300,1450-level*12+index*28));});}
function moveShootingTargets(){shootingTargets().forEach(target=>{if(target.disabled)return;const x=7+Math.random()*86,y=9+Math.random()*76;const speed=Math.max(300,Number(target.dataset.speed||1100));target.style.transitionDuration=speed+'ms';target.style.left=x+'%';target.style.top=y+'%';});}
function startShootingMovement(){if(shootingMoveHandle)clearInterval(shootingMoveHandle);shootingTargets().forEach(target=>{target.disabled=false;target.style.opacity='1';});moveShootingTargets();shootingMoveHandle=setInterval(moveShootingTargets,1150);}
function stopShootingMovement(){if(shootingMoveHandle){clearInterval(shootingMoveHandle);shootingMoveHandle=null;}shootingTargets().forEach(target=>{target.disabled=true;});}
function updateShootingClock(){const left=Math.max(0,Math.ceil((shootingSessionUntil-Date.now())/1000));setText("shootingTime",left);if(left<=0&&shootingSessionUntil){$("shootingFire").disabled=true;stopShootingMovement();$("shootingStartOverlay").hidden=false;$("shootingStartOverlay").innerHTML='<span class="start-scope">✓</span><b>VÝZVA DOKONČENÁ</b><small>SKÓRE: '+shootingScore+' XP · SKÚS ZNOVA PO OBNOVENÍ</small>';if(!shootingFinished){shootingFinished=true;setText("shootingResult","Čas vypršal! Tvoje skóre: "+shootingScore+" XP.");}if(shootingTimerHandle){clearInterval(shootingTimerHandle);shootingTimerHandle=null;}}}
async function loadShooting(){
  if(!player)return;
  const start=$("shootingStart"),overlay=$("shootingStartOverlay"),fire=$("shootingFire");
  try{
    const d=await api("/api/shooting");
    setText("shootingSkill",d.skill);
    setText("shootingRank",shootingRankName(d.skill));
    setText("shootingXp",d.xp+" / "+d.xpToNext+" XP do ďalšej úrovne");
    setText("shootingAmmo",d.ammo);
    const progress=$("shootingProgress");
    if(progress)progress.style.width=Math.min(100,d.xp/Math.max(1,d.xpToNext)*100)+"%";
    shootingSessionUntil=Number(d.sessionUntil||0);
    shootingFinished=false;
    setShootingTargetSpeed(d.skill);
    const active=shootingSessionUntil>Date.now();
    const waiting=Number(d.nextAt||0)>Date.now();
    if(fire)fire.disabled=!active||Number(d.ammo)<=0;
    if(start)start.disabled=active||waiting||Number(d.ammo)<=0;
    if(overlay){
      overlay.hidden=active;
      overlay.disabled=false;
      if(!active){
        overlay.innerHTML=waiting
          ? '<span class="start-scope">◷</span><b>STREĽBA SA OBNOVÍ NESKÔR</b><small>ČAS: '+formatCountdown(Math.ceil((Number(d.nextAt)-Date.now())/1000))+'</small>'
          : '<span class="start-scope">◎</span><b>VSTÚPIŤ NA STRELNICU</b><small>KLIKNI A ZAČNI PRIAMU STREĽBU</small>';
      }
    }
    shootingTargets().forEach(t=>{t.disabled=!active||Number(d.ammo)<=0;t.style.opacity=active&&Number(d.ammo)>0?"1":"";});
    if(active){
      startShootingMovement();
      if(!shootingTimerHandle)shootingTimerHandle=setInterval(updateShootingClock,250);
    }else{
      stopShootingMovement();
      if(shootingTimerHandle){clearInterval(shootingTimerHandle);shootingTimerHandle=null;}
      setText("shootingTime",Math.max(0,Math.ceil((shootingSessionUntil-Date.now())/1000)));
    }
    updateShootingClock();
    if(!Number(d.ammo))setText("shootingResult","Nemáš náboje. Doplň si ich v hre a potom sa vráť na strelnicu.");
    else if(waiting&&!active)setText("shootingResult","Ďalšia streľba bude dostupná o "+formatCountdown(Math.ceil((Number(d.nextAt)-Date.now())/1000))+".");
  }catch(e){
    setText("shootingResult","Strelnicu sa nepodarilo načítať: "+e.message);
    if(start)start.disabled=true;
    if(fire)fire.disabled=true;
  }
}
async function beginShooting(){
  if(shootingBusy||shootingSessionUntil>Date.now())return;
  shootingBusy=true;
  const start=$("shootingStart"),overlay=$("shootingStartOverlay");
  if(start)start.disabled=true;
  if(overlay){overlay.disabled=true;overlay.innerHTML='<span class="start-scope">…</span><b>SPÚŠŤAM STREĽBU</b><small>ČAKAJ CHVÍĽU</small>';}
  setText("shootingResult","Pripájam strelnicu…");
  try{
    const d=await api("/api/shooting/start",{});
    if(d.player)render(d.player);
    shootingSessionUntil=Number(d.sessionUntil||0);
    shootingScore=0;shootingFinished=false;
    setText("shootingScore",0);setText("shootingResult",d.result||"Streľba sa začala.");
    setText("shootingTime",40);
    setShootingTargetSpeed(d.player?.shooting_skill||0);setText("shootingRank",shootingRankName(d.player?.shooting_skill||0));
    if($("shootingFire"))$("shootingFire").disabled=false;
    if(start)start.disabled=true;
    if(overlay){overlay.hidden=true;overlay.disabled=false;}
    startShootingMovement();
    if(shootingTimerHandle)clearInterval(shootingTimerHandle);
    shootingTimerHandle=setInterval(updateShootingClock,200);
    updateShootingClock();
  }catch(e){
    setText("shootingResult",e.message||"Streľbu sa nepodarilo spustiť.");
    if(overlay){overlay.hidden=false;overlay.disabled=false;overlay.innerHTML='<span class="start-scope">◎</span><b>VSTÚPIŤ NA STRELNICU</b><small>KLIKNI A ZAČNI PRIAMU STREĽBU</small>';}
    if(start)start.disabled=false;
    await loadShooting();
  }finally{shootingBusy=false;}
}
if($("shootingStart"))$("shootingStart").addEventListener("click",event=>{event.preventDefault();beginShooting();});
if($("shootingStartOverlay"))$("shootingStartOverlay").addEventListener("click",event=>{event.preventDefault();beginShooting();});
async function shootAtTarget(targetType,target){
  if(shootingBusy||!shootingSessionUntil||shootingSessionUntil<=Date.now()||$("shootingFire")?.disabled)return;
  if(target?.disabled)return;
  shootingBusy=true;
  if(target)target.disabled=true;
  try{
    const d=await api("/api/shooting/fire",{targetType:targetType||"miss"});
    if(d.player)render(d.player);
    shootingScore+=Number(d.points||0);
    setText("shootingScore",shootingScore);
    setText("shootingResult",d.result||"Výstrel bol zaznamenaný.");
    setText("shootingAmmo",d.ammo);
    setText("shootingSkill",d.skill);
    setText("shootingRank",shootingRankName(d.skill));
    setText("shootingXp",d.xp+" / "+(d.xpToNext||100)+" XP do ďalšej úrovne");
    const progress=$("shootingProgress");
    if(progress)progress.style.width=Math.min(100,d.xp/(d.xpToNext||100)*100)+"%";
    setShootingTargetSpeed(d.skill);
    if(target){target.classList.add("hit");setTimeout(()=>target.classList.remove("hit"),160);}
    if(Number(d.remaining)<=0||Number(d.ammo)<=0){
      if($("shootingFire"))$("shootingFire").disabled=true;
      stopShootingMovement();
      await loadShooting();
    }
  }catch(e){
    setText("shootingResult","Výstrel sa nepodaril: "+e.message);
    await loadShooting();
  }finally{
    shootingBusy=false;
    if(target&&shootingSessionUntil>Date.now()&&Number($("shootingAmmo")?.textContent||0)>0)target.disabled=false;
  }
}
const shootingRange=$("shootingRange");
if(shootingRange){
  shootingTargets().forEach(target=>target.addEventListener("click",event=>{
    event.preventDefault();
    event.stopPropagation();
    shootAtTarget(target.dataset.tier||"miss",target);
  }));
  shootingRange.addEventListener("click",event=>{
    if(event.target.closest(".shooting-start-overlay"))return;
    if(!event.target.closest(".range-target")&&shootingSessionUntil>Date.now())shootAtTarget("miss",null);
  });
}
if($("shootingFire"))$("shootingFire").onclick=()=>{
  const targets=shootingTargets().filter(t=>!t.disabled);
  if(targets.length)targets[0].click();
  else setText("shootingResult","Streľba nie je aktívna alebo už nemáš náboje.");
};
async function loadBoxing() {
  if (!player) return;
  setText("boxingStrength", player.strength || 1);
  try {
    const data = await api("/api/boxing");
    $("boxingLeaderboard").innerHTML = (data.fighters || []).map((p,i) => '<div class="leader-row"><span class="rank">#'+(i+1)+'</span><b>'+esc(p.username)+'</b><span>SILA '+esc(p.strength || 1)+'</span><span>VÝBAVA '+esc(p.weapon_power || 1)+'</span></div>').join("");
    $("fightOpponent").innerHTML = '<option value="">Vyber súpera</option>'+(data.fighters || []).filter(p=>p.username.toLowerCase()!==player.username.toLowerCase()).map(p=>'<option value="'+esc(p.username)+'">'+esc(p.username)+' · sila '+esc(p.strength || 1)+'</option>').join("");
  } catch(e) { $("boxingResult").textContent=e.message; }
}
if ($("boxingTrain")) $("boxingTrain").onclick = async () => {
  try { const data=await api("/api/boxing/train",{}); render(data.player); toast(data.result); }
  catch(e) { toast(e.message); }
};
if ($("boxingFight")) $("boxingFight").onclick = async () => {
  const username=$("fightOpponent").value;
  if(!username) return toast("Vyber súpera.");
  try { const data=await api("/api/boxing/fight",{username}); $("boxingResult").textContent=data.result; toast(data.result); }
  catch(e) { $("boxingResult").textContent=e.message; }
};
let popeData=null,popeTimer=null;
function renderPope(d){popeData=d;if(d.player)render(d.player);setText("popeReward",Number(d.rewardPerHostess||0).toLocaleString("sk-SK")+" € / hosteska");setText("popeCooldown",d.remaining>0?"Ďalšia delegácia o "+formatCountdown(d.remaining):"Delegácia je pripravená.");setText("popeTotalAssigned",Number(d.state?.total_assigned||0).toLocaleString("sk-SK"));setText("popeTotalReward",Number(d.state?.total_reward||0).toLocaleString("sk-SK")+" €");setText("popeCash",Number(d.cash||0).toLocaleString("sk-SK")+" €");const select=$("popeCount"),button=$("popeSend");if(select){const max=Math.max(1,Number(d.maxPerVisit||5));select.innerHTML=Array.from({length:max},(_,i)=>'<option value="'+(i+1)+'">'+(i+1)+' '+(i===0?'hosteska':i<4?'hostesky':'hostesiek')+'</option>').join("");}if(button)button.disabled=!d.enabled||d.remaining>0||Number(player?.jail_until||0)>Date.now();if(popeTimer)clearInterval(popeTimer);popeTimer=setInterval(()=>{if(!popeData)return;popeData.remaining=Math.max(0,Math.ceil((popeData.readyAt-Date.now())/1000));setText("popeCooldown",popeData.remaining>0?"Ďalšia delegácia o "+formatCountdown(popeData.remaining):"Delegácia je pripravená.");if(button)button.disabled=!popeData.enabled||popeData.remaining>0||Number(player?.jail_until||0)>Date.now();},1000);}
async function loadPope(){if(!player)return;try{renderPope(await api("/api/pope"));}catch(e){setText("popeResult",e.message);}}
if($("popeSend"))$("popeSend").onclick=async()=>{const b=$("popeSend");b.disabled=true;try{const d=await api("/api/pope/delegate",{count:Number($("popeCount").value)});render(d.player);renderPope(d);setText("popeResult",d.result);toast(d.result);loadTimers();}catch(e){setText("popeResult",e.message);toast(e.message);loadPope();}};

let mysteryPackageReadyAt=0;
async function loadMysteryPackage(){
  if(!player)return;
  const button=$("mysteryPackageOpen");
  try{
    const d=await api("/api/mystery-package");
    mysteryPackageReadyAt=Number(d.readyAt||0);
    const rewards=d.rewards||{};
    setText("mysteryCashRange",money(rewards.cash_min||0)+" – "+money(rewards.cash_max||0));
    setText("mysteryCreditsRange",(rewards.credits_min||0)+" – "+(rewards.credits_max||0));
    setText("mysteryAmmoRange",(rewards.ammo_min||0)+" – "+(rewards.ammo_max||0));
    setText("mysteryCooldownLabel",Math.round(Number(d.cooldownSeconds||21600)/3600)+" HODÍN");
    if(button){button.disabled=mysteryPackageReadyAt>Date.now();button.textContent=button.disabled?"BALÍČEK O "+formatCountdown(Math.ceil((mysteryPackageReadyAt-Date.now())/1000)):"OTVORIŤ ZÁHADNÝ BALÍČEK";}
    setText("mysteryPackageStatus",button?.disabled?"Ďalší balíček bude dostupný po odpočítaní času.":"Balíček je pripravený. Nikdy nevieš, čo v ňom nájdeš!");
  }catch(e){if(button)button.disabled=true;setText("mysteryPackageStatus",e.message);}
}
if($("mysteryPackageOpen"))$("mysteryPackageOpen").onclick=async()=>{
  const button=$("mysteryPackageOpen");button.disabled=true;
  try{
    const d=await api("/api/mystery-package/open",{});
    render(d.player);setText("mysteryPackageResult","🎁 "+d.result);toast(d.result);
    mysteryPackageReadyAt=Number(d.readyAt||0);
    button.textContent="BALÍČEK O "+formatCountdown(Math.ceil((mysteryPackageReadyAt-Date.now())/1000));
    setText("mysteryPackageStatus","Ďalší balíček bude dostupný po odpočítaní času.");
  }catch(e){setText("mysteryPackageResult",e.message);loadMysteryPackage();}
};
async function loadWorld() {
  if(!player) return;
  try {
    const data=await api("/api/world");
    setText("worldCurrent",data.country);
    $("worldCountry").innerHTML=(data.countries||[]).map(c=>'<option value="'+esc(c.name)+'">'+esc(c.name)+' · '+money(c.fee)+'</option>').join("");
    loadMysteryPackage();
  } catch(e) { $("worldNotice").textContent=e.message; }
}
if($("worldTravel")) $("worldTravel").onclick=async()=>{
  try{const data=await api("/api/world/travel",{country:$("worldCountry").value});render(data.player);setText("worldNotice",data.result);toast(data.result);}
  catch(e){setText("worldNotice",e.message);}
};
async function loadExchange() {
  if(!player) return;
  const grid=$("exchangeGrid");
  if(!grid) return;
  try {
    const data=await api("/api/exchange");
    grid.innerHTML=(data.items||[]).map(item=>'<article class="shop-card"><div class="shop-icon">◆</div><h4>'+esc(item.name)+'</h4><p>'+esc(item.description)+'</p><strong class="shop-price">'+esc(item.price)+' kreditov</strong><button type="button" class="gold-btn" data-credit-buy="'+esc(item.key)+'">KÚPIŤ ZA KREDITY</button></article>').join("");
    grid.querySelectorAll("[data-credit-buy]").forEach(button=>{
      button.addEventListener("click",async()=>{
        if(button.disabled) return;
        const item=button.dataset.creditBuy;
        const body={item};
        if(item==="rename"){
          const newUsername=prompt("Zadaj nové herné meno (3–20 znakov):");
          if(!newUsername) return;
          body.newUsername=newUsername.trim();
        }
        button.disabled=true;
        const oldLabel=button.textContent;
        button.textContent="SPRACÚVAM…";
        setText("exchangeNotice","Spracúvam nákup…");
        try{
          const result=await api("/api/exchange/buy",body);
          render(result.player);
          setText("exchangeNotice",result.result||"Nákup bol úspešný.");
          toast(result.result||"Nákup bol úspešný.");
          await loadExchange();
          loadBoard();
        }catch(error){
          setText("exchangeNotice","Nákup sa nepodaril: "+error.message);
          toast(error.message);
          button.disabled=false;
          button.textContent=oldLabel;
        }
      });
    });
    setText("exchangeNotice","");
  } catch(error) {
    grid.textContent="Zmenáreň sa nepodarilo načítať: "+error.message;
    setText("exchangeNotice",error.message);
  }
}

const FAMILY_ROLE_LABELS = { leader: "VODCA", officer: "DÔSTOJNÍK", member: "ČLEN" };
function familyRoleLabel(role) { return FAMILY_ROLE_LABELS[role] || "ČLEN"; }
function renderFamilyMessages(messages) {
  const box = $("familyMessages");
  if (!box) return;
  box.innerHTML = "";
  (messages || []).forEach(message => addMessage(message, "familyMessages"));
  box.scrollTop = box.scrollHeight;
}
async function loadFamilyChat() {
  if (!player) return;
  try {
    const data = await api("/api/family/chat");
    renderFamilyMessages(data.messages || []);
  } catch (error) {
    // Rodinný chat sa obnoví pri ďalšom pokuse.
  }
}
async function loadFamily() {
  if (!player) return;
  const notice = $("familyNotice");
  try {
    const data = await api("/api/family");
    const directory = data.family ? { families: [] } : await api("/api/families");
    const settings = data.settings?.families || {};
    const family = data.family;
    const invites = data.invitations || [];
    const inviteBox = $("familyInvites");
    if (inviteBox) {
      inviteBox.hidden = !invites.length;
      inviteBox.innerHTML = invites.map(invite => {
        const f = invite.family || {};
        return '<div class="family-invite-row"><div class="family-member-main"><b>POZVÁNKA · [' + esc(f.tag || "---") + '] ' + esc(f.name || "Rodina") + '</b><small>Pozval ťa: ' + esc(invite.invited_by) + '</small></div><div class="family-row-actions"><button class="primary" data-family-invite-accept="' + invite.id + '">PRIJÍMAM</button><button class="ghost" data-family-invite-decline="' + invite.id + '">ODMIETNUŤ</button></div></div>';
      }).join("");
    }
    $("familyNoMembership").hidden = Boolean(family);
    $("familyManagement").hidden = !family;
    setText("familyCreateCost", "Cena založenia: " + money(settings.creation_cost ?? 100000) + (settings.invite_only ? " · vstup iba na pozvánku" : ""));
    const createButton = $("familyCreateForm")?.querySelector('button[type="submit"]');
    if (createButton) createButton.disabled = settings.enabled === false;
    const browse = $("familyBrowseList");
    if (browse) {
      const families = directory.families || [];
      browse.innerHTML = families.length ? families.map(f => '<article class="family-browse-card"><div class="family-browse-main"><b><span class="family-role">[' + esc(f.tag) + ']</span> ' + esc(f.name) + '</b><small>Vodca: ' + esc(f.leader_username) + ' · Členovia: ' + Number(f.member_count || 0) + '</small><p class="owner-help">' + esc(f.description || "Bez popisu.") + '</p></div>' + (settings.invite_only ? '<small class="owner-help">Vstup iba na pozvánku</small>' : '<button class="gold-btn" data-family-apply="' + esc(f.id) + '">POŽIADAŤ O VSTUP</button>') + '</article>').join("") : '<p class="owner-help">Zatiaľ nebola založená žiadna rodina. Buď prvý!</p>';
    }
    if (!family) {
      if (notice) notice.textContent = settings.invite_only ? "Rodiny momentálne prijímajú nových členov iba cez pozvánky." : "";
      return;
    }
    setText("familyTagDisplay", "[" + family.tag + "]");
    setText("familyNameDisplay", family.name);
    setText("familyDescriptionDisplay", family.description || "Táto rodina zatiaľ nemá popis.");
    setText("familyMemberCount", family.member_count || 0);
    setText("familyMyRole", familyRoleLabel(family.my_role));
    setText("familyMyContribution", money(family.my_contribution || 0));
    setText("familyTreasury", money(family.treasury || 0));
    const leader = family.my_role === "leader";
    const management = leader || family.my_role === "officer";
    if ($("familyInviteForm")) $("familyInviteForm").hidden = !management;
    if ($("familyLeave")) $("familyLeave").hidden = leader;
    if ($("familyDisband")) $("familyDisband").hidden = !leader;
    const withdrawOption = $("familyTreasuryDirection")?.querySelector('option[value="withdraw"]');
    if (withdrawOption) withdrawOption.hidden = !management;
    const members = $("familyMembersList");
    if (members) {
      members.innerHTML = (family.members || []).map(member => {
        const p = member.player || {};
        const isSelf = member.username.toLowerCase() === player.username.toLowerCase();
        const actions = [];
        if (!isSelf && leader) {
          actions.push('<button class="ghost" data-family-transfer="' + esc(member.username) + '">ODOVZDAŤ VEDENIE</button>');
          actions.push('<button class="ghost" data-family-role="' + esc(member.username) + '" data-role="' + (member.role === "officer" ? "member" : "officer") + '">' + (member.role === "officer" ? "ODVOLÁŤ" : "POVÝŠIŤ") + '</button>');
        }
        if (!isSelf && management && member.role !== "leader" && (leader || member.role === "member")) actions.push('<button class="danger-btn" data-family-kick="' + esc(member.username) + '">ODSTRÁNIŤ</button>');
        return '<div class="family-member-row"><div class="family-member-main"><b>' + esc(member.username) + (isSelf ? ' <span class="family-role">(TY)</span>' : '') + '</b><small>' + familyRoleLabel(member.role) + ' · Úroveň ' + Number(p.level || 1) + ' · Rešpekt ' + Number(p.respect || 0) + ' · Príspevok ' + money(member.contribution || 0) + '</small></div><div class="family-row-actions">' + actions.join("") + '</div></div>';
      }).join("");
    }
    const applications = $("familyApplicationsList");
    if (applications) {
      applications.innerHTML = management && (family.applications || []).length ? family.applications.map(a => '<div class="family-application-row"><div class="family-member-main"><b>' + esc(a.username) + '</b><small>' + esc(a.message || "Bez správy") + '</small></div><div class="family-row-actions"><button class="primary" data-family-application-accept="' + a.id + '">PRIJAŤ</button><button class="ghost" data-family-application-reject="' + a.id + '">ODMIETNUŤ</button></div></div>').join("") : '<p class="owner-help">' + (management ? "Žiadne čakajúce žiadosti." : "Žiadosti môže spravovať vedenie rodiny.") + '</p>';
    }
    renderFamilyMessages(data.messages || []);
    if (notice) notice.textContent = "";
  } catch (error) {
    if (notice) notice.textContent = error.message || "Rodinné údaje sa nepodarilo načítať.";
  }
}

if ($("familyCreateForm")) $("familyCreateForm").onsubmit = async event => {
  event.preventDefault();
  try {
    const data = await api("/api/families/create", { name: $("familyName").value.trim(), tag: $("familyTag").value.trim().toUpperCase(), description: $("familyDescription").value.trim() });
    if (data.player) render(data.player);
    $("familyCreateForm").reset();
    toast(data.result || "Rodina bola založená.");
    await loadFamily();
  } catch (error) { setText("familyNotice", error.message); }
};
if ($("familyBrowseList")) $("familyBrowseList").addEventListener("click", async event => {
  const button = event.target.closest("[data-family-apply]");
  if (!button) return;
  button.disabled = true;
  try {
    const data = await api("/api/family/apply", { family_id: button.dataset.familyApply, message: "" });
    toast(data.result || "Žiadosť odoslaná.");
    await loadFamily();
  } catch (error) { toast(error.message); button.disabled = false; }
});
if ($("familyInvites")) $("familyInvites").addEventListener("click", async event => {
  const accept = event.target.closest("[data-family-invite-accept]");
  const decline = event.target.closest("[data-family-invite-decline]");
  const button = accept || decline;
  if (!button) return;
  try {
    const data = await api("/api/family/invite/respond", { invite_id: Number(button.dataset.familyInviteAccept || button.dataset.familyInviteDecline), accept: Boolean(accept) });
    toast(data.result || "Pozvánka spracovaná.");
    await loadFamily();
  } catch (error) { toast(error.message); }
});
if ($("familyInviteForm")) $("familyInviteForm").onsubmit = async event => {
  event.preventDefault();
  try {
    const data = await api("/api/family/invite", { username: $("familyInviteUsername").value.trim() });
    $("familyInviteForm").reset();
    toast(data.result || "Pozvánka odoslaná.");
    await loadFamily();
  } catch (error) { toast(error.message); }
};
if ($("familyApplicationsList")) $("familyApplicationsList").addEventListener("click", async event => {
  const accept = event.target.closest("[data-family-application-accept]");
  const reject = event.target.closest("[data-family-application-reject]");
  const button = accept || reject;
  if (!button) return;
  try {
    const id = Number(button.dataset.familyApplicationAccept || button.dataset.familyApplicationReject);
    const data = await api("/api/family/application/respond", { application_id: id, accept: Boolean(accept) });
    toast(data.result || "Žiadosť spracovaná.");
    await loadFamily();
  } catch (error) { toast(error.message); }
});
if ($("familyMembersList")) $("familyMembersList").addEventListener("click", async event => {
  const transfer = event.target.closest("[data-family-transfer]");
  const role = event.target.closest("[data-family-role]");
  const kick = event.target.closest("[data-family-kick]");
  try {
    let data;
    if (transfer) {
      if (!confirm("Naozaj chceš odovzdať vedenie rodiny hráčovi " + transfer.dataset.familyTransfer + "?")) return;
      data = await api("/api/family/leadership", { username: transfer.dataset.familyTransfer });
    } else if (role) {
      data = await api("/api/family/role", { username: role.dataset.familyRole, role: role.dataset.role });
    } else if (kick) {
      if (!confirm("Naozaj chceš odstrániť hráča " + kick.dataset.familyKick + " z rodiny?")) return;
      data = await api("/api/family/kick", { username: kick.dataset.familyKick });
    } else return;
    toast(data.result || "Zmena bola uložená.");
    await loadFamily();
  } catch (error) { toast(error.message); }
});
if ($("familyTreasuryForm")) $("familyTreasuryForm").onsubmit = async event => {
  event.preventDefault();
  try {
    const data = await api("/api/family/treasury", { direction: $("familyTreasuryDirection").value, amount: $("familyTreasuryAmount").value });
    if (data.player) render(data.player);
    $("familyTreasuryAmount").value = "";
    toast(data.result || "Pokladnica aktualizovaná.");
    await loadFamily();
  } catch (error) { toast(error.message); }
};
if ($("familyLeave")) $("familyLeave").onclick = async () => {
  if (!confirm("Naozaj chceš opustiť svoju rodinu?")) return;
  try { const data = await api("/api/family/leave", {}); toast(data.result); await loadFamily(); }
  catch (error) { toast(error.message); }
};
if ($("familyDisband")) $("familyDisband").onclick = async () => {
  if (!confirm("Rozpustenie rodiny odstráni všetkých členov, chat aj pokladnicu. Pokračovať?")) return;
  try { const data = await api("/api/family/disband", {}); toast(data.result); await loadFamily(); }
  catch (error) { toast(error.message); }
};
if ($("familyChatForm")) $("familyChatForm").onsubmit = async event => {
  event.preventDefault();
  const input = $("familyChatInput");
  const message = input.value.trim();
  if (!message) return;
  try { await api("/api/family/chat", { message }); input.value = ""; await loadFamilyChat(); }
  catch (error) { toast(error.message); }
};
setInterval(() => {
  if (player && $("familyManagement") && !$("familyManagement").hidden && document.querySelector('[data-page-panel="family"]')?.classList.contains("active")) loadFamilyChat();
}, 8000);

async function refreshOnlineOverview() {
  try {
    const data = await api("/api/overview");
    setText("online", data.onlinePlayers ?? "LIVE");
    setText("onlineCount", data.onlinePlayers ?? "LIVE");
    setText("footerGameStats", `HRÁČI V HRE: ${Number(data.activePlayers ?? 0).toLocaleString("sk-SK")}  •  ONLINE: ${Number(data.onlinePlayers ?? 0).toLocaleString("sk-SK")}  •  REGISTROVANÍ: ${Number(data.totalPlayers ?? 0).toLocaleString("sk-SK")}`);
  } catch (error) {
    // Pri výpadku zostane posledná známa hodnota.
  }
}
refreshOnlineOverview();
setInterval(refreshOnlineOverview, 30000);
