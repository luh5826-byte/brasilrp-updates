(() => {
  'use strict';

  const API_BASE = 'https://brasilrp-server.onrender.com';
  const STORAGE_USER_UID = 'brasilrp_user_uid';
  const STORAGE_DEVICE_ID = 'brasilrp_device_id';
  const STORAGE_NAME_KEY = 'brasilrp_mp_name';
  const STORAGE_ALIVE_KEY = 'brasilrp_session_alive_v1';

  function hashToBrpCode(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    let out = '';
    let n = h >>> 0;
    for (let i = 0; i < 6; i++) {
      out += alphabet[n % alphabet.length];
      n = Math.floor(n / alphabet.length) ^ ((h >>> (i * 4)) & 0xff);
    }
    return 'BRP-' + out;
  }

  function getDeviceId() {
    // 1. Se o APK tiver ID nativo permanente (ANDROID_ID), usa sempre ele (nao muda nem reinstalando)
    try {
      if (window.BrasilNative && typeof window.BrasilNative.getPermanentId === 'function') {
        const natId = String(window.BrasilNative.getPermanentId() || '').trim();
        if (natId.startsWith('BRP-')) {
          try {
            localStorage.setItem(STORAGE_USER_UID, natId);
            localStorage.setItem(STORAGE_DEVICE_ID, natId);
          } catch (_) {}
          return natId;
        }
      }
    } catch (_) {}

    // 2. ID proprio persistente salvo no aparelho
    let uid = '';
    try { uid = localStorage.getItem(STORAGE_USER_UID) || ''; } catch (_) {}
    if (uid && uid.startsWith('BRP-')) return uid;

    // 3. Migra ID antigo de forma deterministica ou gera um novo BRP-XXXXXX fixo
    let legacy = '';
    try { legacy = localStorage.getItem(STORAGE_DEVICE_ID) || ''; } catch (_) {}
    if (legacy && legacy.startsWith('BRP-')) {
      uid = legacy;
    } else if (legacy) {
      uid = hashToBrpCode(legacy);
    } else {
      const seed = [
        navigator.userAgent || '',
        screen.width + 'x' + screen.height,
        navigator.hardwareConcurrency || '',
        Date.now(),
        Math.random()
      ].join('|');
      uid = hashToBrpCode(seed);
    }
    try {
      localStorage.setItem(STORAGE_USER_UID, uid);
      localStorage.setItem(STORAGE_DEVICE_ID, uid);
    } catch (_) {}
    return uid;
  }

  function getWebGLGpu() {
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl') || c.getContext('experimental-webgl');
      if (!gl) return 'WebGL indisponível';
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        const renderer = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL);
        if (renderer) return String(renderer).slice(0, 80);
      }
      return String(gl.getParameter(gl.RENDERER) || 'WebGL').slice(0, 80);
    } catch (_) {
      return '-';
    }
  }

  function getAppVersion() {
    try {
      if (window.BrasilNative && typeof window.BrasilNative.getAppVersion === 'function') {
        return String(window.BrasilNative.getAppVersion() || '1.0.42');
      }
    } catch (_) {}
    return (window.BrasilRPVersion && window.BrasilRPVersion.versionName) || '1.0.42';
  }

  function getNativeDetails() {
    try {
      if (window.BrasilNative && typeof window.BrasilNative.getDeviceDetails === 'function') {
        const raw = window.BrasilNative.getDeviceDetails();
        if (raw) return JSON.parse(raw);
      }
    } catch (_) {}
    return null;
  }

  function getDeviceLabel(nativeInfo) {
    if (nativeInfo && (nativeInfo.brand || nativeInfo.model)) {
      const b = String(nativeInfo.brand || '').trim();
      const m = String(nativeInfo.model || '').trim();
      if (b && m && !m.toLowerCase().startsWith(b.toLowerCase())) return `${b} ${m}`.slice(0, 48);
      return (m || b).slice(0, 48);
    }
    const ua = navigator.userAgent || '';
    const m = ua.match(/Android\s+[^;)]+;\s*([^)]+)\)/i);
    if (m && m[1]) {
      const cleaned = m[1].replace(/\s*Build\/.*/i, '').trim();
      if (cleaned && cleaned !== 'K') return cleaned.slice(0, 44);
    }
    if (/Android/i.test(ua)) return 'Android (modelo oculto pelo WebView)';
    return navigator.platform || 'Web';
  }

  function getOsLabel(nativeInfo) {
    if (nativeInfo && nativeInfo.os) return String(nativeInfo.os).slice(0, 24);
    const ua = navigator.userAgent || '';
    const m = ua.match(/Android\s+([0-9.]+)/i);
    if (m) return 'Android ' + m[1];
    return /Android/i.test(ua) ? 'Android' : (navigator.platform || 'Web');
  }

  function getNetworkInfo(nativeInfo) {
    if (nativeInfo && nativeInfo.network && nativeInfo.network !== '-') {
      return String(nativeInfo.network).slice(0, 24);
    }
    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (!conn) return 'Desconhecida';
    const rawType = String(conn.type || '').toLowerCase();
    const eff = conn.effectiveType ? String(conn.effectiveType).toUpperCase() : '';
    if (rawType === 'wifi') return eff ? `Wi-Fi (${eff})` : 'Wi-Fi';
    if (rawType === 'cellular') return eff ? `Dados Móveis (${eff})` : 'Dados Móveis';
    if (rawType === 'ethernet') return 'Ethernet';
    if (rawType === 'none') return 'Sem Rede';
    if (eff) return `Rede ${eff}${conn.downlink ? ' ' + conn.downlink + 'Mbps' : ''}`;
    return 'Online';
  }

  function collectDeviceSpecs() {
    const nat = getNativeDetails();
    const dpr = Math.round((window.devicePixelRatio || 1) * 100) / 100;
    return {
      deviceId: getDeviceId(),
      playerName: (localStorage.getItem(STORAGE_NAME_KEY) || 'Jogador').slice(0, 20),
      appVersion: getAppVersion(),
      device: getDeviceLabel(nat),
      os: getOsLabel(nat),
      gpu: getWebGLGpu(),
      ramGb: (nat && nat.ramGb) ? nat.ramGb : (navigator.deviceMemory ? `${navigator.deviceMemory} GB` : '-'),
      cpuCores: navigator.hardwareConcurrency || null,
      screen: `${screen.width}x${screen.height} (${dpr}x)`,
      network: getNetworkInfo(nat),
      userAgent: (navigator.userAgent || '').slice(0, 220)
    };
  }

  const specs = collectDeviceSpecs();
  window.BrasilDeviceInfo = specs;

  // Sincroniza/recupera ID permanente no servidor (sobrevive mesmo se limpar localStorage)
  (async function syncServerIdentity() {
    try {
      let hasSaved = false;
      try {
        const cur = localStorage.getItem(STORAGE_USER_UID) || '';
        hasSaved = /^BRP-[A-Z0-9]{6}$/.test(cur);
      } catch (_) {}
      const res = await fetch(API_BASE + '/api/device/identify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentId: hasSaved ? specs.deviceId : '',
          gpu: specs.gpu,
          screen: specs.screen,
          cpuCores: specs.cpuCores,
          ramGb: specs.ramGb
        })
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.userId && data.userId !== specs.deviceId) {
        specs.deviceId = data.userId;
        try {
          localStorage.setItem(STORAGE_USER_UID, data.userId);
          localStorage.setItem(STORAGE_DEVICE_ID, data.userId);
        } catch (_) {}
        if (window.BrasilMP && typeof window.BrasilMP.setDeviceId === 'function') {
          window.BrasilMP.setDeviceId(data.userId);
        }
        sendDeviceSpecs('device_info');
      }
    } catch (_) {}
  })();

  function getJsHeapMb() {
    try {
      if (performance && performance.memory && performance.memory.usedJSHeapSize) {
        return Math.round(performance.memory.usedJSHeapSize / 1048576);
      }
    } catch (_) {}
    return null;
  }

  // Tenta extrair modelo e versao reais do Android via Client Hints (quando UA vem mascarado como "K")
  try {
    if (navigator.userAgentData && typeof navigator.userAgentData.getHighEntropyValues === 'function') {
      navigator.userAgentData.getHighEntropyValues(['model', 'platformVersion']).then((ua) => {
        let changed = false;
        if (ua && ua.model && (!specs.device || specs.device.includes('oculto') || specs.device === 'Android Device')) {
          specs.device = String(ua.model).trim().slice(0, 48);
          changed = true;
        }
        if (ua && ua.platformVersion) {
          const major = String(ua.platformVersion).split('.')[0];
          if (major && Number(major) > 0) {
            specs.os = 'Android ' + major;
            changed = true;
          }
        }
        if (changed) {
          sendDeviceSpecs('device_info');
          if (window.BrasilMP && typeof window.BrasilMP.sendDeviceInfo === 'function') {
            window.BrasilMP.sendDeviceInfo(specs);
          }
        }
      }).catch(() => {});
    }
  } catch (_) {}

  let reportsSentThisSession = 0;
  const lastSentByKind = {};

  function getGameContext() {
    const bridge = window.BrasilRPBridge;
    const lobby = document.getElementById('lobby3d');
    const splash = document.getElementById('splash');
    let stage = 'jogando';
    if (splash && !splash.classList.contains('hidden')) stage = 'carregando_splash';
    else if (lobby && !lobby.classList.contains('hidden')) stage = 'lobby_3d';

    const fpsEl = document.getElementById('fpsText');
    const fpsText = fpsEl ? fpsEl.textContent.trim() : '';
    const p = bridge && bridge.player ? bridge.player : null;
    return {
      stage,
      fpsText,
      jsHeapMb: getJsHeapMb(),
      inCar: !!(p && p.inCar),
      carType: p && p.inCar ? (p.inCar.templateKey || p.inCar.type || '') : '',
      x: p ? Math.round((p.inCar ? p.inCar.pos.x : p.pos.x) * 10) / 10 : null,
      z: p ? Math.round((p.inCar ? p.inCar.pos.z : p.pos.z) * 10) / 10 : null,
      uptimeSec: Math.round(performance.now() / 1000)
    };
  }

  function buildCauseReason(kind, detail, ctx) {
    const memStr = ctx.jsHeapMb != null ? `${ctx.jsHeapMb} MB RAM JS` : 'RAM JS n/d';
    const baseState = `Etapa: ${ctx.stage} | ${ctx.fpsText || 'FPS n/d'} | ${memStr}` + (ctx.inCar ? ` | Dirigindo (${ctx.carType || 'carro'})` : '');
    if (kind === 'freeze') {
      const hints = [];
      if (ctx.stage === 'carregando_splash') hints.push('gargalo durante carregamento de modelos/texturas 3D');
      if (ctx.jsHeapMb != null && ctx.jsHeapMb > 380) hints.push('pressão alta de memória JS / Garbage Collector');
      if (ctx.inCar) hints.push('streaming de chunks em movimento');
      if (!hints.length) hints.push('sobrecarga de CPU/GPU ou bloqueio na thread principal');
      return `${detail}. Provável causa: ${hints.join('; ')}. (${baseState})`;
    }
    if (kind === 'webgl_lost') {
      return `Contexto WebGL perdido pela GPU (${specs.gpu}). Causa provável: falta de VRAM ou reinício do driver gráfico. (${baseState})`;
    }
    if (kind === 'previous_crash') {
      return `O jogo fechou abruptamente na sessão anterior sem encerramento limpo (possível OOM kill do Android ou crash nativo do WebView). Último estado: ${detail}`;
    }
    return `${detail} (${baseState})`;
  }

  function sendCrashReport(kind, cause, detail, stack = '', customCtx = null) {
    if (reportsSentThisSession >= 5) return;
    const now = Date.now();
    if (lastSentByKind[kind] && (now - lastSentByKind[kind]) < 30000) return;
    lastSentByKind[kind] = now;
    reportsSentThisSession += 1;

    const ctx = customCtx || getGameContext();
    const payload = Object.assign({}, specs, {
      playerName: (localStorage.getItem(STORAGE_NAME_KEY) || specs.playerName || 'Jogador').slice(0, 20),
      appVersion: getAppVersion(),
      cause: String(cause).slice(0, 140),
      reason: buildCauseReason(kind, detail, ctx).slice(0, 500),
      stack: String(stack || '').slice(0, 1500),
      context: ctx
    });

    try {
      const body = JSON.stringify(payload);
      if (navigator.sendBeacon) {
        const ok = navigator.sendBeacon(API_BASE + '/api/crash-report', new Blob([body], { type: 'application/json' }));
        if (ok) return;
      }
      fetch(API_BASE + '/api/crash-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: true
      }).catch(() => {});
    } catch (_) {}
  }

  // 1. Verifica se a sessao anterior travou / fechou por OOM sem sair normalmente
  try {
    const prevRaw = localStorage.getItem(STORAGE_ALIVE_KEY);
    if (prevRaw) {
      const prev = JSON.parse(prevRaw);
      if (prev && prev.cleanExit === false && prev.ts && (Date.now() - prev.ts) < 86400000) {
        const lastInfo = `Etapa: ${prev.stage || '?'} | ${prev.fpsText || 'FPS ?'} | ${prev.jsHeapMb != null ? prev.jsHeapMb + ' MB RAM JS' : 'RAM n/d'} | Tempo ativo: ${prev.uptimeSec || 0}s`;
        sendCrashReport(
          'previous_crash',
          'Fechamento inesperado / Crash na sessão anterior',
          lastInfo,
          '',
          prev
        );
      }
    }
  } catch (_) {}

  // Marca sessao atual como ativa
  function saveAliveState(cleanExit) {
    try {
      const ctx = getGameContext();
      localStorage.setItem(STORAGE_ALIVE_KEY, JSON.stringify({
        ts: Date.now(),
        cleanExit: !!cleanExit,
        stage: ctx.stage,
        fpsText: ctx.fpsText,
        jsHeapMb: ctx.jsHeapMb,
        inCar: ctx.inCar,
        carType: ctx.carType,
        uptimeSec: ctx.uptimeSec
      }));
    } catch (_) {}
  }
  saveAliveState(false);
  setInterval(() => {
    if (!document.hidden) saveAliveState(false);
  }, 3000);

  function notifyLifecycle(evName, beaconOnly) {
    try {
      const nat = getNativeDetails();
      specs.network = getNetworkInfo(nat);
      specs.playerName = (localStorage.getItem(STORAGE_NAME_KEY) || specs.playerName || 'Jogador').slice(0, 20);
      const body = JSON.stringify(Object.assign({ event: evName }, specs));
      if (beaconOnly && navigator.sendBeacon) {
        navigator.sendBeacon(API_BASE + '/api/track', new Blob([body], { type: 'application/json' }));
        return;
      }
      fetch(API_BASE + '/api/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: true
      }).catch(() => {});
    } catch (_) {}
  }

  function handleBackground() {
    saveAliveState(false);
    if (window.BrasilMP && typeof window.BrasilMP.setMinimized === 'function') {
      window.BrasilMP.setMinimized(true);
    }
    notifyLifecycle('app_minimized', true);
  }

  function handleForeground() {
    saveAliveState(false);
    if (window.BrasilMP && typeof window.BrasilMP.setMinimized === 'function') {
      window.BrasilMP.setMinimized(false);
    }
    if (window.BrasilMP && typeof window.BrasilMP.connect === 'function') {
      window.BrasilMP.connect();
    }
    notifyLifecycle('app_resumed', false);
  }

  const prevBg = window.onAppBackground;
  window.onAppBackground = function () {
    if (typeof prevBg === 'function') try { prevBg(); } catch (_) {}
    handleBackground();
  };
  const prevFg = window.onAppForeground;
  window.onAppForeground = function () {
    if (typeof prevFg === 'function') try { prevFg(); } catch (_) {}
    handleForeground();
  };

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) handleBackground();
    else handleForeground();
  });
  window.addEventListener('pagehide', () => { saveAliveState(true); notifyLifecycle('app_closed', true); });
  window.addEventListener('beforeunload', () => { saveAliveState(true); notifyLifecycle('app_closed', true); });

  // 2. Envia abertura do jogo com dados completos do aparelho para o painel
  function sendDeviceSpecs(evName) {
    try {
      const nat = getNativeDetails();
      specs.network = getNetworkInfo(nat);
      specs.playerName = (localStorage.getItem(STORAGE_NAME_KEY) || specs.playerName || 'Jogador').slice(0, 20);
      specs.appVersion = getAppVersion();
      fetch(API_BASE + '/api/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.assign({ event: evName || 'game_open' }, specs))
      }).catch(() => {});
    } catch (_) {}
  }
  setTimeout(() => sendDeviceSpecs('game_open'), 1500);
  try {
    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (conn && conn.addEventListener) {
      conn.addEventListener('change', () => sendDeviceSpecs('device_info'));
    }
  } catch (_) {}

  // 3. Captura erros JS nao tratados e Promises rejeitadas
  window.addEventListener('error', (ev) => {
    const msg = (ev && ev.message) || 'Erro JavaScript fatal';
    const src = ev && ev.filename ? `${ev.filename.split('/').pop()}:${ev.lineno}:${ev.colno}` : 'script';
    const stack = ev && ev.error && ev.error.stack ? ev.error.stack : `${msg} @ ${src}`;
    sendCrashReport('js_error', `Erro JS em ${src}`, msg, stack);
  });

  window.addEventListener('unhandledrejection', (ev) => {
    const r = ev && ev.reason;
    const msg = (r && r.message) ? r.message : String(r || 'Promise rejeitada sem tratamento');
    const stack = (r && r.stack) ? r.stack : msg;
    sendCrashReport('promise_error', 'Erro assíncrono não tratado', msg, stack);
  });

  // 4. Captura perda de contexto WebGL (GPU / falta de VRAM)
  window.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('gameCanvas');
    if (canvas) {
      canvas.addEventListener('webglcontextlost', (e) => {
        sendCrashReport('webgl_lost', 'Perda de contexto WebGL (GPU)', 'O driver WebGL reiniciou ou ficou sem VRAM');
      });
    }
  });

  // 5. Watchdog de travamento / freeze na thread principal (ignora quando minimizado)
  let lastFrameAt = performance.now();
  let wasHidden = document.hidden;
  function watchdogFrame(now) {
    if (document.hidden) {
      wasHidden = true;
      lastFrameAt = now;
    } else {
      if (wasHidden) {
        wasHidden = false;
        lastFrameAt = now;
      } else {
        const stallMs = now - lastFrameAt;
        // Ignora picos normais logo nos primeiros 12s de boot do mapa
        if (stallMs >= 5000 && performance.now() > 12000) {
          const sec = (stallMs / 1000).toFixed(1);
          sendCrashReport('freeze', `Travamento / Freeze (${sec}s sem frame)`, `Thread principal congelada por ${sec} segundos`);
        }
        lastFrameAt = now;
      }
    }
    requestAnimationFrame(watchdogFrame);
  }
  requestAnimationFrame(watchdogFrame);

  // 6. Registro Permanente de Nick + ID (#BRP-XXXXXX) pós-Splash Screen + Apresentação & Bônus de Boas-Vindas
  const STORAGE_NICK_REG = 'brasilrp_nick_registered_v1';
  const STORAGE_WELCOME_BONUS = 'brasilrp_welcome_bonus_v1';

  function showWelcomePresentationModal(nick, deviceId, onClaimBonus) {
    let alreadyClaimed = false;
    try { alreadyClaimed = localStorage.getItem(STORAGE_WELCOME_BONUS) === '1'; } catch (_) {}
    if (alreadyClaimed || document.getElementById('brpWelcomeModal')) return;

    const prevTs = window._gta5TimeScale;
    window._gta5TimeScale = 0.06;
    const wrap = document.createElement('div');
    wrap.id = 'brpWelcomeModal';
    wrap.style.cssText = 'position:fixed;inset:0;z-index:999999;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(4,8,16,0.90);backdrop-filter:blur(12px);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;pointer-events:auto;touch-action:manipulation;';
    wrap.innerHTML = `
      <div style="width:100%;max-width:440px;max-height:92vh;overflow-y:auto;background:linear-gradient(160deg,rgba(15,23,42,0.98),rgba(7,11,18,0.99));border:1.5px solid rgba(255,212,31,0.62);border-radius:22px;padding:20px 18px;box-shadow:0 24px 70px rgba(0,0,0,0.82),0 0 32px rgba(255,212,31,0.16);color:#f8fafc;position:relative;pointer-events:auto;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;">
          <span style="font-size:10.5px;font-weight:900;letter-spacing:1px;text-transform:uppercase;color:#00e676;background:rgba(0,230,118,0.14);border:1px solid rgba(0,230,118,0.45);padding:4px 10px;border-radius:999px;">🎁 BÔNUS DE BOAS-VINDAS</span>
          <div style="display:flex;align-items:center;gap:8px;">
            <span style="font-size:11px;font-weight:800;color:#00f0ff;">${nick} #${deviceId}</span>
            <button id="brpCloseWelcomeX" type="button" style="width:30px;height:30px;border-radius:50%;border:1px solid rgba(255,255,255,0.28);background:rgba(255,255,255,0.1);color:#fff;font-size:15px;font-weight:900;cursor:pointer;touch-action:manipulation;">✕</button>
          </div>
        </div>
        <h2 style="margin:0 0 6px;font-size:22px;font-weight:900;line-height:1.1;background:linear-gradient(90deg,#ffffff,#ffd41f,#ff9800);-webkit-background-clip:text;-webkit-text-fill-color:transparent;">BEM-VINDO AO BRASIL RP!</h2>
        <p style="margin:0 0 12px;font-size:12.5px;color:#cbd5e1;line-height:1.45;">Explore <b style="color:#fff;">Los Santos e Liberty City</b> em mundo aberto a 60 FPS! Confira o que já está liberado para você:</p>
        <div style="display:grid;gap:8px;margin-bottom:14px;">
          <div style="background:rgba(255,255,255,0.045);border:1px solid rgba(255,255,255,0.10);border-radius:12px;padding:9px 11px;font-size:12px;color:#e2e8f0;">
            <b style="color:#ffd41f;">🔫 Combate Tático GTA:</b> Roda de Armas em câmera lenta, Mira 8x, Cover em carros, Rolar no chão e destruição de vidros e semáforos.
          </div>
          <div style="background:rgba(255,255,255,0.045);border:1px solid rgba(255,255,255,0.10);border-radius:12px;padding:9px 11px;font-size:12px;color:#e2e8f0;">
            <b style="color:#00f0ff;">🏢 Escadas 3D &amp; 3 Protagonistas:</b> Suba em prédios por escadas, nade no oceano, salte de paraquedas e troque entre Michael, Franklin e Trevor.
          </div>
          <div style="background:rgba(255,255,255,0.045);border:1px solid rgba(255,255,255,0.10);border-radius:12px;padding:9px 11px;font-size:12px;color:#e2e8f0;">
            <b style="color:#00e676;">📱 iFruit &amp; 14 Veículos:</b> Abra o celular em Slow-Mo para missões, loja e carros reais, e jogue também com Controle Bluetooth.
          </div>
        </div>
        <div style="background:linear-gradient(135deg,rgba(0,230,118,0.16),rgba(255,212,31,0.16));border:1.5px solid rgba(0,230,118,0.52);border-radius:14px;padding:12px 14px;text-align:center;margin-bottom:14px;">
          <div style="font-size:11px;font-weight:800;color:#86efac;text-transform:uppercase;letter-spacing:0.8px;">Presente Inicial Exclusivo</div>
          <div style="font-size:24px;font-weight:900;color:#ffd41f;margin-top:2px;">+ R$ 25.000 <span style="font-size:14px;color:#00f0ff;">&amp; +500 XP</span></div>
        </div>
        <button id="brpClaimWelcomeBtn" type="button" style="width:100%;padding:14px 16px;border:none;border-radius:14px;background:linear-gradient(135deg,#00e676,#00b248);color:#04170b;font-size:15px;font-weight:900;letter-spacing:0.3px;cursor:pointer;box-shadow:0 10px 26px rgba(0,230,118,0.36);touch-action:manipulation;">🎁 RESGATAR R$ 25.000 E JOGAR</button>
      </div>
    `;
    document.body.appendChild(wrap);
    ['touchstart', 'touchmove', 'touchend', 'pointerdown', 'mousedown'].forEach((evName) => {
      wrap.addEventListener(evName, (e) => e.stopPropagation(), { passive: true });
    });
    let claimed = false;
    const closeAndClaim = (e) => {
      if (e) { e.stopPropagation(); if (e.cancelable) e.preventDefault(); }
      if (claimed) return;
      claimed = true;
      try { localStorage.setItem(STORAGE_WELCOME_BONUS, '1'); } catch (_) {}
      try { wrap.remove(); } catch (_) {}
      window._gta5TimeScale = (typeof prevTs === 'number' && prevTs > 0.1) ? prevTs : 1.0;
      try {
        if (typeof onClaimBonus === 'function') onClaimBonus(25000, 500, nick, deviceId);
      } catch (_) {}
    };
    const btn = document.getElementById('brpClaimWelcomeBtn');
    const closeX = document.getElementById('brpCloseWelcomeX');
    [btn, closeX].forEach((bEl) => {
      if (!bEl) return;
      bEl.addEventListener('touchend', closeAndClaim, { passive: false });
      bEl.addEventListener('pointerup', closeAndClaim);
      bEl.addEventListener('click', closeAndClaim);
    });
  }

  function applyRegisteredNickLocally(nick, deviceId) {
    try {
      localStorage.setItem(STORAGE_NAME_KEY, nick);
      localStorage.setItem(STORAGE_NICK_REG, '1');
      if (deviceId) {
        localStorage.setItem(STORAGE_USER_UID, deviceId);
        localStorage.setItem(STORAGE_DEVICE_ID, deviceId);
      }
    } catch (_) {}
    specs.playerName = nick;
    if (window.BrasilMP && typeof window.BrasilMP.setPlayerName === 'function') {
      try { window.BrasilMP.setPlayerName(nick); } catch (_) {}
    }
    const nameInput = document.getElementById('mpNameInput') || document.getElementById('playerNameInput');
    if (nameInput) nameInput.value = nick;
  }

  function syncPlayerRegistrationToServer(nick, isNewSession = false, forceNick = false) {
    const devId = getDeviceId();
    const payload = {
      deviceId: devId,
      nick,
      forceNick,
      isNewSession,
      device: specs.device || '',
      os: specs.os || '',
      gpu: specs.gpu || '',
      ramGb: specs.ramGb || null,
      cpuCores: specs.cpuCores || null,
      screen: specs.screen || '',
      appVersion: specs.appVersion || '',
      otaVersion: specs.otaVersion || (window.BrasilOtaVersion || ''),
      userAgent: navigator.userAgent || ''
    };
    return fetch(API_BASE + '/api/player/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      keepalive: true
    }).then((r) => r.ok ? r.json() : null).catch(() => null);
  }

  function showNickRegistrationModal(deviceId, onDone) {
    if (document.getElementById('brpNickRegModal')) return;
    const prevTs = window._gta5TimeScale;
    window._gta5TimeScale = 0.06; // Pausa suave enquanto cadastra o nick
    const wrap = document.createElement('div');
    wrap.id = 'brpNickRegModal';
    wrap.style.cssText = 'position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(4,8,16,0.88);backdrop-filter:blur(10px);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;';
    wrap.innerHTML = `
      <div style="width:100%;max-width:410px;background:linear-gradient(160deg,rgba(15,23,42,0.97),rgba(7,11,18,0.98));border:1.5px solid rgba(255,212,31,0.55);border-radius:20px;padding:22px 20px;box-shadow:0 20px 60px rgba(0,0,0,0.75),0 0 28px rgba(0,240,255,0.16);color:#f8fafc;">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
          <span style="font-size:11px;font-weight:900;letter-spacing:1px;text-transform:uppercase;color:#00f0ff;background:rgba(0,240,255,0.12);border:1px solid rgba(0,240,255,0.38);padding:4px 10px;border-radius:999px;">BRASIL RP • REGISTRO</span>
          <span style="font-size:11px;font-weight:800;color:#ffd41f;">#${deviceId}</span>
        </div>
        <h2 style="margin:0 0 6px;font-size:21px;font-weight:900;background:linear-gradient(90deg,#fff,#ffd41f);-webkit-background-clip:text;-webkit-text-fill-color:transparent;">Escolha seu Nome de Jogador</h2>
        <p style="margin:0 0 14px;font-size:12.5px;color:#94a3b8;line-height:1.45;">Este será seu <b style="color:#fff;">Nick + ID permanente</b> vinculado ao seu dispositivo em todo o jogo e no servidor.</p>
        <input id="brpNickInput" type="text" maxlength="18" autocomplete="off" placeholder="Digite seu nick (ex: LuanRP)" style="width:100%;padding:12px 14px;border-radius:12px;border:1.5px solid rgba(255,255,255,0.18);background:rgba(2,6,14,0.85);color:#fff;font-size:15px;font-weight:800;outline:none;margin-bottom:8px;" />
        <div id="brpNickPreview" style="font-size:12px;font-weight:800;color:#00f0ff;margin-bottom:12px;min-height:18px;">Tag permanente: Jogador #${deviceId}</div>
        <div id="brpNickErr" style="font-size:12px;font-weight:700;color:#f87171;margin-bottom:8px;display:none;"></div>
        <button id="brpNickConfirmBtn" type="button" style="width:100%;padding:13px 16px;border:none;border-radius:13px;background:linear-gradient(135deg,#ffd41f,#ff9800);color:#070b12;font-size:15px;font-weight:900;letter-spacing:0.4px;cursor:pointer;box-shadow:0 8px 24px rgba(255,212,31,0.32);">CONFIRMAR E ENTRAR</button>
      </div>
    `;
    document.body.appendChild(wrap);
    const inp = document.getElementById('brpNickInput');
    const prev = document.getElementById('brpNickPreview');
    const errEl = document.getElementById('brpNickErr');
    const btn = document.getElementById('brpNickConfirmBtn');

    const updatePreview = () => {
      const clean = (inp.value || '').replace(/[^\p{L}\p{N}_ .-]/gu, '').trim().slice(0, 18);
      prev.textContent = `Tag permanente: ${clean || 'SeuNick'} #${deviceId}`;
      errEl.style.display = 'none';
    };
    inp.addEventListener('input', updatePreview);
    setTimeout(() => { try { inp.focus(); } catch (_) {} }, 120);

    let submitting = false;
    const submit = async (e) => {
      if (e) { e.stopPropagation(); if (e.cancelable) e.preventDefault(); }
      if (submitting) return;
      const clean = (inp.value || '').replace(/[^\p{L}\p{N}_ .-]/gu, '').trim().slice(0, 18);
      if (clean.length < 3) {
        errEl.textContent = 'Digite um nome com pelo menos 3 caracteres.';
        errEl.style.display = 'block';
        return;
      }
      submitting = true;
      btn.disabled = true;
      btn.textContent = 'Registrando no servidor...';
      applyRegisteredNickLocally(clean, deviceId);
      try { await syncPlayerRegistrationToServer(clean, true, true); } catch (_) {}
      try { wrap.remove(); } catch (_) {}
      window._gta5TimeScale = (typeof prevTs === 'number' && prevTs > 0.1) ? prevTs : 1.0;
      if (typeof onDone === 'function') onDone(clean, deviceId);
    };
    ['touchstart', 'touchmove', 'touchend', 'pointerdown', 'mousedown'].forEach((evName) => {
      wrap.addEventListener(evName, (e) => e.stopPropagation(), { passive: true });
    });
    btn.addEventListener('touchend', submit, { passive: false });
    btn.addEventListener('pointerup', submit);
    btn.addEventListener('click', submit);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
  }

  function ensurePlayerRegistration(onDone) {
    const devId = getDeviceId();
    let savedNick = '';
    let isReg = false;
    try {
      savedNick = (localStorage.getItem(STORAGE_NAME_KEY) || '').trim();
      isReg = localStorage.getItem(STORAGE_NICK_REG) === '1' && savedNick.length >= 3 && savedNick !== 'Jogador';
    } catch (_) {}

    if (isReg) {
      applyRegisteredNickLocally(savedNick, devId);
      syncPlayerRegistrationToServer(savedNick, true, false).then((res) => {
        // Se o admin alterou o nick pelo painel, sincroniza automaticamente no dispositivo!
        if (res && res.nick && res.nick !== savedNick) {
          applyRegisteredNickLocally(res.nick, devId);
        }
      });
      if (typeof onDone === 'function') onDone(savedNick, devId);
      return;
    }

    // Verifica primeiro se este dispositivo já tem Nick permanente salvo no servidor
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const tId = ctrl ? setTimeout(() => ctrl.abort(), 3200) : null;
    fetch(API_BASE + '/api/player/profile?deviceId=' + encodeURIComponent(devId), {
      cache: 'no-store',
      signal: ctrl ? ctrl.signal : undefined
    })
      .then((r) => r.ok ? r.json() : null)
      .then((data) => {
        if (tId) clearTimeout(tId);
        if (data && data.registered && data.nick && data.nick.length >= 2) {
          applyRegisteredNickLocally(data.nick, devId);
          syncPlayerRegistrationToServer(data.nick, true, false);
          if (typeof onDone === 'function') onDone(data.nick, devId);
        } else {
          showNickRegistrationModal(devId, onDone);
        }
      })
      .catch(() => {
        if (tId) clearTimeout(tId);
        showNickRegistrationModal(devId, onDone);
      });
  }

  window.BrasilCrashReporter = {
    sendCrashReport,
    getDeviceSpecs: () => specs,
    getDeviceId,
    ensurePlayerRegistration,
    showWelcomePresentationModal
  };
})();
