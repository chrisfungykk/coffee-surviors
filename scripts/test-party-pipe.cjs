const net=require('net'),http=require('http'),fs=require('fs'),path=require('path'),{ws:WS}=require(path.join(path.dirname(require.resolve('playwright-core/package.json')),'lib/utilsBundle.js'));
const socketPath='\\\\.\\pipe\\coffee-qa-'+require('crypto').randomBytes(12).toString('hex');
const child=require('child_process').spawn(process.env.QAPY||'python',['-u','scripts/test-party-pipe.py',socketPath],{stdio:['pipe','pipe','inherit']});
const ready=new Promise((ok,fail)=>{
 child.on('exit',code=>fail(Error('server exit '+code)));
 require('readline').createInterface({input:child.stdout}).on('line',line=>{console.log(line);if(line==='ready')ok()});
});
async function request(method,url,body=null,headers={}){
 await ready;
 return new Promise((ok,fail)=>{
   const req=http.request({method,socketPath,path:url,headers:{Host:'localhost',...headers}},res=>{
     let body='';res.setEncoding('utf8');res.on('data',s=>body+=s);
     res.on('end',()=>{if(res.statusCode>=400)console.log(method,url,res.statusCode,body.slice(0,220));ok({status:res.statusCode,body,contentType:'application/json'})})
   });
   req.on('error',fail);req.end(body);
 });
}
const traffic={};
async function route(p,fixture){
 await p.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.hostname!=='localhost')return route.abort();
   if(url.pathname.startsWith('/api/'))return route.fulfill(await request(req.method(),url.pathname+url.search,req.postData(),{'x-session':req.headers()['x-session']??''}));
   const file=path.resolve('client',decodeURIComponent(url.pathname.slice(1))||'index.html');
   if(!file.startsWith(path.resolve('client')+path.sep)||!fs.existsSync(file))return route.fulfill({status:404});
   if(file.endsWith('main-B5fPZH1M.js'))return route.fulfill({contentType:'text/javascript',body:fs.readFileSync(file,'utf8')+'\n'+fixture});
   return route.fulfill({path:file});
 });
 await p.routeWebSocket('**/*',front=>{
   const url=new URL(front.url());
   const back=new WS('ws://localhost'+url.pathname+url.search,{createConnection:()=>net.createConnection(socketPath)});
   const queue=[];p.once("close",()=>back.terminate());
   front.onMessage(raw=>{if(back.readyState===0)queue.push(raw);else if(back.readyState===1)back.send(raw)});
   back.on('open',()=>{for(const m of queue)back.send(m)});
   back.on('message',m=>{const t=JSON.parse(m).t;traffic[t]=(traffic[t]||0)+1;front.send(m.toString())});
   back.on('close',()=>front.close());back.on('error',e=>console.log('socket',e.message));
   front.onClose(()=>back.close());
 });
}
module.exports={request,route,ready,child,traffic};
if(require.main===module)request('GET','/api/environment').then(r=>console.log('connected',r.status)).finally(()=>child.stdin.end());
