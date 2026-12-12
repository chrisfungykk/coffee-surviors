// Nidhoggur's Shadow, Splendide adaptation. The host broadcasts a normal
// boss-cast index. Clients freeze the same target at cast start. The escape
// marker is personal, cosmetic and consumes no random numbers.
const coffeeShadowRows=new WeakMap();
function coffeeShadowSkills(){
  const cycle=new WeakMap();
  const moves=[
    {zh:'影裂 · 向側面移動',en:'Rift · sidestep',windup:2250,mult:1.85,
      area(boss,aim){
        const dx=aim.x-boss.x,dy=aim.y-boss.y;
        return {kind:'line',x:boss.x,y:boss.y,ang:Math.atan2(dy,dx),
          len:Math.max(340,Math.hypot(dx,dy)+148),w:102};
      }},
    {zh:'夜幕 · 避開光環',en:'Dusk · avoid the ring',windup:2600,mult:2.2,
      area:(_,aim)=>({kind:'ring',x:aim.x,y:aim.y,r0:102,r:232})},
    {zh:'墜影 · 離開紅圈',en:'Eclipse · leave the circle',windup:2350,mult:2,
      area:(_,aim)=>({kind:'circle',x:aim.x,y:aim.y,r:116})},
  ];
  return moves.map((move,index)=>({
    get name(){return Be.lang==='en'?move.en:move.zh},
    // Each release has 1.05s of stationary recovery and a further 1.35s
    // pursuit window. Haste and difficulty cannot cut this recovery short.
    cd:1,range:620,
    can(game,boss){
      const turn=cycle.get(boss);
      return (turn?.index??0)===index&&(turn?.ready??0)<=game.time;
    },
    run(game,boss,context){
      const target=context.aim(), area=move.area(boss,target);
      // At accelerated solo speed still allow 1.2s of real time to react.
      const pace=Math.max(1,Math.min(3,game.difficulty?.pace??1));
      const windup=Math.max(move.windup,1200*pace),lead=windup/1000;
      cycle.set(boss,{index:(index+1)%moves.length,ready:game.time+lead+Math.max(2.4,pace)});
      Ze(boss,target.x,target.y);
      // ke draws the ground shape with its progress fill, runs the hit
      // callback once on completion and cancels if the caster dies.
      ke(game,boss,area,windup,()=>ue(game,boss,move.mult),()=>{
        boss.setState('attack');
        H.play(index===1?'ef_beginspell':'hammerfall',.45,2);
      });
      coffeeShadowCue(game,boss,area,windup,this.name);
      return lead+1.05;
    },
  }));
}

function coffeeShadowExit(game,area){
  const p=game.player;
  // Leave a margin beyond the actual player collision radius. Only show
  // reachable points with a clear route through the local walk mesh.
  const safe=(x,y)=>{
    const margin=23;
    if(id(area,x,y)||id(area,x-margin,y)||id(area,x+margin,y)||
       id(area,x,y-margin)||id(area,x,y+margin))return false;
    const walk=game.walk;
    return !walk||walk.walkable(x,y)&&walk.lineClear(p.x,p.y,x,y);
  };
  if(safe(p.x,p.y))return {x:p.x,y:p.y};
  const axis=area.kind==='line'?area.ang+Math.PI/2:Math.atan2(p.y-area.y,p.x-area.x);
  for(let radius=50;radius<=245;radius+=15){
    for(let i=0;i<16;i++){
      const angle=axis+Math.PI*((i%2)+Math.floor(i/2)/8);
      const x=p.x+Math.cos(angle)*radius,y=p.y+Math.sin(angle)*radius;
      if(safe(x,y))return {x,y};
    }
  }
  return null;
}

function coffeeShadowCue(game,boss,area,windup,move){
  const p=game.player, safe=coffeeShadowExit(game,area);
  // Keep the foot marker above player spell effects. The safe ring stays
  // hollow so it cannot cover a small avatar or a second ground warning.
  const ring=safe&&ei(game,{kind:'ring',x:safe.x,y:safe.y,r0:17,r:22});
  if(ring){ring.setTint(.18,.96,.8);ring.progress=1}
  const caption=new pw({text:'',style:{fontFamily:'Nunito, Segoe UI, sans-serif',fontSize:21,
    fontWeight:'900',fill:0xffffff,stroke:{color:0x192338,width:4}},resolution:2});
  caption.anchor.set(.5,1);
  const view=new be;
  view.addChild(caption);
  let elapsed=0,last='',row;
  game.addFx({view,upright:true,lift:91,anchor:p,update(dt){
    elapsed+=dt;
    const current=coffeeShadowRows.get(boss);
    if(current&&row!==current){
      row=current;
      row.dataset.shadowCast=move;
    }
    if(elapsed>=windup||boss.dead||boss.removed||p.dead){
      if(row)delete row.dataset.shadowCast;
      ring?.dispose();
      return true;
    }
    if(ring)ring.alpha=.82+.18*Math.cos(elapsed*.012);
    const danger=id(area,p.x,p.y);
    const word=danger?(Be.lang==='en'?'Move':'移動'):(Be.lang==='en'?'Safe':'安全');
    const label=word+' '+(Math.ceil((windup-elapsed)/100)/10).toFixed(1);
    if(last!==label){
      caption.text=last=label;
      caption.style.fill=danger?0xffb88e:0x89ffde;
    }
    return false;
  }},true);
  // The normal warning layer sits behind damage numbers. Preserve the FX
  // lifetime and actor tracking, then paint this short cue above the hits.
  view.zIndex=1;
  game.numberLayer.addChild(view);
}
