import './native-host.mjs';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {nativeTransaction,nativeSecondJobLoadout,nativeSecondJobCastleSettlement} from '../native-engine.mjs';
import * as rules from '../client/build/soul_linker-JI7_ZzFw.js';
import {requiredTalentRank} from '../client/build/coffee-talents.mjs';
const catalog=JSON.parse(readFileSync(new URL('../admin/talents.json',import.meta.url))).nodes;
let jobs=0,nodes=0,skills=0;
// Construct a legal witness build for each node separately. Filling the first
// column indiscriminately can lock its opposite path or exhaust the 50 points.
function reachMaximum(target,branch) {
  const needed=new Map();
  function requireNode(node,rank) {
    needed.set(node.id,Math.max(needed.get(node.id)??0,rank));
    for(const id of rules.r(node))requireNode(rules.d[id],requiredTalentRank(node,rules.d[id]));
  }
  requireNode(target,target.maxRank);
  const ordered=branch.filter(n=>!n.path||!target.path||n.path===target.path||
    n.path.split('.')[0]!==target.path.split('.')[0]).sort((a,b)=>a.row-b.row);
  const ranks={};let spent=0;
  function add(node) {
    if(!rules.w(node,target.job,50,ranks,target.branch))return false;
    ranks[node.id]=(ranks[node.id]??0)+1;spent++;return true;
  }
  for(let row=0;row<=target.row;row++) {
    for(const n of ordered.filter(n=>n.row===row&&needed.has(n.id)))
      while((ranks[n.id]??0)<needed.get(n.id))assert.ok(add(n),target.id+' requires '+n.id);
    if(row===target.row)break;
    const gate=(row+1)*rules.P;
    for(const n of ordered.filter(n=>n.row<=row))
      while(spent<gate&&add(n)){}
    assert.ok(spent>=gate,target.id+' blocked at row '+row);
  }
  assert.equal(ranks[target.id],target.maxRank);
  assert.ok(!rules.w(target,target.job,50,ranks,target.branch));
  assert.deepEqual(catalog[target.id].requires,rules.r(target).map(id=>({id,rank:requiredTalentRank(target,rules.d[id])})));
  assert.equal(catalog[target.id].maxRank,target.maxRank);
  return ranks;
}
for(const job of rules.c.filter(c=>c.rank===2)) {
  const talents=Object.values(rules.d).filter(t=>t.job===job.id);
  assert.equal(talents.length,75,job.id);
  for(const t of talents){assert.ok(existsSync(`client/assets/icons/${t.icon}.png`),`${t.id} icon`);nodes++;}
  for(const branch of [0,1,2]) {
    const specialization=talents.filter(n=>n.branch===branch);
    for(const node of specialization)reachMaximum(node,specialization);
    const root=talents.find(t=>t.branch===branch&&t.row===0&&t.learn);assert.ok(root,job.id);
    const char={id:'rules',name:'Rules QA',job:job.base,promotion:job.id,slot:0,level:1,exp:0,jobLevel:50,jobExp:0,stats:{str:1,agi:1,vit:1,int:1,dex:1,luk:1},talents:{},look:{gender:'m',hair:0,hairColor:0,cloth:0},equipped:{},levelRules:5};
    const doc={'characters.v1':JSON.stringify([char]),'account.v1':JSON.stringify({inventory:[],cards:{},kafra:0,materials:{},unlocks:[]})};
    const result=nativeTransaction(doc,{op:'secondJobsMigrate'});
    const migrated=JSON.parse(result.doc['characters.v1'])[0];migrated.spec=branch;migrated.talents[root.id]=1;
    result.doc['characters.v1']=JSON.stringify([migrated]);
    assert.ok(nativeTransaction(result.doc,{op:'secondJobsValidate',next:result.doc}).ok);
    const active=nativeSecondJobLoadout(result.doc,'rules');assert.equal(active.classId,job.id);assert.equal(active.rank,2);assert.ok(active.learned.includes(root.learn),root.learn);
    assert.ok(active.castle.jobOk&&active.castle.closed,`${job.id} completed castle entry`);
    if(branch===0){
      const early={...doc,'characters.v1':JSON.stringify([{...char,jobLevel:49}])};
      const kept=nativeTransaction(early,{op:'normalizeLoad'}).doc;
      assert.equal(JSON.parse(kept['characters.v1'])[0].job,job.base);
      const initial={...char,starterGiven:true,record:{runs:0,wins:0,totalKills:0,bestTime:0,bestLevel:0,bestKills:0,totalTime:0},stagesCleared:[],mvpsDefeated:[]};delete initial.promotion;
      const input={...doc,'characters.v1':JSON.stringify([initial])};
      const other=rules.c.find(candidate=>candidate.rank===2&&candidate.base!==job.base);
      assert.throws(()=>nativeSecondJobCastleSettlement(input,'rules',other.id),/bad/);
      const settled=nativeSecondJobCastleSettlement(input,'rules',job.id),saved=JSON.parse(settled.doc['characters.v1'])[0];
      assert.equal(saved.job,job.id);assert.equal(saved.jobLevel,1);assert.equal(saved.jobExp,0);assert.equal(settled.result.jobLevelsGained,0);assert.equal(settled.result.talentPoints,0);
      assert.ok(nativeTransaction(input,{op:'secondJobsValidate',next:settled.doc,castle:true,growth:true}).ok);
    }
  }
  for(const t of talents.filter(t=>t.learn)){const skill=rules.g[t.learn];assert.equal(typeof skill?.create,'function',t.learn);assert.ok(skill.create(),t.learn);skills++;}
  jobs++;
}
// A stored first-job rank can predate a lowered cap. Earning wizard Job EXP
// neither spends another point in that node nor creates a new item.
const inherited=Object.values(rules.d).find(n=>n.job==='mage'&&n.row===0&&n.maxRank<10);
const wizard={id:'legacy',job:'wizard',jobLevel:1,jobExp:0,talents:{[inherited.id]:inherited.maxRank+1}};
const docFor=c=>({'characters.v1':JSON.stringify([c]),'account.v1':'{"inventory":[]}'});
const old=docFor(wizard),next={...wizard,jobLevel:6,jobExp:1};
assert.ok(nativeTransaction(old,{op:'secondJobsValidate',next:docFor(next),growth:true}).ok);
assert.throws(()=>nativeTransaction(old,{op:'secondJobsValidate',next:docFor(next)}),/bad/);
assert.throws(()=>nativeTransaction(old,{op:'secondJobsValidate',growth:true,next:docFor({...next,talents:{[inherited.id]:inherited.maxRank+2}})}),/bad/);
const legacyNode=Object.values(rules.d).find(t=>t.job==='wizard'&&t.row>0);
const oldBuild={...wizard,spec:legacyNode.branch,talents:{[legacyNode.id]:1}};
assert.ok(nativeTransaction(docFor(oldBuild),{op:'secondJobsValidate',growth:true,next:docFor({...oldBuild,jobLevel:6})}).ok);
assert.throws(()=>nativeTransaction(docFor(oldBuild),{op:'secondJobsValidate',growth:true,next:docFor({...oldBuild,jobLevel:6,talents:{[legacyNode.id]:2}})}),/bad/);
console.log(`PASS ${jobs} second jobs and native castle settlements, ${nodes} reachable max ranks and talent icons, ${skills} skill constructors, 42 specialization loadouts, legacy wizard settlement`);
process.exit(0);
