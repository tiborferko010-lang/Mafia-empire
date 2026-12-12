
let mode = "login";
let player = null;
let selectedPlayer = "";

const $ = id => document.getElementById(id);

const money = n =>
  Number(n || 0).toLocaleString("sk-SK", {
    maximumFractionDigits: 0
  }) + " €";

async function api(url, body) {
  const response = await fetch(url, {
    method: url.startsWith("/api/owner/") && (url === "/api/owner/player" || url === "/api/owner/staff") ? "PATCH" : (body !== undefined ? "POST" : "GET"),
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

function render(p) {
  if (!p) return;

  player = p;

  $("auth").hidden = true;
  $("game").hidden = false;

  if ($("logout")) $("logout").hidden = false;

  $("welcomeName").innerHTML =
    'DON, <em>' + esc(p.username.toUpperCase()) + '</em>' + (p.role && p.role !== 'player' ? ' <span class="role-tag role-' + esc(p.role) + '">' + esc(({owner:'MAJITEĽ',admin:'ADMIN',moderator:'MODERÁTOR',team:'TÍM'})[p.role] || 'HRÁČ') + '</span>' : '');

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
  setText("profileVip", Number(p.vip_until || 0) > Date.now() ? "Áno" : "Nie");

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
    toast("Vitaj v Mafia Empire!");
  } catch (error) {
    $("authNotice").textContent = error.message;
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

$("mission").onclick = async () => {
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
        <button class="player-link role-text-${esc(p.role || 'player')}" data-player-profile="${esc(p.username)}" type="button">${esc(p.username)}</button>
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
      '<div class="leader-row"><button class="player-link role-text-' + esc(p.role || 'player') + '" data-player-profile="' + esc(p.username) + '" type="button">' + esc(p.username) + '</button><span>' + esc(p.role || 'player') + '</span><span>LVL ' + esc(p.level || 1) + '</span><span>' + esc(p.xp || 0) + ' XP</span></div>'
    ).join("") || "Hráč sa nenašiel.";
  } catch(e) { $("playerSearchResults").textContent = e.message; }
}
if ($("playerSearchButton")) $("playerSearchButton").onclick = searchPlayers;
if ($("playerSearchInput")) $("playerSearchInput").addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();searchPlayers();}});

function addMessage(message) {
  const container = $("messages");
  if (!container) return;

  const element = document.createElement("div");
  element.className = "message";

  const username = document.createElement("b");
  username.textContent = message.username;

  const content = document.createElement("span");
  content.textContent = message.message;

  const time = document.createElement("time");
  time.textContent = new Date(message.created_at).toLocaleTimeString(
    "sk-SK",
    { hour: "2-digit", minute: "2-digit" }
  );

  element.append(username, content, time);
  container.appendChild(element);

  container.scrollTop = container.scrollHeight;
}

async function loadChat() {
  try {
    const data = await api("/api/chat");
    const container = $("messages");

    if (!container) return;

    container.innerHTML = "";
    data.messages.forEach(addMessage);

  } catch (error) {
    console.error("Chat sa nepodarilo načítať:", error);
  }
}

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

const socket = typeof io === "function" ? io() : null;

if (socket) {
  socket.on("chat:message", addMessage);
}

// Bez WebSocket servera obnovuj mestský chat pravidelne.
setInterval(() => {
  if (player) loadChat();
}, 7000);

api("/api/me")
  .then(data => {
    render(data.player);
    loadChat();
  })
  .catch(() => {
    // Hráč nie je prihlásený.
  });



async function loadCars() {
  const container = $("carGrid");
  if (!container || !player) return;
  try {
    const data = await api("/api/cars");
    renderCars(data.cars || []);
  } catch (error) {
    container.textContent = error.message;
  }
}
function renderCars(cars) {
  const container = $("carGrid");
  if (!container) return;
  container.innerHTML = cars.map(car => `
    <article class="car-card ${car.active ? "active" : ""}">
      <div class="car-art">${car.key === "compact" ? "🚗" : car.key === "sedan" ? "🚘" : car.key === "suv" ? "🚙" : car.key === "sports" ? "🏎️" : "🚖"}</div>
      <div class="car-info">
        <span class="eyebrow">${esc(car.type)}</span>
        <h4>${esc(car.name)}</h4>
        <p>${esc(car.description)}</p>
        <div class="car-meta"><span>Výkon <b>${esc(car.power)} HP</b></span><strong>${money(car.price)}</strong></div>
        ${car.active ? '<span class="car-status">AKTÍVNE VOZIDLO</span>' : car.owned ? '<button class="gold-btn" data-select-car="' + esc(car.key) + '">POUŽIŤ VOZIDLO</button>' : '<button class="primary small" data-buy-car="' + esc(car.key) + '">KÚPIŤ VOZIDLO</button>'}
      </div>
    </article>
  `).join("");
}
if ($("carGrid")) $("carGrid").addEventListener("click", async event => {
  const buyKey = event.target.closest("[data-buy-car]")?.dataset.buyCar;
  const selectKey = event.target.closest("[data-select-car]")?.dataset.selectCar;
  try {
    if (buyKey) {
      const data = await api("/api/cars/buy", { car_key: buyKey });
      if (data.player) render(data.player);
      renderCars(data.cars || []);
      toast(data.result || "Vozidlo kúpené.");
    } else if (selectKey) {
      const data = await api("/api/cars/select", { car_key: selectKey });
      renderCars(data.cars || []);
      toast(data.result || "Vozidlo vybrané.");
    }
  } catch (error) {
    toast(error.message);
  }
});

let ownerPlayers = [];
async function loadOwnerPlayers() {
  const panel = $("ownerPanel");
  if (!panel || !player || player.role !== "owner") return;
  try {
    const data = await api("/api/owner/players");
    ownerPlayers = data.players || [];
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
async function loadCrimes() {
  const box = $("crimeGrid");
  if (!box || !player) return;
  try {
    const data = await api("/api/crimes");
    box.innerHTML = (data.crimes || []).map(crime => `
      <article class="crime-card ${crime.unlocked ? "" : "locked"}">
        <div class="crime-top"><span class="crime-symbol">♠</span><span class="crime-risk">ÚSPECH ${esc(crime.success_chance ?? (100-crime.risk))}%</span></div>
        <span class="eyebrow">OD ÚROVNE ${esc(crime.level)}</span>
        <h4>${esc(crime.name)}</h4><p>${esc(crime.description)}</p>
        <div class="crime-reward"><span>MOŽNÁ ODMENA</span><b>${esc(crime.reward)} €</b></div>
        <button class="primary small" data-crime="${esc(crime.key)}" ${crime.unlocked && !crime.in_jail ? "" : "disabled"}>${crime.in_jail ? "VO VÄZENÍ" : crime.unlocked ? "SPÁCHAŤ ZLOČIN →" : "ZAMKNUTÉ"}</button>
      </article>
    `).join("");
  } catch (error) { box.textContent = error.message; }
}
if ($("crimeGrid")) $("crimeGrid").addEventListener("click", async event => {
  const key = event.target.closest("[data-crime]")?.dataset.crime;
  if (!key) return;
  event.target.disabled = true;
  try {
    const data = await api("/api/crimes/commit", { crime_key: key });
    render(data.player);
    toast(data.result);
    loadCrimes();
  } catch (error) {
    toast(error.message);
    loadCrimes();
  }
});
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
    const roleName = ({owner:"MAJITEĽ",admin:"ADMINISTRÁTOR",moderator:"MODERÁTOR",team:"TÍM"})[p.role] || "HRÁČ";
    $("modalPlayerName").innerHTML = esc(p.username) + ' <span class="role-tag role-' + esc(p.role) + '">' + roleName + '</span>';
    $("modalPlayerDetails").innerHTML = [
      ["Hodnosť",p.rank],["Úroveň",p.level],["XP",Number(p.xp).toLocaleString("sk-SK")],
      ["Zdravie",p.health+" %"],["Krajina",p.country],["Hotovosť",money(p.cash)],
      ["Banka",money(p.bank)],["Kredity",p.credits],["Rešpekt",p.respect],
      ["Sila / box",p.strength],["Výbava",p.weapon_power],["Munícia",p.ammo],
      ["VIP",p.vip?"Áno":"Nie"]
    ].map(([k,v])=>'<div class="profile-meta"><span>'+esc(k)+'</span><b>'+esc(v)+'</b></div>').join("");
    const blocked = p.role === "owner" || p.username.toLowerCase() === player.username.toLowerCase();
    ["playerAttack","playerGiveCash","playerGiveRespect","playerRemoveRespect"].forEach(id=>$(id).disabled=blocked);
    if (blocked) $("playerActionNotice").textContent = "Tento profil je len na zobrazenie.";
  } catch(e) { $("modalPlayerDetails").textContent = e.message; }
}
async function runPlayerAction(action) {
  if (!selectedPlayer) return;
  const amount = Number($("playerActionAmount").value);
  if (action !== "attack" && (!Number.isSafeInteger(amount) || amount < 1)) return toast("Zadaj platnú sumu.");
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
  } catch (error) { console.error("Profil:", error); }
}


const ownerTabButtons = document.querySelectorAll("[data-owner-tab]");
ownerTabButtons.forEach(button => button.onclick = () => {
  const tab = button.dataset.ownerTab;
  document.querySelectorAll(".owner-tab").forEach(el => el.hidden = true);
  const target = $("owner" + tab[0].toUpperCase() + tab.slice(1) + "Tab");
  if (target) target.hidden = false;
  if (tab === "team") loadOwnerTeam();
  if (tab === "audit") loadOwnerAudit();
  if (tab === "chat") loadOwnerChatHistory();
});
async function loadOwnerTeam() {
  try {
    const [players, team] = await Promise.all([api("/api/owner/players"), api("/api/owner/team")]);
    const select = $("staffPlayer");
    const previous = select.value;
    select.innerHTML = '<option value="">Vyber hráča</option>' + (players.players || []).map(p => '<option value="' + esc(p.username) + '">' + esc(p.username) + '</option>').join("");
    if ([...select.options].some(o => o.value === previous)) select.value = previous;
    $("ownerTeamList").innerHTML = (team.members || []).map(m => '<div class="owner-log-row"><b>' + esc(m.username) + '</b><span>' + esc(m.role) + '</span><small>' + esc(Object.entries(m.staff_permissions || {}).filter(x=>x[1]).map(x=>x[0]).join(", ") || "bez práv") + '</small></div>').join("") || '<p class="owner-help">Tím zatiaľ nemá členov.</p>';
  } catch(e) { $("ownerTeamList").textContent = e.message; }
}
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
    await api("/api/owner/staff", { username, role: $("staffRole").value, permissions });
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
    $("ownerChatList").innerHTML = (data.messages || []).map(m => '<div class="owner-log-row"><b>' + esc(m.username) + '</b><span>' + esc(m.message) + '</span><small>' + new Date(m.created_at).toLocaleString("sk-SK") + '</small></div>').join("") || '<p class="owner-help">Chat je zatiaľ prázdny.</p>';
  } catch(e) { $("ownerChatList").textContent = e.message; }
}

document.querySelectorAll("[data-page]").forEach(button => button.addEventListener("click", () => {
  const page = button.dataset.page;
  document.querySelectorAll("[data-page]").forEach(item => item.classList.toggle("active", item === button));
  document.querySelectorAll("[data-page-panel]").forEach(panel => panel.classList.toggle("active", panel.dataset.pagePanel === page));
  if (page === "boxing") loadBoxing();
  if (page === "world") loadWorld();
  if (page === "exchange") loadExchange();
}));
function updateGameClock() {
  const el = $("gameClock");
  if (el) el.textContent = new Date().toLocaleTimeString("sk-SK", {hour12:false});
}
updateGameClock();
setInterval(updateGameClock, 1000);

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
async function loadWorld() {
  if(!player) return;
  try {
    const data=await api("/api/world");
    setText("worldCurrent",data.country);
    $("worldCountry").innerHTML=(data.countries||[]).map(c=>'<option value="'+esc(c.name)+'">'+esc(c.name)+' · '+money(c.fee)+'</option>').join("");
  } catch(e) { $("worldNotice").textContent=e.message; }
}
if($("worldTravel")) $("worldTravel").onclick=async()=>{
  try{const data=await api("/api/world/travel",{country:$("worldCountry").value});render(data.player);setText("worldNotice",data.result);toast(data.result);}
  catch(e){setText("worldNotice",e.message);}
};
async function loadExchange() {
  if(!player) return;
  try {
    const data=await api("/api/exchange");
    $("exchangeGrid").innerHTML=(data.items||[]).map(item=>'<article class="shop-card"><div class="shop-icon">◆</div><h4>'+esc(item.name)+'</h4><p>'+esc(item.description)+'</p><strong class="shop-price">'+esc(item.price)+' kreditov</strong><button class="gold-btn" data-credit-buy="'+esc(item.key)+'">KÚPIŤ ZA KREDITY</button></article>').join("");
  } catch(e) { $("exchangeGrid").textContent=e.message; }
}
if($("exchangeGrid")) $("exchangeGrid").addEventListener("click",async event=>{
  const item=event.target.closest("[data-credit-buy]")?.dataset.creditBuy;
  if(!item) return;
  try{
    const body = { item };
    if (item === "rename") {
      const newUsername = prompt("Zadaj nové herné meno (3–20 znakov):");
      if (!newUsername) return;
      body.newUsername = newUsername.trim();
    }
    const data=await api("/api/exchange/buy",body);
    render(data.player);toast(data.result);loadExchange();loadBoard();
  }
  catch(e){toast(e.message);}
});

api("/api/overview").then(data => { setText("online", data.onlinePlayers ?? "LIVE"); setText("onlineCount", data.onlinePlayers ?? "LIVE"); }).catch(()=>{});
