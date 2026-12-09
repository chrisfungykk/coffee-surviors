// Phase 2 save-validation contracts (native engine, no server).
// Covers: trans / High Novice steady saves, direct creation rejection,
// Job cap 70, the 70-point talent budget, and the branch-3 (trans skill)
// spec exemption + the knight/crusader mount-node (p0 maxRank 5) clone fix.
import './native-host.mjs';
import assert from 'node:assert/strict';
import {nativeTransaction} from '../native-engine.mjs';
import * as rules from '../client/build/soul_linker-JI7_ZzFw.js';
rules.s({lang:'zh-TW'});

const mkChar = (over = {}) => ({
  id: 't1', name: 'T', job: 'lord_knight', slot: 0, level: 1, exp: 0,
  jobLevel: 1, jobExp: 0,
  stats: {str: 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 1}, talents: {},
  look: {gender: 'm', hair: 0, hairColor: 0, cloth: 0},
  equipped: {}, levelRules: 5, starterGiven: true,
  localSecondJob: {version: 1, base: 'swordsman', baseJobLevel: 50, baseJobExp: 0},
  localRebirth: {version: 1, base: 'knight', baseJobLevel: 50, baseLevel: 99, trial: 'shadow_duel', at: 1, job: 'lord_knight'},
  stagesCleared: ['glast_heim', 'shadow_duel'], mvpsDefeated: ['baphomet'],
  ...over,
});
const docFor = c => ({
  'characters.v1': JSON.stringify([c]),
  'account.v1': '{"inventory":[],"cards":{},"kafra":0,"materials":{},"unlocks":[]}',
});
const validate = (oldC, newC, opts = {}) =>
  nativeTransaction(docFor(oldC), {op: 'secondJobsValidate', next: docFor(newC), ...opts});

const base = mkChar();
let checks = 0;

// 1. Plain trans steady save.
assert.ok(validate(base, base).ok); checks++;
// 2. Spec branch node allocates.
const b0node = Object.values(rules.d).find(n => n.job === 'lord_knight' && n.branch === 0 && n.row === 0);
assert.ok(validate(base, {...base, spec: 0, talents: {[b0node.id]: 1}}).ok); checks++;
// 3. Branch-3 (trans skill) node allocates regardless of spec.
//    The validator used to require spec === 3, which can never happen
//    (spec is 0..2), so every trans-skill point failed the next save.
const b3node = Object.values(rules.d).find(n => n.job === 'lord_knight' && n.branch === 3);
assert.ok(validate(base, {...base, spec: 0, talents: {[b3node.id]: 1}}).ok); checks++;
// 4. High Novice steady save (old and new both High Novice).
const hnOld = mkChar({job: 'high_novice', jobLevel: 1, talents: {},
  localRebirth: {version: 1, base: 'knight', baseJobLevel: 50, baseLevel: 99, trial: 'shadow_duel', at: 1}});
assert.ok(validate(hnOld, {...hnOld, level: 2, exp: 10}).ok); checks++;
// 5. Direct creation of a trans job or High Novice is rejected.
const empty = {'characters.v1': '[]', 'account.v1': '{"inventory":[],"cards":{},"kafra":0,"materials":{},"unlocks":[]}'};
assert.throws(() => nativeTransaction(empty, {op: 'secondJobsValidate', next: docFor(mkChar())}), /bad/); checks++;
assert.throws(() => nativeTransaction(empty, {op: 'secondJobsValidate', next: docFor(mkChar({job: 'high_novice'}))}), /bad/); checks++;
// 6. Job cap: 70 ok, 71 rejected.
assert.ok(validate({...base, jobLevel: 1}, {...base, jobLevel: 70, jobExp: 0}, {growth: true}).ok); checks++;
assert.throws(() => validate({...base, jobLevel: 1}, {...base, jobLevel: 71, jobExp: 0}, {growth: true}), /bad/); checks++;
// 7. 70-point budget: path-a branch-0 nodes + p-nodes (55) + branch-3
//    aura_blade 5 + parrying 10 = 70. A/B paths are mutually exclusive,
//    so the build takes the 'a' path only.
const b0 = Object.values(rules.d)
  .filter(n => n.job === 'lord_knight' && n.branch === 0 && (!n.path || n.path.endsWith('.a')))
  .sort((a, b) => a.row - b.row || a.col - b.col);
const talents70 = {};
for (const n of b0) talents70[n.id] = n.maxRank;
talents70['lord_knight.3.aura_blade'] = 5;
talents70['lord_knight.3.parrying'] = 10;
assert.equal(Object.values(talents70).reduce((a, b) => a + b, 0), 70);
assert.ok(validate({...base, jobLevel: 1}, {...base, jobLevel: 70, jobExp: 0, spec: 0, talents: talents70}, {growth: true}).ok); checks++;
// 8. 71 points at Job 70 is over budget.
assert.throws(() => validate({...base, jobLevel: 1},
  {...base, jobLevel: 70, jobExp: 0, spec: 0, talents: {...talents70, 'lord_knight.3.frenzy': 1}}, {growth: true}), /bad/); checks++;
// 9. Gaining shadow_duel in stagesCleared validates (settlement write path).
const oldNoTrial = {...base, stagesCleared: ['glast_heim']};
assert.ok(validate(oldNoTrial, base).ok); checks++;
// 10. Mount node (p0) maxRank 5 on the trans clones, like knight/crusader.
//     Without it the row-1 gate (5 points) could never be reached in the
//     trans tree and no row-1+ node validated.
for (const job of ['lord_knight', 'paladin']) {
  assert.equal(rules.d[job + '.0.p0'].maxRank, 5, job);
  checks++;
}
// 11. Branch metadata (dK) exists: 4 branches for trans jobs
//     (3 inherited + gold trans-skill branch), 3 for the P3 awakened jobs.
for (const job of ['lord_knight', 'paladin', 'high_wizard', 'professor', 'sniper', 'clown', 'gypsy', 'whitesmith', 'creator', 'high_priest', 'champion', 'assassin_cross', 'stalker']) {
  assert.equal(rules.k[job].length, 4, job);
  assert.equal(rules.k[job][3].name, '轉生技能', job);
  checks++;
}
for (const job of ['ninja_master', 'gunslinger_master']) {
  assert.equal(rules.k[job].length, 3, job);
  checks++;
}
console.log(`PASS Phase 2 save rules, ${checks} checks`);
process.exit(0);
