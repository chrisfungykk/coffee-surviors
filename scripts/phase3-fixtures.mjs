// Synthetic v3.0 saves. Frozen snapshots deliberately do not depend on the
// current build. The EXP study also uses fitted loadouts from the live engine.
import './native-host.mjs';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync, writeFileSync, unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const baseline = process.argv.includes('--baseline');
const dirFlag = process.argv.indexOf('--engine-dir');
const engineDir = baseline ? resolve(root, dirFlag < 0 ? 'var/phase3-baseline' : process.argv[dirFlag + 1]) : root;
const buildUrl = pathToFileURL(resolve(engineDir, 'client/build')).href;
const qaFile = resolve(tmpdir(), 'phase3-fixture-engine-' + randomUUID() + '.mjs');
// Probe the generated build in isolation, without modifying its exports.
const source = readFileSync(resolve(engineDir, 'native-engine.mjs'), 'utf8')
  .replaceAll('"./client/build/', '"' + buildUrl + '/');
writeFileSync(qaFile, source + `
export const fixtureQA={
  ${baseline?'':'coffeeRefineTip,'}
  cg,Uu,js,io,Jc,It,Ao,Lo,Vo,zo,X5,Xo,hl,We,Ym,Ch,ig,Du,Sh,rr,qi,Ae,pt,_e,au,ry,Ue,jk,bP,
  Is,Iw,Rw,Oc,yg,be,re,Wi,sw,An,hm,lq,Zr,xh,eb,NL,Xe,Fr,iy,ub,W5,dg,$n
};
`, {flag:'wx'});
export const {fixtureQA:q, nativeTransaction, nativeTower, configureTalents} = await import(pathToFileURL(qaFile))
  .finally(() => unlinkSync(qaFile));
const dataFile = resolve(root, 'scripts/fixtures/phase3/legacy.json');
const seed = 20261212;
const configRevision = 1;
const equipment = {
  head_top:[2264, 'munak'], head_mid:[2212, 'zombie'], armor:[2305, 'munak'],
  garment:[2504, 'sohee'], shoes:[2404, 'munak'], acc1:[2608, 'zombie'],
  acc2:[2609, 'skeleton'], shield:[2107, 'horong'],
};
const weapons = {
  knight:[1152, 'orc_skeleton'], lord_knight:[1152, 'orc_skeleton'],
  paladin:[1104, 'pirate_skel'], high_wizard:[1216, 'skel_soldier'],
  professor:[1550, 'munak'], sniper:[1708, 'skel_archer'],
  clown:[1708, 'skel_archer'], gypsy:[1708, 'skel_archer'],
  whitesmith:[1351, 'horong'], creator:[1309, 'orc_skeleton'],
  high_priest:[1550, 'munak'], champion:[1805, 'bon_gun'],
  assassin_cross:[1254, 'skel_soldier'], stalker:[1216, 'skel_soldier'],
  ninja_master:[13301, 'skel_archer'], gunslinger_master:[13151, 'horong'],
};
export const predecessors = Object.keys(weapons).filter(job => job !== 'knight');

// A drop is sampled from the genuine system affix generator. Its random draw
// uses a local seed and never advances the combat RNG.
function draw(job, slot, itemId, src, quality, tier, ilvl, sample) {
  const uid = 'p3-' + job + '-' + slot;
  let index = 0;
  const original = Math.random;
  try {
    Math.random = () => q.rr(seed, uid + '-' + quality, sample, ++index);
    const affixes = q.Sh(quality, tier, itemId, job);
    return {uid, itemId, src, quality, ilvl, tier, affixes, cards:Array(q.ig(itemId, quality)).fill(null)};
  } finally {
    Math.random = original;
  }
}

const cache = new Map();
function loadout(job, tier, gearScore, legacy) {
  // Ordinary Pyramid drops are available before Glast Heim. Niflheim shares
  // these specific enemies. No story starter, boss-exclusive or T5 gear.
  const stage = tier === 4 ? 'niflheim' : 'pyramid';
  const key = [job, tier, gearScore, legacy].join('/');
  if (cache.has(key)) return structuredClone(cache.get(key));
  const pieces = {...equipment};
  if (legacy && job === 'lord_knight') {
    // The shipped PP() skipped inherited weapons. Keep this old save legal.
    if (gearScore === 640) {
      const prior = loadout(job, tier, 639, true);
      prior.inventory.find(item => item.uid === prior.equipped.head_top).refine = 1;
      return prior;
    }
    pieces.head_low = [2297, 'goblin_1'];
  } else {
    pieces.weapon = weapons[job];
    // A first Niflheim visit must be possible without its own rewards.
    // The Goblin Camp offers a third head slot and a staff for casters.
    if (tier === 3 && gearScore >= 600) {
      pieces.head_low = [2297, 'goblin_1'];
      if (job === 'high_wizard') pieces.weapon = [1607, 'goblin_5'];
    }
    if (q.Vo(q.Ae[pieces.weapon[0]])) delete pieces.shield;
  }
  // Fit exact boundaries using discrete, legal drops. For legacy 639/640
  // only one refinement changes. No injected score, custom stats or modifiers.
  let states = new Map([[0, {cost:0, group:[]}]]);
  for (const [slot, [itemId, src]] of Object.entries(pieces)) {
    const location = src.startsWith('goblin_') ? 'goblin_camp' : stage;
    const gearTier = slot === 'head_low' ? 3 : tier;
    const candidates = new Map();
    // Old snapshots include Legendary gear. For the route study prefer the
    // fewest Epics, then lower refinement, never needing Legendary drops.
    for (const quality of legacy ? [2, 3, 1, 0, 4] : [2, 3, 1, 0]) {
      for (let sample = 0; sample < 4; sample++) {
        const gear = draw(job, slot, itemId, src, quality, gearTier, q.Ch(location), sample);
        const limit = !legacy && q.au(q.Ae[itemId]) ? 3 : 0;
        for (let refine = 0; refine <= limit; refine++) {
          const piece = refine ? {...gear, slot, refine} : {...gear, slot};
          const score = q.Xo(piece, job);
          const cost = legacy ? 0 : (quality === 3 ? 100 : 0) + refine;
          if ((candidates.get(score)?.cost ?? Infinity) > cost) candidates.set(score, {cost, piece});
        }
      }
    }
    const next = new Map();
    for (const [total, state] of states) {
      for (const [score, candidate] of candidates) {
        const sum = total + score;
        const cost = state.cost + candidate.cost;
        if (sum <= gearScore && (next.get(sum)?.cost ?? Infinity) > cost) {
          next.set(sum, {cost, group:[...state.group, candidate.piece]});
        }
      }
    }
    states = next;
  }
  assert.ok(states.has(gearScore), 'No legal GS ' + gearScore + ' for ' + key +
    ' (max ' + Math.max(...states.keys()) + ')');
  const selected = states.get(gearScore).group;
  const equipped = Object.fromEntries(selected.map(item => [item.slot, item.uid]));
  const inventory = selected.map(({slot, ...item}) => item);
  cache.set(key, {equipped, inventory});
  return structuredClone(cache.get(key));
}

function oldTalents(job, jobLevel) {
  if (job === 'high_novice') return {};
  const nodes = Object.values(q.It).filter(n => n.job === job && n.branch === 0 &&
    (!n.path || n.path.endsWith('.a'))).sort((a,b) => a.row - b.row || a.col - b.col);
  if (job === 'lord_knight' && jobLevel >= 69) {
    const talents = Object.fromEntries(nodes.map(n => [n.id, n.maxRank]));
    talents['lord_knight.3.aura_blade'] = 5;
    talents['lord_knight.3.parrying'] = jobLevel - 60;
    return talents;
  }
  return Object.fromEntries(nodes.filter(n => n.row === 0).map(n => [n.id, n.maxRank]));
}

export function phase3Fixture(job, options = {}) {
  const novice = job === 'high_novice';
  const trans = q._e(job).rank === 3;
  const {level = novice ? 1 : 99, jobLevel = novice ? 1 : trans ? 70 : 50,
    cleared = false, tier = trans ? 4 : 3, legacy = false,
    gearScore = novice ? 0 : tier === 4 ? 640 : 500} = options;
  const base = novice ? 'knight' : trans ? q._e(job).base : job;
  const {inventory, equipped} = novice ? {inventory:[], equipped:{}} :
    loadout(job, tier, gearScore, legacy);
  const stages = q.We.filter(stage => !stage.season && stage.tier <= 3);
  const stagesCleared = [...stages.map(stage => stage.id), 'sunken_story'];
  const mvpsDefeated = stages.map(stage => stage.mvp.id);
  if (trans || novice) stagesCleared.push('shadow_duel');
  if (cleared) {
    stagesCleared.push('niflheim');
    mvpsDefeated.push('lord_of_death');
  }
  const character = {
    id:'p3-' + job, name:'Mira', slot:0, job, level, jobLevel, exp:0, jobExp:0,
    stats:novice ? {str:1, agi:1, vit:1, int:1, dex:1, luk:1} :
      {str:20, agi:15, vit:21, int:17, dex:26, luk:9},
    look:{gender:job === 'gypsy' ? 'f' : 'm', hair:1, hairColor:0, cloth:0},
    levelRules:5, starterGiven:true, storyWeapon:true, equipped, stagesCleared, mvpsDefeated,
    talents:oldTalents(job, jobLevel), ...(novice ? {} : {spec:0}),
    localSecondJob:{version:1, base:q._e(base).base, baseJobLevel:50, baseJobExp:0},
    record:{runs:50, wins:35, totalKills:25000, bestTime:660, bestKills:2580, bestLevel:35, totalTime:27000},
  };
  if (trans || novice) {
    character.rebirthCount = 1;
    character.localRebirth = {version:1, base, baseJobLevel:50, baseLevel:99,
      trial:'shadow_duel', at:1796990400000, ...(trans ? {job} : {})};
  }
  const account = {inventory, cards:{4001:2}, kafra:123456, materials:{}, unlocks:[]};
  const doc = {'characters.v1':JSON.stringify([character]), 'account.v1':JSON.stringify(account)};
  return {doc, character, gearScore, seed, configRevision};
}

export function legacyFixtures() {
  const snapshots = JSON.parse(readFileSync(dataFile, 'utf8'));
  return Object.fromEntries(Object.entries(snapshots.samples).map(([id, sample]) => {
    const {character, loadout, gearScore} = sample;
    const account = snapshots.accounts[loadout];
    const doc = {'characters.v1':JSON.stringify([character]), 'account.v1':JSON.stringify(account)};
    return [id, {doc, character, gearScore, seed:snapshots.seed, configRevision:snapshots.configRevision}];
  }));
}
