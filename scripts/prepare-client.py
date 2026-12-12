"""Prepare the self-hosted player client and matching server rules."""
from pathlib import Path
from contextlib import suppress
import hashlib
import json
import re
from phase3_progression import patch_shared, patch_game
import phase3
import phase3_jobs
import phase3_stage
import phase3_skills
import phase3_gear
import phase3_languages
import phase3_login
import phase3_boss
import phase3_feedback
import phase3_fx
import phase3_ui

ROOT=Path(__file__).resolve().parents[1]
client=ROOT/'client'
def write_if_changed(path,content):
    try:
        data=content.encode('utf8')
        if path.is_file() and path.read_bytes()==data:return
        path.parent.mkdir(parents=True,exist_ok=True)
        path.write_bytes(data)  # client/** is byte-preserved in Git, including on Windows.
    except PermissionError:
        raise SystemExit(f'project_file_permission: Cannot update {path.relative_to(ROOT)}. Use a writable copy of the complete project.') from None

main=client/'build/main-B5fPZH1M.js'
source=(ROOT/'reference/main.js').read_text('utf8')
old='function Zc(){return uy===null&&(uy=c_.includes(d_(location.hostname))),uy}'
assert source.count(old)==1
source=source.replace(old,'function Zc(){return !!document.querySelector(\'meta[name="local-build"][content="7e733d390"]\')||["127.0.0.1","localhost","[::1]","coffee-surviors.onrender.com"].includes(location.hostname)||c_.includes(d_(location.hostname))}')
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
patch_once('function BI(a){const e=', 'function BI(a){a={...a};localActivateSecond(a);return coffeeReadJob(a.job,()=>coffeeReadCharacter(a))}function coffeeReadCharacter(a){const e=')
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
patch_once('e==="prt_castle"&&!!o.promotion', 'e==="prt_castle"&&!!localSecondJobId(o)')
patch_once('e==="prt_castle"&&!t.promotion&&sr(t.job).length?', 'e==="prt_castle"&&!localSecondJobId(t)&&sr(t.job).length?')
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
source+='\nvar coffeePhase3Defaults='+json.dumps(phase3.DEFAULTS)+';\n'
source+='\n'+(ROOT/'scripts/game-environment.js').read_text('utf8')
source+='\n'+(ROOT/'scripts/boss-jewels.js').read_text('utf8')
source+='\n'+(ROOT/'scripts/accurate-drops.js').read_text('utf8')
source+='\n'+(ROOT/'scripts/import-password.js').read_text('utf8')
patch_once('}yf({token:t.token,id:t.id,name:t.name}),Yi=', '}if(t.mustChangePassword)t=await coffeeChangeImportedPassword(e);yf({token:t.token,id:t.id,name:t.name}),Yi=')
# Keep gear and card count reports compatible. The personal jewel seed travels
# with the drop limits, which the client already persists across a resumed run.
patch_once('card:e.card,boss:{...e.boss}', 'card:e.card,boss:{...e.boss},jewelSeed:e.jewelSeed,jewelRate:e.jewelRate')
paid_kill='this.killsBy.set(e.def.id,(this.killsBy.get(e.def.id)??0)+1),this.player.dead||this.charExp.kill('
assert source.count(paid_kill)==2
source=source.replace(paid_kill,paid_kill.replace(',this.player.dead',',coffeeBossJewelPickup(this,e),this.player.dead'))
patch_once('for(const v of e.pickups)v.kind!=="ball"&&', 'for(const v of e.pickups)!v.jewel&&v.kind!=="ball"&&')
patch_once('r.kind==="egg")?[{kind:r.kind,x:r.x', 'r.kind==="egg"||r.jewel||(r.kind==="drop"&&r.dropMeta))?[{kind:r.kind,...r.jewel?{jewel:r.jewel}:{},...r.dropMeta?{value:r.value,dropMeta:r.dropMeta}:{},x:r.x')
patch_once('for(const i of e.pickups)this.dropPickup(i.kind,i.x,i.y,0,i.kind==="mystery"?Ux(i.src??""):i.ref,i.quality,i.src);','for(const i of e.pickups){this.dropPickup(i.kind,i.x,i.y,i.jewel?2:(i.value??0),i.kind==="mystery"?Ux(i.src??""):i.ref,i.quality,i.src,false,true);const pk=this.pickups.at(-1);if(pk&&i.jewel)pk.jewel=i.jewel;if(pk&&i.dropMeta)pk.dropMeta=i.dropMeta}')
patch_once('if(i&&c!==null&&!r&&this.itemTier()>=L5)', 'if(false&&i&&c!==null&&!r&&this.itemTier()>=L5)')
patch_once('function BC(a){const e=a.gear.map', 'function BC(a){const e=coffeeJewelIcons(a.jewels)+a.gear.map')
patch_once('for(const i of o.gear)t.push(', 'for(const [key,count] of Object.entries(o.jewels??{})){const j=na(key);if(j)t.push(`<li>${e(Yn(j))} ×${count}</li>`)}for(const i of o.gear)t.push(')
patch_once('!((o=this.view)!=null&&o.drops.length))return;', '!((o=this.view)!=null&&o.drops.length)&&!this.view?.personalJewels&&!Object.keys(e.granted.jewels??{}).length)return;')
patch_once('this.box.innerHTML=this.quiet?\'<div class="gl-mine"></div>\'', 'this.box.innerHTML=this.quiet||e.personalJewels?\'<div class="gl-mine"></div>\'')
# Companion upgrades apply their effect in coffeeCompanionStats, without a passive callback.
patch_once('return DE(Ia(a.classDef),t.passive,s,s+(e.power??1))','return t.passive?DE(Ia(a.classDef),t.passive,s,s+(e.power??1)):t.desc(e.rank,a.skillMod(e.id))')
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
patch_once('var $,C,L;const c=s==="endless";','var $,C,L;coffeeSelectStage(s);coffeeUseJob(a.job);if(!i&&!a.dev){try{await coffeeRefresh()}catch{}}if(coffeeCastleLocked(s,a)){if(!ce)await os(a.id);return}t=Sn(t,!n);if(e?.difficulty)e={...e,difficulty:Sn(e.difficulty,!n)};const c=s==="endless";')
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
patch_once('}),Di=0,{ok:!0,sl:o','}),g.ended&&hB(a),Di=0,{ok:!0,sl:o')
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
           'const t=se;await Ys();if(se!==t||localSaveRetry||ih())throw new Error(d("Guardando la partida anterior…")+localSaveDetail());try{const s=await et("POST","op",a);')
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
source+='\n'+(ROOT/'scripts/v2-content-patches.js').read_text('utf8')
source+='\n'+(ROOT/'scripts/wiki-30.js').read_text('utf8')
source+='\n'+(ROOT/'scripts/storage.js').read_text('utf8')
source+='\n'+(ROOT/'scripts/rebirth.js').read_text('utf8')
source+='\n'+(ROOT/'scripts/thirdjob.js').read_text('utf8')
patch_once('function ga(a,e,t,s){qe(a,e,[{label:d("Cancelar")}', 'function ga(a,e,t,s,onCancel){qe(a,e,[{label:d("Cancelar"),run:onCancel}')
patch_once('function Ju(a){return La(FI(a),a.look.gender)}',
           'function Ju(a){return (FI(a).rank===4?(Be.lang==="en"?"✦ Third · ":"✦ 三轉 · "):"")+La(FI(a),a.look.gender)}')
patch_once('<div class="slot-job">${Ju(C)}', '<div class="slot-job${FI(C).rank===4?" p3-job":""}">${Ju(C)}')
patch_once('re.loadSheets(s?[Wo(oo(s))]:[])','re.loadSheets(["npc_counselor",...s?[Wo(oo(s))]:[]])')
patch_once('ce.setNpcAlert("captain",$G(e))','ce.setNpcAlert("captain",$G(e)),coffeeMentor.sync(ce,e)')
# Phase 2: Valkyrie NPC in Prontera Plaza, next to the expedition captain (Q6).
# Keep the captain closest to the spawn point even after the event NPC
# finishes loading. A tap between the captain and Valkyrie should select
# the nearest sprite, independent of registration order.
patch_once('[this.player.x,this.player.y]=this.spot(0,330)',
           '[this.player.x,this.player.y]=this.spot(48,330)')
patch_once('this.talkTo=this.npcs.find(n=>Math.hypot(n.x-e,n.y-t)<60)??null',
           'this.talkTo=this.npcs.reduce((near,n)=>Math.hypot(n.x-e,n.y-t)<(near?Math.hypot(near.x-e,near.y-t):60)?n:near,null)')
patch_once('ce.addNpc("captain","npc_knight",d("Capitán de expediciones"),d("Hablar con el capitán"),141,378,0,()=>OV(a))',
           'ce.addNpc("captain","npc_knight",d("Capitán de expediciones"),d("Hablar con el capitán"),141,378,0,()=>OV(a)),coffeeRebirth.enabled()&&ce.addNpc("valkyrie","npc_bishop",d("Valkyrie"),d("Hablar con la Valkyrie"),190,378,0,()=>coffeeRebirth.open(a,()=>void tc(a)))')
patch_once('function D0(){return[a3,P9,q9,I9,R9,B9,N9,O9,Q9,F9,z9,H9,tK,nK,oK,G9,U9,K9,V9,W9,X9]}',
           'function D0(){return coffeeWikiEntries()}')
v3_ui_news_zh = """## myRagnarok 3.0 完整更新日誌 — 2026 年 12 月 9 日

### 版本 3.0 — 轉生
- [新增] **轉生系統：** 二轉職業達到 Base 99 / Job 50 並通過影子對決試煉後，可在普隆德拉廣場找女武神轉生為高等初心者，再即時選擇轉生職業。轉生後 HP +25%，Job 上限提升至 70（+20 技能點），技能欄位 5 → 6 格。
- [新增] **13 個轉生職業：** 騎士領主、聖殿十字軍、超魔導師、智者、神射手、搞笑藝人、冷豔舞姬、神工匠、創造者、神官、武術宗師、十字刺客、神行太保（台灣原版名稱）。忍者／神槍手系無轉生形態（跟隨正史）。
- [新增] **62 個轉生技能：** Episode 9 原版技能（355–407）加後期追加技能（475–491，Wiki 會標示為後期追加）。轉生技能特效沿用官方客戶端原版 .str / .wav（聖母之頌、碎擊、手推車終結、武器精煉、火煙爆裂、靈魂吐息、靈魂虹吸等），其餘為程序特效。
- [新增] **第 4 階關卡 — 尼芙菲姆（Lv 61–70）：** 亡者國度，不死／影子主題，MVP 為亡靈君主。入場需要轉生職業、已通過葛拉斯海姆、GS ≥ 600。深淵湖（620）與葛拉斯海姆深層（640）今次未開放。
- [新增] **第 4 階裝備、首領卡片與寵物蛋：** 尼芙菲姆掉落第 4 階裝備；首領與小首領掉落綠寶石（翡翠適用範圍擴充至第 4 階）。
- [新增] **影子對決試煉：** 轉生前必先通過的單人試煉，在專用試煉關卡對戰自己職業的影子鏡像。
- [新增] **Phase 2 功能選擇：** /config 新增「Phase 2」分頁，可開關 17 項功能（預設開 12 項）。
- [注意] **高等初心者限制：** 未選擇轉生職業前，無法進入第 3 階、第 4 階關卡、無盡之塔與 MVP 競技場。

"""
v2_ui_news_zh = """## myRagnarok 2.3 完整更新日誌 — 2026 年 12 月 8 日

### 版本 2.3
- [新增] **二轉招牌大招特效重做（7 招）：** 暴風雪（巨型旋轉風雪漩渦，第 3 下必定冰凍）、怒雷強擊（全場金白雷陣）、阿修羅霸凰拳（爆氣光柱，移除誤借嘅商人金錢攻擊特效）、聖十字審判（十字形聖光光柱陣）、十字驅魔攻擊（地面驅魔魔法陣）、音速投擲（殘影連斬）、閃電衝擊（獵鷹俯衝）；怒雷強擊同十字驅魔攻擊用返官方客戶端原版特效轉換。
- [新增] **二轉技能特效第二批（17 招）：** 祭司光耀之堂（地面彩繪法陣）與聖壁（半透明護壁）；賢者地裂刺擊與天崩地裂、刺客影襲（3D 岩刺／暗影尖刺破土）；騎士長矛刺擊、保齡球重擊、連續刺擊、盾牌衝鋒（專屬特效）；吟遊詩人／舞孃 5 首歌曲共用地面演奏音符光環；賢者火山、洪水與刺客毒霧之地加返屬性符文。

### 版本 2.2
- [調整] **單人遠征全部有速度選項：** 單人遠征（包括 Tier 3：吉芬、哥布林營地／王座、金字塔、古城巴風特聖域）出發前可以揀 x1／x2／x3 速度；組隊、劇情關卡同 MVP 競技場維持 x1。x2／x3 唔會扣減掉落率。
- [調整] **掉寶光柱停留 10 秒：** 史詩以上裝備、卡片、寵物蛋同寶箱嘅光柱由約 3 秒加長到 10 秒，方便搵返未執嘅掉落；執到嗰陣光柱即刻消失。
- [修正] **Tier 3 掉落品階回復正常：** 修正 Tier 3 關卡全部掉神話裝嘅問題（原版設定），而家按正常權重出品階；高難度 Tier 3 仍有少量神話機會，MVP Boss 保持史詩起跳。

### 版本 2.1
- [新增] **精準掉落系統：** 地下顯示就係你會收到嘅嘢——開場派一個每場專用 seed，打怪嗰陣即刻 roll 定跌邊件、咩品階，地下直接顯示真物品、真品質同對應顏色光柱；埋單嗰陣 server 用同一個 seed 計返同一件，100% 一致。
- [新增] **要執先有：** 裝備、卡片、寵物蛋要行過去執到先至係你嘅，埋單只派返你執過嗰啲，冇執過嘅唔會派（同寶箱一樣）。
- [調整] **掉寶光柱加長加高：** 光柱加長到過頂，愈高階愈長愈光；取消同畫面 10 支上限；有光柱嗰陣地面光暈會減淡，唔再重疊。

### 版本 2.0
- [新增] **myRagnarok 2.0：** 遊戲標題、頁尾與各頁面全面更新為 2.0，基於官方 0.9.1 版本。

### 新關卡與頭目
- [新增] **夢羅克金字塔（Lv 41–50）：** 新增關卡，MVP 俄塞里斯；入場門檻 GS 380。
- [新增] **古城巴風特聖域（Lv 51–60，Tier 3 巔峰）：** 擊敗俄塞里斯且達 GS 460 後，向廣場「遠征隊長」報名挑戰獸人英雄與巴風特，支援單人與 3 人組隊及綠寶石掉落。
- [新增] **頭目寵物：** 俄塞里斯與巴風特寵物蛋。

### 職業與二轉
- [新增] **跆拳、忍者、神槍手開放建立：** 創角即可選擇，連帶解鎖拳聖與悟靈士的二轉路線。
- [新增] **忍者與神槍手宗師突破：** 達 Job Lv 50 通關普隆德拉城後可晉升二階職等，解鎖第 5 技能欄、專精天賦與無盡之塔／排行榜入場資格。

### 掉落、戰鬥與掉寶顯示
- [調整] **法師三系箭無上限：** 每次升階每目標多一支箭，不再封頂。
- [調整] **法師箭可觸發卡片：** 三系箭最多可抽 10 張目標卡片，並可抽傷害加成卡。
- [調整] **x2／x3 倍速無損掉落：** 單人 x2 或 x3 倍速不再扣減基礎裝備、卡片與寵物蛋掉落率。
- [新增] **全職業專屬武器納入掉落表：** 書本、拳套、樂器、鞭子、高階拳刃、風魔手裡劍、來福槍／霰彈槍與跆拳武器已全面加入怪物掉落。
- [新增] **掉寶率倍率：** 管理面板「經濟與紀錄」可設定掉寶率倍率（×1–×5），即時顯示實際機率；基礎掉落率改以百分比顯示；寵物蛋掉落率正式生效。
- [新增] **RO 風格掉寶光柱：** 史詩以上裝備跌落時有品質色光柱，卡片紫金光柱、寵物蛋柔色光暈、寶箱金色光柱；同畫面最多 10 支，Options 可開關；史詩以上與卡／蛋有提示音效。

### 寵物、染色與收藏
- [新增] **秘密寵物：** 闇蛇王與 Ms008 寵物蛋可透過遊戲內取得。
- [新增] **染色里程碑：** 青銅哨兵（塔 15 層）、黑衛（30 層）、暗影（75 層）、皇家金（100 層）。

### 交易、組隊與排行榜
- [新增] **玩家交易正式實裝：** 伺服器端原子交易，支援精煉礦石（神之金屬、鋁、強化金屬 I/II）與交易紀錄。
- [新增] **排行榜與稀有掉落榜：** 接入真實數據；組隊拾取貪婪逾時自動分配。
- [新增] **每週 MVP 競技場賞金：** Ms008 競技場每週重複通關賞金；訓練室 2.0 新增木樁切換、技能 DPS 佔比與試裝寵物。

### 管理與除錯工具
- [新增] **設定面板（/config）：** 1234 通行碼解鎖，22 項遊戲設定集中管理，附變更紀錄。
- [新增] **角色除錯控制器（/config 分頁 11）：** 可直接編輯角色職業、專精、等級與各項屬性數值，附操作紀錄。
- [新增] **遊戲內管理與除錯面板：** 整合至普隆德拉廣場底部介面列（設定齒輪旁），輸入 1234 通行碼即可在遊戲內用滑桿與按鈕調整設定、逐分頁套用，無需編輯原始 JSON。

### 介面、語言與體驗
- [新增] **公告走馬燈可手動關閉：** 底部公告列新增關閉（✕）按鈕，15 秒後自動隱藏，並可於「設定 → 遊戲」重新開啟。
- [調整] **語言：** 預設繁體中文，只保留繁體中文與 English。
- [調整] **移除 5 分鐘閒置踢出：** 在廣場閒置不再被踢出遊戲。
- [修正] **Relic 中文名稱：** 中文介面統一使用「神話」。
- [修正] **設定面板解鎖修正：** 修正跨來源驗證導致 /config 無法解鎖的問題。

"""
v3_ui_news_en = """## myRagnarok 3.0 Full Changelog — December 9, 2026

### Version 3.0 — Transcendent
- [New] **Rebirth system:** A 2nd-job character at Base 99 / Job 50 who clears the Shadow Duel trial can talk to the Valkyrie in Prontera Plaza to rebirth as a High Novice, then immediately pick a transcendent job. After rebirth: HP +25%, Job cap raised to 70 (+20 skill points), skill slots 5 → 6.
- [New] **13 transcendent jobs:** Lord Knight, Paladin, High Wizard, Professor, Sniper, Clown, Gypsy, Whitesmith, Creator, High Priest, Champion, Assassin Cross, Stalker (Taiwan RO Online original names). The ninja / gunslinger lines have no transcendent form (following official RO).
- [New] **62 transcendent skills:** The Episode 9 original skills (355–407) plus the later-added wave (475–491, labelled later-wave in the wiki). Skill effects use genuine .str / .wav converted from the official client where they exist (Assumptio, Meltdown, Cart Termination, Weapon Refine, Napalm Vulcan, Soul Change, Soul Burn, and more); the rest are procedural.
- [New] **Tier 4 stage — Niflheim (Lv 61–70):** The land of the dead, undead / shadow themed, MVP Lord of Death. Entry needs a transcendent job, Glast Heim cleared, and GS ≥ 600. Abyss Lake (620) and Glast Heim Depths (640) are not open this time.
- [New] **Tier 4 gear, boss cards, and pet eggs:** Niflheim drops tier 4 gear; bosses and mini-bosses drop emeralds (emerald eligibility extended to tier 4).
- [New] **Shadow Duel trial:** A solo trial that must be cleared before rebirth — fight a shadow mirror of your own class in a dedicated trial stage.
- [New] **Phase 2 function selection:** A new "Phase 2" tab in /config toggles 17 functions (12 on by default).
- [Note] **High Novice limits:** Until a transcendent job is chosen, a High Novice cannot enter tier 3 / tier 4 stages, the Endless Tower, or the MVP arena.

"""
v2_ui_news_en = """## myRagnarok 2.3 Full Changelog — December 8, 2026

### Version 2.3
- [New] **Second-job signature skill effects redone (7 skills):** Storm Gust (giant rotating blizzard vortex, 3rd hit forces freeze), Lord of Vermilion (arena-wide golden lightning array), Asura Strike (ki pillars, wrongly borrowed Mammonite effect removed), Grand Cross (cross-shaped holy pillar array), Magnus Exorcismus (ground exorcism magic circle), Sonic Blow (afterimage slashes), Blitz Beat (diving falcon); Lord of Vermilion and Magnus Exorcismus use genuine effects converted from the official client data.
- [New] **Second-job skill effects, second batch (17 skills):** Priest Sanctuary (painted ground magic circle) and Safety Wall (translucent wall); Sage Earth Spike and Heaven's Drive, Assassin Grimtooth (3D rock / shadow spikes breaking through the ground); Knight Brandish Spear, Bowling Bash, Pierce, Shield Charge (dedicated effects); Bard / Dancer 5 songs share a ground music-note aura; Sage Volcano, Deluge and Assassin Venom Dust gain elemental runes.

### Version 2.2
- [Change] **Speed option for all solo expeditions:** Solo expeditions (including Tier 3: Geffen, Goblin Camp / Throne, Pyramid, Glast Heim Sanctum) now offer x1 / x2 / x3 speed before starting; parties, story stages, and the MVP arena stay at x1. x2 / x3 does not reduce drop rates.
- [Change] **Loot beams last 10 seconds:** Beams for Epic+ gear, cards, pet eggs, and chests now last 10 seconds (was about 3), so uncollected drops stay easy to find; the beam disappears immediately when picked up.
- [Fix] **Tier 3 drop quality back to normal:** Fixed Tier 3 stages dropping only Mythic gear (an upstream design); quality now follows the normal weights, with a small Mythic chance on high-difficulty Tier 3 and an Epic floor for MVP bosses.

### Version 2.1
- [New] **Accurate drop system:** What you see on the ground is what you get — each run gets a unique seed, the drop (item and quality) is rolled the moment the monster dies, and the ground shows the real item, real quality, and matching beam color; at settlement the server recomputes the same item from the same seed, 100% identical.
- [New] **Pick it up to keep it:** Gear, cards, and pet eggs are yours only if you walk over and pick them up; settlement grants only what you collected, uncollected drops are lost (same as chests).
- [Change] **Taller loot beams:** Beams are taller (past the top of the screen) and brighter for higher tiers; the 10-beam on-screen cap is removed; the ground glow dims while a beam is active so they no longer overlap.

### Version 2.0
- [New] **myRagnarok 2.0:** Title, footer, and all pages updated to 2.0, based on official build 0.9.1.

### New Stages & MVPs
- [New] **Morroc Pyramids (Lv 41–50):** New stage with MVP Osiris; entry requirement GS 380.
- [New] **Glast Heim Sanctum (Lv 51–60, Tier 3 pinnacle):** After defeating Osiris with GS 460, sign up with the Plaza Expedition Captain to challenge Orc Hero and Baphomet, solo or in a 3-player party, with jewel drops.
- [New] **Boss pets:** Osiris and Baphomet pet eggs.

### Jobs & Second Jobs
- [New] **Taekwon, Ninja, and Gunslinger available at creation:** Pick them when creating a character, unlocking the Star Gladiator and Soul Linker second-job paths.
- [New] **Ninja & Gunslinger Master breakthrough:** At Job Lv 50, clear Prontera Castle to advance to rank 2, unlocking a 5th skill slot, mastery talents, and Endless Tower / Ladder access.

### Drops, Combat & Loot Display
- [Change] **Wizard bolts uncapped:** Every rank-up adds one arrow per target, no cap.
- [Change] **Wizard bolts trigger cards:** All three bolts can draw up to 10 target cards and damage bonus cards.
- [Change] **x2 / x3 speed no longer cuts drops:** Solo x2 or x3 speed keeps 100% base gear, card, and pet egg drop rates.
- [New] **All job weapons added to drop tables:** Books, Knuckles, instruments, whips, high-tier katars, shurikens, rifles / shotguns, and taekwon weapons now drop from monsters.
- [New] **Drop-rate multiplier:** Set a drop-rate multiplier (x1–x5) in the Admin Panel (Economy & Records) with live effective rates shown; base rates now display as percentages; pet egg rates now actually apply.
- [New] **RO-style loot beams:** Epic+ gear drops show quality-colored beams, cards get a violet-gold beam, pet eggs a soft halo, chests a gold beam; max 10 beams on screen, toggleable in Options; chime for Epic+ and card/egg drops.

### Pets, Dyes & Collection
- [New] **Secret pets:** Dark Snake Lord and Ms008 pet eggs obtainable in-game.
- [New] **Dye milestones:** Bronze Sentry (Tower 15), Black Guard (30), Shadow (75), Royal Gold (100).

### Trading, Parties & Ladder
- [New] **Player trading live:** Server-side atomic trading, supporting refining ores (Oridecon, Elunium, enriched ores I/II) with trade history.
- [New] **Ladder & rare-drop board:** Now backed by real data; party loot greed timeout auto-assigns.
- [New] **Weekly MVP arena bounty:** Weekly repeatable Ms008 arena bounty; Training Room 2.0 adds dummy switching, skill DPS share, and pet try-outs.

### Admin & Debug Tools
- [New] **Config panel (/config):** Unlock with code 1234; 22 game settings in one place with a change log.
- [New] **Character Debug Controller (/config Tab 11):** Directly edit character job, specialization, level, and stats, with an audit log.
- [New] **In-Game Admin & Debug Panel:** Integrated into the Prontera Plaza bottom bar (next to the settings gear). Unlock with 1234 to tune settings via sliders and buttons with per-tab Apply — no raw JSON editing needed.

### Interface, Language & Experience
- [New] **Closable announcement marquee:** Close (x) button on the bottom announcement banner, auto-hides after 15 seconds, re-enable in Options → Game.
- [Change] **Language:** Traditional Chinese by default; only Traditional Chinese and English offered.
- [Change] **Removed the 5-minute idle kick:** Idling in the plaza no longer kicks you out.
- [Fix] **Relic Chinese name:** Now consistently 神話 in the Chinese UI.
- [Fix] **Config unlock fix:** Fixed cross-origin verification that blocked /config unlock.

"""
patch_once('const g3=`# Changelog\n', 'const g3=`# Changelog\n\n' + v3_ui_news_zh + v2_ui_news_zh)
patch_once('pV=`# 更新紀錄\n', 'pV=`# 更新紀錄\n\n' + v3_ui_news_zh + v2_ui_news_zh)
patch_once('hV=`# Changelog\n', 'hV=`# Changelog\n\n' + v3_ui_news_en + v2_ui_news_en)
source+='\nexport const preservedRules={items:Ae,monsters:Xe,stages:pt,story:We,prices:hb,weaponPrice:Ml,drops:qi,cardDrops:dg,cardIds:Object.keys(Zt),petDrops:$n,qualities:Ue,gearCap:Fl(1)};export const preservationFunctions={refine:D_.toString(),refineOre:pb.toString(),dropRate:ry.toString(),quality:BE.toString(),affixes:Sh.toString()};\n'
# Use the shipped character panel tree renderer for the game.
shared=(ROOT/'reference/shared.js').read_text('utf8')
# The legacy roll reduces a finite nonzero pierce count to one. Keep the roll
# for untouched rows and add its chance component to explicitly edited counts.
pierce_roll='a8(s.pierce?Math.round(s.pierce(n)):0,this.pierceChance(a,r))'
assert shared.count(pierce_roll)==1
shared=shared.replace(pierce_roll,'(s.coffeePierce?.()==null?'+pierce_roll+':s.coffeePierce()+a8(0,this.pierceChance(a,r)))')
# Phase 2: Tier 4 weapon multiplier. Wb only lists tiers 1-3, so tier-4 gear
# affixes would silently fall back to the tier-1 multiplier (m1() ?? Wb[0]).
# w0(t) gives weaponMult 1.1**(t-1), so w0(4) = 1.331.
assert shared.count('Wb=[w0(1),w0(2),w0(3)]')==1
shared=shared.replace('Wb=[w0(1),w0(2),w0(3)]','Wb=[w0(1),w0(2),w0(3),w0(4)]')
# Phase 2: Lord of Death card (custom id 300298, following 300297 Goblin
# King). de() registers it in Df, which builds cardDrops (dg) and cardIds
# (Zt); without this the engine has no such card and it can never drop.
# X(.12) is +12% damage, matching admin/item-library.json.
assert shared.count('de(300297,"goblin_king","shoes",3,[X(.1)]);')==1
shared=shared.replace('de(300297,"goblin_king","shoes",3,[X(.1)]);',
                      'de(300297,"goblin_king","shoes",3,[X(.1)]);de(300298,"lord_of_death","armor",4,[X(.12)]);')
# ES module imports follow live bindings. Limit practice definitions to one synchronous combat/UI call.
for old,new in [('const rt={},I1=', 'let rt={};const I1='),('dK={},Js={},JT=5','dK={};let Js={};const JT=5')]:
    assert shared.count(old)==1,old
    shared=shared.replace(old,new)
shared+='\nexport function coffeeTrialContext(reg,fn){const nodes=Js,skills=rt;Js=reg.nodes;rt=reg.skills;try{return fn()}finally{Js=nodes;rt=skills}}\n'
for old,new in [
    ('src:o.id,poison:i,power:e.stats.powerMelee','src:o.id,poison:i,poisonAlreadyScaled:true,power:e.stats.powerMelee'),
    ('{fx:Hu(t,e,kT(),400,.5),hit:Ba.FIREHIT}', '{fx:Hu(t,e,kT(),400,.5),hit:{...Ba.FIREHIT,element:"fire"}}'),
    ('{fx:Hu(t,e,[Xa("tex_icearrow")],400,.5),hit:{slow:1', '{fx:Hu(t,e,[Xa("tex_icearrow")],400,.5),hit:{element:"water",slow:1'),
    ('{fx:Ea("str_lightning",t,e,.55,0),hit:Ba.WINDHIT}', '{fx:Ea("str_lightning",t,e,.55,0),hit:{...Ba.WINDHIT,element:"wind"}}'),
    ('>=t.row*JT','>=(t.coffeePoints??t.row*JT)'),('>=o.row*JT','>=(o.coffeePoints??o.row*JT)'),
    ('>=(((o=Js[a])==null?void 0:o.maxRank)??0)','>=requiredTalentRank(t,Js[a])')]:
    assert shared.count(old)==1,old
    shared=shared.replace(old,new)
for old,new in [
    ('if(this.shot=a,!this.fire(e,a))return!1;for(const n of ha.cast)', 'if(this.shot=a,!this.fire(e,a))return!1;e.coffeeOnCast?.(this,a);for(const n of ha.cast)'),
    ('this.activeLeft=s.uptime*(1+n.duration),s.cdFromCast','this.activeLeft=s.uptime*(1+n.duration),o.coffeeOnCast?.(this,null),s.cdFromCast'),
    ('onPlayerHit(a,o){var l,d;if(this.timer>0)return;this.startCooldown(a);','onPlayerHit(a,o){var l,d;if(this.timer>0)return;this.startCooldown(a);a.coffeeOnCast?.(this,{e:o});'),
    ('mark:o.eff("mark")+ie(e,"detectMark"),markTime:Fd,src:"detecting"', 'mark:e.coffeeHit(o.id)?.mark??o.eff("mark")+ie(e,"detectMark"),markTime:e.coffeeHit(o.id)?.markTime??Fd,src:o.id'),
    ('{blind:.7,weaken:.5,weakenTime:.7}', '{blind:e.coffeeHit(o.id)?.blind??.7,weaken:e.coffeeHit(o.id)?.weaken??.5,weakenTime:e.coffeeHit(o.id)?.weakenTime??.7}'),
    ('{weaken:QC+ie(e,"divestWeak"),weakenTime:ZC+ie(e,"divestTime")}', '{weaken:e.coffeeHit(o.id)?.weaken??QC+ie(e,"divestWeak"),weakenTime:e.coffeeHit(o.id)?.weakenTime??ZC+ie(e,"divestTime")}'),
    ('u.stunUntil=Math.max(u.stunUntil,e.time+m),(i||l)', 'e.coffeeSleep(u,o.id,m),(i||l)'),
    ('l.stunUntil=Math.max(l.stunUntil,e.time+i*(l.def.boss?.5:1))','e.coffeeSleep(l,o.id,i*(l.def.boss?.5:1))'),
    ('deityMod(e){const a=this.skillDeity();','deityMod(e){const a=e.id.startsWith("coffee_deity_")&&rt[e.id]?.coffeeKind==="normal"?{item:e.id,vals:[1]}:this.skillDeity();'),
    ('const e=aT[t.id];if(e)return e;', 'const e=aT[rt[t.id]?.coffeeBase??t.id];if(e)return e;'),
    ('function dM(t){if(t.id.startsWith("atk_"))','function dM(t){if((rt[t.id]?.coffeeBase??t.id).startsWith("atk_"))'),
    ('s.mod(o,a.vals.length)','s.mod(o,coffeeDeityRanks(e.id,a.vals.length))'),
    ('return a&&a.item===e?a.vals.length:0','return a&&(a.item===e||rt[a.item]?.coffeeBase===e)?coffeeDeityRanks(a.item,a.vals.length):0'),
    ('deityTexts(e,a){return dM(e).map(o=>ga(o.text(a)))}','deityTexts(e,a){return dM(e).map(o=>ga(o.text(coffeeDeityRanks(e.id,a))))}')]:
    assert shared.count(old)==1,old
    shared=shared.replace(old,new)
shared='import {completePromotionTrees,requiredTalentRank} from"./coffee-talents.mjs";\n'+shared+'\ncompletePromotionTrees(Js,sc,rt,dK);\n'
shared='import {deityRanks as coffeeDeityRanks} from"./coffee-rewards.mjs";\n'+shared
for signature,body in [
    ('function Rg(t){',"const libraryRule=coffeeGear[t];if(libraryRule?.name)return libraryRule.name;if(libraryRule?.template)t=libraryRule.template;"),
    ('function YX(t,e){',"t=coffeeGear[t]?.template??t;"),
    ('function qg(t){',"const libraryRule=coffeeCards[t];if(libraryRule?.name)return libraryRule.name;if(libraryRule?.template)t=libraryRule.template;"),
    ('function KY(t){',"const libraryRule=coffeeGear[t];if(libraryRule?.icon)return libraryRule.icon;if(libraryRule?.template)t=libraryRule.template;"),
    ('function $Y(t){',"const libraryRule=coffeeGear[t];if(libraryRule?.icon)return libraryRule.icon;if(libraryRule?.template)t=libraryRule.template;"),
    ('function YY(t){',"const libraryRule=coffeeCards[t];if(libraryRule?.icon)return libraryRule.icon;if(libraryRule?.template)t=libraryRule.template;"),
    ('function YJ(t){',"if(Array.isArray(t))return t.every(coffeeValidRoll);"),
    ('function B8(t){',"if(!Number.isInteger(t.value)&&Object.hasOwn(coffeeFactories,t.stat))return coffeePreciseBonus(coffeeFactories[t.stat](t.value));"),
    ('function WJ(t,e=1,a=0,o){',"const preset=coffeeGear[a]?.affixes?.[t];if(preset?.pool)return coffeeAffixes(preset);return coffeeSystemDraw(coffeeAffixCount(a,t),t,e,a,o)}function coffeeOriginalDraw(t,e,a,o){")]:
    assert shared.count(signature)==1,signature
    shared=shared.replace(signature,signature+body)
for old,new in [('_n(t.value*e*100,1)','coffeeRollText(t.value*e*100,1)'),
                ('_n(t.value*s*100,1)','coffeeRollText(t.value*s*100,1)')]:
    assert shared.count(old)==1,old
    shared=shared.replace(old,new)
# A previously cached manifest can lack a newly introduced sheet entirely.
manifest_fetch='fetch(`${Ys}manifest.json${a}`)'
assert shared.count(manifest_fetch)==1
shared=shared.replace(manifest_fetch,'fetch(`${Ys}manifest.json${a}`,{cache:"no-cache"})')
# Sprite catalog: one fetch at boot instead of 255 per-sprite JSON fetches.
# (Sprite PNGs are already lazy: only ui_/npc_/chest_ sheets load their image
# at boot; the rest load on first use via sheet(). The JSONs were the remaining
# per-sprite boot cost.)
catalog_fetch='this.manifest=await(await fetch(`${Ys}manifest.json${a}`,{cache:"no-cache"})).json();const o=this.manifest;'
assert shared.count(catalog_fetch)==1
shared=shared.replace(catalog_fetch,'this.manifest=await(await fetch(`${Ys}manifest.json${a}`,{cache:"no-cache"})).json();const coffeeSpriteCatalog=await(await fetch(`${Ys}sprite-catalog.json`,{cache:"no-cache"})).json();const o=this.manifest;')
sprite_block='i.map(async u=>{const m=Ys+o.sprites[u],h=await(await fetch(m)).json(),p=m.slice(0,m.lastIndexOf("/")+1);nD.test(u)?this.sheets.set(u,new fx(u,await Qs.load(p+h.image),h)):this.sheets.set(u,new fx(u,p+h.image,h)),c()})'
assert shared.count(sprite_block)==1
shared=shared.replace(sprite_block,'i.map(async u=>{const m=Ys+o.sprites[u],h=coffeeSpriteCatalog.sprites[u],p=m.slice(0,m.lastIndexOf("/")+1);if(!h)throw new Error(`Sprite no extraído: ${u}`);nD.test(u)?this.sheets.set(u,new fx(u,await Qs.load(p+h.image),h)):this.sheets.set(u,new fx(u,p+h.image,h)),c()})')
revive='()=>"Revives una vez por partida con toda la vida"'
assert shared.count(revive)==1
shared=shared.replace(revive,'n=>Math.round(n)===1?"Revives una vez por partida con toda la vida":"每局可滿血復活 "+Math.round(n)+" 次"')
affinity_cards,affinity_combat=(ROOT/'scripts/combat-affinities.js').read_text('utf8').split('function coffeeTargetMultiplier')
shared+='\n'+affinity_cards+'\ncoffeeInstallAffinityCards(Df);\n'+(ROOT/'scripts/item-library.js').read_text('utf8')
# Update Morroc Pyramids stage (Lv 41-50, GS 380, MVP Osiris) + monster stats + starter kit + waves.
for old,new in [
    ('Q({id:"orc_skeleton",name:"Orc Skeleton",level:1,hp:300,speed:78,damage:18,exp:9,radius:18,undead:!0})',
     'Q({id:"orc_skeleton",name:"Orc Skeleton",level:42,hp:4600,speed:92,damage:44,exp:24,radius:18,undead:!0})'),
    ('Q({id:"osiris",name:"Osiris",level:1,hp:33e3,speed:86,damage:60,exp:550,radius:41,boss:"mvp",undead:!0,scale:1.5})',
     'Q({id:"osiris",name:"Osiris",level:50,hp:33e3,speed:86,damage:60,exp:2400,radius:41,boss:"mvp",undead:!0,scale:1.5,lootRolls:2})'),
    ('Q({id:"osiris",name:"Osiris",level:50,hp:33e3,speed:86,damage:60,exp:2400,radius:41,boss:"mvp",undead:!0,scale:1.5,lootRolls:2})',
     'Q({id:"osiris",name:"Osiris",level:50,hp:33e3,speed:86,damage:60,exp:2400,radius:41,boss:"mvp",undead:!0,scale:1.5,lootRolls:2});Q({id:"lord_of_death",name:"Lord of Death",level:70,hp:8e4,speed:96,damage:90,exp:5000,radius:42,boss:"mvp",undead:!0,scale:1.8});Q({id:"shadow_mirror",name:"Shadow Mirror",level:99,hp:1e5,speed:140,damage:85,exp:3000,radius:36,boss:"mvp",undead:!0,scale:2})'),
    # Phase 2 job-name translations (zh-TW, Taiwan RO Online original names, Q12).
    ('"Soul Linker":"悟靈士",',
     '"Soul Linker":"悟靈士","Ninja Master":"忍者大師","Gunslinger Master":"神槍手大師","High Novice":"高等初心者","Lord Knight":"騎士領主",Paladin:"聖殿十字軍","High Wizard":"超魔導師",Professor:"智者",Sniper:"神射手",Clown:"搞笑藝人",Gypsy:"冷豔舞姬",Whitesmith:"神工匠",Creator:"創造者","High Priest":"神官",Champion:"武術宗師","Assassin Cross":"十字刺客",Stalker:"神行太保","Aura Blade":"氣刃斬",Parrying:"格擋",Concentration:"心神凝聚","Tension Relax":"放鬆",Frenzy:"狂怒之力","Spiral Pierce":"螺旋擊刺","Traumatic Blow":"重創打擊","Vital Strike":"要害打擊","Gloria Domini":"聖光十字","Martyr\'s Reckoning":"犧牲祈禱","Battle Chant":"戰鬥聖歌","Shield Chain":"盾牌連鎖","Soul Drain":"吸魂術","Stave Crasher":"法杖重擊","Mystical Amplification":"魔力增幅","Napalm Vulcan":"念力連擊",Ganbantein:"破魔之陣","Gravitation Field":"重力原野",Indulge:"放縱","Soul Exhale":"靈魂吐息","Soul Siphon":"靈魂虹吸","Mind Breaker":"心靈破壞",Foresight:"預見","Blinding Mist":"迷霧之牆","Fiber Lock":"蛛網束縛","Double Casting":"雙重施法","Falcon Eyes":"鷹眼","Falcon Assault":"獵鷹突擊","Focused Arrow Strike":"集中箭擊","Wind Walker":"風行者","Vulcan Arrow":"火神之箭","Sheltering Bliss":"庇護之樂","Marionette Control":"傀儡操控",Hermode:"赫爾默德之杖","Tarot Card of Fate":"命運塔羅牌","Shattering Strike":"碎擊","Create Coins":"製造金幣","Create Nuggets":"製造金塊","Cart Boost":"手推車加速","Upgrade Weapon":"武器精煉","Cart Termination":"手推車終結技","Maximum Power Thrust":"極限推進","Aid Condensed Potion":"濃縮藥水投擲","Full Protection":"完全保護","Acid Demonstration":"強酸火煙瓶",Assumptio:"聖母之祈福",Basilica:"聖域",Meditatio:"冥想術","Mana Recharge":"魔力回充","Raging Palm Strike":"怒雷掌","Glacier Fist":"冰川拳","Chain Crush Combo":"連環碎擊",Zen:"禪定","Advanced Katar Mastery":"高等拳刃精通","Enchant Deadly Poison":"致命塗毒","Soul Destroyer":"心靈震波","Meteor Assault":"黑暗瞬間","Create Deadly Poison":"製造劇毒",Stealth:"潛行","Counter Instinct":"反擊直覺",Preserve:"自由保護","Divest All":"全身剝除",'),
    ('function FJ(t=1){return t>=2?Aw+1:Aw}',
     'function FJ(t=1){return t>=3?Aw+2:t>=2?Aw+1:Aw}'),
    ('taekwon:[2301]', 'taekwon:[1801,2301]'),
    ('{from:0,to:90,pool:["poring","lunatic","fabre"],perSecond:1.2,maxAlive:40},{from:90,to:180,pool:["poring","lunatic","drops","picky","roda_frog"],perSecond:2,maxAlive:70}',
     '{from:0,to:90,pool:["poring","lunatic","fabre","pupa"],perSecond:1.2,maxAlive:40},{from:90,to:180,pool:["poring","lunatic","drops","picky","roda_frog","peco_egg","chonchon"],perSecond:2,maxAlive:70}'),
    ('id:"soul_linker",base:"taekwon",name:"Soul Linker",desc:"Conjuros de espíritu y protecciones Ka.",hp:220,speed:160,armor:0,start:"tornado_kick",castAction:"cast",tier:"extended",scaling:"magic",rank:2}]',
     'id:"soul_linker",base:"taekwon",name:"Soul Linker",desc:"Conjuros de espíritu y protecciones Ka.",hp:220,speed:160,armor:0,start:"tornado_kick",castAction:"cast",tier:"extended",scaling:"magic",rank:2},{id:"ninja_master",base:"ninja",name:"Ninja Master",desc:"Maestría Kagerou/Oboro de rango 2: 6 skills shinobi exclusivas, Torre Infinita y 5 ranuras de skill.",hp:235,speed:165,armor:0,start:"shuriken",castAction:"attack",tier:"extended",scaling:"ranged",rank:2},{id:"gunslinger_master",base:"gunslinger",name:"Gunslinger Master",desc:"Maestría Rebellion de rango 2: 6 skills de artillería exclusivas, Torre Infinita y 5 ranuras de skill.",hp:245,speed:155,armor:0,start:"triple_action",castAction:"attack",tier:"extended",scaling:"ranged",rank:2},{id:"high_novice",name:"High Novice",desc:"Novicio renacido: vuelve a empezar desde el nivel 1 para trascender.",hp:100,speed:150,armor:0,start:"bash",castAction:"attack2",tier:"first",scaling:"melee",rank:1},{id:"lord_knight",base:"knight",name:"Lord Knight",desc:"Caballero trascendido: aura, frenesí y lanzas en espiral.",hp:450,speed:150,armor:1,start:"spiral_pierce",castAction:"attack2",tier:"first",scaling:"melee",rank:3,mount:"peco"},{id:"paladin",base:"crusader",name:"Paladin",desc:"Cruzado trascendido: luz sagrada, sacrificio y escudo encadenado.",hp:475,speed:150,armor:1,start:"shield_chain",castAction:"attack2",tier:"first",scaling:"melee",rank:3,mount:"peco"},{id:"high_wizard",base:"wizard",name:"High Wizard",desc:"Mago trascendido: drenaje de almas, amplificación y campos de gravedad.",hp:256,speed:145,armor:0,start:"napalm_vulcan",castAction:"cast",tier:"first",scaling:"magic",rank:3},{id:"professor",base:"sage",name:"Professor",desc:"Sabio trascendido: almas, niebla y doble conjuro.",hp:300,speed:145,armor:0,start:"soul_siphon",castAction:"cast",tier:"first",scaling:"magic",rank:3},{id:"sniper",base:"hunter",name:"Sniper",desc:"Cazador trascendido: ojo de halcón y flechas certeras.",hp:288,speed:165,armor:0,start:"focused_arrow_strike",castAction:"attack",tier:"first",scaling:"ranged",rank:3},{id:"clown",base:"bard",name:"Clown",desc:"Bardo trascendido: flechas volcánicas y cartas del destino.",hp:275,speed:165,armor:0,start:"vulcan_arrow",castAction:"attack",tier:"first",scaling:"ranged",rank:3},{id:"gypsy",base:"bard",name:"Gypsy",desc:"Bailarina trascendida: flechas volcánicas y cartas del destino.",hp:275,speed:165,armor:0,start:"vulcan_arrow",castAction:"attack",tier:"first",scaling:"ranged",rank:3},{id:"whitesmith",base:"blacksmith",name:"Whitesmith",desc:"Herrero trascendido: fundición, carros y terminación.",hp:463,speed:145,armor:1,start:"cart_termination",castAction:"attack",tier:"first",scaling:"melee",rank:3},{id:"creator",base:"alchemist",name:"Creator",desc:"Alquimista trascendido: protección total y ácido.",hp:463,speed:145,armor:1,start:"acid_demonstration",castAction:"attack",tier:"first",scaling:"melee",rank:3},{id:"high_priest",base:"priest",name:"High Priest",desc:"Sacerdote trascendido: asumptio, basílica y meditación.",hp:338,speed:150,armor:1,start:"assumptio",castAction:"cast",tier:"first",scaling:"magic",rank:3},{id:"champion",base:"monk",name:"Champion",desc:"Monje trascendido: palmas, puños de hielo y combos.",hp:375,speed:150,armor:1,start:"raging_palm_strike",castAction:"attack",tier:"first",scaling:"melee",rank:3},{id:"assassin_cross",base:"assassin",name:"Assassin Cross",desc:"Asesino trascendido: venenos, destructor de almas y meteoros.",hp:313,speed:175,armor:0,start:"soul_destroyer",castAction:"attack",tier:"first",scaling:"melee",rank:3},{id:"stalker",base:"rogue",name:"Stalker",desc:"Pícaro trascendido: sigilo, contraataque y despojo total.",hp:256,speed:175,armor:0,start:"divest_all",castAction:"attack",tier:"first",scaling:"melee",rank:3}]'),
    ('goblin_camp:{map:"gef_fild09_sur",bgm:"geffen",start:[200,186],waves:_O,runLength:540,jobCap:20,jobExp:3,bosses:[{t:180,id:"goblin_leader"},{t:390,id:"goblin_king"}],',
     'goblin_camp:{map:"gef_fild09_sur",bgm:"geffen",start:[200,186],waves:_O,runLength:540,jobCap:20,jobExp:3,bosses:[{t:180,id:"goblin_leader"},{t:285,id:"goblin_steamrider"},{t:390,id:"goblin_king"}],')]:
    assert shared.count(old)==1,old
    shared=shared.replace(old,new)
pyramid_script='pyramid:{map:"payon_cave",bgm:"payon_cave",waves:[{from:0,to:120,pool:["zombie","skeleton","skel_archer"],perSecond:1.6,maxAlive:60},{from:120,to:270,pool:["skel_soldier","orc_skeleton","munak","whisper"],perSecond:2.8,maxAlive:120},{from:270,to:420,pool:["orc_skeleton","pirate_skel","bon_gun","horong"],perSecond:4.2,maxAlive:200},{from:420,to:540,pool:["orc_skeleton","skel_archer","pirate_skel","sohee","nine_tail"],perSecond:5.8,maxAlive:300}],runLength:540,jobCap:50,jobExp:3,mobLv:50,mobExp:8,mood:"cave",bosses:[{t:150,id:"ghostring"},{t:270,id:"wanderer"},{t:390,id:"deviling"},{t:540,id:"osiris"}],ramp:{hp:.104,damage:.3,gems:.25,full:450,early:{hp:.24,until:60}},climb:2.059,hpClimb:2.091,mobHp:.791,mobAtk:.857,mobDmg:.75,gemExp:.42,mobCurve:{like:"payon_cave",mult:2.1},bossHp:{ghostring:1200000,wanderer:1800000,deviling:2400000,osiris:8000000}},'
glast_heim_script='glast_heim:{map:"geffen_field",bgm:"geffen",waves:[{from:0,to:150,pool:["orc_skeleton","skel_archer","whisper"],perSecond:2.0,maxAlive:80},{from:150,to:330,pool:["orc_skeleton","pirate_skel","sohee","nine_tail"],perSecond:3.5,maxAlive:150},{from:330,to:480,pool:["orc_skeleton","pirate_skel","kobold","kobold_3"],perSecond:5.0,maxAlive:240},{from:480,to:600,pool:["orc_skeleton","kobold_3","sohee","nine_tail","wanderer"],perSecond:6.4,maxAlive:320}],runLength:600,jobCap:50,jobExp:3.5,mobLv:60,mobExp:17,mood:"gloom",bosses:[{t:150,id:"ghostring"},{t:330,id:"orc_hero"},{t:600,id:"baphomet"}],ramp:{hp:.11,damage:.32,gems:.25,full:500,early:{hp:.24,until:60}},climb:2.1,hpClimb:2.12,mobHp:.85,mobAtk:.9,mobDmg:.8,gemExp:.45,mobCurve:{like:"payon_cave",mult:2.65},bossHp:{ghostring:1800000,orc_hero:4200000,baphomet:12500000}},'
# Phase 2: Tier 4 Niflheim (Lv 61-70, GS 600, MVP Lord of Death) + Shadow Duel trial.
niflheim_script='niflheim:{map:"geffen_field",bgm:"geffen",waves:[{from:0,to:150,pool:["zombie","skeleton","skel_archer"],perSecond:2.2,maxAlive:80},{from:150,to:330,pool:["skeleton","skel_soldier","munak","whisper"],perSecond:3.8,maxAlive:150},{from:330,to:480,pool:["skel_soldier","orc_skeleton","pirate_skel","sohee"],perSecond:5.2,maxAlive:240},{from:480,to:660,pool:["orc_skeleton","pirate_skel","bon_gun","horong","whisper"],perSecond:6.8,maxAlive:340}],runLength:660,jobCap:70,jobExp:4,mobLv:70,mobExp:50,mood:"gloom",bosses:[{t:150,id:"ghostring"},{t:330,id:"wanderer"},{t:480,id:"deviling"},{t:660,id:"lord_of_death"}],ramp:{hp:.12,damage:.35,gems:.25,full:550,early:{hp:.24,until:60}},climb:2.15,hpClimb:2.18,mobHp:.9,mobAtk:.95,mobDmg:.85,gemExp:.5,mobCurve:{like:"payon_cave",mult:3.2},bossHp:{ghostring:2500000,wanderer:5000000,deviling:7000000,lord_of_death:20000000}},'
shadow_duel_script='shadow_duel:{map:"prt_throne",bgm:"prontera",waves:[{from:0,to:60,pool:["whisper","munak"],perSecond:1.5,maxAlive:30},{from:60,to:120,pool:["whisper","wanderer","munak"],perSecond:2.2,maxAlive:50}],runLength:180,jobCap:50,jobExp:2,mood:"gloom",bosses:[{t:120,id:"shadow_mirror"}],ramp:{hp:.12,damage:.35,gems:.25,full:550,early:{hp:.24,until:60}},climb:2.1,hpClimb:2.12,mobHp:1.1,mobAtk:1.1,mobDmg:1,bossHp:{shadow_mirror:6000000}},'
assert shared.count('prt_castle:{map:"prt_throne"')==1
shared=shared.replace('prt_castle:{map:"prt_throne"',pyramid_script+glast_heim_script+niflheim_script+shadow_duel_script+'prt_castle:{map:"prt_throne"')
shared=shared.replace('Coffee 1.0','myRagnarok')
# PP expands base equipment restrictions to second jobs, then applies weapon
# exceptions. Transcendent jobs inherit the resulting eligibility, including
# the Assassin bow exclusion. The input item catalog stays unchanged.
weapon_exceptions='for(const a of VO[t.wtype??""]??[])e.delete(a);'
assert shared.count(weapon_exceptions)==1
shared=shared.replace(weapon_exceptions,weapon_exceptions+
                      'for(const a of sc)if(a.rank===3&&e.has(a.base))e.add(a.id);')
shared=patch_shared(shared)
# Localized terms resolved by the existing live language bindings on the map
# picker and plaza. Leave the legacy string keys in the upstream sources.
for anchor,translations in [
    ('"Pirámides de Morroc":"夢羅克金字塔"', {
        'Glast Heim Sanctum':'古城聖域', 'Glast Heim':'古城', 'Niflheim':'尼芙菲姆',
        'Splendide':'斯普倫迪德','Laphine Meadows':'拉菲尼草原',"Nidhoggur's Shadow":'尼德霍格的影子',
        'Pinguicula':'捕蟲堇妖','Luciola Vespa':'魯修拉黃蜂','Naga':'那迦','Cornus':'獨角飛馬','Tendrilrion':'坦尼獅',
        'Lord of Death':'死靈騎士',
        'Tierra de los muertos':'亡者之國', 'Kafra de almacén':'倉庫卡普拉',
        'Hablar con la Kafra':'與倉庫卡普拉交談', 'Valkyrie':'女武神',
        'Hablar con la Valkyrie':'與女武神交談'}),
    ('"Pirámides de Morroc":"Morroc Pyramids"', {
        'Tierra de los muertos':'Land of the Dead', 'Kafra de almacén':'Kafra Storage',
        'Hablar con la Kafra':'Talk to Kafra', 'Hablar con la Valkyrie':'Talk to the Valkyrie'}),
]:
    assert shared.count(anchor)==1
    shared=shared.replace(anchor,anchor+','+json.dumps(translations,ensure_ascii=False)[1:-1])
# Body, palette and equipment lookups must resolve the same job. The shipped
# manifest lacks the two expanded awakenings and part of the rebirth roster.
old_body='function kP(t){return t.endsWith("_peco")&&!Ma.manifest.characters.bodies[t]?t.slice(0,-5):t}'
assert shared.count(old_body)==1
shared=shared.replace(old_body, """function kP(t) {
  const bodies=Ma.manifest.characters.bodies;
  if(bodies[t])return t;
  const mounted=t.endsWith("_peco");
  let job=mounted?t.slice(0,-5):t;
  while(job){
    if(mounted&&bodies[job+"_peco"])return job+"_peco";
    if(bodies[job])return job;
    if(job==="high_novice")return "swordsman";
    job=sc.find(entry=>entry.id===job)?.base;
  }
  return t;
}""")
shared=phase3_jobs.patch_shared(shared)
shared=phase3_stage.patch_shared(shared)
shared=phase3_skills.patch_shared(shared)
shared=phase3_fx.patch_shared(shared)
shared=phase3_gear.patch_shared(shared)
shared=phase3_languages.patch_shared(shared)
shared_path=client/'build/soul_linker-JI7_ZzFw.js'
if not shared_path.is_file() or shared_path.read_bytes()!=shared.encode('utf8'):
    shared_path.write_bytes(shared.encode('utf8'))
# Sprite catalog: boot loads all sprite defs in one fetch instead of 255.
_manifest=json.loads((client/'assets/manifest.json').read_text('utf8'))
_catalog={'sprites':{}}
for _sprite_id,_rel in _manifest['sprites'].items():
    _catalog['sprites'][_sprite_id]=json.loads((client/'assets'/_rel).read_text('utf8'))
write_if_changed(client/'assets/sprite-catalog.json',json.dumps(_catalog,separators=(',',':')))
patch_once('if(e&&u.run&&(u.runStage??a)===a)return{ok:!0,sl:!!u.sl&&!!u.runKey,cap:u.cap??null,seed:u.seed??null};', 'if(e&&u.run&&(u.runStage??a)===a){coffeeRunSpawn={stage:a,ids:u.coffeeExtra??[],rewards:u.coffeeRewards};return{ok:!0,sl:!!u.sl&&!!u.runKey,cap:u.cap??null,seed:u.seed??null}}')
patch_once('run:p.run,runStage:a,cap:b??void 0','run:p.run,runStage:a,coffeeExtra:p.extraMonsters??[],coffeeRewards:p.rewardRules,cap:b??void 0')
patch_once('function ZV(a){return eW(pt[a])}', 'function ZV(a){return eW(coffeeSpawnScript(a))}')
patch_once('Qt=q.net,u=q.started}a=u.char', 'Qt=q.net,u=q.started}coffeeTowerRules(u.talents??h?.talents??{},u.rewardRules??h?.rewardRules??{});a=u.char')
patch_once('async function os(a){', 'async function os(a){coffeeLeaveTower();coffeeUseJob(st(a)?.job);')
patch_once('this.script=pt[i]', 'this.script=coffeeSpawnScript(i)')
patch_once('.filter(O=>Xe[O]&&!Xe[O].boss),this.waveRef=', '.filter(O=>Xe[O]&&(!Xe[O].boss||this.script.coffeeExtra?.includes(O))),this.waveRef=')
patch_once('n=t5(e).map(i=>It[i]).filter(i=>i&&(a.talents[i.id]??0)<i.maxRank)', 'n=t5(e).map(i=>It[i]).filter(i=>i&&(a.talents[i.id]??0)<requiredTalentRank(e,i))')
patch_once('n:e.row*xi,branch:', 'n:e.coffeePoints??e.row*xi,branch:')
patch_once('${d("Requiere {talent} al máximo ({n}/{max}).",{talent:ot(i.name),n:a.talents[i.id]??0,max:i.maxRank})}', '← ${ot(i.name)} (${a.talents[i.id]??0}/${requiredTalentRank(e,i)})')
patch_once('(a.talents[E.id]??0)>=E.maxRank?', '(a.talents[E.id]??0)>=requiredTalentRank(M,E)?')
patch_once('(IL(e.job,e.jobLevel,e.talents)||!RL(e.talents))&&(e.talents=PE(Object.entries(e.talents),e.job,e.jobLevel,e.spec))','(localRepairTalentBuild(e))')
# Position is separate from the tier that controls unlocking and existing builds.
tree_start=source.index('function FA(')
tree_end=source.index('const Iu=',tree_start)
tree_view=source[tree_start:tree_end]
tree_view=tree_view.replace('const n=e5(s),','const n=e5(s).filter(node=>!node.coffeeRemoved),')
tree_view=tree_view.replace('filter(E=>It[E])','filter(E=>It[E]&&!It[E].coffeeRemoved)')
for expr in ('M.row','M.col','E.row','E.col'):
    tree_view=tree_view.replace(expr,'('+expr[0]+'.coffeePosition?.'+expr[2:]+'??'+expr+')')
tree_view=tree_view.replace('m=HP(s)','m=Math.max(HP(s),...n.map(M=>(M.coffeePosition?.col??M.col)+1))')
source=source[:tree_start]+tree_view+source[tree_end:]
patch_once('this.app=e,this.loadout=n,this.classDef=t,this.events=o,this.stageId=i',
           'this.coffeeRewards=i===coffeeTrainingId?coffeeStartRewards("prontera",Rs,coffeeTraining.rewardSettings):coffeeStartRewards(i,Rs,coffeeRewardSettings(i)),this.app=e,this.loadout=n,this.classDef=t,this.events=o,this.stageId=i')
patch_once('addWeapon(e,t=!0){var o;', 'configureWeapon(w){coffeeTuneWeapon(w,this.coffeeRewards["skill."+w.id]);return w}addWeapon(e,t=!0){var o;')
patch_once('n.element=this.elementFor(e,n)','this.configureWeapon(n),n.element=this.elementFor(e,n)')
patch_once('this.looseColdBolt=we.coldbolt.create()', 'this.looseColdBolt=this.configureWeapon(we.coldbolt.create())')
patch_once('this.looseSiege.get(s)??we[s].create()', 'this.looseSiege.get(s)??this.configureWeapon(we[s].create())')
patch_once('r=we.coldbolt.create(r.id),l&&r.loadState(l)', 'r=this.configureWeapon(we.coldbolt.create(r.id)),l&&r.loadState(l)')
# An autocast keeps its own damage credit but resolves the element of the bolt.
patch_once('const u=this.hitElementMult(s.src,e.def.id)', 'const u=s.element?wS(s.element,e.def.id):this.hitElementMult(s.src,e.def.id)')
patch_once('(this.hitElem.get(t.src)??sy(t.src))==="water"', '(t.element??this.hitElem.get(t.src)??sy(t.src))==="water"')
# Flat poison and bleed DPS bypass the weapon hit formula. Venom Dust derives
# its DPS from that formula already. Percentage bleeds and burns use dealt HP.
patch_once('applyStatus(e,t){var n;if(e.dead)return;', 'independentDamageScale(src){return (this.weapons.find(w=>w.id===src)??this.looseSiege.get(src))?.independentDamageScale??1}applyStatus(e,t){var n;if(e.dead)return;const poison=t.poison&&!t.poisonAlreadyScaled?t.poison*this.independentDamageScale(t.src):t.poison;')
patch_once('t.poison){this.dotSeen=!0;const o=', 'poison){this.dotSeen=!0;const o=')
patch_once('i=t.poison*(1+(t.poisonMult??0))','i=poison*(1+(t.poisonMult??0))')
patch_once('s.bleedDps*this.damageMultiplier()', 's.bleedDps*this.independentDamageScale(s.src)*this.damageMultiplier()')
patch_once('n=Math.max(t.absorbed*tP,this.stats.maxHp*aP)', 'n=Math.max(t.absorbed*tP,this.stats.maxHp*aP)*this.independentDamageScale("endure")')
patch_once('g&&Sj(t,g,f)}const s=this.buffValue','const rule=this.coffeeRewards["skill."+m];g&&Sj(t,g,f*(rule?.passivePower??1));if(rule?.bonusDamage)t.damageMult+=rule.bonusDamage*f}const s=this.buffValue')
patch_once('const t=o=>this.focused.has(o.id)?W8:1;let s=ge()*e.reduce','const t=o=>(this.focused.has(o.id)?W8:1)*(this.coffeeRewards["skill."+o.id]?.weight??1);let s=ge()*e.reduce')
patch_once('return Math.round((30+25*t+1.5*t*t)*(1-this.stats.chestDiscount))','const p=this.coffeeRewards["chest.price"];return Math.round(((p?.base??30)+(p?.step??25)*t+(p?.quadratic??1.5)*t*t)*(1-this.stats.chestDiscount))')
patch_once('e.id==="potion")this.healPlayer(50)','e.id==="potion")this.healPlayer(this.coffeeRewards["chest.potion"]?.heal??50)')
source='import {startRewards as coffeeStartRewards,tuneWeapon as coffeeTuneWeapon} from"./coffee-rewards.mjs";\n'+source
source='import {applyTalents as coffeeApplyTalents,requiredTalentRank} from"./coffee-talents.mjs";\n'+source
patch_once('async function LV(){','async function LV(){try{await coffeeRefresh()}catch{}')
patch_once('i*=u,i*=this.petrifiedMult(e)', 'i*=u*coffeeTargetMultiplier(n,e.def.id),i*=this.petrifiedMult(e)')
patch_once('i=poison*(1+(t.poisonMult??0))', 'i=poison*coffeeTargetMultiplier(this.stats,e.def.id)*(1+(t.poisonMult??0))')
patch_once('s.bleedDps*this.independentDamageScale', 's.bleedDps*coffeeTargetMultiplier(n,e.def.id)*this.independentDamageScale')
patch_once('const g=Math.max(1,Math.round(e*this.stats.endureReflect))', 'const reflect=this.independentDamageScale("endure");if(reflect>0){const g=Math.max(1,Math.round(e*this.stats.endureReflect*reflect*coffeeTargetMultiplier(this.stats,t.def.id)))')
patch_once('t.hp<=0&&this.killEnemy(t)}if(this.hp<=0', 't.hp<=0&&this.killEnemy(t)}}if(this.hp<=0')
patch_once('hurtPlayer(e,t,s=!1){var h,m,f;', 'hurtPlayer(e,t,s=!1,element){var h,m,f;if(!s)e*=coffeeIncomingMultiplier(this.stats,t?.def?.id,element);')
patch_once('d("Cargando assets de Ragnarok… {p}%",{p:Math.round(u*100)})', 'd("Cargando…")+" "+Math.round(u*100)+"%"')
# Offline guests keep character names in the local character save. Account
# characters still use the authoritative name reservation endpoint.
patch_once('if(Mt())return;const t=se?null:e1(!0);if(!(!se&&!t))try{se?await et("POST","name",{char:a,name:e}):await et("POST","guest-name",{guest:t,char:a,name:e})}',
           'if(!se||Mt())return;try{await et("POST","name",{char:a,name:e})}')
patch_once('function Q4(a){if(se||Mt())return;const e=a.filter(s=>!s.dev).map(s=>({id:s.id,name:s.name})),t=e1(e.length>0);t&&et("POST","guest-names",{guest:t,chars:e}).catch(()=>{})}', '')
patch_once('$d().then(()=>Q4(js()))', '$d().then(()=>js())')
patch_once('}[a.code]??d("No se pudo conectar con el servidor.")',
           '}[({credentials:"wrong",nameTaken:"taken",rate:"slow"})[a.code]??a.code]??(a.status===403?S("No tienes permiso para esta acción.","You do not have permission for this action.","你沒有權限執行這項操作。","Você não tem permissão para esta ação.","この操作を行う権限がありません。"):d("No se pudo conectar con el servidor."))')
patch_once('const o=await WR()(JC()+e,{method:a,headers:n,body:t===void 0?void 0:JSON.stringify(t),keepalive:s}),i=await o.json().catch(()=>({}));',
           'const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),30000);let o,i;try{o=await WR()(JC()+e,{method:a,headers:n,body:t===void 0?void 0:JSON.stringify(t),keepalive:s,signal:controller.signal});try{i=await o.json()}catch(error){if(o.ok||controller.signal.aborted)throw error;i={}}}finally{clearTimeout(timeout)}')
patch_once('if(localOperationKey&&(o.ok||o.status<500))',
           'if(o.ok&&((a==="PUT"&&e==="save"&&!Number.isInteger(i?.rev))||(e==="op"&&t?.op==="refine"&&(!Number.isInteger(i?.rev)||!i.doc||typeof i.ok!=="boolean"))))throw new Error("Incomplete save receipt");if(localOperationKey&&(o.ok||o.status<500))')
patch_once('LV().catch(', 'jr.ink_snake=te("brute","ghost","small");jr.ink_serpent=te("brute","ghost","large");LV().catch(')
source+='\nfunction coffeeTargetMultiplier'+affinity_combat
patch_once('et("PUT","save",f,a&&g)','et("PUT","save",{...f,skillSeen:coffeeSeen(t.id)},a&&g)')
patch_once('for(const{id:s}of VE(this.classDef.id,this.loadout.learned))we[s].needsShield','for(const s of coffeeEligible(this))we[s].coffeeKind==="deity"||we[s].needsShield')
patch_once('strafeStorm(e,t){const s=this.weapons.find(n=>n.id==="double_strafe");',
           'strafeStorm(e,t){const s=this.weapons.find(n=>n.id==="double_strafe")??this.weapons.find(n=>we[n.id]?.coffeeBase==="double_strafe");')
patch_once('for(const O of n.starts){let A=', 'for(const O of n.starts){if(we[O.skill]?.coffeeKind==="deity")continue;let A=')
patch_once('return this.basicAttack&&Tj(this.basicAttack)&&e.push(this.basicAttack),e}', 'return this.basicAttack&&Tj(this.basicAttack)&&e.push(this.basicAttack),coffeeDeities(this,e)}')
patch_once('if(this.banished.has(t.id))continue;const s=t.rollUpgrade(this);','if(this.banished.has(t.id)||coffeeBlocksUpgrade(this,t.id))continue;const s=t.rollUpgrade(this);')
patch_once('if(this.banished.has(t))continue;const n=xk();','if(this.banished.has(t)||coffeeBlocksUpgrade(this,t))continue;const n=xk();')
patch_once('for(const s of[this.basicAttack,...this.slots]){const n=this.weapons.find', 'for(const s of[this.basicAttack,...this.slots]){if(we[s]?.coffeeKind==="deity")continue;const n=this.weapons.find')
patch_once('towerDeitySkills(){return this.weapons.filter(e=>e.id!==this.basicAttack&&fu(e.id)).map(e=>e.id)}','towerDeitySkills(){return coffeeDeities(this,this.weapons.filter(e=>e.id!==this.basicAttack&&fu(e.id)).map(e=>e.id))}')
patch_once('lines:D?so.deityTexts(D,j):[]','lines:we[N]?.coffeeDefinition?.description?[we[N].desc(1)]:D?so.deityTexts(D,j):[we[N].desc(1)]')
patch_once('runItemName(e,t){var s,n;', 'runItemName(e,t){var s,n;const d=we["coffee_deity_"+t];if((e==="deity"||e==="skill")&&d?.coffeeKind==="deity"&&d.coffeeDefinition.name)return d.name;')
patch_once('if((e==="deity"||e==="skill")&&!Rs[t]){const i=a.weapons.find','if((e==="deity"||e==="skill")&&!Rs[t]){const d=we["coffee_deity_"+t];if(d?.coffeeKind==="deity"&&d.coffeeDefinition.description)return[d.desc(1)];const i=a.weapons.find')
patch_once('function Li(a,e,t){var n;', 'function Li(a,e,t){var n;const d=we["coffee_deity_"+e];if((a==="deity"||a==="skill")&&d?.coffeeKind==="deity"&&d.coffeeDefinition.icon)return re.icons.get(d.icon);')
patch_once('setSkillDeity(e){this.runItems','setSkillDeity(e){e=coffeeActivateDeity(this,e);this.runItems')
patch_once('setTowerDeity(e){this.runItems','setTowerDeity(e){e=coffeeActivateDeity(this,e);this.runItems')
patch_once('const l=r.create();l.loadState(i),this.weapons.push(l)',
           'const l=this.configureWeapon(r.create());l.loadState(i),this.weapons.push(l)')
patch_once('slots.set(i,{...r,vals:[...r.vals]});this.recomputeStats()',
           'slots.set(i,{...r,vals:[...r.vals]});const divine=this.runItems.skillDeity()?.item;if(divine&&we["coffee_deity_"+divine]?.coffeeKind==="deity")coffeeActivateDeity(this,"coffee_deity_"+divine);this.recomputeStats()')
patch_once('modKey(e){return this.coldClone(e)?"coldbolt":e}', 'modKey(e){return this.coldClone(e)?"coldbolt":we[e]?.coffeeBase??e}')
# Apply operator overrides last, including motion resolved before damageEnemy.
# Collect per-rank effects only for the bound skill and the active class.
patch_once('k.learn&&n.push(k.learn),!!AE(k,c,u)', 'k.learn&&n.push(k.learn),(!we[k.learn]?.coffeeDefinition?.job||we[k.learn].coffeeDefinition.job===a.job)&&!!AE(k,c,u)')
patch_once('if(k.stat&&o.push(M=>k.stat(M,x))', 'if(k.coffeeGrowth)coffeeRankEffects(e,t,k,x);if(k.stat&&o.push(M=>k.stat(M,x))')
patch_once('return[s,...new Set([...n,...this.coldGroup(e)])]', 'return coffeeModifySkill(this,e,[s,...new Set([...n,...this.coldGroup(e)])]')
patch_once('},c)}chestCost(){','},c))}chestCost(){')
patch_once('(s.src==="mammonite"||s.zenyVuln)', '(coffeeEffects(this,s.src)?.hit?.zenyVuln??((we[s.src]?.coffeeBase??s.src)==="mammonite"||s.zenyVuln))')
patch_once('t.fromY!==void 0&&!s&&!e.stopped(this.time)', 't.fromY!==void 0&&!s&&(!e.stopped(this.time)||t.coffeeRankKnock||this.coffeeHit(t.src)?.knock>0)')
patch_once('g=(1+c.dmg)*l.damageMult','g=(1+c.dmg)*l.damageMult*(coffeeEffects(a,e)?.damage??1)')
patch_once('t.desc(r.level,u)}</div>', 'coffeeSkillDescription(a,r,t,u)}</div>')
patch_once('const v=rg(e,l,r.level);v&&m.push',
           'const v=coffeeEffects(a,e)?(r.finalCastTime(a)>0?Cl(r.finalCastTime(a))+" s":""):rg(e,l,r.level);v&&m.push')
patch_once('l.doubleChance>0&&r.type', '(l.doubleChance+c.double)>0&&r.type')
patch_once('Cl(l.doubleChance*100,1)','Cl(Math.min(1,l.doubleChance+c.double)*100,1)')
patch_once('const poison=t.poison&&!t.poisonAlreadyScaled?t.poison*this.independentDamageScale(t.src):t.poison;', 'const poison=t.poison&&!t.poisonAlreadyScaled?t.poison*this.independentDamageScale(t.src)*(coffeeEffects(this,t.src)?.damage??1):t.poison;')
patch_once('s.bleedDps*coffeeTargetMultiplier(n,e.def.id)', 's.bleedDps*(coffeeEffects(this,s.src)?.damage??1)*coffeeTargetMultiplier(n,e.def.id)')
patch_once('const reflect=this.independentDamageScale("endure")','const reflect=this.independentDamageScale("endure")*(coffeeEffects(this,"endure")?.damage??1)')
patch_once('configureWeapon(w){coffeeTuneWeapon', 'coffeeOnCast(w,aim){coffeeSkillCast(this,w,aim)}configureWeapon(w){coffeeTuneWeapon')
patch_once('const h=t<=0,m=s.src','if(!s.coffeeExtra&&!s.coffeeUtility)t*=coffeeEffects(this,s.src)?.damage??1;const h=t<=0,m=s.src')
patch_once('damageEnemy(e,t,s){var M,E,$;', 'damageEnemy(e,t,s){var M,E,$;s=coffeePrimaryHit(this,s);')
patch_once('coffeeOnCast(w,aim){','coffeeHit(id){return coffeeEffects(this,id)?.hit}coffeeSleep(e,id,seconds){const hit=this.coffeeHit(id);if(hit?.stunChance!=null&&ge()>=hit.stunChance)return;e.stunUntil=Math.max(e.stunUntil,this.time+(hit?.stun==null?seconds:hit.stun*(e.def.boss?.5:1)))}coffeeOnCast(w,aim){')
patch_once('s.freezeNova&&!s.part','s.freezeNova&&(!s.part||s.coffeePrimary)')
patch_once('s.soulSplit&&!s.part','s.soulSplit&&(!s.part||s.coffeePrimary)')
patch_once('function B_(a){','function B_(a){const rule=coffeeItemRule(false,a.itemId),original=coffeeBaseStats(a);if(!rule?.base)return original;for(const key of ["atk","matk","def"])if(rule.base[key]!=null)original[key]=rule.base[key];return original}function coffeeBaseStats(a){')
patch_once('for(const C of ns.hit)C(this,e,y,s);','if(y>0)coffeeImpact(this,e,t,s);for(const C of ns.hit)C(this,e,y,s);')
patch_once('this.passiveFx(e.id);this.pendingLevelUps--', 'this.passiveFx(e.id),coffeePassiveLearn(this,e.id);this.pendingLevelUps--')
patch_once('if(rule?.bonusDamage)t.damageMult', 'if(!g)coffeeCompanionStats(t,m,f*(we[m]?.coffeeDefinition?.passivePower??1)*(1+(this.loadout.mods[m]?.coffeeRanks?.passivePower??0)));if(rule?.bonusDamage)t.damageMult')
patch_once('g&&Sj(t,g,f*(rule?.passivePower??1))','g&&Sj(t,coffeePassive(this,m),f)')
patch_once('t.passive?DE(Ia(a.classDef),t.passive,0,V)','t.passive?DE(Ia(a.classDef),coffeePassive(a,e),0,V)')
patch_once('t.desc(V)}</div>${J?', 't.desc(a.passiveRank.get(e)??1)}</div>${J?')
patch_once('t.passive?DE(Ia(a.classDef),t.passive,s,s+(e.power??1))',
           't.passive?DE(Ia(a.classDef),(stats,p)=>coffeePassive(a,e.id,(a.passiveRank.get(e.id)??0)+(p>s?1:0))(stats,p),s,s+(e.power??1))')
source='import {clearSkillLibrary,applySkillLibrary,eligibleSkillIds,divineChoices,applyWeaponLevels,skillEditsText} from"./coffee-skill-library.mjs";\n'+source
source+='\n'+(ROOT/'scripts/game-skill-library.js').read_text('utf8').rstrip()+'\n'
source='import {coffeeTrialContext,coffeeSetItems,coffeeItemRule,coffeeDropGrade,coffeeDropCard,coffeeCreatureBonuses,coffeeRollText,coffeeAffixCount,coffeeCompleteGear} from"./soul_linker-JI7_ZzFw.js";\n'+source
patch_once('dropPickup(e,t,s,n,o=0,i=-1,r="",l=!1){','dropPickup(e,t,s,n,o=0,i=-1,r="",l=!1,restored=false){if(!restored&&e==="loot"){i=coffeeDropGrade(o,Math.max(0,i),Xe[r]?.boss==="mvp"?Fr:Xe[r]?.boss==="mini"?iy:0,this.t3Loot,false);if(i===null)return}if(!restored&&e==="card"){o=coffeeDropCard(o);if(o===null)return}')
# Keep each roll visible even when a tier or fixed bonus uses the same stat.
patch_once('const e=wn(Ri(a)).map(s=>`<li>${s}</li>`);for(const s of a.cards)',
    'const e=wn(Ri({...a,affixes:[]})).map(s=>`<li>${s}</li>`);for(const bonus of Vv(a.affixes))e.push(`<li class="bon-affix">✧ ${Tc(bonus.text(ed(a.refine)))}</li>`);for(const s of a.cards)')
patch_once('p:Math.round(M*100)})});for(const k of v.cards','p:coffeeRollText(M*100,1)})});for(const k of v.cards')
# A specific basic attack or a copied skill also receives its own affix.
patch_once('return[...s,...o.flatMap(l=>{var c,u;return((u=(c=this.loadout)',
    'return[...s,...((bn(e)||we[e]?.coffeeBase&&this.modKey(e)!==e)?this.loadout?.skillTalents?.[e]??[]:[]),...o.flatMap(l=>{var c,u;return((u=(c=this.loadout)')
patch_once('...n].reduce((m,f)=>{var y;const g=(y=this.loadout)',
    '...n,...((bn(e)||we[e]?.coffeeBase&&this.modKey(e)!==e)?[e]:[])].reduce((m,f)=>{var y;const g=(y=this.loadout)')
patch_once('v=n&&p?pk(s.quality):0','v=n&&p?coffeeAffixCount(s.id,s.quality):0')
patch_once('k=!n&&p&&s.unid?pk(s.quality):0','k=!n&&p&&s.unid?coffeeAffixCount(s.id,s.quality):0')
patch_once('s.tier=o,s.affixes=Sh(s.quality??0,o,s.itemId,i==null?void 0:i.job),t=!0',
           'Object.assign(s,coffeeCompleteGear(s,o,i?.job)),delete s.unid,t=!0')
patch_once('o=this.itemLevel(),i=this.itemTier(),r=this.serverLoot','o=this.itemLevel(),i=coffeeItemRule(false,e.ref)?.tier??this.itemTier(),r=this.serverLoot')
source+='\n'+(ROOT/'scripts/creature-library.js').read_text('utf8')
patch_once('spawnEnemy(e,t,s=!0,n,o=!1){','spawnEnemy(e,t,s=!0,n,o=!1){if(coffeeMonsterEdits[e]?.disabled)return null;')
# Keep the existing save key and egg identifier. Only the pet uses Ms008's
# composed eight-direction avatar, leaving the castle NPC unchanged.
patch_once('const $n=Object.fromEntries(Fo.map',
           'Ft("npc_princess",99008,void 0,[eg(3),ar(.01)],void 0,{secret:true,scale:.68,sprite:"pet_ms008",label:"Ms008"});Ft("osiris",99009,void 0,[wh(.04),Hv(.04)],void 0,{secret:true,scale:.75,label:"Osiris"});Ft("baphomet",99010,void 0,[wh(.06),SE(.05),ar(.03)],void 0,{secret:true,scale:.75,label:"Baphomet"});Ft("lord_of_death",99011,void 0,[wh(.08),SE(.05),ar(.04)],void 0,{secret:true,scale:.75,label:"Lord of Death"});Ft("horong",9047,10041,[wh(.03),SE(.03)]);const $n=Object.fromEntries(Fo.map')
patch_once('function Wo(a){','function Wo(a){if($n[a]?.sprite)return $n[a].sprite;if(coffeePetEdits[a]?.monster)return Xe[coffeePetEdits[a].monster]?.sprite??coffeePetEdits[a].monster;')
patch_once('function Aa(a){','function Aa(a){if(coffeePetEdits[a]?.name)return coffeePetEdits[a].name;if($n[a]?.label)return d($n[a].label);')
patch_once('return a.pet&&mg(a.pet)?a.pet:null','return a.pet&&!coffeePetEdits[a.pet]?.disabled&&mg(a.pet)?a.pet:null')
patch_once('return Fo.filter(e=>!e.secret||!!a.pets[e.id])','return Fo.filter(e=>(!coffeePetEdits[e.id]?.disabled||!!a.pets[e.id])&&(!e.secret||!!a.pets[e.id]))')
patch_once('const h=$n[e.def.id];h&&','const h=$n[e.def.id];h&&!coffeePetEdits[h.id]?.disabled&&')
# Allow secret pets (dark_snake_lord, Lord of Death, and Ms008 / npc_princess) to hatch and drop in gameplay.
patch_once('B5=Object.fromEntries(Fo.filter(a=>!a.from&&!a.secret).map(a=>[a.egg,a.id]))',
           'B5=Object.fromEntries(Fo.filter(a=>!a.from).map(a=>[a.egg,a.id]))')
patch_once('const h=$n[e.def.id];h&&!coffeePetEdits[h.id]?.disabled&&!h.from&&!h.secret&&!l&&!this.noEgg.has(h.id)&&ge()<un(!!e.def.boss)*c&&(this.noEgg.add(h.id),this.dropPickup("egg",e.x+14,e.y+4,0,h.egg,Gn));',
           'const h=$n[e.def.id];h&&!coffeePetEdits[h.id]?.disabled&&!h.from&&(!h.secret||h.id==="dark_snake_lord"||h.id==="lord_of_death")&&!l&&!this.noEgg.has(h.id)&&ge()<un(!!e.def.boss)*c&&(this.noEgg.add(h.id),this.dropPickup("egg",e.x+14,e.y+4,0,h.egg,Gn));if(e.def.boss==="mvp"&&$n.npc_princess&&!coffeePetEdits.npc_princess?.disabled&&!l&&!this.noEgg.has("npc_princess")&&!Ln().pets.npc_princess&&ge()<.005*c){this.noEgg.add("npc_princess");this.dropPickup("egg",e.x-14,e.y+4,0,$n.npc_princess.egg,Gn)}')
# Unlock the stylist dyes on Endless Tower floor milestones (F15/30/50/75/100) and clear placeholder tooltips.
patch_once('const Dg=[{name:"Blood Savage",towerFloor:50}];',
           'const Dg=[{name:"Bronze Sentry",towerFloor:15},{name:"Black Guard",towerFloor:30},{name:"Blood Savage",towerFloor:50},{name:"Shadow",towerFloor:75},{name:"Royal Gold",towerFloor:100}];')
patch_once('Av=[["Blood Savage",""],["Bronze Sentry","Se desbloquea en la Endless Tower (próximamente)"],["Black Guard","Se desbloquea en la Endless Tower (próximamente)"],["Shadow","Se desbloquea al superar Shadow Niff (próximamente)"]]',
           'Av=[["Blood Savage",""],["Bronze Sentry",""],["Black Guard",""],["Shadow",""]]')
patch_once('function _1(a){const e=Dg.find(t=>a>=t.towerFloor&&!sC().includes(t.name));return e&&MI(e.name),e}',
           'function _1(a){let last;for(const t of Dg)if(a>=t.towerFloor&&!sC().includes(t.name)){MI(t.name);last=t}return last}')
# Wire Morroc Pyramids (GS 380) and Glast Heim Sanctum (GS 460) stage entries in We.
patch_once('{id:"pyramid",name:"Pirámides de Morroc",place:"Desierto de Morroc",levels:"41–50",tier:3,monsters:["zombie","orc_skeleton"],minis:[{id:"ghostring"},{id:"deviling"}],mvp:{id:"osiris"},gsMin:1200}',
           '{id:"pyramid",name:"Pirámides de Morroc",place:"Desierto de Morroc",levels:"41–50",tier:3,gsMin:380,...sn("pyramid")},{id:"glast_heim",name:"Glast Heim Sanctum",place:"Glast Heim",levels:"51–60",tier:3,gsMin:460,...sn("glast_heim")}')
# Phase 2: Niflheim Tier 4 stage entry (appended at the end of We; prev pins its
# MVP gate to Glast Heim so Louyang's gate is untouched).
patch_once('{id:"louyang",name:"Festival de los Faroles",place:"Louyang",levels:"26–30",tier:2,gsMin:0,...sn("louyang")}',
           '{id:"louyang",name:"Festival de los Faroles",place:"Louyang",levels:"26–30",tier:2,gsMin:0,...sn("louyang")},{id:"niflheim",name:"Niflheim",place:"Tierra de los muertos",levels:"61–70",tier:4,gsMin:600,transOnly:!0,prev:"glast_heim",...sn("niflheim")}')
# Phase 2 stage gates: transOnly stages need a rank-3 job; High Novice (Q4) is
# barred from tier 3+ stages until the transcendent job is chosen.
patch_once('function Ym(a,e,t=hl(a)){const s=We[e],n=a.mvpsDefeated??[];let o=e-1;for(;o>=0&&We[o].season;)o--;const i=s.season||o<0?null:We[o],r=!i||Xm(n,i.mvp.id),l=t>=s.gsMin,c=!s.jobLvMin||a.jobLevel>=s.jobLvMin||(s.id==="prt_castle"&&_e(a.job).rank===2),u=!s.story||(a.stagesCleared??[]).includes(s.story),h=!!s.storyOnly&&(!!localSecondJobId(a)||(a.stagesCleared??[]).includes(s.id));return{needMvp:i,mvpOk:r,gsOk:l,jobOk:c,unlocked:r&&l&&c,cleared:Xm(n,s.mvp.id),storyOk:u,closed:h}}',
           'function Ym(a,e,t=hl(a)){const s=We[e],n=a.mvpsDefeated??[];let o=s.prev?We.findIndex(x=>x.id===s.prev):e-1;for(;o>=0&&We[o].season;)o--;const i=s.season||o<0?null:We[o],r=!i||Xm(n,i.mvp.id),l=t>=s.gsMin,c=!s.jobLvMin||a.jobLevel>=s.jobLvMin||(s.id==="prt_castle"&&_e(a.job).rank===2),u=!s.story||(a.stagesCleared??[]).includes(s.story),h=!!s.storyOnly&&(!!localSecondJobId(a)||(a.stagesCleared??[]).includes(s.id)),w=!s.transOnly||(_e(a.job).rank??1)===3,y=a.job!=="high_novice"||(s.tier??1)<3;return{needMvp:i,mvpOk:r,gsOk:l,jobOk:c,transOk:w,noviceOk:y,unlocked:r&&l&&c&&w&&y,cleared:Xm(n,s.mvp.id),storyOk:u,closed:h}}')
patch_once('p.story?M(b.storyOk,d("Supera la historia")):""].filter(Boolean),',
           'p.story?M(b.storyOk,d("Supera la historia")):"",p.transOnly?M(b.transOk,d("Se necesita un trabajo transcendido","Requires a transcendent job","需要轉生職業","É preciso um trabalho transcendente","転生職が必要です")):"",!b.noviceOk?M(!1,d("El Novicio Superior no puede entrar","High Novice cannot enter","高等初心者無法進入","O Noviço Superior não pode entrar","ハイ・ノービスは入れません")):""].filter(Boolean),')
# Phase 2 (Q4): High Novice tower panel message. The panel already disables
# the start button when the merged (server-verified) character has no
# promotion, but its message tells a High Novice to clear the Prontera
# Castle story — already done. Point them at the Valkyrie instead.
patch_once('A=Pu(j)?D<=0?d("La torre está cerrada para ti. Supera el MVP de {stage} con este personaje para abrir sus 10 primeros pisos.",{stage:Ps[0].name}):"":d("La torre solo abre sus puertas a quien ha ascendido a 2nd job. Supera la historia del Castillo de Prontera con este personaje y vuelve a hablar conmigo.")',
           'A=j.job==="high_novice"?d("Eres un High Novice: elige tu trabajo transcendente con la Valkyrie para volver a entrar en la torre.","You are a High Novice: choose your transcendent job from the Valkyrie to enter the tower again.","你是高等初心者：請先向瓦爾基里選擇轉生職業，才能再次進入無盡之塔。","Você é um High Novice: escolha seu trabalho transcendente com a Valkyrie para entrar na torre novamente.","あなたはハイ・ノービスです：ヴァルキリーから転生職を選んでから、再び塔に入ってください。"):Pu(j)?D<=0?d("La torre está cerrada para ti. Supera el MVP de {stage} con este personaje para abrir sus 10 primeros pisos.",{stage:Ps[0].name}):"":d("La torre solo abre sus puertas a quien ha ascendido a 2nd job. Supera la historia del Castillo de Prontera con este personaje y vuelve a hablar conmigo.")')
# Phase 2 (Q4): High Novice arena entry. The Ms008 challenge (Ou stage) has
# no client gate at all — the server run gate would reject it with an
# error. Show the Valkyrie dialog instead, never an error popup.
patch_once('function HV(a){const e=st(a);if(e){if(ce!=null&&ce.inParty())return U1(e,Ou);K1(e,Ou)}}',
           'function HV(a){const e=st(a);if(e){if(e.job==="high_novice")return void qe(d("Desafío de Ms008"),d("Eres un High Novice: elige tu trabajo transcendente con la Valkyrie para entrar en la arena.","You are a High Novice: choose your transcendent job from the Valkyrie to enter the arena.","你是高等初心者：請先向瓦爾基里選擇轉生職業，才能進入頭目競技場。","Você é um High Novice: escolha seu trabalho transcendente com a Valkyrie para entrar na arena.","あなたはハイ・ノービスです：ヴァルキリーから転生職を選んでから、アリーナに入ってください。"),[{label:d("Cerrar")},{label:d("Elegir trabajo transcendente","Choose transcendent job","選擇轉生職業","Escolher trabalho transcendente","転生職を選ぶ"),primary:!0,run:()=>coffeeRebirth.open(a,()=>void tc(a))}]);if(ce!=null&&ce.inParty())return U1(e,Ou);K1(e,Ou)}}')
# Refresh account save rev immediately after a completed player trade.
patch_once('case"tradeDone":case"tradeEnd":case"tradeChat":this.on.trade(s);break;',
           'case"tradeDone":if(typeof fl==="function")fl();case"tradeEnd":case"tradeChat":this.on.trade(s);break;')
# Include Taekwon 2nd jobs (Star Gladiator, Soul Linker) in the Endless Tower ladder filter.
patch_once('p9=new Set(["taekwon"])','p9=new Set')
patch_once('function eW(a){const e=new Set,t=new Set,s=(n,o)=>{','function eW(a){const e=new Set,t=new Set,s=(n,o)=>{if(typeof n==="string"&&coffeeMonsterEdits[n]?.template){s(Xe[n].sprite,0);return}')
patch_once('rn("profanityFilter","Filtro de palabras","Tapa palabrotas e insultos en el chat; lo más grave se tapa siempre")',
           'rn("profanityFilter","Filtro de palabras","Tapa palabrotas e insultos en el chat; lo más grave se tapa siempre")+`<label class="opt-row opt-toggle"><span><b>${Be.lang==="zh-TW"?"顯示公告走馬燈":"Show announcement marquee"}</b><small>${Be.lang==="zh-TW"?"底部半透明公告列（15 秒後自動消失，關閉後可在此重新開啟）":"Bottom translucent announcement banner (auto-hides after 15 s; re-enable anytime)"}</small></span><input type="checkbox" id="opt-marquee-toggle"${window.coffeeMarqueeHidden&&window.coffeeMarqueeHidden()?"":" checked"} onchange="window.coffeeSetMarqueeHidden&&window.coffeeSetMarqueeHidden(!this.checked)"></label><label class="opt-row opt-toggle"><span><b>${Be.lang==="zh-TW"?"掉落光柱":"Loot drop beams"}</b><small>${Be.lang==="zh-TW"?"史詩以上裝備、卡片、寵物蛋與寶箱顯示光柱特效":"Show light beams for Epic+ gear, cards, pet eggs, and chests"}</small></span><input type="checkbox" id="opt-loot-beams-toggle"${window.coffeeLootBeamsEnabled&&!window.coffeeLootBeamsEnabled()?"":" checked"} onchange="window.coffeeSetLootBeamsEnabled&&window.coffeeSetLootBeamsEnabled(this.checked)"></label>`')
patch_once('mn("sp-version").textContent=`v\u2060\u200b\u200b\u200c\u200b\u200b\u200c\u200b\u200b\u200b\u200c\u200b\u200b\u200c\u200c\u200c\u200c\u200c\u200b\u200c\u200b\u200c\u200b\u200c\u200c\u200c\u200c\u200b\u200c\u200c\u200c\u200c\u200c\u2060${Z$.date.slice(0,10).replaceAll("-",".")} · ${Z$.commit}`',
           'mn("sp-version").textContent=`myRagnarok v3.0 · ${Z$.commit}`')
# Seeded deterministic ground drops + pickup-gating (gear, cards, eggs, Tab 7 kill overrides).
patch_once('return{ok:!0,sl:!!u.sl&&!!u.runKey,cap:u.cap??null,seed:u.seed??null}',
           'return{ok:!0,sl:!!u.sl&&!!u.runKey,cap:u.cap??null,seed:u.seed??null,dropEconomy:u.dropEconomy??null,dropOverrides:u.dropOverrides??null}')
patch_once('cap:b??void 0,seed:v??void 0}),g.ended&&hB(a),Di=0,{ok:!0,sl:o,cap:b,seed:v,inc:p.used===1}',
           'cap:b??void 0,seed:v??void 0,dropEconomy:v?p.dropEconomy??void 0:void 0,dropOverrides:v?p.dropOverrides??void 0:void 0}),g.ended&&hB(a),Di=0,{ok:!0,sl:o,cap:b,seed:v,dropEconomy:v?p.dropEconomy??null:null,dropOverrides:v?p.dropOverrides??null:null,inc:p.used===1}')
patch_once('W.dropSeed=W.dropCap&&p.seed?p.seed:null,',
           'W.dropSeed=W.dropCap&&p.seed?p.seed:null,W.coffeeDropEco=W.dropSeed?p.dropEconomy??null:null,W.coffeeDropOv=W.dropSeed?p.dropOverrides??null:null,')
patch_once('u(1)<(i?kl.boss:this.difficulty.easy===1?kl.mob*Lk:kl.mob)*s&&(this.mysteryCards++,this.dropMystery(e,1,l,t));',
           'u(1)<(i?(c!==null?coffeeDropRates(this).cardBoss:kl.boss):this.difficulty.easy===1?(c!==null?coffeeDropRates(this).cardMob:kl.mob)*Lk:(c!==null?coffeeDropRates(this).cardMob:kl.mob))*s&&(this.mysteryCards++,this.dropMystery(e,1,l,t));if(c!==null)coffeeSeededExtraDrops(this,e,l,n);')
patch_once('dropSeeded(e,t,s,n){var u;const o=this.dropSeed,i=e.def.id,r=this.dropsIdx.get(i)??[[],[],[]];let l,c;if(t){if(!n)return;l=n,c=Gn,r[1].push(s)}else{const h=!!e.def.boss,m=(qi[i]??[]).filter(y=>!Du(y.id)).map(y=>[y.id,ry(y.id,y.rate,h)]);if(l=bP(rr(o,i,s,2),m),l===null)return;const f=Math.round(Math.max(0,this.stats.discovery)*1e3),g=e.def.boss==="mvp"?Fr:e.def.boss==="mini"?iy:0;c=jk(rr(o,i,s,3),GS,g,f/1e3,this.difficulty.easy===1,this.t3n,this.t3Loot),r[0].push(s),r[2].push(f)}this.dropsIdx.set(i,r),(u=this.onDrop)==null||u.call(this,!!e.def.boss),this.dropPickup("drop",e.x+(ge()-.5)*60,e.y+10+ge()*20,t,l,c,i)}',
           'dropSeeded(e,t,s,n){coffeeDropSeeded(this,e,t,s,n)}')
patch_once('if(e.x+=t/r*l,e.y+=s/r*l,r-l<18)if(e.dead=!0,e.nid&&this.dropTaken.add(e.nid),H.play("bs_refinesuccess",.45),',
           'if(e.x+=t/r*l,e.y+=s/r*l,r-l<18)if(e.dead=!0,e.nid&&this.dropTaken.add(e.nid),coffeeMarkDropTaken(this,e),this.coop?.replica&&e.nid&&this.coop.take(e),H.play("bs_refinesuccess",.45),')
patch_once('u-m<18&&(i.dead=!0,this.coop&&(i.kind==="loot"||i.kind==="card"||i.kind==="egg")?this.coop.lootRoll(i.kind,i.ref,i.quality,i.src):this.collect(i))',
           'u-m<18&&(i.dead=!0,i.kind==="egg"&&i.dropMeta?(i.nid&&this.dropTaken.add(i.nid),coffeeMarkDropTaken(this,i),H.play("bs_refinesuccess",.45),this.events.onLoot(kt(i.ref)||(Be.lang==="zh-TW"?"寵物蛋":"Pet Egg"),Gn)):this.coop&&(i.kind==="loot"||i.kind==="card"||i.kind==="egg")?this.coop.lootRoll(i.kind,i.ref,i.quality,i.src):this.collect(i))')
patch_once('e.dead=!0,e.kind==="magnet"?this.vacuum(!1):e.kind==="meat"?t(e.kind,e.value,e.ref,e.quality):e.kind==="loot"||e.kind==="card"||e.kind==="egg"?(s=this.coop)==null||s.lootRoll(e.kind,e.ref,e.quality,e.src):this.collect(e)',
           'e.dead=!0,e.kind==="drop"||(e.kind==="egg"&&e.dropMeta)?(e.nid&&this.dropTaken.add(e.nid),coffeeMarkDropTaken(this,e)):e.kind==="magnet"?this.vacuum(!1):e.kind==="meat"?t(e.kind,e.value,e.ref,e.quality):e.kind==="loot"||e.kind==="card"||e.kind==="egg"?(s=this.coop)==null||s.lootRoll(e.kind,e.ref,e.quality,e.src):this.collect(e)')
patch_once('...this.dropSeed!==null?{seed:this.dropSeed,idx:[...this.dropsIdx]}:{}',
           '...this.dropSeed!==null?{seed:this.dropSeed,idx:[...this.dropsIdx],...this.coffeeDropEco?{eco:this.coffeeDropEco}:{},...this.coffeeDropOv?{ov:this.coffeeDropOv}:{}}:{}')
patch_once('e.drops.seed&&(this.dropSeed=e.drops.seed,this.dropsIdx=new Map(e.drops.idx??[]))',
           'e.drops.seed&&(this.dropSeed=e.drops.seed,this.dropsIdx=new Map(e.drops.idx??[]),this.coffeeDropEco=e.drops.eco??null,this.coffeeDropOv=e.drops.ov??null)')
source=source.replace('Coffee 1.0','myRagnarok')
# Common transcendent skills occupy branch 3, outside the exclusive 0..2
# specializations. Neither infer a specialization from them nor prune them
# while loading the roster, even when a legacy build has mixed branches.
patch_once('const e=zI(a);if(a.spec===void 0&&e.size===1',
           'const e=zI(a);e.delete(3);if(a.spec===void 0&&e.size===1')
patch_once('It[s].branch!==a.spec&&delete a.talents[s]',
           'It[s].branch!==3&&It[s].branch!==a.spec&&delete a.talents[s]')
source=patch_game(source)
# Glast Heim has no standalone stage JPG. Reuse the bundled castle panorama.
patch_once('x=new URL(`assets/stages/${p.id}.jpg`,document.baseURI).href',
           'x=new URL(p.id==="glast_heim"?"splash/geffen.jpg":`assets/stages/${p.id}.jpg`,document.baseURI).href')
# Ignore non-catalog entries in both loot previews (e.g. Orc Hero 1363).
patch_once('e.flatMap(n=>(qi[n]??[]).slice().sort((o,i)=>i.rate-o.rate)',
           'e.flatMap(n=>(qi[n]??[]).filter(item=>Ae[item.id]).sort((o,i)=>i.rate-o.rate)')
patch_once('n=(qi[a]??[]).slice().sort((h,m)=>m.rate-h.rate)',
           'n=(qi[a]??[]).filter(item=>Ae[item.id]).sort((h,m)=>m.rate-h.rate)')
patch_once('u(),gt("stages")}','u(),gt("stages"),g()?.scrollIntoView({block:"nearest",inline:"center"})}')
# Several expeditions share a terrain file. Label the actual destination.
patch_once('textContent=ux(e.map.name),this.img.src',
           'textContent=coffeeMapTitle(e),this.img.src')
patch_once('m=u?d(u.name):ux(s.name);m!==this.lastArea',
           'm=u?d(u.name):coffeeMapTitle(t);m!==this.lastArea')
patch_once('Up to ${Oa[1]}. Each level grants one talent point. It rises more than twice as fast as Base Lv.',
           'Each level grants one talent point. Transcendent jobs, Ninja Master and Gunslinger Master can reach Job 70. Other jobs stop at 50.')
patch_once('最高 ${Oa[1]}。每一級給一點天賦點數。升級速度是基本 Lv 的兩倍以上。',
           '每級獲得一點天賦點數。轉生職業、忍者大師及神槍手大師可升至 Job 70，其他職業上限為 50。')
patch_once('t.name,`Job Lv ${pt[t.id].jobCap}`',
           't.name,`Job Lv ${pt[t.id].jobCap}`+coffeeJobThresholdNote(pt[t.id])')
patch_once('<div class="stg-sec"><div class="box-title">${d("Jefes")}</div>',
           '${coffeeProgressionHint(a,pt[p.id])}<div class="stg-sec"><div class="box-title">${d("Jefes")}</div>')
source+="""
function coffeeMapTitle(game) {
  if (game.stageId === "glast_heim") return d("Glast Heim");
  if (game.stageId === "niflheim") return d("Niflheim");
  return ux(game.map.name);
}
function coffeeJobThresholdNote(stage) {
  const cap = stage.jobCaps?.ninja_master;
  if (!cap) return "";
  return Be.lang === "en" ? ` · ${cap} for Ninja Master and Gunslinger Master`
                          : ` · 忍者大師與神槍手大師 ${cap}`;
}
function coffeeProgressionHint(character, stage) {
  if (!stage) return "";
  const en = Be.lang === "en", notes = [];
  if (character.level < 99 && coffeeCatchup(character,stage)) {
    const first = stage.mobLv + 1;
    notes.push(en ? `Base Lv ${first}–98 · Extra Base EXP from regular monsters until Lv 99.`
                  : `Base Lv ${first}–98 · 擊倒普通魔物可獲額外 Base EXP，升至 99 級為止。`);
  }
  const cap = stage.jobCaps?.[character.job];
  if (cap && character.jobLevel < cap) {
    notes.push(en ? `Full Job EXP up to Job Lv ${cap}.` : `升至 Job Lv ${cap} 前可獲完整 Job EXP。`);
  }
  return notes.length ? `<div class="stg-sec stg-progress">${notes.join("<br>")}</div>` : "";
}
"""
source=phase3_jobs.patch_game(source)
source=phase3_stage.patch_game(source)
source=phase3_skills.patch_game(source)
source=phase3_fx.patch_game(source)
source=phase3_gear.patch_game(source)
source=phase3_login.patch_game(source)
source=phase3_boss.patch_game(source)
source=phase3_feedback.patch_game(source)
source=phase3_ui.patch_game(source)
source=phase3_languages.patch_game(source)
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
html=html.replace('<div id="skillbar">','<div id="third-hud" hidden><span></span><button class="ro-btn" type="button" hidden></button></div><div id="skillbar">')
html=html.replace('              autofocus\n','')
html=html.replace('</head>','<link rel="stylesheet" href="./mobile.css"></head>')
html=html.replace('</head>','<link rel="stylesheet" href="./third-talents.css"></head>')
html=html.replace('</head>','<link rel="stylesheet" href="./thirdjob.css"></head>')
html=re.sub(r'<link[^>]*href="https://fonts\.[^"]*"[^>]*>','',html)
html=html.replace('<title>','<meta name="local-build" content="7e733d390"><title>')
html=html.replace('</head>','<style>#coffee-bulletin{position:fixed;left:0;right:0;bottom:calc(64px + env(safe-area-inset-bottom,0px));height:26px;display:flex;align-items:center;overflow:hidden;pointer-events:none;background:rgba(23,38,54,.72);backdrop-filter:blur(2px);-webkit-backdrop-filter:blur(2px);color:white;font:15px/26px system-ui;z-index:2147483000;padding-right:env(safe-area-inset-right,0px)}#coffee-bulletin[hidden]{display:none!important}#coffee-bulletin .cb-track{flex:1 1 auto;min-width:0;overflow:hidden;pointer-events:none}#coffee-bulletin .cb-track span{display:inline-block;white-space:nowrap;padding-left:100%;animation:coffee-scroll 22s linear infinite}#coffee-bulletin-close{flex:0 0 auto;pointer-events:auto;width:32px;height:26px;border:none;border-left:1px solid rgba(255,255,255,.18);background:rgba(15,23,42,.6);color:#e2e8f0;font:700 13px/1 system-ui;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0;-webkit-tap-highlight-color:transparent}#coffee-bulletin-close:hover,#coffee-bulletin-close:focus-visible{background:#334155;color:#fff;outline:none}@keyframes coffee-scroll{to{transform:translateX(-100%)}}@media(prefers-reduced-motion:reduce){#coffee-bulletin .cb-track span{animation:none;padding-left:1em}}.loot-labels{position:fixed;inset:0;pointer-events:none;z-index:12;overflow:hidden}.loot-lbl{position:absolute;left:0;top:0;padding:1px 6px;border-radius:3px;background:rgba(12,16,24,.76);border:1px solid rgba(255,255,255,.3);font:600 11px/1.35 system-ui,-apple-system,sans-serif;white-space:nowrap;text-shadow:0 1px 2px rgba(0,0,0,.95);box-shadow:0 1px 4px rgba(0,0,0,.45);will-change:transform}</style></head>')
html=html.replace('</head>','<link rel="stylesheet" href="./training.css"><link rel="stylesheet" href="./in-game-admin.css"><link rel="stylesheet" href="./storage.css"><link rel="stylesheet" href="./rebirth.css"></head>')
html=html.replace('</body>','<aside id="coffee-bulletin" aria-live="polite" hidden><div class="cb-track"><span></span></div><button type="button" id="coffee-bulletin-close" aria-label="關閉公告走馬燈" title="關閉公告">✕</button></aside><script src="./in-game-admin.js" defer></script></body>')
html=phase3_languages.patch_html(html)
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
print('Prepared myRagnarok game client and server rules')
