// The server publishes revisioned settings. Keep a single fetch in flight.
var coffeeRules, coffeeStage, coffeeFlight, coffeeRevision, coffeeRunSpawn, coffeeTowerActive, coffeeTowerRewardRules;
var coffeeMarqueeStorageKey='coffee-marquee-hidden';
var coffeeMarqueeAutoHidden=false;
var coffeeMarqueeAutoHideTimer=null;
function coffeeMarqueeHidden(){
  try{return localStorage.getItem(coffeeMarqueeStorageKey)==='1'}catch{return false}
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
}
function coffeeBindMarqueeClose(){
  if(typeof document==='undefined')return;
  const btn=document.getElementById('coffee-bulletin-close');
  if(btn&&!btn.dataset.bound){
    btn.dataset.bound='1';
    btn.addEventListener('click',()=>coffeeSetMarqueeHidden(true));
  }
  coffeeSyncMarquee();
}
if(typeof document!=='undefined'){
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',coffeeBindMarqueeClose,{once:true});
  else coffeeBindMarqueeClose();
}
// Latest News (最新消息) language tabs: Chinese by default, English second,
// Spanish also available — no language is hidden behind device detection.
var coffeeNewsLangStorageKey='coffee-news-lang';
var coffeeNewsLang='zh-TW';
try{
  const saved=localStorage.getItem(coffeeNewsLangStorageKey);
  if(saved==='en'||saved==='es'||saved==='zh-TW')coffeeNewsLang=saved;
}catch{}
function coffeeNewsChangelog(){
  return coffeeNewsLang==='es'?g3:coffeeNewsLang==='en'?hV:pV;
}
function coffeeNewsLangTabs(){
  if(typeof document==='undefined')return;
  const tabs=document.getElementById('news-tabs');
  if(!tabs||document.getElementById('coffee-news-lang-tabs'))return;
  const row=document.createElement('div');
  row.className='news-tabs';
  row.id='coffee-news-lang-tabs';
  row.setAttribute('role','tablist');
  const langs=[['zh-TW','中文'],['en','English'],['es','Español']];
  for(const [code,label] of langs){
    const btn=document.createElement('button');
    btn.type='button';
    btn.setAttribute('role','tab');
    btn.textContent=label;
    btn.dataset.newsLang=code;
    btn.classList.toggle('active',code===coffeeNewsLang);
    btn.addEventListener('click',()=>{
      if(coffeeNewsLang===code)return;
      coffeeNewsLang=code;
      try{localStorage.setItem(coffeeNewsLangStorageKey,code)}catch{}
      row.querySelectorAll('button').forEach(b=>b.classList.toggle('active',b.dataset.newsLang===code));
      const newsBtn=document.getElementById('news-btn');
      if(newsBtn)newsBtn.click();
    });
    row.appendChild(btn);
  }
  tabs.parentNode.insertBefore(row,tabs);
}
if(typeof document!=='undefined'){
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',coffeeNewsLangTabs,{once:true});
  else coffeeNewsLangTabs();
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
      if(!se&&ce&&!W&&talentVersions)coffeeGuestReset(talentVersions,revision);
      coffeeBindMarqueeClose();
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

var coffeeBaseEconomy, coffeeBaseStages;
function coffeeApplyEconomyAndStages(settings){
  if(!coffeeBaseEconomy){
    coffeeBaseEconomy={orePrices:{...hb},qualities:[...Ue],cardMob:kl.mob,cardBoss:kl.boss};
  }
  if(!coffeeBaseStages){
    coffeeBaseStages={};
    for(const [sid,st] of Object.entries(pt)){
      coffeeBaseStages[sid]={jobCap:st.jobCap,jobExp:st.jobExp,mobHp:st.mobHp,mobDmg:st.mobDmg};
    }
    for(const entry of We){
      coffeeBaseStages[entry.id]={...(coffeeBaseStages[entry.id]||{}),gsMin:entry.gsMin,jobLvMin:entry.jobLvMin};
    }
  }
  const eco=settings?.economyRules||{};
  Object.assign(hb,coffeeBaseEconomy.orePrices);
  if(eco.orePrices){for(const [k,v] of Object.entries(eco.orePrices))if(v!=null)hb[k]=v;}
  if(Array.isArray(eco.qualityWeights)&&eco.qualityWeights.length===6){
    for(let i=0;i<6;i++)Ue[i]=eco.qualityWeights[i];
  }else{
    for(let i=0;i<6;i++)Ue[i]=coffeeBaseEconomy.qualities[i];
  }
  kl.mob=eco.cardMobRate??coffeeBaseEconomy.cardMob;
  kl.boss=eco.cardBossRate??coffeeBaseEconomy.cardBoss;

  const sRules=settings?.stageRules||{};
  for(const [sid,base] of Object.entries(coffeeBaseStages)){
    const ov=sRules[sid]||{};
    if(pt[sid]){
      if(base.jobCap!==undefined||ov.jobCap!=null)pt[sid].jobCap=ov.jobCap??base.jobCap;
      if(base.jobExp!==undefined||ov.jobExp!=null)pt[sid].jobExp=ov.jobExp??base.jobExp;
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
