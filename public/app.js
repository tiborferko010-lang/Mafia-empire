let currentUser = null;
let latestPlayer = null;
let latestConfig = null;
let tickCounter = 10;

function formatHMS(totalSeconds) {
    const sec = Math.max(0, Math.floor(totalSeconds));
    const h = String(Math.floor(sec / 3600)).padStart(2, '0');
    const m = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${h}:${m}:${s}`;
}

function getRankByRespect(respect) {
    const r = Number(respect) || 0;
    if (r >= 1000) return 'Kmotr';
    if (r >= 400) return 'Consigliere';
    if (r >= 150) return 'Caporegime';
    if (r >= 50) return 'Vojak';
    return 'Pištoľník';
}

function switchSection(sectionName) {
    document.querySelectorAll('.game-section').forEach(sec => sec.classList.add('hidden'));
    const target = document.getElementById(`section-${sectionName}`);
    if (target) target.classList.remove('hidden');

    document.querySelectorAll('.nav-pill[data-section], .menu-link[data-section]').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.section === sectionName);
    });
}

function toggleAdminSection() {
    document.getElementById('admin-panel').classList.toggle('hidden');
}

document.querySelectorAll('.nav-pill[data-section], .menu-link[data-section]').forEach(btn => {
    btn.addEventListener('click', () => switchSection(btn.dataset.section));
});

document.getElementById('toggle-admin-btn').addEventListener('click', toggleAdminSection);

document.getElementById('logout-btn').addEventListener('click', () => {
    currentUser = null;
    latestPlayer = null;
    document.getElementById('game-screen').classList.add('hidden');
    document.getElementById('login-screen').classList.remove('hidden');
});

document.getElementById('login-btn').addEventListener('click', async () => {
    const username = document.getElementById('username-input').value;
    const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username })
    });
    const data = await res.json();

    if (data.error) return alert(data.error);

    currentUser = data.player.username;
    document.getElementById('login-screen').classList.add('hidden');
    document.getElementById('game-screen').classList.remove('hidden');
    switchSection('crimes');
    updateUI(data.player, data.config);
    refreshState();
});

async function refreshState() {
    if (!currentUser) return;
    const res = await fetch(`/api/state/${encodeURIComponent(currentUser)}`);
    const data = await res.json();
    if (data.player) {
        updateUI(data.player, data.config);
        renderLeaderboard(data.leaderboard);
    }
}

function updateUI(player, config) {
    if (player) latestPlayer = player;
    if (config) latestConfig = config;
    const p = latestPlayer;
    if (!p) return;

    const rank = getRankByRespect(p.respect);
    const initials = p.username.slice(0, 2).toUpperCase();
    const energyPct = Math.min(100, Math.round((p.energy / p.max_energy) * 100));
    const respectPct = Math.min(100, Math.round((Number(p.respect) % 100)));

    document.getElementById('avatar-initials').textContent = initials;
    document.getElementById('stat-rank').textContent = rank;
    document.getElementById('side-rank').textContent = rank;

    document.getElementById('stat-name').textContent = p.username;
    document.getElementById('stat-cash').textContent = `$${Number(p.cash).toLocaleString()}`;
    document.getElementById('side-cash').textContent = `$${Number(p.cash).toLocaleString()}`;

    document.getElementById('stat-respect').textContent = p.respect;
    document.getElementById('side-respect').textContent = p.respect;
    document.getElementById('stat-respect-pct').textContent = `${respectPct}%`;
    document.getElementById('bar-respect').style.width = `${Math.max(5, respectPct)}%`;

    document.getElementById('stat-energy').textContent = `${p.energy}/${p.max_energy}`;
    document.getElementById('side-energy').textContent = `${p.energy}/${p.max_energy}`;
    document.getElementById('menu-energy-badge').textContent = p.energy;
    document.getElementById('bar-energy').style.width = `${energyPct}%`;

    document.getElementById('stat-power').textContent = p.weapon_power;
    document.getElementById('side-power').textContent = p.weapon_power;

    if (latestConfig) {
        const mult = latestConfig.happy_hour_multiplier || 1;
        const hhText = mult > 1 ? ' • [HAPPY HOUR 2X]' : '';
        document.getElementById('global-announcement').textContent = latestConfig.announcement + hhText;
        document.getElementById('cd-bonus').textContent = mult > 1 ? '2.0x Happy Hour' : '1.0x Normál';
    }

    updateTimers();
}

function updateTimers() {
    if (!latestPlayer) return;
    const now = Date.now();
    const jailLeftSec = Math.max(0, Math.ceil(((Number(latestPlayer.jail_until) || 0) - now) / 1000));

    document.getElementById('cd-jail').textContent = formatHMS(jailLeftSec);
    document.getElementById('cd-energy-regen').textContent =
        latestPlayer.energy >= latestPlayer.max_energy ? '00:00:00' : formatHMS(tickCounter);

    const jailBadge = document.getElementById('jail-badge');
    if (jailLeftSec > 0) {
        jailBadge.textContent = `Vo väzení (${jailLeftSec}s)`;
        jailBadge.classList.add('jailed');
    } else {
        jailBadge.textContent = 'Na slobode';
        jailBadge.classList.remove('jailed');
    }
}

setInterval(() => {
    if (!currentUser) return;
    tickCounter -= 1;
    if (tickCounter <= 0) {
        tickCounter = 10;
        refreshState();
    } else {
        updateTimers();
    }
}, 1000);

function renderLeaderboard(list) {
    if (!list) return;
    const tbody = document.querySelector('#leaderboard-table tbody');
    tbody.innerHTML = list.map((p, index) => {
        const isMe = p.username === currentUser;
        const actionBtn = isMe
            ? '<span class="small" style="color:#8b95a5;">(Ty)</span>'
            : `<button onclick="attackPlayer('${p.username}')" class="btn btn-crimson btn-sm">Napadnúť</button>`;

        return `
            <tr>
                <td class="mono">${index + 1}.</td>
                <td><strong>${p.username}</strong></td>
                <td class="mono">${p.respect}</td>
                <td class="mono money">$${Number(p.cash).toLocaleString()}</td>
                <td class="mono gold-text">${p.weapon_power}</td>
                <td>${actionBtn}</td>
            </tr>
        `;
    }).join('');
}

function showMessage(text, isError = false) {
    const box = document.getElementById('message-box');
    box.textContent = text;
    box.style.borderLeftColor = isError ? '#d92b2b' : '#22c55e';
}

async function commitCrime(crimeType) {
    const res = await fetch('/api/crime', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: currentUser, crimeType })
    });
    const data = await res.json();
    if (data.error) return showMessage(data.error, true);

    showMessage(data.message, !data.success);
    updateUI(data.player);
    refreshState();
}

async function attackPlayer(targetName) {
    const res = await fetch('/api/attack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ attackerName: currentUser, targetName })
    });
    const data = await res.json();
    if (data.error) return showMessage(data.error, true);

    showMessage(data.message, !data.success);
    updateUI(data.player);
    refreshState();
}

async function buyItem(item) {
    const res = await fetch('/api/shop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: currentUser, item })
    });
    const data = await res.json();
    if (data.error) return showMessage(data.error, true);

    showMessage(data.message, false);
    updateUI(data.player);
    refreshState();
}

// --- ADMIN DASHBOARD ---
async function sendAdminAction(payload) {
    const password = document.getElementById('admin-pass').value;
    const res = await fetch('/api/admin/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password, ...payload })
    });
    const data = await res.json();
    if (data.error) {
        alert(data.error);
        return null;
    }
    if (data.message) showMessage(`[ADMIN] ${data.message}`);
    refreshState();
    return data;
}

async function adminLoadPlayers() {
    const data = await sendAdminAction({ action: 'getAllPlayers' });
    if (data && data.players) {
        const listDiv = document.getElementById('admin-players-list');
        listDiv.innerHTML = '<strong>Hráči v databáze:</strong><br>' +
            data.players.map(p => `${p.username} — $${Number(p.cash).toLocaleString()} | Rep: ${p.respect} | Sila: ${p.weapon_power}`).join('<br>');
    }
}

function adminGiveCash() {
    const targetUser = document.getElementById('admin-target').value;
    const amount = document.getElementById('admin-amount').value;
    sendAdminAction({ action: 'giveCash', targetUser, amount });
}

function adminToggleHappyHour() {
    sendAdminAction({ action: 'toggleHappyHour' });
}

function adminSetAnnouncement() {
    const announcement = document.getElementById('admin-announcement-input').value;
    sendAdminAction({ action: 'setAnnouncement', announcement });
}
