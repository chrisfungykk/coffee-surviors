// Run after prepare-client.py. --baseline replays an isolated, unmodified
// 9bfab4b native-engine.mjs + client/build under var/phase3-baseline.
import assert from 'node:assert/strict';
import {mkdirSync, writeFileSync} from 'node:fs';
import {q, nativeTransaction, phase3Fixture, legacyFixtures, predecessors} from './phase3-fixtures.mjs';

const baseline = process.argv.includes('--baseline');
const fixtures = legacyFixtures();
const points = c => Object.values(c.talents).reduce((a,b) => a + b, 0);
const report = {baseline, saves:{}, equipment:{}, drops:{}};
const branch = {'lord_knight.3.aura_blade':5, 'lord_knight.3.parrying':10};
const validate = (doc, next) => nativeTransaction(doc, {op:'secondJobsValidate', next});
const withCharacter = (doc, c) => ({...doc, 'characters.v1':JSON.stringify([c])});

function roundTrip(name, {doc, character}) {
  // Check allocating from zero too. Unchanged allocations alone can bypass
  // prerequisite validation to support pre-balance characters.
  const empty = {...character, talents:{}};
  delete empty.spec;
  assert.ok(validate(withCharacter(doc, empty), doc).ok, name);
  const normalized = nativeTransaction(doc, {op:'normalizeLoad'}).doc;
  q.cg(1);
  q.Uu(normalized);
  const first = q.js()[0];
  q.io(first);
  const saved = q.Jc();
  q.Uu(saved);
  q.io(q.js()[0]);
  const second = q.Jc();
  const after = JSON.parse(saved['characters.v1'])[0];
  const expected = structuredClone(character);
  const common = Object.keys(branch).filter(id => character.talents[id]);
  const invalidSpec = baseline && common.length && character.spec === undefined;
  if (baseline && common.length) {
    if (invalidSpec) expected.spec = 3;
    else for (const id of common) delete expected.talents[id];
  }
  assert.deepEqual(after, expected, name + ' character fields');
  assert.deepEqual(JSON.parse(saved['account.v1']), JSON.parse(doc['account.v1']), name + ' account fields');
  for (const key of Object.keys(doc)) {
    assert.deepEqual(JSON.parse(second[key]), JSON.parse(saved[key]), name + ' repeated save');
  }
  if (invalidSpec) assert.throws(() => validate(doc, saved), e => e.field === 'character.specialization');
  else assert.ok(validate(doc, saved).ok, name);
  if (!baseline && common.length && character.spec === undefined) {
    // A shared-only build must still be able to choose any specialization.
    for (const spec of [0, 1, 2]) {
      const node = Object.values(q.It).find(n => n.job === after.job && n.row === 0 && n.branch === spec);
      const chosen = {...after, spec, talents:{...after.talents, [node.id]:1}};
      const assigned = withCharacter(second, chosen);
      assert.ok(validate(second, assigned).ok);
      q.Uu(assigned);
      q.io(q.js()[0]);
      assert.deepEqual(JSON.parse(q.Jc()['characters.v1'])[0], chosen);
    }
  }
  report.saves[name] = {before:points(character), after:points(after),
    removed:Object.entries(character.talents).filter(([id]) => !(id in after.talents)),
    specBefore:character.spec ?? null, specAfter:after.spec ?? null, accepted:!invalidSpec};
}

// Establish actual obtainability of every item/quality combination. Use one
// seeded, picked-up normal mob drop through the real native loot transaction.
// This proves availability, not how many runs a full set would take to farm.
function proveDrop(f, gear) {
  const {itemId, quality, src, tier, ilvl} = gear;
  const stage = tier === 4 ? 'niflheim' : ilvl === 37 ? 'goblin_camp' : 'pyramid';
  const key = [stage, src, itemId, quality].join('/');
  if (report.drops[key]) return;
  assert.ok(q.pt[stage].waves.some(wave => wave.pool.includes(src)), key);
  assert.ok(!q.Du(itemId) && q.qi[src].some(d => d.id === itemId && d.rate > 0), key);
  const pool = q.qi[src].filter(x => !q.Du(x.id)).map(x => [x.id, q.ry(x.id, x.rate, false)]);
  const chance = 1 - pool.reduce((p, [,rate]) => p * (1 - rate), 1);
  const weights = q.Ue.map(x => x.weight);
  for (let seed = 1; seed <= 2000000; seed++) {
    if (q.rr(seed, src, 1, 0) >= chance ||
        q.bP(q.rr(seed, src, 1, 2), pool) !== itemId ||
        q.jk(q.rr(seed, src, 1, 3), weights, 0, 0, false, 0, true) !== quality) continue;
    const run = {stage, character_id:f.character.id, dropSeed:seed, request:{}};
    const picked = nativeTransaction(f.doc,
      {op:'loot', kills:{[src]:1}, dr:{[src]:[[1], [], [0]]}}, run);
    const [item] = picked.granted.gear;
    assert.deepEqual([item.itemId, item.quality, item.tier, item.ilvl], [itemId, quality, tier, ilvl], key);
    assert.ok(JSON.parse(picked.doc['account.v1']).inventory.some(x => x.uid === item.uid));
    report.drops[key] = seed;
    return;
  }
  assert.fail('No obtainable drop found for ' + key);
}

function verifyEquipment(name, f) {
  const {character:c, doc, gearScore} = f;
  const items = JSON.parse(doc['account.v1']).inventory;
  for (const item of items) {
    assert.ok(q.Ao(c, q.Ae[item.itemId]) && q.Lo(c, item), item.uid);
    assert.equal(item.cards.length, q.ig(item.itemId, item.quality));
    if (item.refine) assert.ok(q.au(q.Ae[item.itemId]));
    proveDrop(f, item);
  }
  q.cg(1);
  q.Uu(withCharacter(doc, {...c, equipped:{}}));
  const active = q.js()[0];
  for (const [slot, uid] of Object.entries(c.equipped)) q.X5(active, uid, slot);
  assert.deepEqual(active.equipped, c.equipped, name);
  assert.equal(q.zo(active).length, items.length);
  assert.equal(q.hl(active), gearScore, name);
  q.io(active);
  assert.ok(validate(doc, q.Jc()).ok);
  assert.equal(nativeTransaction(doc, {op:'partyAdmission', char:c.id}).gs, gearScore, name);
  const stage = q._e(c.job).rank === 3 ? 'niflheim' : 'glast_heim';
  const allowed = c.job !== 'high_novice';
  assert.equal(q.Ym(active, q.We.findIndex(x => x.id === stage)).unlocked, allowed);
  const admission = nativeTransaction(doc, {op:'partyAdmission', char:c.id, stage, diff:{}, settings:{}});
  assert.equal(admission.allowed, allowed, name);
  report.equipment[name] = {gearScore, stage, allowed, pieces:items.map(x =>
    ({id:x.itemId, source:x.src, quality:x.quality, refine:x.refine ?? 0, tier:x.tier}))};
}

const boundaries = {
  base98:['lord_knight', 98, 70, 640, false], job69:['lord_knight', 99, 69, 640, false],
  ready:['lord_knight', 99, 70, 640, true], gs640:['lord_knight', 99, 70, 640, false],
  gs639:['lord_knight', 99, 70, 639, false], gs639Cleared:['lord_knight', 99, 70, 639, true],
  ninja:['ninja_master', 99, 50, 500, false], gunslinger:['gunslinger_master', 99, 50, 500, false],
  novice:['high_novice', 1, 1, 0, false],
};
for (const [name, expected] of Object.entries(boundaries)) {
  const f = fixtures[name], c = f.character;
  assert.deepEqual([c.job, c.level, c.jobLevel, f.gearScore, c.stagesCleared.includes('niflheim')], expected);
  assert.equal(f.seed, 20261212);
  assert.equal(f.configRevision, 1);
  assert.equal(c.localThirdJob, undefined);
  if (c.job === 'lord_knight') assert.equal(points(c), c.jobLevel);
  if (baseline) {
    const snapshot = phase3Fixture(c.job, {level:c.level, jobLevel:c.jobLevel, legacy:true,
      cleared:expected.at(-1), gearScore:f.gearScore});
    assert.deepEqual(snapshot, f, name + ' old build replay');
  }
  roundTrip(name, f);
  verifyEquipment(name, f);
}
const upgrade = JSON.parse(fixtures.gs639.doc['account.v1']);
upgrade.inventory.find(x => x.uid === fixtures.gs639.character.equipped.head_top).refine = 1;
assert.deepEqual(upgrade, JSON.parse(fixtures.gs640.doc['account.v1']));

// Branch 3 is common. It must neither displace any specialization nor
// silently select a nonexistent specialization for an undecided character.
for (const spec of [0, 1, 2, undefined]) {
  const f = fixtures.ready;
  const c = {...f.character, talents:{...branch}};
  if (spec === undefined) delete c.spec;
  else {
    c.spec = spec;
    const node = Object.values(q.It).find(n => n.job === c.job && n.row === 0 && n.branch === spec);
    c.talents[node.id] = 1;
  }
  roundTrip('spec-' + (spec ?? 'unset'), {doc:withCharacter(f.doc, c), character:c});
}

if (!baseline) {
  assert.equal(q.Ch('splendide'),100,'T5 item level must not follow the player-facing entry level');
  assert.equal(q.We.find(s=>s.id==='splendide').entryLevels,'99+');
  q.Uu(fixtures.gs639Cleared.doc);
  const near=q.js()[0],before=q.hl(near),tip=q.coffeeRefineTip(near,640-before);
  assert.equal(before,639);
  assert.ok(tip&&tip.gain>=1);
  assert.equal(q.hl(near),639,'preview cannot mutate inventory');
  tip.inst.refine=tip.next;
  assert.equal(q.hl(near),before+tip.gain);
  assert.equal(q.coffeeRefineTip(near,640-q.hl(near)),null);
  for (const job of predecessors) {
    const first = phase3Fixture(job, {tier:3, gearScore:600});
    const priorGear = JSON.parse(first.doc['account.v1']).inventory;
    assert.ok(priorGear.every(x => x.tier === 3 && x.quality <= 3 && (x.refine ?? 0) <= 3));
    verifyEquipment(job + '-before-Niflheim', first);
    const f = phase3Fixture(job, {tier:4});
    assert.ok(f.character.equipped.weapon);
    assert.ok(JSON.parse(f.doc['account.v1']).inventory.every(x =>
      x.tier === 4 && x.quality <= 3 && (x.refine ?? 0) <= 3));
    assert.equal(f.gearScore, 640);
    roundTrip(job, f);
    verifyEquipment(job, f);
  }
  for (const job of ['ninja_master', 'gunslinger_master', 'knight']) {
    const f = phase3Fixture(job);
    assert.ok(JSON.parse(f.doc['account.v1']).inventory.every(x =>
      x.tier === 3 && x.quality <= 3 && (x.refine ?? 0) <= 3));
    roundTrip(job + '-T3', f);
    verifyEquipment(job + '-T3', f);
  }
}
const path = baseline ? 'var/phase3-fixtures-v30.json' : 'var/phase3-fixtures.json';
mkdirSync('var', {recursive:true});
writeFileSync(path, JSON.stringify(report, null, 2) + '\n');
console.log('PASS', baseline ? 'v3.0 known regression' : 'strict Phase 3 round trips',
  Object.keys(report.saves).length, 'saves,', Object.keys(report.drops).length, 'seeded drops',
  'ready', report.saves.ready, path);
