import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1/+esm";

const SUPABASE_URL = "https://rqmdheuxfycbwdfrtqxz.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_phJMxphCnXZ1Nqr9gxx8FA_kUTPeae4";
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});
window.underworldSupabase = supabase;
// Display whole-number game values with dot thousand separators (e.g. 10.000).
function formatGrouped(value){return new Intl.NumberFormat("en-US",{maximumFractionDigits:0}).format(Number(value)||0).replace(/,/g,".");}


async function gameAction(action, payload = {}) {
  const { data, error } = await supabase.functions.invoke("game-action", { body: { action, payload } });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data?.result;
}
window.underworldGameAction = gameAction;







async function achievementAction(action,payload={}) {
  const {data,error}=await supabase.functions.invoke("achievement-action",{body:{action,payload}});
  if(error)throw error;if(data?.error)throw new Error(data.error);return data?.result;
}
window.underworldAchievementAction=achievementAction;

async function skillAction(action,payload={}) {
  const {data,error}=await supabase.functions.invoke("skill-action",{body:{action,payload}});
  if(error)throw error;if(data?.error)throw new Error(data.error);return data?.result;
}
window.underworldSkillAction=skillAction;

async function reportAction(action,payload={}) {
  const {data,error}=await supabase.functions.invoke("report-action",{body:{action,payload}});
  if(error)throw error;
  if(data?.error)throw new Error(data.error);
  return data?.result;
}
window.underworldReportAction=reportAction;

async function marketAction(action,payload={}) {
  const {data,error}=await supabase.functions.invoke("market-action",{body:{action,payload}});
  if(error)throw error;
  if(data?.error)throw new Error(data.error);
  return data?.result;
}
window.underworldMarketAction=marketAction;

async function raceAction(action,payload={}) {
  const {data,error}=await supabase.functions.invoke("race-action",{body:{action,payload}});
  if(error)throw error;
  if(data?.error)throw new Error(data.error);
  return data?.result;
}
window.underworldRaceAction=raceAction;

async function districtInfluenceAction(action,payload={}) {
  const {data,error}=await supabase.functions.invoke("district-influence-action",{body:{action,payload}});
  if(error)throw error;
  if(data?.error)throw new Error(data.error);
  return data?.result;
}
window.underworldDistrictInfluenceAction=districtInfluenceAction;

async function travelToDistrict(district,refreshInfluence=false) {
  if(!currentUser)throw new Error("Na cestovanie sa najprv prihlás.");
  const allowed=["Centrum","Prístav","Malá Itália","Priemyselná zóna","Kasíno","Predmestie"];
  if(!allowed.includes(district))throw new Error("Neznáma mestská štvrť.");
  await districtInfluenceAction("travel",{district});
  window.underworldCurrentDistrict=district;
  document.querySelectorAll(".map-pin").forEach(pin=>pin.classList.toggle("active",pin.dataset.action===district));
  const marker=document.querySelector(".player-district-indicator");
  if(marker)marker.textContent="Štvrť: "+district;
  showToast("Presunul si sa do štvrte "+district+".");
  if(refreshInfluence)await renderDistrictInfluencePage();
  return district;
}
window.underworldTravelToDistrict=travelToDistrict;
document.querySelectorAll(".map-pin").forEach(pin=>{
  if(pin.dataset.serverTravelAttached)return;
  pin.dataset.serverTravelAttached="1";
  pin.addEventListener("click",async event=>{
    event.preventDefault();
    pin.disabled=true;
    try{await travelToDistrict(pin.dataset.action);}
    catch(error){showToast(error?.message||"Presun sa nepodaril.");}
    finally{pin.disabled=false;}
  });
});

async function collectibleAction() {
  const {data,error}=await supabase.functions.invoke("collectible-action",{body:{}});
  if(error)throw error;
  if(data?.error)throw new Error(data.error);
  return data?.result;
}
window.underworldCollectibleAction=collectibleAction;

async function eventAction(action,payload={}) {
  const {data,error}=await supabase.functions.invoke("event-action",{body:{action,payload}});
  if(error)throw error;
  if(data?.error)throw new Error(data.error);
  return data?.result;
}
window.underworldEventAction=eventAction;

async function organizationAction(action, payload = {}) {
  const { data, error } = await supabase.functions.invoke("organization-action", { body: { action, payload } });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data?.result;
}
window.underworldOrganizationAction = organizationAction;

async function ownerAction(action, payload = {}) {
  const { data, error } = await supabase.functions.invoke("owner-action", { body: { action, payload } });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data?.result;
}
window.underworldOwnerAction = ownerAction;

async function garageAction(action,payload={}) {
  const {data,error}=await supabase.functions.invoke("garage-action",{body:{action,payload}});
  if(error)throw error;
  if(data?.error)throw new Error(data.error);
  return data?.result;
}
window.underworldGarageAction=garageAction;

async function teamAction(action,payload={}) {
  const {data,error}=await supabase.functions.invoke("team-action",{body:{action,payload}});
  if(error)throw error;
  if(data?.error)throw new Error(data.error);
  return data?.result;
}
window.underworldTeamAction=teamAction;

async function propertyAction(action,payload={}) {
  const {data,error}=await supabase.functions.invoke("property-action",{body:{action,payload}});
  if(error)throw error;
  if(data?.error)throw new Error(data.error);
  return data?.result;
}
window.underworldPropertyAction=propertyAction;

async function inventoryAction(action,payload={}) {
  const {data,error}=await supabase.functions.invoke("inventory-action",{body:{action,payload}});
  if(error)throw error;
  if(data?.error)throw new Error(data.error);
  return data?.result;
}
window.underworldInventoryAction=inventoryAction;

function showToast(message) {
  const toast = $("#toast");
  if (!toast) return;
  toast.textContent = message;
  toast.style.display = "block";
  clearTimeout(window.underworldToastTimer);
  window.underworldToastTimer = setTimeout(() => { toast.style.display = "none"; }, 2800);
}

async function loadAccountStats() {
  if (!currentUser) return;
  const [walletResult, stateResult, settingsResult] = await Promise.all([
    supabase.from("player_wallets").select("cash,credits").eq("user_id", currentUser.id).single(),
    supabase.from("player_state").select("level,xp,energy,respect,energy_updated_at,district").eq("user_id", currentUser.id).single(),
    supabase.from("world_settings").select("max_energy,energy_regen_seconds,action_cooldown_seconds,world_info_text,rules_text").eq("id",1).single()
  ]);
  const statValues = document.querySelectorAll(".stats .stat strong");
  if (walletResult.data) {
    const cashValue = Number(walletResult.data.cash);
    const cash = $("#playerCash"), credits = $("#playerCredits");
    if (cash) cash.textContent = "€ " + formatGrouped(cashValue);
    if (credits) credits.textContent = formatGrouped(Number(walletResult.data.credits)) + " CR";
    if (statValues[0]) statValues[0].textContent = "€ " + formatGrouped(cashValue);
  }
  if (stateResult.data) {
    const currentDistrict = String(stateResult.data.district || "Centrum");
    window.underworldCurrentDistrict = currentDistrict;
    document.querySelectorAll(".map-pin").forEach(pin => pin.classList.toggle("active", pin.dataset.action === currentDistrict));
    const playerSummary = document.querySelector(".player-summary");
    if (playerSummary) {
      let districtMarker = playerSummary.querySelector(".player-district-indicator");
      if (!districtMarker) {
        districtMarker = document.createElement("small");
        districtMarker.className = "player-district-indicator";
        districtMarker.style.cssText = "display:block;margin:6px 0;color:#d7b777;font-size:11px";
        playerSummary.querySelector(".player-summary-head")?.after(districtMarker);
      }
      districtMarker.textContent = "Štvrť: " + currentDistrict;
    }
    const respectValue = Number(stateResult.data.respect);
    const levelValue = Number(stateResult.data.level);
    const respect = $("#playerRespect"), level = $("#playerLevel");
    if (respect) respect.textContent = formatGrouped(respectValue);
    if (level) level.textContent = levelValue + " · " + (levelValue >= 12 ? "Capo" : "Rastúca hodnosť");
    if (statValues[1]) statValues[1].textContent = formatGrouped(respectValue);
    if (statValues[2]) statValues[2].textContent = "Úroveň " + levelValue;
    window.underworldPlayerState = stateResult.data;
  }
  if (settingsResult.data) window.underworldWorldSettings = settingsResult.data;
}

async function renderPublicWorldFeed() {
  if (!currentUser) return;
  const stats = $(".stats");
  const main = $(".main");
  if (!main) return;
  let box = $("#underworldWorldFeed");
  if (!box) {
    box = document.createElement("section");
    box.id = "underworldWorldFeed";
    box.className = "feature-page";
    if (stats) stats.after(box); else main.prepend(box);
  }
  box.replaceChildren();
  const head = document.createElement("div"); head.className = "sectionhead";
  const title = document.createElement("h2"); title.textContent = "Oznámenia a mestské udalosti";
  const subtitle = document.createElement("small"); subtitle.textContent = "Aktuálne správy sveta uložené na serveri";
  head.append(title,subtitle); box.append(head);
  const [announcements,events] = await Promise.all([
    supabase.from("announcements").select("id,title,body,pinned,published_at,expires_at")
      .order("pinned",{ascending:false}).order("published_at",{ascending:false}).limit(5),
    supabase.from("world_events").select("id,title,description,starts_at,ends_at,status")
      .eq("status","published").order("starts_at",{ascending:true}).limit(5)
  ]);
  if (announcements.error || events.error) {
    const error=document.createElement("p");error.className="feature-meta";
    error.textContent="Svetové správy sa nepodarilo načítať.";box.append(error);return;
  }
  const grid=document.createElement("div");grid.className="feature-grid";box.append(grid);
  for (const item of announcements.data||[]) {
    const card=document.createElement("article");card.className="panel feature-card";
    const h=document.createElement("h3");h.textContent=(item.pinned?"📌 ":"")+item.title;
    const p=document.createElement("p");p.textContent=item.body;
    const meta=document.createElement("small");meta.className="feature-meta";
    meta.textContent=new Date(item.published_at).toLocaleString("sk-SK");
    card.append(h,p,meta);grid.append(card);
  }
  for (const item of events.data||[]) {
    const card=document.createElement("article");card.className="panel feature-card";
    const h=document.createElement("h3");h.textContent=item.title;
    const p=document.createElement("p");p.textContent=item.description||"Mestská udalosť.";
    const meta=document.createElement("small");meta.className="feature-meta";
    meta.textContent=new Date(item.starts_at).toLocaleString("sk-SK")+" – "+new Date(item.ends_at).toLocaleString("sk-SK");
    card.append(h,p,meta);grid.append(card);
  }
  if (!grid.children.length) {
    const empty=document.createElement("p");empty.className="feature-meta";empty.textContent="Momentálne nie sú nové oznámenia ani aktívne udalosti.";box.append(empty);
  }
}

function showBanNotice(moderation) {
  gate.style.display="grid";
  $("#uwAuthTitle").textContent="Účet je dočasne zablokovaný";
  $("#uwAuthIntro").textContent=(moderation.reason||"Prístup do hry je dočasne obmedzený.")+" Platnosť do "+new Date(moderation.banned_until).toLocaleString("sk-SK")+".";
  $("#uwAuthForm").hidden=true;
  if (!$("#uwBanLogout")) {
    const logout=document.createElement("button");logout.id="uwBanLogout";logout.type="button";logout.className="action";
    logout.textContent="Odhlásiť sa";
    logout.addEventListener("click",async()=>{await supabase.auth.signOut();location.reload();});
    $(".uw-auth-card").append(logout);
  }
}

function attachWorldRealtime() {
  if (worldChannel || !currentUser) return;
  worldChannel=supabase.channel("underworld-world-feed")
    .on("postgres_changes",{event:"*",schema:"public",table:"announcements"},()=>renderPublicWorldFeed())
    .on("postgres_changes",{event:"*",schema:"public",table:"world_events"},()=>renderPublicWorldFeed())
    .on("postgres_changes",{event:"*",schema:"public",table:"player_leaderboard"},()=>{
      if($("#underworldLeaderboard"))renderLeaderboardPage();
    })
    .on("postgres_changes",{event:"*",schema:"public",table:"player_moderation",filter:"user_id=eq."+currentUser.id},payload=>{
      currentModeration=payload.new||null;
      if(currentModeration?.banned_until&&new Date(currentModeration.banned_until).getTime()>Date.now())showBanNotice(currentModeration);
      else if($("#uwBanLogout"))location.reload();
      else setRoom(activeRoom);
    })
    .subscribe();
}

async function renderBusinesses() {
  const main = $(".main");
  if (!main || !currentUser) return;
  ["featurePage","ownerPreview","playerProfilePage","uwPage","underworldBusinesses","underworldFamily","underworldOwner","underworldProfile","underworldWork","underworldLeaderboard","underworldGarage","underworldTeam","underworldProperties","underworldInventory","underworldContracts","underworldEvents","underworldCollectibles","underworldDistrictInfluence","underworldRaces","underworldMarket","underworldSupport","underworldSkills","underworldAchievements"].forEach(id => document.getElementById(id)?.remove());
  const districts = $("#districts"), lower = $(".lower");
  if (districts) districts.style.display = "none";
  if (lower) lower.style.display = "none";
  const old = $("#underworldBusinesses");
  if (old) old.remove();
  const box = document.createElement("section");
  box.id = "underworldBusinesses";
  box.className = "feature-page";
  const head = document.createElement("div");
  head.className = "sectionhead";
  const heading = document.createElement("h2");
  heading.textContent = "Podniky a pravidelný príjem";
  const note = document.createElement("small");
  note.textContent = "Skutočné zostatky a nákupy uložené na serveri";
  head.append(heading,note);
  const grid = document.createElement("div");
  grid.className = "feature-grid";
  const status = document.createElement("p");
  status.className = "feature-meta";
  status.textContent = "Načítavam podniky…";
  box.append(head,status,grid);
  const stats = $(".stats");
  if (stats) stats.after(box); else main.append(box);

  const [catalogResult, ownedResult, walletResult] = await Promise.all([
    supabase.from("business_catalog").select("id,title,description,cost_cash,income_cash,income_interval_seconds").eq("enabled",true).order("cost_cash"),
    supabase.from("player_businesses").select("id,business_id,last_collected_at").eq("user_id",currentUser.id),
    supabase.from("player_wallets").select("cash").eq("user_id",currentUser.id).single()
  ]);
  const error = catalogResult.error || ownedResult.error || walletResult.error;
  if (error) { status.textContent = "Podniky sa nepodarilo načítať: " + error.message; return; }
  const owned = new Map((ownedResult.data || []).map(item => [item.business_id,item]));
  const cash = Number(walletResult.data?.cash || 0);
  status.textContent = "Hotovosť: € " + formatGrouped(cash) + " · výnosy sa pripisujú po uplynutí intervalu.";
  for (const business of catalogResult.data || []) {
    const card = document.createElement("article");
    card.className = "panel feature-card";
    const title = document.createElement("h3"); title.textContent = business.title;
    const desc = document.createElement("p"); desc.textContent = business.description;
    const meta = document.createElement("div"); meta.className = "feature-meta";
    const button = document.createElement("button"); button.className = "action"; button.type = "button";
    const ownership = owned.get(business.id);
    let ready = true;
    if (ownership) {
      const readyAt = new Date(ownership.last_collected_at).getTime() + Number(business.income_interval_seconds) * 1000;
      const remaining = readyAt - Date.now();
      ready = remaining <= 0;
      meta.textContent = "VLASTNÍŠ · " + formatGrouped(Number(business.income_cash)) + " € / " + Math.round(business.income_interval_seconds/60) + " min";
      button.textContent = ready ? "Vybrať výnos" : "Výnos o " + Math.ceil(remaining/60000) + " min";
      button.disabled = !ready;
    } else {
      meta.textContent = "CENA · " + formatGrouped(Number(business.cost_cash)) + " € · VÝNOS · " + formatGrouped(Number(business.income_cash)) + " € / " + Math.round(business.income_interval_seconds/60) + " min";
      button.textContent = "Kúpiť podnik";
      button.disabled = cash < Number(business.cost_cash);
    }
    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        await gameAction(ownership ? "collect_income" : "buy_business",
          ownership ? {player_business_id:ownership.id} : {business_id:business.id});
        showToast(ownership ? "Výnos bol pripísaný do tvojej peňaženky." : "Podnik bol úspešne kúpený.");
        await loadAccountStats();
        await renderBusinesses();
      } catch (error) {
        showToast(error?.message || "Akcia sa nepodarila.");
        button.disabled = false;
      }
    });
    card.append(title,desc,meta,button);
    grid.append(card);
  }
  if (!grid.children.length) status.textContent = "Zatiaľ nie sú dostupné žiadne podniky.";
}

async function renderFamilyPage() {
  const main = $(".main");
  if (!main || !currentUser) return;
  ["featurePage","ownerPreview","playerProfilePage","uwPage","underworldBusinesses","underworldFamily","underworldOwner","underworldProfile","underworldWork","underworldLeaderboard","underworldGarage","underworldTeam","underworldProperties","underworldInventory","underworldContracts","underworldEvents","underworldCollectibles","underworldDistrictInfluence","underworldRaces","underworldMarket","underworldSupport","underworldSkills","underworldAchievements"].forEach(id => document.getElementById(id)?.remove());
  const districts = $("#districts"), lower = $(".lower");
  if (districts) districts.style.display = "none";
  if (lower) lower.style.display = "none";

  const box = document.createElement("section");
  box.id = "underworldFamily";
  box.className = "feature-page";
  const head = document.createElement("div");
  head.className = "sectionhead";
  const title = document.createElement("h2"); title.textContent = "Rodina a súkromná komunikácia";
  const subtitle = document.createElement("small"); subtitle.textContent = "Rodinné členstvo a pozvánky sa ukladajú na server.";
  head.append(title,subtitle);
  const grid = document.createElement("div"); grid.className = "feature-grid";
  const status = document.createElement("p"); status.className = "feature-meta"; status.textContent = "Načítavam členstvo…";
  const searchWrap=document.createElement("div");searchWrap.style.cssText="display:flex;gap:10px;align-items:center;margin:10px 0 14px";
  const ownerSearch=document.createElement("input");ownerSearch.type="search";ownerSearch.placeholder="Vyhľadať modul alebo nastavenie…";ownerSearch.setAttribute("aria-label","Vyhľadať v paneli majiteľa");ownerSearch.style.cssText="width:100%;padding:11px 13px;background:#090909;color:#fff;border:1px solid #59422a;border-radius:5px";
  const ownerSearchCount=document.createElement("small");ownerSearchCount.className="feature-meta";ownerSearchCount.textContent="Všetky nastavenia";
  searchWrap.append(ownerSearch,ownerSearchCount);
  box.append(head,status,searchWrap,grid);
  ownerSearch.addEventListener("input",()=>{const query=ownerSearch.value.trim().toLocaleLowerCase("sk");let visible=0;for(const item of grid.children){const match=(item.dataset.ownerCardTitle||"").toLocaleLowerCase("sk").includes(query);item.hidden=!match;if(match)visible++;}ownerSearchCount.textContent=query?("Zobrazené sekcie: "+visible):"Všetky nastavenia";});
  const stats = $(".stats"); if (stats) stats.after(box); else main.append(box);

  const { data: membership, error: memberError } = await supabase
    .from("organization_members").select("organization_id,role")
    .eq("user_id",currentUser.id).limit(1).maybeSingle();
  if (memberError) { status.textContent = "Členstvo sa nepodarilo načítať: " + memberError.message; return; }
  activeOrganizationId = membership?.organization_id || null;

  const card = (heading, description) => {
    const el = document.createElement("article"); el.className = "panel feature-card";
    const h = document.createElement("h3"); h.textContent = heading;
    const p = document.createElement("p"); p.textContent = description;
    el.append(h,p); grid.append(el); return el;
  };
  const makeInput = (parent, placeholder, maxLength=80) => {
    const input = document.createElement("input"); input.type = "text";
    input.placeholder = placeholder; input.maxLength = maxLength;
    input.autocomplete = "off"; input.style.cssText = "width:100%;margin:8px 0;padding:10px;background:#0b0b0b;color:#fff;border:1px solid #59422a;border-radius:4px";
    parent.append(input); return input;
  };
  const makeButton = (parent, label, action) => {
    const button = document.createElement("button"); button.type = "button";
    button.className = "action"; button.textContent = label;
    button.addEventListener("click", action); parent.append(button); return button;
  };

  if (!membership) {
    status.textContent = "Zatiaľ nie si členom žiadnej rodiny.";
    const createCard = card("Založiť rodinu","Vytvor vlastnú skupinu. Staneš sa jej vodcom a môžeš pozývať ďalších hráčov.");
    const nameInput = makeInput(createCard,"Názov rodiny (3–40 znakov)",40);
    makeButton(createCard,"Založiť rodinu",async buttonEvent => {
      const btn = buttonEvent.currentTarget; btn.disabled = true;
      try {
        const result = await organizationAction("create_organization",{name:nameInput.value.trim()});
        activeOrganizationId = result.organization_id;
        showToast("Rodina bola vytvorená.");
        await renderFamilyPage();
        await setRoom("family");
      } catch(error) { showToast(error?.message || "Rodinu sa nepodarilo vytvoriť."); btn.disabled = false; }
    });
    const joinCard = card("Pridať sa cez pozvánku","Zadaj jednorazový pozývací kód od vodcu rodiny.");
    const inviteInput = makeInput(joinCard,"Pozývací kód",36);
    makeButton(joinCard,"Prijať pozvánku",async buttonEvent => {
      const btn = buttonEvent.currentTarget; btn.disabled = true;
      try {
        const result = await organizationAction("accept_invite",{invite_code:inviteInput.value.trim()});
        activeOrganizationId = result.organization_id;
        showToast("Pridal si sa do rodiny.");
        await renderFamilyPage();
        await setRoom("family");
      } catch(error) { showToast(error?.message || "Pozvánka sa nedá použiť."); btn.disabled = false; }
    });
    return;
  }

  const { data: organization, error: orgError } = await supabase
    .from("organizations").select("id,name,leader_id")
    .eq("id",membership.organization_id).single();
  if (orgError || !organization) { status.textContent = "Údaje rodiny sa nepodarilo načítať."; return; }
  status.textContent = membership.role === "leader" ? "VODCA RODINY" : "ČLEN RODINY";
  const info = card(organization.name,"Tvoje členstvo je uložené na serveri. Rodinný chat je prístupný iba členom tejto rodiny.");
  makeButton(info,"Otvoriť rodinný chat",() => {
    setRoom("family");
    $("#chatPage")?.scrollIntoView({behavior:"smooth",block:"nearest"});
  });

  const directory=card("Členovia rodiny","Zoznam členov je viditeľný iba prihláseným členom tejto rodiny.");
  const {data:members,error:directoryError}=await supabase.from("organization_member_directory")
    .select("user_id,username,role,joined_at").eq("organization_id",organization.id)
    .order("role",{ascending:true}).order("username",{ascending:true});
  if(directoryError){
    const err=document.createElement("p");err.textContent="Zoznam členov sa nepodarilo načítať.";directory.append(err);
  }else{
    for(const member of members||[]){
      const row=document.createElement("div");row.className="feature-meta";row.style.cssText="padding:8px 0;border-bottom:1px solid #30251e";
      row.textContent=member.username+" · "+(member.role==="leader"?"Vodca":"Člen");
      directory.append(row);
    }
    if(!(members||[]).length){const empty=document.createElement("p");empty.textContent="Rodina zatiaľ nemá členov.";directory.append(empty);}
  }

  if (membership.role === "leader") {
    const inviteCard = card("Pozvať hráča","Vytvor jednorazový kód platný 7 dní.");
    makeButton(inviteCard,"Vytvoriť pozvánku",async buttonEvent => {
      const btn = buttonEvent.currentTarget; btn.disabled = true;
      try {
        const result = await organizationAction("create_invite",{organization_id:organization.id});
        const code = document.createElement("code");
        code.textContent = result.invite_code;
        code.style.cssText = "display:block;margin:12px 0;padding:10px;overflow-wrap:anywhere;color:#f0d39a;background:#080808;border:1px solid #59422a;user-select:all";
        inviteCard.append(code);
        const copy = makeButton(inviteCard,"Skopírovať kód",async () => {
          try { await navigator.clipboard.writeText(result.invite_code); showToast("Kód skopírovaný."); }
          catch { showToast("Označ a skopíruj kód ručne."); }
        });
        copy.classList.add("secondary");
        showToast("Pozvánka bola vytvorená.");
      } catch(error) { showToast(error?.message || "Pozvánku sa nepodarilo vytvoriť."); btn.disabled = false; }
    });
    const transferCard = card("Odovzdať vedenie","Vedenie môžeš odovzdať iba existujúcemu členovi rodiny.");
    const targetInput = makeInput(transferCard,"Herné meno člena",24);
    makeButton(transferCard,"Odovzdať vedenie",async buttonEvent => {
      const btn = buttonEvent.currentTarget; btn.disabled = true;
      try {
        await organizationAction("transfer_leadership",{organization_id:organization.id,target_username:targetInput.value.trim()});
        showToast("Vedenie rodiny bolo odovzdané.");
        await renderFamilyPage();
      } catch(error) { showToast(error?.message || "Vedenie sa nepodarilo odovzdať."); btn.disabled = false; }
    });
  } else {
    const leaveCard = card("Opustiť rodinu","Po odchode stratíš prístup k rodinnému chatu.");
    makeButton(leaveCard,"Opustiť rodinu",async buttonEvent => {
      const btn = buttonEvent.currentTarget; btn.disabled = true;
      try {
        await organizationAction("leave_organization",{});
        activeOrganizationId = null;
        showToast("Opustil si rodinu.");
        await renderFamilyPage();
        await setRoom("family");
      } catch(error) { showToast(error?.message || "Rodinu sa nepodarilo opustiť."); btn.disabled = false; }
    });
  }
}

async function renderInventoryPage() {
  const main=$(".main");if(!main||!currentUser)return;
  ["featurePage","ownerPreview","playerProfilePage","uwPage","underworldBusinesses","underworldFamily","underworldOwner","underworldProfile","underworldWork","underworldLeaderboard","underworldGarage","underworldTeam","underworldProperties","underworldInventory","underworldContracts","underworldEvents","underworldCollectibles","underworldDistrictInfluence","underworldRaces","underworldMarket","underworldSupport","underworldSkills","underworldAchievements"].forEach(id=>document.getElementById(id)?.remove());
  const districts=$("#districts"),lower=$(".lower");if(districts)districts.style.display="none";if(lower)lower.style.display="none";
  const box=document.createElement("section");box.id="underworldInventory";box.className="feature-page";
  const head=document.createElement("div");head.className="sectionhead";
  const title=document.createElement("h2");title.textContent="Inventár";
  const sub=document.createElement("small");sub.textContent="Predmety kupuješ a používaš cez server. Energiu môžeš dopĺňať bez zmeny jej samostatnej regenerácie.";
  head.append(title,sub);box.append(head);
  const stats=$(".stats");if(stats)stats.after(box);else main.append(box);
  const [catalogR,inventoryR]=await Promise.all([
    supabase.from("item_catalog").select("id,title,description,cost_cash,energy_restore").eq("enabled",true).order("cost_cash"),
    supabase.from("player_inventory").select("item_id,quantity").eq("user_id",currentUser.id)
  ]);
  if(catalogR.error||inventoryR.error){const err=document.createElement("p");err.textContent="Inventár sa nepodarilo načítať.";box.append(err);return;}
  const quantities=new Map((inventoryR.data||[]).map(i=>[i.item_id,i.quantity]));
  const grid=document.createElement("div");grid.className="feature-grid";box.append(grid);
  for(const item of catalogR.data||[]){
    const card=document.createElement("article");card.className="panel feature-card";
    const h=document.createElement("h3");h.textContent=item.title;
    const desc=document.createElement("p");desc.textContent=item.description;
    const quantity=Number(quantities.get(item.id)||0);
    const meta=document.createElement("small");meta.className="feature-meta";
    meta.textContent="V inventári: "+quantity+" · Cena €"+formatGrouped(Number(item.cost_cash))+" · Energia +"+item.energy_restore;
    card.append(h,desc,meta);
    const act=(label,fn)=>{const b=document.createElement("button");b.type="button";b.className="action";b.textContent=label;b.addEventListener("click",async()=>{b.disabled=true;try{await fn();await loadAccountStats();await renderInventoryPage();}catch(e){showToast(e?.message||"Operácia inventára sa nepodarila.");b.disabled=false;}});card.append(b);};
    act("Kúpiť 1 ks",()=>inventoryAction("buy_item",{item_id:item.id,quantity:1}));
    if(quantity>0)act("Použiť predmet",()=>inventoryAction("use_item",{item_id:item.id}));
    grid.append(card);
  }
  if(!(catalogR.data||[]).length){const empty=document.createElement("p");empty.textContent="Inventár je zatiaľ prázdny.";box.append(empty);}
}

async function renderPropertiesPage() {
  const main=$(".main");if(!main||!currentUser)return;
  ["featurePage","ownerPreview","playerProfilePage","uwPage","underworldBusinesses","underworldFamily","underworldOwner","underworldProfile","underworldWork","underworldLeaderboard","underworldGarage","underworldTeam","underworldProperties","underworldInventory","underworldContracts","underworldEvents","underworldCollectibles","underworldDistrictInfluence","underworldRaces","underworldMarket","underworldSupport","underworldSkills","underworldAchievements"].forEach(id=>document.getElementById(id)?.remove());
  const districts=$("#districts"),lower=$(".lower");if(districts)districts.style.display="none";if(lower)lower.style.display="none";
  const box=document.createElement("section");box.id="underworldProperties";box.className="feature-page";
  const head=document.createElement("div");head.className="sectionhead";
  const title=document.createElement("h2");title.textContent="Nehnuteľnosti";
  const sub=document.createElement("small");sub.textContent="Kupuj bývanie a vyberaj pravidelný nájom. Všetky platby sa účtujú na serveri.";
  head.append(title,sub);box.append(head);
  const stats=$(".stats");if(stats)stats.after(box);else main.append(box);
  const [catalogR,ownedR]=await Promise.all([
    supabase.from("property_catalog").select("id,title,district,description,cost_cash,rent_cash,rent_interval_seconds").eq("enabled",true).order("cost_cash"),
    supabase.from("player_properties").select("id,property_id,purchased_at,last_rent_collected_at").eq("user_id",currentUser.id)
  ]);
  if(catalogR.error||ownedR.error){const err=document.createElement("p");err.textContent="Nehnuteľnosti sa nepodarilo načítať.";box.append(err);return;}
  const owned=new Map((ownedR.data||[]).map(p=>[p.property_id,p]));
  const grid=document.createElement("div");grid.className="feature-grid";box.append(grid);
  for(const property of catalogR.data||[]){
    const card=document.createElement("article");card.className="panel feature-card";
    const h=document.createElement("h3");h.textContent=property.title;
    const desc=document.createElement("p");desc.textContent=property.description+" · "+property.district;
    const interval=Math.round(property.rent_interval_seconds/60);
    const meta=document.createElement("small");meta.className="feature-meta";
    meta.textContent="Cena €"+formatGrouped(Number(property.cost_cash))+" · Nájom €"+formatGrouped(Number(property.rent_cash))+" každých "+interval+" min";
    card.append(h,desc,meta);
    const playerProperty=owned.get(property.id);
    const action=(label,fn)=>{const b=document.createElement("button");b.type="button";b.className="action";b.textContent=label;b.addEventListener("click",async()=>{b.disabled=true;try{await fn();await loadAccountStats();await renderPropertiesPage();}catch(e){showToast(e?.message||"Operácia nehnuteľnosti sa nepodarila.");b.disabled=false;}});card.append(b);return b;};
    if(playerProperty){
      const readyAt=new Date(playerProperty.last_rent_collected_at).getTime()+property.rent_interval_seconds*1000;
      const remaining=Math.max(0,Math.ceil((readyAt-Date.now())/1000));
      const collect=action(remaining>0?"Nájom o "+remaining+" s":"Vyzdvihnúť nájom",()=>propertyAction("collect_rent",{player_property_id:playerProperty.id}));
      if(remaining>0){collect.disabled=true;setTimeout(()=>{if(document.body.contains(collect)){collect.disabled=false;collect.textContent="Vyzdvihnúť nájom";}},remaining*1000);}
      const ownedLabel=document.createElement("p");ownedLabel.className="feature-meta";ownedLabel.textContent="V tvojej správe";card.append(ownedLabel);
    }else{
      action("Kúpiť nehnuteľnosť",()=>propertyAction("buy_property",{property_id:property.id}));
    }
    grid.append(card);
  }
  if(!(catalogR.data||[]).length){const empty=document.createElement("p");empty.textContent="Momentálne nie sú dostupné nehnuteľnosti.";box.append(empty);}
}

async function renderTeamPanel() {
  const main=$(".main");if(!main||!currentUser)return;
  ["featurePage","ownerPreview","playerProfilePage","uwPage","underworldBusinesses","underworldFamily","underworldOwner","underworldProfile","underworldWork","underworldLeaderboard","underworldGarage","underworldTeam","underworldProperties","underworldInventory","underworldContracts","underworldEvents","underworldCollectibles","underworldDistrictInfluence","underworldRaces","underworldMarket","underworldSupport","underworldSkills","underworldAchievements"].forEach(id=>document.getElementById(id)?.remove());
  const districts=$("#districts"),lower=$(".lower");if(districts)districts.style.display="none";if(lower)lower.style.display="none";
  const box=document.createElement("section");box.id="underworldTeam";box.className="feature-page";
  const head=document.createElement("div");head.className="sectionhead";
  const title=document.createElement("h2");title.textContent="Tímový panel";
  const sub=document.createElement("small");sub.textContent="Oprávnenia sa kontrolujú na serveri pri každej operácii.";
  head.append(title,sub);box.append(head);
  const stats=$(".stats");if(stats)stats.after(box);else main.append(box);
  const {data:member,error}=await supabase.from("team_members")
    .select("role,permission_grants,permission_denies").eq("user_id",currentUser.id).maybeSingle();
  if(error){const p=document.createElement("p");p.textContent="Tímové oprávnenia sa nepodarilo načítať.";box.append(p);return;}
  if(!member){const p=document.createElement("p");p.textContent="Nemáš pridelenú tímovú rolu. Prístup nastavuje majiteľ hry.";box.append(p);return;}
  const defaults={
    deputy_owner:["players:manage","chat:moderate"],
    administrator:["players:manage","chat:moderate"],
    moderator:["chat:moderate"]
  };
  const effective=new Set(defaults[member.role]||[]);
  for(const key of member.permission_grants||[])effective.add(key);
  for(const key of member.permission_denies||[])effective.delete(key);
  const roleNames={deputy_owner:"Zástupca majiteľa",administrator:"Administrátor",moderator:"Moderátor"};
  const role=document.createElement("p");role.className="feature-meta";role.textContent="Tvoja rola: "+(roleNames[member.role]||member.role);box.append(role);
  if(!effective.has("players:manage")&&!effective.has("chat:moderate")){
    const p=document.createElement("p");p.textContent="Majiteľ ti zatiaľ nepridelil moderátorské oprávnenia.";box.append(p);return;
  }
  const card=document.createElement("article");card.className="panel feature-card";box.append(card);
  const h=document.createElement("h3");h.textContent="Moderovanie hráčov";card.append(h);
  const {data:players,error:playersError}=await supabase.from("profiles").select("id,username")
    .neq("id",currentUser.id).order("username").limit(100);
  if(playersError){const p=document.createElement("p");p.textContent="Zoznam hráčov sa nepodarilo načítať.";card.append(p);return;}
  const select=document.createElement("select");select.style.cssText="width:100%;margin:8px 0;padding:10px;background:#090909;color:#fff;border:1px solid #59422a";
  for(const player of players||[]){const o=document.createElement("option");o.value=player.id;o.textContent=player.username;select.append(o);}
  card.append(select);
  const mode=document.createElement("select");mode.style.cssText=select.style.cssText;
  if(effective.has("chat:moderate")){const o=document.createElement("option");o.value="mute";o.textContent="Stíšiť chat";mode.append(o);}
  if(effective.has("players:manage"))for(const [v,t] of [["ban","Dočasne zablokovať"],["clear","Zrušiť obmedzenia"]]){const o=document.createElement("option");o.value=v;o.textContent=t;mode.append(o);}
  card.append(mode);
  const duration=document.createElement("input");duration.type="number";duration.min="1";duration.max=mode.value==="ban"?"525600":"43200";duration.value="60";duration.placeholder="Trvanie v minútach";
  duration.style.cssText="width:100%;margin:8px 0;padding:10px;background:#090909;color:#fff;border:1px solid #59422a";card.append(duration);
  mode.addEventListener("change",()=>{duration.disabled=mode.value==="clear";duration.max=mode.value==="ban"?"525600":"43200";});
  const reason=document.createElement("input");reason.type="text";reason.maxLength=300;reason.placeholder="Dôvod zásahu";
  reason.style.cssText=duration.style.cssText;card.append(reason);
  const submit=document.createElement("button");submit.type="button";submit.className="action";submit.textContent="Vykonať zásah";card.append(submit);
  submit.addEventListener("click",async()=>{
    if(!select.value){showToast("Nie je vybraný hráč.");return;}
    submit.disabled=true;
    try{
      await teamAction("moderate_player",{target_id:select.value,mode:mode.value,duration_seconds:(Number(duration.value)||0)*60,reason:reason.value});
      showToast("Moderátorský zásah bol uložený.");await renderTeamPanel();
    }catch(e){showToast(e?.message||"Nemáš oprávnenie na túto operáciu.");submit.disabled=false;}
  });
}

async function renderGaragePage() {
  const main=$(".main");if(!main||!currentUser)return;
  ["featurePage","ownerPreview","playerProfilePage","uwPage","underworldBusinesses","underworldFamily","underworldOwner","underworldProfile","underworldWork","underworldLeaderboard","underworldGarage","underworldTeam","underworldProperties","underworldInventory","underworldContracts","underworldEvents","underworldCollectibles","underworldDistrictInfluence","underworldRaces","underworldMarket","underworldSupport","underworldSkills","underworldAchievements"].forEach(id=>document.getElementById(id)?.remove());
  const districts=$("#districts"),lower=$(".lower");if(districts)districts.style.display="none";if(lower)lower.style.display="none";
  const box=document.createElement("section");box.id="underworldGarage";box.className="feature-page";
  const head=document.createElement("div");head.className="sectionhead";
  const title=document.createElement("h2");title.textContent="Garáž";
  const sub=document.createElement("small");sub.textContent="Vozidlá kupuješ za hernú hotovosť. Vlastníctvo a aktívne vozidlo sa ukladajú na server.";
  head.append(title,sub);box.append(head);
  const stats=$(".stats");if(stats)stats.after(box);else main.append(box);
  const [catalogR,ownedR]=await Promise.all([
    supabase.from("vehicle_catalog").select("id,title,description,cost_cash,top_speed,vehicle_class").eq("enabled",true).order("cost_cash"),
    supabase.from("player_vehicles").select("id,vehicle_id,nickname,is_active,purchased_at").eq("user_id",currentUser.id).order("purchased_at")
  ]);
  if(catalogR.error||ownedR.error){const err=document.createElement("p");err.textContent="Garáž sa nepodarilo načítať.";box.append(err);return;}
  const owned=new Map((ownedR.data||[]).map(v=>[v.vehicle_id,v]));
  const grid=document.createElement("div");grid.className="feature-grid";box.append(grid);
  for(const vehicle of catalogR.data||[]){
    const card=document.createElement("article");card.className="panel feature-card";
    const h=document.createElement("h3");h.textContent=vehicle.title;
    const desc=document.createElement("p");desc.textContent=vehicle.description;
    const meta=document.createElement("small");meta.className="feature-meta";
    meta.textContent=vehicle.vehicle_class+" · "+vehicle.top_speed+" km/h · €"+formatGrouped(Number(vehicle.cost_cash));
    card.append(h,desc,meta);
    const playerVehicle=owned.get(vehicle.id);
    const act=(label,fn)=>{const b=document.createElement("button");b.type="button";b.className="action";b.textContent=label;b.addEventListener("click",async()=>{b.disabled=true;try{await fn();await loadAccountStats();await renderGaragePage();}catch(e){showToast(e?.message||"Operácia garáže sa nepodarila.");b.disabled=false;}});card.append(b);};
    if(playerVehicle){
      const state=document.createElement("p");state.className="feature-meta";state.textContent=playerVehicle.is_active?"Aktívne vozidlo":"V tvojej garáži";card.append(state);
      const nickname=document.createElement("input");nickname.type="text";nickname.maxLength=24;nickname.placeholder="Prezývka vozidla";nickname.value=playerVehicle.nickname||"";
      nickname.style.cssText="width:100%;margin:7px 0;padding:10px;background:#090909;color:#fff;border:1px solid #59422a;border-radius:4px";card.append(nickname);
      act("Uložiť názov",()=>garageAction("rename_vehicle",{player_vehicle_id:playerVehicle.id,nickname:nickname.value.trim()}));
      if(!playerVehicle.is_active)act("Používať toto vozidlo",()=>garageAction("set_active_vehicle",{player_vehicle_id:playerVehicle.id}));
    }else{
      act("Kúpiť vozidlo",()=>garageAction("buy_vehicle",{vehicle_id:vehicle.id}));
    }
    grid.append(card);
  }
  if(!(catalogR.data||[]).length){const empty=document.createElement("p");empty.textContent="Momentálne nie sú dostupné vozidlá.";box.append(empty);}
}

async function renderLeaderboardPage() {
  const main=$(".main");if(!main||!currentUser)return;
  ["featurePage","ownerPreview","playerProfilePage","uwPage","underworldBusinesses","underworldFamily","underworldOwner","underworldProfile","underworldWork","underworldLeaderboard","underworldGarage","underworldTeam","underworldProperties","underworldInventory","underworldContracts","underworldEvents","underworldCollectibles","underworldDistrictInfluence","underworldRaces","underworldMarket","underworldSupport","underworldSkills","underworldAchievements"].forEach(id=>document.getElementById(id)?.remove());
  const districts=$("#districts"),lower=$(".lower");if(districts)districts.style.display="none";if(lower)lower.style.display="none";
  const box=document.createElement("section");box.id="underworldLeaderboard";box.className="feature-page";
  const head=document.createElement("div");head.className="sectionhead";
  const title=document.createElement("h2");title.textContent="Rebríček mesta";
  const sub=document.createElement("small");sub.textContent="Verejné profily zoradené podľa rešpektu, úrovne a skúseností.";
  head.append(title,sub);box.append(head);
  const stats=$(".stats");if(stats)stats.after(box);else main.append(box);
  const {data,error}=await supabase.from("player_leaderboard")
    .select("id,username,display_name,level,xp,respect")
    .order("respect",{ascending:false}).order("level",{ascending:false}).order("xp",{ascending:false}).limit(20);
  if(error){const p=document.createElement("p");p.textContent="Rebríček sa nepodarilo načítať.";box.append(p);return;}
  const list=document.createElement("div");list.className="feature-grid";box.append(list);
  (data||[]).forEach((player,index)=>{
    const card=document.createElement("article");card.className="panel feature-card";
    if(player.id===currentUser.id)card.style.borderColor="#b58a4a";
    const rank=document.createElement("small");rank.className="feature-meta";rank.textContent="#"+(index+1);
    const name=document.createElement("h3");name.textContent=player.display_name||player.username;
    const user=document.createElement("p");user.textContent="@"+player.username;
    const statsLine=document.createElement("small");statsLine.className="feature-meta";
    statsLine.textContent="Úroveň "+player.level+" · "+formatGrouped(Number(player.respect))+" rešpektu · "+formatGrouped(Number(player.xp))+" XP";
    card.append(rank,name,user,statsLine);list.append(card);
  });
  if(!(data||[]).length){const empty=document.createElement("p");empty.textContent="Rebríček sa naplní, keď sa hráči zapoja do hry.";box.append(empty);}
}








async function renderAchievementsPage() {
  const main=$(".main");if(!main||!currentUser)return;
  ["featurePage","ownerPreview","playerProfilePage","uwPage","underworldBusinesses","underworldFamily","underworldOwner","underworldProfile","underworldWork","underworldLeaderboard","underworldGarage","underworldTeam","underworldProperties","underworldInventory","underworldContracts","underworldEvents","underworldCollectibles","underworldDistrictInfluence","underworldRaces","underworldMarket","underworldSupport","underworldSkills","underworldAchievements"].forEach(id=>document.getElementById(id)?.remove());
  const districts=$("#districts"),lower=$(".lower");if(districts)districts.style.display="none";if(lower)lower.style.display="none";
  const box=document.createElement("section");box.id="underworldAchievements";box.className="feature-page";
  const head=document.createElement("div");head.className="sectionhead";
  const title=document.createElement("h2");title.textContent="Úspechy";
  const subtitle=document.createElement("small");subtitle.textContent="Plň herné míľniky a vyzdvihni si jednorazové odmeny. Postup sa počíta zo serverových záznamov.";
  head.append(title,subtitle);box.append(head);
  const stats=$(".stats");if(stats)stats.after(box);else main.append(box);
  const status=document.createElement("p");status.className="feature-meta";status.textContent="Načítavam úspechy…";box.append(status);
  let board;try{board=await achievementAction("get_board");}catch(error){status.textContent=error?.message||"Úspechy sa nepodarilo načítať.";return;}
  const rows=Array.isArray(board?.achievements)?board.achievements:[];
  status.textContent=rows.length+" úspechov v katalógu.";
  const grid=document.createElement("div");grid.className="feature-grid";box.append(grid);
  for(const a of rows){
    const card=document.createElement("article");card.className="panel feature-card";
    const name=document.createElement("h3");name.textContent=a.title;
    const desc=document.createElement("p");desc.textContent=a.description||"Herný míľnik.";
    const progress=document.createElement("p");progress.className="feature-meta";
    const value=Math.min(Number(a.progress||0),Number(a.threshold||1));
    progress.textContent="Postup: "+formatGrouped(value)+" / "+formatGrouped(a.threshold);
    const rewards=document.createElement("small");rewards.className="feature-meta";
    rewards.textContent="Odmena: €"+formatGrouped(a.reward_cash)+" · "+formatGrouped(a.reward_xp)+" XP · "+formatGrouped(a.reward_respect)+" rešpektu";
    card.append(name,desc,progress,rewards);
    const claim=document.createElement("button");claim.type="button";claim.className="action";
    if(a.claimed_at){claim.disabled=true;claim.textContent="Odmena vyzdvihnutá";}
    else if(a.unlocked){claim.textContent="Vyzdvihnúť odmenu";claim.addEventListener("click",async()=>{claim.disabled=true;try{await achievementAction("claim",{achievement_id:a.id});showToast("Odmena za úspech bola pripísaná.");await loadAccountStats();await renderAchievementsPage();}catch(error){showToast(error?.message||"Odmenu sa nepodarilo vyzdvihnúť.");claim.disabled=false;}});}
    else{claim.disabled=true;claim.textContent="Pokračuj v plnení";}
    card.append(claim);grid.append(card);
  }
  if(!rows.length){const empty=document.createElement("p");empty.className="feature-meta";empty.textContent="Zatiaľ nie sú dostupné žiadne úspechy.";box.append(empty);}
}

async function renderSkillsPage() {
  if(window.__uwSkillTimers){window.__uwSkillTimers.forEach(timer=>clearInterval(timer));}window.__uwSkillTimers=[];
  const main=$(".main");if(!main||!currentUser)return;
  ["featurePage","ownerPreview","playerProfilePage","uwPage","underworldBusinesses","underworldFamily","underworldOwner","underworldProfile","underworldWork","underworldLeaderboard","underworldGarage","underworldTeam","underworldProperties","underworldInventory","underworldContracts","underworldEvents","underworldCollectibles","underworldDistrictInfluence","underworldRaces","underworldMarket","underworldSupport","underworldSkills","underworldAchievements"].forEach(id=>document.getElementById(id)?.remove());
  const districts=$("#districts"),lower=$(".lower");if(districts)districts.style.display="none";if(lower)lower.style.display="none";
  const box=document.createElement("section");box.id="underworldSkills";box.className="feature-page";
  const head=document.createElement("div");head.className="sectionhead";
  const title=document.createElement("h2");title.textContent="Schopnosti";
  const subtitle=document.createElement("small");subtitle.textContent="Trénuj jazdu, charizmu, výdrž, mechaniku a vyjednávanie. Tréning používa serverový čas a účtovnú knihu; energiu neodoberá.";
  head.append(title,subtitle);box.append(head);
  const stats=$(".stats");if(stats)stats.after(box);else main.append(box);
  const status=document.createElement("p");status.className="feature-meta";status.textContent="Načítavam schopnosti…";box.append(status);
  let board;try{board=await skillAction("get_skills");}catch(error){status.textContent=error?.message||"Schopnosti sa nepodarilo načítať.";return;}
  const skills=Array.isArray(board?.skills)?board.skills:[];
  status.textContent="XP na úroveň: "+formatGrouped(board?.xp_per_level||500)+". Tréning neodoberá energiu.";
  const grid=document.createElement("div");grid.className="feature-grid";box.append(grid);
  for(const skill of skills){
    const card=document.createElement("article");card.className="panel feature-card";
    const name=document.createElement("h3");name.textContent=skill.title;
    const desc=document.createElement("p");desc.textContent=skill.description||"Rozvíjaj svoju schopnosť.";
    const level=document.createElement("p");level.className="feature-meta";level.textContent="Úroveň "+skill.level+" / "+skill.max_level+" · "+formatGrouped(skill.xp)+" XP";
    const cost=document.createElement("small");cost.className="feature-meta";cost.textContent="Cena: €"+formatGrouped(skill.cost_cash)+" · Zisk: "+formatGrouped(skill.xp_per_training)+" XP · Prestávka: "+skill.training_cooldown_seconds+" s";
    const train=document.createElement("button");train.type="button";train.className="action";
    const readyAt=skill.available_at?new Date(skill.available_at).getTime():0;
    const remaining=Math.ceil((readyAt-Date.now())/1000);
    if(skill.level>=skill.max_level){train.disabled=true;train.textContent="Maximálna úroveň";}
    else if(remaining>0){
      train.disabled=true;train.textContent="Tréning o "+remaining+" s";
      const timer=setInterval(()=>{
        const left=Math.ceil((readyAt-Date.now())/1000);
        if(left>0)train.textContent="Tréning o "+left+" s";
        else{clearInterval(timer);train.disabled=false;train.textContent="Trénovať";}
      },1000);
      window.__uwSkillTimers.push(timer);
    }else train.textContent="Trénovať";
    train.addEventListener("click",async()=>{train.disabled=true;try{const result=await skillAction("train",{skill_id:skill.id});showToast("Tréning úspešný · úroveň "+result.level+".");await loadAccountStats();await renderSkillsPage();}catch(error){showToast(error?.message||"Tréning sa nepodaril.");train.disabled=false;}});
    card.append(name,desc,level,cost,train);grid.append(card);
  }
  if(!skills.length){const empty=document.createElement("p");empty.className="feature-meta";empty.textContent="Momentálne nie sú dostupné žiadne schopnosti.";box.append(empty);}
}

async function renderSupportPage() {
  const main=$(".main");if(!main||!currentUser)return;
  ["featurePage","ownerPreview","playerProfilePage","uwPage","underworldBusinesses","underworldFamily","underworldOwner","underworldProfile","underworldWork","underworldLeaderboard","underworldGarage","underworldTeam","underworldProperties","underworldInventory","underworldContracts","underworldEvents","underworldCollectibles","underworldDistrictInfluence","underworldRaces","underworldMarket","underworldSupport","underworldSkills","underworldAchievements"].forEach(id=>document.getElementById(id)?.remove());
  const districts=$("#districts"),lower=$(".lower");if(districts)districts.style.display="none";if(lower)lower.style.display="none";
  const box=document.createElement("section");box.id="underworldSupport";box.className="feature-page";
  const head=document.createElement("div");head.className="sectionhead";
  const title=document.createElement("h2");title.textContent="Podpora a nahlásenia";
  const subtitle=document.createElement("small");subtitle.textContent="Nahlás problém, nevhodné správanie alebo chybu. Tvoje nahlásenia vidíš iba ty a majiteľ.";
  head.append(title,subtitle);box.append(head);
  const stats=$(".stats");if(stats)stats.after(box);else main.append(box);
  const form=document.createElement("article");form.className="panel feature-card";
  const formTitle=document.createElement("h3");formTitle.textContent="Vytvoriť nahlásenie";
  const category=document.createElement("select");
  for(const [v,t] of [["player","Hráč"],["chat","Chat"],["bug","Technická chyba"],["account","Účet"],["other","Iné"]]){const o=document.createElement("option");o.value=v;o.textContent=t;category.append(o);}
  const target=document.createElement("select");const none=document.createElement("option");none.value="";none.textContent="Bez konkrétneho hráča";target.append(none);
  try{const {data,error}=await supabase.from("profiles").select("id,username").order("username").limit(100);if(!error)for(const p of data||[]){if(p.id===currentUser.id)continue;const o=document.createElement("option");o.value=p.id;o.textContent=p.username;target.append(o);}}catch{}
  const description=document.createElement("textarea");description.rows=5;description.maxLength=1000;description.minLength=10;description.placeholder="Opíš, čo sa stalo (10–1000 znakov).";description.style.cssText="width:100%;margin:8px 0;padding:10px;background:#100d0b;color:#f5e8d0;border:1px solid #55432b;border-radius:6px";
  const send=document.createElement("button");send.type="button";send.className="action";send.textContent="Odoslať nahlásenie";
  form.append(formTitle,category,target,description,send);box.append(form);
  send.addEventListener("click",async()=>{
    send.disabled=true;
    try{await reportAction("create",{category:category.value,target_id:target.value||null,description:description.value});
      showToast("Nahlásenie bolo bezpečne odoslané majiteľovi.");await renderSupportPage();}
    catch(error){showToast(error?.message||"Nahlásenie sa nepodarilo odoslať.");send.disabled=false;}
  });
  const list=document.createElement("article");list.className="panel feature-card";
  const listTitle=document.createElement("h3");listTitle.textContent="Moje nahlásenia";list.append(listTitle);box.append(list);
  try{
    const result=await reportAction("get_mine");
    const rows=result?.reports||[];
    if(!rows.length){const empty=document.createElement("p");empty.className="feature-meta";empty.textContent="Zatiaľ nemáš žiadne nahlásenia.";list.append(empty);}
    for(const row of rows){
      const item=document.createElement("div");item.style.cssText="padding:10px 0;border-bottom:1px solid #49372a";
      const label=document.createElement("strong");label.textContent=row.category+" · "+row.status;
      const body=document.createElement("p");body.textContent=row.description;
      const date=document.createElement("small");date.className="feature-meta";date.textContent=new Date(row.created_at).toLocaleString("sk-SK");
      item.append(label,body,date);
      if(row.resolution){const resolution=document.createElement("p");resolution.className="feature-meta";resolution.textContent="Odpoveď majiteľa: "+row.resolution;item.append(resolution);}
      list.append(item);
    }
  }catch(error){const err=document.createElement("p");err.className="feature-meta";err.textContent=error?.message||"Nahlásenia sa nepodarilo načítať.";list.append(err);}
}

async function renderMarketPage() {
  const main=$(".main");if(!main||!currentUser)return;
  ["featurePage","ownerPreview","playerProfilePage","uwPage","underworldBusinesses","underworldFamily","underworldOwner","underworldProfile","underworldWork","underworldLeaderboard","underworldGarage","underworldTeam","underworldProperties","underworldInventory","underworldContracts","underworldEvents","underworldCollectibles","underworldDistrictInfluence","underworldRaces","underworldMarket","underworldSupport","underworldSkills","underworldAchievements"].forEach(id=>document.getElementById(id)?.remove());
  const districts=$("#districts"),lower=$(".lower");if(districts)districts.style.display="none";if(lower)lower.style.display="none";
  const box=document.createElement("section");box.id="underworldMarket";box.className="feature-page";
  const head=document.createElement("div");head.className="sectionhead";
  const title=document.createElement("h2");title.textContent="Mestská burza a aukcie";
  const subtitle=document.createElement("small");subtitle.textContent="Obchoduj so zberateľskými predmetmi. Aukčné príhozy sú rezervované v peňaženke a vyhodnocujú sa po skončení.";
  head.append(title,subtitle);box.append(head);
  const stats=$(".stats");if(stats)stats.after(box);else main.append(box);
  const status=document.createElement("p");status.className="feature-meta";status.textContent="Načítavam burzu…";box.append(status);
  let board,album;
  try{[board,album]=await Promise.all([marketAction("get_market"),collectibleAction()]);}
  catch(error){status.textContent="Burzu sa nepodarilo načítať: "+(error?.message||"chyba servera");return;}
  const listings=Array.isArray(board?.listings)?board.listings:[];
  status.textContent=board?.enabled
    ?"Poplatok burzy: "+Number(board.fee_percent||0)+" % · Minimálny aukčný príhoz: €"+formatGrouped(board.min_bid_increment||1)+"."
    :"Burza je pozastavená. Existujúce ponuky a ukončené aukcie môžeš ešte vysporiadať.";
  const create=document.createElement("article");create.className="panel feature-card";
  const createTitle=document.createElement("h3");createTitle.textContent="Vystaviť predmet";
  const itemSelect=document.createElement("select");
  const ownItems=(Array.isArray(album?.items)?album.items:[]).filter(i=>Number(i.quantity)>0);
  for(const item of ownItems){const opt=document.createElement("option");opt.value=item.id;opt.textContent=item.title+" · "+item.quantity+" ks";itemSelect.append(opt);}
  const quantity=document.createElement("input");quantity.type="number";quantity.min="1";quantity.max="100";quantity.value="1";quantity.placeholder="Počet kusov";
  const mode=document.createElement("select");
  for(const [value,label] of [["fixed","Pevná cena"],["auction","Aukcia"]]){const opt=document.createElement("option");opt.value=value;opt.textContent=label;mode.append(opt);}
  const price=document.createElement("input");price.type="number";price.min="1";price.max="10000000";price.value="100";price.placeholder="Cena / vyvolávacia cena (€)";
  const duration=document.createElement("select");
  for(const hours of [1,6,12,24,48,72,168]){const opt=document.createElement("option");opt.value=String(hours);opt.textContent=hours+" h";duration.append(opt);}
  const createButton=document.createElement("button");createButton.type="button";createButton.className="action";createButton.textContent="Vystaviť ponuku";
  if(!ownItems.length){const empty=document.createElement("p");empty.className="feature-meta";empty.textContent="Nemáš žiadne predmety, ktoré môžeš vystaviť. Najprv niečo nájdi v Trezore.";create.append(createTitle,empty);}
  else create.append(createTitle,itemSelect,quantity,mode,price,duration,createButton);
  if(!board?.enabled||!ownItems.length){createButton.disabled=true;}
  createButton.addEventListener("click",async()=>{
    createButton.disabled=true;
    try{await marketAction("create_listing",{collectible_id:itemSelect.value,quantity:Number(quantity.value),mode:mode.value,price:Number(price.value),duration_hours:Number(duration.value)});
      showToast("Predmet bol vystavený na burze.");await renderMarketPage();}
    catch(error){showToast(error?.message||"Ponuku sa nepodarilo vytvoriť.");createButton.disabled=false;}
  });
  box.append(create);
  const grid=document.createElement("div");grid.className="feature-grid";box.append(grid);
  for(const listing of listings){
    const card=document.createElement("article");card.className="panel feature-card";
    const name=document.createElement("h3");name.textContent=listing.collectible_title+" · "+listing.quantity+" ks";
    const seller=document.createElement("p");seller.textContent="Predávajúci: "+(listing.seller_name||"Hráč");
    const modeLabel=listing.mode==="auction"?"Aukcia":"Pevná cena";
    const amount=listing.mode==="auction"?"Aktuálny príhoz: €"+formatGrouped(listing.highest_bid||listing.starting_bid):"Cena: €"+formatGrouped(listing.price);
    const meta=document.createElement("small");meta.className="feature-meta";
    meta.textContent=modeLabel+" · "+listing.rarity+" · "+amount+" · Koniec: "+new Date(listing.expires_at).toLocaleString("sk-SK");
    const fee=document.createElement("small");fee.className="feature-meta";fee.textContent="Poplatok predajcu: "+Number(listing.seller_fee_percent??board.fee_percent??0).toLocaleString("sk-SK",{maximumFractionDigits:1})+" %";
    card.append(name,seller,meta,fee);
    if(listing.mode==="auction"&&listing.highest_bidder){
      const high=document.createElement("p");high.className="feature-meta";high.textContent="Aukcia má aktuálny príhoz.";card.append(high);
    }
    if(listing.can_buy){
      const buy=document.createElement("button");buy.type="button";buy.className="action";buy.textContent="Kúpiť za €"+formatGrouped(listing.price);
      buy.addEventListener("click",async()=>{buy.disabled=true;try{await marketAction("buy",{listing_id:listing.id});showToast("Predmet bol kúpený.");await loadAccountStats();await renderMarketPage();}catch(error){showToast(error?.message||"Nákup sa nepodaril.");buy.disabled=false;}});
      card.append(buy);
    }
    if(listing.can_bid){
      const bidInput=document.createElement("input");bidInput.type="number";bidInput.min=String(Math.max(Number(listing.starting_bid||0),Number(listing.highest_bid||0)+Number(board.min_bid_increment||1)));bidInput.value=bidInput.min;bidInput.placeholder="Tvoj príhoz (€)";
      const bid=document.createElement("button");bid.type="button";bid.className="action";bid.textContent="Prihodiť";
      bid.addEventListener("click",async()=>{bid.disabled=true;try{await marketAction("bid",{listing_id:listing.id,bid_amount:Number(bidInput.value)});showToast("Príhoz bol prijatý a suma rezervovaná.");await renderMarketPage();}catch(error){showToast(error?.message||"Príhoz sa nepodaril.");bid.disabled=false;}});
      card.append(bidInput,bid);
    }
    if(listing.can_settle){
      const settle=document.createElement("button");settle.type="button";settle.className="action";settle.textContent="Vyhodnotiť aukciu";
      settle.addEventListener("click",async()=>{settle.disabled=true;try{await marketAction("settle",{listing_id:listing.id});showToast("Aukcia bola vyhodnotená.");await renderMarketPage();}catch(error){showToast(error?.message||"Aukciu sa nepodarilo vyhodnotiť.");settle.disabled=false;}});
      card.append(settle);
    }
    if(listing.can_cancel){
      const cancel=document.createElement("button");cancel.type="button";cancel.className="secondary";cancel.textContent="Zrušiť ponuku";
      cancel.addEventListener("click",async()=>{cancel.disabled=true;try{await marketAction("cancel",{listing_id:listing.id});showToast("Ponuka bola zrušená a predmet vrátený.");await renderMarketPage();}catch(error){showToast(error?.message||"Ponuku sa nepodarilo zrušiť.");cancel.disabled=false;}});
      card.append(cancel);
    }
    grid.append(card);
  }
  if(!listings.length){const empty=document.createElement("p");empty.className="feature-meta";empty.textContent="Na burze zatiaľ nie sú žiadne ponuky.";box.append(empty);}
}

async function renderRacesPage() {
  if(window.__uwRaceTimer){clearInterval(window.__uwRaceTimer);window.__uwRaceTimer=null;}
  const main=$(".main");if(!main||!currentUser)return;
  ["featurePage","ownerPreview","playerProfilePage","uwPage","underworldBusinesses","underworldFamily","underworldOwner","underworldProfile","underworldWork","underworldLeaderboard","underworldGarage","underworldTeam","underworldProperties","underworldInventory","underworldContracts","underworldEvents","underworldCollectibles","underworldDistrictInfluence","underworldRaces","underworldMarket","underworldSupport","underworldSkills","underworldAchievements"].forEach(id=>document.getElementById(id)?.remove());
  const districts=$("#districts"),lower=$(".lower");if(districts)districts.style.display="none";if(lower)lower.style.display="none";
  const box=document.createElement("section");box.id="underworldRaces";box.className="feature-page";
  const head=document.createElement("div");head.className="sectionhead";
  const title=document.createElement("h2");title.textContent="Podzemné preteky";
  const subtitle=document.createElement("small");subtitle.textContent="Časovka cez checkpointy. Čas a poradie kontroluje server – nie časovač v prehliadači.";
  head.append(title,subtitle);box.append(head);
  const stats=$(".stats");if(stats)stats.after(box);else main.append(box);
  const status=document.createElement("p");status.className="feature-meta";status.textContent="Načítavam pretekárske trate…";box.append(status);
  let board;
  try{board=await raceAction("get_tracks");}catch(error){status.textContent="Preteky sa nepodarilo načítať: "+(error?.message||"chyba servera");return;}
  const tracks=Array.isArray(board?.tracks)?board.tracks:[];
  const hasActiveRun=tracks.some(track=>!!track.active_run);
  if(!board?.enabled&&!hasActiveRun){status.textContent="Preteky sú momentálne vypnuté majiteľom.";return;}
  status.textContent=!board.enabled
    ?"Preteky sú vypnuté. Rozbehnutý pokus môžeš ešte dokončiť alebo zrušiť."
    :tracks.length?"Vyber trať, odštartuj a prejdi checkpointy v správnom poradí.":"Momentálne nie sú dostupné žiadne trate.";
  const grid=document.createElement("div");grid.className="feature-grid";box.append(grid);
  for(const track of tracks){
    const card=document.createElement("article");card.className="panel feature-card";
    const name=document.createElement("h3");name.textContent=track.title;
    const desc=document.createElement("p");desc.textContent=track.description||"Mestská časovka.";
    const meta=document.createElement("small");meta.className="feature-meta";
    meta.textContent=track.district+" · "+track.checkpoint_count+" checkpointov · min. "+track.min_checkpoint_seconds+" s/checkpoint · limit "+track.max_run_seconds+" s";
    const reward=document.createElement("p");reward.className="feature-meta";
    reward.textContent="Výhra: €"+formatGrouped(track.reward_cash)+" · "+formatGrouped(track.reward_xp)+" XP · "+formatGrouped(track.reward_respect)+" rešpektu";
    const road=document.createElement("div");road.style.cssText="display:flex;align-items:center;gap:6px;margin:12px 0;padding:10px;background:#17130f;border:1px solid #55432b;border-radius:8px;overflow:hidden";
    const active=track.active_run;
    for(let i=1;i<=track.checkpoint_count;i++){
      const point=document.createElement("span");point.textContent=String(i);point.style.cssText="display:grid;place-items:center;flex:0 0 28px;height:28px;border-radius:50%;font-weight:700;font-size:11px;border:1px solid "+(active&&i<=active.current_checkpoint?"#d6b36c":"#66513b")+";background:"+(active&&i<=active.current_checkpoint?"#7a4d25":"#29211a")+";color:#f1dfbf";
      road.append(point);
      if(i<track.checkpoint_count){const line=document.createElement("i");line.style.cssText="height:2px;flex:1;background:#66513b";road.append(line);}
    }
    card.append(name,desc,meta,reward,road);
    if(active){
      const progress=document.createElement("p");progress.className="feature-meta";
      progress.textContent="Preteky prebiehajú · dokončené checkpointy "+active.current_checkpoint+" / "+track.checkpoint_count;
      card.append(progress);
      const next=active.current_checkpoint+1;
      const cp=document.createElement("button");cp.type="button";cp.className="action";
      const refreshCountdown=()=>{
        const elapsed=(Date.now()-new Date(active.last_checkpoint_at).getTime())/1000;
        const remaining=Math.ceil(track.min_checkpoint_seconds-elapsed);
        if(remaining>0){cp.disabled=true;cp.textContent="Checkpoint "+next+" · počkaj "+remaining+" s";}
        else{cp.disabled=false;cp.textContent=next===track.checkpoint_count?"Prejsť cieľom":"Prejsť checkpoint "+next;if(window.__uwRaceTimer){clearInterval(window.__uwRaceTimer);window.__uwRaceTimer=null;}}
      };
      refreshCountdown();if(cp.disabled)window.__uwRaceTimer=setInterval(refreshCountdown,250);
      cp.addEventListener("click",async()=>{
        cp.disabled=true;
        try{
          const result=await raceAction("checkpoint",{run_id:active.id,checkpoint_index:next});
          if(result?.expired)showToast(result.message||"Čas trate vypršal.");
          else if(result?.completed){showToast("Preteky dokončené za "+result.elapsed_seconds+" s. Odmena bola pripísaná.");await loadAccountStats();}
          else showToast("Checkpoint "+next+" / "+track.checkpoint_count+" potvrdený.");
          await renderRacesPage();
        }catch(error){showToast(error?.message||"Checkpoint sa nepodarilo potvrdiť.");cp.disabled=false;}
      });
      const cancel=document.createElement("button");cancel.type="button";cancel.className="secondary";cancel.textContent="Zrušiť preteky";
      cancel.addEventListener("click",async()=>{cancel.disabled=true;try{await raceAction("cancel",{run_id:active.id});showToast("Preteky boli zrušené.");await renderRacesPage();}catch(error){showToast(error?.message||"Preteky sa nepodarilo zrušiť.");cancel.disabled=false;}});
      card.append(cp,cancel);
    }else{
      const start=document.createElement("button");start.type="button";start.className="action";start.textContent=board.enabled?"Odštartovať":"Preteky vypnuté";
      start.disabled=!board.enabled;
      start.addEventListener("click",async()=>{start.disabled=true;try{await raceAction("start",{track_id:track.id});showToast("Preteky odštartovali. Server meria čas.");await renderRacesPage();}catch(error){showToast(error?.message||"Štart sa nepodaril.");start.disabled=false;}});
      card.append(start);
    }
    if(Array.isArray(track.best_times)&&track.best_times.length){
      const best=document.createElement("div");best.style.cssText="margin-top:12px;padding-top:8px;border-top:1px solid #49372a";
      const label=document.createElement("small");label.className="feature-meta";label.textContent="Najlepšie časy";best.append(label);
      for(const row of track.best_times){const p=document.createElement("p");p.className="feature-meta";p.textContent=row.username+" · "+row.elapsed_seconds+" s";best.append(p);}
      card.append(best);
    }
    grid.append(card);
  }
}

async function renderDistrictInfluencePage() {
  const main=$(".main");if(!main||!currentUser)return;
  ["featurePage","ownerPreview","playerProfilePage","uwPage","underworldBusinesses","underworldFamily","underworldOwner","underworldProfile","underworldWork","underworldLeaderboard","underworldGarage","underworldTeam","underworldProperties","underworldInventory","underworldContracts","underworldEvents","underworldCollectibles","underworldDistrictInfluence","underworldRaces","underworldMarket","underworldSupport","underworldSkills","underworldAchievements"].forEach(id=>document.getElementById(id)?.remove());
  const districts=$("#districts"),lower=$(".lower");if(districts)districts.style.display="none";if(lower)lower.style.display="none";
  const box=document.createElement("section");box.id="underworldDistrictInfluence";box.className="feature-page";
  const head=document.createElement("div");head.className="sectionhead";
  const title=document.createElement("h2");title.textContent="Vplyv nad štvrťami";
  const subtitle=document.createElement("small");subtitle.textContent="Rodiny získavajú vplyv dokončením mestských prác v štvrti, v ktorej sa ich člen práve nachádza.";
  head.append(title,subtitle);box.append(head);
  const stats=$(".stats");if(stats)stats.after(box);else main.append(box);
  const status=document.createElement("p");status.className="feature-meta";status.textContent="Načítavam sezónu a rebríčky…";box.append(status);
  let board;
  try{board=await districtInfluenceAction("get_board");}catch(error){status.textContent="Vplyv štvrtí sa nepodarilo načítať: "+(error?.message||"chyba servera");return;}
  const contestEnabled=!!board?.enabled;
  status.textContent=contestEnabled?"Prehľad sezóny a vplyvu rodín.":"Súťaž o vplyv je vypnutá; cestovanie medzi štvrťami zostáva dostupné.";
  const summary=document.createElement("article");summary.className="panel feature-card";
  const current=document.createElement("h3");current.textContent="Tvoja poloha: "+(board.current_district||"Neznáma štvrť");
  const org=document.createElement("p");org.textContent=board.organization_name?"Rodina: "+board.organization_name:"Nie si členom žiadnej rodiny. Vplyv získavajú iba členovia organizácií.";
  const season=document.createElement("small");season.className="feature-meta";
  season.textContent=contestEnabled?"Sezóna: "+new Date(board.season_starts_at).toLocaleDateString("sk-SK")+" – "+new Date(board.season_ends_at).toLocaleDateString("sk-SK")+" · "+board.points_per_mission+" bodov za dokončenú prácu.":"Bodovacia súťaž je vypnutá. Presuny medzi štvrťami fungujú ďalej.";
  summary.append(current,org,season);box.append(summary);
  const names=["Centrum","Prístav","Malá Itália","Priemyselná zóna","Kasíno","Predmestie"];
  const scores=Array.isArray(board.scores)?board.scores:[];
  const grid=document.createElement("div");grid.className="feature-grid";box.append(grid);
  for(const district of names){
    const card=document.createElement("article");card.className="panel feature-card";
    const h=document.createElement("h3");h.textContent=district;
    const entries=contestEnabled?scores.filter(item=>item.district===district).slice(0,5):[];
    card.append(h);
    if(entries.length){
      for(const entry of entries){
        const row=document.createElement("p");row.className="feature-meta";
        row.textContent=entry.rank+". "+entry.organization_name+" · "+formatGrouped(entry.points)+" bodov";card.append(row);
      }
    }else{
      const empty=document.createElement("p");empty.className="feature-meta";empty.textContent=contestEnabled?"Zatiaľ bez vplyvu.":"Bodovanie je vypnuté.";card.append(empty);
    }
    const travel=document.createElement("button");travel.type="button";travel.className="action";
    travel.textContent=board.current_district===district?"Nachádzaš sa tu":"Presunúť sa sem";
    travel.disabled=board.current_district===district;
    travel.addEventListener("click",async()=>{
      travel.disabled=true;
      try{await travelToDistrict(district,true);}
      catch(error){showToast(error?.message||"Presun sa nepodaril.");}
      finally{travel.disabled=false;}
    });
    card.append(travel);grid.append(card);
  }
  if(contestEnabled&&!board.organization_id){const note=document.createElement("p");note.className="feature-meta";note.textContent="Pridaj sa do rodiny, aby sa tvoje dokončené práce započítavali do jej vplyvu.";box.append(note);}
}

async function renderCollectiblesPage() {
  const main=$(".main");if(!main||!currentUser)return;
  ["featurePage","ownerPreview","playerProfilePage","uwPage","underworldBusinesses","underworldFamily","underworldOwner","underworldProfile","underworldWork","underworldLeaderboard","underworldGarage","underworldTeam","underworldProperties","underworldInventory","underworldContracts","underworldEvents","underworldCollectibles","underworldDistrictInfluence","underworldRaces","underworldMarket","underworldSupport","underworldSkills","underworldAchievements"].forEach(id=>document.getElementById(id)?.remove());
  const districts=$("#districts"),lower=$(".lower");if(districts)districts.style.display="none";if(lower)lower.style.display="none";
  const box=document.createElement("section");box.id="underworldCollectibles";box.className="feature-page";
  const head=document.createElement("div");head.className="sectionhead";
  const title=document.createElement("h2");title.textContent="Zberateľský trezor";
  const subtitle=document.createElement("small");subtitle.textContent="Po dokončení mestskej práce môže server náhodne nájsť predmet do tvojej zbierky.";
  head.append(title,subtitle);box.append(head);
  const stats=$(".stats");if(stats)stats.after(box);else main.append(box);
  const status=document.createElement("p");status.className="feature-meta";status.textContent="Načítavam tvoju zbierku…";box.append(status);
  let result;
  try{result=await collectibleAction();}catch(error){status.textContent="Trezor sa nepodarilo načítať: "+(error?.message||"chyba servera");return;}
  if(!result?.enabled){status.textContent="Zberateľský trezor je momentálne vypnutý majiteľom.";return;}
  const items=Array.isArray(result.items)?result.items:[];
  status.textContent="Objavené predmety: "+formatGrouped(result.total_found||0)+" / "+formatGrouped(result.total_catalog||0)+" · Šanca na nález pri dokončení práce: "+Number(result.drop_chance||0)+" %.";
  const grid=document.createElement("div");grid.className="feature-grid";box.append(grid);
  const rarityNames={common:"Bežný",rare:"Vzácny",epic:"Epický",legendary:"Legendárny"};
  for(const item of items){
    const card=document.createElement("article");card.className="panel feature-card";
    const name=document.createElement("h3");name.textContent=item.discovered?item.title:"Neobjavený predmet";
    const desc=document.createElement("p");desc.textContent=item.discovered?(item.description||"Zberateľský predmet Lost Heaven."):"Dokončuj mestské práce a možno ho objavíš.";
    const rarity=document.createElement("small");rarity.className="feature-meta";
    rarity.textContent=(rarityNames[item.rarity]||"Zberateľský predmet")+" · "+(item.discovered?"Počet kusov: "+formatGrouped(item.quantity):"Zatiaľ nenájdený");
    card.append(name,desc,rarity);grid.append(card);
  }
  if(!items.length){const empty=document.createElement("p");empty.className="feature-meta";empty.textContent="Zatiaľ nie sú dostupné žiadne zberateľské predmety.";box.append(empty);}
}

async function renderEventsPage() {
  const main=$(".main");if(!main||!currentUser)return;
  ["featurePage","ownerPreview","playerProfilePage","uwPage","underworldBusinesses","underworldFamily","underworldOwner","underworldProfile","underworldWork","underworldLeaderboard","underworldGarage","underworldTeam","underworldProperties","underworldInventory","underworldContracts","underworldEvents","underworldCollectibles","underworldDistrictInfluence","underworldRaces","underworldMarket","underworldSupport","underworldSkills","underworldAchievements"].forEach(id=>document.getElementById(id)?.remove());
  const districts=$("#districts"),lower=$(".lower");if(districts)districts.style.display="none";if(lower)lower.style.display="none";
  const box=document.createElement("section");box.id="underworldEvents";box.className="feature-page";
  const head=document.createElement("div");head.className="sectionhead";
  const title=document.createElement("h2");title.textContent="Klubové večery a živé udalosti";
  const subtitle=document.createElement("small");subtitle.textContent="Na udalosť sa registruj počas jej priebehu. Odmenu si vyzdvihneš po skončení.";
  head.append(title,subtitle);box.append(head);
  const stats=$(".stats");if(stats)stats.after(box);else main.append(box);
  const status=document.createElement("p");status.className="feature-meta";status.textContent="Načítavam mestský kalendár…";box.append(status);
  let result;
  try{result=await eventAction("get_events");}catch(error){status.textContent="Udalosti sa nepodarilo načítať: "+(error?.message||"chyba servera");return;}
  const events=Array.isArray(result?.events)?result.events:[];
  status.textContent=events.length?"Registrácia a odmeny sa overujú na serveri.":"Momentálne nie sú naplánované žiadne dostupné udalosti.";
  const grid=document.createElement("div");grid.className="feature-grid";box.append(grid);
  for(const item of events){
    const card=document.createElement("article");card.className="panel feature-card";
    const name=document.createElement("h3");name.textContent=item.title;
    const desc=document.createElement("p");desc.textContent=item.description||"Mestská komunitná udalosť.";
    const starts=new Date(item.starts_at),ends=new Date(item.ends_at);
    const meta=document.createElement("small");meta.className="feature-meta";
    meta.textContent=starts.toLocaleString("sk-SK")+" – "+ends.toLocaleString("sk-SK")+" · Odmena €"+formatGrouped(item.reward_cash)+" · "+formatGrouped(item.reward_xp)+" XP · "+formatGrouped(item.reward_respect)+" rešpektu";
    const state=document.createElement("p");state.className="feature-meta";
    if(item.claimed)state.textContent="Odmena už bola vyzdvihnutá.";
    else if(item.signed_up&&item.can_claim)state.textContent="Udalosť skončila. Tvoja odmena je pripravená.";
    else if(item.signed_up)state.textContent="Registrácia potvrdená. Po skončení sa vráť pre odmenu.";
    else if(item.can_register)state.textContent="Udalosť práve prebieha – registrácia je otvorená.";
    else state.textContent="Registrácia sa otvorí po začiatku udalosti.";
    const action=document.createElement("button");action.type="button";action.className="action";
    if(item.claimed){action.textContent="Odmena vyzdvihnutá";action.disabled=true;}
    else if(item.can_claim){action.textContent="Vyzdvihnúť odmenu";action.addEventListener("click",async()=>{
      action.disabled=true;try{await eventAction("claim",{event_id:item.id});showToast("Odmena za udalosť bola pripísaná.");await loadAccountStats();await renderEventsPage();}
      catch(error){showToast(error?.message||"Odmenu sa nepodarilo vyzdvihnúť.");action.disabled=false;}
    });}
    else if(item.signed_up){action.textContent="Registrovaný";action.disabled=true;}
    else if(item.can_register){action.textContent="Registrovať účasť";action.addEventListener("click",async()=>{
      action.disabled=true;try{await eventAction("register",{event_id:item.id});showToast("Účasť na udalosti bola zaregistrovaná.");await renderEventsPage();}
      catch(error){showToast(error?.message||"Registrácia sa nepodarila.");action.disabled=false;}
    });}
    else{action.textContent="Čaká sa na začiatok";action.disabled=true;}
    card.append(name,desc,meta,state,action);grid.append(card);
  }
}

async function renderContractsPage() {
  const main=$(".main");if(!main||!currentUser)return;
  ["featurePage","ownerPreview","playerProfilePage","uwPage","underworldBusinesses","underworldFamily","underworldOwner","underworldProfile","underworldWork","underworldLeaderboard","underworldGarage","underworldTeam","underworldProperties","underworldInventory","underworldContracts","underworldEvents","underworldCollectibles","underworldDistrictInfluence","underworldRaces","underworldMarket","underworldSupport","underworldSkills","underworldAchievements"].forEach(id=>document.getElementById(id)?.remove());
  const districts=$("#districts"),lower=$(".lower");if(districts)districts.style.display="none";if(lower)lower.style.display="none";
  const box=document.createElement("section");box.id="underworldContracts";box.className="feature-page";
  const head=document.createElement("div");head.className="sectionhead";
  const title=document.createElement("h2");title.textContent="Denné a týždenné kontrakty";
  const subtitle=document.createElement("small");subtitle.textContent="Pokrok sa počíta zo skutočne dokončených mestských prác na serveri. Obnova prebieha podľa UTC.";
  head.append(title,subtitle);box.append(head);
  const stats=$(".stats");if(stats)stats.after(box);else main.append(box);
  const status=document.createElement("p");status.className="feature-meta";status.textContent="Načítavam kontrakty zo servera…";box.append(status);
  let board;
  try{board=await gameAction("get_contracts");}catch(error){status.textContent="Kontrakty sa nepodarilo načítať: "+(error?.message||"chyba servera");return;}
  if(!board?.enabled){status.textContent="Kontrakty sú momentálne vypnuté majiteľom.";return;}
  const contracts=Array.isArray(board.contracts)?board.contracts:[];
  status.textContent=contracts.length?"Splnené mestské práce sa započítavajú automaticky. Každú odmenu možno vyzdvihnúť iba raz za obdobie.":"Momentálne nie sú publikované žiadne kontrakty.";
  for(const [period,label] of [["daily","Denné kontrakty"],["weekly","Týždenné kontrakty"]]){
    const section=document.createElement("section");section.style.cssText="margin:18px 0";
    const h=document.createElement("h3");h.textContent=label;h.style.cssText="color:#e0b35e;margin:0 0 10px";section.append(h);
    const list=document.createElement("div");list.className="feature-grid";section.append(list);
    const entries=contracts.filter(c=>c.period===period);
    for(const item of entries){
      const card=document.createElement("article");card.className="panel feature-card";
      const name=document.createElement("h3");name.textContent=item.title;
      const desc=document.createElement("p");desc.textContent=item.description||"Dokonči mestské práce a získaj odmenu.";
      const progress=Math.max(0,Number(item.progress)||0),target=Math.max(1,Number(item.target_count)||1);
      const meta=document.createElement("small");meta.className="feature-meta";
      meta.textContent="Postup: "+Math.min(progress,target)+" / "+target+" · Odmena: €"+formatGrouped(item.reward_cash)+" · "+formatGrouped(item.reward_xp)+" XP · "+formatGrouped(item.reward_respect)+" rešpektu";
      const bar=document.createElement("div");bar.style.cssText="height:7px;background:#30251e;border-radius:8px;overflow:hidden;margin:10px 0";
      const fill=document.createElement("div");fill.style.cssText="height:100%;width:"+Math.min(100,progress/target*100)+"%;background:linear-gradient(90deg,#9b6330,#e0b35e);border-radius:8px";bar.append(fill);
      card.append(name,desc,meta,bar);
      const action=document.createElement("button");action.type="button";action.className="action";
      if(item.claimed){action.textContent="Odmena vyzdvihnutá";action.disabled=true;}
      else if(progress>=target){action.textContent="Vyzdvihnúť odmenu";action.addEventListener("click",async()=>{
        action.disabled=true;try{await gameAction("claim_contract",{contract_id:item.id});showToast("Odmena za kontrakt bola pripísaná.");await loadAccountStats();await renderContractsPage();}
        catch(error){showToast(error?.message||"Odmenu sa nepodarilo vyzdvihnúť.");action.disabled=false;}
      });}
      else{action.textContent="Pokračovať v práci";action.disabled=true;}
      card.append(action);list.append(card);
    }
    if(!entries.length){const empty=document.createElement("p");empty.className="feature-meta";empty.textContent="Žiadne aktívne kontrakty.";section.append(empty);}
    box.append(section);
  }
}

async function renderWorkPage() {
  const main=$(".main");if(!main||!currentUser)return;
  ["featurePage","ownerPreview","playerProfilePage","uwPage","underworldBusinesses","underworldFamily","underworldOwner","underworldProfile","underworldWork","underworldLeaderboard","underworldGarage","underworldTeam","underworldProperties","underworldInventory","underworldContracts","underworldEvents","underworldCollectibles","underworldDistrictInfluence","underworldRaces","underworldMarket","underworldSupport","underworldSkills","underworldAchievements"].forEach(id=>document.getElementById(id)?.remove());
  const districts=$("#districts"),lower=$(".lower");if(districts)districts.style.display="none";if(lower)lower.style.display="none";
  const box=document.createElement("section");box.id="underworldWork";box.className="feature-page";
  const head=document.createElement("div");head.className="sectionhead";
  const title=document.createElement("h2");title.textContent="Práca a mestské úlohy";
  const subtitle=document.createElement("small");subtitle.textContent="Bezpečné mestské zákazky. Odmeny, energia a čas sa kontrolujú na serveri.";
  head.append(title,subtitle);box.append(head);
  const stats=$(".stats");if(stats)stats.after(box);else main.append(box);
  const {data:catalog,error:catalogError}=await supabase.from("mission_catalog")
    .select("id,title,description,energy_cost,duration_seconds,reward_cash,reward_xp,reward_respect")
    .eq("enabled",true).order("title");
  const {data:missions,error:missionsError}=await supabase.from("player_missions")
    .select("id,mission_id,status,started_at,completed_at").eq("user_id",currentUser.id)
    .order("started_at",{ascending:false});
  if(catalogError||missionsError){const err=document.createElement("p");err.textContent="Mestské úlohy sa nepodarilo načítať.";box.append(err);return;}
  const energy=Number(window.underworldPlayerState?.energy??100);
  const maxEnergy=Number(window.underworldWorldSettings?.max_energy??100);
  const energyNote=document.createElement("p");energyNote.className="feature-meta";
  energyNote.textContent="Energia: "+energy+" / "+maxEnergy+" · Energia sa regeneruje samostatne a neodstraňuje sa.";box.append(energyNote);
  const grid=document.createElement("div");grid.className="feature-grid";box.append(grid);
  for(const mission of catalog||[]){
    const card=document.createElement("article");card.className="panel feature-card";
    const h=document.createElement("h3");h.textContent=mission.title;
    const desc=document.createElement("p");desc.textContent=mission.description;
    const details=document.createElement("small");details.className="feature-meta";
    details.textContent="Energia "+mission.energy_cost+" · "+Math.ceil(mission.duration_seconds/60)+" min · €"+formatGrouped(Number(mission.reward_cash))+" · "+mission.reward_xp+" XP · "+mission.reward_respect+" rešpektu";
    card.append(h,desc,details);
    const own=(missions||[]).filter(m=>m.mission_id===mission.id);
    const active=own.find(m=>m.status==="active");
    const latest=own[0];
    const action=document.createElement("button");action.type="button";action.className="action";
    if(active){
      const remaining=Math.max(0,Math.ceil((new Date(active.started_at).getTime()+mission.duration_seconds*1000-Date.now())/1000));
      const readyAt=new Date(active.started_at).getTime()+mission.duration_seconds*1000;
      if(remaining>0){
        action.disabled=true;action.textContent="Dokončenie o "+remaining+" s";
        setTimeout(()=>{if(document.body.contains(action)){action.disabled=false;action.textContent="Dokončiť úlohu";}},remaining*1000);
      }else action.textContent="Dokončiť úlohu";
      action.addEventListener("click",async()=>{
        if(Date.now()<readyAt)return;action.disabled=true;
        try{const result=await gameAction("complete_mission",{player_mission_id:active.id});showToast(result?.collectible_drop?"Úloha dokončená. Našiel si: "+result.collectible_drop.title+" ("+result.collectible_drop.rarity+").":"Úloha dokončená. Odmena bola pripísaná.");await loadAccountStats();await renderWorkPage();}
        catch(e){showToast(e?.message||"Úlohu sa nepodarilo dokončiť.");action.disabled=false;}
      });
    }else{
      action.textContent=latest?.status==="completed"?"Zopakovať úlohu":"Začať úlohu";
      action.addEventListener("click",async()=>{
        action.disabled=true;
        try{await gameAction("start_mission",{mission_id:mission.id});showToast("Úloha bola spustená.");await loadAccountStats();await renderWorkPage();}
        catch(e){showToast(e?.message||"Úlohu sa nepodarilo spustiť.");action.disabled=false;}
      });
    }
    card.append(action);grid.append(card);
  }
  if(!(catalog||[]).length){const empty=document.createElement("p");empty.textContent="Momentálne nie sú dostupné mestské úlohy.";box.append(empty);}
}

async function renderProfilePage() {
  const main=$(".main");if(!main||!currentUser)return;
  ["featurePage","ownerPreview","playerProfilePage","uwPage","underworldBusinesses","underworldFamily","underworldOwner","underworldProfile","underworldWork","underworldLeaderboard","underworldGarage","underworldTeam","underworldProperties","underworldInventory","underworldContracts","underworldEvents","underworldCollectibles","underworldDistrictInfluence","underworldRaces","underworldMarket","underworldSupport","underworldSkills","underworldAchievements"].forEach(id=>document.getElementById(id)?.remove());
  const districts=$("#districts"),lower=$(".lower");if(districts)districts.style.display="none";if(lower)lower.style.display="none";
  const box=document.createElement("section");box.id="underworldProfile";box.className="feature-page";
  const head=document.createElement("div");head.className="sectionhead";
  const title=document.createElement("h2");title.textContent="Môj profil";
  const sub=document.createElement("small");sub.textContent="Profil sa ukladá na server a jeho viditeľnosť si nastavuješ sám.";
  head.append(title,sub);box.append(head);
  const stats=$(".stats");if(stats)stats.after(box);else main.append(box);
  const {data:profile,error}=await supabase.from("profiles")
    .select("username,display_name,bio,city,occupation,motto,visibility")
    .eq("id",currentUser.id).single();
  if(error||!profile){const p=document.createElement("p");p.textContent="Profil sa nepodarilo načítať.";box.append(p);return;}
  const card=document.createElement("article");card.className="panel feature-card";box.append(card);
  const field=(labelText,value,type="text",max=120)=>{
    const label=document.createElement("label");label.textContent=labelText;label.style.cssText="display:block;margin:10px 0 4px;color:#d9c6a9;font-size:12px";
    const el=document.createElement(type==="textarea"?"textarea":"input");
    if(type!=="textarea")el.type=type;
    el.value=value||"";el.maxLength=max;el.style.cssText="display:block;width:100%;padding:10px;background:#090909;color:#fff;border:1px solid #59422a;border-radius:4px;box-sizing:border-box";
    if(type==="textarea"){el.rows=4;el.style.resize="vertical";}
    card.append(label,el);return el;
  };
  const username=field("Herné meno",profile.username,"text",24);
  const displayName=field("Zobrazované meno",profile.display_name,"text",60);
  const city=field("Mesto",profile.city,"text",60);
  const occupation=field("Povolanie",profile.occupation,"text",60);
  const motto=field("Motto",profile.motto,"text",120);
  const bio=field("O mne",profile.bio,"textarea",500);
  const privacy=document.createElement("select");privacy.style.cssText="display:block;width:100%;padding:10px;background:#090909;color:#fff;border:1px solid #59422a;border-radius:4px;margin:6px 0 14px";
  for(const [v,t] of [["public","Verejný profil"],["private","Súkromný profil"]]){const o=document.createElement("option");o.value=v;o.textContent=t;privacy.append(o);}
  privacy.value=profile.visibility||"public";
  const privacyLabel=document.createElement("label");privacyLabel.textContent="Viditeľnosť profilu";privacyLabel.style.cssText="display:block;margin:10px 0 4px;color:#d9c6a9;font-size:12px";
  card.append(privacyLabel,privacy);
  const save=document.createElement("button");save.type="button";save.className="action";save.textContent="Uložiť profil";card.append(save);
  const note=document.createElement("p");note.className="feature-meta";note.textContent="Súkromný profil vidíš ty a majiteľ hry.";card.append(note);
  save.addEventListener("click",async()=>{
    save.disabled=true;
    try{
      const payload={username:username.value.trim(),display_name:displayName.value.trim(),city:city.value.trim(),occupation:occupation.value.trim(),motto:motto.value.trim(),bio:bio.value.trim(),visibility:privacy.value};
      const {data,error}=await supabase.from("profiles").update(payload).eq("id",currentUser.id)
        .select("username,display_name,bio,city,occupation,motto,visibility").single();
      if(error)throw error;
      currentProfile=data;installAccountChip(data);window.underworldProfile=data;
      showToast("Profil bol uložený.");await renderProfilePage();
    }catch(error){showToast(error?.message||"Profil sa nepodarilo uložiť.");save.disabled=false;}
  });

  const social=document.createElement("article");social.className="panel feature-card";box.append(social);
  const socialTitle=document.createElement("h3");socialTitle.textContent="Priatelia a súperi";social.append(socialTitle);
  const [outgoingR,incomingR,publicPlayersR]=await Promise.all([
    supabase.from("player_relationships").select("id,owner_id,target_id,kind,status,created_at").eq("owner_id",currentUser.id),
    supabase.from("player_relationships").select("id,owner_id,target_id,kind,status,created_at").eq("target_id",currentUser.id),
    supabase.from("profiles").select("id,username").neq("id",currentUser.id).order("username").limit(50)
  ]);
  const socialError=outgoingR.error||incomingR.error||publicPlayersR.error;
  if(socialError){const err=document.createElement("p");err.textContent="Sociálne údaje sa nepodarilo načítať.";social.append(err);return;}
  const relations=[...(outgoingR.data||[]),...(incomingR.data||[])];
  const names=new Map((publicPlayersR.data||[]).map(p=>[p.id,p.username]));
  const relationName=r=>names.get(r.owner_id===currentUser.id?r.target_id:r.owner_id)||"Hráč";
  const addAction=(parent,label,fn)=>{const b=document.createElement("button");b.type="button";b.className="action";b.textContent=label;b.addEventListener("click",async()=>{b.disabled=true;try{await fn();showToast("Sociálne údaje boli aktualizované.");await renderProfilePage();}catch(e){showToast(e?.message||"Operácia sa nepodarila.");b.disabled=false;}});parent.append(b);};
  const list=document.createElement("div");list.className="feature-grid";social.append(list);
  const incoming=relations.filter(r=>r.kind==="friend"&&r.status==="pending"&&r.target_id===currentUser.id);
  const outgoing=relations.filter(r=>r.kind==="friend"&&r.status==="pending"&&r.owner_id===currentUser.id);
  const accepted=relations.filter(r=>r.status==="accepted");
  const addRelationRow=(r,label,actions=[])=>{
    const row=document.createElement("div");row.className="feature-meta";row.style.cssText="padding:8px 0;border-bottom:1px solid #30251e";
    const text=document.createElement("span");text.textContent=relationName(r)+" · "+label;row.append(text);
    for(const [caption,fn] of actions)addAction(row,caption,fn);
    list.append(row);
  };
  incoming.forEach(r=>addRelationRow(r,"žiada o priateľstvo",[
    ["Prijať",async()=>{const {error}=await supabase.from("player_relationships").update({status:"accepted",updated_at:new Date().toISOString()}).eq("id",r.id);if(error)throw error;}],
    ["Odmietnuť",async()=>{const {error}=await supabase.from("player_relationships").delete().eq("id",r.id);if(error)throw error;}]
  ]));
  outgoing.forEach(r=>addRelationRow(r,"čaká na potvrdenie",[
    ["Zrušiť",async()=>{const {error}=await supabase.from("player_relationships").delete().eq("id",r.id);if(error)throw error;}]
  ]));
  accepted.forEach(r=>addRelationRow(r,r.kind==="friend"?"priateľ":"súper",[
    ["Odstrániť",async()=>{const {error}=await supabase.from("player_relationships").delete().eq("id",r.id);if(error)throw error;}]
  ]));
  if(!relations.length){const empty=document.createElement("p");empty.className="feature-meta";empty.textContent="Zatiaľ nemáš priateľov ani súperov.";social.append(empty);}
  const searchCard=document.createElement("div");searchCard.style.cssText="margin-top:16px;padding-top:12px;border-top:1px solid #403126";
  const searchTitle=document.createElement("h4");searchTitle.textContent="Nájsť hráča";searchCard.append(searchTitle);
  const search=document.createElement("input");search.type="search";search.placeholder="Herné meno";search.style.cssText="width:100%;padding:10px;background:#090909;color:#fff;border:1px solid #59422a;border-radius:4px";
  searchCard.append(search);
  const playerList=document.createElement("div");playerList.className="uw-list";searchCard.append(playerList);social.append(searchCard);
  const drawPlayers=()=>{
    playerList.replaceChildren();
    for(const player of (publicPlayersR.data||[]).filter(p=>p.username.toLowerCase().includes(search.value.trim().toLowerCase()))){
      const existing=relations.find(r=>(r.owner_id===currentUser.id&&r.target_id===player.id)||(r.owner_id===player.id&&r.target_id===currentUser.id));
      const row=document.createElement("div");row.className="uw-item";
      const name=document.createElement("span");name.textContent=player.username;row.append(name);
      if(existing){const label=document.createElement("small");label.textContent=existing.kind==="friend"?(existing.status==="accepted"?"Priateľstvo":"Žiadosť existuje"):"Označený ako súper";row.append(label);}
      else{
        addAction(row,"Priateľ",async()=>{const {error}=await supabase.from("player_relationships").insert({owner_id:currentUser.id,target_id:player.id,kind:"friend",status:"pending"});if(error)throw error;});
        addAction(row,"Súper",async()=>{const {error}=await supabase.from("player_relationships").insert({owner_id:currentUser.id,target_id:player.id,kind:"enemy",status:"accepted"});if(error)throw error;});
      }
      playerList.append(row);
    }
  };
  search.addEventListener("input",drawPlayers);drawPlayers();
}

async function renderOwnerPanel() {
  const main = $(".main");
  if (!main || currentUser?.app_metadata?.role !== "owner") return;
  ["featurePage","ownerPreview","playerProfilePage","uwPage","underworldBusinesses","underworldFamily","underworldOwner","underworldProfile","underworldWork","underworldLeaderboard","underworldGarage","underworldTeam","underworldProperties","underworldInventory","underworldContracts","underworldEvents","underworldCollectibles","underworldDistrictInfluence","underworldRaces","underworldMarket","underworldSupport","underworldSkills","underworldAchievements"].forEach(id => document.getElementById(id)?.remove());
  const districts = $("#districts"), lower = $(".lower");
  if (districts) districts.style.display = "none";
  if (lower) lower.style.display = "none";

  const box = document.createElement("section");
  box.id = "underworldOwner";
  box.className = "feature-page";
  const head = document.createElement("div"); head.className = "sectionhead";
  const heading = document.createElement("h2"); heading.textContent = "Panel majiteľa";
  const note = document.createElement("small"); note.textContent = "Každý príkaz sa overuje na serveri a zapisuje do auditu.";
  head.append(heading,note);
  const grid = document.createElement("div"); grid.className = "feature-grid";
  const status = document.createElement("p"); status.className = "feature-meta"; status.textContent = "Načítavam správu sveta…";
  box.append(head,status,grid);
  const stats = $(".stats"); if (stats) stats.after(box); else main.append(box);

  const [playersR,teamR,settingsR,eventsR,auditR,contractsR,collectiblesR,raceTracksR,missionsR,businessesR,vehiclesR,propertiesR,itemsR,skillsR,achievementsR] = await Promise.all([
    supabase.from("profiles").select("id,username,display_name,bio,city,occupation,motto,visibility,created_at").order("created_at",{ascending:false}).limit(100),
    supabase.from("team_members").select("user_id,role,permission_grants,permission_denies,updated_at"),
    supabase.from("world_settings").select("max_energy,energy_regen_seconds,action_cooldown_seconds,xp_per_level,max_player_level,skill_bonuses_enabled,driving_reward_bonus_percent_per_level,driving_reward_bonus_max_percent,negotiation_fee_discount_percent_per_level,negotiation_fee_discount_max_percent,world_info_text,rules_text,chat_enabled,chat_slow_mode_seconds,chat_max_message_length,events_enabled,contracts_enabled,daily_contracts_enabled,weekly_contracts_enabled,collectibles_enabled,collectible_drop_chance,district_influence_enabled,influence_points_per_mission,influence_season_starts_at,influence_season_ends_at,races_enabled,market_enabled,market_fee_percent,market_max_active_listings,market_min_bid_increment").eq("id",1).single(),
    supabase.from("world_events").select("id,title,status,starts_at,ends_at").order("created_at",{ascending:false}).limit(10),
    supabase.from("audit_log").select("id,action,reason,created_at,target_id").order("created_at",{ascending:false}).limit(12),
    supabase.from("contract_catalog").select("id,period,title,description,target_count,reward_cash,reward_xp,reward_respect,enabled,sort_order").order("period").order("sort_order"),
    supabase.from("collectible_catalog").select("id,title,description,rarity,drop_weight,enabled,sort_order").order("sort_order"),
    supabase.from("race_track_catalog").select("id,title,district,description,checkpoint_count,min_checkpoint_seconds,max_run_seconds,reward_cash,reward_xp,reward_respect,enabled,sort_order").order("sort_order"),
    supabase.from("mission_catalog").select("id,title,description,energy_cost,duration_seconds,reward_cash,reward_xp,reward_respect,enabled").order("title"),
    supabase.from("business_catalog").select("id,title,description,cost_cash,income_cash,income_interval_seconds,enabled").order("title"),
    supabase.from("vehicle_catalog").select("id,title,description,cost_cash,top_speed,vehicle_class,enabled").order("title"),
    supabase.from("property_catalog").select("id,title,district,description,cost_cash,rent_cash,rent_interval_seconds,enabled").order("title"),
    supabase.from("item_catalog").select("id,title,description,cost_cash,energy_restore,enabled").order("title"),
    supabase.from("skill_catalog").select("id,title,description,cost_cash,xp_per_training,training_cooldown_seconds,max_level,enabled,sort_order").order("sort_order"),
    supabase.from("achievement_catalog").select("id,title,description,metric,threshold,reward_cash,reward_xp,reward_respect,enabled,sort_order").order("sort_order")
  ]);
  const failed = [playersR,teamR,settingsR,eventsR,auditR,contractsR,collectiblesR,raceTracksR,missionsR,businessesR,vehiclesR,propertiesR,itemsR,skillsR,achievementsR].find(x=>x.error);
  if (failed) { status.textContent = "Panel sa nepodarilo načítať: " + failed.error.message; return; }
  const players = playersR.data || [], team = teamR.data || [];
  const settings = settingsR.data;
  window.underworldWorldSettings = settings;
  status.textContent = "Hráči: " + players.length + " · Členovia tímu: " + team.length + " · Serverové nastavenia aktívne.";

  const card = (title,description) => {
    const el=document.createElement("article");el.className="panel feature-card";
    const slug=title.normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
    el.id="owner-module-"+slug;el.dataset.ownerCardTitle=title;
    const h=document.createElement("h3");h.textContent=title;
    const p=document.createElement("p");p.textContent=description;
    el.append(h,p);grid.append(el);return el;
  };
  const input = (parent,placeholder,type="text",value="",max=2000) => {
    const el=document.createElement("input");el.type=type;el.placeholder=placeholder;el.value=value;
    el.maxLength=max;el.style.cssText="width:100%;margin:7px 0;padding:10px;background:#090909;color:#fff;border:1px solid #59422a;border-radius:4px";
    parent.append(el);return el;
  };
  const select = (parent,options) => {
    const el=document.createElement("select");el.style.cssText="width:100%;margin:7px 0;padding:10px;background:#090909;color:#fff;border:1px solid #59422a;border-radius:4px";
    for(const [value,label] of options){const o=document.createElement("option");o.value=value;o.textContent=label;el.append(o);}
    parent.append(el);return el;
  };
  const button = (parent,label,fn) => {
    const el=document.createElement("button");el.type="button";el.className="action";el.textContent=label;
    el.addEventListener("click",async()=>{el.disabled=true;try{await fn();}catch(e){showToast(e?.message||"Operácia sa nepodarila.");el.disabled=false;}});parent.append(el);return el;
  };
  const playerOptions = players.filter(p=>p.id!==currentUser.id).map(p=>[p.id,p.username]);
  const teamOptions = team.map(m=>[m.user_id,players.find(p=>p.id===m.user_id)?.username || m.user_id]);
  const permissionDefs = [
    ["players:manage","Spravovať hráčov (mute/ban)"],
    ["chat:moderate","Moderovať chat (mute)"]
  ];

  let organizationData={organizations:[]};let organizationLoadError=null;
  try{organizationData=await ownerAction("organization_list",{});}catch(error){organizationLoadError=error;console.error("Owner organization list failed",error);}
  const organizationCard=card("Rodiny a organizácie","Majiteľ môže upraviť názov, opis a limit členov, pozastaviť alebo obnoviť rodinu, odobrať člena a previesť vedenie.");
  const organizations=organizationData.organizations||[];
  if(organizationLoadError){const errorText=document.createElement("p");errorText.textContent="Správa rodín je dočasne nedostupná. Ostatné časti panela majiteľa zostávajú použiteľné.";organizationCard.append(errorText);}
  if(!organizationLoadError&&!organizations.length){const empty=document.createElement("p");empty.textContent="Zatiaľ neexistuje žiadna rodina.";organizationCard.append(empty);}
  for(const org of organizations){
    const box=document.createElement("section");box.style.cssText="margin:12px 0;padding:12px;border:1px solid #55432b;border-radius:6px;background:#0d0b0a";
    const head=document.createElement("strong");head.textContent=org.name+" · "+(org.status==="suspended"?"POZASTAVENÁ":"AKTÍVNA")+" · "+org.member_count+"/"+org.member_limit+" členov";box.append(head);
    const name=input(box,"Názov rodiny", "text",org.name,40);
    const description=input(box,"Opis rodiny","text",org.description||"",280);
    const memberLimit=input(box,"Limit členov (2–100)","number",String(org.member_limit),3);memberLimit.min="2";memberLimit.max="100";
    const reason=input(box,"Dôvod zmeny (povinný)","text","Nastavenie majiteľom",280);
    button(box,"Uložiť nastavenia rodiny",async()=>{
      await ownerAction("organization_update",{organization_id:org.id,name:name.value,description:description.value,member_limit:Number(memberLimit.value),reason:reason.value});
      showToast("Nastavenia rodiny boli uložené.");await renderOwnerPanel();
    });
    button(box,org.status==="suspended"?"Obnoviť rodinu":"Pozastaviť rodinu",async()=>{
      const action=org.status==="suspended"?"organization_restore":"organization_suspend";
      await ownerAction(action,{organization_id:org.id,reason:reason.value});
      showToast(org.status==="suspended"?"Rodina bola obnovená.":"Rodina bola pozastavená.");await renderOwnerPanel();
    });
    const membersTitle=document.createElement("p");membersTitle.textContent="Členovia";membersTitle.style.cssText="margin:12px 0 5px;color:#d9bd88;font-weight:700";box.append(membersTitle);
    for(const member of org.members||[]){
      const row=document.createElement("div");row.style.cssText="display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:7px 0;border-top:1px solid #30251d";
      const label=document.createElement("span");label.style.flex="1";label.textContent=(member.username||member.user_id)+" · "+(member.role==="leader"?"vodca":"člen");row.append(label);
      if(member.role!=="leader"){
        button(row,"Odobrať člena",async()=>{
          await ownerAction("organization_remove_member",{organization_id:org.id,target_user_id:member.user_id,reason:reason.value});
          showToast("Člen bol odobratý.");await renderOwnerPanel();
        });
        button(row,"Odovzdať vedenie",async()=>{
          await ownerAction("organization_transfer_leadership",{organization_id:org.id,target_user_id:member.user_id,reason:reason.value});
          showToast("Vedenie rodiny bolo prevedené.");await renderOwnerPanel();
        });
      }
      box.append(row);
    }
    organizationCard.append(box);
  }

  const roleCard=card("Tím a roly","Priraď zástupcu, administrátora alebo moderátora. Rola majiteľa sa nedá prideliť.");
  if(playerOptions.length){
    const target=select(roleCard,playerOptions);
    const role=select(roleCard,[["deputy_owner","Zástupca majiteľa"],["administrator","Administrátor"],["moderator","Moderátor"]]);
    button(roleCard,"Uložiť tímovú rolu",async()=>{await ownerAction("assign_team_role",{target_id:target.value,role:role.value,reason:"Zmena tímovej roly"});showToast("Tímová rola bola uložená.");await renderOwnerPanel();});
  } else roleCard.append(document.createTextNode("Zatiaľ nie sú ďalší hráči."));

  const permissionCard=card("Individuálne oprávnenia","Povolenia a zákazy nastavuje iba majiteľ. Zákazy majú prednosť pred predvolenou rolou.");
  if(teamOptions.length){
    const member=select(permissionCard,teamOptions);
    const controls=document.createElement("div");permissionCard.append(controls);
    const permissionSelects=new Map();
    const drawPermissions=()=>{
      controls.replaceChildren();
      const selected=team.find(m=>m.user_id===member.value);
      for(const [key,label] of permissionDefs){
        const row=document.createElement("label");row.style.cssText="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 0;color:#ddd;border-bottom:1px solid #30251e;font-size:12px";
        const text=document.createElement("span");text.textContent=label;
        const s=document.createElement("select");s.style.cssText="background:#090909;color:#fff;border:1px solid #59422a;padding:5px";
        for(const [v,t] of [["default","Predvolené"],["grant","Povoliť"],["deny","Zakázať"]]){const o=document.createElement("option");o.value=v;o.textContent=t;s.append(o);}
        s.value=(selected?.permission_denies||[]).includes(key)?"deny":(selected?.permission_grants||[]).includes(key)?"grant":"default";
        permissionSelects.set(key,s);row.append(text,s);controls.append(row);
      }
    };
    member.addEventListener("change",drawPermissions);drawPermissions();
    button(permissionCard,"Uložiť oprávnenia",async()=>{
      const grants=[],denies=[];for(const [key,s] of permissionSelects){if(s.value==="grant")grants.push(key);if(s.value==="deny")denies.push(key);}
      await ownerAction("set_member_permissions",{target_id:member.value,grants,denies,reason:"Úprava oprávnení tímu"});
      showToast("Individuálne oprávnenia boli uložené.");await renderOwnerPanel();
    });
  } else permissionCard.append(document.createTextNode("Najprv pridaj člena tímu."));

  const walletCard=card("Darovať hotovosť alebo kredity","Každý dar sa zapíše do účtovnej knihy a auditu.");
  if(playerOptions.length){
    const target=select(walletCard,playerOptions),currency=select(walletCard,[["cash","Hotovosť"],["credits","Kredity"]]);
    const amount=input(walletCard,"Suma","number","100",12);amount.min="1";amount.max="1000000";
    const reason=input(walletCard,"Dôvod daru","text","Odmena od majiteľa",300);
    button(walletCard,"Pripísať dar",async()=>{await ownerAction("grant_wallet",{target_id:target.value,currency:currency.value,amount:Number(amount.value),reason:reason.value});showToast("Dar bol pripísaný.");await renderOwnerPanel();});
  } else walletCard.append(document.createTextNode("Zatiaľ nie sú hráči."));

  const moderationCard=card("Moderovanie hráčov","Mute blokuje chat, ban blokuje serverové herné akcie. Trvanie je v minútach.");
  if(playerOptions.length){
    const target=select(moderationCard,playerOptions),mode=select(moderationCard,[["mute","Mute"],["ban","Ban"],["clear","Zrušiť obmedzenia"]]);
    const duration=input(moderationCard,"Trvanie v minútach","number","60",8);duration.min="1";duration.max="525600";
    const reason=input(moderationCard,"Dôvod zásahu","text","Porušenie pravidiel",300);
    button(moderationCard,"Potvrdiť moderovanie",async()=>{
      const minutes=Number(duration.value)||0;
      await ownerAction("set_moderation",{target_id:target.value,mode:mode.value,duration_seconds:minutes*60,reason:reason.value});
      showToast("Moderátorský zásah bol uložený.");await renderOwnerPanel();
    });
  }


  const profileCard=card("Úprava profilu hráča","Majiteľ môže opraviť zobrazované meno, životopis, mesto, povolanie, motto a viditeľnosť. Používateľské meno a prihlasovacie údaje sa nemenia.");
  const profileOptions=players.map(p=>[p.id,p.username+" · "+p.display_name]);
  if(profileOptions.length){
    const profileTarget=select(profileCard,profileOptions);
    const displayName=input(profileCard,"Zobrazované meno","text","",40);
    const city=input(profileCard,"Mesto","text","",80);
    const occupation=input(profileCard,"Povolanie","text","",80);
    const motto=input(profileCard,"Motto","text","",120);
    const bio=document.createElement("textarea");bio.maxLength=500;bio.rows=4;bio.placeholder="Životopis (max. 500 znakov)";bio.style.cssText="width:100%;margin:6px 0;padding:10px;background:#100d0b;color:#f5e8d0;border:1px solid #55432b;border-radius:6px";profileCard.append(bio);
    const visibility=select(profileCard,[["public","Verejný profil"],["private","Súkromný profil"]]);
    const fillProfile=()=>{
      const p=players.find(x=>x.id===profileTarget.value);if(!p)return;
      displayName.value=p.display_name||"";city.value=p.city||"";occupation.value=p.occupation||"";
      motto.value=p.motto||"";bio.value=p.bio||"";visibility.value=p.visibility||"public";
    };
    profileTarget.addEventListener("change",fillProfile);fillProfile();
    button(profileCard,"Uložiť opravu profilu",async()=>{
      await ownerAction("update_player_profile",{target_id:profileTarget.value,display_name:displayName.value,bio:bio.value,
        city:city.value,occupation:occupation.value,motto:motto.value,visibility:visibility.value,reason:"Oprava profilu majiteľom"});
      showToast("Profil hráča bol upravený a zapísaný do auditu.");await renderOwnerPanel();
    });
  }else profileCard.append(document.createTextNode("Zatiaľ nie sú dostupné profily."));


  let reportRows=[];
  try{const reportResult=await reportAction("admin_list");reportRows=reportResult?.reports||[];}catch(error){reportRows=[];}
  const reportsCard=card("Nahlásenia hráčov","Súkromná fronta podpory. Hráč vidí iba vlastné nahlásenia; spravovať ich môže iba majiteľ.");
  const reportsManual=document.createElement("a");reportsManual.href="https://github.com/tiborferko010-lang/Mafia-empire/blob/foundation/underworld-owner-panel/underworld/manuals/07-podpora-a-nahlasenia.md";reportsManual.target="_blank";reportsManual.rel="noopener noreferrer";reportsManual.textContent="Manuál podpory ↗";reportsManual.style.cssText="display:block;margin:6px 0;color:#e0b35e;font-size:11px";reportsCard.append(reportsManual);
  if(!reportRows.length){const empty=document.createElement("p");empty.className="feature-meta";empty.textContent="Žiadne otvorené ani historické nahlásenia.";reportsCard.append(empty);}
  for(const report of reportRows){
    const row=document.createElement("div");row.style.cssText="padding:10px 0;border-bottom:1px solid #49372a";
    const title=document.createElement("strong");title.textContent=(report.reporter_name||"Hráč")+" → "+(report.target_name||"bez cieľa")+" · "+report.category;
    const desc=document.createElement("p");desc.textContent=report.description;
    const status=select(row,[["open","Otvorené"],["in_review","V riešení"],["resolved","Vyriešené"],["dismissed","Zamietnuté"]]);status.value=report.status;
    const resolution=document.createElement("textarea");resolution.rows=2;resolution.maxLength=1000;resolution.value=report.resolution||"";resolution.placeholder="Odpoveď / riešenie pre hráča";resolution.style.cssText="width:100%;margin:6px 0;padding:8px;background:#100d0b;color:#f5e8d0;border:1px solid #55432b;border-radius:6px";
    const save=document.createElement("button");save.type="button";save.className="action";save.textContent="Uložiť stav";
    save.addEventListener("click",async()=>{save.disabled=true;try{await reportAction("admin_update",{report_id:report.id,status:status.value,resolution:resolution.value,reason:"Spracovanie nahlásenia"});showToast("Nahlásenie bolo aktualizované.");await renderOwnerPanel();}catch(error){showToast(error?.message||"Nahlásenie sa nepodarilo uložiť.");save.disabled=false;}});
    row.append(title,desc,status,resolution,save);reportsCard.append(row);
  }

  const settingsCard=card("Nastavenia sveta","Klikací cooldown a regenerácia energie sú oddelené. Energia zostáva súčasťou hry.");
  const cooldown=input(settingsCard,"Cooldown v sekundách","number",String(settings.action_cooldown_seconds),2);cooldown.min="0";cooldown.max="60";
  const regen=input(settingsCard,"Regenerácia energie v sekundách","number",String(settings.energy_regen_seconds),8);regen.min="30";regen.max="86400";
  const maxEnergy=input(settingsCard,"Maximálna energia","number",String(settings.max_energy),4);maxEnergy.min="1";maxEnergy.max="500";
  const xpPerLevel=input(settingsCard,"XP potrebné na ďalšiu úroveň","number",String(settings.xp_per_level),7);xpPerLevel.min="100";xpPerLevel.max="100000";
  const maxLevel=input(settingsCard,"Maximálna úroveň hráča","number",String(settings.max_player_level),4);maxLevel.min="1";maxLevel.max="1000";
  button(settingsCard,"Uložiť nastavenia sveta",async()=>{
    const result=await ownerAction("set_world_settings",{action_cooldown_seconds:Number(cooldown.value),energy_regen_seconds:Number(regen.value),max_energy:Number(maxEnergy.value),xp_per_level:Number(xpPerLevel.value),max_player_level:Number(maxLevel.value),reason:"Nastavenie sveta majiteľom"});
    window.underworldWorldSettings=result.settings;showToast("Nastavenia sveta boli uložené.");await renderOwnerPanel();
  });

  const skillBonusCard=card("Schopnosti – bonusy a vyváženie","Majiteľ nastavuje, či sa bonusy používajú, ich rast za úroveň a maximálny účinok.");
  const skillBonusesEnabled=select(skillBonusCard,[["true","Bonusy schopností zapnuté"],["false","Bonusy schopností vypnuté"]]);skillBonusesEnabled.value=String(settings.skill_bonuses_enabled);
  const drivingPerLevel=input(skillBonusCard,"Jazda – bonus odmeny za úroveň (%)","number",String(settings.driving_reward_bonus_percent_per_level),4);drivingPerLevel.min="0";drivingPerLevel.max="5";drivingPerLevel.step="0.05";
  const drivingCap=input(skillBonusCard,"Jazda – maximálny bonus (%)","number",String(settings.driving_reward_bonus_max_percent),4);drivingCap.min="0";drivingCap.max="100";drivingCap.step="0.5";
  const negotiationPerLevel=input(skillBonusCard,"Vyjednávanie – zľava poplatku za úroveň (p. b.)","number",String(settings.negotiation_fee_discount_percent_per_level),4);negotiationPerLevel.min="0";negotiationPerLevel.max="1";negotiationPerLevel.step="0.05";
  const negotiationCap=input(skillBonusCard,"Vyjednávanie – maximálna zľava (p. b.)","number",String(settings.negotiation_fee_discount_max_percent),4);negotiationCap.min="0";negotiationCap.max="20";negotiationCap.step="0.5";
  button(skillBonusCard,"Uložiť bonusy schopností",async()=>{
    const result=await ownerAction("set_world_settings",{
      skill_bonuses_enabled:skillBonusesEnabled.value==="true",
      driving_reward_bonus_percent_per_level:Number(drivingPerLevel.value),
      driving_reward_bonus_max_percent:Number(drivingCap.value),
      negotiation_fee_discount_percent_per_level:Number(negotiationPerLevel.value),
      negotiation_fee_discount_max_percent:Number(negotiationCap.value),
      reason:"Nastavenie bonusov schopností"
    });
    window.underworldWorldSettings=result.settings;showToast("Bonusy schopností boli uložené.");await renderOwnerPanel();
  });

  const worldTextCard=card("Informácie a pravidlá sveta","Texty sa ukladajú na server a zobrazujú sa všetkým prihláseným hráčom.");
  const worldInfoLabel=document.createElement("label");worldInfoLabel.textContent="Informácie o hre";worldInfoLabel.style.cssText="display:block;margin:10px 0 5px;color:#d7b777";
  const worldInfoArea=document.createElement("textarea");worldInfoArea.rows=5;worldInfoArea.maxLength=5000;worldInfoArea.value=settings.world_info_text||"";worldInfoArea.style.cssText="display:block;width:100%;min-height:110px;background:#090909;color:#fff;border:1px solid #49372a;padding:10px;border-radius:4px";
  worldTextCard.append(worldInfoLabel,worldInfoArea);
  const rulesLabel=document.createElement("label");rulesLabel.textContent="Pravidlá komunity";rulesLabel.style.cssText="display:block;margin:12px 0 5px;color:#d7b777";
  const rulesArea=document.createElement("textarea");rulesArea.rows=6;rulesArea.maxLength=5000;rulesArea.value=settings.rules_text||"";rulesArea.style.cssText="display:block;width:100%;min-height:130px;background:#090909;color:#fff;border:1px solid #49372a;padding:10px;border-radius:4px";
  worldTextCard.append(rulesLabel,rulesArea);
  button(worldTextCard,"Publikovať informácie a pravidlá",async()=>{
    const result=await ownerAction("set_world_settings",{world_info_text:worldInfoArea.value,rules_text:rulesArea.value,reason:"Publikovanie informácií a pravidiel"});
    window.underworldWorldSettings=result.settings;showToast("Informácie a pravidlá boli publikované.");await renderOwnerPanel();
  });

  const chatSettingsCard=card("Chat – nastavenia a ochrana","Chat zostáva dostupný a čitateľný. Majiteľ môže vypnúť odosielanie, nastaviť krátky slow mode a maximálnu dĺžku správy.");
  const chatEnabled=select(chatSettingsCard,[["true","Chat zapnutý"],["false","Odosielanie vypnuté"]]);chatEnabled.value=String(settings.chat_enabled);
  const chatSlow=input(chatSettingsCard,"Slow mode v sekundách","number",String(settings.chat_slow_mode_seconds),2);chatSlow.min="0";chatSlow.max="60";
  const chatMax=input(chatSettingsCard,"Maximálna dĺžka správy","number",String(settings.chat_max_message_length),3);chatMax.min="1";chatMax.max="300";
  button(chatSettingsCard,"Uložiť nastavenia chatu",async()=>{
    await ownerAction("set_world_settings",{chat_enabled:chatEnabled.value==="true",chat_slow_mode_seconds:Number(chatSlow.value),
      chat_max_message_length:Number(chatMax.value),reason:"Nastavenie chatu majiteľom"});
    showToast("Nastavenia chatu boli uložené.");await renderOwnerPanel();
  });

  const marketSettingsCard=card("Mestská burza – nastavenia","Majiteľ nastavuje dostupnosť trhu, poplatok z predaja, počet aktívnych ponúk a minimálny aukčný príhoz.");
  const marketEnabled=select(marketSettingsCard,[["true","Burza zapnutá"],["false","Burza vypnutá"]]);marketEnabled.value=String(settings.market_enabled);
  const marketFee=input(marketSettingsCard,"Poplatok burzy (%)","number",String(settings.market_fee_percent),5);marketFee.min="0";marketFee.max="20";marketFee.step="0.5";
  const marketMaxListings=input(marketSettingsCard,"Limit aktívnych ponúk na hráča","number",String(settings.market_max_active_listings),2);marketMaxListings.min="1";marketMaxListings.max="50";
  const marketIncrement=input(marketSettingsCard,"Minimálny aukčný príhoz (€)","number",String(settings.market_min_bid_increment),8);marketIncrement.min="1";marketIncrement.max="100000";
  button(marketSettingsCard,"Uložiť nastavenia burzy",async()=>{
    const {data,error}=await supabase.functions.invoke("owner-action",{body:{action:"set_market_settings",payload:{
      enabled:marketEnabled.value==="true",fee_percent:Number(marketFee.value),max_active_listings:Number(marketMaxListings.value),
      min_bid_increment:Number(marketIncrement.value),reason:"Nastavenie mestskej burzy"
    }}});
    if(error)throw error;if(data?.error)throw new Error(data.error);
    showToast("Nastavenia burzy boli uložené.");await renderOwnerPanel();
  });

  const raceSettingsCard=card("Podzemné preteky – nastavenia","Zapni alebo vypni časovky. Aktívny pretekársky pokus zostane možné dokončiť alebo zrušiť aj po vypnutí modulu.");
  const racesEnabled=select(raceSettingsCard,[["true","Preteky zapnuté"],["false","Preteky vypnuté"]]);racesEnabled.value=String(settings.races_enabled);
  button(raceSettingsCard,"Uložiť nastavenie pretekov",async()=>{
    const {data,error}=await supabase.functions.invoke("owner-action",{body:{action:"set_race_settings",payload:{enabled:racesEnabled.value==="true",reason:"Nastavenie podzemných pretekov"}}});
    if(error)throw error;if(data?.error)throw new Error(data.error);
    showToast("Nastavenie pretekov bolo uložené.");await renderOwnerPanel();
  });
  const raceEditor=card("Editor pretekárskych tratí","Nastav checkpointy, minimálny čas medzi nimi, limit pokusu a odmeny. Trať nemožno upraviť, kým na nej niekto preteká.");
  const raceRows=raceTracksR.data||[];
  const raceSelect=select(raceEditor,[["__new__","＋ Nová trať"],...raceRows.map(t=>[t.id,t.title+" ("+t.district+")"])]);
  const raceId=input(raceEditor,"ID trate (malé písmená, čísla a _)","text","",48);
  const raceTitle=input(raceEditor,"Názov trate","text","",90);
  const raceDistrict=select(raceEditor,[["Centrum","Centrum"],["Prístav","Prístav"],["Malá Itália","Malá Itália"],["Priemyselná zóna","Priemyselná zóna"],["Kasíno","Kasíno"],["Predmestie","Predmestie"]]);
  const raceDescription=input(raceEditor,"Popis","text","",300);
  const raceCheckpoints=input(raceEditor,"Počet checkpointov","number","3",3);raceCheckpoints.min="3";raceCheckpoints.max="20";
  const raceMinSeconds=input(raceEditor,"Minimálny čas na checkpoint (sekundy)","number","4",3);raceMinSeconds.min="2";raceMinSeconds.max="60";
  const raceMaxSeconds=input(raceEditor,"Maximálny čas pokusu (sekundy)","number","120",4);raceMaxSeconds.min="30";raceMaxSeconds.max="3600";
  const raceCash=input(raceEditor,"Odmena – hotovosť","number","250",10);raceCash.min="0";raceCash.max="1000000";
  const raceXp=input(raceEditor,"Odmena – XP","number","70",8);raceXp.min="0";raceXp.max="100000";
  const raceRespect=input(raceEditor,"Odmena – rešpekt","number","10",8);raceRespect.min="0";raceRespect.max="100000";
  const raceEnabled=select(raceEditor,[["true","Aktívna"],["false","Vypnutá"]]);
  const fillRace=()=>{
    const t=raceRows.find(x=>x.id===raceSelect.value);
    raceId.value=t?.id||"";raceTitle.value=t?.title||"";raceDistrict.value=t?.district||"Prístav";
    raceDescription.value=t?.description||"";raceCheckpoints.value=String(t?.checkpoint_count??3);
    raceMinSeconds.value=String(t?.min_checkpoint_seconds??4);raceMaxSeconds.value=String(t?.max_run_seconds??120);
    raceCash.value=String(t?.reward_cash??250);raceXp.value=String(t?.reward_xp??70);
    raceRespect.value=String(t?.reward_respect??10);raceEnabled.value=String(t?.enabled??true);
  };
  raceSelect.addEventListener("change",fillRace);fillRace();
  button(raceEditor,"Uložiť trať",async()=>{
    if(!/^[a-z0-9_]{3,48}$/.test(raceId.value))throw new Error("ID musí mať 3–48 znakov: malé písmená, čísla alebo _.");
    const {data,error}=await supabase.functions.invoke("owner-action",{body:{action:"upsert_race_track",payload:{
      id:raceId.value,title:raceTitle.value,district:raceDistrict.value,description:raceDescription.value,
      checkpoint_count:Number(raceCheckpoints.value),min_checkpoint_seconds:Number(raceMinSeconds.value),
      max_run_seconds:Number(raceMaxSeconds.value),reward_cash:Number(raceCash.value),reward_xp:Number(raceXp.value),
      reward_respect:Number(raceRespect.value),enabled:raceEnabled.value==="true",reason:"Úprava pretekárskej trate"
    }}});
    if(error)throw error;if(data?.error)throw new Error(data.error);
    showToast("Pretekárska trať bola uložená a zapísaná do auditu.");await renderOwnerPanel();
  });

  const influenceSettingsCard=card("Vplyv štvrtí – nastavenie sezóny","Majiteľ zapína súťaž, nastavuje body za mestskú prácu a dĺžku sezóny. Nový začiatok sezóny vytvorí nový rebríček bez mazania histórie.");
  const influenceEnabled=select(influenceSettingsCard,[["true","Súťaž zapnutá"],["false","Súťaž vypnutá"]]);influenceEnabled.value=String(settings.district_influence_enabled);
  const influencePoints=input(influenceSettingsCard,"Body za dokončenú mestskú prácu","number",String(settings.influence_points_per_mission),4);influencePoints.min="1";influencePoints.max="1000";
  const localDateTime=value=>{const d=new Date(value),p=n=>String(n).padStart(2,"0");return d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate())+"T"+p(d.getHours())+":"+p(d.getMinutes());};
  const influenceStart=input(influenceSettingsCard,"Začiatok sezóny","datetime-local",localDateTime(settings.influence_season_starts_at));
  const influenceEnd=input(influenceSettingsCard,"Koniec sezóny","datetime-local",localDateTime(settings.influence_season_ends_at));
  button(influenceSettingsCard,"Uložiť sezónu a bodovanie",async()=>{
    if(!influenceStart.value||!influenceEnd.value||new Date(influenceEnd.value)<=new Date(influenceStart.value))throw new Error("Koniec sezóny musí byť po jej začiatku.");
    const {data,error}=await supabase.functions.invoke("owner-action",{body:{action:"set_district_influence_settings",payload:{
      enabled:influenceEnabled.value==="true",points_per_mission:Number(influencePoints.value),
      season_starts_at:new Date(influenceStart.value).toISOString(),season_ends_at:new Date(influenceEnd.value).toISOString(),
      reason:"Nastavenie sezóny vplyvu štvrtí"
    }}});
    if(error)throw error;if(data?.error)throw new Error(data.error);
    showToast("Sezóna vplyvu štvrtí bola uložená.");await renderOwnerPanel();
  });

  const collectibleSettingsCard=card("Zberateľský trezor – nastavenia","Zapni alebo vypni zbieranie a nastav percentuálnu šancu na nález pri dokončení mestskej práce.");
  const collectibleModule=select(collectibleSettingsCard,[["true","Trezor zapnutý"],["false","Trezor vypnutý"]]);collectibleModule.value=String(settings.collectibles_enabled);
  const collectibleChance=input(collectibleSettingsCard,"Šanca na nález v percentách","number",String(settings.collectible_drop_chance),5);collectibleChance.min="0";collectibleChance.max="100";collectibleChance.step="0.5";
  button(collectibleSettingsCard,"Uložiť nastavenia trezora",async()=>{
    const {data,error}=await supabase.functions.invoke("owner-action",{body:{action:"set_collectible_settings",payload:{collectibles_enabled:collectibleModule.value==="true",collectible_drop_chance:Number(collectibleChance.value),reason:"Nastavenie zberateľského trezora"}}});
    if(error)throw error;if(data?.error)throw new Error(data.error);
    showToast("Nastavenia trezora boli uložené.");await renderOwnerPanel();
  });
  const collectibleEditor=card("Katalóg zberateľských predmetov","Spravuj názvy, popisy, vzácnosť, váhu pri náhodnom výbere a dostupnosť predmetov.");
  const collectibleRows=collectiblesR.data||[];
  const collectibleSelect=select(collectibleEditor,[["__new__","＋ Nový predmet"],...collectibleRows.map(c=>[c.id,c.title+" ("+c.rarity+")"])]);
  const collectibleId=input(collectibleEditor,"ID predmetu (malé písmená, čísla a _)","text","",48);
  const collectibleTitle=input(collectibleEditor,"Názov predmetu","text","",80);
  const collectibleDescription=input(collectibleEditor,"Popis","text","",300);
  const collectibleRarity=select(collectibleEditor,[["common","Bežný"],["rare","Vzácny"],["epic","Epický"],["legendary","Legendárny"]]);
  const collectibleWeight=input(collectibleEditor,"Váha v náhodnom výbere","number","10",8);collectibleWeight.min="0.01";collectibleWeight.max="10000";collectibleWeight.step="0.01";
  const collectibleEnabled=select(collectibleEditor,[["true","Aktívny"],["false","Vypnutý"]]);
  const fillCollectible=()=>{
    const c=collectibleRows.find(x=>x.id===collectibleSelect.value);
    collectibleId.value=c?.id||"";collectibleTitle.value=c?.title||"";collectibleDescription.value=c?.description||"";
    collectibleRarity.value=c?.rarity||"common";collectibleWeight.value=String(c?.drop_weight??10);collectibleEnabled.value=String(c?.enabled??true);
  };
  collectibleSelect.addEventListener("change",fillCollectible);fillCollectible();
  button(collectibleEditor,"Uložiť zberateľský predmet",async()=>{
    if(!/^[a-z0-9_]{3,48}$/.test(collectibleId.value))throw new Error("ID musí mať 3–48 znakov: malé písmená, čísla alebo _.");
    const {data,error}=await supabase.functions.invoke("owner-action",{body:{action:"upsert_collectible",payload:{
      id:collectibleId.value,title:collectibleTitle.value,description:collectibleDescription.value,
      rarity:collectibleRarity.value,drop_weight:Number(collectibleWeight.value),enabled:collectibleEnabled.value==="true",
      reason:"Úprava katalógu zberateľských predmetov"
    }}});
    if(error)throw error;if(data?.error)throw new Error(data.error);
    showToast("Zberateľský predmet bol uložený a zapísaný do auditu.");await renderOwnerPanel();
  });

  const contractSettingsCard=card("Kontrakty – hlavné prepínače","Majiteľ môže vypnúť celý modul alebo samostatne denné a týždenné kontrakty.");
  const allContracts=select(contractSettingsCard,[["true","Modul zapnutý"],["false","Modul vypnutý"]]);allContracts.value=String(settings.contracts_enabled);
  const dailyContracts=select(contractSettingsCard,[["true","Denné kontrakty zapnuté"],["false","Denné kontrakty vypnuté"]]);dailyContracts.value=String(settings.daily_contracts_enabled);
  const weeklyContracts=select(contractSettingsCard,[["true","Týždenné kontrakty zapnuté"],["false","Týždenné kontrakty vypnuté"]]);weeklyContracts.value=String(settings.weekly_contracts_enabled);
  button(contractSettingsCard,"Uložiť prepínače kontraktov",async()=>{
    const {data,error}=await supabase.functions.invoke("owner-action",{body:{action:"set_contract_module_settings",payload:{contracts_enabled:allContracts.value==="true",daily_contracts_enabled:dailyContracts.value==="true",weekly_contracts_enabled:weeklyContracts.value==="true",reason:"Nastavenie kontraktov majiteľom"}}});
    if(error)throw error;if(data?.error)throw new Error(data.error);
    showToast("Nastavenia kontraktov boli uložené.");await renderOwnerPanel();
  });
  const contractEditor=card("Editor kontraktov","Uprav názov, cieľ, odmeny a dostupnosť. Zmeny sa vykonávajú výhradne cez majiteľský serverový endpoint.");
  const contractRows=contractsR.data||[];
  const contractSelect=select(contractEditor,[["__new__","＋ Nový kontrakt"],...contractRows.map(c=>[c.id,c.title+" ("+(c.period==="daily"?"denný":"týždenný")+")"])]);
  const contractId=input(contractEditor,"ID kontraktu (malé písmená, čísla a _)","text","",48);
  const contractPeriod=select(contractEditor,[["daily","Denný"],["weekly","Týždenný"]]);
  const contractTitle=input(contractEditor,"Názov","text","",90);
  const contractDescription=input(contractEditor,"Popis","text","",300);
  const contractTarget=input(contractEditor,"Počet dokončených prác","number","1",3);contractTarget.min="1";contractTarget.max="100";
  const contractCash=input(contractEditor,"Odmena – hotovosť","number","100",10);contractCash.min="0";contractCash.max="1000000";
  const contractXp=input(contractEditor,"Odmena – XP","number","40",8);contractXp.min="0";contractXp.max="100000";
  const contractRespect=input(contractEditor,"Odmena – rešpekt","number","10",8);contractRespect.min="0";contractRespect.max="100000";
  const contractEnabled=select(contractEditor,[["true","Aktívny"],["false","Vypnutý"]]);
  const fillContract=()=>{
    const c=contractRows.find(x=>x.id===contractSelect.value);
    contractId.value=c?.id||"";contractPeriod.value=c?.period||"daily";contractTitle.value=c?.title||"";
    contractDescription.value=c?.description||"";contractTarget.value=String(c?.target_count??1);
    contractCash.value=String(c?.reward_cash??100);contractXp.value=String(c?.reward_xp??40);
    contractRespect.value=String(c?.reward_respect??10);contractEnabled.value=String(c?.enabled??true);
  };
  contractSelect.addEventListener("change",fillContract);fillContract();
  button(contractEditor,"Uložiť kontrakt",async()=>{
    if(!/^[a-z0-9_]{3,48}$/.test(contractId.value))throw new Error("ID musí mať 3–48 znakov: malé písmená, čísla alebo _.");
    const {data,error}=await supabase.functions.invoke("owner-action",{body:{action:"upsert_contract",payload:{
      id:contractId.value,period:contractPeriod.value,title:contractTitle.value,description:contractDescription.value,
      target_count:Number(contractTarget.value),reward_cash:Number(contractCash.value),reward_xp:Number(contractXp.value),
      reward_respect:Number(contractRespect.value),enabled:contractEnabled.value==="true",reason:"Úprava kontraktu majiteľom"
    }}});
    if(error)throw error;if(data?.error)throw new Error(data.error);
    showToast("Kontrakt bol uložený a zapísaný do auditu.");await renderOwnerPanel();
  });

  const announcementCard=card("Oznámenie pre hráčov","Publikované oznámenie sa zobrazí všetkým prihláseným hráčom.");
  const annTitle=input(announcementCard,"Nadpis oznámenia","text","",100);
  const annBody=input(announcementCard,"Text oznámenia","text","",2000);
  const pinned=select(announcementCard,[["false","Bežné oznámenie"],["true","Pripnúť oznámenie"]]);
  const expiry=input(announcementCard,"Platnosť v hodinách (prázdne = bez expirácie)","number","",3);
  button(announcementCard,"Publikovať oznámenie",async()=>{
    await ownerAction("publish_announcement",{title:annTitle.value,body:annBody.value,pinned:pinned.value==="true",expires_in_hours:expiry.value||null,reason:"Oznámenie majiteľa"});
    showToast("Oznámenie bolo publikované.");await renderOwnerPanel();
  });


  const eventSettingsCard=card("Živé udalosti – hlavný prepínač","Pri pozastavení sa nové registrácie zastavia, no už registrovaní hráči si môžu vyzdvihnúť platné odmeny.");
  const eventsEnabled=select(eventSettingsCard,[["true","Udalosti zapnuté"],["false","Udalosti pozastavené"]]);eventsEnabled.value=String(settings.events_enabled);
  button(eventSettingsCard,"Uložiť stav udalostí",async()=>{
    await ownerAction("set_world_settings",{events_enabled:eventsEnabled.value==="true",reason:"Nastavenie živých udalostí"});
    showToast("Stav živých udalostí bol uložený.");await renderOwnerPanel();
  });

  const eventCard=card("Vytvoriť udalosť","Udalosti sa ukladajú na server a majiteľ ich môže publikovať.");
  const eventTitle=input(eventCard,"Názov udalosti","text","",100);
  const eventDesc=input(eventCard,"Popis udalosti","text","",2000);
  const eventCash=input(eventCard,"Odmena – hotovosť","number","200",10);eventCash.min="0";eventCash.max="1000000";
  const eventXp=input(eventCard,"Odmena – XP","number","50",8);eventXp.min="0";eventXp.max="100000";
  const eventRespect=input(eventCard,"Odmena – rešpekt","number","10",8);eventRespect.min="0";eventRespect.max="100000";
  const start=input(eventCard,"Začiatok","datetime-local",new Date(Date.now()+15*60000).toISOString().slice(0,16));
  const end=input(eventCard,"Koniec","datetime-local",new Date(Date.now()+75*60000).toISOString().slice(0,16));
  button(eventCard,"Vytvoriť koncept udalosti",async()=>{
    await ownerAction("create_event",{title:eventTitle.value,description:eventDesc.value,starts_at:new Date(start.value).toISOString(),ends_at:new Date(end.value).toISOString(),reward:{cash:Number(eventCash.value),xp:Number(eventXp.value),respect:Number(eventRespect.value)},reason:"Nová udalosť"});
    showToast("Koncept udalosti bol vytvorený.");await renderOwnerPanel();
  });

  const eventsCard=card("Udalosti","Koncepty a publikované udalosti.");
  for(const item of eventsR.data||[]){
    const row=document.createElement("div");row.className="feature-meta";row.style.cssText="padding:7px 0;border-bottom:1px solid #30251e";
    const label=document.createElement("span");label.textContent=item.title+" · "+item.status;
    const s=select(row,[["draft","Koncept"],["published","Publikovať"],["ended","Ukončiť"]]);s.value=item.status;
    const save=document.createElement("button");save.type="button";save.className="action";save.textContent="Uložiť";
    save.addEventListener("click",async()=>{save.disabled=true;try{await ownerAction("update_event_status",{event_id:item.id,status:s.value,reason:"Zmena stavu udalosti"});showToast("Stav udalosti bol zmenený.");await renderOwnerPanel();}catch(e){showToast(e?.message||"Chyba");save.disabled=false;}});
    row.append(label,s,save);eventsCard.append(row);
  }
  if(!(eventsR.data||[]).length)eventsCard.append(document.createTextNode("Zatiaľ bez udalostí."));

  const addCatalogEditor=(title,description,rows,action,fields)=>{
    const panel=card(title,description);
    const chooser=select(panel,[["__new__","＋ Nový záznam"],...rows.map(row=>[row.id,row.title+" · "+row.id])]);
    const id=input(panel,"ID (malé písmená, čísla, podčiarkovník)","text","",48);
    const name=input(panel,"Názov","text","",90);
    const details=input(panel,"Popis","text","",300);
    const enabled=select(panel,[["true","Dostupné hráčom"],["false","Skryté / vypnuté"]]);
    const controls={};
    for(const field of fields){
      let control;
      if(field.options) control=select(panel,field.options.map(value=>[value,value]));
      else {control=input(panel,field.label,"number",String(field.defaultValue??0),12);control.min=String(field.min??0);control.max=String(field.max??10000000);if(field.step)control.step=String(field.step);}
      controls[field.key]=control;
    }
    const fill=()=>{
      const row=rows.find(item=>item.id===chooser.value);
      id.value=row?.id||"";id.readOnly=!!row;name.value=row?.title||"";details.value=row?.description||"";enabled.value=String(row?.enabled??true);
      for(const field of fields) controls[field.key].value=String(row?.[field.key]??field.defaultValue??(field.options?field.options[0]:""));
    };
    chooser.addEventListener("change",fill);fill();
    button(panel,"Uložiť katalóg",async()=>{
      const payload={id:id.value.trim(),title:name.value.trim(),description:details.value.trim(),enabled:enabled.value==="true",reason:"Úprava herného katalógu majiteľom"};
      for(const field of fields) payload[field.key]=field.options?controls[field.key].value:Number(controls[field.key].value);
      await ownerAction(action,payload);
      showToast("Katalóg bol uložený a zapísaný do auditu.");await renderOwnerPanel();
    });
    const hint=document.createElement("small");hint.className="feature-meta";hint.textContent="Záznam sa nevypína vymazaním; vypnutie zachová vlastníctvo a historické väzby.";panel.append(hint);
  };
  addCatalogEditor("Editor mestských prác","Majiteľ nastavuje energiu, čas a odmeny. Zmeny platia pre nové úlohy.",missionsR.data||[],"upsert_mission",[
    {key:"energy_cost",label:"Cena energie",defaultValue:8,min:0,max:100},
    {key:"duration_seconds",label:"Čas úlohy (sekundy)",defaultValue:15,min:0,max:86400},
    {key:"reward_cash",label:"Odmena – hotovosť",defaultValue:100,min:0,max:1000000},
    {key:"reward_xp",label:"Odmena – XP",defaultValue:25,min:0,max:100000},
    {key:"reward_respect",label:"Odmena – rešpekt",defaultValue:2,min:0,max:100000}
  ]);
  addCatalogEditor("Editor podnikov","Majiteľ nastavuje cenu, výnos a interval pasívneho príjmu.",businessesR.data||[],"upsert_business",[
    {key:"cost_cash",label:"Nákupná cena",defaultValue:800,min:0,max:10000000},
    {key:"income_cash",label:"Výnos za interval",defaultValue:80,min:0,max:1000000},
    {key:"income_interval_seconds",label:"Interval výnosu (sekundy)",defaultValue:1800,min:60,max:604800}
  ]);
  addCatalogEditor("Editor vozidiel","Majiteľ spravuje dostupnosť, cenu, triedu a maximálnu rýchlosť katalógu garáže.",vehiclesR.data||[],"upsert_vehicle",[
    {key:"cost_cash",label:"Cena vozidla",defaultValue:1200,min:0,max:10000000},
    {key:"top_speed",label:"Maximálna rýchlosť",defaultValue:100,min:1,max:500},
    {key:"vehicle_class",label:"Trieda vozidla",options:["Klasické","Mestské","Športové","Luxusné","Terénne"]}
  ]);
  addCatalogEditor("Editor nehnuteľností","Majiteľ nastavuje štvrť, cenu, výšku nájmu a interval vyplácania.",propertiesR.data||[],"upsert_property",[
    {key:"district",label:"Štvrť",options:["Centrum","Prístav","Malá Itália","Priemyselná zóna","Kasíno","Predmestie"]},
    {key:"cost_cash",label:"Kúpna cena",defaultValue:5000,min:0,max:10000000},
    {key:"rent_cash",label:"Nájom za interval",defaultValue:100,min:0,max:1000000},
    {key:"rent_interval_seconds",label:"Interval nájmu (sekundy)",defaultValue:3600,min:60,max:604800}
  ]);
  addCatalogEditor("Editor úspechov","Majiteľ nastavuje podmienky a jednorazové odmeny za míľniky.",achievementsR.data||[],"upsert_achievement",[
    {key:"metric",label:"Podmienka",options:[["missions_completed","Dokončené mestské práce"],["businesses_owned","Vlastnené podniky"],["collectibles_found","Nájdené zberateľské predmety"],["races_completed","Dokončené preteky"],["events_claimed","Vyzdvihnuté udalosti"],["skills_total_level","Súčet úrovní schopností"],["player_level","Úroveň hráča"]]},
    {key:"threshold",label:"Cieľ",defaultValue:1,min:1,max:1000000},
    {key:"reward_cash",label:"Odmena hotovosť",defaultValue:0,min:0,max:10000000},
    {key:"reward_xp",label:"Odmena XP",defaultValue:0,min:0,max:1000000},
    {key:"reward_respect",label:"Odmena rešpekt",defaultValue:0,min:0,max:1000000},
    {key:"sort_order",label:"Poradie",defaultValue:100,min:0,max:10000}
  ]);
  addCatalogEditor("Editor schopností","Majiteľ nastavuje cenu tréningu, získané XP, prestávku a maximálnu úroveň.",skillsR.data||[],"upsert_skill",[
    {key:"cost_cash",label:"Cena tréningu",defaultValue:100,min:0,max:1000000},
    {key:"xp_per_training",label:"XP za tréning",defaultValue:25,min:1,max:100000},
    {key:"training_cooldown_seconds",label:"Prestávka (sekundy)",defaultValue:1800,min:0,max:86400},
    {key:"max_level",label:"Maximálna úroveň schopnosti",defaultValue:20,min:1,max:100},
    {key:"sort_order",label:"Poradie v zozname",defaultValue:100,min:0,max:10000}
  ]);
  addCatalogEditor("Editor predmetov inventára","Majiteľ nastavuje cenu a obnovu energie pri použití predmetu.",itemsR.data||[],"upsert_item",[
    {key:"cost_cash",label:"Cena predmetu",defaultValue:100,min:0,max:1000000},
    {key:"energy_restore",label:"Obnovená energia",defaultValue:10,min:0,max:500}
  ]);

  const moduleCard=card("Moduly a kompletné manuály","Centrálny katalóg herných systémov, stavov a majiteľských možností. Pri každom module je uvedený skutočný stav implementácie.");
  moduleCard.id="underworldModuleCatalog";
  const manualLink=document.createElement("a");
  manualLink.href="https://github.com/tiborferko010-lang/Mafia-empire/blob/foundation/underworld-owner-panel/underworld/MANUAL_SK.md";
  manualLink.target="_blank";manualLink.rel="noopener noreferrer";manualLink.textContent="Otvoriť kompletný manuál v slovenčine ↗";
  manualLink.style.cssText="display:inline-block;margin:4px 0 12px;color:#e0b35e;font-weight:700";
  moduleCard.append(manualLink);
  const individualManuals=[
    ["Kontrakty","01-kontrakty.md"],["Živé udalosti","02-zive-udalosti.md"],
    ["Zberateľský trezor","03-zberatelsky-trezor.md"],["Vplyv štvrtí","04-vplyv-stvrtí.md"],
    ["Podzemné preteky","05-podzemne-preteky.md"],["Mestská burza a aukcie","06-mestska-burza.md"],
    ["Podpora a nahlásenia","07-podpora-a-nahlasenia.md"],["Schopnosti a tréning","08-schopnosti-a-trening.md"],["Úspechy a odmeny","09-uspechy-a-odmeny.md"],["Účet, postava a profil","10-ucet-postava-a-profil.md"],
    ["Mesto a štvrte","11-mesto-a-stvrte.md"],["Misie a postup","12-misie-a-postup.md"],
    ["Podniky a ekonomika","13-podniky-a-ekonomika.md"],["Garáž a vozidlá","14-garaz-a-vozidla.md"],
    ["Inventár a nehnuteľnosti","15-inventar-a-nehnutelnosti.md"],["Rodiny a organizácie","16-rodiny-a-organizacie.md"],
    ["Chat a komunita","17-chat-a-komunita.md"],["Panel majiteľa a tím","18-panel-majitela-a-tim.md"],
    ["Rebríčky a sezóny","19-rebricky-a-sezony.md"],["Energia a časovače","20-energia-a-casovace.md"]
  ];
  const manualsNav=document.createElement("div");manualsNav.style.cssText="display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px";
  for(const [label,file] of individualManuals){
    const link=document.createElement("a");link.href="https://github.com/tiborferko010-lang/Mafia-empire/blob/foundation/underworld-owner-panel/underworld/manuals/"+encodeURIComponent(file);
    link.target="_blank";link.rel="noopener noreferrer";link.textContent=label;link.style.cssText="color:#e0b35e;font-size:11px;text-decoration:underline";
    manualsNav.append(link);
  }
  moduleCard.append(manualsNav);
  const moduleGroups=[
    {title:"Aktívne serverové základy",items:[
      ["Účet, profil a postup","Registrácia, profil, úroveň, XP, rešpekt, energia a peňaženka.","Serverové dáta","https://github.com/tiborferko010-lang/Mafia-empire/blob/foundation/underworld-owner-panel/underworld/manuals/10-ucet-postava-a-profil.md"],
      ["Mesto a štvrte","Hlavná mapa, šesť mestských oblastí a serverový presun.","Mapa je vizuálny prototyp; presun je serverový","https://github.com/tiborferko010-lang/Mafia-empire/blob/foundation/underworld-owner-panel/underworld/manuals/11-mesto-a-stvrte.md"],
      ["Schopnosti a tréning","Serverový tréning, XP, úrovne a cooldowny; majiteľ spravuje cenu a limity.","Aktívny serverový systém · majiteľský editor","https://github.com/tiborferko010-lang/Mafia-empire/blob/foundation/underworld-owner-panel/underworld/manuals/08-schopnosti-a-trening.md"],
      ["Úspechy a odmeny","Serverový postup podľa misií, podnikov, predmetov, pretekov, udalostí a schopností.","Aktívny serverový systém · majiteľ spravuje ciele a odmeny","https://github.com/tiborferko010-lang/Mafia-empire/blob/foundation/underworld-owner-panel/underworld/manuals/09-uspechy-a-odmeny.md"],
      ["Misie a mestské práce","Katalóg úloh, prijatie a serverové vyhodnotenie odmien.","Serverové jadro; UI treba E2E overiť","https://github.com/tiborferko010-lang/Mafia-empire/blob/foundation/underworld-owner-panel/underworld/manuals/12-misie-a-postup.md"],
      ["Podniky a ekonomika","Ekonomické systémy, vlastníctvo a účtovná kniha.","Serverové akcie","https://github.com/tiborferko010-lang/Mafia-empire/blob/foundation/underworld-owner-panel/underworld/manuals/13-podniky-a-ekonomika.md"],
      ["Inventár a nehnuteľnosti","Predmety, použitie inventára a vlastníctvo nehnuteľností.","Serverové akcie","https://github.com/tiborferko010-lang/Mafia-empire/blob/foundation/underworld-owner-panel/underworld/manuals/15-inventar-a-nehnutelnosti.md"],
      ["Rodiny a organizácie","Členstvo, pozvánky, roly a rodinné priestory.","Serverové jadro","https://github.com/tiborferko010-lang/Mafia-empire/blob/foundation/underworld-owner-panel/underworld/manuals/16-rodiny-a-organizacie.md"],
      ["Garáž a vozidlá","Vlastníctvo a výber vozidiel.","Serverové akcie; jazdný engine nie je hotový","https://github.com/tiborferko010-lang/Mafia-empire/blob/foundation/underworld-owner-panel/underworld/manuals/14-garaz-a-vozidla.md"],
      ["Chat a spoločenské funkcie","Miestnosti, identita odosielateľa a vzťahy hráčov.","Serverový chat","https://github.com/tiborferko010-lang/Mafia-empire/blob/foundation/underworld-owner-panel/underworld/manuals/17-chat-a-komunita.md"],
      ["Svetové udalosti a oznámenia","Koncepty, publikovanie, ukončenie a oznamy.","Majiteľ spravuje v tomto paneli","https://github.com/tiborferko010-lang/Mafia-empire/blob/foundation/underworld-owner-panel/underworld/manuals/02-zive-udalosti.md"],
      ["Rebríčky a sezóny","Serverové poradie, sezónne súťaže a výsledky.","Serverové dáta","https://github.com/tiborferko010-lang/Mafia-empire/blob/foundation/underworld-owner-panel/underworld/manuals/19-rebricky-a-sezony.md"],
      ["Energia a časovače","Regenerácia energie, cooldowny a serverové časové limity.","Serverové nastavenia","https://github.com/tiborferko010-lang/Mafia-empire/blob/foundation/underworld-owner-panel/underworld/manuals/20-energia-a-casovace.md"],
      ["Panel majiteľa a tím","Roly, individuálne oprávnenia, bezpečnostné hranice a audit.","Owner only","https://github.com/tiborferko010-lang/Mafia-empire/blob/foundation/underworld-owner-panel/underworld/manuals/18-panel-majitela-a-tim.md"],
      ["Podpora a nahlásenia","Súkromné nahlásenia hráčov, stav prípadu a odpoveď majiteľa.","Serverová fronta · owner only","https://github.com/tiborferko010-lang/Mafia-empire/blob/foundation/underworld-owner-panel/underworld/manuals/07-podpora-a-nahlasenia.md"]
    ]},
    {title:"Nové moduly – aktívne v testovacej verzii",items:[
      ["Denné a týždenné kontrakty","Serverové denné a týždenné ciele, progres z dokončených prác a jednorazové odmeny.","Aktívny serverový modul · majiteľské nastavenia a audit","https://github.com/tiborferko010-lang/Mafia-empire/blob/foundation/underworld-owner-panel/underworld/manuals/01-kontrakty.md"],
      ["Podzemné preteky","Serverové checkpointové časovky s minimálnym časom, limitom pokusu a rebríčkom najlepších časov.","Aktívny serverový modul · majiteľ nastavuje trate a odmeny","https://github.com/tiborferko010-lang/Mafia-empire/blob/foundation/underworld-owner-panel/underworld/manuals/05-podzemne-preteky.md"],
      ["Zberateľský trezor","Serverový album, náhodné nálezy pri mestských prácach a evidencia duplikátov.","Aktívny serverový modul · majiteľ nastavuje šancu a katalóg","https://github.com/tiborferko010-lang/Mafia-empire/blob/foundation/underworld-owner-panel/underworld/manuals/03-zberatelsky-trezor.md"],
      ["Mestská burza a aukcie","Pevné ponuky a aukcie zberateľských predmetov s rezerváciou hotovosti, vysporiadaním a poplatkom.","Aktívny serverový modul · majiteľ nastavuje poplatky a limity","https://github.com/tiborferko010-lang/Mafia-empire/blob/foundation/underworld-owner-panel/underworld/manuals/06-mestska-burza.md"],
      ["Vplyv nad štvrťami","Sezónny rebríček rodín; body pribúdajú serverovo po dokončení práce v aktuálnej štvrti člena.","Aktívny serverový modul · majiteľ nastavuje sezónu a body","https://github.com/tiborferko010-lang/Mafia-empire/blob/foundation/underworld-owner-panel/underworld/manuals/04-vplyv-stvrtí.md"],
      ["Klubové večery a živé udalosti","Serverový kalendár, registrácia počas udalosti a jednorazové odmeny po skončení.","Aktívny serverový modul · majiteľ nastavuje termín a odmeny","https://github.com/tiborferko010-lang/Mafia-empire/blob/foundation/underworld-owner-panel/underworld/manuals/02-zive-udalosti.md"]
    ]}
  ];
  for(const group of moduleGroups){
    const sub=document.createElement("h3");sub.textContent=group.title;sub.style.cssText="color:#d8aa58;margin:14px 0 6px";moduleCard.append(sub);
    for(const [name,description,state,manualUrl] of group.items){
      const row=document.createElement("div");row.style.cssText="padding:9px 0;border-bottom:1px solid #30251e";
      const title=document.createElement("strong");title.textContent=name;title.style.cssText="display:block;color:#eee;font-size:13px";
      const desc=document.createElement("p");desc.textContent=description;desc.style.cssText="margin:3px 0;color:#aaa;font-size:11px";
      const meta=document.createElement("small");meta.textContent=state;meta.style.cssText="color:#d0a45b;font-size:10px";
      row.append(title,desc,meta);if(manualUrl){const guide=document.createElement("a");guide.href=manualUrl;guide.target="_blank";guide.rel="noopener noreferrer";guide.textContent="Otvoriť manuál modulu ↗";guide.style.cssText="display:block;margin-top:5px;color:#e0b35e;font-size:11px";row.append(guide);}moduleCard.append(row);
    }
  }
  const ownerNote=document.createElement("p");ownerNote.className="feature-meta";
  ownerNote.textContent="Majiteľské ovládanie: tím a individuálne oprávnenia, moderovanie, ekonomika, cooldown/energia, kontrakty, živé udalosti, zberateľský trezor, vplyv štvrtí, preteky, burza, oznámenia a audit. Každý nový modul má vlastné serverové pravidlá, nastavenia majiteľa a samostatný manuál.";
  moduleCard.append(ownerNote);

  const auditCard=card("Posledné záznamy auditu","Citlivé operácie sa ukladajú s aktérom, cieľom a časom.");
  for(const item of auditR.data||[]){
    const row=document.createElement("div");row.className="feature-meta";row.textContent=new Date(item.created_at).toLocaleString("sk-SK")+" · "+item.action+(item.reason?" · "+item.reason:"");
    auditCard.append(row);
  }
  if(!(auditR.data||[]).length)auditCard.append(document.createTextNode("Zatiaľ bez záznamov."));
}

document.addEventListener("click", async event => {
  const pageButton = event.target.closest("[data-page]");
  if (!pageButton) return;
  if (pageButton.dataset.page === "Inventár") {
    event.preventDefault();event.stopImmediatePropagation();
    document.querySelectorAll("[data-page]").forEach(item=>item.classList.toggle("active",item===pageButton));
    const title=$("#pageTitle"),description=$("#pageDesc");
    if(title)title.textContent="Inventár";
    if(description)description.textContent="Tvoje predmety a spotrebné vybavenie.";
    renderInventoryPage();return;
  }
  if (pageButton.dataset.page === "Nehnuteľnosti") {
    event.preventDefault();event.stopImmediatePropagation();
    document.querySelectorAll("[data-page]").forEach(item=>item.classList.toggle("active",item===pageButton));
    const title=$("#pageTitle"),description=$("#pageDesc");
    if(title)title.textContent="Nehnuteľnosti";
    if(description)description.textContent="Vlastné bývanie a pasívny príjem.";
    renderPropertiesPage();return;
  }
  if (pageButton.dataset.page === "Tímový panel") {
    event.preventDefault();event.stopImmediatePropagation();
    document.querySelectorAll("[data-page]").forEach(item=>item.classList.toggle("active",item===pageButton));
    const title=$("#pageTitle"),description=$("#pageDesc");
    if(title)title.textContent="Tímový panel";
    if(description)description.textContent="Nástroje tímu podľa pridelených oprávnení.";
    renderTeamPanel();return;
  }
  if (pageButton.dataset.page === "Garáž") {
    event.preventDefault();event.stopImmediatePropagation();
    document.querySelectorAll("[data-page]").forEach(item=>item.classList.toggle("active",item===pageButton));
    const title=$("#pageTitle"),description=$("#pageDesc");
    if(title)title.textContent="Garáž";
    if(description)description.textContent="Tvoje vozidlá a mestský vozový park.";
    renderGaragePage();return;
  }
  if (pageButton.dataset.page === "Rebríček") {
    event.preventDefault();event.stopImmediatePropagation();
    document.querySelectorAll("[data-page]").forEach(item=>item.classList.toggle("active",item===pageButton));
    const title=$("#pageTitle"),description=$("#pageDesc");
    if(title)title.textContent="Rebríček";
    if(description)description.textContent="Najúspešnejší hráči Lost Heaven.";
    renderLeaderboardPage();return;
  }
  if (pageButton.dataset.page === "Úspechy") {
    event.preventDefault();event.stopImmediatePropagation();
    document.querySelectorAll("[data-page]").forEach(item=>item.classList.toggle("active",item===pageButton));
    const title=$("#pageTitle"),description=$("#pageDesc");if(title)title.textContent="Úspechy";if(description)description.textContent="Herné míľniky a jednorazové odmeny.";
    renderAchievementsPage();return;
  }
  if (pageButton.dataset.page === "Schopnosti") {
    event.preventDefault();event.stopImmediatePropagation();
    document.querySelectorAll("[data-page]").forEach(item=>item.classList.toggle("active",item===pageButton));
    const title=$("#pageTitle"),description=$("#pageDesc");if(title)title.textContent="Schopnosti";if(description)description.textContent="Serverový tréning schopností a postup úrovní.";
    renderSkillsPage();return;
  }
  if (pageButton.dataset.page === "Podpora") {
    event.preventDefault();event.stopImmediatePropagation();
    document.querySelectorAll("[data-page]").forEach(item=>item.classList.toggle("active",item===pageButton));
    const title=$("#pageTitle"),description=$("#pageDesc");
    if(title)title.textContent="Podpora";
    if(description)description.textContent="Nahlás problém a sleduj jeho stav.";
    renderSupportPage();return;
  }
  if (pageButton.dataset.page === "Burza") {
    event.preventDefault();event.stopImmediatePropagation();
    document.querySelectorAll("[data-page]").forEach(item=>item.classList.toggle("active",item===pageButton));
    const title=$("#pageTitle"),description=$("#pageDesc");
    if(title)title.textContent="Mestská burza";
    if(description)description.textContent="Predaj predmetov za pevnú cenu alebo cez aukciu.";
    renderMarketPage();return;
  }
  if (pageButton.dataset.page === "Preteky") {
    event.preventDefault();event.stopImmediatePropagation();
    document.querySelectorAll("[data-page]").forEach(item=>item.classList.toggle("active",item===pageButton));
    const title=$("#pageTitle"),description=$("#pageDesc");
    if(title)title.textContent="Podzemné preteky";
    if(description)description.textContent="Serverová časovka s checkpointmi a rebríčkom najlepších časov.";
    renderRacesPage();return;
  }
  if (pageButton.dataset.page === "Vplyv") {
    event.preventDefault();event.stopImmediatePropagation();
    document.querySelectorAll("[data-page]").forEach(item=>item.classList.toggle("active",item===pageButton));
    const title=$("#pageTitle"),description=$("#pageDesc");
    if(title)title.textContent="Vplyv nad štvrťami";
    if(description)description.textContent="Sezónna súťaž rodín o mestské štvrte.";
    renderDistrictInfluencePage();return;
  }
  if (pageButton.dataset.page === "Trezor") {
    event.preventDefault();event.stopImmediatePropagation();
    document.querySelectorAll("[data-page]").forEach(item=>item.classList.toggle("active",item===pageButton));
    const title=$("#pageTitle"),description=$("#pageDesc");
    if(title)title.textContent="Zberateľský trezor";
    if(description)description.textContent="Zbieraj vzácne predmety nájdené pri mestských prácach.";
    renderCollectiblesPage();return;
  }
  if (pageButton.dataset.page === "Udalosti") {
    event.preventDefault();event.stopImmediatePropagation();
    document.querySelectorAll("[data-page]").forEach(item=>item.classList.toggle("active",item===pageButton));
    const title=$("#pageTitle"),description=$("#pageDesc");
    if(title)title.textContent="Udalosti";
    if(description)description.textContent="Mestský kalendár, registrácia a serverové odmeny.";
    renderEventsPage();return;
  }
  if (pageButton.dataset.page === "Kontrakty") {
    event.preventDefault();event.stopImmediatePropagation();
    document.querySelectorAll("[data-page]").forEach(item=>item.classList.toggle("active",item===pageButton));
    const title=$("#pageTitle"),description=$("#pageDesc");
    if(title)title.textContent="Kontrakty";
    if(description)description.textContent="Denné a týždenné ciele s odmenami overenými serverom.";
    renderContractsPage();return;
  }
  if (pageButton.dataset.page === "Práce") {
    event.preventDefault();event.stopImmediatePropagation();
    document.querySelectorAll("[data-page]").forEach(item=>item.classList.toggle("active",item===pageButton));
    const title=$("#pageTitle"),description=$("#pageDesc");
    if(title)title.textContent="Práce";
    if(description)description.textContent="Mestské úlohy a serverové odmeny.";
    renderWorkPage();return;
  }
  if (pageButton.dataset.page === "Profil") {
    event.preventDefault();event.stopImmediatePropagation();
    document.querySelectorAll("[data-page]").forEach(item=>item.classList.toggle("active",item===pageButton));
    const title=$("#pageTitle"),description=$("#pageDesc");
    if(title)title.textContent="Profil";
    if(description)description.textContent="Tvoja postava a verejné údaje.";
    renderProfilePage();return;
  }
  if (pageButton.dataset.page === "Moduly a manuály") {
    event.preventDefault();event.stopImmediatePropagation();
    if(currentUser?.app_metadata?.role!=="owner"){showToast("Tento modul je dostupný iba majiteľovi.");return;}
    document.querySelectorAll("[data-page]").forEach(item=>item.classList.toggle("active",item===pageButton));
    const title=$("#pageTitle"),description=$("#pageDesc");
    if(title)title.textContent="Moduly a manuály";
    if(description)description.textContent="Katalóg herných systémov, nových rozšírení a majiteľských nástrojov.";
    await renderOwnerPanel();
    document.getElementById("underworldModuleCatalog")?.scrollIntoView({behavior:"smooth",block:"start"});
    return;
  }
  if (pageButton.dataset.page === "Panel majiteľa") {
    event.preventDefault();event.stopImmediatePropagation();
    document.querySelectorAll("[data-page]").forEach(item=>item.classList.toggle("active",item===pageButton));
    const title=$("#pageTitle"),description=$("#pageDesc");
    if(title)title.textContent="Panel majiteľa";
    if(description)description.textContent="Správa tímu, hráčov, ekonomiky a sveta.";
    renderOwnerPanel();return;
  }
  if (pageButton.dataset.page === "Rodina") {
    event.preventDefault();
    event.stopImmediatePropagation();
    document.querySelectorAll("[data-page]").forEach(item => item.classList.toggle("active",item === pageButton));
    const title = $("#pageTitle"), description = $("#pageDesc");
    if (title) title.textContent = "Rodina";
    if (description) description.textContent = "Vytvor alebo spravuj svoju hernú rodinu.";
    renderFamilyPage();
    return;
  }
  if (pageButton.dataset.page !== "Podniky") {
    document.getElementById("underworldBusinesses")?.remove();
    document.getElementById("underworldFamily")?.remove();
    document.getElementById("underworldOwner")?.remove();
    document.getElementById("underworldProfile")?.remove();
    document.getElementById("underworldWork")?.remove();
    document.getElementById("underworldLeaderboard")?.remove();
    document.getElementById("underworldGarage")?.remove();
    document.getElementById("underworldTeam")?.remove();
    document.getElementById("underworldProperties")?.remove();
    document.getElementById("underworldInventory")?.remove();
    return;
  }
  const button = pageButton;
  event.preventDefault();
  event.stopImmediatePropagation();
  document.querySelectorAll("[data-page]").forEach(item => item.classList.toggle("active", item === button));
  const title = $("#pageTitle"), description = $("#pageDesc");
  if (title) title.textContent = "Tvoje podniky";
  if (description) description.textContent = "Buduj legálne podniky a nechaj ich zarábať.";
  renderBusinesses();
}, true);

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

const chatReadabilityStyle = document.createElement("style");
chatReadabilityStyle.id = "underworld-chat-readability";
chatReadabilityStyle.textContent = `
#chatPage #chatForm #chatInput{display:block!important;visibility:visible!important;opacity:1!important;color:#fff!important;-webkit-text-fill-color:#fff!important;background:#090909!important;caret-color:#e0b35e!important;font:500 15px/1.5 system-ui,sans-serif!important;text-shadow:0 0 0 #fff!important;min-height:46px}
#chatPage #chatForm #chatInput::placeholder{color:#93877c!important;-webkit-text-fill-color:#93877c!important;opacity:1!important}
#chatPage .chat-msg p{color:#fff!important;-webkit-text-fill-color:#fff!important;opacity:1!important}
`;
document.head.append(chatReadabilityStyle);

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
      <button id="uwForgotPassword" class="secondary" type="button" hidden>Zabudnuté heslo?</button>
    </div>
    <div id="uwAuthError" class="uw-auth-error" role="status" aria-live="polite"></div>
  </form>
</section>`;
document.body.append(gate);

let mode = "signup";
let currentUser = null;
let currentProfile = null;
let currentModeration = null;
let activeRoom = "global";
let activeOrganizationId = null;
let chatChannel = null;
let worldChannel = null;
let renderedIds = new Set();

const $ = (selector, root=document) => root.querySelector(selector);
const primaryNav=$(".nav");
if(primaryNav&&!primaryNav.querySelector('[data-page="Inventár"]')){
  const inventoryButton=document.createElement("button");inventoryButton.type="button";inventoryButton.dataset.page="Inventár";
  inventoryButton.innerHTML="<span>▣</span>Inventár";
  const propertyButton=primaryNav.querySelector('[data-page="Nehnuteľnosti"]');
  if(propertyButton)propertyButton.after(inventoryButton);else primaryNav.append(inventoryButton);
}
if(primaryNav&&!primaryNav.querySelector('[data-page="Nehnuteľnosti"]')){
  const propertyButton=document.createElement("button");propertyButton.type="button";propertyButton.dataset.page="Nehnuteľnosti";
  propertyButton.innerHTML="<span>⌂</span>Nehnuteľnosti";
  const garageButton=primaryNav.querySelector('[data-page="Garáž"]');
  if(garageButton)garageButton.after(propertyButton);else primaryNav.append(propertyButton);
}
if(primaryNav&&!primaryNav.querySelector('[data-page="Tímový panel"]')){
  const teamButton=document.createElement("button");teamButton.type="button";teamButton.dataset.page="Tímový panel";
  teamButton.innerHTML="<span>♛</span>Tímový panel";
  const familyButton=primaryNav.querySelector('[data-page="Rodina"]');
  if(familyButton)familyButton.after(teamButton);else primaryNav.append(teamButton);
}
if(primaryNav&&!primaryNav.querySelector('[data-page="Moduly a manuály"]')){
  const modulesButton=document.createElement("button");modulesButton.type="button";modulesButton.dataset.page="Moduly a manuály";modulesButton.hidden=true;
  modulesButton.innerHTML="<span>✧</span>Moduly a manuály";
  const ownerButton=primaryNav.querySelector('[data-page="Panel majiteľa"]');
  if(ownerButton)ownerButton.after(modulesButton);else primaryNav.append(modulesButton);
}
if(primaryNav&&!primaryNav.querySelector('[data-page="Kontrakty"]')){
  const contractButton=document.createElement("button");contractButton.type="button";contractButton.dataset.page="Kontrakty";contractButton.innerHTML="<span>✧</span>Kontrakty";
  const workButton=primaryNav.querySelector('[data-page="Práce"]');if(workButton)workButton.after(contractButton);else primaryNav.append(contractButton);
}
if(primaryNav&&!primaryNav.querySelector('[data-page="Práce"]')){
  const workButton=document.createElement("button");
  workButton.type="button";workButton.dataset.page="Práce";
  workButton.innerHTML="<span>✦</span>Práce";
  const missionsButton=primaryNav.querySelector('[data-page="Misie"]');
  if(missionsButton)missionsButton.after(workButton);else primaryNav.append(workButton);
}
if(primaryNav&&!primaryNav.querySelector('[data-page="Úspechy"]')){
  const achievementButton=document.createElement("button");achievementButton.type="button";achievementButton.dataset.page="Úspechy";achievementButton.innerHTML="<span>★</span>Úspechy";
  const skillsButton=primaryNav.querySelector('[data-page="Schopnosti"]');if(skillsButton)skillsButton.after(achievementButton);else primaryNav.append(achievementButton);
}
if(primaryNav&&!primaryNav.querySelector('[data-page="Schopnosti"]')){
  const skillsButton=document.createElement("button");skillsButton.type="button";skillsButton.dataset.page="Schopnosti";skillsButton.innerHTML="<span>✦</span>Schopnosti";
  const supportButton=primaryNav.querySelector('[data-page="Podpora"]');if(supportButton)supportButton.after(skillsButton);else primaryNav.append(skillsButton);
}
if(primaryNav&&!primaryNav.querySelector('[data-page="Podpora"]')){
  const supportButton=document.createElement("button");supportButton.type="button";supportButton.dataset.page="Podpora";supportButton.innerHTML="<span>✉</span>Podpora";
  const marketButton=primaryNav.querySelector('[data-page="Burza"]');if(marketButton)marketButton.after(supportButton);else primaryNav.append(supportButton);
}
if(primaryNav&&!primaryNav.querySelector('[data-page="Burza"]')){
  const marketButton=document.createElement("button");marketButton.type="button";marketButton.dataset.page="Burza";marketButton.innerHTML="<span>¤</span>Burza";
  const raceButton=primaryNav.querySelector('[data-page="Preteky"]');if(raceButton)raceButton.after(marketButton);else primaryNav.append(marketButton);
}
if(primaryNav&&!primaryNav.querySelector('[data-page="Preteky"]')){
  const raceButton=document.createElement("button");raceButton.type="button";raceButton.dataset.page="Preteky";raceButton.innerHTML="<span>🏁</span>Preteky";
  const influenceButton=primaryNav.querySelector('[data-page="Vplyv"]');if(influenceButton)influenceButton.after(raceButton);else primaryNav.append(raceButton);
}
if(primaryNav&&!primaryNav.querySelector('[data-page="Vplyv"]')){
  const influenceButton=document.createElement("button");influenceButton.type="button";influenceButton.dataset.page="Vplyv";influenceButton.innerHTML="<span>♜</span>Vplyv";
  const vaultButton=primaryNav.querySelector('[data-page="Trezor"]');if(vaultButton)vaultButton.after(influenceButton);else primaryNav.append(influenceButton);
}
if(primaryNav&&!primaryNav.querySelector('[data-page="Trezor"]')){
  const vaultButton=document.createElement("button");vaultButton.type="button";vaultButton.dataset.page="Trezor";vaultButton.innerHTML="<span>◇</span>Trezor";
  const eventButton=primaryNav.querySelector('[data-page="Udalosti"]');if(eventButton)eventButton.after(vaultButton);else primaryNav.append(vaultButton);
}
if(primaryNav&&!primaryNav.querySelector('[data-page="Udalosti"]')){
  const eventButton=document.createElement("button");eventButton.type="button";eventButton.dataset.page="Udalosti";eventButton.innerHTML="<span>♬</span>Udalosti";
  const contractButton=primaryNav.querySelector('[data-page="Kontrakty"]');if(contractButton)contractButton.after(eventButton);else primaryNav.append(eventButton);
}
const workNavButton=primaryNav?.querySelector('[data-page="Práce"]');
const contractsNavButton=primaryNav?.querySelector('[data-page="Kontrakty"]');
if(workNavButton&&contractsNavButton)workNavButton.after(contractsNavButton);

const authError = (message="") => { $("#uwAuthError").textContent = message; };
const showAuthMode = next => {
  mode = next;
  $("#uwAuthForm").hidden = false;
  $("#uwAuthTitle").textContent = next === "signup" ? "Vstup do Lost Heaven" : "Vitaj späť";
  $("#uwAuthIntro").textContent = next === "signup"
    ? "Vytvor si účet. Herný postup a správy sa budú ukladať na server."
    : "Prihlás sa do svojho herného účtu.";
  $("#uwUsernameWrap").hidden = next !== "signup";
  $("#uwUsername").required = next === "signup";
  $("#uwAuthSubmit").textContent = next === "signup" ? "Vytvoriť účet" : "Prihlásiť sa";
  $("#uwAuthMode").textContent = next === "signup" ? "Už mám účet" : "Vytvoriť účet";
  $("#uwForgotPassword").hidden = next !== "signin";
  $("#uwAuthMode").hidden = next === "recovery";
  $("#uwPassword").autocomplete = next === "signup" || next === "recovery" ? "new-password" : "current-password";
  authError();
};
$("#uwAuthMode").addEventListener("click", () => showAuthMode(mode === "signup" ? "signin" : "signup"));
$("#uwForgotPassword").addEventListener("click", async () => {
  const email=$("#uwEmail").value.trim();
  if(!email){authError("Najprv zadaj e-mail účtu.");return;}
  const button=$("#uwForgotPassword");button.disabled=true;authError();
  try{
    const {error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:window.location.origin});
    if(error)throw error;
    authError("Ak účet existuje, pošleme ti odkaz na zmenu hesla.");
  }catch(error){authError(error?.message||"Odkaz na zmenu hesla sa nepodarilo odoslať.");}
  finally{button.disabled=false;}
});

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
    if (mode === "recovery") {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      authError("Heslo bolo zmenené. Prihlasujem ťa…");
      const { data } = await supabase.auth.getSession();
      if (data.session?.user) await enterGame(data.session.user);
    } else if (mode === "signup") {
      const { data, error } = await supabase.auth.signUp({
        email, password,
        options: { data: { username, display_name: username }, emailRedirectTo: window.location.origin }
      });
      if (error) throw error;
      if (!data.session) {
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          authError("Účet s touto e-mailovou adresou už existuje. Prihlás sa alebo použi obnovu hesla.");
        } else {
          authError("Registrácia čaká na potvrdenie e-mailu. V nastaveniach Supabase treba vypnúť potvrdenie e-mailu.");
        }
        return;
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
    }
  } catch (error) {
    const message = String(error?.message || "");
    if (/profiles_username_ci_unique|duplicate key value/i.test(message)) {
      authError("Toto herné meno už používa iný hráč. Vyber si inú prezývku.");
    } else if (/already registered|user already exists|email.*already/i.test(message)) {
      authError("Účet s touto e-mailovou adresou už existuje. Prihlás sa alebo obnov heslo.");
    } else {
      authError(message || "Prihlásenie sa nepodarilo. Skús to znova.");
    }
  } finally {
    submit.disabled = false;
    submit.textContent = mode === "signup" ? "Vytvoriť účet" : mode === "recovery" ? "Uložiť nové heslo" : "Prihlásiť sa";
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
  if (currentModeration?.muted_until && new Date(currentModeration.muted_until).getTime() > Date.now()) {
    if (chatChannel) {
      await supabase.removeChannel(chatChannel);
      chatChannel = null;
    }
    const note = document.createElement("div");
    note.className = "chat-system";
    note.textContent = "Tvoj chat je dočasne stíšený do " + new Date(currentModeration.muted_until).toLocaleString("sk-SK") + ".";
    feed.append(note);
    if (input) input.disabled = true;
    if (sendButton) sendButton.disabled = true;
    return;
  }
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
  const page = $("#chatPage");
  if (!page) return;
  const input = $("#chatInput", page);
  const form = $("#chatForm", page);
  if (input) {
    // Force readable text in every browser theme; keep typed text visible while composing.
    input.type = "text";
    input.autocomplete = "off";
    input.spellcheck = true;
    input.style.setProperty("color", "#fff", "important");
    input.style.setProperty("-webkit-text-fill-color", "#fff", "important");
    input.style.setProperty("background-color", "#090909", "important");
    input.style.setProperty("caret-color", "#e0b35e", "important");
    input.style.setProperty("opacity", "1", "important");
    input.style.setProperty("visibility", "visible", "important");
    if (!input.dataset.readableChatInput) {
      input.dataset.readableChatInput = "1";
      input.addEventListener("input", () => {
        input.dataset.hasText = input.value.length ? "true" : "false";
      });
    }
  }
  if (form && !form.dataset.serverChat) {
    form.dataset.serverChat = "1";
    form.addEventListener("submit", sendServerMessage, true);
  }
  if (!page.dataset.serverRooms) {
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
  const { data: moderation, error: moderationError } = await supabase
    .from("player_moderation").select("muted_until,banned_until,reason")
    .eq("user_id",user.id).maybeSingle();
  if (moderationError) console.warn("Moderation state lookup:",moderationError.message);
  currentModeration = moderation || null;
  if (currentModeration?.banned_until && new Date(currentModeration.banned_until).getTime() > Date.now()) {
    showBanNotice(currentModeration);
    return;
  }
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
  await loadAccountStats();
  const isOwner = user.app_metadata?.role === "owner";
  document.querySelectorAll('[data-page="Panel majiteľa"], [data-page="Moduly a manuály"], [data-uw="Správa hráčov"]').forEach(button => {
    button.hidden = !isOwner;
  });
  attachChat();
  await setRoom(activeRoom);
  attachWorldRealtime();
  await renderPublicWorldFeed();
  const note = $("#chatPage .game-chat-note");
  if (note) note.textContent = "Živé správy sa ukladajú na server a zobrazujú prihláseným hráčom.";
  const status = $("#chatPage .chat-online-label");
  if (status) status.textContent = "● SERVEROVÝ CHAT";
}

function showPasswordRecovery() {
  gate.style.display="grid";
  mode="recovery";
  $("#uwAuthTitle").textContent="Nastav nové heslo";
  $("#uwAuthIntro").textContent="Zadaj nové heslo pre svoj účet.";
  $("#uwUsernameWrap").hidden=true;
  $("#uwUsername").required=false;
  $("#uwAuthForm").hidden=false;
  $("#uwAuthSubmit").textContent="Uložiť nové heslo";
  $("#uwAuthMode").hidden=true;
  $("#uwForgotPassword").hidden=true;
  $("#uwPassword").autocomplete="new-password";
  authError();
}

supabase.auth.onAuthStateChange((_event, session) => {
  if (_event === "PASSWORD_RECOVERY") {
    queueMicrotask(showPasswordRecovery);
  } else if (session?.user) {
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
