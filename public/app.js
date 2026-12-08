
let mode="login", player=null;
const $=id=>document.getElementById(id);
const money=n=>"$"+Number(n).toLocaleString("sk-SK");
async function api(url,body){const r=await fetch(url,{method:body?"POST":"GET",headers:body?{"Content-Type":"application/json"}:{},body:body?JSON.stringify(body):undefined});const d=await r.json();if(!r.ok)throw Error(d.error||"Nastala chyba.");return d}
function toast(s){$("toast").textContent=s;$("toast").classList.add("show");setTimeout(()=>$("toast").classList.remove("show"),2800)}
function render(p){player=p;$("auth").hidden=true;$("game").hidden=false;$("welcomeName").innerHTML="DON, <em>"+esc(p.username.toUpperCase())+"</em>";$("cash").textContent=money(p.cash);$("bank").textContent=money(p.bank);$("level").textContent=p.level;$("xp").textContent=p.xp+" XP";$("energy").textContent=p.energy+"%";$("wanted").textContent=p.wanted+"%";$("jailStatus").textContent=p.jail_until>Date.now()?"Vo väzení do "+new Date(p.jail_until).toLocaleTimeString("sk-SK"):"";loadBoard()}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
document.querySelectorAll(".tab").forEach(b=>b.onclick=()=>{mode=b.dataset.mode;document.querySelectorAll(".tab").forEach(x=>x.classList.toggle("active",x===b));$("authSubmit").innerHTML=mode==="login"?'VSTÚPIŤ DO MESTA <span>↗</span>':'VYTVORIŤ ÚČET <span>↗</span>';});
$("authForm").onsubmit=async e=>{e.preventDefault();$("authNotice").textContent="";try{const d=await api("/api/"+(mode==="login"?"login":"register"),{username:$("username").value,password:$("password").value});render(d.player);loadChat()}catch(err){$("authNotice").textContent=err.message}};
$("logout").onclick=async()=>{await api("/api/logout",{}).catch(()=>{});location.reload()};
$("mission").onclick=async()=>{try{const d=await api("/api/action/mission",{});render(d.player);toast(d.result)}catch(e){toast(e.message)}};
async function bank(direction){try{const d=await api("/api/bank",{direction,amount:$("amount").value});render(d.player);toast("Transakcia prebehla úspešne.")}catch(e){toast(e.message)}}
$("deposit").onclick=()=>bank("deposit");$("withdraw").onclick=()=>bank("withdraw");
$("jail").onclick=async()=>{try{const d=await api("/api/action/jail",{});render(d.player);toast(d.result)}catch(e){toast(e.message)}};
async function loadBoard(){try{const d=await api("/api/leaderboard");$("leaderboard").innerHTML=d.players.map((p,i)=>`<div class="leader-row"><span class="rank">#${i+1}</span><b>${esc(p.username)}</b><span>LVL ${p.level}</span><span>${p.xp} XP</span></div>`).join("")||"Zatiaľ tu nikto nie je."}catch{}}
function addMessage(m){const el=document.createElement("div");el.className="message";el.innerHTML=`<b>${esc(m.username)}</b>${esc(m.message)}<time>${new Date(m.created_at).toLocaleTimeString("sk-SK",{hour:"2-digit",minute:"2-digit"})}</time>`;$("messages").appendChild(el);$("messages").scrollTop=$("messages").scrollHeight}
async function loadChat(){try{const d=await api("/api/chat");$("messages").innerHTML="";d.messages.forEach(addMessage)}catch{}}
$("chatForm").onsubmit=async e=>{e.preventDefault();const message=$("chatInput").value.trim();if(!message)return;try{await api("/api/chat",{message});$("chatInput").value=""}catch(err){toast(err.message)}};
const socket=io();socket.on("chat:message",addMessage);
api("/api/me").then(d=>{render(d.player);loadChat()}).catch(()=>{});
