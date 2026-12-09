
let mode = "login";
let player = null;

const $ = id => document.getElementById(id);

const money = amount =>
  Number(amount || 0).toLocaleString("sk-SK") + " €";

async function api(url, body) {
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "Nastala chyba.");
  }

  return data;
}

function toast(message) {
  $("toast").textContent = message;
  $("toast").classList.add("show");

  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => {
    $("toast").classList.remove("show");
  }, 2800);
}

function esc(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function render(playerData) {
  player = playerData;

  $("auth").hidden = true;
  $("game").hidden = false;
  $("logout").hidden = false;

  $("welcomeName").innerHTML =
    'DON, <em>' + esc(player.username.toUpperCase()) + '</em>';

  $("cash").textContent = money(player.cash);
  $("bank").textContent = money(player.bank);
  $("level").textContent = player.level;
  $("levelCard").textContent = player.level;
  $("xp").textContent = player.xp + " XP";
  $("wanted").textContent = player.wanted + "%";

  $("jailStatus").textContent =
    player.jail_until > Date.now()
      ? "Vo väzení do " +
        new Date(player.jail_until).toLocaleTimeString("sk-SK")
      : "";

  loadBoard();
}

document.querySelectorAll(".tab").forEach(button => {
  button.addEventListener("click", () => {
    mode = button.dataset.mode;

    document.querySelectorAll(".tab").forEach(tab => {
      tab.classList.toggle("active", tab === button);
    });

    $("authSubmit").innerHTML =
      mode === "login"
        ? "VSTÚPIŤ DO MESTA <span>↗</span>"
        : "VYTVORIŤ ÚČET <span>↗</span>";

    $("password").autocomplete =
      mode === "login" ? "current-password" : "new-password";

    $("authNotice").textContent = "";
  });
});

const socket = io({ autoConnect: false });

function connectChat() {
  if (!socket.connected) {
    socket.connect();
  }
}

socket.on("chat:message", message => {
  if (player) addMessage(message);
});

$("authForm").addEventListener("submit", async event => {
  event.preventDefault();
  $("authNotice").textContent = "";

  try {
    const data = await api(
      "/api/" + (mode === "login" ? "login" : "register"),
      {
        username: $("username").value,
        password: $("password").value
      }
    );

    render(data.player);
    connectChat();
    await loadChat();
  } catch (error) {
    $("authNotice").textContent = error.message;
  }
});

$("logout").addEventListener("click", async () => {
  try {
    await api("/api/logout", {});
  } catch (error) {
    console.error(error);
  }

  socket.disconnect();
  location.reload();
});

$("mission").addEventListener("click", async () => {
  try {
    const data = await api("/api/action/mission", {});
    render(data.player);
    toast(data.result);
  } catch (error) {
    toast(error.message);
  }
});

async function bank(direction) {
  try {
    const amount = $("amount").value;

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

$("deposit").addEventListener("click", () => bank("deposit"));
$("withdraw").addEventListener("click", () => bank("withdraw"));

$("jail").addEventListener("click", async () => {
  try {
    const data = await api("/api/action/jail", {});
    render(data.player);
    toast(data.result);
  } catch (error) {
    toast(error.message);
  }
});

async function loadBoard() {
  try {
    const data = await api("/api/leaderboard");

    $("leaderboard").innerHTML =
      data.players.map((playerData, index) => `
        <div class="leader-row">
          <span class="rank">#${index + 1}</span>
          <b>${esc(playerData.username)}</b>
          <span>LVL ${playerData.level}</span>
          <span>${playerData.xp} XP</span>
        </div>
      `).join("") || "Zatiaľ tu nikto nie je.";
  } catch (error) {
    $("leaderboard").textContent = "Rebríček sa nepodarilo načítať.";
  }
}

function addMessage(message) {
  const element = document.createElement("div");
  element.className = "message";

  const username = document.createElement("b");
  username.textContent = message.username;

  const content = document.createElement("span");
  content.textContent = message.message;

  const time = document.createElement("time");
  time.textContent = new Date(message.created_at)
    .toLocaleTimeString("sk-SK", {
      hour: "2-digit",
      minute: "2-digit"
    });

  element.append(username, content, time);
  $("messages").appendChild(element);
  $("messages").scrollTop = $("messages").scrollHeight;
}

async function loadChat() {
  try {
    const data = await api("/api/chat");

    $("messages").innerHTML = "";
    data.messages.forEach(addMessage);
  } catch (error) {
    $("messages").textContent = "Chat sa nepodarilo načítať.";
  }
}

$("chatForm").addEventListener("submit", async event => {
  event.preventDefault();

  const message = $("chatInput").value.trim();
  if (!message) return;

  try {
    await api("/api/chat", { message });
    $("chatInput").value = "";
  } catch (error) {
    toast(error.message);
  }
});

api("/api/me")
  .then(data => {
    render(data.player);
    connectChat();
    loadChat();
  })
  .catch(() => {
    $("auth").hidden = false;
    $("game").hidden = true;
  });
