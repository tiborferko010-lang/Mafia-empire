'use strict';

const RANKS = [
  { xp: 0, name: 'Nováčik' }, { xp: 100, name: 'Pouličný zlodej' },
  { xp: 350, name: 'Kapsár' }, { xp: 1000, name: 'Gangster' },
  { xp: 2500, name: 'Pistolník' }, { xp: 5000, name: 'Vymahač' },
  { xp: 9000, name: 'Soldato' }, { xp: 15000, name: 'Capo' },
  { xp: 25000, name: 'Consigliere' }, { xp: 40000, name: 'Underboss' },
  { xp: 65000, name: 'Kmotr' }, { xp: 95000, name: 'Boss' },
  { xp: 150000, name: 'Don' }, { xp: 220000, name: 'Barón podsvetia' },
  { xp: 300000, name: 'Šéf kartelu' }, { xp: 400000, name: 'Kráľ podsvetia' },
  { xp: 520000, name: 'Boss všetkých bossov' }, { xp: 650000, name: 'Cisár podsvetia' },
  { xp: 800000, name: 'Nedotknuteľný' }, { xp: 1000000, name: 'Legenda' }
];

function rankForXp(xp) {
  let rank = RANKS[0].name;
  for (const item of RANKS) if (xp >= item.xp) rank = item.name;
  return rank;
}

function protectionRankMultiplier(xp, settings) {
  const index = RANKS.reduce((current, rank, i) => Number(xp || 0) >= rank.xp ? i : current, 0);
  const multipliers = settings?.protection_pricing?.rank_multipliers;
  const tier = index <= 3 ? 0 : index <= 7 ? 1 : index <= 11 ? 2 : index <= 15 ? 3 : 4;
  const value = Number(Array.isArray(multipliers) ? multipliers[tier] : NaN);
  return Number.isFinite(value) && value >= 1 && value <= 10 ? value : [1, 1.2, 1.4, 1.7, 2][tier];
}

function exchangeItemPrice(item, player, settings) {
  const base = Number(settings.exchange_prices[item.key] ?? item.price);
  if (!item.protectionHours) return base;
  return Math.ceil(base * protectionRankMultiplier(player?.xp, settings));
}

function safeAmount(value) {
  const amount = Math.floor(Number(value));
  return Number.isSafeInteger(amount) && amount > 0 && amount <= 10000000 ? amount : null;
}

module.exports = { RANKS, rankForXp, protectionRankMultiplier, exchangeItemPrice, safeAmount };
