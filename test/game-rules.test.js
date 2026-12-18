'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { rankForXp, protectionRankMultiplier, exchangeItemPrice, safeAmount } = require('../lib/game-rules');

test('rank thresholds preserve the existing progression', () => {
  assert.equal(rankForXp(0), 'Nováčik');
  assert.equal(rankForXp(99), 'Nováčik');
  assert.equal(rankForXp(100), 'Pouličný zlodej');
  assert.equal(rankForXp(999), 'Kapsár');
  assert.equal(rankForXp(1000), 'Gangster');
  assert.equal(rankForXp(1000000), 'Legenda');
});

test('protection price multiplier follows rank tiers and validates overrides', () => {
  const settings = { protection_pricing: { rank_multipliers: [1, 1.2, 1.4, 1.7, 2] } };
  assert.equal(protectionRankMultiplier(0, settings), 1);
  assert.equal(protectionRankMultiplier(2500, settings), 1.2);
  assert.equal(protectionRankMultiplier(65000, settings), 1.4);
  assert.equal(protectionRankMultiplier(300000, settings), 1.7);
  assert.equal(protectionRankMultiplier(800000, settings), 2);
  assert.equal(protectionRankMultiplier(800000, { protection_pricing: { rank_multipliers: [99] } }), 2);
});

test('exchange protection price rounds up but ordinary prices stay unchanged', () => {
  const settings = {
    exchange_prices: { protection: 101, health: 20 },
    protection_pricing: { rank_multipliers: [1, 1.2, 1.4, 1.7, 2] }
  };
  assert.equal(exchangeItemPrice({ key: 'protection', protectionHours: 1 }, { xp: 100 }, settings), 101);
  assert.equal(exchangeItemPrice({ key: 'health' }, { xp: 1000000 }, settings), 20);
});

test('safeAmount accepts only positive whole amounts within the cap', () => {
  assert.equal(safeAmount('25'), 25);
  assert.equal(safeAmount(25.9), 25);
  for (const value of [0, -1, 'abc', null, undefined, Infinity, NaN, 10000001]) {
    assert.equal(safeAmount(value), null, String(value));
  }
});
