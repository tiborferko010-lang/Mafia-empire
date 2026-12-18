import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1/+esm";

const SUPABASE_URL = "https://rqmdheuxfycbwdfrtqxz.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_phJMxphCnXZ1Nqr9gxx8FA_kUTPeae4";
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});
window.underworldSupabase = supabase;

const style = document.createElement("style");
style.textContent = `
.uw-auth-gate{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;padding:18px;background:rgba(5,5,5,.96);backdrop-filter:blur(8px)}
.uw-auth-card{width:min(440px,100%);padding:26px;background:linear-gradient(145deg,#211512,#101010);border:1px solid #73502d;border-radius:8px;box-shadow:0 24px 80px #000b}
.uw-auth-card h2{margin:0 0 6px;color:#d8aa58;font:26px Georgia,serif}.uw-auth-card p{color:#aaa097;font-size:13px;margin:0 0 18px}
.uw-auth-card label{display:block;color:#d7c7b5;font-size:12px;margin:12px 0 5px}
.uw-auth-card input{width:100%;padding:12px;background:#080808;border:1px solid #49372a;border-radius:4px;color:#fff;font:inherit;outline:none}
.uw-auth-card input:focus{border-color:#d8aa58;box-shadow:0 0 0 2px #d8aa5822}
.uw-auth-actions{display:flex;gap:8px;margin-top:16px}.uw-auth-actions button{flex:1;padding:11px;border:0;border-radius:4px;background:linear-gradient(100deg,#8e2020,#bd2929);color:white;font-weight:800;cursor:pointer}
.uw-auth-actions button.secondary{background:#211915;border:1px solid #59422a;color:#e5c58d}
.uw-auth-error{min-height:20px;margin-top:12px;color:#ff9b9f;font-size:12px;overflow-wrap:anywhere}
.uw-account-chip{display:inline-flex;align-items:center;gap:8px;padding:7px 10px;border:1px solid #49372a;background:#171311;color:#d8c6ae;border-radius:4px;font-size:11px}
.uw-account-chip button{border:0;background:transparent;color:#e6a09a;font-size:10px;font-weight:800;cursor:pointer}
#chatPage .game-chat-compose input{color:#fff!important;-webkit-text-fill-color:#fff!important;caret-color:#e0b35e;font-size:14px;font-weight:500;opacity:1}
#chatPage .game-chat-compose input::placeholder{color:#93877c!important;-webkit-text-fill-color:#93877c!important;opacity:1}
#chatPage .chat-msg p{color:#fff!important;font-size:14px;line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere}
#chatPage .chat-msg .meta{color:#e0b35e!important}
#chatPage .game-chat-feed{scroll-behavior:smooth;overscroll-behavior:contain}\n.nav button[hidden]{display:none!important}
`;
document.head.append(style);

const gate = document.createElement("div");
gate.className = "uw-auth-gate";
gate.innerHTML = `
<section class="uw-auth-card" role="dialog" aria-modal="true" aria-labelledby="uwAuthTitle">
  <div class="eyebrow">MAFIA EMPIRE · UNDERWORLD</div>
  <h2 id="uwAuthTitle">Vstup do Lost Heaven</h2>
  <p id="uwAuthIntro">Prihlás sa alebo si vytvor účet. Herný postup a správy sa budú ukladať na server.</p>
  <form id="uwAuthForm">
    <div id="uwUsernameWrap"><label for="uwUsername">Herné meno</label><input id="uwUsername" name="username" minlength="3" maxlength="24" pattern="[A-Za-z0-9_]{3,24}" autocomplete="username" placeholder="Napr. Marco_77"></div>
    <label for="uwEmail">E-mail</label><input id="uwEmail" name="email" type="email" required autocomplete="email" placeholder="tvoj@email.sk">
    <label for="uwPassword">Heslo</label><input id="uwPassword" name="password" type="password" required minlength="8" autocomplete="current-password" placeholder="Aspoň 8 znakov">
    <div class="uw-auth-actions">
      <button id="uwAuthSubmit" type="submit">Vytvoriť účet</button>
      <button id="uwAuthMode" class="secondary" type="button">Už mám účet</button>
    </div>
    <div id="uwAuthError" class="uw-auth-error" role="status" aria-live="polite"></div>
  </form>
</section>`;
document.body.append(gate);

let mode = "signup";
let currentUser = null;
let currentProfile = null;
let activeRoom = "global";
let activeOrganizationId = null;
let chatChannel = null;
let renderedIds = new Set();

const $ = (selector, root=document) => root.querySelector(selector);
const authError = (message="") => { $("#uwAuthError").textContent = message; };
const showAuthMode = next => {
  mode = next;
  $("#uwAuthTitle").textContent = next === "signup" ? "Vstup do Lost Heaven" : "Vitaj späť";
  $("#uwAuthIntro").textContent = next === "signup"
    ? "Vytvor si účet. Herný postup a správy sa budú ukladať na server."
    : "Prihlás sa do svojho herného účtu.";
  $("#uwUsernameWrap").hidden = next !== "signup";
  $("#uwUsername").required = next === "signup";
  $("#uwAuthSubmit").textContent = next === "signup" ? "Vytvoriť účet" : "Prihlásiť sa";
  $("#uwAuthMode").textContent = next === "signup" ? "Už mám účet" : "Vytvoriť účet";
  $("#uwPassword").autocomplete = next === "signup" ? "new-password" : "current-password";
  authError();
};
$("#uwAuthMode").addEventListener("click", () => showAuthMode(mode === "signup" ? "signin" : "signup"));

$("#uwAuthForm").addEventListener("submit", async event => {
  event.preventDefault();
  const email = $("#uwEmail").value.trim();
  const password = $("#uwPassword").value;
  const username = $("#uwUsername").value.trim();
  if (mode === "signup" && !/^[A-Za-z0-9_]{3,24}$/.test(username)) {
    authError("Herné meno musí mať 3–24 znakov: písmená, čísla alebo podčiarkovník.");
    return;
  }
  const submit = $("#uwAuthSubmit");
  submit.disabled = true;
  submit.textContent = "Pripájam…";
  authError();
  try {
    if (mode === "signup") {
      const { data, error } = await supabase.auth.signUp({
        email, password,
        options: { data: { username, display_name: username }, emailRedirectTo: window.location.origin }
      });
      if (error) throw error;
      if (!data.session) {
        authError("Účet je vytvorený. Skontroluj e-mail a potvrď registráciu, potom sa prihlás.");
        return;
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
    }
  } catch (error) {
    authError(error?.message || "Prihlásenie sa nepodarilo. Skús to znova.");
  } finally {
    submit.disabled = false;
    submit.textContent = mode === "signup" ? "Vytvoriť účet" : "Prihlásiť sa";
  }
});

function installAccountChip(profile) {
  const top = $(".topright");
  if (!top) return;
  let chip = $("#uwAccountChip");
  if (!chip) {
    chip = document.createElement("span");
    chip.id = "uwAccountChip";
    chip.className = "uw-account-chip";
    top.append(chip);
  }
  const name = profile?.username || currentUser?.email || "Hráč";
  chip.replaceChildren();
  const label = document.createElement("span");
  label.textContent = name;
  const logout = document.createElement("button");
  logout.type = "button";
  logout.textContent = "ODHLÁSIŤ";
  logout.addEventListener("click", async () => {
    await supabase.auth.signOut();
    location.reload();
  });
  chip.append(label, logout);
}

function drawMessage(message) {
  if (!message?.id || renderedIds.has(message.id)) return;
  const feed = $("#chatPage #chatFeed");
  if (!feed) return;
  renderedIds.add(message.id);
  const item = document.createElement("article");
  item.className = "chat-msg";
  item.dataset.messageId = message.id;
  const meta = document.createElement("div");
  meta.className = "meta";
  const stamp = new Date(message.created_at);
  meta.textContent = (message.username || "Hráč") + " · " +
    stamp.toLocaleTimeString("sk-SK", {hour:"2-digit", minute:"2-digit"});
  const body = document.createElement("p");
  body.textContent = message.body;
  item.append(meta, body);
  feed.append(item);
}

async function setRoom(room) {
  if (!["global","family","trade","help"].includes(room)) return;
  activeRoom = room;
  const page = $("#chatPage");
  if (!page) return;
  page.querySelectorAll("[data-room]").forEach(button => button.classList.toggle("active", button.dataset.room === room));
  const feed = $("#chatFeed", page);
  feed.replaceChildren();
  renderedIds = new Set();
  const input = $("#chatInput", page);
  const sendButton = $("#chatForm button[type=submit]", page);
  if (room === "family" && !activeOrganizationId) {
    if (chatChannel) {
      await supabase.removeChannel(chatChannel);
      chatChannel = null;
    }
    const note = document.createElement("div");
    note.className = "chat-system";
    note.textContent = "Rodinný chat je súkromný. Najprv sa pridaj k rodine.";
    feed.append(note);
    if (input) input.disabled = true;
    if (sendButton) sendButton.disabled = true;
    return;
  }
  if (input) input.disabled = false;
  if (sendButton) sendButton.disabled = false;
  if (chatChannel) {
    await supabase.removeChannel(chatChannel);
    chatChannel = null;
  }
  chatChannel = supabase.channel("underworld-chat-" + room)
    .on("postgres_changes", {
      event:"INSERT", schema:"public", table:"chat_messages", filter:"room=eq." + room
    }, payload => {
      drawMessage(payload.new);
      feed.scrollTop = feed.scrollHeight;
    })
    .subscribe();
  const { data, error } = await supabase.from("chat_messages")
    .select("id,room,user_id,username,body,created_at")
    .eq("room", room).order("created_at", {ascending:true}).limit(100);
  if (error) {
    const note = document.createElement("div");
    note.className = "chat-system";
    note.textContent = "Správy sa nepodarilo načítať: " + error.message;
    feed.append(note);
    return;
  }
  (data || []).forEach(drawMessage);
  feed.scrollTop = feed.scrollHeight;
}

async function sendServerMessage(event) {
  event.preventDefault();
  event.stopImmediatePropagation();
  if (!currentUser || !currentProfile) {
    authError("Najprv sa prihlás do svojho účtu.");
    gate.style.display = "grid";
    return;
  }
  const input = $("#chatInput");
  const body = input?.value.trim();
  if (!body) return;
  const button = $("#chatForm button[type=submit]");
  if (button) button.disabled = true;
  try {
    const { data, error } = await supabase.from("chat_messages").insert({
      room: activeRoom, organization_id: activeRoom === "family" ? activeOrganizationId : null,
      user_id: currentUser.id, username: currentProfile.username, body
    }).select("id,room,user_id,username,body,created_at").single();
    if (error) throw error;
    drawMessage(data);
    input.value = "";
    input.focus();
    const feed = $("#chatFeed");
    if (feed) requestAnimationFrame(() => { feed.scrollTop = feed.scrollHeight; });
  } catch (error) {
    const feed = $("#chatFeed");
    if (feed) {
      const note = document.createElement("div");
      note.className = "chat-system";
      note.textContent = "Správa sa neodoslala: " + (error?.message || "Skontroluj pripojenie.");
      feed.append(note);
    }
  } finally {
    if (button) button.disabled = false;
  }
}

function attachChat() {
  const form = $("#chatPage #chatForm");
  if (form && !form.dataset.serverChat) {
    form.dataset.serverChat = "1";
    form.addEventListener("submit", sendServerMessage, true);
  }
  const page = $("#chatPage");
  if (page && !page.dataset.serverRooms) {
    page.dataset.serverRooms = "1";
    page.querySelectorAll("[data-room]").forEach(button => {
      button.addEventListener("click", event => {
        event.preventDefault();
        event.stopImmediatePropagation();
        setRoom(button.dataset.room);
      }, true);
    });
  }
}

async function enterGame(user) {
  currentUser = user;
  const { data, error } = await supabase.from("profiles")
    .select("username,display_name,bio").eq("id", user.id).single();
  if (error || !data) {
    authError("Účet je prihlásený, ale profil sa nenačítal: " + (error?.message || "neznáma chyba"));
    gate.style.display = "grid";
    return;
  }
  currentProfile = data;
  const { data: memberships, error: membershipError } = await supabase
    .from("organization_members").select("organization_id,role").eq("user_id", user.id).limit(1);
  if (membershipError) console.warn("Organization membership lookup:", membershipError.message);
  activeOrganizationId = memberships?.[0]?.organization_id || null;
  window.underworldUser = user;
  window.underworldProfile = data;
  gate.style.display = "none";
  installAccountChip(data);
  const isOwner = user.app_metadata?.role === "owner";
  document.querySelectorAll('[data-page="Panel majiteľa"], [data-uw="Správa hráčov"]').forEach(button => {
    button.hidden = !isOwner;
  });
  attachChat();
  await setRoom(activeRoom);
  const note = $("#chatPage .game-chat-note");
  if (note) note.textContent = "Živé správy sa ukladajú na server a zobrazujú prihláseným hráčom.";
  const status = $("#chatPage .chat-online-label");
  if (status) status.textContent = "● SERVEROVÝ CHAT";
}

supabase.auth.onAuthStateChange((_event, session) => {
  if (session?.user) {
    queueMicrotask(() => enterGame(session.user));
  } else {
    currentUser = null;
    currentProfile = null;
    gate.style.display = "grid";
    showAuthMode("signup");
  }
});

const { data: { session } } = await supabase.auth.getSession();
if (session?.user) await enterGame(session.user);
else showAuthMode("signup");
