"""Prepare the self-hosted player client and matching server rules."""
from pathlib import Path
from contextlib import suppress
import hashlib
import re

ROOT=Path(__file__).resolve().parents[1]
client=ROOT/'client'
def write_if_changed(path,content):
    try:
        if path.is_file() and path.read_text('utf8')==content:return
        path.parent.mkdir(parents=True,exist_ok=True)
        path.write_text(content,'utf8')
    except PermissionError:
        raise SystemExit(f'project_file_permission: Cannot update {path.relative_to(ROOT)}. Use a writable copy of the complete project.') from None

main=client/'build/main-B5fPZH1M.js'
source=(ROOT/'reference/main.js').read_text('utf8')
old='function Zc(){return uy===null&&(uy=c_.includes(d_(location.hostname))),uy}'
assert source.count(old)==1
source=source.replace(old,'function Zc(){return !!document.querySelector(\'meta[name="local-build"][content="7e733d390"]\')||["127.0.0.1","localhost","[::1]"].includes(location.hostname)||c_.includes(d_(location.hostname))}')
def patch_once(old,new):
    global source
    assert source.count(old)==1,old[:100]
    source=source.replace(old,new)
patch_once('const Vx=a=>btoa(String.fromCharCode(...a)),Wx=', 'const Vx=a=>{let text="";for(let i=0;i<a.length;i+=32768)text+=String.fromCharCode(...a.subarray(i,i+32768));return btoa(text)},Wx=')
patch_once('async function Xw(){const a=se;if(!(!a||!crypto.subtle))', 'async function Xw(){const a=se;if(a&&!crypto.subtle){localStorePending(a,Ji);return}if(!(!a||!crypto.subtle))')
patch_once('const s=O4(Ob(a.id));if(s!=null&&s.startsWith("{"))', 'const s=O4(Ob(a.id)),pending=!crypto.subtle&&Eg("coffee-pending:"+a.id);if(pending?.meta&&pending.doc){t=pending.meta;e=pending.doc}else if(s!=null&&s.startsWith("{"))')
patch_once('Array.isArray(e.pending)&&e.pending.length&&Jw(e.pending))}', 'Array.isArray(e.pending)&&e.pending.length&&Jw(e.pending)),se===a&&Kt(a.id).late&&Kb()}')
# A prior save may contain the character or part of its initial kit already.
patch_once('function rC(a){for(const e of zu[a.job]', 'function rC(a){const owned=a.inventory.filter(i=>i.owner===a.id);for(const e of zu[a.job]')
patch_once('const s={...Lh(e,t.cardSlots),owner:a.id};a.inventory.push(s);const n=ua.find',
           'const index=owned.findIndex(i=>i.itemId===e);const s=index<0?{...Lh(e,t.cardSlots),owner:a.id}:owned.splice(index,1)[0];if(index<0)a.inventory.push(s);if(Object.values(a.equipped).includes(s.uid))continue;const n=ua.find')
patch_once('function BI(a){const e=', 'function BI(a){a={...a};localActivateSecond(a);const e=')
patch_once('function io(a){const e=', 'function io(a){if((a.stagesCleared??[]).includes("prt_castle"))localActivateSecond(a);const e=')
patch_once('c=!s.jobLvMin||a.jobLevel>=s.jobLvMin', 'c=!s.jobLvMin||a.jobLevel>=s.jobLvMin||(s.id==="prt_castle"&&_e(a.job).rank===2)')
patch_once('h=!!s.storyOnly&&(!!a.promotion||', 'h=!!s.storyOnly&&(!!localSecondJobId(a)||')
patch_once('a.flatMap(s=>s.promotion?[s.promotion]:[])', 'a.flatMap(s=>localSecondJobId(s)?[localSecondJobId(s)]:[])')
patch_once('a.filter(s=>s.record.runs>0).map(s=>s.job)', 'a.filter(s=>s.record.runs>0).map(s=>_e(s.job).base??s.job)')
patch_once('...a.map(s=>s.jobLevel)', '...a.map(s=>Math.max(s.jobLevel,s.localSecondJob?.baseJobLevel??0))')
patch_once('jobLevelsGained:a.jobLevel-r', 'jobLevelsGained:Math.max(0,a.jobLevel-r)')
patch_once('talentPoints:hk(a.jobLevel)-hk(r)', 'talentPoints:Math.max(0,hk(a.jobLevel)-hk(r))')
patch_once('return t!=null&&t.promotion?La(_e(t.promotion),t.look.gender):null', 'const job=t?.promotion??(this.g.classDef.rank===2?this.g.classDef.id:null);return job?La(_e(job),t.look.gender):null')
patch_once('if(t.reward&&!a.promotion&&', 'if(t.reward&&!localSecondJobId(a)&&')
# GETs and transaction receipts can finish out of order just like save replies.
patch_once('function Qo(a,e,t){return(se==null?void 0:se.id)!==a?!1:',
           'function Qo(a,e,t){return(se==null?void 0:se.id)!==a||!Number.isSafeInteger(e)||e<0||e<Kt(a).rev?!1:')
patch_once('if(y.status===409&&(Sd=[]),y.status===409){',
           'if(y.status===409&&(Sd=[]),y.status===409){console.warn("coffee-save-conflict",{version:"save-order-2",code:y.code,wid:f.wid,baseRev:f.rev,localRev:Kt(t.id).rev,serverRev:y.body.rev});')
# Keep the entire original save intent when delivery has an unknown result.
# Replaying the existing receipt is safe; a new wid with its old revision is not.
patch_once('let xd=null,Qw=!1,Sd=[];', 'let xd=null,Qw=!1,Sd=[],localSaveRetry=null;')
patch_once('if(ka!=null&&ka.ended&&!a||e&&Date.now()<Ty)return Promise.resolve();const t=se,s=Jc()',
           'if(ka!=null&&ka.ended&&!a||e&&Date.now()<Ty)return Promise.resolve();if(localSaveRetry){const account=se;return localSaveRetry().then(reply=>{if(reply&&se===account&&!localSaveRetry)return Ys(a,e)})}const t=se,s=Jc()')
patch_once('return xd=et("PUT","save",f,a&&g).then(y=>{var v;if(se!==t)return;',
           'const localSend=()=>xd=et("PUT","save",f,a&&g).then(y=>{var v;if(se!==t)return;localSaveRetry=null;if(y.rev<Kt(t.id).rev)return y;')
patch_once('y.doc&&Qo(t.id,y.rev,y.doc)}).catch(y=>', 'y.doc&&Qo(t.id,y.rev,y.doc);return y}).catch(y=>')
patch_once('}).catch(y=>{if(se===t&&(!(y instanceof Rt)||y.status>=500)',
           '}).catch(y=>{if(se===t&&y instanceof Rt&&y.status<500)localSaveRetry=null;if(se===t&&(!(y instanceof Rt)||y.status>=500)')
patch_once('}).finally(()=>xd=null),xd}', '}).finally(()=>xd=null);localSaveRetry=localSend;return localSend()}')
patch_once('function yf(a){', 'function yf(a){localSaveRetry=null;')
patch_once('function Zo(){', 'function Zo(){localSaveRetry=null;')
patch_once('function R3(a,e){const t=pt[e],s=[];',
           'function R3(a,e){const offered=localStoryRewards(a,e);if(offered!==null)return offered;const t=pt[e],s=[];')
patch_once('rev:y.rev,sent:n,claim:', 'rev:y.rev,sent:localStorySent(s,y),claim:')
patch_once('if(n===o.sent)return o.claim&&Ua(t.id,{...o,claim:void 0}),Promise.resolve();',
           'if(n===o.sent&&!o.claim&&!o.wipe)return Promise.resolve();')
patch_once('if(s instanceof Rt&&s.status<500&&s.status!==429)return rh(a.key),vB',
           'if(s instanceof Rt&&s.status<500&&s.status!==429){const issue=localLootRejection(s,a.key);if(!issue.pending)rh(a.key);return {...vB,localError:issue.code,localLootPending:issue.pending}}')
patch_once('function f4(a){var n;const e=document.getElementById("go-server-loot");if(!e)return;',
           'function f4(a){var n;const e=document.getElementById("go-server-loot");if(!e)return;if(a?.localError){e.textContent="戰利品結算未完成（"+a.localError+"）。"+(a.localLootPending?"本場結算已保留，系統會自動重試。":"請保留此錯誤代碼。");return;}')
patch_once('async function fl(){if(!se)return;const a=se,e=await et("GET","save");',
           'async function fl(){if(!se)return;if(localSaveRetry){await Ys(!0);if(localSaveRetry)return;}const a=se,e=await et("GET","save");')
# Discarding is an authoritative transaction, including card returns and replay.
patch_once('()=>{J5(t,P.uid),F4(P.uid),_=null,n(),Ja()}',
           'async()=>{if(en()){try{await an({op:"discard",uid:P.uid});t=st(a),_=null,J(),Ja()}catch(error){qe(d("Tirar objeto"),"<p>"+Hs(Zs(error))+"</p>",[{label:d("Cerrar")}])}}else{J5(t,P.uid),F4(P.uid),_=null,n(),Ja()}}')
# Festival incense is consumed by the run transaction; apply its confirmed bag.
patch_once('const h=Date.now(),m=se,f=Math.random().toString(36).slice(2,12).padEnd(6,"0");',
           'const h=Date.now(),m=se;if(wf&&!e){await Ys();if(se!==m||localSaveRetry)return{ok:!1,sl:!1}}const f=Math.random().toString(36).slice(2,12).padEnd(6,"0");')
# Retain a mutating entry across lost replies/reload before any later save.
patch_once('const p=await et("POST","run",{stage:a,mult:t,key:f',
           'const p=await localOpenIncenseRun(m,{stage:a,mult:t,key:f')
patch_once('function Ys(a=!1,e=!1){',
           'function Ys(a=!1,e=!1){if(localPendingIncense())return localRecoverIncense().then(()=>Ys(a,e)).catch(()=>{});')
patch_once('async function fl(){if(!se)return;',
           'async function fl(){if(!se)return;if(Kt(se.id).incenseEntry){try{await localRecoverIncense();await Ys();if(localSaveRetry)return;}catch{return;}}')
patch_once('W.incenseNote="inc"in p&&p.inc?a.name:null;',
           'W.incenseNote="inc"in p&&p.inc?a.name:null;localIncenseEntered(s);')

# The tower is deferred, but eligibility still recognizes an actual second job.
patch_once('function Pu(a){return!!a.promotion}', 'function Pu(a){return!!a.promotion||(_e(a.job).rank??1)>=2}')
patch_once('()=>{var pe;X&&qw(-X);for(const de of Object.keys(t.talents))((pe=It[de])==null?void 0:pe.job)===t.job&&delete t.talents[de];delete t.spec,n(),Gh={reset:I},H.ui("ef_blessing",.3),Ja()}',
           'async()=>{try{await localResetSpecialization(t);n(),Gh={reset:I},H.ui("ef_blessing",.3),Ja()}catch(error){qe(P,Zs(error),[{label:d("Cerrar")}])}}')
source+='\n'+(ROOT/'scripts/second-jobs.js').read_text('utf8')
source+='\n'+(ROOT/'scripts/story-save.js').read_text('utf8')
source+='\n'+(ROOT/'scripts/incense-entry.js').read_text('utf8')
patch_once('r.then(()=>ce===i&&i.goOnline(e.name,Yf(e),WA(e)))',
           'r.then(()=>ce===i&&localJoinCity(i,e))')
source+='\n'+(ROOT/'scripts/game-environment.js').read_text('utf8')
source+='\n'+(ROOT/'scripts/boss-jewels.js').read_text('utf8')
source+='\n'+(ROOT/'scripts/import-password.js').read_text('utf8')
patch_once('}yf({token:t.token,id:t.id,name:t.name}),Yi=', '}if(t.mustChangePassword)t=await coffeeChangeImportedPassword(e);yf({token:t.token,id:t.id,name:t.name}),Yi=')
# Keep gear and card count reports compatible. The personal jewel seed travels
# with the drop limits, which the client already persists across a resumed run.
patch_once('card:e.card,boss:{...e.boss}', 'card:e.card,boss:{...e.boss},jewelSeed:e.jewelSeed,jewelRate:e.jewelRate')
paid_kill='this.killsBy.set(e.def.id,(this.killsBy.get(e.def.id)??0)+1),this.player.dead||this.charExp.kill('
assert source.count(paid_kill)==2
source=source.replace(paid_kill,paid_kill.replace(',this.player.dead',',coffeeBossJewelPickup(this,e),this.player.dead'))
patch_once('for(const v of e.pickups)v.kind!=="ball"&&', 'for(const v of e.pickups)!v.jewel&&v.kind!=="ball"&&')
patch_once('r.kind==="egg")?[{kind:r.kind,x:r.x', 'r.kind==="egg"||r.jewel)?[{kind:r.kind,...r.jewel?{jewel:r.jewel}:{},x:r.x')
patch_once('for(const i of e.pickups)this.dropPickup(i.kind,i.x,i.y,0,i.kind==="mystery"?Ux(i.src??""):i.ref,i.quality,i.src);','for(const i of e.pickups){this.dropPickup(i.kind,i.x,i.y,i.jewel?2:0,i.kind==="mystery"?Ux(i.src??""):i.ref,i.quality,i.src);if(i.jewel)this.pickups.at(-1).jewel=i.jewel}')
patch_once('if(i&&c!==null&&!r&&this.itemTier()>=L5)', 'if(i&&c!==null&&!this.dropCap?.jewelSeed&&!r&&this.itemTier()>=L5)')
patch_once('function BC(a){const e=a.gear.map', 'function BC(a){const e=coffeeJewelIcons(a.jewels)+a.gear.map')
patch_once('for(const i of o.gear)t.push(', 'for(const [key,count] of Object.entries(o.jewels??{})){const j=na(key);if(j)t.push(`<li>${e(Yn(j))} ×${count}</li>`)}for(const i of o.gear)t.push(')
patch_once('!((o=this.view)!=null&&o.drops.length))return;', '!((o=this.view)!=null&&o.drops.length)&&!this.view?.personalJewels&&!Object.keys(e.granted.jewels??{}).length)return;')
patch_once('this.box.innerHTML=this.quiet?\'<div class="gl-mine"></div>\'', 'this.box.innerHTML=this.quiet||e.personalJewels?\'<div class="gl-mine"></div>\'')
source+='\n'+(ROOT/'scripts/damage-training.js').read_text('utf8')
# The practice-room economy samples the shipped normal/elite kill drops without
# rendering enemies, playing effects, or writing character experience.
resource_start='const k=this.coop&&!e.elite?1/this.coop.partyScale().count:1,M=e.def.exp*e.gemMult*k,'
resource_end=',ge()<(e.elite?m7:p7)'
assert source.count(resource_start)==1, 'training normal/elite resource rules changed'
start=source.index(resource_start)
roll=source[start:source.index(resource_end,start)]
assert roll.endswith('this.dropPickup("chest",e.x,e.y+6,0))'), 'training chest rules changed'
roll = roll.replace('if(C>0&&','C>0&&').replace('ge()', 'random()')
source+='\nfunction coffeeSampleMobResources(e,random){'+roll+';}\n'
patch_once('s=Mt()?za:Wt;let n=s[0].id','s=Mt()?za:Wt;let n=(s.find(job=>coffeeJobGate(job)===undefined)??s[0]).id')
patch_once('_=O.rank===2?void 0:ox(O.id)','_=coffeeJobGate(O)')
patch_once('DM=(a,e)=>e?d(', 'DM=(a,e)=>e===false?a+" 目前已鎖定":e?d(')
patch_once('const R=s.filter(z=>z.rank===2||ox(z.id)===void 0);n=', 'const R=s.filter(z=>coffeeJobGate(z)===undefined);if(!R.length){Ve("cc-error").textContent="目前沒有開放的職業";return}n=')
patch_once('const q=async()=>{if(T)return;const D=Mb(b.value);','const q=async()=>{if(T)return;if(coffeeJobGate(_e(n))!==undefined){Ve("cc-error").textContent="此職業目前已鎖定";return}const D=Mb(b.value);')
patch_once('function wA(a,e){const t=sr(a.id);','function wA(a,e){const t=coffeePromotionOptions(a.id);if(!t.length)return new Promise(resolve=>qe("轉職尚未開放","目前沒有可選的二轉職業。重新開放後可以再挑戰。",[{label:"回主城",run:()=>{resolve(null);if(Ht)os(Ht.id)}}]));')
patch_once('const y=await this.choosePromotion(h.look.gender);t.promotion=y.id','const y=await this.choosePromotion(h.look.gender);if(!y)return;t.promotion=y.id')
patch_once('(await wA(_e(t.job),t.look.gender)).id:null,r=o.length?', '(await wA(_e(t.job),t.look.gender))?.id:null;if(e==="prt_castle"&&!t.promotion&&sr(t.job).length&&!i)return;const r=o.length?')
patch_once('async function aW(a,e){const t=st(a),s=pt[e];','async function aW(a,e){const t=st(a),s=pt[e];if(coffeeCastleLocked(e,t))return;')
patch_once('va("stg-close").onclick=()=>ve("stages")','coffeeTrainingEntry(a),va("stg-close").onclick=()=>ve("stages")')
patch_once('m=ce||W?Be.fpsCap','m=ce||W||coffeeTraining?Be.fpsCap')
patch_once('!(o||this.endless)){if(this.story)', '!(o||this.endless||this.stageId===coffeeTrainingId)){if(this.story)')
patch_once('else p.burnDps=0,p.burnAcc=0;if(p.attackCd-=e', 'else p.burnDps=0,p.burnAcc=0;if(p.coffeeDummy){if(p.state==="hurt"&&p.stateTime>220)p.setState("move");p.updateView(t,this.time);continue}if(p.attackCd-=e')
patch_once('function Hg(a,e,t){','function Hg(a,e,t){coffeeSelectStage(e);')
patch_once('if((q=pt[e])!=null&&q.story||(j=pt[e])!=null&&j.arena){const B=', 'const coffeeFixed=!!(pt[e]?.story||pt[e]?.arena);if(coffeeFixed&&coffeeLimit(e)==null){const B=')
patch_once('n=!!((D=pt[e])!=null&&D.season),o=', 'n=!!((D=pt[e])!=null&&D.season)&&coffeeLimit(e)==null,o=')
patch_once('<div class="diff">${y}<div class="diff-sliders">', '<div class="diff">${coffeeFixed?"":y}<div class="diff-sliders">')
patch_once('${c}${h}${C}</div>', '${c}${h}${coffeeFixed?"":C}</div>')
patch_once('var $,C,L;const c=s==="endless";','var $,C,L;coffeeSelectStage(s);if(!i&&!a.dev){try{await coffeeRefresh()}catch{}}if(coffeeCastleLocked(s,a)){if(!ce)await os(a.id);return}t=Sn(t,!n);if(e?.difficulty)e={...e,difficulty:Sn(e.difficulty,!n)};const c=s==="endless";')
patch_once('RT=(a,e)=>e?a.soloMax:a.max','RT=(a,e)=>coffeeAxis(a,e)')
patch_once('(t=BT(t)),yh=!1','(t=Sn(BT(t),!n)),yh=!1')
patch_once('if(!e&&(($=pt[s])!=null&&$.season)', 'if(pt[s]?.story||pt[s]?.arena){t=coffeeFixedDifficulty(t);if(e?.difficulty)e={...e,difficulty:coffeeFixedDifficulty(e.difficulty)}}if(!e&&coffeeLimit(s)==null&&(($=pt[s])!=null&&$.season)')
patch_once('await Z4(s,!!e,y?1:DT(', 'await Z4(s,!!e,y&&coffeeLimit(s)==null?1:DT(')
patch_once('c||W.setDifficulty(m.story?An:', 'c||W.setDifficulty(m.story&&coffeeLimit(s)==null?An:')
patch_once('Math.min(n,s.soloMax)-s.max','n-s.max')
patch_once('return t}const NT="ro-survivors.difficulty.v1"', 'return Number(t.toFixed(8))}const NT="ro-survivors.difficulty.v1"')
patch_once('function ic(a){return I5[a-1]??0}', 'function ic(a){return coffeeRules?.refine?.[a]??I5[a-1]??0}')
patch_once('function D_(a){const e=a.refine??0;', 'function D_(a,rate){const e=a.refine??0;')
patch_once('Math.random()*100<ic(e+1)', 'Math.random()*100<(rate??ic(e+1))')
# Story bosses enter the kill list before the final conversation awards victory.
patch_once('s&&((l=e.mvps)', 's&&(!s.story||e.win)&&((l=e.mvps)')
patch_once('async function a1(a){const e=Date.now()+a;for(;;){if(!ih())return!0;if(Date.now()>=e)return!1;if(ka!=null&&ka.ended||await Ys(!1,!0),!ih())return!0;await new Promise(t=>window.setTimeout(t,Ww))}}',
           'async function a1(a){return localWaitForSettlement(a)}')
choice='new Promise(j=>qe(d("Guardar partida"),"<p>"+d("No se ha podido guardar el botín de tu partida anterior. Si empiezas otra antes, se perdería.")+"</p>",[{label:d("Volver a la plaza"),run:()=>j(!1)},{label:d("Reintentar"),primary:!0,run:()=>j(!0)}]))'
patch_once(choice,'localChooseSaveAction()')
patch_once('...i?{run:i}:{},...r?{wipe:r}', '...i?{run:i,unfinishedStoryReceipt:1}:{},...r?{wipe:r}')
patch_once('return{ok:!0,sl:!1};const u=Kt(se.id);if(e&&u.run',
           'return{ok:!0,sl:!1};if(n&&!await localConfirmCharacter(se,n))return{ok:!1,sl:!1};const u=Kt(se.id);if(e&&u.run')
patch_once('&&a.id!=="dev"&&ih()){const T=document.querySelector', '&&a.id!=="dev"&&localSettlementPending()){const T=document.querySelector')
patch_once('localSaveRetry=null;if(y.rev<Kt(t.id).rev)', 'localSaveRetry=null;localSaveProblem=null;if(y.rev<Kt(t.id).rev)')
patch_once('if(se===t&&y instanceof Rt&&y.status<500)localSaveRetry=null;',
           'if(se===t&&y instanceof Rt&&y.status<500){localSaveRetry=null;if(i&&(y.status===400||y.status===403)){localSaveProblem={account:t,run:i,status:y.status,field:y.body?.field,reference:y.body?.reference};Ty=Date.now()+30000;}}')
patch_once('if(localSaveRetry){await Ys(!0);if(localSaveRetry)return;}',
           'if(localSaveRetry||ih()){await Ys(!0);if(localSaveRetry||ih())return;}')
patch_once('async function gB(a,e){try{await Ys();const t=e.rk',
           'async function gB(a,e){try{await Ys();if(ih()||se!==a||localLootRetry?.key===e.rk.key&&Date.now()<localLootRetry.after)return;const t=e.rk')
patch_once('t.status!==429&&rh(e.rk.key)', 't.status!==429&&!localLootRejection(t,e.rk.key).pending&&rh(e.rk.key)')
patch_once('try{await Ys();const s=await et("POST","op",{op:"loot"',
           'try{await Ys();if(se!==e)return null;if(ih()){if(localSettlementProblem()){localDeferSoloLoot(a);return {...vB,localSavePending:true}}throw new Error("pendingSettlement")}const s=await et("POST","op",{op:"loot"')
solo_body='{op:"loot",key:a.key,kills:a.kills,secs:a.secs,disc:a.disc,...a.dr?{dr:a.dr}:{},...a.pt?{pt:a.pt}:{},...a.mh?{mh:a.mh}:{},...a.gs?{gs:1}:{},...a.sk?{sk:a.sk}:{}}'
patch_once('const s=await et("POST","op",'+solo_body+')','const s=await et("POST","op",localSoloLootBody(a))')
source+='\nfunction localSoloLootBody(a){return '+solo_body+'}\n'
patch_once('async function kB(a){const e=se;if(!e)return null;const t=', 'async function kB(a){const e=se;if(!e)return null;localDeferSoloLoot(a);await Xw();if(se!==e)return null;const t=')
patch_once('const s=await et("POST","op",localSoloLootBody(a));','await Xw();if(se!==e)return null;const s=await et("POST","op",localSoloLootBody(a));')
patch_once('if(Date.now()-e.at>fB)return rh(e.rk.key);','')
patch_once('n&&(n.gear.length||n.cards.length||n.eggs.length)&&!s.again&&Jw', 'n&&(n.gear.length||n.cards.length||n.eggs.length||Object.keys(n.jewels??{}).length)&&(!s.again||!!e.localLootBody)&&Jw')
patch_once('const t=e.rk,s=await et("POST","op",{op:"loot",key:t.key', 'const t=e.rk,s=await et("POST","op",e.localLootBody??{op:"loot",key:t.key')
patch_once('if(a?.localError){e.textContent=', 'if(a?.localSavePending){e.textContent=d("Guardando la partida anterior…")+localSaveDetail();return}if(a?.localError){e.textContent=')
patch_once('const t=se;await Ys();try{const s=await et("POST","op",a);',
           'const t=se;await Ys();if(se!==t||ih())throw new Error(d("Guardando la partida anterior…"));try{const s=await et("POST","op",a);')
patch_once('function Aa(a){var e;return((e=Xe[a])', 'function Aa(a){var e;if(a==="dark_snake_lord"&&Be.lang==="zh-TW")return "墨蛇君";return((e=Xe[a])')
patch_once('g.onclick=()=>{const y=g.dataset.acc;if(Ho()<Wn||!H_(y))return;qw(-Wn),H.ui("ef_coin",.5);',
           'g.onclick=async()=>{const y=g.dataset.acc;if(en()){try{await an({op:"petAccessory",pet:y})}catch(error){t=Zs(error);r();return}}else{if(Ho()<Wn||!H_(y))return;qw(-Wn)}H.ui("ef_coin",.5);')
patch_once('cap:void 0,late:c}),l}', 'cap:void 0,late:c??r.late}),l}')
# The official arena turns off ordinary server loot. Still bind its trip to
# the ready-checked party so the postmaster can deliver to every participant.
patch_once('...o&&i?{party:i}:{}', '...(o||a===Ou)&&i?{party:i}:{}')
patch_once('function UV(a,e){const t=L3(a,e)', 'function UV(a,e){coffeeSelectStage(e.stage);const t=L3(a,e)')
patch_once('function GV(a,e){var p;', 'function GV(a,e){coffeeSelectStage(e.stage);var p;')
patch_once('function VV(a,e){const t=st(a)', 'function VV(a,e){coffeeSelectStage(e.trip.stage);const t=st(a)')
prefix='async function et(a,e,t,s=!1){if(!Zc())throw new Error("host");'
assert source.count(prefix)==1
source=source.replace(prefix,prefix+'let localOperationKey=null;if((e==="op"||e.startsWith("endless/"))&&t&&!["loot","tick","runstate"].includes(t.op)&&["127.0.0.1","localhost"].includes(location.hostname)){const k="local-operation:"+e+":"+JSON.stringify(t);localOperationKey=k;let id=sessionStorage.getItem(k);if(!id){id=crypto.randomUUID();sessionStorage.setItem(k,id)}t={...t,wid:id};}')
reply='if(!o.ok)throw new Rt(o.status,i);return i}'
patch_once('&&["127.0.0.1","localhost"].includes(location.hostname)){const k="local-operation:', '&&Zc()){const k="local-operation:')
patch_once('id=crypto.randomUUID();sessionStorage.setItem(k,id)', 'id=crypto.randomUUID?.()??Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,"0")).join("");sessionStorage.setItem(k,id)')
assert source.count(reply)==1
source=source.replace(reply,'if(localOperationKey&&(o.ok||o.status<500))sessionStorage.removeItem(localOperationKey);'+reply)
patch_once(prefix,prefix+'const localRequestAccount=se;if(e==="run"&&pt[t?.stage]?.story)t={...t,storyProtocol:1};')
patch_once('if(!o.ok)throw new Rt(o.status,i);return i}',
           'if(!o.ok)throw new Rt(o.status,i);if(e==="run"){coffeeRunSpawn={stage:t.stage,ids:i.extraMonsters??[],rewards:i.rewardRules};localCaptureStoryOffer(localRequestAccount,t,i)}return i}')
source+='\nexport const preservedRules={items:Ae,monsters:Xe,stages:pt,story:We,prices:hb,weaponPrice:Ml,drops:qi,cardDrops:dg,cardIds:Object.keys(Zt),petDrops:$n,qualities:Ue,gearCap:Fl(1)};export const preservationFunctions={refine:D_.toString(),refineOre:pb.toString(),dropRate:ry.toString(),quality:BE.toString(),affixes:Sh.toString()};\n'
# Use the shipped character panel tree renderer for both the game and the operator preview.
shared=(ROOT/'reference/shared.js').read_text('utf8')
for old,new in [
    ('>=t.row*JT','>=(t.coffeePoints??t.row*JT)'),('>=o.row*JT','>=(o.coffeePoints??o.row*JT)'),
    ('>=(((o=Js[a])==null?void 0:o.maxRank)??0)','>=requiredTalentRank(t,Js[a])')]:
    assert shared.count(old)==1,old
    shared=shared.replace(old,new)
for old,new in [
    ('s.mod(o,a.vals.length)','s.mod(o,coffeeDeityRanks(e.id,a.vals.length))'),
    ('return a&&a.item===e?a.vals.length:0','return a&&a.item===e?coffeeDeityRanks(e,a.vals.length):0'),
    ('deityTexts(e,a){return dM(e).map(o=>ga(o.text(a)))}','deityTexts(e,a){return dM(e).map(o=>ga(o.text(coffeeDeityRanks(e.id,a))))}')]:
    assert shared.count(old)==1,old
    shared=shared.replace(old,new)
shared='import {completePromotionTrees,requiredTalentRank} from"./coffee-talents.mjs";\n'+shared+'\ncompletePromotionTrees(Js,sc);\n'
shared='import {deityRanks as coffeeDeityRanks} from"./coffee-rewards.mjs";\n'+shared
shared_path=client/'build/soul_linker-JI7_ZzFw.js'
if not shared_path.is_file() or shared_path.read_bytes()!=shared.encode('utf8'):
    shared_path.write_bytes(shared.encode('utf8'))
patch_once('if(e&&u.run&&(u.runStage??a)===a)return{ok:!0,sl:!!u.sl&&!!u.runKey,cap:u.cap??null,seed:u.seed??null};', 'if(e&&u.run&&(u.runStage??a)===a){coffeeRunSpawn={stage:a,ids:u.coffeeExtra??[],rewards:u.coffeeRewards};return{ok:!0,sl:!!u.sl&&!!u.runKey,cap:u.cap??null,seed:u.seed??null}}')
patch_once('run:p.run,runStage:a,cap:b??void 0','run:p.run,runStage:a,coffeeExtra:p.extraMonsters??[],coffeeRewards:p.rewardRules,cap:b??void 0')
patch_once('function ZV(a){return eW(pt[a])}', 'function ZV(a){return eW(coffeeSpawnScript(a))}')
patch_once('Qt=q.net,u=q.started}a=u.char', 'Qt=q.net,u=q.started}coffeeTowerRules(u.talents??h?.talents??{},u.rewardRules??h?.rewardRules??{});a=u.char')
patch_once('async function os(a){', 'async function os(a){coffeeLeaveTower();')
patch_once('this.script=pt[i]', 'this.script=coffeeSpawnScript(i)')
patch_once('.filter(O=>Xe[O]&&!Xe[O].boss),this.waveRef=', '.filter(O=>Xe[O]&&(!Xe[O].boss||this.script.coffeeExtra?.includes(O))),this.waveRef=')
patch_once('n=t5(e).map(i=>It[i]).filter(i=>i&&(a.talents[i.id]??0)<i.maxRank)', 'n=t5(e).map(i=>It[i]).filter(i=>i&&(a.talents[i.id]??0)<requiredTalentRank(e,i))')
patch_once('n:e.row*xi,branch:', 'n:e.coffeePoints??e.row*xi,branch:')
patch_once('${d("Requiere {talent} al máximo ({n}/{max}).",{talent:ot(i.name),n:a.talents[i.id]??0,max:i.maxRank})}', '← ${ot(i.name)} (${a.talents[i.id]??0}/${requiredTalentRank(e,i)})')
patch_once('(a.talents[E.id]??0)>=E.maxRank?', '(a.talents[E.id]??0)>=requiredTalentRank(M,E)?')
patch_once('(IL(e.job,e.jobLevel,e.talents)||!RL(e.talents))&&(e.talents=PE(Object.entries(e.talents),e.job,e.jobLevel,e.spec))','(localRepairTalentBuild(e))')
tree=source[source.index('function FA('):source.index('const Iu=',source.index('function FA('))]
imports='k as yc,gP as e5,n as Ik,m as HP,r as t5,d as It,P as xi,q as a5,u as s5,v as GP,j as _e,t as d,w as ob,bZ as AE'
preview='import {requiredTalentRank} from "/build/coffee-talents.mjs";\nimport {'+imports+'} from "/build/soul_linker-JI7_ZzFw.js";\n'+tree
preview+='\nexport function draw(job,branch,icons){re.icons=icons;return FA({job,talents:{}},branch,true,job)}\nconst re={};'
write_if_changed(ROOT/'admin/tree-renderer.mjs',preview)
patch_once('this.app=e,this.loadout=n,this.classDef=t,this.events=o,this.stageId=i',
           'this.coffeeRewards=i===coffeeTrainingId?coffeeStartRewards("prontera",Rs,coffeeTraining.rewardSettings):coffeeStartRewards(i,Rs,coffeeRewardSettings(i)),this.app=e,this.loadout=n,this.classDef=t,this.events=o,this.stageId=i')
patch_once('n.element=this.elementFor(e,n)','coffeeTuneWeapon(n,this.coffeeRewards["skill."+e]),n.element=this.elementFor(e,n)')
patch_once('g&&Sj(t,g,f)}const s=this.buffValue','const rule=this.coffeeRewards["skill."+m];g&&Sj(t,g,f*(rule?.passivePower??1));if(rule?.bonusDamage)t.damageMult+=rule.bonusDamage*f}const s=this.buffValue')
patch_once('const t=o=>this.focused.has(o.id)?W8:1;let s=ge()*e.reduce','const t=o=>(this.focused.has(o.id)?W8:1)*(this.coffeeRewards["skill."+o.id]?.weight??1);let s=ge()*e.reduce')
patch_once('return Math.round((30+25*t+1.5*t*t)*(1-this.stats.chestDiscount))','const p=this.coffeeRewards["chest.price"];return Math.round(((p?.base??30)+(p?.step??25)*t+(p?.quadratic??1.5)*t*t)*(1-this.stats.chestDiscount))')
patch_once('e.id==="potion")this.healPlayer(50)','e.id==="potion")this.healPlayer(this.coffeeRewards["chest.potion"]?.heal??50)')
source='import {startRewards as coffeeStartRewards,tuneWeapon as coffeeTuneWeapon} from"./coffee-rewards.mjs";\n'+source
source='import {applyTalents as coffeeApplyTalents,requiredTalentRank} from"./coffee-talents.mjs";\n'+source
patch_once('async function LV(){','async function LV(){try{await coffeeRefresh()}catch{}')
write_if_changed(main,source)
start=source.rindex('LV().catch(')
end=source.index(';export{',start)
native=(source[:start]+'Promise.resolve()'+source[end:]).replace('from"./','from"./client/build/')
native+='\n'+(ROOT/'scripts/native-api.js').read_text('utf8')
native=native.replace('this.world3d=new UE(this.map,document.getElementById("stage"))','this.world3d=new NativeWorld(this.map)')
native=native.replace('this.ambient=new _T(this.map),this.mapEffects=new yN(this.map)','this.ambient=new NativeWorld(this.map),this.mapEffects=new NativeWorld(this.map)')
native=native.replace('this.player=new fc(t,s)','this.player=new NativeAvatar(t,s)')
native+='\n'+(ROOT/'scripts/native-simulation-api.js').read_text('utf8')
write_if_changed(ROOT/'native-engine.mjs',native)
html=(ROOT/'reference/index.html').read_text('utf8')
html=re.sub(r'<link[^>]*href="https://fonts\.[^"]*"[^>]*>','',html)
html=html.replace('<title>','<meta name="local-build" content="7e733d390"><title>')
html=html.replace('</head>','<style>#coffee-bulletin{position:fixed;inset:0 0 auto;height:26px;overflow:hidden;pointer-events:none;background:#172636ed;color:white;font:15px/26px system-ui;z-index:2147483000}#coffee-bulletin span{display:inline-block;white-space:nowrap;padding-left:100%;animation:coffee-scroll 22s linear infinite}@keyframes coffee-scroll{to{transform:translateX(-100%)}}@media(prefers-reduced-motion:reduce){#coffee-bulletin span{animation:none;padding-left:1em}}</style></head>')
html=html.replace('</head>','<link rel="stylesheet" href="./training.css"></head>')
html=html.replace('</body>','<aside id="coffee-bulletin" aria-live="polite" hidden><span></span></aside></body>')
write_if_changed(client/'index.html',html)
write_if_changed(client/'status.json','{"state":"ok"}')
write_if_changed(client/'sw.js',"self.addEventListener('install',()=>self.skipWaiting());self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));")

# Old releases shipped a second prototype under public/. Remove only known
# release files whose contents still match. Custom files and links are kept.
empty_candidates=set()
retired=(ROOT/'scripts/obsolete-files.sha256').read_text('utf8').splitlines()
for line in retired:
    expected,mode,name=line.split(' ',2)
    path=ROOT/name
    if not path.is_file() or path.resolve()!=path or ROOT not in path.parents:continue
    data=path.read_bytes()
    if mode=='T':data=data.replace(b'\r\n',b'\n')
    if hashlib.sha256(data).hexdigest()!=expected:continue
    try:path.unlink()
    except PermissionError:
        print('Could not remove obsolete file:',name)
        continue
    for parent in path.parents:
        if parent in (ROOT,ROOT/'scripts'):break
        empty_candidates.add(parent)
for folder in sorted(empty_candidates,key=lambda p:len(p.parts),reverse=True):
    with suppress(OSError):folder.rmdir()
print('Prepared Coffee 1.0 game client and server rules')
