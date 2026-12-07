import assert from 'node:assert/strict';
import './native-host.mjs';
import { preservedRules } from '../native-engine.mjs';
import fs from 'node:fs';

// Verify Dr(a) returns DT(a) without dividing by pace in the built client.
const built = fs.readFileSync('client/build/main-B5fPZH1M.js', 'utf8');
assert.ok(built.includes('function Dr(a){return DT(a)}'), 'Dr(a) must return DT(a) without pace divisor');

// Verify Phase 1 content & itemization updates in preservedRules.
const pyramid = preservedRules.story.find(s => s.id === 'pyramid');
assert.ok(pyramid, 'pyramid stage must exist in story');
assert.equal(pyramid.gsMin, 380, 'pyramid gsMin must be 380');
assert.equal(preservedRules.monsters.orc_skeleton.level, 42, 'orc_skeleton level must be 42');
assert.equal(preservedRules.monsters.orc_skeleton.hp, 4600, 'orc_skeleton hp must be 4600');
assert.equal(preservedRules.monsters.osiris.level, 50, 'osiris level must be 50');
assert.equal(preservedRules.monsters.osiris.exp, 2400, 'osiris exp must be 2400');
assert.equal(preservedRules.monsters.osiris.lootRolls, 2, 'osiris lootRolls must be 2');
assert.ok((preservedRules.drops.osiris || []).length >= 9, 'osiris must have full drop table');
assert.ok((preservedRules.drops.orc_skeleton || []).length >= 3, 'orc_skeleton must have drop table');
assert.equal(preservedRules.items[1801].starter, true, '1801 must be starter');
assert.ok(preservedRules.items[1550].jobs.includes('star_gladiator'), 'star_gladiator must equip books');
assert.ok(preservedRules.items[1601].jobs.includes('soul_linker'), 'soul_linker must equip rods');
assert.equal(preservedRules.cardDrops.tarou_bite, 4028, 'tarou_bite must drop card 4028');
assert.ok((preservedRules.drops.poporing || []).length >= 2, 'poporing must have gear drops');

console.log('test-speed-drop-rates.mjs: OK');
process.exit(0);
