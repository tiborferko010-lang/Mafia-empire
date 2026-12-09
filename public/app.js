let currentUser = null;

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
    updateUI(data.player, data.config);
    refreshState();
    setInterval(refreshState, 5000); // Automatická aktualizácia každých 5s
});

async function refreshState() {
    if (!currentUser) return;
    const res = await fetch(`/api/state/${currentUser}`);
    const data = await res.json();
    if (data.player) {
        updateUI(data.player, data.config);
        renderLeaderboard(data.leaderboard);
    }
}

function updateUI(player, config) {
    document.getElementById('stat-name').textContent = player.username;
    document.getElementById('stat-cash').textContent = `$${player.cash.toLocaleString()}`;
    document.getElementById('stat-respect').textContent = player.respect;
    document.getElementById('stat-energy').textContent = `${player.energy}/${player.maxEnergy}`;
    document.getElementById('stat-power').textContent = player.weaponPower;

    if (config) {
        const hhText = config.happyHourMultiplier > 1 ? ' 🔥 [HAPPY HOUR 2X AKTÍVNA!]' : '';
        document.getElementById('global-announcement').textContent = config.announcement + hhText;
    }
}

function renderLeaderboard(list) {
    if (!list) return;
    const tbody = document.querySelector('#leaderboard-table tbody');
    tbody.innerHTML = list.map((p, index) => `
        <tr>
            <td>${index + 1}.</td>
            <td><strong>${p.username}</strong></td>
            <td>${p.respect}</td>
            <td class="money">$${p.cash.toLocaleString()}</td>
            <td>${p.weaponPower}</td>
        </tr>
    `).join('');
}

function showMessage(text, isError = false) {
    const box = document.getElementById('message-box');
    box.textContent = text;
    box.style.borderLeftColor = isError ? '#dc2626' : '#22c55e';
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

// --- ADMIN DASHBOARD FUNKCIE ---
document.getElementById('toggle-admin-btn').addEventListener('click', () => {
    document.getElementById('admin-panel').classList.toggle('hidden');
});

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
        listDiv.innerHTML = '<strong>Registrovaní hráči:</strong> ' + 
            data.players.map(p => `${p.username} ($${p.cash}, Rep: ${p.respect})`).join(' | ');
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
