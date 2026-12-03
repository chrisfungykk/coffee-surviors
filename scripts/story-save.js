// Server-offered quest rewards remain previews until the normal save commits.
function localStoryRewards(character,stage) {
  if(!se||Mt())return null;
  const meta=Kt(se.id),offer=meta.storyOffer;
  if(!meta.run||!offer||offer.run!==meta.run||offer.stage!==stage||offer.char!==character.id)return null;
  return structuredClone(offer.offers);
}
function localCaptureStoryOffer(account,body,reply) {
  if(!account||se!==account||!pt[body?.stage]?.story)return;
  if(reply.storyOffersVersion!==1||!Array.isArray(reply.storyOffers))throw new Rt(503,{error:'storyVersion'});
  const meta=Kt(account.id);
  if(body.key&&meta.runKey!==body.key)return;
  Ua(account.id,{...meta,storyOffer:{run:reply.run,stage:body.stage,char:body.char,offers:reply.storyOffers}});
}
function localStorySent(submitted,reply) {
  if(reply.unfinishedStory){
    const {character,stage,removeAchievement}=reply.unfinishedStory;
    const repair=doc=>{
      const next={...doc},characters=JSON.parse(next['characters.v1']);
      const owner=characters.find(c=>c.id===character);
      if(owner?.stagesCleared?.includes(stage)){
        owner.stagesCleared=owner.stagesCleared.filter(id=>id!==stage);
        next['characters.v1']=JSON.stringify(characters);
      }
      if(removeAchievement&&next['achievements.v1']){
        const achievements=JSON.parse(next['achievements.v1']);
        if(achievements.stages?.includes(stage)&&!characters.some(c=>c.stagesCleared?.includes(stage))){
          achievements.stages=achievements.stages.filter(id=>id!==stage);
          next['achievements.v1']=JSON.stringify(achievements);
        }
      }
      return next;
    };
    Uu(repair(Jc()));
    return JSON.stringify(repair(submitted));
  }
  if(!Array.isArray(reply.storyItems)||!reply.storyItems.length)return JSON.stringify(submitted);
  const items=new Map(reply.storyItems.map(item=>[item.uid,item]));
  const original=new Map(JSON.parse(submitted['account.v1']).inventory.map(item=>[item.uid,item]));
  const replace=(doc,preserveEdits=false)=>{
    const next={...doc},account=JSON.parse(next['account.v1']);
    account.inventory=account.inventory.map(item=>{
      if(!items.has(item.uid))return item;
      const confirmed=structuredClone(items.get(item.uid)),before=original.get(item.uid)??{};
      if(preserveEdits)for(const field of ['isNew','safe'])if(item[field]!==before[field]){
        if(Object.hasOwn(item,field))confirmed[field]=item[field];else delete confirmed[field];
      }
      return confirmed;
    });
    next['account.v1']=JSON.stringify(account);return next;
  };
  // Preserve unrelated edits made while a legacy reward was being confirmed.
  Uu(replace(Jc(),true));
  return JSON.stringify(replace(submitted));
}

let localSaveProblem=null;
async function localConfirmCharacter(account,id,name){
  const confirmed=()=>{
    if(se!==account)return false;
    const sent=Kt(account.id).sent;
    return !!sent&&JSON.parse(JSON.parse(sent)['characters.v1']??'[]').some(c=>c.id===id&&(name===undefined||c.name===name));
  };
  if(confirmed())return true;
  // An earlier write may already be in flight without the newly created slot.
  if(xd)await xd;
  if(se===account&&!confirmed())await Ys();
  return confirmed();
}
async function localJoinCity(city,character){
  const account=se;
  while(ce===city&&se===account){
    if(!account||Mt()||await localConfirmCharacter(account,character.id,character.name)){
      if(ce===city&&se===account)city.goOnline(character.name,Yf(character),WA(character));
      return;
    }
    await new Promise(resolve=>window.setTimeout(resolve,3000));
  }
}
let localLootRetry=null;
function localLootRejection(error,key){
  const field=error.body?.field;
  const pending=error.code==='bad';
  const known=['clock','kills','bad','run','session','intent','authority'];
  const code=pending&&['loot.seconds','loot.monster','loot.drops','loot.card'].includes(field)?field:known.includes(error.code)?error.code:'rejected';
  if(pending)localLootRetry={key,after:Date.now()+30000};
  console.warn('coffee-loot-rejected',{code,pending});
  return {code,pending};
}
function localDeferSoloLoot(operation){
  const meta=Kt(se.id);
  const previous=meta.late?.rk.key===operation.key?meta.late:null;
  Ua(se.id,{...meta,late:{
    at:previous?.at??Date.now(),stage:operation.stage,rk:previous?.rk??{key:operation.key},
    localLootBody:structuredClone(localSoloLootBody(operation))
  }});
}
function localSettlementPending(){
  return ih()||!!(se&&Kt(se.id).late?.rk?.key);
}
// HTTP LAN origins lack Web Crypto. Keep the unsettled document for recovery,
// and discard the journal once the server acknowledges the pending work.
function localStorePending(account,meta){
  const pending=meta.late?.rk?.key||meta.claim;
  Gc("coffee-pending:"+account.id,pending?JSON.stringify({meta,doc:Jc()}):null);
}
function localSettlementProblem(){
  return se&&localSaveProblem?.account===se&&localSaveProblem.run===Kt(se.id).claim?localSaveProblem:null;
}
function localSaveDetail(){
  const problem=localSettlementProblem();
  if(!problem)return '';
  const field=/^[a-zA-Z0-9.]{1,48}$/.test(problem.field??'')?' · '+problem.field:'';
  const reference=/^[0-9a-f]{10}$/.test(problem.reference??'')?' #'+problem.reference:'';
  return ' (HTTP '+problem.status+field+reference+')';
}
async function localWaitForSettlement(limit){
  const deadline=Date.now()+limit;
  while(localSettlementPending()&&Date.now()<deadline){
    if(!ih()){
      Kb();
    }else if(!ka?.ended){
      let timer;
      try{
        await Promise.race([Ys(false,true),new Promise(resolve=>{
          timer=window.setTimeout(resolve,Math.max(0,deadline-Date.now()));
        })]);
      }finally{window.clearTimeout(timer)}
      if(!localSettlementPending())return true;
      if(localSettlementProblem())return false;
    }
    const remaining=deadline-Date.now();
    if(remaining>0)await new Promise(resolve=>window.setTimeout(resolve,Math.min(Ww,remaining)));
  }
  return !localSettlementPending();
}
function localChooseSaveAction(){
  return new Promise(resolve=>{
    const detail=localSaveDetail();
    qe(d("Guardar partida"),"<p>"+d("No se ha podido guardar el botín de tu partida anterior. Si empiezas otra antes, se perdería.")+detail+"</p>",[
      {label:d("Volver a la plaza"),run:()=>resolve(false)},
      {label:d("Reintentar"),primary:true,run:()=>{Ty=0;localLootRetry=null;resolve(true)}}
    ]);
    od().then(()=>resolve(false));
  });
}
