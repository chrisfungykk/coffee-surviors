"""Wire Phase 3 skill effects to the client."""

from pathlib import Path

from phase3_progression import _once


def patch_shared(source):
    code = Path(__file__).with_name('phase3-fx.js').read_text('utf8')
    source = _once(source, 'const coffeeSkills3 =', code + '\nconst coffeeSkills3 =')
    # The artwork in these layers rotates around its original STR origin.
    # Leave existing layers alone, including their centre-based orientation.
    source = _once(source, 'e.rotation=(n.a+(r?r.a*i:0))*Math.PI/180,e.alpha=',
        '''e.rotation=(n.a+(r?r.a*i:0))*Math.PI/180,
        n.rotateOrigin&&e.rotation&&coffeeRotateStr(e,h-m6,p-h6,(d+c)/2,(u+m)/2),e.alpha=''')
    source = _once(source, 'const strike=index=>{', '''const castEffect=key==='vortex'
        ?coffeeSkillAnimation(g,'tetra_cast',p.x,p.y,.86,p)
        :key==='cannon'?coffeeSkillAnimation(g,'armscannon_cast',p.x,p.y,.62,p):null;
      const strike=index=>{
        let flames=0;''')
    hit = "else if(geometry!=='chain' && distance>area)continue;\n          g.damageEnemy(m,each,hit);"
    source = _once(source, hit, hit + '''
          if(key==='breath' && g.thirdEffects!==false && flames<3){
            if(!flames)he.play('dragon_breath',.42);
            coffeeSkillAnimation(g,'dragon_breath',m.x,m.y,.68,m.dead||m.removed?null:m);
            flames++;
          }''')
    source = _once(source, 'if(directed){\n          for(const fraction', '''if(key==='breath'&&flames)return;
        if(coffeeSkillImpact(g,key,x,y,area,fx.element,castEffect))return;
        if(directed){
          for(const fraction''')
    return _once(source, "if(g.thirdEffects!==false)he.play(key==='cannon'?",
        "if(g.thirdEffects!==false&&key!=='breath')he.play(key==='vortex'?'wl_tetravortex':key==='cannon'?")


def patch_game(source):
    source = _once(source, 'import {coffeeThirdState,', 'import {coffeeWarmThirdFx,coffeeThirdState,')
    return _once(source, 'this.thirdEffects=coffeePhase3("skillEffects"),',
        'this.thirdEffects=coffeePhase3("skillEffects"),this.thirdEffects&&t.rank===4&&coffeeWarmThirdFx(t.id),')
