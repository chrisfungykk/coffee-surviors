"""Apply explicit loopback-only deployment adaptations to the preserved build."""
from pathlib import Path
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
source=source.replace(old,'function Zc(){return ["127.0.0.1","localhost","[::1]"].includes(location.hostname)||c_.includes(d_(location.hostname))}')
def patch_once(old,new):
    global source
    assert source.count(old)==1,old[:100]
    source=source.replace(old,new)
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
           'if(s instanceof Rt&&s.status<500&&s.status!==429){const code=["clock","kills","bad","run","session","intent","authority"].includes(s.code)?s.code:"rejected";console.warn("coffee-loot-rejected",{version:"loot-summons-1",code});return rh(a.key),{...vB,localError:code}}')
patch_once('function f4(a){var n;const e=document.getElementById("go-server-loot");if(!e)return;',
           'function f4(a){var n;const e=document.getElementById("go-server-loot");if(!e)return;if(a?.localError){e.textContent="戰利品結算未完成（"+a.localError+"）。請保留此錯誤代碼並更新遊戲。";return;}')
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
# Preserve ordinary loot through close/reconnect before starting another trip.
patch_once('const Vx=a=>btoa(String.fromCharCode(...a)),Wx=',
           'const Vx=a=>{let text="";for(let offset=0;offset<a.length;offset+=32768)text+=String.fromCharCode(...a.subarray(offset,offset+32768));return btoa(text)},Wx=')
patch_once('async function kB(a){const e=se;if(!e)return null;const t=',
           'async function kB(a){const e=se;if(!e)return null;localDeferSoloLoot(a);await Xw();if(se!==e)return null;const t=')
patch_once('try{await Ys();const s=await et("POST","op",{op:"loot"',
           'try{await Ys();if(se!==e)return null;if(ih())throw new Error("pendingSettlement");await Xw();if(se!==e)return null;const s=await et("POST","op",{op:"loot"')
solo_body='{op:"loot",key:a.key,kills:a.kills,secs:a.secs,disc:a.disc,...a.dr?{dr:a.dr}:{},...a.pt?{pt:a.pt}:{},...a.mh?{mh:a.mh}:{},...a.gs?{gs:1}:{},...a.sk?{sk:a.sk}:{}}'
patch_once('const s=await et("POST","op",'+solo_body+')','const s=await et("POST","op",localSoloLootBody(a))')
source+='\nfunction localSoloLootBody(a){return '+solo_body+'}\n'
patch_once('async function gB(a,e){try{await Ys();const t=e.rk',
           'async function gB(a,e){try{await Ys();if(se!==a||ih())return;const t=e.rk')
patch_once('const t=e.rk,s=await et("POST","op",{op:"loot",key:t.key',
           'const t=e.rk,s=await et("POST","op",e.localLootBody??{op:"loot",key:t.key')
patch_once('if(Date.now()-e.at>fB)return rh(e.rk.key);','')
# A party result without a solo queue must not erase an older solo receipt.
patch_once('cap:void 0,late:c}),l}', 'cap:void 0,late:c??r.late}),l}')
patch_once('n&&(n.gear.length||n.cards.length||n.eggs.length)&&!s.again&&Jw',
           'n&&(n.gear.length||n.cards.length||n.eggs.length)&&(!s.again||!!e.localLootBody)&&Jw')
patch_once('Array.isArray(e.pending)&&e.pending.length&&Jw(e.pending))}',
           'Array.isArray(e.pending)&&e.pending.length&&Jw(e.pending)),se===a&&Kt(a.id).late&&Kb()}')
patch_once('async function a1(a){const e=Date.now()+a;for(;;){if(!ih())return!0;if(Date.now()>=e)return!1;if(ka!=null&&ka.ended||await Ys(!1,!0),!ih())return!0;await new Promise(t=>window.setTimeout(t,Ww))}}',
           'async function a1(a){return localWaitForSettlement(a)}')
patch_once('&&a.id!=="dev"&&ih()){const T=document.querySelector',
           '&&a.id!=="dev"&&localSettlementPending()){const T=document.querySelector')

# The tower is deferred, but eligibility still recognizes an actual second job.
patch_once('function Pu(a){return!!a.promotion}', 'function Pu(a){return!!a.promotion||(_e(a.job).rank??1)>=2}')
patch_once('()=>{var pe;X&&qw(-X);for(const de of Object.keys(t.talents))((pe=It[de])==null?void 0:pe.job)===t.job&&delete t.talents[de];delete t.spec,n(),Gh={reset:I},H.ui("ef_blessing",.3),Ja()}',
           'async()=>{try{await localResetSpecialization(t);n(),Gh={reset:I},H.ui("ef_blessing",.3),Ja()}catch(error){qe(P,Zs(error),[{label:d("Cerrar")}])}}')
source+='\n'+(ROOT/'scripts/second-jobs.js').read_text('utf8')
source+='\n'+(ROOT/'scripts/story-save.js').read_text('utf8')
source+='\n'+(ROOT/'scripts/incense-entry.js').read_text('utf8')
patch_once('g.onclick=()=>{const y=g.dataset.acc;if(Ho()<Wn||!H_(y))return;qw(-Wn),H.ui("ef_coin",.5);',
           'g.onclick=async()=>{const y=g.dataset.acc;if(en()){try{await an({op:"petAccessory",pet:y})}catch(error){t=Zs(error);r();return}}else{if(Ho()<Wn||!H_(y))return;qw(-Wn)}H.ui("ef_coin",.5);')
# The official arena turns off ordinary server loot. Still bind its trip to
# the ready-checked party so the postmaster can deliver to every participant.
patch_once('...o&&i?{party:i}:{}', '...(o||a===Ou)&&i?{party:i}:{}')
prefix='async function et(a,e,t,s=!1){if(!Zc())throw new Error("host");'
assert source.count(prefix)==1
source=source.replace(prefix,prefix+'let localOperationKey=null;if((e==="op"||e.startsWith("endless/"))&&t&&!["loot","tick","runstate"].includes(t.op)&&["127.0.0.1","localhost"].includes(location.hostname)){const k="local-operation:"+e+":"+JSON.stringify(t);localOperationKey=k;let id=sessionStorage.getItem(k);if(!id){id=crypto.randomUUID();sessionStorage.setItem(k,id)}t={...t,wid:id};}')
reply='if(!o.ok)throw new Rt(o.status,i);return i}'
assert source.count(reply)==1
source=source.replace(reply,'if(localOperationKey&&(o.ok||o.status<500))sessionStorage.removeItem(localOperationKey);'+reply)
patch_once(prefix,prefix+'const localRequestAccount=se;if(e==="run"&&pt[t?.stage]?.story)t={...t,storyProtocol:1};')
patch_once('if(!o.ok)throw new Rt(o.status,i);return i}',
           'if(!o.ok)throw new Rt(o.status,i);if(e==="run")localCaptureStoryOffer(localRequestAccount,t,i);return i}')
source+='\nexport const preservedRules={items:Ae,monsters:Xe,stages:pt,story:We,prices:hb,weaponPrice:Ml,drops:qi,cardDrops:dg,petDrops:$n,qualities:Ue,gearCap:Fl(1)};export const preservationFunctions={refine:D_.toString(),refineOre:pb.toString(),dropRate:ry.toString(),quality:BE.toString(),affixes:Sh.toString()};\n'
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
write_if_changed(client/'index.html',html)
write_if_changed(client/'status.json','{"state":"ok"}')
write_if_changed(client/'sw.js',"self.addEventListener('install',()=>self.skipWaiting());self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));")
print('Prepared official build 7e733d390 for loopback deployment')
