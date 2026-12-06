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
    if (isAuthenticated()) {
      unlockAndStart();
      return;
    }

    var form = document.getElementById('login-gate-form');
    var input = document.getElementById('login-gate-password');
    var errorEl = document.getElementById('login-gate-error');

    if (!form || !input || !errorEl) return;

    input.focus();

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

      errorEl.textContent = 'Incorrect password. Please try again.';
      input.value = '';
      input.focus();
    });
  }

  // If already authenticated in this session, remove the lock class before first paint.
  if (isAuthenticated()) {
    document.documentElement.classList.remove('login-gate-locked');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initGate, { once: true });
  } else {
    initGate();
  }
})();
