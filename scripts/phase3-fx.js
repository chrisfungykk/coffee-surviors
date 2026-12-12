function coffeeRotateStr(sprite,x,y,dx,dy){
  const sin=Math.sin(sprite.rotation),cos=Math.cos(sprite.rotation);
  sprite.position.set(x+dx*cos-dy*sin,y+dx*sin+dy*cos);
}

// Only warm the current class. The renderer already caches each texture.
export function coffeeWarmThirdFx(job){
  if(Qp || sa.fxQuality==='low')return;
  const keys={
    rune_knight:['dragon_breath'],
    ranger:['arrowstorm'],
    warlock:['tetra_cast','tetra_fire','tetra_water','tetra_wind','tetra_earth'],
    mechanic:['armscannon_cast','armscannon'],
  };
  for(const name of keys[job]??[])Ma.str('str_'+name);
}

function coffeeSkillAnimation(g,name,x,y,scale,follow){
  if(g.thirdEffects===false || g.fxRoom?.(true)===false || !g.addFx)return null;
  const effect=Ea('str_'+name,x,y,scale,0);
  if(!effect)return null;
  if(follow)Mt(effect,follow);
  // The first volley reaches the ground at frame 15. Combat deals damage
  // immediately, so start two frames ahead of that impact.
  if(name==='arrowstorm')effect.update(13*1000/60);
  if(name.startsWith('tetra_') && name!=='tetra_cast'){
    // Let the next element supersede this column without four full-height
    // stacks obscuring nearby attack cues. This never schedules damage.
    const step=effect.update.bind(effect);
    effect.update=ms=>{
      if(step(ms))return true;
      effect.view.alpha=Math.min(1,Math.max(0,(330-effect.total)/210));
      return effect.total>=330;
    };
  }
  g.addFx(effect);
  return effect;
}

function coffeeSkillImpact(g,key,x,y,area,element,cast){
  if(key==='vortex'){
    // 805 is an attached colour cycle. Tint only the caster's effect,
    // preserving status and damage tints on the actual character.
    if(cast)cast.view.tint=({fire:0xffae87,water:0x9aeaff,wind:0x89ffd3,earth:0xffdb85})[element];
    return coffeeSkillAnimation(g,'tetra_'+element,x,y,Math.min(.55,area/310));
  }
  if(key==='storm')return coffeeSkillAnimation(g,'arrowstorm',x,y,Math.min(1.32,area/140));
  if(key==='cannon')return coffeeSkillAnimation(g,'armscannon',x,y,Math.min(1.35,area/110));
  return null;
}
