(async()=>{
  const source=new URL("__COFFEE_SOURCE_URL__");
  if(location.origin!==source.origin){alert('請在你指定的來源遊戲分頁執行此書籤。');return}
  if(window.__coffeeExporting)return;
  window.__coffeeExporting=true;
  try{
    const session=JSON.parse(localStorage.getItem('ro-survivors-session')||'null');
    if(!session||session.guest||typeof session.token!=='string')throw Error('請先在來源遊戲登入自己的帳號，再執行匯出。');
    const response=await fetch(new URL('api/save',source).href,{mode:'same-origin',redirect:'error',headers:{'x-session':session.token},cache:'no-store'});
    if(!response.ok)throw Error(response.status===401?'登入已失效，請重新登入來源遊戲。':`來源遊戲拒絕讀取存檔（${response.status}）。請確認來源遊戲仍可遊玩；此次沒有產生存檔。`);
    const data=await response.json();
    if(!data.doc||typeof data.doc['characters.v1']!=='string'||typeof data.doc['account.v1']!=='string')throw Error('來源遊戲回覆未包含完整角色資料，未產生存檔。');
    const chars=JSON.parse(data.doc['characters.v1']);if(!Array.isArray(chars))throw Error('角色格式異常。');
    const bytes=new TextEncoder().encode(JSON.stringify(data.doc));
    const hash=crypto.subtle?[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join(''):sha256(bytes);
    const version=(document.body.innerText.match(/[a-f0-9]{9}(?![a-f0-9])/i)||[])[0]||'unknown';
    const archive={format:'coffee-ro-save',version:1,name:data.name||session.name||'',exportedAt:new Date().toISOString(),source:{origin:location.origin,build:version},sha256:hash,doc:data.doc};
    const blob=new Blob([JSON.stringify(archive,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');
    link.href=url;link.download='coffee-ro-'+String(archive.name).replace(/[^\w-]/g,'_')+'-'+new Date().toISOString().slice(0,10)+'.json';
    document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
    alert(`已送出 ${chars.length} 隻角色的存檔下載。\n請確認瀏覽器下載完成，再回本機「角色搬家工具」選檔匯入。\n檔案不含登入密碼與登入憑證。`);
  }catch(error){alert('匯出失敗：'+(error instanceof Error?error.message:'無法取得存檔，請重試。'));}
  finally{window.__coffeeExporting=false;}
  // HTTP LAN game pages lack SubtleCrypto. Keep the v1 archive checksum
  // identical there without loading code or sending the save to another site.
  function sha256(bytes){
    const k=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
    const state=new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
    const padded=new Uint8Array(Math.ceil((bytes.length+9)/64)*64),data=new DataView(padded.buffer);
    padded.set(bytes);padded[bytes.length]=128;
    data.setUint32(padded.length-8,Math.floor(bytes.length/0x20000000));
    data.setUint32(padded.length-4,bytes.length*8);
    const rotate=(x,n)=>(x>>>n)|(x<<(32-n)),w=new Uint32Array(64);
    for(let at=0;at<padded.length;at+=64){
      for(let i=0;i<16;i++)w[i]=data.getUint32(at+4*i);
      for(let i=16;i<64;i++){
        const x=w[i-15],y=w[i-2];
        w[i]=w[i-16]+(rotate(x,7)^rotate(x,18)^(x>>>3))+w[i-7]+(rotate(y,17)^rotate(y,19)^(y>>>10));
      }
      let [a,b,c,d,e,f,g,h]=state;
      for(let i=0;i<64;i++){
        const t=h+(rotate(e,6)^rotate(e,11)^rotate(e,25))+((e&f)^(~e&g))+k[i]+w[i];
        const u=(rotate(a,2)^rotate(a,13)^rotate(a,22))+((a&b)^(a&c)^(b&c));
        h=g;g=f;f=e;e=(d+t)>>>0;d=c;c=b;b=a;a=(t+u)>>>0;
      }
      [a,b,c,d,e,f,g,h].forEach((v,i)=>{state[i]+=v});
    }
    return Array.from(state,x=>x.toString(16).padStart(8,'0')).join('');
  }
})();
