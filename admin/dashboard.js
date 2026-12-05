'use strict';

let stopDashboard = () => {};

function dashboardPage() {
  stopDashboard();
  const panel = document.getElementById('dashboard');
  const put = (id, text) => { panel.querySelector('#d-' + id).textContent = text };
  const fmt = new Intl.NumberFormat('zh-TW', {maximumFractionDigits: 2});
  const count = n => Number.isFinite(n) ? fmt.format(n) : '—';
  const percent = n => !Number.isFinite(n) ? '—' : n > 0 && n < 0.01 ? '<0.01%' : count(n) + '%';
  const bytes = n => {
    if (!Number.isFinite(n)) return '—';
    const unit = n >= 2**30 ? 3 : n >= 2**20 ? 2 : n >= 1024 ? 1 : 0;
    return count(n/1024**unit) + ' ' + ['B','KiB','MiB','GiB'][unit];
  };
  const fraction = (n, total) => Number.isFinite(n) && total > 0 ? percent(100*n/total) : '—';
  const clock = sec => new Date(sec*1000).toLocaleTimeString('zh-TW', {hourCycle:'h23'});
  const duration = sec => (sec>=86400 ? Math.floor(sec/86400)+' 天 ' : '') +
    [Math.floor(sec/3600)%24, Math.floor(sec/60)%60, sec%60].map(n=>String(n).padStart(2,'0')).join(':');
  const metrics = [
    ['cpu','CPU 使用率',percent],
    ['ram','記憶體用量',bytes],
    ['ws','WebSocket 連線',count]
  ];
  panel.innerHTML = `
    <div class="d-controls">
      <span id="d-health" role="status">讀取中</span><span id="d-time"></span>
      <select id="d-window" aria-label="趨勢時間區間"><option value="300">最近 5 分鐘</option><option value="900">最近 15 分鐘</option></select>
      <button id="d-refresh" type="button">立即更新</button>
    </div>
    <div class="d-heading"><h2 id="d-scope">遊戲服務</h2><span id="d-uptime"></span></div>
    <div class="d-metrics">
      ${metrics.map(([id,title])=>`
        <article class="d-box d-chart d-${id}">
          <h3>${title}</h3>
          <strong id="d-${id}">—</strong>
          <p id="d-${id}-hint"></p>
          <div class="d-plot" role="slider" tabindex="0" aria-label="${title}歷史讀數" aria-valuemin="0" aria-valuemax="1" aria-valuenow="0">
            <svg viewBox="0 0 300 80" preserveAspectRatio="none" aria-hidden="true">
              <path class="d-grid" d="M0 5H300 M0 40H300 M0 75H300"/>
              <path class="d-fill"/><path class="d-line"/><path class="d-guide"/><circle r="3"/>
            </svg>
          </div>
          <div class="d-caption"><span>等待取樣</span><b></b></div>
        </article>`).join('')}
    </div>
    <p class="d-help">指向或輕觸曲線可看當時的數值。每 5 秒取樣，保留最近 15 分鐘，服務重啟後重新累計。</p>
    <div class="d-detail">
      <article class="d-box">
        <h2>玩家與連線</h2>
        <div class="d-row"><span>在線帳號 / 註冊帳號</span><b id="d-players">—</b></div>
        <div class="d-row"><span>遊戲端已建立的 TCP 連線</span><b id="d-tcp">—</b></div>
        <h3>WebSocket 分布</h3>
        <dl>${[['lobby','主城'],['party','副本'],['tower','無盡之塔'],['pending','待驗證']].map(([id,label])=>`<div><dt>${label}</dt><dd id="d-${id}">—</dd></div>`).join('')}</dl>
        <p>持有遊戲連線或 90 秒內有活動的帳號只算一次。TCP 包含 WebSocket 與 HTTP，兩者不必相加。</p>
      </article>
      <article class="d-box">
        <h2 id="d-host">系統資源</h2>
        <div class="d-row"><span>CPU 使用率</span><b id="d-sys-cpu">—</b></div>
        <div class="d-row"><span>記憶體使用率</span><b id="d-sys-pct">—</b></div>
        <div class="d-row"><span>使用量 / 系統容量</span><b id="d-sys-ram">—</b></div>
        <p id="d-note"></p>
      </article>
    </div>`;
  let timer, controller, snapshot;
  const button = panel.querySelector('#d-refresh');
  const range = panel.querySelector('#d-window');
  const health = panel.querySelector('#d-health');
  const charts = metrics.map(([id,,format], index) => {
    const box = panel.querySelector('.d-'+id);
    const plot = box.querySelector('.d-plot');
    const path = (name, d) => plot.querySelector('.d-'+name).setAttribute('d',d);
    const dot = plot.querySelector('circle');
    const label = box.querySelector('.d-caption span');
    const reading = box.querySelector('.d-caption b');
    let points = [], selected, peak;
    const present = () => {
      const i = selected == null ? points.length-1 : points.findIndex(p=>p.t===selected);
      const p = points[i];
      const inspect = p && selected != null;
      if (p) {
        dot.setAttribute('cx',p.x);
        dot.setAttribute('cy',p.y);
        plot.setAttribute('aria-valuetext',clock(p.t)+' '+format(p.n));
      } else plot.setAttribute('aria-valuetext','等待取樣');
      plot.setAttribute('aria-valuenow',Math.max(0,i));
      dot.setAttribute('visibility',p?'visible':'hidden');
      path('guide',inspect?'M'+p.x+' 0V80':'');
      label.textContent = !p ? '等待取樣' : inspect ? clock(p.t) : '區間峰值';
      reading.textContent = p ? format(inspect?p.n:peak) : '';
    };
    plot.onpointerdown = plot.onpointermove = e => {
      if (!points.length) return;
      const rect = plot.getBoundingClientRect(), x = 300*(e.clientX-rect.left)/rect.width;
      selected = points.reduce((a,b)=>Math.abs(a.x-x)<Math.abs(b.x-x)?a:b).t;
      present();
    };
    const reset = () => { selected = null; present() };
    plot.onpointerleave = e => { if (e.pointerType==='mouse') reset() };
    plot.onblur = reset;
    plot.onkeydown = e => {
      const last = points.length-1;
      if (last<0) return;
      const i = selected==null ? last : points.findIndex(p=>p.t===selected);
      const j = {Home:0,End:last,ArrowLeft:i-1,ArrowDown:i-1,ArrowRight:i+1,ArrowUp:i+1}[e.key];
      if (j==null) return;
      e.preventDefault();
      selected = points[Math.min(last, Math.max(0,j))].t;
      present();
    };
    return (rows, start, end) => {
      points = rows.filter(r=>Number.isFinite(r[index+1])).map(r=>({t:r[0],n:r[index+1]}));
      peak = Math.max(0,...points.map(p=>p.n));
      const segments = [];
      points.forEach((p,i)=>{
        p.x = 4 + 292*(p.t-start)/(end-start);
        p.y = 75 - 70*p.n / Math.max(peak, index===0?0.1:1);
        if (!i || p.t-points[i-1].t>snapshot.interval*1.5) segments.push([]);
        segments[segments.length-1].push(p);
      });
      let line='', area='';
      for(const segment of segments){
        const curve = 'M'+segment.map(p=>p.x+' '+p.y).join('L');
        line += curve+(segment.length===1?'h0':'');
        area += curve+'V75H'+segment[0].x+'Z';
      }
      path('line',line); path('fill',area);
      if (!points.some(p=>p.t===selected)) selected=null;
      plot.setAttribute('aria-valuemax',Math.max(1,points.length-1));
      present();
    };
  });
  const draw = () => {
    if (!snapshot) return;
    const end = snapshot.at, start = end-Number(range.value);
    const rows = snapshot.history.filter(row=>row[0]>=start);
    charts.forEach(update=>update(rows,start,end));
  };
  range.onchange = draw;
  function show(data) {
    snapshot = data;
    const r = data.resources, s = data.sockets;
    put('time','更新於 '+clock(data.at));
    put('scope',r.container?'遊戲容器':'遊戲程序');
    put('uptime','運行時間 '+duration(data.uptime));
    put('cpu',percent(r.cpu));
    put('cpu-hint','以可用的 '+count(r.cores)+' 個核心為 100%');
    put('ram',bytes(r.memory));
    put('ram-hint',fraction(r.memory,r.capacity)+' · '+(r.limited?'容器上限 ':'系統容量 ')+bytes(r.capacity));
    put('ws',count(Object.values(s).reduce((a,b)=>a+b,0)));
    put('ws-hint','同一帳號可有多條連線');
    put('players', count(data.online)+' / '+count(data.registered));
    put('tcp', count(data.tcp));
    for (const key of ['lobby','party','tower','pending']) put(key,count(s[key]));
    put('host',r.container?'Docker 所在系統':'伺服器系統');
    put('sys-cpu', percent(r.hostCpu));
    put('sys-pct', fraction(r.hostMemory,r.hostCapacity));
    put('sys-ram',bytes(r.hostMemory)+' / '+bytes(r.hostCapacity));
    put('note',r.container ? '系統用量包含其他服務。Windows 上的 Docker Desktop 顯示 Linux 虛擬機用量。遊戲容器用量已扣除閒置檔案快取，不含獨立的資料庫容器。' : '系統用量包含其他服務。遊戲程序記憶體顯示常駐用量。');
    draw();
    const stale = data.at-r.sampled > 15;
    const missing = [r.memory,r.capacity,r.hostMemory,r.hostCapacity,data.tcp].some(v=>v==null);
    const noCpu = r.cpu==null || r.hostCpu==null;
    health.classList.toggle('warn',stale||missing||(noCpu && data.uptime>15));
    health.textContent = stale ? '資源取樣停在 '+clock(r.sampled) : missing || noCpu && data.uptime>15 ? '部分數值無法取得（—）' : noCpu ? 'CPU 取樣中' : '監測中';
  }
  async function refresh() {
    clearTimeout(timer);
    if (controller || document.hidden) return;
    const request = controller = new AbortController();
    const timeout = setTimeout(()=>request.abort(),12000);
    button.disabled = true;
    try {
      const data = await api('dashboard',undefined,request.signal);
      if(controller===request) show(data);
    } catch {
      if(controller===request) {
        health.classList.add('warn');
        health.textContent = '更新失敗，5 秒後重試';
      }
    } finally {
      clearTimeout(timeout);
      if(controller===request) {
        controller=null;
        button.disabled=false;
        timer=setTimeout(refresh,5000);
      }
    }
  }
  function pause(){
    clearTimeout(timer);
    controller?.abort();
    controller=null;
  }
  const visibility = () => document.hidden ? pause() : refresh();
  document.addEventListener('visibilitychange',visibility);
  window.addEventListener('pagehide',pause);
  window.addEventListener('pageshow',visibility);
  button.onclick=refresh;
  stopDashboard=()=>{
    pause();
    document.removeEventListener('visibilitychange',visibility);
    window.removeEventListener('pagehide',pause);
    window.removeEventListener('pageshow',visibility);
    panel.replaceChildren();
    stopDashboard=()=>{};
  };
  refresh();
}
