// The server publishes revisioned settings. Keep a single fetch in flight.
var coffeeRules, coffeeStage, coffeeFlight, coffeeRevision, coffeeRunSpawn, coffeeTowerActive, coffeeTowerRewardRules;
function coffeePhase3(key, rules = W && coffeeRunSpawn?.snapshot || coffeeRules) {
  return (rules?.phase3?.[key] ?? coffeePhase3Defaults[key]) === true;
}
var coffeeMarqueeStorageKey='coffee-marquee-hidden';
var coffeeLootBeamsStorageKey='coffee-loot-beams';
var coffeeMarqueeAutoHidden=false;
var coffeeMarqueeAutoHideTimer=null;
function coffeeMarqueeHidden(){
  try{return localStorage.getItem(coffeeMarqueeStorageKey)==='1'}catch{return false}
}
function coffeeLootBeamsEnabled(){
  try{return localStorage.getItem(coffeeLootBeamsStorageKey)!=='0'}catch{return true}
}
function coffeeArmMarqueeAutoHide(){
  if(coffeeMarqueeAutoHideTimer){clearTimeout(coffeeMarqueeAutoHideTimer);coffeeMarqueeAutoHideTimer=null;}
  if(typeof document==='undefined')return;
  const banner=document.getElementById('coffee-bulletin');
  if(banner&&!banner.hidden){
    coffeeMarqueeAutoHideTimer=setTimeout(()=>{
      coffeeMarqueeAutoHideTimer=null;
      coffeeMarqueeAutoHidden=true;
      if(banner)banner.hidden=true;
    },15000);
  }
}
function coffeeSyncMarquee(){
  if(typeof document==='undefined')return;
  const banner=document.getElementById('coffee-bulletin');
  const text=coffeeRules?.marquee||'';
  if(banner){
    const span=banner.querySelector('.cb-track span')||banner.firstElementChild;
    if(span&&span.textContent!==text){span.textContent=text;coffeeMarqueeAutoHidden=false;}
    banner.hidden=!text||coffeeMarqueeHidden()||coffeeMarqueeAutoHidden;
    if(!banner.hidden)coffeeArmMarqueeAutoHide();
    else if(coffeeMarqueeAutoHideTimer){clearTimeout(coffeeMarqueeAutoHideTimer);coffeeMarqueeAutoHideTimer=null;}
  }
  const toggle=document.getElementById('opt-marquee-toggle');
  if(toggle)toggle.checked=!coffeeMarqueeHidden();
  const beamToggle=document.getElementById('opt-loot-beams-toggle');
  if(beamToggle)beamToggle.checked=coffeeLootBeamsEnabled();
}
function coffeeSetLootBeamsEnabled(enabled){
  try{
    if(enabled)localStorage.removeItem(coffeeLootBeamsStorageKey);
    else localStorage.setItem(coffeeLootBeamsStorageKey,'0');
  }catch{}
  coffeeSyncMarquee();
}
function coffeeSetMarqueeHidden(hidden){
  try{
    if(hidden)localStorage.setItem(coffeeMarqueeStorageKey,'1');
    else localStorage.removeItem(coffeeMarqueeStorageKey);
  }catch{}
  if(!hidden)coffeeMarqueeAutoHidden=false;
  coffeeSyncMarquee();
}
if(typeof window!=='undefined'){
  window.coffeeMarqueeHidden=coffeeMarqueeHidden;
  window.coffeeSetMarqueeHidden=coffeeSetMarqueeHidden;
  window.coffeeLootBeamsEnabled=coffeeLootBeamsEnabled;
  window.coffeeSetLootBeamsEnabled=coffeeSetLootBeamsEnabled;
}
function coffeeBindMarqueeClose(){
  if(typeof document==='undefined')return;
  const btn=document.getElementById('coffee-bulletin-close');
  if(btn&&btn.dataset&&!btn.dataset.bound){
    btn.dataset.bound='1';
    btn.addEventListener('click',()=>coffeeSetMarqueeHidden(true));
  }
  coffeeSyncMarquee();
}
if(typeof document!=='undefined'){
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',coffeeBindMarqueeClose,{once:true});
  else coffeeBindMarqueeClose();
}
function coffeeRefresh(){
  if(!coffeeFlight)coffeeFlight=fetch(new URL('api/environment',document.baseURI),{cache:'no-store',signal:AbortSignal.timeout(5000)})
    .then(async response=>{
      if(!response.ok)throw Error('environment');
      const {settings,revision,talentVersions}=await response.json();
      if(revision!==coffeeRevision&&!coffeeTowerActive&&!W&&!coffeeTraining){
        coffeeConfigure({...settings.talents,$jobSkills:settings.jobSkills,$skills:settings.skillLibrary,$slots:settings.skillSlots,$layout:settings.treeLayout,$gradeCounts:settings.gradeAffixCounts,$gear:settings.gearLibrary,$cards:settings.cardLibrary,$monsters:settings.monsterLibrary,$pets:settings.petLibrary});
        coffeeApplyEconomyAndStages(settings);
        coffeeRevision=revision;
        window.dispatchEvent(new Event("ro-save-replaced"));
      }
      coffeeRules=settings;
      if(ce && pc && !W)coffeeMentor.sync(ce,st(pc));
      if(!se&&ce&&!W&&talentVersions)coffeeGuestReset(talentVersions,revision);
      coffeeBindMarqueeClose();
    }).finally(()=>{coffeeFlight=null});
  return coffeeFlight;
}
function coffeeLimit(stage){
  if(coffeeRunSpawn?.snapshot && coffeeRunSpawn.stage===stage)return coffeeRunSpawn.snapshot.ceiling;
  return stage==='endless'?null:coffeeRules?.stages?.[stage]??coffeeRules?.difficulty;
}
function coffeeAxis(axis,solo){
  const limit=coffeeLimit(coffeeStage);
  if(limit==null)return solo?axis.soloMax:axis.max;
  if(limit<=2)return axis.min+(axis.max-axis.min)*(limit-1);
  return axis.max+(axis.soloMax-axis.max)*(limit-2)/(MN-2);
}
function coffeeTowerRules(settings,rewards={}){coffeeTowerActive=true;coffeeTowerRewardRules=rewards;coffeeConfigure(settings)}
function coffeeLeaveTower(){
  if(coffeeTowerActive){coffeeTowerActive=false;coffeeConfigure({...coffeeRules?.talents,$jobSkills:coffeeRules?.jobSkills,$skills:coffeeRules?.skillLibrary,$slots:coffeeRules?.skillSlots,$layout:coffeeRules?.treeLayout,$gradeCounts:coffeeRules?.gradeAffixCounts,$gear:coffeeRules?.gearLibrary,$cards:coffeeRules?.cardLibrary,$monsters:coffeeRules?.monsterLibrary,$pets:coffeeRules?.petLibrary})}
}
function coffeeStartRules(stage, reply) {
  const snapshot=reply.stageSnapshot;
  coffeeRunSpawn={stage,ids:reply.extraMonsters??[],rewards:reply.rewardRules,snapshot};
  if(snapshot)coffeeApplyEconomyAndStages({...coffeeRules,stageRules:snapshot.stageRules});
}
function coffeeSelectStage(stage){
  if(stage!=='endless')coffeeLeaveTower();
  if(!W && coffeeRunSpawn) {
    if(coffeeRunSpawn.snapshot)coffeeApplyEconomyAndStages(coffeeRules);
    coffeeRunSpawn=null;
  }
  coffeeStage=stage;
}
function coffeeFixedDifficulty(value){
  const result={...An,bank:value.bank===1?1:0};
  if(value.pick!==undefined)result.pick=value.pick;
  if(coffeeLimit(coffeeStage)!=null)for(const axis of Fi)result[axis.key]=value[axis.key];
  return result;
}
if(typeof document!=='undefined'&&document.querySelector('meta[name="local-build"]')){
  const pulse=()=>{
    void coffeeRefresh().catch(()=>{});
    if(se&&!Mt())void coffeeCheckReset().catch(()=>{});
  };
  window.setTimeout(pulse,0);
  window.setInterval(pulse,20000);
  window.addEventListener('online',pulse);
}

function coffeeGuestReset(versions,revision){
  const key='coffee-local-skill-reset:'+xa(Cw),seen=Number(O4(key)??0);
  if(revision<=seen)return;
  const characters=Tn(),affected=[];
  for(const c of characters){
    if(Object.entries(c.talents??{}).some(([id,rank])=>rank>0&&versions[id]>seen)){
      c.talents={};delete c.spec;affected.push(c.name);
    }
  }
  if(affected.length){sd(characters);window.dispatchEvent(new Event("ro-save-replaced"));coffeeResetDialog(affected,()=>{})}
  Gc(key,String(revision));
}
function coffeeResetDialog(names,done){
  const roster=names.map(n=>String(n).replace(/[<>&"']/g,'')).join('、');
  qe('技能樹已重置','因為該技能已修改，故重置所有技能，請重新配置技能樹。<br>'+roster,[{label:'知道了',run:done}]);
}
const coffeeResetSeen=new Map();
const coffeeSeen=id=>coffeeResetSeen.get(id)??0;
let coffeeResetBusy=false;
async function coffeeCheckReset(){
  if(coffeeResetBusy)return;
  const user=se;if(!user)return;
  coffeeResetBusy=true;
  try{
    const seen=coffeeSeen(user.id),response=await et('POST','presence',{skillSeen:seen});
    if(!response.skillResets||se!==user||W)return;
    const entries=Object.entries(response.skillResets);if(!entries.length)return;
    const revision=Math.max(...entries.map(([,r])=>r.revision));
    const chars=Tn();
    for(const [id,reset] of entries){
      const c=chars.find(x=>x.id===id);if(!c||reset.revision<=seen)continue;
      c.talents=reset.talents??{};if(reset.spec==null)delete c.spec;else c.spec=reset.spec;
    }
    if(revision>seen){sd(chars);coffeeResetSeen.set(user.id,revision);window.dispatchEvent(new Event("ro-save-replaced"))}
    const unread=entries.filter(([,r])=>!r.ack);
    if(unread.length){
      await new Promise(resolve=>coffeeResetDialog(unread.map(([,r])=>r.name),resolve));
      if(se===user)await et('POST','presence',{skillSeen:revision,skillAck:revision});
    }
  }finally{coffeeResetBusy=false}
}

function coffeeRewardSettings(stage){
  if(coffeeTowerActive)return coffeeTowerRewardRules;
  if(coffeeRunSpawn?.stage===stage&&coffeeRunSpawn.rewards)return coffeeRunSpawn.rewards;
  return coffeeRules?.rewardRules;
}
function coffeeSpawnScript(stage) {
  if(stage==='coffee_damage_test')return coffeeTrainingScript();
  const base=pt[stage], extra=coffeeRunSpawn?.stage===stage ? coffeeRunSpawn.ids : coffeeRules?.stageMonsters?.[stage];
  if (!extra?.length) return base;
  return {...base,coffeeExtra:extra,waves:base.waves.map(w=>({...w,pool:[...new Set([...w.pool,...extra])]}))};
}

var coffeeBaseEconomy, coffeeBaseStages;
// Drop-rate multiplier (economyRules.dropRateMult, default x1).
// DT is the engine's difficulty drop factor: every kill roll multiplies
// it (cards kl.*c, eggs un()*c, gear ry()*i, with c/i from DT), and the
// run request mult is DT(difficulty) too, so wrapping DT scales all
// natural drops on client and server. Output is clamped to [1,20]:
// run_cap rejects a run mult outside 1..20.
// un() is the egg base rate (mob 0.1%, boss 1%); the economyRules egg
// rates were validated but never read, so route them through here.
var coffeeDropMult=1, coffeeEggMobRate=0.001, coffeeEggBossRate=0.01;
if(typeof DT==='function'){const coffeeOrigDT=DT;DT=function(a){return Math.min(20,Math.max(1,coffeeOrigDT(a)*coffeeDropMult))};}
if(typeof un==='function'){const coffeeOrigUn=un;un=function(a){return a?coffeeEggBossRate:coffeeEggMobRate};}
function coffeeApplyEconomyAndStages(settings){
  if(!coffeeBaseEconomy){
    coffeeBaseEconomy={orePrices:{...hb},qualities:Ue.map(q=>q.weight),cardMob:kl.mob,cardBoss:kl.boss,eggMob:coffeeEggMobRate,eggBoss:coffeeEggBossRate};
  }
  if(!coffeeBaseStages){
    coffeeBaseStages={};
    for(const [sid,st] of Object.entries(pt)){
      coffeeBaseStages[sid]={jobCap:st.jobCap,jobCaps:st.jobCaps,jobExp:st.jobExp,charExp:st.charExp,mobHp:st.mobHp,mobDmg:st.mobDmg};
    }
    for(const entry of We){
      coffeeBaseStages[entry.id]={...(coffeeBaseStages[entry.id]||{}),gsMin:entry.gsMin,jobLvMin:entry.jobLvMin};
    }
  }
  const eco=settings?.economyRules||{};
  Object.assign(hb,coffeeBaseEconomy.orePrices);
  if(eco.orePrices){for(const [k,v] of Object.entries(eco.orePrices))if(v!=null)hb[k]=v;}
  if(Array.isArray(eco.qualityWeights)&&eco.qualityWeights.length===6){
    for(let i=0;i<6;i++){Ue[i].weight=eco.qualityWeights[i];if(typeof GS!=='undefined')GS[i]=eco.qualityWeights[i];}
  }else{
    for(let i=0;i<6;i++){Ue[i].weight=coffeeBaseEconomy.qualities[i];if(typeof GS!=='undefined')GS[i]=coffeeBaseEconomy.qualities[i];}
  }
  kl.mob=eco.cardMobRate??coffeeBaseEconomy.cardMob;
  kl.boss=eco.cardBossRate??coffeeBaseEconomy.cardBoss;
  coffeeDropMult=eco.dropRateMult!=null?Math.min(10,Math.max(0,eco.dropRateMult)):1;
  coffeeEggMobRate=eco.eggMobRate??coffeeBaseEconomy.eggMob;
  coffeeEggBossRate=eco.eggBossRate??coffeeBaseEconomy.eggBoss;

  const sRules=settings?.stageRules||{};
  for(const [sid,base] of Object.entries(coffeeBaseStages)){
    const ov=sRules[sid]||{};
    if(pt[sid]){
      if(base.jobCap!==undefined||ov.jobCap!=null)pt[sid].jobCap=ov.jobCap??base.jobCap;
      // An explicit threshold applies to everyone, even when it is 50.
      // Restoring defaults re-enables the expanded jobs' per-stage limits.
      if(base.jobCaps)pt[sid].jobCaps=ov.jobCap==null?base.jobCaps:undefined;
      if(base.jobExp!==undefined||ov.jobExp!=null)pt[sid].jobExp=ov.jobExp??base.jobExp;
      if(base.charExp!==undefined||ov.charExp!=null||pt[sid].charExp!=null)pt[sid].charExp=ov.charExp??base.charExp;
      if(base.mobHp!==undefined||ov.mobHp!=null)pt[sid].mobHp=ov.mobHp??base.mobHp;
      if(base.mobDmg!==undefined||ov.mobDmg!=null)pt[sid].mobDmg=ov.mobDmg??base.mobDmg;
    }
    const wEntry=We.find(w=>w.id===sid);
    if(wEntry){
      if(base.gsMin!==undefined||ov.gsMin!=null)wEntry.gsMin=ov.gsMin??base.gsMin;
      if(base.jobLvMin!==undefined||ov.jobLvMin!=null)wEntry.jobLvMin=ov.jobLvMin??base.jobLvMin;
    }
  }
}
