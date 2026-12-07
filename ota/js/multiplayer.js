(() => {
  'use strict';

  const DEFAULT_SERVER_URL = 'wss://brasilrp-server.onrender.com';
  const STORAGE_SERVER_KEY = 'brasilrp_mp_server';
  const STORAGE_NAME_KEY = 'brasilrp_mp_name';
  const STORAGE_LAST_PUSH_KEY = 'brasilrp_last_push_id';
  const STORAGE_CLAIMED_BONUSES_KEY = 'brasilrp_claimed_bonuses';
  let pushHideTimer = null;

  const VOICE_MIN_DIST = 6;   // 100% volume ate 6 metros
  const VOICE_MAX_DIST = 35;  // mudo acima de 35 metros
  const RTC_CONFIG = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' }
    ]
  };

  let serverUrl = localStorage.getItem(STORAGE_SERVER_KEY) || DEFAULT_SERVER_URL;
  let playerName = localStorage.getItem(STORAGE_NAME_KEY) || ('RP_' + Math.floor(100 + Math.random() * 899));
  let deviceId = (window.BrasilDeviceInfo && window.BrasilDeviceInfo.deviceId) || localStorage.getItem('brasilrp_user_uid') || localStorage.getItem('brasilrp_device_id');
  if (!deviceId) {
    deviceId = 'BRP-' + Math.random().toString(36).slice(2, 8).toUpperCase();
    try {
      localStorage.setItem('brasilrp_user_uid', deviceId);
      localStorage.setItem('brasilrp_device_id', deviceId);
    } catch (_) {}
  }

  let ws = null;
  let myId = null;
  let connected = false;
  let reconnectTimer = null;
  let onlineCount = 0;

  // Voice WebRTC state
  let micEnabled = false;
  let localStream = null;
  let audioCtx = null;
  let micAnalyser = null;
  let micData = null;
  let isSpeaking = false;
  let micHoldTimer = 0;
  let micGateOpen = false;

  const peers = new Map();       // peerId -> { pc, audioEl }
  const remotePlayers = new Map(); // id -> { id, name, targetX, targetY, targetZ, targetRotY, speed, inCar, speaking, mesh, labelSprite, labelCtx, labelTex, lastLabelKey, walkPhase }
  // @geckos.io/snapshot-interpolation + Delta Sync (estilo Colyseus)
  const SI = (window.Snap && window.Snap.SnapshotInterpolation) ? new window.Snap.SnapshotInterpolation(15) : null;
  let _lastSentDelta = { x: 1e9, y: 1e9, z: 1e9, rotY: 1e9, inCar: false, speaking: false, at: 0 };
  const _peerJsAvailable = typeof window.Peer === 'function';

  const el = (id) => document.getElementById(id);
  const ui = {
    nameInput: el('mpNameInput'),
    statusPill: el('mpStatusPill'),
    btnVoice: el('btnVoice'),
    btnChatToggle: el('btnChatToggle'),
    chatBox: el('rpChatBox'),
    chatLog: el('rpChatLog'),
    chatInput: el('rpChatInput'),
    btnSendChat: el('btnSendChat'),
    btnCloseChat: el('btnCloseChat')
  };

  if (ui.nameInput) {
    ui.nameInput.value = playerName;
    ui.nameInput.addEventListener('change', () => {
      const v = ui.nameInput.value.trim().slice(0, 16);
      if (v) {
        playerName = v;
        localStorage.setItem(STORAGE_NAME_KEY, playerName);
        sendWS({ type: 'join', name: playerName });
      }
    });
  }

  function toast(msg) {
    if (window.BrasilRPBridge && typeof window.BrasilRPBridge.showToast === 'function') {
      window.BrasilRPBridge.showToast(msg);
    }
  }

  const STORAGE_LAST_NATIVE_PUSH_KEY = 'brasilrp_last_native_push_id';
  const STORAGE_LAST_NATIVE_READ_KEY = 'brasilrp_last_native_push_read_id';
  let activeGamePushId = '';

  function sendPushAck(pushId, kind, status) {
    if (!pushId) return;
    try {
      const httpBase = serverUrl.replace(/^wss:\/\//i, 'https://').replace(/^ws:\/\//i, 'http://').replace(/\/+$/, '');
      const devId = getLocalDeviceId();
      const pName = (typeof myName === 'string' && myName) ? myName : '';
      let devModel = '';
      if (window.BrasilNative && typeof window.BrasilNative.getDeviceDetails === 'function') {
        try {
          const det = JSON.parse(window.BrasilNative.getDeviceDetails() || '{}');
          devModel = ((det.brand || '') + ' ' + (det.model || '')).trim();
        } catch (_) {}
      }
      fetch(`${httpBase}/api/push/ack`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pushId: String(pushId), kind, status, deviceId: devId, playerName: pName, device: devModel })
      }).catch(() => {});
    } catch (_) {}
  }

  function confirmPendingNativePushRead() {
    try {
      const lastId = localStorage.getItem(STORAGE_LAST_NATIVE_PUSH_KEY) || '';
      const readId = localStorage.getItem(STORAGE_LAST_NATIVE_READ_KEY) || '';
      if (lastId && lastId !== readId) {
        localStorage.setItem(STORAGE_LAST_NATIVE_READ_KEY, lastId);
        sendPushAck(lastId, 'native', 'read');
      }
    } catch (_) {}
  }

  function showNativeAndroidPush(push) {
    if (!push || !push.id || !push.body) return;
    const pid = String(push.id);
    try {
      let shown = false;
      if (window.BrasilNative && typeof window.BrasilNative.showNativeNotification === 'function') {
        shown = !!window.BrasilNative.showNativeNotification(
          pid,
          String(push.title || 'Brasil RP • Novidade'),
          String(push.body)
        );
      }
      const prevId = localStorage.getItem(STORAGE_LAST_NATIVE_PUSH_KEY) || '';
      if (shown || prevId !== pid) {
        localStorage.setItem(STORAGE_LAST_NATIVE_PUSH_KEY, pid);
        sendPushAck(pid, 'native', 'seen');
        if (document.visibilityState === 'visible') {
          localStorage.setItem(STORAGE_LAST_NATIVE_READ_KEY, pid);
          sendPushAck(pid, 'native', 'read');
        }
      }
    } catch (_) {}
  }

  function showServerPush(push) {
    if (!push || !push.id || !push.body) return;
    let lastId = '';
    try { lastId = localStorage.getItem(STORAGE_LAST_PUSH_KEY) || ''; } catch (_) {}
    if (lastId === String(push.id)) return;
    try { localStorage.setItem(STORAGE_LAST_PUSH_KEY, String(push.id)); } catch (_) {}
    activeGamePushId = String(push.id);
    sendPushAck(activeGamePushId, 'game', 'seen');

    const box = el('pushNotifyBox');
    const titleEl = el('pushNotifyTitle');
    const textEl = el('pushNotifyText');
    const closeBtn = el('btnClosePushNotify');

    const title = String(push.title || 'Brasil RP • Novidade');
    const body = String(push.body);

    if (box && titleEl && textEl) {
      titleEl.textContent = title;
      textEl.textContent = body;
      box.classList.remove('hidden');
      box.style.display = 'flex';
      if (closeBtn && !closeBtn.dataset.bound) {
        closeBtn.dataset.bound = '1';
        closeBtn.addEventListener('click', () => {
          if (activeGamePushId) sendPushAck(activeGamePushId, 'game', 'read');
          box.classList.add('hidden');
          box.style.display = '';
          clearTimeout(pushHideTimer);
        });
      }
      if (!box.dataset.readBound) {
        box.dataset.readBound = '1';
        box.addEventListener('click', () => {
          if (activeGamePushId) sendPushAck(activeGamePushId, 'game', 'read');
        });
      }
      clearTimeout(pushHideTimer);
      pushHideTimer = setTimeout(() => {
        box.classList.add('hidden');
        box.style.display = '';
      }, 15000);
    }
    toast('🔔 ' + title + ': ' + body);
    try {
      if (window.BrasilRPBridge && window.BrasilRPBridge.AudioFX && window.BrasilRPBridge.AudioFX.coin) {
        window.BrasilRPBridge.AudioFX.coin();
      }
    } catch (_) {}

    addChatLine('🔔 [' + title + '] ' + body, 'sys');
    try {
      if (window.BrasilNative && typeof window.BrasilNative.vibrate === 'function') {
        window.BrasilNative.vibrate(90);
      } else if (navigator.vibrate) {
        navigator.vibrate(90);
      }
    } catch (_) {}
  }

  function getLocalDeviceId() {
    if (typeof deviceId !== 'undefined' && deviceId) return deviceId;
    try { return localStorage.getItem('brasilrp_device_id') || ''; } catch (_) { return ''; }
  }

  function claimServerBonuses(bonuses) {
    if (!Array.isArray(bonuses) || bonuses.length === 0) return;
    const br = window.BrasilRPBridge;
    if (!br || !br.save) {
      setTimeout(() => claimServerBonuses(bonuses), 1200);
      return;
    }
    let claimed = [];
    try { claimed = JSON.parse(localStorage.getItem(STORAGE_CLAIMED_BONUSES_KEY) || '[]'); } catch (_) { claimed = []; }
    if (!Array.isArray(claimed)) claimed = [];
    const devId = getLocalDeviceId();
    const pName = (el('mpNameInput') && el('mpNameInput').value.trim()) || '';
    const httpBase = serverUrl.replace(/^wss:\/\//i, 'https://').replace(/^ws:\/\//i, 'http://').replace(/\/+$/, '');

    for (const b of bonuses) {
      if (!b || !b.id) continue;
      if (claimed.includes(b.id)) continue;
      const tgt = String(b.targetDeviceId || 'ALL');
      if (tgt !== 'ALL' && tgt !== devId && (!pName || tgt !== pName)) continue;

      claimed.push(b.id);
      if (claimed.length > 60) claimed = claimed.slice(-60);
      try { localStorage.setItem(STORAGE_CLAIMED_BONUSES_KEY, JSON.stringify(claimed)); } catch (_) {}

      const addCash = Number(b.amount) || 0;
      const addXp = Number(b.xp) || 0;
      br.save.cash = (br.save.cash || 0) + addCash;
      br.save.xp = (br.save.xp || 0) + addXp;
      if (br.persistSave) br.persistSave();
      if (br.refreshMoneyUI) br.refreshMoneyUI();
      if (br.AudioFX && br.AudioFX.coin) br.AudioFX.coin();
      const parts = [];
      if (addCash > 0) parts.push(`+R$ ${addCash.toLocaleString('pt-BR')}`);
      if (addXp > 0) parts.push(`+${addXp} XP`);
      toast(`🎁 ${b.reason || 'Bônus do Admin'}: ${parts.join(' • ')}`);

      if (devId) {
        fetch(httpBase + '/api/bonus/claim', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ bonusId: b.id, deviceId: devId, playerName: pName })
        }).catch(() => {});
      }
    }
  }

  async function fetchLatestPush() {
    try {
      const httpBase = serverUrl.replace(/^wss:\/\//i, 'https://').replace(/^ws:\/\//i, 'http://').replace(/\/+$/, '');
      const devId = encodeURIComponent(getLocalDeviceId());
      const res = await fetch(`${httpBase}/api/push?deviceId=${devId}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.push) showServerPush(data.push);
      if (data && data.nativePush) showNativeAndroidPush(data.nativePush);
      if (data && Array.isArray(data.bonuses)) claimServerBonuses(data.bonuses);
    } catch (_) {}
  }

  function addChatLine(text, kind) {
    if (!ui.chatLog) return;
    const div = document.createElement('div');
    div.className = 'rp-chat-msg' + (kind ? ' ' + kind : '');
    div.textContent = text;
    ui.chatLog.appendChild(div);
    while (ui.chatLog.children.length > 40) {
      ui.chatLog.removeChild(ui.chatLog.firstChild);
    }
    ui.chatLog.scrollTop = ui.chatLog.scrollHeight;
  }

  function addPlayerChat(name, text) {
    if (!ui.chatLog) return;
    const div = document.createElement('div');
    if (text.startsWith('/me ')) {
      div.className = 'rp-chat-msg me';
      div.textContent = '* ' + name + ' ' + text.slice(4);
    } else if (text.startsWith('/do ')) {
      div.className = 'rp-chat-msg sys';
      div.textContent = '[RP] ' + text.slice(4) + ' ((' + name + '))';
    } else {
      div.className = 'rp-chat-msg';
      const b = document.createElement('b');
      b.textContent = name + ': ';
      div.appendChild(b);
      div.appendChild(document.createTextNode(text));
    }
    ui.chatLog.appendChild(div);
    while (ui.chatLog.children.length > 40) {
      ui.chatLog.removeChild(ui.chatLog.firstChild);
    }
    ui.chatLog.scrollTop = ui.chatLog.scrollHeight;
  }

  function updateStatusUI() {
    const islandTxt = el('phoneIslandText');
    if (connected) {
      const cnt = Math.max(1, onlineCount);
      if (ui.statusPill) {
        ui.statusPill.className = 'mp-pill online';
        ui.statusPill.textContent = '🟢 ' + cnt;
      }
      if (islandTxt) islandTxt.textContent = cnt + ' Online • 5G';
    } else {
      if (ui.statusPill) {
        ui.statusPill.className = 'mp-pill offline';
        ui.statusPill.textContent = '⚪';
      }
      if (islandTxt) islandTxt.textContent = 'Reconectando...';
    }
  }

  function sendWS(obj) {
    if (ws && ws.readyState === 1) {
      try { ws.send(JSON.stringify(obj)); } catch (_) {}
    }
  }

  // --- Avatar 3D dos jogadores remotos ---
  function makeLabelSprite(name, speaking) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(1.8, 0.45, 1);
    sprite.position.set(0, 2.15, 0);
    drawLabel(ctx, tex, name, speaking);
    return { sprite, ctx, tex };
  }

  function drawLabel(ctx, tex, name, speaking, inCar) {
    ctx.clearRect(0, 0, 256, 64);
    ctx.fillStyle = speaking ? 'rgba(0, 170, 80, 0.88)' : 'rgba(6, 12, 22, 0.82)';
    ctx.beginPath();
    ctx.roundRect(10, 10, 236, 44, 14);
    ctx.fill();
    ctx.strokeStyle = speaking ? '#69f0ae' : 'rgba(0, 240, 255, 0.72)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 21px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const prefix = (speaking ? '🔊 ' : '') + (inCar ? '🏎️ ' : '');
    ctx.fillText(prefix + String(name || 'Jogador').slice(0, 14), 128, 33);
    tex.needsUpdate = true;
  }

  function createRemoteAvatar(p) {
    const bridge = window.BrasilRPBridge;
    if (!bridge || !bridge.scene || typeof THREE === 'undefined') return null;

    const group = new THREE.Group();
    const numId = parseInt(String(p.id).replace(/\D/g, ''), 10) || 1;

    // 1. Personagem 3D real rigado (usa a skin real do jogador!)
    const wantedChar = p.charId || 'cool_man';
    let charState = bridge.createRemoteCharVisual ? bridge.createRemoteCharVisual(wantedChar) : null;
    let fallbackParts = null;
    if (charState && charState.mesh) {
      group.add(charState.mesh);
    } else {
      const fbGroup = new THREE.Group();
      const shirtHue = (numId * 67) % 360;
      const shirtMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('hsl(' + shirtHue + ', 75%, 50%)'), roughness: 0.65 });
      const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });
      const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.6 });
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.24), shirtMat);
      torso.position.y = 1.15; fbGroup.add(torso);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), skinMat);
      head.position.y = 1.66; fbGroup.add(head);
      const legL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.72, 0.16), pantsMat);
      legL.position.set(-0.12, 0.42, 0); fbGroup.add(legL);
      const legR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.72, 0.16), pantsMat);
      legR.position.set(0.12, 0.42, 0); fbGroup.add(legR);
      const armL = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.56, 0.13), shirtMat);
      armL.position.set(-0.31, 1.15, 0); fbGroup.add(armL);
      const armR = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.56, 0.13), shirtMat);
      armR.position.set(0.31, 1.15, 0); fbGroup.add(armR);
      group.add(fbGroup);
      fallbackParts = { root: fbGroup, legL, legR, armL, armR };
    }

    // 2. Veículo 3D real INDEPENDENTE na cena (nao some quando o jogador desce!)
    const carRoot = new THREE.Group();
    carRoot.visible = false;
    bridge.scene.add(carRoot);

    const lbl = makeLabelSprite(p.name, !!p.speaking);
    drawLabel(lbl.ctx, lbl.tex, p.name, !!p.speaking, !!p.inCar);
    lbl.sprite.position.y = p.inCar ? 2.35 : 2.05;
    group.add(lbl.sprite);

    group.position.set(p.x || 0, p.y || 0, p.z || 0);
    bridge.scene.add(group);

    const rp = {
      id: p.id,
      numId,
      name: p.name || 'Jogador',
      charId: wantedChar,
      carType: '',
      carColor: '',
      loadingCarType: '',
      hasCar: !!(p.hasCar || p.inCar),
      targetX: p.x || 0,
      targetY: p.y || 0,
      targetZ: p.z || 0,
      targetRotY: p.rotY || 0,
      targetCarX: Number.isFinite(p.carX) ? p.carX : (p.x || 0),
      targetCarY: Number.isFinite(p.carY) ? p.carY : (p.y || 0),
      targetCarZ: Number.isFinite(p.carZ) ? p.carZ : (p.z || 0),
      targetCarRotY: Number.isFinite(p.carRotY) ? p.carRotY : (p.rotY || 0),
      speed: p.speed || 0,
      inCar: !!p.inCar,
      seatId: p.seatId || 'driver',
      speaking: !!p.speaking,
      mesh: group,
      carRoot,
      charState,
      carVisual: null,
      fallbackParts,
      labelSprite: lbl.sprite,
      labelCtx: lbl.ctx,
      labelTex: lbl.tex,
      lastLabelKey: (p.name || 'Jogador') + '|' + (p.speaking ? '1' : '0') + '|' + (p.inCar ? '1' : '0'),
      walkPhase: 0
    };
    carRoot.position.set(rp.targetCarX, rp.targetCarY, rp.targetCarZ);
    carRoot.rotation.y = rp.targetCarRotY;
    if (p.carType) syncRemoteCarVisual(rp, p.carType, p.carColor || '');
    if (window.BrasilWeapons && window.BrasilWeapons.syncRemoteWeapon) {
      window.BrasilWeapons.syncRemoteWeapon(rp, p.inCar ? '' : (p.weapon || ''));
    }
    const hideAvatar = rp.inCar && rp.seatId === 'driver';
    if (rp.charState && rp.charState.mesh) rp.charState.mesh.visible = !hideAvatar;
    if (rp.fallbackParts) rp.fallbackParts.root.visible = !hideAvatar;
    return rp;
  }

  function syncRemoteCarVisual(rp, wantedCar, wantedColor) {
    const bridge = window.BrasilRPBridge;
    if (!rp || !bridge || !bridge.createRemoteCarVisual || !wantedCar) return;
    if (rp.carVisual && rp.carType === wantedCar && rp.carColor === (wantedColor || '')) return;

    const applyBuilt = (cv) => {
      if (!cv || !cv.mesh || !remotePlayers.has(rp.id)) return;
      if (rp.carVisual && rp.carVisual.mesh) rp.carRoot.remove(rp.carVisual.mesh);
      rp.carVisual = cv;
      rp.carType = wantedCar;
      rp.carColor = wantedColor || '';
      rp.carRoot.add(cv.mesh);
      rp.carRoot.visible = !!(rp.hasCar || (rp.inCar && rp.seatId === 'driver'));
    };

    const cv = bridge.createRemoteCarVisual(rp.numId, wantedCar, wantedColor || '');
    if (cv && cv.mesh) {
      applyBuilt(cv);
      return;
    }

    // Modelo ainda nao carregado neste aparelho: carrega o .glb real do outro jogador sob demanda!
    if (bridge.ensureVehicleTemplate && rp.loadingCarType !== wantedCar) {
      rp.loadingCarType = wantedCar;
      bridge.ensureVehicleTemplate(wantedCar).then((tpl) => {
        if (rp.loadingCarType === wantedCar) rp.loadingCarType = '';
        if (!tpl || !remotePlayers.has(rp.id)) return;
        const built = bridge.createRemoteCarVisual(rp.numId, wantedCar, wantedColor || '');
        if (built && built.mesh) applyBuilt(built);
      }).catch(() => {
        if (rp.loadingCarType === wantedCar) rp.loadingCarType = '';
      });
    }
  }

  function upsertRemotePlayer(p) {
    if (!p || !p.id || p.id === myId) return;
    let rp = remotePlayers.get(p.id);
    if (!rp) {
      rp = createRemoteAvatar(p);
      if (rp) {
        remotePlayers.set(p.id, rp);
        if (p.carType) syncRemoteCarVisual(rp, p.carType, p.carColor || '');
    if (window.BrasilWeapons && window.BrasilWeapons.syncRemoteWeapon) {
      window.BrasilWeapons.syncRemoteWeapon(rp, p.inCar ? '' : (p.weapon || ''));
    }
      }
      return;
    }
    const bridge = window.BrasilRPBridge;
    const wantedChar = p.charId || rp.charId || 'cool_man';
    if (bridge && bridge.createRemoteCharVisual && (!rp.charState || (p.charId && rp.charId !== wantedChar))) {
      const cs = bridge.createRemoteCharVisual(wantedChar);
      if (cs && cs.mesh) {
        if (rp.charState && rp.charState.mesh) rp.mesh.remove(rp.charState.mesh);
        if (rp.fallbackParts) rp.mesh.remove(rp.fallbackParts.root);
        rp.fallbackParts = null;
        rp.charState = cs;
        rp.charId = wantedChar;
        rp.mesh.add(cs.mesh);
      }
    }

    rp.name = p.name || rp.name;
    if (Number.isFinite(p.x)) rp.targetX = p.x;
    if (Number.isFinite(p.y)) rp.targetY = p.y;
    if (Number.isFinite(p.z)) rp.targetZ = p.z;
    if (Number.isFinite(p.rotY)) rp.targetRotY = p.rotY;
    if (SI && Number.isFinite(rp.targetX) && Number.isFinite(rp.targetZ)) {
      try {
        SI.snapshot.add(SI.snapshot.create([{
          id: String(p.id),
          x: rp.targetX,
          y: rp.targetY,
          z: rp.targetZ,
          r: rp.targetRotY
        }]));
      } catch (_) {}
    }
    rp.speed = p.speed || 0;
    rp.inCar = !!p.inCar;
    rp.seatId = p.seatId || 'driver';
    rp.speaking = !!p.speaking;

    // Atualiza estado e posicao do carro remoto (continua visivel estacionado quando o jogador desce!)
    if (typeof p.hasCar === 'boolean') {
      rp.hasCar = p.hasCar || rp.inCar;
    } else if (rp.inCar) {
      rp.hasCar = true;
    }
    if (rp.inCar && rp.seatId === 'driver') {
      if (Number.isFinite(p.x)) rp.targetCarX = p.x;
      if (Number.isFinite(p.y)) rp.targetCarY = p.y;
      if (Number.isFinite(p.z)) rp.targetCarZ = p.z;
      if (Number.isFinite(p.rotY)) rp.targetCarRotY = p.rotY;
    } else if (rp.hasCar) {
      if (Number.isFinite(p.carX)) rp.targetCarX = p.carX;
      if (Number.isFinite(p.carY)) rp.targetCarY = p.carY;
      if (Number.isFinite(p.carZ)) rp.targetCarZ = p.carZ;
      if (Number.isFinite(p.carRotY)) rp.targetCarRotY = p.carRotY;
    }

    const wantedCar = p.carType || rp.carType || '';
    const wantedColor = typeof p.carColor === 'string' ? p.carColor : rp.carColor;
    if (wantedCar && (rp.hasCar || rp.inCar)) {
      syncRemoteCarVisual(rp, wantedCar, wantedColor);
    }
    if (window.BrasilWeapons && window.BrasilWeapons.syncRemoteWeapon) {
      window.BrasilWeapons.syncRemoteWeapon(rp, rp.inCar ? '' : (p.weapon || ''));
    }
    if (rp.charState) {
      const wantEmote = rp.inCar ? '' : (p.emote || '');
      if (rp.charState.ual2Clip !== wantEmote) {
        rp.charState.ual2Clip = wantEmote;
        rp.charState.ual2Time = 0;
        rp.charState._ual2CancelOnMove = false;
      }
    }

    const hideAvatar = rp.inCar && rp.seatId === 'driver';
    if (rp.charState && rp.charState.mesh) rp.charState.mesh.visible = !hideAvatar;
    if (rp.fallbackParts) rp.fallbackParts.root.visible = !hideAvatar;
    if (rp.carRoot) rp.carRoot.visible = !!(rp.carVisual && (rp.hasCar || hideAvatar));
    if (rp.labelSprite) rp.labelSprite.position.y = hideAvatar ? 2.35 : 2.05;

    const key = rp.name + '|' + (rp.speaking ? '1' : '0') + '|' + (rp.inCar ? '1' : '0');
    if (key !== rp.lastLabelKey) {
      rp.lastLabelKey = key;
      drawLabel(rp.labelCtx, rp.labelTex, rp.name, rp.speaking, rp.inCar);
    }
  }

  function removeRemotePlayer(id) {
    const rp = remotePlayers.get(id);
    if (rp && window.BrasilRPBridge && window.BrasilRPBridge.scene) {
      if (rp.mesh) window.BrasilRPBridge.scene.remove(rp.mesh);
      if (rp.carRoot) window.BrasilRPBridge.scene.remove(rp.carRoot);
    }
    remotePlayers.delete(id);
    closePeer(id);
  }

  // --- WebRTC Chat de Voz por Proximidade (Anti-Eco & Baixa Latência) ---
  function tuneOpusLowLatency(sdp) {
    if (!sdp) return sdp;
    return sdp.replace(/a=fmtp:111 ([^\r\n]+)/g, (m, params) => {
      let p = params
        .replace(/;?minptime=\d+/g, '')
        .replace(/;?maxptime=\d+/g, '')
        .replace(/;?stereo=\d+/g, '')
        .replace(/;?sprop-stereo=\d+/g, '')
        .replace(/;?maxaveragebitrate=\d+/g, '')
        .replace(/;?dtx=\d+/g, '');
      return `a=fmtp:111 ${p};minptime=10;maxptime=20;useinbandfec=1;stereo=0;sprop-stereo=0;maxaveragebitrate=24000;dtx=1`;
    });
  }

  function closePeer(peerId) {
    const entry = peers.get(peerId);
    if (!entry) return;
    try { entry.pc.close(); } catch (_) {}
    if (entry.audioEl) {
      try { entry.audioEl.pause(); entry.audioEl.srcObject = null; entry.audioEl.remove(); } catch (_) {}
    }
    peers.delete(peerId);
  }

  function getOrCreatePeer(peerId, initiator) {
    if (!peerId || peerId === myId) return null;
    if (peers.has(peerId)) return peers.get(peerId);

    const pc = new RTCPeerConnection(RTC_CONFIG);
    const audioEl = document.createElement('audio');
    audioEl.autoplay = true;
    audioEl.playsInline = true;
    audioEl.volume = 0.85;
    audioEl.dataset.peerId = peerId;
    document.body.appendChild(audioEl);

    const entry = { pc, audioEl };
    peers.set(peerId, entry);

    if (localStream) {
      for (const track of localStream.getTracks()) {
        pc.addTrack(track, localStream);
      }
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        sendWS({ type: 'rtc_ice', to: peerId, data: ev.candidate });
      }
    };

    pc.ontrack = (ev) => {
      if (ev.receiver) {
        try {
          if ('playoutDelayHint' in ev.receiver) ev.receiver.playoutDelayHint = 0.02;
          if ('jitterBufferTarget' in ev.receiver) ev.receiver.jitterBufferTarget = 20;
        } catch (_) {}
      }
      if (ev.streams && ev.streams[0]) {
        audioEl.srcObject = ev.streams[0];
        audioEl.play().catch(() => {});
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        closePeer(peerId);
      }
    };

    if (initiator) {
      pc.createOffer({ offerToReceiveAudio: true })
        .then((offer) => {
          offer.sdp = tuneOpusLowLatency(offer.sdp);
          return pc.setLocalDescription(offer).then(() => offer);
        })
        .then((offer) => {
          sendWS({ type: 'rtc_offer', to: peerId, data: offer });
        })
        .catch(() => {});
    }

    return entry;
  }

  async function handleRtcOffer(fromId, offer) {
    if (!fromId || fromId === myId) return;
    let entry = peers.get(fromId);
    if (entry && entry.pc.signalingState !== 'stable') {
      // Evita glare / conexoes duplicadas que causam eco duplo
      if (String(myId) > String(fromId)) return;
      closePeer(fromId);
      entry = null;
    }
    if (!entry) entry = getOrCreatePeer(fromId, false);
    if (!entry) return;
    try {
      await entry.pc.setRemoteDescription(new RTCSessionDescription(offer));
      const answer = await entry.pc.createAnswer();
      answer.sdp = tuneOpusLowLatency(answer.sdp);
      await entry.pc.setLocalDescription(answer);
      sendWS({ type: 'rtc_answer', to: fromId, data: answer });
    } catch (_) {}
  }

  async function handleRtcAnswer(fromId, answer) {
    if (!fromId || fromId === myId) return;
    const entry = peers.get(fromId);
    if (!entry || entry.pc.signalingState !== 'have-local-offer') return;
    try {
      await entry.pc.setRemoteDescription(new RTCSessionDescription(answer));
    } catch (_) {}
  }

  async function handleRtcIce(fromId, candidate) {
    if (!fromId || fromId === myId) return;
    const entry = peers.get(fromId);
    if (!entry) return;
    try {
      await entry.pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch (_) {}
  }

  // Desbloqueia reproducao de audio remoto no primeiro toque na tela (WebView autoplay policy)
  function unlockRemoteAudios() {
    for (const entry of peers.values()) {
      if (entry && entry.audioEl && entry.audioEl.paused && entry.audioEl.srcObject) {
        entry.audioEl.play().catch(() => {});
      }
    }
  }
  window.addEventListener('touchstart', unlockRemoteAudios, { passive: true });
  window.addEventListener('click', unlockRemoteAudios, { passive: true });

  async function toggleVoice() {
    if (!micEnabled) {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        toast('Microfone não disponível neste aparelho.');
        return;
      }
      try {
        try {
          localStream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true
            },
            video: false
          });
        } catch (_) {
          localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        }
        micEnabled = true;
        micGateOpen = true;
        micHoldTimer = 0;
        // Mantem tracks ATIVAS (antes track.enabled=false silenciava o AnalyserNode e travava o mic mudo!)
        for (const t of localStream.getAudioTracks()) t.enabled = true;

        try {
          const AC = window.AudioContext || window.webkitAudioContext;
          audioCtx = new AC({ latencyHint: 'interactive' });
          if (audioCtx.state === 'suspended') {
            audioCtx.resume().catch(() => {});
          }
          const src = audioCtx.createMediaStreamSource(localStream);
          micAnalyser = audioCtx.createAnalyser();
          micAnalyser.fftSize = 256;
          micAnalyser.smoothingTimeConstant = 0.25;
          micData = new Uint8Array(micAnalyser.frequencyBinCount);
          // Conecta apenas ao analyser (NUNCA ao destination -> zero retorno local)
          src.connect(micAnalyser);
        } catch (_) {}

        if (ui.btnVoice) {
          ui.btnVoice.classList.add('voice-on');
          ui.btnVoice.textContent = '🎙️';
        }
        toast('🎙️ Microfone ligado (voz por proximidade)!');
        addChatLine('🎙️ Microfone ativado (voz por proximidade).', 'sys');
        unlockRemoteAudios();

        // Renegocia / inicia chamadas de voz com todos os jogadores conectados
        for (const id of remotePlayers.keys()) {
          if (id === myId) continue;
          closePeer(id);
          getOrCreatePeer(id, true);
        }
      } catch (err) {
        toast('Permissão de microfone negada ou indisponível.');
      }
    } else {
      micEnabled = false;
      isSpeaking = false;
      micGateOpen = false;
      micHoldTimer = 0;
      if (localStream) {
        for (const t of localStream.getTracks()) t.stop();
        localStream = null;
      }
      if (audioCtx) {
        try { audioCtx.close(); } catch (_) {}
        audioCtx = null;
        micAnalyser = null;
      }
      if (ui.btnVoice) {
        ui.btnVoice.classList.remove('voice-on', 'voice-speaking');
        ui.btnVoice.textContent = '🎙️';
      }
      toast('🎙️ Microfone desligado.');
    }
  }

  // --- Conexao WebSocket ---
  function connect() {
    if (ws && (ws.readyState === 0 || ws.readyState === 1)) return;
    clearTimeout(reconnectTimer);
    updateStatusUI();

    try {
      ws = new WebSocket(serverUrl);
    } catch (_) {
      scheduleReconnect();
      return;
    }

    ws.onopen = () => {
      connected = true;
      const curChar = (window.BrasilRPBridge && window.BrasilRPBridge.player && window.BrasilRPBridge.player.charId) || 'cool_man';
      const dev = window.BrasilDeviceInfo || {};
      sendWS({
        type: 'join',
        name: playerName,
        charId: curChar,
        deviceId: dev.deviceId || deviceId,
        device: dev.device || undefined,
        gpu: dev.gpu || undefined,
        ramGb: dev.ramGb || undefined,
        cpuCores: dev.cpuCores || undefined,
        screen: dev.screen || undefined,
        network: dev.network || undefined,
        appVersion: dev.appVersion || (window.BrasilRPVersion && window.BrasilRPVersion.versionName) || '1.0.42',
        otaVersion: (window.BrasilRPVersion && window.BrasilRPVersion.otaVersion) || '38'
      });
      updateStatusUI();
      addChatLine('🟢 Conectado ao servidor Brasil RP!', 'sys');
      fetchLatestPush();
      sendPlayerTelemetry();
    };

    ws.onmessage = (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch (_) { return; }
      if (!msg || !msg.type) return;

      switch (msg.type) {
        case 'welcome':
          myId = msg.id;
          onlineCount = msg.onlineCount || 1;
          updateStatusUI();
          if (msg.latestPush) showServerPush(msg.latestPush);
          if (msg.latestNativePush) showNativeAndroidPush(msg.latestNativePush);
          if (Array.isArray(msg.bonuses)) claimServerBonuses(msg.bonuses);
          if (Array.isArray(msg.players)) {
            for (const p of msg.players) {
              upsertRemotePlayer(p);
              if (micEnabled) getOrCreatePeer(p.id, true);
            }
          }
          break;
        case 'player_join':
          onlineCount = msg.onlineCount || (remotePlayers.size + 1);
          updateStatusUI();
          if (msg.player) {
            upsertRemotePlayer(msg.player);
            addChatLine('➡️ ' + msg.player.name + ' entrou na cidade.', 'sys');
            if (micEnabled && msg.player.id !== myId) {
              getOrCreatePeer(msg.player.id, true);
            }
          }
          break;
        case 'player_update':
          if (msg.player) upsertRemotePlayer(msg.player);
          break;
        case 'snapshot':
          if (Array.isArray(msg.players)) {
            onlineCount = msg.players.length;
            updateStatusUI();
            for (const p of msg.players) upsertRemotePlayer(p);
          }
          break;
        case 'player_leave':
          onlineCount = msg.onlineCount || Math.max(1, remotePlayers.size);
          updateStatusUI();
          if (msg.id) {
            const rp = remotePlayers.get(msg.id);
            if (rp) addChatLine('⬅️ ' + rp.name + ' saiu da cidade.', 'sys');
            removeRemotePlayer(msg.id);
          }
          break;
        case 'chat':
          addPlayerChat(msg.name || 'Jogador', msg.text || '');
          break;
        case 'push':
          if (msg.push) showServerPush(msg.push);
          break;
        case 'native_push':
          if (msg.push) showNativeAndroidPush(msg.push);
          break;
        case 'bonus':
          if (msg.bonus) claimServerBonuses([msg.bonus]);
          break;
        case 'p2p_event':
          handleP2pEvent(msg);
          break;
        case 'p2p_ack':
          handleP2pAck(msg);
          break;
        case 'p2p_err':
          if (msg.message) toast('⚠️ ' + msg.message);
          break;
        case 'rtc_offer':
          handleRtcOffer(msg.from, msg.data);
          break;
        case 'rtc_answer':
          handleRtcAnswer(msg.from, msg.data);
          break;
        case 'rtc_ice':
          handleRtcIce(msg.from, msg.data);
          break;
      }
    };

    ws.onclose = () => {
      connected = false;
      updateStatusUI();
      for (const id of Array.from(remotePlayers.keys())) removeRemotePlayer(id);
      scheduleReconnect();
    };

    ws.onerror = () => {
      try { ws.close(); } catch (_) {}
    };
  }

  function scheduleReconnect() {
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(connect, 3000);
  }

  // --- Eventos de UI ---
  if (ui.btnVoice) {
    ui.btnVoice.addEventListener('click', toggleVoice);
  }
  if (ui.btnChatToggle && ui.chatBox) {
    ui.btnChatToggle.addEventListener('click', () => {
      ui.chatBox.classList.toggle('hidden');
    });
  }
  if (ui.btnCloseChat && ui.chatBox) {
    ui.btnCloseChat.addEventListener('click', () => {
      ui.chatBox.classList.add('hidden');
    });
  }
  function sendChatMessage() {
    if (!ui.chatInput) return;
    const text = ui.chatInput.value.trim();
    if (!text) return;
    ui.chatInput.value = '';
    if (!connected) {
      addChatLine('⚪ Aguardando conexão com o servidor...', 'sys');
      return;
    }
    sendWS({ type: 'chat', text, scope: 'global' });
  }
  if (ui.btnSendChat) ui.btnSendChat.addEventListener('click', sendChatMessage);
  if (ui.chatInput) {
    ui.chatInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') sendChatMessage();
    });
  }
  if (ui.statusPill) {
    ui.statusPill.addEventListener('click', () => {
      const next = window.prompt('Endereço WebSocket do Servidor Brasil RP:', serverUrl);
      if (next && (next.startsWith('ws://') || next.startsWith('wss://'))) {
        serverUrl = next.trim();
        localStorage.setItem(STORAGE_SERVER_KEY, serverUrl);
        if (ws) try { ws.close(); } catch (_) {}
        connect();
      }
    });
  }

  // --- Loop de sincronizacao + telemetria total + volume de voz por proximidade ---
  let sendAccum = 0;
  let pingAccum = 0;
  let telemetryAccum = 0;

  function sendPlayerTelemetry() {
    if (!connected) return;
    const bridge = window.BrasilRPBridge;
    if (!bridge || typeof bridge.getPlayerTelemetry !== 'function') return;
    try {
      const t = bridge.getPlayerTelemetry();
      if (t) sendWS(Object.assign({ type: 'telemetry' }, t));
    } catch (_) {}
  }

  function tick(dt) {
    const bridge = window.BrasilRPBridge;
    if (!bridge || !bridge.player) return;

    // Keep-alive a cada 20s para manter o servidor Render sempre ativo
    pingAccum += dt;
    if (connected && pingAccum >= 20.0) {
      pingAccum = 0;
      sendWS({ type: 'ping', ts: Date.now() });
    }

    // Telemetria completa do jogador (vitalidade, grana, carros, missoes, cidade, FPS) a cada 4s
    telemetryAccum += dt;
    if (connected && telemetryAccum >= 4.0) {
      telemetryAccum = 0;
      sendPlayerTelemetry();
    }

    // 1. Detecta se algum jogador remoto esta falando perto (para suprimir eco acústico)
    let anyRemoteSpeaking = false;
    for (const rp of remotePlayers.values()) {
      if (rp.speaking) { anyRemoteSpeaking = true; break; }
    }

    // Detecta atividade de voz apenas para indicador visual (NUNCA muta track.enabled, que travava o AnalyserNode!)
    if (micEnabled && micAnalyser && micData) {
      if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      micAnalyser.getByteTimeDomainData(micData);
      let sum = 0;
      for (let i = 0; i < micData.length; i++) {
        const v = (micData[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / micData.length);
      if (rms > 0.025) {
        micHoldTimer = 0.35;
        isSpeaking = true;
      } else {
        micHoldTimer = Math.max(0, micHoldTimer - dt);
        isSpeaking = micHoldTimer > 0;
      }
      if (ui.btnVoice) {
        ui.btnVoice.classList.toggle('voice-speaking', isSpeaking);
      }
    }

    const p = bridge.player;
    const px = p.inCar ? p.inCar.pos.x : p.pos.x;
    const py = p.inCar ? p.inCar.pos.y : p.pos.y;
    const pz = p.inCar ? p.inCar.pos.z : p.pos.z;
    const rotY = p.inCar ? (p.inCar.yaw || 0) : ((p.yaw || 0) + Math.PI);
    const shuttleStNow = (window.BrasilAirplanes && window.BrasilAirplanes.getShuttleState) ? window.BrasilAirplanes.getShuttleState() : null;
    const isAboardAirplane = !!(shuttleStNow && shuttleStNow.aboard);
    const speed = isAboardAirplane ? Math.abs(shuttleStNow.speed || 0) : (p.inCar ? Math.abs(p.inCar.speed || 0) : Math.hypot(p.velX || 0, p.velZ || 0));
    const activeCar = bridge.getActivePlayerCar ? bridge.getActivePlayerCar() : null;
    const carType = isAboardAirplane ? 'airplane' : (activeCar ? activeCar.type : (p.inCar ? (p.inCar.templateKey || p.inCar.type || p.inCar.key || '') : ''));
    const carColor = activeCar ? (activeCar.color || '') : '';
    const hasCar = !!(activeCar || p.inCar);

    // 2. Envia posicao, skin, carro (mesmo estacionado!) e estado de voz ~15 Hz
    sendAccum += dt;
    if (connected && sendAccum >= 0.066) {
      sendAccum = 0;
      const statePayload = {
        type: 'state',
        charId: p.charId || 'cool_man',
        weapon: (window.BrasilWeapons && window.BrasilWeapons.getEquippedId) ? window.BrasilWeapons.getEquippedId() : '',
        emote: (window.BrasilUAL2 && window.BrasilUAL2.getActiveClip) ? window.BrasilUAL2.getActiveClip() : '',
        carType,
        carColor,
        hasCar,
        aboardShuttle: isAboardAirplane,
        x: Math.round(px * 100) / 100,
        y: Math.round(py * 100) / 100,
        z: Math.round(pz * 100) / 100,
        rotY: Math.round(rotY * 1000) / 1000,
        speed: Math.round(speed * 10) / 10,
        inCar: !!(p.inCar || ridingPeerId || isAboardAirplane),
        seatId: ridingPeerId ? 'passenger' : ((p.seat && p.seat.id) ? p.seat.id : 'driver'),
        speaking: isSpeaking
      };
      if (activeCar) {
        statePayload.carX = Math.round(activeCar.x * 100) / 100;
        statePayload.carY = Math.round(activeCar.y * 100) / 100;
        statePayload.carZ = Math.round(activeCar.z * 100) / 100;
        statePayload.carRotY = Math.round(activeCar.rotY * 1000) / 1000;
      }
      // Delta Sync (estilo Colyseus): só transmite quando houve mudança real ou heartbeat de 1.2s
      const nowDeltaMs = performance.now();
      const movedDelta =
        Math.abs(statePayload.x - _lastSentDelta.x) > 0.03 ||
        Math.abs(statePayload.y - _lastSentDelta.y) > 0.03 ||
        Math.abs(statePayload.z - _lastSentDelta.z) > 0.03 ||
        Math.abs(statePayload.rotY - _lastSentDelta.rotY) > 0.02 ||
        statePayload.inCar !== _lastSentDelta.inCar ||
        statePayload.speaking !== _lastSentDelta.speaking ||
        (nowDeltaMs - _lastSentDelta.at) > 1200;
      if (movedDelta) {
        _lastSentDelta = {
          x: statePayload.x, y: statePayload.y, z: statePayload.z,
          rotY: statePayload.rotY, inCar: statePayload.inCar,
          speaking: statePayload.speaking, at: nowDeltaMs
        };
        sendWS(statePayload);
      }
    }

    // 3. Interpola avatares (SnapshotInterpolation do geckos.io + fallback lerp) E carros + voz por proximidade
    let snapMap = null;
    if (SI) {
      try {
        const interp = SI.calcInterpolation('x y z r(rad)');
        if (interp && Array.isArray(interp.state)) {
          snapMap = new Map();
          for (let i = 0; i < interp.state.length; i++) {
            snapMap.set(String(interp.state[i].id), interp.state[i]);
          }
        }
      } catch (_) {}
    }
    const lerpK = Math.min(1, dt * 11);
    for (const [id, rp] of remotePlayers.entries()) {
      const sp = snapMap ? snapMap.get(String(id)) : null;
      const gx = (sp && Number.isFinite(sp.x)) ? sp.x : rp.targetX;
      const gy = (sp && Number.isFinite(sp.y)) ? sp.y : rp.targetY;
      const gz = (sp && Number.isFinite(sp.z)) ? sp.z : rp.targetZ;
      const gr = (sp && Number.isFinite(sp.r)) ? sp.r : rp.targetRotY;
      const distJump = Math.hypot(gx - rp.mesh.position.x, gz - rp.mesh.position.z);
      if (distJump > 40) {
        rp.mesh.position.set(gx, gy, gz);
      } else if (sp) {
        rp.mesh.position.set(gx, gy, gz);
      } else {
        rp.mesh.position.x += (gx - rp.mesh.position.x) * lerpK;
        rp.mesh.position.y += (gy - rp.mesh.position.y) * lerpK;
        rp.mesh.position.z += (gz - rp.mesh.position.z) * lerpK;
      }
      let dyaw = gr - rp.mesh.rotation.y;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      rp.mesh.rotation.y += dyaw * Math.min(1, dt * 12);

      // Interpolacao independente do carro remoto (continua estacionado no lugar quando ele desce!)
      if (rp.carRoot && rp.carRoot.visible) {
        const cJump = Math.hypot(rp.targetCarX - rp.carRoot.position.x, rp.targetCarZ - rp.carRoot.position.z);
        if (cJump > 40) {
          rp.carRoot.position.set(rp.targetCarX, rp.targetCarY, rp.targetCarZ);
          rp.carRoot.rotation.y = rp.targetCarRotY;
        } else {
          rp.carRoot.position.x += (rp.targetCarX - rp.carRoot.position.x) * lerpK;
          rp.carRoot.position.y += (rp.targetCarY - rp.carRoot.position.y) * lerpK;
          rp.carRoot.position.z += (rp.targetCarZ - rp.carRoot.position.z) * lerpK;
          let cdyaw = rp.targetCarRotY - rp.carRoot.rotation.y;
          while (cdyaw > Math.PI) cdyaw -= Math.PI * 2;
          while (cdyaw < -Math.PI) cdyaw += Math.PI * 2;
          rp.carRoot.rotation.y += cdyaw * Math.min(1, dt * 12);
        }
      }

      if (rp.inCar) {
        if (rp.carVisual && rp.carVisual.wheels && rp.speed > 0.2) {
          const spin = rp.speed * dt * 2.8;
          for (let wi = 0; wi < rp.carVisual.wheels.length; wi++) {
            rp.carVisual.wheels[wi].rotation.x = (rp.carVisual.wheels[wi].rotation.x + spin) % (Math.PI * 2);
          }
        }
      } else if (rp.charState && bridge.animateRemoteChar) {
        const walking = rp.speed > 0.25;
        const sprinting = rp.speed > 4.2;
        const timeScale = walking ? Math.max(0.65, rp.speed / 3.4) : 1.0;
        bridge.animateRemoteChar(rp.charState, dt * timeScale, walking, sprinting);
      } else if (rp.fallbackParts) {
        const fp = rp.fallbackParts;
        if (rp.speed > 0.4) {
          rp.walkPhase += dt * Math.min(12, rp.speed * 2.4);
          const sw = Math.sin(rp.walkPhase) * 0.55;
          fp.legL.rotation.x = sw; fp.legR.rotation.x = -sw;
          fp.armL.rotation.x = -sw * 0.7; fp.armR.rotation.x = sw * 0.7;
        } else {
          fp.legL.rotation.x *= 0.85; fp.legR.rotation.x *= 0.85;
          fp.armL.rotation.x *= 0.85; fp.armR.rotation.x *= 0.85;
        }
      }

      // Volume de voz por proximidade + ducking anti-eco quando o jogador local fala
      const peer = peers.get(id);
      if (peer && peer.audioEl) {
        const dist = Math.hypot(rp.mesh.position.x - px, rp.mesh.position.z - pz);
        let vol = 0.0;
        if (dist <= VOICE_MIN_DIST) {
          vol = 0.85;
        } else if (dist < VOICE_MAX_DIST) {
          const t = 1 - (dist - VOICE_MIN_DIST) / (VOICE_MAX_DIST - VOICE_MIN_DIST);
          vol = Math.max(0, Math.min(0.85, t * t * 0.85));
        }
        if (micEnabled && isSpeaking) vol *= 0.25;
        peer.audioEl.volume = vol;
      }
    }

    // 4. Se o jogador local esta de carona no carro de outro jogador, acompanha o carro dele em tempo real!
    if (ridingPeerId) {
      const driverRp = remotePlayers.get(ridingPeerId);
      if (!driverRp || !driverRp.carRoot || !driverRp.carRoot.visible) {
        exitRemoteCarRide();
      } else {
        const cy = driverRp.carRoot.rotation.y || 0;
        p.pos.set(
          driverRp.carRoot.position.x + Math.cos(cy) * 0.45,
          driverRp.carRoot.position.y + 0.35,
          driverRp.carRoot.position.z - Math.sin(cy) * 0.45
        );
        p.velX = 0; p.velZ = 0; p.velY = 0;
        p.yaw = cy;
      }
    }

    // 5. Detecta jogador remoto OU carro remoto mais próximo (< 6.5m) para o botão contextual de interação RP/PvP/Carona
    interactCheckAccum += dt;
    if (interactCheckAccum >= 0.22) {
      interactCheckAccum = 0;
      if (ridingPeerId) {
        if (p2pBtnEl) p2pBtnEl.classList.remove('show');
        return;
      }
      let bestRp = null;
      let bestD = Infinity;
      for (const rp of remotePlayers.values()) {
        const dAvatar = Math.hypot(rp.mesh.position.x - px, rp.mesh.position.z - pz);
        const dCar = (rp.carRoot && rp.carRoot.visible)
          ? Math.hypot(rp.carRoot.position.x - px, rp.carRoot.position.z - pz)
          : Infinity;
        const d = Math.min(dAvatar, dCar);
        if (d < bestD) { bestD = d; bestRp = rp; }
      }
      nearestRemote = bestRp;
      nearestRemoteDist = bestD;
      if (bestRp && bestD < 6.5) {
        ensureP2pUI();
        const carHint = (bestRp.carRoot && bestRp.carRoot.visible) ? ' • 🚗 Carona' : '';
        p2pBtnEl.textContent = `🤝 ${bestRp.name} (${bestD.toFixed(0)}m)${carHint}`;
        p2pBtnEl.classList.add('show');
      } else if (p2pBtnEl) {
        p2pBtnEl.classList.remove('show');
      }
    }
  }

  function getRemotePlayers() {
    const arr = [];
    for (const rp of remotePlayers.values()) {
      arr.push({
        id: rp.id,
        name: rp.name,
        x: rp.mesh.position.x,
        y: rp.mesh.position.y,
        z: rp.mesh.position.z,
        inCar: rp.inCar,
        seatId: rp.seatId || 'driver',
        speaking: rp.speaking
      });
    }
    return arr;
  }

  function setMinimized(minimized) {
    sendWS({ type: 'app_state', minimized: !!minimized });
  }

  function sendDeviceInfo(specs) {
    if (!specs) return;
    sendWS({
      type: 'device_info',
      device: specs.device,
      os: specs.os,
      gpu: specs.gpu,
      ramGb: specs.ramGb,
      screen: specs.screen,
      network: specs.network
    });
  }

  function setDeviceId(newId) {
    if (!newId) return;
    deviceId = String(newId);
    if (connected) {
      const dev = window.BrasilDeviceInfo || {};
      sendWS({
        type: 'join',
        name: playerName,
        deviceId,
        device: dev.device || undefined,
        os: dev.os || undefined,
        gpu: dev.gpu || undefined,
        ramGb: dev.ramGb || undefined,
        screen: dev.screen || undefined,
        network: dev.network || undefined
      });
    }
  }

  // --- Sistema de Interação entre Jogadores (Brigas PvP, Doar Dinheiro, Curar, Taser, Carona) ---
  let nearestRemote = null;
  let nearestRemoteDist = Infinity;
  let activeInteractPeerId = null;
  let ridingPeerId = null;
  let interactCheckAccum = 0;
  let lastPvpPunchMs = 0;
  let p2pBtnEl = null;
  let p2pModalEl = null;
  let exitRideBtnEl = null;

  function ensureP2pUI() {
    if (p2pBtnEl && p2pModalEl) return;
    if (!document.getElementById('brpP2pStyles')) {
      const st = document.createElement('style');
      st.id = 'brpP2pStyles';
      st.textContent = `
        .brp-p2p-btn {
          position: fixed;
          left: 50%;
          bottom: calc(92px + env(safe-area-inset-bottom, 0px));
          transform: translateX(-50%);
          z-index: 65;
          display: none;
          align-items: center;
          gap: 7px;
          padding: 9px 16px;
          border-radius: 999px;
          background: rgba(7, 11, 18, 0.92);
          border: 1.5px solid rgba(0, 229, 255, 0.72);
          color: #eef6ff;
          font-family: system-ui, -apple-system, sans-serif;
          font-size: 13px;
          font-weight: 800;
          letter-spacing: 0.3px;
          box-shadow: 0 8px 24px rgba(0,0,0,0.55), 0 0 14px rgba(0,229,255,0.22);
          cursor: pointer;
        }
        .brp-p2p-btn.show { display: inline-flex; }
        .brp-p2p-modal {
          position: fixed;
          inset: 0;
          z-index: 95;
          background: rgba(4, 7, 14, 0.72);
          display: none;
          align-items: center;
          justify-content: center;
          padding: 16px;
        }
        .brp-p2p-modal.open { display: flex; }
        .brp-p2p-card {
          width: min(360px, 94vw);
          background: linear-gradient(180deg, rgba(14, 21, 36, 0.97), rgba(8, 12, 22, 0.98));
          border: 1.5px solid rgba(0, 229, 255, 0.45);
          border-radius: 18px;
          padding: 16px;
          color: #f1f5f9;
          font-family: system-ui, -apple-system, sans-serif;
          box-shadow: 0 20px 50px rgba(0,0,0,0.7);
        }
        .brp-p2p-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
        .brp-p2p-title { font-size: 15px; font-weight: 900; color: #ffd41f; }
        .brp-p2p-sub { font-size: 11.5px; color: #94a3b8; }
        .brp-p2p-close {
          width: 32px; height: 32px; border-radius: 50%;
          border: 1px solid rgba(255,255,255,0.2); background: rgba(255,255,255,0.06);
          color: #fff; font-size: 15px; font-weight: 800; cursor: pointer;
        }
        .brp-p2p-sec { font-size: 11px; font-weight: 800; color: #38bdf8; text-transform: uppercase; letter-spacing: 0.6px; margin: 10px 0 6px; }
        .brp-p2p-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
        .brp-p2p-grid3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
        .brp-p2p-act {
          min-height: 40px; padding: 8px 10px; border-radius: 11px;
          border: 1px solid rgba(255,255,255,0.14); background: rgba(255,255,255,0.06);
          color: #f8fafc; font-size: 12.5px; font-weight: 800; cursor: pointer;
        }
        .brp-p2p-act.green { background: rgba(34,197,94,0.18); border-color: rgba(34,197,94,0.5); color: #86efac; }
        .brp-p2p-act.red { background: rgba(239,68,68,0.18); border-color: rgba(239,68,68,0.5); color: #fca5a5; }
        .brp-p2p-act.amber { background: rgba(245,158,11,0.18); border-color: rgba(245,158,11,0.5); color: #fde68a; }
        .brp-p2p-act.cyan { background: rgba(0,229,255,0.15); border-color: rgba(0,229,255,0.45); color: #67e8f9; }
      `;
      document.head.appendChild(st);
    }

    p2pBtnEl = document.createElement('button');
    p2pBtnEl.type = 'button';
    p2pBtnEl.className = 'brp-p2p-btn';
    p2pBtnEl.addEventListener('click', () => {
      if (nearestRemote) openP2pModal(nearestRemote);
    });
    document.body.appendChild(p2pBtnEl);

    exitRideBtnEl = document.createElement('button');
    exitRideBtnEl.type = 'button';
    exitRideBtnEl.className = 'brp-p2p-btn';
    exitRideBtnEl.style.borderColor = 'rgba(239,68,68,0.85)';
    exitRideBtnEl.style.color = '#fecaca';
    exitRideBtnEl.textContent = '🚪 Sair da Carona';
    exitRideBtnEl.addEventListener('click', exitRemoteCarRide);
    document.body.appendChild(exitRideBtnEl);

    p2pModalEl = document.createElement('div');
    p2pModalEl.className = 'brp-p2p-modal';
    p2pModalEl.innerHTML = `
      <div class="brp-p2p-card">
        <div class="brp-p2p-head">
          <div>
            <div class="brp-p2p-title" id="brpP2pTitle">Jogador</div>
            <div class="brp-p2p-sub" id="brpP2pSub">Interação RP &amp; PvP</div>
          </div>
          <button type="button" class="brp-p2p-close" id="brpP2pClose">✕</button>
        </div>
        <div class="brp-p2p-sec">💸 Doar Dinheiro (PIX RP)</div>
        <div class="brp-p2p-grid3">
          <button type="button" class="brp-p2p-act green" data-p2p="donate" data-amt="500">R$ 500</button>
          <button type="button" class="brp-p2p-act green" data-p2p="donate" data-amt="2000">R$ 2.000</button>
          <button type="button" class="brp-p2p-act green" data-p2p="donate" data-amt="5000">R$ 5.000</button>
        </div>
        <button type="button" class="brp-p2p-act green" style="width:100%;margin-top:6px" data-p2p="donate_custom">💸 Doar Outro Valor...</button>
        <div class="brp-p2p-sec">⚔️ Ações &amp; Combate</div>
        <div class="brp-p2p-grid">
          <button type="button" class="brp-p2p-act red" data-p2p="punch">👊 Dar Soco</button>
          <button type="button" class="brp-p2p-act amber" data-p2p="taser">⚡ Dar Taser</button>
          <button type="button" class="brp-p2p-act cyan" data-p2p="heal">🩹 Curar (+50 HP)</button>
          <button type="button" class="brp-p2p-act" data-p2p="greet">🤝 Cumprimentar</button>
        </div>
        <button type="button" class="brp-p2p-act cyan" style="width:100%;margin-top:8px" data-p2p="enter_ride">🚗 Entrar de Carona no Carro dele</button>
        <button type="button" class="brp-p2p-act" style="width:100%;margin-top:6px" data-p2p="ride">📣 Chamar para Carona</button>
      </div>
    `;
    document.body.appendChild(p2pModalEl);

    p2pModalEl.addEventListener('click', (e) => {
      if (e.target === p2pModalEl || e.target.id === 'brpP2pClose') {
        p2pModalEl.classList.remove('open');
        activeInteractPeerId = null;
        return;
      }
      const btn = e.target.closest('[data-p2p]');
      if (!btn || !activeInteractPeerId) return;
      executeP2pAction(activeInteractPeerId, btn.dataset.p2p, Number(btn.dataset.amt) || 0);
    });
  }

  function openP2pModal(rp) {
    ensureP2pUI();
    activeInteractPeerId = rp.id;
    const tEl = document.getElementById('brpP2pTitle');
    const sEl = document.getElementById('brpP2pSub');
    if (tEl) tEl.textContent = '🤝 ' + rp.name;
    if (sEl) sEl.textContent = `Distância: ${nearestRemoteDist.toFixed(1)}m • Escolha uma ação`;
    p2pModalEl.classList.add('open');
  }

  function executeP2pAction(targetId, action, amount) {
    const br = window.BrasilRPBridge;
    const rp = remotePlayers.get(targetId);
    if (!rp || !br) return;

    if (action === 'donate_custom') {
      const raw = window.prompt(`Quanto deseja doar (R$) para ${rp.name}?`, '1000');
      if (!raw) return;
      amount = Math.round(Number(raw.replace(/[^\d]/g, '')) || 0);
      action = 'donate';
    }

    if (action === 'donate') {
      if (!amount || amount <= 0) { toast('Valor inválido.'); return; }
      const curCash = (br.save && br.save.cash) ? br.save.cash : 0;
      if (curCash < amount) {
        toast(`Saldo insuficiente! Você tem R$ ${curCash.toLocaleString('pt-BR')}.`);
        return;
      }
      br.save.cash -= amount;
      if (br.persistSave) br.persistSave();
      if (br.refreshMoneyUI) br.refreshMoneyUI();
      sendWS({ type: 'p2p_action', to: targetId, action: 'donate', amount });
      p2pModalEl.classList.remove('open');
      return;
    }

    if (action === 'heal') {
      const kits = (br.save && br.save.items && br.save.items.medkit) ? br.save.items.medkit : 0;
      if (kits <= 0) { toast('Você não tem Kit Médico no inventário.'); return; }
      br.save.items.medkit -= 1;
      if (br.persistSave) br.persistSave();
      sendWS({ type: 'p2p_action', to: targetId, action: 'heal', amount: 50 });
      p2pModalEl.classList.remove('open');
      return;
    }

    if (action === 'taser') {
      const hasTaser = (br.save && br.save.items && br.save.items.taser) ? br.save.items.taser : 0;
      if (hasTaser <= 0) { toast('Compre um Taser na loja/equipamentos para usar!'); return; }
      sendWS({ type: 'p2p_action', to: targetId, action: 'taser', amount: 3 });
      p2pModalEl.classList.remove('open');
      return;
    }

    if (action === 'punch') {
      sendWS({ type: 'p2p_action', to: targetId, action: 'punch', damage: 18 });
      p2pModalEl.classList.remove('open');
      return;
    }

    if (action === 'enter_ride') {
      enterRemoteCarRide(rp);
      p2pModalEl.classList.remove('open');
      return;
    }

    if (action === 'greet' || action === 'ride') {
      sendWS({ type: 'p2p_action', to: targetId, action });
      p2pModalEl.classList.remove('open');
    }
  }

  function enterRemoteCarRide(rp) {
    const br = window.BrasilRPBridge;
    if (!rp || !br || !br.player) return;
    if (!rp.carRoot || !rp.carRoot.visible) {
      toast(`${rp.name} não está com um carro por perto.`);
      return;
    }
    ridingPeerId = rp.id;
    if (br.setPassengerRide) br.setPassengerRide(true, rp.name);
    if (p2pBtnEl) p2pBtnEl.classList.remove('show');
    if (exitRideBtnEl) {
      exitRideBtnEl.textContent = `🚪 Sair da Carona (${rp.name})`;
      exitRideBtnEl.classList.add('show');
    }
    sendWS({ type: 'p2p_action', to: rp.id, action: 'ride' });
  }

  function exitRemoteCarRide() {
    if (!ridingPeerId) return;
    const br = window.BrasilRPBridge;
    const rp = remotePlayers.get(ridingPeerId);
    ridingPeerId = null;
    if (exitRideBtnEl) exitRideBtnEl.classList.remove('show');
    if (br && br.player) {
      if (rp && rp.carRoot) {
        const yaw = rp.carRoot.rotation.y || 0;
        br.player.pos.set(
          rp.carRoot.position.x + Math.cos(yaw) * 2.1,
          rp.carRoot.position.y + 0.15,
          rp.carRoot.position.z - Math.sin(yaw) * 2.1
        );
      }
      if (br.setPassengerRide) br.setPassengerRide(false);
    }
  }

  function tryPvpPunch() {
    if (!connected || !nearestRemote || nearestRemoteDist > 3.0) return false;
    const now = performance.now();
    if (now - lastPvpPunchMs < 550) return false;
    lastPvpPunchMs = now;
    sendWS({ type: 'p2p_action', to: nearestRemote.id, action: 'punch', damage: 18 });
    return true;
  }

  function tryPvpShoot(weaponId, weaponName, dmg, range) {
    if (!connected || !window.BrasilRPBridge || !window.BrasilRPBridge.player) return false;
    const p = window.BrasilRPBridge.player;
    const fwdX = -Math.sin(p.yaw || 0);
    const fwdZ = -Math.cos(p.yaw || 0);
    let best = null;
    let bestDist = range || 45;
    for (const rp of remotePlayers.values()) {
      if (!rp || !rp.mesh) continue;
      const dx = rp.mesh.position.x - p.pos.x;
      const dz = rp.mesh.position.z - p.pos.z;
      const proj = dx * fwdX + dz * fwdZ;
      if (proj < 0.5 || proj > bestDist) continue;
      const perp = Math.abs(dx * (-fwdZ) + dz * fwdX);
      if (perp < 1.1 + proj * 0.025) {
        bestDist = proj;
        best = rp;
      }
    }
    if (!best) return false;
    const capped = Math.max(8, Math.min(45, Math.round(dmg || 22)));
    sendWS({ type: 'p2p_action', to: best.id, action: 'punch', damage: capped });
    toast(`🎯 Tiro de ${weaponName || weaponId} acertou ${best.name || 'Jogador'} (-${capped} HP)!`);
    return true;
  }

  function handleP2pEvent(msg) {
    const br = window.BrasilRPBridge;
    const fromName = msg.fromName || 'Jogador';
    if (msg.action === 'donate' && msg.amount > 0) {
      if (br && br.save) {
        br.save.cash = (br.save.cash || 0) + msg.amount;
        if (br.persistSave) br.persistSave();
        if (br.refreshMoneyUI) br.refreshMoneyUI();
        if (br.AudioFX && br.AudioFX.coin) br.AudioFX.coin();
      }
      toast(`💸 ${fromName} te doou R$ ${msg.amount.toLocaleString('pt-BR')}!`);
      addChatLine(`💸 ${fromName} transferiu R$ ${msg.amount.toLocaleString('pt-BR')} para você.`, 'sys');
    } else if (msg.action === 'punch') {
      if (br && typeof br.applyPvpDamage === 'function') {
        const ko = br.applyPvpDamage(msg.damage || 18, fromName, msg.from);
        if (ko && msg.from) {
          sendWS({ type: 'p2p_action', to: msg.from, action: 'ko_reward', amount: 100 });
        }
      }
    } else if (msg.action === 'ko_reward') {
      if (br && br.save) {
        br.save.xp = (br.save.xp || 0) + (msg.amount || 100);
        if (br.persistSave) br.persistSave();
        if (br.AudioFX && br.AudioFX.coin) br.AudioFX.coin();
      }
      toast(`🥊 Você nocauteou ${fromName}! (+${msg.amount || 100} XP)`);
      addChatLine(`🥊 ${fromName} foi nocauteado!`, 'sys');
    } else if (msg.action === 'heal') {
      if (br && typeof br.applyPvpHeal === 'function') br.applyPvpHeal(msg.amount || 50, fromName);
      addChatLine(`🩹 ${fromName} usou um Kit Médico em você.`, 'sys');
    } else if (msg.action === 'taser') {
      if (br && typeof br.applyPvpStun === 'function') br.applyPvpStun(msg.amount || 3, fromName);
      addChatLine(`⚡ ${fromName} te atingiu com um Taser!`, 'sys');
    } else if (msg.action === 'greet') {
      toast(`🤝 ${fromName} te cumprimentou!`);
      addChatLine(`🤝 * ${fromName} acenou e cumprimentou você.`, 'me');
    } else if (msg.action === 'ride') {
      toast(`🚗 ${fromName} chamou para dar carona!`);
      addChatLine(`🚗 ${fromName} enviou um convite de carona.`, 'sys');
    }
  }

  function handleP2pAck(msg) {
    const toName = msg.toName || 'Jogador';
    if (msg.action === 'donate' && msg.amount > 0) {
      toast(`💸 Você doou R$ ${msg.amount.toLocaleString('pt-BR')} para ${toName}!`);
      addChatLine(`💸 Você transferiu R$ ${msg.amount.toLocaleString('pt-BR')} para ${toName}.`, 'sys');
    } else if (msg.action === 'punch') {
      toast(`👊 Você acertou ${toName}!`);
    } else if (msg.action === 'taser') {
      toast(`⚡ Você deu choque de Taser em ${toName}!`);
    } else if (msg.action === 'heal') {
      toast(`🩹 Você curou ${toName} (+50 HP)!`);
    } else if (msg.action === 'greet') {
      toast(`🤝 Você cumprimentou ${toName}!`);
    } else if (msg.action === 'ride') {
      toast(`🚗 Convite de carona enviado para ${toName}!`);
    }
  }

  window.BrasilMP = { tick, connect, toggleVoice, getRemotePlayers, setMinimized, sendDeviceInfo, setDeviceId, fetchLatestPush, sendPlayerTelemetry, tryPvpPunch, tryPvpShoot };
  setTimeout(connect, 900);
  setTimeout(fetchLatestPush, 1500);
  setInterval(fetchLatestPush, 12000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      confirmPendingNativePushRead();
      fetchLatestPush();
      if (!connected) connect();
    }
  });
  window.addEventListener('focus', () => { fetchLatestPush(); });
  setInterval(() => {
    if (!connected) connect();
  }, 15000);
})();
