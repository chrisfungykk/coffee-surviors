"""Register the Splendide encounter in the existing solo and co-op AI."""
from pathlib import Path
from phase3_progression import _once


def patch_game(source: str) -> str:
    encounter = Path(__file__).with_name("phase3-boss.js").read_text("utf8")
    source = _once(source, 'const Ec={eclipse:[',
                   encounter + '\nconst Ec={nidhogg_shadow:coffeeShadowSkills(),eclipse:[')
    # Small screens otherwise suppress the HUD boss meter entirely. The
    # in-world tag is easily hidden under the minimap or a damage number.
    source = _once(source,
                 'bosses(e){const t=Te("boss-bar");if(!e.length||matchMedia(W6).matches)',
                 'bosses(e){const t=Te("boss-bar"),shadow=e.some(b=>b.def.id==="nidhogg_shadow");'
                 't.classList.toggle("shadow-encounter",shadow);'
                 'if(!e.length||!shadow&&matchMedia(W6).matches)')
    # Bind the exact visible row, even if several bosses are alive. A
    # detached row or the "+N more" overflow never suppresses a world meter.
    source = _once(source, 's[n]&&o&&(s[n].style.width=',
                   'if(s[n]&&o?.def.id==="nidhogg_shadow")coffeeShadowRows.set(o,t.children[n]);'
                   's[n]&&o&&(s[n].style.width=')
    source = _once(source, 't.g.visible=n>0,t.g.alpha=e.view.alpha}}placeOverlay()',
                   't.g.visible=n>0&&!coffeeShadowRows.get(e)?.isConnected,t.g.alpha=e.view.alpha}}placeOverlay()')
    # Keep the attack sound, but put the cast text inside the fixed row.
    return _once(source, 'function qf(a,e,t){const s=new pw(',
                 'function qf(a,e,t){if(coffeeShadowRows.get(e)?.isConnected){'
                 'const sound=Object.values(e.sprite.sheet.action("attack").sounds)[0];'
                 'if(sound)H.play(sound,.45,2);return}const s=new pw(')
