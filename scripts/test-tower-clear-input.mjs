// Build real deterministic tower input/picks from a synthetic prepared character.
import './native-host.mjs';import fs from 'node:fs';import assert from 'node:assert/strict';
import * as engine from '../native-engine.mjs';
const chunks=[];for await(const c of process.stdin)chunks.push(c);const request=JSON.parse(Buffer.concat(chunks).toString('utf8'));
const root=new URL('../client/assets/',import.meta.url),manifest=JSON.parse(fs.readFileSync(new URL('manifest.json',root),'utf8')),sheets={},effects={strs:{},fxTextures:Object.keys(manifest.fxTextures??{})};
for(const [key,path]of Object.entries(manifest.sprites))sheets[key]=JSON.parse(fs.readFileSync(new URL(path,root),'utf8'));
for(const [key,path]of Object.entries(manifest.str??{}))effects.strs[key]=JSON.parse(fs.readFileSync(new URL(path,root),'utf8'));
const base=new URL('maps/endless/',root),m=JSON.parse(fs.readFileSync(new URL('map.json',base),'utf8')),map={...m,walk:{w:m.collision.w,h:m.collision.h,mask:new Uint8Array(fs.readFileSync(new URL(m.collision.file,base)))},warps:m.warps??[],fires:[],lights:[],name:'endless',ambient:null};
const g=engine.nativeTower(request.doc,request.char,request.seed,map,1,sheets,effects);
for(let frame=0;frame<36000;frame++){
 if(g.endless.state==='pick'){assert.ok(g.endless.choose(0),'Original tower choice must accept card zero');}
 const claim=engine.nativeTowerClaim(g);if(claim.cleared>=1)break;
 if(g.state==='over'||g.player.dead)throw Error('Prepared tower ended '+JSON.stringify({time:g.time,hp:g.hp,dead:g.player.dead,state:g.state,tower:g.endless.state,claim,skills:g.weapons.map(w=>[w.id,w.casts])}));g.tick(1/60);
}
const claim=engine.nativeTowerClaim(g);assert.ok(claim.cleared>=1,'Must actually clear at least one floor');
const input={t:'in',at:0,runs:[0,0,g.moveTicks],from:0,checks:g.checks,picks:g.endless.picks};
process.stdout.write(JSON.stringify({input,claim,ticks:g.moveTicks,loot:g.runLoot,cards:g.runCards}));process.exit(0);
