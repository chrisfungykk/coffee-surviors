// Run after prepare-client.py. Exercise the shipped migration, per-kill,
// settlement, and reload paths with a registered third job.
import './native-host.mjs';
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync, mkdirSync, unlinkSync} from 'node:fs';
import * as rules from '../client/build/soul_linker-JI7_ZzFw.js';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const native = read('native-engine.mjs').replaceAll('"./client/build/', '"../client/build/');
const browser = read('client/build/main-B5fPZH1M.js');
mkdirSync(new URL('../var/', import.meta.url), {recursive: true});
const file = new URL('../var/phase3-progression-' + process.pid + '.mjs', import.meta.url);
writeFileSync(file, native + '\nexport {Iw,Rw,OI,js,Uu,cg,Jc,Wi,pt,FA};\n');
let engine;
try { engine = await import(file); }
finally { unlinkSync(file); }
const {Iw, Rw, OI, js, Uu, cg, Jc, Wi, pt, nativeTransaction} = engine;
const {coffeeBaseCap, ck: baseCost, cn: jobCost, cE: jobFactor} = rules;
const mirror = JSON.parse(read('client/rules.json')).stages;
const expanded = ['ninja_master', 'gunslinger_master'];
const third = 'rune_knight';
assert.equal(rules.j(third).rank, 4);

function character(job, level, jobLevel = 1) {
  const path = rules.j(job).third;
  return {
    ...OI(job, false), id: 'progression', slot: 0, job, level, jobLevel, name: 'XP',
    ...(path && {localThirdJob:{version:1,source:path.source,job,baseLevel:99,baseJobLevel:70,at:1}}),
    look: {gender:path?.gender || 'm', hair:0, hairColor:0, cloth:0}, starterGiven: true,
    record: {runs:0, wins:0, bestTime:0, bestLevel:0, bestKills:0, totalKills:0},
    stagesCleared: [], mvpsDefeated: [],
  };
}
function doc(c) {
  return {
    'characters.v1': JSON.stringify([c]),
    'account.v1': JSON.stringify({inventory:[], cards:{}, kafra:0, materials:{}, unlocks:[]}),
  };
}
function validate(old, next) {
  return nativeTransaction(doc(old), {op:'secondJobsValidate', next:doc(next), growth:true, growthChar:old.id});
}
function load(current) {
  cg(1);
  Uu(current);
  const [c] = js();
  assert.equal(c.id, 'progression');
  return c;
}
const progress = c => [c.level, c.exp, c.jobLevel, c.jobExp];
function settle(c, xp, stage) {
  const current = load(doc(c));
  const result = Rw(current, {
    stage, win:true, time:600, level:1, kills:1, loot:[], cards:[], eggs:[],
    baseExp:xp.base, jobExp:xp.job,
  });
  const saved = Jc();
  assert.deepEqual(progress(current), progress(JSON.parse(saved['characters.v1'])[0]));
  const after = load(saved);
  assert.deepEqual(progress(after), progress(current));
  assert.equal(result.newLevel, after.level);
  assert.equal(result.newJobLevel, after.jobLevel);
  assert.ok(validate(c, after).ok);
  return after;
}

assert.equal(rules.ci, 150);
assert.equal(rules.cx, 99, 'six stat caps are independent from Base Level');
let oldTotal = 0, newTotal = 0;
for (let level = 1; level < 99; level++) {
  assert.equal(baseCost(level), Math.round(30 * level ** 2 * 1.07 ** level));
  oldTotal += baseCost(level);
}
for (let level = 99; level < 150; level++) {
  assert.equal(baseCost(level), 25_000_000 + 1_000_000 * (level - 99));
  newTotal += baseCost(level);
}
assert.equal(oldTotal, 2_511_358_114);
assert.equal(newTotal, 2_550_000_000);
assert.equal(baseCost(150), 0);

for (const {id, rank} of rules.cd) {
  const c = character(id, 99);
  assert.equal(coffeeBaseCap(c), rank === 4 ? 150 : 99, id);
  assert.equal(Wi(id), rank === 3 || expanded.includes(id) ? 70 : 50, id);
}
assert.equal(coffeeBaseCap({job:'knight', rank:4, localThirdJob:{}}), 99);
assert.deepEqual(pt.glast_heim.jobCaps, mirror.glast_heim.jobCaps);
assert.equal(pt.glast_heim.jobCap, 50);
assert.match(browser, /new Iw\(a,\{jobCap:m.jobCap,jobCaps:m.jobCaps,baseCatchup:m.baseCatchup,mobLv:m.mobLv,/);
assert.match(browser, /s.level>=coffeeBaseCap\(s\)/);
assert.match(browser, /t.level>=coffeeBaseCap\(t\)/);

for (const [start, balance, earned, end, carry] of [
  [98, 0, baseCost(98), 99, 0],
  [99, 0, 24_999_999, 99, 24_999_999],
  [99, 1, 24_999_999, 100, 0],
  [99, 0, 25_000_000, 100, 0],
  [99, 0, 51_000_003, 101, 3],
  [99, 0, newTotal, 150, 0],
  [149, 0, 74_999_999, 149, 74_999_999],
  [149, 0, 75_000_000, 150, 0],
  [150, 0, 75_000_000, 150, 0],
]) {
  const c = {...character(start < 99 ? 'lord_knight' : third, start), exp:balance};
  const xp = new Iw(c);
  xp.kill(start, earned);
  assert.deepEqual([xp.level, xp.exp], [end, carry]);
  assert.deepEqual(progress(settle(c, xp, 'niflheim')), progress(xp));
}

for (const job of ['mage', 'knight', 'lord_knight', 'high_novice', ...expanded]) {
  const c = character(job, 99, Wi(job));
  const xp = new Iw(c, pt.glast_heim);
  xp.kill(99, newTotal);
  assert.deepEqual(progress(xp), [99, 0, Wi(job), 0]);
  assert.deepEqual(progress(settle(c, xp, 'glast_heim')), progress(xp));
  assert.throws(() => validate(c, {...c, level:100}), /bad/);
}
const max = character(third, 150, 50);
assert.throws(() => validate(max, {...max, level:151}), /bad/);
assert.throws(() => validate(max, {...max, jobLevel:51}), /bad/);

for (const job of expanded) {
  for (const jobLevel of [50, 60, 69]) {
    const c = character(job, 99, jobLevel);
    const xp = new Iw(c, pt.glast_heim);
    assert.equal(xp.jobCap, 70);
    assert.equal(new Iw(c, pt.pyramid).jobCap, 50);
    xp.kill(99, 1000);
    assert.equal(xp.job, 1000 * jobFactor * pt.glast_heim.jobExp);
    assert.equal(settle(c, xp, 'glast_heim').jobExp, Math.round(xp.job));
    xp.kill(99, Math.ceil(jobCost(jobLevel) / (jobFactor * pt.glast_heim.jobExp)));
    const after = settle(c, xp, 'glast_heim');
    assert.equal(after.jobLevel, jobLevel + 1);
    assert.equal(after.jobExp, jobLevel === 69 ? 0 : Math.round(xp.job) - jobCost(jobLevel));
  }
  const c = character(job, 99, 70);
  assert.throws(() => validate(c, {...c, jobLevel:71}), /bad/);
}
for (const job of ['knight', 'lord_knight', 'soul_linker', 'star_gladiator']) {
  const c = character(job, 99, 50);
  const xp = new Iw(c, pt.glast_heim);
  assert.equal(xp.jobCap, 50);
  xp.kill(99, 1000);
  assert.equal(xp.job, 1000 * jobFactor * pt.glast_heim.jobExp * .1);
  if (job !== 'lord_knight') {
    assert.equal(xp.jobExp, 0);
    assert.throws(() => validate(c, {...c, jobLevel:51}), /bad/);
  }
}

// Reward-only changes use the ordinary monster's level band. No boost for
// minibosses, MVPs, other classes, or characters that have reached 99.
for (const [stage, jobs, exponent] of [
  ['glast_heim', expanded, 1.04],
  ['niflheim', ['lord_knight', 'whitesmith'], .96],
]) {
  const script = pt[stage], band = script.mobLv;
  assert.deepEqual(script.baseCatchup, mirror[stage].baseCatchup);
  for (const job of [...expanded, 'lord_knight', 'whitesmith', 'knight', third]) {
    for (const level of [band - 1, band, band + 1, 89, 98, 99]) {
      const c = character(job, level, 50);
      const live = new Iw(c, script);
      const control = new Iw(c, {...script, baseCatchup:undefined});
      live.kill(band, 1000);
      control.kill(band, 1000);
      const eligible = jobs.includes(job) && level > band && level < 99;
      assert.equal(live.base, eligible ? 1000 * (baseCost(level) / baseCost(band)) ** exponent : control.base);
      assert.equal(live.job, control.job, 'Base catch-up must never multiply Job EXP');
      const boss = new Iw(c, script);
      boss.kill(level, 1000);
      assert.equal(boss.base, 1000);
    }
  }

  // Run snapshots carry gross EXP totals and the current Base progress.
  // Restoring a pre-patch snapshot must not re-price its earlier kills.
  const c = character(jobs[0], 90, 50);
  const old = new Iw(c, {...script, baseCatchup:undefined});
  old.kill(band, 1200);
  const {base, job, level, exp} = old;
  const resumed = Object.assign(new Iw(c, script), {base, job, level, exp});
  const fresh = new Iw(c, script);
  resumed.kill(band, 1200);
  fresh.kill(band, 1200);
  assert.equal(resumed.base, base + fresh.base);
  assert.equal(resumed.job, job + fresh.job);
  const after = settle(c, resumed, stage);
  assert.equal(after.exp, Math.round(base + fresh.base));
  assert.equal(after.jobExp, Math.round(job + fresh.job));
}

const expandedCharacter = character('ninja_master', 90, 50);
const normal = new Iw(expandedCharacter, pt.glast_heim);
for (const jobCap of [50, 64]) {
  engine.configureTalents({stageRules:{glast_heim:{jobCap, jobExp:2, charExp:.5}}});
  const adjusted = new Iw(expandedCharacter, pt.glast_heim);
  assert.equal(adjusted.jobCap, jobCap);
  assert.equal(adjusted.jobMult, 2);
  assert.equal(adjusted.baseMult, .5);
  assert.equal(adjusted.jobMax, 70);
  assert.equal(normal.jobCap, 70, 'active runs retain their original threshold');
}
engine.configureTalents({stageRules:{}});
const restored = new Iw(expandedCharacter, pt.glast_heim);
assert.equal(restored.jobCap, 70);
assert.equal(restored.jobMult, normal.jobMult);
assert.equal(restored.baseMult, normal.baseMult);

const manifest = JSON.parse(read('client/assets/manifest.json'));
const catalog = JSON.parse(read('admin/talents.json'));
// Use the renderer's real body and equipment lookup. Native battle stubs
// alone cannot detect a roster portrait failing before the player can start.
rules.cL.manifest = manifest;
assert.equal(rules.bO('lord_knight_peco'), 'knight_peco');
assert.equal(rules.bO('paladin'), 'paladin');
assert.equal(rules.bO('ninja_master'), 'ninja');
assert.equal(rules.bO('gunslinger_master'), 'gunslinger');
for (const entry of catalog.jobs) {
  for (const gender of ['m', 'f']) {
    const body = rules.gE(entry.id, gender);
    assert.ok(body?.json, entry.id + '/' + gender);
    const sprite = JSON.parse(read('client/assets/' + body.json));
    assert.ok(sprite.frames.length > 0);
    for (const pose of ['idle', 'walk', 'attack', 'cast', 'hurt', 'dead'])
      assert.ok(sprite.actions[pose], entry.id + '/' + gender + '/' + pose);
    const base = new URL('../client/assets/' + body.json, import.meta.url);
    for (const asset of [sprite.image, sprite.palette])
      assert.equal(readFileSync(new URL(asset, base)).toString('hex', 0, 8), '89504e470d0a1a0a');
  }
  assert.equal(entry.jobLevelCap, Wi(entry.id));
  assert.equal(entry.baseLevelCap, coffeeBaseCap({job:entry.id}));
  assert.ok(manifest.icons[entry.icon], entry.id);
}

const trans = character('lord_knight', 99, 70);
const common = 'lord_knight.3.aura_blade', chosen = 'lord_knight.0.p0';
const mixed = {...trans, spec:0, talents:{[common]:1, [chosen]:1}};
for (const spec of [-1, 0, 1, 2]) {
  assert.ok(rules.w(rules.d[common], trans.job, 70, {}, spec));
  assert.equal(rules.w(rules.d[chosen], trans.job, 70, {[common]:1}, spec), spec === 0);
}
assert.ok(validate(trans, mixed).ok);
assert.deepEqual(load(doc(mixed)).talents, mixed.talents);
const commonOnly = load(doc({...trans, talents:{[common]:1}}));
assert.equal(commonOnly.spec, undefined, 'common skills never select a specialization');
assert.deepEqual(commonOnly.talents, {[common]:1});
for (const c of [mixed, commonOnly]) {
  const panel = engine.FA(c, 3).split('tree-col t3').at(-1);
  assert.ok(panel.includes(common));
  assert.doesNotMatch(panel, /off-spec|spec-choose|spec-lock|spec-pick/);
}
const funded = doc(mixed);
const reset = {op:'secondSpecReset', char:mixed.id};
assert.throws(() => nativeTransaction(funded, reset), /missing/);
funded['account.v1'] = JSON.stringify({...JSON.parse(funded['account.v1']), kafra:250});
const resetDoc = nativeTransaction(funded, reset).doc;
assert.equal(JSON.parse(resetDoc['account.v1']).kafra, 50);
const afterReset = load(resetDoc);
assert.equal(afterReset.spec, undefined);
assert.deepEqual(afterReset.talents, {[common]:1});
assert.throws(() => nativeTransaction(resetDoc, reset), /missing/);

// Boot the actual standalone planner in a DOM stub. This checks generated
// markup and language changes only, not browser rendering or touch input.
const elements = {}, handlers = {};
let focused;
document.getElementById = id => elements[id] ??= {focus(){focused=id},scrollIntoView(){}};
document.querySelector = () => null;
document.addEventListener = (type, fn) => { handlers[type]=fn; };
window.addEventListener = (type, fn) => { handlers[type]=fn; };
globalThis.fetch = async url => ({json:async () => url.includes('manifest') ? manifest : {settings:{}}});
location.hash = '#ninja_master';
globalThis.history = {replaceState(){}};
await import('../client/build/talents-C3qgea03.js');
await new Promise(resolve => setImmediate(resolve));
for (const lang of ['en', 'zh-TW']) {
  rules.s({lang});
  for (const job of [...expanded, 'knight', 'lord_knight']) {
    location.hash = '#' + job;
    handlers.hashchange();
    assert.equal(focused,'job');
    const html = elements.job.innerHTML;
    assert.ok(html.includes('0/' + Wi(job)), job);
    assert.ok(html.includes('assets/' + manifest.icons[catalog.jobs.find(j => j.id === job).icon]));
    if (expanded.includes(job)) assert.ok(html.includes(lang === 'en' ? 'Glast Heim' : '古城'));
  }
}
const click=dataset=>handlers.click({target:{closest:selector=>selector==='button'?{dataset}:null}});
for (const [i,id] of [common, chosen, common].entries()) {
  click({t:id});
  assert.ok(elements.job.innerHTML.includes(i+'/70'), 'inspection is free');
  assert.ok(elements.tip.innerHTML.includes('data-change="1"'));
  click({change:'1'});
}
assert.ok(elements.job.innerHTML.includes('3/70'), 'planner honors both common and chosen branches');
const key=(key,repeat=false)=>handlers.keydown({target:{closest:()=>({dataset:{t:common}})},key,repeat,preventDefault(){}});
key('-');
assert.ok(elements.job.innerHTML.includes('2/70'));
key('+',true);
assert.ok(elements.job.innerHTML.includes('2/70'),'held keys do not overspend');
key('+');
assert.ok(elements.job.innerHTML.includes('3/70'));
click({job:'rune_knight'});
assert.ok(elements.job.innerHTML.includes('0/50'));
assert.ok(elements.job.innerHTML.includes('data-job="lord_knight"'));
click({job:'lord_knight'});
assert.ok(elements.job.innerHTML.includes('3/70'));
console.log('PASS Phase 3 progression', {oldTotal, newTotal, expanded, rank4: third});
