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
    fx.crash = function () {
      if (origCrash) origCrash();
      playSfx('crash', 0.72, 0.92 + Math.random() * 0.16);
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
    if (z > 1050 && x < 200) return 'AEROPORTO INTERNACIONAL LSIA';
    if (x > 350 && z < -200) return 'VINEWOOD HILLS';
    if (x < -450 && z < 200) return 'DEL PERRO • VESPUCCI';
    if (z > 400 && x >= 200) return 'PORTO DE LOS SANTOS';
    if (x > -260 && x < 120 && z > -260 && z < 160) return 'DOWNTOWN LOS SANTOS';
    if (z > 160 && x < 200) return 'GROVE STREET • DAVIS';
    return 'LOS SANTOS • SAN ANDREAS';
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

  function showZoneBanner(name) {
    const elZ = document.getElementById('gta5ZoneBanner');
    if (!elZ) return;
    elZ.textContent = name;
    elZ.classList.add('show');
    zoneBannerTimer = 3.2;
  }

  function triggerWastedEffect(player) {
    if (wastedActive) return;
    wastedActive = true;
    const ov = document.getElementById('gta5WastedOverlay');
    if (ov) ov.classList.add('show');
    playSfx('playerSwitch', 0.85, 0.65);
    setTimeout(() => {
      if (ov) ov.classList.remove('show');
      if (player) {
        player.hp = 100;
        player.wanted = 0;
        const hpEl = document.getElementById('hpFill');
        if (hpEl) hpEl.style.width = '100%';
      }
      wastedActive = false;
    }, 3200);
  }

  let lastTs = performance.now();
  function hudTick(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    const b = B();
    if (b && b.player) {
      installAudioHooks();
      const p = b.player;

      // 1. Banner oficial de nome do veículo ao entrar
      if (p.inCar && p.inCar !== lastCarRef) {
        lastCarRef = p.inCar;
        showVehicleBanner(p.inCar);
      } else if (!p.inCar && lastCarRef) {
        lastCarRef = null;
        playSfx('door', 0.45, 0.92);
      }
      if (vehBannerTimer > 0) {
        vehBannerTimer -= dt;
        if (vehBannerTimer <= 0) {
          const elB = document.getElementById('gta5VehicleBanner');
          if (elB) elB.classList.remove('show');
        }
      }

      // 2. Bairro atual de Los Santos
      if (p.pos) {
        const zName = getLosSantosZone(p.pos.x, p.pos.z);
        if (zName !== lastZoneName) {
          lastZoneName = zName;
          showZoneBanner(zName);
        }
      }
      if (zoneBannerTimer > 0) {
        zoneBannerTimer -= dt;
        if (zoneBannerTimer <= 0) {
          const elZ = document.getElementById('gta5ZoneBanner');
          if (elZ) elZ.classList.remove('show');
        }
      }

      // 3. Vinheta de dano + WASTED cinematográfico
      const curHp = typeof p.hp === 'number' ? p.hp : 100;
      if (curHp < lastHp - 2) {
        dmgFlashTimer = 0.45;
      }
      lastHp = curHp;
      const vig = document.getElementById('gta5DamageVignette');
      if (vig) {
        if (dmgFlashTimer > 0) {
          dmgFlashTimer = Math.max(0, dmgFlashTimer - dt);
          vig.style.opacity = String(Math.min(0.95, dmgFlashTimer * 2.0));
        } else if (curHp < 25) {
          vig.style.opacity = String(0.28 + Math.sin(now * 0.008) * 0.16);
        } else {
          vig.style.opacity = '0';
        }
      }
      if (curHp <= 0 && !wastedActive) {
        triggerWastedEffect(p);
      }

      // 4. Estrelas de procurado piscando azul/vermelho LSPD
      const stEl = document.getElementById('wantedStars');
      if (stEl) stEl.classList.toggle('wanted-flash', (p.wanted || 0) > 0);

      // 5. Ambientação sonora dinâmica (vento cresce com velocidade/altura!)
      if (windGain && audioCtx) {
        const spd = p.inCar ? Math.abs(p.inCar.speed || 0) : 0;
        const altBoost = (p.inCar && p.inCar.isHelicopter) ? 0.18 : 0;
        const targetWind = Math.min(0.32, 0.03 + spd * 0.0045 + altBoost);
        windGain.gain.setTargetAtTime(targetWind, audioCtx.currentTime, 0.15);
      }
      if (ambGain && audioCtx) {
        const inCarDamp = p.inCar ? 0.09 : 0.18;
        ambGain.gain.setTargetAtTime(inCarDamp, audioCtx.currentTime, 0.2);
      }
    }
    requestAnimationFrame(hudTick);
  }

  window.BrasilGTA5Audio = { playSfx, loadSound, showVehicleBanner, showZoneBanner };
  requestAnimationFrame(hudTick);
})();
