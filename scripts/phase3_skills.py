"""Shared skill definitions plus game-only third-job controls and snapshots."""
import json
from pathlib import Path

from phase3_progression import _once

ROOT = Path(__file__).resolve().parents[1]


def patch_shared(source):
    # The old reference includes a generated copy. Replace only these two
    # definitions with the maintained versions, preserving legacy talent IDs.
    trans = (ROOT / 'scripts/trans-skills.inc.js').read_text('utf8')
    for key in ('create_coins','create_nuggets'):
        prefix = 'Ae("' + key + '",'
        i = source.index(prefix)
        new = next(line for line in trans.splitlines() if line.startswith(prefix))
        source = _once(source, source[i:source.index('\n',i)], new)
    book = json.loads((ROOT / 'admin/third-skills.json').read_bytes())
    manifest = json.loads((ROOT / 'client/assets/manifest.json').read_bytes())
    for job, skills in book['jobs'].items():
        assert len(set(skills)) == len(skills) >= 5, job
        for key in skills:
            entry = book['skills'][key]
            assert key in manifest['icons'] and key == entry['aegis'].lower() and entry['max'] >= 1, key
    code = (ROOT / 'scripts/third-skills.js').read_text('utf8')
    code = _once(code, '__COFFEE_THIRD_SKILLS__', json.dumps(book, ensure_ascii=False, separators=(',', ':')))
    anchor = 'completePromotionTrees(Js,sc,rt,dK'
    source = _once(source, anchor, code + '\n' + anchor)
    # Rank 3 is the final existing attack curve. A separate multiplier avoids
    # applying the minimum rank step twice. MJ starts with a fresh stat block.
    source = _once(source, 'function xr(t,e=1,a=1){', 'function xr(t,e=1,a=1){if(e===4)return xr(t,3,a)*1.2;')
    source = _once(source, 'yU={1:0,2:0,3:0}', 'yU={1:0,2:0,3:0,4:0}')
    # Decode both bodies up front. Keep the same head, gear and foot position.
    source = _once(source, 't=kP(t);const i=b=>b?C0(b,0)', '''t=kP(t);
    const path=coffeeThirdJobs.find(row=>row.id===t||row.mountedBody===t);
    const rider=path?.mountedBody===t;
    const onFoot=rider?C0(_1(path.id,e.gender).json,e.cloth):null;
    if(path)t=path.equipmentBody;
    const i=b=>b?C0(b,0)''')
    source = _once(source, 'return{body:c,head:u,weapon:m,shield:h,cart:p,',
        'return{body:c,...rider?{onFoot:await onFoot,mountedBody:c,carriedWeapon:m,carriedShield:h}:{},head:u,weapon:rider?undefined:m,shield:rider?undefined:h,cart:p,')
    return _once(source, 't.maxHp*=1+_U*t.vit+t.maxHpPct', 't.maxHp*=(1+_U*t.vit+t.maxHpPct)*(e===4?1.25:1)')


def patch_game(source):
    for old, new in (
        ('if(!R8.has(l)||!Number.isFinite(c)||!Number.isFinite(u))continue;const h=this.buffs.get(l);',
         '''if(!Number.isFinite(c)||!Number.isFinite(u))continue;
         if(!R8.has(l)&&!coffeeThirdPartyBuff(this,e.src,l,c,u))continue;
         const h=this.buffs.get(l);'''),
        # A newly promoted player can try their first invested move on the
        # opening hand. Only draw it if it already passed every eligibility
        # check and has positive weight. Multi-skill builds keep normal rolls.
        ('const o=[...t,...e];for(;s.length<3&&o.length;)',
         '''if(!this.slots.length&&this.classDef.rank===4){
           const learned=Object.keys(this.loadout.thirdRanks??{}).filter(k=>this.loadout.thirdRanks[k]>0);
           if(learned.length===1){
             const at=t.findIndex(card=>card.id===learned[0]&&(this.coffeeRewards["skill."+card.id]?.weight??1)>0);
             if(at>=0)s.push(t.splice(at,1)[0]);
           }
         }
         const o=[...t,...e];for(;s.length<3&&o.length;)'''),
        ('case"zeny":this.zeny+=e.value,', 'case"zeny":this.zeny+=Math.round(e.value*(1+this.buffValue("coinYield"))),'),
        ('import {coffeeThirdJobs,', 'import {coffeeThirdState,coffeeThirdSpeed,coffeeThirdTick,coffeeThirdToggle,coffeeThirdAppearance,coffeeRestoreAuras,coffeeThirdJobs,'),
        ('function Cn(a){const e=a.promotion??a.job;return cC(a)?',
         'function Cn(a){const e=a.promotion??a.job,ride=_e(e).third?.mountedBody;if(ride)return ride;return cC(a)?'),
        ('s=await Ta(e.peco?', 's=await Ta(_e(i).third?.mountedBody??(e.peco?'),
        ('`${i}_peco`:i,e,e.equip)', '`${i}_peco`:i),e,e.equip)'),
        ('this.loadout=n,this.classDef=t,this.events=o,this.stageId=i,',
         'this.loadout=n,this.classDef=t,this.thirdEffects=coffeePhase3("skillEffects"),this.events=o,this.stageId=i,'),
        ('o||(this.time+=e),this.incenseNote', 'o||(this.time+=e,this.classDef.rank===4&&coffeeThirdTick(this)),this.incenseNote'),
        ('const g=this.classDef.speed*pm*this.stats.speedMult', 'const g=coffeeThirdSpeed(this)*this.classDef.speed*pm*this.stats.speedMult'),
        ('this.healPlayer(e.heal),', 'this.healPlayer(e.heal,"party"),'),
        ('healPlayer(e){const t=this.hp;', 'healPlayer(e,source){if((source==="party"||source==="priest")&&this.classDef.id==="mechanic"&&coffeeThirdState(this).mounted)return;const t=this.hp;'),
        ('return{v:1,savedAt:Date.now(),stage:this.stageId,',
         'return{v:1,savedAt:Date.now(),stage:this.stageId,...this.third?{third:coffeeThirdSnapshot(this)}:{},'),
        ('this.linkColdPeers(),this.hp=Math.max(1,Math.min(this.stats.maxHp,e.hp))',
         'this.linkColdPeers(),coffeeRestoreAuras(this,e.third),this.hp=Math.max(1,Math.min(this.stats.maxHp,e.hp))'),
        ('restore(e){var o;this.setDifficulty(e.difficulty??An),this.time=e.time,',
         'restore(e){var o;this.setDifficulty(e.difficulty??An),this.time=e.time,coffeeRestoreThird(this,e.third),'),
        ('const o=Math.floor(e.exp/e.expNext*1e3);', 'coffeeThirdHud(e);const o=Math.floor(e.exp/e.expNext*1e3);'),
    ):
        source = _once(source, old, new)
    return source + '\n' + (ROOT / 'scripts/third-controls.js').read_text('utf8')
