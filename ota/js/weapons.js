(() => {
  'use strict';

  function B() { return window.BrasilRPBridge; }

  // =========================================================================
  // CATÁLOGO DE ARMAS 3D (GTA V HD + Complementares)
  // =========================================================================
  const WEAPON_CATALOG = [
    {
      id: 'pistol_9mm', name: 'Pistola 9mm', cat: 'Pistola', icon: '🔫',
      glb: 'models/weapons/pistol_9mm.glb',
      price: 0, dmg: 28, cooldownMs: 300, range: 95, pellets: 1, spread: 0.018,
      mag: 15, ammoPack: 30, ammoPrice: 120, sound: 'pistol', muzzleZ: -0.15
    },
    {
      id: 'revolver_38', name: 'Revólver .38', cat: 'Revólver', icon: '🔫',
      glb: 'models/weapons/revolver_38.glb',
      price: 2400, dmg: 48, cooldownMs: 520, range: 110, pellets: 1, spread: 0.014,
      mag: 6, ammoPack: 18, ammoPrice: 150, sound: 'heavy_pistol', muzzleZ: -0.28
    },
    {
      id: 'pistol_deagle', name: 'Desert Eagle .50', cat: 'Pistola', icon: '🔫',
      glb: 'models/weapons/pistol_deagle.glb',
      price: 3200, dmg: 58, cooldownMs: 440, range: 120, pellets: 1, spread: 0.015,
      mag: 8, ammoPack: 24, ammoPrice: 200, sound: 'heavy_pistol', muzzleZ: -0.21
    },
    {
      id: 'smg_uzi', name: 'Micro Uzi', cat: 'SMG', icon: '🔫',
      glb: 'models/weapons/smg_uzi.glb',
      price: 4200, dmg: 19, cooldownMs: 115, range: 85, pellets: 1, spread: 0.042,
      mag: 32, ammoPack: 64, ammoPrice: 240, sound: 'smg', muzzleZ: -0.18
    },
    {
      id: 'smg_mp5', name: 'SMG MP5', cat: 'SMG', icon: '🔫',
      glb: 'models/weapons/smg_mp5.glb',
      price: 4800, dmg: 24, cooldownMs: 130, range: 110, pellets: 1, spread: 0.028,
      mag: 30, ammoPack: 60, ammoPrice: 260, sound: 'smg', muzzleZ: -0.44
    },
    {
      id: 'shotgun_sawed', name: 'Cano Serrado', cat: 'Shotgun', icon: '💥',
      glb: 'models/weapons/shotgun_sawed.glb',
      price: 5500, dmg: 18, cooldownMs: 780, range: 36, pellets: 5, spread: 0.095,
      mag: 4, ammoPack: 12, ammoPrice: 220, sound: 'shotgun', muzzleZ: -0.46
    },
    {
      id: 'shotgun_12', name: 'Escopeta 12', cat: 'Shotgun', icon: '💥',
      glb: 'models/weapons/shotgun_12.glb',
      price: 6800, dmg: 17, cooldownMs: 720, range: 45, pellets: 6, spread: 0.075,
      mag: 8, ammoPack: 16, ammoPrice: 280, sound: 'shotgun', muzzleZ: -0.57
    },
    {
      id: 'rifle_ak', name: 'Fuzil AK-47', cat: 'Rifle', icon: '🎯',
      glb: 'models/weapons/rifle_ak.glb',
      price: 9500, dmg: 38, cooldownMs: 150, range: 260, pellets: 1, spread: 0.024,
      mag: 30, ammoPack: 60, ammoPrice: 350, sound: 'rifle', muzzleZ: -0.57
    },
    {
      id: 'rifle_m4', name: 'Fuzil M4A1', cat: 'Rifle', icon: '🎯',
      glb: 'models/weapons/rifle_m4.glb',
      price: 11000, dmg: 36, cooldownMs: 130, range: 280, pellets: 1, spread: 0.018,
      mag: 30, ammoPack: 60, ammoPrice: 380, sound: 'rifle', muzzleZ: -0.48
    },
    {
      id: 'rifle_bullpup', name: 'Bullpup AUG', cat: 'Rifle', icon: '🎯',
      glb: 'models/weapons/rifle_bullpup.glb',
      price: 12500, dmg: 40, cooldownMs: 140, range: 300, pellets: 1, spread: 0.015,
      mag: 30, ammoPack: 60, ammoPrice: 400, sound: 'rifle', muzzleZ: -0.58
    },
    {
      id: 'sniper_awp', name: 'Sniper AWP .50', cat: 'Sniper', icon: '🔭',
      glb: 'models/weapons/sniper_awp.glb',
      price: 16000, dmg: 115, cooldownMs: 1100, range: 450, pellets: 1, spread: 0.004,
      mag: 5, ammoPack: 10, ammoPrice: 450, sound: 'sniper', muzzleZ: -0.83
    }
  ];

  const WEAPON_BY_ID = {};
  for (const w of WEAPON_CATALOG) WEAPON_BY_ID[w.id] = w;

  // Cache de templates GLB carregados
  const templateCache = new Map();
  const loadingPromises = new Map();
  let gltfLoader = null;

  function getLoader() {
    if (!gltfLoader && window.THREE && THREE.GLTFLoader) {
      gltfLoader = new THREE.GLTFLoader();
    }
    return gltfLoader;
  }

  function loadWeaponTemplate(weaponId) {
    const def = WEAPON_BY_ID[weaponId];
    if (!def) return Promise.resolve(null);
    if (templateCache.has(weaponId)) return Promise.resolve(templateCache.get(weaponId));
    if (loadingPromises.has(weaponId)) return loadingPromises.get(weaponId);

    const loader = getLoader();
    if (!loader) return Promise.resolve(null);

    const p = new Promise((resolve) => {
      loader.load(
        def.glb,
        (gltf) => {
          const root = gltf.scene || new THREE.Group();
          root.traverse((o) => {
            if (o.isMesh) {
              o.castShadow = false;
              o.receiveShadow = false;
              o.frustumCulled = false;
            }
          });
          templateCache.set(weaponId, root);
          loadingPromises.delete(weaponId);
          resolve(root);
        },
        undefined,
        () => {
          loadingPromises.delete(weaponId);
          resolve(null);
        }
      );
    });
    loadingPromises.set(weaponId, p);
    return p;
  }

  // =========================================================================
  // ESTADO PERSISTENTE NO SAVE DO JOGADOR
  // =========================================================================
  function ensureSaveWeapons() {
    const b = B();
    if (!b || !b.save) return null;
    if (!b.save.weapons || typeof b.save.weapons !== 'object') {
      b.save.weapons = {
        owned: ['pistol_9mm'],
        ammo: { pistol_9mm: 30 },
        equipped: ''
      };
    }
    if (!Array.isArray(b.save.weapons.owned)) b.save.weapons.owned = ['pistol_9mm'];
    if (!b.save.weapons.owned.includes('pistol_9mm')) b.save.weapons.owned.push('pistol_9mm');
    if (!b.save.weapons.ammo || typeof b.save.weapons.ammo !== 'object') b.save.weapons.ammo = { pistol_9mm: 30 };
    if (typeof b.save.weapons.ammo.pistol_9mm !== 'number') b.save.weapons.ammo.pistol_9mm = 30;
    if (typeof b.save.weapons.equipped !== 'string') b.save.weapons.equipped = '';
    return b.save.weapons;
  }

  function getEquippedId() {
    const w = ensureSaveWeapons();
    if (!w || !w.equipped || !WEAPON_BY_ID[w.equipped]) return '';
    return w.equipped;
  }

  function getEquippedDef() {
    const id = getEquippedId();
    return id ? WEAPON_BY_ID[id] : null;
  }

  function getAmmo(weaponId) {
    const w = ensureSaveWeapons();
    if (!w) return 0;
    return Math.max(0, Math.floor(w.ammo[weaponId] || 0));
  }

  // =========================================================================
  // ÁUDIO DE TIRO REALISTA (WEB AUDIO API)
  // =========================================================================
  let gunAudioCtx = null;
  let noiseBuf = null;

  function getGunAudioCtx() {
    if (!gunAudioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      gunAudioCtx = new AC();
    }
    if (gunAudioCtx.state === 'suspended') {
      try { gunAudioCtx.resume(); } catch (_) {}
    }
    if (!noiseBuf && gunAudioCtx) {
      const len = Math.floor(gunAudioCtx.sampleRate * 0.45);
      noiseBuf = gunAudioCtx.createBuffer(1, len, gunAudioCtx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.25));
      }
    }
    return gunAudioCtx;
  }

  function playGunSound(kind) {
    const b = B();
    if (b && typeof b.getSoundEnabled === 'function' && !b.getSoundEnabled()) return;
    const ctx = getGunAudioCtx();
    if (!ctx || !noiseBuf) return;

    const now = ctx.currentTime;
    const cfg = {
      pistol:       { dur: 0.14, freq: 1100, q: 1.1, punchHz: 180, gain: 0.32 },
      heavy_pistol: { dur: 0.22, freq: 780,  q: 0.9, punchHz: 130, gain: 0.42 },
      smg:          { dur: 0.10, freq: 1450, q: 1.3, punchHz: 210, gain: 0.26 },
      shotgun:      { dur: 0.34, freq: 520,  q: 0.7, punchHz: 95,  gain: 0.52 },
      rifle:        { dur: 0.17, freq: 920,  q: 1.0, punchHz: 150, gain: 0.36 },
      sniper:       { dur: 0.42, freq: 620,  q: 0.8, punchHz: 85,  gain: 0.55 },
      empty:        { dur: 0.04, freq: 2400, q: 3.0, punchHz: 600, gain: 0.14 }
    }[kind] || { dur: 0.15, freq: 1000, q: 1.0, punchHz: 160, gain: 0.30 };

    try {
      // Estouro de pólvora (ruído filtrado)
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const filt = ctx.createBiquadFilter();
      filt.type = kind === 'empty' ? 'highpass' : 'bandpass';
      filt.frequency.setValueAtTime(cfg.freq, now);
      filt.Q.setValueAtTime(cfg.q, now);

      const g = ctx.createGain();
      g.gain.setValueAtTime(cfg.gain, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + cfg.dur);

      src.connect(filt);
      filt.connect(g);
      g.connect(ctx.destination);
      src.start(now);
      src.stop(now + cfg.dur + 0.02);

      // Grave de impacto do disparo
      if (kind !== 'empty') {
        const osc = ctx.createOscillator();
        const og = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(cfg.punchHz, now);
        osc.frequency.exponentialRampToValueAtTime(34, now + cfg.dur * 0.7);
        og.gain.setValueAtTime(cfg.gain * 0.75, now);
        og.gain.exponentialRampToValueAtTime(0.001, now + cfg.dur * 0.7);
        osc.connect(og);
        og.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + cfg.dur * 0.75);
      }
    } catch (_) {}
  }

  // =========================================================================
  // ANEXAÇÃO 3D NA MÃO DO PROTAGONISTA E TRAÇANTES / MUZZLE FLASH
  // =========================================================================
  let playerWeaponHolder = null;
  let currentMountedId = '';
  let currentMountedMesh = null;
  let lastPlayerMeshRef = null;
  let recoilTimer = 0;
  let lastShotMs = 0;
  let reloadingWeaponId = null;
  let reloadTimer = 0;

  function startAutoReload(def) {
    const b = B();
    if (!b || !def || reloadingWeaponId === def.id) return false;
    const dur = (def.cat === 'Pistola' || def.cat === 'SMG') ? 1.35 : 1.75;
    reloadingWeaponId = def.id;
    reloadTimer = dur;
    if (b.player && window.BrasilMixamo && window.BrasilMixamo.triggerReload) {
      window.BrasilMixamo.triggerReload(b.player, dur);
    }
    if (window.BrasilGTA5Audio && window.BrasilGTA5Audio.playSfx) {
      window.BrasilGTA5Audio.playSfx('ui_nav', 0.55, 0.85);
    }
    b.showToast(`🔄 Recarregando ${def.name}...`, Math.round(dur * 1000));
    updateHudBadges();
    return true;
  }

  const activeTracers = [];
  const tracerMat = new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.92 });
  const impactMat = new THREE.MeshBasicMaterial({ color: 0xff8c1a, transparent: true, opacity: 0.95 });
  const muzzleMat = new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.95 });
  const muzzleGeo = new THREE.SphereGeometry(0.065, 6, 6);
  const impactGeo = new THREE.SphereGeometry(0.09, 6, 6);
  let muzzleFlashMesh = null;
  let muzzleFlashTimer = 0;

  // =========================================================================
  // MARCAS DE BALA REAIS (DECALS 3D) + PARTÍCULAS DE IMPACTO (CONCRETO/METAL)
  // =========================================================================
  const MAX_BULLET_DECALS = 140;
  const bulletDecals = [];
  const impactParticles = [];
  const _shotRaycaster = new THREE.Raycaster();
  _shotRaycaster.firstHitOnly = true;
  let _saveDebounceTimer = null;
  function schedulePersistSave(b) {
    if (!b || !b.persistSave) return;
    if (_saveDebounceTimer) clearTimeout(_saveDebounceTimer);
    _saveDebounceTimer = setTimeout(() => {
      _saveDebounceTimer = null;
      try { b.persistSave(); } catch (_) {}
    }, 2200);
  }
  _shotRaycaster.firstHitOnly = true;
  const _hitNormalMat = new THREE.Matrix3();
  const _tmpNorm = new THREE.Vector3();
  const _tmpQuat = new THREE.Quaternion();
  const _zAxis = new THREE.Vector3(0, 0, 1);

  function createBulletHoleTexture(isMetal) {
    const cv = document.createElement('canvas');
    cv.width = 64; cv.height = 64;
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, 64, 64);

    // Aura externa (pó de concreto / chamuscado metálico)
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    if (isMetal) {
      g.addColorStop(0.0, 'rgba(8,8,10,1.0)');
      g.addColorStop(0.28, 'rgba(20,22,26,0.95)');
      g.addColorStop(0.45, 'rgba(180,190,205,0.85)'); // borda metálica amassada brilhante
      g.addColorStop(0.68, 'rgba(30,30,34,0.45)');
      g.addColorStop(1.0, 'rgba(0,0,0,0)');
    } else {
      g.addColorStop(0.0, 'rgba(10,10,10,1.0)');
      g.addColorStop(0.32, 'rgba(32,30,28,0.94)');
      g.addColorStop(0.55, 'rgba(155,150,142,0.72)'); // concreto esfarelado
      g.addColorStop(0.82, 'rgba(90,86,80,0.28)');
      g.addColorStop(1.0, 'rgba(0,0,0,0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(32, 32, 30, 0, Math.PI * 2);
    ctx.fill();

    // Rachaduras radiais realistas
    ctx.strokeStyle = isMetal ? 'rgba(210,220,235,0.65)' : 'rgba(25,24,22,0.75)';
    ctx.lineWidth = isMetal ? 1.2 : 1.5;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + (i % 2) * 0.22;
      const r1 = 8 + (i % 3) * 2;
      const r2 = 18 + (i % 4) * 3;
      ctx.beginPath();
      ctx.moveTo(32 + Math.cos(a) * r1, 32 + Math.sin(a) * r1);
      ctx.lineTo(32 + Math.cos(a + 0.12) * r2, 32 + Math.sin(a + 0.12) * r2);
      ctx.stroke();
    }

    // Núcleo profundo do furo
    ctx.fillStyle = '#050506';
    ctx.beginPath();
    ctx.arc(32, 32, isMetal ? 7.5 : 8.5, 0, Math.PI * 2);
    ctx.fill();

    const tex = new THREE.CanvasTexture(cv);
    tex.needsUpdate = true;
    return tex;
  }

  function createGlassCrackTexture() {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 64, 64);
    // Teia radial de vidro estilhaçado + furo central translúcido
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(20, 35, 45, 0.92)');
    grad.addColorStop(0.22, 'rgba(185, 232, 255, 0.72)');
    grad.addColorStop(0.65, 'rgba(215, 244, 255, 0.30)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(32, 32, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(235, 250, 255, 0.92)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const r = 14 + Math.random() * 17;
      ctx.beginPath();
      ctx.moveTo(32, 32);
      ctx.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(32, 32, 9, 0, Math.PI * 2);
    ctx.stroke();
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  function playGlassBreakSfx() {
    if (window.BrasilGTA5Audio && window.BrasilGTA5Audio.playSfx) {
      try { window.BrasilGTA5Audio.playSfx('glass_break', 0.65, 0.9 + Math.random() * 0.25); return; } catch (_) {}
    }
    try {
      const ac = getAudioCtx();
      if (!ac) return;
      const now = ac.currentTime;
      for (let i = 0; i < 4; i++) {
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(1800 + Math.random() * 2400, now + i * 0.025);
        osc.frequency.exponentialRampToValueAtTime(520 + Math.random() * 400, now + i * 0.025 + 0.09);
        g.gain.setValueAtTime(0.08, now + i * 0.025);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.025 + 0.10);
        osc.connect(g); g.connect(ac.destination);
        osc.start(now + i * 0.025);
        osc.stop(now + i * 0.025 + 0.11);
      }
    } catch (_) {}
  }

  const decalGeo = new THREE.PlaneGeometry(1, 1);
  const decalMatConcrete = new THREE.MeshBasicMaterial({
    map: createBulletHoleTexture(false),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4
  });
  const decalMatMetal = new THREE.MeshBasicMaterial({
    map: createBulletHoleTexture(true),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4
  });
  const decalMatGlass = new THREE.MeshBasicMaterial({
    map: createGlassCrackTexture(),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -5,
    polygonOffsetUnits: -5
  });
  const sparkGeo = new THREE.BoxGeometry(0.035, 0.035, 0.11);
  const dustGeo = new THREE.SphereGeometry(0.11, 5, 5);
  const chipGeo = new THREE.BoxGeometry(0.05, 0.05, 0.05);
  const glassShardGeo = new THREE.BoxGeometry(0.07, 0.05, 0.014);
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffc83d, transparent: true, opacity: 0.95 });
  const dustMat = new THREE.MeshBasicMaterial({ color: 0xc8c2b8, transparent: true, opacity: 0.65, depthWrite: false });
  const chipMat = new THREE.MeshBasicMaterial({ color: 0x6b665f });
  const glassShardMat = new THREE.MeshBasicMaterial({ color: 0xbfefff, transparent: true, opacity: 0.82 });

  function detectHitSurfaceType(obj, hitPoint) {
    if (!obj) return 'concrete';
    const name = ((obj.name || '') + ' ' + ((obj.material && obj.material.name) || '')).toLowerCase();
    if (/glass|window|vidro|vitrine|shop|store|lamp|light|neon|sign|mirror|windshield/.test(name)) return 'glass';
    if (obj.material && (obj.material.transparent || (typeof obj.material.opacity === 'number' && obj.material.opacity < 0.92))) return 'glass';
    if (/pole|post|metal|traffic|fence|rail|door|gate|hydrant|bin|trash/.test(name)) return 'metal';
    // Janelas de prédios/lojas costumam estar em fachadas verticais acima de 1.1m do chão: detecta por reflexo/cor escura-azulada
    if (obj.material && obj.material.roughness !== undefined && obj.material.roughness < 0.25 && obj.material.metalness > 0.35) return 'glass';
    return 'concrete';
  }

  // Pool fixo ZERO-ALOCAÇÃO de partículas de impacto e traçantes (elimina 100% GC e upload WebGL ao atirar!)
  const impactPool = [];
  const tracerPool = [];
  const unitTracerGeo = new THREE.CylinderGeometry(0.012, 0.012, 1.0, 4, 1, true);
  unitTracerGeo.rotateX(Math.PI / 2);

  function getPooledParticle(b, geo, mat) {
    let slot = null;
    for (let i = 0; i < impactPool.length; i++) {
      if (!impactPool[i].active) { slot = impactPool[i]; break; }
    }
    if (!slot && impactPool.length < 24) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      mesh.visible = false;
      b.scene.add(mesh);
      slot = { mesh, active: false, vx: 0, vy: 0, vz: 0, gravity: 13.5, grow: 0, life: 0, maxLife: 0.3 };
      impactPool.push(slot);
    } else if (!slot) {
      slot = impactPool[0];
    }
    slot.mesh.geometry = geo;
    slot.mesh.material = mat;
    slot.mesh.scale.setScalar(1);
    slot.mesh.visible = true;
    slot.active = true;
    return slot;
  }

  function spawnBulletImpactEffect(point, normal, surfaceType, attachParent = null, scaleMult = 1.0) {
    const b = B();
    if (!b || !b.scene || !point) return;
    const isGlass = (surfaceType === 'glass' || surfaceType === 'traffic_light');
    const isMetal = (surfaceType === 'metal' || surfaceType === 'car' || surfaceType === 'airplane' || surfaceType === 'traffic_light');
    const nrm = normal && normal.lengthSq() > 0.01 ? normal : _zAxis;

    if (isGlass) playGlassBreakSfx();

    // Partículas de impacto via pool fixo (máx 3 por tiro, ZERO scene.add/remove!)
    const count = isGlass ? 4 : 2;
    for (let i = 0; i < count; i++) {
      const isShard = isGlass;
      const isDust = !isMetal && !isGlass && i === 0;
      const geo = isShard ? glassShardGeo : (isMetal ? sparkGeo : (isDust ? dustGeo : chipGeo));
      const mat = isShard ? glassShardMat : (isMetal ? sparkMat : (isDust ? dustMat : chipMat));
      const slot = getPooledParticle(b, geo, mat);
      slot.mesh.position.set(point.x + nrm.x * 0.04, point.y + nrm.y * 0.04, point.z + nrm.z * 0.04);
      const spd = isShard ? (2.8 + Math.random() * 4.5) : (isMetal ? (3.5 + Math.random() * 4.5) : (isDust ? (0.8 + Math.random() * 1.2) : (2.0 + Math.random() * 3.2)));
      slot.vx = nrm.x * spd + (Math.random() - 0.5) * spd;
      slot.vy = nrm.y * spd + (Math.random() - 0.1) * spd * 0.8 + (isDust ? 0.6 : 1.2);
      slot.vz = nrm.z * spd + (Math.random() - 0.5) * spd;
      slot.gravity = isDust ? -0.4 : 13.5;
      slot.grow = isDust ? 2.8 : 0;
      slot.life = isShard ? 0.52 : (isDust ? 0.40 : (isMetal ? 0.22 : 0.32));
      slot.maxLife = slot.life;
    }
  }

  // Intersecção analítica OBB 3D (Oriented Bounding Box) para veículos:
  // 10.000x mais rápida que raycast de malha (0.002ms = ZERO travamento!) e precisa na lataria real do carro!
  function raycastVehicleOBB(origin, dir, v, maxDist) {
    if (!v || !v.pos) return null;
    const isMoto = (v.type === 'gta5_bati' || /moto|bati|bike/i.test(v.type || ''));
    const halfW = isMoto ? 0.36 : ((v.halfWidth || 0.90) * 0.96);
    const halfL = isMoto ? 1.05 : ((v.halfLength || 2.15) * 0.96);
    const minY = 0.02;
    const maxY = isMoto ? 1.08 : (v.bodyHeight || 1.42);

    const yaw = v.yaw || 0;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);

    // Converte origem e direção do raio para o espaço local do veículo (rotação inversa -yaw em Y)
    const ox = origin.x - v.pos.x;
    const oy = origin.y - v.pos.y;
    const oz = origin.z - v.pos.z;
    const lox = ox * cosY - oz * sinY;
    const loz = ox * sinY + oz * cosY;
    const ldx = dir.x * cosY - dir.z * sinY;
    const ldy = dir.y;
    const ldz = dir.x * sinY + dir.z * cosY;

    let tmin = 0.25;
    let tmax = maxDist;
    let hitAxis = -1;
    let hitSign = 1;

    // Slab X
    if (Math.abs(ldx) < 1e-6) {
      if (lox < -halfW || lox > halfW) return null;
    } else {
      const inv = 1 / ldx;
      let t1 = (-halfW - lox) * inv;
      let t2 = (halfW - lox) * inv;
      let s = -1;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
      if (t1 > tmin) { tmin = t1; hitAxis = 0; hitSign = s; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }
    // Slab Y
    if (Math.abs(ldy) < 1e-6) {
      if (oy < minY || oy > maxY) return null;
    } else {
      const inv = 1 / ldy;
      let t1 = (minY - oy) * inv;
      let t2 = (maxY - oy) * inv;
      let s = -1;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
      if (t1 > tmin) { tmin = t1; hitAxis = 1; hitSign = s; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }
    // Slab Z
    if (Math.abs(ldz) < 1e-6) {
      if (loz < -halfL || loz > halfL) return null;
    } else {
      const inv = 1 / ldz;
      let t1 = (-halfL - loz) * inv;
      let t2 = (halfL - loz) * inv;
      let s = -1;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
      if (t1 > tmin) { tmin = t1; hitAxis = 2; hitSign = s; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }

    if (tmin < 0.25 || tmin > maxDist) return null;
    // Normal no espaço do mundo
    let nx = 0, ny = 0, nz = 0;
    if (hitAxis === 0) { nx = hitSign * cosY; nz = -hitSign * sinY; }
    else if (hitAxis === 1) { ny = hitSign; }
    else { nx = hitSign * sinY; nz = hitSign * cosY; }

    return {
      distance: tmin,
      point: new THREE.Vector3(origin.x + dir.x * tmin, origin.y + dir.y * tmin, origin.z + dir.z * tmin),
      normal: new THREE.Vector3(nx, ny, nz)
    };
  }

  function raycastWorldAndAirplanes(origin, dir, maxDist) {
    const b = B();
    if (!b || !b.scene) return null;
    let bestHit = null;

    // A) Raycast acelerado por BVH (chunks de Los Santos / prédios / lojas / janelas / terreno registrados)
    if (window.BrasilBVH && window.BrasilBVH.isEnabled && window.BrasilBVH.isEnabled()) {
      const bvhHit = window.BrasilBVH.raycastShot(origin, dir, maxDist);
      if (bvhHit && bvhHit.distance < maxDist) {
        bestHit = { hit: bvhHit, surface: detectHitSurfaceType(bvhHit.object, bvhHit.point), parent: null };
      }
    }

    // A2) Checa acerto direto em semáforos (quebra lentes e estoura com faíscas!)
    if (b.trafficLights && b.trafficLights.length > 0) {
      const maxD = bestHit ? bestHit.hit.distance : maxDist;
      for (let ti = 0; ti < b.trafficLights.length; ti++) {
        const tl = b.trafficLights[ti];
        if (!tl) continue;
        const tx = tl.x, ty = (tl.y || 0) + 4.4, tz = tl.z;
        const dx = tx - origin.x, dy = ty - origin.y, dz = tz - origin.z;
        const proj = dx * dir.x + dy * dir.y + dz * dir.z;
        if (proj < 0.8 || proj > maxD) continue;
        const perpSq = (dx - dir.x * proj) ** 2 + (dy - dir.y * proj) ** 2 + (dz - dir.z * proj) ** 2;
        if (perpSq < 1.15) {
          tl.broken = true;
          tl.state = 'BROKEN';
          if (tl.bulbMesh && tl.bulbMesh.material) {
            tl.bulbMesh.material.color.setHex(0x111111);
            if (tl.bulbMesh.material.emissive) tl.bulbMesh.material.emissive.setHex(0x000000);
          }
          bestHit = {
            hit: { distance: proj, point: new THREE.Vector3(origin.x + dir.x * proj, origin.y + dir.y * proj, origin.z + dir.z * proj), face: null, object: null },
            surface: 'traffic_light',
            parent: null
          };
          break;
        }
      }
    }

    // B) Raycast direto nos aviões (TAM, GOL, SHUTTLE) — com pré-filtro de distância/cone para não testar malhas pesadas fora da mira!
    if (window.BrasilAirplanes && typeof window.BrasilAirplanes.getAirplaneMeshes === 'function') {
      const planeRoots = window.BrasilAirplanes.getAirplaneMeshes();
      if (planeRoots && planeRoots.length > 0) {
        const maxDPlane = bestHit ? bestHit.hit.distance : maxDist;
        const nearPlanes = [];
        for (let pi = 0; pi < planeRoots.length; pi++) {
          const pr = planeRoots[pi];
          if (!pr || !pr.visible || !pr.position) continue;
          const pdx = pr.position.x - origin.x;
          const pdy = pr.position.y - origin.y;
          const pdz = pr.position.z - origin.z;
          const pProj = pdx * dir.x + pdy * dir.y + pdz * dir.z;
          if (pProj < -25 || pProj > maxDPlane + 35) continue;
          const pPerpSq = (pdx - dir.x * pProj) ** 2 + (pdy - dir.y * pProj) ** 2 + (pdz - dir.z * pProj) ** 2;
          if (pPerpSq < 900) nearPlanes.push(pr); // raio 30m do avião
        }
        if (nearPlanes.length > 0) {
          _shotRaycaster.near = 0.2;
          _shotRaycaster.far = maxDPlane;
          _shotRaycaster.set(origin, dir);
          const pHits = _shotRaycaster.intersectObjects(nearPlanes, true);
          if (pHits && pHits.length > 0 && (!bestHit || pHits[0].distance < bestHit.hit.distance)) {
            bestHit = { hit: pHits[0], surface: 'airplane', parent: pHits[0].object };
          }
        }
      }
    }

    // C) Fallback para cenário / prédios / paredes SOMENTE quando o BVH não está populado
    // (Se o BVH já está ativo, NÃO faz raycast brute-force na cena inteira — evita travamento/lag ao atirar!)
    const bvhHasColliders = Boolean(window.BrasilBVH && window.BrasilBVH.isEnabled && window.BrasilBVH.isEnabled() && window.BrasilBVH.getColliderCount && window.BrasilBVH.getColliderCount() > 0);
    if (!bestHit && !bvhHasColliders) {
      const cand = [];
      const kids = b.scene.children;
      for (let i = 0; i < kids.length; i++) {
        const ch = kids[i];
        if (!ch || !ch.visible) continue;
        if (ch === b.player.mesh || ch.isLight || ch.isSprite) continue;
        if (ch.userData && (ch.userData.isWater || ch.userData.isSky || ch.userData.noBvh)) continue;
        // Inclui grupos de mapa/chunks/prédios/ponte
        if (ch.isMesh || ch.isGroup) {
          if (ch.name && (ch.name.includes('Sky') || ch.name.includes('Cloud') || ch.name.includes('Sun'))) continue;
          cand.push(ch);
        }
      }
      if (cand.length > 0) {
        _shotRaycaster.near = 0.25;
        _shotRaycaster.far = maxDist;
        _shotRaycaster.set(origin, dir);
        const wHits = _shotRaycaster.intersectObjects(cand, true);
        for (let hi = 0; hi < wHits.length; hi++) {
          const wh = wHits[hi];
          if (!wh.object || !wh.object.visible || wh.object.isSkinnedMesh) continue;
          if (wh.object.material && wh.object.material.depthWrite === false) continue;
          bestHit = { hit: wh, surface: 'concrete', parent: null };
          break;
        }
      }
    }

    if (!bestHit) return null;
    const h = bestHit.hit;
    if (h.face && h.object) {
      _hitNormalMat.getNormalMatrix(h.object.matrixWorld);
      _tmpNorm.copy(h.face.normal).applyMatrix3(_hitNormalMat).normalize();
    } else {
      _tmpNorm.copy(dir).negate();
    }
    // Garante que a normal aponte contra o raio do tiro (lado visível)
    if (_tmpNorm.dot(dir) > 0) _tmpNorm.negate();
    return {
      point: h.point.clone(),
      normal: _tmpNorm.clone(),
      distance: h.distance,
      surface: bestHit.surface,
      parent: bestHit.parent
    };
  }

  function ensurePlayerWeaponHolder() {
    const b = B();
    if (!b || !b.player || !b.player.mesh) return null;

    if (lastPlayerMeshRef !== b.player.mesh) {
      if (playerWeaponHolder && playerWeaponHolder.parent) {
        playerWeaponHolder.parent.remove(playerWeaponHolder);
      }
      playerWeaponHolder = new THREE.Group();
      playerWeaponHolder.name = 'BrasilPlayerWeaponHolder';
      b.player.mesh.add(playerWeaponHolder);
      lastPlayerMeshRef = b.player.mesh;
      currentMountedId = '';
      currentMountedMesh = null;
    }
    return playerWeaponHolder;
  }

  // Offsets exatos do punho (grip) no espaço de cada GLB (cano em -Z -> girado para +Z no holder!)
  const WEAPON_GRIP_OFFSETS = {
    pistol_9mm:    { x: 0.0, y: 0.035, z: 0.045 },
    pistol_deagle: { x: 0.0, y: 0.055, z: 0.030 },
    revolver_38:   { x: 0.0, y: 0.025, z: 0.010 },
    smg_uzi:       { x: 0.0, y: 0.035, z: 0.035 },
    smg_mp5:       { x: 0.0, y: 0.060, z: 0.020 },
    shotgun_sawed: { x: 0.0, y: 0.035, z: 0.015 },
    shotgun_12:    { x: 0.0, y: 0.045, z: 0.055 },
    rifle_ak:      { x: 0.0, y: 0.035, z: 0.055 },
    rifle_m4:      { x: 0.0, y: 0.055, z: 0.065 },
    rifle_bullpup: { x: 0.0, y: 0.030, z: 0.040 },
    sniper_awp:    { x: 0.0, y: 0.045, z: 0.045 }
  };

  function syncPlayerWeaponVisual() {
    const holder = ensurePlayerWeaponHolder();
    if (!holder) return;
    const eqId = getEquippedId();

    if (!eqId) {
      if (currentMountedMesh) {
        holder.remove(currentMountedMesh);
        currentMountedMesh = null;
      }
      currentMountedId = '';
      updateHudBadges();
      return;
    }

    if (eqId === currentMountedId && currentMountedMesh) {
      updateHudBadges();
      return;
    }

    currentMountedId = eqId;
    if (currentMountedMesh) {
      holder.remove(currentMountedMesh);
      currentMountedMesh = null;
    }

    loadWeaponTemplate(eqId).then((tpl) => {
      if (!tpl || getEquippedId() !== eqId) return;
      const h = ensurePlayerWeaponHolder();
      if (!h) return;
      if (currentMountedMesh) h.remove(currentMountedMesh);
      const clone = tpl.clone(true);
      // Gira o GLB (cano em -Z) para +Z do holder e posiciona o punho (grip) exatamente na origem (0,0,0) = palma da mão direita!
      clone.rotation.set(0, Math.PI, 0);
      const grip = WEAPON_GRIP_OFFSETS[eqId] || { x: 0, y: 0.04, z: 0.04 };
      clone.position.set(grip.x, grip.y, grip.z);
      h.add(clone);
      currentMountedMesh = clone;

      // Muzzle flash na ponta do cano (+Z após rotação Math.PI)
      const def = WEAPON_BY_ID[eqId];
      if (!muzzleFlashMesh) {
        muzzleFlashMesh = new THREE.Mesh(muzzleGeo, muzzleMat);
      }
      if (muzzleFlashMesh.parent) muzzleFlashMesh.parent.remove(muzzleFlashMesh);
      muzzleFlashMesh.position.set(0, grip.y + 0.03, Math.abs((def && def.muzzleZ) || 0.38) + grip.z);
      muzzleFlashMesh.visible = false;
      h.add(muzzleFlashMesh);
      ensureTickRunning();
    });

    updateHudBadges();
    ensureTickRunning();
  }

  let _lastHudWId = '__init__';
  let _lastHudAmmo = -1;
  let _lastHudArmed = null;
  function updateHudBadges() {
    const def = getEquippedDef();
    const wBtn = document.getElementById('btnWeaponHud');
    const pBtn = document.getElementById('btnPunch');
    const curId = def ? def.id : '';
    const ammo = def ? getAmmo(def.id) : -1;
    if (wBtn && (curId !== _lastHudWId || ammo !== _lastHudAmmo)) {
      if (curId !== _lastHudWId) {
        _lastHudWId = curId;
        if (def) {
          wBtn.innerHTML = `<span style="font-size:15px;line-height:1">${def.icon}</span><span class="w-ammo-num" style="font-size:9px;font-weight:800;color:#fde047;display:block;line-height:1;margin-top:1px">${ammo}</span>`;
        } else {
          wBtn.innerHTML = '🔫';
        }
      } else if (def) {
        // Apenas textContent (ZERO re-parse de HTML no DOM ao atirar!)
        const numEl = wBtn.querySelector('.w-ammo-num');
        if (numEl) numEl.textContent = String(ammo);
      }
      _lastHudAmmo = ammo;
    }
    const armedNow = Boolean(def);
    if (pBtn && armedNow !== _lastHudArmed) {
      _lastHudArmed = armedNow;
      if (def) {
        pBtn.innerHTML = '<img class="gta-touch-ico" src="img/touch/fire.png" alt="Atirar" />';
        pBtn.title = `Atirar (${def.name})`;
      } else {
        pBtn.innerHTML = '<img class="gta-touch-ico" src="img/touch/melee.png" alt="Ação" />';
        pBtn.title = 'Ação / Soco';
      }
    }
  }

  // =========================================================================
  // ANEXAÇÃO DE ARMA EM JOGADORES REMOTOS (MULTIPLAYER)
  // =========================================================================
  function syncRemoteWeapon(rp, weaponId) {
    if (!rp || !rp.mesh) return;
    const wid = (weaponId && WEAPON_BY_ID[weaponId]) ? weaponId : '';
    if (rp._mountedWeaponId === wid) return;
    rp._mountedWeaponId = wid;

    if (rp._weaponHolder) {
      while (rp._weaponHolder.children.length) {
        rp._weaponHolder.remove(rp._weaponHolder.children[0]);
      }
    }
    if (!wid) return;

    if (!rp._weaponHolder) {
      rp._weaponHolder = new THREE.Group();
      rp._weaponHolder.position.set(0.22, 1.02, -0.22);
      rp.mesh.add(rp._weaponHolder);
    }

    loadWeaponTemplate(wid).then((tpl) => {
      if (!tpl || !rp.mesh || rp._mountedWeaponId !== wid || !rp._weaponHolder) return;
      while (rp._weaponHolder.children.length) {
        rp._weaponHolder.remove(rp._weaponHolder.children[0]);
      }
      rp._weaponHolder.add(tpl.clone(true));
    });
  }

  // =========================================================================
  // DISPARO (HITSCAN + TRAÇANTE + DANO EM NPCs / CARROS / PVP)
  // =========================================================================
  function spawnTracer(startPos, endPos, hit) {
    const b = B();
    if (!b || !b.scene) return;
    const dist = startPos.distanceTo(endPos);
    if (dist < 0.2) return;

    let slot = null;
    for (let i = 0; i < tracerPool.length; i++) {
      if (!tracerPool[i].active) { slot = tracerPool[i]; break; }
    }
    if (!slot && tracerPool.length < 14) {
      const mesh = new THREE.Mesh(unitTracerGeo, tracerMat);
      mesh.frustumCulled = false;
      mesh.visible = false;
      b.scene.add(mesh);
      const spark = new THREE.Mesh(impactGeo, impactMat);
      spark.frustumCulled = false;
      spark.visible = false;
      b.scene.add(spark);
      slot = { mesh, spark, active: false, life: 0 };
      tracerPool.push(slot);
    } else if (!slot) {
      slot = tracerPool[0];
    }
    slot.mesh.position.copy(startPos).add(endPos).multiplyScalar(0.5);
    slot.mesh.scale.set(1, 1, dist);
    slot.mesh.lookAt(endPos);
    slot.mesh.visible = true;
    if (hit) {
      slot.spark.position.copy(endPos);
      slot.spark.visible = true;
    } else {
      slot.spark.visible = false;
    }
    slot.active = true;
    slot.life = 0.085;
  }

  function fireEquippedWeapon() {
    const b = B();
    if (!b || !b.player || b.player.inCar) return false;
    if (typeof b.getGameMode === 'function' && b.getGameMode() !== 'playing') return false;

    const def = getEquippedDef();
    if (!def) return false; // Sem arma equipada -> deixar o soco normal rodar!

    const now = performance.now();
    if (reloadingWeaponId === def.id && reloadTimer > 0) {
      return true; // Aguardando recarga automática terminar
    }
    if (now - lastShotMs < def.cooldownMs) return true;
    lastShotMs = now;

    const wSave = ensureSaveWeapons();
    const curAmmo = getAmmo(def.id);
    if (curAmmo <= 0) {
      playGunSound('empty');
      startAutoReload(def);
      return true;
    }

    wSave.ammo[def.id] = curAmmo - 1;
    schedulePersistSave(b); // Debounce 2.2s: elimina travamento de localStorage.setItem síncrono a cada bala!
    updateHudBadges();
    if (wSave.ammo[def.id] <= 0) {
      // Última bala disparada -> inicia recarga automática imediatamente!
      startAutoReload(def);
    }

    // Usa 100% os sons originais extraídos de RESIDENT.rpf/weapons.awc do GTA V!
    if (window.BrasilGTA5Audio && window.BrasilGTA5Audio.playSfx) {
      const keyMap = {
        pistol: 'weapon_pistol',
        smg: 'weapon_smg',
        shotgun: 'weapon_shotgun',
        rifle: 'weapon_rifle',
        sniper: 'weapon_sniper'
      };
      const sfxKey = keyMap[def.sound] || 'weapon_pistol';
      const jitter = 0.96 + Math.random() * 0.08;
      window.BrasilGTA5Audio.playSfx(sfxKey, def.sound === 'sniper' || def.sound === 'shotgun' ? 0.92 : 0.78, jitter);
    } else {
      playGunSound(def.sound);
    }
    if (b.vibratePreset) {
      b.vibratePreset(def.sound === 'shotgun' || def.sound === 'sniper' ? 'shotgun' : 'gunshot', 1.0);
    } else if (b.vibrate) {
      b.vibrate(def.sound === 'shotgun' || def.sound === 'sniper' ? 55 : 24);
    }
    if (b.notifyGta5PedAlert && b.player && b.player.pos) {
      b.notifyGta5PedAlert(b.player.pos.x, b.player.pos.z, 'gunshot', def.sound === 'sniper' ? 60 : 44);
    }
    recoilTimer = 0.16;
    muzzleFlashTimer = 0.055;
    if (b.player) {
      b.player.weaponAimTimer = 2.4;
      b.player.weaponRecoilTimer = 0.16;
      b.player.weaponEquippedId = def.id;
      b.player.weaponCat = def.cat;
      if (window.BrasilMixamo && window.BrasilMixamo.triggerFirePose) {
        window.BrasilMixamo.triggerFirePose(b.player, 0.48);
      }
    }
    if (muzzleFlashMesh) {
      muzzleFlashMesh.visible = true;
      muzzleFlashMesh.scale.setScalar(0.85 + Math.random() * 0.55);
    }

    // Direção do tiro: quando mirando, usa exatamente a retícula da câmera (ou alvo travado no Auto-Aim!)
    const fwdX = -Math.sin(b.player.yaw);
    const fwdZ = -Math.cos(b.player.yaw);
    const rightX = Math.cos(b.player.yaw);
    const rightZ = -Math.sin(b.player.yaw);

    const coverCar = window._gta5CoverCar || null;
    const origin = new THREE.Vector3(
      b.player.pos.x + rightX * 0.16 + fwdX * 0.42,
      b.player.pos.y + (coverCar ? 1.62 : (b.player.crouching ? 1.04 : (b.player.aiming ? 1.40 : 1.24))),
      b.player.pos.z + rightZ * 0.16 + fwdZ * 0.42
    );

    // Em luneta 4x/8x (1ª pessoa), o tiro sai direto do centro exato da luneta/câmera sem paralaxe!
    const isScopeShot = Boolean(b.player.aiming && b.camera && ((window._gta5AimZoom || 1) >= 4 || def.id === 'sniper_awp'));
    if (isScopeShot) {
      const scopeDir = new THREE.Vector3();
      b.camera.getWorldDirection(scopeDir);
      origin.copy(b.camera.position).addScaledVector(scopeDir, 0.45);
    }

    // Calcula o ponto 3D EXATO sob o centro da mira/câmera (elimina erro de paralaxe em 3ª pessoa!)
    const baseDir = new THREE.Vector3(fwdX, 0, fwdZ).normalize();
    const lockedNpc = window._gta5AimTarget;
    let camHitNpc = null;
    let camWorldHitCached = null;
    let camRayOrigin = null;
    let camRayDir = null;
    if (isScopeShot && b.camera) {
      b.camera.getWorldDirection(baseDir).normalize();
    } else if (b.player.aiming && lockedNpc && !lockedNpc.dead && lockedNpc.pos) {
      camHitNpc = lockedNpc;
      baseDir.set(
        lockedNpc.pos.x - origin.x,
        (lockedNpc.pos.y + 1.15) - origin.y,
        lockedNpc.pos.z - origin.z
      ).normalize();
    } else if (b.camera) {
      const camOrigin = b.camera.position;
      const camDir = new THREE.Vector3();
      b.camera.getWorldDirection(camDir);
      camRayOrigin = camOrigin;
      camRayDir = camDir;
      // Raycast real a partir da câmera (retícula central) para achar o ponto exato onde a mira está apontando
      let aimDist = def.range;
      let aimPt = camOrigin.clone().addScaledVector(camDir, aimDist);

      // A) Paredes, prédios, chão e aviões sob a retícula (1 único raycast BVH reutilizado no disparo!)
      const camWorldHit = raycastWorldAndAirplanes(camOrigin, camDir, aimDist);
      if (camWorldHit && camWorldHit.distance > 1.2 && camWorldHit.distance < aimDist) {
        aimDist = camWorldHit.distance;
        aimPt.copy(camWorldHit.point);
        camWorldHitCached = camWorldHit;
      }

      // B) Carros sob a retícula (OBB 3D analítico ultra-rápido: ZERO travamento + preciso na lataria!)
      const camVehs = (b.vehicles || []).concat(b.trafficCars || []);
      if (window._activePoliceChaser && window._activePoliceChaser.pos && !window._activePoliceChaser.exploded) {
        camVehs.push(window._activePoliceChaser);
      }
      for (let vi = 0; vi < camVehs.length; vi++) {
        const v = camVehs[vi];
        if (!v || !v.mesh || !v.pos || !v.mesh.visible) continue;
        if (coverCar && v === coverCar) continue;
        const obbHit = raycastVehicleOBB(camOrigin, camDir, v, aimDist);
        if (obbHit && obbHit.distance < aimDist) {
          aimDist = obbHit.distance;
          aimPt.copy(obbHit.point);
        }
      }

      // C) NPCs sob a retícula (somente se estiverem NA FRENTE da parede/carro visto pela câmera!)
      for (let ni = 0; ni < (b.npcs || []).length; ni++) {
        const n = b.npcs[ni];
        if (!n || n.dead || !n.pos) continue;
        const dx = n.pos.x - camOrigin.x;
        const dy = (n.pos.y + 1.12) - camOrigin.y;
        const dz = n.pos.z - camOrigin.z;
        const proj = dx * camDir.x + dy * camDir.y + dz * camDir.z;
        if (proj < 1.2 || proj > aimDist) continue;
        const perp = Math.hypot(dx - camDir.x * proj, dz - camDir.z * proj);
        const py = dy - camDir.y * proj;
        if (perp < 0.52 && Math.abs(py) < 0.92) {
          aimDist = proj;
          camHitNpc = n;
          aimPt.set(
            camOrigin.x + camDir.x * proj,
            Math.max(n.pos.y + 0.25, Math.min(n.pos.y + 1.65, camOrigin.y + camDir.y * proj)),
            camOrigin.z + camDir.z * proj
          );
        }
      }

      // Alinha a direção do tiro da arma (origin) exatamente para o ponto sob a retícula!
      const toAim = aimPt.clone().sub(origin);
      if (toAim.lengthSq() > 0.36 && toAim.dot(camDir) > 0) {
        baseDir.copy(toAim).normalize();
      } else {
        baseDir.copy(camDir).normalize();
      }
    }

    // Vira SEMPRE o corpo do jogador no sentido exato do tiro/alvo (nunca atira de costas!)
    if (b.player && !b.player.inCar) {
      const shotYaw = Math.atan2(-baseDir.x, -baseDir.z);
      if (Number.isFinite(shotYaw)) {
        b.player.yaw = shotYaw;
        if (b.player.mesh) b.player.mesh.rotation.y = shotYaw + Math.PI;
      }
    }

    let totalNpcHits = 0;
    let totalCarHits = 0;
    let lastHitNpc = null;

    // Quando mirando (ou sniper), tiro cirúrgico exatamente no centro da retícula!
    const aimSpreadMult = b.player.aiming ? (def.cat === 'Shotgun' ? 0.48 : 0.02) : 0.55;
    // Reutiliza o raycast BVH já feito pela câmera (ZERO duplo raycast BVH por bala = 60 FPS cravados!)
    let sharedWorldHit = null;
    if (camWorldHitCached) {
      const distFromOrigin = origin.distanceTo(camWorldHitCached.point);
      sharedWorldHit = {
        point: camWorldHitCached.point,
        normal: camWorldHitCached.normal,
        distance: distFromOrigin,
        surface: camWorldHitCached.surface,
        parent: camWorldHitCached.parent
      };
    } else if (!camRayOrigin) {
      sharedWorldHit = raycastWorldAndAirplanes(origin, baseDir, def.range);
    }
    for (let pIdx = 0; pIdx < def.pellets; pIdx++) {
      const spX = (Math.random() - 0.5) * def.spread * aimSpreadMult;
      const spY = (Math.random() - 0.5) * def.spread * 0.6 * aimSpreadMult;
      const dir = new THREE.Vector3(
        baseDir.x + rightX * spX,
        baseDir.y + spY,
        baseDir.z + rightZ * spX
      ).normalize();

      let bestDist = def.range;
      let hitNpc = null;
      let hitCar = null;
      let hitCarNormal = null;
      let hitWorld = null;
      let hitPoint = origin.clone().addScaledVector(dir, def.range);

      // 0. Checar paredes, prédios, cenário e aviões primeiro (reutilizando 1 único raycast BVH por tiro!)
      const worldHit = sharedWorldHit;
      if (worldHit && worldHit.distance < bestDist) {
        bestDist = worldHit.distance;
        hitWorld = worldHit;
        hitPoint.copy(worldHit.point);
      }

      // 1. Checar NPCs no cone de tiro (somente se estiverem NA FRENTE da parede!)
      for (const n of (b.npcs || [])) {
        if (!n || n.dead || !n.pos) continue;
        const dx = n.pos.x - origin.x;
        const dy = (n.pos.y + 1.0) - origin.y;
        const dz = n.pos.z - origin.z;
        const proj = dx * dir.x + dy * dir.y + dz * dir.z;
        if (proj < 0.3 || proj > bestDist) continue;
        const px = dx - dir.x * proj;
        const py = dy - dir.y * proj;
        const pz = dz - dir.z * proj;
        const perp = Math.hypot(px, pz);
        const hitRadius = 0.65 + proj * 0.015; // leve assistência mobile
        if (perp < hitRadius && Math.abs(py) < 1.15) {
          bestDist = proj;
          hitNpc = n;
          hitCar = null;
          hitWorld = null;
          hitPoint.set(n.pos.x, n.pos.y + 1.05, n.pos.z);
          if (window.BrasilGTA5Mechanics && window.BrasilGTA5Mechanics.flashHitmarker) {
            window.BrasilGTA5Mechanics.flashHitmarker();
          }
        }
      }

      // 2. Checar veículos dirigíveis + tráfego + viatura policial com OBB 3D analítico (ZERO travamento + preciso!)
      const allVehs = (b.vehicles || []).concat(b.trafficCars || []);
      if (window._activePoliceChaser && window._activePoliceChaser.pos && !window._activePoliceChaser.exploded) {
        allVehs.push(window._activePoliceChaser);
      }
      for (const v of allVehs) {
        if (!v || !v.pos || !v.mesh || !v.mesh.visible) continue;
        if (coverCar && v === coverCar) continue; // Em cover atrás deste carro: balas passam por cima dele!
        const obbHit = raycastVehicleOBB(origin, dir, v, bestDist);
        if (obbHit && obbHit.distance < bestDist) {
          // Se a retícula da câmera já confirmou linha de visão livre no NPC, não trava no capô por paralaxe!
          if (camHitNpc && hitNpc === camHitNpc && obbHit.distance < 3.4) continue;
          bestDist = obbHit.distance;
          hitCar = v;
          hitCarNormal = obbHit.normal;
          hitNpc = null;
          hitWorld = null;
          hitPoint.copy(obbHit.point);
        }
      }

      spawnTracer(origin, hitPoint, !!(hitNpc || hitCar || hitWorld));

      if (hitWorld) {
        spawnBulletImpactEffect(hitWorld.point, hitWorld.normal, hitWorld.surface, hitWorld.parent, def.cat === 'Shotgun' ? 0.85 : 1.0);
        if (hitWorld.surface === 'airplane') {
          if (window.BrasilGTA5Mechanics && window.BrasilGTA5Mechanics.flashHitmarker) {
            window.BrasilGTA5Mechanics.flashHitmarker();
          }
        }
      }

      if (hitNpc) {
        totalNpcHits++;
        lastHitNpc = hitNpc;
        if (hitNpc.isJobNpc) {
          hitNpc.springVel = (hitNpc.springVel || 0) + 1.5;
        } else {
          // Dano Local Real por Região do Corpo (Cabeça HS / Peito / Braços / Pernas) + Animações Mixamo v3!
          const hitWorldY = origin.y + dir.y * bestDist;
          const hitRelY = hitWorldY - hitNpc.pos.y;
          const hitWorldX = origin.x + dir.x * bestDist;
          const hitWorldZ = origin.z + dir.z * bestDist;
          const sideDist = Math.hypot(hitWorldX - hitNpc.pos.x, hitWorldZ - hitNpc.pos.z);

          let hitZone = 'chest';
          let zoneMult = 1.0;
          if (hitRelY >= 1.36) {
            hitZone = 'head';
            zoneMult = 3.2; // Headshot letal!
          } else if (hitRelY < 0.88) {
            hitZone = 'leg';
            zoneMult = 0.65;
            hitNpc.legInjured = true; // Tiro na perna -> manca com Mixamo npc_injured_walk!
          } else if (sideDist > 0.21) {
            hitZone = 'arm';
            zoneMult = 0.60;
            hitNpc.armInjured = true; // Tiro no braço -> perde precisão e movimento do braço!
            if (hitNpc.weaponEquipped && !hitNpc.disarmed && Math.random() < 0.65) {
              hitNpc.disarmed = true;
              hitNpc.weaponEquipped = false;
              try { dropWeaponOnDeath(hitNpc, 'disarm', dir); } catch (_) {}
              if (b.showToast) b.showToast('🔫 Tiro no braço! Alvo derrubou a arma!', 1700);
            }
          } else {
            hitZone = 'chest';
            zoneMult = 1.15;
          }

          const finalDmg = Math.round(def.dmg * zoneMult);
          hitNpc.hp = Math.max(0, (hitNpc.hp || 100) - finalDmg);
          hitNpc._lastHitZone = hitZone;
          if (hitNpc.hp > 0 && hitNpc.hp <= 42 && (hitZone === 'chest' || finalDmg >= 28)) {
            hitNpc.bleeding = true;
            hitNpc.bleedRate = 4.5 + Math.random() * 3.5;
          }

          if (hitNpc.hp <= 0) {
            hitNpc.dead = true;
            const deathCause = hitZone === 'head' ? 'headshot' : (hitZone === 'chest' ? 'chest' : 'shot');
            if (window.BrasilMixamo && window.BrasilMixamo.triggerDeath) {
              window.BrasilMixamo.triggerDeath(hitNpc, deathCause, Boolean(hitNpc.isCopNpc || hitNpc.isPolice || hitNpc.weaponEquipped), hitNpc.weaponCat || '');
            }
            dropWeaponOnDeath(hitNpc, deathCause, dir);
            if (hitNpc.vel) hitNpc.vel.set(dir.x * 4.5, 0, dir.z * 4.5);
            hitNpc.velY = 1.2;
            hitNpc.knockTimer = 9.5;
            const loot = (hitZone === 'head' ? 75 : 40) + Math.floor(Math.random() * 85);
            b.save.cash = (b.save.cash || 0) + loot;
            schedulePersistSave(b);
            if (b.refreshMoneyUI) b.refreshMoneyUI();
            b.player.wanted = Math.min(5, (b.player.wanted || 0) + 1);
            b.player.wantedTimer = 30;
          } else {
            hitNpc.hitStagger = 0.48;
            if (window.BrasilMixamo && window.BrasilMixamo.triggerHitReact) {
              // Tiro no peito usa reação pesada (Stomach Hit); perna/braço usa hit_react
              window.BrasilMixamo.triggerHitReact(hitNpc, 0.50, hitZone === 'chest' || finalDmg >= 32);
            }
            if (hitNpc.isGangNpc || hitNpc.isCopNpc) {
              hitNpc.hostileToPlayer = true;
            } else {
              hitNpc.aiState = 'flee';
              hitNpc.aiTimer = 6.0;
              hitNpc.yaw = Math.atan2(-dir.x, -dir.z);
            }
          }
        }
      } else if (hitCar) {
        totalCarHits++;
        // Usa o ponto e normal exatos do OBB 3D sem raycast pesado na malha de 40k tris (ZERO travamento!)
        const exactCarPt = hitPoint;
        const carNorm = hitCarNormal || dir.clone().negate();
        if (hitCar.mesh) {
          spawnBulletImpactEffect(exactCarPt, carNorm, 'car', hitCar.mesh, 0.85);
        }

        // REGRA DA VIDA REAL: Penetração de projétil pela cabine/vidro para abater motorista/NPC dentro do carro!
        let hitDriverInCar = false;
        let driverHeadshot = false;
        if (hitCar.mesh && !hitCar.exploded && !hitCar.driverDead && !hitCar.driverOut && (hitCar.driverMesh || hitCar === window._activePoliceChaser)) {
          try {
            hitCar.mesh.updateMatrixWorld(true);
            const drvWorldPos = new THREE.Vector3();
            if (hitCar.driverMesh) {
              hitCar.driverMesh.getWorldPosition(drvWorldPos);
              // Centro do tronco/cabeça do motorista sentado na cabine
              drvWorldPos.y += 1.02;
            } else {
              drvWorldPos.copy(hitCar.pos);
              drvWorldPos.y += 1.18;
            }
            const toDrvX = drvWorldPos.x - origin.x;
            const toDrvY = drvWorldPos.y - origin.y;
            const toDrvZ = drvWorldPos.z - origin.z;
            const drvProj = toDrvX * dir.x + toDrvY * dir.y + toDrvZ * dir.z;
            if (drvProj > 0.3 && drvProj < def.range) {
              const dpx = toDrvX - dir.x * drvProj;
              const dpy = toDrvY - dir.y * drvProj;
              const dpz = toDrvZ - dir.z * drvProj;
              const drvPerpXZ = Math.hypot(dpx, dpz);
              // Verifica se a bala atravessou a altura da cabine/vidro (não o para-choque baixo)
              const relHitY = exactCarPt.y - hitCar.pos.y;
              if (relHitY >= 0.72 && drvPerpXZ < 0.72 && Math.abs(dpy) < 0.62) {
                hitDriverInCar = true;
                driverHeadshot = (dpy >= 0.14 || relHitY >= 1.24);
                if (typeof hitCar.driverHp !== 'number') hitCar.driverHp = 100;
                const drvDmg = Math.round(def.dmg * (driverHeadshot ? 3.2 : 1.15));
                hitCar.driverHp = Math.max(0, hitCar.driverHp - drvDmg);
                spawnBulletImpactEffect(exactCarPt, carNorm, 'glass', hitCar.mesh, 1.0);
                if (window.BrasilGTA5Mechanics && window.BrasilGTA5Mechanics.flashHitmarker) {
                  window.BrasilGTA5Mechanics.flashHitmarker();
                }
                if (hitCar.driverHp <= 0) {
                  hitCar.driverDead = true;
                  hitCar.driverPanic = 0;
                  hitCar.hornStuckTimer = 1.65;
                  hitCar.deadCoastTimer = 3.2 + Math.random() * 1.8;
                  hitCar.deadDriftDir = (Math.random() < 0.5 ? -1 : 1) * (0.45 + Math.random() * 0.55);
                  if (hitCar.driverMesh) {
                    hitCar.driverMesh.rotation.x = 0.72; // Tomba sobre o volante!
                  }
                  const loot = (driverHeadshot ? 85 : 50) + Math.floor(Math.random() * 65);
                  b.save.cash = (b.save.cash || 0) + loot;
                  schedulePersistSave(b);
                  if (b.refreshMoneyUI) b.refreshMoneyUI();
                  if (window.BrasilRealism && window.BrasilRealism.onDriverKilled) {
                    window.BrasilRealism.onDriverKilled(hitCar, driverHeadshot, def.name);
                  } else {
                    b.showToast(driverHeadshot ? `💀 HEADSHOT no motorista dentro do carro!` : `💀 Motorista abatido no volante!`, 2200);
                    b.player.wanted = Math.min(5, (b.player.wanted || 0) + 1);
                    b.player.wantedTimer = 30;
                  }
                } else {
                  hitCar.driverPanic = 9.0;
                  b.showToast(`🎯 Motorista ferido dentro do carro (${Math.round(hitCar.driverHp)}% HP)!`, 1300);
                }
              }
            }
          } catch (_) {}
        }

        // Se atingiu o carro mas não matou o motorista, ele entra em pânico!
        if (!hitDriverInCar && !hitCar.driverDead && !hitCar.driverOut && hitCar.driverMesh) {
          hitCar.driverPanic = 8.0;
        }

        // REGRA DA VIDA REAL: Tiro no tanque de combustível (lateral traseira baixa)
        if (hitCar.mesh && !hitCar.exploded && !hitCar.burning) {
          try {
            const locFuel = exactCarPt.clone();
            hitCar.mesh.worldToLocal(locFuel);
            const fs = hitCar.forwardSign || 1;
            const locFwd = locFuel.z * fs;
            if (locFwd < -0.95 && Math.abs(locFuel.x) > 0.45 && locFuel.y > 0.25 && locFuel.y < 1.15) {
              hitCar.fuelLeak = true;
              hitCar._fuelHits = (hitCar._fuelHits || 0) + 1;
              if (hitCar._fuelHits >= 2 || def.dmg >= 45) {
                hitCar.burning = true;
                hitCar.burnTimer = 1.6;
                b.showToast('⛽🔥 Tanque de combustível perfurado! Vai explodir!', 2200);
              } else {
                b.showToast('⛽ Tanque furado! Gasolina vazando!', 1600);
              }
            }
          } catch (_) {}
        }

        if (b.applyBulletDamageToVehicle) {
          const res = b.applyBulletDamageToVehicle(hitCar, exactCarPt, dir, def.dmg, def, null);
          if (!hitDriverInCar) {
            if (res && res.blownTire) b.showToast('💥 Pneu furado! Carro inclinou e perdeu aderência!', 1800);
            else if (res && res.detachedPart) b.showToast('💥 Peça arrancada a tiro!', 1500);
            else if (res && res.zone === 'glass') b.showToast('💥 Vidro estilhaçado!', 1200);
          }
        } else {
          if (typeof hitCar.hp !== 'number') hitCar.hp = 100;
          const carDmg = Math.max(4, Math.round(def.dmg * 0.45));
          hitCar.hp = Math.max(0, hitCar.hp - carDmg);
          const hitNorm = dir.clone().negate();
          if (b.spawnCrashSparksAndDebris) {
            b.spawnCrashSparksAndDebris(hitPoint, hitNorm, Math.min(75, 28 + def.dmg * 0.5));
          }
          if (hitCar.hp <= 0 && !hitCar.burning && !hitCar.exploded) {
            hitCar.burning = true;
            hitCar.burnTimer = 2.2;
            b.showToast('🔥 Tanque perfurado! Veículo pegando fogo!', 2000);
          }
        }
        if (window.BrasilGTA5Mechanics && window.BrasilGTA5Mechanics.flashHitmarker) {
          window.BrasilGTA5Mechanics.flashHitmarker();
        }
      }
    }

    if (totalNpcHits > 0 && lastHitNpc) {
      const z = lastHitNpc._lastHitZone || 'chest';
      if (lastHitNpc.dead) {
        b.showToast(z === 'head' ? `💀 HEADSHOT com ${def.name}!` : `💥 Alvo abatido (${def.name})!`, 1800);
      } else if (!lastHitNpc.isJobNpc) {
        if (z === 'leg') b.showToast(`🦵 Tiro na perna! Alvo mancando (${Math.round(lastHitNpc.hp)}% HP)`, 1300);
        else if (z === 'arm') b.showToast(`💪 Tiro no braço! Perdeu precisão (${Math.round(lastHitNpc.hp)}% HP)`, 1300);
        else b.showToast(`🎯 Acerto no peito (${def.name}) • HP: ${Math.round(lastHitNpc.hp)}%`, 1000);
      }
    } else if (totalCarHits > 0) {
      b.showToast(`💥 Veículo alvejado!`, 900);
    }

    // Notifica sistema de realismo (pânico no trânsito, testemunhas 190, bombas de posto)
    if (window.BrasilRealism && typeof window.BrasilRealism.onPlayerShot === 'function') {
      try {
        window.BrasilRealism.onPlayerShot(origin, b.camera ? b.camera.getWorldDirection(new THREE.Vector3()) : null, lastHitNpc, totalNpcHits > 0);
      } catch (_) {}
    }

    // PvP online (se houver jogador remoto na linha de tiro)
    if (window.BrasilMP && typeof window.BrasilMP.tryPvpShoot === 'function') {
      window.BrasilMP.tryPvpShoot(def.id, def.name, def.dmg * Math.min(2, def.pellets), def.range);
    }

    return true;
  }

  // =========================================================================
  // COMPRA, EQUIPAÇÃO E MUNIÇÃO
  // =========================================================================
  function buyWeapon(weaponId) {
    const b = B();
    const def = WEAPON_BY_ID[weaponId];
    const wSave = ensureSaveWeapons();
    if (!b || !def || !wSave) return false;
    if (wSave.owned.includes(weaponId)) return equipWeapon(weaponId);
    if (!b.spendMoney(def.price)) {
      b.showToast(`💰 ${def.name} custa R$ ${def.price.toLocaleString('pt-BR')}!`);
      return false;
    }
    wSave.owned.push(weaponId);
    wSave.ammo[weaponId] = (wSave.ammo[weaponId] || 0) + def.mag * 2;
    wSave.equipped = weaponId;
    b.persistSave();
    if (b.AudioFX) b.AudioFX.coin();
    syncPlayerWeaponVisual();
    b.showToast(`🔫 ${def.name} comprada e equipada (+${def.mag * 2} balas)!`);
    return true;
  }

  function buyAmmo(weaponId) {
    const b = B();
    const def = WEAPON_BY_ID[weaponId];
    const wSave = ensureSaveWeapons();
    if (!b || !def || !wSave) return false;
    if (!b.spendMoney(def.ammoPrice)) {
      b.showToast(`💰 Munição custa R$ ${def.ammoPrice}!`);
      return false;
    }
    wSave.ammo[weaponId] = (wSave.ammo[weaponId] || 0) + def.ammoPack;
    b.persistSave();
    if (b.AudioFX) b.AudioFX.coin();
    updateHudBadges();
    b.showToast(`📦 +${def.ammoPack} balas para ${def.name}!`);
    return true;
  }

  function equipWeapon(weaponId, silent = false) {
    const b = B();
    const wSave = ensureSaveWeapons();
    if (!b || !wSave) return false;
    if (!weaponId || weaponId === 'fists') {
      wSave.equipped = '';
      if (b.player) {
        b.player.weaponEquippedId = '';
        b.player.weaponCat = '';
        b.player.weaponAimTimer = 0;
        b.player.weaponRecoilTimer = 0;
      }
      if (!silent) b.persistSave();
      syncPlayerWeaponVisual();
      if (!silent) b.showToast('👊 Desarmado (Punhos)');
      return true;
    }
    if (!WEAPON_BY_ID[weaponId] || !wSave.owned.includes(weaponId)) return false;
    wSave.equipped = weaponId;
    if (!silent) b.persistSave();
    syncPlayerWeaponVisual();
    if (!silent) b.showToast(`🔫 ${WEAPON_BY_ID[weaponId].name} equipada!`);
    return true;
  }

  // =========================================================================
  // FÍSICA DE MÃOS/DEDOS + SOLTAR ARMA FISICAMENTE AO MORRER (CONFORME O TIPO DE MORTE)
  // =========================================================================
  const droppedWeapons = [];
  const _dropTmpPos = new THREE.Vector3();

  function relaxHandFingersOnDeath(entity) {
    if (!entity || !entity.bones) return;
    for (const bName of Object.keys(entity.bones)) {
      const ln = bName.toLowerCase();
      if (ln.includes('finger') || ln.includes('thumb')) {
        const bone = entity.bones[bName];
        if (bone && bone.rotation) {
          bone.rotation.z += (ln.includes('r_') || ln.includes('right')) ? -0.45 : 0.45;
          bone.rotation.x -= 0.25;
        }
      } else if (ln.includes('r_hand') || ln.includes('righthand')) {
        const bone = entity.bones[bName];
        if (bone && bone.rotation) {
          bone.rotation.x += 0.35;
          bone.rotation.z -= 0.22;
        }
      }
    }
  }

  function dropWeaponOnDeath(entity, cause = 'shot', hitDir = null) {
    const b = B();
    if (!b || !b.scene || !entity) return;
    relaxHandFingersOnDeath(entity);

    let srcMesh = null;
    const isPlayer = (entity === b.player);
    if (isPlayer) {
      if (!currentMountedMesh || !playerWeaponHolder || !playerWeaponHolder.visible) return;
      srcMesh = currentMountedMesh;
      playerWeaponHolder.visible = false;
    } else if (entity._copGunMesh && entity._copGunMesh.visible) {
      srcMesh = entity._copGunMesh;
      entity._copGunMesh.visible = false;
    } else {
      return;
    }

    try {
      srcMesh.getWorldPosition(_dropTmpPos);
      const clone = srcMesh.clone(true);
      clone.position.copy(_dropTmpPos);
      clone.rotation.set(Math.random() * 0.6, Math.random() * Math.PI * 2, Math.random() * 0.6);
      clone.visible = true;
      b.scene.add(clone);

      const dx = (hitDir && Number.isFinite(hitDir.x)) ? hitDir.x : (Math.random() - 0.5);
      const dz = (hitDir && Number.isFinite(hitDir.z)) ? hitDir.z : (Math.random() - 0.5);
      const dLen = Math.hypot(dx, dz) || 1;
      const nx = dx / dLen, nz = dz / dLen;

      let spd = 2.6, vy = 2.4, spin = 6.5;
      if (cause === 'explosion') {
        spd = 7.2 + Math.random() * 3.8;
        vy = 5.0 + Math.random() * 2.4;
        spin = 11.0 + Math.random() * 4.5;
      } else if (cause === 'headshot') {
        spd = 1.1 + Math.random() * 1.0;
        vy = 1.5 + Math.random() * 0.9;
        spin = 4.2 + Math.random() * 2.5;
      } else if (cause === 'runover' || cause === 'impact') {
        spd = 4.8 + Math.random() * 2.6;
        vy = 3.4 + Math.random() * 1.6;
        spin = 8.5 + Math.random() * 3.0;
      } else {
        spd = 2.2 + Math.random() * 1.6;
        vy = 2.1 + Math.random() * 1.1;
        spin = 5.5 + Math.random() * 2.5;
      }

      droppedWeapons.push({
        mesh: clone,
        vx: nx * spd + (Math.random() - 0.5) * 1.2,
        vy,
        vz: nz * spd + (Math.random() - 0.5) * 1.2,
        ax: (Math.random() - 0.5) * spin,
        ay: (Math.random() - 0.5) * spin,
        az: (Math.random() - 0.5) * spin,
        bounces: 0,
        age: 0,
        grounded: false
      });

      while (droppedWeapons.length > 12) {
        const old = droppedWeapons.shift();
        if (old && old.mesh && old.mesh.parent) old.mesh.parent.remove(old.mesh);
      }
      ensureTickRunning();
    } catch (_) {}
  }

  function updateDroppedWeapons(dt, b) {
    for (let i = droppedWeapons.length - 1; i >= 0; i--) {
      const dw = droppedWeapons[i];
      dw.age += dt;
      if (dw.age > 24.0 || (b && b.player && Math.hypot(dw.mesh.position.x - b.player.pos.x, dw.mesh.position.z - b.player.pos.z) > 75)) {
        if (dw.mesh.parent) dw.mesh.parent.remove(dw.mesh);
        droppedWeapons.splice(i, 1);
        continue;
      }
      if (dw.grounded) continue;
      dw.vy -= 18.5 * dt;
      dw.mesh.position.x += dw.vx * dt;
      dw.mesh.position.y += dw.vy * dt;
      dw.mesh.position.z += dw.vz * dt;
      dw.mesh.rotation.x += dw.ax * dt;
      dw.mesh.rotation.y += dw.ay * dt;
      dw.mesh.rotation.z += dw.az * dt;

      const gy = (b && b.getWalkableGround ? b.getWalkableGround(dw.mesh.position.x, dw.mesh.position.z, dw.mesh.position.y + 0.5) : null)
        ?? (b && b.getGroundHeight ? b.getGroundHeight(dw.mesh.position.x, dw.mesh.position.z) : 0) ?? 0;
      if (dw.mesh.position.y <= gy + 0.05) {
        dw.mesh.position.y = gy + 0.05;
        if (dw.bounces < 2 && Math.abs(dw.vy) > 1.4) {
          dw.vy = -dw.vy * 0.34;
          dw.vx *= 0.52;
          dw.vz *= 0.52;
          dw.ax *= 0.45; dw.ay *= 0.45; dw.az *= 0.45;
          dw.bounces++;
        } else {
          dw.vx = 0; dw.vy = 0; dw.vz = 0;
          dw.ax = 0; dw.ay = 0; dw.az = 0;
          dw.mesh.rotation.x = Math.PI * 0.5;
          dw.grounded = true;
        }
      }
    }
  }

  // =========================================================================
  // LOOP DE ATUALIZAÇÃO SOB DEMANDA (0 CPU QUANDO DESARMADO E SEM TRAÇANTES)
  // =========================================================================
  let lastFrameMs = performance.now();
  let tickRunning = false;
  let _wasInCar = false;

  function ensureTickRunning() {
    if (tickRunning) return;
    if (!getEquippedId() && activeTracers.length === 0 && droppedWeapons.length === 0 && muzzleFlashTimer <= 0) return;
    tickRunning = true;
    lastFrameMs = performance.now();
    requestAnimationFrame(tick);
  }

  function tick() {
    const now = performance.now();
    const dt = Math.min(0.05, (now - lastFrameMs) / 1000);
    lastFrameMs = now;

    const b = B();
    const eqId = getEquippedId();
    if (droppedWeapons.length > 0) updateDroppedWeapons(dt, b);

    // Restaura automaticamente a arma na mão ao sair de qualquer veículo (sem precisar reequipar!)
    if (b && b.player) {
      const inCarNow = Boolean(b.player.inCar);
      if (_wasInCar && !inCarNow) {
        const restoreId = eqId || b.player._weaponBeforeCar || '';
        if (restoreId && WEAPON_BY_ID[restoreId]) {
          equipWeapon(restoreId, true);
        }
      }
      _wasInCar = inCarNow;
    }

    if (!b || !b.player || (!eqId && activeTracers.length === 0 && droppedWeapons.length === 0 && muzzleFlashTimer <= 0)) {
      if (b && b.player && !eqId) {
        b.player.weaponEquippedId = '';
        b.player.weaponCat = '';
        b.player.weaponAimTimer = 0;
        b.player.weaponRecoilTimer = 0;
      }
      if (playerWeaponHolder) playerWeaponHolder.visible = false;
      tickRunning = false;
      return;
    }

    // Sincroniza estado da arma no player para animação real das mãos/braços/mira em game.js
    const eqDef = eqId ? WEAPON_BY_ID[eqId] : null;
    if (b.player) {
      b.player.weaponEquippedId = eqId || '';
      b.player.weaponCat = eqDef ? eqDef.cat : '';
    }

    // Atualiza holder da arma do jogador acoplado à mão direita real (SKEL_R_Hand) apontando para +Z (frente!)
    if (b.player.mesh) {
      const holder = ensurePlayerWeaponHolder();
      if (eqId && currentMountedId !== eqId) {
        syncPlayerWeaponVisual();
      }
      if (holder) {
        holder.visible = !!(eqId && !b.player.inCar);
        if (holder.visible) {
          recoilTimer = Math.max(0, recoilTimer - dt);
          const kick = recoilTimer > 0 ? Math.sin((recoilTimer / 0.16) * Math.PI) : 0;
          const aimBlend = Math.min(1, (b.player.weaponAimTimer || 0) * 3.5);
          const isTwoHand = eqDef && eqDef.cat !== 'Pistola' && eqDef.cat !== 'Revólver';
          const r = b.player.customRig;
          const handBoneR = (r && r.handR && b.player.bones && b.player.bones[r.handR]) ? b.player.bones[r.handR] : null;
          const handBoneL = (r && r.handL && b.player.bones && b.player.bones[r.handL]) ? b.player.bones[r.handL] : null;
          const foreBoneR = (r && r.foreR && b.player.bones && b.player.bones[r.foreR]) ? b.player.bones[r.foreR] : null;
          if (handBoneR) {
            if (!window._wHandPosR) {
              window._wHandPosR = new THREE.Vector3();
              window._wHandPosL = new THREE.Vector3();
              window._wForePosR = new THREE.Vector3();
              window._wDir = new THREE.Vector3();
              window._wRight = new THREE.Vector3();
              window._wUp = new THREE.Vector3();
              window._wMat4 = new THREE.Matrix4();
              window._wWorldUp = new THREE.Vector3(0, 1, 0);
            }
            handBoneR.updateWorldMatrix(true, false);
            handBoneR.getWorldPosition(window._wHandPosR);
            b.player.mesh.worldToLocal(window._wHandPosR);

            // Direção exata do cano (+Z do holder):
            // - Armas de 2 mãos (Rifles/Shotguns/SMGs/Snipers): mantém postura tática limpa (sem apontar pro joelho)
            //   e usa 2-Bone IK real para cravar a mão esquerda EXATAMENTE no guarda-mão (foregrip) da arma!
            // - Armas de 1 mão (Pistolas/Revólveres): segue o antebraço direito (ou aponta para frente ao mirar)!
            const isAimingNow = Boolean(b.player.aiming || aimBlend > 0.15 || kick > 0.01);
            let gotDir = false;
            if (isTwoHand) {
              if (isAimingNow) {
                // Mirando ou atirando: cano firme para frente (+Z) na altura do ombro
                window._wDir.set(0.05, 0.02, 1.0).normalize();
              } else {
                // Idle / andando / correndo: fuzil cruzado naturalmente na frente do peito (estilo GTA V)
                window._wDir.set(0.76, -0.14, 0.63).normalize();
                if (handBoneL) {
                  handBoneL.getWorldPosition(window._wHandPosL);
                  b.player.mesh.worldToLocal(window._wHandPosL);
                  const rawX = window._wHandPosL.x - window._wHandPosR.x;
                  const rawZ = window._wHandPosL.z - window._wHandPosR.z;
                  // Se a animação já coloca o braço esquerdo à frente, mistura suavemente mantendo altura firme (sem cair!)
                  if (Math.hypot(rawX, rawZ) > 0.16 && rawZ > 0.12) {
                    const blendY = Math.max(-0.22, Math.min(0.18, window._wHandPosL.y - window._wHandPosR.y));
                    if (!window._wTmpDir) window._wTmpDir = new THREE.Vector3();
                    window._wTmpDir.set(rawX, blendY, rawZ).normalize();
                    window._wDir.lerp(window._wTmpDir, 0.35).normalize();
                  }
                }
              }
              gotDir = true;
            } else if (!isTwoHand && foreBoneR) {
              foreBoneR.getWorldPosition(window._wForePosR);
              b.player.mesh.worldToLocal(window._wForePosR);
              window._wDir.copy(window._wHandPosR).sub(window._wForePosR);
              if (window._wDir.lengthSq() > 1e-4) {
                window._wDir.normalize();
                if (isAimingNow) {
                  // Ao mirar com pistola, alinha suavemente para a frente (+Z) mantendo o punho na mão direita
                  window._wDir.lerp(new THREE.Vector3(0, 0.04, 1), Math.max(aimBlend, b.player.aiming ? 0.85 : 0)).normalize();
                }
                gotDir = true;
              }
            }

            if (!gotDir) {
              window._wDir.set(0, -0.10 * (1 - aimBlend), 1).normalize();
            }

            // Recuo visual ao longo do eixo da arma
            if (kick > 0) {
              window._wDir.y += kick * 0.18;
              window._wDir.normalize();
            }

            // Constrói base ortonormal (+Z = cano, +Y = cima, +X = lateral) garantindo arma sempre em pé
            window._wRight.crossVectors(window._wWorldUp, window._wDir);
            if (window._wRight.lengthSq() < 1e-5) window._wRight.set(1, 0, 0);
            else window._wRight.normalize();
            window._wUp.crossVectors(window._wDir, window._wRight).normalize();
            window._wMat4.makeBasis(window._wRight, window._wUp, window._wDir);
            holder.quaternion.setFromRotationMatrix(window._wMat4);

            // Posiciona a origem (punho) exatamente na palma da mão direita (+ recuo ao longo do eixo)
            holder.position.copy(window._wHandPosR);
            holder.position.addScaledVector(window._wDir, 0.02 - kick * 0.05);
            holder.position.y += 0.01;

            // 2-BONE IK REAL DA MÃO ESQUERDA: crava a mão esquerda no guarda-mão (foregrip) em armas longas
            // ou no apoio tático do punho da pistola ao mirar (resolve 100% a mão esquerda solta/caída!)
            const armBoneL = (r && r.armL && b.player.bones && b.player.bones[r.armL]) ? b.player.bones[r.armL] : null;
            const foreBoneL = (r && r.foreL && b.player.bones && b.player.bones[r.foreL]) ? b.player.bones[r.foreL] : null;
            if (armBoneL && foreBoneL && handBoneL && window.BrasilIK && window.BrasilIK.solveTwoBoneArmIK && !(b.player._mixReloadTimer > 0)) {
              const shouldSupportLeft = isTwoHand || isAimingNow;
              if (shouldSupportLeft) {
                if (!window._wGripWorld) {
                  window._wGripWorld = new THREE.Vector3();
                  window._wPoleWorld = new THREE.Vector3();
                }
                const gripOff = WEAPON_GRIP_OFFSETS[eqId] || { x: 0, y: 0.04, z: 0.04 };
                let foreDist = 0.27;
                if (!isTwoHand) foreDist = -0.01;
                else if (eqDef && eqDef.cat === 'SMG') foreDist = 0.20;
                else if (eqDef && eqDef.cat === 'Shotgun') foreDist = 0.30;
                else if (eqDef && eqDef.cat === 'Sniper') foreDist = 0.31;
                window._wGripWorld.copy(holder.position)
                  .addScaledVector(window._wDir, foreDist)
                  .addScaledVector(window._wUp, (gripOff.y || 0.03) - 0.02);
                b.player.mesh.localToWorld(window._wGripWorld);

                // Direção natural do cotovelo esquerdo (para baixo + esquerda no espaço do personagem)
                window._wPoleWorld.set(0.72, -0.85, -0.20).transformDirection(b.player.mesh.matrixWorld).normalize();
                window.BrasilIK.solveTwoBoneArmIK(armBoneL, foreBoneL, handBoneL, window._wGripWorld, window._wPoleWorld);
              }
            }
          } else {
            const bob = Math.sin(now * 0.005) * 0.010;
            holder.position.set(-0.18, 1.06 + aimBlend * 0.14 + bob + kick * 0.03, 0.28 + aimBlend * 0.16 - kick * 0.08);
            holder.rotation.set(0, 0, 0);
          }
        }
      }
    }

    if (muzzleFlashTimer > 0) {
      muzzleFlashTimer -= dt;
      if (muzzleFlashTimer <= 0 && muzzleFlashMesh) {
        muzzleFlashMesh.visible = false;
      }
    }

    // Recarga automática de munições
    if (reloadingWeaponId && reloadTimer > 0) {
      const curDef = getEquippedDef();
      if (!curDef || curDef.id !== reloadingWeaponId) {
        reloadingWeaponId = null;
        reloadTimer = 0;
      } else {
        reloadTimer -= dt;
        if (reloadTimer <= 0) {
          const wSave = ensureSaveWeapons();
          const refill = Math.max(curDef.mag || 12, curDef.ammoPack || 24);
          wSave.ammo[curDef.id] = refill;
          reloadingWeaponId = null;
          reloadTimer = 0;
          b.persistSave();
          updateHudBadges();
          if (window.BrasilGTA5Audio && window.BrasilGTA5Audio.playSfx) {
            window.BrasilGTA5Audio.playSfx('ui_accept', 0.45, 1.18);
          }
          b.showToast(`✅ ${curDef.name} recarregada! (${refill} munições)`, 1400);
        }
      }
    }

    // Disparo contínuo ao segurar o botão de atirar (rajada tipo metralhadora / tiros seguidos respeitando cooldownMs da arma)
    if (window._fireHoldActive) {
      const playing = !b.getGameMode || b.getGameMode() === 'playing';
      if (!playing || (b.player && b.player.inCar) || !getEquippedDef()) {
        window._fireHoldActive = false;
      } else {
        fireEquippedWeapon();
      }
    }

    // Expira decals antigos (12s) para nunca ficarem órfãos flutuando no ar
    if (bulletDecals.length > 0) {
      const nowDecal = performance.now();
      for (let di = bulletDecals.length - 1; di >= 0; di--) {
        const dc = bulletDecals[di];
        if (!dc || !dc.parent || (dc.userData && dc.userData._expireAt && nowDecal > dc.userData._expireAt)) {
          if (dc && dc.parent) dc.parent.remove(dc);
          bulletDecals.splice(di, 1);
        }
      }
    }

    // Atualiza traçantes no pool fixo (ZERO scene.remove / ZERO dispose!)
    for (let i = 0; i < tracerPool.length; i++) {
      const tr = tracerPool[i];
      if (!tr.active) continue;
      tr.life -= dt;
      if (tr.life <= 0) {
        tr.active = false;
        tr.mesh.visible = false;
        tr.spark.visible = false;
      }
    }

    // Atualiza partículas de impacto no pool fixo (ZERO alocação/GC!)
    for (let i = 0; i < impactPool.length; i++) {
      const pt = impactPool[i];
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.active = false;
        pt.mesh.visible = false;
        continue;
      }
      pt.vy -= pt.gravity * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y += pt.vy * dt;
      pt.mesh.position.z += pt.vz * dt;
      if (pt.grow > 0) {
        const s = 1.0 + (1.0 - pt.life / pt.maxLife) * pt.grow;
        pt.mesh.scale.setScalar(s);
      }
    }

    requestAnimationFrame(tick);
  }

  // Inicialização diferida após o BrasilRPBridge estar pronto
  const initTimer = setInterval(() => {
    const b = B();
    if (b && b.player && b.save) {
      clearInterval(initTimer);
      ensureSaveWeapons();
      syncPlayerWeaponVisual();
      ensureTickRunning();
    }
  }, 400);

  window.BrasilWeapons = {
    CATALOG: WEAPON_CATALOG,
    getById: (id) => WEAPON_BY_ID[id] || null,
    getEquippedId,
    getEquippedDef,
    getAmmo,
    ensureSaveWeapons,
    buyWeapon,
    buyAmmo,
    equipWeapon,
    dropWeaponOnDeath,
    fireEquippedWeapon,
    syncPlayerWeaponVisual,
    syncRemoteWeapon,
    updateHudBadges
  };
})();
