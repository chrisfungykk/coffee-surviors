// Minimal non-rendering host for the original build's pure game rules.
globalThis.window=globalThis;
globalThis.addEventListener=()=>{};globalThis.removeEventListener=()=>{};
globalThis.dispatchEvent=()=>true;
globalThis.setInterval=()=>0;
globalThis.matchMedia=()=>({matches:false,addEventListener(){}});
globalThis.localStorage={getItem(){return null},setItem(){},removeItem(){}};
globalThis.sessionStorage=globalThis.localStorage;
globalThis.document={
  createElement:()=>({relList:{supports:()=>true},style:{},getContext:()=>null,addEventListener(){}}),
  documentElement:{style:{}},querySelectorAll:()=>[],addEventListener(){},hasFocus:()=>true,
  body:{classList:{contains:()=>false},addEventListener(){},append(){}},
  getElementById:()=>null,querySelector:()=>null,
};
globalThis.location={href:'http://localhost/',hostname:'localhost',search:'',origin:'http://localhost'};
Object.defineProperty(globalThis,'navigator',{value:{userAgent:'node',platform:'Linux',hardwareConcurrency:2},configurable:true});
try {
  const chunks=[];for await(const c of process.stdin)chunks.push(c);
  const {doc,body,run,talents}=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if(body.op==='adminCatalog'){
    globalThis.navigator.language='zh-TW';
    const {readFile}=await import('node:fs/promises');
    const {items,cards}=JSON.parse(await readFile(new URL('../client/assets/manifest.json',import.meta.url),'utf8'));
    body.catalogItems=items;
    body.catalogCards=cards;
  }
  const m=await import('../native-engine.mjs');
  if(talents)m.configureTalents(talents);
  const result=m.nativeTransaction(doc,body,run);
  // On Linux a pipe write is asynchronous; exiting early truncates large saves.
  await new Promise((resolve,reject)=>process.stdout.write(JSON.stringify(result),error=>error?reject(error):resolve()));
  process.exit(0);
}catch(e){
  const fields=['character.inventory','character.job','character.growth','character.specialization','character.talents',
    'character.advancement','character.equipment','character.level'];
  process.stderr.write(fields.includes(e.field)?e.field:['bad','missing','staleTalents','unsupported','loot.monster','loot.drops','loot.card'].includes(e.message)?e.message:'native');
  process.exit(1);
}
