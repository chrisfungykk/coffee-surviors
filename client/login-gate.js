(function () {
  'use strict';

  var STORAGE_KEY = 'ro_survivors_login_gate';
  var EXPECTED_PASSWORD = '1234';
  var GAME_ENTRY = './build/main-B5fPZH1M.js';
  var MODULE_PRELOADS = [
    './build/soul_linker-JI7_ZzFw.js',
    './build/CanvasPool-bLqDWbUq.js',
    './build/TextStyle-CK9MK7vO.js',
    './build/getPo2TextureFromSource-BiHw05bk.js'
  ];

  var gameLoaded = false;

  // Width alone excludes landscape phones and lets narrow desktop windows in.
  // iPadOS can present a Macintosh user agent even in standalone mode.
  const mobile = navigator.userAgentData?.mobile === true ||
    /Android|iPhone|iPad|iPod|Windows Phone/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  async function showPhoneLink() {
    const gate = document.getElementById('login-gate');
    const title = document.querySelector('#login-gate-title span');
    const body = document.createElement('div');
    body.className = 'login-gate-body phone-link';
    const hint = document.createElement('p');
    hint.className = 'login-gate-desc';
    body.appendChild(hint);
    document.getElementById('login-gate-form').replaceWith(body);
    gate.removeAttribute('aria-modal');
    gate.setAttribute('role', 'main');
    let english = false;
    try {
      english = JSON.parse(localStorage.getItem('ro-survivors:settings'))?.lang === 'en';
    } catch (_) { /* Use Traditional Chinese when storage is unavailable. */ }
    gate.lang = english ? 'en' : 'zh-TW';
    title.textContent = english ? 'myRagnarok · Mobile only' : 'myRagnarok · 手機版';
    if (/^(?:localhost|.*\.localhost|127\..*|0\.0\.0\.0|\[::1?\])$/i.test(location.hostname)) {
      hint.textContent = english
        ? 'Open the game on your phone using a server address it can reach. This address only works on this computer.'
        : '請用手機開啟可連線的遊戲網址。這個網址只能在這台電腦上使用。';
      return;
    }
    // Deliberately drop the path, query, fragment and user info. The phone
    // authenticates separately. URL and QR generation never leave this page.
    const address = location.origin + '/';
    const url = document.createElement('bdi');
    url.textContent = address;
    body.appendChild(url);
    hint.textContent = english ? 'Open this address on your phone.' : '請用手機開啟以下網址。';
    try {
      const { qrcode } = await import('./vendor/qrcode-2.0.4.mjs');
      const code = qrcode(0, 'M');
      code.addData(address);
      code.make();
      const image = new Image();
      image.alt = english ? 'Scan to open myRagnarok' : '掃描以開啟 myRagnarok';
      image.src = code.createDataURL(6, 24);
      await image.decode();
      body.insertBefore(image, url);
      hint.textContent = english ? 'Scan with your phone to play.' : '用手機相機掃描，進入遊戲。';
    } catch (_) { /* The address remains usable if the QR module fails. */ }
  }

  function isAuthenticated() {
    try {
      return window.sessionStorage.getItem(STORAGE_KEY) === '1';
    } catch (_) {
      return false;
    }
  }

  function persistAuthenticated() {
    try {
      window.sessionStorage.setItem(STORAGE_KEY, '1');
    } catch (_) {
      // Ignore storage errors in restricted environments.
    }
  }

  function loadGame() {
    if (gameLoaded) return;
    gameLoaded = true;

    for (var i = 0; i < MODULE_PRELOADS.length; i++) {
      var link = document.createElement('link');
      link.rel = 'modulepreload';
      link.crossOrigin = 'anonymous';
      link.href = MODULE_PRELOADS[i];
      document.head.appendChild(link);
    }

    var script = document.createElement('script');
    script.type = 'module';
    script.crossOrigin = 'anonymous';
    script.src = GAME_ENTRY;
    document.head.appendChild(script);
  }

  function unlockAndStart() {
    document.documentElement.classList.remove('login-gate-locked');
    var gate = document.getElementById('login-gate');
    if (gate && gate.parentNode) {
      gate.parentNode.removeChild(gate);
    }
    loadGame();
  }

  function initGate() {
    if (!mobile) {
      showPhoneLink();
      return;
    }
    document.getElementById('login-gate').lang = 'zh-TW';
    if (isAuthenticated()) {
      unlockAndStart();
      return;
    }

    var form = document.getElementById('login-gate-form');
    var input = document.getElementById('login-gate-password');
    var errorEl = document.getElementById('login-gate-error');

    if (!form || !input || !errorEl) return;

    input.addEventListener('input', function () {
      if (errorEl.textContent) {
        errorEl.textContent = '';
      }
    });

    form.addEventListener('submit', function (event) {
      event.preventDefault();

      if (input.value === EXPECTED_PASSWORD) {
        errorEl.textContent = '';
        persistAuthenticated();
        unlockAndStart();
        return;
      }

      errorEl.textContent = '通行碼錯誤，請再試一次。';
      input.value = '';
      input.focus();
    });
  }

  // If already authenticated in this session, remove the lock class before first paint.
  if (!mobile) {
    document.documentElement.classList.add('mobile-required');
  } else if (isAuthenticated()) {
    document.documentElement.classList.remove('login-gate-locked');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initGate, { once: true });
  } else {
    initGate();
  }
})();
