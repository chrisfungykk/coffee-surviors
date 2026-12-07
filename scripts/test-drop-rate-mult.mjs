import './native-host.mjs';
import assert from 'node:assert/strict';
import { nativeTransaction as tx, configureTalents } from '../native-engine.mjs';

// The economyRules egg base rates were validated but never read (un() was
// hardcoded mob 0.1% / boss 1%). configureTalents must route them into the
// engine so the admin panel's base rates actually apply, server-side.
// The egg roll is deterministic at the extremes: rate 0 never grants,
// rate 1 always grants (chance = min(1, rate * run.request.mult)).
const char = { id: 'drops', name: 'QA', job: 'mage', level: 50, jobLevel: 50, slot: 0, talents: {}, equipped: {}, starterGiven: true, look: { gender: 'm', hair: 1 } };
const doc = { 'characters.v1': JSON.stringify([char]), 'account.v1': JSON.stringify({ inventory: [], cards: {}, materials: {}, kafra: 0, unlocks: [] }) };
const run = { stage: 'prontera', character_id: char.id, request: { mult: 1 } };
const body = { op: 'loot', kills: { poring: 1 }, dr: {} };

configureTalents({ economyRules: { eggMobRate: 0 } });
let result = tx(doc, body, { ...run });
assert.deepEqual(result.granted.eggs, [], 'eggMobRate 0 must never grant an egg');

configureTalents({ economyRules: { eggMobRate: 1 } });
result = tx(doc, body, { ...run });
assert.equal(result.granted.eggs.length, 1, 'eggMobRate 1 must always grant the poring egg');

configureTalents({ economyRules: { eggMobRate: 1, dropRateMult: 2 } });
result = tx(doc, body, { ...run });
assert.equal(result.granted.eggs.length, 1, 'eggMobRate 1 with a multiplier must still grant exactly one egg');

// Back to defaults, then re-applied: the reset path must not corrupt
// state, and the egg rate must take effect again afterwards.
configureTalents({});
configureTalents({ economyRules: { eggMobRate: 1 } });
result = tx(doc, body, { ...run });
assert.equal(result.granted.eggs.length, 1, 'eggMobRate 1 must grant an egg again after a reset');
configureTalents({});

console.log('test-drop-rate-mult.mjs: OK');
process.exit(0);
