"""Register third jobs in both clients without modifying the pinned reference."""

import json
from pathlib import Path
from phase3 import DEFAULTS

from phase3_progression import _once


def patch_shared(source: str) -> str:
    catalog = json.loads((Path(__file__).resolve().parents[1] / "admin/third-jobs.json").read_bytes())
    jobs = catalog["jobs"]
    if catalog["version"] != 1 or len(jobs) != 16 or len({row["id"] for row in jobs}) != len(jobs):
        raise ValueError("Invalid third-job catalog")
    # Insert before nO snapshots the roster and before PP applies job filters.
    # Start with the source job's actual combat kit, including mounts and its
    # default attack. New combat content can be bound by id independently.
    registry = """
export const coffeeThirdJobs=Object.freeze(__REGISTRY__.map(row=>Object.freeze(row)));
for(const row of coffeeThirdJobs) {
  const source=sc.find(job=>job.id===row.source);
  if(!source || (source.rank!==3 && coffeeExpandedCaps[source.id]!==70) || sc.some(job=>job.id===row.id))
    throw new Error("Invalid third-job source for "+row.id);
  sc.push({...source,id:row.id,base:row.source,rank:4,third:row,nameF:undefined,
    get name(){return sa.lang==="en"?row.en:row.zh},
    get desc(){return sa.lang==="en"?"Third job. Inherits "+source.name+" talents and skills.":"三轉職業。保留"+source.name+"的天賦與技能。"}
  });
}
export function coffeeSpecJob(id) {
  const job=$n(id);
  return job.rank===4 ? job.base : id;
}
""".replace("__REGISTRY__", json.dumps(jobs, separators=(",", ":"), ensure_ascii=False))
    for old, new in (
        ("const nO=[...tm,...sc]", registry +
         "export const coffeeWaveDefaults=Object.freeze(" + json.dumps(
             {wave:DEFAULTS[wave] for wave in sorted({row['wave'] for row in jobs})}
         ) + ");const nO=[...tm,...sc]"),
        ("completePromotionTrees(Js,sc,rt,dK);", "completePromotionTrees(Js,sc,rt,dK,Dp,()=>sa.lang);"),
        # The player may see every third-job skill in the catalog. A run can
        # only offer the ones the player has actually learned.
        ("Wd(t).flatMap(o=>XT[o]??[])", "Wd(t).flatMap(o=>$n(o).rank===4?[]:XT[o]??[])"),
        # Keep normal promotion selectors from treating a mentor-only path as
        # another castle promotion (including the two expanded rank-2 paths).
        ("function vX(t){return sc.filter(e=>e.base===t)}",
         "function vX(t){return sc.filter(e=>e.rank!==4&&e.base===t)}"),
        ("if(a.rank===3&&e.has(a.base))e.add(a.id)",
         "if(a.rank>=3&&e.has(a.base))e.add(a.id)"),
        ("function FJ(t=1){return t>=3?Aw+2:t>=2?Aw+1:Aw}",
         "function FJ(t=1){return t>=4?Aw+3:t>=3?Aw+2:t>=2?Aw+1:Aw}"),
        # Third-job nodes are independent of the inherited specialization.
        ("function UK(t,e){return($n(t.job).rank??1)<2||t.branch===3",
         "function UK(t,e){return $n(t.job).rank===4||($n(t.job).rank??1)<2||t.branch===3"),
    ):
        source = _once(source, old, new)
    return source


def patch_game(source: str) -> str:
    for old, new in (
        # First departures always start at Prontera. Returning players get
        # the latest available map, excluding hidden waves and closed trials.
        ('let o=Math.max(0,...Ff(a,s));',
         'let o=!a.record?.runs&&!a.stagesCleared?.length?0:'
         'Math.max(0,...Ff(a,s).filter(idx=>coffeeStageOpen(We[idx].id)&&!Ym(a,idx,s).closed));'),
        # Keep rewards and the familiar mode/speed controls visible. Expand
        # advanced controls when non-default modifiers are already in use.
        ('C=n?"":`${$}<div class="diff-reward">',
         'C=n?"":`<div class="diff-reward">'),
        ('<div class="diff-sliders">${r}</div>${c}${h}${coffeeFixed?"":C}',
         '''${h}${!r&&!c&&!$?"":`<details class="diff-advanced"${Cu(o)||Fi.some(row=>o[row.key]!==An[row.key])?" open":""}>
<summary>${d("進階難度","Advanced difficulty")}</summary>
<div class="diff-sliders">${r}</div>${c}${coffeeFixed?"":$}</details>`}${coffeeFixed?"":C}'''),
        ("import {coffeeBaseCap,coffeeJobCap,", "import {coffeeThirdJobs,coffeeSpecJob,coffeeBaseCap,coffeeJobCap,"),
        ("!s.transOnly||(_e(a.job).rank??1)===3", "!s.transOnly||(_e(a.job).rank??1)>=3"),
        # A stale card can outlive the final free slot in a restored run.
        # Reject it without paying another pick or evicting a learned skill.
        ('choose(e){if(this.hand=null,e.id==="potion")',
         'choose(e){if(e.id!=="potion"&&this.slots.length>=this.maxSkills&&!this.skillLevel(e.id))'
         '{if(this.pendingLevelUps>0)this.events.onLevelUp(this.rollChoices());return false}'
         'if(this.hand=null,e.id==="potion")'),
        ('function localSecondJobId(c) {return c.promotion??(_e(c.job).rank===2?c.job:null);}',
         'function localSecondJobId(c) {return c.promotion??(_e(c.job).rank>=2?c.job:null);}'),
        ("this.g.classDef.rank===2?this.g.classDef.id:null", "this.g.classDef.rank>=2?this.g.classDef.id:null"),
        ("function isTransJob(id) { return (_e(id) || {}).rank === 3; }",
         "function isTransJob(id) { return (_e(id) || {}).rank >= 3; }"),
        # Preserve the source damage step exactly once. The two expanded
        # lines do not acquire the rebirth multiplier by skipping rebirth.
        ("const more = DMG_MORE[def.id];", "const source=coffeeSpecJob(def.id);"
         "if(_e(source).rank<3)return 1;const more = DMG_MORE[source];"),
        ('_e(a.job).mount==="peco"&&(a.talents[DL(a.job)]??0)>0',
         '_e(a.job).mount==="peco"&&(a.talents[DL(coffeeSpecJob(a.job))]??0)>0'),
        # Preserve even over-limit old investments on read after a balance
        # change. Save validation checks each changed allocation and budget.
        ("(t[s]=Math.min(n,o.maxRank))", "(t[s]=_e(e).rank===4?n:Math.min(n,o.maxRank))"),
        ("function localRepairTalentBuild(c) {",
         "function localRepairTalentBuild(c) {if(_e(c.job).rank===4&&!IL(c.job,c.jobLevel,c.talents))return;"),
        # The existing spec belongs to the third job's immediate source. Never
        # derive or prune it based on new third-job talent branches.
        ("function HI(a){var t;", "function HI(a){var t;if(_e(a.job).rank===4)return;"),
        ("function FA(a,e,t=!1,s=a.job){if(!yc[s])return",
         "function FA(a,e,t=!1,s=a.job){if(_e(s).rank===4&&!yc[s])return coffeeInheritanceSummary(a,s);"
         "if(yc[s]&&!yc[s][e])e=0;if(!yc[s])return"),
        # Give touch, mouse emulation and an external keyboard the same
        # inspect-first semantics. Keep keyboard focus through a tree rebuild.
        ('let Hh=0,Gh=null;', 'let Hh=_e(t.job).rank===4?3:0,Gh=null;'),
        ('o=X.dataset.job,po(),r(),Uh()',
         'o=X.dataset.job,Hh=_e(i()).rank===4?3:0,po(),r(),Uh(),'
         'I.querySelector(".tree-tab.active")?.focus({preventScroll:true})'),
        ('data-t="${M.id}" data-uid="${M.id}"',
         'data-t="${M.id}" data-uid="${M.id}" role="button" tabindex="0" '
         'aria-label="${ot(M.name)} ${E}/${M.maxRank}"'),
        ('if(tt){X.onclick=()=>ek(Z);return}X.onmousemove=ae=>Kg(Z,ae),X.onmouseleave=po,'
         'X.onclick=ae=>{Vg(Z,1),Kg(Z,ae)},X.oncontextmenu=ae=>{ae.preventDefault(),Vg(Z,-1)&&Kg(Z,ae)}',
         '''X.onclick=()=>ek(Z);
X.onkeydown=event=>{
  if(event.ctrlKey||event.altKey||event.metaKey||!["Enter"," ","+","=","-"].includes(event.key))return;
  event.preventDefault();event.stopPropagation();
  if(event.repeat)return;
  if(["+","=","-"].includes(event.key))Vg(Z,event.key==="-"?-1:1);
  ek(Z);
}'''),
        ('P.classList.add("picked"),document.addEventListener("pointerdown",tk)',
         'P.classList.add("picked"),P.focus({preventScroll:true}),document.addEventListener("pointerdown",tk)'),
        ('class="ro-btn" data-d="-1" ${Bk(I,t.talents)',
         'class="ro-btn" aria-label="${Be.lang==="en"?"Refund a point":"退回一點"}" data-d="-1" ${Bk(I,t.talents)'),
        ('class="ro-btn primary" data-d="1" ${ob(I,t.job',
         'class="ro-btn primary" aria-label="${Be.lang==="en"?"Add a point":"增加一點"}" data-d="1" ${ob(I,t.job'),
        ('h=Math.max(1,...n.map(M=>(M.coffeePosition?.row??M.row)+1))',
         'h=Math.max(1,...u.map(M=>(M.coffeePosition?.row??M.row)+1))'),
        ('return E>0?`<div class="tier${$?" open":""}"',
         'return E>0&&u.some(M=>M.row===E&&(M.coffeePoints??E*xi)>0)?`<div class="tier${$?" open":""}"'),
        # One separate basic attack plus the automatic skills. The native
        # level-up cards show the immediate effect before talent annotations.
        ('<div class="skill-slot${o}" data-skill="${e}">',
         '<div class="skill-slot${o}" data-skill="${e}" aria-label="${ot(s.name)} Lv.${a.skillLevel(e)}">'),
        ('<span>${d("Habilidades")} ${i}/${a.maxSkills}</span><div class="sockets">',
         '<span>${Be.lang==="en"?"Auto skills":"自動技能"} ${i}/${a.maxSkills}</span><div class="sockets">'),
        ('lines:[...h,c.desc(1,a.skillMod(l.id)),...d4(a,l.id)]',
         'lines:[c.desc(1,a.skillMod(l.id)),...h,...d4(a,l.id)]'),
        ('lines:[...h,...c4(a,l).split(" + ")]','lines:[...c4(a,l).split(" + "),...h]'),
        ("o=!t&&s===a.job&&A1(a)", "o=!t&&s===coffeeSpecJob(a.job)&&A1(a)"),
        ("v=(_e(s).rank??1)>=2&&a.spec!==void 0&&l!==3", "v=(_e(s).rank??1)>=2&&_e(s).rank!==4&&a.spec!==void 0&&l!==3"),
        ("x=(_e(s).rank??1)>=2&&a.spec===l?", "x=(_e(s).rank??1)>=2&&_e(s).rank!==4&&a.spec===l?"),
        ("(_e(e.job).rank??1)>=2&&a.spec!==void 0&&e.branch!==3",
         "(_e(e.job).rank??1)>=2&&_e(e.job).rank!==4&&a.spec!==void 0&&e.branch!==3"),
        ("e.job===a.job&&e.branch!==3&&A1(a)", "e.job===coffeeSpecJob(a.job)&&e.branch!==3&&A1(a)"),
        ("P||i()!==t.job||(_e(t.job).rank??1)<2", "P||i()!==coffeeSpecJob(t.job)||(_e(t.job).rank??1)<2"),
        ("branch:yc[t.job][I].name,job:La(_e(t.job),t.look.gender)",
         "branch:yc[coffeeSpecJob(t.job)][I].name,job:La(_e(coffeeSpecJob(t.job)),t.look.gender)"),
        # Each character retains its source's admin-specific skill edits
        # unless explicitly overridden for the new job.
        ("const scope=source?.$jobSkills?.[job];", "const scope=coffeeLineageScope(source?.$jobSkills,job);"),
        ("if(coffeeSkillSource?.$jobSkills?.[job]||coffeeSkillSource?.$jobSkills?.[previous])",
         "if(coffeeLineageScope(coffeeSkillSource?.$jobSkills,job)||coffeeLineageScope(coffeeSkillSource?.$jobSkills,previous))"),
        ("(!scopes?.[job]&&!scopes?.[coffeeActiveJob])", "(!coffeeLineageScope(scopes,job)&&!coffeeLineageScope(scopes,coffeeActiveJob))"),
        ("const key=scopes[job]?job:'';", "const key=coffeeLineageScope(scopes,job)?job:'';"),
        ("we[k.learn].coffeeDefinition.job===a.job", "coffeeSkillOwner(a.job,we[k.learn].coffeeDefinition.job)"),
        ("return{applyStats:v=>o.forEach(x=>x(v)),mods:e,skillTalents:t,starts:s,learned:n,",
         "return{applyStats:v=>o.forEach(x=>x(v)),mods:e,skillTalents:t,starts:s,learned:n,"
         "thirdRanks:coffeeThirdRanks(a),"),
        ("function coffeeEligible(g){return eligibleSkillIds(g,we,VE(g.classDef.id,g.loadout.learned))}",
         """function coffeeEligible(g){
  const pool=VE(g.classDef.id,g.loadout.learned);
  const current=eligibleSkillIds(g,we,pool);
  if(g.classDef.rank!==4)return current;
  const inherited=eligibleSkillIds({classDef:{id:g.classDef.base},loadout:g.loadout},we,pool);
  return [...new Set([...current,...inherited])];
}"""),
    ):
        source = _once(source, old, new)
    return source + """
function coffeeSkillOwner(job,owner){return owner===job||owner===coffeeSpecJob(job)}
function coffeeThirdRanks(character){
  const result={};
  if(_e(character.job).rank!==4)return result;
  for(const [id,rank] of Object.entries(character.talents)){
    const node=It[id];
    if(node?.job===character.job&&node.learn&&!node.coffeeRemoved)
      result[node.learn]=Math.max(result[node.learn]??0,Math.min(rank,node.maxRank));
  }
  return result;
}
function coffeeInheritanceSummary(character,id){
  const job=_e(id), source=coffeeSpecJob(id), inherited=rb(character.talents,source);
  const en=Be.lang==="en", title=La(_e(source),character.look.gender);
  const line=en ? title+" talents retained" : "保留"+title+"天賦";
  const points=en ? "Third-job points" : "三轉天賦點";
  return '<div class="tree-desc">'+ot(line)+' · '+inherited+'/'+Wi(source)+
    '<br>'+points+' · '+rb(character.talents,id)+'/'+character.jobLevel+
    '<br>'+(en?'Automatic skills':'自動技能')+' · '+GE(job.rank)+'</div>';
}
function coffeeLineageScope(scopes,job){
  const local=scopes?.[job];
  if(!scopes || !job || _e(job).rank!==4)return local;
  const inherited=scopes[_e(job).base];
  if(!inherited||!local)return local??inherited;
  const result={...inherited};
  for(const [group,items] of Object.entries(local))result[group]={...inherited[group],...items};
  return result;
}
"""
