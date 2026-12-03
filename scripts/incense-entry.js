// One durable entry receipt; the account document remains the authoritative bag.
let localIncenseFlight=null;
function localPendingIncense(){return se&&Kt(se.id).incenseEntry&&!Kt(se.id).incenseEntry.confirmed;}
async function localRecoverIncense(owner=se){
  if(!owner||se!==owner)return null;
  const entry=Kt(owner.id).incenseEntry;
  if(!entry)return null;
  if(entry.confirmed)return entry.reply;
  if(localIncenseFlight?.owner===owner)return localIncenseFlight.promise;
  const flight={owner,promise:null};localIncenseFlight=flight;
  flight.promise=(async()=>{
    await Xw();if(se!==owner)return null;
    try{
      const reply=await et('POST','run',entry.body);
      if(reply.incenseProtocolVersion!==1)throw new Rt(426,{error:'incenseVersion'});
      if(se!==owner)return null;
      localApplyIncenseReply(owner,reply);
      const meta=Kt(owner.id);
      Ua(owner.id,{...meta,run:reply.run,runStage:entry.body.stage,runKey:entry.body.key,incenseEntry:{body:entry.body,confirmed:true,reply}});
      await Xw();return reply;
    }catch(error){
      const code=error instanceof Rt?(['incenseVersion','intent','session','bad','native','rate'].includes(error.code)?error.code:'rejected'):'network';
      console.warn('coffee-entry-pending',{version:'incense-entry-1',phase:'confirm',operation:entry.body.key,code,status:error instanceof Rt?error.status:0});
      if(se===owner&&error instanceof Rt&&error.status<500&&error.status!==429){const meta=Kt(owner.id);Ua(owner.id,{...meta,incenseEntry:void 0});await Xw();}
      throw error;
    }
  })().finally(()=>{if(localIncenseFlight===flight)localIncenseFlight=null;});
  return flight.promise;
}
async function localOpenIncenseRun(owner,body){
  let entry=Kt(owner.id).incenseEntry;
  const same=entry&&entry.body.stage===body.stage&&entry.body.char===body.char;
  if(same)return localRecoverIncense(owner);
  if(entry&&!entry.confirmed){await localRecoverIncense(owner);if(se!==owner)return null;entry=Kt(owner.id).incenseEntry;}
  if(!body.inc)return et('POST','run',body);
  Ua(owner.id,{...Kt(owner.id),incenseEntry:{body:structuredClone({...body,incenseProtocol:1}),confirmed:false}});
  return localRecoverIncense(owner);
}
function localIncenseEntered(stage){
  if(!se)return;const meta=Kt(se.id);
  if(meta.incenseEntry?.confirmed&&meta.incenseEntry.body.stage===stage){Ua(se.id,{...meta,incenseEntry:void 0});void Xw();}
}

function localIncenseSame(a,b){
  if(a===b)return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(key=>Object.hasOwn(b,key)&&localIncenseSame(a[key],b[key]));
}
function localIncenseMerge(base,local,server){
  if(localIncenseSame(local,base))return server;
  if(localIncenseSame(server,base))return local;
  if(base&&local&&server&&typeof base==='object'&&typeof local==='object'&&typeof server==='object'&&![base,local,server].some(Array.isArray)){
    return Object.fromEntries([...new Set([...Object.keys(base),...Object.keys(local),...Object.keys(server)])].map(key=>[key,localIncenseMerge(base[key],local[key],server[key])]).filter(([,value])=>value!==undefined));
  }
  return server;
}
function localApplyIncenseReply(owner,reply){
  if(!reply.doc||!Number.isInteger(reply.rev))return;
  const local=Jc();let base={};try{base=JSON.parse(Kt(owner.id).sent||'{}')}catch{}
  if(!Qo(owner.id,reply.rev,reply.doc))return;
  const merged={...reply.doc};
  for(const key of new Set([...Object.keys(base),...Object.keys(local),...Object.keys(reply.doc)])){
    let value;
    try{value=localIncenseMerge(base[key]===undefined?undefined:JSON.parse(base[key]),local[key]===undefined?undefined:JSON.parse(local[key]),reply.doc[key]===undefined?undefined:JSON.parse(reply.doc[key]));if(value!==undefined)value=JSON.stringify(value)}
    catch{value=localIncenseMerge(base[key],local[key],reply.doc[key])}
    if(value===undefined)delete merged[key];else merged[key]=value;
  }
  Uu(merged);ni=reply.trade??ni;
}
