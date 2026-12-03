// The server publishes revisioned settings. Keep a single fetch in flight.
var coffeeRules, coffeeStage, coffeeFlight;
function coffeeRefresh(){
  if(!coffeeFlight)coffeeFlight=fetch(new URL('api/environment',document.baseURI),{cache:'no-store',signal:AbortSignal.timeout(5000)})
    .then(async response=>{
      if(!response.ok)throw Error('environment');
      const {settings}=await response.json();
      coffeeRules=settings;
      const banner=document.getElementById('coffee-bulletin');
      if(banner){
        banner.hidden=!settings.marquee;
        if(banner.firstElementChild.textContent!==settings.marquee)banner.firstElementChild.textContent=settings.marquee;
      }
    }).finally(()=>{coffeeFlight=null});
  return coffeeFlight;
}
function coffeeLimit(stage){
  return stage==='endless'?null:coffeeRules?.stages?.[stage]??coffeeRules?.difficulty;
}
function coffeeAxis(axis,solo){
  const limit=coffeeLimit(coffeeStage);
  if(limit==null)return solo?axis.soloMax:axis.max;
  if(limit<=2)return axis.min+(axis.max-axis.min)*(limit-1);
  return axis.max+(axis.soloMax-axis.max)*(limit-2)/(MN-2);
}
function coffeeSelectStage(stage){coffeeStage=stage}
function coffeeFixedDifficulty(value){
  const result={...An,bank:value.bank===1?1:0};
  if(value.pick!==undefined)result.pick=value.pick;
  if(coffeeLimit(coffeeStage)!=null)for(const axis of Fi)result[axis.key]=value[axis.key];
  return result;
}
if(typeof document!=='undefined'&&document.querySelector('meta[name="local-build"]')){
  const pulse=()=>{
    void coffeeRefresh().catch(()=>{});
    if(se&&!Mt())void et('POST','presence',{}).catch(()=>{});
  };
  window.setTimeout(pulse,0);
  window.setInterval(pulse,20000);
  window.addEventListener('online',pulse);
}
