(() => {
  'use strict';

  // =========================================================================
  // SISTEMA OFICIAL DE SOM, AMBIENTAÇÃO, HUD & EFEITOS DO GTA V (BRASILRP)
  // Áudios extraídos diretamente de RESIDENT.rpf e GTA_V APK (chalet + touch)
  // =========================================================================
  const B = () => window.BrasilRPBridge;

  const GTA5_SFX_URLS = {
    ambience:       'audio/gta5/ambience_city.mp3',
    wind:           'audio/gta5/weather_wind.mp3',
    crash:          'audio/gta5/crash_heavy.mp3',
    explosion:      'audio/gta5/explosion.mp3',
    door:           'audio/gta5/door_open.mp3',
    melee:          'audio/gta5/melee_hit.mp3',
    gunshot:        'audio/gta5/gun_shot.mp3',
    weapon_pistol:  'audio/gta5/weapon_pistol.mp3',
    weapon_smg:     'audio/gta5/weapon_smg.mp3',
    weapon_shotgun: 'audio/gta5/weapon_shotgun.mp3',
    weapon_rifle:   'audio/gta5/weapon_rifle.mp3',
    weapon_sniper:  'audio/gta5/weapon_sniper.mp3',
    veh_horn:       'audio/gta5/veh_horn.mp3',
    veh_engine:     'audio/gta5/veh_engine.mp3',
    veh_skid:       'audio/gta5/veh_skid.mp3',
    playerSwitch:   'audio/gta5/player_switch.mp3',
    uiNav:          'audio/gta5/ui_nav.mp3',
    uiAccept:       'audio/gta5/ui_accept.mp3',
    uiBack:         'audio/gta5/ui_back.mp3'
  };

  const VEH_CLASSES = {
    gta5_adder: 'SUPER',
    gta5_entityxf: 'SUPER',
    gta5_cheetah: 'SUPER',
    gta5_infernus: 'SUPER',
    gta5_vacca: 'SUPER',
    gta5_banshee: 'ESPORTIVO',
    gta5_buffalo2: 'ESPORTIVO',
    gta5_police3: 'EMERGÊNCIA • LSPD',
    gta5_bati: 'MOTOCICLETA',
    gta5_sanchez: 'OFF-ROAD',
    toyota_gr_supra_gt300: 'CORRIDA GT',
    lexus_lc_500_wald: 'CUPÊ ESPORTIVO',
    car_gol: 'COMPACTO',
    helicopter: 'AERONAVE'
  };

  let audioCtx = null;
  const buffers = {};
  let unlocked = false;
  let ambGain = null;
  let windGain = null;
  let ambStarted = false;

  function ensureAudioCtx() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
    }
    if (audioCtx.state === 'suspended') {
      try { audioCtx.resume(); } catch (_) {}
    }
    return audioCtx;
  }

  async function loadSound(key) {
    if (buffers[key]) return buffers[key];
    const url = GTA5_SFX_URLS[key];
    const ctx = ensureAudioCtx();
    if (!url || !ctx) return null;
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const ab = await res.arrayBuffer();
      const decoded = await ctx.decodeAudioData(ab);
      buffers[key] = decoded;
      return decoded;
    } catch (_) {
      return null;
    }
  }

  function playSfx(key, volume = 0.65, rate = 1.0) {
    const ctx = ensureAudioCtx();
    const buf = buffers[key];
    if (!ctx || !buf) {
      loadSound(key);
      return;
    }
    try {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = Math.max(0.65, Math.min(1.45, rate));
      const g = ctx.createGain();
      g.gain.value = Math.max(0.01, Math.min(1.0, volume));
      src.connect(g);
      g.connect(ctx.destination);
      src.start(0);
    } catch (_) {}
  }

  async function startAmbientLoops() {
    if (ambStarted) return;
    ambStarted = true;
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    const [ambBuf, windBuf] = await Promise.all([loadSound('ambience'), loadSound('wind')]);
    if (ambBuf) {
      const s = ctx.createBufferSource();
      s.buffer = ambBuf;
      s.loop = true;
      ambGain = ctx.createGain();
      ambGain.gain.value = 0.16;
      s.connect(ambGain);
      ambGain.connect(ctx.destination);
      s.start(0);
    }
    if (windBuf) {
      const s = ctx.createBufferSource();
      s.buffer = windBuf;
      s.loop = true;
      windGain = ctx.createGain();
      windGain.gain.value = 0.04;
      s.connect(windGain);
      windGain.connect(ctx.destination);
      s.start(0);
    }
    // Pré-carrega efeitos principais em segundo plano
    ['crash', 'explosion', 'door', 'melee', 'gunshot', 'playerSwitch', 'uiNav', 'uiAccept', 'uiBack'].forEach(loadSound);
  }

  function unlockAudioOnce() {
    if (unlocked) return;
    unlocked = true;
    ensureAudioCtx();
    startAmbientLoops();
  }
  window.addEventListener('pointerdown', unlockAudioOnce, { passive: true });
  window.addEventListener('touchstart', unlockAudioOnce, { passive: true });
  window.addEventListener('keydown', unlockAudioOnce, { passive: true });

  // Sons oficiais de UI do GTA V em cliques de botões do celular/menu
  document.addEventListener('click', (ev) => {
    const btn = ev.target && ev.target.closest ? ev.target.closest('button') : null;
    if (!btn) return;
    if (btn.classList.contains('ifruit-back') || btn.id === 'btnClosePhone') {
      playSfx('uiBack', 0.42);
    } else if (btn.classList.contains('phone-app') || btn.classList.contains('ifruit-ico')) {
      playSfx('uiAccept', 0.44);
    } else if (btn.classList.contains('pill-btn') || btn.classList.contains('hud-mini-btn')) {
      playSfx('uiNav', 0.36);
    }
  }, { passive: true });

  // Conecta áudios oficiais do GTA V nos ganchos existentes do AudioFX
  let hooksInstalled = false;
  function installAudioHooks() {
    const b = B();
    if (hooksInstalled || !b || !b.AudioFX) return;
    hooksInstalled = true;
    const fx = b.AudioFX;
    const origCrash = fx.crash ? fx.crash.bind(fx) : null;
    let lastCrashSfxMs = 0;
    fx.crash = function (kind = 'car', intensity = 0.85) {
      const nowMs = performance.now();
      const minGap = kind === 'ped' ? 350 : 720;
      if (nowMs - lastCrashSfxMs < minGap) return;
      lastCrashSfxMs = nowMs;
      if (origCrash) origCrash(kind, intensity);
      if (kind !== 'ped' && (Number(intensity) || 0) >= 0.32) {
        const vol = Math.min(0.72, 0.24 + (Number(intensity) || 0.5) * 0.48);
        playSfx('crash', vol, 0.92 + Math.random() * 0.14);
      }
    };
    const origPunch = fx.punch ? fx.punch.bind(fx) : null;
    if (origPunch) {
      fx.punch = function (...args) {
        origPunch(...args);
        playSfx('melee', 0.58, 0.94 + Math.random() * 0.14);
      };
    }
    const origExpl = fx.explosion ? fx.explosion.bind(fx) : null;
    if (origExpl) {
      fx.explosion = function (...args) {
        origExpl(...args);
        playSfx('explosion', 0.85, 0.95 + Math.random() * 0.1);
      };
    }
  }

  // Banners de Veículo, Bairro, Vinheta de Dano, Estrelas LSPD e WASTED Cinematográfico
  let lastCarRef = null;
  let vehBannerTimer = 0;
  let lastZoneName = '';
  let zoneBannerTimer = 0;
  let lastHp = 100;
  let dmgFlashTimer = 0;
  let wastedActive = false;

  function getLosSantosZone(x, z) {
    // 18 bairros reais de Los Santos calibrados nos limites exatos do mapa (X: -930..+793, Z: -196..+1422)
    if (z < 120) {
      if (x < -420) return { name: 'PACIFIC BLUFFS', sub: 'COSTA OESTE • LOS SANTOS' };
      if (x < -140) return { name: 'ROCKFORD HILLS', sub: 'ZONA NOBRE • LOS SANTOS' };
      if (x < 180)  return { name: 'VINEWOOD', sub: 'VINEWOOD BLVD • LOS SANTOS' };
      if (x < 440)  return { name: 'VINEWOOD HILLS', sub: 'COLINAS • LOS SANTOS' };
      return { name: 'MIRROR PARK', sub: 'ZONA LESTE • LOS SANTOS' };
    }
    if (z < 460) {
      if (x < -520) return { name: 'DEL PERRO BEACH', sub: 'PÍER & ORLA • LOS SANTOS' };
      if (x < -260) return { name: 'DEL PERRO', sub: 'AVENIDA DEL PERRO • LOS SANTOS' };
      if (x < -40)  return { name: 'LITTLE SEOUL', sub: 'CENTRO-OESTE • LOS SANTOS' };
      if (x < 200)  return { name: 'DOWNTOWN LOS SANTOS', sub: 'CENTRO FINANCEIRO • LOS SANTOS' };
      if (x < 440)  return { name: 'MISSION ROW', sub: 'DISTRITO CENTRAL • LOS SANTOS' };
      return { name: 'LA MESA', sub: 'ZONA INDUSTRIAL • LOS SANTOS' };
    }
    if (z < 820) {
      if (x < -380) return { name: 'VESPUCCI BEACH', sub: 'CALÇADÃO & PRAIA • LOS SANTOS' };
      if (x < -120) return { name: 'VESPUCCI CANALS', sub: 'CANAIS • LOS SANTOS' };
      if (x < 160)  return { name: 'STRAWBERRY • DAVIS', sub: 'CENTRAL MEDICAL • LOS SANTOS' };
      if (x < 380)  return { name: 'GROVE STREET', sub: 'CHAMBERLAIN HILLS • LOS SANTOS' };
      return { name: 'CYPRESS FLATS', sub: 'EL BURRO HEIGHTS • LOS SANTOS' };
    }
    if (x < 180) return { name: 'AEROPORTO LSIA', sub: 'PISTAS & HANGARES • LOS SANTOS' };
    return { name: 'PORTO DE LOS SANTOS', sub: 'TERMINAL MARÍTIMO • LOS SANTOS' };
  }

  function showVehicleBanner(car) {
    const elB = document.getElementById('gta5VehicleBanner');
    const elN = document.getElementById('gta5VehName');
    const elC = document.getElementById('gta5VehClass');
    if (!elB || !elN || !elC || !car) return;
    elN.textContent = (car.name || car.type || 'Veículo').replace(/\s*\(GTA V\)/i, '');
    elC.textContent = VEH_CLASSES[car.type] || 'VEÍCULO';
    elB.classList.add('show');
    vehBannerTimer = 3.4;
    playSfx('door', 0.55);
  }

  function showZoneBanner(zoneObj) {
    const elZ = document.getElementById('gta5ZoneBanner');
    if (!elZ || !zoneObj) return;
    const name = typeof zoneObj === 'string' ? zoneObj : (zoneObj.name || 'LOS SANTOS');
    const sub = typeof zoneObj === 'string' ? 'LOS SANTOS • SAN ANDREAS' : (zoneObj.sub || 'LOS SANTOS • SAN ANDREAS');
    const elN = document.getElementById('gta5ZoneName');
    const elS = document.getElementById('gta5ZoneSub');
    if (elN && elS) {
      elN.textContent = name;
      elS.textContent = sub;
    } else {
      elZ.textContent = name;
    }
    const tag = document.getElementById('zoneName');
    if (tag) {
      tag.textContent = name;
      tag.classList.remove('hidden');
    }
    elZ.classList.add('show');
    zoneBannerTimer = 3.8;
  }

  function triggerWastedEffect(player) {
    // Controlado exclusivamente por game.js (respawnAtHospital) para NUNCA repetir 2x "SE FODEU"!
    return;
  }

  let lastTs = performance.now();
  let _domCacheInit = false;
  let _elVehBanner = null;
  let _elZoneBanner = null;
  let _elVig = null;
  let _elWanted = null;
  let _lastVigOpacity = '';
  let _lastWantedFlash = null;
  let _lastWindTarget = -1;
  let _lastAmbTarget = -1;
  let _hudAuxTimer = 0;

  function hudTick(now) {
    requestAnimationFrame(hudTick);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    const b = B();
    if (!b || !b.player) return;

    if (!_domCacheInit) {
      _elVehBanner = document.getElementById('gta5VehicleBanner');
      _elZoneBanner = document.getElementById('gta5ZoneBanner');
      _elVig = document.getElementById('gta5DamageVignette');
      _elWanted = document.getElementById('wantedStars');
      _domCacheInit = Boolean(_elVehBanner || _elZoneBanner || _elVig || _elWanted);
    }

    const p = b.player;

    // 3. Vinheta de dano (60Hz apenas quando ativa ou HP crítico; zero escrita DOM quando opacidade = 0)
    const curHp = typeof p.hp === 'number' ? p.hp : 100;
    if (curHp < lastHp - 2) {
      dmgFlashTimer = 0.45;
    }
    lastHp = curHp;
    if (_elVig) {
      let targetOp = '0';
      if (dmgFlashTimer > 0) {
        dmgFlashTimer = Math.max(0, dmgFlashTimer - dt);
        targetOp = Math.min(0.95, dmgFlashTimer * 2.0).toFixed(2);
      } else if (curHp < 25) {
        targetOp = (0.28 + Math.sin(now * 0.008) * 0.16).toFixed(2);
      }
      if (targetOp !== _lastVigOpacity) {
        _lastVigOpacity = targetOp;
        _elVig.style.opacity = targetOp;
      }
    }
    if (curHp <= 0 && !wastedActive) {
      triggerWastedEffect(p);
    }

    // Demais checagens de HUD/Bairro/Áudio a ~12Hz (80ms) -> 100% fluido e -80% overhead JS/DOM!
    _hudAuxTimer += dt;
    if (_hudAuxTimer < 0.08) return;
    const auxDt = _hudAuxTimer;
    _hudAuxTimer = 0;

    installAudioHooks();

    // 1. Banner oficial de nome do veículo ao entrar
    if (p.inCar && p.inCar !== lastCarRef) {
      lastCarRef = p.inCar;
      showVehicleBanner(p.inCar);
    } else if (!p.inCar && lastCarRef) {
      lastCarRef = null;
      playSfx('door', 0.45, 0.92);
    }
    if (vehBannerTimer > 0) {
      vehBannerTimer -= auxDt;
      if (vehBannerTimer <= 0 && _elVehBanner) {
        _elVehBanner.classList.remove('show');
      }
    }

    // 2. Bairro atual de Los Santos
    const isPlayingNow = !b.getGameMode || b.getGameMode() === 'playing';
    if (isPlayingNow && p.pos) {
      const zObj = getLosSantosZone(p.pos.x, p.pos.z);
      if (zObj && zObj.name !== lastZoneName) {
        lastZoneName = zObj.name;
        showZoneBanner(zObj);
      }
    } else if (!isPlayingNow && (lastZoneName !== '' || zoneBannerTimer > 0)) {
      lastZoneName = '';
      zoneBannerTimer = 0;
      if (_elZoneBanner) _elZoneBanner.classList.remove('show');
    }
    if (zoneBannerTimer > 0) {
      zoneBannerTimer -= auxDt;
      if (zoneBannerTimer <= 0 && _elZoneBanner) {
        _elZoneBanner.classList.remove('show');
      }
    }

    // 4. Estrelas de procurado piscando azul/vermelho LSPD (só escreve no DOM quando muda)
    const wantFlash = (p.wanted || 0) > 0;
    if (_elWanted && wantFlash !== _lastWantedFlash) {
      _lastWantedFlash = wantFlash;
      _elWanted.classList.toggle('wanted-flash', wantFlash);
    }

    // 5. Ambientação sonora dinâmica (só atualiza AudioParam quando muda)
    if (windGain && audioCtx) {
      const spd = p.inCar ? Math.abs(p.inCar.speed || 0) : 0;
      const altBoost = (p.inCar && p.inCar.isHelicopter) ? 0.18 : 0;
      const targetWind = Math.min(0.32, 0.03 + spd * 0.0045 + altBoost);
      if (Math.abs(targetWind - _lastWindTarget) > 0.004) {
        _lastWindTarget = targetWind;
        windGain.gain.setTargetAtTime(targetWind, audioCtx.currentTime, 0.15);
      }
    }
    if (ambGain && audioCtx) {
      const inCarDamp = p.inCar ? 0.09 : 0.18;
      if (inCarDamp !== _lastAmbTarget) {
        _lastAmbTarget = inCarDamp;
        ambGain.gain.setTargetAtTime(inCarDamp, audioCtx.currentTime, 0.2);
      }
    }
  }

  window.BrasilGTA5Audio = { playSfx, loadSound, showVehicleBanner, showZoneBanner };
  requestAnimationFrame(hudTick);
})();
