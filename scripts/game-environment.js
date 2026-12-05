// The server publishes revisioned settings. Keep a single fetch in flight.
var coffeeRules, coffeeStage, coffeeFlight, coffeeRevision, coffeeRunSpawn, coffeeTowerActive, coffeeTowerRewardRules;
function coffeeRefresh(){
  if(!coffeeFlight)coffeeFlight=fetch(new URL('api/environment',document.baseURI),{cache:'no-store',signal:AbortSignal.timeout(5000)})
    .then(async response=>{
      if(!response.ok)throw Error('environment');
      const {settings,revision,talentVersions}=await response.json();
      if(revision!==coffeeRevision&&!coffeeTowerActive&&!W&&!coffeeTraining){
        coffeeConfigure({...settings.talents,$jobSkills:settings.jobSkills,$skills:settings.skillLibrary,$slots:settings.skillSlots,$layout:settings.treeLayout,$gradeCounts:settings.gradeAffixCounts,$gear:settings.gearLibrary,$cards:settings.cardLibrary,$monsters:settings.monsterLibrary,$pets:settings.petLibrary});
        coffeeRevision=revision;
        window.dispatchEvent(new Event("ro-save-replaced"));
      }
      coffeeRules=settings;
      if(!se&&ce&&!W&&talentVersions)coffeeGuestReset(talentVersions,revision);
      const banner=document.getElementById('coffee-bulletin');
      if(banner){
        banner.hidden=!settings.marquee;
        if(banner.firstElementChild.textContent!==settings.marquee)banner.firstElementChild.textContent=settings.marquee;
      }
    }).finally(()=>{coffeeFlight=null});
  return coffeeFlight;
}
function coffeeLimit(stage){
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
function coffeeSelectStage(stage){if(stage!=='endless')coffeeLeaveTower();coffeeStage=stage}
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
