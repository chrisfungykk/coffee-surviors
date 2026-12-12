"""Splendide gear, card and pet registration for the shared client and server."""

import json
from pathlib import Path

from phase3_progression import _once


def patch_shared(source):
    # Wb drives both the parser and the original affix / weapon multipliers.
    source = _once(source, 'Wb=[w0(1),w0(2),w0(3),w0(4)]', 'Wb=[w0(1),w0(2),w0(3),w0(4),w0(5)]')
    source = _once(source, 'de(300298,"lord_of_death"', 'de(300299,"nidhogg_shadow","garment",5,[X(.14)]);de(300298,"lord_of_death"')
    # Extend the final table after base-item normalization. A new boss drop
    # must not change the base stats of an existing item in another tier.
    rules = json.loads((Path(__file__).resolve().parents[1] / 'client/rules.json').read_bytes())
    mobs = [key for key in rules['drops'] if key.startswith('spl_') or key=='nidhogg_shadow']
    drops = json.dumps({m:rules['drops'][m] for m in mobs}, separators=(',', ':'))
    cards = json.dumps({m:rules['cardDrops'][m] for m in mobs}, separators=(',', ':'))
    return _once(source, 'Object.assign(Ff,{leaf_cat:',
                 'Object.assign(Dr,'+cards+');Object.assign(Ff,'+drops+');Object.assign(Ff,{leaf_cat:')


def patch_game(source):
    # Definitions are shared across tiers. Only a concrete equipment instance
    # carries the tier. Keep lower-rank inventory, trading and storage visible.
    for old,new in (
        ('function Ao(a,e){var t;return', 'function Ao(a,e,item){var t;return(item?.tier!==5||_e(a.job).rank===4)&&'),
        ('!Ao(a,n)||!Lo(a,s)', '!Ao(a,n,s)||!Lo(a,s)'),
        ('Lo(t,P)&&Ao(t,Ae[P.itemId])', 'Lo(t,P)&&Ao(t,Ae[P.itemId],P)'),
        ('Lo(t,P)&&Ao(t,X)', 'Lo(t,P)&&Ao(t,X,P)'),
        ('xe=>Ao(t,Ae[xe.itemId])', 'xe=>Ao(t,Ae[xe.itemId],xe)'),
        ('At&&!Ao(t,At)', 'At&&!Ao(t,At,xe)'),
        ('Ao(t,X)?"":', 'Ao(t,X,P)?"":'),
        ('Ao(t,Ae[P.itemId])?"":', 'Ao(t,Ae[P.itemId],P)?"":'),
        ('Ao(edit,Ae[i.itemId])', 'Ao(edit,Ae[i.itemId],i)'),
        ('Ft("lord_of_death",99011,', 'Ft("nidhogg_shadow",99013,void 0,[wh(.09),SE(.05),ar(.05)],void 0,'
         '{secret:true,scale:.64,label:"Nidhoggur’s Shadow"});Ft("lord_of_death",99011,'),
        ('(!h.secret||h.id==="dark_snake_lord"||h.id==="lord_of_death")', 'coffeeEggUnlocked(h)'),
        ('o=coffeeDropCard(o);', 'o=coffeeRollCard(o);'),
        ('i=coffeeItemRule(false,e.ref)?.tier??this.itemTier()', 'i=coffeeLootTier(e.ref,this.itemTier())'),
    ):
        source = _once(source, old, new)
    return source + """
// Feature switches affect new drops only. An admitted expedition keeps the
// same values during play and settlement, including on another device.
function coffeeLootTier(id,stageTier,rules) {
  const tier=coffeeItemRule(false,id)?.tier??stageTier;
  return tier===5&&!coffeePhase3('t5Gear',rules)?4:tier;
}
function coffeeRollCard(id,random,rules) {
  const card=coffeeDropCard(id,random);
  return card===300299&&!coffeePhase3('bossCards',rules)?null:card;
}
function coffeeEggUnlocked(pet,rules) {
  if(pet.id==='nidhogg_shadow')return coffeePhase3('petEggs',rules);
  return !pet.secret||pet.id==='dark_snake_lord'||pet.id==='lord_of_death';
}
"""
