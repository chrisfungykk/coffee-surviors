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

// A completed local trip remains pending until its authoritative receipt arrives.
function localDeferSoloLoot(operation){
  const meta=Kt(se.id),previous=meta.late?.rk.key===operation.key?meta.late:null;
  Ua(se.id,{...meta,late:{at:previous?.at??Date.now(),stage:operation.stage,rk:previous?.rk??{key:operation.key},localLootBody:structuredClone(localSoloLootBody(operation))}});
}
function localSettlementPending(){return ih()||!!(se&&Kt(se.id).late?.rk?.key)}
async function localWaitForSettlement(limit){
  const deadline=Date.now()+limit;
  while(localSettlementPending()&&Date.now()<deadline){
    if(!ih())Kb();
    else if(!ka?.ended){
      let timer;
      try{await Promise.race([Ys(false,true),new Promise(resolve=>{timer=window.setTimeout(resolve,Math.max(0,deadline-Date.now()))})])}
      finally{window.clearTimeout(timer)}
      if(!localSettlementPending())return true;
    }
    const remaining=deadline-Date.now();if(remaining>0)await new Promise(resolve=>window.setTimeout(resolve,Math.min(Ww,remaining)));
  }
  return !localSettlementPending();
}
