'use strict';

let shareTimer;

async function sharePage() {
  const labels = {
    off: ['未開啟', '按「開啟連線」產生臨時 HTTPS 網址。'],
    starting: ['建立中', '正在向 Cloudflare 申請網址…'],
    checking: ['驗證中', '正在測試外網遊戲服務及多人連線，最多需要 90 秒。'],
    active: ['已開啟', '遊戲與多人連線已通過檢查。點選網址可開啟遊戲。'],
    reconnecting: ['重新連線中', '外網檢查未通過。系統會重試，你也可以隨時關閉連線。'],
    stopping: ['關閉中', '正在中斷外網連線…'],
    failed: ['開啟失敗', ''],
    unknown: ['狀態不明', '暫時無法讀取狀態，正在重試。']
  };
  function display({state, message, url}) {
    const active = state === 'active';
    const canStart = state === 'off' || state === 'failed';
    const [label, detail] = labels[state];
    const badge = $('share-state');
    if (badge.dataset.state !== state) {
      badge.dataset.state = state;
      badge.textContent = label;
    }
    if ($('share-detail').textContent !== (message || detail)) $('share-detail').textContent = message || detail;
    $('share-ready').hidden = $('share-copy').hidden = !active;
    $('share-send').hidden = !active || !navigator.share;
    $('share-start').hidden = !canStart;
    $('share-start').disabled = !canStart;
    $('share-stop').hidden = canStart;
    $('share-stop').disabled = state === 'stopping';
    const link = $('share-url');
    if (active) {
      if (link.textContent !== url) link.textContent = url;
      link.href = url;
    } else {
      link.textContent = '';
      link.removeAttribute('href');
    }
  }
  // A status poll already in flight must not undo a newer button click.
  let sequence = 0;
  async function refresh(action) {
    const serial = ++sequence;
    clearTimeout(shareTimer);
    if (activePage !== 'share') return;
    if (action) {
      status('');
      $('share-start').disabled = $('share-stop').disabled = true;
      if (action === 'stop') display({state: 'stopping'});
    }
    let data;
    try {
      data = await api('share', action ? {action} : undefined);
    } catch (e) {
      data = {state: 'unknown', message: e.message};
    }
    if (serial !== sequence || activePage !== 'share') return;
    display(data);
    shareTimer = setTimeout(refresh, ['starting','checking','stopping'].includes(data.state) ? 1000 : 5000);
  }
  $('share-start').onclick = () => refresh('start');
  $('share-stop').onclick = () => refresh('stop');
  $('share-copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText($('share-url').textContent);
      status('已複製遊戲網址。');
    } catch {
      const selection = window.getSelection();
      selection.selectAllChildren($('share-url'));
      if (document.execCommand('copy')) status('已複製遊戲網址。');
      else status('瀏覽器無法複製網址，請允許剪貼簿存取後重試。', true);
    }
  };
  $('share-send').onclick = async () => {
    try { await navigator.share({title: 'Coffee 2.0', url: $('share-url').textContent}); }
    catch (e) { if (e.name !== 'AbortError') status('無法分享，請使用「複製網址」。', true); }
  };
  await refresh();
}
