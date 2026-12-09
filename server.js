const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Tajné heslo pre Admin Dashboard (zmeň si ho podľa seba)
const ADMIN_PASSWORD = 'boss123';

// Herné dáta v pamäti (pri reštarte servera sa resetujú - neskôr napojíme na DB)
let gameConfig = {
    happyHourMultiplier: 1,
    announcement: 'Vitajte v podsvetí! Plňte zločiny a staňte sa Kmotrom.'
};

let players = {
    'DonCorleone': {
        username: 'DonCorleone',
        cash: 500,
        respect: 10,
        energy: 100,
        maxEnergy: 100,
        weaponPower: 1,
        jailUntil: 0
    }
};

// Automatické dopĺňanie energie (+5 každých 10 sekúnd)
setInterval(() => {
    for (let key in players) {
        if (players[key].energy < players[key].maxEnergy) {
            players[key].energy = Math.min(players[key].maxEnergy, players[key].energy + 5);
        }
    }
}, 10000);

// Prihlásenie / Registrácia hráča
app.post('/api/login', (req, res) => {
    const { username } = req.body;
    if (!username || username.trim().length < 3) {
        return res.status(400).json({ error: 'Meno musí mať aspoň 3 znaky.' });
    }
    const cleanName = username.trim();
    if (!players[cleanName]) {
        players[cleanName] = {
            username: cleanName,
            cash: 250,
            respect: 0,
            energy: 100,
            maxEnergy: 100,
            weaponPower: 1,
            jailUntil: 0
        };
    }
    res.json({ player: players[cleanName], config: gameConfig });
});

// Získanie aktuálneho stavu hráča a rebríčka
app.get('/api/state/:username', (req, res) => {
    const player = players[req.params.username];
    if (!player) return res.status(404).json({ error: 'Hráč neexistuje' });

    const leaderboard = Object.values(players)
        .sort((a, b) => b.respect - a.respect)
        .slice(0, 10);

    res.json({ player, leaderboard, config: gameConfig });
});

// Vykonanie zločinu
app.post('/api/crime', (req, res) => {
    const { username, crimeType } = req.body;
    const player = players[username];
    if (!player) return res.status(404).json({ error: 'Hráč neexistuje' });

    const now = Date.now();
    if (player.jailUntil > now) {
        const secondsLeft = Math.ceil((player.jailUntil - now) / 1000);
        return res.status(400).json({ error: `Si vo väzení! Zostáva ${secondsLeft} sekúnd.` });
    }

    const crimes = {
        pickpocket: { energy: 10, baseChance: 0.85, minCash: 50, maxCash: 120, respect: 5, jailSec: 15 },
        carTheft:   { energy: 25, baseChance: 0.65, minCash: 250, maxCash: 600, respect: 18, jailSec: 30 },
        bankHeist:  { energy: 50, baseChance: 0.40, minCash: 1200, maxCash: 3000, respect: 50, jailSec: 60 }
    };

    const crime = crimes[crimeType];
    if (!crime) return res.status(400).json({ error: 'Neznámy zločin' });
    if (player.energy < crime.energy) return res.status(400).json({ error: 'Nemáš dostatok energie!' });

    player.energy -= crime.energy;
    const successChance = Math.min(0.95, crime.baseChance + (player.weaponPower * 0.03));
    const isSuccess = Math.random() <= successChance;

    if (isSuccess) {
        const earned = Math.floor((Math.random() * (crime.maxCash - crime.minCash + 1) + crime.minCash) * gameConfig.happyHourMultiplier);
        const repEarned = Math.floor(crime.respect * gameConfig.happyHourMultiplier);
        player.cash += earned;
        player.respect += repEarned;
        return res.json({
            success: true,
            message: `Úspech! Zarobil si $${earned} a získal +${repEarned} rešpektu.`,
            player
        });
    } else {
        player.jailUntil = now + (crime.jailSec * 1000);
        return res.json({
            success: false,
            message: `Chytila ťa polícia! Ideš do väzenia na ${crime.jailSec} sekúnd.`,
            player
        });
    }
});

// Čierny trh - nákup zbrane
app.post('/api/shop', (req, res) => {
    const { username, item } = req.body;
    const player = players[username];
    if (!player) return res.status(404).json({ error: 'Hráč neexistuje' });

    const items = {
        knife: { cost: 300, power: 1, name: 'Vyskakovací nôž' },
        pistol: { cost: 1500, power: 3, name: 'Glock 19' },
        tommygun: { cost: 5000, power: 8, name: 'Thompson Samopal' }
    };

    const selected = items[item];
    if (!selected) return res.status(400).json({ error: 'Položka neexistuje' });
    if (player.cash < selected.cost) return res.status(400).json({ error: 'Nemáš dosť peňazí!' });

    player.cash -= selected.cost;
    player.weaponPower += selected.power;

    res.json({
        success: true,
        message: `Kúpil si ${selected.name}! Tvoja sila zbraní je teraz ${player.weaponPower}.`,
        player
    });
});

// --- ADMIN DASHBOARD API ---
app.post('/api/admin/action', (req, res) => {
    const { password, action, targetUser, amount, announcement } = req.body;
    if (password !== ADMIN_PASSWORD) {
        return res.status(403).json({ error: 'Nesprávne admin heslo!' });
    }

    if (action === 'giveCash' && players[targetUser]) {
        players[targetUser].cash += Number(amount);
        return res.json({ message: `Hráčovi ${targetUser} bolo pridaných $${amount}.` });
    }

    if (action === 'toggleHappyHour') {
        gameConfig.happyHourMultiplier = gameConfig.happyHourMultiplier === 1 ? 2 : 1;
        return res.json({ message: `Happy Hour je teraz ${gameConfig.happyHourMultiplier}x!` });
    }

    if (action === 'setAnnouncement') {
        gameConfig.announcement = announcement;
        return res.json({ message: 'Oznam bol aktualizovaný.' });
    }

    if (action === 'getAllPlayers') {
        return res.json({ players: Object.values(players), config: gameConfig });
    }

    res.status(400).json({ error: 'Neplatná akcia alebo hráč neexistuje.' });
});

app.listen(PORT, () => {
    console.log(`Mafia server beží na http://localhost:${PORT}`);
});
