// Phase 3, package 1. Run from the repository root after prepare-client.py.
// This is an EXP experiment. The controlled run credits every spawned enemy,
// without pretending the player survived it or cleared an MVP in one frame.
import './native-host.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as rules from '../client/build/soul_linker-JI7_ZzFw.js';
import { phase3Fixture, q, nativeTower, nativeTransaction } from './phase3-fixtures.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = file => readFileSync(resolve(root, file), 'utf8');
const data = JSON.parse(read('client/rules.json'));
mkdirSync(resolve(root, 'var'), {recursive: true});

function mapFor(name) {
  const folder = 'client/assets/maps/' + name + '/';
  const m = JSON.parse(read(folder + 'map.json'));
  const { w, h, file } = m.collision;
  const walk = { w, h, mask: new Uint8Array(readFileSync(resolve(root, folder + file))) };
  return { ...m, walk, warps:m.warps ?? [], fires:m.fires ?? [], lights:m.lights ?? [], name, ambient:null };
}
const opening = phase3Fixture('knight', {jobLevel:50});
// Install the native renderer and sprite stubs, then use the stage's collision map.
const combat = process.argv.includes('--combat');
if (combat) {
  const manifest = JSON.parse(read('client/assets/manifest.json'));
  const sheets = Object.fromEntries(Object.entries(manifest.sprites).map(([id,file]) => [id,JSON.parse(read('client/assets/' + file))]));
  const effects = {strs:Object.fromEntries(Object.entries(manifest.str ?? {}).map(([id,file]) => [id,JSON.parse(read('client/assets/' + file))])),
    fxTextures:Object.keys(manifest.fxTextures ?? {})};
  nativeTower(opening.doc, opening.character.id, opening.seed, mapFor('endless'), 1, sheets, effects).destroy();
} else nativeTower(opening.doc, opening.character.id, opening.seed, mapFor('endless')).destroy();
q.re.maps.set('geffen_field', mapFor('geffen_field'));

function load(doc, id) {
  q.cg(1);
  q.Uu(doc);
  const c = q.js().find(x => x.id === id);
  assert.ok(c);
  return c;
}

function stageRun(stage, c, seed) {
  q.hm(q.lq());
  q.sw(seed);
  const events = new Proxy({}, {get: (target, key) => target[key] ?? (() => {})});
  const app = {renderer:events, stage:new q.be, canvas:document.createElement('canvas'),
    ticker:{add(){},remove(){}}, screen:{width:390,height:844}};
  const g = new q.Is(app, q.Oc(c), {}, q.yg(c), events, stage);
  // The normal game step initializes the flow map before calling spawn().
  g.walk.updateFlow(g.player.x, g.player.y);
  g.setDifficulty({...q.An});
  g.charExp = new q.Iw(c, {...g.script, count:1});
  return g;
}

function spawnTrace(stage, c, seed) {
  const g = stageRun(stage, c, seed);
  const kills = [];
  try {
    const frames = Math.round(g.script.runLength / q.Is.STEP);
    for (let frame = 1; frame <= frames; frame++) {
      g.time = frame * q.Is.STEP;
      g.spawn(q.Is.STEP);
      for (const mob of g.enemies) {
        const {def, elite} = mob;
        kills.push({id:def.id, boss:def.boss, elite, level:mob.level ?? def.level,
          exp:(mob.exp ?? def.exp) * (elite ? 5 : 1)});
        g.payKill(mob);
        mob.view.removeFromParent();
      }
      g.enemies.length = 0;
    }
    assert.equal(g.kills, kills.length);
    assert.equal(g.nextBoss, g.script.bosses.length);
    return {stage, seed, kills, base:g.charExp.base, job:g.charExp.job};
  } finally {
    g.destroy();
  }
}

const seeds = [opening.seed, opening.seed + 1, opening.seed + 2];
const median = values => [...values].sort((a,b) => a-b)[Math.floor(values.length/2)];
const oldTotal = costs(q.Zr, 1, 99);
const newTotal = costs(q.Zr, 99, 150);
assert.equal(oldTotal, 2_511_358_114);
assert.equal(newTotal, 2_550_000_000);
const extended = ['ninja_master', 'gunslinger_master'];
const glast = 'glast_heim', nifl = 'niflheim';
const stages = {
  [glast]: {job:extended[0], floor:60, gradual:.76, fast:1.04},
  [nifl]: {job:'lord_knight', floor:70, gradual:.59, fast:.96},
};
const prototype = {mobLv:100, mobExp:275, jobExp:.001, jobCap:50};
const report = {seeds, oldTotal, newTotal, stages, prototype, gates:{}, traces:[],
  jobChecks:[], jobRoutes:[], catchup:[], nominal:[], t5:[]};

function costs(cost, from, to) {
  let sum = 0;
  for (let lv = from; lv < to; lv++) sum += cost(lv);
  return sum;
}

function equipped(stage, job, options) {
  const f = phase3Fixture(job, options);
  const c = load(f.doc, f.character.id);
  const idx = q.We.findIndex(s => s.id === stage);
  const gate = q.Ym(c, idx);
  assert.equal(gate.unlocked, true, job + ' on ' + stage);
  assert.equal(q.hl(c), f.gearScore);
  assert.equal(c.jobLevel, f.character.jobLevel);
  assert.equal(c.level, f.character.level);
  assert.ok(c.equipped.weapon);
  const gear = Object.fromEntries(Object.entries(c.equipped).map(([slot, uid]) => {
    const item = c.inventory.find(g => g.uid === uid);
    return [slot, item.itemId];
  }));
  report.gates[job] = {stage, gsMin:q.We[idx].gsMin, prerequisite:gate.needMvp.mvp.id,
    gearScore:f.gearScore, gear, configRevision:f.configRevision};
  return c;
}

// Settle through Rw and reload the persisted document. The summary's raw Job
// number can exceed the amount credited, especially at Job cap.
function settle(c, trace, xp) {
  const {stage, kills} = trace;
  const time = trace.time ?? q.pt[stage].runLength;
  const {level, exp, jobLevel, jobExp} = c;
  q.Rw(c, {stage, time, level:trace.level ?? 1, win:trace.win ?? true,
    kills:Array.isArray(kills) ? kills.length : kills, loot:[], cards:[], eggs:[],
    baseExp:xp.base, jobExp:xp.job, mvps:trace.mvps ?? kills.filter(k => k.boss === 'mvp').map(k => k.id)});
  const after = load(q.Jc(), c.id);
  for (const key of ['level','exp','jobLevel','jobExp']) assert.equal(after[key], c[key]);
  const base = costs(q.Zr, level, after.level) + after.exp - exp;
  const job = costs(q.xh, jobLevel, after.jobLevel) + after.jobExp - jobExp;
  assert.equal(base, Math.min(Math.round(xp.base), costs(q.Zr, level, xp.baseMax) - exp));
  assert.equal(job, Math.min(Math.round(xp.job), costs(q.xh, jobLevel, xp.jobMax) - jobExp));
  return {base, job, basePerMin:Math.round(base*60/time), jobPerMin:Math.round(job*60/time),
    endBase:after.level, endJob:after.jobLevel, endJobExp:after.jobExp};
}

// Reuse the exact same seeded order for all jobs so differences in damage,
// movement or random selection cannot hide a regression in level penalties.
function replay(c, trace, settings, mode) {
  const xp = new q.Iw(c, {...settings, count:1});
  const parts = {normal:0, mini:0, mvp:0};
  for (const kill of trace.kills) {
    const before = xp.base;
    if (kill.boss) xp.kill(xp.level, kill.exp);
    else if (mode) {
      const rewardLevel = mode === 'B' ? Math.max(settings.mobLv, xp.level) : settings.mobLv;
      xp.kill(rewardLevel, kill.exp * settings.mobExp / q.pt[trace.stage].mobExp);
    } else xp.kill(kill.level, kill.exp);
    parts[kill.boss ?? 'normal'] += xp.base - before;
  }
  for (const key in parts) parts[key] = Math.round(parts[key]);
  return {xp, parts};
}

const traces = {};
for (const [stage, {job}] of Object.entries(stages)) {
  traces[stage] = seeds.map(seed => {
    const c = equipped(stage, job, {level:stage === glast ? 99 : 98});
    const t = spawnTrace(stage, c, seed);
    const {xp} = replay(c, t, q.pt[stage]);
    assert.equal(xp.base, t.base);
    assert.equal(xp.job, t.job);
    report.traces.push({stage, seed, kills:t.kills.length, seconds:q.pt[stage].runLength,
      elites:t.kills.filter(k => k.elite).length, ...settle(c, t, xp)});
    return t;
  });
}

// Sample three out of every five normal kills in order, keeping all timed
// bosses. This reduces the credit only, without changing the spawn process.
function reduced(trace) {
  let n = 0;
  return {...trace, kills:trace.kills.filter(k => k.boss || n++ % 5 < 3)};
}

report.baseChecks = [];
for (const [stage, {floor, fast}] of Object.entries(stages)) {
  const stageRules = q.pt[stage];
  assert.equal(stageRules.mobLv, floor);
  assert.equal(stageRules.baseCatchup.exponent, fast);
  const previous = {...stageRules, baseCatchup:undefined};
  for (const job of stage === glast ? extended : ['lord_knight']) {
    for (const t of traces[stage]) for (const supply of [100,60]) {
      const trace = supply === 100 ? t : reduced(t);
      const c = equipped(stage, job, {level:98});
      const old = replay(c, trace, previous).xp;
      const actual = replay(c, trace, stageRules).xp;
      assert.equal(actual.job, old.job);
      const factor = (q.Zr(98) / q.Zr(floor)) ** fast;
      const expected = trace.kills.reduce((sum,k) => sum + k.exp*(k.boss ? 1 : factor), 0);
      assert.equal(Math.round(actual.base), Math.round(expected));
      const paid = settle(c, trace, actual);
      report.baseChecks.push({stage, classId:job, seed:t.seed, supply, kills:trace.kills.length,
        oldBase:Math.round(old.base), ...paid, runsTo99:Math.ceil(q.Zr(98) / paid.base)});
    }
  }
}

for (const job of [...extended, 'knight']) {
  for (const start of job === 'knight' ? [50] : [50,60,69]) {
    for (const t of traces[glast]) {
      const c = equipped(glast, job, {level:99, jobLevel:start});
      const {xp} = replay(c, t, q.pt[glast]);
      const {xp:old} = replay(c, t, {...q.pt[glast], jobCaps:undefined});
      const paid = settle(c, t, xp);
      assert.equal(xp.jobCap, job === 'knight' ? 50 : 70);
      if (job === 'knight') assert.equal(paid.job, 0);
      else assert.ok(paid.job > 0);
      report.jobChecks.push({classId:job, start, seed:t.seed, legacyMapWithRaisedCap:Math.round(old.job),
        ...paid, runsToNext:paid.job ? Math.ceil(q.xh(start) / paid.job) : null});
    }
  }
  if (job === 'knight') continue;
  // Carry actual remainders from one saved settlement to the next.
  for (const supply of [100,60]) {
    const glastRuns = supply === 100 ? traces[glast] : traces[glast].map(reduced);
    let current = equipped(glast, job, {level:99, jobLevel:50});
    let runs = 0, credited = 0;
    while (current.jobLevel < 70) {
      const trace = glastRuns[runs % glastRuns.length];
      const {xp} = replay(current, trace, q.pt[glast]);
      const paid = settle(current, trace, xp);
      credited += paid.job;
      runs++;
      assert.ok(paid.job > 0 && runs <= 100);
      current = q.js().find(x => x.id === current.id);
    }
    assert.equal(credited, costs(q.xh, 50, 70));
    report.jobRoutes.push({job, supply, runs, credited, minutes:runs*q.pt[glast].runLength/60});
  }
}

// Model ordinary Base only. The two power curves grow with the unchanged
// level costs. Each level uses the three-seed mean supply and retains the
// fractional run. These are expected times, not integer replay milestones.
for (const [stage, {floor, gradual, fast}] of Object.entries(stages)) {
  const totals = {normal:0, bosses:0};
  for (const t of traces[stage]) for (const k of t.kills)
    totals[k.boss ? 'bosses' : 'normal'] += k.exp / seeds.length;
  for (const [variant, exponent] of Object.entries({legacy:null, sync:0, gradual, fast})) {
    let equivalents = 0;
    const milestones = {};
    for (let level = floor; level < 99; level++) {
      const scale = exponent === null ? q.eb(level, floor) : (q.Zr(level)/q.Zr(floor)) ** exponent;
      const payout = totals.normal * scale + totals.bosses;
      const count = q.Zr(level) / payout;
      equivalents += count;
      if ([floor, floor+1, floor+7, 70, 80, 90, 98].includes(level)) {
        milestones[level] = {payout:Math.round(payout), runs:+count.toFixed(2)};
      }
    }
    report.catchup.push({stage, variant, from:floor, runs:Math.ceil(equivalents),
      hours:+(equivalents*q.pt[stage].runLength/3600).toFixed(1), milestones});
    if (variant === 'fast') assert.ok(milestones[98].runs >= 6 && milestones[98].runs <= 8);
    if (variant === 'gradual') assert.ok(milestones[98].runs >= 16 && milestones[98].runs <= 20);
  }
}

// Match test-stage-exp's nominal reference (uniform pool * rate * duration).
// The native spawner above also mixes pools and adds hordes and elites.
function nominal(level, mode) {
  const st = data.stages[nifl], settings = mode ? prototype : st;
  const parts = {normal:0, mini:0, mvp:0};
  const lv = mode === 'B' ? Math.max(level, settings.mobLv) : settings.mobLv;
  for (const w of st.waves) for (const id of w.pool) {
    const m = data.monsters[id];
    assert.ok(!m.boss);
    parts.normal += (w.to-w.from) * w.perSecond / w.pool.length * m.exp * settings.mobExp * q.eb(level, lv);
  }
  for (const b of st.bosses) {
    const mob = data.monsters[b.id];
    parts[mob.boss] += mob.exp;
  }
  const base = Math.round(parts.normal + parts.mini + parts.mvp);
  const job = mode ? Math.round(base * q.NL * settings.jobExp) : null;
  const result = {level, mode:mode ?? 'Niflheim', ...parts, normal:Math.round(parts.normal), base, job};
  report.nominal.push(result);
  return result;
}
assert.equal(nominal(61).base, 2_304_250);
assert.equal(nominal(99).base, 29_161);

// T5 has no live stage or real third job in this package. Register a rank-4
// test job in this process only and use the Niflheim trace as a stand-in.
const third = 'phase3_exp_study';
rules.cd.push({...rules.j('lord_knight'), id:third, base:'lord_knight', rank:4});
for (const level of [99,107,125,149]) {
  const a = nominal(level, 'A'), b = nominal(level, 'B');
  assert.equal(a.normal, Math.round(b.normal*q.eb(level, 100)));
  assert.equal(a.mini + a.mvp, 6_180);
  assert.ok(b.base >= 11_500_000 && b.base <= 16_100_000);
  for (const mode of ['A','B','B60']) for (const t of traces[nifl]) {
    const trace = mode === 'B60' ? reduced(t) : t;
    const f = phase3Fixture('lord_knight', {cleared:true});
    const candidate = {...f.character, level, jobLevel:1, talents:{}, job:third};
    const c = load({...f.doc, 'characters.v1':JSON.stringify([candidate])}, candidate.id);
    const {xp, parts} = replay(c, trace, prototype, mode[0]);
    const paid = settle(c, trace, xp);
    assert.equal(parts.mini, 1_180);
    assert.equal(parts.mvp, 5_000);
    assert.equal(paid.base, parts.normal + parts.mini + parts.mvp);
    if (mode === 'B') {
      assert.ok(paid.base >= 11_500_000 && paid.base <= 16_100_000);
      assert.ok(paid.job > 0 && paid.endJob < 50);
    }
    report.t5.push({mode, level, seed:trace.seed, ...parts, ...paid,
      runsToNext:Math.ceil(q.Zr(level)/paid.base)});
  }
}
function summarizeT5(mode) {
  const payouts = report.t5.filter(t => t.mode === mode && t.level === 99);
  const medianBase = median(payouts.map(t => t.base));
  const medianJob = median(payouts.map(t => t.job));
  return {medianBase, medianJob, runsTo150:Math.ceil(newTotal/medianBase),
    runsToJob50:Math.ceil(costs(q.xh,1,50)/medianJob)};
}
report.t5Route = {full:summarizeT5('B'), reduced:summarizeT5('B60')};
// Optional full-tick calibration. Use legal, mostly spent stats and one tree
// per job. The controller runs a fixed circle and takes the leftmost choice.
// This is a reproducible survival probe, not an estimate of human clear rates.
function runBattle(job, stage, seed, level, jobLevel) {
  const c = equipped(stage, job, {level, jobLevel});
  c.stats = job === 'gunslinger_master' ? {str:1, agi:61, vit:70, int:1, dex:85, luk:43}
      : job === 'ninja_master' ? {str:55, agi:40, vit:70, int:50, dex:60, luk:20}
      : {str:75, agi:50, vit:70, int:1, dex:60, luk:20};
  assert.ok(rules.cr(level,c.stats) >= 0);
  for (const id of [rules.j(job).base, job]) {
    const nodes = Object.values(q.It).filter(n => n.job === id && n.branch === 0 &&
      (!n.path || n.path.endsWith('.a'))).sort((a,b) => a.row-b.row);
    for (const n of nodes) while (rules.w(n,job,jobLevel,c.talents,0))
      c.talents[n.id] = (c.talents[n.id] ?? 0) + 1;
  }
  const before = q.Jc();
  q.io(c);
  assert.ok(nativeTransaction(before, {op:'secondJobsValidate', next:q.Jc(), growth:true}).ok);
  const g = stageRun(stage, c, seed);
  g.updateLootLabels = () => {}; // headless DOM lacks label layout
  assert.equal(g.god, false);
  let win = false;
  Object.assign(g.events, {
    onLevelUp:choices => g.choose(choices[0]),
    onChest:choices => g.chooseChest(choices[0]),
    onSkillDeity:skills => g.chooseSkillDeity(skills[0]),
    onDrop:() => { g.state = 'playing'; },
    onRoulette:(_, done) => done(),
    onGameOver:won => win = won,
  });
  const origin = {x:g.player.x, y:g.player.y};
  const limit = Math.ceil((g.script.runLength+180) / q.Is.STEP);
  try {
    for (let i = 0; i < limit && g.state !== 'over'; i++) {
      const angle = g.time * 1.2;
      const dx = origin.x + Math.cos(angle)*120 - g.player.x;
      const dy = origin.y + Math.sin(angle)*120 - g.player.y;
      const length = Math.max(1, Math.hypot(dx,dy));
      g.touchMove = {x:dx/length, y:dy/length};
      g.tick(q.Is.STEP);
    }
    assert.equal(g.state, 'over');
    const run = {stage, win, time:g.time, level:g.level, kills:g.kills, mvps:g.mvpsKilled};
    const paid = settle(c, run, g.charExp);
    return {classId:job, stage, seed, level, jobLevel, seconds:+g.time.toFixed(2), win, kills:g.kills,
      bossKills:g.bossKills, slots:[...g.slots], runLevel:g.level, ...paid};
  } finally {
    g.destroy();
  }
}
if (combat) {
  report.combat = [];
  for (const job of [...extended,'knight','lord_knight']) {
    for (const jobLevel of extended.includes(job) ? [50,60,69] : [job === 'knight' ? 50 : 70]) {
      const lord = job === 'lord_knight';
      const sample = runBattle(job, lord ? nifl : glast, seeds[0], lord ? 98 : 99, jobLevel);
      report.combat.push(sample);
      console.log('Battle', JSON.stringify(sample));
    }
  }
}

const result = resolve(root, combat ? 'var/phase3-exp-combat.json' : 'var/phase3-exp-study.json');
writeFileSync(result, JSON.stringify(report, null, 2) + '\n');
console.log('Phase 3 EXP study', result);
console.table(report.jobRoutes);
console.table(report.catchup.map(({stage, variant, runs, hours, milestones}) =>
  ({stage, variant, runs, hours, payout98:milestones[98].payout, runs98:milestones[98].runs})));
console.table(report.nominal);
console.log('T5 B at median supply', report.t5Route);
