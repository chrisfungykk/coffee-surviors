// Real catalog, fixture loadouts, native save guard, and live skill-slot code.
// Run after prepare-client.py and export-talent-catalog.mjs.
import './native-host.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as shared from '../client/build/soul_linker-JI7_ZzFw.js';
import {phase3Fixture,q,nativeTower,nativeTransaction,configureTalents} from './phase3-fixtures.mjs';

const read = path => readFileSync(new URL('../'+path, import.meta.url));
const data = path => JSON.parse(read(path));
const {jobs} = data('admin/third-jobs.json');
const thirdSkills = data('admin/third-skills.json').jobs;
const catalog = data('admin/talents.json').jobs;
const manifest = data('client/assets/manifest.json');
assert.equal(jobs.length,16);
assert.deepEqual(jobs,shared.coffeeThirdJobs);
const withRoster = (doc, ...chars) => ({...doc,'characters.v1':JSON.stringify(chars)});
const validate = (before, next, opts={}) =>
  nativeTransaction(before,{op:'secondJobsValidate', next,...opts});
const load = doc => {
  q.cg(1);
  q.Uu(doc);
  return q.js()[0];
};
function promoted(route) {
  const fixture = phase3Fixture(route.source,{jobLevel:70, tier:4, gearScore:640});
  const old = fixture.character;
  const c = {...old, job:route.id, jobLevel:1, jobExp:0,
    look:{...old.look, gender:route.gender??old.look.gender},
    localThirdJob:{version:1,source:route.source,job:route.id,baseLevel:99,baseJobLevel:70,at:1797000000000}};
  return {before:fixture.doc, doc:withRoster(fixture.doc,c), c, old};
}

let equipmentChecks=0,skillChecks=0;
for(const route of jobs) {
  const {before,doc,c,old} = promoted(route);
  const job=shared.j(c.job), original=shared.j(route.source);
  assert.equal(job.rank,4);
  assert.equal(job.base,route.source);
  assert.equal(job.start,original.start);
  assert.equal(shared.eI(job.rank),7);
  assert.equal(shared.coffeeBaseCap(c),150);
  assert.equal(shared.coffeeJobCap(c.job),50);
  assert.equal(shared.gT(c.job,1,c.job),1);
  assert.equal(shared.gT(c.job,50,c.job),50);
  assert.equal(shared.gT(c.job,1,route.source),70);
  assert.equal(shared.gT(c.job,50,route.source),70);
  assert.equal(shared.gT(c.job,1,'soul_linker'),0);
  assert.ok(!shared.p(route.source).some(option=>option.id===c.job), 'castle selectors');
  const exported=catalog.find(entry=>entry.id===c.job);
  assert.equal(exported.icon,route.icon);
  assert.ok(manifest.icons[route.icon]);
  for(const [lang,name] of [['en',route.en],['zh-TW',route.zh]]) {
    shared.s({lang});
    assert.equal(job.name,name);
  }
  const after=load(doc);
  // Buying a third skill unlocks its card, without spending source points.
  const ids=shared.L[c.job];
  assert.deepEqual(ids,thirdSkills[c.job]);
  assert.ok(ids.length>=5);
  const unlearned=shared.f2(c.job,[]).map(choice=>choice.id);
  const ranks={},talents={...after.talents};
  for(const id of ids){
    const skill=shared.g[id],node=shared.d[c.job+'.3.'+id];
    assert.equal(node.learn,id);
    assert.equal(node.branch,3);
    assert.equal(node.maxRank,skill.maxLevel);
    assert.ok(manifest.icons[skill.icon] && manifest.icons[node.icon],id);
    // The skill tooltip translates each tag through this dictionary.
    for(const tag of skill.tags)assert.ok(shared.dq[tag],id+' '+tag);
    assert.ok(!unlearned.includes(id));
    assert.ok(shared.f2(c.job,[id]).some(card=>card.id===id));
    ranks[id]=talents[node.id]=node.maxRank;
    skillChecks++;
  }
  const capped=withRoster(doc,{...c,jobLevel:50});
  let remaining=50-shared.i(talents,c.job);
  for(const node of Object.values(shared.d)){
    if(node.job!==c.job||node.branch===3||remaining<=0)continue;
    talents[node.id]=Math.min(node.maxRank,remaining);
    remaining-=talents[node.id];
  }
  assert.equal(remaining,0);
  const spent=withRoster(doc,{...c,jobLevel:50,talents});
  assert.ok(validate(capped,spent).ok);
  assert.throws(()=>validate(doc,withRoster(doc,{...c,talents})),/bad/);
  const trained=load(spent);
  assert.equal(shared.i(trained.talents,c.job),50);
  assert.equal(shared.i(trained.talents,route.source),shared.i(old.talents,route.source));
  assert.deepEqual(q.yg(trained).thirdRanks,ranks);
  for(const field of ['talents','spec','stats','equipped','stagesCleared','mvpsDefeated',
    'localRebirth','localSecondJob','localThirdJob'])assert.deepEqual(after[field],c[field],route.id+' '+field);
  assert.equal(q.hl(after),640);
  assert.ok(q.Ym(after,q.We.findIndex(entry=>entry.id==='niflheim')).transOk);
  for(const skill of q.yg(load(before)).learned)assert.ok(q.yg(after).learned.includes(skill));
  for(const def of Object.values(q.Ae)) {
    const source={...old,look:after.look};
    assert.equal(q.Ao(after,def),q.Ao(source,def),route.id+' item '+def.id);
    equipmentChecks++;
  }
  q.cg(1);q.Uu(doc);q.io(q.js()[0]);
  const next=q.Jc();
  assert.ok(validate(doc,next,{jobRules:{[route.id]:false}}).ok);
  assert.deepEqual(load(next).talents,old.talents);

  // Ordinary writes cannot perform a mentor transaction, mutate history,
  // or spend a different character's settlement as proof of this one's XP.
  assert.throws(()=>validate(before,doc,{growth:true,castle:true}),/bad/);
  assert.throws(()=>validate(withRoster(doc),doc),/bad/);
  const attempt = changes => validate(doc,withRoster(doc,{...c,...changes}));
  assert.throws(()=>attempt({localThirdJob:undefined}),/bad/);
  assert.throws(()=>attempt({localThirdJob:{...c.localThirdJob,at:2}}),/bad/);
  assert.throws(()=>attempt({localRebirth:{version:9}}),/bad/);
  assert.throws(()=>attempt({job:route.source}),/bad/);
  assert.throws(()=>attempt({equipped:{...c.equipped,weapon:c.equipped.armor}}),/bad/);
  assert.throws(()=>attempt({equipped:{...c.equipped,weapon:'missing'}}),/bad/);
  if(route.gender)assert.throws(()=>attempt({look:{...c.look,gender:route.gender==='f'?'m':'f'}}),/bad/);
  const advanced=withRoster(doc,{...c,level:100,jobLevel:2});
  assert.throws(()=>validate(doc,advanced),/bad/);
  assert.throws(()=>validate(doc,advanced,{growth:true,growthChar:'someone-else'}),/bad/);
  assert.ok(validate(doc,advanced,{growth:true,growthChar:c.id}).ok);
}

const {doc,c}=promoted(jobs.find(job=>job.id==='rune_knight'));
assert.equal(shared.i(c.talents,'lord_knight'),70);
const common='lord_knight.3.aura_blade';
const reset=nativeTransaction(doc,{op:'secondSpecReset',char:c.id}).doc;
const resetChar=load(reset);
assert.equal(resetChar.spec,undefined);
assert.equal(resetChar.talents[common],5);
assert.equal(shared.gT(c.job,1,'lord_knight'),70);
assert.equal(shared.gT(c.job,1,c.job),1);
assert.ok(validate(reset,reset).ok);

const folder='client/assets/maps/endless/';
const map=data(folder+'map.json'),{w,h,file}=map.collision;
map.walk={w,h,mask:new Uint8Array(read(folder+file))};
Object.assign(map,{name:'endless',warps:map.warps??[],fires:map.fires??[],lights:map.lights??[],ambient:null});
const game=nativeTower(doc,c.id,20261212,map);
try {
  assert.equal(game.maxSkills,7);
  assert.ok(!game.slots.includes(game.basicAttack));
  const candidates=game.freshChoices().map(skill=>skill.id);
  assert.ok(candidates.length>=8-game.slots.length);
  game.grantSkills(candidates);
  assert.equal(game.slots.length,7);
  assert.equal(game.freshChoices().length,0);
  const eighth=candidates.find(skill=>!game.slots.includes(skill));
  assert.ok(eighth);
  const saved=game.snapshot();
  const slots=[...game.slots];
  assert.equal(game.choose({id:eighth,isNew:true}),false);
  assert.deepEqual(game.slots,slots);
  game.restore(saved);
  assert.deepEqual(game.slots,slots);
  assert.equal(game.maxSkills,7);
} finally { game.destroy(); }

// A source override cannot erase legacy ranks on load. A target override
// takes precedence and only newly allocated points use the adjusted limit.
try {
  const settings={$jobSkills:{
    lord_knight:{talents:{[common]:{maxRank:2}}},
    rune_knight:{talents:{[common]:{maxRank:3}}},
  }};
  configureTalents(settings);
  const normalized=nativeTransaction(doc,{op:'normalizeLoad'}).doc;
  assert.deepEqual(JSON.parse(normalized['characters.v1'])[0].talents,c.talents);
  assert.ok(validate(doc,doc).ok);
  const change=rank=>withRoster(doc,{...c,talents:{...c.talents,[common]:rank}});
  assert.throws(()=>validate(doc,change(6)),/bad/);
  assert.ok(validate(doc,change(3)).ok);
  assert.throws(()=>validate(change(3),change(4)),/bad/);
} finally { configureTalents({}); }
console.log('PASS third-job native rules', {paths:jobs.length,skillChecks,equipmentChecks,slots:7});
