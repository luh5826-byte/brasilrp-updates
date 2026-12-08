(function () {
  'use strict';

  const SAVE_KEY = 'brasil_rp_gta6_v4';
  let save = {
    cash: 1500,
    bank: 5000,
    deliveries: 0,
    storyIdx: 0,
    xp: 0,
    level: 1,
    completedMissions: [],
    bestRaceTime: null,
    sideDone: 0,
    starterCar: 'saveiro_brasil',
    playerChar: 'cool_man',
    jobNpcTurn: 1,
    paint: '#ffffff',
    camSens: 1.0,
    padSens: 1.0,
    env: 'auto',
    gfxQuality: 'medium',
    steerMode: 'buttons',
    burnoutEnabled: true,
    targetFps: 120,
    dist: 1,
    soundEnabled: true,
    radioStation: 1,
    antialias: null,
    aaLevel: null,
    anisotropy: null,
    shadowMode: null,
    shadowThrottle: 3,
    jobAffinity: 0,
    ownedVehicles: ['saveiro_brasil', 'car_gol'],
    tuning: {},
    items: { medkit: 1, energy: 1, armor: 0, taser: 0 },
    collectedPackages: [],
    radarRecords: {},
    dailyContracts: null
  };
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) save = Object.assign(save, JSON.parse(raw));
  } catch (e) {}
  if (!Array.isArray(save.ownedVehicles)) save.ownedVehicles = ['saveiro_brasil', 'car_gol'];
  if (!save.ownedVehicles.includes('saveiro_brasil')) save.ownedVehicles.push('saveiro_brasil');
  for (const _pk of ['gta5_adder', 'gta5_entityxf', 'gta5_cheetah', 'gta5_infernus', 'gta5_vacca', 'gta5_banshee', 'gta5_buffalo2', 'gta5_police3', 'gta5_bati', 'gta5_sanchez', 'car_gol']) {
    if (!save.ownedVehicles.includes(_pk)) save.ownedVehicles.push(_pk);
  }
  if (!save.ownedVehicles.includes('car_gol')) save.ownedVehicles.push('car_gol');
  if (!save.tuning || typeof save.tuning !== 'object') save.tuning = {};
  if (!save.items || typeof save.items !== 'object') save.items = { medkit: 1, energy: 1, armor: 0, taser: 0 };
  if (!Array.isArray(save.collectedPackages)) save.collectedPackages = [];
  if (!save.radarRecords || typeof save.radarRecords !== 'object') save.radarRecords = {};
  if (!['gta5_p1', 'gta5_p2', 'gta5_p3', 'gta5_cop', 'gta5_swat', 'gta5_balla', 'gta5_fam', 'gta5_woman', 'gta5_beach_f', 'gta5_business_m'].includes(save.playerChar)) save.playerChar = 'gta5_p2';
  if (!save.starterCar || save.starterCar === 'volkswagen_saveiro' || save.starterCar === 'car_pm') save.starterCar = 'saveiro_brasil';
  function persistSave() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {}
  }

  let gameMode = 'loading'; // 'loading' | 'lobby' | 'playing'
  let soundEnabled = save.soundEnabled !== false;

  // --- Áudio Sintetizado WebAudio ---
  const AudioFX = {
    ctx: null,
    engineOsc: null,
    engineGain: null,
    init() {
      if (this.ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.engineOsc = this.ctx.createOscillator();
      this.engineGain = this.ctx.createGain();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 55;
      this.engineGain.gain.value = 0.0;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 280;
      this.engineOsc.connect(filter);
      filter.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);
      this.engineOsc.start();
    },
    resume() {
      if (!soundEnabled) return;
      if (!this.ctx) this.init();
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    },
    updateEngine(driving, speedAbs) {
      if (window.BrasilAudio) return; // Motor multi-camada gerenciado por audio_world.js
      if (!this.ctx || !this.engineGain) return;
      const targetGain = (soundEnabled && driving) ? Math.min(0.11, 0.032 + speedAbs * 0.0022) : 0.0;
      const targetFreq = 46 + speedAbs * 3.1;
      this.engineGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.07);
      this.engineOsc.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.07);
    },
    beep(freq, dur, type = 'sine', vol = 0.12) {
      if (!soundEnabled) return;
      this.resume();
      if (!this.ctx) return;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type;
      o.frequency.value = freq;
      g.gain.setValueAtTime(vol, this.ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
      o.connect(g);
      g.connect(this.ctx.destination);
      o.start();
      o.stop(this.ctx.currentTime + dur);
    },
    coin() {
      this.beep(880, 0.09, 'triangle', 0.14);
      setTimeout(() => this.beep(1320, 0.16, 'triangle', 0.14), 85);
    },
    ring() {
      this.beep(720, 0.12, 'sine', 0.12);
      setTimeout(() => this.beep(920, 0.14, 'sine', 0.12), 140);
    },
    _lastCrashMs: 0,
    crash(kind = 'car', intensity = 0.85) {
      if (!soundEnabled) return;
      const nowMs = performance.now();
      const minGap = kind === 'ped' ? 220 : 280;
      if (nowMs - this._lastCrashMs < minGap) return;
      this._lastCrashMs = nowMs;
      const k = Math.max(0.22, Math.min(1.0, Number(intensity) || 0.75));
      if (kind === 'ped' && window.BrasilGTA5Audio && typeof window.BrasilGTA5Audio.playSfx === 'function') {
        window.BrasilGTA5Audio.playSfx('melee', Math.min(0.65, 0.35 + k * 0.3), 0.82 + Math.random() * 0.12);
        return;
      }
      // Síntese física limpa de colisão veicular (sub-bass encorpado + lataria filtrada sem chiado estridente!)
      try {
        const ctx = this.ctx || (window.AudioContext ? (this.ctx = new (window.AudioContext || window.webkitAudioContext)()) : null);
        if (!ctx) return;
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        const t0 = ctx.currentTime;
        const master = ctx.createGain();
        master.gain.setValueAtTime(0.0001, t0);
        master.gain.linearRampToValueAtTime(Math.min(0.42, 0.16 + k * 0.26), t0 + 0.008);
        master.gain.exponentialRampToValueAtTime(0.001, t0 + (kind === 'pole' ? 0.24 : 0.36));
        master.connect(ctx.destination);

        // 1) Impacto grave encorpado (peso do chassi)
        const thud = ctx.createOscillator();
        const thudG = ctx.createGain();
        thud.type = 'sine';
        thud.frequency.setValueAtTime(kind === 'pole' ? 145 : (105 - k * 18), t0);
        thud.frequency.exponentialRampToValueAtTime(34, t0 + 0.19);
        thudG.gain.setValueAtTime(0.95, t0);
        thudG.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
        thud.connect(thudG);
        thudG.connect(master);
        thud.start(t0);
        thud.stop(t0 + 0.24);

        // 2) Lataria amassando (ruído filtrado em bandpass suave 420Hz — zero chiado agudo!)
        const dur = kind === 'pole' ? 0.18 : 0.28;
        const bufLen = Math.floor(ctx.sampleRate * dur);
        const nBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
        const ch = nBuf.getChannelData(0);
        for (let i = 0; i < bufLen; i++) {
          const env = Math.pow(1 - i / bufLen, 2.2);
          ch[i] = (Math.random() * 2 - 1) * env;
        }
        const noise = ctx.createBufferSource();
        noise.buffer = nBuf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(kind === 'pole' ? 780 : 420, t0);
        bp.Q.setValueAtTime(1.4, t0);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1400, t0);
        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.55, t0);
        noise.connect(bp);
        bp.connect(lp);
        lp.connect(nGain);
        nGain.connect(master);
        noise.start(t0);
        noise.stop(t0 + dur);
      } catch (_) {}
    },
    horn() {
      if (!soundEnabled) return;
      if (window.BrasilGTA5Audio && typeof window.BrasilGTA5Audio.playSfx === 'function') {
        window.BrasilGTA5Audio.playSfx('veh_horn', 0.68, 0.98 + Math.random() * 0.04);
        return;
      }
      this.beep(340, 0.22, 'sawtooth', 0.12);
      this.beep(425, 0.22, 'sawtooth', 0.10);
    },
    doorLatch() {
      this.beep(520, 0.032, 'triangle', 0.09);
      setTimeout(() => this.beep(780, 0.025, 'square', 0.05), 28);
    },
    _lastCurbMs: 0,
    curbThump(intensity = 0.7) {
      if (!soundEnabled) return;
      const nowMs = performance.now();
      if (nowMs - this._lastCurbMs < 68) return;
      this._lastCurbMs = nowMs;
      this.resume();
      if (!this.ctx) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const amp = Math.max(0.06, Math.min(0.28, intensity * 0.24));
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(92 + intensity * 38, now);
      o.frequency.exponentialRampToValueAtTime(36, now + 0.085);
      g.gain.setValueAtTime(amp, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
      o.connect(g); g.connect(ctx.destination);
      o.start(now); o.stop(now + 0.10);
    },
    doorSlam() {
      if (!soundEnabled) return;
      this.resume();
      if (!this.ctx) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      // Impacto grave abafado de porta automotiva batendo ("TUM!")
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(118, now);
      o.frequency.exponentialRampToValueAtTime(34, now + 0.15);
      g.gain.setValueAtTime(0.28, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      o.connect(g); g.connect(ctx.destination);
      o.start(now); o.stop(now + 0.18);

      const bufLen = Math.floor(ctx.sampleRate * 0.11);
      const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufLen * 0.28));
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(460, now);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.22, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      src.connect(flt); flt.connect(ng); ng.connect(ctx.destination);
      src.start(now);
    },
    _punchCurve: null,
    _getPunchDriveCurve() {
      if (this._punchCurve) return this._punchCurve;
      const n = 256;
      const curve = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const x = (i * 2) / n - 1;
        curve[i] = Math.tanh(x * 2.8);
      }
      this._punchCurve = curve;
      return curve;
    },
    punchWhoosh(heavy = false) {
      if (!soundEnabled) return;
      this.resume();
      if (!this.ctx) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const dur = heavy ? 0.17 : 0.125;
      const jitter = 0.92 + Math.random() * 0.16;
      const bufLen = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) {
        const p = i / bufLen;
        const env = Math.sin(p * Math.PI) * Math.pow(1 - p, 0.55);
        d[i] = (Math.random() * 2 - 1) * env;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = heavy ? 1.3 : 1.7;
      bp.frequency.setValueAtTime((heavy ? 260 : 340) * jitter, now);
      bp.frequency.exponentialRampToValueAtTime((heavy ? 760 : 980) * jitter, now + dur * 0.42);
      bp.frequency.exponentialRampToValueAtTime(190 * jitter, now + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(heavy ? 0.24 : 0.17, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(bp); bp.connect(g); g.connect(ctx.destination);
      src.start(now);
    },
    punchHit(heavy = false) {
      if (!soundEnabled) return;
      this.resume();
      if (!this.ctx) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const jitter = 0.90 + Math.random() * 0.20;
      const drive = ctx.createWaveShaper();
      drive.curve = this._getPunchDriveCurve();
      drive.oversample = '2x';
      const master = ctx.createGain();
      master.gain.setValueAtTime(heavy ? 0.88 : 0.72, now);
      drive.connect(master);
      master.connect(ctx.destination);

      // Camada 1: Estalo seco de pele/impacto (transient 0..42ms)
      const slapDur = heavy ? 0.055 : 0.040;
      const slapLen = Math.floor(ctx.sampleRate * slapDur);
      const slapBuf = ctx.createBuffer(1, slapLen, ctx.sampleRate);
      const sd = slapBuf.getChannelData(0);
      for (let i = 0; i < slapLen; i++) {
        const p = i / slapLen;
        sd[i] = (Math.random() * 2 - 1) * Math.exp(-p * 6.5);
      }
      const slapSrc = ctx.createBufferSource();
      slapSrc.buffer = slapBuf;
      const slapFlt = ctx.createBiquadFilter();
      slapFlt.type = 'bandpass';
      slapFlt.Q.value = 1.25;
      slapFlt.frequency.setValueAtTime((heavy ? 1250 : 1650) * jitter, now);
      slapFlt.frequency.exponentialRampToValueAtTime(420, now + slapDur);
      const slapG = ctx.createGain();
      slapG.gain.setValueAtTime(heavy ? 0.72 : 0.58, now);
      slapG.gain.exponentialRampToValueAtTime(0.001, now + slapDur);
      slapSrc.connect(slapFlt); slapFlt.connect(slapG); slapG.connect(drive);
      slapSrc.start(now);

      // Camada 2: Thud visceral grave de soco no corpo/rosto (0..165ms)
      const thudDur = heavy ? 0.175 : 0.125;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime((heavy ? 155 : 185) * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(heavy ? 34 : 44, now + thudDur);
      const og = ctx.createGain();
      og.gain.setValueAtTime(heavy ? 0.68 : 0.52, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + thudDur);
      osc.connect(og); og.connect(drive);
      osc.start(now); osc.stop(now + thudDur + 0.01);

      // Camada 3: Crunch orgânico médio-grave (5..85ms)
      const midDur = heavy ? 0.095 : 0.070;
      const midLen = Math.floor(ctx.sampleRate * midDur);
      const midBuf = ctx.createBuffer(1, midLen, ctx.sampleRate);
      const md = midBuf.getChannelData(0);
      for (let i = 0; i < midLen; i++) {
        const p = i / midLen;
        md[i] = (Math.random() * 2 - 1) * Math.exp(-p * 4.2);
      }
      const midSrc = ctx.createBufferSource();
      midSrc.buffer = midBuf;
      const midFlt = ctx.createBiquadFilter();
      midFlt.type = 'lowpass';
      midFlt.frequency.setValueAtTime((heavy ? 620 : 760) * jitter, now);
      midFlt.frequency.exponentialRampToValueAtTime(140, now + midDur);
      const midG = ctx.createGain();
      midG.gain.setValueAtTime(heavy ? 0.48 : 0.36, now);
      midG.gain.exponentialRampToValueAtTime(0.001, now + midDur);
      midSrc.connect(midFlt); midFlt.connect(midG); midG.connect(drive);
      midSrc.start(now);
    },
    explosion() {
      if (!soundEnabled) return;
      this.resume();
      if (!this.ctx) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      // Sub-bass boom
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(115, now);
      o.frequency.exponentialRampToValueAtTime(24, now + 0.75);
      g.gain.setValueAtTime(0.32, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
      o.connect(g); g.connect(ctx.destination);
      o.start(now); o.stop(now + 0.82);
      // White noise blast (buffer cacheado para evitar stall de CPU na explosão)
      const bufSize = Math.floor(ctx.sampleRate * 0.75);
      if (!this._explNoiseBuf || this._explNoiseBuf.length !== bufSize || this._explNoiseBuf.sampleRate !== ctx.sampleRate) {
        const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.35));
        this._explNoiseBuf = buf;
      }
      const src = ctx.createBufferSource();
      src.buffer = this._explNoiseBuf;
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(1400, now);
      flt.frequency.exponentialRampToValueAtTime(140, now + 0.75);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.36, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
      src.connect(flt); flt.connect(ng); ng.connect(ctx.destination);
      src.start(now);
    }
  };

  // --- Rádios Estilo GTA (Nacionais e Internacionais 24h Música) ---
  const GTA_RADIO_STATIONS = [
    { id: 'off', name: 'RÁDIO DESLIGADA', genre: 'SEM ÁUDIO' },
    { id: 'antena1', name: 'ANTENA 1 FM', genre: 'AO VIVO • INTERNACIONAL HITS 24H', streamUrl: 'https://antenaone.crossradio.com.br/stream/1;' },
    { id: '89rock', name: '89 FM A RÁDIO ROCK', genre: 'AO VIVO • ROCK NACIONAL & INTL 24H', streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/RADIO_89FM_ADP.aac' },
    { id: 'mix', name: 'RÁDIO MIX 106.3 FM', genre: 'AO VIVO • POP / HITS BRASIL 24H', streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/MIXFM_SAOPAULOAAC.aac' },
    { id: 'hits80', name: '80 HITS BRASIL FM', genre: 'AO VIVO • CLÁSSICOS & MPB 24H', streamUrl: 'https://stm5.painelcast.com:7662/stream' },
    { id: 'sertaneja', name: 'SERTANEJA 106.7 FM', genre: 'AO VIVO • SERTANEJO BRASIL 24H', streamUrl: 'https://sc4s.cdn.upx.com:8067/stream' },
    { id: 'jazz', name: 'SMOOTH JAZZ LOUNGE', genre: 'AO VIVO • LOUNGE INTERNACIONAL 24H', streamUrl: 'https://radio4.vip-radios.fm:18060/stream-128kmp3-SmoothJazzLounge' }
  ];

  const GtaRadio = {
    stationIdx: (typeof save.radioStation === 'number' && save.radioStation >= 0 && save.radioStation < GTA_RADIO_STATIONS.length) ? save.radioStation : 1,
    playing: false,
    bannerTimer: null,
    audioEl: null,
    apiLoaded: false,
    retryCount: 0,
    async loadApiStations() {
      if (this.apiLoaded) return;
      this.apiLoaded = true;
      const endpoints = [
        'https://de1.api.radio-browser.info/json/stations/search?countrycode=BR&limit=28&order=clickcount&reverse=true&hidebroken=true',
        'https://all.api.radio-browser.info/json/stations/search?countrycode=BR&limit=28&order=clickcount&reverse=true&hidebroken=true'
      ];
      for (const url of endpoints) {
        try {
          const res = await fetch(url);
          if (!res.ok) continue;
          const list = await res.json();
          if (!Array.isArray(list) || list.length === 0) continue;
          const seen = new Set();
          const webStations = [];
          for (const st of list) {
            const sUrl = (st.url_resolved || st.url || '').trim();
            if (!sUrl.startsWith('https://')) continue;
            if (sUrl.includes('.m3u8') || sUrl.includes('.pls')) continue;
            const rawTags = (st.tags || '').toLowerCase();
            const rawName = (st.name || '').toLowerCase();
            if (/news|talk|sport|relig|gospel|jornal|cbn|bandnews|noticias|futebol|igreja/.test(rawTags + ' ' + rawName)) continue;
            const cleanName = (st.name || 'WEB RADIO BR').trim().slice(0, 30).toUpperCase();
            if (seen.has(cleanName) || GTA_RADIO_STATIONS.some((g) => g.name === cleanName)) continue;
            seen.add(cleanName);
            const tag = (st.tags || 'MÚSICA AO VIVO').split(',')[0].trim().toUpperCase() || 'AO VIVO';
            const br = st.bitrate ? ` • ${st.bitrate}KBPS` : '';
            webStations.push({
              id: 'api_' + webStations.length,
              name: cleanName,
              genre: `WEB RADIO • ${tag}${br}`,
              streamUrl: sUrl
            });
            if (webStations.length >= 6) break;
          }
          if (webStations.length >= 1) {
            GTA_RADIO_STATIONS.push(...webStations);
          }
          break;
        } catch (e) {}
      }
    },
    ensureAudioEl() {
      if (this.audioEl) return this.audioEl;
      const a = new Audio();
      a.preload = 'none';
      a.volume = 0.72;
      a.addEventListener('playing', () => {
        this.retryCount = 0;
      });
      a.addEventListener('error', () => {
        if (this.playing && player.inCar && this.retryCount < 3) {
          this.retryCount++;
          this.stationIdx = 1 + (this.stationIdx % Math.max(1, GTA_RADIO_STATIONS.length - 1));
          this.showBanner();
          this.start();
        }
      });
      this.audioEl = a;
      return a;
    },
    showBanner() {
      if (player.inCar && player.inCar.isHelicopter) return;
      const st = GTA_RADIO_STATIONS[this.stationIdx];
      const b = el('radioBanner');
      if (!b || !st) return;
      el('radioStationName').textContent = st.name;
      el('radioStationGenre').textContent = st.genre;
      b.classList.remove('hidden');
      clearTimeout(this.bannerTimer);
      this.bannerTimer = setTimeout(() => b.classList.add('hidden'), 3000);
    },
    start() {
      if (player.inCar && player.inCar.isHelicopter) { this.stop(true); return; }
      this.stop(false);
      this.loadApiStations();
      const st = GTA_RADIO_STATIONS[this.stationIdx];
      if (!st || st.id === 'off' || !soundEnabled || !st.streamUrl) return;
      this.playing = true;
      const a = this.ensureAudioEl();
      a.src = st.streamUrl;
      a.play().catch(() => {});
    },
    stop(hideBanner = true) {
      this.playing = false;
      if (this.audioEl) {
        try {
          this.audioEl.pause();
          this.audioEl.removeAttribute('src');
          this.audioEl.load();
        } catch (e) {}
      }
      if (hideBanner && el('radioBanner')) el('radioBanner').classList.add('hidden');
    },
    next() {
      if (player.inCar && player.inCar.isHelicopter) { this.stop(true); return; }
      this.retryCount = 0;
      this.stationIdx = (this.stationIdx + 1) % GTA_RADIO_STATIONS.length;
      save.radioStation = this.stationIdx;
      persistSave();
      AudioFX.beep(980, 0.04, 'square', 0.05);
      this.showBanner();
      if (player.inCar) {
        if (GTA_RADIO_STATIONS[this.stationIdx].id === 'off') this.stop(false);
        else this.start();
      }
    },
    quickToggle() {
      if (player.inCar && player.inCar.isHelicopter) { this.stop(true); return; }
      const offIdx = Math.max(0, GTA_RADIO_STATIONS.findIndex((s) => s && s.id === 'off'));
      if (this.stationIdx !== offIdx) {
        this._lastOnStation = this.stationIdx;
        this.stationIdx = offIdx;
        save.radioStation = offIdx;
        persistSave();
        this.stop(false);
        AudioFX.beep(520, 0.04, 'square', 0.04);
        this.showBanner();
        showToast('🔇 Rádio desligado', 1200);
      } else {
        this.stationIdx = (this._lastOnStation && this._lastOnStation > 0 && this._lastOnStation < GTA_RADIO_STATIONS.length) ? this._lastOnStation : 1;
        save.radioStation = this.stationIdx;
        persistSave();
        AudioFX.beep(880, 0.04, 'square', 0.04);
        this.showBanner();
        if (player.inCar) this.start();
      }
    }
  };
  window.BrasilQuickRadioToggle = () => CarRadio.quickToggle();

  function _playWebGamepadRumble(left01, right01, ms) {
    try {
      if (!navigator.getGamepads) return;
      const pads = navigator.getGamepads();
      if (!pads) return;
      for (let i = 0; i < pads.length; i++) {
        const gp = pads[i];
        if (!gp) continue;
        const act = gp.vibrationActuator || (gp.hapticActuators && gp.hapticActuators[0]);
        if (act && typeof act.playEffect === 'function') {
          act.playEffect('dual-rumble', {
            startDelay: 0,
            duration: Math.max(15, Math.min(ms, 500)),
            weakMagnitude: Math.max(0, Math.min(1, right01)),
            strongMagnitude: Math.max(0, Math.min(1, left01))
          }).catch(() => {});
        }
      }
    } catch (e) {}
  }

  function vibrate(ms, intensity = null) {
    const dur = Math.max(8, Math.min(Math.round(ms || 20), 500));
    const amp = intensity !== null && intensity !== undefined
      ? Math.max(1, Math.min(255, Math.round((intensity <= 1.0 ? intensity * 255 : intensity))))
      : Math.max(70, Math.min(255, Math.round(75 + (dur / 180) * 180)));
    if (window.BrasilNative) {
      if (typeof window.BrasilNative.vibrateEx === 'function') {
        try { window.BrasilNative.vibrateEx(dur, amp); } catch (e) {}
      } else if (typeof window.BrasilNative.vibrate === 'function') {
        try { window.BrasilNative.vibrate(dur); } catch (e) {}
      }
    } else if (navigator.vibrate) {
      try { navigator.vibrate(dur); } catch (e) {}
    }
    if (padState && padState.active && !(window.BrasilNative && typeof window.BrasilNative.hasGamepadRumble === 'function' && window.BrasilNative.hasGamepadRumble())) {
      const f = amp / 255;
      _playWebGamepadRumble(f, f * 0.85, dur);
    }
  }

  function vibrateRumble(left01, right01, ms = 60) {
    const l = Math.max(0, Math.min(1, Number(left01) || 0));
    const r = Math.max(0, Math.min(1, Number(right01) || 0));
    const dur = Math.max(10, Math.min(Math.round(ms || 60), 600));
    if (window.BrasilNative && typeof window.BrasilNative.rumble === 'function') {
      try { window.BrasilNative.rumble(Math.round(l * 255), Math.round(r * 255), dur); } catch (e) {}
    } else {
      vibrate(dur, Math.max(l, r));
    }
    if (padState && padState.active && !(window.BrasilNative && typeof window.BrasilNative.hasGamepadRumble === 'function' && window.BrasilNative.hasGamepadRumble())) {
      _playWebGamepadRumble(l, r, dur);
    }
  }

  function vibratePreset(preset, scale = 1.0) {
    const sc = Math.max(0.25, Math.min(1.5, Number(scale) || 1.0));
    if (window.BrasilNative && typeof window.BrasilNative.vibratePreset === 'function') {
      try { window.BrasilNative.vibratePreset(String(preset || 'ui_tap'), sc); } catch (e) {}
    } else {
      const fallbackMap = {
        explosion: [180, 1.0],
        crash_heavy: [95, 0.95],
        crash_light: [42, 0.6],
        gunshot: [24, 0.82],
        shotgun: [55, 0.96],
        curb: [16, 0.38],
        burnout: [30, 0.46],
        punch_heavy: [50, 0.88],
        punch_light: [24, 0.54],
        ui_tap: [12, 0.28]
      };
      const fb = fallbackMap[preset] || [30, 0.55];
      vibrate(fb[0], Math.min(1.0, fb[1] * sc));
    }
    if (padState && padState.active && !(window.BrasilNative && typeof window.BrasilNative.hasGamepadRumble === 'function' && window.BrasilNative.hasGamepadRumble())) {
      const webMap = {
        explosion: [1.0, 0.85, 220],
        crash_heavy: [0.95, 0.70, 140],
        crash_light: [0.55, 0.45, 55],
        gunshot: [0.45, 0.85, 32],
        shotgun: [0.90, 0.75, 75],
        curb: [0.25, 0.35, 22],
        burnout: [0.35, 0.50, 42],
        punch_heavy: [0.80, 0.65, 65],
        punch_light: [0.40, 0.50, 28],
        ui_tap: [0.12, 0.20, 15]
      };
      const wm = webMap[preset] || [0.4, 0.4, 35];
      _playWebGamepadRumble(Math.min(1, wm[0] * sc), Math.min(1, wm[1] * sc), wm[2]);
    }
  }

  const el = (id) => document.getElementById(id);
  const ui = {
    splash: el('splash'),
    loadStatus: el('loadStatus'),
    loadFill: el('loadFill'),
    lobby3d: el('lobby3d'),
    modalOverlay: el('modal-overlay'),
    lobbyCash: el('lobbyCash'),
    lobbyBank: el('lobbyBank'),
    hud: el('hud'),
    uiCash: el('uiCash'),
    uiBank: el('uiBank'),
    hpFill: el('hpFill'),
    stamFill: el('stamFill'),
    wantedStars: el('wantedStars'),
    clockText: el('clockText'),
    fpsText: el('fpsText'),
    fpsSep: el('fpsSep'),
    speedBox: el('speedBox'),
    speedVal: el('speedVal'),
    missionBanner: el('missionBanner'),
    missionText: el('missionText'),
    toastBox: el('toastBox'),
    footControls: el('footControls'),
    carControls: el('carControls'),
    heliControls: el('heliControls'),
    heliTelemetryBadge: el('heliTelemetryBadge'),
    heliAltVal: el('heliAltVal'),
    heliSpdVal: el('heliSpdVal'),
    heliRpmVal: el('heliRpmVal'),
    btnEnterCar: el('btnEnterCar'),
    btnParkCar: el('btnParkCar'),
    btnInteract: el('btnInteract'),
    btnSprint: el('btnSprint'),
    btnCarDoors: el('btnCarDoors'),
    btnCarLights: el('btnCarLights'),
    btnCarCam: el('btnCarCam'),
    btnFrontCam: el('btnFrontCam'),
    btnSpinPlayer: el('btnSpinPlayer'),
    btnTpLsia: el('btnTpLsia'),
    screenFx: el('screen-fx'),
    minimap: el('minimapCanvas').getContext('2d')
  };

  let toastTimer = null;
  function showToast(msg, ms = 3000) {
    ui.toastBox.textContent = msg;
    ui.toastBox.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ui.toastBox.classList.add('hidden'), Math.min(3000, ms || 3000));
  }

  function fmtMoney(n) {
    return Math.floor(n).toLocaleString('pt-BR');
  }

  function refreshMoneyUI() {
    ui.uiCash.textContent = fmtMoney(save.cash);
    ui.uiBank.textContent = fmtMoney(save.bank);
    ui.lobbyCash.textContent = fmtMoney(save.cash);
    ui.lobbyBank.textContent = fmtMoney(save.bank);
    el('mCash').textContent = 'R$ ' + fmtMoney(save.cash);
    el('mBank').textContent = 'R$ ' + fmtMoney(save.bank);
  }

  // --- Three.js Setup (Visual Nível GTA V + Performance Mobile / Android TV) ---
  const deviceRamMb = (() => {
    try {
      if (window.BrasilNative && typeof window.BrasilNative.getTotalRamMb === 'function') {
        const ramMb = window.BrasilNative.getTotalRamMb();
        if (ramMb > 0) return ramMb;
      }
      if (navigator.deviceMemory) return navigator.deviceMemory * 1024;
    } catch (e) {}
    return 0;
  })();
  const isTvOrLowRam = (() => {
    try {
      if (window.location && window.location.search && window.location.search.includes('lowmem=1')) return true;
      if (window.BrasilNative) {
        if (typeof window.BrasilNative.isTvDevice === 'function' && window.BrasilNative.isTvDevice()) return true;
        if (deviceRamMb > 0 && deviceRamMb <= 2600) return true;
      }
      if (navigator.deviceMemory && navigator.deviceMemory <= 2) return true;
    } catch (e) {}
    return false;
  })();
  const isHighEndDevice = !isTvOrLowRam && deviceRamMb >= 5500;
  if (isHighEndDevice && !save._ota15UltraAuto) {
    save._ota15UltraAuto = true;
    save.gfxQuality = 'ultra';
    save.anisotropy = 8;
    save.shadowMode = 2048;
    save.shadowThrottle = 4;
    persistSave();
  }
  if (isHighEndDevice && !save._ota26FpsFix) {
    save._ota26FpsFix = true;
    save.aaLevel = 2;
    save.antialias = false;
    save.shadowThrottle = 4;
    persistSave();
  }
  if (isHighEndDevice && !save._ota12RestoreUltra) {
    save._ota12RestoreUltra = true;
    save.gfxQuality = 'ultra';
    save.anisotropy = 8;
    save.shadowMode = 2048;
    save.shadowThrottle = 4;
    persistSave();
  }

  const canvas = el('gameCanvas');
  let renderer;
  const initAaLv = (typeof save.aaLevel === 'number') ? save.aaLevel : (isTvOrLowRam ? 0 : 2);
  // MSAA nativo em hardware (on-chip GMEM): ativo em high-end a partir de AA MEDIO (2) ou em qualquer aparelho com AA ALTO/ULTRA (>=3)
  const useAA = isTvOrLowRam ? false : (isHighEndDevice ? (initAaLv >= 2) : (initAaLv >= 3));
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: useAA,
      powerPreference: isTvOrLowRam ? 'default' : 'high-performance',
      precision: isTvOrLowRam ? 'mediump' : 'highp',
      stencil: false
    });
  } catch (e) {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false });
  }
  const tvSafeDpr = Math.min(0.65, 1152 / Math.max(window.innerWidth || 1280, 1));
  const gfxQualities = {
    low: { dpr: isTvOrLowRam ? tvSafeDpr : 0.78, shadows: false, shadowSize: 512, far: isTvOrLowRam ? 220 : 280 },
    medium: { dpr: Math.min(window.devicePixelRatio || 1, isTvOrLowRam ? 0.78 : 1.08), shadows: !isTvOrLowRam, shadowSize: 1024, far: 450 },
    high: { dpr: Math.min(window.devicePixelRatio || 1, 1.45), shadows: true, shadowSize: 1024, far: 720 },
    ultra: { dpr: Math.min(window.devicePixelRatio || 1, 2.00), shadows: true, shadowSize: 2048, far: 1250 }
  };
  let currentGfxQuality = isTvOrLowRam ? 'low' : (save.gfxQuality && gfxQualities[save.gfxQuality] ? save.gfxQuality : (isHighEndDevice ? 'ultra' : 'medium'));
  let targetFps = isTvOrLowRam ? 30 : 120;
  let targetFrameMs = targetFps >= 120 ? 0 : (1000 / targetFps);
  renderer.setPixelRatio(gfxQualities[currentGfxQuality].dpr);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.shadowMap.enabled = gfxQualities[currentGfxQuality].shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b3d5e);
  scene.fog = new THREE.FogExp2(0x7cc4f8, 0.0014);

  // Domo de Céu com gradiente atmosférico diferenciado do mar + Camada de Nuvens animadas
  const skyVisuals = (function setupSkyAndClouds() {
    const sc = document.createElement('canvas');
    sc.width = 512; sc.height = 512;
    const sctx = sc.getContext('2d');
    const sg = sctx.createLinearGradient(0, 0, 0, 512);
    sg.addColorStop(0.00, '#0f56b8'); // Zênite azul profundo
    sg.addColorStop(0.28, '#3896ec'); // Céu médio vibrante
    sg.addColorStop(0.47, '#bfe3ff'); // Horizonte luminoso
    sg.addColorStop(0.505, '#0b4469'); // Linha do horizonte -> mar escuro distinto!
    sg.addColorStop(0.65, '#072f4a');
    sg.addColorStop(1.00, '#041c2e');
    sctx.fillStyle = sg;
    sctx.fillRect(0, 0, 512, 512);
    const skyTex = new THREE.CanvasTexture(sc);
    skyTex.encoding = THREE.sRGBEncoding;

    const skyMat = new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      depthTest: false,
      depthWrite: false,
      fog: false,
      color: 0xffffff
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(220, 28, 18), skyMat);
    skyDome.renderOrder = -2;
    skyDome.frustumCulled = false;
    scene.add(skyDome);

    // Textura procedural de nuvens fofas BEM ACIMA DOS PRÉDIOS (apenas no alto do céu!)
    const cc = document.createElement('canvas');
    cc.width = 1024; cc.height = 512;
    const cctx = cc.getContext('2d');
    cctx.clearRect(0, 0, 1024, 512);
    let seed = 4242;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < 70; i++) {
      const cx = rnd() * 1024;
      const cy = 18 + rnd() * 130; // alto no céu (bem acima de todos os prédios!)
      const puffs = 4 + Math.floor(rnd() * 5);
      for (let p = 0; p < puffs; p++) {
        const px = cx + (rnd() - 0.5) * 72;
        const py = cy + (rnd() - 0.5) * 18;
        const rad = 16 + rnd() * 32;
        const g = cctx.createRadialGradient(px, py, rad * 0.1, px, py, rad);
        g.addColorStop(0, 'rgba(255,255,255,0.84)');
        g.addColorStop(0.55, 'rgba(244,250,255,0.46)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        cctx.fillStyle = g;
        cctx.beginPath();
        cctx.arc(px, py, rad, 0, Math.PI * 2);
        cctx.fill();
      }
    }
    const cloudTex = new THREE.CanvasTexture(cc);
    cloudTex.wrapS = THREE.RepeatWrapping;
    cloudTex.encoding = THREE.sRGBEncoding;
    const cloudMat = new THREE.MeshBasicMaterial({
      map: cloudTex,
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.92,
      depthTest: false,
      depthWrite: false,
      fog: false,
      color: 0xffffff
    });
    const cloudDome = new THREE.Mesh(new THREE.SphereGeometry(205, 28, 16), cloudMat);
    cloudDome.renderOrder = -1;
    cloudDome.frustumCulled = false;
    scene.add(cloudDome);

    // Disco Solar brilhante com halo atmosférico + Lua para a noite
    const sunCanvas = document.createElement('canvas');
    sunCanvas.width = 256; sunCanvas.height = 256;
    const snCtx = sunCanvas.getContext('2d');
    const snG = snCtx.createRadialGradient(128, 128, 4, 128, 128, 124);
    snG.addColorStop(0.0, 'rgba(255,255,245,1.0)');
    snG.addColorStop(0.22, 'rgba(255,242,190,0.95)');
    snG.addColorStop(0.50, 'rgba(255,205,110,0.38)');
    snG.addColorStop(1.0, 'rgba(255,170,60,0.0)');
    snCtx.fillStyle = snG;
    snCtx.fillRect(0, 0, 256, 256);
    const sunTex = new THREE.CanvasTexture(sunCanvas);
    sunTex.encoding = THREE.sRGBEncoding;
    const sunSpriteMat = new THREE.SpriteMaterial({
      map: sunTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
      fog: false,
      color: 0xffffff
    });
    const sunSprite = new THREE.Sprite(sunSpriteMat);
    sunSprite.scale.set(58, 58, 1);
    sunSprite.renderOrder = -1;
    sunSprite.frustumCulled = false;
    scene.add(sunSprite);

    const moonCanvas = document.createElement('canvas');
    moonCanvas.width = 128; moonCanvas.height = 128;
    const mnCtx = moonCanvas.getContext('2d');
    const mnG = mnCtx.createRadialGradient(64, 64, 8, 64, 64, 58);
    mnG.addColorStop(0.0, 'rgba(235,245,255,0.95)');
    mnG.addColorStop(0.32, 'rgba(195,220,255,0.65)');
    mnG.addColorStop(1.0, 'rgba(140,180,255,0.0)');
    mnCtx.fillStyle = mnG;
    mnCtx.fillRect(0, 0, 128, 128);
    const moonTex = new THREE.CanvasTexture(moonCanvas);
    moonTex.encoding = THREE.sRGBEncoding;
    const moonSpriteMat = new THREE.SpriteMaterial({
      map: moonTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
      fog: false
    });
    const moonSprite = new THREE.Sprite(moonSpriteMat);
    moonSprite.scale.set(34, 34, 1);
    moonSprite.renderOrder = -1;
    moonSprite.frustumCulled = false;
    scene.add(moonSprite);

    return { skyDome, skyMat, cloudDome, cloudMat, sunSprite, sunSpriteMat, moonSprite, moonSpriteMat, sunDir: new THREE.Vector3(0.5, 0.78, 0.35).normalize() };
  })();

  // Environment Map HDR-like procedural 512x256 para reflexos nível GTA V em carros, vidros e água
  (function setupEnvReflections() {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    const skyGeo = new THREE.SphereGeometry(50, 32, 20);
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 512; skyCanvas.height = 256;
    const sctx = skyCanvas.getContext('2d');
    const grad = sctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, '#124e9c');
    grad.addColorStop(0.32, '#4ba3eb');
    grad.addColorStop(0.47, '#bce0fd');
    grad.addColorStop(0.50, '#fff2d8');
    grad.addColorStop(0.53, '#54606e');
    grad.addColorStop(0.75, '#2b3440');
    grad.addColorStop(1.0, '#141920');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 512, 256);
    // Nuvens suaves para reflexo realista na lataria
    for (let i = 0; i < 28; i++) {
      const cx = (i * 53) % 512;
      const cy = 48 + (i % 5) * 14;
      sctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      sctx.beginPath(); sctx.ellipse(cx, cy, 34 + (i % 3) * 18, 7 + (i % 3) * 3, 0, 0, Math.PI * 2); sctx.fill();
    }
    // Silhueta urbana sutil no horizonte
    sctx.fillStyle = 'rgba(28, 36, 46, 0.55)';
    for (let bx = 0; bx < 512; bx += 14) {
      const bh = 6 + ((bx * 37) % 18);
      sctx.fillRect(bx, 130 - bh, 11, bh);
    }
    // Disco solar intenso no reflexo
    const sunGrad = sctx.createRadialGradient(340, 82, 2, 340, 82, 28);
    sunGrad.addColorStop(0, '#ffffff');
    sunGrad.addColorStop(0.35, 'rgba(255, 244, 210, 0.85)');
    sunGrad.addColorStop(1, 'rgba(255, 230, 170, 0)');
    sctx.fillStyle = sunGrad;
    sctx.beginPath(); sctx.arc(340, 82, 28, 0, Math.PI * 2); sctx.fill();
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.encoding = THREE.sRGBEncoding;
    const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide });
    envScene.add(new THREE.Mesh(skyGeo, skyMat));
    scene.environment = pmrem.fromScene(envScene, 0.025).texture;
    pmrem.dispose();
  })();

  const camera = new THREE.PerspectiveCamera(66, window.innerWidth / window.innerHeight, 0.30, 280);

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  const hemiLight = new THREE.HemisphereLight(0xbfe2ff, 0x453d34, 0.62);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff1d4, 1.18);
  sunLight.position.set(60, 95, 40);
  sunLight.castShadow = false;
  sunLight.shadow.camera.left = -42;
  sunLight.shadow.camera.right = 42;
  sunLight.shadow.camera.top = 42;
  sunLight.shadow.camera.bottom = -42;
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 210;
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.05;
  sunLight.shadow.radius = 2;
  sunLight.shadow.mapSize.set(1024, 1024);
  scene.add(sunLight);
  scene.add(sunLight.target);

  function applyGfxQuality(q) {
    try {
      currentGfxQuality = gfxQualities[q] ? q : 'medium';
      const cfg = gfxQualities[currentGfxQuality];
      const aaLv = (typeof save.aaLevel === 'number') ? save.aaLevel : (isTvOrLowRam ? 0 : 2);
      const devDpr = window.devicePixelRatio || 1;
      const aaMinDpr = aaLv >= 4 ? Math.min(devDpr, 2.25) : aaLv === 3 ? Math.min(devDpr, 2.00) : aaLv === 2 ? Math.max(cfg.dpr, 1.18) : cfg.dpr;
      const rawDpr = aaLv === 0 ? Math.min(cfg.dpr, 0.90) : Math.max(cfg.dpr, aaMinDpr);
      const maxDprByQ = currentGfxQuality === 'low' ? 0.85 : currentGfxQuality === 'medium' ? 1.18 : currentGfxQuality === 'high' ? 1.55 : (aaLv >= 4 ? 2.25 : (aaLv >= 3 ? 2.00 : 1.85));
      const finalDpr = Math.min(devDpr, Math.min(rawDpr, maxDprByQ));
      const useShadows = (typeof save.shadowMode === 'number') ? (save.shadowMode > 0) : cfg.shadows;
      const maxTex = (renderer.capabilities && renderer.capabilities.maxTextureSize) ? renderer.capabilities.maxTextureSize : 4096;
      const targetShadowSize = (typeof save.shadowMode === 'number' && save.shadowMode > 0) ? Math.min(maxTex, save.shadowMode) : cfg.shadowSize;
      const shadowsChanged = (renderer.shadowMap.enabled !== useShadows);
      renderer.setPixelRatio(finalDpr);
      renderer.setSize(window.innerWidth, window.innerHeight, false);
      renderer.shadowMap.enabled = useShadows;
      sunLight.castShadow = useShadows;
      if (useShadows && sunLight.shadow.mapSize.width !== targetShadowSize) {
        sunLight.shadow.mapSize.set(targetShadowSize, targetShadowSize);
        if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null; }
      }
      if (typeof loadedChunks !== 'undefined') {
        loadedChunks.forEach((entry) => {
          if (entry && entry.group) {
            entry.group.traverse((o) => { if (o.isMesh) o.receiveShadow = useShadows; });
          }
        });
      }
      if (shadowsChanged && scene) {
        scene.traverse((o) => {
          if (!o.isMesh || !o.material) return;
          if (Array.isArray(o.material)) o.material.forEach((m) => { if (m) m.needsUpdate = true; });
          else o.material.needsUpdate = true;
        });
      }
      const groundFar = currentGfxQuality === 'low' ? 520 : currentGfxQuality === 'medium' ? 720 : currentGfxQuality === 'high' ? 1050 : 1450;
      camera.far = Math.max(cfg.far, groundFar);
      camera.updateProjectionMatrix();
      renderer.shadowMap.needsUpdate = true;
      if (window.BrasilLosSantos && window.BrasilLosSantos.setQuality) {
        const anVal = (typeof save.anisotropy === 'number') ? save.anisotropy : (isTvOrLowRam ? 1 : (currentGfxQuality === 'low' ? 1 : (currentGfxQuality === 'medium' ? 4 : 8)));
        window.BrasilLosSantos.setQuality(currentGfxQuality, anVal);
      }
      if (window.BrasilPostFX && window.BrasilPostFX.setQuality) {
        window.BrasilPostFX.setQuality(currentGfxQuality);
      }
    } catch (e) {
      console.warn('applyGfxQuality fallback:', e);
    }
  }

  let _nextFrameAt = 0;
  let _vsyncLastNow = 0;
  let _vsyncEmaMs = 16.6667;
  let _measuredDisplayHz = 60;

  function applyTargetFps(fps) {
    const val = parseInt(fps, 10) || 90;
    targetFps = Math.max(30, Math.min(120, val));
    targetFrameMs = targetFps >= 120 ? 0 : (1000 / targetFps);
    _nextFrameAt = performance.now();
    if (window.BrasilNative && typeof window.BrasilNative.setTargetFps === 'function') {
      try { window.BrasilNative.setTargetFps(targetFps); } catch (e) {}
    }
  }

  const WATER_Y = -0.45;
  let isCameraUnderwater = false;

  function getWaveHeightAt(x, z, timeSec) {
    const baseW = (activeMapMode === 'ls' && window.BrasilLosSantos && window.BrasilLosSantos.getWaterLevelAt)
      ? window.BrasilLosSantos.getWaterLevelAt(x, z)
      : null;
    const wy = (baseW !== null) ? baseW : WATER_Y;
    // Sincronizado 1:1 com o vertex shader Gerstner de map_los_santos.js
    const t = timeSec || 0;
    const h = Math.sin(x * 0.032 + z * 0.014 + t * 1.35) * 0.22
      + Math.sin(x * 0.018 - z * 0.029 + t * 1.05) * 0.16
      + Math.cos(x * 0.065 + z * 0.052 - t * 1.85) * 0.07;
    return wy + h;
  }

  function isWaterAt(x, z) {
    if (player && player.pos && player.pos.y < -80.0) return false;
    const refY = player ? (player.inCar ? player.inCar.pos.y : player.pos.y) : 0;
    if (refY >= 9.0 && isOnBridge(x, z)) return false;
    if (activeMapMode === 'ls' && window.BrasilLosSantos && window.BrasilLosSantos.getWaterLevelAt) {
      return window.BrasilLosSantos.getWaterLevelAt(x, z) !== null;
    }
    return isOutsideIsland(x, z);
  }

  function buildRealOceanFromColGrid() {
    // Ondas/malha de água desativadas conforme solicitado
  }
  // Textura procedural realista de mar (azul oceano + cristas de ondas + espuma sutil)
  const seaTex = (function buildSeaTexture() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 512, 512);
    g.addColorStop(0, '#053e63');
    g.addColorStop(0.5, '#0b6696');
    g.addColorStop(1, '#043657');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 420; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const w = 18 + Math.random() * 65;
      const h = 2 + Math.random() * 5;
      ctx.fillStyle = i % 5 === 0 ? 'rgba(205, 240, 255, 0.22)' : 'rgba(18, 128, 178, 0.28)';
      ctx.beginPath();
      ctx.ellipse(x, y, w, h, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(28, 28);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  })();

  // Normal map procedural de ondas para reflexo solar dinâmico na água
  const seaNormalTex = (function buildSeaNormalTexture() {
    const size = 256;
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = (x / size) * Math.PI * 2;
        const v = (y / size) * Math.PI * 2;
        const dx = Math.cos(u * 3 + v * 2) * 0.45 + Math.cos(u * 7 - v * 5) * 0.25;
        const dy = Math.sin(v * 4 - u * 2) * 0.45 + Math.sin(v * 6 + u * 4) * 0.25;
        const idx = (y * size + x) * 4;
        data[idx] = Math.round((dx * 0.5 + 0.5) * 255);
        data[idx + 1] = Math.round((dy * 0.5 + 0.5) * 255);
        data[idx + 2] = 240;
        data[idx + 3] = 255;
      }
    }
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(36, 36);
    tex.needsUpdate = true;
    return tex;
  })();

  const waterMat = new THREE.MeshStandardMaterial({
    map: seaTex,
    normalMap: seaNormalTex,
    normalScale: new THREE.Vector2(0.6, 0.6),
    color: 0x1686ba,
    roughness: 0.09,
    metalness: 0.72,
    envMapIntensity: 2.35,
    transparent: false
  });

  // Mar posicionado APENAS nas 4 bordas ao redor do mapa (nunca cobre ruas ou áreas internas!)
  const seaMeshes = [];
  const seaGroup = new THREE.Group();
  const seaPanels = [
    // Norte (z < -1418)
    { w: 7000, h: 2800, x: -70, z: -1418 - 1400 },
    // Sul (z > 192)
    { w: 7000, h: 2800, x: -70, z: 192 + 1400 },
    // Oeste (x < -926)
    { w: 2800, h: 1620, x: -926 - 1400, z: -613 },
    // Leste (x > 790)
    { w: 2800, h: 1620, x: 790 + 1400, z: -613 }
  ];
  // Mar removido: nenhum painel de água ou fundo oceânico é criado/adicionado à cena
  void seaPanels; void waterMat; void seaGroup;

  const LS_HORIZON_OFFSET_X = 4395;
  const LS_HORIZON_OFFSET_Z = -1280;
  const LC_TO_LS_CROSS_X = 1750;
  const LS_TO_LC_CROSS_X = -2750;
  const BRIDGE_Z = -560;
  const BRIDGE_HALF_W = 11.8;
  const BRIDGE_START_X = 600;
  const BRIDGE_DECK_START_X = 760;
  const BRIDGE_DECK_END_X = 2535;
  const BRIDGE_END_X = 2700;
  const BRIDGE_LS_END_Y = 10.5;
  const BRIDGE_DECK_Y = 20.55;

  function toUnifiedCoords(x, z) {
    return activeMapMode === 'ls'
      ? { x: x + LS_HORIZON_OFFSET_X, z: z + LS_HORIZON_OFFSET_Z }
      : { x, z };
  }

  function getBridgeGroundY(x, z) {
    const u = toUnifiedCoords(x, z);
    if (u.x < BRIDGE_START_X - 4 || u.x > BRIDGE_END_X + 4) return null;
    if (Math.abs(u.z - BRIDGE_Z) > BRIDGE_HALF_W) return null;
    if (u.x < BRIDGE_DECK_START_X) {
      const t = Math.max(0, Math.min(1, (u.x - BRIDGE_START_X) / (BRIDGE_DECK_START_X - BRIDGE_START_X)));
      const s = t * t * (3 - 2 * t);
      return 11.8 + (BRIDGE_DECK_Y - 11.8) * s;
    }
    if (u.x <= BRIDGE_DECK_END_X) return BRIDGE_DECK_Y;
    const t = Math.max(0, Math.min(1, (u.x - BRIDGE_DECK_END_X) / (BRIDGE_END_X - BRIDGE_DECK_END_X)));
    const s = t * t * (3 - 2 * t);
    return BRIDGE_DECK_Y + (BRIDGE_LS_END_Y - BRIDGE_DECK_Y) * s;
  }

  function isOnBridge(x, z) {
    return getBridgeGroundY(x, z) !== null;
  }

  let oceanWarnCooldown = 0;
  function clampOceanBounds(pos, vel = null) {
    if (typeof activeGta5Interior !== 'undefined' && activeGta5Interior) return false;
    const isLS = activeMapMode === 'ls';
    const isFlyingHeli = Boolean(player && player.inCar && player.inCar.isHelicopter && !player.inCar.grounded);
    const onBridge = isOnBridge(pos.x, pos.z);
    const minX = isLS ? -4200 : -1120;
    const maxX = isLS ? 4500 : ((isFlyingHeli || onBridge) ? 6200 : 980);
    const minZ = isLS ? -8200 : -1620;
    const maxZ = isLS ? 4200 : (isFlyingHeli ? 2600 : 380);
    let clamped = false;
    if (pos.x < minX) { pos.x = minX; clamped = true; }
    if (pos.x > maxX) { pos.x = maxX; clamped = true; }
    if (pos.z < minZ) { pos.z = minZ; clamped = true; }
    if (pos.z > maxZ) { pos.z = maxZ; clamped = true; }
    if (clamped) {
      if (vel) vel.multiplyScalar(-0.3);
      if (oceanWarnCooldown <= 0) {
        oceanWarnCooldown = 3.0;
        showToast('🚧 Limite do mapa');
      }
    }
    return clamped;
  }

  // --- Loaders & Streaming de Mapa ---
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);
  // Textura procedural de micro-detalhe (asfalto/concreto) para nitidez nível GTA V em texturas do mapa
  const detailBumpTex = (function buildDetailBump() {
    const sz = 256;
    const data = new Uint8Array(sz * sz * 4);
    let seed = 1337;
    for (let i = 0; i < sz * sz; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const n = (seed >>> 24) & 0xff;
      const v = Math.max(96, Math.min(200, 128 + ((n - 128) >> 1)));
      const idx = i * 4;
      data[idx] = v; data[idx + 1] = v; data[idx + 2] = v; data[idx + 3] = 255;
    }
    const t = new THREE.DataTexture(data, sz, sz, THREE.RGBAFormat);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(8, 8);
    t.needsUpdate = true;
    return t;
  })();

  const gltfLoader = new THREE.GLTFLoader();
  if (THREE.DRACOLoader) {
    const dracoLoader = new THREE.DRACOLoader();
    dracoLoader.setDecoderPath('js/draco/');
    gltfLoader.setDRACOLoader(dracoLoader);
  }
  if (THREE.KTX2Loader) {
    const ktx2Loader = new THREE.KTX2Loader();
    ktx2Loader.setTranscoderPath('js/basis/');
    const workerLimit = Math.max(2, Math.min(4, navigator.hardwareConcurrency || 4));
    ktx2Loader.setWorkerLimit(workerLimit);
    ktx2Loader.detectSupport(renderer);
    gltfLoader.setKTX2Loader(ktx2Loader);
  }
  if (window.MeshoptDecoder && typeof gltfLoader.setMeshoptDecoder === 'function') {
    try { gltfLoader.setMeshoptDecoder(window.MeshoptDecoder); } catch (_) {}
  }
  function convertToFastMapMaterial(m, obj) {
    if (!m) return m;
    if (m.isMeshLambertMaterial) return m;
    const isAtlas = Boolean(obj && obj.geometry && obj.geometry.attributes && obj.geometry.attributes._atlas_rect);
    const lowOrMed = (currentGfxQuality === 'low' || currentGfxQuality === 'medium');
    if (m.map) {
      const targetAniso = (typeof save.anisotropy === 'number')
        ? Math.min(maxAniso, Math.max(1, save.anisotropy))
        : (isTvOrLowRam ? 1 : (isAtlas ? Math.min(4, maxAniso) : Math.min(8, maxAniso)));
      m.map.encoding = THREE.sRGBEncoding;
      m.map.generateMipmaps = true;
      m.map.minFilter = targetAniso <= 1 ? THREE.LinearMipmapNearestFilter : THREE.LinearMipmapLinearFilter;
      m.map.anisotropy = targetAniso;
      if (isAtlas) {
        m.map.wrapS = THREE.ClampToEdgeWrapping;
        m.map.wrapT = THREE.ClampToEdgeWrapping;
      }
    }
    const hasAlpha = (m.alphaTest > 0 || m.transparent || m.alphaMode === 'MASK');
    const hasVCol = Boolean(isAtlas && obj && obj.geometry && obj.geometry.attributes && obj.geometry.attributes.color);
    const lm = new THREE.MeshLambertMaterial({
      map: m.map || null,
      color: isAtlas ? new THREE.Color(0xffffff) : (m.color ? m.color.clone() : new THREE.Color(0xffffff)),
      vertexColors: hasVCol,
      alphaTest: hasAlpha ? 0.45 : 0,
      transparent: false,
      side: hasAlpha ? THREE.DoubleSide : THREE.FrontSide
    });
    if (isAtlas && m.map) {
      const aw = (m.userData && m.userData.atlasWidth) || (m.map.image && m.map.image.width) || 2048;
      const ah = (m.userData && m.userData.atlasHeight) || (m.map.image && m.map.image.height) || 2048;
      const atlasSize = new THREE.Vector2(aw, ah);
      const atlasTexel = new THREE.Vector2(1.0 / aw, 1.0 / ah);
      // PAD = 4px no atlas -> permite ate mip 2 (maxGrad = 4.0 / aw) sem sangramento, eliminando chuvisco/serrilhado a distancia
      const maxGrad = new THREE.Vector2(4.0 / aw, 4.0 / ah);
      lm.customProgramCacheKey = () => 'brasilrp_atlas_v4_' + (hasAlpha ? 'cut' : 'opq') + (hasVCol ? '_vc' : '');
      lm.onBeforeCompile = (shader) => {
        shader.uniforms.uAtlasSize = { value: atlasSize };
        shader.uniforms.uAtlasTexel = { value: atlasTexel };
        shader.uniforms.uAtlasMaxGrad = { value: maxGrad };
        shader.vertexShader = shader.vertexShader
          .replace('#include <uv_pars_vertex>', '#include <uv_pars_vertex>\nattribute highp vec4 _atlas_rect;\nvarying highp vec4 vAtlasRect;')
          .replace('#include <uv_vertex>', '#include <uv_vertex>\nvAtlasRect = _atlas_rect;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\nvarying highp vec4 vAtlasRect;\nuniform highp vec2 uAtlasSize;\nuniform highp vec2 uAtlasTexel;\nuniform highp vec2 uAtlasMaxGrad;')
          .replace('#include <map_fragment>', [
            '#ifdef USE_MAP',
            '  highp vec2 _tUv = fract(vUv);',
            '  #if __VERSION__ == 300',
            '    highp vec2 _ddx = dFdx(vUv) * vAtlasRect.zw;',
            '    highp vec2 _ddy = dFdy(vUv) * vAtlasRect.zw;',
            '    highp float _sx = max(abs(_ddx.x) / uAtlasMaxGrad.x, abs(_ddx.y) / uAtlasMaxGrad.y);',
            '    if (_sx > 1.0) _ddx /= _sx;',
            '    highp float _sy = max(abs(_ddy.x) / uAtlasMaxGrad.x, abs(_ddy.y) / uAtlasMaxGrad.y);',
            '    if (_sy > 1.0) _ddy /= _sy;',
            '    highp vec2 _pxDx = _ddx * uAtlasSize;',
            '    highp vec2 _pxDy = _ddy * uAtlasSize;',
            '    highp float _lod = clamp(0.5 * log2(max(max(dot(_pxDx, _pxDx), dot(_pxDy, _pxDy)), 1.0)), 0.0, 2.0);',
            '    highp vec2 _inset = min(vAtlasRect.zw * 0.45, (0.55 * exp2(_lod)) * uAtlasTexel);',
            '    highp vec2 _aUv = clamp(vAtlasRect.xy + _inset + _tUv * max(vec2(0.0), vAtlasRect.zw - _inset * 2.0), vAtlasRect.xy + _inset, vAtlasRect.xy + vAtlasRect.zw - _inset);',
            '    vec4 texelColor = textureGrad(map, _aUv, _ddx, _ddy);',
            '  #else',
            '    highp vec2 _inset = uAtlasTexel * 0.6;',
            '    highp vec2 _aUv = vAtlasRect.xy + _inset + _tUv * max(vec2(0.0), vAtlasRect.zw - _inset * 2.0);',
            '    vec4 texelColor = texture2D(map, _aUv);',
            '  #endif',
            '  texelColor = mapTexelToLinear(texelColor);',
            '  diffuseColor *= texelColor;',
            '#endif'
          ].join('\n'));
      };
    }
    if (m.roughnessMap) m.roughnessMap.dispose();
    if (m.normalMap) m.normalMap.dispose();
    if (m.metalnessMap) m.metalnessMap.dispose();
    if (m.aoMap) m.aoMap.dispose();
    if (m.emissiveMap) m.emissiveMap.dispose();
    m.dispose();
    return lm;
  }

  // Cache local (IndexedDB) dos chunks atlasados da cidade
  const MAP_CACHE_DB_NAME = 'brasilrp_map_cache_v2_atlas';
  const MAP_CACHE_STORE = 'chunks';
  const MAP_CACHE_FLAG = 'brasilrp_map_cached_v2_atlas';
  try { if (window.indexedDB) indexedDB.deleteDatabase('brasilrp_map_cache_v1'); } catch (e) {}
  let mapCacheDbPromise = null;

  function openMapCacheDB() {
    if (mapCacheDbPromise) return mapCacheDbPromise;
    if (!window.indexedDB) return Promise.resolve(null);
    mapCacheDbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(MAP_CACHE_DB_NAME, 1);
        req.onupgradeneeded = (e) => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains(MAP_CACHE_STORE)) {
            db.createObjectStore(MAP_CACHE_STORE);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch (e) {
        resolve(null);
      }
    });
    return mapCacheDbPromise;
  }

  async function getCachedChunkBuffer(key) {
    const db = await openMapCacheDB();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(MAP_CACHE_STORE, 'readonly');
        const req = tx.objectStore(MAP_CACHE_STORE).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch (e) {
        resolve(null);
      }
    });
  }

  async function putCachedChunkBuffer(key, buf) {
    const db = await openMapCacheDB();
    if (!db || !buf) return;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(MAP_CACHE_STORE, 'readwrite');
        tx.objectStore(MAP_CACHE_STORE).put(buf, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch (e) {
        resolve();
      }
    });
  }

  function processLoadedGLTF(gltf, isMapChunk) {
    const mapRecvShadow = Boolean(gfxQualities[currentGfxQuality]?.shadows);
    gltf.scene.traverse((obj) => {
      if (obj.isMesh) {
        if (isMapChunk) {
          // Otimização de mapa: sem castShadow em prédios/árvores estáticos e conversão direta para MeshLambertMaterial
          obj.castShadow = false;
          obj.receiveShadow = mapRecvShadow;
          obj.matrixAutoUpdate = false;
          obj.updateMatrix();
          if (obj.material) {
            const isArr = Array.isArray(obj.material);
            const mats = isArr ? obj.material : [obj.material];
            const fastMats = mats.map((mat) => convertToFastMapMaterial(mat, obj));
            obj.material = isArr ? fastMats : fastMats[0];
          }
        } else {
          obj.castShadow = true;
          obj.receiveShadow = true;
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          const objAniso = (typeof save.anisotropy === 'number')
            ? Math.min(maxAniso, Math.max(1, save.anisotropy))
            : (isTvOrLowRam ? 1 : maxAniso);
          mats.forEach((m) => {
            if (!m) return;
            if (m.map) m.map.anisotropy = objAniso;
            if (m.roughnessMap) m.roughnessMap.anisotropy = objAniso;
            if (m.normalMap) m.normalMap.anisotropy = objAniso;
            if (m.isMeshStandardMaterial) {
              if (m.metalness > 0.35 || m.roughness < 0.28) {
                m.envMapIntensity = Math.max(m.envMapIntensity || 1.0, 1.4);
              } else {
                m.envMapIntensity = Math.min(m.envMapIntensity || 1.0, 0.72);
              }
            }
          });
        }
      }
    });
    gltf.scene.userData._animations = gltf.animations || [];
    return gltf.scene;
  }

  // === CONSTANTES DE STREAMING ESPACIAL E SOMBRAS (CALIBRAÇÃO FÁCIL) ===
  if (typeof window.BRASILRP_SMART_STREAM !== 'boolean') window.BRASILRP_SMART_STREAM = true;
  if (typeof window.BRASILRP_LC_HORIZON !== 'boolean') window.BRASILRP_LC_HORIZON = true;
  const MAP_STREAM_CFG = {
    BOOT_RADIUS: 180,                  // Boot leve: carrega só o entorno imediato do spawn
    ACTIVE_RADIUS: 240,                // Zona Ativa: chunks visíveis e com colisão
    PREFETCH_RADIUS: 420,              // Zona de Pré-carregamento base à frente (parado / a pé)
    SIDE_PREFETCH_MARGIN: 120,         // Margem lateral além da zona ativa
    REAR_PREFETCH_MARGIN: 70,          // Margem traseira menor (economiza banda/GPU)
    UNLOAD_RADIUS: 620,                // Zona de Descarregamento base
    HYSTERESIS_GAP: 150,               // Folga mínima entre PREFETCH_RADIUS e UNLOAD_RADIUS
    UNLOAD_GRACE_MS: 8000,             // Atraso (ms) fora da zona de unload antes de descartar
    WARMUP_BUDGET_MS: 2.5,             // Orçamento máximo por frame (ms) para warmup/upload GPU e dispose
    MAX_RESIDENT_CHUNKS: isHighEndDevice ? 52 : (isTvOrLowRam ? 14 : 28), // Cache LRU residente
    SHADOW_RADIUS: 50,                 // Raio curto de sombra dinâmica (castShadow)
    LOOKAHEAD_SEC: 3.5,                // Antecipação direcional base (parado / a pé)
    MAX_LOOKAHEAD_M: 200,              // Limite base do ponto de antecipação
    HIGH_SPEED_LOOKAHEAD_SEC: 6.5,     // Antecipação em alta velocidade (carro rápido)
    HIGH_SPEED_MAX_LOOKAHEAD_M: 380,   // Limite em alta velocidade
    HIGH_SPEED_PREFETCH_RADIUS: 720,   // Zona de prefetch frontal em alta velocidade
    HELI_PREFETCH_RADIUS: 980,         // Zona de prefetch frontal em helicóptero
    AIRPLANE_PREFETCH_RADIUS: 1220,    // Zona de prefetch frontal em avião
    HIGH_SPEED_THRESHOLD_MPS: 22.0     // ~80 km/h para atingir escala máxima
  };
  const _streamCamDir = new THREE.Vector3();
  let _lastStreamPx = null;
  let _lastStreamPz = null;
  let _lastStreamMs = 0;

  async function loadGLB(url, signal = null) {
    const isMapChunk = url.includes('/map/') || url.includes('chunk_');
    if (isMapChunk) {
      let buf = await getCachedChunkBuffer(url);
      if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');
      if (!buf) {
        const res = await fetch(url, signal ? { signal } : undefined);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        buf = await res.arrayBuffer();
        putCachedChunkBuffer(url, buf);
      }
      if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');
      return new Promise((resolve, reject) => {
        const basePath = url.substring(0, url.lastIndexOf('/') + 1);
        gltfLoader.parse(buf, basePath, (gltf) => {
          resolve(processLoadedGLTF(gltf, true));
        }, reject);
      });
    }
    return new Promise((resolve, reject) => {
      gltfLoader.load(url, (gltf) => {
        resolve(processLoadedGLTF(gltf, false));
      }, undefined, reject);
    });
  }

  let mapManifest = null;
  let activeMapMode = 'lc'; // 'lc' | 'ls'
  let selectedLobbyCity = 'lc';
  const loadedChunks = new Map();
  const pendingChunkWarmups = [];
  const pendingDisposals = [];
  let activeChunkLoads = 0;
  const qualityLevels = [
    { label: 'Curta', radius: 160 },
    { label: 'Média', radius: 240 },
    { label: 'Longa', radius: 360 }
  ];
  let qualityIdx = isTvOrLowRam ? 0 : 1;

  function disposeSingleMesh(obj) {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        if (m.map) m.map.dispose();
        m.dispose();
      });
    }
  }

  function disposeObject3D(root, staggered = false) {
    if (!root) return;
    if (staggered) {
      root.traverse((obj) => {
        if (obj.isMesh) pendingDisposals.push(obj);
      });
      return;
    }
    root.traverse(disposeSingleMesh);
  }

  function enqueueChunkWarmup(file, cx, cz, grp, targetVisible, prio = 1) {
    grp.visible = false;
    grp.matrixAutoUpdate = false;
    grp.updateMatrix();
    const textures = [];
    const meshes = [];
    grp.traverse((o) => {
      if (o.isMesh) {
        o.visible = false;
        meshes.push(o);
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => {
          if (m && m.map && !textures.includes(m.map)) textures.push(m.map);
        });
      }
    });
    const nowMs = performance.now();
    const entry = {
      cx,
      cz,
      group: grp,
      loading: false,
      abortCtrl: null,
      gpuReady: false,
      targetVisible: !!targetVisible,
      lastUsedMs: nowMs,
      outSinceMs: 0
    };
    loadedChunks.set(file, entry);
    pendingChunkWarmups.push({
      file,
      cx,
      cz,
      group: grp,
      entry,
      textures,
      meshes,
      texCursor: 0,
      cursor: 0,
      added: false,
      prio,
      enqueuedMs: nowMs
    });
  }

  function stepChunkWarmups() {
    const budgetMs = MAP_STREAM_CFG.WARMUP_BUDGET_MS || 2.5;
    const t0 = performance.now();

    // 1) Pré-upload GPU e revelação gradual de chunks dentro do orçamento por quadro
    if (pendingChunkWarmups.length > 0) {
      if (pendingChunkWarmups.length > 1) {
        pendingChunkWarmups.sort((a, b) => (a.prio - b.prio) || (a.enqueuedMs - b.enqueuedMs));
      }
      let texUploadsThisFrame = 0;
      while (pendingChunkWarmups.length > 0) {
        const item = pendingChunkWarmups[0];
        // Se o chunk foi descartado antes de terminar o warmup, pula
        if (!item || !item.entry || loadedChunks.get(item.file) !== item.entry) {
          pendingChunkWarmups.shift();
          continue;
        }

        // Fase 1: Pré-upload de texturas para GPU em segundo plano (mesmo ainda invisível!)
        if (item.texCursor < item.textures.length) {
          if (texUploadsThisFrame >= 1 && (performance.now() - t0) >= budgetMs) break;
          try { renderer.initTexture(item.textures[item.texCursor]); } catch (e) {}
          item.texCursor++;
          texUploadsThisFrame++;
          if ((performance.now() - t0) >= budgetMs) break;
          continue;
        }

        // Fase 2: Adiciona à cena (invisível) e ativa visibilidade interna das meshes em lotes
        if (!item.added) {
          item.added = true;
          item.group.visible = false;
          scene.add(item.group);
        }
        const meshes = item.meshes;
        const end = Math.min(meshes.length, item.cursor + 4);
        for (let i = item.cursor; i < end; i++) {
          meshes[i].visible = true;
        }
        item.cursor = end;
        if (item.cursor >= meshes.length) {
          item.entry.gpuReady = true;
          item.group.visible = Boolean(activeMapMode === 'lc' && item.entry.targetVisible);
          pendingChunkWarmups.shift();
        }
        if ((performance.now() - t0) >= budgetMs) break;
      }
    }

    // 2) Descarga gradual dentro do orçamento restante para evitar engasgos de GC
    let disposed = 0;
    while (disposed < 4 && pendingDisposals.length > 0 && (performance.now() - t0) < budgetMs) {
      disposeSingleMesh(pendingDisposals.pop());
      disposed++;
    }
  }

  let mapPreloaded = false;
  function hydrateRemainingChunksFromCache(chunks, radSq, px, pz) {
    let idx = 0;
    function next() {
      if (idx >= chunks.length) return;
      if (pendingChunkWarmups.length > 1) {
        setTimeout(next, 350);
        return;
      }
      const c = chunks[idx++];
      if (loadedChunks.has(c.file)) { setTimeout(next, 32); return; }
      loadGLB('models/map/' + c.file)
        .then((grp) => {
          const pCur = player.inCar ? player.inCar.pos : player.pos;
          const dx = c.cx - pCur.x;
          const dz = c.cz - pCur.z;
          const shouldShow = (dx * dx + dz * dz <= radSq);
          enqueueChunkWarmup(c.file, c.cx, c.cz, grp, shouldShow, shouldShow ? 0 : 2);
        })
        .catch(() => {})
        .finally(() => {
          const fastMoving = player.inCar && Math.abs(player.inCar.speed) > 12;
          setTimeout(next, fastMoving ? 800 : 480);
        });
    }
    setTimeout(next, 2500);
  }

  async function preloadAllMapChunks(px, pz) {
    if (!mapManifest || mapPreloaded) return;
    mapPreloaded = true;
    const chunks = mapManifest.chunks.slice().sort((a, b) => {
      const da = (a.cx - px) ** 2 + (a.cz - pz) ** 2;
      const db = (b.cx - px) ** 2 + (b.cz - pz) ** 2;
      return da - db;
    });
    // Boot leve: carrega apenas o entorno imediato do spawn e libera o gameplay
    const bootR = isTvOrLowRam ? Math.min(qualityLevels[qualityIdx].radius + 20, MAP_STREAM_CFG.BOOT_RADIUS) : MAP_STREAM_CFG.BOOT_RADIUS;
    const bootRadSq = bootR * bootR;
    let nearChunks = chunks.filter((c) => ((c.cx - px) ** 2 + (c.cz - pz) ** 2) <= bootRadSq);
    if (nearChunks.length === 0) nearChunks = chunks.slice(0, 4);

    const totalNear = Math.max(1, nearChunks.length);
    const batchSize = isTvOrLowRam ? 2 : 4;
    let done = 0;
    for (let i = 0; i < nearChunks.length; i += batchSize) {
      const slice = nearChunks.slice(i, i + batchSize);
      await Promise.all(slice.map((c) =>
        loadGLB('models/map/' + c.file)
          .then((grp) => {
            grp.visible = true;
            grp.matrixAutoUpdate = false;
            grp.updateMatrix();
            scene.add(grp);
            loadedChunks.set(c.file, { cx: c.cx, cz: c.cz, group: grp, loading: false, abortCtrl: null, gpuReady: true, targetVisible: true, lastUsedMs: performance.now(), outSinceMs: 0 });
          })
          .catch(() => {})
          .finally(() => {
            done++;
            if (ui.loadStatus) ui.loadStatus.textContent = `Carregando entorno do spawn (${done}/${totalNear})...`;
            if (ui.loadFill) ui.loadFill.style.width = `${55 + Math.round((done / totalNear) * 35)}%`;
          })
      ));
    }
    try { localStorage.setItem(MAP_CACHE_FLAG, '1'); } catch (e) {}
    try { renderer.compile(scene, camera); } catch (e) {}
  }

  let _lsFastFlyingLatch = false;
  async function updateChunkStreaming(px, pz) {
    const nowMs = performance.now();
    const shuttleSt = (window.BrasilAirplanes && window.BrasilAirplanes.getShuttleState) ? window.BrasilAirplanes.getShuttleState() : null;
    const isAirplane = Boolean(shuttleSt && shuttleSt.aboard);
    const py = isAirplane && shuttleSt.pos ? shuttleSt.pos.y : (player.inCar ? player.inCar.pos.y : player.pos.y);
    const isHeliAir = Boolean(player.inCar && player.inCar.isHelicopter && !player.inCar.grounded);
    const isHighCam = Boolean(isAirplane || (player.inCar && player.inCar.isHelicopter && py > 22) || py > 26);
    const heliGroundNow = isHeliAir ? (getGroundHeight(px, pz) ?? 0) : 0;
    const heliAgl = isHeliAir ? Math.max(0, py - heliGroundNow) : 0;
    // Até 500m acima do solo real em helicóptero, ou abaixo de 145m em avião (decolagem/aproximação/pouso no aeroporto!),
    // o mapa permanece em HD nítido com TODAS as texturas do Aeroporto LSIA carregadas!
    const isHighAirplane = isAirplane && py > 145;
    if (!isHeliAir && !isHighAirplane) {
      _lsFastFlyingLatch = false;
    } else if (_lsFastFlyingLatch) {
      if (!isHighAirplane && heliAgl < 470) _lsFastFlyingLatch = false;
    } else {
      if (isHighAirplane || heliAgl > 520) _lsFastFlyingLatch = true;
    }
    const isFastFlying = _lsFastFlyingLatch;

    // Far plane leve no chão (60 FPS) e expandido em altitude alta para renderizar os picos distantes
    const presetGroundFar = currentGfxQuality === 'low' ? 520 : currentGfxQuality === 'medium' ? 760 : currentGfxQuality === 'high' ? 1050 : 1250;
    let wantFar = presetGroundFar;
    let wantNear = 0.30;
    if (isHighCam) {
      const altT = Math.max(0, Math.min(1, (py - 22) / 200));
      wantFar = Math.round(presetGroundFar + (3000 - presetGroundFar) * altT);
      wantNear = py > 50 ? Math.min(1.40, 0.30 + ((py - 50) / 160) * 1.10) : 0.30;
    }
    if (Math.abs(camera.far - wantFar) > 4 || Math.abs(camera.near - wantNear) > 0.04) {
      camera.far = wantFar;
      camera.near = wantNear;
      camera.updateProjectionMatrix();
    }
    if (scene.fog) {
      scene.fog.density = isHighCam ? 0.00022 : 0.0014;
    }

    // Vetor velocidade real (carro, helicóptero, a pé ou avião via derivada de posição) + direção da câmera
    let vx = player.inCar ? (player.inCar.vel?.x || 0) : (player.velX || 0);
    let vz = player.inCar ? (player.inCar.vel?.z || 0) : (player.velZ || 0);
    if ((isAirplane || (Math.hypot(vx, vz) < 0.5)) && _lastStreamPx !== null && _lastStreamMs > 0) {
      const dtS = (nowMs - _lastStreamMs) / 1000;
      if (dtS >= 0.05 && dtS <= 1.5) {
        const dvx = (px - _lastStreamPx) / dtS;
        const dvz = (pz - _lastStreamPz) / dtS;
        if (Math.hypot(dvx, dvz) < 260) {
          vx = dvx;
          vz = dvz;
        }
      }
    }
    _lastStreamPx = px;
    _lastStreamPz = pz;
    _lastStreamMs = nowMs;

    camera.getWorldDirection(_streamCamDir);
    const cfLen = Math.hypot(_streamCamDir.x, _streamCamDir.z) || 1;
    const cfX = _streamCamDir.x / cfLen;
    const cfZ = _streamCamDir.z / cfLen;

    if (activeMapMode === 'ls' && window.BrasilLosSantos) {
      if (lcHorizonMesh) lcHorizonMesh.visible = false;
      window.BrasilLosSantos.updateStreaming(px, pz, false, isFastFlying, vx, vz, cfX, cfZ);
      return;
    }
    if (lcHorizonMesh) {
      lcHorizonMesh.visible = Boolean(window.BRASILRP_LC_HORIZON && activeMapMode === 'lc');
    }
    if (activeMapMode === 'lc' && window.BrasilLosSantos && window.BrasilLosSantos.setHorizonPreview) {
      if (isHighCam && px > 450) {
        try {
          window.BrasilLosSantos.init({
            scene,
            gltfLoader,
            renderer,
            waterMaterial: waterMat,
            isLowRam: isTvOrLowRam,
            maxAnisotropy: Math.min(16, (renderer.capabilities && renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 8) || 8),
            convertMaterial: convertToFastMapMaterial
          });
          window.BrasilLosSantos.setHorizonPreview(true, LS_HORIZON_OFFSET_X, LS_HORIZON_OFFSET_Z);
        } catch (e) {}
      } else {
        window.BrasilLosSantos.setHorizonPreview(false);
      }
    }
    if (!mapManifest) return;

    const speedMps = Math.hypot(vx || 0, vz || 0);
    const hasMoveDir = speedMps > 2.5;
    const mvX = hasMoveDir ? (vx / speedMps) : cfX;
    const mvZ = hasMoveDir ? (vz / speedMps) : cfZ;

    const speedT = Math.max(0, Math.min(1, (speedMps - 5.0) / Math.max(1.0, MAP_STREAM_CFG.HIGH_SPEED_THRESHOLD_MPS - 5.0)));
    const lookaheadSec = isAirplane
      ? 9.0
      : isHeliAir
        ? 7.5
        : (MAP_STREAM_CFG.LOOKAHEAD_SEC + (MAP_STREAM_CFG.HIGH_SPEED_LOOKAHEAD_SEC - MAP_STREAM_CFG.LOOKAHEAD_SEC) * speedT);
    const dynMaxLookaheadM = isAirplane
      ? 680
      : isHeliAir
        ? 520
        : (MAP_STREAM_CFG.MAX_LOOKAHEAD_M + (MAP_STREAM_CFG.HIGH_SPEED_MAX_LOOKAHEAD_M - MAP_STREAM_CFG.MAX_LOOKAHEAD_M) * speedT);

    const qActiveR = isAirplane
      ? 760
      : isHighCam
        ? 620
        : (isTvOrLowRam ? Math.max(qualityLevels[qualityIdx].radius, 200) : Math.max(qualityLevels[qualityIdx].radius, MAP_STREAM_CFG.ACTIVE_RADIUS));

    // Pré-carga direcional: raio frontal cresce com a velocidade (especialmente em helicóptero/avião), lados e trás menores
    const frontMaxCap = isAirplane
      ? MAP_STREAM_CFG.AIRPLANE_PREFETCH_RADIUS
      : isHeliAir
        ? MAP_STREAM_CFG.HELI_PREFETCH_RADIUS
        : MAP_STREAM_CFG.HIGH_SPEED_PREFETCH_RADIUS;
    const frontPrefetchR = Math.min(
      frontMaxCap,
      Math.max(qActiveR + 140, Math.round(MAP_STREAM_CFG.PREFETCH_RADIUS + speedMps * lookaheadSec))
    );
    const sidePrefetchR = isHighCam ? Math.max(qActiveR + 140, 740) : Math.max(qActiveR + MAP_STREAM_CFG.SIDE_PREFETCH_MARGIN, 360);
    const rearPrefetchR = isHighCam ? Math.max(qActiveR + 80, 620) : Math.max(qActiveR + MAP_STREAM_CFG.REAR_PREFETCH_MARGIN, 300);

    const qUnloadR = isHighCam
      ? Math.max(frontPrefetchR + 220, 1180)
      : Math.max(frontPrefetchR + MAP_STREAM_CFG.HYSTERESIS_GAP, MAP_STREAM_CFG.UNLOAD_RADIUS);
    const activeSq = qActiveR * qActiveR;
    const unloadSq = qUnloadR * qUnloadR;
    const smartMode = Boolean(window.BRASILRP_SMART_STREAM);

    // Cancela downloads na fila se o chunk saiu da zona de interesse
    for (const [file, entry] of loadedChunks.entries()) {
      if (entry.loading && entry.abortCtrl) {
        const dSq = (entry.cx - px) ** 2 + (entry.cz - pz) ** 2;
        if (dSq > unloadSq) {
          try { entry.abortCtrl.abort(); } catch (e) {}
          loadedChunks.delete(file);
        }
      }
    }

    // 3 Zonas com Histerese + atraso de descarte + cache LRU em memória quando há folga
    const evictable = [];
    let residentCount = 0;
    for (const [file, entry] of loadedChunks.entries()) {
      if (!entry.group) continue;
      residentCount++;
      const dx = entry.cx - px;
      const dz = entry.cz - pz;
      const dSq = dx * dx + dz * dz;
      const shouldBeVisible = (dSq <= activeSq);
      entry.targetVisible = shouldBeVisible;
      if (entry.gpuReady !== false) {
        entry.group.visible = shouldBeVisible;
      } else {
        entry.group.visible = false;
      }
      if (dSq <= unloadSq) {
        entry.lastUsedMs = nowMs;
        entry.outSinceMs = 0;
      } else {
        if (!entry.outSinceMs) entry.outSinceMs = nowMs;
        if (!smartMode || (nowMs - entry.outSinceMs) >= MAP_STREAM_CFG.UNLOAD_GRACE_MS) {
          evictable.push({ file, entry, dSq, lastUsedMs: entry.lastUsedMs || 0 });
        }
      }
    }

    const maxResident = smartMode ? (MAP_STREAM_CFG.MAX_RESIDENT_CHUNKS || 28) : 0;
    if (evictable.length > 0 && residentCount > maxResident) {
      evictable.sort((a, b) => (a.lastUsedMs - b.lastUsedMs) || (b.dSq - a.dSq));
      let toDrop = residentCount - maxResident;
      for (let i = 0; i < evictable.length && toDrop > 0; i++) {
        const ev = evictable[i];
        scene.remove(ev.entry.group);
        disposeObject3D(ev.entry.group, true);
        loadedChunks.delete(ev.file);
        toDrop--;
      }
    }

    const maxConcurrent = isTvOrLowRam ? 2 : (isHighEndDevice ? 4 : 3);
    if (activeChunkLoads < maxConcurrent) {
      const leadX = Math.max(-dynMaxLookaheadM, Math.min(dynMaxLookaheadM, vx * lookaheadSec));
      const leadZ = Math.max(-dynMaxLookaheadM, Math.min(dynMaxLookaheadM, vz * lookaheadSec));
      const lookX = px + leadX + cfX * 65;
      const lookZ = pz + leadZ + cfZ * 65;

      const candidates = [];
      for (const c of mapManifest.chunks) {
        if (loadedChunks.has(c.file)) continue;
        const dx = c.cx - px;
        const dz = c.cz - pz;
        const dSq = dx * dx + dz * dz;
        const dLen = Math.hypot(dx, dz) || 1;
        const dirX = dx / dLen;
        const dirZ = dz / dLen;
        const dotMove = dirX * mvX + dirZ * mvZ;
        const dotCam = dirX * cfX + dirZ * cfZ;
        const dotBest = hasMoveDir ? Math.max(dotMove, dotCam * 0.85) : dotCam;

        // Raio direcional: maior à frente do movimento, menor nos lados e atrás
        let dirMaxR = frontPrefetchR;
        if (smartMode) {
          if (dotBest >= 0.30) dirMaxR = frontPrefetchR;
          else if (dotBest >= -0.25) dirMaxR = sidePrefetchR;
          else dirMaxR = rearPrefetchR;
        }
        if (dSq > dirMaxR * dirMaxR) continue;

        const dLookSq = (c.cx - lookX) ** 2 + (c.cz - lookZ) ** 2;
        let prio = 2;
        if (dotBest >= 0.30) prio = 0;         // À frente do movimento / visão
        else if (dotBest >= -0.25) prio = 1;   // Laterais
        else prio = 2;                         // Atrás
        candidates.push({ c, prio, score: dLookSq * 0.65 + dSq * 0.35 });
      }
      candidates.sort((a, b) => a.prio - b.prio || a.score - b.score);

      for (let i = 0; i < candidates.length && activeChunkLoads < maxConcurrent; i++) {
        const cand = candidates[i];
        const c = cand.c;
        const abortCtrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
        activeChunkLoads++;
        loadedChunks.set(c.file, { cx: c.cx, cz: c.cz, group: null, loading: true, abortCtrl, gpuReady: false, targetVisible: false, lastUsedMs: nowMs, outSinceMs: 0 });
        loadGLB('models/map/' + c.file, abortCtrl ? abortCtrl.signal : null)
          .then((grp) => {
            if (abortCtrl && abortCtrl.signal.aborted) {
              disposeObject3D(grp, true);
              return;
            }
            const curEntry = loadedChunks.get(c.file);
            if (!curEntry) {
              disposeObject3D(grp, true);
              return;
            }
            const pNow = player.inCar ? player.inCar.pos : player.pos;
            const curDSq = (c.cx - pNow.x) ** 2 + (c.cz - pNow.z) ** 2;
            const shouldShow = (curDSq <= activeSq);
            // Separa carregar de mostrar: entra no warmup GPU em segundo plano antes de ficar visível
            enqueueChunkWarmup(c.file, c.cx, c.cz, grp, shouldShow, cand.prio);
          })
          .catch(() => {
            loadedChunks.delete(c.file);
          })
          .finally(() => {
            activeChunkLoads = Math.max(0, activeChunkLoads - 1);
          });
      }
    }
  }

  window.onAppLowMemory = function() {
    if (!mapManifest) return;
    const pCur = (typeof player !== 'undefined' && player) ? (player.inCar ? player.inCar.pos : player.pos) : { x: 0, z: 0 };
    const rad = qualityLevels[qualityIdx].radius;
    const keepSq = (rad + 40) * (rad + 40);
    for (let i = pendingChunkWarmups.length - 1; i >= 0; i--) {
      const w = pendingChunkWarmups[i];
      if (!w || ((w.cx - pCur.x) ** 2 + (w.cz - pCur.z) ** 2) > keepSq) {
        pendingChunkWarmups.splice(i, 1);
      }
    }
    for (const [file, entry] of loadedChunks.entries()) {
      if (!entry.group) continue;
      const dx = entry.cx - pCur.x;
      const dz = entry.cz - pCur.z;
      if (dx * dx + dz * dz > keepSq) {
        scene.remove(entry.group);
        disposeObject3D(entry.group, true);
        loadedChunks.delete(file);
      }
    }
  };

  // --- Colisão & Altura O(1) + Minimapa IA & Roteamento GPS ---
  let colMeta = null;
  let colGrid = null;
  // Camada extra (collision_floor.bin): por célula [piso inferior transitável (cm), início do obstáculo acima (cm)]
  // Permite passar embaixo de viadutos, passarelas, marquises e copas de árvores sem paredes invisíveis
  let colFloor = null;
  const mapAiImage = new Image();
  let mapAiReady = false;
  let mapAiCleanCanvas = null;
  let lcHorizonMesh = null;
  function ensureLcHorizonProxy() {
    if (lcHorizonMesh || !mapAiCleanCanvas || !colMeta || !window.BRASILRP_LC_HORIZON) return;
    try {
      const worldW = colMeta.W * colMeta.step;
      const worldH = colMeta.H * colMeta.step;
      const cx = colMeta.minX + worldW * 0.5;
      const cz = -(colMeta.minY + worldH * 0.5);
      const tex = new THREE.CanvasTexture(mapAiCleanCanvas);
      tex.encoding = THREE.sRGBEncoding;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = Math.min(4, maxAniso || 1);
      const geo = new THREE.PlaneGeometry(worldW, worldH);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshLambertMaterial({
        map: tex,
        alphaTest: 0.15,
        transparent: false,
        polygonOffset: true,
        polygonOffsetFactor: 4,
        polygonOffsetUnits: 4
      });
      lcHorizonMesh = new THREE.Mesh(geo, mat);
      lcHorizonMesh.position.set(cx, -2.4, cz);
      lcHorizonMesh.receiveShadow = false;
      lcHorizonMesh.castShadow = false;
      lcHorizonMesh.matrixAutoUpdate = false;
      lcHorizonMesh.updateMatrix();
      lcHorizonMesh.visible = Boolean(activeMapMode === 'lc');
      scene.add(lcHorizonMesh);
    } catch (e) {}
  }
  function buildCleanLcMapCanvas() {
    try {
      const cw = Math.min(1280, mapAiImage.width || 1280);
      const ch = Math.round(cw * ((mapAiImage.height || 1079) / Math.max(1, mapAiImage.width || 1149)));
      const c = document.createElement('canvas');
      c.width = cw;
      c.height = ch;
      const ctx = c.getContext('2d');
      ctx.drawImage(mapAiImage, 0, 0, cw, ch);
      const img = ctx.getImageData(0, 0, cw, ch);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        if (b >= g && b >= r && r <= 24 && g <= 34 && b <= 52) {
          d[i + 3] = 0;
        }
      }
      ctx.putImageData(img, 0, 0);
      mapAiCleanCanvas = c;
      ensureLcHorizonProxy();
    } catch (e) {}
  }
  mapAiImage.onload = () => {
    mapAiReady = true;
    buildCleanLcMapCanvas();
  };
  // Vista de cima REAL renderizada da geometria/texturas do mapa (tools/render_minimap.py); fallback na antiga
  mapAiImage.onerror = () => {
    if (!mapAiImage.src.includes('minimap_ai.jpg')) mapAiImage.src = 'images/minimap_ai.jpg';
  };
  mapAiImage.src = 'images/minimap_real.jpg';

  let fullMapZoom = 1.0;
  let fullMapPanX = 0;
  let fullMapPanY = 0;

  const gpsRoute = {
    active: false,
    target: new THREE.Vector3(),
    waypoints: [],
    beacon: null
  };

  function buildRealMapTexture() {
    // Mapa visual agora usa a textura de satélite/GPS gerada por IA (images/minimap_ai.jpg)
  }

  const trafficLights = [];
  const crosswalks = [];
  let trafficPhaseTimer = 0;

  const mcBuildings = [];
  const driveThrus = [];
  const extraSolidBoxes = [];

  const LSIA_OFFSET = { x: 3950, y: 0, z: -3270 };
  const lsiaGroup = new THREE.Group();
  lsiaGroup.name = 'LsiaUhdAirport';
  lsiaGroup.position.set(LSIA_OFFSET.x, LSIA_OFFSET.y, LSIA_OFFSET.z);
  lsiaGroup.visible = false;
  scene.add(lsiaGroup);
  const lsiaMeshes = [];
  let lsiaLoadingPromise = null;
  let lsiaLoaded = false;
  const _lsiaRay = new THREE.Raycaster();
  const _lsiaRayOrig = new THREE.Vector3();
  const _lsiaRayDir = new THREE.Vector3(0, -1, 0);

  const bridgeGroup = new THREE.Group();
  bridgeGroup.name = 'GoldenGateBridgeConnection';
  scene.add(bridgeGroup);
  let _bridgeInitialized = false;

  function syncBridgePosition() {
    if (activeMapMode === 'ls') {
      bridgeGroup.position.set(-LS_HORIZON_OFFSET_X, 0, -LS_HORIZON_OFFSET_Z);
    } else {
      bridgeGroup.position.set(0, 0, 0);
    }
  }

  function buildBridgeRoadAndLights() {
    // Usa textura real 2x2 (2 pistas vão, 2 pistas voltam) extraída do pack_de_ruas_by_lw3d_mods_e_edits.glb
    const texLoader = new THREE.TextureLoader();
    const roadTex = texLoader.load('images/bridge_road_2x2.jpg');
    roadTex.wrapS = THREE.RepeatWrapping;
    roadTex.wrapT = THREE.ClampToEdgeWrapping;
    roadTex.anisotropy = Math.min(8, maxAniso || 4);
    if (roadTex.colorSpace !== undefined && THREE.SRGBColorSpace) {
      roadTex.colorSpace = THREE.SRGBColorSpace;
    }
    roadTex.repeat.set(96, 1);
    const roadMat = new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: 0.85,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });

    const rampTex = texLoader.load('images/bridge_road_2x2.jpg');
    rampTex.wrapS = THREE.RepeatWrapping;
    rampTex.wrapT = THREE.ClampToEdgeWrapping;
    rampTex.anisotropy = Math.min(8, maxAniso || 4);
    if (rampTex.colorSpace !== undefined && THREE.SRGBColorSpace) {
      rampTex.colorSpace = THREE.SRGBColorSpace;
    }
    rampTex.repeat.set(0.65, 1);
    const rampMat = new THREE.MeshStandardMaterial({
      map: rampTex,
      roughness: 0.85,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });

    // Tabuleiro principal contínuo (x = 760..4060) com face superior exatamente em BRIDGE_DECK_Y
    const deckLen = BRIDGE_DECK_END_X - BRIDGE_DECK_START_X;
    const deckGeo = new THREE.BoxGeometry(deckLen, 0.9, BRIDGE_HALF_W * 2);
    const deckMesh = new THREE.Mesh(deckGeo, roadMat);
    deckMesh.position.set((BRIDGE_DECK_START_X + BRIDGE_DECK_END_X) * 0.5, BRIDGE_DECK_Y - 0.45, BRIDGE_Z);
    deckMesh.receiveShadow = true;
    bridgeGroup.add(deckMesh);

    // Guarda-corpos vermelho Golden Gate ao longo do tabuleiro
    const railMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.55, metalness: 0.35 });
    const railGeo = new THREE.BoxGeometry(deckLen, 1.35, 0.55);
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(railGeo, railMat);
      rail.position.set((BRIDGE_DECK_START_X + BRIDGE_DECK_END_X) * 0.5, BRIDGE_DECK_Y + 0.65, BRIDGE_Z + side * (BRIDGE_HALF_W - 0.25));
      bridgeGroup.add(rail);
    }

    // Rampas suaves segmentadas nas duas extremidades (LC e LS)
    const buildRamp = (x0, y0, x1, y1, steps) => {
      const segW = (x1 - x0) / steps;
      for (let i = 0; i < steps; i++) {
        const t0 = i / steps;
        const t1 = (i + 1) / steps;
        const s0 = t0 * t0 * (3 - 2 * t0);
        const s1 = t1 * t1 * (3 - 2 * t1);
        const ya = y0 + (y1 - y0) * s0;
        const yb = y0 + (y1 - y0) * s1;
        const xm = x0 + (i + 0.5) * segW;
        const ym = (ya + yb) * 0.5;
        const ang = Math.atan2(yb - ya, segW);
        const len = Math.hypot(segW, yb - ya) + 0.35;
        const seg = new THREE.Mesh(new THREE.BoxGeometry(len, 1.2, BRIDGE_HALF_W * 2), rampMat);
        seg.position.set(xm, ym - 0.6, BRIDGE_Z);
        seg.rotation.z = ang;
        bridgeGroup.add(seg);
        for (const side of [-1, 1]) {
          const r = new THREE.Mesh(new THREE.BoxGeometry(len, 1.25, 0.55), railMat);
          r.position.set(xm, ym + 0.6, BRIDGE_Z + side * (BRIDGE_HALF_W - 0.25));
          r.rotation.z = ang;
          bridgeGroup.add(r);
        }
      }
    };
    buildRamp(BRIDGE_START_X, 11.8, BRIDGE_DECK_START_X, BRIDGE_DECK_Y, 10);
    buildRamp(BRIDGE_DECK_END_X, BRIDGE_DECK_Y, BRIDGE_END_X, BRIDGE_LS_END_Y, 12);

    // Postes de iluminação com brilho âmbar (InstancedMesh = apenas 2 draw calls)
    const postPositions = [];
    for (let px = BRIDGE_START_X + 35; px <= BRIDGE_END_X - 35; px += 75) {
      const py = getBridgeGroundY(px, BRIDGE_Z) || BRIDGE_DECK_Y;
      postPositions.push({ x: px, y: py, z: BRIDGE_Z - (BRIDGE_HALF_W - 0.4) });
      postPositions.push({ x: px, y: py, z: BRIDGE_Z + (BRIDGE_HALF_W - 0.4) });
    }
    const poleGeo = new THREE.CylinderGeometry(0.14, 0.18, 6.2, 6);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.5, metalness: 0.5 });
    const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, postPositions.length);
    const bulbGeo = new THREE.SphereGeometry(0.45, 6, 6);
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
    const bulbInst = new THREE.InstancedMesh(bulbGeo, bulbMat, postPositions.length);
    const m4 = new THREE.Matrix4();
    postPositions.forEach((pp, idx) => {
      m4.makeTranslation(pp.x, pp.y + 3.1, pp.z);
      poleInst.setMatrixAt(idx, m4);
      m4.makeTranslation(pp.x, pp.y + 6.3, pp.z);
      bulbInst.setMatrixAt(idx, m4);
    });
    poleInst.instanceMatrix.needsUpdate = true;
    bulbInst.instanceMatrix.needsUpdate = true;
    bridgeGroup.add(poleInst);
    bridgeGroup.add(bulbInst);
  }

  function initGoldenGateBridge() {
    if (_bridgeInitialized) return;
    _bridgeInitialized = true;
    syncBridgePosition();
    buildBridgeRoadAndLights();
    gltfLoader.load('models/props/golden_gate_bridge.glb', (gltf) => {
      const base = gltf.scene;
      base.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(base);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const spanCount = 6;
      const spanLen = (BRIDGE_DECK_END_X - BRIDGE_DECK_START_X) / spanCount; // ~296m cada vão
      const sx = spanLen / Math.max(1, size.x);
      const sy = 2.35;
      const sz = 2.35;

      base.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = false;
          o.receiveShadow = true;
          o.frustumCulled = true;
        }
      });

      for (let i = 0; i < spanCount; i++) {
        const span = i === 0 ? base : base.clone();
        span.scale.set(sx, sy, sz);
        const cx = BRIDGE_DECK_START_X + (i + 0.5) * spanLen;
        span.position.set(
          cx - center.x * sx,
          -box.min.y * sy - 0.5,
          BRIDGE_Z - center.z * sz
        );
        span.matrixAutoUpdate = false;
        span.updateMatrix();
        bridgeGroup.add(span);
      }
    }, undefined, (err) => {
      console.warn('Falha ao carregar Golden Gate Bridge:', err);
    });
  }

  function isInLsiaArea(x, z) {
    return x >= 1800 && x <= 3550 && z >= -1350 && z <= 450;
  }

  function ensureLsiaLoaded() {
    if (lsiaLoaded) return Promise.resolve(true);
    if (lsiaLoadingPromise) return lsiaLoadingPromise;
    const files = [
      'models/map_lsia/lsia_6_4.glb',
      'models/map_lsia/lsia_6_5.glb',
      'models/map_lsia/lsia_7_4.glb',
      'models/map_lsia/lsia_7_5.glb'
    ];
    lsiaLoadingPromise = Promise.all(files.map((u) => new Promise((res) => {
      gltfLoader.load(u, (g) => res(g), undefined, () => res(null));
    }))).then((results) => {
      results.forEach((g) => {
        if (!g || !g.scene) return;
        g.scene.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = false;
            o.receiveShadow = true;
            o.frustumCulled = true;
            lsiaMeshes.push(o);
          }
        });
        lsiaGroup.add(g.scene);
      });
      lsiaGroup.updateMatrixWorld(true);
      lsiaLoaded = true;
      return true;
    }).catch(() => false);
    return lsiaLoadingPromise;
  }

  function getLsiaGroundY(x, z, refY = 20) {
    if (!isInLsiaArea(x, z)) return null;
    if (lsiaMeshes.length > 0) {
      lsiaGroup.updateMatrixWorld(true);
      _lsiaRayOrig.set(x, Math.max(refY + 6.0, 48.0), z);
      _lsiaRay.set(_lsiaRayOrig, _lsiaRayDir);
      _lsiaRay.far = 90.0;
      const hits = _lsiaRay.intersectObjects(lsiaMeshes, false);
      if (hits && hits.length > 0) return hits[0].point.y;
    }
    return 13.94;
  }

  function isOutsideIsland(x, z) {
    if (typeof activeGta5Interior !== 'undefined' && activeGta5Interior) return false;
    if (isOnBridge(x, z)) return false;
    if (activeMapMode === 'ls' && window.BrasilLosSantos) {
      return window.BrasilLosSantos.isOutsideIsland(x, z);
    }
    if (isInLsiaArea(x, z)) return false;
    return x < -924 || x > 788 || z < -1416 || z > 190;
  }

  const trafficLightGroups = { nsMats: null, ewMats: null };

  const streetLampState = {
    bulbMat: new THREE.MeshBasicMaterial({ color: 0x3a3f47, toneMapped: false }),
    haloMat: new THREE.MeshBasicMaterial({
      color: 0xffd27d,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    }),
    nightFactor: 0
  };

  async function setupTrafficLightsAndCrosswalks() {
    let nativeLights = [];
    try {
      const res = await fetch('models/map/traffic_lights.json');
      if (res.ok) nativeLights = await res.json();
    } catch (e) {
      console.warn('Falha ao carregar traffic_lights.json:', e);
    }
    if (!Array.isArray(nativeLights)) nativeLights = [];

    const nsMats = {
      r: new THREE.MeshBasicMaterial({ color: 0xff2244, toneMapped: false }),
      y: new THREE.MeshBasicMaterial({ color: 0x1a1500, toneMapped: false }),
      g: new THREE.MeshBasicMaterial({ color: 0x021a0c, toneMapped: false })
    };
    const ewMats = {
      r: new THREE.MeshBasicMaterial({ color: 0x180507, toneMapped: false }),
      y: new THREE.MeshBasicMaterial({ color: 0x1a1500, toneMapped: false }),
      g: new THREE.MeshBasicMaterial({ color: 0x00ff88, toneMapped: false })
    };
    trafficLightGroups.nsMats = nsMats;
    trafficLightGroups.ewMats = ewMats;

    const nsLights = nativeLights.filter((l) => l.axis === 'NS');
    const ewLights = nativeLights.filter((l) => l.axis === 'EW');
    const lensGeo = new THREE.SphereGeometry(0.135, 10, 8);
    const offsetsX = [-0.25, 0.25];
    const offsetsZ = [-0.155, 0.155];

    const buildInstancedLenses = (list, mats) => {
      if (list.length === 0) return;
      const total = list.length * 4;
      const rMesh = new THREE.InstancedMesh(lensGeo, mats.r, total);
      const yMesh = new THREE.InstancedMesh(lensGeo, mats.y, total);
      const gMesh = new THREE.InstancedMesh(lensGeo, mats.g, total);
      rMesh.frustumCulled = false;
      yMesh.frustumCulled = false;
      gMesh.frustumCulled = false;
      const dummy = new THREE.Object3D();
      let idx = 0;
      for (const tl of list) {
        const cosR = Math.cos(tl.ry);
        const sinR = Math.sin(tl.ry);
        for (const lx of offsetsX) {
          for (const lz of offsetsZ) {
            const wx = tl.x + lx * cosR + lz * sinR;
            const wz = tl.z - lx * sinR + lz * cosR;
            dummy.position.set(wx, tl.y + 0.175, wz);
            dummy.updateMatrix();
            rMesh.setMatrixAt(idx, dummy.matrix);

            dummy.position.set(wx, tl.y, wz);
            dummy.updateMatrix();
            yMesh.setMatrixAt(idx, dummy.matrix);

            dummy.position.set(wx, tl.y - 0.175, wz);
            dummy.updateMatrix();
            gMesh.setMatrixAt(idx, dummy.matrix);
            idx++;
          }
        }
        trafficLights.push({ x: tl.x, y: tl.y, z: tl.z, axis: tl.axis, state: 'RED' });
        crosswalks.push({ x: tl.x, z: tl.z, axis: tl.axis });
      }
      rMesh.instanceMatrix.needsUpdate = true;
      yMesh.instanceMatrix.needsUpdate = true;
      gMesh.instanceMatrix.needsUpdate = true;
      scene.add(rMesh, yMesh, gMesh);
    };

    buildInstancedLenses(nsLights, nsMats);
    buildInstancedLenses(ewLights, ewMats);

    initDestructibleProps(nativeLights);
  }

  // --- Postes, Placas, Hidrantes e Cones Destrutíveis (Física GTA) ---
  const destructibleProps = [];
  function initDestructibleProps(nativeLights) {
    const poleGeo = new THREE.CylinderGeometry(0.08, 0.11, 4.4, 6);
    poleGeo.translate(0, 2.2, 0);
    const armGeo = new THREE.BoxGeometry(0.95, 0.12, 0.16);
    armGeo.translate(0.45, 4.25, 0);
    const poleMat = new THREE.MeshLambertMaterial({ color: 0x5f6b7a });
    const lampMat = streetLampState.bulbMat;
    const lampHaloGeo = new THREE.ConeGeometry(1.85, 4.15, 10, 1, true);
    lampHaloGeo.translate(0, -2.075, 0);
    const lampPoolGeo = new THREE.CircleGeometry(2.6, 12);
    lampPoolGeo.rotateX(-Math.PI / 2);

    const coneGeo = new THREE.ConeGeometry(0.24, 0.72, 7);
    coneGeo.translate(0, 0.36, 0);
    const coneMat = new THREE.MeshLambertMaterial({ color: 0xff6d00 });

    const hydrantGeo = new THREE.CylinderGeometry(0.16, 0.19, 0.85, 7);
    hydrantGeo.translate(0, 0.425, 0);
    const hydrantMat = new THREE.MeshLambertMaterial({ color: 0xd50000 });

    const signPoleGeo = new THREE.CylinderGeometry(0.045, 0.055, 2.5, 6);
    signPoleGeo.translate(0, 1.25, 0);
    const signBoardGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.05, 8);
    const signMat = new THREE.MeshLambertMaterial({ color: 0xe53935 });

    const placed = [];
    const farEnough = (x, z, minD) => {
      for (let i = 0; i < placed.length; i++) {
        const dx = placed[i].x - x;
        const dz = placed[i].z - z;
        if (dx * dx + dz * dz < minD * minD) return false;
      }
      return true;
    };

    const spawnProp = (kind, x, z, yaw = 0) => {
      const gy = getGroundHeight(x, z);
      if (gy === null || gy < -28 || gy > 70) return;
      const grp = new THREE.Group();
      grp.position.set(x, gy, z);
      grp.rotation.y = yaw;
      grp.visible = false;

      if (kind === 'pole') {
        grp.add(new THREE.Mesh(poleGeo, poleMat));
        const arm = new THREE.Mesh(armGeo, poleMat);
        grp.add(arm);
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.16), lampMat);
        bulb.position.set(0.75, 4.18, 0);
        grp.add(bulb);
        const beam = new THREE.Mesh(lampHaloGeo, streetLampState.haloMat);
        beam.position.set(0.75, 4.16, 0);
        beam.name = 'PoleLightBeam';
        grp.add(beam);
        const pool = new THREE.Mesh(lampPoolGeo, streetLampState.haloMat);
        pool.position.set(0.75, 0.06, 0);
        pool.name = 'PoleLightPool';
        grp.add(pool);
      } else if (kind === 'cone') {
        grp.add(new THREE.Mesh(coneGeo, coneMat));
      } else if (kind === 'hydrant') {
        grp.add(new THREE.Mesh(hydrantGeo, hydrantMat));
      } else {
        grp.add(new THREE.Mesh(signPoleGeo, poleMat));
        const sb = new THREE.Mesh(signBoardGeo, signMat);
        sb.rotation.x = Math.PI * 0.5;
        sb.position.set(0, 2.25, 0);
        grp.add(sb);
      }

      scene.add(grp);
      placed.push({ x, z });
      destructibleProps.push({
        kind,
        mesh: grp,
        homeX: x,
        homeY: gy,
        homeZ: z,
        homeYaw: yaw,
        pos: new THREE.Vector3(x, gy, z),
        vel: new THREE.Vector3(),
        fallAxis: new THREE.Vector3(1, 0, 0),
        fallAngle: 0,
        fallSpeed: 0,
        state: 'intact', // 'intact' | 'falling' | 'fallen'
        resetTimer: 0,
        radius: kind === 'pole' ? 0.55 : 0.45,
        massFactor: kind === 'pole' ? 0.94 : 0.985
      });
    };

    // 1. Postes/placas nas esquinas dos semáforos
    for (let i = 0; i < nativeLights.length; i++) {
      const tl = nativeLights[i];
      const ox = tl.x + (i % 2 === 0 ? 1.8 : -1.8);
      const oz = tl.z + (i % 3 === 0 ? 1.8 : -1.8);
      if (!isOutsideIsland(ox, oz) && farEnough(ox, oz, 10)) {
        spawnProp(i % 4 === 0 ? 'sign' : 'pole', ox, oz, tl.ry || 0);
      }
    }

    // 2. Postes, hidrantes e cones ao longo das calçadas das avenidas
    if (colMeta && roadGrid) {
      const step = 14;
      for (let x = -720; x <= 620 && destructibleProps.length < 340; x += step) {
        for (let z = -1250; z <= 140 && destructibleProps.length < 340; z += step) {
          if (isOutsideIsland(x, z)) continue;
          const c = getRoadCellAt(x, z);
          if (c !== 2) continue;
          const nearRoad =
            getRoadCellAt(x + 3.2, z) === 1 ||
            getRoadCellAt(x - 3.2, z) === 1 ||
            getRoadCellAt(x, z + 3.2) === 1 ||
            getRoadCellAt(x, z - 3.2) === 1;
          if (!nearRoad || !farEnough(x, z, 22)) continue;
          const r = Math.abs((x * 73 + z * 37) % 10);
          const kind = r < 5 ? 'pole' : (r < 7 ? 'sign' : (r < 9 ? 'cone' : 'hydrant'));
          spawnProp(kind, x, z, (r * 0.6));
        }
      }
    }
  }

  function updateDestructibleProps(dt) {
    if (destructibleProps.length === 0) return;
    const refPos = player.inCar ? player.inCar.pos : player.pos;
    const activeCars = [];
    for (const v of vehicles) activeCars.push({ pos: v.pos, vel: v.vel, rad: 1.55 });
    for (const tc of trafficCars) {
      if (Math.abs(tc.pos.x - refPos.x) < 90 && Math.abs(tc.pos.z - refPos.z) < 90) {
        const vx = Math.sin(tc.yaw) * tc.speed;
        const vz = Math.cos(tc.yaw) * tc.speed;
        activeCars.push({ pos: tc.pos, vel: new THREE.Vector3(vx, 0, vz), rad: tc.radius || 1.4 });
      }
    }

    for (let i = 0; i < destructibleProps.length; i++) {
      const p = destructibleProps[i];
      const dxR = p.pos.x - refPos.x;
      const dzR = p.pos.z - refPos.z;
      const distSq = dxR * dxR + dzR * dzR;

      if (distSq > 95 * 95) {
        if (p.mesh.visible) p.mesh.visible = false;
        if (p.state !== 'intact' && distSq > 125 * 125) {
          p.state = 'intact';
          p.pos.set(p.homeX, p.homeY, p.homeZ);
          p.vel.set(0, 0, 0);
          p.fallAngle = 0;
          p.fallSpeed = 0;
          p.mesh.position.copy(p.pos);
          p.mesh.quaternion.setFromEuler(new THREE.Euler(0, p.homeYaw, 0));
        }
        continue;
      }
      if (!p.mesh.visible) p.mesh.visible = true;

      if (p.state === 'intact') {
        for (let ci = 0; ci < activeCars.length; ci++) {
          const c = activeCars[ci];
          const dx = p.pos.x - c.pos.x;
          const dz = p.pos.z - c.pos.z;
          const hitR = p.radius + c.rad;
          if (dx * dx + dz * dz < hitR * hitR && Math.abs(p.pos.y - c.pos.y) < 3.5) {
            const spd = Math.hypot(c.vel.x, c.vel.z);
            if (spd < 1.2 && p.kind === 'pole') continue;
            p.state = 'falling';
            p.resetTimer = 18.0;
            const dirX = spd > 0.5 ? c.vel.x / spd : (dx || 0.01);
            const dirZ = spd > 0.5 ? c.vel.z / spd : (dz || 0.01);
            const len = Math.hypot(dirX, dirZ) || 1;
            const nx = dirX / len;
            const nz = dirZ / len;
            const launch = Math.max(4.5, Math.min(22, spd * 0.85));
            p.vel.set(nx * launch, p.kind === 'cone' ? 4.8 : 2.8, nz * launch);
            p.fallAxis.set(nz, 0, -nx).normalize();
            p.fallSpeed = Math.min(9.5, 3.2 + spd * 0.35);
            c.vel.multiplyScalar(p.massFactor);
            if (player.inCar && c.pos === player.inCar.pos) {
              AudioFX.crash('pole', Math.min(1.0, spd / 22));
              vibrate(35);
            }
            break;
          }
        }
      } else if (p.state === 'falling') {
        p.vel.y -= 20 * dt;
        p.pos.addScaledVector(p.vel, dt);
        const gy = getGroundHeight(p.pos.x, p.pos.z) ?? p.homeY;
        if (p.pos.y <= gy) {
          p.pos.y = gy;
          p.vel.x *= 0.65;
          p.vel.z *= 0.65;
          if (Math.abs(p.vel.y) > 2.2) {
            p.vel.y = -p.vel.y * 0.32;
          } else {
            p.vel.y = 0;
          }
        }
        p.fallAngle = Math.min(Math.PI * 0.52, p.fallAngle + p.fallSpeed * dt);
        p.mesh.position.copy(p.pos);
        const qBase = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, p.homeYaw, 0));
        const qFall = new THREE.Quaternion().setFromAxisAngle(p.fallAxis, p.fallAngle);
        p.mesh.quaternion.copy(qFall).multiply(qBase);

        if (p.fallAngle >= Math.PI * 0.5 && p.vel.lengthSq() < 0.25) {
          p.state = 'fallen';
        }
      } else if (p.state === 'fallen') {
        p.resetTimer -= dt;
        if (p.resetTimer <= 0 && distSq > 45 * 45) {
          p.state = 'intact';
          p.pos.set(p.homeX, p.homeY, p.homeZ);
          p.fallAngle = 0;
          p.mesh.position.copy(p.pos);
          p.mesh.quaternion.setFromEuler(new THREE.Euler(0, p.homeYaw, 0));
        }
      }
    }
  }

  function updateTrafficLights(dt) {
    trafficPhaseTimer = (trafficPhaseTimer + dt) % 24.0;
    // 0..9: NS Verde / EW Vermelho | 9..12: NS Amarelo | 12..21: NS Vermelho / EW Verde | 21..24: EW Amarelo
    let nsState = 'RED', ewState = 'RED';
    if (trafficPhaseTimer < 9.0) { nsState = 'GREEN'; ewState = 'RED'; }
    else if (trafficPhaseTimer < 12.0) { nsState = 'YELLOW'; ewState = 'RED'; }
    else if (trafficPhaseTimer < 21.0) { nsState = 'RED'; ewState = 'GREEN'; }
    else { nsState = 'RED'; ewState = 'YELLOW'; }

    if (trafficLightGroups.nsMats) {
      trafficLightGroups.nsMats.r.color.setHex(nsState === 'RED' ? 0xff2244 : 0x1a0608);
      trafficLightGroups.nsMats.y.color.setHex(nsState === 'YELLOW' ? 0xffbe00 : 0x1f1700);
      trafficLightGroups.nsMats.g.color.setHex(nsState === 'GREEN' ? 0x00ff88 : 0x031c0e);
    }
    if (trafficLightGroups.ewMats) {
      trafficLightGroups.ewMats.r.color.setHex(ewState === 'RED' ? 0xff2244 : 0x1a0608);
      trafficLightGroups.ewMats.y.color.setHex(ewState === 'YELLOW' ? 0xffbe00 : 0x1f1700);
      trafficLightGroups.ewMats.g.color.setHex(ewState === 'GREEN' ? 0x00ff88 : 0x031c0e);
    }
    for (const tl of trafficLights) {
      tl.state = tl.axis === 'NS' ? nsState : ewState;
    }
  }

  let roadGrid = null;
  let roadGridN = 1024;
  let roadGraph3d = null;
  let roadGraph3dCells = null;

  function buildRoadGraph3dIndex(g) {
    if (!g || !g.n || !g.gx || !g.gy) return null;
    const cells = new Map();
    const G = g.g || 512;
    for (let i = 0; i < g.n; i++) {
      const key = g.gy[i] * G + g.gx[i];
      let arr = cells.get(key);
      if (!arr) {
        arr = [];
        cells.set(key, arr);
      }
      arr.push(i);
    }
    return cells;
  }

  function snapNode3D(wx, wy, wz, maxR = 45) {
    if (!roadGraph3d || !roadGraph3dCells || !colMeta) return -1;
    const g = roadGraph3d;
    const G = g.g || 512;
    const worldW = colMeta.W * colMeta.step;
    const worldH = colMeta.H * colMeta.step;
    const gx0 = Math.max(0, Math.min(G - 1, Math.floor(((wx - colMeta.minX) / worldW) * G)));
    const gy0 = Math.max(0, Math.min(G - 1, Math.floor((1.0 - (-wz - colMeta.minY) / worldH) * G)));
    const cellSize = Math.min(worldW, worldH) / G;
    const useY = wy !== null && wy !== undefined && Number.isFinite(wy);

    let bestIdx = -1;
    let bestScore = Infinity;

    for (let r = 0; r <= maxR; r++) {
      if (bestIdx >= 0 && r > 1) {
        const minRingDist = Math.max(0, (r - 1) * cellSize);
        if (minRingDist * minRingDist > bestScore) break;
      }
      const yMin = Math.max(0, gy0 - r), yMax = Math.min(G - 1, gy0 + r);
      const xMin = Math.max(0, gx0 - r), xMax = Math.min(G - 1, gx0 + r);
      for (let cy = yMin; cy <= yMax; cy++) {
        for (let cx = xMin; cx <= xMax; cx++) {
          if (r > 0 && cy !== yMin && cy !== yMax && cx !== xMin && cx !== xMax) continue;
          const bucket = roadGraph3dCells.get(cy * G + cx);
          if (!bucket) continue;
          for (let k = 0; k < bucket.length; k++) {
            const idx = bucket[k];
            const dx = g.x[idx] - wx;
            const dz = g.z[idx] - wz;
            let score = dx * dx + dz * dz;
            if (useY) {
              const dy = g.y[idx] - wy;
              score += dy * dy * 324.0; // 1m de desnivel pesa como 18m horizontais (nao pula para ponte acima)
            }
            if (score < bestScore) {
              bestScore = score;
              bestIdx = idx;
            }
          }
        }
      }
    }
    return bestIdx;
  }

  function computeGpsRoute3D(startX, startZ, endX, endZ, startY, endY) {
    const g = roadGraph3d;
    if (!g || !roadGraph3dCells || !colMeta || !g.n) return null;
    const sIdx = snapNode3D(startX, startY, startZ, 140);
    const tIdx = snapNode3D(endX, endY, endZ, 140);
    if (sIdx < 0 || tIdx < 0) return null;
    if (sIdx === tIdx) {
      return [
        { x: startX, y: g.y[sIdx], z: startZ },
        { x: endX, y: g.y[tIdx], z: endZ }
      ];
    }

    const N = g.n;
    const gx = g.x, gy = g.y, gz = g.z, adj = g.adj;
    const tx = gx[tIdx], ty = gy[tIdx], tz = gz[tIdx];

    const gScore = new Float32Array(N);
    gScore.fill(1e30);
    const parent = new Int32Array(N);
    parent.fill(-1);
    const closed = new Uint8Array(N);

    // Min-heap [f, nodeIdx]
    const heapF = [];
    const heapN = [];
    const pushHeap = (f, node) => {
      let i = heapN.length;
      heapF.push(f);
      heapN.push(node);
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heapF[p] <= f) break;
        heapF[i] = heapF[p];
        heapN[i] = heapN[p];
        i = p;
      }
      heapF[i] = f;
      heapN[i] = node;
    };
    const popHeap = () => {
      const top = heapN[0];
      const lastF = heapF.pop();
      const lastN = heapN.pop();
      const len = heapN.length;
      if (len > 0) {
        let i = 0;
        while (true) {
          let l = i * 2 + 1, r = l + 1, best = i;
          if (l < len && heapF[l] < (best === i ? lastF : heapF[best])) best = l;
          if (r < len && heapF[r] < (best === i ? lastF : heapF[best])) best = r;
          if (best === i) break;
          heapF[i] = heapF[best];
          heapN[i] = heapN[best];
          i = best;
        }
        heapF[i] = lastF;
        heapN[i] = lastN;
      }
      return top;
    };

    const h0 = Math.hypot(gx[sIdx] - tx, (gy[sIdx] - ty) * 1.5, gz[sIdx] - tz);
    gScore[sIdx] = 0;
    pushHeap(h0, sIdx);

    let found = false;
    let bestClosest = sIdx;
    let bestClosestH = h0;
    let iters = 0;
    const maxIters = 32000;

    while (heapN.length > 0 && iters++ < maxIters) {
      const u = popHeap();
      if (closed[u]) continue;
      closed[u] = 1;
      if (u === tIdx) { found = true; break; }

      const hCur = Math.hypot(gx[u] - tx, (gy[u] - ty) * 1.5, gz[u] - tz);
      if (hCur < bestClosestH) {
        bestClosestH = hCur;
        bestClosest = u;
      }

      const ux = gx[u], uy = gy[u], uz = gz[u];
      const ug = gScore[u];
      const neighbors = adj[u];
      if (!neighbors) continue;
      for (let k = 0; k < neighbors.length; k++) {
        const v = neighbors[k];
        if (closed[v]) continue;
        const stepCost = Math.hypot(gx[v] - ux, (gy[v] - uy) * 1.4, gz[v] - uz);
        const ng = ug + stepCost;
        if (ng < gScore[v]) {
          gScore[v] = ng;
          parent[v] = u;
          const hv = Math.hypot(gx[v] - tx, (gy[v] - ty) * 1.5, gz[v] - tz);
          pushHeap(ng + hv, v);
        }
      }
    }

    const endNode = found ? tIdx : bestClosest;
    if (!found && endNode === sIdx) return null;

    const rawPts = [];
    let cur = endNode;
    let guard = 0;
    while (cur !== -1 && guard++ < N) {
      rawPts.push({ x: gx[cur], y: gy[cur], z: gz[cur] });
      cur = parent[cur];
    }
    rawPts.reverse();
    if (rawPts.length === 0) return null;

    // Suaviza removendo pontos quase colineares no mesmo nivel vertical, mantendo curvas e rampas
    const smooth = [{ x: startX, y: startY ?? gy[sIdx], z: startZ }];
    for (let i = 0; i < rawPts.length; i++) {
      const pt = rawPts[i];
      if (i === 0 || i === rawPts.length - 1) {
        smooth.push(pt);
        continue;
      }
      const prev = smooth[smooth.length - 1];
      const next = rawPts[i + 1];
      const dPrev = Math.hypot(pt.x - prev.x, pt.z - prev.z);
      const dy = Math.abs(pt.y - prev.y) + Math.abs(next.y - pt.y);
      if (dy > 0.35 || dPrev > 7.5) {
        smooth.push(pt);
      } else {
        const v1x = pt.x - prev.x, v1z = pt.z - prev.z;
        const v2x = next.x - pt.x, v2z = next.z - pt.z;
        const l1 = Math.hypot(v1x, v1z), l2 = Math.hypot(v2x, v2z);
        if (l1 > 0.01 && l2 > 0.01) {
          const dot = (v1x * v2x + v1z * v2z) / (l1 * l2);
          if (dot < 0.992) smooth.push(pt);
        }
      }
    }
    smooth.push({ x: endX, y: endY ?? gy[endNode], z: endZ });
    return smooth;
  }

  function getRoadCellAt(wx, wz) {
    if (activeMapMode === 'ls') return 0;
    if (!colMeta || !roadGrid) return 2;
    const N = roadGridN;
    const worldW = colMeta.W * colMeta.step;
    const worldH = colMeta.H * colMeta.step;
    const gx = Math.floor(((wx - colMeta.minX) / worldW) * N);
    const gy = Math.floor((1.0 - (-wz - colMeta.minY) / worldH) * N);
    if (gx < 0 || gy < 0 || gx >= N || gy >= N) return 0;
    return roadGrid[gy * N + gx];
  }

  function snapNodeToNearestRoad(gx0, gy0, N, maxR = 75) {
    if (roadGrid[gy0 * N + gx0] === 1) return [gx0, gy0];
    let best = null;
    let bestD2 = 1e9;
    for (let r = 1; r <= maxR; r++) {
      const yMin = Math.max(0, gy0 - r), yMax = Math.min(N - 1, gy0 + r);
      const xMin = Math.max(0, gx0 - r), xMax = Math.min(N - 1, gx0 + r);
      for (let y = yMin; y <= yMax; y++) {
        for (let x = xMin; x <= xMax; x++) {
          if (y !== yMin && y !== yMax && x !== xMin && x !== xMax) continue;
          if (roadGrid[y * N + x] === 1) {
            const d2 = (x - gx0) * (x - gx0) + (y - gy0) * (y - gy0);
            if (d2 < bestD2) { bestD2 = d2; best = [x, y]; }
          }
        }
      }
      if (best) return best;
    }
    return [gx0, gy0];
  }

  function computeLcOnlyRoute(startX, startZ, endX, endZ, syRef, endY = null) {
    if (roadGraph3d && roadGraph3dCells && colMeta) {
      const route3d = computeGpsRoute3D(startX, startZ, endX, endZ, syRef, endY);
      if (route3d && route3d.length >= 2) return route3d;
    }
    if (!colMeta || !roadGrid) return [{ x: startX, z: startZ }, { x: endX, z: endZ }];
    const N = roadGridN;
    const worldW = colMeta.W * colMeta.step;
    const worldH = colMeta.H * colMeta.step;

    const toNode = (wx, wz) => {
      const gx = Math.floor(((wx - colMeta.minX) / worldW) * N);
      const gy = Math.floor((1.0 - (-wz - colMeta.minY) / worldH) * N);
      return [Math.max(0, Math.min(N - 1, gx)), Math.max(0, Math.min(N - 1, gy))];
    };
    const toWorld = (gx, gy) => ({
      x: colMeta.minX + ((gx + 0.5) / N) * worldW,
      z: -(colMeta.minY + (1.0 - (gy + 0.5) / N) * worldH)
    });

    const rawStart = toNode(startX, startZ);
    const rawEnd = toNode(endX, endZ);
    const [sx, sy] = snapNodeToNearestRoad(rawStart[0], rawStart[1], N, 75);
    const [tx, ty] = snapNodeToNearestRoad(rawEnd[0], rawEnd[1], N, 75);
    const startIdx = sy * N + sx;
    const targetIdx = ty * N + tx;
    if (startIdx === targetIdx) return [{ x: startX, z: startZ }, { x: endX, z: endZ }];

    const total = N * N;
    const nodeHeightCache = new Float32Array(total).fill(NaN);
    const getNodeHeight = (gx, gy) => {
      const idx = gy * N + gx;
      let h = nodeHeightCache[idx];
      if (!Number.isNaN(h)) return h;
      const w = toWorld(gx, gy);
      const gh = getGroundHeight(w.x, w.z);
      h = (gh !== null && Number.isFinite(gh)) ? gh : -999;
      nodeHeightCache[idx] = h;
      return h;
    };

    const gScore = new Float32Array(total).fill(1e9);
    const prev = new Int32Array(total).fill(-1);
    const closed = new Uint8Array(total);
    gScore[startIdx] = 0;

    const heapIdx = [startIdx];
    const heapF = [Math.hypot(tx - sx, ty - sy)];
    const pushHeap = (node, f) => {
      heapIdx.push(node); heapF.push(f);
      let i = heapIdx.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heapF[p] <= heapF[i]) break;
        [heapIdx[p], heapIdx[i]] = [heapIdx[i], heapIdx[p]];
        [heapF[p], heapF[i]] = [heapF[i], heapF[p]];
        i = p;
      }
    };
    const popHeap = () => {
      const top = heapIdx[0];
      const lastI = heapIdx.pop();
      const lastF = heapF.pop();
      if (heapIdx.length > 0) {
        heapIdx[0] = lastI; heapF[0] = lastF;
        let i = 0, n = heapIdx.length;
        while (true) {
          let l = i * 2 + 1, r = l + 1, s = i;
          if (l < n && heapF[l] < heapF[s]) s = l;
          if (r < n && heapF[r] < heapF[s]) s = r;
          if (s === i) break;
          [heapIdx[i], heapIdx[s]] = [heapIdx[s], heapIdx[i]];
          [heapF[i], heapF[s]] = [heapF[s], heapF[i]];
          i = s;
        }
      }
      return top;
    };

    const dxs = [1, -1, 0, 0, 1, 1, -1, -1];
    const dys = [0, 0, 1, -1, 1, -1, 1, -1];
    const dcost = [1, 1, 1, 1, 1.414, 1.414, 1.414, 1.414];
    let found = false;
    let iters = 0;

    while (heapIdx.length > 0 && iters < 320000) {
      iters++;
      const cur = popHeap();
      if (cur === targetIdx) { found = true; break; }
      if (closed[cur]) continue;
      closed[cur] = 1;
      const cx = cur % N;
      const cy = (cur / N) | 0;
      const curH = getNodeHeight(cx, cy);
      for (let i = 0; i < 8; i++) {
        const nx = cx + dxs[i];
        const ny = cy + dys[i];
        if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
        const nxt = ny * N + nx;
        if (closed[nxt]) continue;
        const cell = roadGrid[nxt];
        const isAsphalt = (cell === 1 || cell === 3);
        if (!isAsphalt && nxt !== targetIdx) {
          if (cell !== 2) continue;
        }
        // Impede virar de dentro de túnel para rua superior (ou vice-versa) sem rampa contínua
        const nxtH = getNodeHeight(nx, ny);
        if (curH > -900 && nxtH > -900 && Math.abs(nxtH - curH) > 2.4 && nxt !== targetIdx) {
          continue;
        }
        // Prioriza estritamente o miolo asfaltado das ruas (driveableGrid===2 -> custo 1.0, borda rua -> 1.8, calçada -> 28)
        const isCore = driveableGrid && driveableGrid[nxt] === 2;
        const stepMult = isAsphalt ? (isCore ? 1.0 : 1.8) : 28.0;
        const tentG = gScore[cur] + dcost[i] * stepMult;
        if (tentG < gScore[nxt]) {
          gScore[nxt] = tentG;
          prev[nxt] = cur;
          pushHeap(nxt, tentG + Math.hypot(tx - nx, ty - ny) * 1.05);
        }
      }
    }

    if (!found) return [{ x: startX, z: startZ }, { x: endX, z: endZ }];

    const rawNodes = [];
    let cur = targetIdx;
    while (cur !== -1) {
      rawNodes.push([cur % N, (cur / N) | 0]);
      cur = prev[cur];
    }
    rawNodes.reverse();

    // Suavização estrita dentro do miolo do asfalto (jamais atravessa quarteirão/esquina ou muda de nível de túnel)
    const hasRoadLOS = (a, b) => {
      const steps = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) * 3;
      if (steps <= 1) return true;
      let prevH = getNodeHeight(a[0], a[1]);
      for (let s = 1; s < steps; s++) {
        const x = Math.round(a[0] + ((b[0] - a[0]) * s) / steps);
        const y = Math.round(a[1] + ((b[1] - a[1]) * s) / steps);
        const idx = y * N + x;
        const rc = roadGrid[idx];
        if (rc !== 1 && rc !== 3) return false;
        if (driveableGrid && driveableGrid[idx] !== 2) return false;
        const h = getNodeHeight(x, y);
        if (prevH > -900 && h > -900 && Math.abs(h - prevH) > 2.4) return false;
        if (h > -900) prevH = h;
      }
      return true;
    };

    const smoothed = [rawNodes[0]];
    let anchor = 0;
    while (anchor < rawNodes.length - 1) {
      let far = Math.min(rawNodes.length - 1, anchor + 4);
      while (far > anchor + 1 && !hasRoadLOS(rawNodes[anchor], rawNodes[far])) far--;
      smoothed.push(rawNodes[far]);
      anchor = far;
    }

    const pts = [];
    for (let i = 0; i < smoothed.length; i++) {
      pts.push(toWorld(smoothed[i][0], smoothed[i][1]));
    }
    const lastPt = pts[pts.length - 1];
    if (lastPt && Math.hypot(lastPt.x - endX, lastPt.z - endZ) <= 8.0 && getRoadCellAt(endX, endZ) >= 1) {
      pts.push({ x: endX, z: endZ });
    }
    return pts;
  }

  const GPS_CHEVRON_MAX = 22;
  let gpsChevronInst = null;
  let gpsChevronMat = null;
  function ensureGpsChevronMesh() {
    if (gpsChevronInst) return;
    // Geometria em formato de seta/chevron (>) apontando para +Z
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.95);
    shape.lineTo(0.85, -0.45);
    shape.lineTo(0.42, -0.45);
    shape.lineTo(0, 0.25);
    shape.lineTo(-0.42, -0.45);
    shape.lineTo(-0.85, -0.45);
    shape.closePath();
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(Math.PI / 2);
    gpsChevronMat = new THREE.MeshBasicMaterial({
      color: 0xd500f9,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    gpsChevronInst = new THREE.InstancedMesh(geo, gpsChevronMat, GPS_CHEVRON_MAX);
    gpsChevronInst.frustumCulled = false;
    gpsChevronInst.visible = false;
    scene.add(gpsChevronInst);
  }

  function isPlayerInAircraft() {
    return Boolean(
      (player && player.inCar && (player.inCar.isHelicopter || player.inCar.isPlane || player.inCar.isAircraft)) ||
      (typeof shuttleSt !== 'undefined' && shuttleSt && shuttleSt.aboard)
    );
  }

  function updateGpsRoadIndicators() {
    const banner = el('gpsHudBanner');
    if (!gpsRoute.active) {
      if (gpsChevronInst) gpsChevronInst.visible = false;
      if (banner) banner.classList.add('hidden');
      return;
    }
    const refPos = (typeof shuttleSt !== 'undefined' && shuttleSt && shuttleSt.aboard && shuttleSt.pos)
      ? shuttleSt.pos
      : (player.inCar ? player.inCar.pos : player.pos);
    // Em aeronaves (helicóptero/avião), voa em linha reta: não traça rota rodoviária nem chevrons no asfalto!
    if (isPlayerInAircraft()) {
      if (gpsChevronInst) gpsChevronInst.visible = false;
      if (banner) {
        if (banner.classList.contains('hidden')) banner.classList.remove('hidden');
        const lblEl = el('gpsHudLabel');
        const dstEl = el('gpsHudDist');
        const arrEl = el('gpsTurnArrow');
        const directDist = Math.hypot(gpsRoute.target.x - refPos.x, gpsRoute.target.z - refPos.z);
        const nextLbl = gpsRoute.label || 'Destino GPS';
        const nextDst = directDist >= 1000 ? (directDist / 1000).toFixed(2) + ' km' : Math.round(directDist) + ' m';
        if (lblEl && lblEl.textContent !== nextLbl) lblEl.textContent = nextLbl;
        if (dstEl && dstEl.textContent !== nextDst) dstEl.textContent = nextDst;
        if (arrEl && arrEl.textContent !== '✈') arrEl.textContent = '✈';
      }
      return;
    }
    if (!gpsRoute.waypoints || gpsRoute.waypoints.length < 2) {
      if (gpsChevronInst) gpsChevronInst.visible = false;
      if (banner) banner.classList.add('hidden');
      return;
    }
    ensureGpsChevronMesh();
    const wps = gpsRoute.waypoints;

    // Acha o segmento mais próximo do jogador na rota
    let bestSeg = 0;
    let bestDistSq = 1e12;
    let bestT = 0;
    for (let i = 0; i < wps.length - 1; i++) {
      const ax = wps[i].x, az = wps[i].z;
      const bx = wps[i + 1].x, bz = wps[i + 1].z;
      const vx = bx - ax, vz = bz - az;
      const lenSq = vx * vx + vz * vz || 1e-6;
      const t = Math.max(0, Math.min(1, ((refPos.x - ax) * vx + (refPos.z - az) * vz) / lenSq));
      const px = ax + vx * t, pz = az + vz * t;
      const dSq = (refPos.x - px) * (refPos.x - px) + (refPos.z - pz) * (refPos.z - pz);
      if (dSq < bestDistSq) { bestDistSq = dSq; bestSeg = i; bestT = t; }
    }

    if (bestDistSq > 3600 && (performance.now() - _lastGpsRerouteMs) > 2500) {
      _lastGpsRerouteMs = performance.now();
      gpsRoute.waypoints = computeGpsRoute(refPos.x, refPos.z, gpsRoute.target.x, gpsRoute.target.z, refPos.y, gpsRoute.target.y);
      if (gpsRoute.waypoints.length < 2) return;
      bestSeg = 0;
      bestT = 0;
    }

    // Calcula distância restante total rua por rua e próxima curva
    let remDist = Math.hypot(
      wps[bestSeg + 1].x - (wps[bestSeg].x + (wps[bestSeg + 1].x - wps[bestSeg].x) * bestT),
      wps[bestSeg + 1].z - (wps[bestSeg].z + (wps[bestSeg + 1].z - wps[bestSeg].z) * bestT)
    );
    for (let i = bestSeg + 1; i < wps.length - 1; i++) {
      remDist += Math.hypot(wps[i + 1].x - wps[i].x, wps[i + 1].z - wps[i].z);
    }

    let turnIcon = '⬆';
    if (bestSeg + 2 < wps.length) {
      const d1x = wps[bestSeg + 1].x - wps[bestSeg].x;
      const d1z = wps[bestSeg + 1].z - wps[bestSeg].z;
      const distToCorner = Math.hypot(wps[bestSeg + 1].x - refPos.x, wps[bestSeg + 1].z - refPos.z);
      if (distToCorner < 48) {
        const d2x = wps[bestSeg + 2].x - wps[bestSeg + 1].x;
        const d2z = wps[bestSeg + 2].z - wps[bestSeg + 1].z;
        const a1 = Math.atan2(d1x, d1z);
        const a2 = Math.atan2(d2x, d2z);
        let da = a2 - a1;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        if (da > 0.42) turnIcon = '↰';
        else if (da < -0.42) turnIcon = '↱';
      }
    }

    if (banner) {
      if (banner.classList.contains('hidden')) banner.classList.remove('hidden');
      const lblEl = el('gpsHudLabel');
      const dstEl = el('gpsHudDist');
      const arrEl = el('gpsTurnArrow');
      const nextLbl = gpsRoute.label || 'Destino GPS';
      const nextDst = remDist >= 1000 ? (remDist / 1000).toFixed(2) + ' km' : Math.round(remDist) + ' m';
      if (lblEl && lblEl.textContent !== nextLbl) lblEl.textContent = nextLbl;
      if (dstEl && dstEl.textContent !== nextDst) dstEl.textContent = nextDst;
      if (arrEl && arrEl.textContent !== turnIcon) arrEl.textContent = turnIcon;
    }

    // Posiciona 22 chevrons animados ao longo dos próximos ~95m da rota sobre o asfalto!
    const dummy = new THREE.Object3D();
    const pulseShift = ((performance.now() * 0.0045) % 1.0) * 4.2;
    let segIdx = bestSeg;
    let segX = wps[bestSeg].x + (wps[bestSeg + 1].x - wps[bestSeg].x) * bestT;
    let segZ = wps[bestSeg].z + (wps[bestSeg + 1].z - wps[bestSeg].z) * bestT;
    let stepNeeded = 3.5 + pulseShift;
    let count = 0;

    while (segIdx < wps.length - 1 && count < GPS_CHEVRON_MAX) {
      const bx = wps[segIdx + 1].x, bz = wps[segIdx + 1].z;
      const dx = bx - segX, dz = bz - segZ;
      const segRem = Math.hypot(dx, dz);
      if (segRem >= stepNeeded && segRem > 0.01) {
        const r = stepNeeded / segRem;
        segX += dx * r;
        segZ += dz * r;
        let cx = segX, cz = segZ;
        if (activeMapMode === 'lc' && !isOnBridge(cx, cz) && colMeta && roadGrid && getRoadCellAt(cx, cz) !== 1 && getRoadCellAt(cx, cz) !== 3) {
          const N = roadGridN;
          const worldW = colMeta.W * colMeta.step, worldH = colMeta.H * colMeta.step;
          const gx0 = Math.max(0, Math.min(N - 1, Math.floor(((cx - colMeta.minX) / worldW) * N)));
          const gy0 = Math.max(0, Math.min(N - 1, Math.floor((1.0 - (-cz - colMeta.minY) / worldH) * N)));
          const [rx, ry] = snapNodeToNearestRoad(gx0, gy0, N, 6);
          cx = colMeta.minX + ((rx + 0.5) / N) * worldW;
          cz = -(colMeta.minY + (1.0 - (ry + 0.5) / N) * worldH);
        }
        const wpY = (wps[segIdx] && wps[segIdx].y !== undefined) ? wps[segIdx].y : refPos.y;
        const gy = getWalkableGround(cx, cz, wpY, 3.5) ?? wpY;
        const yaw = Math.atan2(dx, dz);
        dummy.position.set(cx, gy + 0.11, cz);
        dummy.rotation.set(0, yaw, 0);
        const sc = player.inCar ? 1.15 : 0.82;
        dummy.scale.set(sc, 1, sc);
        dummy.updateMatrix();
        gpsChevronInst.setMatrixAt(count, dummy.matrix);
        count++;
        stepNeeded = 4.4;
      } else {
        stepNeeded -= segRem;
        segIdx++;
        if (segIdx < wps.length - 1) {
          segX = wps[segIdx].x;
          segZ = wps[segIdx].z;
        }
      }
    }
    gpsChevronInst.count = count;
    gpsChevronInst.visible = count > 0;
    if (count > 0) {
      gpsChevronMat.color.setHex(player.inCar ? 0x00e5ff : 0xd500f9);
      gpsChevronInst.instanceMatrix.needsUpdate = true;
    }
  }

  function setGpsDestination(wx, wz, label = 'Destino GPS') {
    const gy = getWalkableGround(wx, wz, player.pos.y, 25.0) ?? getGroundHeight(wx, wz) ?? player.pos.y;
    gpsRoute.active = true;
    gpsRoute.label = label;
    gpsRoute.target.set(wx, gy, wz);
    const refP = player.inCar ? player.inCar.pos : player.pos;
    gpsRoute.waypoints = isPlayerInAircraft() ? [] : computeGpsRoute(refP.x, refP.z, wx, wz, refP.y, gy);
    if (!gpsRoute.beacon) {
      gpsRoute.beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(1.8, 1.8, 30, 14, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xd500f9, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
      );
      scene.add(gpsRoute.beacon);
    }
    gpsRoute.beacon.position.set(wx, gy + 14, wz);
    gpsRoute.beacon.visible = true;
    updateGpsRoadIndicators();
    showToast(`📍 ${label} marcado no GPS!`);
  }

  function sampleBridgeWaypointsUnified(xFrom, xTo) {
    const pts = [];
    const dir = xTo >= xFrom ? 1 : -1;
    const step = 120;
    for (let ux = xFrom; dir > 0 ? ux < xTo : ux > xTo; ux += dir * step) {
      const clampedX = Math.max(BRIDGE_START_X, Math.min(BRIDGE_END_X, ux));
      const wx = activeMapMode === 'ls' ? (clampedX - LS_HORIZON_OFFSET_X) : clampedX;
      const wz = activeMapMode === 'ls' ? (BRIDGE_Z - LS_HORIZON_OFFSET_Z) : BRIDGE_Z;
      const wy = getBridgeGroundY(wx, wz) ?? BRIDGE_DECK_Y;
      pts.push({ x: wx, y: wy, z: wz });
    }
    const endWx = activeMapMode === 'ls' ? (xTo - LS_HORIZON_OFFSET_X) : xTo;
    const endWz = activeMapMode === 'ls' ? (BRIDGE_Z - LS_HORIZON_OFFSET_Z) : BRIDGE_Z;
    pts.push({ x: endWx, y: getBridgeGroundY(endWx, endWz) ?? BRIDGE_DECK_Y, z: endWz });
    return pts;
  }

  function computeGpsRoute(startX, startZ, endX, endZ, startY = null, endY = null) {
    const syRef = (startY !== null && startY !== undefined && Number.isFinite(startY))
      ? startY
      : (player.inCar ? player.inCar.pos.y : player.pos.y);
    const uStart = toUnifiedCoords(startX, startZ);
    const uEnd = toUnifiedCoords(endX, endZ);
    const startInLc = uStart.x < BRIDGE_START_X + 80;
    const startInLs = uStart.x > BRIDGE_END_X - 80;
    const endInLc = uEnd.x < BRIDGE_START_X + 80;
    const endInLs = uEnd.x > BRIDGE_END_X - 80;
    const crossesBridge = (startInLc && !endInLc) || (startInLs && !endInLs) || isOnBridge(startX, startZ) || isOnBridge(endX, endZ);

    if (!crossesBridge) {
      if (activeMapMode === 'ls' && window.BrasilLosSantos && window.BrasilLosSantos.computeGpsRoute) {
        return window.BrasilLosSantos.computeGpsRoute(startX, startZ, endX, endZ, syRef);
      }
      return computeLcOnlyRoute(startX, startZ, endX, endZ, syRef, endY);
    }

    const out = [];
    const lcEntryX = activeMapMode === 'ls' ? (BRIDGE_START_X - 4 - LS_HORIZON_OFFSET_X) : (BRIDGE_START_X - 4);
    const lcEntryZ = activeMapMode === 'ls' ? (BRIDGE_Z - LS_HORIZON_OFFSET_Z) : BRIDGE_Z;
    const lsEntryX = activeMapMode === 'ls' ? (BRIDGE_END_X + 4 - LS_HORIZON_OFFSET_X) : (BRIDGE_END_X + 4);
    const lsEntryZ = activeMapMode === 'ls' ? (BRIDGE_Z - LS_HORIZON_OFFSET_Z) : BRIDGE_Z;

    // 1. Trecho inicial até a ponte
    if (uStart.x < BRIDGE_START_X) {
      const seg1 = computeLcOnlyRoute(
        activeMapMode === 'ls' ? uStart.x : startX,
        activeMapMode === 'ls' ? uStart.z : startZ,
        BRIDGE_START_X - 4,
        BRIDGE_Z,
        syRef,
        12.1
      );
      for (const p of seg1) {
        out.push({
          x: activeMapMode === 'ls' ? p.x - LS_HORIZON_OFFSET_X : p.x,
          y: p.y,
          z: activeMapMode === 'ls' ? p.z - LS_HORIZON_OFFSET_Z : p.z
        });
      }
    } else if (uStart.x > BRIDGE_END_X && window.BrasilLosSantos && window.BrasilLosSantos.computeGpsRoute) {
      const lsStartX = uStart.x - LS_HORIZON_OFFSET_X;
      const lsStartZ = uStart.z - LS_HORIZON_OFFSET_Z;
      const seg1 = window.BrasilLosSantos.computeGpsRoute(
        lsStartX,
        lsStartZ,
        BRIDGE_END_X + 4 - LS_HORIZON_OFFSET_X,
        BRIDGE_Z - LS_HORIZON_OFFSET_Z,
        syRef
      );
      for (const p of seg1) {
        out.push({
          x: activeMapMode === 'lc' ? p.x + LS_HORIZON_OFFSET_X : p.x,
          y: p.y,
          z: activeMapMode === 'lc' ? p.z + LS_HORIZON_OFFSET_Z : p.z
        });
      }
    } else {
      out.push({ x: startX, y: syRef, z: startZ });
    }

    // 2. Travessia sobre a Ponte Golden Gate
    const bStart = Math.max(BRIDGE_START_X, Math.min(BRIDGE_END_X, uStart.x));
    const bEnd = Math.max(BRIDGE_START_X, Math.min(BRIDGE_END_X, uEnd.x));
    const bridgePts = sampleBridgeWaypointsUnified(bStart, bEnd);
    for (const bp of bridgePts) out.push(bp);

    // 3. Trecho final da saída da ponte até o destino
    if (uEnd.x > BRIDGE_END_X) {
      if (window.BrasilLosSantos && window.BrasilLosSantos.computeGpsRoute) {
        const seg3 = window.BrasilLosSantos.computeGpsRoute(
          BRIDGE_END_X + 4 - LS_HORIZON_OFFSET_X,
          BRIDGE_Z - LS_HORIZON_OFFSET_Z,
          uEnd.x - LS_HORIZON_OFFSET_X,
          uEnd.z - LS_HORIZON_OFFSET_Z,
          8.0
        );
        for (const p of seg3) {
          out.push({
            x: activeMapMode === 'lc' ? p.x + LS_HORIZON_OFFSET_X : p.x,
            y: p.y,
            z: activeMapMode === 'lc' ? p.z + LS_HORIZON_OFFSET_Z : p.z
          });
        }
      } else {
        out.push({ x: endX, y: endY ?? 8.0, z: endZ });
      }
    } else if (uEnd.x < BRIDGE_START_X) {
      const seg3 = computeLcOnlyRoute(
        BRIDGE_START_X - 4,
        BRIDGE_Z,
        uEnd.x,
        uEnd.z,
        12.1,
        endY
      );
      for (const p of seg3) {
        out.push({
          x: activeMapMode === 'ls' ? p.x - LS_HORIZON_OFFSET_X : p.x,
          y: p.y,
          z: activeMapMode === 'ls' ? p.z - LS_HORIZON_OFFSET_Z : p.z
        });
      }
    } else {
      out.push({ x: endX, y: endY ?? getBridgeGroundY(endX, endZ) ?? BRIDGE_DECK_Y, z: endZ });
    }
    void lcEntryX; void lcEntryZ; void lsEntryX; void lsEntryZ;
    return out.length >= 2 ? out : [{ x: startX, z: startZ }, { x: endX, z: endZ }];
  }

  let _lastGpsRerouteMs = 0;
  function clearGpsDestination() {
    gpsRoute.active = false;
    gpsRoute.waypoints = [];
    if (gpsRoute.beacon) gpsRoute.beacon.visible = false;
    if (gpsChevronInst) gpsChevronInst.visible = false;
    if (el('gpsHudBanner')) el('gpsHudBanner').classList.add('hidden');
  }

  function getCellRaw(ix, iy) {
    if (!colMeta || !colGrid) return -32768;
    if (ix < 0 || iy < 0 || ix >= colMeta.W || iy >= colMeta.H) return -32768;
    return colGrid[iy * colMeta.W + ix];
  }

  function getGroundHeight(x, z, refY = null) {
    if (activeGta5Interior) return INT_ORIGIN.y;
    const bridgeY = getBridgeGroundY(x, z);
    if (bridgeY !== null && (refY === null || refY >= bridgeY - 6.0)) return bridgeY;
    if (activeMapMode === 'ls' && window.BrasilLosSantos) {
      return window.BrasilLosSantos.getGroundHeight(x, z, refY);
    }
    if (isInLsiaArea(x, z)) return getLsiaGroundY(x, z, 25);
    if (!colMeta || !colGrid) return null;
    const by = -z;
    const ix = Math.floor((x - colMeta.minX) / colMeta.step);
    const iy = Math.floor((by - colMeta.minY) / colMeta.step);
    const raw = getCellRaw(ix, iy);
    if (raw === -32768 || raw >= 29500) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const r2 = getCellRaw(ix + dx, iy + dy);
          if (r2 !== -32768 && r2 < 29500) return r2 * 0.01;
        }
      }
      return null;
    }
    return raw * 0.01;
  }

  // Piso inferior com vão livre (embaixo de viaduto/marquise/árvore) acessível a partir da altura posY
  function getUnderFloorAt(ix, iy, posY, maxStep, clearance = 1.9) {
    if (!colFloor || !colMeta) return null;
    if (ix < 0 || iy < 0 || ix >= colMeta.W || iy >= colMeta.H) return null;
    const i = (iy * colMeta.W + ix) * 2;
    const f = colFloor[i];
    if (f === -32768) return null;
    const fy = f * 0.01;
    const cy = colFloor[i + 1] * 0.01;
    if (cy - fy < clearance) return null;
    if (fy - posY > maxStep) return null;      // piso alto demais para subir
    if (posY > cy - 0.4) return null;          // já está acima da cobertura (em cima do viaduto)
    return fy;
  }

  function getUnderFloorWorld(x, z, posY, maxStep, clearance = 1.9) {
    if (!colMeta) return null;
    const ix = Math.floor((x - colMeta.minX) / colMeta.step);
    const iy = Math.floor((-z - colMeta.minY) / colMeta.step);
    return getUnderFloorAt(ix, iy, posY, maxStep, clearance);
  }

  function isRealWallCell(ix, iy, raw, posY, maxStep, cellCenterX, cellCenterZ) {
    // Frestas de raycast (-32768) nunca devem virar paredes invisíveis
    if (raw === -32768) return false;

    const onRoad = getRoadCellAt(cellCenterX, cellCenterZ) === 1;
    // Em ruas marcadas, ignora pórticos, placas aéreas, postes e tetos
    if (onRoad && (raw >= 29500 || (raw * 0.01) - posY > 2.2)) return false;

    const isHigh = (raw >= 29500) || ((raw * 0.01) - posY > maxStep);
    if (!isHigh) return false;

    // Embaixo de viaduto, passarela, marquise ou copa de árvore com vão livre real: não é parede
    if (getUnderFloorAt(ix, iy, posY, maxStep) !== null) return false;

    // Verifica vizinhos para distinguir prédios/muros/muretas costeiras de postes, árvores, escadarias e arcos de pontes
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    let walkableNeighbors = 0;
    let highNeighbors = 0;
    let seaNeighbors = 0;
    let stairBridgeNeighbor = false;
    const cellH = raw < 29500 ? raw * 0.01 : 999;
    for (let i = 0; i < 4; i++) {
      const nr = getCellRaw(ix + dirs[i][0], iy + dirs[i][1]);
      if (nr === -32768) {
        seaNeighbors++;
      } else if (nr < 29500) {
        const nh = nr * 0.01;
        if (nh - posY <= maxStep + 0.85) walkableNeighbors++;
        if (nh - posY > maxStep) highNeighbors++;
        // Escadaria / rampa contínua: vizinho intermediário entre posY e cellH com degrau suave
        if (cellH < 900 && nh >= posY - 0.45 && nh < cellH - 0.18 && (cellH - nh) <= 1.25) {
          stairBridgeNeighbor = true;
        }
      } else {
        highNeighbors++;
      }
    }

    // Mureta costeira na beira do mar/canal: sempre bloqueia para não cair na água
    if (seaNeighbors >= 1 && walkableNeighbors >= 1 && raw < 29500 && (cellH - posY) > maxStep) {
      return true;
    }

    // Degraus de escadaria / rampa íngreme contínua (até 1.48m de desnível sobre célula adjacente, sem ser beira de mar)
    if (seaNeighbors === 0 && raw < 29500 && (cellH - posY) <= 1.48 && stairBridgeNeighbor) {
      return false;
    }

    // Arco de ponte, pórtico, portão fino/diagonal ou poste sobre piso transitável
    if (walkableNeighbors >= 2 && highNeighbors <= 2) return false;
    if (raw >= 29500 && highNeighbors < 2) return false;

    // Portões com trave/arco acima da altura livre (>2.05m) ou cancela diagonal entre duas áreas transitáveis
    if (seaNeighbors === 0 && raw < 29500 && (cellH - posY) > 2.05) {
      const diagDirs = [[1, 1], [-1, -1], [1, -1], [-1, 1]];
      let diagWalk = 0;
      for (let i = 0; i < 4; i++) {
        const dr = getCellRaw(ix + diagDirs[i][0], iy + diagDirs[i][1]);
        if (dr !== -32768 && dr < 29500 && ((dr * 0.01) - posY) <= maxStep + 0.85) diagWalk++;
      }
      if ((walkableNeighbors + diagWalk) >= 3 && highNeighbors <= 3) return false;
    }

    // Cancela / Portão de entrada do Aeroporto Internacional (Shoreside Vale)
    if (
      cellCenterX >= -512 && cellCenterX <= -445 &&
      cellCenterZ >= -412 && cellCenterZ <= -350 &&
      raw < 29500 && (walkableNeighbors >= 1 || (cellH - posY) <= 2.8)
    ) {
      return false;
    }

    return true;
  }

  function isSolidMapCell(x, z, posY, maxStep = 1.15) {
    if (activeMapMode === 'ls') return false;
    if (!colMeta || !colGrid || isOutsideIsland(x, z)) return false;
    const s = colMeta.step;
    const ix = Math.floor((x - colMeta.minX) / s);
    const iy = Math.floor((-z - colMeta.minY) / s);
    const raw = getCellRaw(ix, iy);
    return isRealWallCell(ix, iy, raw, posY, maxStep, x, z);
  }

  // Boate Vanilla Unicorn removida

  function resolveMapWallCollision(pos, radius, vel = null, maxStep = 1.15) {
    if (activeGta5Interior) return resolveInteriorBoundsCollision(pos, radius);
    if (pos && pos.y >= 9.5) {
      const u = toUnifiedCoords(pos.x, pos.z);
      if (u.x >= BRIDGE_START_X - 8 && u.x <= BRIDGE_END_X + 8 && Math.abs(u.z - BRIDGE_Z) <= BRIDGE_HALF_W + 2.5) {
        if (u.x >= BRIDGE_START_X + 12 && u.x <= BRIDGE_END_X - 12) {
          const zCenter = activeMapMode === 'ls' ? BRIDGE_Z - LS_HORIZON_OFFSET_Z : BRIDGE_Z;
          const minZ = zCenter - (BRIDGE_HALF_W - radius - 0.55);
          const maxZ = zCenter + (BRIDGE_HALF_W - radius - 0.55);
          let hit = false;
          if (pos.z < minZ) { pos.z = minZ; hit = true; }
          if (pos.z > maxZ) { pos.z = maxZ; hit = true; }
          if (hit && vel) vel.z *= -0.2;
          return hit;
        }
        return false;
      }
    }
    if (activeMapMode === 'ls' && window.BrasilLosSantos) {
      return window.BrasilLosSantos.resolveMapWallCollision(pos, radius, vel, maxStep);
    }
    if (!colMeta || !colGrid) return false;
    const s = colMeta.step;
    const minIx = Math.floor((pos.x - radius - colMeta.minX) / s);
    const maxIx = Math.floor((pos.x + radius - colMeta.minX) / s);
    const minIy = Math.floor((-pos.z - radius - colMeta.minY) / s);
    const maxIy = Math.floor((-pos.z + radius - colMeta.minY) / s);

    let hitWall = false;
    for (let iy = minIy; iy <= maxIy; iy++) {
      for (let ix = minIx; ix <= maxIx; ix++) {
        const raw = getCellRaw(ix, iy);
        if (raw === -32768) continue;
        const cMinX = colMeta.minX + ix * s;
        const cMaxX = cMinX + s;
        const cMaxZ = -(colMeta.minY + iy * s);
        const cMinZ = cMaxZ - s;
        const cellCenterX = (cMinX + cMaxX) * 0.5;
        const cellCenterZ = (cMinZ + cMaxZ) * 0.5;
        if (isOutsideIsland(cellCenterX, cellCenterZ)) continue;

        if (!isRealWallCell(ix, iy, raw, pos.y, maxStep, cellCenterX, cellCenterZ)) continue;

        const closestX = Math.max(cMinX, Math.min(pos.x, cMaxX));
        const closestZ = Math.max(cMinZ, Math.min(pos.z, cMaxZ));
        const dx = pos.x - closestX;
        const dz = pos.z - closestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < radius * radius) {
          const dist = Math.sqrt(distSq);
          const nx = dist > 0.0001 ? dx / dist : 1;
          const nz = dist > 0.0001 ? dz / dist : 0;
          const pen = radius - dist;
          pos.x += nx * pen;
          pos.z += nz * pen;
          if (vel) {
            const vn = vel.x * nx + vel.z * nz;
            if (vn < 0) {
              vel.x -= nx * vn * 1.15;
              vel.z -= nz * vn * 1.15;
            }
          }
          hitWall = true;
        }
      }
    }
    for (let bi = 0; bi < extraSolidBoxes.length; bi++) {
      const b = extraSolidBoxes[bi];
      if (b.maxY !== undefined && pos.y > b.maxY) continue;
      const cx = Math.max(b.minX, Math.min(pos.x, b.maxX));
      const cz = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
      const dx = pos.x - cx;
      const dz = pos.z - cz;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        const nx = dist > 0.0001 ? dx / dist : 1;
        const nz = dist > 0.0001 ? dz / dist : 0;
        const pen = radius - dist;
        pos.x += nx * pen;
        pos.z += nz * pen;
        if (vel) {
          const vn = vel.x * nx + vel.z * nz;
          if (vn < 0) {
            vel.x -= nx * vn * 1.15;
            vel.z -= nz * vn * 1.15;
          }
        }
        hitWall = true;
      }
    }
    return hitWall;
  }

  function resolveVehicleMapCollision(car, dt, forwardDir) {
    if (!car.lastSafePos) car.lastSafePos = car.pos.clone();
    const prevX = car.pos.x;
    const prevZ = car.pos.z;
    const preVx = car.vel.x;
    const preVz = car.vel.z;
    const moveDist = Math.hypot(car.vel.x * dt, car.vel.z * dt);
    const steps = Math.min(6, Math.max(1, Math.ceil(moveDist / 0.65)));
    const subDt = dt / steps;
    const isMoto = car.type === 'gta5_bati';
    const probeOffset = isMoto ? 0.68 : 1.35;
    const bodyRadius = isMoto ? 0.48 : 1.12;
    const probeRadius = isMoto ? 0.44 : 1.00;
    const probePos = new THREE.Vector3();
    let anyHit = false;
    let hitX = car.pos.x, hitY = car.pos.y + 0.65, hitZ = car.pos.z;
    let hitNx = -forwardDir.x, hitNz = -forwardDir.z;
    let hitSign = 0;

    const pitchSin = Math.sin(car.slopePitch || 0) * (car.forwardSign || 1);
    const stepLim = Math.abs(car.slopePitch || 0) > 0.12 ? 1.32 : 1.05;

    for (let s = 0; s < steps; s++) {
      car.pos.addScaledVector(car.vel, subDt);
      const bx0 = car.pos.x, bz0 = car.pos.z;
      // Testa 3 círculos ao longo do chassi acompanhando a inclinação real em escadas/rampas
      if (resolveMapWallCollision(car.pos, bodyRadius, car.vel, stepLim)) {
        anyHit = true;
        const rx = car.pos.x - bx0, rz = car.pos.z - bz0;
        const rl = Math.hypot(rx, rz);
        if (rl > 1e-4) { hitNx = rx / rl; hitNz = rz / rl; }
        hitX = car.pos.x - hitNx * bodyRadius;
        hitY = car.pos.y + 0.65;
        hitZ = car.pos.z - hitNz * bodyRadius;
      }

      for (const sign of [1, -1]) {
        probePos.set(
          car.pos.x + forwardDir.x * probeOffset * sign,
          car.pos.y - sign * probeOffset * pitchSin,
          car.pos.z + forwardDir.z * probeOffset * sign
        );
        const beforeX = probePos.x;
        const beforeZ = probePos.z;
        if (resolveMapWallCollision(probePos, probeRadius, car.vel, stepLim)) {
          const rx = probePos.x - beforeX, rz = probePos.z - beforeZ;
          car.pos.x += rx;
          car.pos.z += rz;
          anyHit = true;
          hitSign = sign;
          const rl = Math.hypot(rx, rz);
          if (rl > 1e-4) { hitNx = rx / rl; hitNz = rz / rl; }
          hitX = probePos.x - hitNx * probeRadius;
          hitY = car.pos.y + 0.62;
          hitZ = probePos.z - hitNz * probeRadius;
        }
      }
    }

    // Se mesmo após sub-stepping o carro entrou em célula sólida/mureta, reverte para posição segura anterior
    let solidFallbackHit = false;
    if (isSolidMapCell(car.pos.x, car.pos.z, car.pos.y, stepLim)) {
      car.pos.x = prevX;
      car.pos.z = prevZ;
      if (isSolidMapCell(car.pos.x, car.pos.z, car.pos.y, stepLim)) {
        car.pos.x = car.lastSafePos.x;
        car.pos.z = car.lastSafePos.z;
      }
      car.vel.multiplyScalar(-0.22);
      anyHit = true;
      solidFallbackHit = true;
      if (!hitSign) {
        const fwdVel = preVx * forwardDir.x + preVz * forwardDir.z;
        hitSign = fwdVel >= 0 ? 1 : -1;
        hitNx = -forwardDir.x * hitSign;
        hitNz = -forwardDir.z * hitSign;
        hitX = car.pos.x + forwardDir.x * 1.75 * hitSign;
        hitY = car.pos.y + 0.62;
        hitZ = car.pos.z + forwardDir.z * 1.75 * hitSign;
      }
    } else if (!anyHit) {
      car.lastSafePos.x = car.pos.x;
      car.lastSafePos.z = car.pos.z;
    }
    if (anyHit) {
      if (!car._lastWallHitPos) car._lastWallHitPos = new THREE.Vector3();
      if (!car._lastWallHitNormal) car._lastWallHitNormal = new THREE.Vector3();
      car._lastWallHitPos.set(hitX, hitY, hitZ);
      car._lastWallHitNormal.set(hitNx, 0.25, hitNz).normalize();
      car._lastWallHitSign = hitSign;
      // Velocidade REAL perpendicular ao muro (batida) vs tangencial (raspão lateral) — padrão GTA V!
      const preSpd = Math.hypot(preVx, preVz);
      let vnPre = -(preVx * hitNx + preVz * hitNz);
      if (solidFallbackHit && preSpd > 5.0) vnPre = Math.max(vnPre, preSpd * 0.78);
      const vtPre = Math.abs(preVx * (-hitNz) + preVz * hitNx);
      car._lastWallImpactKmh = Math.max(0, vnPre) * 3.6;
      car._lastWallScrapeKmh = vtPre * 3.6;
    } else {
      car._lastWallImpactKmh = 0;
      car._lastWallScrapeKmh = 0;
    }
    return anyHit;
  }

  // Colisão OBB 2D real (SAT - Separating Axis Theorem) para colisões milimétricas carro x carro estilo GTA V
  function resolveVehicleOBB(ax, az, yawA, halfWA, halfLA, bx, bz, yawB, halfWB, halfLB) {
    const sA = Math.sin(yawA), cA = Math.cos(yawA);
    const sB = Math.sin(yawB), cB = Math.cos(yawB);
    // Eixos locais de A e B: fwd=(sin, cos), right=(cos, -sin)
    const axes = [
      [cA, -sA], [sA, cA],
      [cB, -sB], [sB, cB]
    ];
    const dx = bx - ax, dz = bz - az;
    let minPen = Infinity;
    let bestNx = 1, bestNz = 0;
    for (let i = 0; i < 4; i++) {
      const ux = axes[i][0], uz = axes[i][1];
      const rA = halfWA * Math.abs(cA * ux - sA * uz) + halfLA * Math.abs(sA * ux + cA * uz);
      const rB = halfWB * Math.abs(cB * ux - sB * uz) + halfLB * Math.abs(sB * ux + cB * uz);
      const dist = Math.abs(dx * ux + dz * uz);
      const pen = (rA + rB) - dist;
      if (pen <= 0) return null;
      if (pen < minPen) {
        minPen = pen;
        const sign = (dx * ux + dz * uz) >= 0 ? 1 : -1;
        bestNx = ux * sign;
        bestNz = uz * sign;
      }
    }
    // Ponto de contato aproximado na borda de A na direção da normal
    const projA = halfWA * Math.abs(cA * bestNx - sA * bestNz) + halfLA * Math.abs(sA * bestNx + cA * bestNz);
    return {
      nx: bestNx,
      nz: bestNz,
      pen: minPen,
      cx: ax + bestNx * Math.max(0.4, projA - minPen * 0.5),
      cz: az + bestNz * Math.max(0.4, projA - minPen * 0.5)
    };
  }

  function getVehicleOBBExtents(v) {
    if (!v) return { hw: 0.92, hl: 2.10 };
    if (v._obbExtents) return v._obbExtents;
    if (v.type === 'gta5_bati' || /moto|bati|bike/i.test(v.type || '')) {
      v._obbExtents = { hw: 0.36, hl: 1.05 };
      return v._obbExtents;
    }
    if (v.parts && v.parts.trackWidth && v.parts.wheelBase) {
      v._obbExtents = {
        hw: Math.max(0.65, Math.min(1.45, v.parts.trackWidth * 0.58)),
        hl: Math.max(1.55, Math.min(3.80, v.parts.wheelBase * 0.80))
      };
      return v._obbExtents;
    }
    if (v.isTruck || (v.radius && v.radius > 1.85)) {
      v._obbExtents = { hw: 0.96, hl: 2.35 };
      return v._obbExtents;
    }
    v._obbExtents = { hw: 0.78, hl: 1.82 };
    return v._obbExtents;
  }

  // Cálculo universal de dano equilibrado estilo GTA V (aguenta várias batidas médias; dano alto só em pancadas fortes/extremas!)
  function computeGta5CrashDamage(impactKmh, massRatio) {
    if (impactKmh < 22) return 0;
    const mFac = Math.max(0.65, Math.min(1.35, massRatio || 1.0));
    let dmg = 0;
    if (impactKmh < 48) {
      // Toque leve (22..48 km/h): 1 a 4% HP
      dmg = 1 + ((impactKmh - 22) / 26) * 3;
    } else if (impactKmh < 90) {
      // Batida média (48..90 km/h): 4 a 12% HP
      dmg = 4 + ((impactKmh - 48) / 42) * 8;
    } else if (impactKmh < 155) {
      // Batida forte (90..155 km/h): 12 a 28% HP
      dmg = 12 + ((impactKmh - 90) / 65) * 16;
    } else {
      // Pancada severa/extrema (155+ km/h): 28 a 50% HP
      dmg = 28 + ((impactKmh - 155) / 70) * 22;
    }
    return Math.min(52, dmg * mFac);
  }

  function applyUniversalVehicleDamage(veh, impactKmh, massRatio, isPlayerControlled) {
    if (!veh || impactKmh < 22 || veh.broken || veh.burning || veh.exploded) return 0;
    const now = performance.now();
    if (veh._lastDmgMs && now - veh._lastDmgMs < 520) return 0;
    veh._lastDmgMs = now;
    if (typeof veh.hp !== 'number') veh.hp = 100;
    const dmg = computeGta5CrashDamage(impactKmh, massRatio) * (veh.armorDmgMult || 1.0);
    if (dmg <= 0) return 0;
    veh.hp = Math.max(0, veh.hp - dmg);

    if (isPlayerControlled) {
      // Dano proporcional ao piloto apenas em batidas fortes (105+ km/h)
      if (impactKmh >= 105 && player) {
        const pDmg = Math.min(32, Math.round((impactKmh - 95) * 0.22));
        player.hp = Math.max(5, (player.hp || 100) - pDmg);
        if (ui && ui.hpFill) ui.hpFill.style.width = `${Math.max(0, player.hp)}%`;
      }
      if (veh.hp <= 0) {
        veh.burning = true;
        veh.burnTimer = 3.2;
        veh.nitroActive = false;
        showToast('🔥 MOTOR PEGANDO FOGO! SAIA DO CARRO!', 2800);
      } else if (dmg >= 22) {
        showToast(`💥 Batida forte! Lataria danificada (${Math.round(veh.hp)}% HP)`, 1600);
      }
    } else {
      if (veh.hp <= 0 && !veh.burning) {
        veh.burning = true;
        veh.burnTimer = 3.2;
      }
    }
    return dmg;
  }

  // Amostragem bilinear contínua do terreno/escadarias para eliminar flutuação em rampas e degraus
  function sampleCellWalkableH(ix, iy, curY, maxStep) {
    if (!colMeta) return null;
    const uf = getUnderFloorAt(ix, iy, curY, maxStep);
    const raw = getCellRaw(ix, iy);
    const topH = (raw !== -32768 && raw < 29500) ? raw * 0.01 : null;
    if (topH !== null && topH - curY <= maxStep) {
      if (uf !== null && Math.abs(uf - curY) < Math.abs(topH - curY) - 0.35) return uf;
      return topH;
    }
    if (uf !== null) return uf;
    return null;
  }

  function getWalkableGround(x, z, curY, maxStep = 1.25) {
    if (activeGta5Interior) return INT_ORIGIN.y;
    const bridgeY = getBridgeGroundY(x, z);
    if (bridgeY !== null && (!Number.isFinite(curY) || curY >= bridgeY - 6.0)) return bridgeY;
    if (activeMapMode === 'ls' && window.BrasilLosSantos) {
      return window.BrasilLosSantos.getWalkableGround(x, z, curY, maxStep);
    }
    if (isInLsiaArea(x, z)) return getLsiaGroundY(x, z, curY);
    if (!colMeta || !colGrid) return null;
    const fx = (x - colMeta.minX) / colMeta.step - 0.5;
    const fy = (-z - colMeta.minY) / colMeta.step - 0.5;
    const ix0 = Math.floor(fx);
    const iy0 = Math.floor(fy);
    const tx = fx - ix0;
    const ty = fy - iy0;
    const h00 = sampleCellWalkableH(ix0, iy0, curY, maxStep);
    const h10 = sampleCellWalkableH(ix0 + 1, iy0, curY, maxStep);
    const h01 = sampleCellWalkableH(ix0, iy0 + 1, curY, maxStep);
    const h11 = sampleCellWalkableH(ix0 + 1, iy0 + 1, curY, maxStep);
    if (h00 !== null && h10 !== null && h01 !== null && h11 !== null) {
      const maxH = Math.max(h00, h10, h01, h11);
      const minH = Math.min(h00, h10, h01, h11);
      if (maxH - minH <= 1.45) {
        const hx0 = h00 + (h10 - h00) * tx;
        const hx1 = h01 + (h11 - h01) * tx;
        return hx0 + (hx1 - hx0) * ty;
      }
    }

    const ix = Math.floor((x - colMeta.minX) / colMeta.step);
    const iy = Math.floor((-z - colMeta.minY) / colMeta.step);
    const exactH = sampleCellWalkableH(ix, iy, curY, maxStep);
    if (exactH !== null) return exactH;

    const raw = getCellRaw(ix, iy);
    if (raw === -32768) {
      // Apenas costura micro-frestas de 1 célula se >= 2 vizinhos cardinais tiverem piso real próximo de curY;
      // no mar/canal ou fora da borda retorna null para a gravidade atuar (nunca cria piso invisível no ar!)
      const cDirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      let sum = 0;
      let cnt = 0;
      for (let i = 0; i < 4; i++) {
        const nh = sampleCellWalkableH(ix + cDirs[i][0], iy + cDirs[i][1], curY, maxStep);
        if (nh !== null && Math.abs(nh - curY) <= maxStep + 0.65) {
          sum += nh;
          cnt++;
        }
      }
      return cnt >= 2 ? (sum / cnt) : null;
    }

    // Encostou na borda de parede/pilar/torre de ponte (ex.: torres da Staunton/Callahan Bridge onde colFloor tem viga alta):
    // busca o piso transitável real mais próximo na vizinhança para nunca retornar null e afundar o carro!
    const topHCheck = (raw !== -32768 && raw < 29500) ? raw * 0.01 : null;
    const underHighBridgeStructure = (topHCheck !== null && topHCheck > curY + 4.0);
    const searchR = underHighBridgeStructure ? 5 : (getRoadCellAt(x, z) >= 1 ? 3 : 1);
    let bestH = null;
    let bestDiff = maxStep + (underHighBridgeStructure ? 1.45 : 0.85);
    for (let dy = -searchR; dy <= searchR; dy++) {
      for (let dx = -searchR; dx <= searchR; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nh = sampleCellWalkableH(ix + dx, iy + dy, curY, maxStep);
        if (nh !== null) {
          const d = Math.abs(nh - curY);
          if (d < bestDiff) {
            bestDiff = d;
            bestH = nh;
          }
        }
      }
    }
    return bestH;
  }

  // Escolhe o piso real ao spawnar carros/NPCs respeitando a elevação local da região (-28m a +75m)
  function getSafeGroundForSpawn(x, z, fallbackY = 0.05) {
    const refY = Number.isFinite(fallbackY) ? fallbackY : 0.05;
    if (activeMapMode === 'ls' && window.BrasilLosSantos) {
      return window.BrasilLosSantos.getWalkableGround(x, z, refY, 3.0);
    }
    const top = getGroundHeight(x, z);
    const uf = getUnderFloorWorld(x, z, refY, 65.0, 2.0);
    if (top !== null && uf !== null) {
      // Se o piso superior está perto da altura de referência e o inferior é um túnel profundo (> 6m abaixo), fica na rua da superfície
      if (Math.abs(top - refY) <= 4.5 && (top - uf) > 6.0) return top;
      // Se o topo é viaduto/marquise alta acima da referência, usa o piso inferior
      if (top - refY > 4.5) return uf;
      return Math.abs(uf - refY) < Math.abs(top - refY) ? uf : top;
    }
    if (top !== null && top < 80) return top;
    if (uf !== null) return uf;
    return refY;
  }

  // --- Patch Local de Triângulos 3D para Raycast Milimétrico de Degraus de Escadas e Meio-Fios ---
  // Extrai apenas os triângulos horizontais/inclinados da malha 3D real dentro de 14m×14m ao redor do carro (custo ~0.015ms/roda)
  const localMeshPatch = { cx: 1e9, cz: 1e9, chunkCount: -1, valid: false, data: new Float32Array(0), count: 0 };
  function ensureLocalMeshPatch(wx, wz) {
    const dx = wx - localMeshPatch.cx;
    const dz = wz - localMeshPatch.cz;
    if (activeMapMode === 'ls') {
      const lsVer = (window.BrasilLosSantos && window.BrasilLosSantos.getTileVersion) ? window.BrasilLosSantos.getTileVersion() : 0;
      if (localMeshPatch.valid && dx * dx + dz * dz < 64.0 && localMeshPatch.chunkCount === lsVer) return;
      const tmp = [];
      if (window.BrasilLosSantos && window.BrasilLosSantos.collectMeshPatch) {
        window.BrasilLosSantos.collectMeshPatch(wx, wz, 6.5, tmp);
      }
      localMeshPatch.cx = wx;
      localMeshPatch.cz = wz;
      localMeshPatch.chunkCount = lsVer;
      localMeshPatch.valid = true;
      localMeshPatch.data = Float32Array.from(tmp);
      localMeshPatch.count = tmp.length / 13;
      return;
    }
    if (localMeshPatch.valid && dx * dx + dz * dz < 25.0 && localMeshPatch.chunkCount === loadedChunks.size) return;

    const halfBox = 6.8;
    const minX = wx - halfBox, maxX = wx + halfBox;
    const minZ = wz - halfBox, maxZ = wz + halfBox;
    const tmp = [];

    for (const entry of loadedChunks.values()) {
      if (!entry.group || !entry.group.visible) continue;
      if (Math.abs(entry.cx - wx) > 165 || Math.abs(entry.cz - wz) > 165) continue;
      entry.group.traverse((obj) => {
        if (!obj.isMesh || !obj.geometry || !obj.geometry.attributes || !obj.geometry.attributes.position) return;
        const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        const isCutout = mat && (mat.alphaTest > 0.05 || (mat.name && mat.name.includes('Cutout')));
        const posAttr = obj.geometry.attributes.position;
        const pArr = posAttr.array;
        const idxAttr = obj.geometry.index;
        const iArr = idxAttr ? idxAttr.array : null;
        const triCount = iArr ? (iArr.length / 3) : (posAttr.count / 3);
        for (let t = 0; t < triCount; t++) {
          const i0 = (iArr ? iArr[t * 3] : t * 3) * 3;
          const i1 = (iArr ? iArr[t * 3 + 1] : t * 3 + 1) * 3;
          const i2 = (iArr ? iArr[t * 3 + 2] : t * 3 + 2) * 3;
          const ax = pArr[i0], bx = pArr[i1], cx = pArr[i2];
          if ((ax < minX && bx < minX && cx < minX) || (ax > maxX && bx > maxX && cx > maxX)) continue;
          const az = pArr[i0 + 2], bz = pArr[i1 + 2], cz = pArr[i2 + 2];
          if ((az < minZ && bz < minZ && cz < minZ) || (az > maxZ && bz > maxZ && cz > maxZ)) continue;
          const ay = pArr[i0 + 1], by = pArr[i1 + 1], cy = pArr[i2 + 1];
          const ux = bx - ax, uy = by - ay, uz = bz - az;
          const vx = cx - ax, vy = cy - ay, vz = cz - az;
          const nx = uy * vz - uz * vy;
          const ny = uz * vx - ux * vz;
          const nz = ux * vy - uy * vx;
          const nl = Math.hypot(nx, ny, nz);
          if (nl < 1e-6) continue;
          // Somente faces voltadas para CIMA (ny > 0) — ignora barriga/face inferior de pontes e viadutos!
          const nyNorm = ny / nl;
          if (isCutout ? (nyNorm < 0.72 || nl * 0.5 < 0.25) : (nyNorm < 0.52)) continue;
          const tMinX = ax < bx ? (ax < cx ? ax : cx) : (bx < cx ? bx : cx);
          const tMaxX = ax > bx ? (ax > cx ? ax : cx) : (bx > cx ? bx : cx);
          const tMinZ = az < bz ? (az < cz ? az : cz) : (bz < cz ? bz : cz);
          const tMaxZ = az > bz ? (az > cz ? az : cz) : (bz > cz ? bz : cz);
          tmp.push(tMinX, tMaxX, tMinZ, tMaxZ, ax, ay, az, bx, by, bz, cx, cy, cz);
        }
      });
    }
    localMeshPatch.cx = wx;
    localMeshPatch.cz = wz;
    localMeshPatch.chunkCount = loadedChunks.size;
    localMeshPatch.valid = true;
    localMeshPatch.data = Float32Array.from(tmp);
    localMeshPatch.count = tmp.length / 13;
  }

  function sampleExactMeshGround(wx, wz, refY, maxUp = 0.95, maxDown = 1.8) {
    const n = localMeshPatch.count;
    if (n === 0) return null;
    const d = localMeshPatch.data;
    let bestY = null;
    let bestScore = 1e9;
    const minY = refY - maxDown;
    const maxY = refY + maxUp;
    for (let i = 0; i < n; i++) {
      const o = i * 13;
      if (wx < d[o] || wx > d[o + 1] || wz < d[o + 2] || wz > d[o + 3]) continue;
      const ax = d[o + 4], ay = d[o + 5], az = d[o + 6];
      const bx = d[o + 7], by = d[o + 8], bz = d[o + 9];
      const cx = d[o + 10], cy = d[o + 11], cz = d[o + 12];
      const den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (den > -1e-7 && den < 1e-7) continue;
      const invDen = 1.0 / den;
      const w0 = ((bz - cz) * (wx - cx) + (cx - bx) * (wz - cz)) * invDen;
      if (w0 < -0.002) continue;
      const w1 = ((cz - az) * (wx - cx) + (ax - cx) * (wz - cz)) * invDen;
      if (w1 < -0.002 || w0 + w1 > 1.002) continue;
      const w2 = 1.0 - w0 - w1;
      const hy = w0 * ay + w1 * by + w2 * cy;
      if (hy >= minY && hy <= maxY) {
        // Prefere o tabuleiro superior da pista dentro de [refY - 0.35, refY + 0.55] em vez de vigas logo abaixo da ponte!
        const dy = hy - refY;
        const score = (dy >= -0.35 && dy <= 0.55)
          ? (-hy * 0.5)
          : (10.0 + Math.abs(dy) + (dy > 0.55 ? 0.6 : 0));
        if (score < bestScore) {
          bestScore = score;
          bestY = hy;
        }
      }
    }
    return bestY;
  }

  // Perfil circular do pneu (R≈0.34m): rola suavemente sobre quinas de degraus e meio-fios sem saltos quadrados!
  function sampleCircularWheelGround(wx, wz, fwdX, fwdZ, refY, fastSingle) {
    const h0 = sampleExactMeshGround(wx, wz, refY, 0.95, 1.8);
    if (fastSingle || localMeshPatch.count > 420) return h0;
    const hF = sampleExactMeshGround(wx + fwdX * 0.24, wz + fwdZ * 0.24, refY, 0.95, 1.8);
    const hB = sampleExactMeshGround(wx - fwdX * 0.24, wz - fwdZ * 0.24, refY, 0.95, 1.8);
    let best = h0;
    if (hF !== null) {
      const liftedF = hF - 0.105; // curvatura circular do pneu a ±24cm do eixo (R - sqrt(R² - 0.24²) ≈ 0.105m)
      if (best === null || liftedF > best) best = liftedF;
    }
    if (hB !== null) {
      const liftedB = hB - 0.105;
      if (best === null || liftedB > best) best = liftedB;
    }
    return best;
  }

  // --- Partículas de Fumaça Drift, Burnout & Motor Danificado ---
  const SMOKE_COUNT = 260;
  const smokePositions = new Float32Array(SMOKE_COUNT * 3);
  const smokeVel = [];
  const smokeLife = new Float32Array(SMOKE_COUNT);
  for (let i = 0; i < SMOKE_COUNT; i++) {
    smokePositions[i * 3 + 1] = -999;
    smokeVel.push(new THREE.Vector3());
    smokeLife[i] = 0;
  }
  const smokeGeo = new THREE.BufferGeometry();
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePositions, 3));
  const smokeMat = new THREE.PointsMaterial({ color: 0xe6eef6, size: 1.55, transparent: true, opacity: 0.46, depthWrite: false });
  const smokePoints = new THREE.Points(smokeGeo, smokeMat);
  scene.add(smokePoints);
  let smokeCursor = 0;

  // --- Marcas de Pneu Queimado no Asfalto (Burnout / Drift) ---
  const SKID_COUNT = 64;
  const skidGeo = new THREE.PlaneGeometry(0.32, 0.72);
  skidGeo.rotateX(-Math.PI / 2);
  const skidMat = new THREE.MeshBasicMaterial({
    color: 0x0c0d10,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });
  const skidMarks = [];
  for (let i = 0; i < SKID_COUNT; i++) {
    const m = new THREE.Mesh(skidGeo, skidMat);
    m.visible = false;
    m.position.set(0, -999, 0);
    scene.add(m);
    skidMarks.push(m);
  }
  let skidCursor = 0;
  function spawnSkidMark(pos, yaw) {
    const m = skidMarks[skidCursor];
    skidCursor = (skidCursor + 1) % SKID_COUNT;
    m.position.set(pos.x, pos.y + 0.035, pos.z);
    m.rotation.set(0, yaw, 0);
    m.visible = true;
  }

  // Pool pré-alocado de explosões + PointLight permanente na cena
  // (CRÍTICO: nunca usar scene.add/scene.remove em PointLight durante gameplay,
  // pois alterar NUM_POINT_LIGHTS força recompilação de TODOS os shaders WebGL e congela o jogo!)
  const sharedExplosionLight = new THREE.PointLight(0xff7718, 0.0, 30, 1.4);
  sharedExplosionLight.position.set(0, -100, 0);
  scene.add(sharedExplosionLight);
  let explosionLightTimer = 0;
  let explosionLightMax = 0.72;

  const _expFireGeo = new THREE.SphereGeometry(1, 14, 10);
  const _expCoreGeo = new THREE.SphereGeometry(0.65, 12, 8);
  const _expRingGeo = new THREE.RingGeometry(0.6, 1.3, 24);
  const _expTmpVec1 = new THREE.Vector3();
  const _expTmpVec2 = new THREE.Vector3();
  const _expUpVec = new THREE.Vector3(0, 1, 0);

  const EXPLOSION_POOL_SIZE = 3;
  const explosionPool = [];
  for (let i = 0; i < EXPLOSION_POOL_SIZE; i++) {
    const fireMesh = new THREE.Mesh(
      _expFireGeo,
      new THREE.MeshBasicMaterial({ color: 0xff5500, transparent: true, opacity: 0.92, depthWrite: false })
    );
    const coreMesh = new THREE.Mesh(
      _expCoreGeo,
      new THREE.MeshBasicMaterial({ color: 0xffee55, transparent: true, opacity: 0.95, depthWrite: false })
    );
    const ringMesh = new THREE.Mesh(
      _expRingGeo,
      new THREE.MeshBasicMaterial({ color: 0xff8800, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
    );
    ringMesh.rotation.x = -Math.PI * 0.5;
    fireMesh.visible = false;
    coreMesh.visible = false;
    ringMesh.visible = false;
    fireMesh.frustumCulled = false;
    coreMesh.frustumCulled = false;
    ringMesh.frustumCulled = false;
    scene.add(fireMesh, coreMesh, ringMesh);
    explosionPool.push({ fireMesh, coreMesh, ringMesh, active: false, age: 0, maxAge: 0.85 });
  }

  let camShakeTimer = 0;
  let camShakePower = 0;

  function triggerCarExplosion(car) {
    if (!car || car.exploded) return;
    car.exploded = true;
    car.broken = true;
    car.burning = false;
    car.nitroActive = false;

    const exPos = _expTmpVec1.copy(car.pos);
    exPos.y += 0.85;

    AudioFX.explosion();
    if (window.BrasilGTA5Audio && window.BrasilGTA5Audio.playSfx) {
      window.BrasilGTA5Audio.playSfx('explosion', 1.0, 0.96);
    }
    vibratePreset('explosion', 1.0);
    if (typeof notifyGta5PedAlert === 'function') notifyGta5PedAlert(exPos.x, exPos.z, 'explosion', 65);
    camShakeTimer = 1.05;
    camShakePower = 0.92;

    // Salto físico do carro explodido + arranca todas as peças restantes + faíscas + flash luminoso sem recompilar shader!
    car.velY = 7.4;
    if (car.vel) car.vel.y = 0;
    if (car.physVel) car.physVel.set(0, 0, 0);
    car.speed = 0;
    car.roll = 0.26;
    car.rolloverActive = true;
    car.rolloverVel = (Math.random() < 0.5 ? 1 : -1) * 4.5;
    car.angVel = (car.angVel || 0) + (Math.random() < 0.5 ? 2.8 : -2.8);
    if (typeof ensureVehicleDetachableParts === 'function') {
      ensureVehicleDetachableParts(car);
      if (car._detachParts) {
        for (const dp of car._detachParts) {
          if (dp.state !== 'detached') {
            if (dp.type === 'glass') { dp.state = 'detached'; dp.node.visible = false; }
            else {
              _expTmpVec2.set((Math.random() - 0.5) * 2, 1.4, (Math.random() - 0.5) * 2).normalize();
              detachCarPartToWorld(car, dp, _expTmpVec2, 160, true);
            }
          }
        }
      }
    }
    spawnCrashSparksAndDebris(exPos, _expUpVec, 160);

    // Reutiliza a PointLight permanente na cena (zero scene.add/remove -> zero travada WebGL)
    sharedExplosionLight.position.set(exPos.x, exPos.y + 1.1, exPos.z);
    sharedExplosionLight.intensity = 9.5;
    explosionLightTimer = explosionLightMax;

    if (car.mesh) {
      car.mesh.traverse((obj) => {
        if (obj.isMesh && obj.material) {
          const ms = Array.isArray(obj.material) ? obj.material : [obj.material];
          ms.forEach((m) => {
            if (m && m.color) m.color.multiplyScalar(0.28);
          });
        }
      });
    }

    // Reutiliza slot do pool de bola de fogo + núcleo + onda de choque (zero alocação de geometria/material)
    let slot = explosionPool.find((e) => !e.active);
    if (!slot) {
      slot = explosionPool[0];
      for (let i = 1; i < explosionPool.length; i++) {
        if (explosionPool[i].age > slot.age) slot = explosionPool[i];
      }
    }
    slot.active = true;
    slot.age = 0;
    slot.maxAge = 0.85;
    slot.fireMesh.position.copy(exPos);
    slot.fireMesh.scale.setScalar(0.8);
    slot.fireMesh.material.opacity = 0.92;
    slot.fireMesh.visible = true;

    slot.coreMesh.position.copy(exPos);
    slot.coreMesh.scale.setScalar(0.5);
    slot.coreMesh.material.opacity = 0.95;
    slot.coreMesh.visible = true;

    slot.ringMesh.position.set(car.pos.x, car.pos.y + 0.12, car.pos.z);
    slot.ringMesh.scale.setScalar(1.0);
    slot.ringMesh.material.opacity = 0.85;
    slot.ringMesh.visible = true;

    // Rajada de fumaça escura ao redor (reaproveitando vetores temporários)
    for (let i = 0; i < 20; i++) {
      _expTmpVec1.set(
        car.pos.x + (Math.random() - 0.5) * 2.2,
        car.pos.y + 0.5 + Math.random() * 1.4,
        car.pos.z + (Math.random() - 0.5) * 2.2
      );
      _expTmpVec2.set((Math.random() - 0.5) * 8, 2.5 + Math.random() * 4, (Math.random() - 0.5) * 8);
      spawnSmoke(_expTmpVec1, _expTmpVec2);
    }

    // Dano em área real da explosão (raio 11m): arremessa e abate NPCs próximos e fere/mata jogador próximo!
    const blastR = 11.0;
    for (const n of npcs) {
      if (!n || n.dead || !n.pos) continue;
      const dx = n.pos.x - exPos.x, dz = n.pos.z - exPos.z;
      const d = Math.hypot(dx, dz);
      if (d < blastR) {
        const frac = 1.0 - d / blastR;
        n.hp = Math.max(0, (n.hp || 100) - Math.round(115 * frac));
        n.knockTimer = 8.0;
        const inv = 1 / Math.max(0.5, d);
        if (n.vel) n.vel.set(dx * inv * 10 * frac, 0, dz * inv * 10 * frac);
        n.velY = 4.5 * frac;
        if (n.hp <= 0) {
          n.dead = true;
          if (window.BrasilMixamo && window.BrasilMixamo.triggerDeath) {
            window.BrasilMixamo.triggerDeath(n, 'explosion', Boolean(n.isPolice || n.weaponEquipped), n.weaponCat || '');
          }
          if (window.BrasilPhysics && window.BrasilPhysics.triggerRagdoll) {
            window.BrasilPhysics.triggerRagdoll(n, dx * inv * 8 * frac, 4.2 * frac, dz * inv * 8 * frac, 4.5);
          }
        } else if (window.BrasilMixamo && window.BrasilMixamo.triggerExplosionKnockdown) {
          window.BrasilMixamo.triggerExplosionKnockdown(n);
        }
      }
    }
    if (player.inCar === car) {
      exitVehicle();
      player.hp = Math.max(0, player.hp - 75);
      if (ui && ui.hpFill) ui.hpFill.style.width = player.hp + '%';
      if (player.hp <= 0) {
        respawnAtHospital('Explodiu dentro do veículo!');
      } else if (window.BrasilMixamo && window.BrasilMixamo.triggerExplosionKnockdown) {
        window.BrasilMixamo.triggerExplosionKnockdown(player);
      }
    } else if (!player.inCar && player.pos) {
      const pd = Math.hypot(player.pos.x - exPos.x, player.pos.z - exPos.z);
      if (pd < blastR) {
        const pDmg = Math.round(78 * (1 - pd / blastR));
        player.hp = Math.max(0, player.hp - pDmg);
        if (ui && ui.hpFill) ui.hpFill.style.width = player.hp + '%';
        if (player.hp <= 0) {
          respawnAtHospital('Atingido pela explosão do veículo!');
        } else if (window.BrasilMixamo && window.BrasilMixamo.triggerExplosionKnockdown) {
          window.BrasilMixamo.triggerExplosionKnockdown(player);
        }
      }
    }
    showToast('💥 BOOM! Veículo explodiu!', 3200);
  }

  function updateExplosions(dt) {
    if (camShakeTimer > 0) camShakeTimer = Math.max(0, camShakeTimer - dt);
    if (explosionLightTimer > 0) {
      explosionLightTimer = Math.max(0, explosionLightTimer - dt);
      const lt = explosionLightTimer / explosionLightMax;
      sharedExplosionLight.intensity = lt * lt * 9.5;
      if (explosionLightTimer <= 0) sharedExplosionLight.intensity = 0;
    }
    for (let i = 0; i < explosionPool.length; i++) {
      const ex = explosionPool[i];
      if (!ex.active) continue;
      ex.age += dt;
      const t = Math.min(1, ex.age / ex.maxAge);
      const fireScale = 0.8 + Math.sin(t * Math.PI * 0.75) * 6.2;
      ex.fireMesh.scale.setScalar(fireScale);
      ex.fireMesh.material.opacity = Math.max(0, (1 - t) * 0.9);
      ex.coreMesh.scale.setScalar(0.5 + t * 4.2);
      ex.coreMesh.material.opacity = Math.max(0, (1 - t * 1.35) * 0.95);
      ex.ringMesh.scale.setScalar(1 + t * 8.5);
      ex.ringMesh.material.opacity = Math.max(0, (1 - t) * 0.8);
      if (ex.age >= ex.maxAge) {
        ex.active = false;
        ex.fireMesh.visible = false;
        ex.coreMesh.visible = false;
        ex.ringMesh.visible = false;
      }
    }
  }

  function spawnSmoke(pos, carVel, opts) {
    const i = smokeCursor;
    smokeCursor = (smokeCursor + 1) % SMOKE_COUNT;
    const spread = (opts && opts.spread) ? opts.spread : 0.25;
    smokePositions[i * 3] = pos.x + (Math.random() - 0.5) * spread;
    smokePositions[i * 3 + 1] = pos.y + ((opts && opts.yOff !== undefined) ? opts.yOff : 0.18);
    smokePositions[i * 3 + 2] = pos.z + (Math.random() - 0.5) * spread;
    const vxBase = (carVel ? carVel.x * 0.15 : 0) + (opts && opts.backDir ? opts.backDir.x * (1.2 + Math.random() * 1.6) : 0);
    const vzBase = (carVel ? carVel.z * 0.15 : 0) + (opts && opts.backDir ? opts.backDir.z * (1.2 + Math.random() * 1.6) : 0);
    const latRand = (opts && opts.latSpread) ? opts.latSpread : 1.4;
    const upBase = (opts && opts.upVel) ? opts.upVel : 0.8;
    smokeVel[i].set(vxBase + (Math.random() - 0.5) * latRand, upBase + Math.random() * 1.05, vzBase + (Math.random() - 0.5) * latRand);
    smokeLife[i] = (opts && opts.life) ? opts.life : 0.65;
  }

  function updateSmoke(dt) {
    let dirty = false;
    for (let i = 0; i < SMOKE_COUNT; i++) {
      if (smokeLife[i] > 0) {
        smokeLife[i] -= dt;
        smokePositions[i * 3] += smokeVel[i].x * dt;
        smokePositions[i * 3 + 1] += smokeVel[i].y * dt;
        smokePositions[i * 3 + 2] += smokeVel[i].z * dt;
        if (smokeLife[i] <= 0) smokePositions[i * 3 + 1] = -999;
        dirty = true;
      }
    }
    if (dirty) smokeGeo.attributes.position.needsUpdate = true;
    updateCrashParticles(dt);
    updateDetachablePartsPhysics(dt);
  }

  // =========================================================================
  // FÍSICA DE COLISÃO & DEFORMAÇÃO REAL DE LATARIA ESTILO GTA V
  // (Vertex Denting 3D + Faíscas Metálicas + Estilhaços 3D + Hitbox Real)
  // =========================================================================
  const SPARK_COUNT = 84;
  const sparkPositions = new Float32Array(SPARK_COUNT * 3);
  for (let i = 0; i < SPARK_COUNT; i++) sparkPositions[i * 3 + 1] = -999;
  const sparkVel = Array.from({ length: SPARK_COUNT }, () => new THREE.Vector3());
  const sparkLife = new Float32Array(SPARK_COUNT);
  let sparkCursor = 0;
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPositions, 3));
  const sparkMat = new THREE.PointsMaterial({
    color: 0xffc857,
    size: 0.24,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
  sparkPoints.frustumCulled = false;
  scene.add(sparkPoints);

  const DEBRIS_COUNT = 16;
  const debrisGeo = new THREE.BoxGeometry(0.14, 0.05, 0.22);
  const debrisMat = new THREE.MeshStandardMaterial({ color: 0x262a33, roughness: 0.45, metalness: 0.65 });
  const debrisPool = Array.from({ length: DEBRIS_COUNT }, () => {
    const m = new THREE.Mesh(debrisGeo, debrisMat);
    m.visible = false;
    m.frustumCulled = false;
    scene.add(m);
    return { mesh: m, vel: new THREE.Vector3(), rot: new THREE.Vector3(), life: 0 };
  });
  let debrisCursor = 0;

  function spawnCrashSparksAndDebris(worldPos, normalDir, impactKmh) {
    if (!worldPos) return;
    const strength = Math.min(1.0, Math.max(0.25, impactKmh / 120));
    const nSparks = Math.floor(10 + strength * 22);
    const nx = normalDir ? normalDir.x : 0;
    const ny = normalDir ? Math.max(0.25, normalDir.y) : 0.45;
    const nz = normalDir ? normalDir.z : 0;
    for (let k = 0; k < nSparks; k++) {
      const i = sparkCursor;
      sparkCursor = (sparkCursor + 1) % SPARK_COUNT;
      sparkPositions[i * 3] = worldPos.x + (Math.random() - 0.5) * 0.32;
      sparkPositions[i * 3 + 1] = worldPos.y + (Math.random() - 0.5) * 0.25;
      sparkPositions[i * 3 + 2] = worldPos.z + (Math.random() - 0.5) * 0.32;
      const spd = 3.5 + Math.random() * (9.5 * strength);
      sparkVel[i].set(
        nx * spd * 0.7 + (Math.random() - 0.5) * spd * 1.1,
        ny * spd * 0.8 + 1.8 + Math.random() * 3.8 * strength,
        nz * spd * 0.7 + (Math.random() - 0.5) * spd * 1.1
      );
      sparkLife[i] = 0.24 + Math.random() * 0.36;
    }
    sparkGeo.attributes.position.needsUpdate = true;

    if (impactKmh >= 52) {
      const nDebris = Math.min(6, Math.floor(2 + strength * 5));
      for (let d = 0; d < nDebris; d++) {
        const item = debrisPool[debrisCursor];
        debrisCursor = (debrisCursor + 1) % DEBRIS_COUNT;
        item.mesh.position.set(
          worldPos.x + (Math.random() - 0.5) * 0.4,
          worldPos.y + 0.1 + Math.random() * 0.3,
          worldPos.z + (Math.random() - 0.5) * 0.4
        );
        const sc = 0.65 + Math.random() * 1.15;
        item.mesh.scale.set(sc, sc, sc);
        item.mesh.visible = true;
        item.vel.set(
          nx * 4.0 + (Math.random() - 0.5) * 8.5 * strength,
          2.6 + Math.random() * 5.2 * strength,
          nz * 4.0 + (Math.random() - 0.5) * 8.5 * strength
        );
        item.rot.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
        item.life = 1.6 + Math.random() * 1.2;
      }
    }
  }

  function updateCrashParticles(dt) {
    let sDirty = false;
    for (let i = 0; i < SPARK_COUNT; i++) {
      if (sparkLife[i] > 0) {
        sparkLife[i] -= dt;
        sparkVel[i].y -= 18.0 * dt;
        sparkPositions[i * 3] += sparkVel[i].x * dt;
        sparkPositions[i * 3 + 1] += sparkVel[i].y * dt;
        sparkPositions[i * 3 + 2] += sparkVel[i].z * dt;
        if (sparkLife[i] <= 0) sparkPositions[i * 3 + 1] = -999;
        sDirty = true;
      }
    }
    if (sDirty) sparkGeo.attributes.position.needsUpdate = true;

    for (let i = 0; i < DEBRIS_COUNT; i++) {
      const item = debrisPool[i];
      if (item.life > 0) {
        item.life -= dt;
        item.vel.y -= 19.5 * dt;
        item.mesh.position.addScaledVector(item.vel, dt);
        item.mesh.rotation.x += item.rot.x * dt;
        item.mesh.rotation.y += item.rot.y * dt;
        item.mesh.rotation.z += item.rot.z * dt;
        const gy = (getGroundHeight ? getGroundHeight(item.mesh.position.x, item.mesh.position.z) : 0) ?? 0;
        if (item.mesh.position.y < gy + 0.05) {
          item.mesh.position.y = gy + 0.05;
          item.vel.y = Math.abs(item.vel.y) * 0.36;
          item.vel.x *= 0.68;
          item.vel.z *= 0.68;
          item.rot.multiplyScalar(0.65);
        }
        if (item.life <= 0) item.mesh.visible = false;
      }
    }
  }

  const _deformTmpHit = new THREE.Vector3();
  const _deformTmpDir = new THREE.Vector3();
  const _deformTmpOrig = new THREE.Vector3();
  const _deformSkipRe = /wheel|tire|tyre|rim|steering|lightblue|lightred/i;

  function ensureVehicleDeformable(car) {
    if (!car || !car.mesh || (car._deformMeshes && car._deformMeshes.length > 0)) return;
    const list = [];
    car.mesh.traverse((o) => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
      let cur = o;
      while (cur && cur !== car.mesh) {
        if (cur.name && _deformSkipRe.test(cur.name)) return;
        cur = cur.parent;
      }
      const posAttr = o.geometry.attributes.position;
      if (posAttr.count < 16 || posAttr.count > 120000) return;
      // Clona geometria sob demanda apenas na primeira colisão para não afetar outros carros
      o.geometry = o.geometry.clone();
      let clonedPos = o.geometry.attributes.position;
      if (clonedPos.isInterleavedBufferAttribute || clonedPos.itemSize !== 3) {
        const flat = new Float32Array(clonedPos.count * 3);
        for (let k = 0; k < clonedPos.count; k++) {
          flat[k * 3] = clonedPos.getX(k);
          flat[k * 3 + 1] = clonedPos.getY(k);
          flat[k * 3 + 2] = clonedPos.getZ(k);
        }
        clonedPos = new THREE.BufferAttribute(flat, 3);
        o.geometry.setAttribute('position', clonedPos);
      }
      list.push({
        mesh: o,
        orig: new Float32Array(clonedPos.array),
        maxDent: 0.52
      });
    });
    if (list.length > 0) car._deformMeshes = list;
  }

  // =========================================================================
  // PEÇAS DESTACÁVEIS REAIS GTA V (bonnet, boot, bumper_f/r, door_*)
  // Capô levanta/voa, para-choque pendura/cai e portas abrem/arrancam na batida!
  // =========================================================================
  const detachedVehicleParts = [];
  const _dpTmpPos = new THREE.Vector3();
  const _dpTmpQuat = new THREE.Quaternion();
  const _dpTmpScale = new THREE.Vector3();

  function ensureVehicleDetachableParts(car) {
    if (!car || !car.mesh || car._detachParts) return;
    const parts = [];
    const seen = new Set();
    const aliasMap = {
      DoorL: 'door_dside_f', DoorR: 'door_pside_f', DoorLR: 'door_dside_r', DoorRR: 'door_pside_r',
      CarHood: 'bonnet',
      WheelFL: 'wheel_lf', WheelFR: 'wheel_rf', WheelRL: 'wheel_lr', WheelRR: 'wheel_rr',
      WHEEL_LF: 'wheel_lf', WHEEL_RF: 'wheel_rf', WHEEL_LR: 'wheel_lr', WHEEL_RR: 'wheel_rr'
    };
    car.mesh.traverse((o) => {
      let pType = null;
      if (o.name && o.name.startsWith('PART_')) {
        pType = o.name.slice(5).toLowerCase();
      } else if (o.name && aliasMap[o.name]) {
        // Evita duplicar se já houver um PART_* filho dentro do pivô DoorL/DoorR/CarHood
        let hasChildPart = false;
        o.traverse((ch) => { if (ch !== o && ch.name && ch.name.startsWith('PART_')) hasChildPart = true; });
        if (!hasChildPart) pType = aliasMap[o.name];
      }
      if (pType && !seen.has(o)) {
        seen.add(o);
        const initHp = pType.startsWith('bumper') ? 70
          : (pType.startsWith('door_') ? 135
          : (pType.startsWith('wheel_') ? 115 : 95));
        parts.push({
          node: o,
          type: pType,
          origParent: o.parent,
          origPos: o.position.clone(),
          origRot: o.rotation.clone(),
          origScale: o.scale.clone(),
          hp: initHp,
          initHp: initHp,
          state: 'intact', // 'intact' | 'loose' | 'detached'
          angle: 0,
          angVel: 0
        });
      }
    });
    if (parts.length > 0) car._detachParts = parts;
  }

  function detachCarPartToWorld(car, dp, pushDir, impactKmh, skipSparks) {
    if (!dp || dp.state === 'detached' || !dp.node) return;
    dp.state = 'detached';
    dp.node.updateMatrixWorld(true);
    dp.node.getWorldPosition(_dpTmpPos);
    dp.node.getWorldQuaternion(_dpTmpQuat);
    dp.node.getWorldScale(_dpTmpScale);
    if (dp.node.parent) dp.node.parent.remove(dp.node);
    dp.node.position.copy(_dpTmpPos);
    dp.node.quaternion.copy(_dpTmpQuat);
    dp.node.scale.copy(_dpTmpScale);
    dp.node.visible = true;
    scene.add(dp.node);

    const baseVx = (car.vel ? car.vel.x : 0) * 0.65;
    const baseVz = (car.vel ? car.vel.z : 0) * 0.65;
    const kick = Math.min(11.0, Math.max(3.5, impactKmh * 0.085));
    const px = pushDir ? pushDir.x : (Math.random() - 0.5);
    const pz = pushDir ? pushDir.z : (Math.random() - 0.5);
    detachedVehicleParts.push({
      car,
      dp,
      node: dp.node,
      vel: new THREE.Vector3(
        baseVx + px * kick + (Math.random() - 0.5) * 3.2,
        Math.min(7.5, 2.8 + impactKmh * 0.042),
        baseVz + pz * kick + (Math.random() - 0.5) * 3.2
      ),
      rotVel: new THREE.Vector3(
        (Math.random() - 0.5) * 9.5,
        (Math.random() - 0.5) * 9.5,
        (Math.random() - 0.5) * 9.5
      ),
      life: 14.0,
      bounces: 0
    });
    if (!skipSparks) spawnCrashSparksAndDebris(_dpTmpPos, pushDir, impactKmh);
  }

  function playGlassShatterSFX() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!window._doorAudioCtx) window._doorAudioCtx = new AC();
      const ctx = window._doorAudioCtx;
      if (ctx.state === 'suspended') ctx.resume();
      const t0 = ctx.currentTime;
      const len = Math.floor(ctx.sampleRate * 0.28);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, 2.2);
        ch[i] = (Math.random() * 2 - 1) * env * (0.65 + 0.35 * Math.sin(i * 0.55));
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filt = ctx.createBiquadFilter();
      filt.type = 'highpass';
      filt.frequency.value = 2600;
      const g = ctx.createGain();
      g.gain.value = 0.28;
      src.connect(filt);
      filt.connect(g);
      g.connect(ctx.destination);
      src.start(t0);
    } catch (_) {}
  }

  function damageVehicleLightsAtImpact(car, worldHitPos, impactKmh) {
    if (!car || !car.mesh || !worldHitPos || impactKmh < 32) return;
    _dpTmpPos.copy(worldHitPos);
    car.mesh.worldToLocal(_dpTmpPos);
    const fs = car.forwardSign || 1;
    const localFwd = _dpTmpPos.z * fs;
    const localSide = _dpTmpPos.x;
    let brokeAny = false;

    // Batida FRONTAL quebra farol esquerdo, direito ou ambos!
    if (localFwd > 0.30) {
      if (impactKmh >= 68 || Math.abs(localSide) <= 0.38) {
        if (!car.headLightLBroken) { car.headLightLBroken = true; brokeAny = true; }
        if (!car.headLightRBroken) { car.headLightRBroken = true; brokeAny = true; }
      } else if (localSide > 0.0) {
        if (!car.headLightLBroken) { car.headLightLBroken = true; brokeAny = true; }
      } else {
        if (!car.headLightRBroken) { car.headLightRBroken = true; brokeAny = true; }
      }
      if (brokeAny) {
        playGlassShatterSFX();
        if (car === player.inCar) {
          const both = car.headLightLBroken && car.headLightRBroken;
          showToast(both ? '💡 Ambos os faróis quebraram na batida!' : '💡 Farol quebrado na batida!', 2000);
        }
      }
    } else if (localFwd < -0.35 && impactKmh >= 44) {
      // Batida TRASEIRA quebra lanternas traseiras
      if (!car.tailLightBroken) {
        car.tailLightBroken = true;
        playGlassShatterSFX();
      }
    }
  }

  function restoreVehiclePartsAndLights(car) {
    if (!car) return;
    car.headLightLBroken = false;
    car.headLightRBroken = false;
    car.tailLightBroken = false;
    car.engineHp = 100;
    car.engineDead = false;
    car.wheelsDisabled = false;
    car.broken = false;
    if (car.hp !== undefined) car.hp = 100;
    if (car._detachParts) {
      for (const dp of car._detachParts) {
        if (dp.node && dp.origParent) {
          if (dp.node.parent !== dp.origParent) dp.origParent.add(dp.node);
          dp.node.position.copy(dp.origPos);
          dp.node.rotation.copy(dp.origRot);
          dp.node.scale.copy(dp.origScale);
          dp.node.visible = true;
        }
        dp.state = 'intact';
        dp.hp = dp.initHp || 100;
        dp.angle = 0;
        dp.angVel = 0;
      }
    }
    if (car._deformMeshes) {
      for (const entry of car._deformMeshes) {
        if (entry && entry.mesh && entry.mesh.geometry && entry.mesh.geometry.attributes.position && entry.orig) {
          entry.mesh.geometry.attributes.position.array.set(entry.orig);
          entry.mesh.geometry.attributes.position.needsUpdate = true;
          entry.mesh.geometry.computeVertexNormals();
        }
      }
    }
  }

  function playTirePopSFX() {
    if (!soundEnabled) return;
    try {
      const ctx = (AudioFX && AudioFX.ctx) ? AudioFX.ctx : null;
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const dur = 0.24;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        const t = i / data.length;
        // Estouro seco inicial + chiado curto de ar vazando
        const env = t < 0.14 ? Math.exp(-t * 28) : (0.28 * Math.exp(-(t - 0.14) * 9));
        data[i] = (Math.random() * 2 - 1) * env;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const flt = ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(1100, now);
      flt.Q.setValueAtTime(1.1, now);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.45, now);
      src.connect(flt);
      flt.connect(g);
      g.connect(ctx.destination);
      src.start(now);
    } catch (_) {}
  }

  // Dano oficial estilo GTA V a tiros em veículos: fura pneus, estilhaça vidros, quebra faróis,
  // funde motor/tanque de combustível, amassa lataria e explode o veículo!
  function applyBulletDamageToVehicle(car, worldHitPos, worldShotDir, bulletDmg, weaponDef, hitObj = null) {
    if (!car || !car.mesh || !worldHitPos || car.exploded) return { zone: 'body', blownTire: false, detachedPart: false, exploded: false };
    ensureVehicleDetachableParts(car);
    car.mesh.updateMatrixWorld(true);

    const localHit = worldHitPos.clone();
    car.mesh.worldToLocal(localHit);
    const fs = car.forwardSign || 1;
    const localFwd = localHit.z * fs;
    const localY = localHit.y;
    const ext = getVehicleOBBExtents(car);
    const halfL = Math.max(1.8, ext.hl || 2.3);

    const wMult = (car.gta5Handling && Number.isFinite(car.gta5Handling.weaponDamageMult))
      ? Math.max(0.5, Math.min(2.0, car.gta5Handling.weaponDamageMult))
      : 1.0;

    let zone = 'body';
    let blownTire = false;
    let detachedPart = false;

    // Helper: verifica se o nó atingido pelo raycast pertence a roda/pneu ou vidro (dianteiro, traseiro ou lateral!)
    const hitObjName = (hitObj && hitObj.name ? hitObj.name : '').toLowerCase();
    const parentObjName = (hitObj && hitObj.parent && hitObj.parent.name ? hitObj.parent.name : '').toLowerCase();
    const matName = (hitObj && hitObj.material && hitObj.material.name ? hitObj.material.name : '').toLowerCase();
    const isHitWheelMesh = /wheel|pneu|tire|tyre|rim|roda|calota/.test(hitObjName + ' ' + parentObjName + ' ' + matName);
    const isHitGlassMat = Boolean(hitObj && hitObj.material && (hitObj.material.transparent || (typeof hitObj.material.opacity === 'number' && hitObj.material.opacity < 0.88)));
    const isHitGlassMesh = isHitGlassMat || /glass|windscreen|windshield|window|vidro|rear.*glass|back.*glass|luneta|vitre|parabrisa/.test(hitObjName + ' ' + parentObjName + ' ' + matName);

    // Helper: centro mundial real da boundingBox do mesh (evita pivô em (0,0,0) atrapalhar vidro traseiro e rodas!)
    const _boxTmp = new THREE.Box3();
    const getNodeWorldCenter = (node, out) => {
      try {
        _boxTmp.setFromObject(node);
        if (!_boxTmp.isEmpty()) return _boxTmp.getCenter(out);
      } catch (_) {}
      return node.getWorldPosition(out);
    };

    // 1. Checa tiro direto em PNEU / RODA, VIDRO (dianteiro/traseiro/lateral) ou PEÇAS (porta/capô/para-choque)
    let bestWheel = null;
    let bestWheelDist = isHitWheelMesh ? 2.4 : 1.25;
    let bestGlass = null;
    let bestGlassDist = isHitGlassMesh ? 2.8 : 1.55;
    let bestBodyPart = null;
    let bestBodyPartDist = 1.65;

    if (car._detachParts && car._detachParts.length) {
      for (let i = 0; i < car._detachParts.length; i++) {
        const dp = car._detachParts[i];
        if (!dp.node || dp.state === 'detached') continue;
        getNodeWorldCenter(dp.node, _dpTmpPos);
        const d = _dpTmpPos.distanceTo(worldHitPos);
        if (dp.type.startsWith('wheel_') && d < bestWheelDist) {
          bestWheelDist = d;
          bestWheel = dp;
        } else if (dp.type === 'glass' && d < bestGlassDist) {
          bestGlassDist = d;
          bestGlass = dp;
        } else if ((dp.type.startsWith('door_') || dp.type === 'bonnet' || dp.type === 'boot' || dp.type.startsWith('bumper_')) && d < bestBodyPartDist) {
          bestBodyPartDist = d;
          bestBodyPart = dp;
        }
      }
    }

    // Fallback universal de RODAS/PNEUS: extrai o Object3D real tanto de car.parts.wheels ({spinObj/steerPivot}) quanto de car.wheels (tráfego)!
    const allCarWheels = [];
    if (car.parts && Array.isArray(car.parts.wheels)) {
      for (let i = 0; i < car.parts.wheels.length; i++) {
        const w = car.parts.wheels[i];
        const node = w && (w.spinObj || w.steerPivot || (w.isObject3D ? w : null));
        if (node) allCarWheels.push({ node, wrapper: w });
      }
    }
    if (Array.isArray(car.wheels)) {
      for (let i = 0; i < car.wheels.length; i++) {
        const w = car.wheels[i];
        const node = w && (w.spinObj || w.steerPivot || (w.isObject3D ? w : null));
        if (node) allCarWheels.push({ node, wrapper: w.isObject3D ? null : w });
      }
    }
    const isMotoVeh = (car.type === 'gta5_bati' || /moto|bati|bike/i.test(car.type || ''));
    const hitInWheelZone = isHitWheelMesh || (localY < 0.85 && (isMotoVeh || Math.abs(localHit.x) > 0.28) && Math.abs(localFwd) > halfL * 0.14);
    if (!bestWheel && hitInWheelZone && allCarWheels.length) {
      let nearestEntry = null;
      let nearestWD = isHitWheelMesh ? 2.4 : 1.65;
      for (let wi = 0; wi < allCarWheels.length; wi++) {
        const entry = allCarWheels[wi];
        const wn = entry.node;
        if (!wn || wn.visible === false) continue;
        getNodeWorldCenter(wn, _dpTmpPos);
        const d = _dpTmpPos.distanceTo(worldHitPos);
        if (d < nearestWD) { nearestWD = d; nearestEntry = entry; }
      }
      if (nearestEntry) {
        const nearestW = nearestEntry.node;
        nearestW.userData = nearestW.userData || {};
        bestWheel = {
          node: nearestW,
          wrapper: nearestEntry.wrapper,
          type: 'wheel_custom',
          state: nearestW.userData._blown ? 'blown' : 'intact',
          hp: nearestW.userData._hp ?? 100,
          initHp: 100,
          origScale: nearestW.userData._origScale || (nearestW.userData._origScale = nearestW.scale.clone()),
          origPos: nearestW.userData._origPos || (nearestW.userData._origPos = nearestW.position.clone())
        };
      }
    }

    if (bestWheel) {
      zone = 'tire';
      if (!car._flatTires) car._flatTires = { fl: false, fr: false, rl: false, rr: false };
      const isFront = localFwd >= 0;
      const isLeft = localHit.x >= 0;
      const flatKey = (isFront ? 'f' : 'r') + (isLeft ? 'l' : 'r');

      if (bestWheel.state === 'intact') {
        bestWheel.state = 'blown';
        if (bestWheel.node) {
          bestWheel.node.userData = bestWheel.node.userData || {};
          bestWheel.node.userData._blown = true;
          // 1 tiro = pneu murcha imediatamente (achata a borracha e rebaixa o aro até o asfalto!)
          bestWheel.node.scale.set(bestWheel.origScale.x * 1.10, bestWheel.origScale.y * 0.54, bestWheel.origScale.z * 0.64);
          bestWheel.node.position.y = bestWheel.origPos.y - 0.14;
        }
        if (bestWheel.wrapper && typeof bestWheel.wrapper.baseY === 'number' && !bestWheel.wrapper._flatDropApplied) {
          bestWheel.wrapper._flatDropApplied = true;
          bestWheel.wrapper.baseY -= 0.09;
        }
        bestWheel.hp = Math.min(bestWheel.hp, (bestWheel.initHp || 100) * 0.45);
        car._flatTires[flatKey] = true;
        // Impulso físico súbito da queda do chassi sobre o pneu murcho + inclinação da carroceria!
        car.rollVel = (car.rollVel || 0) + (isLeft ? 1.85 : -1.85);
        car.pitchVel = (car.pitchVel || 0) + (isFront ? 1.15 : -1.15);
        car.suspHeaveVel = (car.suspHeaveVel || 0) - 0.85;
        if (car.isTraffic && typeof car.maxSpeed === 'number') {
          car.maxSpeed = Math.max(4.5, car.maxSpeed * 0.65);
        }
        spawnSmoke(worldHitPos.clone(), new THREE.Vector3(isLeft ? 1.5 : -1.5, 0.8, 0), { spread: 0.25, upVel: 0.7, life: 0.45 });
        playTirePopSFX();
        blownTire = true;
        const blownCnt = (car._flatTires.fl ? 1 : 0) + (car._flatTires.fr ? 1 : 0) + (car._flatTires.rl ? 1 : 0) + (car._flatTires.rr ? 1 : 0);
        if (blownCnt >= 3) {
          car.wheelsDisabled = true;
        }
      } else if (bestWheel.state === 'blown') {
        bestWheel.hp -= bulletDmg * 0.95;
        if (bestWheel.node && bestWheel.node.userData) bestWheel.node.userData._hp = bestWheel.hp;
        if (bestWheel.hp <= 0 && bestWheel.type !== 'wheel_custom') {
          playTirePopSFX();
          detachedPart = true;
          detachCarPartToWorld(car, bestWheel, worldShotDir, 52);
        }
      }
    } else if ((isHitGlassMesh && hitObj && hitObj.visible) || (bestGlass && (isHitGlassMesh || localY > 0.72))) {
      zone = 'glass';
      // Quebra diretamente o vidro atingido (dianteiro, traseiro ou lateral!)
      if (isHitGlassMesh && hitObj && hitObj.visible && hitObj !== car.mesh) {
        hitObj.visible = false;
      }
      if (bestGlass && bestGlass.node) {
        bestGlass.state = 'detached';
        bestGlass.node.visible = false;
      }
      playGlassShatterSFX();
    } else if (bestBodyPart) {
      // Dano real em portas, capô, porta-malas e para-choques (solta dobradiça e depois arranca a peça!)
      bestBodyPart.hp = (bestBodyPart.hp ?? 100) - bulletDmg * 1.25 * wMult;
      if (bestBodyPart.hp <= 0 && bestBodyPart.state !== 'detached') {
        detachedPart = true;
        detachCarPartToWorld(car, bestBodyPart, worldShotDir || new THREE.Vector3(0, 1, 0), 48);
      } else if (bestBodyPart.hp <= 55 && bestBodyPart.state === 'intact') {
        bestBodyPart.state = 'loose';
        if (bestBodyPart.type === 'bonnet') {
          bestBodyPart.angle = -0.30;
          bestBodyPart.angVel = -2.2;
        } else if (bestBodyPart.type === 'boot') {
          bestBodyPart.angle = 0.28;
          bestBodyPart.angVel = 1.8;
        } else if (bestBodyPart.type.startsWith('door_')) {
          const isLeftD = bestBodyPart.type.includes('dside');
          bestBodyPart.angle = isLeftD ? 0.38 : -0.38;
          bestBodyPart.angVel = isLeftD ? 2.0 : -2.0;
        }
      }
    }

    // 2. Quebra faróis/lanternas se atingir a frente ou traseira
    if (Math.abs(localFwd) > halfL * 0.50) {
      damageVehicleLightsAtImpact(car, worldHitPos, 52);
    }

    // 3. Zona de MOTOR (capô/frente) ou TANQUE DE COMBUSTÍVEL (lateral traseira)
    const hitEngine = localFwd > halfL * 0.32 && localY > 0.35;
    const hitFuelTank = localFwd < -halfL * 0.28 && localFwd > -halfL * 0.82 && Math.abs(localHit.x) > 0.55;
    if (hitEngine && zone === 'body') zone = 'engine';
    else if (hitFuelTank && zone === 'body') zone = 'fuel';

    if (typeof car.hp !== 'number') car.hp = 100;
    if (typeof car.engineHp !== 'number') car.engineHp = 100;

    const dmgScale = (zone === 'fuel' ? 1.85 : (zone === 'engine' ? 1.35 : 0.72)) * wMult;
    const finalDmg = Math.max(3, Math.round(bulletDmg * 0.42 * dmgScale));
    car.hp = Math.max(0, car.hp - finalDmg);
    if (hitEngine || hitFuelTank) {
      car.engineHp = Math.max(0, car.engineHp - Math.round(finalDmg * 1.2));
      if (car.engineHp <= 0) {
        car.engineDead = true;
        car.broken = true;
      }
    }

    // Faíscas com throttle (120ms) + balanço físico da suspensão sem recalcular 32k vértices/normais a cada tiro (60 FPS lisos!)
    const nowSparkMs = performance.now();
    if (!car._lastBulletSparkMs || (nowSparkMs - car._lastBulletSparkMs) >= 120) {
      car._lastBulletSparkMs = nowSparkMs;
      const hitNorm = worldShotDir ? worldShotDir.clone().negate() : new THREE.Vector3(0, 1, 0);
      spawnCrashSparksAndDebris(worldHitPos, hitNorm, Math.min(52, 24 + bulletDmg * 0.35));
    }
    // Impulso físico na suspensão do chassi pelo impacto da bala
    const imp = Math.min(1.2, 0.22 + bulletDmg * 0.015);
    car._suspRollVel = (car._suspRollVel || 0) + (localHit.x >= 0 ? -imp : imp);
    car._suspPitchVel = (car._suspPitchVel || 0) + (localFwd >= 0 ? -imp * 0.7 : imp * 0.7);

    // Motorista de tráfego NPC entra em pânico se ainda puder dirigir
    if (car.isTraffic && !car.broken && !car.burning) {
      car.maxSpeed = Math.min(22, (car.maxSpeed || 10) * 1.45);
      car.speed = Math.max(car.speed || 0, 11);
    }

    // Incêndio -> Explosão oficial GTA V quando zera HP ou tanque/motor estoura
    if ((car.hp <= 0 || (hitFuelTank && car.hp <= 22)) && !car.burning && !car.exploded) {
      car.burning = true;
      car.burnTimer = 2.4;
      car.engineDead = true;
      car.broken = true;
      if (typeof showToast === 'function') {
        showToast(zone === 'fuel' ? '🔥 Tanque perfurado! Carro vai explodir!' : '🔥 Motor em chamas! Afaste-se!', 2200);
      }
    }

    return { zone, blownTire, detachedPart, hp: car.hp, engineHp: car.engineHp, burning: Boolean(car.burning) };
  }

  function damageVehicleDetachableParts(car, worldHitPos, worldPushDir, impactKmh) {
    if (!car || !car.mesh || !worldHitPos || impactKmh < 42) return;
    // Cooldown anti-multi-hit (evita uma única batida que quica na parede aplicar dano 3x seguidas no mesmo segundo)
    const nowPartMs = performance.now();
    if (car._lastPartDmgMs && (nowPartMs - car._lastPartDmgMs) < 450) return;
    car._lastPartDmgMs = nowPartMs;
    damageVehicleLightsAtImpact(car, worldHitPos, impactKmh);
    ensureVehicleDetachableParts(car);
    if (!car._detachParts || !car._detachParts.length) return;
    car.mesh.updateMatrixWorld(true);
    _dpTmpPos.copy(worldHitPos);
    car.mesh.worldToLocal(_dpTmpPos);
    const fs = car.forwardSign || 1;
    const localFwd = _dpTmpPos.z * fs;
    const localSide = _dpTmpPos.x;
    const ext = getVehicleOBBExtents(car);
    const halfL = Math.max(1.8, ext.hl || 2.3);
    const halfW = Math.max(0.75, ext.hw || 0.95);

    // Classificação física real por ZONA DE IMPACTO (bater de frente NUNCA arranca portas nem traseira!)
    const normFwd = localFwd / halfL;
    const normSide = localSide / halfW;
    const isPredominantlyLongitudinal = Math.abs(normFwd) >= Math.abs(normSide) * 0.85;
    const isFrontHit = localFwd > halfL * 0.34 && (isPredominantlyLongitudinal || localFwd > halfL * 0.58);
    const isRearHit = localFwd < -halfL * 0.34 && (isPredominantlyLongitudinal || localFwd < -halfL * 0.58);
    const isPureSideHit = !isPredominantlyLongitudinal && Math.abs(localFwd) <= halfL * 0.58 && Math.abs(localSide) > halfW * 0.42;

    let brokePart = false;
    // Dano realista ao MOTOR apenas em batidas frontais muito fortes (>= 85 km/h, estilo GTA V)
    if (isFrontHit && impactKmh >= 85 && !car.engineDead) {
      if (car.engineHp === undefined) car.engineHp = 100;
      const engDmg = Math.min(34, (impactKmh - 75) * 0.55);
      car.engineHp = Math.max(0, car.engineHp - engDmg);
      if (car.engineHp <= 0) {
        car.engineDead = true;
        car.broken = true;
        brokePart = true;
        if (car === player.inCar) showToast('💥 Motor fundido após pancadas violentas! O carro não liga mais.');
      } else if (car.engineHp <= 40 && car === player.inCar && !car._warnedEngLow) {
        car._warnedEngLow = true;
        showToast('⚠️ Motor avariado! Saindo fumaça do capô.');
      }
    }

    for (let i = 0; i < car._detachParts.length; i++) {
      const dp = car._detachParts[i];
      if (dp.state === 'detached') continue;
      const t = dp.type;

      // Filtro estrito de zona: só danifica a peça que REALMENTE recebeu o impacto!
      let zoneMatch = false;
      if (t === 'bumper_f' || t === 'bonnet') {
        zoneMatch = isFrontHit && impactKmh >= 50;
      } else if (t === 'bumper_r' || t === 'boot') {
        zoneMatch = isRearHit && impactKmh >= 50;
      } else if (t.startsWith('door_')) {
        if (isPureSideHit && impactKmh >= 68) {
          dp.node.getWorldPosition(_dpTmpPos);
          car.mesh.worldToLocal(_dpTmpPos);
          // Só danifica a porta do MESMO lado do impacto lateral
          if (Math.abs(_dpTmpPos.x) > 0.1) {
            zoneMatch = (_dpTmpPos.x * localSide) > 0;
          } else {
            const isLeftDoor = t.includes('dside');
            zoneMatch = isLeftDoor ? (localSide > 0) : (localSide < 0);
          }
        }
      } else if (t.startsWith('wheel_')) {
        // Pneus/rodas só sofrem dano em pancadas muito fortes (>= 78 km/h) bem perto daquela roda específica!
        if (impactKmh >= 78) {
          dp.node.getWorldPosition(_dpTmpPos);
          const wheelDist = _dpTmpPos.distanceTo(worldHitPos);
          zoneMatch = wheelDist < 1.35;
        }
      } else if (t === 'glass') {
        // Vidros só estilhaçam em pancada muito forte (>= 95 km/h) e próxima do impacto
        if (impactKmh >= 95) {
          dp.node.getWorldPosition(_dpTmpPos);
          zoneMatch = _dpTmpPos.distanceTo(worldHitPos) < 2.2;
        }
      }
      if (!zoneMatch) continue;

      if (t === 'glass') {
        dp.state = 'detached';
        dp.node.visible = false;
        brokePart = true;
        playGlassShatterSFX();
        spawnCrashSparksAndDebris(worldHitPos, worldPushDir, Math.min(90, impactKmh));
        continue;
      }

      // Dano calibrado estilo GTA V: aguenta batidas comuns sem desmontar nem imobilizar à toa
      const mult = (t === 'bumper_f' || t === 'bumper_r') ? 0.55
        : (t.startsWith('wheel_') ? 0.42
        : (t.startsWith('door_') ? 0.38 : 0.42));
      const partDmg = Math.min(48, Math.max(4, (impactKmh - 38) * mult));
      dp.hp -= partDmg;
      const looseThreshold = (dp.initHp || 100) * (t.startsWith('wheel_') ? 0.35 : 0.42);
      if (dp.hp <= 0) {
        brokePart = true;
        if (t.startsWith('wheel_')) {
          playTirePopSFX();
          detachCarPartToWorld(car, dp, worldPushDir, impactKmh);
          let detachedWheels = 0;
          for (let k = 0; k < car._detachParts.length; k++) {
            if (car._detachParts[k].type.startsWith('wheel_') && car._detachParts[k].state === 'detached') detachedWheels++;
          }
          if (detachedWheels >= 2) {
            car.wheelsDisabled = true;
            car.broken = true;
            if (car === player.inCar) showToast('🛞 Rodas arrancadas! Carro imobilizado.');
          } else if (car === player.inCar) {
            showToast('🛞 Roda arrancada! Dirija com cuidado.');
          }
        } else {
          detachCarPartToWorld(car, dp, worldPushDir, impactKmh);
        }
      } else if (t.startsWith('wheel_') && dp.hp <= looseThreshold && dp.state === 'intact') {
        dp.state = 'blown';
        brokePart = true;
        dp.node.scale.set(dp.origScale.x, dp.origScale.y * 0.78, dp.origScale.z);
        dp.node.position.y = dp.origPos.y - 0.06;
        playTirePopSFX();
        dp.node.getWorldPosition(_dpTmpPos);
        spawnCrashSparksAndDebris(_dpTmpPos, worldPushDir, Math.min(75, impactKmh));
        if (car === player.inCar) {
          showToast('💥 Pneu estourado! Ainda dá para rodar com cuidado.');
        }
      } else if (dp.hp <= looseThreshold && dp.state === 'intact') {
        dp.state = 'loose';
        brokePart = true;
        if (t === 'bonnet') {
          dp.angle = -0.34;
          dp.angVel = -2.4;
        } else if (t === 'boot') {
          dp.angle = 0.34;
          dp.angVel = 2.0;
        } else if (t === 'bumper_f' || t === 'bumper_r') {
          dp.angle = (Math.random() < 0.5 ? 1 : -1) * 0.22;
          dp.node.position.y = dp.origPos.y - 0.08;
        } else if (t.startsWith('door_')) {
          const isLeft = t.includes('dside');
          dp.angle = isLeft ? 0.45 : -0.45;
          dp.angVel = isLeft ? 2.2 : -2.2;
        }
      }
    }

    // Dano ao protagonista dentro do veículo: difícil morrer em acidente comum (só batidas fortes >= 68 km/h)
    if (car === player.inCar && impactKmh >= 68) {
      const nowDmg = performance.now();
      if (!car._lastDriverDmgMs || nowDmg - car._lastDriverDmgMs > 1200) {
        car._lastDriverDmgMs = nowDmg;
        const motoMult = car.isMoto ? 1.45 : 1.0;
        const baseDriverDmg = Math.pow((impactKmh - 62) / 26.0, 1.25) * 8.5 * motoMult;
        const traumaBonus = (car.engineDead && impactKmh >= 105) ? 6 : 0;
        const maxSingleDmg = car.isMoto ? 34 : 22;
        const driverDmg = Math.min(maxSingleDmg, Math.max(3, Math.round(baseDriverDmg + traumaBonus)));
        player.hp = Math.max(0, (player.hp || 100) - driverDmg);
        if (ui && ui.hpFill) ui.hpFill.style.width = player.hp + '%';
        vibrate(Math.min(180, 40 + driverDmg * 1.8));
        camShakeTimer = Math.max(camShakeTimer, Math.min(0.45, 0.14 + driverDmg * 0.005));
        camShakePower = Math.max(camShakePower, Math.min(0.42, 0.08 + driverDmg * 0.005));
        showToast(`💥 Batida a ${Math.round(impactKmh)} km/h! -${driverDmg} HP`, 2000);
        if (player.hp <= 0) {
          if (window.BrasilGTA5Mechanics && window.BrasilGTA5Mechanics.stopCrashCam) {
            window.BrasilGTA5Mechanics.stopCrashCam();
          }
          respawnAtHospital('Gravemente ferido em acidente de trânsito!');
          return;
        }
      }
    }

    // Sistema de CAPOTAMENTO físico real em batidas fortes laterais/quina (>= 68 km/h) ou frontais extremas (>= 98 km/h)!
    if (!car.isHelicopter && !car.rolloverActive && (impactKmh >= 98 || (impactKmh >= 68 && Math.abs(localSide) > halfW * 0.34))) {
      car.rolloverActive = true;
      const rollDir = localSide >= 0 ? -1 : 1;
      car.rolloverVel = rollDir * Math.min(9.5, 5.2 + (impactKmh - 65) * 0.08);
      car.velY = Math.max(car.velY || 0, Math.min(5.8, 3.2 + (impactKmh - 65) * 0.04));
      car.grounded = false;
      if (car === player.inCar) {
        showToast('🔄 CAPOTAMENTO!', 2200);
        if (window.BrasilGTA5Mechanics && window.BrasilGTA5Mechanics.triggerCrashCam) {
          window.BrasilGTA5Mechanics.triggerCrashCam(car, worldHitPos, Math.max(92, impactKmh));
        }
      }
    }

    // Dispara Crash Cam cinematográfica em slow-motion (curta em batidas leves >= 36 km/h, mais longa em fortes) focando peças/estilhaços!
    if (car === player.inCar && (impactKmh >= 36 || brokePart)) {
      if (window.BrasilGTA5Mechanics && typeof window.BrasilGTA5Mechanics.triggerCrashCam === 'function') {
        window.BrasilGTA5Mechanics.triggerCrashCam(car, worldHitPos, impactKmh);
      }
    }
  }

  function getRolloverGroundOffset(v, rollAngle) {
    const r = rollAngle || 0;
    if (Math.abs(r) < 0.01) return 0;
    const isMoto = v && (v.type === 'gta5_bati' || /moto|bati|bike/i.test(v.type || ''));
    const halfW = isMoto ? 0.36 : ((v && v.halfWidth) || 0.94);
    const height = isMoto ? 1.02 : ((v && v.bodyHeight) || 1.48);
    // Ponto mais baixo da caixa [−halfW..+halfW] x [0..height] após girar em Z por r (pivô na base das rodas)
    const minY = -halfW * Math.abs(Math.sin(r)) + Math.min(0, height * Math.cos(r));
    return Math.max(0, -minY + 0.02);
  }

  function updateDetachablePartsPhysics(dt) {
    // 1. Peças soltas (loose) balançando com o vento e curvas (carros jogáveis + TODOS os carros de tráfego!)
    const allCarLists = [vehicles, trafficCars];
    for (let li = 0; li < allCarLists.length; li++) {
      const arr = allCarLists[li];
      if (!arr) continue;
      for (let vi = 0; vi < arr.length; vi++) {
        const v = arr[vi];
        if (!v || !v._detachParts) continue;
        const spd = v.physVel ? Math.max(Math.abs(v.speed || 0), v.physVel.length()) : Math.abs(v.speed || 0);
        let wheelDrag = 0;
        let wheelPull = 0;
        for (let i = 0; i < v._detachParts.length; i++) {
          const dp = v._detachParts[i];
          if (dp.type.startsWith('wheel_') && (dp.state === 'blown' || dp.state === 'detached')) {
            const isMissing = dp.state === 'detached';
            wheelDrag += isMissing ? 0.14 : 0.06;
            const sideSign = dp.type.endsWith('_lf') || dp.type.endsWith('_lr') ? 1 : -1;
            wheelPull += sideSign * (isMissing ? 0.16 : 0.07);
            // Faíscas do aro/cubo raspando no asfalto quando anda com pneu estourado ou sem roda
            if (spd > 6 && Math.random() < dt * (isMissing ? 7.5 : 3.2)) {
              if (!isMissing && dp.node) dp.node.getWorldPosition(_dpTmpPos);
              else _dpTmpPos.set(v.pos.x, v.pos.y + 0.18, v.pos.z);
              spawnCrashSparksAndDebris(_dpTmpPos, new THREE.Vector3(0, 0.5, 0), 28);
            }
            continue;
          }
          if (dp.state !== 'loose') continue;
          if (dp.type === 'bonnet') {
            const target = -Math.min(1.15, 0.22 + spd * 0.024);
            dp.angVel += ((target - dp.angle) * 24 - dp.angVel * 4.5) * dt;
            dp.angle = Math.max(-1.25, Math.min(-0.08, dp.angle + dp.angVel * dt));
            dp.node.rotation.x = dp.origRot.x + dp.angle;
            if (spd > 36 && Math.random() < dt * 1.4) {
              detachCarPartToWorld(v, dp, new THREE.Vector3(0, 1, 0), spd * 3.6);
            }
          } else if (dp.type === 'boot') {
            const target = Math.min(0.95, 0.24 + spd * 0.015);
            dp.angVel += ((target - dp.angle) * 20 - dp.angVel * 4.5) * dt;
            dp.angle = Math.max(0.06, Math.min(1.05, dp.angle + dp.angVel * dt));
            dp.node.rotation.x = dp.origRot.x + dp.angle;
          } else if (dp.type === 'bumper_f' || dp.type === 'bumper_r') {
            dp.node.rotation.z = dp.origRot.z + dp.angle + Math.sin(performance.now() * 0.018) * Math.min(0.06, spd * 0.002);
          } else if (dp.type.startsWith('door_')) {
            const isLeft = dp.type.includes('dside');
            const steerKick = (v.steerAngle || 0) * spd * 0.14;
            const target = (isLeft ? 0.55 : -0.55) + steerKick;
            dp.angVel += ((target - dp.angle) * 16 - dp.angVel * 3.8) * dt;
            dp.angle = isLeft
              ? Math.max(0.08, Math.min(1.22, dp.angle + dp.angVel * dt))
              : Math.min(-0.08, Math.max(-1.22, dp.angle + dp.angVel * dt));
            dp.node.rotation.y = dp.origRot.y + dp.angle;
          }
        }
        // Física contínua de CAPOTAMENTO (rotação completa no eixo roll + compensação exata de altura para NUNCA entrar sob a terra!)
        if (v.rolloverActive && v.mesh) {
          v.roll = (v.roll || 0) + (v.rolloverVel || 0) * dt;
          v.rolloverVel = (v.rolloverVel || 0) * Math.max(0, 1.0 - dt * (v.grounded ? 2.6 : 0.45));
          v.mesh.rotation.order = 'YXZ';
          v.mesh.rotation.z = v.roll;
          const rollLiftNow = getRolloverGroundOffset(v, v.roll);
          const groundCheckY = (typeof getGroundHeight === 'function') ? getGroundHeight(v.pos.x, v.pos.z, v.pos.y) : null;
          if (groundCheckY !== null && v.pos.y < groundCheckY + rollLiftNow) {
            v.pos.y = groundCheckY + rollLiftNow;
            if ((v.velY || 0) < 0) v.velY = Math.abs(v.velY) * 0.22;
            v.grounded = true;
          }
          if (v.grounded && Math.abs(v.rolloverVel) > 1.4 && Math.random() < dt * 10) {
            spawnCrashSparksAndDebris(new THREE.Vector3(v.pos.x, (groundCheckY !== null ? groundCheckY : v.pos.y) + 0.18, v.pos.z), new THREE.Vector3(0, 0.8, 0), 42);
          }
          if (v.grounded && Math.abs(v.rolloverVel) < 0.45) {
            let rNorm = ((v.roll % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
            if (Math.abs(rNorm) < 0.85) {
              v.roll += (0 - rNorm) * Math.min(1, dt * 6);
              if (Math.abs(rNorm) < 0.08) { v.roll = 0; v.rolloverActive = false; v.rolloverVel = 0; }
            } else {
              v.roll = rNorm;
              if (v === player.inCar && Math.abs(v.steerAngle || 0) > 0.18) {
                v.rolloverVel = (v.steerAngle > 0 ? 1 : -1) * 4.4;
              }
            }
          }
        }
        if (v.burning && !v.exploded) {
          v.burnTimer = (v.burnTimer || 2.0) - dt;
          if (Math.random() < dt * 14.0) {
            const fSignB = v.forwardSign || -1;
            const bx = v.pos.x + Math.sin(v.yaw) * fSignB * 1.4;
            const bz = v.pos.z + Math.cos(v.yaw) * fSignB * 1.4;
            spawnSmoke(new THREE.Vector3(bx, v.pos.y + 1.0, bz), v.vel, { spread: 0.65, upVel: 2.2, life: 0.95 });
            spawnCrashSparksAndDebris(new THREE.Vector3(bx, v.pos.y + 0.95, bz), new THREE.Vector3(0, 1, 0), 34);
          }
          if (v.burnTimer <= 0) {
            triggerCarExplosion(v);
          }
        }
        if (v.engineDead || (v.engineHp !== undefined && v.engineHp <= 45)) {
          // Fumaça contínua saindo do capô quando motor está danificado ou fundido
          if (Math.random() < dt * (v.engineDead ? 9.0 : 3.5)) {
            const fSignS = v.forwardSign || -1;
            const hx = v.pos.x + Math.sin(v.yaw) * fSignS * 1.65;
            const hz = v.pos.z + Math.cos(v.yaw) * fSignS * 1.65;
            spawnSmoke(new THREE.Vector3(hx, v.pos.y + 0.95, hz), v.vel, { spread: 0.45, upVel: 1.5, life: 1.1 });
          }
        }
        if (v.broken || v.engineDead || v.wheelsDisabled) {
          // Carro com motor fundido ou sem rodas desacelera rapidamente por atrito até parar totalmente
          const stopDrag = v.wheelsDisabled ? 4.2 : 2.6;
          v.speed *= Math.max(0, 1.0 - stopDrag * dt);
          if (v.vel) v.vel.multiplyScalar(Math.max(0, 1.0 - stopDrag * dt));
          if (v.physVel) v.physVel.multiplyScalar(Math.max(0, 1.0 - stopDrag * dt));
          if (Math.abs(v.speed) < 0.35) {
            v.speed = 0;
            if (v.vel) v.vel.set(0, 0, 0);
            if (v.physVel) v.physVel.set(0, 0, 0);
          }
        } else if (wheelDrag > 0 && spd > 2.5) {
          // Arrasto e puxada lateral realistas ao dirigir com 1 pneu estourado
          v.speed *= Math.max(0.85, 1.0 - wheelDrag * dt * 1.6);
          if (v.physVel) v.physVel.multiplyScalar(Math.max(0.85, 1.0 - wheelDrag * dt * 1.4));
          v.yaw += wheelPull * Math.min(1.0, spd / 22) * dt;
        }
      }
    }

    // 2. Peças arrancadas voando pelo cenário com gravidade e quique no asfalto!
    for (let i = detachedVehicleParts.length - 1; i >= 0; i--) {
      const it = detachedVehicleParts[i];
      it.life -= dt;
      if (it.life <= 0) {
        if (it.node && it.node.parent === scene) scene.remove(it.node);
        detachedVehicleParts.splice(i, 1);
        continue;
      }
      it.vel.y -= 19.6 * dt;
      it.node.position.addScaledVector(it.vel, dt);
      it.node.rotation.x += it.rotVel.x * dt;
      it.node.rotation.y += it.rotVel.y * dt;
      it.node.rotation.z += it.rotVel.z * dt;
      let gy = (it.car && it.car.pos ? it.car.pos.y : 0) + 0.10;
      if (typeof getWalkableGround === 'function') {
        const g = getWalkableGround(it.node.position.x, it.node.position.z, it.node.position.y + 0.5, 2.0);
        if (g !== null) gy = g + 0.08;
      }
      if (it.node.position.y < gy) {
        it.node.position.y = gy;
        if (Math.abs(it.vel.y) > 2.0 && it.bounces < 3) {
          it.vel.y = -it.vel.y * 0.42;
          it.vel.x *= 0.72;
          it.vel.z *= 0.72;
          it.rotVel.multiplyScalar(0.65);
          it.bounces++;
        } else {
          it.vel.set(0, 0, 0);
          it.rotVel.multiplyScalar(0.82);
        }
      }
    }
  }

  function deformVehicleMesh(car, worldHitPos, worldPushDir, impactKmh) {
    if (!car || !car.mesh || !worldHitPos || impactKmh < 12) return;
    damageVehicleDetachableParts(car, worldHitPos, worldPushDir, impactKmh);
    const now = performance.now();
    if (car._lastDeformMs && now - car._lastDeformMs < 350) return;
    car._lastDeformMs = now;

    ensureVehicleDeformable(car);
    if (!car._deformMeshes || !car._deformMeshes.length) return;

    car.mesh.updateMatrixWorld(true);
    const power = Math.min(1.0, Math.max(0.08, (impactKmh - 10) / 105));
    const radius = 1.05 + power * 0.90;
    const radiusSq = radius * radius;
    const dentDepth = 0.12 + power * 0.38;

    for (let mIdx = 0; mIdx < car._deformMeshes.length; mIdx++) {
      const entry = car._deformMeshes[mIdx];
      const m = entry.mesh;
      const posAttr = m.geometry.attributes.position;
      const arr = posAttr.array;
      const orig = entry.orig;

      _deformTmpHit.copy(worldHitPos);
      m.worldToLocal(_deformTmpHit);
      _deformTmpOrig.copy(worldHitPos).add(worldPushDir);
      m.worldToLocal(_deformTmpOrig);
      _deformTmpDir.copy(_deformTmpOrig).sub(_deformTmpHit);
      const dLen = _deformTmpDir.length();
      if (dLen > 1e-5) _deformTmpDir.divideScalar(dLen);

      // Ajusta raio para a escala local da malha
      const ws = m.getWorldScale(_deformTmpOrig);
      const avgScale = Math.max(0.05, (Math.abs(ws.x) + Math.abs(ws.y) + Math.abs(ws.z)) / 3);
      const locRad = radius / avgScale;
      const locRadSq = locRad * locRad;
      const locDepth = dentDepth / avgScale;
      const locMax = entry.maxDent / avgScale;

      let touched = false;
      const hx = _deformTmpHit.x, hy = _deformTmpHit.y, hz = _deformTmpHit.z;
      const dxDir = _deformTmpDir.x, dyDir = _deformTmpDir.y, dzDir = _deformTmpDir.z;

      for (let i = 0; i < arr.length; i += 3) {
        const vx = arr[i] - hx;
        const vy = arr[i + 1] - hy;
        const vz = arr[i + 2] - hz;
        const distSq = vx * vx + vy * vy + vz * vz;
        if (distSq < locRadSq) {
          const falloff = 1.0 - Math.sqrt(distSq) / locRad;
          const smooth = falloff * falloff;
          // Rugosidade metálica determinística pelo índice do vértice
          const crinkle = 0.85 + 0.30 * Math.sin(i * 12.9898);
          const amt = locDepth * smooth * crinkle;
          let nx = arr[i] + dxDir * amt;
          let ny = arr[i + 1] + (dyDir * 0.55 + 0.12) * amt;
          let nz = arr[i + 2] + dzDir * amt;

          // Limita deformação máxima em relação à lataria original
          const odx = nx - orig[i], ody = ny - orig[i + 1], odz = nz - orig[i + 2];
          const od = Math.hypot(odx, ody, odz);
          if (od > locMax) {
            const k = locMax / od;
            nx = orig[i] + odx * k;
            ny = orig[i + 1] + ody * k;
            nz = orig[i + 2] + odz * k;
          }
          arr[i] = nx; arr[i + 1] = ny; arr[i + 2] = nz;
          touched = true;
        }
      }
      if (touched) {
        posAttr.needsUpdate = true;
        if (posAttr.count <= 8000) m.geometry.computeVertexNormals();
      }
    }
  }

  function repairVehicleDeformation(car) {
    if (!car) return;
    if (car._deformMeshes) {
      for (const entry of car._deformMeshes) {
        const posAttr = entry.mesh.geometry.attributes.position;
        posAttr.array.set(entry.orig);
        posAttr.needsUpdate = true;
        entry.mesh.geometry.computeVertexNormals();
      }
    }
    // Restaura capô, portas, porta-malas e para-choques soltos ou arrancados!
    if (car._detachParts) {
      for (const dp of car._detachParts) {
        for (let i = detachedVehicleParts.length - 1; i >= 0; i--) {
          if (detachedVehicleParts[i].dp === dp) detachedVehicleParts.splice(i, 1);
        }
        if (dp.node && dp.origParent) {
          if (dp.node.parent !== dp.origParent) {
            if (dp.node.parent) dp.node.parent.remove(dp.node);
            dp.origParent.add(dp.node);
          }
          dp.node.position.copy(dp.origPos);
          dp.node.rotation.copy(dp.origRot);
          dp.node.scale.copy(dp.origScale);
          dp.node.visible = true;
        }
        dp.hp = 100;
        dp.state = 'intact';
        dp.angle = 0;
        dp.angVel = 0;
      }
    }
  }

  function getVehicleCollisionRadius(v) {
    if (!v) return 1.5;
    if (v.type === 'gta5_bati') return 0.72;
    if (v.type === 'helicopter') return 2.8;
    return 1.52;
  }

  // =========================================================================
  // SISTEMA DE INTERIORES 3D ENTRÁVEIS DO GTA V (CARREGAMENTO SOB DEMANDA)
  // =========================================================================
  const INT_ORIGIN = { x: 4500, y: 80, z: 4500 };
  const GTAV_INTERIORS = {
    bank: {
      id: 'bank',
      file: 'ls_int_bank.glb',
      title: '🏦 BANCO PACIFIC STANDARD',
      actionLabel: '💰 ASSALTAR COFRE (+R$ 8.500)',
      halfX: 15.5,
      halfZ: 10.2,
      spawnOff: { x: 0, z: 6.5, yaw: Math.PI },
      doorOff: { x: 0, z: 8.6 },
      doorStyle: 'glass',
      lightColor: 0xfff1d6,
      accentColor: 0xffd54f
    },
    ammu: {
      id: 'ammu',
      file: 'ls_int_ammu.glb',
      title: '🔫 AMMU-NATION LOJA DE ARMAS',
      actionLabel: '🔫 +30 MUNIÇÃO GRÁTIS',
      halfX: 9.2,
      halfZ: 20.5,
      spawnOff: { x: 0, z: 8.0, yaw: Math.PI },
      doorOff: { x: 0, z: 10.2 },
      doorStyle: 'iron',
      lightColor: 0xffe8c2,
      accentColor: 0xff7043
    },
    club: {
      id: 'club',
      file: 'ls_int_club.glb',
      title: '🪩 BOATE CLUB VIP',
      actionLabel: '🍸 DRINK VIP (+100% HP)',
      halfX: 18.5,
      halfZ: 12.2,
      spawnOff: { x: 0, z: 6.0, yaw: Math.PI },
      doorOff: { x: 0, z: 8.2 },
      doorStyle: 'vip',
      lightColor: 0xff80ff,
      accentColor: 0x00e5ff
    },
    lsc: {
      id: 'lsc',
      file: 'ls_int_lsc.glb',
      title: '🔧 OFICINA LOS SANTOS CUSTOMS',
      actionLabel: '🔧 REPARAR CARROS & TUNING',
      halfX: 8.8,
      halfZ: 15.2,
      spawnOff: { x: 0, z: 10.2, yaw: Math.PI },
      doorOff: { x: 0, z: 12.5 },
      doorStyle: 'industrial',
      lightColor: 0xfff4e0,
      accentColor: 0xffb300
    },
    simeon: {
      id: 'simeon',
      file: 'ls_int_simeon.glb',
      title: '🚘 CONCESSIONÁRIA SIMEON',
      actionLabel: '🚘 COMISSÃO SHOWROOM (+R$ 4.500)',
      halfX: 16.5,
      halfZ: 14.0,
      spawnOff: { x: 0, z: 9.8, yaw: Math.PI },
      doorOff: { x: 0, z: 12.0 },
      doorStyle: 'glass',
      lightColor: 0xf4f8ff,
      accentColor: 0x38bdf8
    },
    lspd: {
      id: 'lspd',
      file: 'ls_int_lspd.glb',
      title: '🚔 DELEGACIA LSPD',
      actionLabel: '⭐ LIMPAR PROCURADO + COLETE',
      halfX: 17.5,
      halfZ: 12.0,
      spawnOff: { x: 0, z: 7.8, yaw: Math.PI },
      doorOff: { x: 0, z: 10.0 },
      doorStyle: 'glass',
      lightColor: 0xe6f0ff,
      accentColor: 0x3b82f6
    },
    franklin: {
      id: 'franklin',
      file: 'ls_int_franklin.glb',
      title: '🏠 CASA DO FRANKLIN (FORUM DR)',
      actionLabel: '🛏️ DESCANSAR & SALVAR (+100% HP)',
      halfX: 5.2,
      halfZ: 7.2,
      spawnOff: { x: 0, z: 5.2, yaw: Math.PI },
      doorOff: { x: 0, z: 6.8 },
      doorStyle: 'iron',
      lightColor: 0xffeacc,
      accentColor: 0xf59e0b
    }
  };
  let activeGta5Interior = null;
  let interiorReturnState = null;
  const interiorMeshCache = {};
  let interiorRootGroup = null;
  let interiorActionCooldown = 0;

  // Sistema de Portas 3D Animadas estilo GTA V (dobradiça + mola + empurrão do braço + áudio)
  let interiorDoorPortal = null;
  const interiorDoorState = {
    angleL: 0,
    angleR: 0,
    velL: 0,
    velR: 0,
    targetL: 0,
    targetR: 0,
    seqMode: null, // 'enter' | 'exit' | null
    seqTimer: 0,
    wasNear: false
  };

  function playDoorSwingSFX(isOpen) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!window._doorAudioCtx) window._doorAudioCtx = new AC();
      const ctx = window._doorAudioCtx;
      if (ctx.state === 'suspended') ctx.resume();
      const t0 = ctx.currentTime;
      // Clique da maçaneta / trava
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(isOpen ? 220 : 150, t0);
      osc.frequency.exponentialRampToValueAtTime(isOpen ? 95 : 65, t0 + 0.14);
      gain.gain.setValueAtTime(0.16, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.19);
      // Deslizamento / mola da porta
      const osc2 = ctx.createOscillator();
      const g2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(isOpen ? 130 : 110, t0 + 0.05);
      osc2.frequency.linearRampToValueAtTime(isOpen ? 185 : 80, t0 + 0.32);
      g2.gain.setValueAtTime(0.07, t0 + 0.05);
      g2.gain.exponentialRampToValueAtTime(0.001, t0 + 0.36);
      osc2.connect(g2);
      g2.connect(ctx.destination);
      osc2.start(t0 + 0.05);
      osc2.stop(t0 + 0.38);
    } catch (_) {}
  }

  function buildInteriorDoorPortal(chamber) {
    if (interiorDoorPortal) return interiorDoorPortal;
    const g = new THREE.Group();
    g.name = 'GTA5InteriorDoorPortal';

    const frameMat = new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.45, metalness: 0.72 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x90caf9, roughness: 0.18, metalness: 0.35, transparent: true, opacity: 0.62 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xd4d8e0, roughness: 0.25, metalness: 0.85 });
    const signMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });

    // Batente lateral esquerdo, direito e verga superior
    const postGeo = new THREE.BoxGeometry(0.16, 2.55, 0.24);
    const postL = new THREE.Mesh(postGeo, frameMat);
    postL.position.set(-1.12, 1.275, 0);
    const postR = new THREE.Mesh(postGeo, frameMat);
    postR.position.set(1.12, 1.275, 0);
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.22, 0.26), frameMat);
    topBar.position.set(0, 2.58, 0);
    const exitSign = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.16, 0.08), signMat);
    exitSign.position.set(0, 2.82, -0.1);
    g.add(postL, postR, topBar, exitSign);

    // Folha Esquerda (pivô na dobradiça esquerda x = -1.04)
    const pivotL = new THREE.Group();
    pivotL.position.set(-1.04, 0, 0);
    const panelL = new THREE.Mesh(new THREE.BoxGeometry(0.98, 2.42, 0.06), leafMat);
    panelL.position.set(0.50, 1.21, 0);
    panelL.name = 'doorLeafPanelL';
    const borderL = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.12, 0.08), frameMat);
    borderL.position.set(0.50, 0.06, 0);
    const handleL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.14), trimMat);
    handleL.position.set(0.88, 1.06, 0);
    pivotL.add(panelL, borderL, handleL);

    // Folha Direita (pivô na dobradiça direita x = +1.04)
    const pivotR = new THREE.Group();
    pivotR.position.set(1.04, 0, 0);
    const panelR = new THREE.Mesh(new THREE.BoxGeometry(0.98, 2.42, 0.06), leafMat);
    panelR.position.set(-0.50, 1.21, 0);
    panelR.name = 'doorLeafPanelR';
    const borderR = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.12, 0.08), frameMat);
    borderR.position.set(-0.50, 0.06, 0);
    const handleR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.14), trimMat);
    handleR.position.set(-0.88, 1.06, 0);
    pivotR.add(panelR, borderR, handleR);

    g.add(pivotL, pivotR);
    chamber.add(g);
    interiorDoorPortal = { group: g, pivotL, pivotR, leafMat, frameMat, signMat };
    return interiorDoorPortal;
  }

  function applyInteriorDoorStyle(spec) {
    if (!interiorDoorPortal || !spec) return;
    const dOff = spec.doorOff || { x: spec.spawnOff.x, z: spec.spawnOff.z + 2.0 };
    interiorDoorPortal.group.position.set(dOff.x, 0, dOff.z);
    const st = spec.doorStyle || 'glass';
    if (st === 'industrial') {
      interiorDoorPortal.leafMat.color.setHex(0x475569);
      interiorDoorPortal.leafMat.opacity = 0.96;
      interiorDoorPortal.leafMat.transparent = false;
      interiorDoorPortal.signMat.color.setHex(0xf59e0b);
    } else if (st === 'iron') {
      interiorDoorPortal.leafMat.color.setHex(0x27272a);
      interiorDoorPortal.leafMat.opacity = 0.98;
      interiorDoorPortal.leafMat.transparent = false;
      interiorDoorPortal.signMat.color.setHex(0xf97316);
    } else if (st === 'vip') {
      interiorDoorPortal.leafMat.color.setHex(0x1e1b4b);
      interiorDoorPortal.leafMat.opacity = 0.92;
      interiorDoorPortal.leafMat.transparent = true;
      interiorDoorPortal.signMat.color.setHex(0xe879f9);
    } else {
      interiorDoorPortal.leafMat.color.setHex(0x93c5fd);
      interiorDoorPortal.leafMat.opacity = 0.56;
      interiorDoorPortal.leafMat.transparent = true;
      interiorDoorPortal.signMat.color.setHex(0x22c55e);
    }
    interiorDoorPortal.leafMat.needsUpdate = true;
  }

  function finishExitGta5Interior() {
    if (!activeGta5Interior) return;
    if (interiorRootGroup) interiorRootGroup.visible = false;
    for (const k of Object.keys(interiorMeshCache)) {
      if (interiorMeshCache[k]) interiorMeshCache[k].visible = false;
    }
    const ret = interiorReturnState || { x: -10.5, y: 31.0, z: 1422.0, yaw: 0 };
    activeGta5Interior = null;
    interiorReturnState = null;
    interiorDoorState.seqMode = null;
    interiorDoorState.seqTimer = 0;
    player.pos.set(ret.x, ret.y + 0.1, ret.z);
    player.velY = 0;
    player.yaw = ret.yaw || 0;
    if (player.mesh) {
      player.mesh.position.copy(player.pos);
      player.mesh.rotation.y = player.yaw;
    }
    const bar = el('interiorHudBar');
    if (bar) {
      bar.classList.add('hidden');
      bar.style.display = 'none';
    }
    AudioFX.coin();
    showToast('🌆 Você voltou para a rua!', 1800);
  }

  function updateInteriorDoor(dt) {
    if (!activeGta5Interior || !interiorDoorPortal) return;
    const dOff = activeGta5Interior.doorOff || { x: 0, z: activeGta5Interior.spawnOff.z + 2.0 };
    const doorWx = INT_ORIGIN.x + dOff.x;
    const doorWz = INT_ORIGIN.z + dOff.z;
    const dx = player.pos.x - doorWx;
    const dz = player.pos.z - doorWz;
    const dist = Math.hypot(dx, dz);

    if (player.doorPushTimer > 0) {
      player.doorPushTimer = Math.max(0, player.doorPushTimer - dt);
    }

    if (interiorDoorState.seqMode === 'enter') {
      interiorDoorState.seqTimer += dt;
      // Fase 1 (0..0.85s): empurra a porta abrindo para dentro (-Z) e entra andando
      const t = interiorDoorState.seqTimer;
      interiorDoorState.targetL = t < 0.95 ? 1.58 : 0;
      interiorDoorState.targetR = t < 0.95 ? -1.58 : 0;
      if (t < 0.85) {
        const targetZ = INT_ORIGIN.z + activeGta5Interior.spawnOff.z;
        player.pos.z = THREE.MathUtils.lerp(player.pos.z, targetZ, Math.min(1, dt * 4.2));
        player.yaw = Math.PI;
        if (player.mesh) {
          player.mesh.position.copy(player.pos);
          player.mesh.rotation.y = player.yaw;
        }
      }
      if (t >= 1.25) {
        interiorDoorState.seqMode = null;
      }
    } else if (interiorDoorState.seqMode === 'exit') {
      interiorDoorState.seqTimer += dt;
      const t = interiorDoorState.seqTimer;
      // Abre as folhas para fora (+Z) enquanto o jogador caminha e empurra a porta
      interiorDoorState.targetL = -1.62;
      interiorDoorState.targetR = 1.62;
      player.pos.x = THREE.MathUtils.lerp(player.pos.x, doorWx, Math.min(1, dt * 5.0));
      player.pos.z = THREE.MathUtils.lerp(player.pos.z, doorWz + 1.0, Math.min(1, dt * 4.5));
      player.yaw = 0;
      if (player.mesh) {
        player.mesh.position.copy(player.pos);
        player.mesh.rotation.y = player.yaw;
      }
      if (t >= 0.78) {
        finishExitGta5Interior();
        return;
      }
    } else {
      // Abertura física por proximidade estilo GTA V quando o jogador encosta na porta
      const isNear = dist < 2.25;
      if (isNear) {
        // Abre no sentido em que o jogador está indo
        const dirSign = dz < 0 ? -1 : 1;
        interiorDoorState.targetL = 1.52 * dirSign;
        interiorDoorState.targetR = -1.52 * dirSign;
        if (!interiorDoorState.wasNear) {
          player.doorPushTimer = 0.55;
          playDoorSwingSFX(true);
        }
        // Se atravessar para fora da soleira, inicia saída suave
        if (dz > 0.75) {
          exitGta5Interior();
          return;
        }
      } else {
        if (interiorDoorState.wasNear) playDoorSwingSFX(false);
        interiorDoorState.targetL = 0;
        interiorDoorState.targetR = 0;
      }
      interiorDoorState.wasNear = isNear;
    }

    // Dinâmica de mola amortecida (igual às portas do GTA V!)
    const stiff = 42.0, damp = 8.2;
    const accL = (interiorDoorState.targetL - interiorDoorState.angleL) * stiff - interiorDoorState.velL * damp;
    const accR = (interiorDoorState.targetR - interiorDoorState.angleR) * stiff - interiorDoorState.velR * damp;
    interiorDoorState.velL += accL * dt;
    interiorDoorState.velR += accR * dt;
    interiorDoorState.angleL += interiorDoorState.velL * dt;
    interiorDoorState.angleR += interiorDoorState.velR * dt;

    interiorDoorPortal.pivotL.rotation.y = interiorDoorState.angleL;
    interiorDoorPortal.pivotR.rotation.y = interiorDoorState.angleR;
  }

  function resolveInteriorBoundsCollision(pos, radius) {
    if (!activeGta5Interior || !pos) return false;
    const limX = Math.max(2.0, activeGta5Interior.halfX - (radius || 0.5));
    const limZ = Math.max(2.0, activeGta5Interior.halfZ - (radius || 0.5));
    const minX = INT_ORIGIN.x - limX, maxX = INT_ORIGIN.x + limX;
    const minZ = INT_ORIGIN.z - limZ, maxZ = INT_ORIGIN.z + limZ;
    let hit = false;
    if (pos.x < minX) { pos.x = minX; hit = true; }
    if (pos.x > maxX) { pos.x = maxX; hit = true; }
    if (pos.z < minZ) { pos.z = minZ; hit = true; }
    if (pos.z > maxZ) { pos.z = maxZ; hit = true; }
    return hit;
  }

  function ensureInteriorChamber() {
    if (interiorRootGroup) return interiorRootGroup;
    interiorRootGroup = new THREE.Group();
    interiorRootGroup.name = 'GTA5InteriorChamber';
    interiorRootGroup.position.set(INT_ORIGIN.x, INT_ORIGIN.y, INT_ORIGIN.z);
    // Piso invisível de segurança + iluminação interna dedicada
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x1b1f27, roughness: 0.85, metalness: 0.1 });
    const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(70, 70), floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -0.06;
    interiorRootGroup.add(floorMesh);

    const amb = new THREE.HemisphereLight(0xffffff, 0x333844, 1.35);
    amb.position.set(0, 12, 0);
    interiorRootGroup.add(amb);

    const pt1 = new THREE.PointLight(0xfff1d6, 2.2, 42, 1.4);
    pt1.position.set(0, 5.5, 0);
    pt1.name = 'intLightMain';
    interiorRootGroup.add(pt1);

    const pt2 = new THREE.PointLight(0xffd54f, 1.6, 36, 1.5);
    pt2.position.set(0, 4.2, -9);
    pt2.name = 'intLightAccent';
    interiorRootGroup.add(pt2);

    interiorRootGroup.visible = false;
    scene.add(interiorRootGroup);
    return interiorRootGroup;
  }

  async function enterGta5Interior(id) {
    const spec = GTAV_INTERIORS[id];
    if (!spec) return;
    if (el('phoneModal')) el('phoneModal').classList.add('hidden');

    // Se estiver dirigindo, sai do veículo antes de entrar
    if (player && player.inCar && typeof exitCar === 'function') {
      try { exitCar(); } catch (e) {}
    }

    if (!activeGta5Interior) {
      interiorReturnState = {
        x: player.pos.x,
        y: player.pos.y,
        z: player.pos.z,
        yaw: player.yaw
      };
    }

    showToast(`⏳ Carregando ${spec.title}...`, 2200);
    const chamber = ensureInteriorChamber();

    // Oculta interior anterior se houver
    for (const k of Object.keys(interiorMeshCache)) {
      if (interiorMeshCache[k]) interiorMeshCache[k].visible = false;
    }

    try {
      let mesh = interiorMeshCache[id];
      if (!mesh) {
        mesh = await loadGLB('models/interiors/' + spec.file);
        mesh.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = false;
            o.receiveShadow = true;
            if (o.material) o.material.side = THREE.DoubleSide;
          }
        });
        interiorMeshCache[id] = mesh;
        chamber.add(mesh);
      }
      mesh.visible = true;
      chamber.visible = true;

      const l1 = chamber.getObjectByName('intLightMain');
      const l2 = chamber.getObjectByName('intLightAccent');
      if (l1) l1.color.setHex(spec.lightColor);
      if (l2) l2.color.setHex(spec.accentColor);

      // Porta física 3D animada na entrada estilo GTA V
      buildInteriorDoorPortal(chamber);
      applyInteriorDoorStyle(spec);
      interiorDoorState.angleL = 0;
      interiorDoorState.angleR = 0;
      interiorDoorState.velL = 0;
      interiorDoorState.velR = 0;
      interiorDoorState.seqMode = 'enter';
      interiorDoorState.seqTimer = 0;
      interiorDoorState.wasNear = false;

      activeGta5Interior = spec;
      const dOff = spec.doorOff || { x: spec.spawnOff.x, z: spec.spawnOff.z + 2.0 };
      player.pos.set(INT_ORIGIN.x + dOff.x, INT_ORIGIN.y + 0.05, INT_ORIGIN.z + dOff.z + 0.45);
      player.velY = 0;
      player.yaw = spec.spawnOff.yaw;
      player.doorPushTimer = 0.78;
      if (player.mesh) {
        player.mesh.position.copy(player.pos);
        player.mesh.rotation.y = player.yaw;
      }

      const bar = el('interiorHudBar');
      if (bar) {
        bar.classList.remove('hidden');
        bar.style.display = 'flex';
      }
      if (el('interiorHudTitle')) el('interiorHudTitle').textContent = spec.title;
      if (el('btnInteriorAction')) el('btnInteriorAction').textContent = spec.actionLabel;
      playDoorSwingSFX(true);
      showToast(`🚪 Abrindo porta de ${spec.title}...`, 2400);
    } catch (err) {
      console.error('Erro ao carregar interior GTA V:', err);
      showToast('❌ Falha ao carregar interior 3D.', 2600);
    }
  }

  function exitGta5Interior() {
    if (!activeGta5Interior) return;
    if (interiorDoorState.seqMode === 'exit') return;
    // Animação de empurrar a porta abrindo para sair (estilo GTA V)
    if (interiorDoorPortal) {
      interiorDoorState.seqMode = 'exit';
      interiorDoorState.seqTimer = 0;
      player.doorPushTimer = 0.75;
      playDoorSwingSFX(true);
      showToast('🚪 Saindo pela porta...', 1200);
      return;
    }
    finishExitGta5Interior();
  }

  function triggerInteriorRpAction() {
    if (!activeGta5Interior) return;
    const now = performance.now();
    if (now < interiorActionCooldown) {
      const rem = Math.ceil((interiorActionCooldown - now) / 1000);
      showToast(`⏳ Aguarde ${rem}s para usar novamente.`, 1600);
      return;
    }
    if (activeGta5Interior.id === 'bank') {
      interiorActionCooldown = now + 45000;
      save.cash = (save.cash || 0) + 8500;
      persistSave(); refreshMoneyUI();
      if (typeof addWantedStars === 'function') addWantedStars(2);
      AudioFX.coin();
      showToast('💰 Cofre arrombado! +R$ 8.500 (Cuidado com a Polícia!)', 3200);
    } else if (activeGta5Interior.id === 'ammu') {
      interiorActionCooldown = now + 20000;
      if (window.BrasilWeapons && typeof window.BrasilWeapons.addAmmo === 'function') {
        window.BrasilWeapons.addAmmo(30);
      }
      AudioFX.coin();
      showToast('🔫 +30 munições coletadas na Ammu-Nation!', 2600);
    } else if (activeGta5Interior.id === 'club') {
      interiorActionCooldown = now + 15000;
      player.hp = 100;
      if (ui && ui.hpFill) ui.hpFill.style.width = '100%';
      AudioFX.coin();
      showToast('🍸 Drink VIP servido! Energia restaurada (100% HP)!', 2600);
    } else if (activeGta5Interior.id === 'lsc') {
      interiorActionCooldown = now + 18000;
      for (const v of vehicles) {
        if (v) {
          v.hp = 100;
          v.burning = false;
          v.exploded = false;
          repairVehicleDeformation(v);
          restoreVehiclePartsAndLights(v);
        }
      }
      AudioFX.coin();
      showToast('🔧 Todos os seus veículos foram reparados e tunados na Los Santos Customs!', 3000);
    } else if (activeGta5Interior.id === 'simeon') {
      interiorActionCooldown = now + 35000;
      save.cash = (save.cash || 0) + 4500;
      persistSave(); refreshMoneyUI();
      AudioFX.coin();
      showToast('🚘 Comissão da Concessionária Simeon recebida! +R$ 4.500!', 2800);
    } else if (activeGta5Interior.id === 'lspd') {
      interiorActionCooldown = now + 20000;
      player.wanted = 0;
      player.wantedTimer = 0;
      player.hp = 100;
      if (ui && ui.hpFill) ui.hpFill.style.width = '100%';
      if (typeof updateWantedUI === 'function') updateWantedUI();
      if (window.BrasilWeapons && typeof window.BrasilWeapons.addAmmo === 'function') {
        window.BrasilWeapons.addAmmo(20);
      }
      AudioFX.coin();
      showToast('🚔 Ficha limpa na LSPD! Estrelas zeradas + Colete 100% + 20 munições!', 3000);
    } else if (activeGta5Interior.id === 'franklin') {
      interiorActionCooldown = now + 10000;
      player.hp = 100;
      player.stamina = 100;
      player.wanted = 0;
      player.wantedTimer = 0;
      if (ui && ui.hpFill) ui.hpFill.style.width = '100%';
      if (typeof updateWantedUI === 'function') updateWantedUI();
      persistSave();
      AudioFX.coin();
      showToast('🛏️ Descansou na Casa do Franklin! HP 100% + Jogo Salvo!', 3000);
    }
  }

  // =========================================================================
  // CHOP 3D (ROTTWEILER OFICIAL GTA V) + CAPACETE AUTOMÁTICO NA MOTO
  // =========================================================================
  const chopState = {
    active: false,
    loading: false,
    mesh: null,
    pos: new THREE.Vector3(),
    yaw: 0,
    phase: 0,
    barkTimer: 6
  };

  function playChopBarkSFX() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!window._doorAudioCtx) window._doorAudioCtx = new AC();
      const ctx = window._doorAudioCtx;
      if (ctx.state === 'suspended') ctx.resume();
      const now = ctx.currentTime;
      for (let i = 0; i < 2; i++) {
        const t0 = now + i * 0.19;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(240 + i * 35, t0);
        osc.frequency.exponentialRampToValueAtTime(110, t0 + 0.12);
        gain.gain.setValueAtTime(0.14, t0);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.15);
      }
    } catch (_) {}
  }

  async function toggleChopCompanion() {
    if (el('phoneModal')) el('phoneModal').classList.add('hidden');
    if (chopState.active) {
      chopState.active = false;
      if (chopState.mesh) chopState.mesh.visible = false;
      showToast('🐕 Chop voltou para a casa do Franklin!', 2000);
      return;
    }
    if (chopState.loading) return;
    if (!chopState.mesh) {
      chopState.loading = true;
      showToast('🐕 Chamando Chop (Rottweiler GTA V)...', 1800);
      try {
        const m = await loadGLB('models/chars/gta5_chop.glb');
        m.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = false;
            o.receiveShadow = true;
            o.frustumCulled = false;
          }
        });
        scene.add(m);
        chopState.mesh = m;
      } catch (err) {
        chopState.loading = false;
        console.error('Erro ao carregar Chop:', err);
        showToast('❌ Falha ao carregar Chop 3D.', 2200);
        return;
      }
      chopState.loading = false;
    }
    chopState.active = true;
    const fx = Math.sin(player.yaw || 0), fz = Math.cos(player.yaw || 0);
    chopState.pos.set(player.pos.x + fz * 1.6, player.pos.y, player.pos.z - fx * 1.6);
    chopState.yaw = player.yaw || 0;
    chopState.barkTimer = 8 + Math.random() * 8;
    chopState.mesh.visible = true;
    chopState.mesh.position.copy(chopState.pos);
    chopState.mesh.rotation.set(0, chopState.yaw, 0);
    playChopBarkSFX();
    showToast('🐕 Chop chegou! Ele vai te seguir por Los Santos!', 2600);
  }

  function updateChopCompanion(dt) {
    if (!chopState.active || !chopState.mesh) return;
    if (player.inCar) {
      // Espera fora / acompanha invisível se entrou no carro e reaparece ao sair
      chopState.mesh.visible = false;
      chopState.pos.set(player.pos.x + 2.2, player.pos.y, player.pos.z + 2.2);
      return;
    }
    chopState.mesh.visible = true;
    const tx = player.pos.x - Math.sin(player.yaw || 0) * 1.35 + Math.cos(player.yaw || 0) * 1.15;
    const tz = player.pos.z - Math.cos(player.yaw || 0) * 1.35 - Math.sin(player.yaw || 0) * 1.15;
    const dx = tx - chopState.pos.x;
    const dz = tz - chopState.pos.z;
    const dist = Math.hypot(dx, dz);

    if (dist > 28) {
      chopState.pos.set(tx, player.pos.y, tz);
    } else if (dist > 0.75) {
      const speed = dist > 5.0 ? 8.2 : (dist > 2.2 ? 5.2 : 2.8);
      const step = Math.min(dist - 0.5, speed * dt);
      chopState.pos.x += (dx / dist) * step;
      chopState.pos.z += (dz / dist) * step;
      const targetYaw = Math.atan2(dx, dz);
      let dYaw = targetYaw - chopState.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      chopState.yaw += dYaw * Math.min(1, dt * 8.5);
      chopState.phase += dt * (speed * 2.4);
    } else {
      chopState.phase += dt * 2.2;
    }

    let groundY = player.pos.y;
    if (!activeGta5Interior && typeof getWalkableGround === 'function') {
      const g = getWalkableGround(chopState.pos.x, chopState.pos.z, chopState.pos.y + 0.6, 2.5);
      if (g !== null) groundY = g;
    } else if (activeGta5Interior) {
      groundY = INT_ORIGIN.y;
    }
    chopState.pos.y = THREE.MathUtils.lerp(chopState.pos.y, groundY, Math.min(1, dt * 12));

    const moving = dist > 0.85;
    const bounce = moving ? Math.abs(Math.sin(chopState.phase)) * 0.085 : 0;
    const pitch = moving ? Math.sin(chopState.phase) * 0.09 : Math.sin(chopState.phase) * 0.015;
    const roll = moving ? Math.cos(chopState.phase) * 0.045 : 0;
    chopState.mesh.position.set(chopState.pos.x, chopState.pos.y + bounce, chopState.pos.z);
    chopState.mesh.rotation.set(pitch, chopState.yaw, roll);

    chopState.barkTimer -= dt;
    if (chopState.barkTimer <= 0) {
      chopState.barkTimer = 15 + Math.random() * 14;
      if (dist < 6.0) playChopBarkSFX();
    }
  }

  let playerMotoHelmetMesh = null;
  let lastHelmetHeadBone = null;
  let wasWearingMotoHelmet = false;

  function buildMotoHelmetMesh() {
    const g = new THREE.Group();
    g.name = 'GTA5MotoHelmet';
    const shellMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.16, metalness: 0.65 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.25, metalness: 0.45 });
    const visorMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.08, metalness: 0.92, transparent: true, opacity: 0.86 });

    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 12), shellMat);
    shell.scale.set(0.96, 1.04, 1.12);
    const chin = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.085, 0.12), shellMat);
    chin.position.set(0, -0.075, 0.095);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.16, 0.26), stripeMat);
    stripe.position.set(0, 0.072, -0.01);
    const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.138, 0.138, 0.09, 14, 1, true, -Math.PI * 0.36, Math.PI * 0.72), visorMat);
    visor.position.set(0, 0.012, 0.025);
    g.add(shell, chin, stripe, visor);
    g.position.set(0, 0.055, 0.01);
    return g;
  }

  function syncPlayerMotoHelmet() {
    const onMoto = !!(player && player.inCar && (player.inCar.type === 'gta5_bati' || /moto|bati|bike/i.test(player.inCar.type || '')));
    if (!onMoto) {
      if (playerMotoHelmetMesh) playerMotoHelmetMesh.visible = false;
      wasWearingMotoHelmet = false;
      return;
    }
    const r = player.customRig;
    const headBone = (r && r.head && player.bones && player.bones[r.head]) ? player.bones[r.head] : null;
    if (!headBone) return;
    if (!playerMotoHelmetMesh) {
      playerMotoHelmetMesh = buildMotoHelmetMesh();
    }
    if (lastHelmetHeadBone !== headBone) {
      if (playerMotoHelmetMesh.parent) playerMotoHelmetMesh.parent.remove(playerMotoHelmetMesh);
      headBone.add(playerMotoHelmetMesh);
      lastHelmetHeadBone = headBone;
    }
    playerMotoHelmetMesh.visible = true;
    if (!wasWearingMotoHelmet) {
      wasWearingMotoHelmet = true;
      showToast('🪖 Capacete equipado automaticamente!', 1600);
    }
  }

  // --- Entidades do Jogo ---
  const player = {
    mesh: null,
    parts: {},
    bones: {},
    boneInitQ: {},
    pos: new THREE.Vector3(-180, 1, -179),
    velY: 0,
    yaw: 0,
    grounded: false,
    hp: 100,
    stamina: 100,
    wanted: 0,
    wantedTimer: 0,
    walkPhase: 0,
    phase: 0,
    springPos: 0,
    springVel: 0,
    hairSway: 0,
    hairVel: 0,
    blinkTimer: 2.5,
    crouchTimer: 0,
    prevVelY: 0,
    isDoa: false,
    inCar: null,
    firstPersonCar: false,
    firstPersonFoot: false,
    spin360Mode: false
  };

  const vehicles = [];
  const trafficCars = [];
  const npcs = [];
  const rpProps = [];
  let jobNpcRef = null;
  let jobNpcSwapFn = null;
  let jobNpcShiftTimer = 0;
  let vehicleTemplates = {};
  let citizenTemplates = [];
  let gangTemplates = [];
  let trafficTemplates = [];
  let roadCells = [];
  let driveableGrid = null;
  let npcTemplate = null;
  let npcJobTemplate = null;
  let npcDoaTemplate = null;

  const delivery = { active: false, targetPos: new THREE.Vector3(), reward: 0, beacon: null };

  function createDeliveryBeacon() {
    const geo = new THREE.CylinderGeometry(2.2, 2.2, 32, 16, 1, true);
    const mat = new THREE.MeshBasicMaterial({ color: 0x00e676, transparent: true, opacity: 0.42, side: THREE.DoubleSide });
    const m = new THREE.Mesh(geo, mat);
    m.visible = false;
    scene.add(m);
    return m;
  }

  // Extrai portas articuladas (DoorL / DoorR) automaticamente da carroceria de modelos sem portas separadas (Mustang, Gol, PM)
  function ensureArticulatedCarDoors(carRoot) {
    if (!carRoot || carRoot.userData._doorsExtracted) return;
    carRoot.userData._doorsExtracted = true;
    let hasDoorL = false, hasDoorR = false;
    carRoot.traverse((n) => {
      if (n.name === 'DoorL') hasDoorL = true;
      if (n.name === 'DoorR') hasDoorR = true;
    });
    if (hasDoorL && hasDoorR) return;

    carRoot.updateMatrixWorld(true);
    const invRoot = new THREE.Matrix4().copy(carRoot.matrixWorld).invert();
    const chassisNode = carRoot.getObjectByName('Chassis') || carRoot;
    chassisNode.updateMatrixWorld(true);

    const hingeZ = 0.68;
    const rearZ = -0.66;
    const minY = 0.26;
    const maxY = 1.24;
    const minOuterX = 0.58;

    const pivotL = new THREE.Group();
    pivotL.name = 'DoorL';
    pivotL.position.set(0.86, 0.65, hingeZ);
    const pivotR = new THREE.Group();
    pivotR.name = 'DoorR';
    pivotR.position.set(-0.86, 0.65, hingeZ);
    carRoot.add(pivotL, pivotR);
    carRoot.updateMatrixWorld(true);
    const invL = new THREE.Matrix4().copy(pivotL.matrixWorld).invert();
    const invR = new THREE.Matrix4().copy(pivotR.matrixWorld).invert();

    const candidateMeshes = [];
    carRoot.traverse((m) => {
      if (!m.isMesh || !m.geometry || !m.geometry.attributes.position) return;
      const nm = (m.name || '').toLowerCase();
      if (nm.includes('wheel') || nm.includes('rim') || nm.includes('steer') || nm.includes('int_') ||
          nm.includes('head') || nm.includes('tail') || nm.includes('bumper') || nm.includes('plate') ||
          nm.includes('siren') || nm.includes('light') || nm.includes('windshield')) return;
      candidateMeshes.push(m);
    });

    const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();
    let countL = 0, countR = 0;

    candidateMeshes.forEach((mesh) => {
      const geo = mesh.geometry;
      const posAttr = geo.attributes.position;
      const normAttr = geo.attributes.normal;
      const uvAttr = geo.attributes.uv;
      const idxAttr = geo.index;
      const triCount = idxAttr ? (idxAttr.count / 3) : (posAttr.count / 3);
      if (triCount < 2) return;

      const toRoot = new THREE.Matrix4().multiplyMatrices(invRoot, mesh.matrixWorld);
      const keepTris = [];
      const leftTris = [];
      const rightTris = [];

      for (let t = 0; t < triCount; t++) {
        const i0 = idxAttr ? idxAttr.getX(t * 3) : t * 3;
        const i1 = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2;
        vA.fromBufferAttribute(posAttr, i0).applyMatrix4(toRoot);
        vB.fromBufferAttribute(posAttr, i1).applyMatrix4(toRoot);
        vC.fromBufferAttribute(posAttr, i2).applyMatrix4(toRoot);
        const cx = (vA.x + vB.x + vC.x) / 3;
        const cy = (vA.y + vB.y + vC.y) / 3;
        const cz = (vA.z + vB.z + vC.z) / 3;
        const spanZ = Math.max(vA.z, vB.z, vC.z) - Math.min(vA.z, vB.z, vC.z);
        if (cz >= rearZ && cz <= hingeZ && cy >= minY && cy <= maxY && Math.abs(cx) >= minOuterX && spanZ < 1.65) {
          if (cx > 0) leftTris.push([i0, i1, i2]);
          else rightTris.push([i0, i1, i2]);
        } else {
          keepTris.push([i0, i1, i2]);
        }
      }

      if (leftTris.length === 0 && rightTris.length === 0) return;

      const buildSubGeo = (tris, xform) => {
        const n = tris.length * 3;
        const pArr = new Float32Array(n * 3);
        const nArr = normAttr ? new Float32Array(n * 3) : null;
        const uArr = uvAttr ? new Float32Array(n * 2) : null;
        const nMat = xform ? new THREE.Matrix3().getNormalMatrix(xform) : null;
        const tv = new THREE.Vector3();
        let o = 0;
        for (let i = 0; i < tris.length; i++) {
          for (let k = 0; k < 3; k++) {
            const vi = tris[i][k];
            tv.fromBufferAttribute(posAttr, vi);
            if (xform) tv.applyMatrix4(xform);
            pArr[o * 3] = tv.x; pArr[o * 3 + 1] = tv.y; pArr[o * 3 + 2] = tv.z;
            if (nArr) {
              tv.fromBufferAttribute(normAttr, vi);
              if (nMat) tv.applyMatrix3(nMat).normalize();
              nArr[o * 3] = tv.x; nArr[o * 3 + 1] = tv.y; nArr[o * 3 + 2] = tv.z;
            }
            if (uArr) {
              uArr[o * 2] = uvAttr.getX(vi);
              uArr[o * 2 + 1] = uvAttr.getY(vi);
            }
            o++;
          }
        }
        const ng = new THREE.BufferGeometry();
        ng.setAttribute('position', new THREE.BufferAttribute(pArr, 3));
        if (nArr) ng.setAttribute('normal', new THREE.BufferAttribute(nArr, 3));
        else ng.computeVertexNormals();
        if (uArr) ng.setAttribute('uv', new THREE.BufferAttribute(uArr, 2));
        return ng;
      };

      if (leftTris.length > 0) {
        const mToL = new THREE.Matrix4().multiplyMatrices(invL, mesh.matrixWorld);
        pivotL.add(new THREE.Mesh(buildSubGeo(leftTris, mToL), mesh.material));
        countL += leftTris.length;
      }
      if (rightTris.length > 0) {
        const mToR = new THREE.Matrix4().multiplyMatrices(invR, mesh.matrixWorld);
        pivotR.add(new THREE.Mesh(buildSubGeo(rightTris, mToR), mesh.material));
        countR += rightTris.length;
      }
      if (keepTris.length > 0) {
        mesh.geometry = buildSubGeo(keepTris, null);
      } else {
        mesh.visible = false;
      }
    });

    // Painel escuro interno da soleira/porta para não ver vazio quando a porta abrir
    const trimMat = new THREE.MeshLambertMaterial({ color: 0x14171f, side: THREE.DoubleSide });
    if (countL > 0) {
      const innerL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.56, 1.24), trimMat);
      innerL.position.set(-0.04, -0.10, -0.64);
      pivotL.add(innerL);
    }
    if (countR > 0) {
      const innerR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.56, 1.24), trimMat);
      innerR.position.set(0.04, -0.10, -0.64);
      pivotR.add(innerR);
    }
  }

  // Converte portas e capô oficiais GTA V (PART_door_dside_f/pside_f/dside_r/pside_r, PART_bonnet) em pivôs articulados reais!
  function attachGta5ArticulatedParts(carObj) {
    if (!carObj || carObj.userData._gta5PartsArticulated) return;
    carObj.userData._gta5PartsArticulated = true;
    carObj.updateMatrixWorld(true);
    const invRoot = new THREE.Matrix4().copy(carObj.matrixWorld).invert();
    const toLocal = new THREE.Matrix4();
    const box = new THREE.Box3();
    const tmpBox = new THREE.Box3();

    const wrapWithPivot = (node, pivotName, isHood) => {
      if (!node || !node.parent) return;
      box.makeEmpty();
      node.traverse((m) => {
        if (m.isMesh && m.geometry) {
          if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
          if (m.geometry.boundingBox) {
            toLocal.multiplyMatrices(invRoot, m.matrixWorld);
            tmpBox.copy(m.geometry.boundingBox).applyMatrix4(toLocal);
            box.union(tmpBox);
          }
        }
      });
      if (box.isEmpty()) return;
      const center = new THREE.Vector3();
      box.getCenter(center);
      const pivotLocal = isHood
        ? new THREE.Vector3(center.x, box.max.y, box.min.z + 0.04)
        : new THREE.Vector3(center.x >= 0 ? box.max.x - 0.04 : box.min.x + 0.04, center.y, box.max.z - 0.05);

      const parent = node.parent;
      const pivot = new THREE.Group();
      pivot.name = pivotName;
      // Converte pivotLocal (espaço carObj) para espaço do parent
      const worldPivot = pivotLocal.clone().applyMatrix4(carObj.matrixWorld);
      parent.worldToLocal(worldPivot);
      pivot.position.copy(worldPivot);
      parent.add(pivot);
      pivot.updateMatrixWorld(true);
      pivot.attach(node);
    };

    const partMap = [
      { re: /^PART_door_dside_f$/i, name: 'DoorL', hood: false },
      { re: /^PART_door_pside_f$/i, name: 'DoorR', hood: false },
      { re: /^PART_door_dside_r$/i, name: 'DoorLR', hood: false },
      { re: /^PART_door_pside_r$/i, name: 'DoorRR', hood: false },
      { re: /^PART_bonnet$/i,       name: 'CarHood', hood: true }
    ];
    const found = [];
    let hasExistingDoors = false;
    let wheelCount = 0;
    carObj.traverse((c) => {
      if (c.name === 'DoorL' || c.name === 'DoorR') hasExistingDoors = true;
      if (/^(Wheel(FL|FR|RL|RR)|WHEEL_(LF|RF|LR|RR))$/i.test(c.name || '')) wheelCount++;
      for (const spec of partMap) {
        if (spec.re.test(c.name || '')) found.push({ node: c, spec });
      }
    });
    for (const item of found) {
      wrapWithPivot(item.node, item.spec.name, item.spec.hood);
    }
    let isGolBody = false;
    carObj.traverse((c) => {
      if (c.isMesh && c.material) {
        const mats = Array.isArray(c.material) ? c.material : [c.material];
        for (const m of mats) {
          if (m && m.name && /gol_body_paint|gol_headlight/i.test(m.name)) isGolBody = true;
        }
      }
    });
    if (found.length === 0 && !hasExistingDoors && wheelCount >= 3 && !isGolBody) {
      ensureArticulatedCarDoors(carObj);
    }
  }

  let _headBeamGeo = null;
  let _flareQuadGeo = null;
  function setupCarHierarchy(carObj, forwardPlusZ) {
    attachGta5ArticulatedParts(carObj);
    const parts = {
      chassis: null, doorL: null, doorR: null, doorLR: null, doorRR: null, hood: null, steeringWheel: null,
      doorLSign: -1, doorRSign: 1, doorLRSign: -1, doorRRSign: 1,
      wheels: [], lightB: null, lightR: null,
      headMats: [], tailMats: [], intLightMats: [], paintMats: [],
      headLightGroup: new THREE.Group(),
      tailLightGroup: new THREE.Group(),
      tailMat: null,
      driverSeatOffset: new THREE.Vector3(0.36, 0.12, -0.05)
    };

    carObj.updateMatrixWorld(true);
    const invRoot = new THREE.Matrix4().copy(carObj.matrixWorld).invert();
    // Bounding box estritamente no ESPAÇO LOCAL do veículo (nunca em coordenadas de mundo!)
    const localBox = new THREE.Box3();
    const _meshBox = new THREE.Box3();
    const _toLocal = new THREE.Matrix4();
    carObj.traverse((m) => {
      if (m.isMesh && m.geometry) {
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        if (m.geometry.boundingBox) {
          _toLocal.multiplyMatrices(invRoot, m.matrixWorld);
          _meshBox.copy(m.geometry.boundingBox).applyMatrix4(_toLocal);
          localBox.union(_meshBox);
        }
      }
    });
    if (localBox.isEmpty()) {
      localBox.min.set(-0.98, 0, -2.25);
      localBox.max.set(0.98, 1.32, 2.25);
    }
    const headPositions = [];
    const tailPositions = [];
    const _wp = new THREE.Vector3();

    const wheelNodes = [];
    carObj.traverse((c) => {
      if (c.name === 'Chassis') parts.chassis = c;
      if (c.name === 'DoorL') parts.doorL = c;
      if (c.name === 'DoorR') parts.doorR = c;
      if (c.name === 'DoorLR') parts.doorLR = c;
      if (c.name === 'DoorRR') parts.doorRR = c;
      if (c.name === 'CarHood') parts.hood = c;
      if (c.name === 'SteeringWheel' || /^STEER_HR/i.test(c.name)) {
        if (!parts.steeringWheel) {
          parts.steeringWheel = c;
          parts.steeringInitQ = c.quaternion.clone();
        }
      }
      if (c.name === 'LightBlue') parts.lightB = c;
      if (c.name === 'LightRed') parts.lightR = c;
      if (['WheelFL', 'WheelFR', 'WheelRL', 'WheelRR', 'WHEEL_LF', 'WHEEL_RF', 'WHEEL_LR', 'WHEEL_RR'].includes(c.name)) wheelNodes.push(c);

      if (c.name === 'HeadL' || c.name === 'HeadR') {
        c.getWorldPosition(_wp); _wp.applyMatrix4(invRoot);
        headPositions.push(_wp.clone());
      }
      if (c.name === 'TailL' || c.name === 'TailR') {
        c.getWorldPosition(_wp); _wp.applyMatrix4(invRoot);
        tailPositions.push(_wp.clone());
      }

      if (c.isMesh && c.material) {
        const isArr = Array.isArray(c.material);
        const mats = isArr ? c.material : [c.material];
        const newMats = mats.map((m) => {
          if (!m) return m;
          const mn = (m.name || '').toLowerCase();
          if (mn.includes('headlight') || mn.includes('vehiclelight')) {
            const hm = m.clone();
            if (hm.emissive) hm.emissive.setHex(0xfff4d2);
            parts.headMats.push(hm);
            return hm;
          }
          if (mn.includes('taillight') || mn.includes('red_glass') || mn.includes('light_glass_red')) {
            const tm = m.clone();
            if (tm.emissive) tm.emissive.setHex(0xff1a1a);
            parts.tailMats.push(tm);
            return tm;
          }
          if (mn.includes('interiorlight')) {
            const im = m.clone();
            if (im.emissive) im.emissive.setHex(0xffe4a8);
            parts.intLightMats.push(im);
            return im;
          }
          if (m.name.includes('SaveiroPaintMat') || m.name.includes('MustangPaintMat') || m.name.includes('CarBody') || m.name.includes('Gol_Body_Paint')) {
            const cloned = m.clone();
            parts.paintMats.push(cloned);
            return cloned;
          }
          return m;
        });
        c.material = isArr ? newMats : newMats[0];
      }
    });

    // Calcula sinal automático de abertura para FORA de DoorL e DoorR (funciona em todos os 5 carros!)
    const computeOutwardSign = (doorObj) => {
      if (!doorObj) return 0;
      const db = new THREE.Box3().setFromObject(doorObj);
      const dc = new THREE.Vector3();
      db.getCenter(dc); dc.applyMatrix4(invRoot);
      const dp = new THREE.Vector3();
      doorObj.getWorldPosition(dp); dp.applyMatrix4(invRoot);
      const dz = dc.z - dp.z; // normalmente < 0 (dobradiça na frente, porta vai para trás)
      const sideX = dc.x >= 0 ? 1 : -1;
      // x' = x + z * sin(ry) => para |x'| crescer no sinal sideX, sin(ry) deve ter sinal = sideX * sign(dz)
      return (dz <= 0 ? -sideX : sideX);
    };
    if (parts.doorL) parts.doorLSign = computeOutwardSign(parts.doorL);
    if (parts.doorR) parts.doorRSign = computeOutwardSign(parts.doorR);
    if (parts.doorLR) parts.doorLRSign = computeOutwardSign(parts.doorLR);
    if (parts.doorRR) parts.doorRRSign = computeOutwardSign(parts.doorRR);

    // Determina posição e escala exatas do assento DENTRO da cabine (universal para QUALQUER altura de personagem!)
    const actualRoofY = Math.max(1.02, localBox.max.y);
    const actualWidth = Math.max(1.4, localBox.max.x - localBox.min.x);
    parts.roofY = actualRoofY;
    parts.floorY = 0.16;
    parts.cabWidth = actualWidth;
    const refCharH = 1.76;
    const headMargin = 0.14;
    const availCabH = Math.max(0.76, actualRoofY - headMargin - parts.floorY);
    let seatScale = Math.max(0.46, Math.min(0.84, availCabH / (refCharH * 0.68)));
    parts.driverSeatScale = seatScale;
    const maxSeatOriginY = (actualRoofY - headMargin) - (refCharH * 0.96 * seatScale);
    const minSeatOriginY = parts.floorY - (refCharH * 0.26 * seatScale);
    const safeSeatY = Math.max(minSeatOriginY, Math.min(maxSeatOriginY, (minSeatOriginY + maxSeatOriginY) * 0.50));
    const maxSafeX = Math.min(0.42, actualWidth * 0.21);
    if (parts.steeringWheel) {
      parts.steeringWheel.getWorldPosition(_wp);
      _wp.applyMatrix4(invRoot);
      const clampedX = Math.max(-maxSafeX, Math.min(maxSafeX, _wp.x));
      const idealY = Math.max(minSeatOriginY, Math.min(_wp.y - (refCharH * 0.64 * seatScale), maxSeatOriginY));
      parts.driverSeatOffset.set(clampedX, idealY, _wp.z - 0.44);
    } else {
      parts.driverSeatOffset.set(maxSafeX, safeSeatY, -0.22);
    }
    parts.driverIsLeftNode = true;
    if (parts.doorL && parts.doorR) {
      const pL = new THREE.Vector3(), pR = new THREE.Vector3();
      parts.doorL.getWorldPosition(pL); pL.applyMatrix4(invRoot);
      parts.doorR.getWorldPosition(pR); pR.applyMatrix4(invRoot);
      parts.driverIsLeftNode = Math.abs(pL.x - parts.driverSeatOffset.x) <= Math.abs(pR.x - parts.driverSeatOffset.x);
    }

    // Posições locais exatas das 2 lentes dos faróis dianteiros (+Z) e 2 lanternas traseiras (-Z)
    const roofY = Math.max(1.05, localBox.max.y);
    const fSign = forwardPlusZ ? 1 : -1;
    const frontZ = (fSign > 0 ? localBox.max.z : localBox.min.z) - fSign * 0.14;
    const rearZ = (fSign > 0 ? localBox.min.z : localBox.max.z) + fSign * 0.05;
    const halfW = Math.max(0.54, (localBox.max.x - localBox.min.x) * 0.35);
    const headY = Math.max(0.48, Math.min(0.68, roofY * 0.45));
    const tailY = Math.max(0.56, Math.min(0.80, roofY * 0.56));
    const hL = headPositions.length >= 2 ? headPositions[0] : new THREE.Vector3(halfW, headY, frontZ);
    const hR = headPositions.length >= 2 ? headPositions[1] : new THREE.Vector3(-halfW, headY, frontZ);
    const tL = tailPositions.length >= 2 ? tailPositions[0] : new THREE.Vector3(halfW, tailY, rearZ);
    const tR = tailPositions.length >= 2 ? tailPositions[1] : new THREE.Vector3(-halfW, tailY, rearZ);
    parts.headMidLocal = new THREE.Vector3((hL.x + hR.x) * 0.5, (hL.y + hR.y) * 0.5, (hL.z + hR.z) * 0.5);

    if (!_headBeamGeo) {
      _headBeamGeo = new THREE.ConeGeometry(0.42, 4.8, 16, 1, true);
      // Ápice (r=0) na lente do farol (0,0,0), abrindo suavemente para FRENTE (+Z = +4.8m)
      _headBeamGeo.translate(0, -2.4, 0);
      _headBeamGeo.rotateX(-Math.PI / 2);
      _flareQuadGeo = new THREE.CircleGeometry(0.14, 12);
    }
    const headBeamMat = new THREE.MeshBasicMaterial({
      color: 0xfff6dc,
      transparent: true,
      opacity: 0.075,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    parts.headBeamMat = headBeamMat;
    const headFlareMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    parts.tailMat = new THREE.MeshBasicMaterial({
      color: 0xff1722,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });

    [hL, hR].forEach((hp) => {
      const beam = new THREE.Mesh(_headBeamGeo, headBeamMat);
      beam.position.copy(hp);
      beam.rotation.x = 0.09 * fSign;
      if (fSign < 0) beam.rotation.y = Math.PI;
      parts.headLightGroup.add(beam);
    });

    carObj.rotation.order = 'YXZ';
    carObj.updateMatrixWorld(true);

    // 1. Re-ancora as 4 rodas diretamente em carObj pelo centro geométrico REAL (corrige excentricidade e desnível da Saveiro!)
    const wheelPivotsSet = new Set();
    let minWZ = 1e9, maxWZ = -1e9, minWX = 1e9, maxWX = -1e9;
    const _wBox = new THREE.Box3();
    const _wCenter = new THREE.Vector3();
    wheelNodes.forEach((wn) => {
      wn.updateMatrixWorld(true);
      _wBox.setFromObject(wn);
      const steerPivot = new THREE.Group();
      steerPivot.name = wn.name + '_SuspPivot';
      steerPivot.rotation.order = 'YXZ';
      if (!_wBox.isEmpty()) {
        _wBox.getCenter(_wCenter);
        carObj.worldToLocal(_wCenter);
        steerPivot.position.copy(_wCenter);
      } else {
        wn.getWorldPosition(_wCenter);
        carObj.worldToLocal(_wCenter);
        steerPivot.position.copy(_wCenter);
      }
      carObj.add(steerPivot);

      const spinGroup = new THREE.Group();
      spinGroup.position.set(0, 0, 0);
      steerPivot.add(spinGroup);
      steerPivot.updateMatrixWorld(true);

      // Anexa wn mantendo posição mundial -> centro geométrico exato da roda fica em (0,0,0) do spinGroup!
      spinGroup.attach(wn);
      wheelPivotsSet.add(steerPivot);

      const lx = steerPivot.position.x;
      const ly = steerPivot.position.y;
      const lz = steerPivot.position.z;
      if (lz < minWZ) minWZ = lz;
      if (lz > maxWZ) maxWZ = lz;
      if (lx < minWX) minWX = lx;
      if (lx > maxWX) maxWX = lx;

      parts.wheels.push({
        steerPivot,
        spinObj: spinGroup,
        name: wn.name,
        front: wn.name === 'WheelFL' || wn.name === 'WheelFR' || wn.name === 'WHEEL_LF' || wn.name === 'WHEEL_RF',
        localX: lx,
        localZ: lz,
        baseY: ly,
        suspY: 0,
        suspVel: 0
      });
    });

    // Nivela altura e largura simétrica por eixo (evita Saveiro torta ou quicando por assimetria do GLB)
    const frontWheels = parts.wheels.filter((w) => w.front);
    const rearWheels = parts.wheels.filter((w) => !w.front);
    if (frontWheels.length === 2) {
      const avgY = (frontWheels[0].baseY + frontWheels[1].baseY) * 0.5;
      frontWheels.forEach((w) => { w.baseY = avgY; w.steerPivot.position.y = avgY; });
    }
    if (rearWheels.length === 2) {
      const avgY = (rearWheels[0].baseY + rearWheels[1].baseY) * 0.5;
      rearWheels.forEach((w) => { w.baseY = avgY; w.steerPivot.position.y = avgY; });
    }

    parts.wheelBase = (maxWZ > minWZ && maxWZ - minWZ > 1.2) ? (maxWZ - minWZ) : 2.68;
    parts.trackWidth = (maxWX > minWX && maxWX - minWX > 0.8) ? (maxWX - minWX) : 1.56;

    // 2. Agrupa TODA a carroceria, cabine, portas, volante e para-choques em um único bodyGroup suspenso
    // Assim portas, faróis e cabine balançam juntos na suspensão e NUNCA descolam em escadas/rampas!
    const bodyGroup = new THREE.Group();
    bodyGroup.name = 'CarBodySuspension';
    const nonWheelChildren = carObj.children.filter((ch) => !wheelPivotsSet.has(ch));
    carObj.add(bodyGroup);
    nonWheelChildren.forEach((ch) => bodyGroup.add(ch));
    bodyGroup.add(parts.headLightGroup);
    bodyGroup.add(parts.tailLightGroup);
    parts.chassis = bodyGroup;

    // Luzes compartilhadas globais (evita 10+ SpotLights/PointLights simultâneas na cena e recompilação de shaders)
    if (!window._sharedCarHeadSpot) {
      const hs = new THREE.SpotLight(0xfff4d8, 0.0, 62, Math.PI / 4.8, 0.45, 1.2);
      scene.add(hs);
      scene.add(hs.target);
      window._sharedCarHeadSpot = hs;
    }
    if (!window._sharedCarDomeLight) {
      const dl = new THREE.PointLight(0xffe6b0, 0.0, 4.5);
      scene.add(dl);
      window._sharedCarDomeLight = dl;
    }

    return parts;
  }

  function paintVehicle(car, hexColor, finishCat) {
    if (!car || !car.parts || !car.parts.paintMats) return;
    const cat = finishCat || 'metallic';
    let metalness = null, roughness = null;
    if (cat === 'metallic') { metalness = 0.72; roughness = 0.24; }
    else if (cat === 'matte') { metalness = 0.06; roughness = 0.88; }
    else if (cat === 'metal') { metalness = 0.96; roughness = 0.08; }
    else if (cat === 'classic') { metalness = 0.35; roughness = 0.34; }
    else if (cat === 'util') { metalness = 0.14; roughness = 0.68; }
    car.parts.paintMats.forEach((m) => {
      if (m && m.color) {
        m.color.set(hexColor);
        if (metalness !== null && typeof m.metalness === 'number') m.metalness = metalness;
        if (roughness !== null && typeof m.roughness === 'number') m.roughness = roughness;
        m.needsUpdate = true;
      }
    });
  }

  // Mescla sub-meshes estáticos que compartilham o mesmo material para cortar draw calls de veículos (0% perda visual)
  function mergeStaticMeshesByMaterial(root, skipNames) {
    if (!root) return;
    root.updateMatrixWorld(true);
    const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const groups = new Map();

    function collect(node) {
      if (node !== root && node.name && node.name.startsWith('PART_')) return;
      if (node !== root && skipNames && skipNames.has(node.name)) return;
      if (node.isMesh && !node.isSkinnedMesh && node.geometry && node.material && !Array.isArray(node.material)) {
        const g = node.geometry;
        if (g.attributes && g.attributes.position && g.attributes.normal) {
          const hasUv = Boolean(g.attributes.uv);
          const hasUv2 = Boolean(g.attributes.uv2);
          const key = node.material.uuid + '|' + (hasUv ? 1 : 0) + '|' + (hasUv2 ? 1 : 0);
          if (!groups.has(key)) groups.set(key, { mat: node.material, hasUv, hasUv2, meshes: [] });
          groups.get(key).meshes.push(node);
        }
      }
      const children = node.children ? node.children.slice() : [];
      for (const ch of children) collect(ch);
    }
    collect(root);

    const relMat = new THREE.Matrix4();
    const normalMat = new THREE.Matrix3();
    const tmpV = new THREE.Vector3();
    const tmpN = new THREE.Vector3();

    groups.forEach(({ mat, hasUv, hasUv2, meshes }) => {
      if (meshes.length < 2) return;
      let totalVerts = 0;
      let totalIdx = 0;
      for (const m of meshes) {
        const g = m.geometry;
        totalVerts += g.attributes.position.count;
        totalIdx += g.index ? g.index.count : g.attributes.position.count;
      }
      const posArr = new Float32Array(totalVerts * 3);
      const nrmArr = new Float32Array(totalVerts * 3);
      const uvArr = hasUv ? new Float32Array(totalVerts * 2) : null;
      const uv2Arr = hasUv2 ? new Float32Array(totalVerts * 2) : null;
      const idxArr = totalVerts > 65535 ? new Uint32Array(totalIdx) : new Uint16Array(totalIdx);

      let vOff = 0;
      let iOff = 0;
      for (const m of meshes) {
        const g = m.geometry;
        const p = g.attributes.position;
        const n = g.attributes.normal;
        const uv = hasUv ? g.attributes.uv : null;
        const uv2 = hasUv2 ? g.attributes.uv2 : null;
        relMat.multiplyMatrices(invRoot, m.matrixWorld);
        normalMat.getNormalMatrix(relMat);
        for (let i = 0; i < p.count; i++) {
          tmpV.fromBufferAttribute(p, i).applyMatrix4(relMat);
          posArr[(vOff + i) * 3] = tmpV.x;
          posArr[(vOff + i) * 3 + 1] = tmpV.y;
          posArr[(vOff + i) * 3 + 2] = tmpV.z;
          tmpN.fromBufferAttribute(n, i).applyMatrix3(normalMat).normalize();
          nrmArr[(vOff + i) * 3] = tmpN.x;
          nrmArr[(vOff + i) * 3 + 1] = tmpN.y;
          nrmArr[(vOff + i) * 3 + 2] = tmpN.z;
          if (uvArr && uv) {
            uvArr[(vOff + i) * 2] = uv.getX(i);
            uvArr[(vOff + i) * 2 + 1] = uv.getY(i);
          }
          if (uv2Arr && uv2) {
            uv2Arr[(vOff + i) * 2] = uv2.getX(i);
            uv2Arr[(vOff + i) * 2 + 1] = uv2.getY(i);
          }
        }
        if (g.index) {
          const gi = g.index;
          for (let i = 0; i < gi.count; i++) idxArr[iOff + i] = vOff + gi.getX(i);
          iOff += gi.count;
        } else {
          for (let i = 0; i < p.count; i++) idxArr[iOff + i] = vOff + i;
          iOff += p.count;
        }
        vOff += p.count;
        if (m.parent) m.parent.remove(m);
      }

      const mergedGeo = new THREE.BufferGeometry();
      mergedGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      mergedGeo.setAttribute('normal', new THREE.BufferAttribute(nrmArr, 3));
      if (uvArr) mergedGeo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
      if (uv2Arr) mergedGeo.setAttribute('uv2', new THREE.BufferAttribute(uv2Arr, 2));
      mergedGeo.setIndex(new THREE.BufferAttribute(idxArr, 1));
      mergedGeo.computeBoundingSphere();

      const mergedMesh = new THREE.Mesh(mergedGeo, mat);
      mergedMesh.castShadow = true;
      mergedMesh.receiveShadow = true;
      root.add(mergedMesh);
    });
  }

  function normalizeApexVehicleScene(root, targetLen = 4.55, rotY = 0) {
    const wrapper = new THREE.Group();
    const chassis = new THREE.Group();
    chassis.name = 'Chassis';
    if (rotY) {
      root.rotation.y += rotY;
      root.updateMatrixWorld(true);
    }
    const box = new THREE.Box3().setFromObject(root);
    const sz = new THREE.Vector3();
    box.getSize(sz);
    const maxHoriz = Math.max(sz.x, sz.z, 0.001);
    const s = targetLen / maxHoriz;
    root.scale.multiplyScalar(s);
    root.updateMatrixWorld(true);
    const box2 = new THREE.Box3().setFromObject(root);
    const center = new THREE.Vector3();
    box2.getCenter(center);
    root.position.x -= center.x;
    root.position.z -= center.z;
    root.position.y -= box2.min.y;
    chassis.add(root);
    chassis.updateMatrixWorld(true);

    // Re-ancora rodas e portas de modelos Assetto Corsa / Sketchfab / Apex Circuit (todos os 9 supercarros!)
    const partRules = [
      { re: /^WHEEL_LF/i, target: 'WheelFL', mode: 'wheel' },
      { re: /^WHEEL_RF/i, target: 'WheelFR', mode: 'wheel' },
      { re: /^WHEEL_LR/i, target: 'WheelRL', mode: 'wheel' },
      { re: /^WHEEL_RR/i, target: 'WheelRR', mode: 'wheel' },
      { re: /^CrownVic\.Wheel\.Ft\.L/i, target: 'WheelFL', mode: 'wheel' },
      { re: /^CrownVic\.Wheel\.Ft\.R/i, target: 'WheelFR', mode: 'wheel' },
      { re: /^CrownVic\.Wheel\.Bk\.L/i, target: 'WheelRL', mode: 'wheel' },
      { re: /^CrownVic\.Wheel\.Bk\.R/i, target: 'WheelRR', mode: 'wheel' },
      { re: /^Roof light bar/i, target: 'LightBlue', mode: 'part' },
      { re: /^roof lights/i, target: 'LightRed', mode: 'part' },
      { re: /^L_Door/i, target: 'DoorL', mode: 'door' },
      { re: /^R_door/i, target: 'DoorR', mode: 'door' },
      { re: /^Hood/i, target: 'CarHood', mode: 'hood' }
    ];
    const matWheelRules = [
      { re: /(rim|tire|tyre|brakedisc|brakedisk|wheel)[_.\-\s]*(FL|LF)(?:[_.\-\s\d]|$)/i, target: 'WheelFL' },
      { re: /(rim|tire|tyre|brakedisc|brakedisk|wheel)[_.\-\s]*(FR|RF)(?:[_.\-\s\d]|$)/i, target: 'WheelFR' },
      { re: /(rim|tire|tyre|brakedisc|brakedisk|wheel)[_.\-\s]*(RL|LR)(?:[_.\-\s\d]|$)/i, target: 'WheelRL' },
      { re: /(rim|tire|tyre|brakedisc|brakedisk|wheel)[_.\-\s]*(RR)(?:[_.\-\s\d]|$)/i, target: 'WheelRR' }
    ];
    const WHEEL_HINT_RE = /(wheel|tire|tyre|rim|pneu|brakedisc|brakedisk|rotor)/i;
    const WHEEL_EXCLUDE_RE = /(steer|steering|caliper|brake_?pad|bracket|mirror|interior|seat|rubber_?trim|dash|spoiler|wing|body|chassis|glass|light)/i;

    const groupedParts = new Map(); // targetName -> { objs: [], mode }
    const addGrouped = (target, obj, mode) => {
      if (!groupedParts.has(target)) groupedParts.set(target, { objs: [], mode });
      const entry = groupedParts.get(target);
      let hasAncestor = false;
      let curP = obj.parent;
      while (curP) {
        if (entry.objs.includes(curP)) { hasAncestor = true; break; }
        curP = curP.parent;
      }
      if (!hasAncestor && !entry.objs.includes(obj)) entry.objs.push(obj);
    };

    const chassisBox = new THREE.Box3().setFromObject(chassis);
    const carH = Math.max(0.85, chassisBox.max.y - chassisBox.min.y);
    const invChassis = new THREE.Matrix4().copy(chassis.matrixWorld).invert();
    const spatialCandidates = [];

    root.traverse((obj) => {
      if (obj.name) {
        for (const rule of partRules) {
          if (rule.re.test(obj.name)) {
            addGrouped(rule.target, obj, rule.mode);
            return;
          }
        }
      }
      if (obj.isMesh && obj.material) {
        const matName = Array.isArray(obj.material) ? (obj.material[0] && obj.material[0].name) : obj.material.name;
        const objName = obj.name || '';
        const parName = (obj.parent && obj.parent.name) ? obj.parent.name : '';
        if (matName && !WHEEL_EXCLUDE_RE.test(matName) && !WHEEL_EXCLUDE_RE.test(objName)) {
          for (const mr of matWheelRules) {
            if (mr.re.test(matName)) {
              addGrouped(mr.target, obj, 'wheel');
              return;
            }
          }
        }
        const combined = `${objName} ${parName} ${matName || ''}`;
        if (WHEEL_HINT_RE.test(combined) && !WHEEL_EXCLUDE_RE.test(objName) && !WHEEL_EXCLUDE_RE.test(matName || '')) {
          spatialCandidates.push(obj);
        }
      }
    });

    // Divide um mesh que contenha 2 ou 4 rodas fundidas numa mesma geometria pelos 4 quadrantes (FL/FR/RL/RR)
    const splitWheelMeshByQuadrant = (mesh) => {
      const geo = mesh.geometry;
      if (!geo || !geo.attributes || !geo.attributes.position) return false;
      const posAttr = geo.attributes.position;
      const nrmAttr = geo.attributes.normal || null;
      const uvAttr = geo.attributes.uv || null;
      const idxAttr = geo.index || null;
      const toChassis = new THREE.Matrix4().multiplyMatrices(invChassis, mesh.matrixWorld);
      const nrmMat = new THREE.Matrix3().getNormalMatrix(toChassis);
      const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();
      const nTmp = new THREE.Vector3();
      const buckets = { WheelFL: [], WheelFR: [], WheelRL: [], WheelRR: [] };
      const bNrms = { WheelFL: [], WheelFR: [], WheelRL: [], WheelRR: [] };
      const bUvs = { WheelFL: [], WheelFR: [], WheelRL: [], WheelRR: [] };
      const triCount = idxAttr ? Math.floor(idxAttr.count / 3) : Math.floor(posAttr.count / 3);
      for (let t = 0; t < triCount; t++) {
        const i0 = idxAttr ? idxAttr.getX(t * 3) : t * 3;
        const i1 = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2;
        vA.fromBufferAttribute(posAttr, i0).applyMatrix4(toChassis);
        vB.fromBufferAttribute(posAttr, i1).applyMatrix4(toChassis);
        vC.fromBufferAttribute(posAttr, i2).applyMatrix4(toChassis);
        const cx = (vA.x + vB.x + vC.x) / 3;
        const cz = (vA.z + vB.z + vC.z) / 3;
        const key = (cz >= 0 ? (cx >= 0 ? 'WheelFL' : 'WheelFR') : (cx >= 0 ? 'WheelRL' : 'WheelRR'));
        buckets[key].push(vA.x, vA.y, vA.z, vB.x, vB.y, vB.z, vC.x, vC.y, vC.z);
        if (nrmAttr) {
          for (const vi of [i0, i1, i2]) {
            nTmp.fromBufferAttribute(nrmAttr, vi).applyMatrix3(nrmMat).normalize();
            bNrms[key].push(nTmp.x, nTmp.y, nTmp.z);
          }
        }
        if (uvAttr) {
          for (const vi of [i0, i1, i2]) {
            bUvs[key].push(uvAttr.getX(vi), uvAttr.getY(vi));
          }
        }
      }
      let created = 0;
      for (const key of ['WheelFL', 'WheelFR', 'WheelRL', 'WheelRR']) {
        if (buckets[key].length < 9) continue;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(buckets[key], 3));
        if (bNrms[key].length === buckets[key].length) g.setAttribute('normal', new THREE.Float32BufferAttribute(bNrms[key], 3));
        else g.computeVertexNormals();
        if (bUvs[key].length > 0) g.setAttribute('uv', new THREE.Float32BufferAttribute(bUvs[key], 2));
        const subMesh = new THREE.Mesh(g, mesh.material);
        subMesh.name = (mesh.name || 'wheel') + '_' + key;
        subMesh.castShadow = mesh.castShadow;
        subMesh.receiveShadow = mesh.receiveShadow;
        chassis.add(subMesh);
        subMesh.updateMatrixWorld(true);
        addGrouped(key, subMesh, 'wheel');
        created++;
      }
      if (created > 0) {
        if (mesh.parent) mesh.parent.remove(mesh);
        return true;
      }
      return false;
    };

    // Classificação espacial para modelos cujas rodas não têm sufixo FL/FR/RL/RR (Camaro, Ferrari 488/F40/LaFerrari, Mustang Drift, Maserati MC12)
    const hasAll4Wheels = () => ['WheelFL', 'WheelFR', 'WheelRL', 'WheelRR'].every((k) => groupedParts.has(k));
    if (!hasAll4Wheels() && spatialCandidates.length > 0) {
      const mBox = new THREE.Box3();
      const mSize = new THREE.Vector3();
      const mCenter = new THREE.Vector3();
      const isAlreadyGrouped = (o) => {
        for (const { objs } of groupedParts.values()) {
          let cur = o;
          while (cur) {
            if (objs.includes(cur)) return true;
            cur = cur.parent;
          }
        }
        return false;
      };
      for (const mesh of spatialCandidates) {
        if (isAlreadyGrouped(mesh)) continue;
        mBox.setFromObject(mesh);
        if (mBox.isEmpty()) continue;
        mBox.applyMatrix4(invChassis);
        mBox.getSize(mSize);
        mBox.getCenter(mCenter);
        if (mCenter.y > carH * 0.64) continue;
        if (mSize.x < 1.05 && mSize.z < 1.25 && Math.abs(mCenter.x) > 0.28 && Math.abs(mCenter.z) > 0.35) {
          const target = mCenter.z >= 0
            ? (mCenter.x >= 0 ? 'WheelFL' : 'WheelFR')
            : (mCenter.x >= 0 ? 'WheelRL' : 'WheelRR');
          addGrouped(target, mesh, 'wheel');
        } else if (mSize.x >= 1.05 || mSize.z >= 1.25) {
          splitWheelMeshByQuadrant(mesh);
        }
      }
    }
    const pBox = new THREE.Box3();
    const tmpBox = new THREE.Box3();
    const pCenter = new THREE.Vector3();
    groupedParts.forEach(({ objs, mode }, targetName) => {
      pBox.makeEmpty();
      objs.forEach((o) => {
        tmpBox.setFromObject(o);
        if (!tmpBox.isEmpty()) pBox.union(tmpBox);
      });
      if (pBox.isEmpty()) return;
      pBox.getCenter(pCenter);
      const pivotWorld = pCenter.clone();
      if (mode === 'door') {
        pivotWorld.x = pCenter.x >= 0 ? pBox.max.x : pBox.min.x;
        pivotWorld.z = pBox.max.z;
      } else if (mode === 'hood') {
        pivotWorld.x = pCenter.x;
        pivotWorld.y = pBox.max.y;
        pivotWorld.z = pBox.min.z;
      }
      const pivot = new THREE.Group();
      pivot.name = targetName;
      chassis.worldToLocal(pivotWorld);
      pivot.position.copy(pivotWorld);
      chassis.add(pivot);
      pivot.updateMatrixWorld(true);
      objs.forEach((o) => pivot.attach(o));
    });

    wrapper.add(chassis);
    const keepSeparate = new Set(['WheelFL', 'WheelFR', 'WheelRL', 'WheelRR', 'DoorL', 'DoorR', 'CarHood', 'SteeringWheel', 'LightBlue', 'LightRed']);
    mergeStaticMeshesByMaterial(chassis, keepSeparate);
    groupedParts.forEach((_, targetName) => {
      const partObj = chassis.getObjectByName(targetName);
      if (partObj) mergeStaticMeshesByMaterial(partObj, null);
    });
    enhanceVehiclePbrMaterials(wrapper);
    return wrapper;
  }

  // =========================================================================
  // UPGRADE PBR AUTOMOTIVO SHOWROOM PARA TODOS OS VEÍCULOS (GTA V + GLBs)
  // Substitui materiais foscos por pintura com verniz (clearcoat), vidros
  // reflexivos, cromados metálicos, pneus foscos e decalques sem quadrados!
  // =========================================================================
  function enhanceVehiclePbrMaterials(root) {
    if (!root) return;
    const upgradedMap = new Map();
    root.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const isArr = Array.isArray(o.material);
      const mats = isArr ? o.material : [o.material];
      const out = mats.map((m) => {
        if (!m || m.userData._brpVehPbrDone) return m;
        if (upgradedMap.has(m.uuid)) return upgradedMap.get(m.uuid);
        const mn = (m.name || '').toLowerCase();

        // Corrige qualidade das texturas (sRGB + anisotropia para nitidez)
        if (m.map) {
          m.map.encoding = THREE.sRGBEncoding;
          m.map.anisotropy = Math.max(m.map.anisotropy || 1, 4);
          m.map.needsUpdate = true;
        }

        // 1) Badges / Lettering / Decalques (corrige quadrados nas portas do Gol e badges GTA V!)
        if (/lettering|badges|badge|decal|emblem/i.test(mn)) {
          m.transparent = true;
          m.alphaTest = 0.42;
          m.depthWrite = false;
          m.polygonOffset = true;
          m.polygonOffsetFactor = -2;
          m.polygonOffsetUnits = -2;
          m.roughness = 0.25;
          m.metalness = 0.45;
          m.envMapIntensity = 1.6;
          m.userData._brpVehPbrDone = true;
          m.needsUpdate = true;
          upgradedMap.set(m.uuid, m);
          return m;
        }

        // 2) Vidros reflexivos escuros (MeshPhysicalMaterial com clearcoat)
        if (/glass|window|windshield/i.test(mn)) {
          const gm = new THREE.MeshPhysicalMaterial({
            name: m.name,
            color: new THREE.Color(0x09111a),
            map: m.map || null,
            transparent: true,
            opacity: 0.54,
            depthWrite: false,
            roughness: 0.04,
            metalness: 0.16,
            clearcoat: 1.0,
            clearcoatRoughness: 0.03,
            envMapIntensity: 2.8,
            side: m.side
          });
          gm.userData = Object.assign({}, m.userData, { _brpVehPbrDone: true });
          upgradedMap.set(m.uuid, gm);
          return gm;
        }

        // 3) Pneus, borracha, interior e plásticos pretos (foscos para contrastar com a lataria brilhante!)
        if (/tyre|tire|rubber|doorshut|int_objects|interior|plastic|black|seat|carpet/i.test(mn)) {
          m.metalness = 0.04;
          m.roughness = 0.84;
          m.envMapIntensity = 0.45;
          m.userData._brpVehPbrDone = true;
          m.needsUpdate = true;
          upgradedMap.set(m.uuid, m);
          return m;
        }

        // 4) Faróis / Lanternas brilhantes
        if (/headlight|taillight|cornerlight|lightglass/i.test(mn)) {
          m.roughness = 0.08;
          m.metalness = 0.18;
          m.envMapIntensity = 2.4;
          m.userData._brpVehPbrDone = true;
          m.needsUpdate = true;
          upgradedMap.set(m.uuid, m);
          return m;
        }

        // 5) Pintura automotiva (GTA V shader_*_paint, liveries sign_1/taxi/police/bus/ambulance, Gol_Body_Paint)
        const isPaintLike = /paint|body|sign_|livery|taxi_detail|policenew|ambulance|firetruk|bus_|chassis/i.test(mn);
        const isGta5Shader = mn.startsWith('shader_');
        if (isPaintLike || (isGta5Shader && !/carbon|plate|mesh/i.test(mn))) {
          const baseCol = m.color ? m.color.clone() : new THREE.Color(0xffffff);
          // Realça saturação de pinturas sólidas sem textura (evita cores lavadas/cinzentas)
          if (!m.map && isPaintLike) {
            const hsl = {};
            baseCol.getHSL(hsl);
            if (hsl.s > 0.08) {
              baseCol.setHSL(hsl.h, Math.min(1.0, hsl.s * 1.15), Math.min(0.62, Math.max(0.08, hsl.l * 1.05)));
            }
          }
          const pm = new THREE.MeshPhysicalMaterial({
            name: m.name,
            color: baseCol,
            map: m.map || null,
            normalMap: m.normalMap || null,
            roughnessMap: m.roughnessMap || null,
            metalnessMap: m.metalnessMap || null,
            emissive: m.emissive ? m.emissive.clone() : new THREE.Color(0x000000),
            emissiveMap: m.emissiveMap || null,
            emissiveIntensity: m.emissiveIntensity || 1.0,
            transparent: !!m.transparent,
            opacity: m.opacity !== undefined ? m.opacity : 1.0,
            alphaTest: m.alphaTest || 0,
            side: m.side,
            metalness: m.map ? 0.30 : 0.44,
            roughness: m.map ? 0.16 : 0.12,
            clearcoat: 1.0,
            clearcoatRoughness: 0.05,
            envMapIntensity: 2.35
          });
          pm.userData = Object.assign({}, m.userData, { _brpVehPbrDone: true });
          upgradedMap.set(m.uuid, pm);
          return pm;
        }

        // 6) Cromados, rodas, carbono e detalhes metálicos
        if (/chrome|rim|metal|alloy|mesh|carbon/i.test(mn)) {
          m.metalness = /carbon/i.test(mn) ? 0.35 : 0.78;
          m.roughness = /carbon/i.test(mn) ? 0.28 : 0.18;
          m.envMapIntensity = 2.15;
          m.userData._brpVehPbrDone = true;
          m.needsUpdate = true;
          upgradedMap.set(m.uuid, m);
          return m;
        }

        // Demais materiais de veículo: brilho limpo equilibrado
        if (m.roughness !== undefined) m.roughness = Math.min(m.roughness, 0.38);
        m.envMapIntensity = Math.max(m.envMapIntensity || 1.0, 1.45);
        m.userData._brpVehPbrDone = true;
        m.needsUpdate = true;
        upgradedMap.set(m.uuid, m);
        return m;
      });
      o.material = isArr ? out : out[0];
    });
  }

  function normalizeHelicopterScene(root, targetLen = 11.5) {
    const wrapper = new THREE.Group();
    const chassis = new THREE.Group();
    chassis.name = 'Chassis';
    const box = new THREE.Box3().setFromObject(root);
    const sz = new THREE.Vector3();
    box.getSize(sz);
    const maxHoriz = Math.max(sz.x, sz.z, 0.001);
    const s = targetLen / maxHoriz;
    root.scale.multiplyScalar(s);
    root.updateMatrixWorld(true);
    const box2 = new THREE.Box3().setFromObject(root);
    const center = new THREE.Vector3();
    box2.getCenter(center);
    root.position.x -= center.x;
    root.position.z -= center.z;
    root.position.y -= box2.min.y;
    chassis.add(root);
    chassis.updateMatrixWorld(true);

    // Converte vidros do cockpit em vidro transparente realista para ver os tripulantes lá dentro
    const glassMatCache = new Map();
    root.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const newMats = mats.map((m) => {
        if (!m) return m;
        const mName = (m.name || '').toLowerCase();
        if (/glass|vidro|canopy|windshield|window/.test(mName)) {
          if (glassMatCache.has(m)) return glassMatCache.get(m);
          const gm = new THREE.MeshStandardMaterial({
            name: m.name || 'heli_glass',
            color: 0x99d6ff,
            transparent: true,
            opacity: 0.24,
            roughness: 0.06,
            metalness: 0.16,
            depthWrite: false,
            side: THREE.DoubleSide
          });
          glassMatCache.set(m, gm);
          return gm;
        }
        return m;
      });
      obj.material = Array.isArray(obj.material) ? newMats : newMats[0];
    });

    // Posição exata dos assentos dianteiros (seat_151 / seat.001_152) dentro da cabine do ALH Dhruv:
    // Base do banco em y=0.955, encosto até y=1.68, centro Z=3.78; player.mesh tem quadril a ~0.50m acima da origem
    const seatOffset = {
      x: 0.44,
      y: 0.55,
      z: 3.76
    };

    wrapper.add(chassis);
    wrapper.userData._animations = root.userData._animations || [];
    wrapper.userData.driverSeatOffset = seatOffset;
    return wrapper;
  }

  // Adesivos reais de viatura policial (LSPD / POLÍCIA 190) em CanvasTexture acoplados ao chassi
  let _policeSideTex = null;
  let _policeHoodTex = null;
  function getPoliceDecalTextures() {
    if (!_policeSideTex) {
      const c = document.createElement('canvas');
      c.width = 512; c.height = 128;
      const g = c.getContext('2d');
      g.fillStyle = '#0f172a';
      g.fillRect(0, 0, 512, 128);
      g.fillStyle = '#ffffff';
      g.fillRect(0, 12, 512, 104);
      g.fillStyle = '#1d4ed8';
      g.fillRect(0, 18, 512, 14);
      g.fillStyle = '#eab308';
      g.fillRect(0, 96, 512, 12);
      g.fillStyle = '#0f172a';
      g.font = '900 46px sans-serif';
      g.textAlign = 'center';
      g.fillText('★ POLÍCIA • 190 ★', 256, 76);
      _policeSideTex = new THREE.CanvasTexture(c);
    }
    if (!_policeHoodTex) {
      const c = document.createElement('canvas');
      c.width = 256; c.height = 128;
      const g = c.getContext('2d');
      g.fillStyle = '#0f172a';
      g.fillRect(0, 0, 256, 128);
      g.strokeStyle = '#eab308';
      g.lineWidth = 6;
      g.strokeRect(8, 8, 240, 112);
      g.fillStyle = '#ffffff';
      g.font = '900 40px sans-serif';
      g.textAlign = 'center';
      g.fillText('POLÍCIA', 128, 62);
      g.fillStyle = '#38bdf8';
      g.font = '800 28px sans-serif';
      g.fillText('LSPD • 190', 128, 102);
      _policeHoodTex = new THREE.CanvasTexture(c);
    }
    return { sideTex: _policeSideTex, hoodTex: _policeHoodTex };
  }

  function applyPoliceDecals(mesh) {
    if (!mesh || mesh.getObjectByName('PoliceDecalGroup')) return;
    const { sideTex, hoodTex } = getPoliceDecalTextures();
    const grp = new THREE.Group();
    grp.name = 'PoliceDecalGroup';
    const sideMat = new THREE.MeshBasicMaterial({ map: sideTex, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
    const hoodMat = new THREE.MeshBasicMaterial({ map: hoodTex, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });

    const sideGeo = new THREE.PlaneGeometry(1.75, 0.36);
    const decL = new THREE.Mesh(sideGeo, sideMat);
    decL.position.set(0.98, 0.72, 0.05);
    decL.rotation.y = Math.PI * 0.5;
    const decR = new THREE.Mesh(sideGeo, sideMat);
    decR.position.set(-0.98, 0.72, 0.05);
    decR.rotation.y = -Math.PI * 0.5;

    const hoodGeo = new THREE.PlaneGeometry(0.92, 0.44);
    const decHood = new THREE.Mesh(hoodGeo, hoodMat);
    decHood.position.set(0, 0.96, 1.48);
    decHood.rotation.x = -Math.PI * 0.46;

    const trunkDec = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.34), hoodMat);
    trunkDec.position.set(0, 0.88, -2.18);
    trunkDec.rotation.y = Math.PI;

    grp.add(decL, decR, decHood, trunkDec);
    mesh.add(grp);
  }

  function spawnVehicle(typeKey, x, y, z, yaw = 0) {
    const tpl = vehicleTemplates[typeKey];
    if (!tpl) return null;
    const isHelicopter = typeKey === 'helicopter';
    const mesh = tpl.clone(true);
    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw;
    scene.add(mesh);

    if (isHelicopter) {
      mesh.visible = true;
      const chassis = mesh.getObjectByName('Chassis') || mesh;
      const seatOffset = (tpl.userData && tpl.userData.driverSeatOffset) ? tpl.userData.driverSeatOffset : { x: 0.42, y: 0.88, z: 1.85 };
      const clips = (tpl.userData && tpl.userData._animations) ? tpl.userData._animations : [];
      let heliMixer = null;
      if (clips.length > 0) {
        try {
          heliMixer = new THREE.AnimationMixer(mesh);
          const action = heliMixer.clipAction(clips[0]);
          action.setLoop(THREE.LoopRepeat, Infinity);
          action.play();
        } catch (e) {
          console.warn('[Heli] AnimationMixer fallback:', e);
          heliMixer = null;
        }
      }
      const hv = {
        type: 'helicopter',
        isHelicopter: true,
        apexPhysics: false,
        forwardSign: 1,
        name: 'Helicóptero ALH Dhruv',
        mesh,
        parts: {
          chassis,
          wheels: [],
          driverSeatOffset: seatOffset,
          headMats: [],
          tailMats: [],
          intLightMats: []
        },
        pos: mesh.position,
        vel: new THREE.Vector3(),
        velY: 0,
        grounded: true,
        yaw,
        speed: 0,
        steerAngle: 0,
        roll: 0,
        pitch: 0,
        rollVel: 0,
        pitchVel: 0,
        angVel: 0,
        mass: 2.2,
        hp: 100,
        broken: false,
        nitro: 100,
        nitroActive: false,
        doorsOpen: false,
        doorAngle: 0,
        lightsOn: true,
        sirenOn: false,
        engineOn: false,
        rotorRpm: 0,
        collectiveLoad: 0,
        autoHover: true,
        heliMixer,
        maxTopSpeedMs: 400 / 3.6,
        soundProfile: 'helicopter'
      };
      vehicles.push(hv);
      return hv;
    }

    const isSaveiroBrasil = typeKey === 'saveiro_brasil';
    const isMustang = typeKey === 'ford_mustang_gtd';
    const isLexus = typeKey === 'lexus_lc_500_wald';
    const isGt300 = typeKey === 'toyota_gr_supra_gt300';
    const apexSpec = (typeof APEX_CIRCUIT_CARS !== 'undefined') ? APEX_CIRCUIT_CARS[typeKey] : null;
    const isApexAny = isGt300 || Boolean(apexSpec);
    // Todos os veículos têm a frente real em +Z!
    const forwardPlusZ = true;
    const parts = setupCarHierarchy(mesh, forwardPlusZ);

    const isLexusSpec = isLexus || isSaveiroBrasil || isGt300 || Boolean(apexSpec);
    const topKmhVal = apexSpec
      ? apexSpec.topKmh
      : (isMustang ? 325 : isGt300 ? 278 : isLexus ? 270 : isSaveiroBrasil ? 285 : 225);
    const accelVal = apexSpec
      ? apexSpec.accel
      : (isMustang ? 31.0 : isGt300 ? 30.0 : isLexus ? 24.5 : isSaveiroBrasil ? 29.5 : 23.5);
    const massVal = apexSpec
      ? apexSpec.mass
      : (isMustang ? 1.38 : isGt300 ? 1.24 : isLexus ? 1.45 : isSaveiroBrasil ? 1.15 : 1.02);
    const v = {
      type: typeKey,
      apexPhysics: false,
      forwardSign: forwardPlusZ ? 1 : -1,
      name: apexSpec ? apexSpec.name : (isGt300 ? 'Toyota GR Supra GT300' : isLexus ? 'Lexus LC 500 Wald' : isMustang ? 'Ford Mustang GTD' : isSaveiroBrasil ? 'Saveiro Cross Brasil' : 'VW Gol Bola GTi G2'),
      mesh,
      parts,
      pos: mesh.position,
      vel: new THREE.Vector3(),
      velY: 0,
      grounded: true,
      yaw,
      speed: 0,
      steerAngle: 0,
      roll: 0,
      pitch: 0,
      rollVel: 0,
      pitchVel: 0,
      angVel: 0,
      mass: massVal,
      hp: 100,
      broken: false,
      nitro: 100,
      nitroActive: false,
      doorsOpen: false,
      doorAngle: 0,
      doorAutoTimer: 0,
      hoodOpen: false,
      hoodAngle: 0,
      lightsOn: true,
      sirenOn: false,
      reverseHoldTimer: 0,
      inReverseGear: false,
      // Todos os carros adicionados usam a mesma física, aceleração e esterçamento do Lexus LC 500 Wald
      maxTopSpeedMs: topKmhVal / 3.6,
      accelPower: accelVal,
      baseTopSpeedMs: topKmhVal / 3.6,
      baseAccelPower: accelVal,
      turnRate: isLexusSpec ? 1.92 : 1.98,
      wheelSteerMax: 0.34,
      soundProfile: isLexusSpec ? 'v8_muscle' : null
    };
    if (isMustang) paintVehicle(v, save.paint);
    if (typeKey === 'gta5_police' || typeKey === 'gta5_police3') applyPoliceDecals(mesh);
    applyVehicleTuning(v);
    vehicles.push(v);
    return v;
  }

  // Catálogo oficial Los Santos Customs (extraído de GTA V androida.rpf/carcols.ymt + handling.meta)
  window.BrasilLSCustomsData = null;
  let _neonGlowTex = null;
  function getNeonGlowTexture() {
    if (_neonGlowTex) return _neonGlowTex;
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 6, 64, 64, 62);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.45)');
    grad.addColorStop(1, 'rgba(255,255,255,0.0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    _neonGlowTex = new THREE.CanvasTexture(c);
    return _neonGlowTex;
  }

  fetch('data/gta5_lscustoms.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (!data) return;
      window.BrasilLSCustomsData = data;
      if (Array.isArray(vehicles)) {
        for (const v of vehicles) applyVehicleTuning(v);
      }
    })
    .catch(() => {});

  function applyVehicleTuning(v) {
    if (!v) return;
    const data = window.BrasilLSCustomsData;
    const up = data && data.upgrades ? data.upgrades : null;
    const hInfo = data && data.handling ? data.handling[v.type] : null;
    if (hInfo) v.gta5Handling = hInfo;

    const t = (save && save.tuning) ? save.tuning[v.type] : null;
    const engLv = Math.max(0, Math.min(4, (t && t.engineLv) || 0));
    const transLv = Math.max(0, Math.min(3, (t && t.transLv) || 0));
    const turboLv = Math.max(0, Math.min(1, (t && t.turboLv) || 0));
    const brakeLv = Math.max(0, Math.min(3, (t && t.brakeLv) || 0));
    const suspLv = Math.max(0, Math.min(4, (t && t.suspLv) || 0));
    const armorLv = Math.max(0, Math.min(5, (t && t.armorLv) || 0));
    const nitroLv = Math.max(0, Math.min(2, (t && t.nitroLv) || 0));

    const engRow = (up && up.engine[engLv]) || { speedMult: 1 + engLv * 0.05, accelMult: 1 + engLv * 0.09 };
    const trRow = (up && up.transmission[transLv]) || { speedMult: 1 + transLv * 0.02, accelMult: 1 + transLv * 0.06 };
    const tbRow = (up && up.turbo[turboLv]) || { speedMult: turboLv ? 1.08 : 1.0, accelMult: turboLv ? 1.18 : 1.0 };
    const brRow = (up && up.brakes[brakeLv]) || { brakeMult: 1 + brakeLv * 0.18 };
    const spRow = (up && up.suspension[suspLv]) || { dropY: -suspLv * 0.04, gripMult: 1 + suspLv * 0.05 };
    const arRow = (up && up.armor[armorLv]) || { dmgMult: Math.max(0.25, 1 - armorLv * 0.15) };
    const ntRow = (up && up.nitro[nitroLv]) || { nitroMax: 100 + nitroLv * 50 };

    if (v.baseTopSpeedMs) {
      v.maxTopSpeedMs = v.baseTopSpeedMs * engRow.speedMult * trRow.speedMult * tbRow.speedMult;
    }
    if (v.baseAccelPower) {
      v.accelPower = v.baseAccelPower * engRow.accelMult * trRow.accelMult * tbRow.accelMult;
    }
    v.brakeMult = brRow.brakeMult;
    v.gripMult = spRow.gripMult;
    v.armorDmgMult = arRow.dmgMult;
    v.turboInstalled = turboLv > 0;
    v.nitroMax = (t && t.nitroMax) ? Math.max(t.nitroMax, ntRow.nitroMax) : ntRow.nitroMax;
    if (v.nitro > v.nitroMax) v.nitro = v.nitroMax;

    // Suspensão / Rebaixamento físico da carroceria
    if (v.parts && v.parts.chassis) {
      if (v.parts._chassisBaseY === undefined) v.parts._chassisBaseY = v.parts.chassis.position.y;
      v.parts.chassis.position.y = v.parts._chassisBaseY + (spRow.dropY || 0);
    }

    if (!t) return;

    // Pintura primária com acabamento real do carcols.ymt
    if (t.paint) paintVehicle(v, t.paint, t.paintCat || 'metallic');

    // Cor das rodas (aros metálicos, preservando borracha do pneu)
    if (t.wheelPaint && v.parts && Array.isArray(v.parts.wheels)) {
      const tireRe = /tire|tyre|rubber|pneu/i;
      v.parts.wheels.forEach((w) => {
        if (!w || !w.spinGroup) return;
        w.spinGroup.traverse((o) => {
          if (!o.isMesh || !o.material) return;
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m) => {
            if (!m || !m.color) return;
            const mn = (m.name || o.name || '').toLowerCase();
            if (tireRe.test(mn)) return;
            m.color.set(t.wheelPaint);
            if (typeof m.metalness === 'number') m.metalness = 0.78;
            if (typeof m.roughness === 'number') m.roughness = 0.25;
            m.needsUpdate = true;
          });
        });
      });
    }

    // Insulfilm nos vidros
    if (typeof t.tintLv === 'number' && v.mesh) {
      const tintRow = (up && up.tint[t.tintLv]) || { opacity: 0.35 + t.tintLv * 0.2, hex: '#161a1f' };
      const glassRe = /glass|window|vidro|windshield|parabrisa/i;
      v.mesh.traverse((o) => {
        if (!o.isMesh || !o.material) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => {
          if (!m) return;
          const nm = ((m.name || '') + ' ' + (o.name || '')).toLowerCase();
          if (glassRe.test(nm) || (m.transparent && m.opacity < 0.85 && !/light|head|tail|neon/i.test(nm))) {
            if (m.color) m.color.set(tintRow.hex);
            m.transparent = true;
            m.opacity = tintRow.opacity;
            m.needsUpdate = true;
          }
        });
      });
    }

    // Farol Xenon (cor do facho compartilhado + emissivo dos faróis)
    const xHex = t.xenonHex || '#fff4d8';
    v.xenonHex = xHex;
    if (v.parts && Array.isArray(v.parts.headMats)) {
      v.parts.headMats.forEach((m) => {
        if (m && m.emissive) {
          m.emissive.set(xHex);
          m.needsUpdate = true;
        }
      });
    }

    // Kit Neon Inferior (mesh aditivo sob o chassi, ZERO PointLight extra!)
    if (v.parts && v.parts.chassis) {
      if (t.neonHex) {
        if (!v._neonMesh) {
          const geo = new THREE.PlaneGeometry(2.5, 4.4);
          geo.rotateX(-Math.PI * 0.5);
          const mat = new THREE.MeshBasicMaterial({
            map: getNeonGlowTexture(),
            color: new THREE.Color(t.neonHex),
            transparent: true,
            opacity: 0.72,
            blending: THREE.AdditiveBlending,
            depthWrite: false
          });
          const nm = new THREE.Mesh(geo, mat);
          nm.name = 'LSC_NeonGlow';
          nm.position.set(0, 0.08, 0);
          v.parts.chassis.add(nm);
          v._neonMesh = nm;
        } else {
          v._neonMesh.material.color.set(t.neonHex);
          v._neonMesh.visible = true;
        }
      } else if (v._neonMesh) {
        v._neonMesh.visible = false;
      }
    }
  }

  function cloneSkinnedObject(source) {
    const sourceLookup = new Map();
    const cloneLookup = new Map();
    const clone = source.clone();

    const parallelTraverse = (a, b) => {
      sourceLookup.set(a, b);
      cloneLookup.set(b, a);
      for (let i = 0; i < a.children.length; i++) {
        parallelTraverse(a.children[i], b.children[i]);
      }
    };
    parallelTraverse(source, clone);

    clone.traverse((node) => {
      if (!node.isSkinnedMesh) return;
      const srcMesh = cloneLookup.get(node);
      const srcSkel = srcMesh.skeleton;
      const newBones = srcSkel.bones.map((bone) => sourceLookup.get(bone));
      node.skeleton = new THREE.Skeleton(newBones, srcSkel.boneInverses.map((m) => m.clone()));
      node.bindMatrix.copy(srcMesh.bindMatrix);
      node.bindMatrixInverse.copy(srcMesh.bindMatrixInverse);
      node.frustumCulled = false;
    });
    if (source.userData) {
      if (source.userData.customRoot) {
        clone.userData.customRoot = sourceLookup.get(source.userData.customRoot) || clone.children[0] || null;
        clone.userData.customBaseY = source.userData.customBaseY || 0;
      }
      if (source.userData.isCustomFemaleNpc) clone.userData.isCustomFemaleNpc = true;
      if (source.userData.isCustomNpc) clone.userData.isCustomNpc = true;
      if (source.userData.isMaleNpc) clone.userData.isMaleNpc = true;
      if (source.userData.isGangNpc) clone.userData.isGangNpc = true;
      if (source.userData.isSkinnedCitizen) clone.userData.isSkinnedCitizen = true;
    }
    return clone;
  }

  function optimizeStaticMaterial(mat) {
    if (!mat) return mat;
    if (mat.map) {
      mat.map.encoding = THREE.sRGBEncoding;
      mat.map.anisotropy = 2;
    }
    const hasAlpha = (mat.alphaTest > 0 || mat.transparent);
    const lm = new THREE.MeshLambertMaterial({
      map: mat.map || null,
      color: mat.color ? mat.color.clone() : new THREE.Color(0xffffff),
      alphaTest: hasAlpha ? 0.45 : 0,
      transparent: false,
      side: (hasAlpha || mat.side === THREE.DoubleSide) ? THREE.DoubleSide : THREE.FrontSide
    });
    return lm;
  }

  function buildCitizenTemplates(packScene) {
    const templates = [];
    if (!packScene) return templates;
    packScene.updateMatrixWorld(true);
    const citizenNodes = [];
    packScene.traverse((obj) => {
      if (obj.name && /^Citizen_\d+$/i.test(obj.name) && obj.children && obj.children.length > 0 && !obj.isMesh) {
        citizenNodes.push(obj);
      }
    });
    const _wScale = new THREE.Vector3();
    const _wQuat = new THREE.Quaternion();
    const _box = new THREE.Box3();
    const _center = new THREE.Vector3();
    const _size = new THREE.Vector3();
    const _mat4 = new THREE.Matrix4();

    citizenNodes.forEach((cn) => {
      // Verifica se o cidadão já vem rigado no GLB com SkinnedMesh (21 ossos igual à NPC 1)
      let hasSkinned = false;
      cn.traverse((m) => { if (m.isSkinnedMesh) hasSkinned = true; });

      const fixMat = (mt) => {
        if (!mt) return mt;
        const c = mt.clone();
        if (c.map) { c.map.encoding = THREE.sRGBEncoding; c.map.anisotropy = 2; c.map.needsUpdate = true; }
        if (c.roughness !== undefined) c.roughness = 0.85;
        if (c.metalness !== undefined) c.metalness = 0.0;
        if (c.envMapIntensity !== undefined) c.envMapIntensity = 0.35;
        c.side = THREE.DoubleSide;
        c.transparent = false;
        c.alphaTest = 0;
        c.needsUpdate = true;
        return c;
      };

      if (hasSkinned) {
        const wrapper = new THREE.Group();
        const animRoot = new THREE.Group();
        animRoot.name = 'CitizenAnimRoot';
        animRoot.rotation.y = Math.PI; // Citizen olha para +Z -> gira PI para andar de frente em -Z
        const cloned = cloneSkinnedObject(cn);
        cloned.position.set(0, 0, 0);
        cloned.rotation.set(0, 0, 0);
        cloned.scale.set(1, 1, 1);
        cloned.traverse((m) => {
          if (m.isMesh) {
            m.frustumCulled = false;
            m.visible = true;
            if (m.material) {
              m.material = Array.isArray(m.material) ? m.material.map(fixMat) : fixMat(m.material);
            }
          }
        });
        animRoot.add(cloned);
        wrapper.add(animRoot);
        wrapper.userData.isCitizen = true;
        wrapper.userData.isSkinnedCitizen = true;
        templates.push(wrapper);
        return;
      }

      cn.getWorldScale(_wScale);
      cn.getWorldQuaternion(_wQuat);

      // Mede primeiro no espaço com escala/rotação mundial (sem offset da grade do pack)
      const measureGrp = new THREE.Group();
      measureGrp.scale.copy(_wScale);
      measureGrp.quaternion.copy(_wQuat);
      const rawMeshes = [];
      cn.children.forEach((child) => {
        child.traverse((m) => {
          if (m.isMesh && m.geometry) rawMeshes.push({ mesh: m, isBody: /body/i.test(child.name || m.name) });
        });
      });
      if (rawMeshes.length === 0) return;

      rawMeshes.forEach(({ mesh }) => {
        const tmp = new THREE.Mesh(mesh.geometry);
        measureGrp.add(tmp);
      });
      measureGrp.updateMatrixWorld(true);
      _box.setFromObject(measureGrp);
      _box.getSize(_size);
      const normScale = _size.y > 0.1 ? (1.42 / _size.y) : 1.0;
      const finalScale = _wScale.clone().multiplyScalar(normScale);
      measureGrp.scale.copy(finalScale);
      measureGrp.updateMatrixWorld(true);
      _box.setFromObject(measureGrp);
      _box.getCenter(_center);

      // Faz BAKE da escala e centralização direto na geometria (scale = 1,1,1 em metros reais!)
      _mat4.compose(
        new THREE.Vector3(-_center.x, -_box.min.y, -_center.z),
        _wQuat,
        finalScale
      );

      const wrapper = new THREE.Group();
      const animRoot = new THREE.Group();
      animRoot.name = 'CitizenAnimRoot';
      animRoot.rotation.y = Math.PI; // Citizen olha para +Z -> gira PI para andar de frente em -Z

      rawMeshes.forEach(({ mesh, isBody }) => {
        const geo = mesh.geometry.clone();
        geo.applyMatrix4(_mat4);
        geo.computeBoundingBox();
        geo.computeBoundingSphere();

        // Preserva o material original do GLB (textura 100% garantida no WebGL Android!)
        const origMat = mesh.material;
        const mat = Array.isArray(origMat) ? origMat.map(fixMat) : fixMat(origMat);
        const bakedMesh = new THREE.Mesh(geo, mat);
        bakedMesh.frustumCulled = false;
        bakedMesh.name = isBody ? 'CitizenBody' : 'CitizenHead';
        animRoot.add(bakedMesh);
      });

      wrapper.add(animRoot);
      wrapper.userData.isCitizen = true;
      templates.push(wrapper);
    });
    return templates;
  }

  function wrapDoaNpcScene(doaScene) {
    if (!doaScene) return null;
    doaScene.traverse((o) => {
      if (!o.isMesh) return;
      const matNames = (Array.isArray(o.material) ? o.material : [o.material]).map((m) => (m && m.name) || '').join(' ');
      if (/24_kokobarelegs/i.test(matNames)) {
        o.visible = false;
      }
    });
    const wrapper = new THREE.Group();
    const root = new THREE.Group();
    // doa_npc_fighter.glb já nasce em pé (+Y cima, +Z frente); NÃO aplicar rotação X!
    root.add(doaScene);
    root.scale.setScalar(0.82);
    wrapper.add(root);

    doaScene.traverse((c) => {
      if (c.isMesh) {
        c.frustumCulled = false;
        const matNames2 = (Array.isArray(c.material) ? c.material : [c.material]).map((m) => (m && m.name) || '').join(' ');
        const isHiddenNoTex = /24_kokobarelegs|24_kokoskinfill/i.test(matNames2);
        c.visible = !isHiddenNoTex && !c.name.includes('Icosphere');
        const mats = Array.isArray(c.material) ? c.material : [c.material];
        mats.forEach((m) => {
          if (!m) return;
          if (m.map) { m.map.encoding = THREE.sRGBEncoding; m.map.anisotropy = 2; }
          if (m.roughness !== undefined) m.roughness = Math.max(0.55, m.roughness);
          if (m.envMapIntensity !== undefined) m.envMapIntensity = 0.65;
          m.needsUpdate = true;
        });
      }
    });

    wrapper.updateMatrixWorld(true);
    const _v = new THREE.Vector3();
    let minFootY = 999;
    doaScene.traverse((c) => {
      if (c.isBone && (c.name.includes('toes') || c.name.includes('ankle'))) {
        c.getWorldPosition(_v);
        if (_v.y < minFootY) minFootY = _v.y;
      }
    });
    if (minFootY < 900) {
      // Ajusta altura para a sola das botas tocar exatamente Y = 0
      root.position.y -= (minFootY - 0.04);
      wrapper.updateMatrixWorld(true);
    }
    wrapper.userData.doaRoot = root;
    wrapper.userData.doaBaseY = root.position.y;
    return wrapper;
  }

  function buildTrafficTemplates(packScene) {
    const list = [];
    if (!packScene) return list;
    packScene.updateMatrixWorld(true);
    const vehNodes = [];
    packScene.traverse((obj) => {
      if (obj.name && /^AI_.*_High$/i.test(obj.name)) vehNodes.push(obj);
    });
    const _box = new THREE.Box3();
    const _center = new THREE.Vector3();
    const _size = new THREE.Vector3();
    const _wScale = new THREE.Vector3();
    const _wQuat = new THREE.Quaternion();

    vehNodes.forEach((vn) => {
      vn.getWorldScale(_wScale);
      vn.getWorldQuaternion(_wQuat);
      const bodyHolder = new THREE.Group();
      bodyHolder.scale.copy(_wScale);
      bodyHolder.quaternion.copy(_wQuat);

      const wheelGroups = [];
      vn.children.forEach((ch) => {
        const cloned = ch.clone(true);
        cloned.traverse((m) => {
          if (m.isMesh && m.material) {
            const isWheelMesh = /teker|wheel/i.test(m.name || '') || /teker|wheel/i.test((m.parent && m.parent.name) || '');
            const isArr = Array.isArray(m.material);
            const mats = isArr ? m.material : [m.material];
            const upgraded = mats.map((mat) => {
              if (!mat) return mat;
              const pbr = mat.isMeshStandardMaterial ? mat.clone() : new THREE.MeshStandardMaterial({
                color: mat.color ? mat.color.clone() : new THREE.Color(0xffffff),
                map: mat.map || null
              });
              if (pbr.map) pbr.map.anisotropy = maxAniso;
              if (isWheelMesh || /wheel/i.test(mat.name || '')) {
                pbr.roughness = 0.56;
                pbr.metalness = 0.24;
                pbr.envMapIntensity = 0.95;
              } else {
                // Pintura automotiva brilhante envernizada (fim do visual fosco!)
                pbr.roughness = 0.16;
                pbr.metalness = 0.44;
                pbr.envMapIntensity = 2.15;
              }
              return pbr;
            });
            m.material = isArr ? upgraded : upgraded[0];
          }
        });
        bodyHolder.add(cloned);
      });

      bodyHolder.updateMatrixWorld(true);
      _box.setFromObject(bodyHolder);
      _box.getSize(_size);
      // Padroniza escala para caber com folga dentro das faixas da cidade
      const isHeavyTruck = _size.z > 10.5 || /unimog|scania|truck|atlas|atleon|maxity|sprinter/i.test(vn.name || '');
      const scaleFactor = isHeavyTruck ? 0.44 : 0.62;

      const wrapper = new THREE.Group();
      bodyHolder.scale.multiplyScalar(scaleFactor);
      bodyHolder.updateMatrixWorld(true);
      _box.setFromObject(bodyHolder);
      _box.getCenter(_center);
      _box.getSize(_size);
      bodyHolder.position.set(-_center.x, -_box.min.y, -_center.z);
      wrapper.add(bodyHolder);
      wrapper.updateMatrixWorld(true);

      // Re-ancora rodas diretamente no espaço do wrapper (eixo X = eixo transversal real do carro) para girarem perfeitamente!
      const wheelTargets = [];
      bodyHolder.traverse((obj) => {
        if (obj.isMesh && /teker|wheel/i.test(obj.name)) wheelTargets.push(obj);
      });
      wheelTargets.forEach((wm) => {
        const wBox = new THREE.Box3().setFromObject(wm);
        const wCenterWorld = new THREE.Vector3();
        wBox.getCenter(wCenterWorld);
        const pivot = new THREE.Group();
        wrapper.worldToLocal(wCenterWorld);
        pivot.position.copy(wCenterWorld);
        wrapper.add(pivot);
        pivot.updateMatrixWorld(true);
        pivot.attach(wm);
        pivot.name = 'TrafficWheel';
        wheelGroups.push(pivot);
      });

      // Garante que a base exata dos pneus fique apoiada em y = 0 no wrapper (zero afundamento!)
      wrapper.updateMatrixWorld(true);
      const finalWBox = new THREE.Box3().setFromObject(wrapper);
      if (isFinite(finalWBox.min.y) && Math.abs(finalWBox.min.y) > 0.004) {
        wrapper.children.forEach((ch) => { ch.position.y -= finalWBox.min.y; });
      }

      list.push({
        name: vn.name,
        mesh: wrapper,
        length: _size.z,
        width: _size.x,
        radius: Math.max(1.4, _size.z * 0.42),
        isHeavy: isHeavyTruck
      });
    });
    return list;
  }

  function spawnNPC(x, y, z, isJobNpc = false, familyConfig = null) {
    const useDoa = isJobNpc && familyConfig && familyConfig.doa && npcDoaTemplate;
    let tpl = null;
    if (useDoa) {
      tpl = npcDoaTemplate;
    } else if (isJobNpc) {
      tpl = npcJobTemplate || npcTemplate;
    } else if (citizenTemplates.length > 0) {
      tpl = citizenTemplates[Math.floor(Math.random() * citizenTemplates.length)];
    } else {
      tpl = npcTemplate;
    }
    if (!tpl) return null;
    // Usa o template direto quando for única instância de Job/DOA; cidadãos rigados usam cloneSkinnedObject para clonar o esqueleto!
    const mesh = isJobNpc
      ? tpl
      : (tpl.userData && tpl.userData.isSkinnedCitizen ? cloneSkinnedObject(tpl) : tpl.clone(true));
    mesh.position.set(x, y, z);
    if (familyConfig && familyConfig.scale) {
      mesh.scale.setScalar(familyConfig.scale);
    }
    scene.add(mesh);
    mesh.updateMatrixWorld(true);
    const parts = {};
    const bones = {};
    const boneInitQ = {};
    const boneWorldInitQ = {};
    const skirtInfo = {};
    const skirtBones = [];
    let animRoot = null;
    let citizenHead = null;
    const invMeshQ = mesh.quaternion.clone().invert();
    const _wq = new THREE.Quaternion();
    const _wp = new THREE.Vector3();
    const _hipCenter = new THREE.Vector3();
    let hasHipCenter = false;

    let hasVisibleMesh = false;
    mesh.traverse((c) => {
      if (['LegL', 'LegR', 'ArmL', 'ArmR'].includes(c.name)) parts[c.name] = c;
      if (c.name === 'CitizenAnimRoot') animRoot = c;
      if (c.name === 'CitizenHead') citizenHead = c;
      if (c.isMesh && c.name.includes('Icosphere')) c.visible = false;
      if (c.isMesh) {
        c.frustumCulled = false;
        if (c.visible && c.geometry && c.geometry.attributes && c.geometry.attributes.position && c.geometry.attributes.position.count > 0) {
          hasVisibleMesh = true;
        }
      }
      if (c.isBone) {
        bones[c.name] = c;
        boneInitQ[c.name] = c.quaternion.clone();
        c.getWorldQuaternion(_wq);
        boneWorldInitQ[c.name] = invMeshQ.clone().multiply(_wq);
        if (c.name === 'pelvis_07' || c.name === 'Hips') {
          c.getWorldPosition(_hipCenter);
          _hipCenter.sub(mesh.position);
          hasHipCenter = true;
        }
        if (c.name.startsWith('skirt_') && (c.name.includes('a_') || c.name.includes('b_') || c.name.includes('c_') || c.name.includes('d_') || c.name.includes('1s_'))) {
          skirtBones.push(c.name);
        }
      }
    });
    if (!hasVisibleMesh) {
      scene.remove(mesh);
      return null;
    }
    // Remove automaticamente qualquer NPC que esteja de cabeça para baixo (cabeça abaixo ou no nível dos pés)
    let headWorldY = -Infinity;
    let footWorldY = Infinity;
    const _chkPos = new THREE.Vector3();
    Object.keys(bones).forEach((bn) => {
      const ln = bn.toLowerCase();
      bones[bn].getWorldPosition(_chkPos);
      if (ln.includes('head') && !ln.includes('end') && _chkPos.y > headWorldY) headWorldY = _chkPos.y;
      if ((ln.includes('foot') || ln.includes('toe') || ln.includes('shin') || ln.includes('calf') || ln.includes('ankle')) && _chkPos.y < footWorldY) footWorldY = _chkPos.y;
    });
    if (headWorldY > -1e6 && footWorldY < 1e6 && headWorldY <= footWorldY + 0.25) {
      scene.remove(mesh);
      return null;
    }
    if (skirtBones.length > 0) {
      skirtBones.forEach((sb) => {
        bones[sb].getWorldPosition(_wp);
        _wp.sub(mesh.position);
        const dx = hasHipCenter ? (_wp.x - _hipCenter.x) : _wp.x;
        const dz = hasHipCenter ? (_wp.z - _hipCenter.z) : _wp.z;
        skirtInfo[sb] = { dx, dz };
      });
    }
    const roles = ['worker', 'tourist', 'jogger', 'shopper'];
    const role = (familyConfig && familyConfig.role) ? familyConfig.role : roles[Math.floor(Math.random() * roles.length)];
    const baseSpeed = role === 'jogger' ? (1.35 + Math.random() * 0.30) : role === 'shopper' ? (0.68 + Math.random() * 0.22) : (0.78 + Math.random() * 0.26);
    const isCustomFemale = Boolean(mesh.userData && mesh.userData.isCustomFemaleNpc);
    const isCustomAny = Boolean(mesh.userData && (mesh.userData.isCustomFemaleNpc || mesh.userData.isCustomNpc));
    let customRig = null;
    if (isCustomAny) {
      const armDown = (mesh.userData && mesh.userData.customArmDownZ !== undefined) ? mesh.userData.customArmDownZ : 0.62;
      customRig = buildCustomRigMap(bones, { armDownZ: armDown }, []);
      if (isCustomFemale && !(mesh.userData && mesh.userData.isGta5Ped) && !customRig.eyeL && !customRig.eyeR && customRig.head && bones[customRig.head]) {
        const lidMat = new THREE.MeshStandardMaterial({ color: 0xd9a17c, roughness: 0.72, metalness: 0.0 });
        const lidGeo = new THREE.BoxGeometry(1.85, 0.95, 0.65);
        const eyelidL = new THREE.Mesh(lidGeo, lidMat);
        const eyelidR = new THREE.Mesh(lidGeo, lidMat);
        // Posição anatômica exata dos olhos no espaço local do osso Head_06 (escala cm)
        eyelidL.position.set(3.1, 5.5, 10.8);
        eyelidR.position.set(-3.1, 5.5, 10.8);
        eyelidL.scale.y = 0.04;
        eyelidR.scale.y = 0.04;
        eyelidL.visible = false;
        eyelidR.visible = false;
        bones[customRig.head].add(eyelidL);
        bones[customRig.head].add(eyelidR);
        customRig.eyelidL = eyelidL;
        customRig.eyelidR = eyelidR;
      }
    }
    const npc = {
      mesh, parts, bones, boneInitQ, boneWorldInitQ, skirtBones, skirtInfo,
      animRoot, citizenHead, isCitizen: Boolean(mesh.userData && mesh.userData.isCitizen || animRoot),
      isCustomChar: isCustomAny,
      isMaleNpc: Boolean(mesh.userData && mesh.userData.isMaleNpc),
      isGangNpc: Boolean(mesh.userData && mesh.userData.isGangNpc) || Boolean(familyConfig && familyConfig.isGang),
      isGta5Ped: Boolean(mesh.userData && mesh.userData.isGta5Ped),
      isCopNpc: Boolean(mesh.userData && mesh.userData.isCopNpc),
      customRig,
      customRoot: mesh.userData ? mesh.userData.customRoot : null,
      customBaseY: mesh.userData ? (mesh.userData.customBaseY || 0) : 0,
      doaRoot: mesh.userData ? mesh.userData.doaRoot : null,
      doaBaseY: mesh.userData ? (mesh.userData.doaBaseY || 0) : 0,
      isDoa: Boolean(useDoa), pos: mesh.position, homePos: new THREE.Vector3(x, y, z),
      vel: new THREE.Vector3(), velY: 0,
      yaw: Math.random() * Math.PI * 2, phase: Math.random() * 6.28,
      turnTimer: 1.5 + Math.random() * 4.5, isJobNpc, knockTimer: 0, hp: 100, dead: false,
      summoned: false, walkTarget: new THREE.Vector3(),
      springPos: 0, springVel: 0, hairSway: 0, hairVel: 0, blinkTimer: 1.2 + Math.random() * 3.0,
      armRestZ: isJobNpc ? 0.38 : 0.48,
      role, baseSpeed,
      aiState: Math.random() < 0.25 ? 'idle_look' : 'walk',
      aiTimer: 1.0 + Math.random() * 5.0,
      familyLeader: familyConfig ? familyConfig.leader : null,
      familyOffset: familyConfig ? familyConfig.offset : 0.75
    };
    npcs.push(npc);
    if (isJobNpc) jobNpcRef = npc;
    return npc;
  }

  // --- Controles & Inputs ---
  const input = {
    joyX: 0, joyY: 0, sprint: false, jumpPressed: false,
    left: false, right: false, gas: false, brake: false, drift: false, nitro: false,
    gyroSteer: 0, gyroTarget: 0, lastOrientTs: 0,
    camYaw: 0, camPitch: 0.24, camZoomOffset: 0, interiorYaw: 0, interiorPitch: -0.10
  };

  const joyZone = el('joystickZone');
  const joyKnob = el('joystickKnob');
  let joyTouchId = null;
  let joyOrigin = { x: 0, y: 0 };

  joyZone.addEventListener('touchstart', (e) => {
    e.preventDefault();
    AudioFX.resume();
    if (joyTouchId === null && e.changedTouches.length > 0) {
      const t = e.changedTouches[0];
      joyTouchId = t.identifier;
      const rect = joyZone.getBoundingClientRect();
      joyOrigin.x = rect.left + rect.width / 2;
      joyOrigin.y = rect.top + rect.height / 2;
      updateJoystick(t.clientX, t.clientY);
    }
  }, { passive: false });

  joyZone.addEventListener('touchmove', (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) if (t.identifier === joyTouchId) updateJoystick(t.clientX, t.clientY);
  }, { passive: false });

  function resetJoystick(e) {
    if (e && e.changedTouches) {
      let found = false;
      for (const t of e.changedTouches) if (t.identifier === joyTouchId) { found = true; break; }
      if (!found) return;
    }
    joyTouchId = null; input.joyX = 0; input.joyY = 0;
    joyKnob.style.transform = 'translate(-50%, -50%)';
  }
  joyZone.addEventListener('touchend', resetJoystick);
  joyZone.addEventListener('touchcancel', resetJoystick);

  function updateJoystick(cx, cy) {
    const maxR = 44;
    let dx = cx - joyOrigin.x;
    let dy = cy - joyOrigin.y;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) { dx = (dx / dist) * maxR; dy = (dy / dist) * maxR; }
    input.joyX = dx / maxR;
    input.joyY = dy / maxR;
    joyKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  }

  let camTouchId = null;
  let camManualTimer = 0;
  let lastCamPos = { x: 0, y: 0 };
  let pinchStartDist = 0;
  let pinchStartZoom = 0;

  canvas.addEventListener('touchstart', (e) => {
    if (gameMode !== 'loading') e.preventDefault();
    AudioFX.resume();
    if (e.targetTouches.length === 2) {
      pinchStartDist = Math.hypot(
        e.targetTouches[0].clientX - e.targetTouches[1].clientX,
        e.targetTouches[0].clientY - e.targetTouches[1].clientY
      );
      pinchStartZoom = input.camZoomOffset;
      camTouchId = null;
      return;
    }
    if (camTouchId === null) {
      for (const t of e.changedTouches) {
        if (t.clientX >= window.innerWidth * 0.28 || e.targetTouches.length === 1) {
          camTouchId = t.identifier;
          lastCamPos.x = t.clientX;
          lastCamPos.y = t.clientY;
          break;
        }
      }
    }
  }, { passive: false });

  function setSpin360Mode(enabled) {
    player.spin360Mode = Boolean(enabled);
    if (ui.btnSpinPlayer) {
      ui.btnSpinPlayer.classList.toggle('active', player.spin360Mode);
      ui.btnSpinPlayer.textContent = player.spin360Mode ? '🔒 CENÁRIO' : '🔄 360°';
    }
  }

  function applyLookDelta(dxNorm, dyNorm, setManualTimer) {
    if (gameMode === 'playing' && !player.inCar && !player.firstPersonFoot && player.spin360Mode) {
      player.yaw += dxNorm * 1.9;
      return;
    }
    if (!player.inCar && player.aiming) {
      // Reduz sensibilidade proporcionalmente ao zoom óptico real (1x: 1.0, 2x: 0.50, 4x: 0.25, 8x: 0.14)
      const aimSensScale = Math.max(0.14, Math.min(1.0, Math.tan((camera.fov * Math.PI) / 360) / Math.tan((48 * Math.PI) / 360)));
      dxNorm *= aimSensScale;
      dyNorm *= aimSensScale;
    }
    if (setManualTimer) camManualTimer = 4.5;
    input.camYaw -= dxNorm;
    // Visão livre total do céu e do horizonte em qualquer direção (-81° olhando para o céu até +81° de cima)
    input.camPitch = Math.max(-1.42, Math.min(1.42, input.camPitch + dyNorm));
    if (player.inCar && player.firstPersonCar) {
      input.interiorYaw -= dxNorm * 1.05;
      input.interiorPitch = Math.max(-0.85, Math.min(0.85, input.interiorPitch - dyNorm * 1.07));
    }
  }

  canvas.addEventListener('touchmove', (e) => {
    if (gameMode !== 'loading') e.preventDefault();
    if (e.targetTouches.length === 2 && pinchStartDist > 10) {
      const curDist = Math.hypot(
        e.targetTouches[0].clientX - e.targetTouches[1].clientX,
        e.targetTouches[0].clientY - e.targetTouches[1].clientY
      );
      const delta = (pinchStartDist - curDist) * 0.025;
      input.camZoomOffset = Math.max(-4.15, Math.min(8.5, pinchStartZoom + delta));
      return;
    }
    if (camTouchId === null && e.targetTouches.length === 1) {
      const t0 = e.targetTouches[0];
      camTouchId = t0.identifier;
      lastCamPos.x = t0.clientX;
      lastCamPos.y = t0.clientY;
      return;
    }
    for (const t of e.changedTouches) {
      if (t.identifier === camTouchId) {
        const dx = t.clientX - lastCamPos.x;
        const dy = t.clientY - lastCamPos.y;
        lastCamPos.x = t.clientX;
        lastCamPos.y = t.clientY;
        const sens = save.camSens || 1.0;
        const yawScale = (!player.inCar && !player.firstPersonFoot) ? 0.0095 : 0.0065;
        applyLookDelta(dx * yawScale * sens, dy * 0.0048 * sens, true);
      }
    }
  }, { passive: false });

  function releaseCamTouch(e) {
    if (e.targetTouches && e.targetTouches.length < 2) pinchStartDist = 0;
    if (e.changedTouches) {
      for (const t of e.changedTouches) {
        if (t.identifier === camTouchId) camTouchId = null;
      }
    } else {
      camTouchId = null;
    }
  }
  canvas.addEventListener('touchend', releaseCamTouch, { passive: false });
  canvas.addEventListener('touchcancel', releaseCamTouch, { passive: false });
  window.addEventListener('touchcancel', () => { camTouchId = null; pinchStartDist = 0; });

  // Suporte a arraste com mouse (PC / Emulador / DeX)
  let mouseDragging = false;
  let lastMousePos = { x: 0, y: 0 };
  canvas.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    mouseDragging = true;
    lastMousePos.x = e.clientX;
    lastMousePos.y = e.clientY;
  });
  window.addEventListener('mousemove', (e) => {
    if (!mouseDragging) return;
    const dx = e.clientX - lastMousePos.x;
    const dy = e.clientY - lastMousePos.y;
    lastMousePos.x = e.clientX;
    lastMousePos.y = e.clientY;
    const sens = save.camSens || 1.0;
    const yawScale = (!player.inCar && !player.firstPersonFoot) ? 0.0095 : 0.0065;
    applyLookDelta(dx * yawScale * sens, dy * 0.0048 * sens, true);
  });
  window.addEventListener('mouseup', () => { mouseDragging = false; });
  canvas.addEventListener('wheel', (e) => {
    input.camZoomOffset = Math.max(-2.55, Math.min(7.5, input.camZoomOffset + e.deltaY * 0.004));
  }, { passive: true });

  el('btnSprint').addEventListener('touchstart', (e) => {
    e.preventDefault(); input.sprint = !input.sprint;
    ui.btnSprint.classList.toggle('active', input.sprint);
  });
  el('btnJump').addEventListener('touchstart', (e) => { e.preventDefault(); input.jumpPressed = true; });

  function bindHold(btnId, key) {
    const b = el(btnId);
    const activeTouches = new Set();
    b.addEventListener('touchstart', (e) => {
      e.preventDefault();
      AudioFX.resume();
      for (const t of e.changedTouches) activeTouches.add(t.identifier);
      input[key] = true;
    }, { passive: false });
    const release = (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) activeTouches.delete(t.identifier);
      if (activeTouches.size === 0) input[key] = false;
    };
    b.addEventListener('touchend', release, { passive: false });
    b.addEventListener('touchcancel', release, { passive: false });
  }
  bindHold('btnLeft', 'left');
  bindHold('btnRight', 'right');
  bindHold('btnGas', 'gas');
  bindHold('btnBrake', 'brake');
  bindHold('btnReverse', 'reverse');
  bindHold('btnDrift', 'drift');
  bindHold('btnNitro', 'nitro');
  bindHold('btnHeliFwd', 'heliFwd');
  bindHold('btnHeliBack', 'heliBack');
  bindHold('btnHeliLeft', 'heliLeft');
  bindHold('btnHeliRight', 'heliRight');
  bindHold('btnHeliUp', 'heliUp');
  bindHold('btnHeliDown', 'heliDown');
  bindHold('btnHeliYawL', 'heliYawL');
  bindHold('btnHeliYawR', 'heliYawR');
  if (el('btnExitHeli')) el('btnExitHeli').onclick = () => exitVehicle();
  if (el('btnHeliLights')) {
    el('btnHeliLights').onclick = () => {
      const c = player.inCar;
      if (!c) return;
      c.lightsOn = !c.lightsOn;
      el('btnHeliLights').classList.toggle('on', c.lightsOn);
      showToast(c.lightsOn ? '💡 Farol de busca ligado' : '💡 Luzes apagadas');
    };
  }
  if (el('btnHeliCam')) {
    el('btnHeliCam').onclick = () => {
      if (!player.inCar) return;
      player.firstPersonCar = !player.firstPersonCar;
      el('btnHeliCam').classList.toggle('on', player.firstPersonCar);
      el('btnHeliCam').title = player.firstPersonCar ? 'Câmera Exterior' : 'Câmera Interior';
      showToast(player.firstPersonCar ? '📷 Câmera do Piloto (Cockpit)' : '📷 Câmera Externa de Voo');
    };
  }
  if (el('btnHeliHover')) {
    el('btnHeliHover').onclick = () => {
      const c = player.inCar;
      if (!c || !c.isHelicopter) return;
      c.autoHover = !c.autoHover;
      el('btnHeliHover').classList.toggle('on', c.autoHover);
      showToast(c.autoHover ? '⚖️ Auto-Hover ATIVADO (Estabilização)' : '⚖️ Auto-Hover DESATIVADO (Manual)');
    };
  }
  const HELIPADS_UNIFIED = [
    // Liberty City
    { city: 'lc', name: 'Aeroporto Francis (LC)', ux: -610, uz: -380, y: -7.56 },
    { city: 'lc', name: 'Heliporto Centro (LC)', ux: 110, uz: -420, y: 12.0 },
    { city: 'lc', name: 'Heliporto Porto/Ponte (LC)', ux: 540, uz: -610, y: 12.1 },
    { city: 'lc', name: 'Heliporto Estádio (LC)', ux: -52, uz: -690, y: 10.0 },
    // Los Santos (coordenadas unificadas = LS + offset)
    { city: 'ls', name: 'Maze Bank Tower (LS)', ux: -75 + LS_HORIZON_OFFSET_X, uz: 818 + LS_HORIZON_OFFSET_Z, y: 315.0 },
    { city: 'ls', name: 'Hospital Central (LS)', ux: 315 + LS_HORIZON_OFFSET_X, uz: 1410 + LS_HORIZON_OFFSET_Z, y: 42.0 },
    { city: 'ls', name: 'Delegacia LSPD (LS)', ux: 448 + LS_HORIZON_OFFSET_X, uz: 985 + LS_HORIZON_OFFSET_Z, y: 40.0 },
    { city: 'ls', name: 'Aeroporto LSIA (LS)', ux: -1150 + LS_HORIZON_OFFSET_X, uz: 2880 + LS_HORIZON_OFFSET_Z, y: 13.94 },
    { city: 'ls', name: 'Del Perro / Praia (LS)', ux: -1480 + LS_HORIZON_OFFSET_X, uz: 710 + LS_HORIZON_OFFSET_Z, y: 12.0 },
    { city: 'ls', name: 'Sandy Shores (LS)', ux: 1770 + LS_HORIZON_OFFSET_X, uz: -3240 + LS_HORIZON_OFFSET_Z, y: 32.0 },
    { city: 'ls', name: 'Paleto Bay (LS)', ux: -475 + LS_HORIZON_OFFSET_X, uz: -5980 + LS_HORIZON_OFFSET_Z, y: 24.0 }
  ];
  function findNearestHelipad(ux, uz) {
    let best = HELIPADS_UNIFIED[0];
    let bestD2 = Infinity;
    for (const h of HELIPADS_UNIFIED) {
      const d2 = (h.ux - ux) * (h.ux - ux) + (h.uz - uz) * (h.uz - uz);
      if (d2 < bestD2) { bestD2 = d2; best = h; }
    }
    return best;
  }
  if (el('btnHeliAutopilot')) {
    el('btnHeliAutopilot').onclick = () => {
      const c = player.inCar;
      if (!c || !c.isHelicopter) return;
      if (c.autopilot) {
        c.autopilot = false;
        c.autopilotPad = null;
        el('btnHeliAutopilot').classList.remove('on');
        showToast('🧭 Piloto Automático DESATIVADO');
        return;
      }
      const refU = gpsRoute.active
        ? toUnifiedCoords(gpsRoute.target.x, gpsRoute.target.z)
        : toUnifiedCoords(c.pos.x, c.pos.z);
      const pad = findNearestHelipad(refU.x, refU.z);
      c.autopilot = true;
      c.autopilotPad = pad;
      c.autoHover = true;
      if (el('btnHeliHover')) el('btnHeliHover').classList.add('on');
      el('btnHeliAutopilot').classList.add('on');
      showToast(`🧭 Piloto Automático: rumo ao ${pad.name}`, 3200);
    };
  }

  ui.btnCarDoors.onclick = () => {
    const c = player.inCar;
    if (!c) return;
    c.doorsOpen = !c.doorsOpen;
    c.doorAutoTimer = 0;
    ui.btnCarDoors.classList.toggle('on', c.doorsOpen);
    showToast(c.doorsOpen ? '🚪 Portas abertas (Luz interna ON)' : '🚪 Portas fechadas');
  };

  if (el('btnCarHood')) {
    el('btnCarHood').onclick = () => {
      const c = player.inCar;
      if (!c || !c.parts || !c.parts.hood) return;
      c.hoodOpen = !c.hoodOpen;
      el('btnCarHood').classList.toggle('on', c.hoodOpen);
      AudioFX.doorLatch();
      showToast(c.hoodOpen ? '🔧 Capô aberto — motor à vista!' : '🔧 Capô fechado');
    };
  }

  ui.btnCarLights.onclick = () => {
    const c = player.inCar;
    if (!c) return;
    c.lightsOn = !c.lightsOn;
    ui.btnCarLights.classList.toggle('on', c.lightsOn);
    showToast(c.lightsOn ? '💡 Faróis acesos' : '💡 Luzes apagadas');
  };

  ui.btnCarCam.onclick = () => {
    player.firstPersonCar = !player.firstPersonCar;
    if (player.firstPersonCar) {
      input.interiorYaw = 0;
      input.interiorPitch = -0.10;
    }
    if (player.inCar && player.mesh) player.mesh.visible = !player.firstPersonCar;
    ui.btnCarCam.classList.toggle('on', player.firstPersonCar);
    showToast(player.firstPersonCar ? '📷 Câmera: Interior 360° (arraste para olhar)' : '📷 Câmera: Externa');
  };

  if (el('btnCarSeat')) {
    el('btnCarSeat').onclick = () => {
      const car = player.inCar;
      if (!car || carAccessAnim.active) return;
      const seats = getVehicleSeats(car);
      const occ = getOccupiedSeatIds(car);
      const curId = player.seat ? player.seat.id : 'driver';
      const avail = seats.filter((s) => s.id === curId || !occ.has(s.id));
      if (avail.length <= 1) {
        showToast('💺 Não há outro assento livre neste veículo!');
        return;
      }
      const curIdx = avail.findIndex((s) => s.id === curId);
      const nextSeat = avail[(curIdx + 1) % avail.length];
      player.seat = nextSeat;
      if (nextSeat.id !== 'driver') {
        car.burnoutActive = false;
      }
      AudioFX.beep(640, 0.06);
      const lbl = nextSeat.id === 'driver'
        ? '🚗 Assento: Motorista'
        : nextSeat.id === 'front_pass'
          ? '💺 Assento: Passageiro (Carona)'
          : '💺 Assento: Banco de Trás';
      showToast(lbl);
    };
  }

  let nearestCar = null;
  let nearestProp = null;

  const carAccessAnim = {
    active: false,
    mode: 'enter', // 'enter' | 'exit'
    car: null,
    seat: null,
    t: 0,
    dur: 1.15,
    startX: 0,
    startY: 0,
    startZ: 0,
    startYaw: 0,
    latchPlayed: false,
    slamPlayed: false
  };

  const carWalkApproach = {
    active: false,
    car: null,
    seat: null,
    waypoints: [],
    wpIdx: 0,
    timeout: 0
  };

  function getVehicleSeats(car) {
    const base = (car.parts && car.parts.driverSeatOffset) ? car.parts.driverSeatOffset : { x: 0.35, y: -0.31, z: -0.22 };
    const dx = base.x;
    const dy = base.y;
    const dz = base.z;
    if (car.isHelicopter) {
      return [
        { id: 'driver', label: 'Piloto', x: dx, y: dy, z: dz, standX: dx + 1.55, standZ: dz - 0.15, doorSide: 1 },
        { id: 'front_pass', label: 'Copiloto', x: -0.38, y: dy, z: dz, standX: -1.95, standZ: dz - 0.15, doorSide: -1 }
      ];
    }
    if (car.type === 'mclaren_mp45') {
      return [
        { id: 'driver', label: 'Piloto F1', x: 0, y: dy, z: dz, standX: 1.38, standZ: dz - 0.05, doorSide: 1 }
      ];
    }
    const sideSign = dx >= 0 ? 1 : -1;
    const isSedan4Doors = car.type === 'lexus_lc_500_wald' || car.type === 'car_gol';
    const seats = [
      { id: 'driver', label: 'Motorista', x: dx, y: dy, z: dz, standX: sideSign * 1.44, standZ: dz - 0.05, doorSide: sideSign },
      { id: 'front_pass', label: 'Passageiro', x: -dx, y: dy, z: dz, standX: -sideSign * 1.44, standZ: dz - 0.05, doorSide: -sideSign }
    ];
    if (isSedan4Doors) {
      seats.push(
        { id: 'rear_left', label: 'Banco Traseiro Esq.', x: dx, y: dy, z: dz - 0.80, standX: sideSign * 1.44, standZ: dz - 0.82, doorSide: sideSign },
        { id: 'rear_right', label: 'Banco Traseiro Dir.', x: -dx, y: dy, z: dz - 0.80, standX: -sideSign * 1.44, standZ: dz - 0.82, doorSide: -sideSign },
        { id: 'rear_mid', label: 'Banco Traseiro Centro', x: 0, y: dy, z: dz - 0.80, standX: -sideSign * 1.44, standZ: dz - 0.82, doorSide: -sideSign }
      );
    }
    return seats;
  }

  function getOccupiedSeatIds(car) {
    const occ = new Set();
    if (player.inCar === car && player.seat && player.seat.id) {
      occ.add(player.seat.id);
    }
    if (jobNpcRef && !jobNpcRef.dead && jobNpcRef.inCar === car && jobNpcRef.seat && jobNpcRef.seat.id) {
      occ.add(jobNpcRef.seat.id);
    }
    if (window.BrasilMP && typeof window.BrasilMP.getRemotePlayers === 'function') {
      const list = window.BrasilMP.getRemotePlayers();
      for (let i = 0; i < list.length; i++) {
        const rp = list[i];
        if (!rp || !rp.inCar) continue;
        const d = Math.hypot((rp.x || 0) - car.pos.x, (rp.z || 0) - car.pos.z);
        if (d < 3.5) occ.add(rp.seatId || 'driver');
      }
    }
    return occ;
  }

  function orderJobNpcBoardCar(car) {
    if (!jobNpcRef || jobNpcRef.dead || !car) return;
    if (jobNpcRef.inCar === car || jobNpcRef.carTarget === car) return;
    const seats = getVehicleSeats(car);
    const occ = getOccupiedSeatIds(car);
    const passSeat = seats.find((s) => s.id !== 'driver' && !occ.has(s.id));
    if (!passSeat) return;
    jobNpcRef.carTarget = car;
    jobNpcRef.carSeatTarget = passSeat;
    jobNpcRef.carAnim = null;
    jobNpcRef.followingPlayer = true;
    jobNpcRef.summoned = false;
  }

  function orderJobNpcExitCar() {
    if (!jobNpcRef || !jobNpcRef.inCar) return;
    const car = jobNpcRef.inCar;
    const seat = jobNpcRef.seat || getVehicleSeats(car)[1] || getVehicleSeats(car)[0];
    const standPos = localCarToWorld(car, seat.standX, seat.standZ);
    const gy = getWalkableGround(standPos.x, standPos.z, car.pos.y, 3.0) ?? getGroundHeight(standPos.x, standPos.z) ?? car.pos.y;
    jobNpcRef.inCar = null;
    jobNpcRef.seat = null;
    jobNpcRef.carTarget = null;
    jobNpcRef.carSeatTarget = null;
    jobNpcRef.carAnim = null;
    jobNpcRef.velY = 0;
    jobNpcRef.pos.set(standPos.x, gy + 0.05, standPos.z);
    if (jobNpcRef.mesh) {
      jobNpcRef.mesh.visible = true;
      jobNpcRef.mesh.scale.setScalar(1.0);
      jobNpcRef.mesh.quaternion.set(0, 0, 0, 1);
      jobNpcRef.mesh.rotation.set(0, car.yaw || 0, 0);
      jobNpcRef.mesh.position.copy(jobNpcRef.pos);
    }
    jobNpcRef.followingPlayer = true;
  }

  function chooseSeatForPlayer(car) {
    const seats = getVehicleSeats(car);
    const occ = getOccupiedSeatIds(car);
    const free = seats.filter((s) => !occ.has(s.id));
    if (!free.length) return null;

    // Se não houver ninguém dentro do carro, entra por padrão como motorista
    if (occ.size === 0) {
      const drv = free.find((s) => s.id === 'driver');
      if (drv) return drv;
    }

    const dx = player.pos.x - car.pos.x;
    const dz = player.pos.z - car.pos.z;
    const cosY = Math.cos(car.yaw), sinY = Math.sin(car.yaw);
    const lx = dx * cosY - dz * sinY;
    const lz = dx * sinY + dz * cosY;
    const base = seats[0];
    const sideSign = base.doorSide;
    const onDriverSide = (lx * sideSign) >= -0.06;
    const nearRear = seats.length > 2 && lz < (base.z - 0.36);

    const priority = [];
    if (nearRear) {
      priority.push(onDriverSide ? 'rear_left' : 'rear_right', 'rear_mid', onDriverSide ? 'rear_right' : 'rear_left', onDriverSide ? 'driver' : 'front_pass', onDriverSide ? 'front_pass' : 'driver');
    } else if (!onDriverSide) {
      priority.push('front_pass', 'rear_right', 'rear_mid', 'rear_left', 'driver');
    } else {
      priority.push('driver', 'front_pass', 'rear_left', 'rear_right', 'rear_mid');
    }
    for (const pid of priority) {
      const found = free.find((s) => s.id === pid);
      if (found) return found;
    }
    return free[0];
  }

  function localCarToWorld(car, lx, lz) {
    const sinY = Math.sin(car.yaw), cosY = Math.cos(car.yaw);
    const wx = car.pos.x + lx * cosY + lz * sinY;
    const wz = car.pos.z - lx * sinY + lz * cosY;
    return { x: wx, z: wz };
  }

  function buildCarApproachWaypoints(car, seat) {
    const dx = player.pos.x - car.pos.x;
    const dz = player.pos.z - car.pos.z;
    const cosY = Math.cos(car.yaw), sinY = Math.sin(car.yaw);
    const lx = dx * cosY - dz * sinY;
    const lz = dx * sinY + dz * cosY;
    const targetSide = seat.doorSide;
    const pts = [];
    const safeW = 1.52;
    const safeL = 2.68;

    // Se estiver do lado oposto ou atrás/na frente da caixa do carro, contorna pela extremidade mais próxima
    if (lx * targetSide < 0.30) {
      const curSide = lx >= 0 ? 1 : -1;
      const goFront = lz >= -0.2;
      const endZ = goFront ? safeL : -safeL;
      if (Math.abs(lz) < safeL - 0.15) {
        pts.push(localCarToWorld(car, curSide * safeW, endZ));
      }
      pts.push(localCarToWorld(car, targetSide * safeW, endZ));
    }
    pts.push(localCarToWorld(car, seat.standX, seat.standZ));
    return pts;
  }

  function beginCarEnterAnimation(car, seat) {
    if (carAccessAnim.active) return;
    carWalkApproach.active = false;
    player.inCar = car;
    player.seat = seat;
    setSpin360Mode(false);
    if (ui.btnSpinPlayer) ui.btnSpinPlayer.classList.add('hidden');
    if (ui.btnFrontCam) ui.btnFrontCam.classList.add('hidden');
    if (player.mesh) player.mesh.visible = true;

    car.doorsOpen = false;
    if (!Number.isFinite(car.doorAngle)) car.doorAngle = 0;
    car.doorAutoTimer = 0;
    if (!Number.isFinite(seat.x)) seat.x = (car.parts && car.parts.driverSeatOffset) ? car.parts.driverSeatOffset.x : 0.36;
    if (!Number.isFinite(seat.y)) seat.y = (car.parts && car.parts.driverSeatOffset) ? car.parts.driverSeatOffset.y : 0.14;
    if (!Number.isFinite(seat.z)) seat.z = (car.parts && car.parts.driverSeatOffset) ? car.parts.driverSeatOffset.z : -0.05;
    if (!Number.isFinite(seat.doorSide)) seat.doorSide = seat.x >= 0 ? 1 : -1;
    if (!Number.isFinite(seat.standX)) seat.standX = seat.doorSide * 1.32;
    if (!Number.isFinite(seat.standZ)) seat.standZ = seat.z;
    const isDrvSide = seat.doorSide === (car.parts && car.parts.driverSeatOffset ? (car.parts.driverSeatOffset.x >= 0 ? 1 : -1) : 1);
    const useLeft = (car.parts && car.parts.driverIsLeftNode !== false) ? isDrvSide : !isDrvSide;
    if (useLeft) car.leftDoorAnimAngle = 0;
    else car.rightDoorAnimAngle = 0;

    carAccessAnim.active = true;
    carAccessAnim.mode = 'enter';
    carAccessAnim.car = car;
    carAccessAnim.seat = seat;
    carAccessAnim.t = 0;
    carAccessAnim.dur = 1.05;
    carAccessAnim.startX = player.pos.x;
    carAccessAnim.startY = player.pos.y;
    carAccessAnim.startZ = player.pos.z;
    carAccessAnim.startYaw = player.mesh ? player.mesh.rotation.y : (player.yaw + Math.PI);
    carAccessAnim.latchPlayed = false;
    carAccessAnim.slamPlayed = false;

    ui.footControls.classList.add('hidden');
    if (car.isHelicopter) {
      if (ui.carControls) ui.carControls.classList.add('hidden');
      if (ui.heliControls) ui.heliControls.classList.remove('hidden');
      if (ui.heliTelemetryBadge) ui.heliTelemetryBadge.classList.remove('hidden');
      if (ui.speedBox) ui.speedBox.classList.add('hidden');
      car.engineOn = true;
      if (el('btnHeliLights')) el('btnHeliLights').classList.toggle('on', car.lightsOn);
      if (el('btnHeliCam')) el('btnHeliCam').classList.toggle('on', player.firstPersonCar);
      if (el('btnHeliHover')) el('btnHeliHover').classList.toggle('on', car.autoHover !== false);
      if (el('btnHeliAutopilot')) el('btnHeliAutopilot').classList.toggle('on', !!car.autopilot);
    } else {
      ui.carControls.classList.remove('hidden');
      if (ui.heliControls) ui.heliControls.classList.add('hidden');
      if (ui.heliTelemetryBadge) ui.heliTelemetryBadge.classList.add('hidden');
      ui.speedBox.classList.remove('hidden');
    }
    ui.btnCarLights.classList.toggle('on', car.lightsOn);
    ui.btnCarDoors.classList.remove('on');
    if (el('btnCarHood')) {
      const hasHood = !!(car.parts && car.parts.hood);
      el('btnCarHood').classList.toggle('hidden', !hasHood);
      el('btnCarHood').classList.toggle('on', !!car.hoodOpen);
    }
    ui.btnCarCam.classList.toggle('on', player.firstPersonCar);
    input.camYaw = car.forwardSign > 0 ? (car.yaw + Math.PI) : car.yaw;
    if (car.isHelicopter) {
      GtaRadio.stop(true);
    } else if (save.radioStation > 0 && soundEnabled && (!seat || seat.id === 'driver')) {
      GtaRadio.start();
      GtaRadio.showBanner();
    }
    vibrate(30);
    showToast(seat.id === 'driver' ? `Entrando em: ${car.name}` : `🪑 Entrando como ${seat.label} • ${car.name}`);
    if (jobNpcRef && !jobNpcRef.dead && (jobNpcRef.followingPlayer || jobNpcRef.summoned || jobNpcRef.pos.distanceTo(car.pos) < 14)) {
      if (jobNpcRef.followingPlayer || jobNpcRef.summoned) {
        orderJobNpcBoardCar(car);
      }
    }
  }

  function hijackTrafficCar(tc) {
    if (!tc || !tc.mesh) return;
    const idx = trafficCars.indexOf(tc);
    if (idx >= 0) trafficCars.splice(idx, 1);

    // Remove motorista antigo do assento e joga NPC motorista assustado para fora do carro (estilo GTA V!)
    if (tc.driverMesh && tc.driverMesh.parent) {
      tc.driverMesh.parent.remove(tc.driverMesh);
      tc.driverMesh = null;
    }
    const leftX = Math.cos(tc.yaw || 0);
    const leftZ = -Math.sin(tc.yaw || 0);
    const exX = tc.pos.x + leftX * 1.65;
    const exZ = tc.pos.z + leftZ * 1.65;
    if (typeof spawnNPC === 'function' && citizenTemplates && citizenTemplates.length > 0) {
      try {
        const drvNpc = spawnNPC(exX, tc.pos.y, exZ, false);
        if (drvNpc) {
          drvNpc.knockTimer = 1.05;
          drvNpc.aiState = 'flee';
          drvNpc.aiTimer = 10.0;
          if (drvNpc.vel) drvNpc.vel.set(leftX * 3.4, 0, leftZ * 3.4);
        }
      } catch (_) {}
    }

    // Mapeia rodas e nome amigável do carro oficial GTA V roubado
    const rawName = (tc.name || 'Carro Urbano').replace(/^GTA5_/i, '');
    const niceNames = {
      Taxi: 'Táxi Los Santos (GTA V)',
      Premier: 'Declasse Premier (GTA V)',
      Baller: 'Gallivanter Baller SUV (GTA V)',
      Futo: 'Karin Futo Street (GTA V)',
      Burrito3: 'Declasse Burrito Van (GTA V)',
      Ambulance: 'Ambulância LSFD (GTA V)',
      Firetruk: 'Bombeiros LSFD (GTA V)',
      Bus: 'Ônibus LS Transit (GTA V)',
      Police: 'Viatura LSPD Cruiser (GTA V)',
      Police3: 'Viatura LSPD Interceptor (GTA V)',
      Dominator: 'Vapid Dominator (GTA V)',
      Sultan: 'Karin Sultan (GTA V)',
      Comet2: 'Pfister Comet (GTA V)',
      Granger: 'Declasse Granger SUV (GTA V)',
      Sandking: 'Vapid Sandking XL (GTA V)',
      Blista: 'Dinka Blista (GTA V)',
      Coquette: 'Invetero Coquette (GTA V)',
      Akuma: 'Dinka Akuma Moto (GTA V)',
      Adder: 'Truffade Adder (GTA V)',
      Entityxf: 'Överflöd Entity XF (GTA V)',
      Cheetah: 'Grotti Cheetah (GTA V)',
      Infernus: 'Pegassi Infernus (GTA V)',
      Vacca: 'Pegassi Vacca (GTA V)',
      Banshee: 'Bravado Banshee (GTA V)',
      Buffalo2: 'Bravado Buffalo S (GTA V)',
      Bati: 'Pegassi Bati 801 (GTA V)',
      Sanchez: 'Maibatsu Sanchez (GTA V)'
    };
    const label = niceNames[rawName] || `${rawName} (GTA V)`;
    const parts = setupCarHierarchy(tc.mesh, true);
    const topKmhVal = tc.isHeavy ? 185 : (rawName === 'Futo' || rawName === 'Sultan' || rawName === 'Dominator' ? 255 : (['Adder', 'Entityxf', 'Cheetah', 'Infernus', 'Vacca', 'Comet2', 'Coquette', 'Banshee'].includes(rawName) ? 325 : 220));
    const accelVal = tc.isHeavy ? 19.5 : (topKmhVal >= 300 ? 31.0 : 24.5);

    const stolenCar = {
      type: 'gta5_stolen_' + rawName.toLowerCase(),
      name: label,
      isStolenTraffic: true,
      isTraffic: false,
      apexPhysics: false,
      forwardSign: 1,
      mesh: tc.mesh,
      parts,
      pos: tc.mesh.position,
      vel: new THREE.Vector3(0, 0, 0),
      velY: 0,
      yaw: tc.yaw || 0,
      speed: 0,
      steerAngle: 0,
      roll: 0,
      pitch: 0,
      rollVel: 0,
      pitchVel: 0,
      angVel: 0,
      grounded: true,
      hp: typeof tc.hp === 'number' ? tc.hp : 100,
      broken: false,
      nitro: 100,
      nitroActive: false,
      doorsOpen: false,
      doorAngle: 0,
      doorAutoTimer: 0,
      leftDoorAnimAngle: 0,
      rightDoorAnimAngle: 0,
      hoodOpen: false,
      hoodAngle: 0,
      lightsOn: true,
      sirenOn: false,
      reverseHoldTimer: 0,
      inReverseGear: false,
      mass: tc.mass || (tc.isHeavy ? 2.1 : 1.4),
      topKmh: topKmhVal,
      maxTopSpeedMs: topKmhVal / 3.6,
      baseTopSpeedMs: topKmhVal / 3.6,
      accelPower: accelVal,
      baseAccelPower: accelVal,
      turnRate: 1.94,
      wheelSteerMax: 0.34,
      soundProfile: 'v8_muscle',
      radius: tc.radius || 1.6,
      burning: Boolean(tc.burning),
      exploded: Boolean(tc.exploded),
      _deformMeshes: tc._deformMeshes || null,
      _detachParts: tc._detachParts || null
    };
    vehicles.push(stolenCar);

    if (window.BrasilGTA5Audio && window.BrasilGTA5Audio.playSfx) {
      window.BrasilGTA5Audio.playSfx('door', 0.65, 1.0);
    }
    // Roubo de carro só aciona a polícia se houver policial/viatura perto (< 38m) — fim de perseguição por qualquer coisa!
    let copSawCrime = false;
    for (const n of npcs) {
      if (n && !n.dead && n.isCopNpc && Math.hypot(n.pos.x - stolenCar.pos.x, n.pos.z - stolenCar.pos.z) < 38) {
        copSawCrime = true;
        break;
      }
    }
    if (!copSawCrime) {
      for (const other of trafficCars) {
        if (other && /Police/i.test(other.name || '') && Math.hypot(other.pos.x - stolenCar.pos.x, other.pos.z - stolenCar.pos.z) < 42) {
          copSawCrime = true;
          break;
        }
      }
    }
    if (copSawCrime) {
      if (typeof addWantedStars === 'function') {
        addWantedStars(1);
      } else {
        player.wanted = Math.min(5, (player.wanted || 0) + 1);
        player.wantedTimer = 18;
      }
      showToast(`🚗 Carro roubado: ${label}! (Polícia avistou!)`, 2400);
    } else {
      showToast(`🚗 Carro roubado: ${label}!`, 2200);
    }
    // Carjacking realista GTA V: puxa o motorista para fora do carro na lateral esquerda (foge em pânico ou revida!)
    try {
      const drvSideX = Math.cos(stolenCar.yaw || 0) * 1.55;
      const drvSideZ = -Math.sin(stolenCar.yaw || 0) * 1.55;
      const ejX = stolenCar.pos.x + drvSideX;
      const ejZ = stolenCar.pos.z + drvSideZ;
      const ejY = getWalkableGround(ejX, ejZ, stolenCar.pos.y) ?? stolenCar.pos.y;
      const candNpc = npcs.find((n) => n && !n.dead && !n.isJobNpc && !n.isCopNpc && Math.hypot(n.pos.x - stolenCar.pos.x, n.pos.z - stolenCar.pos.z) > 32);
      if (candNpc) {
        candNpc.pos.set(ejX, ejY, ejZ);
        candNpc.yaw = Math.atan2(-(stolenCar.pos.x - ejX), -(stolenCar.pos.z - ejZ));
        if (candNpc.mesh) { candNpc.mesh.position.copy(candNpc.pos); candNpc.mesh.visible = true; }
        if (window.BrasilMixamo && window.BrasilMixamo.triggerHitReact) window.BrasilMixamo.triggerHitReact(candNpc, 0.55, true);
        if (Math.random() < 0.30) {
          candNpc.hostileToPlayer = true;
          candNpc.aiState = 'walk';
          showToast('😡 Motorista puxado para fora quer briga!', 1800);
        } else {
          candNpc.hostileToPlayer = false;
          candNpc.aiState = 'panic_flee';
          candNpc.panicTimer = 7.5;
          candNpc.aiTimer = 7.5;
        }
      }
    } catch (_) {}
    const drvOff = parts.driverSeatOffset || { x: 0.36, y: 0.14, z: -0.05 };
    const drvSide = drvOff.x >= 0 ? 1 : -1;
    const seat = chooseSeatForPlayer(stolenCar) || {
      id: 'driver', label: 'Motorista',
      x: drvOff.x, y: drvOff.y, z: drvOff.z,
      doorSide: drvSide, standX: drvSide * 1.32, standZ: drvOff.z
    };
    beginCarEnterAnimation(stolenCar, seat);
  }

  function enterVehicle(car) {
    if (!car || carAccessAnim.active || player.inCar) return;
    // Carjacking estilo GTA V: qualquer carro NPC do tráfego pode ser roubado!
    if (car.isTraffic) {
      hijackTrafficCar(car);
      return;
    }
    const owned = Array.isArray(save.ownedVehicles) ? save.ownedVehicles : ['gta5_adder', 'car_gol'];
    if (car.isJobNpcCar || (!car.isStolenTraffic && !owned.includes(car.type))) {
      AudioFX.beep(200, 0.12);
      vibrate(30);
      showToast('🔒 Veículo trancado! Este carro não pertence a você.', 2800);
      return;
    }
    if (carWalkApproach.active && carWalkApproach.car === car) {
      carWalkApproach.active = false;
      showToast('Entrada cancelada');
      return;
    }
    const seat = chooseSeatForPlayer(car);
    if (!seat) {
      const cap = getVehicleSeats(car).length;
      showToast(`🚫 Veículo lotado (${cap}/${cap})!`);
      return;
    }
    const doorPos = localCarToWorld(car, seat.standX, seat.standZ);
    const distToDoor = Math.hypot(doorPos.x - player.pos.x, doorPos.z - player.pos.z);
    if (distToDoor <= 0.45) {
      beginCarEnterAnimation(car, seat);
      return;
    }
    carWalkApproach.active = true;
    carWalkApproach.car = car;
    carWalkApproach.seat = seat;
    carWalkApproach.waypoints = buildCarApproachWaypoints(car, seat);
    carWalkApproach.wpIdx = 0;
    carWalkApproach.timeout = 6.5;
  }

  function exitVehicle() {
    const car = player.inCar;
    if (!car || carAccessAnim.active) return;
    if (car.isHelicopter) {
      const groundUnder = getGroundHeight(car.pos.x, car.pos.z, car.pos.y) ?? 0;
      const heliAlt = car.pos.y - groundUnder;
      const isSkyJump = !car.grounded && heliAlt > 12.0;
      if (!car.grounded && heliAlt > 3.2 && !isSkyJump) {
        showToast('🚁 Pouse o helicóptero ou suba acima de 12m para saltar de paraquedas!');
        return;
      }
      car.engineOn = false;
      car.autopilot = false;
      car.autopilotPad = null;
      if (el('btnHeliAutopilot')) el('btnHeliAutopilot').classList.remove('on');
      _lsFastFlyingLatch = false;
      car.doorsOpen = false;
      car.doorAutoTimer = 0;
      car.burnoutActive = false;
      car.speed = 0;
      car.vel.set(0, 0, 0);
      car.velY = 0;
      GtaRadio.stop(true);
      player.firstPersonCar = false;
      ui.screenFx.classList.remove('nitro-active');
      AudioFX.updateEngine(false, 0);

      // Saída imediata e blindada do helicóptero (pousado OU salto de paraquedas em voo > 12m!)
      carAccessAnim.active = false;
      carAccessAnim.car = null;
      player.inCar = null;
      player.seat = null;
      const hx = Number.isFinite(car.pos.x) ? car.pos.x : 0;
      const hy = Number.isFinite(car.pos.y) ? car.pos.y : 25;
      const hz = Number.isFinite(car.pos.z) ? car.pos.z : 0;
      if (activeMapMode === 'ls' && window.BrasilLosSantos) {
        try {
          window.BrasilLosSantos.setPlayerAnchor(hx, hz, true, false);
          window.BrasilLosSantos.updateStreaming(hx, hz, true, false);
        } catch (e) {}
      }
      const sinY = Math.sin(car.yaw || 0), cosY = Math.cos(car.yaw || 0);
      const sx = hx + (isSkyJump ? 3.2 : 2.25) * cosY;
      const sz = hz - (isSkyJump ? 3.2 : 2.25) * sinY;
      if (isSkyJump) {
        player.pos.set(sx, hy, sz);
        player.velX = 0; player.velZ = 0; player.velY = -6.2;
        player.grounded = false;
        player.airTime = 0.2;
        player.fallIntensity = 0;
        player.fallStartY = hy;
        showToast('🪂 Salto livre! Toque em ABRIR PARAQUEDAS!');
      } else {
        const syRaw = getWalkableGround(sx, sz, hy, 2.5);
        const sy = Number.isFinite(syRaw) ? syRaw : hy;
        player.pos.set(sx, sy + 0.08, sz);
        player.velX = 0; player.velZ = 0; player.velY = 0;
        player.grounded = true;
        player.airTime = 0;
        player.fallIntensity = 0;
        player.fallStartY = player.pos.y;
      }
      player.yaw = (car.yaw || 0) + Math.PI;
      if (player.mesh) {
        player.mesh.visible = true;
        player.mesh.scale.setScalar(1.0);
        player.mesh.position.copy(player.pos);
        player.mesh.rotation.set(0, player.yaw + Math.PI, 0);
      }
      camFollowInit = false;
      if (jobNpcRef && jobNpcRef.inCar === car) {
        setTimeout(orderJobNpcExitCar, 250);
      }
      ui.carControls.classList.add('hidden');
      if (ui.heliControls) ui.heliControls.classList.add('hidden');
      if (ui.heliTelemetryBadge) ui.heliTelemetryBadge.classList.add('hidden');
      ui.footControls.classList.remove('hidden');
      ui.speedBox.classList.add('hidden');
      if (ui.btnSpinPlayer) ui.btnSpinPlayer.classList.remove('hidden');
      if (ui.btnFrontCam) ui.btnFrontCam.classList.remove('hidden');
      AudioFX.doorSlam();
      vibrate(25);
      return;
    }
    const exitSpd = Math.abs(car.speed || 0);
    const carMoveVel = car.vel ? car.vel.clone() : new THREE.Vector3();
    GtaRadio.stop(true);
    player.firstPersonCar = false;
    ui.screenFx.classList.remove('nitro-active');
    AudioFX.updateEngine(false, 0);

    // Pular de veículo em movimento rápido (> 22 km/h): salta para fora fazendo Running Dive Roll realista no asfalto!
    if (exitSpd > 6.2 && !player._vehicleEjectedAir) {
      car.doorsOpen = true;
      car.doorAutoTimer = 2.4;
      car.burnoutActive = false;
      carAccessAnim.active = false;
      carAccessAnim.car = null;
      player.inCar = null;
      player.seat = null;
      const sinY = Math.sin(car.yaw || 0), cosY = Math.cos(car.yaw || 0);
      const sx = car.pos.x + 1.55 * cosY;
      const sz = car.pos.z - 1.55 * sinY;
      const sy = getWalkableGround(sx, sz, car.pos.y, 2.5) ?? car.pos.y;
      player.pos.set(sx, sy + 0.15, sz);
      player.velX = carMoveVel.x * 0.58 + cosY * 2.4;
      player.velZ = carMoveVel.z * 0.58 - sinY * 2.4;
      player.velY = 1.6;
      player.grounded = false;
      player.yaw = Math.atan2(-player.velX, -player.velZ);
      if (player.mesh) {
        player.mesh.visible = true;
        player.mesh.scale.setScalar(1.0);
        player.mesh.position.copy(player.pos);
        player.mesh.rotation.set(0, player.yaw + Math.PI, 0);
      }
      if (window.BrasilMixamo && window.BrasilMixamo.triggerDiveRoll) {
        window.BrasilMixamo.triggerDiveRoll(player);
      }
      ui.carControls.classList.add('hidden');
      if (ui.heliControls) ui.heliControls.classList.add('hidden');
      if (ui.heliTelemetryBadge) ui.heliTelemetryBadge.classList.add('hidden');
      ui.footControls.classList.remove('hidden');
      ui.speedBox.classList.add('hidden');
      if (ui.btnSpinPlayer) ui.btnSpinPlayer.classList.remove('hidden');
      if (ui.btnFrontCam) ui.btnFrontCam.classList.remove('hidden');
      vibrate(45);
      showToast('🏃 Saltou do veículo em movimento!', 1600);
      return;
    }

    car.doorsOpen = false;
    if (!Number.isFinite(car.doorAngle)) car.doorAngle = 0;
    car.doorAutoTimer = 0;
    car.burnoutActive = false;
    car.speed = 0;
    car.vel.set(0, 0, 0);

    carAccessAnim.active = true;
    carAccessAnim.mode = 'exit';
    carAccessAnim.car = car;
    const defSeat = getVehicleSeats(car)[0];
    carAccessAnim.seat = (player.seat && Number.isFinite(player.seat.x) && Number.isFinite(player.seat.y) && Number.isFinite(player.seat.z))
      ? player.seat
      : defSeat;
    carAccessAnim.t = 0;
    carAccessAnim.dur = 1.08;
    carAccessAnim.latchPlayed = true;
    carAccessAnim.slamPlayed = false;
    AudioFX.doorLatch();
    if (jobNpcRef && jobNpcRef.inCar === car) {
      setTimeout(orderJobNpcExitCar, 450);
    }

    ui.carControls.classList.add('hidden');
    if (ui.heliControls) ui.heliControls.classList.add('hidden');
    if (ui.heliTelemetryBadge) ui.heliTelemetryBadge.classList.add('hidden');
    ui.footControls.classList.remove('hidden');
    ui.speedBox.classList.add('hidden');
    if (ui.btnSpinPlayer) ui.btnSpinPlayer.classList.remove('hidden');
    if (ui.btnFrontCam) ui.btnFrontCam.classList.remove('hidden');
    vibrate(25);
  }

  function parkVehicle(car) {
    if (!car || player.inCar === car) return false;
    if (jobNpcRef && jobNpcRef.inCar === car && typeof exitJobNpcFromCar === 'function') {
      exitJobNpcFromCar();
    }
    if (car.mesh && car.mesh.parent) car.mesh.parent.remove(car.mesh);
    const idx = vehicles.indexOf(car);
    if (idx >= 0) vehicles.splice(idx, 1);
    if (nearestCar === car) nearestCar = null;
    if (ui.btnEnterCar) ui.btnEnterCar.classList.add('hidden');
    if (ui.btnParkCar) ui.btnParkCar.classList.add('hidden');
    AudioFX.beep(480, 0.09);
    showToast(`🅿️ ${car.name || car.type} estacionado! Peça no celular quando quiser usar.`, 3000);
    if (window.BrasilWorldContent && window.BrasilWorldContent.renderPhoneGarage) {
      window.BrasilWorldContent.renderPhoneGarage();
    }
    return true;
  }

  el('btnEnterCar').onclick = () => { if (nearestCar && !player.inCar) enterVehicle(nearestCar); };
  if (el('btnParkCar')) el('btnParkCar').onclick = () => { if (nearestCar && !player.inCar) parkVehicle(nearestCar); };
  el('btnExitCar').onclick = exitVehicle;

  function setJobNpcUndressed(npc, undressed) {
    if (!npc || !npc.mesh) return;
    npc.undressed = Boolean(undressed);
    npc.mesh.traverse((o) => {
      if (!o.isMesh) return;
      const matNames = (Array.isArray(o.material) ? o.material : [o.material]).map((m) => (m && m.name) || '').join(' ').toLowerCase();
      if (/24_kokobarelegs/.test(matNames)) {
        o.visible = npc.undressed;
      } else if (/skirt|shirt|lace_arms|lacearms|braceles|necklace|boots|panty|hairband/.test(matNames)) {
        o.visible = !npc.undressed;
      }
    });
  }

  const mutualAnim = { active: false, t: 0, dur: 4.2, npc: null };
  function startMutualJobAnimation(npc) {
    if (!npc || !npc.mesh || player.inCar) return;
    mutualAnim.active = true;
    mutualAnim.t = 0;
    mutualAnim.npc = npc;
    npc.followingPlayer = false;
    npc.summoned = false;
    // Alinha frente a frente a 0.52m
    const dirX = -Math.sin(player.yaw);
    const dirZ = -Math.cos(player.yaw);
    npc.pos.x = player.pos.x + dirX * 0.52;
    npc.pos.z = player.pos.z + dirZ * 0.52;
    npc.pos.y = player.pos.y;
    npc.yaw = player.yaw + Math.PI;
    npc.mesh.position.copy(npc.pos);
    npc.mesh.rotation.y = npc.yaw;
  }

  function applyMutualPoseToChar(ch, phase, isNpc) {
    if (!ch || !ch.bones || !ch.boneInitQ) return;
    const findB = (re) => {
      const k = Object.keys(ch.bones).find((n) => re.test(n));
      return k ? { b: ch.bones[k], q0: ch.boneInitQ[k] } : null;
    };
    const spine = findB(/spine1|spine2/i);
    const armL = findB(/leftarm|l_arm|upperarm.*l/i);
    const armR = findB(/rightarm|r_arm|upperarm.*r/i);
    const foreL = findB(/leftforearm|l_forearm/i);
    const foreR = findB(/rightforearm|r_forearm/i);
    const head = findB(/head/i);
    const sway = Math.sin(phase * 3.6);
    const pulse = 0.5 - 0.5 * Math.cos(Math.min(1, phase / 0.8) * Math.PI);
    const setOff = (item, rx, ry, rz) => {
      if (!item || !item.b || !item.q0) return;
      const e = new THREE.Euler(rx * pulse, ry * pulse, rz * pulse, 'XYZ');
      const dq = new THREE.Quaternion().setFromEuler(e);
      item.b.quaternion.copy(item.q0).multiply(dq);
    };
    setOff(spine, isNpc ? 0.14 : 0.10, sway * 0.08, sway * 0.05);
    setOff(head, isNpc ? -0.10 : 0.08, -sway * 0.10, 0);
    setOff(armL, -0.78, 0.35, -0.42);
    setOff(armR, -0.78, -0.35, 0.42);
    setOff(foreL, -0.55, 0, -0.45);
    setOff(foreR, -0.55, 0, 0.45);
  }

  function updateMutualJobAnimation(dt) {
    if (!mutualAnim.active) return false;
    mutualAnim.t += dt;
    const npc = mutualAnim.npc;
    if (!npc || npc.dead || mutualAnim.t >= mutualAnim.dur) {
      mutualAnim.active = false;
      mutualAnim.npc = null;
      return false;
    }
    applyMutualPoseToChar(player, mutualAnim.t, false);
    applyMutualPoseToChar(npc, mutualAnim.t, true);
    if (Math.random() < 0.08) vibrate(15);
    return true;
  }

  let activeJobGirlNpc = null;
  let lastJobTalkMs = 0;

  function addJobAffinity(pts) {
    save.jobAffinity = Math.max(0, Math.min(100, (save.jobAffinity || 0) + pts));
    persistSave();
  }

  function openJobGirlModal(npc) {
    activeJobGirlNpc = npc || jobNpcRef;
    const aff = Math.round(save.jobAffinity || 0);
    if (el('jobAffinityVal')) el('jobAffinityVal').textContent = String(aff);

    const quickBtn = el('btnJobQuick');
    if (quickBtn) {
      if (aff < 40) {
        quickBtn.textContent = `🔒 Programa Rápido (Requer 40+ Afinidade • Atual: ${aff})`;
        quickBtn.style.opacity = '0.6';
      } else {
        quickBtn.textContent = '💋 Programa Rápido (+100% HP/Stam) — R$ 500';
        quickBtn.style.opacity = '1';
      }
    }

    const stripBtn = el('btnJobStrip');
    if (stripBtn && activeJobGirlNpc) {
      if (aff < 70) {
        stripBtn.textContent = `🔒 Remover Roupa (Requer 70+ Afinidade • Atual: ${aff})`;
        stripBtn.style.opacity = '0.6';
      } else {
        stripBtn.style.opacity = '1';
        if (activeJobGirlNpc.undressed) {
          stripBtn.textContent = '👗 Colocar Roupa de Volta (Grátis)';
        } else if (activeJobGirlNpc.stripPaid) {
          stripBtn.textContent = '👙 Remover Roupa (Já Pago)';
        } else {
          stripBtn.textContent = '👙 Remover Roupa (Lingerie) — R$ 800';
        }
      }
    }

    const vipBtn = el('btnJobVip');
    if (vipBtn) {
      if (aff < 85) {
        vipBtn.textContent = `🔒 Programa Completo VIP (Requer 85+ Afinidade • Atual: ${aff})`;
        vipBtn.style.opacity = '0.6';
      } else {
        vipBtn.textContent = '🔥 Programa Completo VIP — R$ 1.500';
        vipBtn.style.opacity = '1';
      }
    }

    if (el('jobGirlModal')) el('jobGirlModal').classList.remove('hidden');
  }

  if (el('btnCloseJobGirl')) el('btnCloseJobGirl').onclick = () => el('jobGirlModal').classList.add('hidden');
  if (el('btnJobTalk')) {
    el('btnJobTalk').onclick = () => {
      const now = performance.now();
      if (now - lastJobTalkMs < 4000) { showToast('💬 Aguarde um pouco para elogiar novamente...'); return; }
      lastJobTalkMs = now;
      addJobAffinity(10);
      AudioFX.beep(760, 0.08);
      showToast(`❤️ Conversa agradável! Afinidade: ${save.jobAffinity}/100`);
      openJobGirlModal(activeJobGirlNpc);
    };
  }
  if (el('btnJobGift')) {
    el('btnJobGift').onclick = () => {
      if (!spendMoney(150)) { showToast('💰 Presente custa R$ 150!'); return; }
      addJobAffinity(20);
      AudioFX.coin();
      showToast(`🎁 Ela adorou o presente! Afinidade: ${save.jobAffinity}/100`);
      openJobGirlModal(activeJobGirlNpc);
    };
  }
  if (el('btnJobQuick')) {
    el('btnJobQuick').onclick = () => {
      if ((save.jobAffinity || 0) < 40) { showToast(`🔒 Ganhe mais afinidade primeiro! (Precisa 40, atual ${save.jobAffinity || 0})`); return; }
      if (!spendMoney(500)) { showToast('💰 Precisa de R$ 500 para o programa!'); return; }
      addJobAffinity(8);
      player.hp = 100;
      player.stamina = 100;
      ui.hpFill.style.width = '100%';
      ui.stamFill.style.width = '100%';
      save.xp = (save.xp || 0) + 80;
      persistSave();
      el('jobGirlModal').classList.add('hidden');
      AudioFX.coin();
      vibrate(40);
      startMutualJobAnimation(activeJobGirlNpc || jobNpcRef);
      showToast('💋 Programa concluído! +100% Vida & Stamina • +80 XP', 3200);
    };
  }
  if (el('btnJobStrip')) {
    el('btnJobStrip').onclick = () => {
      if ((save.jobAffinity || 0) < 70) { showToast(`🔒 Ela ainda não tem confiança! (Precisa 70, atual ${save.jobAffinity || 0})`); return; }
      const npc = activeJobGirlNpc || jobNpcRef;
      if (!npc) return;
      if (!npc.isDoa && jobNpcSwapFn) {
        const oldPos = npc.pos.clone();
        const oldYaw = npc.yaw;
        jobNpcSwapFn(2);
        if (jobNpcRef) {
          jobNpcRef.pos.copy(oldPos);
          jobNpcRef.yaw = oldYaw;
          if (jobNpcRef.mesh) {
            jobNpcRef.mesh.position.copy(oldPos);
            jobNpcRef.mesh.rotation.y = oldYaw;
          }
          activeJobGirlNpc = jobNpcRef;
        }
      }
      const target = jobNpcRef || npc;
      if (target.undressed) {
        setJobNpcUndressed(target, false);
        showToast('👗 Ela vestiu a roupa novamente.');
        openJobGirlModal(target);
        return;
      }
      if (!target.stripPaid) {
        if (!spendMoney(800)) { showToast('💰 Precisa de R$ 800 para remover a roupa!'); return; }
        target.stripPaid = true;
      }
      setJobNpcUndressed(target, true);
      AudioFX.coin();
      vibrate(35);
      showToast('👙 Roupa removida!', 2800);
      openJobGirlModal(target);
    };
  }
  if (el('btnJobVip')) {
    el('btnJobVip').onclick = () => {
      if ((save.jobAffinity || 0) < 85) { showToast(`🔒 Requer muita afinidade! (Precisa 85, atual ${save.jobAffinity || 0})`); return; }
      if (!spendMoney(1500)) { showToast('💰 Programa Completo VIP custa R$ 1.500!'); return; }
      addJobAffinity(10);
      if (jobNpcRef && !jobNpcRef.isDoa && jobNpcSwapFn) {
        const oldPos = jobNpcRef.pos.clone();
        const oldYaw = jobNpcRef.yaw;
        jobNpcSwapFn(2);
        if (jobNpcRef) {
          jobNpcRef.pos.copy(oldPos);
          jobNpcRef.yaw = oldYaw;
          if (jobNpcRef.mesh) {
            jobNpcRef.mesh.position.copy(oldPos);
            jobNpcRef.mesh.rotation.y = oldYaw;
          }
          activeJobGirlNpc = jobNpcRef;
        }
      }
      const target = activeJobGirlNpc || jobNpcRef;
      if (target) {
        target.stripPaid = true;
        setJobNpcUndressed(target, true);
        target.followingPlayer = true;
      }
      player.hp = 100;
      player.stamina = 100;
      player.wanted = Math.max(0, (player.wanted || 0) - 1);
      ui.hpFill.style.width = '100%';
      ui.stamFill.style.width = '100%';
      save.xp = (save.xp || 0) + 200;
      persistSave();
      el('jobGirlModal').classList.add('hidden');
      AudioFX.coin();
      vibrate(60);
      startMutualJobAnimation(target);
      showToast('🔥 Programa VIP completo! +100% HP/Stam • +200 XP!', 3600);
    };
  }
  if (el('btnJobFollow')) {
    el('btnJobFollow').onclick = () => {
      const target = activeJobGirlNpc || jobNpcRef;
      if (target) {
        target.followingPlayer = true;
        target.summoned = true;
      }
      addJobAffinity(15);
      el('jobGirlModal').classList.add('hidden');
      AudioFX.beep(720, 0.08);
      showToast(`💃 Ela vai passear com você! (+15 Afinidade: ${save.jobAffinity}/100)`);
    };
  }

  const PED_CHAT_FEMALE = [
    '💬 Oi! Tudo bem? Que dia lindo por aqui!',
    '💬 Acabei de ver um avião subindo lá do aeroporto!',
    '💬 Adoro caminhar pelas calçadas de Liberty BR!',
    '💬 Cuidado com os carros nessa avenida, viu?',
    '💬 Você mora por aqui ou tá só de passagem?'
  ];
  const PED_CHAT_MALE = [
    '💬 E aí, parceiro! Tudo tranquilo na cidade?',
    '💬 Movimento tá grande hoje perto do aeroporto!',
    '💬 Boa caminhada aí, fica de olho no trânsito!',
    '💬 Liberty BR tá ficando pesada demais, só carrão na pista!',
    '💬 Precisando de algo, só seguir pela avenida principal!'
  ];

  const PED_CHAT_GANG = [
    '💬 Tá na área da gangue, firmeza parceiro?',
    '💬 Respeito na rua! Aqui o bonde fecha junto!',
    '💬 Movimento tá tranquilo hoje, só fica esperto na pista!',
    '💬 Se mexer com um da tropa, mexeu com todos!',
    '💬 Salve! Segue teu caminho tranquilo aí, mano!'
  ];

  el('btnInteract').onclick = () => {
    if (nearestProp && nearestProp.type === 'mission_giver') {
      const g = nearestProp.giver;
      if (g && window.BrasilMissions) {
        if (window.BrasilMissions.isActive && window.BrasilMissions.isActive()) {
          showToast('Conclua ou cancele a missão atual primeiro!');
          return;
        }
        const nextM = window.BrasilMissions.getNextStoryMission ? window.BrasilMissions.getNextStoryMission() : null;
        if (nextM && nextM.contact === g.id) {
          AudioFX.beep(780, 0.08, 'triangle', 0.10);
          window.BrasilMissions.startStoryMission(nextM.id);
          return;
        }
        if (g.sideType && typeof window.BrasilMissions.startSideMission === 'function') {
          AudioFX.beep(780, 0.08, 'triangle', 0.10);
          window.BrasilMissions.startSideMission(g.sideType);
          return;
        }
        showToast(`${g.name}: Sem novos serviços agora — confira o próximo contato no mapa!`);
      }
      return;
    }
    if (nearestProp && nearestProp.type === 'pedestrian') {
      const n = nearestProp.npc;
      if (n && !n.dead) {
        n.aiState = 'chat';
        n.aiTimer = 4.5;
        n.chatPartner = null;
        n.yaw = Math.atan2(-(player.pos.x - n.pos.x), -(player.pos.z - n.pos.z));
        const lines = n.isGangNpc ? PED_CHAT_GANG : (n.isMaleNpc ? PED_CHAT_MALE : PED_CHAT_FEMALE);
        const line = lines[Math.floor(Math.random() * lines.length)];
        AudioFX.beep(760, 0.07, 'sine', 0.08);
        showToast(line);
      }
      return;
    }
    if (nearestProp && nearestProp.type === 'job_npc') {
      const n = nearestProp.npc;
      if (n.velY === 0 && (n.crouchTimer || 0) <= 0) {
        n.crouchTimer = 0.18;
      }
      n.hairVel += 2.6;
      AudioFX.beep(720, 0.08, 'sine', 0.08);
      openJobGirlModal(n);
      return;
    }
    if (!nearestProp) return;
    if (nearestProp.type === 'atm') {
      refreshMoneyUI();
      el('bankModal').classList.remove('hidden');
    } else if (nearestProp.type === 'police_station') {
      if (window.BrasilPolice && typeof window.BrasilPolice.toggleDuty === 'function') {
        window.BrasilPolice.toggleDuty();
      }
    } else if (nearestProp.type === 'job') {
      el('jobModal').classList.remove('hidden');
    } else if (nearestProp.type === 'safehouse') {
      el('safehouseModal').classList.remove('hidden');
    } else if (nearestProp.type === 'mcdonalds') {
      if (save.cash >= 25) {
        save.cash -= 25;
        player.hp = Math.min(100, player.hp + 50);
        ui.hpFill.style.width = player.hp + '%';
        persistSave(); refreshMoneyUI();
        AudioFX.coin();
        showToast('🍔 Big Mac servido no balcão! -R$ 25 | +50% HP');
      } else {
        showToast('Sem dinheiro (R$ 25) para o lanche!');
      }
    }
  };

  // --- LOBBY 3D SHOWROOM & CONFIGURAÇÕES ---
  function setActivePill(containerSelector, activeEl) {
    document.querySelectorAll(containerSelector + ' .pill-btn').forEach((b) => b.classList.remove('active'));
    activeEl.classList.add('active');
  }

  // --- CICLO AUTOMÁTICO DE ILUMINAÇÃO 24H (MANHÃ, DIA, TARDE & NOITE) ---
  let gameClockHours = 8.5; // começa às 08:30 da manhã
  let envMode = 'auto';
  const _cSkyA = new THREE.Color(), _cSkyB = new THREE.Color();
  const _cSunA = new THREE.Color(), _cSunB = new THREE.Color();

  const DAY_KEYFRAMES = [
    { h: 0.0,  sky: 0x070c18, sun: 0x6b8cff, hemi: 0.36, sunI: 0.28, exp: 0.98, night: 1.0 },
    { h: 5.2,  sky: 0x16223d, sun: 0x8fa8ff, hemi: 0.42, sunI: 0.35, exp: 1.00, night: 0.85 },
    { h: 6.5,  sky: 0xf4a261, sun: 0xffc36d, hemi: 0.64, sunI: 0.95, exp: 1.10, night: 0.15 },
    { h: 9.0,  sky: 0x6db3f2, sun: 0xfff6e5, hemi: 0.68, sunI: 1.24, exp: 1.08, night: 0.0 },
    { h: 15.6, sky: 0x6db3f2, sun: 0xfff1d6, hemi: 0.68, sunI: 1.20, exp: 1.08, night: 0.0 },
    { h: 17.5, sky: 0xf09b42, sun: 0xffb338, hemi: 0.72, sunI: 1.18, exp: 1.15, night: 0.22 },
    { h: 18.7, sky: 0xc95a3c, sun: 0xff7b29, hemi: 0.56, sunI: 0.72, exp: 1.08, night: 0.58 },
    { h: 19.6, sky: 0x141d36, sun: 0x7c98ff, hemi: 0.42, sunI: 0.36, exp: 1.00, night: 0.94 },
    { h: 24.0, sky: 0x070c18, sun: 0x6b8cff, hemi: 0.36, sunI: 0.28, exp: 0.98, night: 1.0 }
  ];

  function applyLightingForHour(hr) {
    const h = ((hr % 24) + 24) % 24;
    let k0 = DAY_KEYFRAMES[0], k1 = DAY_KEYFRAMES[1];
    for (let i = 0; i < DAY_KEYFRAMES.length - 1; i++) {
      if (h >= DAY_KEYFRAMES[i].h && h <= DAY_KEYFRAMES[i + 1].h) {
        k0 = DAY_KEYFRAMES[i];
        k1 = DAY_KEYFRAMES[i + 1];
        break;
      }
    }
    const span = Math.max(0.001, k1.h - k0.h);
    const t = Math.max(0, Math.min(1, (h - k0.h) / span));
    _cSkyA.setHex(k0.sky); _cSkyB.setHex(k1.sky);
    _cSkyA.lerp(_cSkyB, t);
    scene.background.copy(_cSkyA);
    if (!isCameraUnderwater) {
      scene.fog.color.copy(_cSkyA);
      renderer.toneMappingExposure = k0.exp + (k1.exp - k0.exp) * t;
    }
    if (skyVisuals && skyVisuals.skyMat && skyVisuals.cloudMat) {
      const nfNow = k0.night + (k1.night - k0.night) * t;
      const dayTint = 1.0 - nfNow * 0.82;
      // Arco solar real de Leste (6h) -> Zênite (12h) -> Oeste (18h)
      const sunAngle = ((h - 6.0) / 12.0) * Math.PI;
      const sunElev = Math.sin(sunAngle);
      const sunHoriz = Math.cos(sunAngle);
      skyVisuals.sunDir.set(sunHoriz * 0.92, sunElev, 0.34).normalize();

      // Efeito dourado/amarelado nas nuvens no nascer e pôr do sol
      const goldenFactor = Math.max(0, 1.0 - Math.abs(h - 17.6) / 2.2) + Math.max(0, 1.0 - Math.abs(h - 6.6) / 1.8);
      const gClamped = Math.min(1.0, goldenFactor);
      skyVisuals.skyMat.color.setRGB(
        Math.max(0.12, (_cSkyA.r * 0.60 + 0.52) * dayTint + gClamped * 0.22),
        Math.max(0.14, (_cSkyA.g * 0.56 + 0.52) * dayTint + gClamped * 0.08),
        Math.max(0.22, (_cSkyA.b * 0.55 + 0.52) * dayTint - gClamped * 0.14)
      );
      skyVisuals.cloudMat.color.copy(_cSunA).lerp(new THREE.Color(gClamped > 0.2 ? 0xffd27a : 0xffffff), 0.35);
      skyVisuals.cloudMat.opacity = 0.24 + dayTint * 0.72;
      if (skyVisuals.sunSprite) {
        skyVisuals.sunSprite.visible = sunElev > -0.08;
        skyVisuals.sunSpriteMat.color.setHex(gClamped > 0.35 ? 0xffc660 : 0xffffff);
        skyVisuals.sunSpriteMat.opacity = Math.max(0, Math.min(1, (sunElev + 0.08) * 3.5));
      }
      if (skyVisuals.moonSprite) {
        skyVisuals.moonSprite.visible = nfNow > 0.25;
        skyVisuals.moonSpriteMat.opacity = Math.max(0, Math.min(0.95, (nfNow - 0.25) * 1.4));
      }
    }

    _cSunA.setHex(k0.sun); _cSunB.setHex(k1.sun);
    sunLight.color.copy(_cSunA.lerp(_cSunB, t));
    hemiLight.intensity = k0.hemi + (k1.hemi - k0.hemi) * t;
    sunLight.intensity = k0.sunI + (k1.sunI - k0.sunI) * t;

    const nf = k0.night + (k1.night - k0.night) * t;
    streetLampState.nightFactor = nf;
    if (nf > 0.08) {
      streetLampState.bulbMat.color.setHex(0xffe9a6);
      streetLampState.haloMat.opacity = 0.26 * nf;
    } else {
      streetLampState.bulbMat.color.setHex(0x464d57);
      streetLampState.haloMat.opacity = 0.0;
    }

    const hh = String(Math.floor(h)).padStart(2, '0');
    const mm = String(Math.floor((h % 1) * 60)).padStart(2, '0');
    const timeStr = `${hh}:${mm}`;
    if (ui.clockText && ui.clockText.textContent !== timeStr) {
      ui.clockText.textContent = timeStr;
      const pt = el('phoneTime');
      if (pt) pt.textContent = timeStr;
      const wIco = el('phWeatherIco');
      const wLbl = el('phWeatherLbl');
      if (wIco && wLbl) {
        if (h >= 5.5 && h < 9.0) { wIco.textContent = '🌅'; wLbl.textContent = 'Manhã'; }
        else if (h >= 9.0 && h < 16.2) { wIco.textContent = '☀️'; wLbl.textContent = 'Dia Limpo'; }
        else if (h >= 16.2 && h < 19.0) { wIco.textContent = '🌇'; wLbl.textContent = 'Fim de Tarde'; }
        else { wIco.textContent = '🌙'; wLbl.textContent = 'Noite'; }
      }
    }
  }

  function applyEnv(env) {
    envMode = env || 'auto';
    if (envMode === 'night') gameClockHours = 22.5;
    else if (envMode === 'sunset') gameClockHours = 17.75;
    else if (envMode === 'morning') gameClockHours = 7.5;
    else if (envMode === 'day') gameClockHours = 12.0;
    applyLightingForHour(gameClockHours);
  }

  let _dayNightSyncTimer = 0;
  function updateDayNightCycle(dt) {
    if (envMode === 'auto') {
      // 1 hora do jogo a cada 18s reais (~7.2 min para 24h completas)
      gameClockHours = (gameClockHours + dt / 18.0) % 24.0;
      _dayNightSyncTimer += dt;
      if (_dayNightSyncTimer >= 0.15) {
        _dayNightSyncTimer = 0;
        applyLightingForHour(gameClockHours);
      }
    }
  }

  document.querySelectorAll('#env-pills .pill-btn').forEach((btn) => {
    btn.onclick = () => {
      setActivePill('#env-pills', btn);
      save.env = btn.dataset.env;
      persistSave();
      applyEnv(save.env);
    };
  });
  function applyShadowSettings() {
    const sMode = (typeof save.shadowMode === 'number') ? save.shadowMode : (gfxQualities[currentGfxQuality].shadows ? gfxQualities[currentGfxQuality].shadowSize : 0);
    const enabled = sMode > 0;
    const maxTex = (renderer.capabilities && renderer.capabilities.maxTextureSize) ? renderer.capabilities.maxTextureSize : 4096;
    const rawSize = sMode >= 8192 ? 8192 : sMode >= 4096 ? 4096 : sMode >= 2048 ? 2048 : sMode >= 1024 ? 1024 : 512;
    const size = Math.min(maxTex, rawSize);
    const changed = (renderer.shadowMap.enabled !== enabled);
    renderer.shadowMap.enabled = enabled;
    sunLight.castShadow = enabled;
    if (enabled && sunLight.shadow.mapSize.width !== size) {
      sunLight.shadow.mapSize.set(size, size);
      if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null; }
    }
    if (typeof loadedChunks !== 'undefined') {
      loadedChunks.forEach((entry) => {
        if (entry && entry.group) {
          entry.group.traverse((o) => { if (o.isMesh) o.receiveShadow = enabled; });
        }
      });
    }
    if (changed && scene) {
      scene.traverse((o) => {
        if (!o.isMesh || !o.material) return;
        if (Array.isArray(o.material)) o.material.forEach((m) => { if (m) m.needsUpdate = true; });
        else o.material.needsUpdate = true;
      });
    }
    renderer.shadowMap.needsUpdate = true;
    return size;
  }

  function applyAnisoSettings(val) {
    const an = Math.min(maxAniso, Math.max(1, parseInt(val, 10) || 4));
    const mf = an <= 1 ? THREE.LinearMipmapNearestFilter : THREE.LinearMipmapLinearFilter;
    scene.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => {
        if (m && m.map) {
          m.map.anisotropy = an;
          m.map.minFilter = mf;
          m.map.needsUpdate = true;
        }
      });
    });
    if (window.BrasilLosSantos && window.BrasilLosSantos.setQuality) {
      window.BrasilLosSantos.setQuality(currentGfxQuality, an);
    }
  }

  document.querySelectorAll('#gfx-quality-pills .pill-btn').forEach((btn) => {
    btn.onclick = () => {
      setActivePill('#gfx-quality-pills', btn);
      save.gfxQuality = btn.dataset.quality;
      persistSave();
      applyGfxQuality(save.gfxQuality);
      if (typeof save.shadowMode === 'number') applyShadowSettings();
      showToast(`🎨 Qualidade: ${btn.textContent}`);
    };
  });
  const AA_LABELS = ['OFF', 'BAIXO', 'MÉDIO', 'ALTO', 'ULTRA'];
  const ANISO_STEPS = [1, 4, 8];
  const SHADOW_STEPS = [0, 512, 1024, 2048, 4096, 8192];

  function updateAdvancedGfxLabels() {
    const aaLv = (typeof save.aaLevel === 'number')
      ? save.aaLevel
      : ((typeof save.antialias === 'boolean') ? (save.antialias ? 2 : 0) : (isTvOrLowRam ? 0 : 2));
    if (el('btnCycleAA')) {
      el('btnCycleAA').textContent = `ANTI-SERRILHADO: ${AA_LABELS[aaLv] || 'MÉDIO'}`;
      el('btnCycleAA').classList.toggle('active', aaLv > 0);
    }
    const anVal = (typeof save.anisotropy === 'number') ? save.anisotropy : (isTvOrLowRam ? 1 : 8);
    if (el('btnCycleAniso')) {
      el('btnCycleAniso').textContent = `FILTRO: ${anVal}X`;
      el('btnCycleAniso').classList.toggle('active', anVal > 1);
    }
    const shVal = (typeof save.shadowMode === 'number') ? save.shadowMode : (isTvOrLowRam ? 0 : 1024);
    if (el('btnCycleShadow')) {
      el('btnCycleShadow').textContent = shVal > 0 ? `SOMBRAS: ${shVal}PX` : 'SOMBRAS: OFF';
      el('btnCycleShadow').classList.toggle('active', shVal > 0);
    }
    const srVal = save.shadowThrottle || 3;
    if (el('btnCycleShadowRate')) {
      el('btnCycleShadowRate').textContent = srVal > 1 ? 'ATUALIZ. SOMBRA: 1/3' : 'ATUALIZ. SOMBRA: FULL';
      el('btnCycleShadowRate').classList.toggle('active', srVal > 1);
    }
  }

  if (el('btnCycleAA')) {
    el('btnCycleAA').onclick = () => {
      const cur = (typeof save.aaLevel === 'number') ? save.aaLevel : (isTvOrLowRam ? 0 : 2);
      const lv = (cur + 1) % 5;
      const prevOn = useAA;
      save.aaLevel = lv;
      save.antialias = (lv > 0);
      if (lv >= 3 && (typeof save.anisotropy !== 'number' || save.anisotropy < 8)) {
        save.anisotropy = 8;
        applyAnisoSettings(8);
      }
      persistSave();
      applyGfxQuality(save.gfxQuality || 'medium');
      updateAdvancedGfxLabels();
      const wantMsaa = isTvOrLowRam ? false : (isHighEndDevice ? (lv >= 2) : (lv >= 3));
      if (wantMsaa !== prevOn) {
        showToast(`✨ Anti-serrilhado ${AA_LABELS[lv]}! Reabra o jogo para ativar/desativar MSAA.`);
      } else {
        showToast(`✨ Anti-serrilhado ${AA_LABELS[lv]} aplicado!`);
      }
    };
  }
  if (el('btnCycleAniso')) {
    el('btnCycleAniso').onclick = () => {
      const cur = (typeof save.anisotropy === 'number') ? save.anisotropy : (isTvOrLowRam ? 1 : 8);
      const next = ANISO_STEPS[(ANISO_STEPS.indexOf(cur) + 1) % ANISO_STEPS.length];
      save.anisotropy = next;
      persistSave();
      applyAnisoSettings(next);
      updateAdvancedGfxLabels();
      showToast(`🔍 Filtro de Textura ${next}x aplicado!`);
    };
  }
  if (el('btnCycleShadow')) {
    el('btnCycleShadow').onclick = () => {
      const cur = (typeof save.shadowMode === 'number') ? save.shadowMode : (isTvOrLowRam ? 0 : 1024);
      const idx = SHADOW_STEPS.indexOf(cur);
      const next = SHADOW_STEPS[(idx + 1) % SHADOW_STEPS.length];
      save.shadowMode = next;
      persistSave();
      const applied = applyShadowSettings();
      updateAdvancedGfxLabels();
      showToast(next > 0 ? `🌤️ Sombras ${applied}px aplicadas em todo o jogo!` : '🚫 Sombras desligadas');
    };
  }
  if (el('btnCycleShadowRate')) {
    el('btnCycleShadowRate').onclick = () => {
      const cur = save.shadowThrottle || 3;
      save.shadowThrottle = cur > 1 ? 1 : 3;
      persistSave();
      updateAdvancedGfxLabels();
      showToast(save.shadowThrottle > 1 ? '⚡ Sombras otimizadas (1/3 frames)' : '🔥 Sombras em todo frame');
    };
  }
  document.querySelectorAll('#fps-pills .pill-btn').forEach((btn) => {
    btn.onclick = () => {
      setActivePill('#fps-pills', btn);
      save.targetFps = parseInt(btn.dataset.fps, 10) || 90;
      persistSave();
      applyTargetFps(save.targetFps);
      let maxHz = 0;
      if (window.BrasilNative && typeof window.BrasilNative.getMaxRefreshRate === 'function') {
        try { maxHz = Number(window.BrasilNative.getMaxRefreshRate()) || 0; } catch (e) {}
      }
      if (maxHz > 0 && save.targetFps > maxHz + 5) {
        showToast(`⚡ ${save.targetFps} FPS selecionado (tela do sistema em ${maxHz}Hz)`, 3200);
      } else {
        showToast(`⚡ Limite: ${btn.textContent}`);
      }
    };
  });
  if (el('btnCarHorn')) el('btnCarHorn').onclick = () => {
    AudioFX.horn();
    if (player.inCar && jobNpcRef && !jobNpcRef.dead && !jobNpcRef.inCar && jobNpcRef.pos.distanceTo(player.inCar.pos) < 28) {
      orderJobNpcBoardCar(player.inCar);
      showToast('💃 Chamando acompanhante para o carro!');
    }
  };
  if (el('btnCarRadio')) el('btnCarRadio').onclick = () => GtaRadio.next();
  document.querySelectorAll('#dist-pills .pill-btn').forEach((btn) => {
    btn.onclick = () => {
      setActivePill('#dist-pills', btn);
      qualityIdx = parseInt(btn.dataset.dist, 10) || 1;
      save.dist = qualityIdx;
      persistSave();
      updateChunkStreaming(player.pos.x, player.pos.z);
    };
  });

  function getScreenOrientAngle() {
    if (screen && screen.orientation && typeof screen.orientation.angle === 'number') return screen.orientation.angle;
    if (typeof window.orientation === 'number') return window.orientation;
    return 90;
  }

  function updateGyroTiltDeg(tiltDeg) {
    const dz = 3.2;
    const maxDeg = 26.0;
    const sens = Math.max(0.65, Math.min(1.8, save.camSens || 1.0));
    const absD = Math.abs(tiltDeg);
    if (absD <= dz) {
      input.gyroTarget = 0;
    } else {
      const norm = Math.min(1, (absD - dz) / (maxDeg - dz));
      // Curva suave (quadrática leve + linear) para controle fino no centro e firme nas curvas
      const curved = norm * (0.65 + 0.35 * norm);
      input.gyroTarget = Math.max(-1, Math.min(1, Math.sign(tiltDeg) * curved * sens));
    }
  }

  window.addEventListener('deviceorientation', (e) => {
    if (save.steerMode !== 'gyro') return;
    if (typeof e.beta !== 'number' && typeof e.gamma !== 'number') return;
    input.lastOrientTs = performance.now();
    const ang = getScreenOrientAngle();
    let tiltDeg = 0;
    if (ang === 90) {
      // Paisagem padrão Android (topo do celular à esquerda): inclinar p/ esquerda -> beta < 0 -> steer +1 (esquerda)
      tiltDeg = -(e.beta || 0);
    } else if (ang === 270 || ang === -90) {
      // Paisagem invertida (topo do celular à direita)
      tiltDeg = (e.beta || 0);
    } else {
      // Retrato
      tiltDeg = -(e.gamma || 0);
    }
    updateGyroTiltDeg(tiltDeg);
  }, { passive: true });

  window.addEventListener('devicemotion', (e) => {
    if (save.steerMode !== 'gyro') return;
    if (performance.now() - (input.lastOrientTs || 0) < 900) return; // já está usando deviceorientation
    const acc = e.accelerationIncludingGravity;
    if (!acc || typeof acc.y !== 'number') return;
    const ang = getScreenOrientAngle();
    let deg = 0;
    if (ang === 90) deg = -Math.atan2(acc.y, 9.81) * 57.2958;
    else if (ang === 270 || ang === -90) deg = Math.atan2(acc.y, 9.81) * 57.2958;
    else deg = Math.atan2(acc.x || 0, 9.81) * 57.2958;
    updateGyroTiltDeg(deg);
  }, { passive: true });

  function applySteerMode(mode, notify) {
    const isGyro = mode === 'gyro';
    save.steerMode = isGyro ? 'gyro' : 'buttons';
    persistSave();
    document.body.classList.toggle('gyro-mode', isGyro);
    if (!isGyro) { input.gyroTarget = 0; input.gyroSteer = 0; }
    const pill = document.querySelector(`#steer-mode-pills .pill-btn[data-steer="${save.steerMode}"]`);
    if (pill) setActivePill('#steer-mode-pills', pill);
    const btnGyro = el('btnCarGyro');
    if (btnGyro) btnGyro.classList.toggle('on', isGyro);
    if (isGyro && typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      DeviceOrientationEvent.requestPermission().catch(() => {});
    }
    if (notify) {
      showToast(isGyro ? '📱 Giroscópio ATIVADO (Freio à esquerda • Acelerador à direita)' : '🎮 Direção por Botões ativada', 2800);
    }
  }

  document.querySelectorAll('#steer-mode-pills .pill-btn').forEach((btn) => {
    btn.onclick = () => applySteerMode(btn.dataset.steer, true);
  });
  if (el('btnCarGyro')) {
    el('btnCarGyro').onclick = () => {
      AudioFX.beep(720, 0.06, 'triangle', 0.08);
      applySteerMode(save.steerMode === 'gyro' ? 'buttons' : 'gyro', true);
    };
  }

  // Restaura preferências salvas ao iniciar
  (function restoreSavedSettings() {
    const envVal = (!save.env || save.env === 'day') ? 'auto' : save.env;
    const envBtn = document.querySelector(`#env-pills .pill-btn[data-env="${envVal}"]`);
    if (envBtn) setActivePill('#env-pills', envBtn);
    applyEnv(envVal);

    const qBtn = document.querySelector(`#gfx-quality-pills .pill-btn[data-quality="${save.gfxQuality || 'medium'}"]`);
    if (qBtn) setActivePill('#gfx-quality-pills', qBtn);
    applyGfxQuality(save.gfxQuality || 'medium');

    const anVal = (typeof save.anisotropy === 'number') ? save.anisotropy : (isTvOrLowRam ? 1 : 8);
    if (typeof save.anisotropy === 'number') applyAnisoSettings(anVal);
    if (typeof save.shadowMode === 'number') applyShadowSettings();
    updateAdvancedGfxLabels();
    applySteerMode(save.steerMode || 'buttons', false);

    const fpsBtn = document.querySelector(`#fps-pills .pill-btn[data-fps="${save.targetFps || 120}"]`);
    if (fpsBtn) setActivePill('#fps-pills', fpsBtn);
    applyTargetFps(save.targetFps || 120);

    const distVal = typeof save.dist === 'number' ? save.dist : 1;
    qualityIdx = Math.max(0, Math.min(2, distVal));
    const dBtn = document.querySelector(`#dist-pills .pill-btn[data-dist="${qualityIdx}"]`);
    if (dBtn) setActivePill('#dist-pills', dBtn);

    if (el('lobby-audio-btn')) {
      el('lobby-audio-btn').classList.toggle('active', soundEnabled);
      el('lobby-audio-btn').textContent = soundEnabled ? 'ÁUDIO: ON' : 'ÁUDIO: OFF';
    }
    if (el('lobby-burnout-btn')) {
      const bOn = save.burnoutEnabled !== false;
      el('lobby-burnout-btn').classList.toggle('active', bOn);
      el('lobby-burnout-btn').textContent = bOn ? 'BURNOUT: ON' : 'BURNOUT: OFF';
    }
    const dbgOn = Boolean(save.debugHud);
    if (ui.fpsText) ui.fpsText.classList.toggle('hidden', !dbgOn);
    if (ui.fpsSep) ui.fpsSep.classList.toggle('hidden', !dbgOn);
    if (el('lobby-debug-btn')) {
      el('lobby-debug-btn').classList.toggle('active', dbgOn);
      el('lobby-debug-btn').textContent = dbgOn ? 'DEBUG: ON' : 'DEBUG: OFF';
    }
  })();

  // --- Seletor de Personagens Jogáveis no Lobby 3D (100% Oficiais GTA V com Esqueleto SKEL_* Real) ---
  const PLAYABLE_CHARS = {
    gta5_p2: { label: 'Franklin', path: 'models/chars/gta5_franklin.glb', kind: 'gta5_ped', armDownZ: 0.14 },
    gta5_p1: { label: 'Michael', path: 'models/chars/gta5_michael.glb', kind: 'gta5_ped', armDownZ: 0.14 },
    gta5_p3: { label: 'Trevor', path: 'models/chars/gta5_trevor.glb', kind: 'gta5_ped', armDownZ: 0.14 },
    gta5_cop: { label: 'Policial LSPD', path: 'models/chars/gta5_ped_cop.glb', kind: 'gta5_ped', armDownZ: 0.14 },
    gta5_swat: { label: 'SWAT Tático', path: 'models/chars/gta5_ped_swat.glb', kind: 'gta5_ped', armDownZ: 0.14 },
    gta5_balla: { label: 'Ballas', path: 'models/chars/gta5_ped_balla.glb', kind: 'gta5_ped', armDownZ: 0.14 },
    gta5_fam: { label: 'Families', path: 'models/chars/gta5_ped_fam.glb', kind: 'gta5_ped', armDownZ: 0.14 },
    gta5_woman: { label: 'Beverly Hills', path: 'models/chars/gta5_ped_woman.glb', kind: 'gta5_ped', armDownZ: 0.14 },
    gta5_beach_f: { label: 'Praia LS', path: 'models/chars/gta5_ped_beach_f.glb', kind: 'gta5_ped', armDownZ: 0.14 },
    gta5_business_m: { label: 'Executivo LS', path: 'models/chars/gta5_ped_business_m.glb', kind: 'gta5_ped', armDownZ: 0.14 }
  };
  const playableCharCache = {};
  let gta5PackRawCache = null;
  let playerCharLoading = false;

  function findBoneByPatterns(bonesMap, patterns) {
    if (!bonesMap) return null;
    const keys = Object.keys(bonesMap);
    for (const pat of patterns) {
      const low = pat.toLowerCase();
      // 1ª passada: ignora ossos auxiliares e controles (twist / sharebone / ctrl / ik / fk / pole / helper)
      for (const k of keys) {
        const lk = k.toLowerCase();
        if (
          lk.includes('twist') || lk.includes('sharebone') ||
          lk.includes('ctrl_') || lk.includes('_ik_') || lk.includes('_fk_') ||
          lk.includes('pole') || lk.includes('helper') || lk.includes('target')
        ) continue;
        if (lk.includes(low)) return k;
      }
      // 2ª passada: fallback caso o nome legítimo tenha twist (ex: necktwist01)
      for (const k of keys) {
        const lk = k.toLowerCase();
        if (lk.includes('ctrl_') || lk.includes('_ik_') || lk.includes('_fk_')) continue;
        if (lk.includes(low)) return k;
      }
    }
    return null;
  }

  function normalizeCustomCharScene(rawScene, targetHeight) {
    const wrapper = new THREE.Group();
    const inner = new THREE.Group();
    inner.add(rawScene);
    wrapper.add(inner);

    // Remove malhas auxiliares (como Icosphere de raio 1m) ANTES de medir!
    const toRemove = [];
    rawScene.traverse((c) => {
      if (c.isMesh) {
        if (c.name && c.name.toLowerCase().includes('icosphere')) {
          toRemove.push(c);
          return;
        }
        c.frustumCulled = false;
        c.visible = true;
        const mats = Array.isArray(c.material) ? c.material : [c.material];
        mats.forEach((m) => {
          if (!m) return;
          const mn = (m.name || '').toLowerCase();
          if (m.map) { m.map.encoding = THREE.sRGBEncoding; m.map.needsUpdate = true; }
          if (mn.includes('eye_occlusion') || mn.includes('tearline') || mn.includes('cornea')) {
            m.transparent = true;
            m.opacity = 0.0;
            m.depthWrite = false;
            return;
          }
          if (mn.includes('eyelash') || mn.includes('brow')) {
            m.transparent = true;
            m.alphaTest = 0.25;
            m.depthWrite = false;
            m.side = THREE.DoubleSide;
            return;
          }
          if (mn.includes('glasses') || mn.includes('lens')) {
            m.transparent = true;
            m.opacity = 0.34;
            m.depthWrite = false;
            return;
          }
          if (m.transparent && m.opacity === 0) m.opacity = 1;
        });
      }
    });
    toRemove.forEach((m) => { if (m.parent) m.parent.remove(m); });

    wrapper.updateMatrixWorld(true);

    // Alinha qualquer pose inicial do GLB (T-pose da Office, passo congelado da Cat Woman, mão na cintura da Lily)
    // para uma pose neutra anatômica em pé (pernas retas no chão + braços relaxados ao lado do corpo),
    // garantindo que boneInitQ/boneWorldInitQ e as articulações de cotovelo/joelho funcionem sem torção!
    (function neutralizeCustomCharPose() {
      const bMap = {};
      rawScene.traverse((c) => { if (c.isBone) bMap[c.name] = c; });
      if (Object.keys(bMap).length < 8) return;

      const _pA = new THREE.Vector3();
      const _pB = new THREE.Vector3();
      const _curDir = new THREE.Vector3();
      const _tgtDir = new THREE.Vector3();
      const _deltaWQ = new THREE.Quaternion();
      const _parentWQ = new THREE.Quaternion();
      const _boneWQ = new THREE.Quaternion();

      function alignBoneToDir(boneName, childName, tx, ty, tz) {
        if (!boneName || !childName) return;
        const bone = bMap[boneName];
        const child = bMap[childName];
        if (!bone || !child || !bone.parent) return;
        wrapper.updateMatrixWorld(true);
        bone.getWorldPosition(_pA);
        child.getWorldPosition(_pB);
        _curDir.subVectors(_pB, _pA);
        if (_curDir.lengthSq() < 1e-8) return;
        _curDir.normalize();
        _tgtDir.set(tx, ty, tz).normalize();
        if (_curDir.dot(_tgtDir) < -0.999) return;
        _deltaWQ.setFromUnitVectors(_curDir, _tgtDir);
        bone.parent.getWorldQuaternion(_parentWQ);
        bone.getWorldQuaternion(_boneWQ);
        // newWorldQ = deltaWQ * boneWQ  =>  newLocalQ = inv(parentWQ) * deltaWQ * boneWQ
        _boneWQ.premultiply(_deltaWQ);
        bone.quaternion.copy(_parentWQ).invert().multiply(_boneWQ);
        bone.updateMatrixWorld(true);
      }

      const thighL = findBoneByPatterns(bMap, ['cc_base_l_thigh', 'leftupleg', 'supperlegl', 'leg_left_thigh', 'l_thigh', 'thigh_l', 'bip001 l thigh']);
      const thighR = findBoneByPatterns(bMap, ['cc_base_r_thigh', 'rightupleg', 'supperlegr', 'leg_right_thigh', 'r_thigh', 'thigh_r', 'bip001 r thigh']);
      const calfL  = findBoneByPatterns(bMap, ['cc_base_l_calf', 'leftleg', 'slowerlegl', 'leg_left_knee', 'l_calf', 'calf_l', 'shin_l', 'bip001 l calf']);
      const calfR  = findBoneByPatterns(bMap, ['cc_base_r_calf', 'rightleg', 'slowerlegr', 'leg_right_knee', 'r_calf', 'calf_r', 'shin_r', 'bip001 r calf']);
      const footL  = findBoneByPatterns(bMap, ['cc_base_l_foot', 'leftfoot', 'sfootl_0', 'sfootl', 'leg_left_ankle', 'l_foot', 'foot_l', 'bip001 l foot']);
      const footR  = findBoneByPatterns(bMap, ['cc_base_r_foot', 'rightfoot', 'sfootr_0', 'sfootr', 'leg_right_ankle', 'r_foot', 'foot_r', 'bip001 r foot']);
      const toeL   = findBoneByPatterns(bMap, ['cc_base_l_toebase', 'lefttoebase', 'sfootl_end', 'leg_left_toes', 'l_toe', 'toe_l', 'bip001 l toe0']);
      const toeR   = findBoneByPatterns(bMap, ['cc_base_r_toebase', 'righttoebase', 'sfootr_end', 'leg_right_toes', 'r_toe', 'toe_r', 'bip001 r toe0']);
      const armL   = findBoneByPatterns(bMap, ['cc_base_l_upperarm', 'leftarm_0', 'leftarm', 'supperarml', 'arm_left_shoulder_2', 'l_upperarm', 'upperarm_l', 'bip001 l upperarm']);
      const armR   = findBoneByPatterns(bMap, ['cc_base_r_upperarm', 'rightarm_0', 'rightarm', 'supperarmr', 'arm_right_shoulder_2', 'r_upperarm', 'upperarm_r', 'bip001 r upperarm']);
      const foreL  = findBoneByPatterns(bMap, ['cc_base_l_forearm_', 'cc_base_l_forearm', 'leftforearm_0', 'leftforearm', 'slowerarml', 'arm_left_elbow', 'l_forearm', 'forearm_l', 'bip001 l forearm']);
      const foreR  = findBoneByPatterns(bMap, ['cc_base_r_forearm_', 'cc_base_r_forearm', 'rightforearm_0', 'rightforearm', 'slowerarmr', 'arm_right_elbow', 'r_forearm', 'forearm_r', 'bip001 r forearm']);
      const handL  = findBoneByPatterns(bMap, ['cc_base_l_hand', 'lefthand_0', 'lefthand', 'slhand_0', 'slhand', 'arm_left_wrist', 'l_hand', 'hand_l', 'bip001 l hand']);
      const handR  = findBoneByPatterns(bMap, ['cc_base_r_hand', 'righthand_0', 'righthand', 'srhand_0', 'srhand', 'arm_right_wrist', 'r_hand', 'hand_r', 'bip001 r hand']);
      const clavL  = findBoneByPatterns(bMap, ['cc_base_l_clavicle', 'leftshoulder', 'l_clavicle', 'clavicle_l']);
      const clavR  = findBoneByPatterns(bMap, ['cc_base_r_clavicle', 'rightshoulder', 'r_clavicle', 'clavicle_r']);

      function alignFootLevel(boneName, childName) {
        if (!boneName || !childName) return;
        const bone = bMap[boneName];
        const child = bMap[childName];
        if (!bone || !child || !bone.parent) return;
        wrapper.updateMatrixWorld(true);
        bone.getWorldPosition(_pA);
        child.getWorldPosition(_pB);
        _curDir.subVectors(_pB, _pA);
        if (_curDir.lengthSq() < 1e-8) return;
        _curDir.normalize();
        // Preserva a inclinação anatômica natural tornozelo->dedos (sola plana no chão!), zerando apenas desvio lateral
        const tgtY = _curDir.y < -0.15 ? _curDir.y : -0.58;
        const tgtZ = _curDir.z > 0.15 ? _curDir.z : 0.81;
        alignBoneToDir(boneName, childName, 0.0, tgtY, tgtZ);
      }

      // Pernas alinhadas verticalmente (pai -> filho) e pés nivelados com sola plana no chão
      alignBoneToDir(thighL, calfL, 0.0, -1.0, 0.0);
      alignBoneToDir(calfL,  footL, 0.0, -1.0, 0.0);
      alignFootLevel(footL, toeL);

      alignBoneToDir(thighR, calfR, 0.0, -1.0, 0.0);
      alignBoneToDir(calfR,  footR, 0.0, -1.0, 0.0);
      alignFootLevel(footR, toeR);

      // Clavículas naturais (sem ombros levantados de robô nem caídos)
      if (clavL && armL) alignBoneToDir(clavL, armL, 0.97, -0.22, 0.0);
      if (clavR && armR) alignBoneToDir(clavR, armR, -0.97, -0.22, 0.0);

      // Braços caídos naturalmente ao lado do corpo (mãos relaxadas perto das coxas — ZERO A-pose aberta!)
      alignBoneToDir(armL,  foreL,  0.10, -0.992, 0.04);
      alignBoneToDir(foreL, handL,  0.02, -0.985, 0.16);

      alignBoneToDir(armR,  foreR, -0.10, -0.992, 0.04);
      alignBoneToDir(foreR, handR, -0.02, -0.985, 0.16);

      wrapper.updateMatrixWorld(true);
    })();

    // Para SkinnedMesh (Cat Woman, Lily, Office), mede pela posição REAL dos ossos (evita bug do Box3 em SkinnedMesh que escala 90x!)
    const _bp = new THREE.Vector3();
    let headY = -Infinity;
    let footY = Infinity;
    let hipX = 0, hipZ = 0, hasHip = false;
    let boneCount = 0;

    rawScene.traverse((c) => {
      if (!c.isBone) return;
      const ln = c.name.toLowerCase();
      if (ln.includes('ctrl_') || ln.includes('_ik_') || ln.includes('_fk_') || ln.includes('pole') || ln.includes('helper')) return;
      boneCount++;
      c.getWorldPosition(_bp);
      if ((ln.includes('eye') || (ln.includes('head') && !ln.includes('end'))) && _bp.y > 0.2) {
        if (_bp.y > headY) headY = _bp.y;
      }
      if (ln.includes('toe') || ln.includes('foot') || ln.includes('ankle') || ln.includes('calf')) {
        if (_bp.y < footY) footY = _bp.y;
      }
      if (!hasHip && (ln.includes('pelvis') || ln.includes('hip'))) {
        hipX = _bp.x;
        hipZ = _bp.z;
        hasHip = true;
      }
    });

    if (boneCount > 6 && headY > -1e6 && footY < 1e6 && (headY - footY) > 0.2) {
      // Olhos/cabeça ficam a ~92% da altura total do personagem
      const estHeight = (headY - footY) / 0.92;
      const s = (targetHeight || 1.76) / estHeight;
      inner.scale.setScalar(s);
      wrapper.updateMatrixWorld(true);

      // Recalcula pés e quadril após escala para pousar exatamente em Y = 0
      let newFootY = Infinity;
      let newHipX = 0, newHipZ = 0, newHasHip = false;
      rawScene.traverse((c) => {
        if (!c.isBone) return;
        c.getWorldPosition(_bp);
        const ln = c.name.toLowerCase();
        if (ln.includes('toe') || ln.includes('foot') || ln.includes('ankle')) {
          if (_bp.y < newFootY) newFootY = _bp.y;
        }
        if (!newHasHip && (ln.includes('pelvis') || ln.includes('hip'))) {
          newHipX = _bp.x;
          newHipZ = _bp.z;
          newHasHip = true;
        }
      });
      if (newHasHip) {
        inner.position.x -= newHipX;
        inner.position.z -= newHipZ;
      }
      if (newFootY < 1e6) {
        inner.position.y -= (newFootY - 0.04);
      }
    } else {
      const box = new THREE.Box3().setFromObject(inner);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      if (size.z > size.y * 1.35 && size.z > 0.01) {
        inner.rotation.x = -Math.PI / 2;
        wrapper.updateMatrixWorld(true);
        box.setFromObject(inner);
        box.getSize(size);
        box.getCenter(center);
      }

      const h = Math.max(size.y, 0.001);
      const s = (targetHeight || 1.76) / h;
      inner.scale.setScalar(s);
      wrapper.updateMatrixWorld(true);
      box.setFromObject(inner);
      box.getCenter(center);
      inner.position.x -= center.x;
      inner.position.z -= center.z;
      inner.position.y -= box.min.y;
    }

    wrapper.updateMatrixWorld(true);
    wrapper.userData.customRoot = inner;
    wrapper.userData.customBaseY = inner.position.y;
    wrapper.userData._animations = rawScene.userData._animations || [];
    wrapper.userData.charHeight = targetHeight || 1.76;
    return wrapper;
  }

  function normalizeMixamoAnimChar(rawScene, targetHeight = 1.48) {
    const wrapper = new THREE.Group();
    const inner = new THREE.Group();
    inner.add(rawScene);
    wrapper.add(inner);

    // Mede altura real diretamente nas geometrias (ignora Armature.scale = 0.01 que distorce Box3.setFromObject em SkinnedMesh!)
    let minY = Infinity, maxY = -Infinity;
    const hairUniforms = {
      uHairSway: { value: new THREE.Vector3(0, 0, 0) },
      uHairFlutter: { value: 0.002 },
      uTime: { value: 0 }
    };
    rawScene.traverse((c) => {
      if (c.isMesh) {
        c.frustumCulled = false;
        c.visible = true;
        c.castShadow = true;
        c.receiveShadow = true;
        if (c.geometry) {
          if (!c.geometry.boundingBox) c.geometry.computeBoundingBox();
          const gb = c.geometry.boundingBox;
          if (gb) {
            if (gb.min.y < minY) minY = gb.min.y;
            if (gb.max.y > maxY) maxY = gb.max.y;
          }
        }
        const mName = (c.name || '').toLowerCase();
        // Corrige transparência BLEND do cabelo (usa alphaTest + depthWrite sólido) e adiciona física de mola/vento na GPU
        if (mName.includes('hair') && c.material && !Array.isArray(c.material)) {
          c.castShadow = false;
          c.receiveShadow = false;
          const hm = c.material.clone();
          hm.transparent = false;
          hm.alphaTest = 0.42;
          hm.depthWrite = true;
          hm.side = THREE.DoubleSide;
          hm.customProgramCacheKey = () => 'mixamo_hair_phys_v2';
          hm.onBeforeCompile = (shader) => {
            shader.uniforms.uHairSway = hairUniforms.uHairSway;
            shader.uniforms.uHairFlutter = hairUniforms.uHairFlutter;
            shader.uniforms.uTime = hairUniforms.uTime;
            shader.vertexShader = shader.vertexShader.replace(
              '#include <common>',
              '#include <common>\nuniform vec3 uHairSway;\nuniform float uHairFlutter;\nuniform float uTime;'
            ).replace(
              '#include <begin_vertex>',
              `#include <begin_vertex>
              {
                vec3 skullC = vec3(0.0, 1.695, 0.005);
                float tipDown = smoothstep(1.745, 1.575, position.y);
                float tipOut = smoothstep(0.068, 0.112, length(position - skullC));
                float hw = clamp(max(tipDown * 0.90, tipOut), 0.0, 1.0);
                float wave = sin(uTime * 11.5 + position.x * 42.0 + position.z * 34.0) * uHairFlutter;
                transformed.x += (uHairSway.x + wave * 0.45) * hw;
                transformed.y += (uHairSway.y + abs(wave) * 0.25) * hw;
                transformed.z += (uHairSway.z + wave) * hw;
              }`
            );
          };
          hm.needsUpdate = true;
          c.material = hm;
        } else if (mName.includes('eyelash') && c.material && !Array.isArray(c.material)) {
          c.castShadow = false;
          c.receiveShadow = false;
          const lm = c.material.clone();
          lm.transparent = false;
          lm.alphaTest = 0.42;
          lm.depthWrite = true;
          lm.needsUpdate = true;
          c.material = lm;
        }
        const mats = Array.isArray(c.material) ? c.material : [c.material];
        mats.forEach((m) => {
          if (!m) return;
          if (m.map) { m.map.encoding = THREE.sRGBEncoding; m.map.needsUpdate = true; }
          if (m.transparent && m.opacity === 0) m.opacity = 1;
        });
      }
    });

    const rawH = (Number.isFinite(minY) && Number.isFinite(maxY) && maxY > minY) ? (maxY - minY) : 1.78;
    const scale = targetHeight / rawH;
    inner.scale.setScalar(scale);
    inner.position.set(0, Number.isFinite(minY) ? (-minY * scale) : 0, 0);
    wrapper.updateMatrixWorld(true);
    wrapper.userData.customRoot = inner;
    wrapper.userData.customBaseY = inner.position.y;
    wrapper.userData._animations = rawScene.userData._animations || [];
    wrapper.userData.mixamoHairUniforms = hairUniforms;
    return wrapper;
  }

  function updateMixamoFaceAndHairPhysics(n, dt, curHorizSpeed) {
    if (!n || !n.mesh || !n.mesh.userData) return;
    const ud = n.mesh.userData;
    const t = performance.now() * 0.001;
    const safeDt = Math.min(0.05, Math.max(0.001, dt));

    // Física real de mola-amortecedor no cabelo (velocidade, passada, curvas, pulo, queda e vento)
    if (ud.mixamoHairUniforms) {
      const spd = curHorizSpeed || 0;
      const spdNorm = Math.min(1.4, spd / 4.2);
      const vy = n.velY || 0;
      const fallAmt = Math.max(0, Math.min(1, n.fallIntensity || ((n.grounded === false && vy < -6.5) ? ((-vy - 6.5) / 12.0) : 0)));
      const punchBoost = (n.mixamoPunchTimer || 0) > 0 ? Math.sin(t * 28.0) * 0.009 : 0;

      // Alvos em metros (espaço da geometria do cabelo)
      const stepWave = spd > 0.35 ? Math.sin(t * (6.2 + spd * 1.15)) : 0;
      const targetBack = -(0.0015 + spdNorm * 0.011 + fallAmt * 0.014) + stepWave * 0.0032 * spdNorm + punchBoost;
      const targetSide = -(n.turnLean || 0) * 0.055 + Math.sin(t * 2.3) * 0.0018 * (1 + spdNorm);
      const targetBounce = Math.max(-0.014, Math.min(0.022, -vy * 0.0022 + Math.abs(stepWave) * 0.0035 * spdNorm + fallAmt * 0.015));

      // Mola longitudinal (Z)
      n.hairVel = (n.hairVel || 0) + ((targetBack - (n.hairSway || 0)) * (48 + fallAmt * 35) - (n.hairVel || 0) * 6.2) * safeDt;
      n.hairSway = Math.max(-0.028, Math.min(0.018, (n.hairSway || 0) + n.hairVel * safeDt));

      // Mola lateral (X)
      n.hairSideVel = (n.hairSideVel || 0) + ((targetSide - (n.hairSideSway || 0)) * 44 - (n.hairSideVel || 0) * 5.8) * safeDt;
      n.hairSideSway = Math.max(-0.022, Math.min(0.022, (n.hairSideSway || 0) + n.hairSideVel * safeDt));

      // Mola vertical (Y)
      n.hairBounceVel = (n.hairBounceVel || 0) + ((targetBounce - (n.hairBounce || 0)) * 52 - (n.hairBounceVel || 0) * 5.6) * safeDt;
      n.hairBounce = Math.max(-0.018, Math.min(0.026, (n.hairBounce || 0) + n.hairBounceVel * safeDt));

      ud.mixamoHairUniforms.uHairSway.value.set(n.hairSideSway, n.hairBounce, n.hairSway);
      ud.mixamoHairUniforms.uHairFlutter.value = 0.0016 + spdNorm * 0.0045 + fallAmt * 0.011;
      ud.mixamoHairUniforms.uTime.value = t;
    }
  }

  function applyPlayerMeshObject(charId, meshObj) {
    const info = PLAYABLE_CHARS[charId] || PLAYABLE_CHARS.cool_man;
    const prevVisible = player.mesh ? player.mesh.visible : true;
    if (player.mesh && player.mesh.parent) {
      scene.remove(player.mesh);
    }

    player.mesh = meshObj;
    player.charId = charId;
    player.isDoa = (info.kind === 'npc2');
    player.isMixamoAnim = (info.kind === 'mixamo_anim');
    player.isCustomChar = (info.kind === 'custom' || info.kind === 'gta5_pack' || info.kind === 'gta5_ped');
    player.isMaleNpc = (charId === 'cool_man' || info.kind === 'gta5_pack' || info.kind === 'gta5_ped' || info.kind === 'mixamo_anim');
    player.armRestZ = (info.armRestZ !== undefined) ? info.armRestZ : 0.38;
    player.customRoot = meshObj.userData && meshObj.userData.customRoot ? meshObj.userData.customRoot : null;
    player.customBaseY = (meshObj.userData && meshObj.userData.customBaseY !== undefined) ? meshObj.userData.customBaseY : 0;
    player.doaRoot = meshObj.userData && meshObj.userData.doaRoot ? meshObj.userData.doaRoot : null;
    player.doaBaseY = (meshObj.userData && meshObj.userData.doaBaseY !== undefined) ? meshObj.userData.doaBaseY : 0;
    player.hipsInitY = undefined;
    player.parts = {};
    player.bones = {};
    player.boneInitQ = {};
    player.boneWorldInitQ = {};
    player.customRig = null;
    player.mixamoActions = null;
    player.mixamoState = null;
    player.mixamoPunchTimer = 0;
    if (window.BrasilMixamo && typeof window.BrasilMixamo.resetState === 'function') {
      window.BrasilMixamo.resetState(player);
    }
    if (player.mixer) {
      try { player.mixer.stopAllAction(); } catch (_) {}
      player.mixer = null;
      player.mixerAction = null;
    }

    // Captura pose de repouso limpa (sem rotação global do player!) apenas na 1ª vez que o mesh é carregado
    if (!meshObj.userData._cachedRigInit) {
      meshObj.position.set(0, 0, 0);
      meshObj.rotation.set(0, 0, 0);
      meshObj.updateMatrixWorld(true);
      const cachedInitQ = {};
      const cachedWorldInitQ = {};
      meshObj.traverse((c) => {
        if (c.isBone) {
          cachedInitQ[c.name] = c.quaternion.clone();
          const wq = new THREE.Quaternion();
          c.getWorldQuaternion(wq);
          cachedWorldInitQ[c.name] = wq;
        }
      });
      meshObj.userData._cachedRigInit = { initQ: cachedInitQ, worldInitQ: cachedWorldInitQ };
    }

    player.mesh.position.copy(player.pos);
    player.mesh.rotation.y = player.yaw + Math.PI;
    player.mesh.visible = prevVisible;
    scene.add(player.mesh);
    player.mesh.updateMatrixWorld(true);

    const rigCache = meshObj.userData._cachedRigInit;
    player.skirtBones = [];
    player.skirtInfo = {};
    const _invQ = player.mesh.quaternion.clone().invert();
    const _wp = new THREE.Vector3();
    let _pelvisPos = null;

    player.mesh.traverse((c) => {
      if (['LegL', 'LegR', 'ArmL', 'ArmR', 'Torso'].includes(c.name)) player.parts[c.name] = c;
      if (c.isMesh && c.name && c.name.toLowerCase().includes('icosphere')) c.visible = false;
      if (c.isMesh) c.frustumCulled = false;
      if (c.isBone) {
        player.bones[c.name] = c;
        player.boneInitQ[c.name] = rigCache.initQ[c.name] ? rigCache.initQ[c.name].clone() : c.quaternion.clone();
        player.boneWorldInitQ[c.name] = rigCache.worldInitQ[c.name] ? rigCache.worldInitQ[c.name].clone() : new THREE.Quaternion();
        if (c.name.includes('skirt') && !c.name.includes('root')) player.skirtBones.push(c.name);
      }
    });

    if (player.skirtBones.length > 0 && player.bones['pelvis_07']) {
      _pelvisPos = new THREE.Vector3();
      player.bones['pelvis_07'].getWorldPosition(_pelvisPos);
      player.skirtBones.forEach((sb) => {
        player.bones[sb].getWorldPosition(_wp);
        _wp.sub(_pelvisPos).applyQuaternion(_invQ);
        player.skirtInfo[sb] = { dx: _wp.x, dz: _wp.z };
      });
    }

    if (player.isMixamoAnim) {
      const clips = (meshObj.userData && meshObj.userData._animations) || [];
      if (clips.length > 0) {
        const mixer = new THREE.AnimationMixer(meshObj);
        const actions = {};
        for (const cl of clips) {
          const nm = (cl.name || '').toLowerCase();
          // Remove root motion horizontal (X/Y no espaço do Armature rotacionado +90° em X) para walk/run/idle ficarem 100% In-Place
          if ((nm === 'walk' || nm === 'run' || nm === 'idle') && !cl._rootMotionStripped && Array.isArray(cl.tracks)) {
            for (const tr of cl.tracks) {
              const tName = (tr.name || '').toLowerCase();
              if (tName.includes('hips') && tName.endsWith('.position') && tr.values && tr.values.length >= 3) {
                for (let i = 0; i < tr.values.length; i += 3) {
                  tr.values[i] = 0;
                  tr.values[i + 1] = 0;
                }
              }
            }
            cl._rootMotionStripped = true;
          }
          const act = mixer.clipAction(cl);
          if (nm === 'punch') {
            act.setLoop(THREE.LoopOnce, 1);
            act.clampWhenFinished = true;
          } else {
            act.setLoop(THREE.LoopRepeat, Infinity);
          }
          actions[nm] = act;
        }
        player.mixer = mixer;
        player.mixamoActions = actions;
        const startKey = actions.idle ? 'idle' : Object.keys(actions)[0];
        if (startKey && actions[startKey]) {
          actions[startKey].reset().setEffectiveWeight(1).play();
          player.mixamoState = startKey;
          player.mixerAction = actions[startKey];
          mixer.update(0.016);
        }
      }
      if (Object.keys(player.bones).length > 4) {
        player.customRig = buildCustomRigMap(Object.values(player.bones), { armDownZ: 0.62 }, []);
      }
    }

    if (player.isCustomChar && Object.keys(player.bones).length > 4) {
      const extraHair = Object.keys(player.bones).filter((k) => {
        const lk = k.toLowerCase();
        return lk.includes('hair') || lk.includes('cloth') || lk.includes('coat') || lk.includes('jacket') || lk.includes('cat_ears') || lk.includes('ponytail') || lk.includes('skirt') || lk.includes('ribbon');
      });
      player.customRig = buildCustomRigMap(player.bones, info, extraHair);
    }
  }

  function buildCustomRigMap(bones, info, extraHair) {
    return {
      hips: findBoneByPatterns(bones, ['skel_pelvis', 'cc_base_pelvis', 'cc_base_hip', 'hips_01', 'root_hips', 'hips', 'swaist_0', 'swaist', 'bip001 pelvis']),
      spine: findBoneByPatterns(bones, ['skel_spine1', 'skel_spine0', 'cc_base_spine01', 'cc_base_waist', 'spine_02', 'spine_lower', 'spine1', 'spine', 'smid_0', 'smid', 'bip001 spine']),
      chest: findBoneByPatterns(bones, ['skel_spine3', 'skel_spine2', 'cc_base_spine02', 'spine2_04', 'spine_upper', 'spine2', 'chest', 'storso_0', 'storso', 'bip001 spine2']),
      neck: findBoneByPatterns(bones, ['skel_neck_1', 'cc_base_necktwist01', 'neck_05', 'head_neck_lower', 'neck', 'bip001 neck']),
      head: findBoneByPatterns(bones, ['skel_head', 'cc_base_head', 'head_08', 'head_06', 'head_neck_upper', 'head', 'shead_0', 'shead', 'bip001 head']),
      eyeL: findBoneByPatterns(bones, ['cc_base_l_eye', 'lefteye', 'l_eye', 'eye_l']),
      eyeR: findBoneByPatterns(bones, ['cc_base_r_eye', 'righteye', 'r_eye', 'eye_r']),
      bustL: findBoneByPatterns(bones, ['cc_base_l_breast', 'l_breast', 'breast_l', 'bustl']),
      bustR: findBoneByPatterns(bones, ['cc_base_r_breast', 'r_breast', 'breast_r', 'bustr']),
      thighL: findBoneByPatterns(bones, ['skel_l_thigh', 'cc_base_l_thigh', 'leftupleg', 'supperlegl', 'leg_left_thigh', 'l_thigh', 'thigh_l', 'bip001 l thigh']),
      thighR: findBoneByPatterns(bones, ['skel_r_thigh', 'cc_base_r_thigh', 'rightupleg', 'supperlegr', 'leg_right_thigh', 'r_thigh', 'thigh_r', 'bip001 r thigh']),
      calfL: findBoneByPatterns(bones, ['skel_l_calf', 'cc_base_l_calf', 'leftleg', 'slowerlegl', 'leg_left_knee', 'l_calf', 'calf_l', 'shin_l', 'bip001 l calf']),
      calfR: findBoneByPatterns(bones, ['skel_r_calf', 'cc_base_r_calf', 'rightleg', 'slowerlegr', 'leg_right_knee', 'r_calf', 'calf_r', 'shin_r', 'bip001 r calf']),
      footL: findBoneByPatterns(bones, ['skel_l_foot', 'cc_base_l_foot', 'leftfoot', 'sfootl_0', 'sfootl', 'leg_left_ankle', 'l_foot', 'foot_l', 'bip001 l foot']),
      footR: findBoneByPatterns(bones, ['skel_r_foot', 'cc_base_r_foot', 'rightfoot', 'sfootr_0', 'sfootr', 'leg_right_ankle', 'r_foot', 'foot_r', 'bip001 r foot']),
      clavL: findBoneByPatterns(bones, ['skel_l_clavicle', 'cc_base_l_clavicle', 'leftshoulder', 'l_clavicle', 'clavicle_l']),
      clavR: findBoneByPatterns(bones, ['skel_r_clavicle', 'cc_base_r_clavicle', 'rightshoulder', 'r_clavicle', 'clavicle_r']),
      armL: findBoneByPatterns(bones, ['skel_l_upperarm', 'cc_base_l_upperarm', 'leftarm_0', 'leftarm', 'supperarml', 'arm_left_shoulder_2', 'l_upperarm', 'upperarm_l', 'bip001 l upperarm']),
      armR: findBoneByPatterns(bones, ['skel_r_upperarm', 'cc_base_r_upperarm', 'rightarm_0', 'rightarm', 'supperarmr', 'arm_right_shoulder_2', 'r_upperarm', 'upperarm_r', 'bip001 r upperarm']),
      foreL: findBoneByPatterns(bones, ['skel_l_forearm', 'cc_base_l_forearm_', 'cc_base_l_forearm', 'leftforearm_0', 'leftforearm', 'slowerarml', 'arm_left_elbow', 'l_forearm', 'forearm_l', 'bip001 l forearm']),
      foreR: findBoneByPatterns(bones, ['skel_r_forearm', 'cc_base_r_forearm_', 'cc_base_r_forearm', 'rightforearm_0', 'rightforearm', 'slowerarmr', 'arm_right_elbow', 'r_forearm', 'forearm_r', 'bip001 r forearm']),
      handL: findBoneByPatterns(bones, ['skel_l_hand', 'cc_base_l_hand', 'lefthand_0', 'lefthand', 'slhand_0', 'slhand', 'arm_left_wrist', 'l_hand', 'hand_l', 'bip001 l hand']),
      handR: findBoneByPatterns(bones, ['skel_r_hand', 'cc_base_r_hand', 'righthand_0', 'righthand', 'srhand_0', 'srhand', 'arm_right_wrist', 'r_hand', 'hand_r', 'bip001 r hand']),
      extraHair,
      armDownZ: (info && info.armDownZ !== undefined) ? info.armDownZ : 0.62
    };
  }

  const CHAR_PREVIEW_STYLE = {
    npc1: { bg1: '#23334d', bg2: '#0f172a', skin: '#f0c4a0', hair: '#4a2c1d', top: '#e2e8f0', accent: '#38bdf8', hairStyle: 'long' },
    npc2: { bg1: '#3b1d36', bg2: '#130b1a', skin: '#f5cbb0', hair: '#2a1815', top: '#dc2626', accent: '#facc15', hairStyle: 'long' },
    woman_walking: { bg1: '#1e3a3a', bg2: '#0c181a', skin: '#e8b996', hair: '#231c1a', top: '#3b82f6', accent: '#93c5fd', hairStyle: 'bob' },
    indian_office_woman: { bg1: '#2e294e', bg2: '#121024', skin: '#c68b59', hair: '#18181b', top: '#1e293b', accent: '#f8fafc', hairStyle: 'long' },
    cat_woman: { bg1: '#2a183b', bg2: '#09090b', skin: '#f3cfb6', hair: '#111827', top: '#18181b', accent: '#ec4899', hairStyle: 'cat' },
    lily: { bg1: '#154252', bg2: '#081b26', skin: '#f2c6a7', hair: '#6b2d22', top: '#f8fafc', accent: '#fb7185', hairStyle: 'bob' },
    cool_man: { bg1: '#1f2937', bg2: '#090d16', skin: '#dfb18d', hair: '#1c1917', top: '#111827', accent: '#f59e0b', hairStyle: 'man' }
  };

  function buildCharFallbackThumb(charId) {
    const st = CHAR_PREVIEW_STYLE[charId] || CHAR_PREVIEW_STYLE.npc1;
    const cv = document.createElement('canvas');
    cv.width = 128;
    cv.height = 160;
    const ctx = cv.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 160);
    grad.addColorStop(0, st.bg1);
    grad.addColorStop(1, st.bg2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 160);

    // Brilho suave atrás do personagem
    const rad = ctx.createRadialGradient(64, 62, 6, 64, 62, 58);
    rad.addColorStop(0, 'rgba(255,255,255,0.18)');
    rad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, 128, 160);

    // Cabelo de trás (se longo)
    ctx.fillStyle = st.hair;
    if (st.hairStyle === 'long') {
      ctx.beginPath();
      ctx.ellipse(64, 70, 29, 44, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (st.hairStyle === 'bob') {
      ctx.beginPath();
      ctx.ellipse(64, 56, 27, 30, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Tronco / roupa
    ctx.fillStyle = st.top;
    ctx.beginPath();
    ctx.moveTo(22, 160);
    ctx.quadraticCurveTo(24, 102, 48, 98);
    ctx.lineTo(80, 98);
    ctx.quadraticCurveTo(104, 102, 106, 160);
    ctx.closePath();
    ctx.fill();

    // Detalhe / gola da roupa
    ctx.fillStyle = st.accent;
    ctx.beginPath();
    ctx.moveTo(50, 98);
    ctx.lineTo(64, 124);
    ctx.lineTo(78, 98);
    ctx.closePath();
    ctx.fill();

    // Pescoço
    ctx.fillStyle = st.skin;
    ctx.fillRect(56, 78, 16, 24);

    // Cabeça
    ctx.beginPath();
    ctx.ellipse(64, 58, 20, 25, 0, 0, Math.PI * 2);
    ctx.fill();

    // Orelhas de gato (Cat Woman)
    if (st.hairStyle === 'cat') {
      ctx.fillStyle = st.top;
      ctx.beginPath();
      ctx.moveTo(44, 44); ctx.lineTo(40, 18); ctx.lineTo(56, 36); ctx.closePath();
      ctx.moveTo(84, 44); ctx.lineTo(88, 18); ctx.lineTo(72, 36); ctx.closePath();
      ctx.fill();
      ctx.fillStyle = st.accent;
      ctx.beginPath();
      ctx.moveTo(45, 40); ctx.lineTo(43, 24); ctx.lineTo(53, 36); ctx.closePath();
      ctx.moveTo(83, 40); ctx.lineTo(85, 24); ctx.lineTo(75, 36); ctx.closePath();
      ctx.fill();
    }

    // Cabelo frontal / topo
    ctx.fillStyle = st.hair;
    ctx.beginPath();
    if (st.hairStyle === 'man') {
      ctx.arc(64, 48, 21, Math.PI, 0);
      ctx.lineTo(84, 52);
      ctx.quadraticCurveTo(64, 38, 44, 52);
    } else {
      ctx.arc(64, 50, 21, Math.PI * 0.92, Math.PI * 0.08);
      ctx.quadraticCurveTo(64, 36, 44, 54);
    }
    ctx.fill();

    // Olhos / óculos
    if (st.hairStyle === 'man') {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(46, 53, 15, 7);
      ctx.fillRect(67, 53, 15, 7);
      ctx.fillRect(61, 55, 6, 2);
    } else if (st.hairStyle === 'cat') {
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.roundRect(43, 49, 42, 13, 6);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.ellipse(54, 56, 3.5, 2.2, 0, 0, Math.PI * 2);
      ctx.ellipse(74, 56, 3.5, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(55, 57, 2.4, 0, Math.PI * 2);
      ctx.arc(73, 57, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Boca suave
    ctx.strokeStyle = 'rgba(120, 45, 45, 0.7)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(64, 68, 5, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();

    return cv.toDataURL('image/png');
  }

  function initCharPreviews() {
    document.querySelectorAll('#char-pills .char-card').forEach((card) => {
      const cid = card.dataset.char;
      const img = card.querySelector('.char-thumb');
      if (!img || !cid) return;
      let cached = null;
      try { cached = localStorage.getItem('brasilrp_char_thumb_v1_' + cid); } catch (_) {}
      img.src = cached || buildCharFallbackThumb(cid);
    });
  }
  initCharPreviews();

  let _thumbRT = null;
  let _thumbCam = null;
  function captureChar3DThumb(charId) {
    if (!renderer || !scene || !player.mesh) return;
    try {
      const w = 128, h = 160;
      if (!_thumbRT) _thumbRT = new THREE.WebGLRenderTarget(w, h);
      if (!_thumbCam) _thumbCam = new THREE.PerspectiveCamera(32, w / h, 0.1, 40);

      // Posiciona câmera de retrato olhando de frente (+leve ângulo) para o rosto/tronco do personagem
      const targetY = player.pos.y + 1.24;
      const fwdAngle = player.yaw;
      const camAngle = fwdAngle + 0.22;
      _thumbCam.position.set(
        player.pos.x + Math.sin(camAngle) * 1.35,
        player.pos.y + 1.32,
        player.pos.z + Math.cos(camAngle) * 1.35
      );
      _thumbCam.lookAt(player.pos.x, targetY, player.pos.z);

      const prevTarget = renderer.getRenderTarget();
      const prevVis = player.mesh.visible;
      player.mesh.visible = true;
      player.mesh.updateMatrixWorld(true);

      renderer.setRenderTarget(_thumbRT);
      renderer.clear();
      renderer.render(scene, _thumbCam);

      const buf = new Uint8Array(w * h * 4);
      renderer.readRenderTargetPixels(_thumbRT, 0, 0, w, h, buf);
      renderer.setRenderTarget(prevTarget);
      player.mesh.visible = prevVis;

      const cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      const ctx = cv.getContext('2d');
      const imgData = ctx.createImageData(w, h);
      // WebGL lê de baixo para cima -> inverte Y
      for (let y = 0; y < h; y++) {
        const srcRow = (h - 1 - y) * w * 4;
        const dstRow = y * w * 4;
        for (let x = 0; x < w * 4; x++) {
          imgData.data[dstRow + x] = buf[srcRow + x];
        }
      }
      ctx.putImageData(imgData, 0, 0);
      const url = cv.toDataURL('image/jpeg', 0.86);
      const card = document.querySelector(`#char-pills .char-card[data-char="${charId}"] .char-thumb`);
      if (card) card.src = url;
      try { localStorage.setItem('brasilrp_char_thumb_v1_' + charId, url); } catch (_) {}
    } catch (_) {}
  }

  // Auto-rigging anatômico para malhas em T-pose sem esqueleto (ex: Protagonistas 1, 2 e 3 + NPCs femininas)
  function autoRigTPoseToSkinned(rawGroup, opts = {}) {
    rawGroup.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(rawGroup);
    if (box.isEmpty()) return rawGroup;
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const H = Math.max(0.01, size.y);
    const W = Math.max(0.01, size.x);
    const D = Math.max(0.01, size.z);
    const minY = box.min.y;
    const cx = center.x;
    const cz = center.z;
    const femaleRig = !!(opts && opts.femaleRig);
    const aPose = !!(opts && opts.aPose);

    // Cria hierarquia de 15 ossos (ou 18 se femaleRig: +CC_Base_L_Breast, CC_Base_R_Breast, HairBack) compatível com buildCustomRigMap
    const bHips = new THREE.Bone(); bHips.name = 'Hips'; bHips.position.set(cx, minY + H * 0.52, cz);
    const bSpine = new THREE.Bone(); bSpine.name = 'Spine'; bSpine.position.set(0, H * 0.10, 0);
    const bChest = new THREE.Bone(); bChest.name = 'Spine2'; bChest.position.set(0, H * 0.16, 0);
    const bNeck = new THREE.Bone(); bNeck.name = 'Neck'; bNeck.position.set(0, H * 0.08, 0);
    const bHead = new THREE.Bone(); bHead.name = 'Head'; bHead.position.set(0, H * 0.06, 0);

    const shoulderX = Math.min(W * 0.13, H * 0.115);
    const elbowDX = aPose ? Math.max(W * 0.14, H * 0.105) : Math.max(W * 0.16, H * 0.14);
    const elbowDY = aPose ? (-H * 0.135) : 0;
    const bArmL = new THREE.Bone(); bArmL.name = 'LeftArm'; bArmL.position.set(shoulderX, H * 0.12, 0);
    const bForeL = new THREE.Bone(); bForeL.name = 'LeftForeArm'; bForeL.position.set(elbowDX, elbowDY, 0);
    const bArmR = new THREE.Bone(); bArmR.name = 'RightArm'; bArmR.position.set(-shoulderX, H * 0.12, 0);
    const bForeR = new THREE.Bone(); bForeR.name = 'RightForeArm'; bForeR.position.set(-elbowDX, elbowDY, 0);

    const hipLegX = Math.min(W * 0.065, H * 0.06);
    const bThighL = new THREE.Bone(); bThighL.name = 'LeftUpLeg'; bThighL.position.set(hipLegX, -H * 0.02, 0);
    const bCalfL = new THREE.Bone(); bCalfL.name = 'LeftLeg'; bCalfL.position.set(0, -H * 0.23, 0);
    const bFootL = new THREE.Bone(); bFootL.name = 'LeftFoot'; bFootL.position.set(0, -H * 0.21, 0);
    const bThighR = new THREE.Bone(); bThighR.name = 'RightUpLeg'; bThighR.position.set(-hipLegX, -H * 0.02, 0);
    const bCalfR = new THREE.Bone(); bCalfR.name = 'RightLeg'; bCalfR.position.set(0, -H * 0.23, 0);
    const bFootR = new THREE.Bone(); bFootR.name = 'RightFoot'; bFootR.position.set(0, -H * 0.21, 0);

    bHips.add(bSpine, bThighL, bThighR);
    bSpine.add(bChest);
    bChest.add(bNeck, bArmL, bArmR);
    bNeck.add(bHead);
    bArmL.add(bForeL);
    bArmR.add(bForeR);
    bThighL.add(bCalfL);
    bCalfL.add(bFootL);
    bThighR.add(bCalfR);
    bCalfR.add(bFootR);

    // Índices: 0:Hips, 1:Spine, 2:Chest, 3:Neck, 4:Head, 5:ArmL, 6:ForeL, 7:ArmR, 8:ForeR, 9:ThighL, 10:CalfL, 11:FootL, 12:ThighR, 13:CalfR, 14:FootR
    // + 15:HairBack, 16:ClothCoatBack, 17:ClothCoatFront (+ 18:CC_Base_L_Breast, 19:CC_Base_R_Breast se femaleRig)
    const bHairBack = new THREE.Bone(); bHairBack.name = 'HairBack'; bHairBack.position.set(0, -H * 0.02, -D * 0.14);
    const bClothBack = new THREE.Bone(); bClothBack.name = 'ClothCoatBack'; bClothBack.position.set(0, -H * 0.06, -D * 0.14);
    const bClothFront = new THREE.Bone(); bClothFront.name = 'ClothCoatFront'; bClothFront.position.set(0, -H * 0.06, D * 0.14);
    bHead.add(bHairBack);
    bSpine.add(bClothBack, bClothFront);
    const bones = [bHips, bSpine, bChest, bNeck, bHead, bArmL, bForeL, bArmR, bForeR, bThighL, bCalfL, bFootL, bThighR, bCalfR, bFootR, bHairBack, bClothBack, bClothFront];
    if (femaleRig) {
      const bBustL = new THREE.Bone(); bBustL.name = 'CC_Base_L_Breast'; bBustL.position.set(shoulderX * 0.44, -H * 0.05, D * 0.22);
      const bBustR = new THREE.Bone(); bBustR.name = 'CC_Base_R_Breast'; bBustR.position.set(-shoulderX * 0.44, -H * 0.05, D * 0.22);
      bChest.add(bBustL, bBustR);
      bones.push(bBustL, bBustR);
    }
    const skeleton = new THREE.Skeleton(bones);

    const outGroup = new THREE.Group();
    outGroup.add(bHips);
    outGroup.updateMatrixWorld(true);
    skeleton.calculateInverses();

    const yHip = minY + H * 0.52;
    const ySpine = minY + H * 0.62;
    const yChest = minY + H * 0.78;
    const yShoulder = minY + H * 0.72;
    const yNeck = minY + H * 0.85;
    const yHead = minY + H * 0.90;
    const yKnee = minY + H * 0.27;
    const yAnkle = minY + H * 0.06;
    const torsoHalfW = shoulderX * 1.05;
    const elbowAbsX = shoulderX + elbowDX;
    const blendArm = Math.max(0.03, H * 0.045);
    const blendLeg = Math.max(0.03, H * 0.045);

    const _v = new THREE.Vector3();
    const meshesToConvert = [];
    rawGroup.traverse((o) => { if (o.isMesh && o.geometry) meshesToConvert.push(o); });
    let eyeMaxZ = cz + D * 0.25;

    for (const m of meshesToConvert) {
      const geo = m.geometry.clone();
      geo.applyMatrix4(m.matrixWorld);
      const posAttr = geo.attributes.position;
      const vCount = posAttr.count;
      const skinIdx = new Uint16Array(vCount * 4);
      const skinWgt = new Float32Array(vCount * 4);

      for (let i = 0; i < vCount; i++) {
        _v.fromBufferAttribute(posAttr, i);
        const dx = _v.x - cx;
        const dz = _v.z - cz;
        const absX = Math.abs(dx);
        const y = _v.y;
        if (femaleRig && y >= minY + H * 0.89 && y <= minY + H * 0.96 && absX < H * 0.05 && _v.z > eyeMaxZ) {
          eyeMaxZ = _v.z;
        }
        let b0 = 0, w0 = 1, b1 = 0, w1 = 0;

        const aPoseArmMinY = minY + H * 0.42;
        const aPoseArmMaxY = minY + H * 0.87;
        const aPoseShoulderY = minY + H * 0.80;
        const aPoseTorsoCut = y >= minY + H * 0.70 ? (shoulderX * 0.96) : (H * 0.132);
        const isArmVertex = aPose
          ? (y >= aPoseArmMinY && y <= aPoseArmMaxY && absX > aPoseTorsoCut)
          : (y >= yShoulder && absX > torsoHalfW);

        if (isArmVertex) {
          const isL = dx >= 0;
          const armB = isL ? 5 : 7;
          const foreB = isL ? 6 : 8;
          if (aPose) {
            const armDist = Math.hypot(Math.max(0, absX - shoulderX), Math.max(0, aPoseShoulderY - y));
            const elbowLen = Math.hypot(elbowDX, elbowDY);
            if (absX < aPoseTorsoCut + blendArm && y >= minY + H * 0.68) {
              const t = (absX - aPoseTorsoCut) / blendArm;
              b0 = 2; w0 = 1 - t;
              b1 = armB; w1 = t;
            } else if (armDist < elbowLen - blendArm) {
              b0 = armB; w0 = 1;
            } else if (armDist < elbowLen + blendArm) {
              const t = (armDist - (elbowLen - blendArm)) / (2 * blendArm);
              b0 = armB; w0 = 1 - t;
              b1 = foreB; w1 = t;
            } else {
              b0 = foreB; w0 = 1;
            }
          } else if (absX < torsoHalfW + blendArm) {
            const t = (absX - torsoHalfW) / blendArm;
            b0 = 2; w0 = 1 - t;
            b1 = armB; w1 = t;
          } else if (absX < elbowAbsX - blendArm) {
            b0 = armB; w0 = 1;
          } else if (absX < elbowAbsX + blendArm) {
            const t = (absX - (elbowAbsX - blendArm)) / (2 * blendArm);
            b0 = armB; w0 = 1 - t;
            b1 = foreB; w1 = t;
          } else {
            b0 = foreB; w0 = 1;
          }
        } else if (y < yHip + blendLeg * 0.5) {
          const isL = dx >= 0;
          const thighB = isL ? 9 : 12;
          const calfB = isL ? 10 : 13;
          const footB = isL ? 11 : 14;
          if (y > yHip - blendLeg * 0.5) {
            const t = (y - (yHip - blendLeg * 0.5)) / blendLeg;
            b0 = thighB; w0 = 1 - t;
            b1 = 0; w1 = t;
          } else if (y > yKnee + blendLeg) {
            b0 = thighB; w0 = 1;
          } else if (y > yKnee - blendLeg) {
            const t = (y - (yKnee - blendLeg)) / (2 * blendLeg);
            b0 = calfB; w0 = 1 - t;
            b1 = thighB; w1 = t;
          } else if (y > yAnkle + blendLeg * 0.6) {
            b0 = calfB; w0 = 1;
          } else if (y > yAnkle - blendLeg * 0.6) {
            const t = (y - (yAnkle - blendLeg * 0.6)) / (1.2 * blendLeg);
            b0 = footB; w0 = 1 - t;
            b1 = calfB; w1 = t;
          } else {
            b0 = footB; w0 = 1;
          }
        } else if (y < ySpine) {
          const t = (y - yHip) / Math.max(0.01, ySpine - yHip);
          b0 = 0; w0 = 1 - t; b1 = 1; w1 = t;
          // Física da barra de roupas/jaqueta na cintura (frente e costas)
          if (dz < -D * 0.06) {
            const cw = Math.min(0.65, (-dz - D * 0.06) / Math.max(0.01, D * 0.18));
            b0 = 1; w0 = 1 - cw; b1 = 16; w1 = cw;
          } else if (dz > D * 0.10) {
            const cw = Math.min(0.55, (dz - D * 0.10) / Math.max(0.01, D * 0.18));
            b0 = 1; w0 = 1 - cw; b1 = 17; w1 = cw;
          }
        } else if (y < yChest) {
          const t = (y - ySpine) / Math.max(0.01, yChest - ySpine);
          b0 = 1; w0 = 1 - t; b1 = 2; w1 = t;
          if (femaleRig && y >= minY + H * 0.65 && y <= minY + H * 0.78 && absX <= torsoHalfW && dz > D * 0.08) {
            const bw = Math.min(0.92, (dz - D * 0.08) / Math.max(0.01, D * 0.22));
            b0 = 2; w0 = 1 - bw;
            b1 = dx >= 0 ? 18 : 19; w1 = bw;
          } else if (femaleRig && y >= minY + H * 0.63 && dz < -D * 0.04) {
            const hw = Math.min(0.85, (-dz - D * 0.04) / Math.max(0.01, D * 0.20));
            b0 = 2; w0 = 1 - hw;
            b1 = 15; w1 = hw;
          }
        } else if (y < yNeck) {
          const t = (y - yChest) / Math.max(0.01, yNeck - yChest);
          b0 = 2; w0 = 1 - t; b1 = 3; w1 = t;
          if (femaleRig && dz < -D * 0.04) {
            const hw = Math.min(0.85, (-dz - D * 0.04) / Math.max(0.01, D * 0.20));
            b0 = 3; w0 = 1 - hw; b1 = 15; w1 = hw;
          }
        } else if (y < yHead) {
          const t = (y - yNeck) / Math.max(0.01, yHead - yNeck);
          b0 = 3; w0 = 1 - t; b1 = 4; w1 = t;
          if (dz < -D * 0.04) {
            const hw = Math.min(femaleRig ? 0.85 : 0.45, (-dz - D * 0.04) / Math.max(0.01, D * 0.20));
            b0 = 4; w0 = 1 - hw; b1 = 15; w1 = hw;
          }
        } else {
          b0 = 4; w0 = 1;
          if (dz < -D * 0.03 || y > minY + H * 0.955) {
            const hw = Math.min(femaleRig ? 0.85 : 0.55, Math.max(0.25, (-dz - D * 0.02) / Math.max(0.01, D * 0.18)));
            b0 = 4; w0 = 1 - hw; b1 = 15; w1 = hw;
          }
        }

        const o = i * 4;
        skinIdx[o] = b0; skinIdx[o + 1] = b1;
        skinWgt[o] = w0; skinWgt[o + 1] = w1;
      }

      geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIdx, 4));
      geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWgt, 4));
      // OBRIGATÓRIO no Three.js r128: material.skinning = true para o shader deformar pelos ossos!
      const enableSkinMat = (mat) => {
        if (!mat) return mat;
        const cloned = mat.clone ? mat.clone() : mat;
        cloned.skinning = true;
        if (aPose) cloned.side = THREE.DoubleSide;
        cloned.needsUpdate = true;
        return cloned;
      };
      const skMat = Array.isArray(m.material) ? m.material.map(enableSkinMat) : enableSkinMat(m.material);
      const skMesh = new THREE.SkinnedMesh(geo, skMat);
      skMesh.castShadow = m.castShadow;
      skMesh.receiveShadow = m.receiveShadow;
      skMesh.frustumCulled = false;
      skMesh.bind(skeleton);
      outGroup.add(skMesh);
    }

    if (femaleRig) {
      // Pálpebras cor de pele anexadas ao osso Head para piscar sincronizado (animateJobNpcBones)
      const lidMat = new THREE.MeshStandardMaterial({ color: 0xe6b599, roughness: 0.58, metalness: 0.0 });
      const lidGeo = new THREE.SphereGeometry(H * 0.0095, 10, 8);
      lidGeo.scale(1.35, 0.72, 0.65);
      const eyeYLocal = H * 0.028;
      const eyeXOff = H * 0.021;
      const eyeZLocal = Math.max(D * 0.22, eyeMaxZ - cz - H * 0.008);
      const eyelidL = new THREE.Mesh(lidGeo, lidMat);
      eyelidL.position.set(eyeXOff, eyeYLocal, eyeZLocal);
      eyelidL.scale.y = 0.05;
      eyelidL.visible = false;
      const eyelidR = new THREE.Mesh(lidGeo, lidMat);
      eyelidR.position.set(-eyeXOff, eyeYLocal, eyeZLocal);
      eyelidR.scale.y = 0.05;
      eyelidR.visible = false;
      bHead.add(eyelidL, eyelidR);
      outGroup.userData.eyelids = { eyelidL, eyelidR };
    }

    // Pose neutra A-pose: em modelos já em A-pose (Protagonistas GTA V) faz ajuste suave sem empurrar braços para dentro do torso!
    if (aPose) {
      bArmL.rotation.z = -0.14;
      bArmR.rotation.z = 0.14;
      bForeL.rotation.y = 0.08;
      bForeR.rotation.y = -0.08;
    } else {
      bArmL.rotation.z = -0.58;
      bArmR.rotation.z = 0.58;
      bForeL.rotation.y = 0.10;
      bForeR.rotation.y = -0.10;
    }
    outGroup.updateMatrixWorld(true);
    return outGroup;
  }

  async function selectPlayableCharacter(charId, silent) {
    if (!silent && window.BrasilGTA5Audio && window.BrasilGTA5Audio.playSfx) {
      window.BrasilGTA5Audio.playSfx('playerSwitch', 0.72, 1.0);
    }
    if (!PLAYABLE_CHARS[charId]) charId = 'cool_man';
    const info = PLAYABLE_CHARS[charId];
    if (playerCharLoading) return;
    save.playerChar = charId;
    persistSave();
    document.querySelectorAll('#char-pills .char-card').forEach((b) => {
      b.classList.toggle('active', b.dataset.char === charId);
    });

    if (playableCharCache[charId]) {
      applyPlayerMeshObject(charId, playableCharCache[charId]);
      requestAnimationFrame(() => captureChar3DThumb(charId));
      if (!silent) showToast('👤 Personagem: ' + info.label);
      return;
    }

    playerCharLoading = true;
    if (!silent) showToast('⏳ Carregando ' + info.label + '...');
    try {
      let built;
      if (info.kind === 'gta5_pack') {
        if (!gta5PackRawCache) {
          gta5PackRawCache = await loadGLB(info.path);
          gta5PackRawCache.updateMatrixWorld(true);
        }
        const sub = new THREE.Group();
        const _b = new THREE.Box3();
        const _c = new THREE.Vector3();
        gta5PackRawCache.traverse((o) => {
          if (o.isMesh && o.geometry) {
            _b.setFromObject(o);
            _b.getCenter(_c);
            if (_c.x >= info.minX && _c.x < info.maxX) {
              const g = o.geometry.clone();
              g.applyMatrix4(o.matrixWorld);
              const cm = new THREE.Mesh(g, o.material);
              cm.castShadow = o.castShadow;
              cm.receiveShadow = o.receiveShadow;
              sub.add(cm);
            }
          }
        });
        const riggedSub = autoRigTPoseToSkinned(sub, { aPose: true });
        const isFemChar = (charId === 'gta5_woman' || charId === 'gta5_beach_f');
        built = normalizeCustomCharScene(riggedSub, isFemChar ? 1.68 : 1.76);
      } else {
        const raw = await loadGLB(info.path);
        if (info.kind === 'npc1') {
          built = raw;
        } else if (info.kind === 'npc2') {
          built = wrapDoaNpcScene(raw);
        } else if (info.kind === 'mixamo_anim') {
          built = normalizeMixamoAnimChar(raw, 1.48);
        } else if (info.kind === 'gta5_ped') {
          const isFemChar = (charId === 'gta5_woman' || charId === 'gta5_beach_f');
          built = normalizeCustomCharScene(raw, isFemChar ? 1.68 : 1.76);
          built.userData.isGta5Ped = true;
          built.userData.customArmDownZ = info.armDownZ !== undefined ? info.armDownZ : 0.14;
        } else {
          const isFemChar = (charId === 'gta5_woman' || charId === 'gta5_beach_f');
          built = normalizeCustomCharScene(raw, isFemChar ? 1.68 : 1.76);
        }
      }
      playableCharCache[charId] = built;
      applyPlayerMeshObject(charId, built);
      requestAnimationFrame(() => captureChar3DThumb(charId));
      if (!silent) showToast('✅ Personagem: ' + info.label);
    } catch (err) {
      console.error(err);
      showToast('❌ Erro ao carregar ' + info.label);
    } finally {
      playerCharLoading = false;
    }
  }

  document.querySelectorAll('#char-pills .char-card').forEach((btn) => {
    btn.onclick = () => {
      AudioFX.beep(700, 0.08, 'triangle', 0.09);
      selectPlayableCharacter(btn.dataset.char, false);
    };
  });

  let _carPillToken = 0;
  document.querySelectorAll('#car-pills .pill-btn').forEach((btn) => {
    btn.onclick = async () => {
      const myToken = ++_carPillToken;
      setActivePill('#car-pills', btn);
      const key = btn.dataset.car;
      save.starterCar = key;
      persistSave();
      if (!player.inCar) {
        if (!vehicleTemplates[key]) {
          showToast('🚗 Carregando modelo do veículo...', 1800);
          await ensureVehicleTemplate(key);
        }
        if (myToken !== _carPillToken) return;
        if (!vehicleTemplates[key]) {
          showToast('❌ Falha ao carregar veículo: ' + key, 2800);
          return;
        }
        let p, y;
        if (vehicles.length > 0 && vehicles[0]) {
          const first = vehicles[0];
          p = first.pos.clone();
          y = first.yaw;
          scene.remove(first.mesh);
          vehicles.shift();
        } else {
          const refP = player.pos;
          const roadPt = findClearRoadPointNear(refP.x + 5.0, refP.z + 5.0, refP.y);
          p = new THREE.Vector3(roadPt.x, roadPt.y + 0.04, roadPt.z);
          y = 0;
        }
        const nv = spawnVehicle(key, p.x, p.y, p.z, y);
        if (nv) {
          const idx = vehicles.indexOf(nv);
          if (idx > 0) { vehicles.splice(idx, 1); vehicles.unshift(nv); }
        }
      }
      AudioFX.beep(660, 0.08, 'triangle', 0.1);
    };
  });

  document.querySelectorAll('#paint-swatches .color-swatch').forEach((sw) => {
    sw.onclick = () => {
      document.querySelectorAll('#paint-swatches .color-swatch').forEach((s) => s.classList.remove('active'));
      sw.classList.add('active');
      save.paint = sw.dataset.color;
      persistSave();
      if (vehicles[0]) paintVehicle(vehicles[0], save.paint);
    };
  });

  el('lobby-audio-btn').onclick = () => {
    soundEnabled = !soundEnabled;
    save.soundEnabled = soundEnabled;
    persistSave();
    el('lobby-audio-btn').classList.toggle('active', soundEnabled);
    el('lobby-audio-btn').textContent = soundEnabled ? 'ÁUDIO: ON' : 'ÁUDIO: OFF';
    if (!soundEnabled) {
      AudioFX.updateEngine(false, 0);
      GtaRadio.stop(true);
    }
  };
  if (el('lobby-burnout-btn')) {
    el('lobby-burnout-btn').onclick = () => {
      const next = save.burnoutEnabled === false;
      save.burnoutEnabled = next;
      persistSave();
      el('lobby-burnout-btn').classList.toggle('active', next);
      el('lobby-burnout-btn').textContent = next ? 'BURNOUT: ON' : 'BURNOUT: OFF';
      showToast(next ? '🔥 Burnout ATIVADO (segure Freio + Acelerador parado)' : '🔥 Burnout DESATIVADO', 2600);
    };
  }
  if (el('lobby-debug-btn')) {
    el('lobby-debug-btn').onclick = () => {
      const next = !save.debugHud;
      save.debugHud = next;
      persistSave();
      if (ui.fpsText) ui.fpsText.classList.toggle('hidden', !next);
      if (ui.fpsSep) ui.fpsSep.classList.toggle('hidden', !next);
      el('lobby-debug-btn').classList.toggle('active', next);
      el('lobby-debug-btn').textContent = next ? 'DEBUG: ON' : 'DEBUG: OFF';
      showToast(next ? 'Modo Debug ATIVADO (FPS / DC / kΔ / ms)' : 'Modo Debug DESATIVADO');
    };
  }
  el('lobby-doors-btn').onclick = () => {
    if (vehicles[0]) { vehicles[0].doorsOpen = !vehicles[0].doorsOpen; vehicles[0].doorAutoTimer = 0; el('lobby-doors-btn').classList.toggle('active', vehicles[0].doorsOpen); }
  };
  el('lobby-lights-btn').onclick = () => {
    if (vehicles[0]) { vehicles[0].lightsOn = !vehicles[0].lightsOn; el('lobby-lights-btn').classList.toggle('active', vehicles[0].lightsOn); }
  };

  // Sliders de sensibilidade (Toque & Controle Bluetooth)
  const camSensSlider = el('camSensSlider');
  const camSensVal = el('camSensVal');
  const padSensSlider = el('padSensSlider');
  const padSensVal = el('padSensVal');
  if (camSensSlider) {
    camSensSlider.value = save.camSens || 1.0;
    camSensVal.textContent = Number(camSensSlider.value).toFixed(1) + 'x';
    camSensSlider.oninput = () => {
      save.camSens = parseFloat(camSensSlider.value) || 1.0;
      camSensVal.textContent = save.camSens.toFixed(1) + 'x';
      persistSave();
    };
  }
  if (padSensSlider) {
    padSensSlider.value = save.padSens || 1.0;
    padSensVal.textContent = Number(padSensSlider.value).toFixed(1) + 'x';
    padSensSlider.oninput = () => {
      save.padSens = parseFloat(padSensSlider.value) || 1.0;
      padSensVal.textContent = save.padSens.toFixed(1) + 'x';
      persistSave();
    };
  }

  // --- Gerenciador de Texturas HD Offline (Los Santos) apenas em disco ---
  (function setupLsHdOfflineDownloader() {
    const btnDl = el('btnLsHdDownload');
    const btnPause = el('btnLsHdPause');
    const btnClear = el('btnLsHdClear');
    const diskLbl = el('lsHdDiskUsage');
    const progWrap = el('lsHdProgressWrap');
    const progFill = el('lsHdProgressFill');
    const statusTxt = el('lsHdStatusText');
    if (!btnDl || !btnPause || !btnClear) return;

    let pollTimer = null;
    let jsFallbackAbort = null;

    const fmtMb = (bytes) => (Number(bytes || 0) / (1024 * 1024)).toFixed(1) + ' MB';

    const refreshDiskLabel = () => {
      if (!diskLbl) return;
      if (window.BrasilNative && typeof window.BrasilNative.getLsHdCacheSizeBytes === 'function') {
        try {
          const b = window.BrasilNative.getLsHdCacheSizeBytes();
          diskLbl.textContent = fmtMb(b) + ' em disco';
          return;
        } catch (e) {}
      }
      diskLbl.textContent = 'Cache nativo após atualizar APK';
    };

    const setDownloadingUI = (active) => {
      btnDl.classList.toggle('hidden', active);
      btnPause.classList.toggle('hidden', !active);
      if (progWrap) progWrap.classList.remove('hidden');
    };

    const pollNativeStatus = () => {
      if (!window.BrasilNative || typeof window.BrasilNative.getLsHdPreloadStatus !== 'function') return;
      try {
        const st = JSON.parse(window.BrasilNative.getLsHdPreloadStatus() || '{}');
        const total = Math.max(1, st.totalFiles || 1);
        const done = st.doneFiles || 0;
        const pct = Math.min(100, Math.round((done / total) * 100));
        if (progFill) progFill.style.width = pct + '%';
        if (statusTxt) {
          statusTxt.textContent = st.running
            ? `Baixando para disco: ${done}/${st.totalFiles} arquivos (${pct}%) • ${fmtMb(st.downloadedBytes)}`
            : (st.paused ? `Pausado em ${done}/${st.totalFiles} (${pct}%)` : `Concluído: ${done}/${st.totalFiles} arquivos • ${fmtMb(st.downloadedBytes)}`);
        }
        refreshDiskLabel();
        if (!st.running) {
          clearInterval(pollTimer);
          pollTimer = null;
          setDownloadingUI(false);
          if (!st.paused && done >= total && total > 1) {
            showToast('✅ Texturas HD de Los Santos salvas em disco!', 3200);
          }
        }
      } catch (e) {}
    };

    btnDl.onclick = async () => {
      if (!window.BrasilLosSantos || !window.BrasilLosSantos.getHdPreloadManifestItems) {
        showToast('Aguarde o módulo de Los Santos inicializar.', 2400);
        return;
      }
      setDownloadingUI(true);
      if (statusTxt) statusTxt.textContent = 'Obtendo manifesto de Los Santos...';
      if (progFill) progFill.style.width = '2%';
      try {
        const items = await window.BrasilLosSantos.getHdPreloadManifestItems();
        if (!items || items.length === 0) {
          setDownloadingUI(false);
          if (statusTxt) statusTxt.textContent = 'Nenhum arquivo HD encontrado no manifesto.';
          return;
        }
        if (window.BrasilNative && typeof window.BrasilNative.startLsHdPreload === 'function') {
          const ok = window.BrasilNative.startLsHdPreload(JSON.stringify(items));
          if (ok) {
            if (pollTimer) clearInterval(pollTimer);
            pollTimer = setInterval(pollNativeStatus, 250);
            pollNativeStatus();
            return;
          }
        }
        // Fallback JS (para Web/APK antigo)
        jsFallbackAbort = new AbortController();
        let done = 0;
        let bytes = 0;
        const total = items.length;
        let cursor = 0;
        const worker = async () => {
          while (cursor < total && !jsFallbackAbort.signal.aborted) {
            const it = items[cursor++];
            try {
              const res = await fetch(it.url, { signal: jsFallbackAbort.signal });
              if (res.ok) {
                const buf = await res.arrayBuffer();
                bytes += buf.byteLength;
              }
            } catch (e) {}
            done++;
            const pct = Math.round((done / total) * 100);
            if (progFill) progFill.style.width = pct + '%';
            if (statusTxt) statusTxt.textContent = `Cacheando: ${done}/${total} (${pct}%) • ${fmtMb(bytes)}`;
          }
        };
        await Promise.all([worker(), worker(), worker(), worker()]);
        setDownloadingUI(false);
        refreshDiskLabel();
      } catch (e) {
        setDownloadingUI(false);
        if (statusTxt) statusTxt.textContent = 'Erro ao iniciar download.';
      }
    };

    btnPause.onclick = () => {
      if (window.BrasilNative && typeof window.BrasilNative.pauseLsHdPreload === 'function') {
        window.BrasilNative.pauseLsHdPreload();
        pollNativeStatus();
      }
      if (jsFallbackAbort) {
        jsFallbackAbort.abort();
        jsFallbackAbort = null;
      }
      setDownloadingUI(false);
    };

    btnClear.onclick = () => {
      if (window.BrasilNative && typeof window.BrasilNative.clearLsHdCache === 'function') {
        window.BrasilNative.clearLsHdCache();
        refreshDiskLabel();
        if (progFill) progFill.style.width = '0%';
        if (statusTxt) statusTxt.textContent = 'Cache HD limpo!';
        showToast('🗑️ Cache HD de Los Santos limpo!', 2400);
      } else {
        showToast('Instale o novo APK para gerenciar o cache nativo.', 2600);
      }
    };

    refreshDiskLabel();
  })();

  // --- Suporte Completo a Controles / Joystick Bluetooth (Gamepad API) ---
  const padState = {
    prevBtns: [],
    joyX: 0,
    joyY: 0,
    gas: false,
    brake: false,
    drift: false,
    nitro: false,
    steer: 0,
    active: false,
    touchOverride: false,
    menuFocusEl: null,
    navCooldown: 0
  };

  let _gpLegendEl = null;
  let _gpLegendLastMode = '';
  function updateGamepadLegend(modeKey) {
    if (!document.body.classList.contains('gamepad-mode') || gameMode !== 'playing') {
      if (_gpLegendEl) _gpLegendEl.style.display = 'none';
      return;
    }
    if (!_gpLegendEl) {
      _gpLegendEl = document.createElement('div');
      _gpLegendEl.id = 'gamepadLegendBar';
      _gpLegendEl.style.cssText = 'position:fixed;left:50%;bottom:8px;transform:translateX(-50%);z-index:48;pointer-events:none;background:rgba(10,14,22,0.78);color:#e2e8f0;font:700 10.5px/1.35 system-ui,sans-serif;padding:5px 12px;border-radius:10px;border:1px solid rgba(255,255,255,0.16);backdrop-filter:blur(4px);white-space:nowrap;letter-spacing:0.3px;';
      document.body.appendChild(_gpLegendEl);
    }
    _gpLegendEl.style.display = 'block';
    if (_gpLegendLastMode === modeKey) return;
    _gpLegendLastMode = modeKey;
    const maps = {
      aim:  'LT Mirar • RT Atirar • R3 Zoom 1-8x • B Rolar • RB Cover • X Recarregar • LB Armas',
      foot: 'A Pular/Paraq • B Correr/Rolar • X Soco/Rec • Y Carro/Avião • LT Mira • RT Tiro • LB Armas • RB Cover • L3 Agachar • R3 Câm • ↑Cel ↓Pers ←Voz →Chat',
      car:  'RT Acelerar • LT Freio/Ré • A Drift • B/RB Nitro • X Câm • Y Sair • LB/L3 Buzina • R3 Zoom • ↑Farol ↓Portas ←Rádio →Cel',
      heli: 'RT/A Subir • LT/B Descer • LB/RB Giro • X Câm • Y Sair • L3 Centr • R3 Zoom • ↑Farol ↓Hover ←Rádio →Cel'
    };
    _gpLegendEl.textContent = maps[modeKey] || maps.foot;
  }

  function setGamepadUiMode(enabled) {
    if (enabled) {
      document.body.classList.add('gamepad-mode');
    } else {
      document.body.classList.remove('gamepad-mode');
      if (_gpLegendEl) _gpLegendEl.style.display = 'none';
      if (padState.menuFocusEl) {
        padState.menuFocusEl.classList.remove('gp-focus');
        padState.menuFocusEl = null;
      }
    }
  }

  // Ao tocar na tela touch mesmo com controle Bluetooth conectado, libera os controles touch imediatamente!
  window.addEventListener('touchstart', () => {
    if (document.body.classList.contains('gamepad-mode') || !padState.touchOverride) {
      if (padState.active || document.body.classList.contains('gamepad-mode')) {
        padState.touchOverride = true;
        padState.joyX = 0; padState.joyY = 0;
        padState.gas = false; padState.gasAmount = 0; padState.brake = false;
        padState.drift = false; padState.nitro = false; padState.steer = 0;
        setGamepadUiMode(false);
      }
    }
  }, { passive: true, capture: true });

  window.addEventListener('gamepadconnected', (e) => {
    padState.touchOverride = false;
    setGamepadUiMode(true);
    showToast(`🎮 Controle conectado: ${e.gamepad.id.slice(0, 26)} (Toque na tela para liberar controles touch)`, 3400);
  });
  window.addEventListener('gamepaddisconnected', () => {
    padState.active = false; padState.touchOverride = false; padState.joyX = 0; padState.joyY = 0;
    padState.gas = false; padState.gasAmount = 0; padState.brake = false; padState.drift = false; padState.nitro = false; padState.steer = 0;
    setGamepadUiMode(false);
    showToast('🎮 Controle desconectado');
  });

  function getActiveMenuContainer() {
    const isOpen = (id) => {
      const m = el(id);
      return m && !m.classList.contains('hidden');
    };
    if (isOpen('gta5WeaponWheelOverlay')) return { el: el('gta5WeaponWheelOverlay'), closeBtn: el('gta5WwEquipBtn') };
    if (isOpen('gta5CharWheel')) return { el: el('gta5CharWheel'), closeBtn: null };
    if (isOpen('updateModal')) return { el: el('updateModal'), closeBtn: el('btnCloseUpdate') };
    if (isOpen('pauseModal')) return { el: el('pauseModal'), closeBtn: el('btnPauseResume') };
    if (isOpen('creditsModal')) return { el: el('creditsModal'), closeBtn: el('btnCloseCredits') };
    if (isOpen('bankModal')) return { el: el('bankModal'), closeBtn: el('btnCloseBank') };
    if (isOpen('jobModal')) return { el: el('jobModal'), closeBtn: el('btnCloseJob') };
    if (isOpen('safehouseModal')) return { el: el('safehouseModal'), closeBtn: el('btnCloseSafehouse') };
    if (isOpen('phoneModal')) return { el: el('phoneModal'), closeBtn: el('btnClosePhone') };
    if (isOpen('fullMapModal')) return { el: el('fullMapModal'), closeBtn: el('btnCloseFullMap'), isMap: true };
    if (isOpen('modal-overlay')) return { el: el('modal-overlay'), closeBtn: el('btnCloseSettings') };
    if (gameMode === 'lobby') {
      if (isOpen('lobbyGarageDrawer')) return { el: el('lobbyGarageDrawer'), closeBtn: el('btnLobbyGarage') };
      if (isOpen('lobby3d')) return { el: el('lobby3d'), closeBtn: null, isLobby: true };
    }
    return null;
  }

  function updateGamepadMenuNav(dt, lx, ly, btn, justPressed, menuCtx) {
    if (padState.navCooldown > 0) padState.navCooldown -= dt;

    const candidates = Array.from(
      menuCtx.el.querySelectorAll('button, .pill-btn, .char-card, .color-swatch, .lobby-sq-btn, .lobby-play-gta, .phone-app, .phone-close')
    ).filter((node) => {
      if (node.disabled) return false;
      const r = node.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(node).visibility !== 'hidden';
    });

    if (candidates.length === 0) return;

    if (!padState.menuFocusEl || !candidates.includes(padState.menuFocusEl)) {
      if (padState.menuFocusEl) padState.menuFocusEl.classList.remove('gp-focus');
      padState.menuFocusEl = menuCtx.isLobby ? (el('btn-start-game') || candidates[0]) : candidates[0];
      padState.menuFocusEl.classList.add('gp-focus');
    }

    let dirX = 0, dirY = 0;
    if (justPressed(12)) dirY = -1;
    else if (justPressed(13)) dirY = 1;
    else if (justPressed(14)) dirX = -1;
    else if (justPressed(15)) dirX = 1;
    else if (padState.navCooldown <= 0) {
      if (Math.abs(lx) > 0.55 || Math.abs(ly) > 0.55) {
        if (Math.abs(lx) >= Math.abs(ly)) dirX = lx > 0 ? 1 : -1;
        else dirY = ly > 0 ? 1 : -1;
        padState.navCooldown = 0.22;
      }
    }

    if (dirX !== 0 || dirY !== 0) {
      const curRect = padState.menuFocusEl.getBoundingClientRect();
      const cx = curRect.left + curRect.width * 0.5;
      const cy = curRect.top + curRect.height * 0.5;
      let best = null;
      let bestScore = Infinity;

      for (const cand of candidates) {
        if (cand === padState.menuFocusEl) continue;
        const r = cand.getBoundingClientRect();
        const nx = r.left + r.width * 0.5;
        const ny = r.top + r.height * 0.5;
        const dx = nx - cx;
        const dy = ny - cy;
        if (dirX !== 0 && dx * dirX <= 6) continue;
        if (dirY !== 0 && dy * dirY <= 6) continue;
        const primary = dirX !== 0 ? Math.abs(dx) : Math.abs(dy);
        const secondary = dirX !== 0 ? Math.abs(dy) : Math.abs(dx);
        const score = primary + secondary * 2.4;
        if (score < bestScore) {
          bestScore = score;
          best = cand;
        }
      }

      if (!best) {
        const idx = candidates.indexOf(padState.menuFocusEl);
        const step = (dirX > 0 || dirY > 0) ? 1 : -1;
        best = candidates[(idx + step + candidates.length) % candidates.length];
      }

      if (best) {
        padState.menuFocusEl.classList.remove('gp-focus');
        padState.menuFocusEl = best;
        padState.menuFocusEl.classList.add('gp-focus');
        padState.menuFocusEl.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        AudioFX.beep(520, 0.04, 'triangle', 0.05);
      }
    }

    if (menuCtx.isMap) {
      if (justPressed(4) && el('btnMapZoomOut')) el('btnMapZoomOut').click();
      if (justPressed(5) && el('btnMapZoomIn')) el('btnMapZoomIn').click();
    }

    // Botão A (0) = Confirmar/Selecionar | Botão B (1) = Voltar/Fechar | Start (9) = Jogar/Fechar
    if (justPressed(0) && padState.menuFocusEl) {
      padState.menuFocusEl.click();
    } else if (justPressed(1)) {
      if (menuCtx.closeBtn) menuCtx.closeBtn.click();
      else if (menuCtx.isLobby && el('btn-start-game')) el('btn-start-game').click();
    } else if (justPressed(9)) {
      if (menuCtx.isLobby && el('btn-start-game')) el('btn-start-game').click();
      else if (menuCtx.closeBtn) menuCtx.closeBtn.click();
    }
  }

  function pollGamepad(dt) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let gp = null;
    for (let i = 0; i < pads.length; i++) { if (pads[i] && pads[i].connected) { gp = pads[i]; break; } }
    if (!gp) {
      if (padState.active) { padState.active = false; padState.touchOverride = false; setGamepadUiMode(false); }
      return;
    }
    if (!padState.active && !padState.touchOverride) setGamepadUiMode(true);
    padState.active = true;

    const pSens = save.padSens || 1.0;
    const dz = (v) => Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84;
    const lx = dz(gp.axes[0] || 0);
    const ly = dz(gp.axes[1] || 0);
    const rx = dz(gp.axes[2] || 0);
    const ry = dz(gp.axes[3] || 0);

    const btn = (i) => gp.buttons[i] ? gp.buttons[i].pressed : false;
    const val = (i) => gp.buttons[i] ? gp.buttons[i].value : 0;
    const justPressed = (i) => btn(i) && !padState.prevBtns[i];

    // Se o jogador voltou a usar o controle Bluetooth após ter tocado na tela, reativa o modo tela limpa
    const anyPadInput = lx !== 0 || ly !== 0 || rx !== 0 || ry !== 0 ||
      gp.buttons.some((b) => b && (b.pressed || b.value > 0.2));
    if (padState.touchOverride) {
      if (anyPadInput) {
        padState.touchOverride = false;
        setGamepadUiMode(true);
      } else {
        padState.prevBtns = gp.buttons.map((b) => b.pressed);
        return;
      }
    }

    // Se houver algum menu/modal ou lobby aberto, os botões de navegação operam no menu
    const menuCtx = getActiveMenuContainer();
    if (menuCtx) {
      padState.joyX = 0; padState.joyY = 0;
      padState.gas = false; padState.brake = false; padState.drift = false; padState.nitro = false; padState.steer = 0;
      input.sprint = false;
      updateGamepadMenuNav(dt, lx, ly, btn, justPressed, menuCtx);
      padState.prevBtns = gp.buttons.map((b) => b.pressed);
      return;
    }

    if (padState.menuFocusEl) {
      padState.menuFocusEl.classList.remove('gp-focus');
      padState.menuFocusEl = null;
    }

    // Analógico direito: câmera livre 360° completa (inclusive com veículo em movimento!) e interior
    if (rx !== 0 || ry !== 0) {
      applyLookDelta(rx * 3.4 * pSens * dt, ry * 2.1 * pSens * dt, true);
    }

    // Start (9) = Menu/Lobby | Select/Back (8) = Mapa Completo
    if (justPressed(9)) window.togglePauseMenu();
    if (justPressed(8) && el('minimapBtn')) el('minimapBtn').click();

    if (gameMode === 'playing') {
      const g5m = window.BrasilGTA5Mechanics;
      // Qualquer botão X/A/B pula Crash Cam ativa se o jogador quiser
      if (g5m && g5m.isCrashCamActive && g5m.isCrashCamActive() && (justPressed(0) || justPressed(1) || justPressed(2))) {
        g5m.stopCrashCam();
      }

      if (!player.inCar) {
        const ltAimNow = val(6) > 0.35;
        const wasLtAim = Boolean(padState._ltAimActive);
        if (g5m && g5m.setAiming) {
          if (ltAimNow && !wasLtAim) g5m.setAiming(true);
          else if (!ltAimNow && wasLtAim) g5m.setAiming(false);
        }
        padState._ltAimActive = ltAimNow;
        const isAimNow = Boolean(player.aiming || ltAimNow);

        padState.joyX = lx * Math.min(1.2, pSens);
        padState.joyY = ly * Math.min(1.2, pSens);
        input.sprint = !isAimNow && btn(1); // Segurar B = Correr (Sprint)

        // A (0) = Pular ou Abrir Paraquedas em queda livre
        if (justPressed(0)) {
          if (g5m && g5m.isSkydiving && g5m.isSkydiving() && !g5m.isParachuting()) {
            g5m.openParachute();
          } else {
            input.jumpPressed = true;
          }
        }
        // B (1) enquanto mirando ou em cover = Rolamento Tático
        if (justPressed(1) && (isAimNow || (g5m && g5m.isInCover && g5m.isInCover()))) {
          if (g5m && g5m.triggerTacticalRoll) g5m.triggerTacticalRoll();
        }
        // RT (7) = Atirar (suporta tiro contínuo segurando RT!) ou Soco; X (2) = Soco/Chute ou Recarregar arma
        const rtPressed = val(7) > 0.45;
        if (rtPressed) {
          if (window.BrasilWeapons && window.BrasilWeapons.getEquippedId && window.BrasilWeapons.getEquippedId()) {
            window.BrasilWeapons.fireEquippedWeapon();
          } else if (!padState._rtPrev && el('btnPunch')) {
            el('btnPunch').click();
          }
        }
        padState._rtPrev = rtPressed;
        if (justPressed(2)) {
          if (window.BrasilWeapons && window.BrasilWeapons.getEquippedId && window.BrasilWeapons.getEquippedId()) {
            // X armado: dispara ou recarrega
            if (el('btnPunch')) el('btnPunch').click();
          } else if (el('btnPunch')) {
            el('btnPunch').click();
          }
        }
        // Y (3) = Entrar no carro, Interagir ou Embarcar na Ponte Aérea GOL
        if (justPressed(3)) {
          const adiosBtn = document.getElementById('adiosNearBtn');
          if (adiosBtn && adiosBtn.style.display !== 'none' && !adiosBtn.classList.contains('hidden')) {
            adiosBtn.click();
          } else if (nearestCar) {
            enterVehicle(nearestCar);
          } else if (nearestProp && el('btnInteract')) {
            el('btnInteract').click();
          }
        }
        // LB (4) = Roda de Armas GTA V (abrir/fechar usando o ID correto gta5WeaponWheelOverlay!)
        if (justPressed(4) && g5m) {
          const wwOv = document.getElementById('gta5WeaponWheelOverlay');
          if (wwOv && !wwOv.classList.contains('hidden')) g5m.closeWeaponWheel(true);
          else if (g5m.openWeaponWheel) g5m.openWeaponWheel();
        }
        // RB (5) = Cobertura (Cover) atrás de carros/muros
        if (justPressed(5) && g5m && g5m.toggleCover) {
          g5m.toggleCover();
        }
        // L3 (10) = Agachar / Levantar
        if (justPressed(10)) {
          if (typeof togglePlayerCrouch === 'function') togglePlayerCrouch();
          else if (el('btnCrouch')) el('btnCrouch').click();
        }
        // R3 (11) = Alternar Zoom da Mira (1x/2x/4x/8x) quando mirando, ou 1ª/3ª Pessoa quando não mirando
        if (justPressed(11)) {
          if (isAimNow && g5m && g5m.cycleAimZoom) {
            g5m.cycleAimZoom();
          } else if (el('btnCamMode')) {
            el('btnCamMode').click();
          }
        }
        // D-Pad: Cima=Celular, Baixo=Trocar Personagem (Franklin/Michael/Trevor), Esq=Voz, Dir=Chat RP
        if (justPressed(12) && el('btnPhone')) el('btnPhone').click();
        if (justPressed(13)) {
          if (g5m && g5m.toggleCharWheel) g5m.toggleCharWheel();
          else if (el('btnChatToggle')) el('btnChatToggle').click();
        }
        if (justPressed(14) && el('btnVoice')) el('btnVoice').click();
        if (justPressed(15)) {
          if (el('btnChatToggle')) el('btnChatToggle').click();
          else if (el('btnWeaponHud')) el('btnWeaponHud').click();
        }
        updateGamepadLegend(isAimNow ? 'aim' : 'foot');
      } else if (player.inCar.isHelicopter) {
        padState._ltAimActive = false;
        updateGamepadLegend('heli');
        // Controles completos de Helicóptero no Joystick (todos os botões mapeados)
        padState.heliPitch = Math.max(-1, Math.min(1, -ly * pSens));
        padState.heliRoll = Math.max(-1, Math.min(1, -lx * pSens));
        padState.heliUp = val(7) > 0.12 || btn(0);   // RT ou A = Subir (Coletivo+)
        padState.heliDown = val(6) > 0.12 || btn(1); // LT ou B = Descer (Coletivo-)
        padState.heliYaw = (btn(4) ? 1 : 0) - (btn(5) ? 1 : 0); // LB/RB = Pedais de cauda
        padState.gas = false; padState.brake = false; padState.steer = 0;
        if (justPressed(2) && el('btnHeliCam')) el('btnHeliCam').click(); // X = Cockpit/Externa
        if (justPressed(3)) exitVehicle(); // Y = Sair do helicóptero
        if (justPressed(10)) { // L3 = Centralizar câmera atrás do helicóptero
          input.camYaw = 0;
          input.camPitch = 0.22;
          showToast('🎥 Câmera centralizada');
        }
        if (justPressed(11)) { // R3 = Alternar Zoom da Câmera
          const zoomLevels = [-3.0, 0, 3.5, 7.0];
          const curIdx = zoomLevels.findIndex((z) => Math.abs(input.camZoomOffset - z) < 0.8);
          input.camZoomOffset = zoomLevels[(curIdx + 1) % zoomLevels.length];
        }
        if (justPressed(12) && el('btnHeliLights')) el('btnHeliLights').click(); // D-Pad Cima = Farol de busca
        if (justPressed(13) && el('btnHeliHover')) el('btnHeliHover').click();   // D-Pad Baixo = Auto-Hover
        if (justPressed(14)) GtaRadio.next();                                     // D-Pad Esq = Trocar Rádio
        if (justPressed(15) && el('btnPhone')) el('btnPhone').click();           // D-Pad Dir = Celular iFruit
      } else {
        padState._ltAimActive = false;
        updateGamepadLegend('car');
        padState.heliUp = false; padState.heliDown = false; padState.heliPitch = 0; padState.heliRoll = 0; padState.heliYaw = 0;
        padState.steer = Math.max(-1, Math.min(1, lx * pSens));
        const rtVal = val(7);
        const stickGas = ly < -0.28 ? Math.min(1, (-ly - 0.28) / 0.72) : 0;
        padState.gasAmount = Math.max(rtVal > 0.12 ? rtVal : 0, stickGas);
        padState.gas = padState.gasAmount > 0.05; // RT progressivo ou Analógico Cima = Acelerar
        padState.brake = val(6) > 0.15 || ly > 0.35; // LT ou Analógico Baixo = Freio/Ré
        padState.drift = btn(0); // A = Freio de mão / Drift
        padState.nitro = btn(1) || btn(5); // B / RB = Nitro
        if (justPressed(2) && ui.btnCarCam) ui.btnCarCam.click(); // X = Câmera do carro
        if (justPressed(3)) exitVehicle(); // Y = Sair do carro
        if (justPressed(4) || justPressed(10)) { AudioFX.horn(); } // LB / L3 = Buzina
        if (justPressed(11)) { // R3 = Alternar Zoom Detalhe Perto / Normal / Longe
          const zoomLevels = [-3.8, -2.5, -1.2, 0, 2.8, 5.5];
          const curIdx = zoomLevels.findIndex((z) => Math.abs(input.camZoomOffset - z) < 0.65);
          input.camZoomOffset = zoomLevels[(curIdx + 1) % zoomLevels.length];
        }
        if (justPressed(12) && ui.btnCarLights) ui.btnCarLights.click(); // D-Pad Cima = Faróis
        if (justPressed(13) && ui.btnCarDoors) ui.btnCarDoors.click(); // D-Pad Baixo = Portas
        if (justPressed(14)) GtaRadio.next(); // D-Pad Esq = Trocar Rádio GTA
        if (justPressed(15) && el('btnPhone')) el('btnPhone').click(); // D-Pad Dir = Celular RP
      }
    }
    padState.prevBtns = gp.buttons.map((b) => b.pressed);
  }

  // Navegação nos menus via Controle Remoto de Android TV (D-Pad + OK + Voltar)
  window.addEventListener('keydown', (e) => {
    const menuCtx = getActiveMenuContainer();
    if (!menuCtx) return;
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'NumpadEnter', 'Escape', 'Backspace'].includes(e.key)) return;
    const tvBtn = (idx) => (idx === 12 && e.key === 'ArrowUp') || (idx === 13 && e.key === 'ArrowDown') || (idx === 14 && e.key === 'ArrowLeft') || (idx === 15 && e.key === 'ArrowRight');
    const tvJust = (idx) => (idx === 0 && (e.key === 'Enter' || e.key === 'NumpadEnter')) || (idx === 1 && (e.key === 'Escape' || e.key === 'Backspace'));
    padState.navCooldown = 0;
    updateGamepadMenuNav(0.016, 0, 0, tvBtn, tvJust, menuCtx);
    e.preventDefault();
  });

  el('btnLobbySettings').onclick = () => ui.modalOverlay.classList.remove('hidden');
  el('btnCloseSettings').onclick = () => {
    ui.modalOverlay.classList.add('hidden');
    if (gameMode === 'playing' && isPaused) setGamePaused(false);
  };
  el('btn-cfg-play').onclick = () => {
    ui.modalOverlay.classList.add('hidden');
    if (gameMode === 'playing') {
      setGamePaused(false);
    } else {
      el('btn-start-game').click();
    }
  };

  // --- Sistema de Atualização Online do App ---
  let pendingUpdateInfo = null;
  const updModal = el('updateModal');
  const updVersionTag = el('updVersionTag');
  const updChangelog = el('updChangelog');
  const updProgressWrap = el('updProgressWrap');
  const updBarFill = el('updBarFill');
  const updProgressText = el('updProgressText');
  const btnDoUpdate = el('btnDoUpdate');
  const btnCloseUpdate = el('btnCloseUpdate');

  if (el('btn-check-update')) {
    el('btn-check-update').onclick = () => {
      if (window.BrasilNative && typeof window.BrasilNative.checkUpdate === 'function') {
        showToast('🔄 Verificando atualizações online...', 2400);
        window.BrasilNative.checkUpdate();
      } else {
        showToast('Verificação de atualização disponível apenas no APK Android.');
      }
    };
  }
  if (btnCloseUpdate) {
    btnCloseUpdate.onclick = () => updModal.classList.add('hidden');
  }
  if (btnDoUpdate) {
    btnDoUpdate.onclick = () => {
      if (!pendingUpdateInfo) return;
      if (pendingUpdateInfo.mode !== 'ota' && !pendingUpdateInfo.apkUrl) return;
      btnDoUpdate.disabled = true;
      btnDoUpdate.textContent = 'ATUALIZANDO...';
      updProgressWrap.classList.remove('hidden');
      updBarFill.style.width = '2%';
      updProgressText.textContent = 'Iniciando atualização...';
      if (pendingUpdateInfo.mode === 'ota' && window.BrasilNative && typeof window.BrasilNative.startOtaUpdate === 'function') {
        window.BrasilNative.startOtaUpdate();
      } else if (window.BrasilNative && typeof window.BrasilNative.startUpdate === 'function') {
        window.BrasilNative.startUpdate(pendingUpdateInfo.apkUrl);
      }
    };
  }
  window.onAppUpdateAvailable = (info) => {
    if (!info || !updModal) return;
    pendingUpdateInfo = info;
    const isOta = info.mode === 'ota';
    const updTitle = el('updModalTitle');
    if (updTitle) updTitle.textContent = isOta ? '⚡ ATUALIZANDO JOGO (OTA)' : '🚀 NOVA ATUALIZAÇÃO (APK)';
    const curVer = (window.BrasilNative && window.BrasilNative.getAppVersion) ? window.BrasilNative.getAppVersion() : '';
    let tagText = `VERSÃO ${info.versionName || 'NOVA'}` + (curVer ? ` (ATUAL: ${curVer})` : '');
    if (isOta && info.otaSizeBytes > 0) {
      const sizeStr = info.otaSizeBytes >= 1048576
        ? (info.otaSizeBytes / 1048576).toFixed(1) + ' MB'
        : Math.max(1, Math.round(info.otaSizeBytes / 1024)) + ' KB';
      tagText += ` • ${sizeStr} (${info.otaFileCount || 1} arq.)`;
    }
    updVersionTag.textContent = tagText;
    updChangelog.textContent = info.changelog || 'Nova versão do Brasil RP disponível!';
    if (isOta && window.BrasilNative && typeof window.BrasilNative.startOtaUpdate === 'function') {
      // Patch OTA é leve e obrigatório: aplica automaticamente sem perguntar
      btnDoUpdate.classList.add('hidden');
      btnCloseUpdate.classList.add('hidden');
      updProgressWrap.classList.remove('hidden');
      updBarFill.style.width = '2%';
      updProgressText.textContent = 'Baixando atualização automática...';
      updModal.classList.remove('hidden');
      window.BrasilNative.startOtaUpdate();
      return;
    }
    updProgressWrap.classList.add('hidden');
    btnDoUpdate.classList.remove('hidden');
    btnDoUpdate.disabled = false;
    btnDoUpdate.textContent = 'ATUALIZAR AGORA ⬇';
    btnCloseUpdate.textContent = 'DEPOIS';
    btnCloseUpdate.classList.toggle('hidden', Boolean(info.mandatory));
    updModal.classList.remove('hidden');
  };
  window.onAppOtaComplete = () => {
    showToast('✅ Atualização aplicada! Reiniciando...', 2500);
    setTimeout(() => { location.reload(); }, 650);
  };
  window.onAppUpdateProgress = (pct, dlMb, totMb, customMsg) => {
    if (!updProgressWrap) return;
    updProgressWrap.classList.remove('hidden');
    updBarFill.style.width = Math.max(0, Math.min(100, pct)) + '%';
    if (customMsg) {
      updProgressText.textContent = customMsg;
    } else if (totMb > 0) {
      updProgressText.textContent = `Baixando ${pct}% (${dlMb.toFixed(1)} MB / ${totMb.toFixed(1)} MB)`;
    } else {
      updProgressText.textContent = `Baixando ${pct}%...`;
    }
  };
  window.onAppUpdateError = (msg) => {
    if (btnDoUpdate) {
      btnDoUpdate.disabled = false;
      btnDoUpdate.textContent = 'TENTAR NOVAMENTE';
    }
    if (updProgressText && updModal && !updModal.classList.contains('hidden')) {
      updProgressText.textContent = msg;
    }
    showToast('⚠️ ' + msg, 3600);
  };
  window.onAppUpdateUpToDate = (ver) => {
    const msg = `✅ Seu Brasil RP já está atualizado (v${ver || ''})!`;
    showToast(msg, 3400);
    if (updModal) {
      const updTitle = el('updModalTitle');
      if (updTitle) updTitle.textContent = '✅ APP ATUALIZADO';
      if (updVersionTag) updVersionTag.textContent = `VERSÃO ATUAL: v${ver || ''}`;
      if (updChangelog) updChangelog.textContent = 'Você já está utilizando a versão mais recente do Brasil RP.';
      if (updProgressWrap) updProgressWrap.classList.add('hidden');
      if (btnDoUpdate) btnDoUpdate.classList.add('hidden');
      if (btnCloseUpdate) {
        btnCloseUpdate.classList.remove('hidden');
        btnCloseUpdate.textContent = 'OK';
      }
      updModal.classList.remove('hidden');
    }
  };
  el('btn-lobby-respawn').onclick = () => {
    if (player.inCar) exitVehicle();
    const sp = mapManifest.spawn;
    player.pos.set(sp.x, sp.y + 0.5, sp.z);
    if (vehicles[0]) { vehicles[0].pos.set(sp.x + 4.5, (getGroundHeight(sp.x + 4.5, sp.z + 6.5) ?? sp.y) + 0.1, sp.z + 6.5); vehicles[0].vel.set(0, 0, 0); }
    showToast('Spawn reposicionado!');
  };

  const btnLobbyGarage = el('btnLobbyGarage');
  const lobbyGarageDrawer = el('lobbyGarageDrawer');
  if (btnLobbyGarage && lobbyGarageDrawer) {
    btnLobbyGarage.onclick = () => {
      AudioFX.beep(680, 0.07, 'triangle', 0.08);
      lobbyGarageDrawer.classList.toggle('hidden');
    };
  }

  let isPaused = false;
  function setGamePaused(paused) {
    isPaused = Boolean(paused);
    const pm = el('pauseModal');
    if (pm) pm.classList.toggle('hidden', !isPaused);
    if (isPaused) {
      GtaRadio.stop(false);
      AudioFX.updateEngine(false, 0);
      if (AudioFX.ctx && AudioFX.ctx.state === 'running') AudioFX.ctx.suspend().catch(() => {});
      if (window.BrasilAudio && window.BrasilAudio.setPaused) window.BrasilAudio.setPaused(true);
    } else {
      lastTime = performance.now();
      if (soundEnabled && AudioFX.ctx && AudioFX.ctx.state === 'suspended') AudioFX.ctx.resume().catch(() => {});
      if (window.BrasilAudio && window.BrasilAudio.setPaused) window.BrasilAudio.setPaused(false);
      if (player.inCar && gameMode === 'playing') setTimeout(() => { if (player.inCar && !isPaused) GtaRadio.start(); }, 100);
    }
  }

  window.onAppBackground = () => {
    GtaRadio.stop(false);
    AudioFX.updateEngine(false, 0);
    if (AudioFX.ctx && AudioFX.ctx.state === 'running') AudioFX.ctx.suspend().catch(() => {});
    if (window.BrasilAudio && window.BrasilAudio.setPaused) window.BrasilAudio.setPaused(true);
    if (gameMode === 'playing') {
      const p = player.inCar ? player.inCar.pos : player.pos;
      saveCheckpointTick(p.x, p.y, p.z, true);
      if (!isPaused) setGamePaused(true);
    }
  };
  window.onAppForeground = () => {
    if (!isPaused && soundEnabled) {
      if (AudioFX.ctx && AudioFX.ctx.state === 'suspended') AudioFX.ctx.resume().catch(() => {});
      if (window.BrasilAudio && window.BrasilAudio.setPaused) window.BrasilAudio.setPaused(false);
    }
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) window.onAppBackground();
  });
  window.addEventListener('blur', () => {
    if (gameMode === 'playing') window.onAppBackground();
  });

  if (el('btnLobbyCredits') && el('creditsModal')) {
    el('btnLobbyCredits').onclick = () => el('creditsModal').classList.remove('hidden');
  }
  if (el('btnCloseCredits') && el('creditsModal')) {
    el('btnCloseCredits').onclick = () => el('creditsModal').classList.add('hidden');
  }
  if (el('btnPauseResume')) el('btnPauseResume').onclick = () => setGamePaused(false);
  if (el('btnPauseSettings')) {
    el('btnPauseSettings').onclick = () => {
      el('pauseModal').classList.add('hidden');
      ui.modalOverlay.classList.remove('hidden');
    };
  }
  if (el('btnPauseLobby')) {
    el('btnPauseLobby').onclick = () => {
      setGamePaused(false);
      if (player.inCar) exitVehicle();
      if (activeMapMode === 'ls') {
        activateLibertyCityMode();
      }
      gameMode = 'lobby';
      ui.hud.classList.add('hidden');
      ui.lobby3d.classList.remove('hidden');
      refreshMoneyUI();
    };
  }

  let lobbyCitySwitching = false;
  const lobbyCityButtons = Array.from(document.querySelectorAll('#lobbyCitySwitcher .lobby-city-btn'));
  lobbyCityButtons.forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (lobbyCitySwitching) return;
      const city = btn.dataset.city === 'ls' ? 'ls' : 'lc';
      selectedLobbyCity = city;
      lobbyCityButtons.forEach((b) => b.classList.toggle('active', b === btn));
      if (city === 'ls' && activeMapMode !== 'ls') {
        lobbyCitySwitching = true;
        try {
          const ok = await activateLosSantosMode();
          if (!ok) {
            selectedLobbyCity = 'lc';
            lobbyCityButtons.forEach((b) => b.classList.toggle('active', b.dataset.city === 'lc'));
          }
        } finally {
          lobbyCitySwitching = false;
        }
      } else if (city === 'lc' && activeMapMode !== 'lc') {
        activateLibertyCityMode();
      }
    });
  });

  function findClearRoadPointNear(wx, wz, refY = null) {
    if (activeMapMode === 'ls' && window.BrasilLosSantos && window.BrasilLosSantos.findDriveablePointNear) {
      return window.BrasilLosSantos.findDriveablePointNear(wx, wz, refY, 28);
    }
    let sx = wx;
    let sz = wz;
    if (colMeta && roadGrid) {
      const N = roadGridN;
      const worldW = colMeta.W * colMeta.step, worldH = colMeta.H * colMeta.step;
      const gx0 = Math.max(0, Math.min(N - 1, Math.floor(((sx - colMeta.minX) / worldW) * N)));
      const gy0 = Math.max(0, Math.min(N - 1, Math.floor((1.0 - (-sz - colMeta.minY) / worldH) * N)));
      const [rx, ry] = snapNodeToNearestRoad(gx0, gy0, N, 28);
      sx = colMeta.minX + ((rx + 0.5) / N) * worldW;
      sz = -(colMeta.minY + (1.0 - (ry + 0.5) / N) * worldH);
    }
    const gy = getSafeGroundForSpawn(sx, sz, refY ?? 0.05);
    return { x: sx, y: gy, z: sz };
  }

  function repositionPlayerAndVehiclesAt(sp) {
    const gy = getGroundHeight(sp.x, sp.z, sp.y) ?? sp.y;
    player.pos.set(sp.x, gy + 0.25, sp.z);
    player.velY = 0;
    player.grounded = false;
    if (player.mesh) player.mesh.position.copy(player.pos);
    vehicles.forEach((v, idx) => {
      if (!v) return;
      const rawX = sp.x + 3.2 + (idx % 3) * 4.2;
      const rawZ = sp.z + 6.0 + Math.floor(idx / 3) * 6.0;
      const pt = findClearRoadPointNear(rawX, rawZ, gy);
      v.pos.set(pt.x, pt.y + 0.15, pt.z);
      v.vel.set(0, 0, 0);
      v.velY = 0;
      v.speed = 0;
      v.lastSafePos = v.pos.clone();
      if (v.mesh) v.mesh.position.copy(v.pos);
    });
  }

  function createTrafficCarFromTemplate(tpl, sp) {
    const mesh = tpl.mesh.clone(true);
    const wheels = [];
    mesh.traverse((o) => { if (o.name === 'TrafficWheel' || /^WHEEL_/i.test(o.name)) wheels.push(o); });
    mesh.position.set(sp.x, sp.y + 0.08, sp.z);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = sp.yaw;
    scene.add(mesh);
    const carObj = {
      name: tpl.name || 'GTA5_Vehicle',
      mesh,
      wheels,
      pos: mesh.position,
      radius: tpl.radius || 1.55,
      mass: tpl.isHeavy ? 2.5 : 1.15,
      yaw: sp.yaw,
      speed: 5.5 + Math.random() * 2.5,
      maxSpeed: tpl.isHeavy ? (6.5 + Math.random() * 1.8) : (8.6 + Math.random() * 3.2),
      lsMode: Boolean(sp.lsMode),
      bridgeMode: Boolean(sp.bridgeMode),
      bridgeDir: sp.bridgeDir || 1,
      gx: sp.gx || 0,
      gy: sp.gy || 0,
      nextGx: sp.nextGx || 0,
      nextGy: sp.nextGy || 0,
      dirIdx: sp.dirIdx || 0,
      segStartX: sp.segStartX,
      segStartZ: sp.segStartZ,
      segEndX: sp.segEndX,
      segEndZ: sp.segEndZ,
      segLen: sp.segLen || 12,
      segProgress: 0,
      turning: false,
      waitTimer: 0,
      stuckTimer: 0,
      physVel: new THREE.Vector3(),
      physVelY: 0,
      angVel: 0,
      knockTimer: 0,
      impactPitch: 0,
      impactRoll: 0,
      slopePitch: 0,
      hornCooldown: 0,
      isTraffic: true
    };
    trafficCars.push(carObj);
    return carObj;
  }

  function reseedLosSantosTraffic(px, pz) {
    if (window.BrasilLosSantos && window.BrasilLosSantos.forceRebuildGrid) {
      window.BrasilLosSantos.forceRebuildGrid(px, pz);
    }
    const targetCount = isTvOrLowRam ? 12 : 18;
    // Se faltam carros no pool para encher Los Santos, cria novos usando a frota oficial GTA V!
    if (trafficTemplates.length > 0 && trafficCars.length < targetCount) {
      const need = targetCount - trafficCars.length;
      for (let i = 0; i < need; i++) {
        const sp = pickTrafficSpawnNear(px, pz, 18, 72);
        if (!sp) continue;
        const tpl = trafficTemplates[(trafficCars.length + i) % trafficTemplates.length];
        createTrafficCarFromTemplate(tpl, sp);
      }
    }
    for (const tc of trafficCars) {
      const sp = pickTrafficSpawnNear(px, pz, 18, 72);
      if (sp) {
        tc.pos.set(sp.x, sp.y + 0.08, sp.z);
        tc.yaw = sp.yaw;
        tc.lsMode = true;
        tc.lsRoute = null;
        tc.lsWpIdx = 0;
        tc.speed = tc.maxSpeed * 0.65;
        tc.segStartX = sp.x;
        tc.segStartZ = sp.z;
        tc.segEndX = sp.segEndX;
        tc.segEndZ = sp.segEndZ;
        tc.segLen = sp.segLen;
        tc.segProgress = 0;
        tc.waitTimer = 0;
        tc.stuckTimer = 0;
        tc.knockTimer = 0;
        tc.physVel.set(0, 0, 0);
        tc.physVelY = 0;
        tc.angVel = 0;
        if (tc.mesh) {
          tc.mesh.position.copy(tc.pos);
          tc.mesh.rotation.y = tc.yaw;
          tc.mesh.visible = true;
        }
      }
    }
  }

  function reseedLosSantosNpcs(px, pz) {
    if (!window.BrasilLosSantos || !window.BrasilLosSantos.pickPedSpawn) return;
    if (window.BrasilLosSantos.forceRebuildGrid) {
      window.BrasilLosSantos.forceRebuildGrid(px, pz);
    }
    const refY = player.pos ? player.pos.y : null;
    const targetPeds = isTvOrLowRam ? 14 : 24;
    let livePeds = 0;
    for (const n of npcs) {
      if (n.isJobNpc || n.aiState === 'mc_worker' || n.aiState === 'mc_eater') continue;
      livePeds++;
      const sp = window.BrasilLosSantos.pickPedSpawn(px, pz, 12, 62, refY);
      if (sp) {
        n.pos.set(sp.x, sp.y, sp.z);
        n.yaw = sp.yaw;
        n.hp = 100;
        n.dead = false;
        n.knockTimer = 0;
        n.velY = 0;
        n.aiState = 'walk';
        n.aiTimer = 3.0 + Math.random() * 5.0;
        if (n.mesh) {
          n.mesh.position.copy(n.pos);
          n.mesh.rotation.set(0, n.isCustomChar ? (n.yaw + Math.PI) : n.yaw, 0);
          n.mesh.visible = true;
        }
      }
    }
    // Spawna NPCs oficiais extras (civis + gangues + serviços) até atingir a densidade real de Los Santos!
    if (livePeds < targetPeds && citizenTemplates.length > 0) {
      const need = targetPeds - livePeds;
      for (let i = 0; i < need; i++) {
        const sp = window.BrasilLosSantos.pickPedSpawn(px, pz, 12, 64, refY);
        if (!sp) continue;
        const useGang = gangTemplates.length > 0 && (i % 5 === 0);
        if (useGang) {
          const tplG = gangTemplates[i % gangTemplates.length];
          const savedTpl = citizenTemplates;
          citizenTemplates = [tplG];
          try {
            const p = spawnNPC(sp.x, sp.y, sp.z, false, { role: 'worker', isGang: true });
            if (p && p.mesh) p.mesh.visible = true;
          } finally {
            citizenTemplates = savedTpl;
          }
        } else {
          const p = spawnNPC(sp.x, sp.y, sp.z, false);
          if (p && p.mesh) p.mesh.visible = true;
        }
      }
    }
  }

  function startLosSantosBackgroundPreload() {
    if (!window.BrasilLosSantos) return;
    try {
      window.BrasilLosSantos.init({
        scene,
        gltfLoader,
        renderer,
        waterMaterial: waterMat,
        isLowRam: isTvOrLowRam,
        maxAnisotropy: Math.min(16, (renderer.capabilities && renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 8) || 8),
        convertMaterial: convertToFastMapMaterial
      });
      if (window.BrasilLosSantos.setQuality) window.BrasilLosSantos.setQuality(currentGfxQuality);
      window.BrasilLosSantos.preloadAroundSpawn().catch(() => {});
    } catch (e) {}
  }

  let _seamlessCitySwitching = false;
  async function checkSeamlessFlightCitySwitch() {
    if (_seamlessCitySwitching) return;
    const actorPos = player.inCar ? player.inCar.pos : player.pos;
    if (!actorPos) return;
    const onBridgeOrAir = (player.inCar && player.inCar.isHelicopter && !player.inCar.grounded) || isOnBridge(actorPos.x, actorPos.z);
    if (!onBridgeOrAir) return;
    if (activeMapMode === 'lc' && actorPos.x >= LC_TO_LS_CROSS_X && window.BrasilLosSantos) {
      _seamlessCitySwitching = true;
      try {
        if (window.BrasilLosSantos.setHorizonPreview) window.BrasilLosSantos.setHorizonPreview(false);
        const ok = await activateLosSantosMode({ skipTeleport: true, flightSeamless: true });
        if (ok) {
          if (player.inCar) {
            player.inCar.pos.x -= LS_HORIZON_OFFSET_X;
            player.inCar.pos.z -= LS_HORIZON_OFFSET_Z;
            if (player.inCar.mesh) player.inCar.mesh.position.copy(player.inCar.pos);
          } else {
            player.pos.x -= LS_HORIZON_OFFSET_X;
            player.pos.z -= LS_HORIZON_OFFSET_Z;
            if (player.mesh) player.mesh.position.copy(player.pos);
          }
          player.pos.copy(player.inCar ? player.inCar.pos : player.pos);
          if (gpsRoute.active) {
            gpsRoute.target.x -= LS_HORIZON_OFFSET_X;
            gpsRoute.target.z -= LS_HORIZON_OFFSET_Z;
            if (gpsRoute.beacon) gpsRoute.beacon.position.set(gpsRoute.target.x, gpsRoute.target.y + 15, gpsRoute.target.z);
            for (const wp of gpsRoute.waypoints) {
              wp.x -= LS_HORIZON_OFFSET_X;
              wp.z -= LS_HORIZON_OFFSET_Z;
            }
          }
          syncBridgePosition();
          camFollowInit = false;
          const isAir = Boolean(player.inCar && player.inCar.isHelicopter && !player.inCar.grounded);
          window.BrasilLosSantos.updateStreaming(player.pos.x, player.pos.z, true, isAir);
          reseedLosSantosTraffic(player.pos.x, player.pos.z);
          reseedLosSantosNpcs(player.pos.x, player.pos.z);
          showToast(isAir ? '🏙️ Bem-vindo ao espaço aéreo de Los Santos!' : '🌉 Bem-vindo a Los Santos pela Ponte Golden Gate!', 3200);
        }
      } finally {
        _seamlessCitySwitching = false;
      }
    } else if (activeMapMode === 'ls' && actorPos.x <= LS_TO_LC_CROSS_X && window.BrasilLosSantos) {
      _seamlessCitySwitching = true;
      try {
        window.BrasilLosSantos.setActive(false);
        activeMapMode = 'lc';
        for (const entry of loadedChunks.values()) {
          if (entry.group) entry.group.visible = true;
        }
        if (typeof lsiaGroup !== 'undefined' && lsiaGroup) lsiaGroup.visible = true;
        if (player.inCar) {
          player.inCar.pos.x += LS_HORIZON_OFFSET_X;
          player.inCar.pos.z += LS_HORIZON_OFFSET_Z;
          if (player.inCar.mesh) player.inCar.mesh.position.copy(player.inCar.pos);
        } else {
          player.pos.x += LS_HORIZON_OFFSET_X;
          player.pos.z += LS_HORIZON_OFFSET_Z;
          if (player.mesh) player.mesh.position.copy(player.pos);
        }
        player.pos.copy(player.inCar ? player.inCar.pos : player.pos);
        if (gpsRoute.active) {
          gpsRoute.target.x += LS_HORIZON_OFFSET_X;
          gpsRoute.target.z += LS_HORIZON_OFFSET_Z;
          if (gpsRoute.beacon) gpsRoute.beacon.position.set(gpsRoute.target.x, gpsRoute.target.y + 15, gpsRoute.target.z);
          for (const wp of gpsRoute.waypoints) {
            wp.x += LS_HORIZON_OFFSET_X;
            wp.z += LS_HORIZON_OFFSET_Z;
          }
        }
        syncBridgePosition();
        camFollowInit = false;
        if (window.BrasilLosSantos.setHorizonPreview) {
          window.BrasilLosSantos.setHorizonPreview(true, LS_HORIZON_OFFSET_X, LS_HORIZON_OFFSET_Z);
        }
        updateChunkStreaming(player.pos.x, player.pos.z);
        const isAir = Boolean(player.inCar && player.inCar.isHelicopter && !player.inCar.grounded);
        showToast(isAir ? '🗽 Bem-vindo ao espaço aéreo de Liberty City!' : '🌉 Bem-vindo a Liberty City pela Ponte Golden Gate!', 3200);
      } finally {
        _seamlessCitySwitching = false;
      }
    }
  }

  async function activateLosSantosMode(opts) {
    const skipTeleport = !!(opts && opts.skipTeleport);
    const flightSeamless = !!(opts && opts.flightSeamless);
    if (!window.BrasilLosSantos) {
      showToast('Módulo Los Santos Online indisponível.', 3000);
      return false;
    }
    const alreadyReady = window.BrasilLosSantos.isPreloaded && window.BrasilLosSantos.isPreloaded();
    const loadScreen = el('loading-screen');
    if (!alreadyReady && !skipTeleport) {
      if (loadScreen) loadScreen.classList.remove('hidden');
      if (ui.loadStatus) ui.loadStatus.textContent = 'Conectando a Los Santos Online...';
      if (ui.loadFill) ui.loadFill.style.width = '12%';
    }

    try {
      window.BrasilLosSantos.init({
        scene,
        gltfLoader,
        renderer,
        waterMaterial: waterMat,
        isLowRam: isTvOrLowRam,
        maxAnisotropy: Math.min(16, (renderer.capabilities && renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 8) || 8),
        convertMaterial: convertToFastMapMaterial
      });
      // Oculta chunks e LSIA de Liberty City sem destruir o cache local
      for (const entry of loadedChunks.values()) {
        if (entry.group) entry.group.visible = false;
      }
      if (typeof lsiaGroup !== 'undefined' && lsiaGroup) lsiaGroup.visible = false;

      window.BrasilLosSantos.setActive(true);
      if (window.BrasilLosSantos.setQuality) window.BrasilLosSantos.setQuality(currentGfxQuality);
      activeMapMode = 'ls';
      syncBridgePosition();

      let sp = null;
      if (!flightSeamless) {
        const spX = (opts && Number.isFinite(opts.spawnX)) ? opts.spawnX : null;
        const spZ = (opts && Number.isFinite(opts.spawnZ)) ? opts.spawnZ : null;
        sp = await window.BrasilLosSantos.preloadAroundSpawn((msg, pct) => {
          if (ui.loadStatus) ui.loadStatus.textContent = msg;
          if (ui.loadFill) ui.loadFill.style.width = pct + '%';
        }, spX, spZ);
        window.BrasilLosSantos.updateStreaming(sp.x, sp.z, true);
      } else {
        await window.BrasilLosSantos.ensureManifest();
      }
      if (!skipTeleport && sp) {
        const carPt = findClearRoadPointNear(sp.x - 4.0, sp.z - 4.0, sp.y);
        SAFEHOUSE_POS.x = sp.x;
        SAFEHOUSE_POS.y = sp.y;
        SAFEHOUSE_POS.z = sp.z;
        SAFEHOUSE_POS.carX = carPt.x;
        SAFEHOUSE_POS.carZ = carPt.z;
        repositionPlayerAndVehiclesAt(sp);
        reseedLosSantosTraffic(sp.x, sp.z);
        reseedLosSantosNpcs(sp.x, sp.z);
        setTimeout(() => {
          if (activeMapMode === 'ls' && player && player.pos) {
            reseedLosSantosTraffic(player.pos.x, player.pos.z);
            reseedLosSantosNpcs(player.pos.x, player.pos.z);
          }
        }, 1600);
      }
      return true;
    } catch (err) {
      console.error('Erro ao carregar Los Santos Online:', err);
      window.BrasilLosSantos.setActive(false);
      activeMapMode = 'lc';
      for (const entry of loadedChunks.values()) {
        if (entry.group) entry.group.visible = true;
      }
      showToast('Falha ao conectar em Los Santos Online. Verifique a internet.', 4000);
      return false;
    } finally {
      if (loadScreen) loadScreen.classList.add('hidden');
    }
  }

  function activateLibertyCityMode(opts) {
    const skipTeleport = !!(opts && opts.skipTeleport);
    if (window.BrasilLosSantos) window.BrasilLosSantos.setActive(false);
    activeMapMode = 'lc';
    if (lcHorizonMesh) lcHorizonMesh.visible = Boolean(window.BRASILRP_LC_HORIZON);
    for (const entry of loadedChunks.values()) {
      if (entry.group && entry.gpuReady !== false) entry.group.visible = !!entry.targetVisible;
    }
    if (!skipTeleport) {
      SAFEHOUSE_POS.x = -135.0;
      SAFEHOUSE_POS.y = 0.02;
      SAFEHOUSE_POS.z = -182.0;
      SAFEHOUSE_POS.carX = -129.2;
      SAFEHOUSE_POS.carZ = -182.0;
      const sp = mapManifest ? mapManifest.spawn : { x: -180, y: 1, z: -179 };
      repositionPlayerAndVehiclesAt(sp);
      updateChunkStreaming(sp.x, sp.z);
      for (const tc of trafficCars) tc.lsMode = false;
    }
  }

  let startingGameLock = false;
  el('btn-start-game').onclick = async () => {
    if (startingGameLock) return;
    startingGameLock = true;
    try {
      AudioFX.resume();
      if (window.BrasilAudio && window.BrasilAudio.setPaused) window.BrasilAudio.setPaused(false);
      isPaused = false;
      if (el('pauseModal')) el('pauseModal').classList.add('hidden');

      if (selectedLobbyCity === 'ls' && activeMapMode !== 'ls') {
        const ok = await activateLosSantosMode();
        if (!ok) {
          selectedLobbyCity = 'lc';
          lobbyCityButtons.forEach((b) => b.classList.toggle('active', b.dataset.city === 'lc'));
          return;
        }
      } else if (selectedLobbyCity === 'lc' && activeMapMode !== 'lc') {
        activateLibertyCityMode();
      }

      gameMode = 'playing';
      ui.lobby3d.classList.add('hidden');
      if (lobbyGarageDrawer) lobbyGarageDrawer.classList.add('hidden');
      ui.modalOverlay.classList.add('hidden');
      ui.hud.classList.remove('hidden');
      showToast(
        activeMapMode === 'ls'
          ? '🌴 Bem-vindo a Los Santos Online! Mapa carregando sob demanda.'
          : '🇧🇷 Bem-vindo! Saveiro Cross Brasil e Mustang GTD na rua!',
        3200
      );
    } finally {
      startingGameLock = false;
    }
  };

  window.togglePauseMenu = () => {
    if (el('phoneModal')) el('phoneModal').classList.add('hidden');
    if (gameMode === 'playing') {
      setGamePaused(!isPaused);
    } else if (gameMode === 'lobby') {
      el('btn-start-game').click();
    }
  };
  el('btnMenu').onclick = window.togglePauseMenu;

  // --- TELEFONE BRASIL RP ---
  function openPhoneHome() {
    document.querySelectorAll('#phoneModal .ifruit-screen').forEach((s) => s.classList.add('hidden'));
    if (el('phScreenHome')) el('phScreenHome').classList.remove('hidden');
    if (el('phBankBal')) el('phBankBal').textContent = Math.round(save.bank || 0).toLocaleString('pt-BR');
    if (el('phCashBal')) el('phCashBal').textContent = Math.round(save.cash || 0).toLocaleString('pt-BR');
  }

  el('btnPhone').onclick = () => {
    const pm = el('phoneModal');
    if (!pm) return;
    if (!pm.classList.contains('hidden')) {
      pm.classList.add('hidden');
      return;
    }
    AudioFX.ring();
    openPhoneHome();
    pm.classList.remove('hidden');
  };
  el('btnCamMode').onclick = () => {
    if (player.inCar) {
      ui.btnCarCam.click();
      return;
    }
    player.firstPersonFoot = !player.firstPersonFoot;
    if (player.firstPersonFoot && player.spin360Mode) setSpin360Mode(false);
    if (player.mesh) player.mesh.visible = !player.firstPersonFoot;
    el('btnCamMode').textContent = player.firstPersonFoot ? '1ª' : '👁️';
    showToast(player.firstPersonFoot ? '👁️ Visão: 1ª Pessoa' : '👁️ Visão: 3ª Pessoa');
  };
  // --- Efeitos Visuais de Impacto de Soco / Combate ---
  const punchFxList = [];
  const punchRingGeo = new THREE.RingGeometry(0.08, 0.34, 12);
  function spawnPunchImpact(x, y, z, isKnockout) {
    const mat = new THREE.MeshBasicMaterial({
      color: isKnockout ? 0xff2a2a : 0xffd54f,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const m = new THREE.Mesh(punchRingGeo, mat);
    m.position.set(x, y, z);
    m.lookAt(camera.position);
    scene.add(m);
    punchFxList.push({ mesh: m, mat, life: 0.28, maxLife: 0.28, ko: isKnockout });
  }
  function updatePunchFx(dt) {
    for (let i = punchFxList.length - 1; i >= 0; i--) {
      const fx = punchFxList[i];
      fx.life -= dt;
      if (fx.life <= 0) {
        scene.remove(fx.mesh);
        fx.mat.dispose();
        punchFxList.splice(i, 1);
        continue;
      }
      const p = 1.0 - fx.life / fx.maxLife;
      const sc = 1.0 + p * (fx.ko ? 2.6 : 1.7);
      fx.mesh.scale.setScalar(sc);
      fx.mesh.lookAt(camera.position);
      fx.mat.opacity = (1.0 - p) * 0.9;
    }
  }

  if (el('btnPunch')) {
    let lastPunchMs = 0;
    let comboStep = 0;
    let holdFiredOnDown = false;
    const punchBtn = el('btnPunch');
    const startHoldFire = (e) => {
      if (player.inCar || gameMode !== 'playing') return;
      if (window.BrasilWeapons && window.BrasilWeapons.getEquippedId && window.BrasilWeapons.getEquippedId()) {
        if (e && e.cancelable) e.preventDefault();
        window._fireHoldActive = true;
        holdFiredOnDown = true;
        window.BrasilWeapons.fireEquippedWeapon();
      }
    };
    const stopHoldFire = () => {
      window._fireHoldActive = false;
    };
    punchBtn.addEventListener('touchstart', startHoldFire, { passive: false });
    punchBtn.addEventListener('touchend', stopHoldFire, { passive: true });
    punchBtn.addEventListener('touchcancel', stopHoldFire, { passive: true });
    punchBtn.addEventListener('mousedown', startHoldFire);
    punchBtn.addEventListener('mouseup', stopHoldFire);
    punchBtn.addEventListener('mouseleave', stopHoldFire);
    window.addEventListener('blur', stopHoldFire);
    punchBtn.onclick = () => {
      if (holdFiredOnDown) {
        holdFiredOnDown = false;
        return;
      }
      if (player.inCar || gameMode !== 'playing') return;
      if (window.BrasilWeapons && window.BrasilWeapons.fireEquippedWeapon()) return;
      const now = performance.now();
      if (now - lastPunchMs < 250) return;
      if (now - lastPunchMs > 1200) comboStep = 0;
      else comboStep = (comboStep + 1) % 3;
      if (window.BrasilMP && typeof window.BrasilMP.tryPvpPunch === 'function') {
        window.BrasilMP.tryPvpPunch();
      }
      if (player.isMixamoAnim && player.mixamoActions && player.mixamoActions.punch && player.mixer) {
        const pAct = player.mixamoActions.punch;
        const curAct = player.mixamoState && player.mixamoActions[player.mixamoState];
        pAct.reset();
        pAct.setEffectiveTimeScale(1.35);
        pAct.setEffectiveWeight(1.0);
        pAct.play();
        if (curAct && curAct !== pAct) {
          curAct.crossFadeTo(pAct, 0.08, false);
        }
        player.mixamoState = 'punch';
        const dur = pAct.getClip() ? (pAct.getClip().duration / 1.35) : 0.75;
        player.mixamoPunchTimer = Math.min(0.95, Math.max(0.45, dur * 0.85));
      } else if (player.isCustomChar && window.BrasilMixamo && window.BrasilMixamo.isReady()) {
        window.BrasilMixamo.triggerPunch(player);
      }
      lastPunchMs = now;

      player.punchCombo = comboStep; // 0 = Jab Dir, 1 = Direto Esq, 2 = Gancho Forte!
      player.punchAnim = comboStep === 2 ? 0.34 : 0.26;
      vibrate(comboStep === 2 ? 40 : 22);
      AudioFX.punchWhoosh(comboStep === 2);

      // Auto-alvo corpo a corpo estilo GTA V: vira automaticamente para o agressor ou NPC mais próximo (até 3.2m) para nunca errar o soco!
      let autoPunchTarget = null;
      let autoPunchScore = Infinity;
      for (const n of npcs) {
        if (!n || n.dead || !n.pos) continue;
        if (Math.abs(n.pos.y - player.pos.y) > 2.2) continue;
        const nd = Math.hypot(n.pos.x - player.pos.x, n.pos.z - player.pos.z);
        if (nd > 3.2) continue;
        const prio = (n === player._lastMeleeAttacker) ? 0.35 : (n.hostileToPlayer ? 0.55 : 1.0);
        const sc = nd * prio;
        if (sc < autoPunchScore) {
          autoPunchScore = sc;
          autoPunchTarget = n;
        }
      }
      if (autoPunchTarget) {
        const adx = autoPunchTarget.pos.x - player.pos.x;
        const adz = autoPunchTarget.pos.z - player.pos.z;
        if (Math.hypot(adx, adz) > 0.05) {
          player.yaw = Math.atan2(-adx, -adz);
          if (player.mesh) player.mesh.rotation.y = player.isCustomChar ? (player.yaw + Math.PI) : player.yaw;
        }
      }

      // Em player.mesh, a frente real do deslocamento é (-sin(player.yaw), -cos(player.yaw))!
      const fwdX = -Math.sin(player.yaw);
      const fwdZ = -Math.cos(player.yaw);
      // Leve avanço físico no golpe (lunge estilo GTA)
      player.velX = (player.velX || 0) + fwdX * (comboStep === 2 ? 3.2 : 1.8);
      player.velZ = (player.velZ || 0) + fwdZ * (comboStep === 2 ? 3.2 : 1.8);

      let hitSomething = false;

      // 1. Dano, stagger, fuga/revide e nocaute em NPCs à frente
      for (const n of npcs) {
        if (n.dead) continue;
        const dx = n.pos.x - player.pos.x;
        const dz = n.pos.z - player.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 2.45 || Math.abs(n.pos.y - player.pos.y) > 2.0) continue;
        const dot = d > 0.01 ? (dx * fwdX + dz * fwdZ) / d : 1;
        if (d > 0.95 && dot < 0.15) continue;

        if (n.isJobNpc) {
          n.springVel = (n.springVel || 0) + 1.8;
          showToast('💃 Ei! Cuidado onde bate!');
          hitSomething = true;
          continue;
        }

        const nx = d > 0.01 ? dx / d : fwdX;
        const nz = d > 0.01 ? dz / d : fwdZ;
        // Defesa realista em combate corpo-a-corpo: oponente pode bloquear o golpe com Inward Block (Mixamo)!
        const blockedByNpc = Boolean(n.isCustomChar && n.hp > 25 && Math.random() < 0.28 && window.BrasilMixamo && window.BrasilMixamo.triggerBlock);
        const dmg = blockedByNpc ? Math.round((comboStep === 2 ? 48 : 32) * 0.45) : (comboStep === 2 ? 48 : 32);
        if (blockedByNpc) {
          window.BrasilMixamo.triggerBlock(n, 0.62);
          n.yaw = Math.atan2(nx, nz);
          showToast('🛡️ Oponente bloqueou o golpe!', 900);
        }
        n.hp = Math.max(0, n.hp - dmg);
        const isKo = n.hp <= 0;
        spawnPunchImpact(n.pos.x - nx * 0.25, n.pos.y + 1.25, n.pos.z - nz * 0.25, isKo);

        if (isKo) {
          n.dead = true;
          n.vel.set(nx * 6.8, 0, nz * 6.8);
          n.velY = 2.6;
          n.knockTimer = 9.5;
          const loot = 25 + Math.floor(Math.random() * 50);
          save.cash += loot; persistSave(); refreshMoneyUI();
          // Só aciona a polícia em briga de rua se agredir policial ou após 3 nocautes seguidos
          player._streetKoCount = (player._streetKoCount || 0) + 1;
          if (n.isCopNpc || player._streetKoCount >= 3) {
            player._streetKoCount = 0;
            player.wanted = Math.min(5, player.wanted + (n.isCopNpc ? 2 : 1));
            player.wantedTimer = 20;
            showToast(`💥 NOCAUTE! +R$ ${loot} | Polícia acionada!`, 2400);
          } else {
            showToast(`💥 NOCAUTE! +R$ ${loot}`, 2000);
          }
          camShakeTimer = 0.22; camShakePower = 0.18;
        } else {
          // Stagger realista + reação (foge assustado ou parte pra briga!)
          n.vel.set(nx * (comboStep === 2 ? 5.2 : 3.4), 0, nz * (comboStep === 2 ? 5.2 : 3.4));
          n.velY = comboStep === 2 ? 1.6 : 0.6;
          n.knockTimer = comboStep === 2 ? 0.95 : 0.42;
          n.hitStagger = 0.55;
          if (n.isGangNpc) {
            n.hostileToPlayer = true;
            for (const other of npcs) {
              if (other && other !== n && other.isGangNpc && !other.dead && other.pos.distanceTo(n.pos) < 35) {
                other.hostileToPlayer = true;
                other.aiState = 'walk';
              }
            }
          } else if (n.hostileToPlayer === undefined) {
            n.hostileToPlayer = Math.random() < 0.35;
          }
          if (!n.hostileToPlayer) {
            n.aiState = 'flee';
            n.aiTimer = 5.5;
            n.yaw = Math.atan2(-nx, -nz);
          }
          camShakeTimer = 0.12; camShakePower = 0.09;
          showToast(`${comboStep === 2 ? '💥 Gancho!' : '👊 Soco!'} HP: ${Math.round(n.hp)}% ${n.hostileToPlayer ? '⚠️ Vai revidar!' : '🏃 Fugindo!'}`, 1300);
        }
        hitSomething = true;
        break;
      }

      // 2. Dano e impacto em carros estacionados próximos
      if (!hitSomething) {
        for (const v of vehicles) {
          const dx = v.pos.x - player.pos.x;
          const dz = v.pos.z - player.pos.z;
          const d = Math.hypot(dx, dz);
          if (d < 2.85 && Math.abs(v.pos.y - player.pos.y) < 2.2) {
            v.hp = Math.max(0, v.hp - (comboStep === 2 ? 12 : 7));
            v.roll = (v.roll || 0) + (comboStep === 1 ? -0.07 : 0.07);
            spawnPunchImpact(player.pos.x + fwdX * 1.1, player.pos.y + 1.0, player.pos.z + fwdZ * 1.1, false);
            hitSomething = true;
            showToast(`👊 Lataria atingida! (${Math.round(v.hp)}%)`, 1200);
            break;
          }
        }
      }

      // 3. Derrubar cones/placas próximos no soco
      if (!hitSomething && typeof destructibleProps !== 'undefined') {
        for (const p of destructibleProps) {
          if (p.state !== 'intact' || p.kind === 'pole') continue;
          const dx = p.pos.x - player.pos.x;
          const dz = p.pos.z - player.pos.z;
          const d = Math.hypot(dx, dz);
          if (d < 2.2 && Math.abs(p.pos.y - player.pos.y) < 2.2) {
            const nx = d > 0.01 ? dx / d : fwdX;
            const nz = d > 0.01 ? dz / d : fwdZ;
            p.state = 'falling';
            p.resetTimer = 18.0;
            p.vel.set(nx * 5.6, 2.6, nz * 5.6);
            p.fallAxis.set(nz, 0, -nx).normalize();
            p.fallSpeed = 4.8;
            spawnPunchImpact(p.pos.x, p.pos.y + 0.9, p.pos.z, false);
            hitSomething = true;
            break;
          }
        }
      }

      if (hitSomething) {
        AudioFX.punchHit(comboStep === 2);
        vibrate(comboStep === 2 ? 70 : 45);
      }
    };
  }
  if (el('btnWeaponHud')) {
    el('btnWeaponHud').onclick = () => {
      AudioFX.beep(520, 0.06, 'sine', 0.08);
      if (window.BrasilWorldContent && window.BrasilWorldContent.openEquipModal) {
        window.BrasilWorldContent.openEquipModal();
      } else {
        showToast('🔫 Slot de Equipamento RP');
      }
    };
  }
  function ensureThirdPersonFoot() {
    if (player.firstPersonFoot) {
      player.firstPersonFoot = false;
      if (player.mesh) player.mesh.visible = true;
      el('btnCamMode').textContent = '👁️';
    }
  }
  if (ui.btnFrontCam) {
    ui.btnFrontCam.onclick = () => {
      if (player.inCar) {
        player.firstPersonCar = false;
        const fSign = player.inCar.forwardSign || 1;
        const frontYaw = fSign > 0 ? player.inCar.yaw : (player.inCar.yaw + Math.PI);
        const rearYaw = frontYaw + Math.PI;
        let diff = frontYaw - input.camYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        camManualTimer = 10.0;
        if (Math.abs(diff) < 0.5) {
          input.camYaw = rearYaw;
          input.camPitch = 0.22;
          showToast('🎥 Câmera: Traseira do veículo');
        } else {
          input.camYaw = frontYaw;
          input.camPitch = 0.10;
          showToast('🚘 Câmera: Frente / Detalhes do veículo');
        }
        return;
      }
      ensureThirdPersonFoot();
      const frontYaw = player.yaw + Math.PI;
      let diff = frontYaw - input.camYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) < 0.45) {
        input.camYaw = player.yaw;
        input.camPitch = 0.24;
        showToast('🎥 Câmera: Costas do protagonista');
      } else {
        input.camYaw = frontYaw;
        input.camPitch = 0.14;
        showToast('👤 Câmera: De frente para o protagonista!');
      }
    };
  }
  let tpLsiaBusy = false;
  function teleportToCityAirport() {
    if (activeMapMode === 'ls') {
      const tx = -1111.0, tz = 2921.0;
      if (window.BrasilLosSantos) {
        window.BrasilLosSantos.setPlayerAnchor(tx, tz, true);
        window.BrasilLosSantos.updateStreaming(tx, tz, true);
      }
      const ty = (window.BrasilLosSantos && window.BrasilLosSantos.getGroundHeight(tx, tz, 14.0)) ?? 14.0;
      if (player.inCar) {
        player.inCar.pos.set(tx, ty + 0.25, tz);
        player.inCar.vel.set(0, 0, 0);
        player.inCar.speed = 0;
        player.pos.copy(player.inCar.pos);
      } else {
        player.pos.set(tx, ty + 0.1, tz);
        player.velX = 0; player.velZ = 0; player.velY = 0;
        if (vehicles[0]) {
          vehicles[0].pos.set(tx + 5.0, ty + 0.25, tz + 3.0);
          vehicles[0].vel.set(0, 0, 0);
          vehicles[0].speed = 0;
          if (vehicles[0].mesh) vehicles[0].mesh.position.copy(vehicles[0].pos);
        }
      }
      camFollowInit = false;
      AudioFX.beep(860, 0.1, 'triangle', 0.13);
      showToast('✈️ Aeroporto de Los Santos — compre sua passagem no botão Adios Airlines!', 3400);
    } else {
      const tx = -766.0, tz = -305.0;
      const ty = getSafeGroundForSpawn(tx, tz, -7.56);
      if (player.inCar) {
        player.inCar.pos.set(tx, ty + 0.25, tz);
        player.inCar.vel.set(0, 0, 0);
        player.inCar.speed = 0;
        player.pos.copy(player.inCar.pos);
      } else {
        player.pos.set(tx, ty + 0.1, tz);
        player.velX = 0; player.velZ = 0; player.velY = 0;
        if (vehicles[0]) {
          vehicles[0].pos.set(tx + 5.0, ty + 0.25, tz + 3.0);
          vehicles[0].vel.set(0, 0, 0);
          vehicles[0].speed = 0;
          if (vehicles[0].mesh) vehicles[0].mesh.position.copy(vehicles[0].pos);
        }
      }
      updateChunkStreaming(tx, tz);
      camFollowInit = false;
      AudioFX.beep(860, 0.1, 'triangle', 0.13);
      showToast('✈️ Aeroporto de Liberty City — entre no anel ciano do avião GOL!', 3200);
    }
  }
  if (el('btnTpAirport')) el('btnTpAirport').onclick = teleportToCityAirport;
  if (el('phTpAirport')) {
    el('phTpAirport').onclick = () => {
      if (el('phoneModal')) el('phoneModal').classList.add('hidden');
      teleportToCityAirport();
    };
  }

  if (ui.btnTpLsia) {
    ui.btnTpLsia.onclick = async () => {
      if (tpLsiaBusy || gameMode !== 'playing') return;
      if (activeMapMode === 'ls') {
        teleportToCityAirport();
        return;
      }
      const atLsia = isInLsiaArea(player.pos.x, player.pos.z);
      if (!atLsia) {
        tpLsiaBusy = true;
        showToast('🛫 Carregando Aeroporto UHD (LSIA)...', 3000);
        await ensureLsiaLoaded();
        lsiaGroup.visible = true;
        const tx = 2595.0, tz = -110.0;
        const ty = getLsiaGroundY(tx, tz, 22) ?? 13.94;
        if (player.inCar) {
          player.inCar.pos.set(tx, ty + 0.15, tz);
          player.inCar.vel.set(0, 0, 0);
          player.inCar.speed = 0;
          player.pos.copy(player.inCar.pos);
        } else {
          player.pos.set(tx, ty + 0.12, tz);
          player.vel.set(0, 0, 0);
          player.velY = 0;
        }
        camFollowInit = false;
        ui.btnTpLsia.textContent = '🏙️';
        ui.btnTpLsia.title = 'Voltar para Liberty City (LC)';
        AudioFX.beep(880, 0.1, 'triangle', 0.09);
        showToast('✈️ Bem-vindo ao Aeroporto UHD de Los Santos (LSIA)!', 3500);
        tpLsiaBusy = false;
      } else {
        lsiaGroup.visible = false;
        const lx = -180.0, lz = -179.0;
        const ly = getSafeGroundForSpawn(lx, lz, 1.0);
        if (player.inCar) {
          player.inCar.pos.set(lx, ly + 0.15, lz);
          player.inCar.vel.set(0, 0, 0);
          player.inCar.speed = 0;
          player.pos.copy(player.inCar.pos);
        } else {
          player.pos.set(lx, ly + 0.12, lz);
          player.vel.set(0, 0, 0);
          player.velY = 0;
        }
        camFollowInit = false;
        ui.btnTpLsia.textContent = '🛫';
        ui.btnTpLsia.title = 'Teletransportar para Aeroporto UHD (LSIA)';
        AudioFX.beep(720, 0.1, 'triangle', 0.09);
        showToast('🏙️ De volta a Liberty City (LC)!', 3000);
      }
    };
  }

  if (ui.btnSpinPlayer) {
    ui.btnSpinPlayer.onclick = () => {
      if (player.inCar) {
        player.firstPersonCar = false;
        player.carFreeCam360 = !player.carFreeCam360;
        if (player.carFreeCam360 && input.camZoomOffset > -1.0) input.camZoomOffset = -2.2;
        showToast(
          player.carFreeCam360
            ? '🔄 Câmera 360° Livre ativada no veículo (sem puxar câmera ao andar; faça pinça para focar nos detalhes)'
            : '🎥 Câmera automática atrás do veículo reativada'
        );
        return;
      }
      ensureThirdPersonFoot();
      setSpin360Mode(!player.spin360Mode);
      showToast(
        player.spin360Mode
          ? '🔄 Cenário travado! Arraste para girar só o protagonista 360°'
          : '🎥 Câmera livre 360° ao redor do protagonista'
      );
    };
  }
  const closePhoneFn = () => {
    if (el('phoneModal')) el('phoneModal').classList.add('hidden');
    window._gta5TimeScale = 1.0;
  };
  if (el('btnClosePhone')) el('btnClosePhone').onclick = closePhoneFn;
  if (el('btnClosePhoneTop')) el('btnClosePhoneTop').onclick = closePhoneFn;
  if (el('phoneModal')) {
    el('phoneModal').addEventListener('click', (ev) => {
      if (ev.target === el('phoneModal')) closePhoneFn();
    });
  }

  el('phSummonNpc').onclick = () => {
    el('phoneModal').classList.add('hidden');
    // Encontrar a NPC do Job (garota) mais próxima do jogador
    const candidates = npcs.filter((n) => n.isJobNpc && !n.dead);
    if (candidates.length === 0) {
      showToast('Nenhuma garota do Job disponível no momento!');
      return;
    }
    candidates.forEach((c) => { c.followingPlayer = false; c.summoned = false; });
    candidates.sort((a, b) =>
      Math.hypot(a.pos.x - player.pos.x, a.pos.z - player.pos.z) -
      Math.hypot(b.pos.x - player.pos.x, b.pos.z - player.pos.z)
    );
    const chosen = candidates[0];
    const dist = Math.hypot(chosen.pos.x - player.pos.x, chosen.pos.z - player.pos.z);
    // Se a mais próxima estiver muito longe (>80m), aproxima para uma rua a ~28m para vir andando
    if (dist > 80) {
      for (let t = 0; t < 20; t++) {
        const ang = Math.random() * Math.PI * 2;
        const rx = player.pos.x + Math.cos(ang) * 26;
        const rz = player.pos.z + Math.sin(ang) * 26;
        if (getRoadCellAt(rx, rz) < 1) continue;
        const rgy = getSafeGroundForSpawn(rx, rz, player.pos.y);
        if (rgy !== null && Math.abs(rgy - player.pos.y) <= 12.0) {
          chosen.pos.set(rx, rgy, rz);
          break;
        }
      }
    }
    chosen.routeWaypoints = computeGpsRoute(chosen.pos.x, chosen.pos.z, player.pos.x, player.pos.z);
    chosen.routeIdx = 1;
    chosen.routeTimer = 0;
    chosen.summoned = true;
    chosen.followingPlayer = false;
    jobNpcRef = chosen;
    AudioFX.ring();
    showToast('💃 Chamando a garota do Job mais próxima! Ela está indo até você.', 3200);
  };

  const SAFEHOUSE_POS = { x: -135.0, y: 0.02, z: -182.0, carX: -129.2, carZ: -182.0 };

  const APEX_CIRCUIT_CARS = {
    gta5_adder:    { file: 'gta5_adder.glb',    name: 'Truffade Adder (GTA V)',      topKmh: 348, accel: 34.5, mass: 1.80, scaleLen: 4.62, rotY: 0, price: 0, spot: { x: -124.0, z: -176.0, yaw: 0.4 } },
    gta5_entityxf: { file: 'gta5_entityxf.glb', name: 'Överflöd Entity XF (GTA V)',  topKmh: 352, accel: 35.5, mass: 1.52, scaleLen: 4.65, rotY: 0, price: 0, spot: { x: 12.0, z: -530.0, yaw: 0.4 } },
    gta5_cheetah:  { file: 'gta5_cheetah.glb',  name: 'Grotti Cheetah (GTA V)',      topKmh: 344, accel: 34.0, mass: 1.48, scaleLen: 4.68, rotY: 0, price: 0, spot: { x: -804.0, z: -172.0, yaw: 1.1 } },
    gta5_infernus: { file: 'gta5_infernus.glb', name: 'Pegassi Infernus (GTA V)',    topKmh: 340, accel: 33.8, mass: 1.50, scaleLen: 4.72, rotY: 0, price: 0, spot: { x: -510.0, z: 240.0, yaw: 0.0 } },
    gta5_vacca:    { file: 'gta5_vacca.glb',    name: 'Pegassi Vacca (GTA V)',       topKmh: 332, accel: 33.0, mass: 1.45, scaleLen: 4.62, rotY: 0, price: 0, spot: { x: -1380.0, z: -420.0, yaw: 0.8 } },
    gta5_banshee:  { file: 'gta5_banshee.glb',  name: 'Bravado Banshee (GTA V)',     topKmh: 315, accel: 31.0, mass: 1.38, scaleLen: 4.65, rotY: 0, price: 0, spot: { x: 240.0, z: -110.0, yaw: 0.2 } },
    gta5_buffalo2: { file: 'gta5_buffalo2.glb', name: 'Bravado Buffalo S (Franklin)',topKmh: 285, accel: 29.0, mass: 1.65, scaleLen: 5.02, rotY: 0, price: 0, spot: { x: -110.0, z: 180.0, yaw: 1.2 } },
    gta5_police3:  { file: 'gta5_police3.glb',  name: 'Viatura Interceptor LSPD',    topKmh: 265, accel: 27.5, mass: 1.75, scaleLen: 5.12, rotY: 0, price: 0, spot: { x: -119.0, z: -176.0, yaw: 0.4 } },
    gta5_bati:     { file: 'gta5_bati.glb',     name: 'Pegassi Bati 801 (Moto)',     topKmh: 295, accel: 36.0, mass: 0.25, scaleLen: 2.18, rotY: 0, price: 0, spot: { x: -114.0, z: -176.0, yaw: 0.4 } },
    gta5_sanchez:  { file: 'gta5_sanchez.glb',  name: 'Maibatsu Sanchez (Trilha)',   topKmh: 215, accel: 32.0, mass: 0.20, scaleLen: 2.22, rotY: 0, price: 0, spot: { x: -360.0, z: -260.0, yaw: -0.9 } }
  };
  const _apexLoadingMap = new Map();
  async function ensureApexVehicleTemplate(typeKey) {
    if (vehicleTemplates && vehicleTemplates[typeKey]) return vehicleTemplates[typeKey];
    const cfg = APEX_CIRCUIT_CARS[typeKey];
    if (!cfg) return null;
    if (_apexLoadingMap.has(typeKey)) return _apexLoadingMap.get(typeKey);
    const p = loadGLB('models/vehicles/' + cfg.file)
      .then((rawScene) => {
        const built = normalizeApexVehicleScene(rawScene, cfg.scaleLen || 4.55, cfg.rotY || 0);
        if (vehicleTemplates) vehicleTemplates[typeKey] = built;
        return built;
      })
      .catch((err) => {
        console.warn('Falha ao carregar carro Apex:', typeKey, err);
        return null;
      })
      .finally(() => {
        _apexLoadingMap.delete(typeKey);
      });
    _apexLoadingMap.set(typeKey, p);
    return p;
  }

  const BASE_VEHICLE_FILES = {
    saveiro_brasil: { file: 'saveiro_brasil.glb', mode: 'apex', len: 4.55 },
    lexus_lc_500_wald: { file: 'lexus_lc_500_wald.glb', mode: 'apex', len: 4.76 },
    toyota_gr_supra_gt300: { file: 'toyota_gr_supra_gt300.glb', mode: 'apex', len: 4.75 },
    car_gol: { file: 'gol_gti_g2.glb', mode: 'apex', len: 4.18 },
    helicopter: { file: 'helicopter.glb', mode: 'heli', len: 11.8 }
  };
  const _vehLoadingMap = new Map();
  async function ensureVehicleTemplate(typeKey) {
    if (vehicleTemplates && vehicleTemplates[typeKey]) return vehicleTemplates[typeKey];
    if (APEX_CIRCUIT_CARS[typeKey]) return ensureApexVehicleTemplate(typeKey);
    const spec = BASE_VEHICLE_FILES[typeKey];
    if (!spec) return null;
    if (_vehLoadingMap.has(typeKey)) return _vehLoadingMap.get(typeKey);
    const carKeep = new Set(['WheelFL', 'WheelFR', 'WheelRL', 'WheelRR', 'DoorL', 'DoorR', 'SteeringWheel', 'LightBlue', 'LightRed', 'HeadL', 'HeadR', 'TailL', 'TailR']);
    const p = loadGLB('models/vehicles/' + spec.file)
      .then((rawScene) => {
        let built = rawScene;
        if (spec.mode === 'doors_merge') {
          ensureArticulatedCarDoors(built);
          mergeStaticMeshesByMaterial(built, carKeep);
        } else if (spec.mode === 'merge') {
          mergeStaticMeshesByMaterial(built, carKeep);
        } else if (spec.mode === 'apex') {
          built = normalizeApexVehicleScene(built, spec.len || 4.55);
        } else if (spec.mode === 'heli') {
          built = normalizeHelicopterScene(built, spec.len || 11.5);
        }
        if (vehicleTemplates) vehicleTemplates[typeKey] = built;
        return built;
      })
      .catch((err) => {
        console.warn('Falha ao carregar veículo sob demanda:', typeKey, err);
        return null;
      })
      .finally(() => {
        _vehLoadingMap.delete(typeKey);
      });
    _vehLoadingMap.set(typeKey, p);
    return p;
  }

  let _lsRichCarsSpawned = false;
  let _lsRichCarsSpawning = false;
  async function spawnLsRichNeighborhoodApexCars() {
    if (_lsRichCarsSpawning || activeMapMode !== 'ls') return;
    if (player && player.inCar && player.inCar.isHelicopter && !player.inCar.grounded) return;
    _lsRichCarsSpawning = true;
    try {
      const refP = player.inCar ? player.inCar.pos : player.pos;
      const activeR = MAP_STREAM_CFG.ACTIVE_RADIUS;
      const unloadSq = MAP_STREAM_CFG.UNLOAD_RADIUS * MAP_STREAM_CFG.UNLOAD_RADIUS;

      // Descarrega carros Apex distantes que não estão em uso pelo jogador
      for (let i = vehicles.length - 1; i >= 0; i--) {
        const v = vehicles[i];
        if (!v || !APEX_CIRCUIT_CARS[v.type] || v === player.inCar) continue;
        const dSq = (v.pos.x - refP.x) ** 2 + (v.pos.z - refP.z) ** 2;
        if (dSq > unloadSq) {
          if (v.mesh) {
            scene.remove(v.mesh);
            disposeObject3D(v.mesh, false);
          }
          vehicles.splice(i, 1);
        }
      }

      const keys = Object.keys(APEX_CIRCUIT_CARS);
      for (const k of keys) {
        if (activeMapMode !== 'ls') break;
        if (player && player.inCar && player.inCar.isHelicopter && !player.inCar.grounded) break;
        if (vehicles.some((v) => v && v.type === k)) continue;
        const cfg = APEX_CIRCUIT_CARS[k];
        if (Math.hypot(cfg.spot.x - refP.x, cfg.spot.z - refP.z) > activeR) continue;
        const tpl = await ensureApexVehicleTemplate(k);
        if (!tpl || activeMapMode !== 'ls') continue;
        const pt = findClearRoadPointNear(cfg.spot.x, cfg.spot.z, 45.0);
        const sy = (window.BrasilLosSantos && window.BrasilLosSantos.getGroundHeight)
          ? (window.BrasilLosSantos.getGroundHeight(pt.x, pt.z, pt.y) ?? pt.y ?? 35.0)
          : (pt.y ?? 35.0);
        spawnVehicle(k, pt.x, sy + 0.08, pt.z, cfg.spot.yaw || 0);
        await new Promise((r) => setTimeout(r, 120));
      }
    } finally {
      _lsRichCarsSpawning = false;
    }
  }

  const VEHICLE_PRICES = {
    car_gol: 0,
    lexus_lc_500_wald: 32000,
    toyota_gr_supra_gt300: 55000,
    gta5_adder: 0,
    gta5_entityxf: 0,
    gta5_cheetah: 0,
    gta5_infernus: 0,
    gta5_vacca: 0,
    gta5_banshee: 0,
    gta5_buffalo2: 0,
    gta5_police3: 0,
    gta5_bati: 0,
    gta5_sanchez: 0,
    helicopter: 95000
  };

  function spendMoney(amount) {
    const total = (save.cash || 0) + (save.bank || 0);
    if (total < amount) return false;
    let rem = amount;
    if ((save.cash || 0) >= rem) {
      save.cash -= rem;
    } else {
      rem -= (save.cash || 0);
      save.cash = 0;
      save.bank = Math.max(0, (save.bank || 0) - rem);
    }
    persistSave();
    refreshMoneyUI();
    return true;
  }

  async function deliverPhoneCar(typeKey, label) {
    try {
      const isHeli = (typeKey === 'helicopter');
      const spawnFwdDist = isHeli ? 9.5 : 5.2;
      const pickSpawnPos = (refP) => {
        const rawX = refP.x - Math.sin(input.camYaw) * spawnFwdDist;
        const rawZ = refP.z - Math.cos(input.camYaw) * spawnFwdDist;
        if (isHeli) {
          const gyH = getWalkableGround(rawX, rawZ, refP.y) ?? getGroundHeight(rawX, rawZ, refP.y) ?? refP.y;
          return { x: rawX, y: Number.isFinite(gyH) ? gyH : refP.y, z: rawZ };
        }
        const pt = findClearRoadPointNear(rawX, rawZ, refP.y);
        if (pt && Number.isFinite(pt.x) && Number.isFinite(pt.z)) return pt;
        const gyF = getWalkableGround(rawX, rawZ, refP.y) ?? refP.y;
        return { x: rawX, y: Number.isFinite(gyF) ? gyF : refP.y, z: rawZ };
      };

      const existing = vehicles.find((v) => v && v.type === typeKey);
      if (existing) {
        if (player.inCar === existing) {
          showToast(`🚫 Você já está dirigindo ${label}! Desça e estacione primeiro.`);
          return;
        }
        const refP0 = player.inCar ? player.inCar.pos : player.pos;
        const distToMe = existing.pos.distanceTo(refP0);
        const isHiddenOrBroken = !existing.mesh || !existing.mesh.visible || existing.broken || existing.exploded;
        if (distToMe > 20.0 || isHiddenOrBroken) {
          const roadPt = pickSpawnPos(refP0);
          existing.pos.set(roadPt.x, roadPt.y + (isHeli ? 0.18 : 0.05), roadPt.z);
          existing.yaw = input.camYaw + Math.PI;
          if (existing.vel) existing.vel.set(0, 0, 0);
          existing.velY = 0;
          existing.speed = 0;
          existing.grounded = true;
          existing.hp = 100;
          existing.broken = false;
          existing.burning = false;
          existing.exploded = false;
          existing.rolloverActive = false;
          existing.lastSafePos = existing.pos.clone();
          if (existing.mesh) {
            existing.mesh.visible = true;
            existing.mesh.position.copy(existing.pos);
            existing.mesh.rotation.set(0, existing.yaw, 0);
          }
          el('phoneModal').classList.add('hidden');
          AudioFX.beep(540, 0.12);
          showToast(`${isHeli ? '🚁' : '🚗'} ${label} entregue à sua frente!`);
          return;
        }
        parkVehicle(existing);
        el('phoneModal').classList.add('hidden');
        return;
      }
      const owned = Array.isArray(save.ownedVehicles) ? save.ownedVehicles : ['saveiro_brasil', 'car_gol'];
      const price = VEHICLE_PRICES[typeKey] || 0;
      if (!owned.includes(typeKey) && price > 0) {
        if (!spendMoney(price)) {
          const falta = Math.max(0, price - ((save.cash || 0) + (save.bank || 0)));
          AudioFX.beep(220, 0.14);
          showToast(`🔒 ${label} custa R$ ${price.toLocaleString('pt-BR')} (faltam R$ ${falta.toLocaleString('pt-BR')})!`, 3200);
          return;
        }
        owned.push(typeKey);
        save.ownedVehicles = owned;
        persistSave();
        AudioFX.coin();
        showToast(`🎉 Parabéns! ${label} comprado por R$ ${price.toLocaleString('pt-BR')}!`, 3200);
        if (window.BrasilWorldContent && window.BrasilWorldContent.renderPhoneGarage) {
          window.BrasilWorldContent.renderPhoneGarage();
        }
      }
      el('phoneModal').classList.add('hidden');
      if (!vehicleTemplates[typeKey]) {
        showToast(`${isHeli ? '🚁' : '🏎️'} Preparando ${label}...`, 2600);
        await ensureVehicleTemplate(typeKey);
      }
      if (!vehicleTemplates[typeKey]) {
        showToast(`❌ Erro ao carregar modelo de ${label}. Verifique o OTA!`, 3400);
        return;
      }
      const refP = player.inCar ? player.inCar.pos : player.pos;
      const roadPt = pickSpawnPos(refP);
      const spawned = spawnVehicle(typeKey, roadPt.x, roadPt.y + (isHeli ? 0.18 : 0.05), roadPt.z, input.camYaw + Math.PI);
      if (!spawned) {
        showToast(`❌ Não foi possível spawnar ${label}.`, 3000);
        return;
      }
      spawned.lastSafePos = spawned.pos.clone();
      if (spawned.mesh) spawned.mesh.visible = true;
      AudioFX.beep(540, 0.12);
      showToast(`${label} entregue à sua frente!`);
    } catch (err) {
      console.error('[deliverPhoneCar] erro:', typeKey, err);
      showToast(`❌ Erro ao entregar ${label}: ${err && err.message ? err.message : 'falha interna'}`, 3500);
    }
  }

  // Navegação interna de telas do Smartphone iFruit
  document.querySelectorAll('#phoneModal [data-open]').forEach((btn) => {
    btn.onclick = () => {
      const targetId = btn.getAttribute('data-open');
      document.querySelectorAll('#phoneModal .ifruit-screen').forEach((s) => s.classList.add('hidden'));
      if (el(targetId)) el(targetId).classList.remove('hidden');
      if (targetId === 'phScreenMissions' && window.BrasilMissions) window.BrasilMissions.renderPhoneUI();
      if (window.BrasilWorldContent) {
        if (targetId === 'phScreenCars' && window.BrasilWorldContent.renderPhoneGarage) window.BrasilWorldContent.renderPhoneGarage();
        if (targetId === 'phScreenTuning' && window.BrasilWorldContent.renderTuningUI) window.BrasilWorldContent.renderTuningUI();
        if (targetId === 'phScreenMissions' && window.BrasilWorldContent.renderDailyUI) window.BrasilWorldContent.renderDailyUI();
      }
      AudioFX.beep(680, 0.05, 'sine', 0.07);
    };
  });
  document.querySelectorAll('#phoneModal [data-back]').forEach((btn) => {
    btn.onclick = () => {
      openPhoneHome();
      AudioFX.beep(520, 0.05, 'sine', 0.07);
    };
  });
  document.querySelectorAll('#phoneModal [data-set-env]').forEach((btn) => {
    btn.onclick = () => {
      const mode = btn.getAttribute('data-set-env');
      save.env = mode;
      persistSave();
      applyEnv(mode);
      const pill = document.querySelector(`#env-pills .pill-btn[data-env="${mode}"]`);
      if (pill) setActivePill('#env-pills', pill);
      el('phoneModal').classList.add('hidden');
      showToast(`🌤️ Iluminação: ${btn.querySelector('b') ? btn.querySelector('b').textContent : mode}`);
    };
  });

  if (el('phCallSaveiro')) el('phCallSaveiro').onclick = () => deliverPhoneCar('saveiro_brasil', '🇧🇷 VW Saveiro Brasil');
  if (el('phCallGta5Adder')) el('phCallGta5Adder').onclick = () => deliverPhoneCar('gta5_adder', '🏎️ Truffade Adder (GTA V)');
  if (el('phCallGta5EntityXf')) el('phCallGta5EntityXf').onclick = () => deliverPhoneCar('gta5_entityxf', '🏎️ Överflöd Entity XF (GTA V)');
  if (el('phCallGta5Cheetah')) el('phCallGta5Cheetah').onclick = () => deliverPhoneCar('gta5_cheetah', '🏎️ Grotti Cheetah (GTA V)');
  if (el('phCallGta5Infernus')) el('phCallGta5Infernus').onclick = () => deliverPhoneCar('gta5_infernus', '🏎️ Pegassi Infernus (GTA V)');
  if (el('phCallGta5Vacca')) el('phCallGta5Vacca').onclick = () => deliverPhoneCar('gta5_vacca', '🏎️ Pegassi Vacca (GTA V)');
  if (el('phCallGta5Banshee')) el('phCallGta5Banshee').onclick = () => deliverPhoneCar('gta5_banshee', '🏎️ Bravado Banshee (GTA V)');
  if (el('phCallGta5Buffalo2')) el('phCallGta5Buffalo2').onclick = () => deliverPhoneCar('gta5_buffalo2', '🚗 Bravado Buffalo S (Franklin)');
  if (el('phCallGta5Police3')) el('phCallGta5Police3').onclick = () => deliverPhoneCar('gta5_police3', '🚓 Interceptor LSPD (GTA V)');
  if (el('phCallGta5Bati')) el('phCallGta5Bati').onclick = () => deliverPhoneCar('gta5_bati', '🏍️ Pegassi Bati 801 (GTA V)');
  if (el('phCallGta5Sanchez')) el('phCallGta5Sanchez').onclick = () => deliverPhoneCar('gta5_sanchez', '🏍️ Maibatsu Sanchez (Trilha)');
  if (el('phCallHeli')) el('phCallHeli').onclick = () => deliverPhoneCar('helicopter', '🚁 Helicóptero ALH Dhruv');
  if (el('phCallGt300')) el('phCallGt300').onclick = () => deliverPhoneCar('toyota_gr_supra_gt300', '🏁 Toyota GR Supra GT300');
  if (el('phCallLexus')) el('phCallLexus').onclick = () => deliverPhoneCar('lexus_lc_500_wald', '🏁 Lexus LC 500 Wald');
  if (el('phCallGol')) el('phCallGol').onclick = () => deliverPhoneCar('car_gol', '🚗 VW Gol Bola GTi G2');

  if (el('phToggleChop')) el('phToggleChop').onclick = () => toggleChopCompanion();
  if (el('phEnterIntBank')) el('phEnterIntBank').onclick = () => enterGta5Interior('bank');
  if (el('phEnterIntAmmu')) el('phEnterIntAmmu').onclick = () => enterGta5Interior('ammu');
  if (el('phEnterIntClub')) el('phEnterIntClub').onclick = () => enterGta5Interior('club');
  if (el('phEnterIntLsc')) el('phEnterIntLsc').onclick = () => enterGta5Interior('lsc');
  if (el('phEnterIntSimeon')) el('phEnterIntSimeon').onclick = () => enterGta5Interior('simeon');
  if (el('phEnterIntLspd')) el('phEnterIntLspd').onclick = () => enterGta5Interior('lspd');
  if (el('btnInteriorExit')) el('btnInteriorExit').onclick = () => exitGta5Interior();
  if (el('btnInteriorAction')) el('btnInteriorAction').onclick = () => triggerInteriorRpAction();

  if (el('phGoHomeQuick')) {
    el('phGoHomeQuick').onclick = () => {
      el('phoneModal').classList.add('hidden');
      setGpsDestination(SAFEHOUSE_POS.x, SAFEHOUSE_POS.z, '🏠 Minha Casa');
      AudioFX.coin();
    };
  }
  if (el('phGpsHome')) {
    el('phGpsHome').onclick = () => {
      el('phoneModal').classList.add('hidden');
      setGpsDestination(SAFEHOUSE_POS.x, SAFEHOUSE_POS.z, '🏠 Minha Casa');
      AudioFX.coin();
    };
  }
  if (el('phGpsBank')) {
    el('phGpsBank').onclick = () => {
      el('phoneModal').classList.add('hidden');
      setGpsDestination(-177.2, -173.0, '🏧 Caixa Banco 24h');
      AudioFX.coin();
    };
  }
  if (el('phGpsJob')) {
    el('phGpsJob').onclick = () => {
      el('phoneModal').classList.add('hidden');
      setGpsDestination(-177.2, -185.0, '📦 Central Delivery');
      AudioFX.coin();
    };
  }
  if (el('phGoMcEnter')) {
    el('phGoMcEnter').onclick = () => {
      el('phoneModal').classList.add('hidden');
      setGpsDestination(-53.1, 17.2, "McDonald's (Salão)");
      AudioFX.coin();
    };
  }
  if (el('phGoMcDrive')) {
    el('phGoMcDrive').onclick = () => {
      el('phoneModal').classList.add('hidden');
      setGpsDestination(-41.0, 30.0, "McDonald's Drive-Thru");
      AudioFX.coin();
    };
  }
  if (el('phGpsStadium')) {
    el('phGpsStadium').onclick = () => {
      el('phoneModal').classList.add('hidden');
      setGpsDestination(-52.0, -750.0, '🏟️ Estádio Memorial');
      AudioFX.coin();
    };
  }
  if (el('phGpsAirport')) {
    el('phGpsAirport').onclick = () => {
      el('phoneModal').classList.add('hidden');
      setGpsDestination(-560.0, -360.0, '✈️ Aeroporto Internacional');
      AudioFX.coin();
    };
  }
  if (el('phGpsPeriferia')) {
    el('phGpsPeriferia').onclick = () => {
      el('phoneModal').classList.add('hidden');
      setGpsDestination(459.4, -750.0, '💃 Periferia (Portland Norte)');
      AudioFX.coin();
    };
  }
  if (el('phOpenFullMap')) {
    el('phOpenFullMap').onclick = () => {
      el('phoneModal').classList.add('hidden');
      el('minimapBtn').click();
    };
  }
  if (el('phOpenJobApp')) {
    el('phOpenJobApp').onclick = () => {
      el('phoneModal').classList.add('hidden');
      el('jobModal').classList.remove('hidden');
    };
  }

  el('phOpenBank').onclick = () => {
    el('phoneModal').classList.add('hidden');
    refreshMoneyUI();
    el('bankModal').classList.remove('hidden');
  };

  // --- Interações da Casa Própria (Safehouse) ---
  if (el('btnCloseSafehouse')) el('btnCloseSafehouse').onclick = () => el('safehouseModal').classList.add('hidden');
  if (el('btnHouseSleep')) {
    el('btnHouseSleep').onclick = () => {
      player.hp = 100;
      player.stamina = 100;
      player.wanted = 0;
      player.wantedTimer = 0;
      ui.hpFill.style.width = '100%';
      ui.stamFill.style.width = '100%';
      gameClockHours = (gameClockHours + 6.0) % 24.0;
      applyLightingForHour(gameClockHours);
      el('safehouseModal').classList.add('hidden');
      AudioFX.coin();
      showToast('🛏️ Descansou em casa! Vida 100%, Procurado limpo e +6h no relógio.');
    };
  }
  if (el('btnHouseWardrobe')) {
    el('btnHouseWardrobe').onclick = () => {
      selectPlayableCharacter(save.playerChar || 'cool_man', false);
    };
  }
  if (el('btnHouseSpawnCar')) {
    el('btnHouseSpawnCar').onclick = async () => {
      const key = save.starterCar || 'saveiro_brasil';
      const existing = vehicles.find((v) => v && v.type === key);
      const roadPt = findClearRoadPointNear(SAFEHOUSE_POS.carX, SAFEHOUSE_POS.carZ, SAFEHOUSE_POS.y);
      if (existing) {
        if (player.inCar === existing) {
          showToast('🚫 Saia do veículo primeiro para reposicioná-lo!');
          return;
        }
        existing.pos.set(roadPt.x, roadPt.y + 0.08, roadPt.z);
        existing.vel.set(0, 0, 0);
        existing.velY = 0;
        existing.speed = 0;
        existing.lastSafePos = existing.pos.clone();
        if (existing.mesh) existing.mesh.position.copy(existing.pos);
        el('safehouseModal').classList.add('hidden');
        setGpsDestination(existing.pos.x, existing.pos.z, `📍 ${existing.name || key}`);
        AudioFX.beep(580, 0.12);
        showToast('🚗 Veículo trazido para a rua livre em frente à casa!');
        return;
      }
      if (!vehicleTemplates[key]) {
        showToast('🚗 Preparando veículo...', 1800);
        await ensureVehicleTemplate(key);
      }
      spawnVehicle(key, roadPt.x, roadPt.y + 0.04, roadPt.z, 0);
      el('safehouseModal').classList.add('hidden');
      AudioFX.beep(580, 0.12);
      showToast('🚗 Seu veículo foi estacionado na rua em frente à casa!');
    };
  }
  if (el('btnHouseBank')) {
    el('btnHouseBank').onclick = () => {
      el('safehouseModal').classList.add('hidden');
      refreshMoneyUI();
      el('bankModal').classList.remove('hidden');
    };
  }

  // Modais Banco & Delivery
  el('btnCloseBank').onclick = () => el('bankModal').classList.add('hidden');
  el('btnDep500').onclick = () => {
    if (save.cash >= 500) { save.cash -= 500; save.bank += 500; persistSave(); refreshMoneyUI(); AudioFX.coin(); showToast('Depositado R$ 500'); }
    else showToast('Sem dinheiro na carteira!');
  };
  el('btnWith500').onclick = () => {
    if (save.bank >= 500) { save.bank -= 500; save.cash += 500; persistSave(); refreshMoneyUI(); AudioFX.coin(); showToast('Sacado R$ 500'); }
    else showToast('Saldo insuficiente no banco!');
  };
  el('btnDepAll').onclick = () => {
    if (save.cash > 0) { save.bank += save.cash; save.cash = 0; persistSave(); refreshMoneyUI(); AudioFX.coin(); showToast('Tudo depositado!'); }
  };

  el('btnCloseJob').onclick = () => el('jobModal').classList.add('hidden');
  el('btnStartDelivery').onclick = () => { el('jobModal').classList.add('hidden'); startDeliveryMission(); };
  el('btnCancelDelivery').onclick = () => {
    delivery.active = false; delivery.beacon.visible = false;
    ui.missionBanner.classList.add('hidden'); el('jobModal').classList.add('hidden');
    showToast('Entrega cancelada');
  };

  function startDeliveryMission() {
    let found = null;
    for (let i = 0; i < 40; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 110 + Math.random() * 180;
      const tx = player.pos.x + Math.cos(ang) * dist;
      const tz = player.pos.z + Math.sin(ang) * dist;
      if (getRoadCellAt(tx, tz) < 1) continue;
      const gy = getSafeGroundForSpawn(tx, tz, player.pos.y);
      if (gy !== null && gy >= -26 && gy <= 65) { found = new THREE.Vector3(tx, gy, tz); break; }
    }
    if (!found) found = new THREE.Vector3(player.pos.x + 120, player.pos.y, player.pos.z - 80);
    delivery.active = true;
    delivery.targetPos.copy(found);
    delivery.reward = 500 + Math.floor(Math.random() * 450);
    delivery.beacon.position.set(found.x, found.y + 15, found.z);
    delivery.beacon.visible = true;
    setGpsDestination(found.x, found.z, 'Entrega Delivery');
    ui.missionBanner.classList.remove('hidden');
    ui.missionText.textContent = `Entregue no ponto verde (+R$ ${delivery.reward})`;
    showToast(`📦 Entrega iniciada! Siga o marcador verde no radar!`);
  }

  const keys = {};
  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (e.code === 'KeyF' || e.code === 'KeyE') { if (player.inCar) exitVehicle(); else if (nearestCar) enterVehicle(nearestCar); }
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });

  // --- Inicialização Principal ---
  async function initGame() {
    GtaRadio.loadApiStations();
    try {
      ui.loadStatus.textContent = 'Carregando mapa & sistema de colisão...';
      ui.loadFill.style.width = '18%';

      const [manRes, metaRes, binRes, roadRes] = await Promise.all([
        fetch('models/map/manifest.json'),
        fetch('models/map/collision_meta.json'),
        fetch('models/map/collision_map.bin'),
        fetch('models/map/road_grid.bin')
      ]);
      mapManifest = await manRes.json();
      colMeta = await metaRes.json();
      ensureLcHorizonProxy();
      colGrid = new Int16Array(await binRes.arrayBuffer());
      roadGrid = new Uint8Array(await roadRes.arrayBuffer());
      roadGridN = Math.round(Math.sqrt(roadGrid.length)) || 1024;
      fetch('models/map/road_graph_3d.json')
        .then((r) => (r.ok ? r.json() : null))
        .then((g) => {
          if (g && g.n) {
            roadGraph3d = g;
            roadGraph3dCells = buildRoadGraph3dIndex(g);
          }
        })
        .catch(() => {});
      try {
        const floorRes = await fetch('models/map/collision_floor.bin');
        if (floorRes.ok) {
          const fl = new Int16Array(await floorRes.arrayBuffer());
          if (fl.length === colMeta.W * colMeta.H * 2) colFloor = fl;
        }
      } catch (e) {
        console.warn('collision_floor.bin indisponível:', e);
      }
      buildRealMapTexture();

      ui.loadStatus.textContent = 'Carregando Veículos, Personagens e Tráfego...';
      ui.loadFill.style.width = '45%';

      // Lazy Loading de veículos: 100% frota GTA V + 4 veículos mantidos (Helicóptero, Lexus, Gol, Supra GT300)
      const starterCarKey = (save.starterCar && (BASE_VEHICLE_FILES[save.starterCar] || APEX_CIRCUIT_CARS[save.starterCar])) ? save.starterCar : 'gta5_adder';
      const [franklinScene, swatGuardScene, swatVehicleScene, policeSetScene, atmScene, jobScene] = await Promise.all([
        loadGLB('models/chars/gta5_franklin.glb'),
        loadGLB('models/chars/gta5_ped_swat.glb'),
        loadGLB('models/vehicles/gta5_police3.glb'),
        loadGLB('models/props/set_policia.glb'),
        loadGLB('models/props/prop_atm.glb'),
        loadGLB('models/props/prop_job.glb')
      ]);
      buildRealOceanFromColGrid();

      vehicleTemplates = {};
      await ensureVehicleTemplate(starterCarKey);

      citizenTemplates = [];
      gangTemplates = [];

      // Carrega TODOS os 22 NPCs oficiais do GTA V (esqueleto SKEL_* + mobilidade real)
      const gta5PedSpecsCore = [
        { file: 'models/chars/gta5_ped_man.glb',        group: 'citizen', male: true },
        { file: 'models/chars/gta5_ped_woman.glb',      group: 'citizen', female: true },
        { file: 'models/chars/gta5_ped_beach_f.glb',    group: 'citizen', female: true },
        { file: 'models/chars/gta5_ped_business_f.glb', group: 'citizen', female: true },
        { file: 'models/chars/gta5_ped_business_m.glb', group: 'citizen', male: true },
        { file: 'models/chars/gta5_ped_beach_m.glb',    group: 'citizen', male: true },
        { file: 'models/chars/gta5_ped_cop.glb',        group: 'citizen', male: true, cop: true },
        { file: 'models/chars/gta5_ped_balla.glb',      group: 'gang',    male: true },
        { file: 'models/chars/gta5_ped_fam.glb',        group: 'gang',    male: true },
        { file: 'models/chars/gta5_ped_swat.glb',       group: 'gang',    male: true, cop: true }
      ];
      const gta5PedSpecsExtra = [
        { file: 'models/chars/gta5_ped_paramedic.glb',  group: 'citizen', male: true },
        { file: 'models/chars/gta5_ped_fireman.glb',    group: 'citizen', male: true },
        { file: 'models/chars/gta5_ped_sheriff.glb',    group: 'citizen', male: true, cop: true },
        { file: 'models/chars/gta5_ped_trucker.glb',    group: 'citizen', male: true },
        { file: 'models/chars/gta5_ped_worker.glb',     group: 'citizen', male: true },
        { file: 'models/chars/gta5_ped_security.glb',   group: 'citizen', male: true },
        { file: 'models/chars/gta5_ped_eastsa_m.glb',   group: 'citizen', male: true },
        { file: 'models/chars/gta5_ped_eastsa_f.glb',   group: 'citizen', female: true },
        { file: 'models/chars/gta5_ped_downtown_f.glb', group: 'citizen', female: true },
        { file: 'models/chars/gta5_ped_skater.glb',     group: 'citizen', male: true },
        { file: 'models/chars/gta5_ped_vagos.glb',      group: 'gang',    male: true },
        { file: 'models/chars/gta5_ped_lost.glb',       group: 'gang',    male: true }
      ];
      let jobFem1 = null, jobFem2 = null;
      const registerGta5PedScene = (sc, spec) => {
        if (!sc) return;
        const built = normalizeCustomCharScene(sc, spec.female ? 1.68 : 1.76);
        built.traverse((o) => { if (o.isMesh) o.castShadow = false; });
        built.userData.isSkinnedCitizen = true;
        built.userData.isCustomNpc = true;
        built.userData.isGta5Ped = true;
        built.userData.customArmDownZ = 0.14;
        if (spec.female) {
          built.userData.isCustomFemaleNpc = true;
          if (!jobFem1) jobFem1 = built;
          else if (!jobFem2) jobFem2 = built;
        }
        if (spec.male) built.userData.isMaleNpc = true;
        if (spec.cop) built.userData.isCopNpc = true;
        if (spec.group === 'gang') {
          built.userData.isGangNpc = !spec.cop;
          gangTemplates.push(built);
        } else {
          citizenTemplates.push(built);
        }
      };
      const gta5PedScenes = await Promise.all(
        gta5PedSpecsCore.map((sp) => loadGLB(sp.file).catch(() => null))
      );
      gta5PedScenes.forEach((sc, idx) => registerGta5PedScene(sc, gta5PedSpecsCore[idx]));
      // Carrega os 12 NPCs oficiais extras de Los Santos em segundo plano sem atrasar o boot
      Promise.all(
        gta5PedSpecsExtra.map((sp) =>
          loadGLB(sp.file).then((sc) => registerGta5PedScene(sc, sp)).catch(() => null)
        )
      ).then(() => {
        if (activeMapMode === 'ls' && player && player.pos) reseedLosSantosNpcs(player.pos.x, player.pos.z);
      }).catch(() => {});

      // Carrega TODA a frota de 27 veículos OFICIAIS do GTA V em escala 1:1 REAL de Los Santos!
      const gta5TrafficSpecsCore = [
        { name: 'GTA5_Taxi',      file: 'models/vehicles/gta5_taxi.glb',      len: 5.02, isHeavy: false },
        { name: 'GTA5_Premier',   file: 'models/vehicles/gta5_premier.glb',   len: 4.78, isHeavy: false },
        { name: 'GTA5_Baller',    file: 'models/vehicles/gta5_baller.glb',    len: 5.02, isHeavy: false },
        { name: 'GTA5_Futo',      file: 'models/vehicles/gta5_futo.glb',      len: 4.42, isHeavy: false },
        { name: 'GTA5_Burrito3',  file: 'models/vehicles/gta5_burrito3.glb',  len: 5.45, isHeavy: true },
        { name: 'GTA5_Police',    file: 'models/vehicles/gta5_police.glb',    len: 5.08, isHeavy: false },
        { name: 'GTA5_Ambulance', file: 'models/vehicles/gta5_ambulance.glb', len: 6.10, isHeavy: true },
        { name: 'GTA5_Dominator', file: 'models/vehicles/gta5_dominator.glb', len: 4.88, isHeavy: false },
        { name: 'GTA5_Sultan',    file: 'models/vehicles/gta5_sultan.glb',    len: 4.74, isHeavy: false },
        { name: 'GTA5_Blista',    file: 'models/vehicles/gta5_blista.glb',    len: 4.25, isHeavy: false }
      ];
      const gta5TrafficSpecsExtra = [
        { name: 'GTA5_Bus',       file: 'models/vehicles/gta5_bus.glb',       len: 10.60, isHeavy: true },
        { name: 'GTA5_Firetruk',  file: 'models/vehicles/gta5_firetruk.glb',  len: 8.20, isHeavy: true },
        { name: 'GTA5_Police3',   file: 'models/vehicles/gta5_police3.glb',   len: 5.12, isHeavy: false },
        { name: 'GTA5_Comet2',    file: 'models/vehicles/gta5_comet2.glb',    len: 4.60, isHeavy: false },
        { name: 'GTA5_Granger',   file: 'models/vehicles/gta5_granger.glb',   len: 5.55, isHeavy: true },
        { name: 'GTA5_Sandking',  file: 'models/vehicles/gta5_sandking.glb',  len: 5.85, isHeavy: true },
        { name: 'GTA5_Coquette',  file: 'models/vehicles/gta5_coquette.glb',  len: 4.65, isHeavy: false },
        { name: 'GTA5_Buffalo2',  file: 'models/vehicles/gta5_buffalo2.glb',  len: 5.02, isHeavy: false },
        { name: 'GTA5_Banshee',   file: 'models/vehicles/gta5_banshee.glb',   len: 4.65, isHeavy: false },
        { name: 'GTA5_Adder',     file: 'models/vehicles/gta5_adder.glb',     len: 4.62, isHeavy: false },
        { name: 'GTA5_Cheetah',   file: 'models/vehicles/gta5_cheetah.glb',   len: 4.68, isHeavy: false },
        { name: 'GTA5_Infernus',  file: 'models/vehicles/gta5_infernus.glb',  len: 4.72, isHeavy: false },
        { name: 'GTA5_Vacca',     file: 'models/vehicles/gta5_vacca.glb',     len: 4.62, isHeavy: false },
        { name: 'GTA5_Entityxf',  file: 'models/vehicles/gta5_entityxf.glb',  len: 4.65, isHeavy: false }
      ];
      trafficTemplates = [];
      const registerGta5TrafficScene = (sc, sp) => {
        if (!sc) return;
        const built = normalizeApexVehicleScene(sc, sp.len, 0);
        built.traverse((o) => { if (o.isMesh) o.castShadow = false; });
        trafficTemplates.push({
          name: sp.name,
          mesh: built,
          length: sp.len,
          width: sp.isHeavy ? 2.28 : 1.96,
          radius: Math.max(1.50, sp.len * 0.40),
          isHeavy: sp.isHeavy
        });
      };
      const gta5TrafficScenes = await Promise.all(
        gta5TrafficSpecsCore.map((sp) => loadGLB(sp.file).catch(() => null))
      );
      gta5TrafficScenes.forEach((sc, idx) => registerGta5TrafficScene(sc, gta5TrafficSpecsCore[idx]));
      // Carrega os 17 veículos oficiais extras em segundo plano para popular 100% da frota em Los Santos
      Promise.all(
        gta5TrafficSpecsExtra.map((sp) =>
          loadGLB(sp.file).then((sc) => registerGta5TrafficScene(sc, sp)).catch(() => null)
        )
      ).then(() => {
        if (activeMapMode === 'ls' && player && player.pos) reseedLosSantosTraffic(player.pos.x, player.pos.z);
      }).catch(() => {});

      npcTemplate = null;
      npcJobTemplate = jobFem1 || citizenTemplates[0] || null;
      npcDoaTemplate = jobFem2 || npcJobTemplate;
      buildRoadCells();

      // Personagem Principal (Franklin GTA V nativo no boot — escala 1:1 real 1.76m!)
      const franklinBuilt = normalizeCustomCharScene(franklinScene, 1.76);
      franklinBuilt.userData.isGta5Ped = true;
      franklinBuilt.userData.customArmDownZ = 0.14;
      playableCharCache.gta5_p2 = franklinBuilt;
      const sp = mapManifest.spawn;
      const groundY = getGroundHeight(sp.x, sp.z) ?? sp.y;
      player.pos.set(sp.x, groundY + 0.1, sp.z);
      applyPlayerMeshObject('gta5_p2', franklinBuilt);
      requestAnimationFrame(() => captureChar3DThumb('gta5_p2'));
      const startCharId = (save.playerChar && PLAYABLE_CHARS[save.playerChar]) ? save.playerChar : 'gta5_p2';
      if (startCharId !== 'gta5_p2') {
        selectPlayableCharacter(startCharId, true);
      }

      ui.loadStatus.textContent = 'Carregando cidade completa (0/' + mapManifest.chunks.length + ')...';
      ui.loadFill.style.width = '55%';
      await preloadAllMapChunks(sp.x, sp.z);
      updateChunkStreaming(sp.x, sp.z);
      if (window.BrasilAirplanes && window.BrasilAirplanes.init) {
        window.BrasilAirplanes.init({
          scene,
          loader: gltfLoader,
          getGroundHeight,
          spawnSmoke: (x, y, z, s) => spawnSmoke({ x, y, z }, null, { spread: s || 1.2, life: 1.15, upVel: 1.4 })
        });
      }

      // Caixa 24h e Central Delivery reposicionados em cima da CALÇADA real (fora da rua!) virados para a avenida
      const atmX = -177.2, atmZ = -173.0;
      const atmY = getSafeGroundForSpawn(atmX, atmZ, groundY);
      atmScene.position.set(atmX, atmY, atmZ);
      atmScene.rotation.y = Math.PI * 0.5;
      scene.add(atmScene);
      rpProps.push({ type: 'atm', label: 'Banco 24h', pos: atmScene.position, mesh: atmScene });
      extraSolidBoxes.push({ minX: atmX - 0.75, maxX: atmX + 0.75, minZ: atmZ - 0.75, maxZ: atmZ + 0.75 });

      const jobX = -177.2, jobZ = -185.0;
      const jobY = getSafeGroundForSpawn(jobX, jobZ, groundY);
      jobScene.position.set(jobX, jobY, jobZ);
      jobScene.rotation.y = Math.PI * 0.5;
      scene.add(jobScene);
      rpProps.push({ type: 'job', label: 'Central Delivery NPC', pos: jobScene.position, mesh: jobScene });
      extraSolidBoxes.push({ minX: jobX - 0.85, maxX: jobX + 0.85, minZ: jobZ - 0.85, maxZ: jobZ + 0.85 });

      // Casa Própria do Protagonista (Safehouse RP com pórtico iluminado e vaga de garagem na frente!)
      (function buildPlayerSafehouse() {
        const hx = SAFEHOUSE_POS.x, hz = SAFEHOUSE_POS.z;
        const hy = getSafeGroundForSpawn(hx, hz, groundY);
        SAFEHOUSE_POS.y = hy;
        const hGrp = new THREE.Group();
        hGrp.position.set(hx, hy, hz);
        const markerMat = new THREE.MeshBasicMaterial({
          color: 0xffca28,
          transparent: true,
          opacity: 0.52,
          side: THREE.DoubleSide,
          depthWrite: false
        });
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 2.4, 18, 1, true), markerMat);
        ring.position.y = 1.2;
        hGrp.add(ring);
        const pad = new THREE.Mesh(
          new THREE.CircleGeometry(1.4, 20).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({ color: 0xffee58, transparent: true, opacity: 0.75, depthWrite: false })
        );
        pad.position.y = 0.05;
        hGrp.add(pad);
        scene.add(hGrp);
        rpProps.push({ type: 'safehouse', label: 'Minha Casa', pos: hGrp.position, mesh: hGrp });
      })();

      // Base / Delegacia PM-BR (Bater Ponto Policial & Entrega de Presos)
      const POLICE_STATION_POS = new THREE.Vector3(-162.0, 0, -172.0);
      (function buildPoliceStation() {
        const px = POLICE_STATION_POS.x, pz = POLICE_STATION_POS.z;
        const py = getSafeGroundForSpawn(px, pz, groundY);
        POLICE_STATION_POS.y = py;
        const pGrp = new THREE.Group();
        pGrp.position.set(px, py, pz);
        const ring = new THREE.Mesh(
          new THREE.CylinderGeometry(1.45, 1.45, 2.3, 18, 1, true),
          new THREE.MeshBasicMaterial({ color: 0x2563eb, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
        );
        ring.position.y = 1.15;
        pGrp.add(ring);
        const pad = new THREE.Mesh(
          new THREE.CircleGeometry(1.5, 20).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78, depthWrite: false })
        );
        pad.position.y = 0.05;
        pGrp.add(pad);
        scene.add(pGrp);
        rpProps.push({ type: 'police_station', label: 'Delegacia PM-BR', pos: pGrp.position, mesh: pGrp });

        // Limpa objetos extras do swat_vehicle.glb (chão de 103m e plano de sombra) e prepara template da viatura SWAT
        if (swatVehicleScene) {
          const rmList = [];
          swatVehicleScene.traverse((o) => {
            const nm = (o.name || '').toLowerCase();
            if (nm.startsWith('object_1') || nm.includes('plane') || nm.includes('sombra')) {
              rmList.push(o);
            } else if (o.isMesh) {
              o.castShadow = false;
            }
          });
          rmList.forEach((o) => { o.visible = false; if (o.parent) o.parent.remove(o); });
          swatVehicleScene.rotation.y = Math.PI;
          const swatBuilt = normalizeApexVehicleScene(swatVehicleScene, 5.4);
          // Giroflex tático azul/vermelho no teto do blindado SWAT
          const sirenGeo = new THREE.BoxGeometry(0.45, 0.16, 0.28);
          const sBlue = new THREE.Mesh(sirenGeo, new THREE.MeshBasicMaterial({ color: 0x2563eb, fog: false }));
          const sRed = new THREE.Mesh(sirenGeo, new THREE.MeshBasicMaterial({ color: 0xef4444, fog: false }));
          sBlue.name = 'SwatSirenBlue';
          sRed.name = 'SwatSirenRed';
          sBlue.position.set(-0.28, 2.15, 0.45);
          sRed.position.set(0.28, 2.15, 0.45);
          swatBuilt.add(sBlue, sRed);
          if (swatGuardScene) {
            const driver = normalizeCustomCharScene(swatGuardScene, 1.48);
            driver.position.set(-0.35, 0.45, 0.55);
            swatBuilt.add(driver);
          }
          window._swatVehicleTemplate = swatBuilt;
        }
        // Factory oficial GTA V para viaturas de perseguição LSPD/SWAT (usa gta5_police.glb / gta5_police3.glb + gta5_ped_cop.glb / gta5_ped_swat.glb!)
        window._createGta5PoliceChaser = (useInterceptor) => {
          const wantName = useInterceptor ? 'GTA5_Police3' : 'GTA5_Police';
          let baseTpl = trafficTemplates.find((t) => t.name === wantName)
            || trafficTemplates.find((t) => t.name === 'GTA5_Police' || t.name === 'GTA5_Police3');
          let mesh = null;
          if (baseTpl && baseTpl.mesh) {
            mesh = baseTpl.mesh.clone(true);
          } else if (window._swatVehicleTemplate) {
            mesh = cloneSkinnedObject(window._swatVehicleTemplate);
          }
          if (!mesh) return null;
          const wheels = [];
          mesh.traverse((o) => {
            if (o.isMesh) o.castShadow = false;
            if (o.name === 'TrafficWheel' || /^WHEEL_/i.test(o.name || '')) wheels.push(o);
          });
          // Giroflex LSPD azul/vermelho no teto
          let lightB = mesh.getObjectByName('SwatSirenBlue');
          let lightR = mesh.getObjectByName('SwatSirenRed');
          if (!lightB || !lightR) {
            const sirenGeo = new THREE.BoxGeometry(0.42, 0.14, 0.24);
            lightB = new THREE.Mesh(sirenGeo, new THREE.MeshBasicMaterial({ color: 0x2563eb, fog: false }));
            lightR = new THREE.Mesh(sirenGeo, new THREE.MeshBasicMaterial({ color: 0xef4444, fog: false }));
            lightB.name = 'SwatSirenBlue';
            lightR.name = 'SwatSirenRed';
            lightB.position.set(0.28, 1.56, 0.08);
            lightR.position.set(-0.28, 1.56, 0.08);
            mesh.add(lightB, lightR);
          }
          applyPoliceDecals(mesh);
          // Motorista policial oficial GTA V (gta5_ped_cop / gta5_ped_swat)
          const copPool = citizenTemplates.concat(gangTemplates).filter((t) => t && t.userData && t.userData.isCopNpc);
          if (copPool.length > 0 && !mesh.getObjectByName('Gta5CopDriver')) {
            try {
              const drv = cloneSkinnedObject(copPool[useInterceptor ? (copPool.length - 1) : 0]);
              drv.name = 'Gta5CopDriver';
              drv.scale.setScalar(0.76);
              drv.position.set(0.34, -0.18, -0.05);
              mesh.add(drv);
            } catch (_) {}
          }
          return { grp: mesh, lightB, lightR, wheels };
        };
        // Kit Tático Policial (set_policia.glb) na base PM-BR (sem boneco estático em T)
        if (policeSetScene) {
          const pBox = new THREE.Box3().setFromObject(policeSetScene);
          const pSz = new THREE.Vector3(); pBox.getSize(pSz);
          const pMax = Math.max(pSz.x, pSz.y, pSz.z, 0.01);
          policeSetScene.scale.multiplyScalar(1.35 / pMax);
          const setY = getSafeGroundForSpawn(px - 1.8, pz, groundY);
          policeSetScene.position.set(px - 1.8, setY, pz);
          scene.add(policeSetScene);
        }
      })();

      // McDonald's Drive-Thru real em terreno plano aberto ao lado do meio-fio da Av. Sul (-45, 30)
      (function buildMcDonalds() {
        const mcOx = -45.0, mcOz = 30.0;
        const mcScaleXZ = 1.35, mcScaleY = 1.55;
        loadGLB('models/props/mcdonalds_drivethru.glb').then((mcScene) => {
          const mcY = getSafeGroundForSpawn(-53.3, 30.5, groundY);
          mcScene.position.set(mcOx, mcY, mcOz);
          // Rotaciona 180° para entrada do Drive-Thru e placa McDonald's ficarem voltadas para a Av. Sul (Z=14.5)
          mcScene.rotation.y = Math.PI;
          // Escala real para carros de 2.0m passarem folgados na pista (3.9m largura x 2.53m altura livre sob o toldo)
          mcScene.scale.set(mcScaleXZ, mcScaleY, mcScaleXZ);
          mcScene.traverse((o) => {
            if (o.isMesh) {
              o.castShadow = false;
              o.receiveShadow = true;
              const mats = Array.isArray(o.material) ? o.material : [o.material];
              for (const mat of mats) {
                if (!mat) continue;
                // Corrige Z-sorting bugado do EngadineMaccas.002 (alphaMode BLEND deixava paredes invertidas/transparentes)
                if (mat.transparent) {
                  mat.transparent = false;
                  mat.depthWrite = true;
                  mat.alphaTest = 0.25;
                }
                mat.side = THREE.DoubleSide;
                mat.needsUpdate = true;
              }
            }
          });
          scene.add(mcScene);
          mcScene.updateMatrixWorld(true);
          const mcBox = new THREE.Box3().setFromObject(mcScene);
          // Colisão sólida nas paredes do prédio do McDonald's (deixando o corredor do Drive-Thru em x≈-41 livre!)
          extraSolidBoxes.push({
            minX: mcBox.min.x + 0.35,
            maxX: Math.min(mcBox.max.x - 0.35, -43.3),
            minZ: Math.max(mcBox.min.z + 0.4, 18.2),
            maxZ: mcBox.max.z - 0.4,
            maxY: mcBox.max.y + 0.6
          });
          if (mcBox.max.x > -38.0) {
            extraSolidBoxes.push({
              minX: -38.6,
              maxX: mcBox.max.x - 0.25,
              minZ: mcBox.min.z + 2.2,
              maxZ: mcBox.max.z - 2.2,
              maxY: mcBox.max.y + 0.6
            });
          }
          mcBuildings.push({ mesh: mcScene, x: -53.3, z: 30.5 });
          // Balcão de atendimento a pé (fachada frontal voltada para o meio-fio da avenida)
          const counterPos = new THREE.Vector3(-53.1, getSafeGroundForSpawn(-53.1, 17.2, mcY), 17.2);
          rpProps.push({ type: 'mcdonalds', label: "McDonald's", pos: counterPos, mesh: mcScene });
          // Janela/pista do Drive-Thru (corredor largo de ~3.9m entre os totens de pedido)
          const dtY = getSafeGroundForSpawn(-41.0, 30.0, mcY);
          driveThrus.push({
            pos: new THREE.Vector3(-41.0, dtY, 30.0),
            label: "McDonald's Drive-Thru",
            cooldown: 0
          });
          // Marcação luminosa no chão da pista do Drive-Thru
          const dtRing = new THREE.Mesh(
            new THREE.RingGeometry(1.9, 2.35, 28),
            new THREE.MeshBasicMaterial({ color: 0xffd41f, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false })
          );
          dtRing.rotation.x = -Math.PI / 2;
          dtRing.position.set(-41.0, dtY + 0.09, 30.0);
          scene.add(dtRing);
        }).catch((e) => console.warn("McDonald's GLB indisponível:", e));
      })();

      // Revezamento automático da NPC do Job na PERIFERIA (Portland Norte) entre NPC 1 e NPC 2
      const PERIFERIA_JOB_X = 459.4;
      const PERIFERIA_JOB_Z = -750.0;
      const PERIFERIA_JOB_Y = getSafeGroundForSpawn(PERIFERIA_JOB_X, PERIFERIA_JOB_Z, groundY);
      jobNpcSwapFn = (turn) => {
        if (jobNpcRef) {
          if (jobNpcRef.mesh && jobNpcRef.mesh.parent) jobNpcRef.mesh.parent.remove(jobNpcRef.mesh);
          const idx = npcs.indexOf(jobNpcRef);
          if (idx >= 0) npcs.splice(idx, 1);
          jobNpcRef = null;
        }
        const useDoa = (turn === 2);
        const spawned = spawnNPC(PERIFERIA_JOB_X, PERIFERIA_JOB_Y, PERIFERIA_JOB_Z, true, { doa: useDoa });
        if (spawned) {
          spawned.yaw = Math.PI * 0.5;
          spawned.mesh.rotation.y = spawned.yaw;
        }
      };
      save.jobNpcTurn = (save.jobNpcTurn === 1 ? 2 : 1);
      persistSave();
      jobNpcSwapFn(save.jobNpcTurn);

      // Sincroniza pills do Lobby com o save
      document.querySelectorAll('#car-pills .pill-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.car === (save.starterCar || 'saveiro_brasil'));
      });
      document.querySelectorAll('#paint-swatches .color-swatch').forEach((s) => {
        s.classList.toggle('active', s.dataset.color === (save.paint || '#ffffff'));
      });

      // Spawna apenas o veículo inicial escolhido (sem duplicar vários carros na rua)
      spawnVehicle(starterCarKey, -172.0, getSafeGroundForSpawn(-172.0, -173.0, groundY) + 0.03, -173.0, 0.0);

      // Semáforos nativos do mapa funcionando + Tráfego de veículos + Pedestres nas calçadas
      await setupTrafficLightsAndCrosswalks();
      setupTrafficSystem(sp.x, sp.z);
      (function spawnSidewalkPedestrians(cx, cz) {
        const targetCount = isTvOrLowRam ? 6 : 12;
        let spawned = 0;
        for (let attempt = 0; attempt < 260 && spawned < targetCount; attempt++) {
          const ang = Math.random() * Math.PI * 2;
          const dist = 16 + Math.random() * 145;
          const px = cx + Math.cos(ang) * dist;
          const pz = cz + Math.sin(ang) * dist;
          if (getRoadCellAt(px, pz) !== 2) continue;
          if (isWaterAt(px, pz)) continue;
          const gy = getWalkableGround(px, pz, 2.0) ?? getGroundHeight(px, pz);
          if (gy === null || gy < -10.0 || gy > 40.0) continue;
          const testPos = new THREE.Vector3(px, gy, pz);
          if (resolveMapWallCollision(testPos, 0.75)) continue;
          const ped = spawnNPC(px, gy, pz, false);
          if (ped) spawned++;
        }

        // Bondes de gangue estilo GTA SA andando em grupo (2 a 3 membros juntos) pelas calçadas
        if (gangTemplates.length > 0) {
          const squadCount = isTvOrLowRam ? 1 : 2;
          for (let sq = 0; sq < squadCount; sq++) {
            for (let att = 0; att < 80; att++) {
              const ang = Math.random() * Math.PI * 2;
              const dist = 24 + Math.random() * 115;
              const gx = cx + Math.cos(ang) * dist;
              const gz = cz + Math.sin(ang) * dist;
              if (getRoadCellAt(gx, gz) !== 2 || isWaterAt(gx, gz)) continue;
              const gy = getWalkableGround(gx, gz, 2.0) ?? getGroundHeight(gx, gz);
              if (gy === null || gy < -10.0 || gy > 40.0) continue;
              if (resolveMapWallCollision(new THREE.Vector3(gx, gy, gz), 0.9)) continue;
              const tplLeader = gangTemplates[sq % gangTemplates.length];
              const savedTpl = citizenTemplates;
              citizenTemplates = [tplLeader];
              const leader = spawnNPC(gx, gy, gz, false, { role: 'worker', isGang: true });
              citizenTemplates = savedTpl;
              if (leader) {
                const mates = isTvOrLowRam ? 1 : 2;
                for (let m = 0; m < mates; m++) {
                  const tplMate = gangTemplates[(sq + m + 1) % gangTemplates.length];
                  citizenTemplates = [tplMate];
                  spawnNPC(gx + (m + 1) * 0.85, gy, gz + 0.4, false, {
                    role: 'worker',
                    isGang: true,
                    leader,
                    offset: 0.85 + m * 0.65
                  });
                  citizenTemplates = savedTpl;
                }
                break;
              }
            }
          }
        }
      })(sp.x, sp.z);

      delivery.beacon = createDeliveryBeacon();
      refreshMoneyUI();
      window.BrasilRPBridge = {
        scene,
        camera,
        input,
        player,
        npcs,
        resolveMapWallCollision,
        getWalkableGround,
        getGroundHeight,
        vehicles,
        trafficCars,
        getGroundHeight,
        resolveMapWallCollision,
        exitCar: exitVehicle,
        save,
        persistSave,
        refreshMoneyUI,
        AudioFX,
        vibrate,
        vibrateRumble,
        vibratePreset,
        notifyGta5PedAlert,
        spawnCrashSparksAndDebris,
        deformVehicleMesh,
        applyBulletDamageToVehicle,
        triggerCarExplosion,
        spawnVehicle,
        vehicleTemplates,
        paintVehicle,
        applyVehicleTuning,
        restoreVehiclePartsAndLights,
        spendMoney,
        VEHICLE_PRICES,
        spawnNPC,
        getSafeGroundForSpawn,
        getRoadCellAt,
        getWaterProximity: (wx, wz, wy = 0) => {
          let minD = 45;
          if (isWaterAt(wx, wz)) {
            minD = 0;
          } else {
            const rings = [3, 7, 13, 21, 30, 40];
            const dirs = [[1,0],[-1,0],[0,1],[0,-1],[0.707,0.707],[-0.707,0.707],[0.707,-0.707],[-0.707,-0.707]];
            for (let r = 0; r < rings.length && minD > rings[r]; r++) {
              const rad = rings[r];
              for (let d = 0; d < 8; d++) {
                if (isWaterAt(wx + dirs[d][0] * rad, wz + dirs[d][1] * rad)) {
                  minD = rad;
                  break;
                }
              }
            }
          }
          const hp = Math.max(0, 1.0 - minD / 42.0);
          const altAtten = Math.max(0.05, 1.0 - Math.max(0, wy - 4) / 48.0);
          return hp * hp * hp * altAtten;
        },
        applyEnv,
        roadCells,
        getGameMode: () => gameMode,
        getSoundEnabled: () => soundEnabled,
        showToast,
        setGpsDestination,
        clearGpsDestination,
        selectPlayableCharacter,
        getVehicleSeats,
        localCarToWorld,
        applyDriverPoseBlend,
        animateJobNpcBones,
        getWalkableGround,
        policeStationPos: POLICE_STATION_POS,
        createRemoteCharVisual: (charId) => {
          const cid = (charId && playableCharCache[charId]) ? charId : (playableCharCache.cool_man ? 'cool_man' : Object.keys(playableCharCache)[0]);
          const tpl = cid ? playableCharCache[cid] : null;
          if (!tpl) return null;
          const info = PLAYABLE_CHARS[cid] || PLAYABLE_CHARS.cool_man || { kind: 'custom' };
          const mesh = cloneSkinnedObject(tpl);
          const rigCache = tpl.userData && tpl.userData._cachedRigInit;
          const bones = {};
          const boneInitQ = {};
          const boneWorldInitQ = {};
          mesh.position.set(0, 0, 0);
          mesh.rotation.set(0, 0, 0);
          mesh.visible = true;
          mesh.traverse((c) => {
            if (c.isMesh && c.name && c.name.toLowerCase().includes('icosphere')) c.visible = false;
            if (c.isMesh) { c.frustumCulled = false; c.castShadow = false; }
            if (c.isBone) {
              if (rigCache && rigCache.initQ && rigCache.initQ[c.name]) {
                c.quaternion.copy(rigCache.initQ[c.name]);
              }
              bones[c.name] = c;
              boneInitQ[c.name] = (rigCache && rigCache.initQ && rigCache.initQ[c.name]) ? rigCache.initQ[c.name].clone() : c.quaternion.clone();
              boneWorldInitQ[c.name] = (rigCache && rigCache.worldInitQ && rigCache.worldInitQ[c.name]) ? rigCache.worldInitQ[c.name].clone() : new THREE.Quaternion();
            }
          });
          mesh.updateMatrixWorld(true);

          const isCustomChar = (info.kind === 'custom');
          let customRig = null;
          if (isCustomChar && Object.keys(bones).length > 4) {
            const extraHair = Object.keys(bones).filter((k) => {
              const lk = k.toLowerCase();
              return lk.includes('hair') || lk.includes('cat_ears') || lk.includes('ponytail') || lk.includes('skirt') || lk.includes('ribbon');
            });
            customRig = buildCustomRigMap(bones, info, extraHair);
          }

          return {
            charId: cid,
            mesh,
            bones,
            boneInitQ,
            boneWorldInitQ,
            isCustomChar,
            customRig,
            customRoot: mesh.children[0] || null,
            customBaseY: (tpl.userData && tpl.userData.customBaseY !== undefined) ? tpl.userData.customBaseY : 0,
            hipsInitY: undefined,
            skirtBones: [],
            skirtInfo: {},
            phase: Math.random() * 6.28,
            moveBlend: 0,
            airBlend: 0,
            springPos: 0,
            springVel: 0,
            hairSway: 0,
            hairVel: 0,
            blinkTimer: 2.0,
            grounded: true,
            velY: 0,
            armRestZ: (info.armRestZ !== undefined) ? info.armRestZ : 0.38
          };
        },
        animateRemoteChar: (st, dt, walking, sprinting) => {
          if (!st || !st.bones) return;
          st.sprintBlend = sprinting ? 1.0 : 0.0;
          animateJobNpcBones(st, dt, walking);
        },
        ensureVehicleTemplate: (carType) => ensureVehicleTemplate(carType),
        applyPvpDamage: (dmg, attackerName, attackerId) => {
          if (gameMode !== 'playing') return false;
          const d = Math.max(1, Math.min(50, Number(dmg) || 18));
          if (!isPlayerSlowMoProtected()) {
            player.hp = Math.max(0, (player.hp != null ? player.hp : 100) - d);
          }
          if (ui && ui.hpFill) ui.hpFill.style.width = player.hp + '%';
          try { if (window.BrasilNative && window.BrasilNative.vibrate) window.BrasilNative.vibrate(70); } catch (_) {}
          try { AudioFX.beep(130, 0.09); } catch (_) {}
          if (player.hp <= 0) {
            respawnAtHospital(`Nocauteado por ${attackerName || 'Jogador'}!`);
            return true; // nocauteado
          }
          showToast(`👊 ${attackerName || 'Jogador'} te acertou (-${d} HP)`);
          if (window.BrasilUAL2 && !player.inCar) window.BrasilUAL2.playPlayerAnim('Hit_Knockback', { silent: true });
          return false;
        },
        applyPvpHeal: (amount, healerName) => {
          const h = Math.max(10, Math.min(100, Number(amount) || 50));
          player.hp = Math.min(100, (player.hp != null ? player.hp : 100) + h);
          if (ui && ui.hpFill) ui.hpFill.style.width = player.hp + '%';
          try { AudioFX.coin(); } catch (_) {}
          showToast(`🩹 ${healerName || 'Jogador'} te curou (+${h} HP)!`);
        },
        applyPvpStun: (sec, attackerName) => {
          player.pvpStunUntil = performance.now() + (Math.max(1, Math.min(5, Number(sec) || 3)) * 1000);
          try { if (window.BrasilNative && window.BrasilNative.vibrate) window.BrasilNative.vibrate(180); } catch (_) {}
          try { AudioFX.beep(520, 0.14); } catch (_) {}
          showToast(`⚡ ${attackerName || 'Jogador'} te atingiu com Taser!`);
        },
        setPassengerRide: (active, driverName) => {
          player.ridingRemoteCar = !!active;
          if (active) {
            if (player.inCar) { try { exitVehicle(); } catch (_) {} }
            if (player.mesh) player.mesh.visible = false;
            player.velX = 0; player.velZ = 0; player.velY = 0;
            showToast(`🚗 Você entrou de carona com ${driverName || 'Jogador'}!`);
          } else {
            if (player.mesh) player.mesh.visible = true;
            showToast('🚪 Você desceu da carona.');
          }
        },
        getPlayerTelemetry: () => {
          const curCar = player.inCar || (typeof vehicles !== 'undefined' && Array.isArray(vehicles)
            ? vehicles.find((v) => v && !v.isTraffic && !v.isJobNpcCar && v.mesh && v.mesh.visible)
            : null);
          const xpVal = Number(save && save.xp) || 0;
          const fpsTxt = (typeof el === 'function' && el('fpsVal')) ? parseInt(el('fpsVal').textContent, 10) : 0;
          const mState = (window.BrasilMissions && window.BrasilMissions.getState) ? window.BrasilMissions.getState() : null;
          const inLs = (typeof activeMapMode !== 'undefined' && activeMapMode === 'ls') ||
            (player && player.pos && player.pos.x > 2600);
          return {
            hp: Math.round(Number(player && player.hp != null ? player.hp : 100)),
            armor: Math.round(Number(player && player.armor != null ? player.armor : ((save && save.items && save.items.armor) ? save.items.armor * 50 : 0))),
            wanted: Math.round(Number(player && player.wanted) || 0),
            cash: Math.round(Number(save && save.cash) || 0),
            bank: Math.round(Number(save && save.bank) || 0),
            xp: Math.round(xpVal),
            level: Math.max(1, Math.floor(xpVal / 500) + 1),
            ownedVehicles: Array.isArray(save && save.ownedVehicles) ? save.ownedVehicles.slice() : ['saveiro_brasil', 'car_gol'],
            currentCar: curCar ? (curCar.name || curCar.type || '') : '',
            storyStep: (mState && Number.isFinite(mState.storyIndex)) ? mState.storyIndex : (Number(save && save.storyStep) || 0),
            missionsDone: (mState && Number.isFinite(mState.completedCount)) ? mState.completedCount : (Number(save && save.missionsDone) || 0),
            activeMission: (mState && mState.activeTitle) ? String(mState.activeTitle) : '',
            packagesCount: Array.isArray(save && save.collectedPackages) ? save.collectedPackages.length : 0,
            city: inLs ? 'Los Santos' : 'Liberty City',
            fps: Number.isFinite(fpsTxt) ? fpsTxt : 0,
            gfxQuality: (save && save.gfxQuality) ? String(save.gfxQuality) : 'medium',
            items: (save && save.items) ? Object.assign({}, save.items) : null
          };
        },
        getActivePlayerCar: () => {
          const c = player.inCar || (typeof vehicles !== 'undefined' && Array.isArray(vehicles)
            ? vehicles.find((v) => v && !v.isTraffic && !v.isJobNpcCar && v.mesh && v.mesh.visible)
            : null);
          if (!c) return null;
          const tKey = c.templateKey || c.type || c.key || '';
          const tun = (save && save.tuning && tKey) ? save.tuning[tKey] : null;
          return {
            type: tKey,
            color: (tun && tun.color) ? String(tun.color) : (c.paintColor || ''),
            x: c.pos ? c.pos.x : 0,
            y: c.pos ? c.pos.y : 0,
            z: c.pos ? c.pos.z : 0,
            rotY: c.yaw || 0
          };
        },
        createRemoteCarVisual: (idNum, carType, carColor) => {
          if (!carType || !vehicleTemplates[carType]) return null;
          const tpl = vehicleTemplates[carType];
          const m = tpl.clone(true);
          const wheels = [];
          const hasCustomColor = typeof carColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(carColor);
          m.traverse((c) => {
            if (c.isMesh) {
              c.castShadow = false;
              if (hasCustomColor && c.material) {
                const mats = Array.isArray(c.material) ? c.material : [c.material];
                const newMats = mats.map((mat) => {
                  const mn = (mat && mat.name) ? mat.name : '';
                  if (mn.includes('SaveiroPaintMat') || mn.includes('MustangPaintMat') || mn.includes('CarBody') || mn.includes('Gol_Body_Paint') || mn === 'Paint') {
                    const cl = mat.clone();
                    if (cl.color) cl.color.set(carColor);
                    return cl;
                  }
                  return mat;
                });
                c.material = Array.isArray(c.material) ? newMats : newMats[0];
              }
            }
            if (['WheelFL', 'WheelFR', 'WheelRL', 'WheelRR', 'Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR'].includes(c.name)) {
              wheels.push(c);
            }
          });
          return { mesh: m, wheels, carType, carColor: carColor || '' };
        }
      };

      if (window.BrasilLosSantos && window.BrasilLosSantos.ensureFirstLaunchCache && !isTvOrLowRam) {
        try {
          window.BrasilLosSantos.init({
            scene,
            gltfLoader,
            renderer,
            waterMaterial: waterMat,
            isLowRam: isTvOrLowRam,
            maxAnisotropy: Math.min(16, (renderer.capabilities && renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 8) || 8),
            convertMaterial: convertToFastMapMaterial
          });
          await window.BrasilLosSantos.ensureFirstLaunchCache((msg, pct) => {
            if (ui.loadStatus) ui.loadStatus.textContent = msg;
            if (ui.loadFill) ui.loadFill.style.width = `${pct}%`;
          });
        } catch (e) {}
      }

      ui.loadFill.style.width = '100%';
      ui.loadStatus.textContent = 'Pronto!';
      setTimeout(async () => {
        // Pula o lobby automaticamente após o splash e restaura o último checkpoint!
        const cp = (save && save.checkpoint && Number.isFinite(save.checkpoint.x) && Number.isFinite(save.checkpoint.z))
          ? save.checkpoint
          : null;

        // Oculta o lobby IMEDIATAMENTE antes de qualquer await para nunca piscar/abrir o lobby em LS
        ui.lobby3d.classList.add('hidden');
        if (lobbyGarageDrawer) lobbyGarageDrawer.classList.add('hidden');
        ui.modalOverlay.classList.add('hidden');

        const restoreHeliAtCheckpoint = async (cpObj) => {
          const hy = Number.isFinite(cpObj.y) ? Math.max(2.0, Math.min(1000.0, cpObj.y)) : 35.0;
          const hyaw = Number.isFinite(cpObj.yaw) ? cpObj.yaw : 0;
          let heli = vehicles.find((v) => v && v.isHelicopter);
          if (!heli) {
            await ensureVehicleTemplate('helicopter');
            heli = spawnVehicle('helicopter', cpObj.x, hy, cpObj.z, hyaw);
          } else {
            heli.pos.set(cpObj.x, hy, cpObj.z);
            heli.yaw = hyaw;
          }
          if (!heli) return false;
          heli.vel.set(0, 0, 0);
          heli.velY = 0;
          heli.pitch = 0;
          heli.roll = 0;
          heli.speed = 0;
          heli.grounded = false;
          heli.engineOn = true;
          heli.rotorRpm = 0.95;
          heli.autoHover = true;
          if (heli.mesh) {
            heli.mesh.position.copy(heli.pos);
            heli.mesh.rotation.set(0, heli.yaw, 0);
          }
          player.inCar = heli;
          player.seat = getVehicleSeats(heli)[0];
          player.pos.copy(heli.pos);
          player.yaw = heli.yaw;
          player.velX = 0; player.velZ = 0; player.velY = 0;
          setSpin360Mode(false);
          if (ui.btnSpinPlayer) ui.btnSpinPlayer.classList.add('hidden');
          if (ui.btnFrontCam) ui.btnFrontCam.classList.add('hidden');
          if (ui.footControls) ui.footControls.classList.add('hidden');
          if (ui.carControls) ui.carControls.classList.add('hidden');
          if (ui.heliControls) ui.heliControls.classList.remove('hidden');
          if (ui.heliTelemetryBadge) ui.heliTelemetryBadge.classList.remove('hidden');
          if (ui.speedBox) ui.speedBox.classList.add('hidden');
          if (el('btnHeliLights')) el('btnHeliLights').classList.toggle('on', !!heli.lightsOn);
          if (el('btnHeliHover')) el('btnHeliHover').classList.toggle('on', true);
          return true;
        };

        if (cp && cp.city === 'ls') {
          selectedLobbyCity = 'ls';
          lobbyCityButtons.forEach((b) => b.classList.toggle('active', b.dataset.city === 'ls'));
          if (ui.loadStatus) ui.loadStatus.textContent = 'Carregando última cena (Los Santos)...';
          const okLs = await activateLosSantosMode({ skipTeleport: true, spawnX: cp.x, spawnZ: cp.z });
          if (okLs && window.BrasilLosSantos) {
            if (cp.inCar && cp.carType === 'helicopter') {
              window.BrasilLosSantos.setPlayerAnchor(cp.x, cp.z, true);
              window.BrasilLosSantos.updateStreaming(cp.x, cp.z, true, true);
              if (!(await restoreHeliAtCheckpoint(cp))) {
                const safeY = window.BrasilLosSantos.getGroundHeight(cp.x, cp.z) ?? 31.0;
                player.pos.set(cp.x, safeY + 0.08, cp.z);
              }
            } else if (cp.y < -80.0) {
              // Save antigo dentro da boate removida: reposiciona em rua segura de Los Santos
              const rx = 125.0, rz = 1302.0;
              window.BrasilLosSantos.setPlayerAnchor(rx, rz, true);
              window.BrasilLosSantos.updateStreaming(rx, rz, true);
              const safeY = window.BrasilLosSantos.getGroundHeight(rx, rz) ?? 28.5;
              player.pos.set(rx, safeY + 0.08, rz);
            } else {
              window.BrasilLosSantos.setPlayerAnchor(cp.x, cp.z, true);
              window.BrasilLosSantos.updateStreaming(cp.x, cp.z, true);
              const groundRef = (Number.isFinite(cp.y) && cp.y < 120) ? cp.y : null;
              const safeY = window.BrasilLosSantos.getGroundHeight(cp.x, cp.z, groundRef) ?? window.BrasilLosSantos.getGroundHeight(cp.x, cp.z) ?? 31.0;
              player.pos.set(cp.x, safeY + 0.08, cp.z);
            }
            if (!player.inCar) {
              player.yaw = Number.isFinite(cp.yaw) ? cp.yaw : 0;
              if (vehicles[0]) {
                const carY = (cp.y < -80.0) ? 31.0 : player.pos.y;
                vehicles[0].pos.set(cp.x + 4.5, carY + 0.25, cp.z + 3.5);
                if (vehicles[0].mesh) vehicles[0].mesh.position.copy(vehicles[0].pos);
              }
            }
            reseedLosSantosTraffic(cp.x, cp.z);
          }
        } else if (cp && cp.city === 'lc') {
          selectedLobbyCity = 'lc';
          lobbyCityButtons.forEach((b) => b.classList.toggle('active', b.dataset.city === 'lc'));
          if (cp.inCar && cp.carType === 'helicopter') {
            if (!(await restoreHeliAtCheckpoint(cp))) {
              const safeY = getSafeGroundForSpawn(cp.x, cp.z, 1.0);
              player.pos.set(cp.x, safeY + 0.08, cp.z);
            }
          } else {
            const safeY = getSafeGroundForSpawn(cp.x, cp.z, (Number.isFinite(cp.y) && cp.y < 80) ? cp.y : 1.0);
            player.pos.set(cp.x, safeY + 0.08, cp.z);
            player.yaw = Number.isFinite(cp.yaw) ? cp.yaw : 0;
            if (vehicles[0]) {
              vehicles[0].pos.set(cp.x + 4.5, safeY + 0.25, cp.z + 3.5);
              if (vehicles[0].mesh) vehicles[0].mesh.position.copy(vehicles[0].pos);
            }
          }
          updateChunkStreaming(cp.x, cp.z);
        }

        gameMode = 'playing';
        ui.hud.classList.remove('hidden');
        camFollowInit = false;
        ui.splash.classList.add('hide');
        setTimeout(() => {
          ui.splash.style.display = 'none';
          if (window.BrasilCrashReporter && typeof window.BrasilCrashReporter.ensurePlayerRegistration === 'function') {
            window.BrasilCrashReporter.ensurePlayerRegistration((nick, devId) => {
              showToast(`👤 Bem-vindo, ${nick} #${devId}!`, 2400);
              if (typeof window.BrasilCrashReporter.showWelcomePresentationModal === 'function') {
                window.BrasilCrashReporter.showWelcomePresentationModal(nick, devId, (bonusCash, bonusXp) => {
                  save.cash = (save.cash || 0) + (bonusCash || 25000);
                  save.xp = (save.xp || 0) + (bonusXp || 500);
                  persistSave();
                  if (typeof refreshMoneyUI === 'function') refreshMoneyUI();
                  if (AudioFX && AudioFX.coin) AudioFX.coin();
                  vibrate(45);
                  showToast(`💰 Bônus resgatado: +R$ ${(bonusCash || 25000).toLocaleString('pt-BR')} e +${bonusXp || 500} XP!`, 3600);
                });
              }
            });
          }
        }, 550);
        requestAnimationFrame(loop);
      }, 250);
    } catch (err) {
      ui.loadStatus.textContent = 'Erro: ' + err.message;
      console.error(err);
    }
  }

  let _lastCheckpointSaveMs = 0;
  let _lastCheckpointNetMs = 0;
  function saveCheckpointTick(px, py, pz, forceNet = false) {
    if (!Number.isFinite(px) || !Number.isFinite(pz) || isOutsideIsland(px, pz)) return;
    const aboardNow = (window.BrasilAirplanes && window.BrasilAirplanes.getShuttleState) ? window.BrasilAirplanes.getShuttleState() : null;
    if (aboardNow && aboardNow.aboard) return;
    const now = Date.now();
    if (!forceNet && (now - _lastCheckpointSaveMs) < 3500) return;
    _lastCheckpointSaveMs = now;
    const cp = {
      city: activeMapMode,
      x: Math.round(px * 100) / 100,
      y: Math.round((Number.isFinite(py) ? py : 0) * 100) / 100,
      z: Math.round(pz * 100) / 100,
      yaw: Math.round((player.inCar ? player.inCar.yaw : player.yaw) * 1000) / 1000,
      inCar: !!player.inCar,
      carType: player.inCar ? (player.inCar.type || '') : '',
      updatedAt: now
    };
    save.checkpoint = cp;
    persistSave();

    if (forceNet || (now - _lastCheckpointNetMs) >= 12000) {
      _lastCheckpointNetMs = now;
      try {
        const devId = (window.BrasilTelemetry && window.BrasilTelemetry.getDeviceId)
          ? window.BrasilTelemetry.getDeviceId()
          : (localStorage.getItem('brasilrp_device_id') || '');
        const payload = JSON.stringify({ ...cp, deviceId: devId });
        const url = 'https://brasilrp-server.onrender.com/api/checkpoint';
        if (forceNet && navigator.sendBeacon) {
          navigator.sendBeacon(url, new Blob([payload], { type: 'application/json' }));
        } else {
          fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload }).catch(() => {});
        }
      } catch (e) {}
    }
  }
  window.addEventListener('pagehide', () => {
    if (gameMode === 'playing') {
      const aboardNow = (window.BrasilAirplanes && window.BrasilAirplanes.getShuttleState) ? window.BrasilAirplanes.getShuttleState() : null;
      if (aboardNow && aboardNow.aboard) return;
      const p = player.inCar ? player.inCar.pos : player.pos;
      saveCheckpointTick(p.x, p.y, p.z, true);
    }
  });

  let _adiosNearBtn = null;
  function setAdiosNearButtonVisible(vis, city) {
    if (!vis) {
      if (_adiosNearBtn) _adiosNearBtn.style.display = 'none';
      return;
    }
    if (!_adiosNearBtn) {
      _adiosNearBtn = document.createElement('button');
      _adiosNearBtn.id = 'btnAdiosNearPrompt';
      _adiosNearBtn.style.cssText = 'position:fixed;left:50%;bottom:96px;transform:translateX(-50%);z-index:10040;padding:11px 18px;border-radius:14px;border:2px solid #facc15;background:rgba(15,23,42,0.92);color:#facc15;font-weight:800;font-size:13px;box-shadow:0 8px 24px rgba(0,0,0,0.55);backdrop-filter:blur(6px);cursor:pointer;white-space:nowrap;';
      document.body.appendChild(_adiosNearBtn);
      _adiosNearBtn.onclick = () => {
        if (activeMapMode === 'ls') {
          openAdiosTicketPopup();
        } else if (window.BrasilAirplanes && window.BrasilAirplanes.confirmShuttleBoard) {
          window.BrasilAirplanes.confirmShuttleBoard(getShuttleFlightCallbacks());
        }
      };
    }
    if (city === 'ls') {
      _adiosNearBtn.style.borderColor = '#facc15';
      _adiosNearBtn.style.color = '#facc15';
      _adiosNearBtn.textContent = '✈️ Comprar Passagem Adios Airlines → LC (R$ 1.500)';
    } else {
      _adiosNearBtn.style.borderColor = '#38bdf8';
      _adiosNearBtn.style.color = '#38bdf8';
      _adiosNearBtn.textContent = '✈️ Embarcar no Voo GOL → Los Santos';
    }
    _adiosNearBtn.style.display = 'block';
  }

  let _adiosTicketModal = null;
  function openAdiosTicketPopup() {
    if (_adiosTicketModal && _adiosTicketModal.style.display === 'flex') return;
    if (!_adiosTicketModal) {
      _adiosTicketModal = document.createElement('div');
      _adiosTicketModal.id = 'adios-ticket-modal';
      _adiosTicketModal.style.cssText = 'position:fixed;inset:0;z-index:10050;display:none;align-items:center;justify-content:center;background:rgba(2,6,23,0.72);backdrop-filter:blur(6px);padding:16px;';
      _adiosTicketModal.innerHTML = `
        <div style="width:min(360px,92vw);background:linear-gradient(160deg,#0f172a,#1e293b);border:2px solid #facc15;border-radius:16px;padding:18px 20px;color:#f8fafc;box-shadow:0 18px 48px rgba(0,0,0,0.65);font-family:inherit;">
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;">
            <span style="font-size:24px;">✈️</span>
            <div>
              <div style="font-size:16px;font-weight:800;color:#facc15;letter-spacing:0.5px;">ADIOS AIRLINES</div>
              <div style="font-size:12px;color:#cbd5e1;">Voo Direto: Los Santos → Liberty City</div>
            </div>
          </div>
          <div style="background:rgba(15,23,42,0.7);border:1px solid rgba(250,204,21,0.35);border-radius:10px;padding:10px 12px;margin:10px 0 14px;font-size:13px;line-height:1.45;">
            <div>• Taxia até a pista de voo de Los Santos</div>
            <div>• Sobrevoa até Liberty City com câmera livre 360°</div>
            <div style="margin-top:6px;font-weight:700;color:#4ade80;">Valor da passagem: R$ 1.500</div>
          </div>
          <div style="display:flex;gap:10px;">
            <button id="btnAdiosCancel" style="flex:1;padding:10px 12px;border-radius:10px;border:1px solid #475569;background:#1e293b;color:#e2e8f0;font-weight:700;cursor:pointer;">Cancelar</button>
            <button id="btnAdiosBuy" style="flex:1.4;padding:10px 12px;border-radius:10px;border:none;background:linear-gradient(135deg,#facc15,#eab308);color:#0f172a;font-weight:800;cursor:pointer;">Pagar R$ 1.500</button>
          </div>
        </div>`;
      document.body.appendChild(_adiosTicketModal);
      _adiosTicketModal.querySelector('#btnAdiosCancel').onclick = () => {
        _adiosTicketModal.style.display = 'none';
        if (window.BrasilAirplanes && window.BrasilAirplanes.cancelShuttlePrompt) {
          window.BrasilAirplanes.cancelShuttlePrompt();
        }
      };
      _adiosTicketModal.querySelector('#btnAdiosBuy').onclick = () => {
        const price = 1500;
        if ((save.cash || 0) < price) {
          AudioFX.beep(240, 0.14, 'sawtooth', 0.14);
          showToast('❌ Saldo insuficiente! Passagem custa R$ 1.500.', 2800);
          return;
        }
        save.cash -= price;
        persistSave();
        if (typeof updateHud === 'function') updateHud();
        _adiosTicketModal.style.display = 'none';
        if (window.BrasilAirplanes && window.BrasilAirplanes.confirmShuttleBoard) {
          window.BrasilAirplanes.confirmShuttleBoard(getShuttleFlightCallbacks());
        }
      };
    }
    _adiosTicketModal.style.display = 'flex';
  }

  let _shuttleCbCache = null;
  function getShuttleFlightCallbacks() {
    if (_shuttleCbCache) return _shuttleCbCache;
    _shuttleCbCache = {
      onNearBoardZone: (near, city) => {
        setAdiosNearButtonVisible(near, city);
      },
      onRequestTicket: () => {
        setAdiosNearButtonVisible(false, 'ls');
        openAdiosTicketPopup();
      },
      onBoard: (_sh, fromCity) => {
        setAdiosNearButtonVisible(false, fromCity);
        if (player.inCar) {
          player.inCar.driver = null;
          player.inCar = null;
          player.seat = null;
          if (ui.carControls) ui.carControls.classList.add('hidden');
          if (ui.heliControls) ui.heliControls.classList.add('hidden');
          if (ui.heliTelemetryBadge) ui.heliTelemetryBadge.classList.add('hidden');
          if (ui.footControls) ui.footControls.classList.remove('hidden');
        }
        if (player.mesh) player.mesh.visible = false;
        player.velX = 0; player.velZ = 0; player.velY = 0;
        AudioFX.beep(880, 0.12, 'triangle', 0.15);
        showToast(
          fromCity === 'lc'
            ? '✈️ Decolando de Liberty City para Los Santos! (Gire a câmera 360°)'
            : '✈️ Passagem paga! Adios Airlines taxiando até a pista... (Câmera livre 360°)',
          4200
        );
      },
      onFlightTick: (sh) => {
        player.pos.copy(sh.pos);
        if (player.mesh) player.mesh.visible = false;
      },
      onSwitchCity: async (toCity) => {
        selectedLobbyCity = toCity;
        _lsFastFlyingLatch = false;
        lobbyCityButtons.forEach((b) => b.classList.toggle('active', b.dataset.city === toCity));
        if (toCity === 'ls') {
          await activateLosSantosMode({ skipTeleport: true });
          // Pré-carrega imediatamente as texturas HD da Pista 12L/30R e terminais do Aeroporto LSIA!
          if (window.BrasilLosSantos) {
            window.BrasilLosSantos.setPlayerAnchor(-1355.0, 3140.0, true);
            window.BrasilLosSantos.updateStreaming(-1355.0, 3140.0, true, false);
          }
        } else {
          activateLibertyCityMode({ skipTeleport: true });
        }
      },
      onDisembark: (exitPos, toCity) => {
        _lsFastFlyingLatch = false;
        player.pos.set(exitPos.x, exitPos.y + 0.15, exitPos.z);
        player.velX = 0; player.velZ = 0; player.velY = 0;
        if (player.mesh) {
          player.mesh.position.copy(player.pos);
          player.mesh.visible = true;
        }
        if (toCity === 'ls' && window.BrasilLosSantos) {
          window.BrasilLosSantos.setPlayerAnchor(exitPos.x, exitPos.z, true);
          window.BrasilLosSantos.updateStreaming(exitPos.x, exitPos.z, true, false);
          reseedLosSantosTraffic(exitPos.x, exitPos.z);
        } else {
          updateChunkStreaming(exitPos.x, exitPos.z);
        }
        if (vehicles[0]) {
          vehicles[0].pos.set(exitPos.x + 6.0, exitPos.y + 0.25, exitPos.z + 4.0);
          vehicles[0].vel.set(0, 0, 0);
          vehicles[0].speed = 0;
          if (vehicles[0].mesh) vehicles[0].mesh.position.copy(vehicles[0].pos);
        }
        camFollowInit = false;
        AudioFX.beep(660, 0.12, 'triangle', 0.14);
        showToast(toCity === 'ls' ? '🛬 Bem-vindo a Los Santos! Desembarcou no LSIA.' : '🛬 Bem-vindo a Liberty City! Voo Adios Airlines concluído.', 3800);
      }
    };
    return _shuttleCbCache;
  }

  let lastTime = performance.now();
  let streamTimer = 0;
  let fpsCount = 0;
  let fpsLastNow = lastTime;
  let _lastFrameCpuMs = 0;
  let _lastFrameRndMs = 0;
  let lobbyAngle = 0;

  let minimapTimer = 0;
  let shadowFrameSkip = 0;
  let _lastShadowX = 1e9, _lastShadowZ = 1e9, _lastShadowMs = 0;
  let _smoothDt = 0.01667;
  const _springOut = { val: 0, vel: 0 };
  function expFactor(rate, dt) {
    return 1.0 - Math.exp(-rate * dt);
  }
  function stepSpring(val, vel, target, stiffness, damping, dt, minV, maxV) {
    const safeDt = Math.min(0.05, Math.max(0.0001, dt));
    const subSteps = safeDt > 0.012 ? Math.min(4, Math.ceil(safeDt / 0.012)) : 1;
    const h = safeDt / subSteps;
    const dampMul = Math.exp(-damping * h);
    let x = val || 0;
    let v = vel || 0;
    for (let i = 0; i < subSteps; i++) {
      v = (v + (target - x) * stiffness * h) * dampMul;
      x += v * h;
    }
    if (minV !== undefined && x < minV) { x = minV; if (v < 0) v = 0; }
    if (maxV !== undefined && x > maxV) { x = maxV; if (v > 0) v = 0; }
    if (Math.abs(target - x) < 1e-4 && Math.abs(v) < 1e-3) { x = target; v = 0; }
    _springOut.val = x;
    _springOut.vel = v;
    return _springOut;
  }
  function loop(now) {
    requestAnimationFrame(loop);
    if (_vsyncLastNow > 0) {
      const vsDelta = now - _vsyncLastNow;
      if (vsDelta >= 3.0 && vsDelta <= 45.0) {
        _vsyncEmaMs = _vsyncEmaMs * 0.9 + vsDelta * 0.1;
        _measuredDisplayHz = Math.max(30, Math.min(240, Math.round(1000 / _vsyncEmaMs)));
      }
    }
    _vsyncLastNow = now;
    const rawElapsed = now - lastTime;
    if (targetFrameMs > 0 && targetFps < (_measuredDisplayHz - 2)) {
      const tol = Math.min(targetFrameMs * 0.45, Math.max(2.0, _vsyncEmaMs * 0.5));
      if (now < _nextFrameAt - tol) return;
      _nextFrameAt += targetFrameMs;
      if (now - _nextFrameAt > targetFrameMs * 2) _nextFrameAt = now + targetFrameMs;
    } else {
      _nextFrameAt = now;
    }
    const _frameCpuT0 = performance.now();
    const rawDt = Math.min(0.045, Math.max(0.002, rawElapsed / 1000));
    // Suavização leve de dt absorve micro-spikes de GC/shadow sem criar atraso nem trepidação
    _smoothDt = (Math.abs(rawDt - _smoothDt) > 0.022) ? rawDt : (_smoothDt * 0.72 + rawDt * 0.28);
    const _gtaTimeScale = (typeof window._gta5TimeScale === 'number' && window._gta5TimeScale > 0.05 && window._gta5TimeScale <= 2.0) ? window._gta5TimeScale : 1.0;
    const dt = _smoothDt * _gtaTimeScale;
    lastTime = now;
    if (renderer.shadowMap.enabled) {
      const spF = player.inCar ? player.inCar.pos : player.pos;
      const isMovingNow = player.inCar ? (Math.abs(player.inCar.speed || 0) > 0.25) : (Math.hypot(player.velX || 0, player.velZ || 0) > 0.25);
      if (isMovingNow) {
        // Quando carro ou jogador está em movimento, atualiza sombra todo frame (zero travamento/pulos!)
        renderer.shadowMap.needsUpdate = true;
        _lastShadowX = spF.x;
        _lastShadowZ = spF.z;
        _lastShadowMs = now;
      } else {
        const baseRate = Math.max(2, save.shadowThrottle || 3);
        shadowFrameSkip = (shadowFrameSkip + 1) % baseRate;
        if (shadowFrameSkip === 0) {
          const movedSq = (spF.x - _lastShadowX) * (spF.x - _lastShadowX) + (spF.z - _lastShadowZ) * (spF.z - _lastShadowZ);
          if (movedSq > 0.04 || (now - _lastShadowMs) > 220) {
            renderer.shadowMap.needsUpdate = true;
            _lastShadowX = spF.x;
            _lastShadowZ = spF.z;
            _lastShadowMs = now;
          }
        }
      }
    }
    if (oceanWarnCooldown > 0) oceanWarnCooldown -= dt;
    pollGamepad(dt);
    if (window.BrasilAudio && window.BrasilAudio.tick) try { window.BrasilAudio.tick(dt); } catch (e) {}
    if (window.BrasilMP && window.BrasilMP.tick) try { window.BrasilMP.tick(dt); } catch (e) {}
    if (window.BrasilPolice && window.BrasilPolice.tick) try { window.BrasilPolice.tick(dt); } catch (e) {}

    fpsCount++;
    const fpsElapsedMs = now - fpsLastNow;
    if (fpsElapsedMs >= 500) {
      const realFps = Math.round((fpsCount * 1000) / fpsElapsedMs);
      if (save.debugHud && ui.fpsText) {
        const dc = renderer.info && renderer.info.render ? renderer.info.render.calls : 0;
        const trisK = renderer.info && renderer.info.render ? Math.round((renderer.info.render.triangles || 0) / 1000) : 0;
        const cpuS = Math.round(_lastFrameCpuMs || 0);
        const rndS = Math.round(_lastFrameRndMs || 0);
        ui.fpsText.textContent = `${realFps} FPS • ${dc} DC • ${trisK}kΔ • ${cpuS}+${rndS}ms`;
      }
      fpsCount = 0;
      fpsLastNow = now;
    }

    if (activeMapMode === 'ls' && window.BrasilLosSantos && window.BrasilLosSantos.setPlayerAnchor) {
      const anchorP = player.inCar ? player.inCar.pos : player.pos;
      const heliMoving = Boolean(
        player.inCar &&
        player.inCar.isHelicopter &&
        !player.inCar.grounded &&
        !(player.inCar.autopilot && anchorP.y < 340) &&
        _lsFastFlyingLatch
      );
      // A pé NUNCA entra em modo aéreo (montanhas de LS chegam a 800m de altitude!)
      const isAerialNow = heliMoving;
      try {
        window.BrasilLosSantos.setPlayerAnchor(anchorP.x, anchorP.z, false, isAerialNow);
      } catch (e) {}
      if (window.BrasilLosSantos.tickPortals) {
        try {
          window.BrasilLosSantos.tickPortals(dt, anchorP, async (dest, name, isEnter, customInterior) => {
            if (isEnter && customInterior && GTAV_INTERIORS[customInterior]) {
              enterGta5Interior(customInterior);
              return;
            }
            player.pos.set(dest.x, dest.y + 0.08, dest.z);
            player.velX = 0; player.velZ = 0; player.velY = 0;
            camFollowInit = false;
            AudioFX.beep(isEnter ? 880 : 620, 0.09, 'triangle', 0.12);
            showToast((isEnter ? '🚪 Entrou: ' : '🚶 Saiu: ') + name, 2200);
          }, !player.inCar);
        } catch (e) {}
      }
    }

    stepChunkWarmups();
    updateDestructibleProps(dt);
    updateExplosions(dt);
    streamTimer += dt;
    if (streamTimer > 0.16) {
      streamTimer = 0;
      initGoldenGateBridge();
      checkSeamlessFlightCitySwitch();
      if (activeMapMode === 'ls' && !_lsRichCarsSpawned && !_lsRichCarsSpawning) {
        spawnLsRichNeighborhoodApexCars();
      }
      const px = player.inCar ? player.inCar.pos.x : player.pos.x;
      const pz = player.inCar ? player.inCar.pos.z : player.pos.z;
      updateChunkStreaming(px, pz);
      const aboardNow = (window.BrasilAirplanes && window.BrasilAirplanes.getShuttleState) ? window.BrasilAirplanes.getShuttleState() : null;
      if (gameMode === 'playing' && !(aboardNow && aboardNow.aboard)) {
        saveCheckpointTick(px, player.inCar ? player.inCar.pos.y : player.pos.y, pz);
      }
      for (const mb of mcBuildings) {
        mb.mesh.visible = ((mb.x - px) ** 2 + (mb.z - pz) ** 2) < (240 * 240);
      }
      if (jobNpcSwapFn && gameMode === 'playing') {
        const npcBusy = jobNpcRef && (jobNpcRef.followingPlayer || jobNpcRef.summoned || jobNpcRef.inCar || jobNpcRef.carTarget);
        if (!npcBusy) {
          jobNpcShiftTimer += 0.45;
          if (jobNpcShiftTimer >= 75 && jobNpcRef && Math.hypot(px - jobNpcRef.homePos.x, pz - jobNpcRef.homePos.z) > 22) {
            jobNpcShiftTimer = 0;
            save.jobNpcTurn = (save.jobNpcTurn === 1 ? 2 : 1);
            persistSave();
            jobNpcSwapFn(save.jobNpcTurn);
          }
        }
      }
    }

    if (gameMode === 'lobby') {
      if (camTouchId === null) lobbyAngle += dt * 0.18;
      const focus = vehicles[0] ? vehicles[0].pos : player.pos;
      const yaw = lobbyAngle + input.camYaw;
      const lDist = Math.max(2.6, 4.8 + input.camZoomOffset);
      camera.position.set(
        focus.x + Math.sin(yaw) * lDist,
        focus.y + 1.65 + input.camPitch * 1.2,
        focus.z + Math.cos(yaw) * lDist
      );
      camera.lookAt(focus.x, focus.y + 0.95, focus.z);
      if (player.mesh && !player.inCar) {
        player.mesh.visible = true;
        player.mesh.position.set(focus.x - 1.75, focus.y, focus.z + 0.85);
        player.mesh.rotation.y = 0.35;
        if (player.isMixamoAnim && player.mixer) {
          player.mixer.update(dt);
          updateMixamoFaceAndHairPhysics(player, dt, 0);
        } else if (player.isCustomChar && !player.ual2Clip && window.BrasilMixamo && window.BrasilMixamo.isReady()) {
          window.BrasilMixamo.updatePlayer(player, dt, { forceIdle: true });
        } else {
          animateJobNpcBones(player, dt, false);
        }
      }
      try { updateNPCs(dt); } catch (e) { console.error('lobby updateNPCs:', e); }
      try { updateTraffic(dt); } catch (e) { console.error('lobby updateTraffic:', e); }
      try { updateTrafficLights(dt); } catch (e) {}
      try { updateVehiclesVisuals(dt); } catch (e) {}
      renderer.render(scene, camera);
      return;
    }

    if (isPaused) {
      renderer.render(scene, camera);
      return;
    }

    let jx = input.joyX + (padState.active ? padState.joyX : 0);
    let jy = input.joyY + (padState.active ? padState.joyY : 0);
    if (keys['KeyA']) jx -= 1;
    if (keys['KeyD']) jx += 1;
    if (keys['KeyW']) jy -= 1;
    if (keys['KeyS']) jy += 1;

    updateDayNightCycle(dt);
    if (bustAnim.active) {
      updateSwatBustSequence(dt);
      try { updateTraffic(dt); } catch (e) {}
      try { updateTrafficLights(dt); } catch (e) {}
      if (window.BrasilAirplanes && window.BrasilAirplanes.update) try { window.BrasilAirplanes.update(dt); } catch (e) {}
    if (window.BrasilAirplanes && window.BrasilAirplanes.tickShuttle) {
      try {
        window.BrasilAirplanes.tickShuttle(dt, activeMapMode, player.pos, !!player.inCar, getShuttleFlightCallbacks());
      } catch (e) {}
    }
      renderer.render(scene, camera);
      return;
    }
    // Failsafe anti-trava: se carAccessAnim passar do tempo limite ou ficar sem veículo, libera controles imediatamente
    if (carAccessAnim.active && (!carAccessAnim.car || carAccessAnim.t > (carAccessAnim.dur || 1.1) + 0.6)) {
      carAccessAnim.active = false;
      carAccessAnim.car = null;
    }
    const lockFootForAnim = carAccessAnim.active && carAccessAnim.mode === 'exit' && (carAccessAnim.t / carAccessAnim.dur) < 0.72;
    const lockDriveForAnim = carAccessAnim.active && carAccessAnim.mode === 'enter' && (carAccessAnim.t / carAccessAnim.dur) < 0.78;
    const inMutual = updateMutualJobAnimation(dt);
    const shuttleSt = (window.BrasilAirplanes && window.BrasilAirplanes.getShuttleState) ? window.BrasilAirplanes.getShuttleState() : null;
    const isAboardShuttle = !!(shuttleSt && shuttleSt.aboard);

    try {
      if (!player.inCar) {
        if (!lockFootForAnim && !inMutual && !isAboardShuttle) updatePlayer(dt, jx, jy);
      } else if (!lockDriveForAnim && (!player.seat || player.seat.id === 'driver')) {
        if (player.inCar.isHelicopter) updateHelicopterPhysics(dt);
        else updateDrivingApex(dt);
      } else {
        if (!player.seat || player.seat.id === 'driver') {
          player.inCar.vel.multiplyScalar(0.85);
          player.inCar.speed *= 0.85;
        } else {
          AudioFX.updateEngine(false, 0);
        }
        player.pos.copy(player.inCar.pos);
      }
    } catch (e) { console.error('player/vehicle tick error:', e); }

    // Blindagem anti-NaN na posição do jogador (impede congelamento da câmera/mapa)
    if (!Number.isFinite(player.pos.x) || !Number.isFinite(player.pos.y) || !Number.isFinite(player.pos.z)) {
      player.pos.set(0, 32, 0);
      player.velX = 0; player.velZ = 0; player.velY = 0;
      camFollowInit = false;
    }

    try { updateNPCs(dt); } catch (e) {}
    try { updateChopCompanion(dt); } catch (e) {}
    try { syncPlayerMotoHelmet(); } catch (e) {}
    try { updateTraffic(dt); } catch (e) {}
    try { updateTrafficLights(dt); } catch (e) {}
    // Atualiza gravidade/suspensão/matrizes dos veículos ANTES de posicionar o motorista no banco (evita personagem sair do carro em quedas altas!)
    try { updateVehiclesVisuals(dt); } catch (e) {}
    try { updateCarAccessAndDriver(dt); } catch (e) {}
    try { updatePunchFx(dt); } catch (e) {}
    try { updateGpsRoadIndicators(); } catch (e) {}
    try { updateSmoke(dt); } catch (e) {}
    try { updateWaterWaves(now * 0.001, dt); } catch (e) {}
    if (activeMapMode === 'ls' && window.BrasilLosSantos && window.BrasilLosSantos.tickWater) {
      try { window.BrasilLosSantos.tickWater(now * 0.001); } catch (e) {}
    }
    if (!window._gta5CameraOverride) {
      try { updateCamera(dt); } catch (e) { console.error('updateCamera error:', e); }
    }
    if (window.BrasilGTA5Mechanics && window.BrasilGTA5Mechanics.tick) {
      try { window.BrasilGTA5Mechanics.tick(dt, _smoothDt); } catch (e) {}
    }
    if (window.BrasilAliveEvents && window.BrasilAliveEvents.tick) {
      try { window.BrasilAliveEvents.tick(dt); } catch (e) {}
    }
    try { updateDelivery(dt); } catch (e) {}
    if (window.BrasilMissions && window.BrasilMissions.tick) try { window.BrasilMissions.tick(dt); } catch (e) {}
    try { updateMissionGivers(dt); } catch (e) {}
    if (window.BrasilWorldContent && window.BrasilWorldContent.tick) try { window.BrasilWorldContent.tick(dt); } catch (e) {}
    if (window.BrasilAirplanes && window.BrasilAirplanes.update) try { window.BrasilAirplanes.update(dt); } catch (e) {}
    if (window.BrasilAirplanes && window.BrasilAirplanes.tickShuttle) {
      try {
        window.BrasilAirplanes.tickShuttle(dt, activeMapMode, player.pos, !!player.inCar, getShuttleFlightCallbacks());
      } catch (e) {}
    }
    try { updateWanted(dt); } catch (e) {}
    minimapTimer += dt;
    if (minimapTimer >= 0.066) {
      minimapTimer = 0;
      try { drawMinimap(); } catch (e) {}
    }

    // Atualiza sombra solar real acompanhando a posição do Sol (ou Lua à noite) no céu!
    const spFocus = player.inCar ? player.inCar.pos : player.pos;
    // Texel snapping da câmera de sombra + acompanha altura real Y (elimina cintilação/shimmering em morros e carros!)
    const shadowTexelWorld = 84.0 / Math.max(512, sunLight.shadow.mapSize.width || 1024);
    const snapX = Math.round(spFocus.x / shadowTexelWorld) * shadowTexelWorld;
    const snapY = Math.round((spFocus.y || 0) / shadowTexelWorld) * shadowTexelWorld;
    const snapZ = Math.round(spFocus.z / shadowTexelWorld) * shadowTexelWorld;
    if (skyVisuals && skyVisuals.sunDir) {
      const sd = skyVisuals.sunDir;
      const isNightLight = sd.y < 0.08;
      const lx = isNightLight ? -sd.x : sd.x;
      const ly = Math.max(0.22, isNightLight ? -sd.y : sd.y);
      const lz = isNightLight ? -sd.z : sd.z;
      sunLight.position.set(snapX + lx * 95, snapY + Math.max(28, ly * 95), snapZ + lz * 95);
    } else {
      sunLight.position.set(snapX + 48, snapY + 78, snapZ + 32);
    }
    sunLight.target.position.set(snapX, snapY, snapZ);
    sunLight.target.updateMatrixWorld();

    // Integração em tempo real: Ragdoll/Suspensão, IK, IA Yuka, BVH Anti-Clipping, InstancedMesh2 e PostFX
    if (window.BrasilPhysics) {
      try {
        window.BrasilPhysics.updateRagdolls(dt, getWalkableGround);
        if (player.inCar) {
          window.BrasilPhysics.updateVehicleSuspension(player.inCar, dt, getWalkableGround);
        } else {
          // Atualiza suspensão e inclinação real de pneu murcho/balanço de tiros nos carros próximos mesmo a pé!
          for (let vi = 0; vi < vehicles.length; vi++) {
            const vc = vehicles[vi];
            if (!vc || !vc.mesh || !vc.mesh.visible || vc.isHelicopter) continue;
            if ((vc._flatTires || Math.abs(vc._suspRollVel || 0) > 0.02 || Math.abs(vc._suspPitchVel || 0) > 0.02) &&
                vc.pos.distanceTo(player.pos) < 48) {
              window.BrasilPhysics.updateVehicleSuspension(vc, dt, getWalkableGround);
            }
          }
        }
      } catch (_) {}
    }
    if (window.BrasilIK) {
      try {
        if (player.inCar) {
          window.BrasilIK.applySteeringIK(player, player.inCar.steerAngle || 0, dt);
        } else {
          window.BrasilIK.applyFootIK(player, dt, getWalkableGround);
          window.BrasilIK.applyAimIK(player, input ? input.camPitch : 0, Boolean(player.aiming || player.weaponAimTimer > 0), dt);
        }
      } catch (_) {}
    }
    if (window.BrasilAI) {
      try {
        window.BrasilAI.updateTargetPlayer(player.pos.x, player.pos.y, player.pos.z, player.velX || 0, player.velZ || 0);
      } catch (_) {}
    }
    if (window.BrasilInstanced2) {
      try {
        if (!window._brpSceneScanTimer) window._brpSceneScanTimer = 0;
        window._brpSceneScanTimer += dt;
        if (window._brpSceneScanTimer >= 3.0) {
          window._brpSceneScanTimer = 0;
          window.BrasilInstanced2.scanSceneForInstancedMeshes(scene);
          if (window.BrasilBVH && window.BrasilBVH.isEnabled()) {
            // Registra chunks de mapa/prédios recém-carregados no BVH
            if (window.BrasilLosSantos && window.BrasilLosSantos.getWorldGroup) {
              const wg = window.BrasilLosSantos.getWorldGroup();
              if (wg) window.BrasilBVH.registerCollider(wg);
            }
          }
        }
        window.BrasilInstanced2.updateAll(camera);
      } catch (_) {}
    }
    if (window.BrasilBVH && !window._gta5CameraOverride && !player.firstPersonFoot && !player.firstPersonCar) {
      try {
        const focusEnt = player.inCar ? player.inCar.pos : player.pos;
        if (focusEnt) {
          if (!window._brpCamPivotTmp) window._brpCamPivotTmp = new THREE.Vector3();
          if (!window._brpCamSafeTmp) window._brpCamSafeTmp = new THREE.Vector3();
          window._brpCamPivotTmp.set(focusEnt.x, focusEnt.y + (player.inCar ? 1.35 : 1.48), focusEnt.z);
          if (window.BrasilBVH.resolveCameraAntiClip(window._brpCamPivotTmp, camera.position, window._brpCamSafeTmp, dt, 0.35)) {
            camera.position.copy(window._brpCamSafeTmp);
          }
        }
      } catch (_) {}
    }

    const _rndT0 = performance.now();
    _lastFrameCpuMs = _rndT0 - _frameCpuT0;
    if (window.BrasilPostFX) {
      if (!window._brpPostFxBooted) {
        window._brpPostFxBooted = true;
        window.BrasilPostFX.init(renderer, scene, camera, currentGfxQuality);
      }
      window.BrasilPostFX.render(dt);
    } else {
      renderer.render(scene, camera);
    }
    _lastFrameRndMs = performance.now() - _rndT0;
  }

  function smoothStep01(a, b, x) {
    const t = Math.max(0, Math.min(1, (x - a) / Math.max(1e-5, b - a)));
    return t * t * (3 - 2 * t);
  }

  function lerpAngleRad(a, b, t) {
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return a + d * t;
  }

  function applyDriverPoseBlend(sitBlend, duckBlend, reachHandle, pullDoor, sideSign, steerAngle, targetEnt = player) {
    const s = Math.max(0, Math.min(1, sitBlend));
    const st = (steerAngle || 0) * 0.45 * s;
    const duck = duckBlend * 0.36;
    const doorLeftArm = sideSign > 0; // LHD (+X) usa braço esquerdo para puxar a porta; RHD (-X) usa direito
    const reachL = doorLeftArm ? (reachHandle * 1.10 + pullDoor * 0.95) : 0;
    const reachR = !doorLeftArm ? (reachHandle * 1.10 + pullDoor * 0.95) : 0;
    const pullSpreadL = doorLeftArm ? (pullDoor * 1.15 + reachHandle * 0.35) : 0;
    const pullSpreadR = !doorLeftArm ? (pullDoor * 1.15 + reachHandle * 0.35) : 0;
    const torsoTurnDoor = (pullDoor * 0.28 + reachHandle * 0.16) * sideSign;

    if (targetEnt.isDoa && targetEnt.bones && targetEnt.bones['pelvis_07']) {
      setBoneWorldDelta(targetEnt, 'spine_upper_025', duck, 0, 0);
      setBoneWorldDelta(targetEnt, 'leg_left_thigh_08', -1.46 * s, 0, -0.18);
      setBoneWorldDelta(targetEnt, 'leg_right_thigh_015', -1.46 * s, 0, 0.18);
      setBoneWorldDelta(targetEnt, 'leg_left_knee_09', 1.48 * s, 0, 0);
      setBoneWorldDelta(targetEnt, 'leg_right_knee_016', 1.48 * s, 0, 0);
      setBoneWorldDelta(targetEnt, 'arm_left_shoulder_2_0266', (-0.88 + st) * s - reachL, 0, -0.52 - pullSpreadL);
      setBoneWorldDelta(targetEnt, 'arm_right_shoulder_2_0292', (-0.88 - st) * s - reachR, 0, 0.52 + pullSpreadR);
      setBoneWorldDelta(targetEnt, 'arm_left_elbow_0267', -0.48 * s - reachL * 0.35, 0, 0);
      setBoneWorldDelta(targetEnt, 'arm_right_elbow_0293', -0.48 * s - reachR * 0.35, 0, 0);
    } else if (targetEnt.isCustomChar && targetEnt.customRig) {
      const r = targetEnt.customRig;
      const recline = -0.15 * s;
      if (r.spine) setBoneWorldDelta(targetEnt, r.spine, duck * 0.6 + recline * 0.6, torsoTurnDoor * 0.5, 0);
      if (r.chest) setBoneWorldDelta(targetEnt, r.chest, duck * 0.5 + recline * 0.4, torsoTurnDoor * 0.5, 0);
      if (r.thighL) setBoneWorldDelta(targetEnt, r.thighL, -1.52 * s, 0, -0.05 * s);
      if (r.thighR) setBoneWorldDelta(targetEnt, r.thighR, -1.52 * s, 0, 0.05 * s);
      if (r.calfL) setBoneWorldDelta(targetEnt, r.calfL, 1.56 * s, 0, 0);
      if (r.calfR) setBoneWorldDelta(targetEnt, r.calfR, 1.56 * s, 0, 0);
      if (r.armL) setBoneWorldDelta(targetEnt, r.armL, (-0.82 + st) * s - reachL, 0, -0.10 * s + pullSpreadL);
      if (r.armR) setBoneWorldDelta(targetEnt, r.armR, (-0.82 - st) * s - reachR, 0, 0.10 * s - pullSpreadR);
      if (r.foreL) setBoneWorldDelta(targetEnt, r.foreL, -0.52 * s - reachL * 0.45, 0, 0);
      if (r.foreR) setBoneWorldDelta(targetEnt, r.foreR, -0.52 * s - reachR * 0.45, 0, 0);
    } else if (targetEnt.bones && targetEnt.bones.Hips) {
      setBoneDelta(targetEnt, 'Spine', duck * 0.55, torsoTurnDoor * 0.5, 0);
      setBoneDelta(targetEnt, 'Chest', duck * 0.45, torsoTurnDoor * 0.5, 0);
      setBoneDelta(targetEnt, 'ThighL', -1.46 * s, 0, 0);
      setBoneDelta(targetEnt, 'ThighR', -1.46 * s, 0, 0);
      setBoneDelta(targetEnt, 'ShinL', 1.48 * s, 0, 0);
      setBoneDelta(targetEnt, 'ShinR', 1.48 * s, 0, 0);
      setBoneDelta(targetEnt, 'UpperArmL', (-0.88 + st) * s - reachL, 0, 0.22 + pullSpreadL);
      setBoneDelta(targetEnt, 'UpperArmR', (-0.88 - st) * s - reachR, 0, -0.22 - pullSpreadR);
      setBoneDelta(targetEnt, 'ForeArmL', -0.46 * s - reachL * 0.3, 0, 0.15);
      setBoneDelta(targetEnt, 'ForeArmR', -0.46 * s - reachR * 0.3, 0, -0.15);
    }
  }

  // Animação completa de Entrar no Carro + Fechar a Porta / Sair do Carro + Fechar a Porta + Motorista ao Volante
  function updateCarAccessAndDriver(dt) {
    if (carAccessAnim.active && carAccessAnim.car) {
      const ca = carAccessAnim;
      const car = ca.car;
      ca.t += dt;
      const u = Math.min(1, ca.t / ca.dur);

      const baseSeat = (car.parts && car.parts.driverSeatOffset) ? car.parts.driverSeatOffset : { x: 0.36, y: 0.12, z: -0.05 };
      const rawSeat = ca.seat || { id: 'driver', x: baseSeat.x, y: baseSeat.y, z: baseSeat.z, standX: (baseSeat.x >= 0 ? 1 : -1) * 1.44, standZ: baseSeat.z - 0.05, doorSide: baseSeat.x >= 0 ? 1 : -1 };
      const seatX = Number.isFinite(rawSeat.x) ? rawSeat.x : (rawSeat.offset && Number.isFinite(rawSeat.offset.x) ? rawSeat.offset.x : baseSeat.x);
      const seatY = Number.isFinite(rawSeat.y) ? rawSeat.y : (rawSeat.offset && Number.isFinite(rawSeat.offset.y) ? rawSeat.offset.y : baseSeat.y);
      const seatZ = Number.isFinite(rawSeat.z) ? rawSeat.z : (rawSeat.offset && Number.isFinite(rawSeat.offset.z) ? rawSeat.offset.z : baseSeat.z);
      const sideSign = rawSeat.doorSide || (seatX >= 0 ? 1 : -1);
      const seat = { ...rawSeat, x: seatX, y: seatY, z: seatZ, doorSide: sideSign };
      const drvSideSign = baseSeat.x >= 0 ? 1 : -1;
      const isDrvSide = sideSign === drvSideSign;
      const useLeftDoor = (car.parts && car.parts.driverIsLeftNode !== false) ? isDrvSide : !isDrvSide;
      const setSeatDoorAngle = (ang) => {
        if (useLeftDoor) car.leftDoorAnimAngle = ang;
        else car.rightDoorAnimAngle = ang;
      };
      const sinY = Math.sin(car.yaw), cosY = Math.cos(car.yaw);

      const seatWX = car.pos.x + seat.x * cosY + seat.z * sinY;
      const seatWY = car.pos.y + seat.y;
      const seatWZ = car.pos.z - seat.x * sinY + seat.z * cosY;

      const standLocalX = Number.isFinite(seat.standX) ? seat.standX : (sideSign * 1.44);
      const standLocalZ = Number.isFinite(seat.standZ) ? seat.standZ : (seat.z - 0.05);
      const standWX = car.pos.x + standLocalX * cosY + standLocalZ * sinY;
      const standWZ = car.pos.z - standLocalX * sinY + standLocalZ * cosY;
      const standWYRaw = getWalkableGround(standWX, standWZ, car.pos.y, 1.5);
      const standWY = Number.isFinite(standWYRaw) ? standWYRaw : car.pos.y;
      const faceDoorYaw = car.yaw - sideSign * (Math.PI * 0.5);

      if (ca.mode === 'enter') {
        if (u >= 0.08 && !ca.latchPlayed) {
          ca.latchPlayed = true;
          AudioFX.doorLatch();
        }
        // Curva da porta: abre (0.08..0.34), mantém aberta p/ entrar (0.34..0.70), puxa fechando (0.70..0.95)
        let dAng = 0;
        if (u < 0.34) {
          dAng = smoothStep01(0.08, 0.34, u) * 1.08;
        } else if (u < 0.70) {
          dAng = 1.08;
        } else if (u < 0.95) {
          const k = (u - 0.70) / 0.25;
          dAng = (1.0 - k * k) * 1.08;
        } else {
          dAng = 0;
          if (!ca.slamPlayed) {
            ca.slamPlayed = true;
            AudioFX.doorSlam();
            car.roll = (car.roll || 0) - sideSign * 0.042;
            vibrate(38);
            if (!car.isHelicopter) {
              GtaRadio.showBanner();
              if (!isPaused) GtaRadio.start();
            } else {
              GtaRadio.stop(true);
            }
          }
        }
        setSeatDoorAngle(dAng);

        if (player.mesh) {
          player.mesh.visible = !player.firstPersonCar || u < 0.68;
          if (u < 0.28) {
            // Fase 1: aproxima da porta caminhando e estica a mão na maçaneta
            const w = smoothStep01(0.0, 0.28, u);
            const px = ca.startX + (standWX - ca.startX) * w;
            const py = ca.startY + (standWY - ca.startY) * w;
            const pz = ca.startZ + (standWZ - ca.startZ) * w;
            player.mesh.scale.setScalar(1.0);
            player.mesh.position.set(px, py, pz);
            player.mesh.rotation.set(0, lerpAngleRad(ca.startYaw, faceDoorYaw, w), 0);
            const distMove = Math.hypot(standWX - ca.startX, standWZ - ca.startZ);
            if (distMove > 0.25 && u < 0.20) {
              if (player.isCustomChar && window.BrasilMixamo && window.BrasilMixamo.isReady()) {
                window.BrasilMixamo.updatePlayer(player, dt, { speed: 2.6, isSprinting: false });
              } else {
                animateJobNpcBones(player, dt * 1.4, true);
              }
            } else {
              applyDriverPoseBlend(0, 0, smoothStep01(0.08, 0.26, u), 0, sideSign, 0);
            }
          } else {
            // Fase 2 & 3: abaixa a cabeça sob o teto, entra deslizando para o assento e puxa a porta fechando
            const enterW = smoothStep01(0.28, 0.70, u);
            const duck = Math.sin(enterW * Math.PI);
            const px = standWX + (seatWX - standWX) * enterW;
            const py = standWY + (seatWY - standWY) * enterW - duck * 0.14;
            const pz = standWZ + (seatWZ - standWZ) * enterW;
            const targetSeatScale = (car.parts && car.parts.driverSeatScale) ? car.parts.driverSeatScale : 0.82;
            const sc = 1.0 + (targetSeatScale - 1.0) * enterW;
            player.mesh.scale.setScalar(sc);
            player.mesh.position.set(px, py, pz);
            const bodyYaw = lerpAngleRad(faceDoorYaw, car.yaw, smoothStep01(0.34, 0.72, u));
            player.mesh.rotation.set((car.pitch || 0) * enterW, bodyYaw, -(car.roll || 0) * enterW);

            const pullBlend = (u >= 0.68 && u < 0.95) ? Math.sin(((u - 0.68) / 0.27) * Math.PI) : 0;
            applyDriverPoseBlend(enterW, duck, 0, pullBlend, sideSign, car.steerAngle);
          }
        }

        if (u >= 1.0) {
          ca.active = false;
          setSeatDoorAngle(0);
        }
        return;
      } else {
        // MODO SAIR DO CARRO: abre a porta (0..0.24), sai do banco p/ calçada (0.24..0.70), bate a porta fechando (0.70..0.96)
        let dAng = 0;
        if (u < 0.24) {
          dAng = smoothStep01(0.0, 0.24, u) * 1.06;
        } else if (u < 0.70) {
          dAng = 1.06;
        } else if (u < 0.96) {
          const k = (u - 0.70) / 0.26;
          dAng = (1.0 - k * k) * 1.06;
        } else {
          dAng = 0;
          if (!ca.slamPlayed) {
            ca.slamPlayed = true;
            AudioFX.doorSlam();
            car.roll = (car.roll || 0) + sideSign * 0.036;
            vibrate(32);
          }
        }
        setSeatDoorAngle(dAng);

        const outW = smoothStep01(0.20, 0.68, u);
        const sitBlend = 1.0 - outW;
        const duck = Math.sin(outW * Math.PI);

        if (u >= 0.70 && player.inCar === car) {
          car.burnoutActive = false;
          car.burnoutHeat = 0;
          car.launchBoostTimer = 0;
          if (ui.burnoutBadge) ui.burnoutBadge.classList.add('hidden');
          player.inCar = null;
          player.seat = null;
          if (Number.isFinite(standWX) && Number.isFinite(standWY) && Number.isFinite(standWZ)) {
            player.pos.set(standWX, standWY + 0.05, standWZ);
          } else {
            player.pos.set(car.pos.x + sideSign * 2.2, car.pos.y + 0.1, car.pos.z);
          }
          player.velX = 0; player.velZ = 0; player.velY = 0;
          player.grounded = true;
          player.fallStartY = player.pos.y;
          player.airTime = 0;
          player.fallIntensity = 0;
          player.yaw = car.yaw + Math.PI;
          resolveMapWallCollision(player.pos, 0.55);
        }

        if (player.mesh && player.inCar === car) {
          player.mesh.visible = true;
          const px = seatWX + (standWX - seatWX) * outW;
          const py = seatWY + (standWY - seatWY) * outW - duck * 0.13;
          const pz = seatWZ + (standWZ - seatWZ) * outW;
          const targetSeatScale = (car.parts && car.parts.driverSeatScale) ? car.parts.driverSeatScale : 0.82;
          player.mesh.scale.setScalar(targetSeatScale + (1.0 - targetSeatScale) * outW);
          player.mesh.position.set(px, py, pz);
          const outYaw = lerpAngleRad(car.yaw, faceDoorYaw + Math.PI, outW);
          player.mesh.rotation.set(0, outYaw, 0);
          const pushDoor = u < 0.26 ? smoothStep01(0.0, 0.24, u) : 0;
          applyDriverPoseBlend(sitBlend, duck, 0, pushDoor, sideSign, 0);
        } else if (player.mesh && u < 0.95) {
          const targetSeatScale = (car.parts && car.parts.driverSeatScale) ? car.parts.driverSeatScale : 0.82;
          player.mesh.scale.setScalar(targetSeatScale + (1.0 - targetSeatScale) * outW);
          // Empurra brevemente a porta para fechar antes de liberar pose normal
          const pushBack = Math.sin(((u - 0.70) / 0.25) * Math.PI);
          applyDriverPoseBlend(0, 0, pushBack * 0.55, 0, sideSign, 0);
        }

        if (u >= 1.0) {
          ca.active = false;
          setSeatDoorAngle(0);
          if (player.mesh) player.mesh.scale.setScalar(1.0);
        }
        return;
      }
    }

    const car = player.inCar;
    if (!car || !player.mesh) return;
    player.pos.copy(car.pos);
    player.velY = car.velY || 0;
    player.grounded = Boolean(car.grounded);
    player.fallIntensity = 0;
    player.airTime = 0;
    player.mesh.visible = !player.firstPersonCar;
    if (!player.mesh.visible) return;
    const rawSeatRef = player.seat || ((car.parts && car.parts.driverSeatOffset) ? car.parts.driverSeatOffset : { x: 0.35, y: -0.31, z: -0.22 });
    const baseSeatRef = (car.parts && car.parts.driverSeatOffset) ? car.parts.driverSeatOffset : { x: 0.35, y: -0.31, z: -0.22 };
    if (player.mesh && player.mesh.userData && !player.mesh.userData.charHeight) {
      const prevS = player.mesh.scale.x || 1;
      player.mesh.scale.setScalar(1.0);
      player.mesh.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(player.mesh);
      const measuredH = b.max.y - b.min.y;
      player.mesh.userData.charHeight = (Number.isFinite(measuredH) && measuredH > 0.5 && measuredH < 4.5) ? measuredH : 1.76;
      player.mesh.scale.setScalar(prevS);
    }
    const charH = (player.mesh && player.mesh.userData && player.mesh.userData.charHeight) ? player.mesh.userData.charHeight : 1.76;
    const roofY = (car.parts && car.parts.roofY) ? car.parts.roofY : 1.42;
    const floorY = (car.parts && car.parts.floorY) ? car.parts.floorY : 0.16;
    const cabW = (car.parts && car.parts.cabWidth) ? car.parts.cabWidth : 1.80;
    const headMargin = 0.14;
    const availCabH = Math.max(0.76, roofY - headMargin - floorY);
    // Encaixe dinâmico universal: qualquer tamanho de personagem cabe 100% dentro da cabine sem atravessar teto ou portas!
    const seatScale = car.isHelicopter
      ? ((car.parts && car.parts.driverSeatScale) ? car.parts.driverSeatScale : 0.72)
      : Math.max(0.36, Math.min(0.84, availCabH / (charH * 0.68)));
    const maxFitY = (roofY - headMargin) - (charH * 0.96 * seatScale);
    const minFitY = floorY - (charH * 0.26 * seatScale);
    const rawSeatX = Number.isFinite(rawSeatRef.x) ? rawSeatRef.x : (rawSeatRef.offset && Number.isFinite(rawSeatRef.offset.x) ? rawSeatRef.offset.x : baseSeatRef.x);
    const rawSeatY = Number.isFinite(rawSeatRef.y) ? rawSeatRef.y : (rawSeatRef.offset && Number.isFinite(rawSeatRef.offset.y) ? rawSeatRef.offset.y : baseSeatRef.y);
    const maxCabX = Math.max(0.32, cabW * 0.24);
    const fittedX = car.isHelicopter ? rawSeatX : Math.max(-maxCabX, Math.min(maxCabX, rawSeatX));
    const fittedY = car.isHelicopter ? rawSeatY : Math.max(minFitY, Math.min(maxFitY, rawSeatY));
    const seat = {
      x: fittedX,
      y: fittedY,
      z: Number.isFinite(rawSeatRef.z) ? rawSeatRef.z : (rawSeatRef.offset && Number.isFinite(rawSeatRef.offset.z) ? rawSeatRef.offset.z : baseSeatRef.z)
    };
    car.mesh.updateMatrixWorld(true);
    const bodyRef = (car.parts && car.parts.chassis) ? car.parts.chassis : car.mesh;
    bodyRef.updateMatrixWorld(true);
    if (!window._seatWorldPos) {
      window._seatWorldPos = new THREE.Vector3();
      window._seatWorldQuat = new THREE.Quaternion();
    }
    window._seatWorldPos.set(seat.x, seat.y, seat.z).applyMatrix4(bodyRef.matrixWorld);
    bodyRef.getWorldQuaternion(window._seatWorldQuat);
    player.mesh.scale.setScalar(seatScale);
    player.mesh.position.copy(window._seatWorldPos);
    player.mesh.quaternion.copy(window._seatWorldQuat);
    applyDriverPoseBlend(1.0, 0, 0, 0, seat.x >= 0 ? 1 : -1, (!player.seat || player.seat.id === 'driver') ? car.steerAngle : 0);
  }

  // Colisão OBB retangular orientada (impede atravessar capô, portas e porta-malas de veículos!)
  function resolveEntityCarOBB(pos, radius, carPos, carYaw, halfW = 1.00, halfL = 2.28) {
    if (Math.abs(pos.y - carPos.y) > 2.2) return false;
    const dx = pos.x - carPos.x;
    const dz = pos.z - carPos.z;
    if (dx * dx + dz * dz > (halfL + radius + 0.6) * (halfL + radius + 0.6)) return false;
    const cosY = Math.cos(carYaw), sinY = Math.sin(carYaw);
    // Projeta no espaço local do carro (lx = lateral, lz = longitudinal)
    const lx = dx * cosY - dz * sinY;
    const lz = dx * sinY + dz * cosY;
    const clx = Math.max(-halfW, Math.min(halfW, lx));
    const clz = Math.max(-halfL, Math.min(halfL, lz));
    let ox = lx - clx;
    let oz = lz - clz;
    const distSq = ox * ox + oz * oz;
    if (distSq >= radius * radius) return false;
    let nlx, nlz, pen;
    if (distSq > 1e-6) {
      const dist = Math.sqrt(distSq);
      nlx = ox / dist;
      nlz = oz / dist;
      pen = radius - dist;
    } else {
      const penX = halfW - Math.abs(lx) + radius;
      const penZ = halfL - Math.abs(lz) + radius;
      if (penX < penZ) { nlx = lx >= 0 ? 1 : -1; nlz = 0; pen = penX; }
      else { nlx = 0; nlz = lz >= 0 ? 1 : -1; pen = penZ; }
    }
    const wx = nlx * cosY + nlz * sinY;
    const wz = -nlx * sinY + nlz * cosY;
    pos.x += wx * pen;
    pos.z += wz * pen;
    return true;
  }
  function updateWaterWaves(timeSec) {
    seaTex.offset.x = (timeSec * 0.022) % 1;
    seaTex.offset.y = (timeSec * 0.015) % 1;
    seaNormalTex.offset.x = (timeSec * -0.031) % 1;
    seaNormalTex.offset.y = (timeSec * 0.024) % 1;
    for (const sm of seaMeshes) {
      sm.mesh.position.y = WATER_Y + Math.sin(timeSec * 1.4) * 0.10;
    }
  }

  function respawnAtHospital(reason = 'Atendido no Hospital!', skipDeathSeq = false) {
    if (player.inCar) exitVehicle();
    // 1) Primeiro: 4s de câmera lenta mostrando a morte, depois exibe "SE FODEU" (sem faixa preta) e spawna no Hospital de LS!
    if (!skipDeathSeq) {
      if (player._deathSequenceActive) return;
      player._deathSequenceActive = true;
      player.dead = true;
      player.hp = 0;
      player.velX = 0; player.velZ = 0; player.velY = 0;
      if (ui && ui.hpFill) ui.hpFill.style.width = '0%';
      if (window.BrasilGTA5Mechanics) {
        if (window.BrasilGTA5Mechanics.setAiming) window.BrasilGTA5Mechanics.setAiming(false);
        if (window.BrasilGTA5Mechanics.stopCrashCam) window.BrasilGTA5Mechanics.stopCrashCam();
      }
      window._gta5TimeScale = 0.22; // 4 segundos em câmera lenta antes do texto SE FODEU
      if (window.BrasilGTA5Audio && window.BrasilGTA5Audio.playSfx) {
        window.BrasilGTA5Audio.playSfx('playerSwitch', 0.9, 0.58);
      }
      // Para qualquer ragdoll procedural antes da morte para NÃO deformar os braços do Mixamo!
      if (window.BrasilPhysics && window.BrasilPhysics.stopRagdoll) {
        window.BrasilPhysics.stopRagdoll(player);
      }
      if (window.BrasilMixamo && window.BrasilMixamo.triggerDeath) {
        window.BrasilMixamo.triggerDeath(player, reason, Boolean(player.weaponEquippedId), player.weaponCat || '');
      } else if (window.BrasilMixamo && window.BrasilMixamo.triggerDeathFront) {
        window.BrasilMixamo.triggerDeathFront(player, reason);
      }
      const wastedOv = document.getElementById('gta5WastedOverlay');
      if (wastedOv) wastedOv.classList.remove('show');
      // Pré-carrega o chunk do hospital mais próximo durante a tela SE FODEU para o chão já estar pronto no respawn!
      let preHospital = null;
      if (activeMapMode === 'ls') {
        const lsHospitalsPre = [
          { x: 305.0, y: 56.72, z: 589.0, label: 'Hospital Pillbox (LS)' },
          { x: 340.0, y: 42.0, z: 1395.0, label: 'Hospital Central (LS)' }
        ];
        let bestDPre = Infinity;
        for (const h of lsHospitalsPre) {
          const d = Math.hypot((player.pos.x || 0) - h.x, (player.pos.z || 0) - h.z);
          if (d < bestDPre) { bestDPre = d; preHospital = h; }
        }
      }
      setTimeout(() => {
        try {
          if (preHospital && window.BrasilLosSantos) {
            if (window.BrasilLosSantos.setPlayerAnchor) window.BrasilLosSantos.setPlayerAnchor(preHospital.x, preHospital.z, true);
            if (window.BrasilLosSantos.updateStreaming) window.BrasilLosSantos.updateStreaming(preHospital.x, preHospital.z, true, false);
          }
          if (wastedOv) {
            const titleEl = wastedOv.querySelector('.wasted-title');
            if (titleEl) titleEl.textContent = 'SE FODEU';
            const subEl = wastedOv.querySelector('.wasted-sub');
            if (subEl) subEl.textContent = reason || 'Renascer no Hospital de Los Santos...';
            wastedOv.classList.add('show');
          }
        } catch (_) {}
        setTimeout(() => {
          try {
            window._gta5TimeScale = 1.0;
            if (wastedOv) wastedOv.classList.remove('show');
            if (window.BrasilPhysics && window.BrasilPhysics.stopRagdoll) {
              window.BrasilPhysics.stopRagdoll(player);
            }
            if (window.BrasilMixamo && window.BrasilMixamo.resetState) window.BrasilMixamo.resetState(player);
          } catch (_) {}
          respawnAtHospital(reason, true);
        }, 2200);
      }, 4000);
      return;
    }
    window._gta5TimeScale = 1.0;
    player.dead = false;
    player._deathSequenceActive = false;
    if (window.BrasilPhysics && window.BrasilPhysics.stopRagdoll) window.BrasilPhysics.stopRagdoll(player);
    if (window.BrasilMixamo && window.BrasilMixamo.resetState) window.BrasilMixamo.resetState(player);
    player.hp = 100;
    player.stamina = 100;
    player.wanted = 0;
    player.velX = 0;
    player.velZ = 0;
    player.velY = 0;
    player.waterTimer = 0;
    player.airTime = 0;
    player.fallIntensity = 0;
    player.knockTimer = 0;
    player.knockdownTimer = 0;
    player.rollTimer = 0;
    player.grounded = true;
    if (ui && ui.hpFill) ui.hpFill.style.width = '100%';
    if (ui && ui.stamFill) ui.stamFill.style.width = '100%';
    // Spawna na porta do Hospital (Los Santos: Pillbox ou Central LS; Liberty City: Hospital Staunton)
    let sp;
    if (activeMapMode === 'ls') {
      const lsHospitals = [
        { x: 305.0, y: 56.72, z: 589.0, label: 'Hospital Pillbox (LS)' },
        { x: 340.0, y: 42.0, z: 1395.0, label: 'Hospital Central (LS)' }
      ];
      let bestH = lsHospitals[0];
      let bestD = Infinity;
      for (const h of lsHospitals) {
        const d = Math.hypot((player.pos.x || 0) - h.x, (player.pos.z || 0) - h.z);
        if (d < bestD) { bestD = d; bestH = h; }
      }
      sp = bestH;
      if (window.BrasilLosSantos) {
        try {
          if (window.BrasilLosSantos.setPlayerAnchor) window.BrasilLosSantos.setPlayerAnchor(sp.x, sp.z, true);
          if (window.BrasilLosSantos.updateStreaming) window.BrasilLosSantos.updateStreaming(sp.x, sp.z, true, false);
        } catch (_) {}
      }
    } else {
      const lcHospY = getSafeGroundForSpawn(184.0, -260.0, 12.0);
      sp = { x: 184.0, y: Number.isFinite(lcHospY) ? lcHospY : 12.0, z: -260.0, label: 'Hospital Geral (LC)' };
    }
    const gyRaw = getGroundHeight(sp.x, sp.z, sp.y);
    const hasSolidGround = (gyRaw !== null && Number.isFinite(gyRaw) && gyRaw > (activeMapMode === 'ls' ? 5.0 : -2.0));
    const gy = hasSolidGround ? gyRaw : sp.y;
    player.pos.set(sp.x, gy + 0.25, sp.z);
    player.fallStartY = gy + 0.25;
    // Blindagem anti-queda no mar: se o chunk do hospital ainda estiver carregando, segura o jogador firme na altura do hospital até o chão sólido aparecer!
    player._spawnSafeTimer = hasSolidGround ? 0.6 : 4.5;
    player._spawnSafeY = gy;
    camFollowInit = false; // Corta a câmera direto para a porta do Hospital!
    if (player.mesh) {
      player.mesh.visible = true;
      player.mesh.position.copy(player.pos);
      player.mesh.rotation.set(0, player.yaw || 0, 0);
    }
    if (typeof saveCheckpointTick === 'function') {
      try { saveCheckpointTick(sp.x, gy + 0.25, sp.z, true); } catch (_) {}
    }
    if (vehicles[0]) {
      const carGy = getGroundHeight(sp.x + 3.2, sp.z + 6.0) ?? gy;
      vehicles[0].pos.set(sp.x + 3.2, carGy + 0.08, sp.z + 6.0);
      vehicles[0].vel.set(0, 0, 0);
      vehicles[0].velY = 0;
      vehicles[0].speed = 0;
      vehicles[0].hp = 100;
      repairVehicleDeformation(vehicles[0]);
      vehicles[0].broken = false;
      vehicles[0].burning = false;
      vehicles[0].exploded = false;
      vehicles[0].waterTimer = 0;
      vehicles[0].lastSafePos = vehicles[0].pos.clone();
    }
    const fee = Math.min(save.cash, 50);
    save.cash -= fee;
    persistSave();
    refreshMoneyUI();
    AudioFX.ring();
    vibrate(80);
    showToast(`🏥 ${reason} Spawn no Hospital! (-R$ ${fee})`, 3400);
  }

  const GTA = {
    walkSpeed: 1.7,      // joystick pouco inclinado
    crouchSpeed: 1.35,   // modo agachado / furtivo
    runSpeed: 3.8,       // joystick no máximo (corrida padrão, como no GTA)
    sprintSpeed: 5.6,    // botão de sprint
    rollSpeed: 6.8,      // impulso de rolamento de combate
    walkStick: 0.45,     // inclinação em que chega na velocidade de andar
    runStick: 0.85,      // inclinação em que chega na velocidade de corrida
    strideBase: 1.3,     // passos: maior = passos mais lentos e longos
    stridePerMs: 0.45,   // o comprimento do passo cresce com a velocidade
    camFollowRate: 9,    // câmera: menor = mais atraso e mais peso
    camFollowRateY: 6,   // atraso vertical (pulos e degraus)
    sprintFovBoost: 8,   // graus de FOV extra no sprint (0 desliga)
  };

  function togglePlayerCrouch() {
    if (player.inCar || player.inWater || (player.knockdownTimer || 0) > 0) return;
    player.crouching = !player.crouching;
    if (player.crouching) {
      input.sprint = false;
      if (ui.btnSprint) ui.btnSprint.classList.remove('active');
    }
    const bc = el('btnCrouch');
    if (bc) bc.classList.toggle('active', Boolean(player.crouching));
  }

  function triggerCombatRoll() {
    // Animação de rolamento removida a pedido do usuário
    player.rollTimer = 0;
    return;
  }

  function _unusedCombatRoll() {
    if (player.inCar || player.inWater || !player.grounded) return;
    if ((player.rollTimer || 0) > 0 || (player.knockdownTimer || 0) > 0) return;
    if ((player.stamina || 0) < 16) {
      showToast('⚡ Sem estamina para esquivar!', 1200);
      return;
    }
    player.stamina = Math.max(0, player.stamina - 16);
    player.rollTimer = 0.50;
    player.rollDuration = 0.50;
    const rollAng = (Math.hypot(input.joyX || 0, input.joyY || 0) > 0.15)
      ? (Math.atan2(-(input.joyX || 0), -(input.joyY || 0)) + input.camYaw)
      : player.yaw;
    player.yaw = rollAng;
    player.rollDirX = -Math.sin(rollAng);
    player.rollDirZ = -Math.cos(rollAng);
    player.velX = player.rollDirX * GTA.rollSpeed;
    player.velZ = player.rollDirZ * GTA.rollSpeed;
    player.crouchTimer = Math.max(player.crouchTimer || 0, 0.28);
    if (AudioFX && AudioFX.curbThump) AudioFX.curbThump(0.35);
    vibrate(25);
  }

  if (el('btnCrouch')) {
    el('btnCrouch').addEventListener('pointerdown', (e) => { e.preventDefault(); togglePlayerCrouch(); });
  }
  if (el('btnRoll')) {
    el('btnRoll').addEventListener('pointerdown', (e) => { e.preventDefault(); triggerCombatRoll(); });
  }
  window.addEventListener('keydown', (e) => {
    if (e.repeat || player.inCar) return;
    if (e.code === 'KeyC') togglePlayerCrouch();
    if (e.code === 'KeyQ') triggerCombatRoll();
  });

  function applyPlayerWetnessVisual(wet) {
    if (!player.mesh) return;
    if (Math.abs((player._lastAppliedWet || 0) - wet) < 0.015 && wet > 0) return;
    player._lastAppliedWet = wet;
    player.mesh.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => {
        if (!m || !m.isMeshStandardMaterial) return;
        if (!m.userData._dry) {
          m.userData._dry = {
            roughness: m.roughness !== undefined ? m.roughness : 0.75,
            envMapIntensity: m.envMapIntensity !== undefined ? m.envMapIntensity : 0.8,
            color: m.color ? m.color.clone() : new THREE.Color(0xffffff)
          };
        }
        const dry = m.userData._dry;
        m.roughness = dry.roughness + (0.08 - dry.roughness) * wet;
        m.envMapIntensity = dry.envMapIntensity + (2.25 - dry.envMapIntensity) * wet;
        if (m.color && dry.color) {
          const shade = 1.0 - wet * 0.30;
          m.color.setRGB(dry.color.r * shade, dry.color.g * shade, dry.color.b * shade);
        }
      });
    });
  }

  function isPlayerSlowMoProtected() {
    const ts = (typeof window._gta5TimeScale === 'number') ? window._gta5TimeScale : 1.0;
    return Boolean(
      ts < 0.85 ||
      player.dead ||
      player._deathSequenceActive ||
      (window.BrasilGTA5Mechanics && (
        window.BrasilGTA5Mechanics.isSwitchingCharacter() ||
        window.BrasilGTA5Mechanics.isCrashCamActive()
      ))
    );
  }

  function updatePlayer(dt, jx, jy) {
    const mag = Math.min(1, Math.hypot(jx, jy));
    const isRolling = (player.rollTimer || 0) > 0;
    const isKnocked = (player.knockdownTimer || 0) > 0;
    if (isRolling) player.rollTimer = Math.max(0, player.rollTimer - dt);
    if (isKnocked) player.knockdownTimer = Math.max(0, player.knockdownTimer - dt);
    if ((player.pivotTimer || 0) > 0) player.pivotTimer = Math.max(0, player.pivotTimer - dt);
    if ((player.vaultTimer || 0) > 0) player.vaultTimer = Math.max(0, player.vaultTimer - dt);

    // Sistema de Escadas de Prédios (estilo GTA V: escada metálica 3D + animação sincronizada no esqueleto!)
    if (!window._brpLadderMgr) {
      const lBtn = document.createElement('button');
      lBtn.id = 'btnBrpLadder';
      lBtn.textContent = '🪜 Subir Escada';
      lBtn.style.cssText = 'position:fixed;bottom:148px;left:50%;transform:translateX(-50%);z-index:1200;display:none;padding:9px 18px;border-radius:999px;border:2px solid #facc15;background:rgba(15,23,42,0.88);color:#fef08a;font:700 13px sans-serif;letter-spacing:0.4px;box-shadow:0 4px 16px rgba(0,0,0,0.45);';
      document.body.appendChild(lBtn);
      const lMat = new THREE.MeshStandardMaterial({ color: 0xd4a017, roughness: 0.45, metalness: 0.65 });
      const mgr = {
        btn: lBtn,
        mesh: null,
        candidate: null,
        active: null,
        scanTimer: 0,
        buildMesh(h) {
          if (this.mesh && this.mesh.parent) this.mesh.parent.remove(this.mesh);
          const g = new THREE.Group();
          const railGeo = new THREE.BoxGeometry(0.055, h, 0.055);
          const rL = new THREE.Mesh(railGeo, lMat); rL.position.set(-0.26, h * 0.5, 0);
          const rR = new THREE.Mesh(railGeo, lMat); rR.position.set(0.26, h * 0.5, 0);
          g.add(rL, rR);
          const rungGeo = new THREE.BoxGeometry(0.52, 0.038, 0.038);
          const rungs = Math.max(4, Math.floor(h / 0.36));
          for (let i = 1; i <= rungs; i++) {
            const rg = new THREE.Mesh(rungGeo, lMat);
            rg.position.set(0, i * 0.36, 0);
            g.add(rg);
          }
          scene.add(g);
          this.mesh = g;
          return g;
        }
      };
      lBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (mgr.active) {
          mgr.active = null;
          player.climbingLadder = false;
          lBtn.style.display = 'none';
        } else if (mgr.candidate) {
          const c = mgr.candidate;
          mgr.active = { ...c };
          player.climbingLadder = true;
          player.ladderPhase = 0;
          player.velX = 0; player.velZ = 0; player.velY = 0;
          player.pos.set(c.wallX + c.nx * 0.42, Math.max(c.baseY, player.pos.y), c.wallZ + c.nz * 0.42);
          player.yaw = Math.atan2(c.nx, c.nz);
          const m = mgr.buildMesh(c.topY - c.baseY);
          m.position.set(c.wallX + c.nx * 0.08, c.baseY, c.wallZ + c.nz * 0.08);
          m.rotation.y = Math.atan2(c.nx, c.nz);
          lBtn.textContent = '🪜 Soltar Escada';
        }
      });
      window._brpLadderMgr = mgr;
    }
    const _lm = window._brpLadderMgr;
    if (_lm.active) {
      const L = _lm.active;
      const climbInput = (keys['KeyW'] || keys['ArrowUp'] ? 1 : 0) - (keys['KeyS'] || keys['ArrowDown'] ? 1 : 0) - (input.joyY || 0);
      const climbSpd = Math.max(-1, Math.min(1, climbInput)) * 2.75;
      player.pos.x = L.wallX + L.nx * 0.42;
      player.pos.z = L.wallZ + L.nz * 0.42;
      player.pos.y += climbSpd * dt;
      player.yaw = Math.atan2(L.nx, L.nz);
      player.velX = 0; player.velZ = 0; player.velY = 0;
      player.grounded = true;
      if (Math.abs(climbSpd) > 0.15) {
        player.ladderPhase = (player.ladderPhase || 0) + climbSpd * dt * 3.8;
      }
      if (input.jumpPressed || keys['Space']) {
        input.jumpPressed = false;
        _lm.active = null;
        player.climbingLadder = false;
        player.velY = 3.2;
        player.grounded = false;
        _lm.btn.style.display = 'none';
      } else if (player.pos.y >= L.topY - 0.25) {
        // Chegou ao topo: sobe com segurança para o telhado!
        player.pos.set(L.roofX, L.topY + 0.05, L.roofZ);
        _lm.active = null;
        player.climbingLadder = false;
        _lm.btn.style.display = 'none';
        if (window.BrasilUAL2 && typeof window.BrasilUAL2.playOnce === 'function') {
          try { window.BrasilUAL2.playOnce('ClimbUp_1m'); } catch (_) {}
        }
        showToast('🏢 Subiu no telhado!', 1500);
      } else if (player.pos.y <= L.baseY + 0.05 && climbSpd < -0.2) {
        player.pos.y = L.baseY;
        _lm.active = null;
        player.climbingLadder = false;
        _lm.btn.style.display = 'none';
      }
      // Atualiza mesh e anima braços/pernas subindo os degraus da escada!
      if (player.mesh) {
        player.mesh.position.copy(player.pos);
        player.mesh.rotation.set(0, player.isCustomChar ? (player.yaw + Math.PI) : player.yaw, 0);
        if (player.customRig && player.bones) {
          const ph = player.ladderPhase || 0;
          const s = Math.sin(ph);
          const r = player.customRig;
          if (r.upperArmL) setBoneWorldDelta(player, r.upperArmL, -1.95 + s * 0.55, 0, 0.12);
          if (r.upperArmR) setBoneWorldDelta(player, r.upperArmR, -1.95 - s * 0.55, 0, -0.12);
          if (r.foreArmL) setBoneWorldDelta(player, r.foreArmL, -0.75 - s * 0.35, 0, 0);
          if (r.foreArmR) setBoneWorldDelta(player, r.foreArmR, -0.75 + s * 0.35, 0, 0);
          if (r.thighL) setBoneWorldDelta(player, r.thighL, -0.65 - s * 0.45, 0, 0);
          if (r.thighR) setBoneWorldDelta(player, r.thighR, -0.65 + s * 0.45, 0, 0);
          if (r.calfL) setBoneWorldDelta(player, r.calfL, 0.85 + s * 0.45, 0, 0);
          if (r.calfR) setBoneWorldDelta(player, r.calfR, 0.85 - s * 0.45, 0, 0);
        }
      }
      return;
    } else {
      _lm.scanTimer = (_lm.scanTimer || 0) - dt;
      if (_lm.scanTimer <= 0 && !player.inCar && player.grounded && !activeGta5Interior && window.BrasilBVH && window.BrasilBVH.isEnabled && window.BrasilBVH.isEnabled() && window.BrasilBVH.getColliderCount && window.BrasilBVH.getColliderCount() > 0) {
        _lm.scanTimer = 0.25;
        _lm.candidate = null;
        const fX = -Math.sin(player.yaw), fZ = -Math.cos(player.yaw);
        const wHit = window.BrasilBVH.raycastShot(new THREE.Vector3(player.pos.x, player.pos.y + 1.1, player.pos.z), new THREE.Vector3(fX, 0, fZ), 1.55);
        if (wHit && wHit.distance > 0.25 && wHit.distance < 1.50 && wHit.face && wHit.object) {
          const nMat = new THREE.Matrix3().getNormalMatrix(wHit.object.matrixWorld);
          const wN = wHit.face.normal.clone().applyMatrix3(nMat).normalize();
          if (Math.abs(wN.y) < 0.35) {
            if (wN.x * fX + wN.z * fZ > 0) wN.negate();
            const rX = wHit.point.x - wN.x * 1.35;
            const rZ = wHit.point.z - wN.z * 1.35;
            // Procura telhado plano entre +2.8m e +26m acima do jogador
            const roofHit = window.BrasilBVH.raycastShot(new THREE.Vector3(rX, player.pos.y + 28.0, rZ), new THREE.Vector3(0, -1, 0), 25.5);
            if (roofHit && roofHit.point.y >= player.pos.y + 2.8 && roofHit.point.y <= player.pos.y + 26.0) {
              _lm.candidate = {
                wallX: wHit.point.x,
                wallZ: wHit.point.z,
                nx: wN.x,
                nz: wN.z,
                baseY: player.pos.y,
                topY: roofHit.point.y,
                roofX: rX,
                roofZ: rZ
              };
            }
          }
        }
        if (_lm.candidate) {
          _lm.btn.textContent = '🪜 Subir Escada';
          _lm.btn.style.display = 'block';
        } else {
          _lm.btn.style.display = 'none';
        }
      } else if (player.inCar || activeGta5Interior) {
        _lm.candidate = null;
        _lm.btn.style.display = 'none';
      }
    }

    const isCrouching = Boolean(player.crouching) && !isRolling && !isKnocked && !player.inWater;
    if (player.stamina <= 2) player._staminaExhausted = true;
    else if (player.stamina >= 22) player._staminaExhausted = false;
    const isSprinting = !isCrouching && !isRolling && !isKnocked && (input.sprint || keys['ShiftLeft']) && !player._staminaExhausted && player.stamina > 2 && mag > 0.2;
    let speed;
    if (isKnocked) speed = 0;
    else if (isRolling) speed = GTA.rollSpeed;
    else if (isCrouching) speed = GTA.crouchSpeed * mag;
    else if (isSprinting) speed = GTA.sprintSpeed * Math.max(0.6, mag);
    else if (mag < GTA.walkStick) speed = GTA.walkSpeed * (mag / GTA.walkStick);
    else {
      const t = Math.min(1, (mag - GTA.walkStick) / (GTA.runStick - GTA.walkStick));
      speed = GTA.walkSpeed + (GTA.runSpeed - GTA.walkSpeed) * (t * t * (3 - 2 * t));
    }

    if (isSprinting) player.stamina = Math.max(0, player.stamina - 18 * dt);
    else player.stamina = Math.min(100, player.stamina + 14 * dt);
    const stamInt = Math.round(player.stamina);
    if (stamInt !== ui._lastStamInt) {
      ui._lastStamInt = stamInt;
      ui.stamFill.style.width = stamInt + '%';
    }

    if (player.velX === undefined) { player.velX = 0; player.velZ = 0; player.turnLean = 0; player.sprintBlend = 0; player.crouchBlend = 0; player.pitchLean = 0; }
    player.sprintBlend += ((isSprinting ? 1 : 0) - player.sprintBlend) * expFactor(8.0, dt);
    const wantCrouchBlend = (isCrouching || (player.crouchTimer || 0) > 0) ? 1 : 0;
    player.crouchBlend += (wantCrouchBlend - (player.crouchBlend || 0)) * expFactor(11.0, dt);

    let targetVx = 0, targetVz = 0;
    let yawDiffForLean = 0;
    if (carWalkApproach.active) {
      if (mag > 0.25) {
        carWalkApproach.active = false;
      } else {
        carWalkApproach.timeout -= dt;
        const tgt = carWalkApproach.waypoints[carWalkApproach.wpIdx];
        if (!tgt || carWalkApproach.timeout <= 0) {
          carWalkApproach.active = false;
        } else {
          const wdx = tgt.x - player.pos.x;
          const wdz = tgt.z - player.pos.z;
          const wdist = Math.hypot(wdx, wdz);
          if (wdist < 0.28) {
            carWalkApproach.wpIdx += 1;
            if (carWalkApproach.wpIdx >= carWalkApproach.waypoints.length) {
              const targetCar = carWalkApproach.car;
              const targetSeat = carWalkApproach.seat;
              carWalkApproach.active = false;
              beginCarEnterAnimation(targetCar, targetSeat);
              return;
            }
          } else {
            const walkSpd = 4.35;
            targetVx = (wdx / wdist) * walkSpd;
            targetVz = (wdz / wdist) * walkSpd;
            const moveAngle = Math.atan2(-wdx, -wdz);
            let diff = moveAngle - player.yaw;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            yawDiffForLean = diff;
            player.yaw += diff * Math.min(1, dt * 11.0);
          }
        }
      }
    }
    if (isRolling) {
      targetVx = (player.rollDirX || 0) * GTA.rollSpeed;
      targetVz = (player.rollDirZ || 0) * GTA.rollSpeed;
    } else if (isKnocked) {
      targetVx = 0;
      targetVz = 0;
    } else if (!carWalkApproach.active && mag > 0.08) {
      const moveAngle = Math.atan2(-jx, -jy) + input.camYaw;
      const dirX = -Math.sin(moveAngle);
      const dirZ = -Math.cos(moveAngle);
      targetVx = dirX * speed;
      targetVz = dirZ * speed;

      let diff = moveAngle - player.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      yawDiffForLean = diff;

      // Giro 180° correndo (Pivot GTA V com freio de momentum)
      const curSpdNow = Math.hypot(player.velX, player.velZ);
      if (Math.abs(diff) > 2.15 && curSpdNow > 2.8 && (player.pivotTimer || 0) <= 0 && player.grounded) {
        player.pivotTimer = 0.24;
        player.velX *= 0.35;
        player.velZ *= 0.35;
        if (AudioFX && AudioFX.curbThump) AudioFX.curbThump(0.22);
      }
      const turnRate = isCrouching ? 8.5 : (isSprinting ? 7.2 : 9.8);
      player.yaw += diff * Math.min(1, dt * turnRate);
    } else if (player.firstPersonFoot) {
      let diff = input.camYaw - player.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      player.yaw += diff * Math.min(1, dt * 12);
    }

    // Física estilo GTA 5: aceleração responsiva e desaceleração com peso/inércia (exponencial = zero trepidação em qualquer FPS)
    const rate = isKnocked ? 3.5 : (isRolling ? 18.0 : (mag > 0.08 ? 11.5 : 7.8));
    const velAlpha = expFactor(rate, dt);
    player.velX += (targetVx - player.velX) * velAlpha;
    player.velZ += (targetVz - player.velZ) * velAlpha;
    const curHorizSpeed = Math.hypot(player.velX, player.velZ);
    const wantPitchLean = isCrouching
      ? 0.22
      : Math.max(0, Math.min(0.14, (player.sprintBlend * 0.11) + Math.min(0.03, curHorizSpeed * 0.006)));
    player.pitchLean += (wantPitchLean - (player.pitchLean || 0)) * expFactor(8.5, dt);

    // Blindagem anti-parede: salva posição segura anterior e usa sub-stepping + raycast BVH de peito
    const _prevSafeX = player.pos.x;
    const _prevSafeZ = player.pos.z;
    const _wallRad = activeMapMode === 'ls' ? 0.46 : 0.65;
    if (curHorizSpeed > 0.02) {
      const dxMove = player.velX * dt;
      const dzMove = player.velZ * dt;
      const moveDist = Math.hypot(dxMove, dzMove);
      const steps = moveDist > 0.22 ? Math.min(4, Math.ceil(moveDist / 0.20)) : 1;
      for (let si = 0; si < steps; si++) {
        player.pos.x += dxMove / steps;
        player.pos.z += dzMove / steps;
        resolveMapWallCollision(player.pos, _wallRad);
      }
      // Anti-tunneling BVH: impede atravessar paredes finas ou quinas de prédios!
      if (window.BrasilBVH && window.BrasilBVH.isEnabled && window.BrasilBVH.isEnabled() && window.BrasilBVH.getColliderCount && window.BrasilBVH.getColliderCount() > 0) {
        const tdx = player.pos.x - _prevSafeX;
        const tdz = player.pos.z - _prevSafeZ;
        const tLen = Math.hypot(tdx, tdz);
        if (tLen > 0.04) {
          const rayOrig = new THREE.Vector3(_prevSafeX, player.pos.y + 1.02, _prevSafeZ);
          const rayDir = new THREE.Vector3(tdx / tLen, 0, tdz / tLen);
          const wallHit = window.BrasilBVH.raycastShot(rayOrig, rayDir, tLen + 0.36);
          if (wallHit && wallHit.distance < tLen + 0.32) {
            const safeD = Math.max(0, wallHit.distance - 0.38);
            player.pos.x = _prevSafeX + rayDir.x * safeD;
            player.pos.z = _prevSafeZ + rayDir.z * safeD;
            player.velX *= 0.25;
            player.velZ *= 0.25;
          }
        }
      }
    }

    const targetLean = Math.max(-0.16, Math.min(0.16, yawDiffForLean * Math.min(1, curHorizSpeed / 8.0) * 0.22));
    player.turnLean += (targetLean - player.turnLean) * expFactor(9.0, dt);

    if (curHorizSpeed > 0.35) {
      player.walkPhase += dt * (3.2 + curHorizSpeed * 0.85);
      const swing = Math.sin(player.walkPhase) * (0.42 + player.sprintBlend * 0.33);
      if (player.parts.LegL) player.parts.LegL.rotation.x = swing;
      if (player.parts.LegR) player.parts.LegR.rotation.x = -swing;
      if (player.parts.ArmL) player.parts.ArmL.rotation.x = -swing * 0.85;
      if (player.parts.ArmR) player.parts.ArmR.rotation.x = swing * 0.85;
    } else {
      ['LegL', 'LegR', 'ArmL', 'ArmR'].forEach((k) => { if (player.parts[k]) player.parts[k].rotation.x *= 0.82; });
    }

    if (player.punchAnim && player.punchAnim > 0) {
      const maxDur = player.punchCombo === 2 ? 0.34 : 0.26;
      player.punchAnim = Math.max(0, player.punchAnim - dt);
      const pT = Math.sin((player.punchAnim / maxDur) * Math.PI);
      const isLeft = player.punchCombo === 1;
      if (player.parts.ArmR && !isLeft) player.parts.ArmR.rotation.x = -1.75 * pT;
      if (player.parts.ArmL && isLeft) player.parts.ArmL.rotation.x = -1.75 * pT;
    }

    for (const n of npcs) {
      const dx = player.pos.x - n.pos.x;
      const dz = player.pos.z - n.pos.z;
      const d = Math.hypot(dx, dz);
      const minD = 0.85;
      if (d > 0.001 && d < minD) {
        const push = minD - d;
        player.pos.x += (dx / d) * push * 0.65;
        player.pos.z += (dz / d) * push * 0.65;
        if (!n.isJobNpc) { n.pos.x -= (dx / d) * push * 0.35; n.pos.z -= (dz / d) * push * 0.35; }
      }
    }

    for (const v of vehicles) {
      resolveEntityCarOBB(player.pos, 0.46, v.pos, v.yaw, 0.98, 2.28);
    }

    for (const tc of trafficCars) {
      if (resolveEntityCarOBB(player.pos, 0.46, tc.pos, tc.yaw, 0.98, Math.max(2.1, tc.radius * 1.15))) {
        if (tc.speed > 5.5 && !isRolling && !isKnocked) {
          // Atropelamento real estilo GTA V (arremesso + queda + levantar)
          const kDirX = Math.sin(tc.yaw), kDirZ = Math.cos(tc.yaw);
          player.knockdownTimer = 1.35;
          player.velX = kDirX * Math.min(10.5, tc.speed * 0.85);
          player.velZ = kDirZ * Math.min(10.5, tc.speed * 0.85);
          player.velY = 4.2;
          player.grounded = false;
          const hitDmg = Math.min(28, Math.round(tc.speed * 1.6));
          if (!isPlayerSlowMoProtected()) {
            player.hp = Math.max(0, player.hp - hitDmg);
          }
          if (ui.hpFill) ui.hpFill.style.width = player.hp + '%';
          vibratePreset('crash_heavy', Math.min(1.2, 0.65 + tc.speed * 0.04));
          if (AudioFX && AudioFX.crash) AudioFX.crash('ped', Math.min(1.0, (tc.speed || 10) / 18));
          if (window.BrasilUAL2 && typeof window.BrasilUAL2.playOnce === 'function') {
            try { window.BrasilUAL2.playOnce('LayToIdle'); } catch (e) {}
          }
          if (player.hp <= 0) {
            respawnAtHospital('Você foi atropelado!');
            return;
          }
        }
        if (tc.speed > 5.0) tc.speed *= 0.2;
      }
    }
    // Revalida colisão com paredes DEPOIS dos empurrões de NPCs e carros (evita ser jogado para dentro de paredes!)
    resolveMapWallCollision(player.pos, _wallRad);

    if ((input.jumpPressed || keys['Space']) && player.grounded && !isKnocked && !isRolling) {
      if (player.crouching) {
        togglePlayerCrouch();
      } else {
        // Escalada / Vault automática se houver mureta/degrau à frente (0.45m a 1.65m)
        const fX = -Math.sin(player.yaw), fZ = -Math.cos(player.yaw);
        const aheadY = getWalkableGround(player.pos.x + fX * 0.95, player.pos.z + fZ * 0.95, player.pos.y + 1.65, 1.7);
        const stepH = aheadY !== null ? (aheadY - player.pos.y) : 0;
        if (mag > 0.2 && stepH >= 0.45 && stepH <= 1.65) {
          player.velY = Math.max(7.2, Math.sqrt(2 * 22 * (stepH + 0.35)));
          player.velX = fX * 3.8;
          player.velZ = fZ * 3.8;
          player.vaultTimer = 0.45;
          player.grounded = false;
          if (window.BrasilUAL2 && typeof window.BrasilUAL2.playOnce === 'function') {
            try { window.BrasilUAL2.playOnce('ClimbUp_1m'); } catch (e) {}
          }
          if (AudioFX && AudioFX.curbThump) AudioFX.curbThump(0.3);
        } else {
          player.velY = 5.4;
          player.grounded = false;
        }
      }
    }
    input.jumpPressed = false;

    const gy = getWalkableGround(player.pos.x, player.pos.z, player.pos.y);
    const waveSurfY = getWaveHeightAt(player.pos.x, player.pos.z, performance.now() * 0.001);
    const inWater = (isWaterAt(player.pos.x, player.pos.z) || (gy === null && player.pos.y <= waveSurfY + 0.55)) && player.pos.y <= waveSurfY + 0.55;
    if (inWater && !player.inWater && window.BrasilAudio && window.BrasilAudio.playWaterSplash) {
      const impactSpd = Math.min(1.5, Math.max(0.55, Math.abs(player.velY || 0) / 10.0));
      window.BrasilAudio.playWaterSplash(impactSpd);
    }
    player.inWater = inWater;

    if (inWater) {
      player.wetness = Math.min(1.0, (player.wetness || 0) + dt * 1.6);
      player.fallStartY = player.pos.y;
      player.airTime = 0;
      player.fallIntensity = 0;
      player.waterTimer = 0;
      // Arrasto suave na água (mantém velocidade suficiente para acionar o clipe Mixamo 'swim'!)
      const waterDrag = Math.pow(0.72, dt);
      player.velX *= waterDrag;
      player.velZ *= waterDrag;
      const diveHold = Boolean(keys['KeyC'] || keys['ShiftLeft'] || keys['ControlLeft']);
      const targetSwimY = diveHold ? (waveSurfY - 2.15) : (waveSurfY - 0.62);
      // Empuxo de Arquimedes acompanhando as ondas em tempo real
      player.velY += (targetSwimY - player.pos.y) * 12.0 * dt;
      player.velY *= Math.pow(0.18, dt);
      player.pos.y += player.velY * dt;
      if (player.pos.y < waveSurfY - 2.8) player.pos.y = waveSurfY - 2.8;
      player.grounded = true;
      // Quando Mixamo está ativo, deixa o clipe real 'swim' / 'tread_water' controlar o corpo e braços sem sobrescrever!
      const hasMixamoSwim = Boolean(window.BrasilMixamo && window.BrasilMixamo.update);
      if (hasMixamoSwim) {
        player.mesh.rotation.x += (0 - player.mesh.rotation.x) * Math.min(1, dt * 10.0);
      } else {
        const targetSwimPitch = mag > 0.08 ? (diveHold ? 0.78 : 0.48) : 0.06;
        player.mesh.rotation.x += (targetSwimPitch - player.mesh.rotation.x) * Math.min(1, dt * 8.0);
        const swimT = performance.now() * 0.001;
        const swimPhase = mag > 0.08 ? (swimT * (isSprinting ? 8.2 : 5.6)) : (swimT * 2.6);
        const swimSwing = Math.sin(swimPhase) * (mag > 0.08 ? 1.05 : 0.25);
        if (player.parts) {
          if (player.parts.ArmL) player.parts.ArmL.rotation.x = mag > 0.08 ? (-1.45 + swimSwing) : (-0.38 + swimSwing);
          if (player.parts.ArmR) player.parts.ArmR.rotation.x = mag > 0.08 ? (-1.45 - swimSwing) : (-0.38 - swimSwing);
          if (player.parts.LegL) player.parts.LegL.rotation.x = -swimSwing * 0.65;
          if (player.parts.LegR) player.parts.LegR.rotation.x = swimSwing * 0.65;
        }
      }
      clampOceanBounds(player.pos);
    } else {
      player.waterTimer = 0;
      if ((player.wetness || 0) > 0) {
        const dryRate = isSprinting ? 0.036 : 0.022;
        player.wetness = Math.max(0.0, player.wetness - dt * dryRate);
      }
      if ((player.crouchTimer || 0) > 0) {
        player.crouchTimer = Math.max(0, player.crouchTimer - dt);
      }
      clampOceanBounds(player.pos);
      if (gy === null && activeMapMode === 'ls' && !isWaterAt(player.pos.x, player.pos.z) && !isOutsideIsland(player.pos.x, player.pos.z)) {
        // Terreno remoto ainda carregando no Worker/localGrid: segura o jogador sem cair no vazio nem morrer!
        player.velY = 0;
        player.grounded = true;
        player.airTime = 0;
        player.fallIntensity = 0;
        player.fallStartY = player.pos.y;
      } else {
        // Blindagem pós-respawn no Hospital: segura o jogador na altura da calçada enquanto o chunk do mapa termina de carregar (evita cair no mar!)
        if ((player._spawnSafeTimer || 0) > 0) {
          player._spawnSafeTimer = Math.max(0, player._spawnSafeTimer - dt);
          if (gy !== null && Number.isFinite(gy) && gy > (activeMapMode === 'ls' ? 2.0 : -2.0)) {
            player.pos.y = gy;
            player.velY = 0;
            player.grounded = true;
            player.airTime = 0;
            player.fallIntensity = 0;
            player.fallStartY = gy;
            player._spawnSafeTimer = 0;
          } else {
            const safeY = Number.isFinite(player._spawnSafeY) ? player._spawnSafeY : Math.max(player.pos.y, 42.0);
            player.pos.y = safeY + 0.15;
            player.velY = 0;
            player.grounded = true;
            player.airTime = 0;
            player.fallIntensity = 0;
            player.fallStartY = player.pos.y;
            if (activeMapMode === 'ls' && window.BrasilLosSantos && window.BrasilLosSantos.updateStreaming) {
              try { window.BrasilLosSantos.updateStreaming(player.pos.x, player.pos.z, true, false); } catch (_) {}
            }
          }
        } else {
        const wasGrounded = Boolean(player.grounded);
        if (wasGrounded) {
          player.fallStartY = player.pos.y;
        }
        player.velY -= 22 * dt;
        player.pos.y += player.velY * dt;

        const groundSnapTol = (wasGrounded && player.velY <= 0.1) ? 0.44 : 0.08;
        if (gy !== null && player.pos.y <= gy + groundSnapTol && player.velY <= 0) {
          const fallHeight = Math.max(0, (player.fallStartY !== undefined ? player.fallStartY : player.pos.y) - gy);
          const impactVel = Math.abs(player.velY);
          const isChute = Boolean(window.BrasilGTA5Mechanics && window.BrasilGTA5Mechanics.isParachuting && window.BrasilGTA5Mechanics.isParachuting());
          if (!isChute && (fallHeight > 4.0 || impactVel > 13.5)) {
            const dmgFromHeight = Math.max(0, (fallHeight - 3.8) * 6.5);
            const dmgFromVel = Math.max(0, (impactVel - 13.0) * 5.2);
            const fallDmg = Math.min(95, Math.max(6, Math.round(Math.max(dmgFromHeight, dmgFromVel))));
            player.hp = Math.max(0, player.hp - fallDmg);
            ui.hpFill.style.width = player.hp + '%';
            player.crouchTimer = Math.min(0.65, 0.28 + fallHeight * 0.025);
            player.springVel = (player.springVel || 0) - Math.min(18, 6 + impactVel * 0.55);
            vibrate(Math.min(160, 45 + fallDmg * 1.4));
            camShakeTimer = Math.max(camShakeTimer, 0.28);
            camShakePower = Math.max(camShakePower, Math.min(0.45, 0.12 + fallDmg * 0.004));
            if (AudioFX && AudioFX.curbThump) AudioFX.curbThump(Math.min(1.0, 0.55 + fallDmg * 0.008));
            if (ui.screenFx) {
              ui.screenFx.classList.add('damage-flash');
              setTimeout(() => ui.screenFx && ui.screenFx.classList.remove('damage-flash'), 260);
            }
            showToast(`💥 Queda de ${fallHeight.toFixed(1)}m! -${fallDmg} HP`, 2200);
            if (player.hp <= 0) {
              respawnAtHospital('Você morreu na queda!');
              return;
            }
          } else if (impactVel > 6.5) {
            if (!isChute && !player._vehicleEjectedAir && curHorizSpeed > 3.2 && window.BrasilMixamo && window.BrasilMixamo.triggerDiveRoll) {
              window.BrasilMixamo.triggerDiveRoll(player);
            } else {
              player.crouchTimer = Math.max(player.crouchTimer || 0, 0.18);
            }
            player.springVel = (player.springVel || 0) - 5.5;
          }
          // Suaviza micro-degraus ao correr/andar (evita trepidação vertical em calçadas e descidas!)
          if (wasGrounded && Math.abs(gy - player.pos.y) <= 0.44) {
            player.pos.y += (gy - player.pos.y) * expFactor(28.0, dt);
          } else {
            player.pos.y = gy;
          }
          player.velY = 0;
          player.grounded = true;
          player.airTime = 0;
          player.fallIntensity = 0;
          player.fallStartY = player.pos.y;
        } else {
          player.grounded = false;
          player.airTime = (player.airTime || 0) + dt;
          if (player.fallStartY === undefined || player.pos.y > player.fallStartY) {
            player.fallStartY = player.pos.y;
          }
          const targetFall = (player.velY < -6.5 || player.airTime > 0.45)
            ? Math.max(0, Math.min(1, Math.max((-player.velY - 5.5) / 13.0, (player.airTime - 0.35) * 1.4)))
            : 0;
          player.fallIntensity = (player.fallIntensity || 0) + (targetFall - (player.fallIntensity || 0)) * Math.min(1, dt * 8.0);
          if (gy === null && player.pos.y < waveSurfY - 2.2) {
            // Caiu no mar: flutua e nada normalmente com Mixamo em vez de morrer!
            player.pos.y = waveSurfY - 0.62;
            player.velY = 0;
            player.inWater = true;
            player.grounded = true;
            player.airTime = 0;
            player.fallIntensity = 0;
          } else if (player.pos.y < -36) {
            respawnAtHospital('Caiu fora do mapa!');
            return;
          }
        }
        }
      }
      const fInt = player.fallIntensity || 0;
      if (isKnocked) {
        const kProg = Math.min(1, (player.knockdownTimer || 0) / 1.35);
        player.mesh.rotation.x = -1.42 * Math.sin(kProg * Math.PI * 0.75);
      } else if (isRolling) {
        const rProg = 1.0 - (player.rollTimer / (player.rollDuration || 0.50));
        player.mesh.rotation.x = rProg * Math.PI * 2.0;
      } else {
        player.mesh.rotation.x = fInt > 0.05
          ? (0.26 * fInt + Math.sin(performance.now() * 0.015) * 0.05 * fInt)
          : (player.pitchLean || 0);
      }
    }

    player.mesh.position.copy(player.pos);
    if (!inWater && isRolling) {
      // Compensa pivô nos pés: centro do corpo a 0.64m mantém a cambalhota 100% ACIMA do asfalto!
      const rProg = 1.0 - (player.rollTimer / (player.rollDuration || 0.50));
      const rollAng = rProg * Math.PI * 2.0;
      player.mesh.position.y += 0.64 * (1.0 - Math.cos(rollAng));
    }
    // npc_outer_plane.glb tem o rosto voltado para +Z em Three.js, então somamos Math.PI para andar sempre de frente!
    player.mesh.rotation.y = player.yaw + Math.PI;
    player.mesh.rotation.z = inWater ? 0 : (player.turnLean || 0);
    applyPlayerWetnessVisual(player.wetness || 0);
    const phaseRate = (Math.PI * 2 * curHorizSpeed) / (GTA.strideBase + GTA.stridePerMs * curHorizSpeed);
    const animTimeScale = curHorizSpeed > 0.35 ? Math.max(0.6, phaseRate / 6.4) : 1.0;
    if (player.isMixamoAnim && player.mixer && player.mixamoActions) {
      const acts = player.mixamoActions;
      if ((player.mixamoPunchTimer || 0) > 0) {
        player.mixamoPunchTimer = Math.max(0, player.mixamoPunchTimer - dt);
        player.mixer.update(dt);
      } else {
        let wantState = 'idle';
        let tScale = 1.0;
        const coolManCyclesPerSec = phaseRate / (Math.PI * 2);
        if ((isSprinting || curHorizSpeed >= 4.6) && acts.run) {
          wantState = 'run';
          const runDur = acts.run.getClip() ? acts.run.getClip().duration : 0.567;
          tScale = Math.max(0.60, Math.min(1.05, coolManCyclesPerSec * runDur));
        } else if (curHorizSpeed >= 0.35 && acts.walk) {
          wantState = 'walk';
          const walkDur = acts.walk.getClip() ? acts.walk.getClip().duration : 1.067;
          tScale = Math.max(0.50, Math.min(1.18, coolManCyclesPerSec * walkDur));
        } else {
          wantState = acts.idle ? 'idle' : (acts.walk ? 'walk' : 'run');
        }
        if (wantState && acts[wantState] && player.mixamoState !== wantState) {
          const prevAct = player.mixamoState ? acts[player.mixamoState] : null;
          const nextAct = acts[wantState];
          nextAct.reset().setEffectiveTimeScale(tScale).setEffectiveWeight(1.0).play();
          if (prevAct && prevAct !== nextAct) {
            prevAct.crossFadeTo(nextAct, player.mixamoState === 'punch' ? 0.14 : 0.20, false);
          }
          player.mixamoState = wantState;
        } else if (wantState && acts[wantState]) {
          acts[wantState].setEffectiveTimeScale(tScale);
        }
        player.mixer.update(dt);
      }
      updateMixamoFaceAndHairPhysics(player, dt, curHorizSpeed);
    } else if (
      player.isCustomChar &&
      window.BrasilMixamo &&
      window.BrasilMixamo.isReady() &&
      !player.ual2Clip
    ) {
      if ((player.weaponRecoilTimer || 0) > 0) player.weaponRecoilTimer = Math.max(0, player.weaponRecoilTimer - dt);
      if ((player.weaponAimTimer || 0) > 0 && !player.aiming) player.weaponAimTimer = Math.max(0, player.weaponAimTimer - dt);
      const seqWalk = Boolean(interiorDoorState && interiorDoorState.seqMode);
      const effSpeed = seqWalk ? Math.max(curHorizSpeed, 2.2) : curHorizSpeed;
      const isArmedFoot = Boolean(player.weaponEquippedId && !player.inCar);
      const isFiringNow = isArmedFoot && Boolean((player.weaponRecoilTimer || 0) > 0.02 || player.aiming || (player.weaponAimTimer || 0) > 0.25);
      const isCrouchNow = Boolean(player.crouching) || (player.crouchTimer || 0) > 0;
      if (player._vehicleEjectedAir && player.grounded) {
        player._vehicleEjectedAir = false;
        if (window.BrasilMixamo && window.BrasilMixamo.triggerEjectImpact) {
          window.BrasilMixamo.triggerEjectImpact(player);
        }
        vibrate(75);
      }
      const isRollNow = false;
      const needDoorOverride = (player.doorPushTimer || 0) > 0.02;
      if (needDoorOverride) {
        animateJobNpcBones(player, dt * animTimeScale, curHorizSpeed > 0.35 || seqWalk);
        window.BrasilMixamo.updatePlayer(player, dt, { speed: effSpeed, isSprinting, phaseRate, lowerBodyOnly: true });
      } else {
        const prevYawMix = player._prevMixYaw !== undefined ? player._prevMixYaw : player.yaw;
        let dYawMix = player.yaw - prevYawMix;
        while (dYawMix > Math.PI) dYawMix -= Math.PI * 2;
        while (dYawMix < -Math.PI) dYawMix += Math.PI * 2;
        player._prevMixYaw = player.yaw;
        const mixTurnRate = dt > 0.001 ? (dYawMix / dt) : 0;
        const isFiringNow = isArmedFoot && Boolean((player.weaponRecoilTimer || 0) > 0.02);
        const isAimingNow = isArmedFoot && Boolean(player.aiming || (player.weaponAimTimer || 0) > 0.25);
        window.BrasilMixamo.updatePlayer(player, dt, {
          speed: effSpeed,
          isSprinting,
          phaseRate,
          turnRate: mixTurnRate,
          armed: isArmedFoot,
          weaponCat: player.weaponCat || '',
          isAiming: isAimingNow,
          isFiring: isFiringNow,
          isCrouching: isCrouchNow,
          inWater: Boolean(inWater),
          grounded: player.grounded !== false && Math.abs(player.velY || 0) <= 1.2,
          velY: player.velY || 0,
          isRolling: isRollNow,
          isDead: Boolean(player.dead),
          hp: player.hp,
          isFemale: Boolean(player.isFemale)
        });
      }
    } else {
      animateJobNpcBones(player, dt * animTimeScale, curHorizSpeed > 0.35 || (interiorDoorState && !!interiorDoorState.seqMode));
    }
    if (activeGta5Interior) updateInteriorDoor(dt);

    nearestCar = null;
    let bestCDist = 6.5;
    for (const v of vehicles) {
      const maxD = v.isHelicopter ? 6.5 : 4.5;
      const d = v.pos.distanceTo(player.pos);
      if (d < maxD && d < bestCDist) { bestCDist = d; nearestCar = v; }
    }
    if (!nearestCar && !player.inCar) {
      let bestTDist = 4.5;
      for (const tc of trafficCars) {
        if (!tc || !tc.pos) continue;
        const d = tc.pos.distanceTo(player.pos);
        if (d < bestTDist) { bestTDist = d; nearestCar = tc; }
      }
    }
    ui.btnEnterCar.classList.toggle('hidden', !nearestCar);
    if (ui.btnParkCar) ui.btnParkCar.classList.toggle('hidden', !nearestCar || !!player.inCar || !!nearestCar.isTraffic);
    if (nearestCar) {
      const span = ui.btnEnterCar.querySelector('span');
      const owned = Array.isArray(save.ownedVehicles) ? save.ownedVehicles : ['saveiro_brasil', 'car_gol'];
      if (nearestCar.isTraffic) {
        if (span) span.textContent = 'ROUBAR';
      } else if (nearestCar.isJobNpcCar || (!nearestCar.isStolenTraffic && !owned.includes(nearestCar.type))) {
        if (span) span.textContent = 'TRANCADO';
      } else {
        const previewSeat = chooseSeatForPlayer(nearestCar);
        if (span) {
          if (!previewSeat) span.textContent = 'LOTADO';
          else if (previewSeat.id === 'driver') span.textContent = 'ENTRAR';
          else if (previewSeat.id === 'front_pass') span.textContent = 'CARONA';
          else span.textContent = 'TRÁS';
        }
      }
    }

    nearestProp = null;
    let bestPDist = 3.8;
    for (const p of rpProps) {
      const d = p.pos.distanceTo(player.pos);
      if (d < bestPDist) { bestPDist = d; nearestProp = p; }
    }
    if (jobNpcRef && jobNpcRef.followingPlayer && !jobNpcRef.dead) {
      const dn = jobNpcRef.pos.distanceTo(player.pos);
      if (dn < 4.5) {
        nearestProp = { type: 'job_npc', npc: jobNpcRef };
      }
    }
    if (!player.inCar && activeMapMode === 'lc') {
      let bestGDist = 3.8;
      for (let gi = 0; gi < MISSION_GIVERS.length; gi++) {
        const g = MISSION_GIVERS[gi];
        if (!g.hasIcon) continue;
        const dg = Math.hypot(player.pos.x - g.x, player.pos.z - g.z);
        if (dg < bestGDist) {
          bestGDist = dg;
          nearestProp = { type: 'mission_giver', giver: g };
        }
      }
    }
    if (!nearestProp && !player.inCar) {
      let bestPedDist = 3.0;
      for (const n of npcs) {
        if (!n || n.isJobNpc || n.dead || n.knockTimer > 0) continue;
        const dn = n.pos.distanceTo(player.pos);
        if (dn < bestPedDist) {
          bestPedDist = dn;
          nearestProp = { type: 'pedestrian', npc: n };
        }
      }
    }
    ui.btnInteract.classList.toggle('hidden', !nearestProp);
    const interactSpan = ui.btnInteract.querySelector('span');
    if (interactSpan) {
      interactSpan.textContent = (nearestProp && nearestProp.type === 'mission_giver') ? 'Falar' : 'Falar/RP';
    }
  }

  function updateHelicopterPhysics(dt) {
    const heli = player.inCar;
    if (!heli || !heli.isHelicopter) return;
    if (carAccessAnim.active && carAccessAnim.mode === 'exit' && carAccessAnim.car === heli) {
      heli.engineOn = false;
      return;
    }
    heli.engineOn = !heli.broken;

    const up = input.heliUp || padState.heliUp || keys['Space'] || keys['KeyE'] || keys['PageUp'];
    const down = input.heliDown || padState.heliDown || keys['ShiftLeft'] || keys['KeyC'] || keys['PageDown'];
    const fwd = input.heliFwd || keys['KeyW'] || keys['ArrowUp'];
    const back = input.heliBack || keys['KeyS'] || keys['ArrowDown'];
    const left = input.heliLeft || keys['KeyA'] || keys['ArrowLeft'];
    const right = input.heliRight || keys['KeyD'] || keys['ArrowRight'];
    const yawL = input.heliYawL || keys['KeyQ'];
    const yawR = input.heliYawR || keys['KeyZ'];

    const manualInput = up || down || fwd || back || left || right || yawL || yawR ||
      (padState.active && (Math.abs(padState.heliPitch || 0) > 0.15 || Math.abs(padState.heliRoll || 0) > 0.15));
    if (heli.autopilot && manualInput) {
      heli.autopilot = false;
      heli.autopilotPad = null;
      if (el('btnHeliAutopilot')) el('btnHeliAutopilot').classList.remove('on');
      showToast('🧭 Piloto Automático: controle manual assumido', 2000);
    }

    const rpm = heli.rotorRpm || 0;
    let pitchCmd = Math.max(-1, Math.min(1, ((fwd ? 1 : 0) - (back ? 1 : 0)) + (padState.active ? (padState.heliPitch || 0) : 0)));
    let rollCmd = Math.max(-1, Math.min(1, ((left ? 1 : 0) - (right ? 1 : 0)) + (padState.active ? (padState.heliRoll || 0) : 0)));
    let yawCmd = Math.max(-1, Math.min(1, ((yawL ? 1 : 0) - (yawR ? 1 : 0)) + (padState.active ? (padState.heliYaw || 0) : 0)));
    let colCmd = (up ? 1 : 0) - (down ? 1 : 0);

    if (heli.autopilot && heli.autopilotPad && !heli.broken) {
      const pad = heli.autopilotPad;
      const tx = activeMapMode === 'ls' ? (pad.ux - LS_HORIZON_OFFSET_X) : pad.ux;
      const tz = activeMapMode === 'ls' ? (pad.uz - LS_HORIZON_OFFSET_Z) : pad.uz;
      const dx = tx - heli.pos.x;
      const dz = tz - heli.pos.z;
      const dist = Math.hypot(dx, dz);
      const horizSpdNow = Math.hypot(heli.vel.x, heli.vel.z);

      if (heli.grounded && dist < 24.0) {
        heli.autopilot = false;
        heli.autopilotPad = null;
        heli._apLandWait = 0;
        heli._apAvoidSide = 0;
        heli._apAvoidHold = 0;
        if (el('btnHeliAutopilot')) el('btnHeliAutopilot').classList.remove('on');
        showToast(`🛬 Pousou no heliporto: ${pad.name}!`, 3500);
      } else {
        const dirX = dist > 0.4 ? dx / dist : 0;
        const dirZ = dist > 0.4 ? dz / dist : 0;
        const sideX = -dirZ;
        const sideZ = dirX;
        const curGroundTop = getGroundHeight(heli.pos.x, heli.pos.z) ?? 0;

        // Sonda relevo/montanhas com grande antecedência (até 950m à frente) para subir suavemente BEM ACIMA sem desviar bruscamente!
        let maxRouteTerrain = curGroundTop;
        const lookAheadDists = [60, 140, 260, 420, 650, 920];
        for (let i = 0; i < lookAheadDists.length; i++) {
          const d = lookAheadDists[i];
          if (d >= Math.max(40, dist - 25)) break;
          for (let lat = -1; lat <= 1; lat++) {
            const px = heli.pos.x + dirX * d + sideX * (lat * 24.0);
            const pz = heli.pos.z + dirZ * d + sideZ * (lat * 24.0);
            const th = getGroundHeight(px, pz);
            if (th !== null && th > maxRouteTerrain) maxRouteTerrain = th;
          }
        }

        // Altitude de cruzeiro segura sempre acima das montanhas e prédios (suavizada para evitar trancos)
        const minSafeCruise = activeMapMode === 'ls' ? 380 : 240;
        const rawCruiseAlt = Math.min(
          920,
          Math.max(curGroundTop + 105, maxRouteTerrain + 120, (pad.y || 20) + 120, minSafeCruise)
        );
        if (!Number.isFinite(heli._apSmoothAlt)) heli._apSmoothAlt = Math.max(heli.pos.y, rawCruiseAlt);
        heli._apSmoothAlt += (rawCruiseAlt - heli._apSmoothAlt) * Math.min(1, dt * 1.35);
        const cruiseAlt = heli._apSmoothAlt;

        // Navegação direta e suave ao destino (sem guinadas bruscas laterais!)
        const targetYaw = Math.atan2(dirX, dirZ);
        let dyaw = targetYaw - heli.yaw;
        while (dyaw > Math.PI) dyaw -= Math.PI * 2;
        while (dyaw < -Math.PI) dyaw += Math.PI * 2;
        if (dist > 6.0) {
          yawCmd = Math.max(-0.55, Math.min(0.55, dyaw * 1.15));
        }

        const fSignNow = heli.forwardSign || 1;
        const fX = Math.sin(heli.yaw) * fSignNow;
        const fZ = Math.cos(heli.yaw) * fSignNow;
        const rX = fZ, rZ = -fX;
        const maxSpd = heli.maxTopSpeedMs || (400 / 3.6);
        let desiredSpd = dist > 320 ? maxSpd : dist > 45 ? Math.min(maxSpd, dist * 0.34) : dist > 3.5 ? Math.max(2.6, dist * 0.30) : 0;

        // Decolagem e subida inicial: ganha altitude segura suavemente antes de acelerar ao máximo
        const climbMargin = Math.max(curGroundTop + 55, maxRouteTerrain + 45);
        if (dist > 65 && heli.pos.y < climbMargin) {
          const climbFrac = Math.max(0.22, Math.min(1.0, (heli.pos.y - curGroundTop) / 55));
          desiredSpd = Math.min(desiredSpd, 14.0 + climbFrac * 42.0);
        }

        const wantVx = dirX * desiredSpd;
        const wantVz = dirZ * desiredSpd;
        const errVx = wantVx - heli.vel.x;
        const errVz = wantVz - heli.vel.z;
        const errFwd = errVx * fX + errVz * fZ;
        const errLat = errVx * rX + errVz * rZ;

        if (rpm >= 0.65) {
          pitchCmd = Math.max(-0.68, Math.min(0.88, errFwd * 0.095));
          rollCmd = Math.max(-0.45, Math.min(0.45, errLat * 0.085));
        }

        // Controle proporcional suave do coletivo (subida/cruzeiro/descida fluida como helicóptero real)
        if (dist > 55) {
          heli._apHdPrimed = false;
          const altErr = cruiseAlt - heli.pos.y;
          const wantVy = Math.max(-10.0, Math.min(18.0, altErr * 0.45));
          colCmd = Math.max(-0.75, Math.min(1.0, (wantVy - (heli.velY || 0)) * 0.16));
        } else {
          if (activeMapMode === 'ls' && window.BrasilLosSantos && !heli._apHdPrimed) {
            heli._apHdPrimed = true;
            try { window.BrasilLosSantos.updateStreaming(tx, tz, true, false); } catch (e) {}
          }
          const realG = getGroundHeight(tx, tz, heli.pos.y);
          const padGround = realG !== null ? realG : (pad.y ?? 20);
          const targetAlt = dist > 14 ? (padGround + Math.max(12, (dist - 12) * 1.45)) : padGround;
          const altDiff = heli.pos.y - targetAlt;
          if (dist < 16.0 && horizSpdNow < 11.0) {
            const wantDescent = altDiff > 24 ? -9.5 : altDiff > 7 ? -4.5 : -2.0;
            colCmd = Math.max(-0.75, Math.min(0.85, (wantDescent - (heli.velY || 0)) * 0.22));
          } else {
            const wantVy = Math.max(-9.0, Math.min(12.0, -altDiff * 0.42));
            colCmd = Math.max(-0.75, Math.min(0.95, (wantVy - (heli.velY || 0)) * 0.18));
          }
        }
      }
    }
    heli.collectiveLoad = colCmd > 0 ? 1.0 : (colCmd < 0 ? 0.15 : (heli.grounded ? 0.25 : 0.65));

    // Coletivo & Sustentação Realista (só decola com rotor >= 72% RPM)
    const gravity = 9.81;
    const groundY = getGroundHeight(heli.pos.x, heli.pos.z) ?? 0;
    const altAboveGround = Math.max(0, heli.pos.y - groundY);
    const groundEffect = altAboveGround < 4.5 ? (1.0 + (1.0 - altAboveGround / 4.5) * 0.16) : 1.0;

    // Inclinar o disco do rotor reduz componente vertical de sustentação (cos(pitch) * cos(roll))
    const tiltCos = Math.max(0.75, Math.cos(heli.pitch || 0) * Math.cos(heli.roll || 0));
    if (rpm >= 0.65 && !heli.broken) {
      const rpmLiftFactor = Math.min(1.16, (rpm - 0.45) / 0.50);
      let targetLift = gravity;
      if (colCmd > 0) {
        targetLift = gravity + 24.0;
      } else if (colCmd < 0) {
        targetLift = gravity - 14.0;
      } else if (heli.autoHover !== false && !heli.grounded) {
        // Auto-hover estabiliza rapidamente a velocidade vertical em 0
        targetLift = gravity - Math.max(-7.5, Math.min(7.5, heli.velY * 4.0));
      } else if (heli.grounded) {
        targetLift = gravity * 0.85;
      }
      const netAccelY = (targetLift * rpmLiftFactor * groundEffect * tiltCos) - gravity;
      heli.velY += netAccelY * dt;
      heli.velY = Math.max(-26.0, Math.min(32.0, heli.velY));
    } else {
      heli.velY -= gravity * dt;
      if (heli.grounded && heli.velY < 0) heli.velY = 0;
    }

    // Cíclico (Pitch & Roll) e Pedais Anti-Torque (Yaw) ágeis
    const targetPitch = (!heli.grounded && rpm >= 0.60) ? (pitchCmd * 0.56) : (pitchCmd * 0.10);
    const targetRoll = (!heli.grounded && rpm >= 0.60) ? (rollCmd * 0.60) : (rollCmd * 0.08);
    heli.pitch += (targetPitch - (heli.pitch || 0)) * Math.min(1, dt * 7.2);
    heli.roll += (targetRoll - (heli.roll || 0)) * Math.min(1, dt * 7.5);

    if (!heli.grounded && rpm >= 0.60) {
      // Pedais de cauda + curva coordenada ao inclinar lateralmente
      const yawRate = yawCmd * 2.4 + rollCmd * 1.0;
      heli.yaw += yawRate * dt;
    } else if (rpm >= 0.65 && Math.abs(yawCmd) > 0) {
      heli.yaw += yawCmd * 1.2 * dt;
    }

    // Vetor de empuxo horizontal gerado pela inclinação do disco do rotor principal
    const fSign = heli.forwardSign || 1;
    const sinY = Math.sin(heli.yaw);
    const cosY = Math.cos(heli.yaw);
    const fwdX = sinY * fSign;
    const fwdZ = cosY * fSign;
    const rightX = fwdZ;
    const rightZ = -fwdX;

    if (!heli.grounded && rpm >= 0.62) {
      const thrustMag = 125.0 * Math.min(1.18, rpm);
      const accelFwd = Math.sin(heli.pitch) * thrustMag;
      const accelLat = Math.sin(heli.roll) * thrustMag * 0.92;
      heli.vel.x += (fwdX * accelFwd + rightX * accelLat) * dt;
      heli.vel.z += (fwdZ * accelFwd + rightZ * accelLat) * dt;
    }

    // Arrasto aerodinâmico balanceado (permite atingir 400 km/h em cruzeiro e freio suave ao soltar)
    const horizSpd = Math.hypot(heli.vel.x, heli.vel.z);
    const neutralStick = Math.abs(pitchCmd) < 0.05 && Math.abs(rollCmd) < 0.05;
    const drag = heli.grounded ? 5.5 : ((neutralStick && heli.autoHover !== false ? 0.85 : 0.11) + horizSpd * 0.0018);
    const dragFactor = Math.max(0, 1.0 - drag * dt);
    heli.vel.x *= dragFactor;
    heli.vel.z *= dragFactor;

    const maxHoriz = heli.maxTopSpeedMs || (400 / 3.6);
    if (horizSpd > maxHoriz) {
      const k = maxHoriz / horizSpd;
      heli.vel.x *= k;
      heli.vel.z *= k;
    }

    // Movimento horizontal com colisão leve (3 amostras/frame) contra prédios e encostas de montanhas
    const nextX = heli.pos.x + heli.vel.x * dt;
    const nextZ = heli.pos.z + heli.vel.z * dt;
    const stepClearance = 1.9;
    const probeX = nextX + (heli.vel.x >= 0 ? 2.8 : -2.8);
    const terrNextX = getGroundHeight(probeX, heli.pos.z, null);
    const blockedX = isSolidMapCell(nextX, heli.pos.z, heli.pos.y + 1.2, 0.4) ||
      (terrNextX !== null && terrNextX > heli.pos.y + stepClearance);
    if (!blockedX) {
      heli.pos.x = nextX;
    } else {
      if (Math.abs(heli.vel.x) > 14 && AudioFX && AudioFX.crash) AudioFX.crash();
      heli.vel.x *= -0.25;
    }
    const probeZ = nextZ + (heli.vel.z >= 0 ? 2.8 : -2.8);
    const terrNextZ = getGroundHeight(heli.pos.x, probeZ, null);
    const blockedZ = isSolidMapCell(heli.pos.x, nextZ, heli.pos.y + 1.2, 0.4) ||
      (terrNextZ !== null && terrNextZ > heli.pos.y + stepClearance);
    if (!blockedZ) {
      heli.pos.z = nextZ;
    } else {
      if (Math.abs(heli.vel.z) > 14 && AudioFX && AudioFX.crash) AudioFX.crash();
      heli.vel.z *= -0.25;
    }

    // Movimento vertical & pouso em chão, picos de montanhas, telhados, heliporto, ponte ou superfície da água
    heli.pos.y += heli.velY * dt;
    let rawGroundY = getGroundHeight(heli.pos.x, heli.pos.z, null);
    if (rawGroundY !== null && (heli.pos.y - rawGroundY) < 12.0) {
      // Só amostra pontos dos esquis quando próximo do terreno/pico
      const g1 = getGroundHeight(heli.pos.x + 2.8, heli.pos.z, null);
      const g2 = getGroundHeight(heli.pos.x - 2.8, heli.pos.z, null);
      const g3 = getGroundHeight(heli.pos.x, heli.pos.z + 2.8, null);
      const g4 = getGroundHeight(heli.pos.x, heli.pos.z - 2.8, null);
      if (g1 !== null && g1 > rawGroundY) rawGroundY = g1;
      if (g2 !== null && g2 > rawGroundY) rawGroundY = g2;
      if (g3 !== null && g3 > rawGroundY) rawGroundY = g3;
      if (g4 !== null && g4 > rawGroundY) rawGroundY = g4;
    }
    if (rawGroundY === null) {
      const skidOffsets = [[2.2, 0], [-2.2, 0], [0, 2.2], [0, -2.2]];
      for (const [ox, oz] of skidOffsets) {
        const by = getBridgeGroundY(heli.pos.x + ox, heli.pos.z + oz);
        if (by !== null && (rawGroundY === null || by > rawGroundY)) rawGroundY = by;
      }
    }
    const waterSurfY = getWaveHeightAt(heli.pos.x, heli.pos.z, performance.now() * 0.001);
    const overWater = rawGroundY === null;
    const newGroundY = overWater ? (waterSurfY - 0.15) : rawGroundY;
    if (heli.pos.y <= newGroundY + 0.04) {
      if (overWater) {
        heli.vel.multiplyScalar(Math.max(0, 1 - dt * 4.5));
        heli.pos.y = newGroundY + 0.03;
        if (heli.velY < 0) heli.velY = 0;
        if (!heli.grounded) _lsFastFlyingLatch = false;
        heli.grounded = true;
      } else {
        if (heli.velY < -14.5) {
          const dmg = Math.min(45, Math.round((-heli.velY - 12) * 3.5));
          heli.hp = Math.max(5, heli.hp - dmg);
          AudioFX.crash();
          showToast(`💥 Pouso brusco! -${dmg}% integridade`);
        }
        heli.pos.y = newGroundY + 0.03;
        if (heli.velY < 0) heli.velY = 0;
        if (!heli.grounded) _lsFastFlyingLatch = false;
        heli.grounded = true;
      }
    } else {
      heli.grounded = false;
    }
    if (heli.pos.y > 1000) {
      heli.pos.y = 1000;
      if (heli.velY > 0) heli.velY = 0;
    }
    if (!heli.grounded) checkSeamlessFlightCitySwitch();

    heli.speed = Math.hypot(heli.vel.x, heli.vel.z);
    heli.steerAngle = rollCmd * 0.7;
    if (ui.heliTelemetryBadge) {
      const altM = Math.max(0, Math.round(heli.pos.y - (newGroundY ?? 0)));
      const spdKmh = Math.round(heli.speed * 3.6);
      const rpmPct = Math.round(rpm * 100);
      if (ui.heliAltVal && ui._lastHeliAlt !== altM) { ui._lastHeliAlt = altM; ui.heliAltVal.textContent = String(altM); }
      if (ui.heliSpdVal && ui._lastHeliSpd !== spdKmh) { ui._lastHeliSpd = spdKmh; ui.heliSpdVal.textContent = String(spdKmh); }
      if (ui.heliRpmVal && ui._lastHeliRpm !== rpmPct) { ui._lastHeliRpm = rpmPct; ui.heliRpmVal.textContent = String(rpmPct); }
    }
  }

  function updateDrivingApex(dt) {
    const car = player.inCar;
    const fSign = car.forwardSign || -1;
    const gas = input.gas || padState.gas || keys['KeyW'] || keys['ArrowUp'];
    const keyBrake = keys['KeyS'] || keys['ArrowDown'];
    const brake = input.brake || padState.brake || keyBrake;
    const reverse = Boolean(input.reverse || padState.reverse);
    const left = input.left || keys['KeyA'] || keys['ArrowLeft'];
    const right = input.right || keys['KeyD'] || keys['ArrowRight'];
    const drift = input.drift || padState.drift || keys['Space'];
    const nitroBtn = input.nitro || padState.nitro || keys['ShiftLeft'];

    if (save.steerMode === 'gyro') {
      input.gyroSteer += (input.gyroTarget - input.gyroSteer) * Math.min(1, dt * 14.0);
    } else {
      input.gyroSteer = 0;
    }
    const targetSteer = padState.active && Math.abs(padState.steer) > 0.05
      ? -padState.steer
      : (save.steerMode === 'gyro'
          ? Math.max(-1, Math.min(1, input.gyroSteer + (left ? 1 : 0) - (right ? 1 : 0)))
          : ((left ? 1 : 0) - (right ? 1 : 0)));
    const steerResp = Math.abs(targetSteer) < 0.05 ? 15.0 : 12.5;
    car.steerAngle += (targetSteer - car.steerAngle) * Math.min(1, dt * steerResp);

    const forwardDir = new THREE.Vector3(Math.sin(car.yaw) * fSign, 0, Math.cos(car.yaw) * fSign);
    const rightDir = new THREE.Vector3(forwardDir.z, 0, -forwardDir.x);

    const forwardSpeed = car.vel.dot(forwardDir);
    const lateralSpeed = car.vel.dot(rightDir);
    const speedKmh = Math.abs(forwardSpeed) * 3.6;

    // Se motor fundiu ou rodas foram arrancadas/destruídas, é impossível acelerar/rodar!
    if (car.engineDead || car.wheelsDisabled) {
      car.broken = true;
      car.nitroActive = false;
      ui.screenFx.classList.remove('nitro-active');
      if (gas || reverse) {
        const nowWarn = performance.now();
        if (!car._lastDeadToastMs || nowWarn - car._lastDeadToastMs > 3200) {
          car._lastDeadToastMs = nowWarn;
          showToast(car.wheelsDisabled ? '🛞 Sem roda — carro imobilizado! Chame outro ou repare.' : '💥 Motor fundido — carro não liga mais!');
          AudioFX.updateEngine(false, 0);
        }
      }
    }

    // Nitro igual ao Apex Overdrive 3D
    car.nitroActive = Boolean(!car.broken && nitroBtn && car.nitro > 1.0 && gas && forwardSpeed > 3.0);
    if (car.nitroActive) {
      car.nitro = Math.max(0, car.nitro - 24.0 * dt);
      if (Math.random() < 0.35) vibrateRumble(0.28, 0.52, 34);
    } else {
      car.nitro = Math.min(100, car.nitro + (4.0 + Math.abs(lateralSpeed) * 0.45) * dt);
    }
    ui.screenFx.classList.toggle('nitro-active', car.nitroActive);

    const topMs = car.apexPhysics
      ? (car.nitroActive ? (348 / 3.6) : car.maxTopSpeedMs)
      : (car.nitroActive ? car.maxTopSpeedMs * 1.22 : car.maxTopSpeedMs);
    const throttleAmt = (padState.active && padState.gasAmount > 0.05 && !input.gas && !keys['KeyW'] && !keys['ArrowUp'])
      ? padState.gasAmount
      : (gas ? 1.0 : 0.0);
    const burnoutAllowed = save.burnoutEnabled !== false;
    const prevBurnout = Boolean(car.burnoutActive);
    const wantBurnout = !car.broken && car.grounded && burnoutAllowed && gas && brake && Math.abs(forwardSpeed) < 3.5;
    let accelForce = 0;
    let holdStopped = false;
    if (wantBurnout) {
      car.burnoutActive = true;
      car.burnoutHeat = Math.min(1.0, (car.burnoutHeat || 0) + dt * 1.45);
      car.inReverseGear = false;
      car.reverseHoldTimer = 0;
      car.launchBoostTimer = 0;
      holdStopped = true;
      car.vel.multiplyScalar(Math.max(0, 1.0 - dt * 14.0));
      if (car.vel.lengthSq() < 0.03) car.vel.set(0, 0, 0);
      // Permite girar a traseira no lugar (zerinho) se virar o volante durante o burnout
      if (Math.abs(car.steerAngle) > 0.12) {
        car.yaw += car.steerAngle * 1.35 * car.burnoutHeat * dt;
      }
      if (Math.random() < 0.35) vibrateRumble(0.45 * (car.burnoutHeat || 0.5), 0.72 * (car.burnoutHeat || 0.5), 38);
      camShakeTimer = Math.max(camShakeTimer, 0.08);
      camShakePower = Math.max(camShakePower, 0.042 * car.burnoutHeat);
    } else {
      // Arrancada explosiva (Launch Control) se soltar o freio mantendo acelerador com pneu quente
      if (prevBurnout && gas && !brake && (car.burnoutHeat || 0) > 0.35 && !car.broken) {
        car.launchBoostTimer = 0.72;
        vibrate(28);
      }
      car.burnoutActive = false;
      car.burnoutHeat = Math.max(0, (car.burnoutHeat || 0) - dt * 1.25);
      if (car.launchBoostTimer > 0) car.launchBoostTimer = Math.max(0, car.launchBoostTimer - dt);
    }

    if (!car.broken && !wantBurnout) {
      if (gas && brake && burnoutAllowed) {
        // Freio + Acelerador em movimento: segura forte até parar e entrar no burnout
        car.inReverseGear = false;
        car.reverseHoldTimer = 0;
        accelForce = forwardSpeed > 0 ? -38.0 : 38.0;
      } else if (gas) {
        car.inReverseGear = false;
        car.reverseHoldTimer = 0;
        if (forwardSpeed < -0.3) {
          // Estava dando ré: freia a ré primeiro antes de ir pra frente
          accelForce = 32.0;
        } else {
          const speedRatio = Math.min(1, Math.max(0, forwardSpeed / topMs));
          const launchMul = (car.launchBoostTimer > 0) ? 1.38 : 1.0;
          const curveDrop = car.apexPhysics ? 0.62 : 0.68;
          const nitroMul = car.nitroActive ? (car.apexPhysics ? 1.55 : 1.48) : 1.0;
          accelForce = car.accelPower * throttleAmt * (1.0 - speedRatio * curveDrop) * nitroMul * launchMul;
        }
      } else if (reverse) {
        // Botão dedicado de RÉ: se estiver andando pra frente freia, senão engata ré direto!
        if (forwardSpeed > 0.38) {
          car.inReverseGear = false;
          accelForce = -34.0 * (car.brakeMult || 1.0);
        } else {
          car.inReverseGear = true;
          const maxRevMs = 11.2;
          const revRatio = Math.min(1, Math.max(0, -forwardSpeed / maxRevMs));
          accelForce = -11.0 * (1.0 - revRatio * 0.85);
        }
      } else if (brake) {
        if (forwardSpeed > 0.38) {
          // Indo para frente: FREIA ATÉ PARAR (sem engatar ré automaticamente!)
          car.inReverseGear = false;
          car.reverseHoldTimer = 0;
          accelForce = -34.0 * (car.brakeMult || 1.0);
          if (forwardSpeed + accelForce * dt <= 0.12) {
            car.vel.set(0, 0, 0);
            accelForce = 0;
            holdStopped = true;
          }
        } else if (forwardSpeed < -0.38) {
          // Indo de ré: botão FREIO também freia a ré até parar!
          car.inReverseGear = false;
          car.reverseHoldTimer = 0;
          accelForce = 34.0;
          if (forwardSpeed + accelForce * dt >= -0.12) {
            car.vel.set(0, 0, 0);
            accelForce = 0;
            holdStopped = true;
          }
        } else if (keyBrake && !input.brake && !car.inReverseGear) {
          // Teclado (S/↓): mantém comportamento clássico de engatar ré após 0.55s
          car.vel.set(0, 0, 0);
          accelForce = 0;
          holdStopped = true;
          car.reverseHoldTimer = (car.reverseHoldTimer || 0) + dt;
          if (car.reverseHoldTimer >= 0.55) car.inReverseGear = true;
        } else if (keyBrake && !input.brake && car.inReverseGear) {
          const maxRevMs = 11.2;
          const revRatio = Math.min(1, Math.max(0, -forwardSpeed / maxRevMs));
          accelForce = -11.0 * (1.0 - revRatio * 0.85);
        } else {
          // Botão touch FREIO: segura 100% parado, nunca engata ré!
          car.inReverseGear = false;
          car.vel.set(0, 0, 0);
          accelForce = 0;
          holdStopped = true;
        }
      } else {
        // Sem gás nem freio: se estiver parado, deixa pronto para engatar ré rápido num segundo toque
        if (Math.abs(forwardSpeed) <= 0.45) {
          car.reverseHoldTimer = 0.40;
          if (Math.abs(forwardSpeed) < 0.12) car.vel.set(0, 0, 0);
        } else {
          car.reverseHoldTimer = 0;
          if (forwardSpeed > 0.5) car.inReverseGear = false;
        }
      }
    }
    if (drift && forwardSpeed > 6.0) accelForce -= 12.0;

    // Gravidade longitudinal suave em ladeiras/escadas (não puxa quando segurando o freio parado!)
    if (!holdStopped && car.grounded && Math.abs(car.slopePitch || 0) > 0.04) {
      accelForce += Math.sin(car.slopePitch) * fSign * 5.2;
    }

    if (!holdStopped) {
      car.vel.addScaledVector(forwardDir, accelForce * dt);
      const drag = car.apexPhysics
        ? (0.0042 * car.vel.length() + 0.14)
        : (0.0052 * car.vel.length() + 0.22);
      car.vel.multiplyScalar(Math.max(0, 1.0 - drag * dt));
    }

    const steerSensitivity = Math.abs(forwardSpeed) < 0.25 ? 0 : Math.min(1.0, Math.abs(forwardSpeed) / (car.apexPhysics ? 3.2 : 2.2));
    const driftMultiplier = drift ? 1.42 : 1.0;
    const speedDamp = (car.apexPhysics ? 0.0024 : 0.0030) / (car.gripMult || 1.0);
    const speedTurnFactor = Math.max(0.58, 1.0 / (1.0 + speedKmh * speedDamp));
    const cornerBite = (!drift && !gas && speedKmh > 40 && Math.abs(car.steerAngle) > 0.2) ? 1.15 : 1.0;
    const turnRate = (car.turnRate || 1.95) * 1.12 * speedTurnFactor * driftMultiplier * cornerBite;
    const dirSign = forwardSpeed >= -0.25 ? 1.0 : -1.0;

    const prevFwdX = forwardDir.x;
    const prevFwdZ = forwardDir.z;
    const dYaw = car.steerAngle * turnRate * steerSensitivity * dirSign * dt;
    car.yaw += dYaw;

    forwardDir.set(Math.sin(car.yaw) * fSign, 0, Math.cos(car.yaw) * fSign);
    rightDir.set(forwardDir.z, 0, -forwardDir.x);

    // Pivô equilibrado (traseira acompanha a curva suavemente sem travar como freio de mão)
    const halfWB = (car.parts && car.parts.wheelBase) ? car.parts.wheelBase * 0.5 : 1.35;
    if (car.grounded && Math.abs(dYaw) > 1e-6) {
      const rearPivotWeight = drift ? 0.12 : 0.25;
      car.pos.x += (forwardDir.x - prevFwdX) * halfWB * rearPivotWeight;
      car.pos.z += (forwardDir.z - prevFwdZ) * halfWB * rearPivotWeight;
    }

    const newForwardSpeed = car.vel.dot(forwardDir);
    const newLateralSpeed = car.vel.dot(rightDir);
    const lateralGrip = car.apexPhysics ? (drift ? 2.6 : 18.5) : (drift ? 3.2 : 22.0);
    const dampedLateral = newLateralSpeed * Math.exp(-lateralGrip * dt);

    car.vel.copy(forwardDir).multiplyScalar(newForwardSpeed).addScaledVector(rightDir, dampedLateral);
    const hitMapWall = resolveVehicleMapCollision(car, dt, forwardDir);
    car.speed = car.vel.dot(forwardDir);

    // Fumaça de pneu no burnout, arrancada, drift ou fumaça do motor se danificado
    const slipFactor = Math.abs(dampedLateral) / (Math.abs(newForwardSpeed) + 4.0);
    const halfTW = (car.parts && car.parts.trackWidth) ? car.parts.trackWidth * 0.5 : 0.78;
    if (car.burnoutActive) {
      const rearL = new THREE.Vector3().copy(car.pos).addScaledVector(forwardDir, -halfWB).addScaledVector(rightDir, -halfTW);
      const rearR = new THREE.Vector3().copy(car.pos).addScaledVector(forwardDir, -halfWB).addScaledVector(rightDir, halfTW);
      const backDir = forwardDir.clone().negate();
      const bOpts = { life: 1.25, spread: 0.42, latSpread: 2.2, upVel: 1.15, yOff: 0.14, backDir };
      const puffs = car.burnoutHeat > 0.45 ? 3 : 2;
      for (let p = 0; p < puffs; p++) {
        spawnSmoke(rearL, car.vel, bOpts);
        spawnSmoke(rearR, car.vel, bOpts);
      }
      car._skidTimer = (car._skidTimer || 0) - dt;
      if (car._skidTimer <= 0) {
        car._skidTimer = 0.14;
        spawnSkidMark(rearL, car.yaw);
        spawnSkidMark(rearR, car.yaw);
      }
    } else if ((car.launchBoostTimer > 0 && gas) || ((slipFactor > 0.20 || (drift && speedKmh > 16)) && speedKmh > 16)) {
      const rearL = new THREE.Vector3().copy(car.pos).addScaledVector(forwardDir, -halfWB).addScaledVector(rightDir, -halfTW);
      const rearR = new THREE.Vector3().copy(car.pos).addScaledVector(forwardDir, -halfWB).addScaledVector(rightDir, halfTW);
      spawnSmoke(rearL, car.vel);
      spawnSmoke(rearR, car.vel);
      car._skidTimer = (car._skidTimer || 0) - dt;
      if (car._skidTimer <= 0) {
        car._skidTimer = drift ? 0.048 : 0.075;
        spawnSkidMark(rearL, car.yaw);
        spawnSkidMark(rearR, car.yaw);
      }
    }
    if (car.dmgCooldown > 0) car.dmgCooldown = Math.max(0, car.dmgCooldown - dt);
    if (car.hp < 50 && !car.exploded && Math.random() < (car.hp < 22 ? 0.65 : 0.32)) {
      const hoodPos = new THREE.Vector3().copy(car.pos).addScaledVector(forwardDir, 1.4).add(new THREE.Vector3(0, 0.75, 0));
      spawnSmoke(hoodPos, car.vel);
    }

    function applyCarDamage(impactKmh, massRatio) {
      applyUniversalVehicleDamage(car, impactKmh, massRatio || 1.0, true);
    }
    // Redução real de potência do motor quando gravemente danificado (< 35% HP)
    if (car.hp < 35 && !car.exploded) {
      const limDrag = car.hp < 15 ? 0.988 : 0.994;
      car.vel.multiplyScalar(limDrag);
    }

    function ejectRiderFromMoto(impactKmh, hitNorm) {
      if (!player || player.inCar !== car || car.isHelicopter) return;
      const isMotoNow = (car.type === 'gta5_bati' || /moto|bati|bike/i.test(car.type || ''));
      // Motos: ejeta em >= 48 km/h; Carros: ejeta pelo para-brisa em acidentes graves >= 84 km/h!
      const minEjectKmh = isMotoNow ? 48 : 84;
      if (impactKmh < minEjectKmh) return;
      const launchSpd = Math.min(16.5, Math.max(7.2, impactKmh * (isMotoNow ? 0.14 : 0.125)));
      const fwdX = forwardDir.x, fwdZ = forwardDir.z;
      const startPos = car.pos.clone();
      const ejectCarRef = car;
      if (typeof exitVehicle === 'function') {
        try { exitVehicle(); } catch (_) {}
      }
      // Posiciona o jogador saindo direto pelo para-brisa (carro) ou por cima do guidão (moto)
      player.pos.set(
        startPos.x + fwdX * (isMotoNow ? 0.65 : 1.55),
        startPos.y + (isMotoNow ? 0.85 : 1.15),
        startPos.z + fwdZ * (isMotoNow ? 0.65 : 1.55)
      );
      player.velX = fwdX * launchSpd + (hitNorm ? hitNorm.x * 2.2 : 0);
      player.velZ = fwdZ * launchSpd + (hitNorm ? hitNorm.z * 2.2 : 0);
      player.velY = Math.min(6.4, (isMotoNow ? 3.0 : 3.6) + impactKmh * 0.028);
      player.grounded = false;
      player.knockTimer = 2.4;
      player.knockdownTimer = 2.4;
      player._vehicleEjectedAir = true;
      player.hp = Math.max(10, (player.hp || 100) - Math.min(42, Math.round(impactKmh * 0.28)));
      if (ui && ui.hpFill) ui.hpFill.style.width = `${Math.max(0, player.hp)}%`;

      // Estilhaços de para-brisa voando no carro + som de vidro quebrando
      if (!isMotoNow) {
        spawnCrashSparksAndDebris(player.pos.clone(), new THREE.Vector3(fwdX, 0.5, fwdZ), Math.max(75, impactKmh));
      } else {
        ejectCarRef.roll = (Math.random() < 0.5 ? 1 : -1) * 1.18;
        ejectCarRef.angVel = (ejectCarRef.angVel || 0) + (Math.random() < 0.5 ? 4.5 : -4.5);
      }

      // Dispara animação oficial Mixamo de ejeção de acidente (car_eject -> eject_impact -> get_up)!
      if (window.BrasilMixamo && window.BrasilMixamo.triggerVehicleEject) {
        window.BrasilMixamo.triggerVehicleEject(player, 2.5);
      }
      if (window.BrasilGTA5Mechanics && window.BrasilGTA5Mechanics.triggerCrashCam) {
        window.BrasilGTA5Mechanics.triggerCrashCam(ejectCarRef, player.pos.clone(), Math.max(95, impactKmh));
      }
      showToast(isMotoNow ? '💥 Você foi arremessado da moto!' : '💥 ACIDENTE GRAVE! Ejetado pelo para-brisa!', 2400);
    }

    if (hitMapWall) {
      const hitPos = car._lastWallHitPos || car.pos;
      const hitNorm = car._lastWallHitNormal || new THREE.Vector3(-forwardDir.x, 0.25, -forwardDir.z).normalize();
      const impactKmh = car._lastWallImpactKmh || 0;
      const scrapeKmh = car._lastWallScrapeKmh || 0;

      if (impactKmh < 18 && scrapeKmh > 18) {
        // Raspão lateral na parede estilo GTA V: faíscas metálicas + leve atrito sem travar/pular o carro!
        if (Math.random() < 0.55) spawnCrashSparksAndDebris(hitPos, hitNorm, Math.min(48, scrapeKmh * 0.45));
        vibrateRumble(0.28, 0.22, 28);
        car.vel.multiplyScalar(0.965);
      } else if (impactKmh >= 18) {
        spawnCrashSparksAndDebris(hitPos, hitNorm, impactKmh);
        if (impactKmh >= 22) {
          AudioFX.crash('wall', Math.min(1.0, impactKmh / 95));
          if (impactKmh > 62) vibratePreset('crash_heavy', Math.min(1.25, impactKmh / 98));
          else vibrateRumble(Math.min(1.0, impactKmh / 90), Math.min(0.85, impactKmh / 105), Math.min(115, Math.round(35 + impactKmh * 0.48)));
          applyCarDamage(impactKmh);
          deformVehicleMesh(car, hitPos, hitNorm, impactKmh);
          // Repique elástico-plástico + torque de quina + mergulho de suspensão estilo GTA V
          const sideCross = hitNorm.x * forwardDir.z - hitNorm.z * forwardDir.x;
          const cornerSign = car._lastWallHitSign || 1;
          car.angVel = (car.angVel || 0) + sideCross * cornerSign * Math.min(4.2, impactKmh * 0.032);
          car.rollVel = (car.rollVel || 0) - sideCross * Math.min(2.8, impactKmh * 0.024);
          car.pitchVel = (car.pitchVel || 0) + Math.min(2.6, impactKmh * 0.022);
          car.suspHeaveVel = (car.suspHeaveVel || 0) - Math.min(1.1, impactKmh * 0.010);
          if (impactKmh > 92 && car.grounded) {
            car.velY = Math.max(car.velY || 0, Math.min(2.8, (impactKmh - 82) * 0.028));
            car.grounded = false;
          }
          camShakeTimer = Math.max(camShakeTimer, Math.min(0.48, 0.18 + impactKmh * 0.0024));
          camShakePower = Math.max(camShakePower, Math.min(0.58, impactKmh * 0.0048));
          // Ejeção do piloto em batida forte de moto
          if (impactKmh >= 50) ejectRiderFromMoto(impactKmh, hitNorm);
        }
        // Amortecimento proporcional à força da batida (preserva embalo em toques leves, trava em pancada frontal)
        const damp = Math.max(0.45, 0.92 - impactKmh * 0.0038);
        car.vel.multiplyScalar(damp);
      }
    }
    clampOceanBounds(car.pos, car.vel);

    // Sistema Drive-Thru McDonald's
    for (const dtz of driveThrus) {
      if (dtz.cooldown > 0) dtz.cooldown -= dt;
      if (dtz.cooldown <= 0 && speedKmh < 30 && Math.hypot(car.pos.x - dtz.pos.x, car.pos.z - dtz.pos.z) < 6.5) {
        dtz.cooldown = 16.0;
        if (save.cash >= 30) {
          save.cash -= 30;
          player.hp = 100;
          ui.hpFill.style.width = '100%';
          persistSave(); refreshMoneyUI();
          AudioFX.coin();
          showToast(`🚗🍔 ${dtz.label}: Combo entregue na janela! -R$ 30 | HP 100%`, 3200);
        } else {
          showToast(`🚗🍔 ${dtz.label}: Combo custa R$ 30!`);
        }
      }
    }

    // Física real de colisão OBB 2D entre veículos dirigíveis (SAT + conservação de momento + torque r×J + deformação GTA V)
    const carMass = car.mass || 1.35;
    const invM1 = 1.0 / carMass;
    const carExt = getVehicleOBBExtents(car);
    const carRad = getVehicleCollisionRadius(car);
    for (const other of vehicles) {
      if (other === car) continue;
      if (Math.abs(car.pos.y - other.pos.y) > 2.6) continue;
      const dx0 = other.pos.x - car.pos.x;
      const dz0 = other.pos.z - car.pos.z;
      if (dx0 * dx0 + dz0 * dz0 > 180.0) continue;
      const oExt = getVehicleOBBExtents(other);
      const obb = resolveVehicleOBB(car.pos.x, car.pos.z, car.yaw || 0, carExt.hw, carExt.hl, other.pos.x, other.pos.z, other.yaw || 0, oExt.hw, oExt.hl);
      if (obb) {
        const nx = obb.nx, nz = obb.nz, pen = obb.pen;
        const invM2 = 1.0 / (other.mass || 1.35);
        const invSum = invM1 + invM2;
        // Separação proporcional às massas
        car.pos.x -= nx * pen * (invM1 / invSum);
        car.pos.z -= nz * pen * (invM1 / invSum);
        other.pos.x += nx * pen * (invM2 / invSum);
        other.pos.z += nz * pen * (invM2 / invSum);

        const relVn = (car.vel.x - other.vel.x) * nx + (car.vel.z - other.vel.z) * nz;
        if (relVn > 0) {
          const j = (1.28 * relVn) / invSum;
          car.vel.x -= nx * j * invM1 * 0.82;
          car.vel.z -= nz * j * invM1 * 0.82;
          other.vel.x += nx * j * invM2 * 1.18;
          other.vel.z += nz * j * invM2 * 1.18;
          // Torque rotacional real (r × J) no ponto de contato exato (PIT Maneuver fiel ao GTA V!)
          const rOx = obb.cx - other.pos.x, rOz = obb.cz - other.pos.z;
          const torqueO = (rOx * (nz * j) - rOz * (nx * j)) * 0.14 * invM2;
          const rCx = obb.cx - car.pos.x, rCz = obb.cz - car.pos.z;
          const torqueC = -(rCx * (nz * j) - rCz * (nx * j)) * 0.10 * invM1;
          other.angVel = Math.max(-5.5, Math.min(5.5, (other.angVel || 0) + torqueO));
          car.angVel = Math.max(-4.2, Math.min(4.2, (car.angVel || 0) + torqueC));
          const ofX = Math.sin(other.yaw), ofZ = Math.cos(other.yaw);
          const sideHit = nx * ofZ - nz * ofX;
          other.rollVel = (other.rollVel || 0) - sideHit * Math.min(2.8, relVn * 0.15);
          car.pitchVel = (car.pitchVel || 0) + Math.min(2.0, relVn * 0.11);
          if (relVn > 3.2) {
            const impactKmh = relVn * 3.6;
            const cPos = new THREE.Vector3(obb.cx, car.pos.y + 0.65, obb.cz);
            const pushCar = new THREE.Vector3(-nx, 0.2, -nz).normalize();
            const pushOther = new THREE.Vector3(nx, 0.2, nz).normalize();
            AudioFX.crash('car', Math.min(1.0, impactKmh / 90));
            if (impactKmh > 62) vibratePreset('crash_heavy', Math.min(1.2, impactKmh / 100));
            else vibrateRumble(Math.min(0.95, impactKmh / 90), Math.min(0.80, impactKmh / 105), Math.min(100, Math.round(40 + impactKmh * 0.4)));
            applyCarDamage(impactKmh, (other.mass || 1.35) / carMass);
            applyUniversalVehicleDamage(other, impactKmh, carMass / (other.mass || 1.35), false);
            spawnCrashSparksAndDebris(cPos, pushCar, impactKmh);
            deformVehicleMesh(car, cPos, pushCar, impactKmh);
            deformVehicleMesh(other, cPos, pushOther, impactKmh);
            camShakeTimer = Math.max(camShakeTimer, 0.30);
            camShakePower = Math.max(camShakePower, Math.min(0.50, impactKmh * 0.004));
            if (impactKmh >= 50) ejectRiderFromMoto(impactKmh, pushCar);
          }
        }
        // Empurrão contínuo quando o jogador acelera encostado no outro carro
        if (gas) {
          other.vel.x += forwardDir.x * 9.5 * dt;
          other.vel.z += forwardDir.z * 9.5 * dt;
        }
      }
    }

    // Física real OBB 2D de impacto e empurrão em carros aleatórios do tráfego (impulso, derrapagem, spin e dominó!)
    for (const tc of trafficCars) {
      if (Math.abs(car.pos.y - tc.pos.y) > 2.8) continue;
      const dx0 = tc.pos.x - car.pos.x;
      const dz0 = tc.pos.z - car.pos.z;
      if (dx0 * dx0 + dz0 * dz0 > 200.0) continue;
      const tcExt = getVehicleOBBExtents(tc);
      const obb = resolveVehicleOBB(car.pos.x, car.pos.z, car.yaw || 0, carExt.hw, carExt.hl, tc.pos.x, tc.pos.z, tc.yaw || 0, tcExt.hw, tcExt.hl);
      if (obb) {
        const nx = obb.nx, nz = obb.nz, pen = obb.pen;
        const tcMass = tc.mass || 1.15;
        const invM2 = 1.0 / tcMass;
        const invSum = invM1 + invM2;

        // Separação proporcional às massas (carro leve do tráfego cede muito mais espaço ao ser empurrado!)
        car.pos.x -= nx * pen * (invM1 / invSum) * 0.65;
        car.pos.z -= nz * pen * (invM1 / invSum) * 0.65;
        tc.pos.x += nx * pen * (invM2 / invSum) * 1.18;
        tc.pos.z += nz * pen * (invM2 / invSum) * 1.18;

        const tcVx = tc.knockTimer > 0 ? tc.physVel.x : Math.sin(tc.yaw) * tc.speed;
        const tcVz = tc.knockTimer > 0 ? tc.physVel.z : Math.cos(tc.yaw) * tc.speed;
        const relVn = (car.vel.x - tcVx) * nx + (car.vel.z - tcVz) * nz;

        if (tc.knockTimer <= 0) {
          tc.physVel.set(tcVx, 0, tcVz);
        }

        if (relVn > 0.15) {
          const j = (1.28 * relVn) / invSum;
          // Carro do jogador retém boa parte do embalo ao empurrar tráfego leve; carros pesados (caminhões) oferecem mais resistência
          car.vel.x -= nx * j * invM1 * 0.68;
          car.vel.z -= nz * j * invM1 * 0.68;
          if (relVn > 3.2) {
            const impactKmh = relVn * 3.6;
            const cPos = new THREE.Vector3(obb.cx, car.pos.y + 0.62, obb.cz);
            const pushCar = new THREE.Vector3(-nx, 0.25, -nz).normalize();
            const pushTc = new THREE.Vector3(nx, 0.25, nz).normalize();
            spawnCrashSparksAndDebris(cPos, pushCar, impactKmh);
            deformVehicleMesh(car, cPos, pushCar, impactKmh);
            if (tc.mesh) deformVehicleMesh(tc, cPos, pushTc, impactKmh);
            applyCarDamage(impactKmh, tcMass / carMass);
            applyUniversalVehicleDamage(tc, impactKmh, carMass / tcMass, false);
            if (impactKmh >= 50) ejectRiderFromMoto(impactKmh, pushCar);
          }
          tc.physVel.x += nx * j * invM2 * 1.18;
          tc.physVel.z += nz * j * invM2 * 1.18;
          // Mantém as 4 rodas firmes no asfalto (física real sem pular nem afundar no solo!)
          tc.physVelY = 0;

          // Torque realista (manobra PIT controlada sem girar igual pião!)
          const tcFwdX = Math.sin(tc.yaw), tcFwdZ = Math.cos(tc.yaw);
          const hitOffX = obb.cx - tc.pos.x;
          const hitOffZ = obb.cz - tc.pos.z;
          const torqueCross = hitOffX * (nz * j) - hitOffZ * (nx * j);
          const sideFactor = (car.vel.x * tcFwdZ - car.vel.z * tcFwdX);
          tc.angVel = Math.max(-2.8, Math.min(2.8, (tc.angVel || 0) + (torqueCross * 0.09 + sideFactor * 0.045) * invM2));

          // Balanço realista de suspensão na carroceria (nunca tomba nem atravessa o chão!)
          const sideImpact = nx * tcFwdZ - nz * tcFwdX;
          tc.impactRoll = Math.max(-0.10, Math.min(0.10, (tc.impactRoll || 0) - sideImpact * Math.min(0.09, relVn * 0.006)));
          tc.impactPitch = Math.max(-0.08, Math.min(0.08, (tc.impactPitch || 0) + Math.min(0.07, relVn * 0.005)));
          car.pitchVel = (car.pitchVel || 0) + Math.min(2.1, relVn * 0.10);
          car.suspHeaveVel = (car.suspHeaveVel || 0) - Math.min(0.8, relVn * 0.035);

          tc.knockTimer = Math.max(tc.knockTimer || 0, Math.min(3.6, 1.35 + relVn * 0.11));
          tc.waitTimer = 0;

          if (relVn > 4.5) {
            AudioFX.crash('car', Math.min(1.0, (relVn * 3.6) / 85));
            vibrate(Math.min(75, Math.round(22 + relVn * 2.4)));
            camShakeTimer = Math.max(camShakeTimer, 0.25);
            camShakePower = Math.max(camShakePower, Math.min(0.42, relVn * 0.018));
            if (relVn > 9.5) applyCarDamage(relVn * 2.6);
            if (!tc.hornCooldown || tc.hornCooldown <= 0) {
              tc.hornCooldown = 4.0;
              if (Math.random() < 0.65) setTimeout(() => AudioFX.horn(), 120);
            }
          }
        }

        // Empurrão contínuo real: se o jogador continuar acelerando encostado no carro aleatório, empurra ele pela rua!
        if (gas || Math.abs(forwardSpeed) > 1.0) {
          const pushPower = (gas ? (car.accelPower * 0.58) : 6.0) * invM2;
          tc.physVel.x += nx * pushPower * dt + forwardDir.x * (gas ? 5.5 : 0) * invM2 * dt;
          tc.physVel.z += nz * pushPower * dt + forwardDir.z * (gas ? 5.5 : 0) * invM2 * dt;
          tc.knockTimer = Math.max(tc.knockTimer || 0, 1.2);
          tc.waitTimer = 0;
        }
      }
    }

    for (const n of npcs) {
      const dx = n.pos.x - car.pos.x;
      const dz = n.pos.z - car.pos.z;
      const d = Math.hypot(dx, dz);
      const minD = 1.65;
      if (d > 0.01 && d < minD) {
        const nx = dx / d, nz = dz / d, pen = minD - d;
        n.pos.x += nx * pen; n.pos.z += nz * pen;
        if (speedKmh > 16 && !n.isJobNpc && !n.dead) {
          n.hp = Math.max(0, n.hp - speedKmh * 2.1);
          n.knockTimer = n.hp <= 0 ? 10.0 : 3.2;
          n.vel.set(nx * 10 + car.vel.x * 0.55, 0, nz * 10 + car.vel.z * 0.55);
          n.velY = Math.min(6.5, 2.5 + speedKmh * 0.06);
          vibrate(60); AudioFX.crash('ped', Math.min(1.0, speedKmh / 65));
          applyCarDamage(speedKmh * 0.5);
          if (n.hp <= 0 && !n.dead) {
            n.dead = true;
            const loot = 25 + Math.floor(Math.random() * 55);
            save.cash += loot; persistSave(); refreshMoneyUI();
            // Só aciona a polícia se for atropelamento grave (>32 km/h) ou se atropelar um policial!
            if (n.isCopNpc || speedKmh >= 32) {
              player.wanted = Math.min(5, player.wanted + (n.isCopNpc ? 2 : 1));
              player.wantedTimer = 20;
              showToast(`🚨 Pedestre atropelado! +R$ ${loot} | Polícia acionada!`, 2500);
            } else {
              showToast(`💥 Colisão com pedestre! +R$ ${loot}`, 2000);
            }
          }
        }
      }
    }

    // Transferência de peso real (molas de Roll e Pitch na suspensão da carroceria)
    const nowMs = performance.now();
    const targetRoll = car.burnoutActive
      ? (Math.sin(nowMs * 0.068) * 0.014 * (car.burnoutHeat || 0.5) - car.steerAngle * 0.035)
      : (-car.steerAngle * Math.min(0.085, speedKmh * 0.00058) + dampedLateral * 0.0055);
    const targetPitch = car.burnoutActive
      ? (-0.034 * (car.burnoutHeat || 0.5) + Math.sin(nowMs * 0.052) * 0.009 * (car.burnoutHeat || 0.5))
      : (brake ? 0.048 : (gas ? (car.nitroActive ? -0.052 : -0.032) : 0));
    if (!car.rolloverActive) {
      const rSp = stepSpring(car.roll || 0, car.rollVel || 0, targetRoll, 78, 12.5, dt, -0.18, 0.18);
      car.roll = rSp.val; car.rollVel = rSp.vel;
    }
    const pSp = stepSpring(car.pitch || 0, car.pitchVel || 0, targetPitch, 72, 12.0, dt, -0.15, 0.15);
    car.pitch = pSp.val; car.pitchVel = pSp.vel;

    player.pos.copy(car.pos);
    const spdInt = Math.round(speedKmh);
    if (spdInt !== ui._lastSpeedInt) {
      ui._lastSpeedInt = spdInt;
      ui.speedVal.textContent = spdInt;
    }
    if (!ui.burnoutBadge) ui.burnoutBadge = el('burnoutBadge');
    if (ui.burnoutBadge) {
      ui.burnoutBadge.classList.toggle('hidden', !car.burnoutActive);
    }
    if (!ui.carHpVal) ui.carHpVal = el('carHpVal');
    if (ui.carHpVal) {
      const hpInt = Math.round(car.hp);
      if (hpInt !== ui._lastCarHpInt) {
        ui._lastCarHpInt = hpInt;
        ui.carHpVal.textContent = hpInt + '%';
        ui.carHpVal.style.color = hpInt > 50 ? '#00e676' : hpInt > 20 ? '#ffab00' : '#ff1744';
      }
    }
    const engineAudSpd = car.burnoutActive ? (26 + (car.burnoutHeat || 0) * 24) : Math.abs(car.speed);
    AudioFX.updateEngine(!car.broken, engineAudSpd);
  }

  function updateHelicopterVisuals(v, dt) {
    if (player.inCar !== v || (carAccessAnim.active && carAccessAnim.mode === 'exit' && carAccessAnim.car === v)) {
      v.engineOn = false;
    }
    // Inércia real da turbina e das pás: acelera em ~3.5s, desacelera até parar em ~1.5s ao desligar
    if (v.engineOn && !v.broken) {
      v.rotorRpm = Math.min(1.0, (v.rotorRpm || 0) + dt * 0.29);
    } else {
      v.rotorRpm = Math.max(0.0, (v.rotorRpm || 0) - dt * 0.68);
      if (v.rotorRpm < 0.01) v.rotorRpm = 0;
      if (!v.grounded) {
        v.velY = (v.velY || 0) - 9.81 * dt;
        v.pos.y += v.velY * dt;
        const gy = getGroundHeight(v.pos.x, v.pos.z) ?? 0;
        if (v.pos.y <= gy + 0.03) {
          v.pos.y = gy + 0.03;
          v.velY = 0;
          v.grounded = true;
        }
      }
      v.pitch = (v.pitch || 0) * Math.max(0, 1 - dt * 4.0);
      v.roll = (v.roll || 0) * Math.max(0, 1 - dt * 4.0);
    }
    if (v.heliMixer && (v.rotorRpm || 0) > 0.002) {
      v.heliMixer.update(dt * (v.rotorRpm * 4.2));
    }
    v.mesh.rotation.order = 'YXZ';
    v.mesh.rotation.y = v.yaw || 0;
    v.mesh.rotation.x = v.pitch || 0;
    v.mesh.rotation.z = v.roll || 0;
  }

  const _steerWheelAxis = new THREE.Vector3(0, 0.3746, 0.9272);
  const _steerWheelQuat = new THREE.Quaternion();
  let _vehVisTick = 0;
  function updateVehiclesVisuals(dt) {
    _vehVisTick = (_vehVisTick + 1) & 1023;
    const t = performance.now() * 0.008;
    const focusP = player.inCar ? player.inCar.pos : player.pos;
    const shadowsOn = Boolean(renderer && renderer.shadowMap && renderer.shadowMap.enabled);
    let activeSpotUsed = false;
    let activeDomeUsed = false;
    for (let vi = 0; vi < vehicles.length; vi++) {
      const v = vehicles[vi];
      if (v.isHelicopter) {
        updateHelicopterVisuals(v, dt);
        continue;
      }
      const isPlayerCar = (v === player.inCar);
      const dxFocus = v.pos.x - focusP.x;
      const dzFocus = v.pos.z - focusP.z;
      const distFocusSq = dxFocus * dxFocus + dzFocus * dzFocus;
      if (v.mesh) {
        const shouldVis = isPlayerCar || distFocusSq < (145 * 145);
        if (v.mesh.visible !== shouldVis) v.mesh.visible = shouldVis;
        if (shadowsOn) {
          const shadowSq = MAP_STREAM_CFG.SHADOW_RADIUS * MAP_STREAM_CFG.SHADOW_RADIUS;
          const wantShadow = isPlayerCar || distFocusSq < shadowSq;
          if (v._shadowOn !== wantShadow) {
            v._shadowOn = wantShadow;
            v.mesh.traverse((o) => { if (o.isMesh && o.castShadow !== wantShadow) o.castShadow = wantShadow; });
          }
        }
      }
      if (!isPlayerCar && !v.burning && !v.exploded) {
        if (distFocusSq > (95 * 95)) continue;
        // Integrador físico real para veículos desocupados atingidos por batida (deslizam, giram e colidem com muros!)
        const horizSpd = Math.hypot(v.vel.x || 0, v.vel.z || 0);
        const absAng = Math.abs(v.angVel || 0);
        if (horizSpd > 0.08 || absAng > 0.04) {
          const fsIdle = v.forwardSign || 1;
          const fwdIdle = new THREE.Vector3(Math.sin(v.yaw) * fsIdle, 0, Math.cos(v.yaw) * fsIdle);
          resolveVehicleMapCollision(v, dt, fwdIdle);
          v.yaw = (v.yaw || 0) + (v.angVel || 0) * dt;
          v.angVel = (v.angVel || 0) * Math.exp(-4.2 * dt);
          const drag = Math.exp(-3.4 * dt);
          v.vel.x *= drag;
          v.vel.z *= drag;
          v.speed = v.vel.dot(fwdIdle);
        } else {
          v.vel.x = 0; v.vel.z = 0; v.angVel = 0; v.speed = 0;
          if (v.grounded && Math.abs(v.vel.y || 0) < 0.08 && ((_vehVisTick + vi) & 7) !== 0) {
            continue;
          }
        }
      }
      if (v.burning && !v.exploded) {
        v.burnTimer = (v.burnTimer || 0) - dt;
        if (Math.random() < 0.75) {
          const fYaw = v.yaw || 0;
          const fs = v.forwardSign || -1;
          const hood = new THREE.Vector3(v.pos.x + Math.sin(fYaw) * fs * 1.4, v.pos.y + 0.8, v.pos.z + Math.cos(fYaw) * fs * 1.4);
          spawnSmoke(hood, v.vel);
        }
        if (v.burnTimer <= 0) triggerCarExplosion(v);
      } else if (v.exploded && Math.random() < 0.25) {
        spawnSmoke(new THREE.Vector3(v.pos.x, v.pos.y + 0.65, v.pos.z), v.vel);
      }
      if (!v.lastSafePos) v.lastSafePos = v.pos.clone();
      const fs = v.forwardSign || 1;
      const sinY = Math.sin(v.yaw);
      const cosY = Math.cos(v.yaw);
      const wheelBase = (v.parts && v.parts.wheelBase) ? v.parts.wheelBase : 2.68;
      const trackWidth = (v.parts && v.parts.trackWidth) ? v.parts.trackWidth : 1.56;
      const halfWB = wheelBase * 0.5;
      const halfTW = trackWidth * 0.5;

      // Amostragem circular de pneu real nas 4 rodas + centro (rola suavemente sobre degraus e meio-fios sem teletransporte!)
      const useExactMesh = (v === player.inCar);
      if (useExactMesh) ensureLocalMeshPatch(v.pos.x, v.pos.z);

      const hCenterGrid = getWalkableGround(v.pos.x, v.pos.z, v.pos.y, 1.35);
      const hCenterExact = useExactMesh ? sampleExactMeshGround(v.pos.x, v.pos.z, v.pos.y, 0.95, 1.8) : null;
      const hCenter = hCenterExact !== null ? hCenterExact : hCenterGrid;
      const refY = v.grounded ? v.pos.y : (hCenter !== null ? hCenter : v.pos.y);
      const absSpd = Math.abs(v.speed || 0);
      const fwdX = sinY * fs;
      const fwdZ = cosY * fs;

      const sampleWheelG = (lx, lz) => {
        const wx = v.pos.x + lx * cosY + lz * sinY;
        const wz = v.pos.z - lx * sinY + lz * cosY;
        // Estima altura esperada da roda segundo a inclinação atual do carro para manter janela vertical justa
        const wheelRefY = refY - lz * Math.sin(v.slopePitch || 0) + lx * Math.sin(v.slopeRoll || 0);
        const bridgeH = getBridgeGroundY(wx, wz);
        if (bridgeH !== null && wheelRefY >= bridgeH - 3.5) {
          return { wx, wz, h: bridgeH, fromMesh: true };
        }
        const exact = useExactMesh ? sampleCircularWheelGround(wx, wz, fwdX, fwdZ, wheelRefY, absSpd < 1.2) : null;
        let h = exact !== null ? exact : getWalkableGround(wx, wz, wheelRefY, 1.15);
        // Trava picos absurdos isolados de mureta/corrimão lateral para nunca arremessar o carro para cima
        if (h !== null && h - wheelRefY > 0.58) h = wheelRefY + 0.58;
        return { wx, wz, h, fromMesh: exact !== null };
      };

      let sumF = 0, cntF = 0, sumR = 0, cntR = 0;
      let sumPX = 0, cntPX = 0, sumMX = 0, cntMX = 0;
      let sumAll = 0, cntAll = 0;
      const wheelHits = [];
      const wheelRoadCells = [];
      let anyOnAsphalt = false, anyOnSidewalk = false;
      const wList = (v.parts && v.parts.wheels && v.parts.wheels.length >= 4) ? v.parts.wheels : null;

      if (wList) {
        for (let wi = 0; wi < wList.length; wi++) {
          const w = wList[wi];
          const s = sampleWheelG(w.localX, w.localZ);
          const rc = getRoadCellAt(s.wx, s.wz);
          wheelRoadCells.push(rc);
          if (rc === 1) anyOnAsphalt = true;
          else if (rc === 2) anyOnSidewalk = true;
          wheelHits.push(s);
        }
        // Meio-fio físico real: se parte do carro está na calçada (rc===2) e parte no asfalto (rc===1), garante degrau real de guia
        for (let wi = 0; wi < wList.length; wi++) {
          const w = wList[wi];
          const s = wheelHits[wi];
          const rc = wheelRoadCells[wi];
          let wh = s.h;
          if (wh !== null && anyOnAsphalt && anyOnSidewalk && rc === 2 && !s.fromMesh) {
            wh += 0.105;
          }
          // Detecta cruzamento de meio-fio (Asfalto <-> Calçada) por roda individual!
          if (v.grounded && w.lastRoadCell !== undefined && w.lastRoadCell !== rc) {
            const climbedCurb = (w.lastRoadCell === 1 && rc === 2);
            const droppedCurb = (w.lastRoadCell === 2 && rc === 1);
            if (climbedCurb || droppedCurb) {
              const kick = climbedCurb
                ? (1.35 + Math.min(2.1, absSpd * 0.13))
                : -(1.05 + Math.min(1.6, absSpd * 0.10));
              w.suspVel = (w.suspVel || 0) + kick;
              v.suspHeaveVel = (v.suspHeaveVel || 0) + kick * 0.16;
              v.rollVel = (v.rollVel || 0) + (w.localX >= 0 ? 1 : -1) * kick * 0.14;
              v.pitchVel = (v.pitchVel || 0) - (w.localZ >= 0 ? 1 : -1) * kick * 0.10;
              if (climbedCurb && absSpd > 1.2) {
                v.vel.multiplyScalar(0.965);
              }
              if (v === player.inCar && absSpd > 0.6) {
                AudioFX.curbThump(Math.min(1.0, (climbedCurb ? 0.45 : 0.30) + absSpd * 0.045));
                vibratePreset('curb', climbedCurb ? 1.0 : 0.72);
              }
            }
          }
          w.lastRoadCell = rc;

          // Detecta impacto real de degrau de escada / desnível súbito na malha 3D sob esta roda!
          // Limiar 0.095m ignora micro-juntas de polígonos no asfalto para evitar trepidação ao andar na rua
          if (v.grounded && wh !== null && w.lastGroundY !== undefined && absSpd > 0.8) {
            const stepJump = wh - w.lastGroundY;
            if (Math.abs(stepJump) > 0.095 && Math.abs(stepJump) < 0.48) {
              w.suspVel = (w.suspVel || 0) + stepJump * 6.5;
              v.suspHeaveVel = (v.suspHeaveVel || 0) + stepJump * 0.95;
              if (v === player.inCar && absSpd > 1.8 && stepJump > 0.11) {
                AudioFX.curbThump(Math.min(0.75, 0.22 + stepJump * 1.8));
                vibrate(6);
              }
            }
          }
          if (wh !== null) w.lastGroundY = wh;

          s.h = wh;
          if (wh !== null) {
            sumAll += wh; cntAll++;
            if (w.localZ * fs >= 0) { sumF += wh; cntF++; } else { sumR += wh; cntR++; }
            if (w.localX >= 0) { sumPX += wh; cntPX++; } else { sumMX += wh; cntMX++; }
          }
        }
      } else {
        const hFL = sampleWheelG(halfTW, halfWB * fs).h;
        const hFR = sampleWheelG(-halfTW, halfWB * fs).h;
        const hRL = sampleWheelG(halfTW, -halfWB * fs).h;
        const hRR = sampleWheelG(-halfTW, -halfWB * fs).h;
        if (hFL !== null) { sumAll += hFL; cntAll++; sumF += hFL; cntF++; sumPX += hFL; cntPX++; }
        if (hFR !== null) { sumAll += hFR; cntAll++; sumF += hFR; cntF++; sumMX += hFR; cntMX++; }
        if (hRL !== null) { sumAll += hRL; cntAll++; sumR += hRL; cntR++; sumPX += hRL; cntPX++; }
        if (hRR !== null) { sumAll += hRR; cntAll++; sumR += hRR; cntR++; sumMX += hRR; cntMX++; }
      }

      const avg4 = cntAll > 0 ? (sumAll / cntAll) : hCenter;
      const hFront = cntF > 0 ? (sumF / cntF) : avg4;
      const hRear = cntR > 0 ? (sumR / cntR) : avg4;
      const hPlusX = cntPX > 0 ? (sumPX / cntPX) : avg4;
      const hMinusX = cntMX > 0 ? (sumMX / cntMX) : avg4;

      let slopeMag = 0;
      let targetSlopePitch = 0;
      let targetSlopeRoll = 0;
      if (avg4 !== null) {
        const dPitch = (hFront !== null && hRear !== null) ? (hFront - hRear) : 0;
        const dRoll = (hPlusX !== null && hMinusX !== null) ? (hPlusX - hMinusX) : 0;
        targetSlopePitch = Math.max(-0.54, Math.min(0.54, -Math.atan2(dPitch, wheelBase) * fs));
        targetSlopeRoll = Math.max(-0.38, Math.min(0.38, Math.atan2(dRoll, trackWidth)));
        slopeMag = Math.hypot(dPitch / wheelBase, dRoll / trackWidth);
      }

      // Se estamos usando raycast 3D exato dos degraus, não precisa de folga artificial grande; se grade 1.5m, aplica folga de crista
      const anyExact = wList && wheelHits.some((s) => s.fromMesh);
      const stepCrestLift = (!anyExact && slopeMag > 0.14) ? Math.min(0.11, (slopeMag - 0.14) * 0.24) : 0;
      let gy = null;
      if (avg4 !== null) {
        gy = avg4 + stepCrestLift;
        if (hCenter !== null && hCenter - 0.025 > gy) gy = hCenter - 0.025;
      } else {
        gy = hCenter;
      }

      // Física vertical contínua com mola-amortecedor no chassi + empuxo real na água
      const outside = isWaterAt(v.pos.x, v.pos.z);
      const carWaveY = getWaveHeightAt(v.pos.x, v.pos.z, performance.now() * 0.001);

      if (outside && v.pos.y < carWaveY + 0.35) {
        // Empuxo real, balanço das ondas e arrasto hidrodinâmico na água do GTA V
        const sinkProgress = Math.min(1.0, (v.waterTimer || 0) / 4.5);
        const floatY = carWaveY - 0.48 - sinkProgress * 0.95;
        v.velY += (floatY - v.pos.y) * 9.0 * dt;
        v.velY *= Math.pow(0.22, dt);
        v.pos.y += v.velY * dt;
        const dragW = Math.pow(0.25, dt);
        v.vel.multiplyScalar(dragW);
        v.speed *= dragW;
        // Balanço pitch/roll seguindo a inclinação real da onda
        const tNowW = performance.now() * 0.001;
        const wFront = getWaveHeightAt(v.pos.x + Math.sin(v.yaw) * 1.8, v.pos.z + Math.cos(v.yaw) * 1.8, tNowW);
        const wSide = getWaveHeightAt(v.pos.x + Math.cos(v.yaw) * 1.2, v.pos.z - Math.sin(v.yaw) * 1.2, tNowW);
        v.pitch = ((wFront - carWaveY) * 0.22);
        v.roll = ((wSide - carWaveY) * 0.22);
        if (v === player.inCar) {
          if ((v.waterTimer || 0) === 0) showToast('🌊 Veículo na água! Saia para nadar até a margem!', 2600);
          v.waterTimer = (v.waterTimer || 0) + dt;
          if (v.waterTimer > 4.8) {
            exitVehicle();
            showToast('🏊 Você saiu do veículo submerso — nade até a margem!', 2600);
          }
        }
      } else if (gy !== null) {
        const rollLift = v.rolloverActive ? getRolloverGroundOffset(v, v.roll || 0) : 0;
        const lsTirePad = (!v.rolloverActive && activeMapMode === 'ls') ? 0.11 : 0;
        const effGy = gy + rollLift + lsTirePad;
        if (v.pos.y <= effGy + (v.grounded ? 0.28 : 0.14)) {
        v.waterTimer = 0;
        if (!v.grounded && v.velY < -14 && v === player.inCar && !v.broken && !v.burning) {
          v.hp = Math.max(0, v.hp - Math.min(12, Math.abs(v.velY + 12) * 0.8));
          vibrate(45);
          if (v.hp <= 0) { v.burning = true; v.burnTimer = 1.6; showToast('🔥 Motor pegando fogo! Saia do carro!', 2200); }
        }
        // Impacto de pouso alimenta a mola vertical da carroceria
        if (!v.grounded && v.velY < -3.2) {
          v.suspHeaveVel = (v.suspHeaveVel || 0) + Math.max(-1.6, v.velY * 0.13);
          v.velY *= 0.25;
        }

        // Filtro passa-baixa suave em effGy para eliminar micro-trepidação de juntas da malha no asfalto plano
        if (v.smoothGy === undefined || Math.abs(effGy - v.smoothGy) > 0.45 || v.rolloverActive) {
          v.smoothGy = effGy;
        } else {
          const alphaGy = 1.0 - Math.exp(-(Math.abs(effGy - v.smoothGy) < 0.07 ? 14.0 : 28.0) * dt);
          v.smoothGy += (effGy - v.smoothGy) * alphaGy;
        }
        const targetGy = v.smoothGy;

        // Mola-amortecedor super-amortecida com sub-stepping (incondicionalmente estável em qualquer FPS = ZERO trepidação!)
        const errY = targetGy - v.pos.y;
        const springK = errY > 0 ? 62.0 : 72.0;
        const ySp = stepSpring(v.pos.y, v.velY || 0, targetGy, springK, 19.5, dt, targetGy - (v.rolloverActive ? 0.02 : 0.16), undefined);
        v.pos.y = v.rolloverActive ? Math.max(targetGy, ySp.val) : ySp.val;
        v.velY = Math.max(-7.5, Math.min(4.2, ySp.vel));
        // Quando quase em repouso no plano, estabiliza sem micro-tremor
        if (Math.abs(targetGy - v.pos.y) < 0.008 && Math.abs(v.velY) < 0.04) {
          v.pos.y = targetGy;
          v.velY = 0;
        }

        v.grounded = true;
        if (!isSolidMapCell(v.pos.x, v.pos.z, v.pos.y, 1.65)) {
          v.lastSafePos.copy(v.pos);
        }
        } else {
          // No ar (salto/queda livre)
          v.velY -= 22 * dt;
          v.pos.y += v.velY * dt;
          if (v.pos.y < effGy) {
            v.pos.y = effGy;
            v.velY = 0;
            v.grounded = true;
          } else {
            v.grounded = false;
          }
        }
      } else {
        // No ar (salto/queda livre)
        v.velY -= 22 * dt;
        v.pos.y += v.velY * dt;
        if (gy === null && v.pos.y < -15.5) {
          if (v === player.inCar) {
            respawnAtHospital('Carro caiu no mar!');
            return;
          }
          v.pos.copy(v.lastSafePos);
          v.pos.y = getSafeGroundForSpawn(v.pos.x, v.pos.z, v.lastSafePos.y) + 0.12;
          v.velY = 0;
          v.vel.set(0, 0, 0);
          v.grounded = true;
        } else if (!outside && v.pos.y < -36.0) {
          v.pos.copy(v.lastSafePos);
          v.pos.y = getSafeGroundForSpawn(v.pos.x, v.pos.z, v.lastSafePos.y) + 0.15;
          v.velY = 0;
          v.vel.multiplyScalar(0.2);
          v.grounded = true;
        } else {
          v.grounded = false;
        }
      }
      if (v !== player.inCar) {
        if (v.vel.lengthSq() > 0.04) {
          v.pos.addScaledVector(v.vel, dt);
          v.vel.multiplyScalar(Math.max(0, 1 - dt * 3.8));
          resolveMapWallCollision(v.pos, 1.55, v.vel, 1.45);
          v.speed = v.vel.x * fwdX + v.vel.z * fwdZ;
        } else {
          v.vel.set(0, 0, 0);
          v.speed = 0;
        }
        if (Math.abs(v.angVel || 0) > 0.01) {
          v.yaw += v.angVel * dt;
          v.angVel *= Math.max(0, 1 - dt * 4.5);
        }
        // Amortecimento natural das molas de carroceria em veículos estacionados após empurrão
        if (!v.rolloverActive && (Math.abs(v.roll || 0) > 1e-4 || Math.abs(v.rollVel || 0) > 1e-3)) {
          const rs = stepSpring(v.roll || 0, v.rollVel || 0, 0, 65, 11.5, dt, -0.25, 0.25);
          v.roll = rs.val; v.rollVel = rs.vel;
        }
        if (Math.abs(v.pitch || 0) > 1e-4 || Math.abs(v.pitchVel || 0) > 1e-3) {
          const ps = stepSpring(v.pitch || 0, v.pitchVel || 0, 0, 65, 11.5, dt, -0.25, 0.25);
          v.pitch = ps.val; v.pitchVel = ps.vel;
        }
      }

      // Inclinação 3D do veículo com mola-amortecedor super-amortecida (zero trepidação no asfalto em qualquer FPS!)
      if (v.grounded) {
        const cleanPitch = Math.abs(targetSlopePitch) < 0.018 ? 0 : targetSlopePitch;
        const cleanRoll = Math.abs(targetSlopeRoll) < 0.018 ? 0 : targetSlopeRoll;
        const sp = stepSpring(v.slopePitch || 0, v.slopePitchVel || 0, cleanPitch, 44, 16.5, dt, -0.56, 0.56);
        v.slopePitch = sp.val; v.slopePitchVel = sp.vel;
        const sr = stepSpring(v.slopeRoll || 0, v.slopeRollVel || 0, cleanRoll, 44, 16.5, dt, -0.40, 0.40);
        v.slopeRoll = sr.val; v.slopeRollVel = sr.vel;
      } else {
        const airDamp5 = Math.exp(-5.0 * dt);
        const airDamp3 = Math.exp(-3.0 * dt);
        v.slopePitchVel = (v.slopePitchVel || 0) * airDamp5;
        v.slopeRollVel = (v.slopeRollVel || 0) * airDamp5;
        v.slopePitch = (v.slopePitch || 0) * airDamp3;
        v.slopeRoll = (v.slopeRoll || 0) * airDamp3;
      }
      v.mesh.rotation.order = 'YXZ';
      v.mesh.rotation.set(v.slopePitch || 0, v.yaw, v.rolloverActive ? (v.roll || 0) : (v.slopeRoll || 0));

      // Suspensão independente por roda acompanhando degraus 3D reais e meio-fios (mola + amortecedor)
      const onStairs = v.grounded && slopeMag > 0.15;
      if (onStairs && absSpd > 0.35) {
        const prevSteps = Math.floor((v.stairDist || 0) / 0.42);
        v.stairDist = (v.stairDist || 0) + absSpd * dt;
        const curSteps = Math.floor(v.stairDist / 0.42);
        if (curSteps !== prevSteps && v === player.inCar && absSpd > 2.2) {
          vibrate(8);
        }
      }

      let meanWheelSusp = 0;
      let stairBodyPitch = 0;
      let stairBodyRoll = 0;
      if (wList) {
        const sinP = Math.sin(v.slopePitch || 0);
        const sinR = Math.sin(v.slopeRoll || 0);
        // Se já estamos amostrando degraus 3D exatos da malha, a onda complementar é mais sutil
        const stepAmp = onStairs ? Math.min(anyExact ? 0.032 : 0.068, (slopeMag - 0.12) * (anyExact ? 0.08 : 0.16)) * Math.min(1.0, absSpd / 3.0) : 0;
        const stepK = (Math.PI * 2) / 0.42;

        for (let wi = 0; wi < wList.length; wi++) {
          const w = wList[wi];
          let targetSusp = 0;
          if (v.grounded) {
            const wh = wheelHits[wi] ? wheelHits[wi].h : null;
            if (wh !== null) {
              const planeWY = v.pos.y - w.localZ * sinP + w.localX * sinR;
              targetSusp = wh - planeWY;
            }
            if (stepAmp > 0.002) {
              const wPhase = ((v.stairDist || 0) + w.localZ * 0.85 + w.localX * 0.35) * stepK;
              const crest = Math.max(0, Math.sin(wPhase));
              targetSusp += crest * stepAmp;
            }
            targetSusp = Math.max(-0.11, Math.min(0.13, targetSusp));
          } else {
            // No ar (salto): suspensão estende para baixo (droop realista)
            targetSusp = -0.095;
          }
          // Mola-amortecedor de roda com sub-stepping (estável em qualquer FPS, zero vibração!)
          const ws = stepSpring(w.suspY || 0, w.suspVel || 0, targetSusp, 185, 18.5, dt, -0.12, 0.14);
          w.suspY = ws.val;
          w.suspVel = ws.vel;
          w.steerPivot.position.y = w.baseY + w.suspY;
          meanWheelSusp += w.suspY;
          stairBodyPitch -= w.suspY * (w.localZ >= 0 ? 1 : -1) * 0.14;
          stairBodyRoll += w.suspY * (w.localX >= 0 ? 1 : -1) * 0.16;
        }
        meanWheelSusp /= wList.length;
      }

      // Mola vertical + balanço suave da carroceria (bodyGroup: inclui lataria, portas e cabine juntas)
      const targetHeave = Math.max(-0.06, Math.min(0.08, meanWheelSusp * 0.55));
      const hs = stepSpring(v.suspHeave || 0, v.suspHeaveVel || 0, targetHeave, 85, 13.0, dt, -0.08, 0.09);
      v.suspHeave = hs.val;
      v.suspHeaveVel = hs.vel;

      if (v.parts.chassis) {
        v.parts.chassis.position.y = v.rolloverActive ? 0 : v.suspHeave;
        v.parts.chassis.rotation.z = (v.rolloverActive ? 0 : (v.roll || 0)) + stairBodyRoll;
        v.parts.chassis.rotation.x = (v.pitch || 0) + stairBodyPitch;
      }

      if (v.doorAutoTimer > 0) {
        v.doorAutoTimer -= dt;
        if (v.doorAutoTimer <= 0) {
          v.doorsOpen = false;
          if (player.inCar === v) ui.btnCarDoors.classList.remove('on');
        }
      }
      const targetDoor = v.doorsOpen ? 1.05 : 0.0;
      v.doorAngle += (targetDoor - v.doorAngle) * Math.min(1, dt * 8.5);
      const angL = Math.max(v.doorAngle, v.leftDoorAnimAngle || 0);
      const angR = Math.max(v.doorAngle, v.rightDoorAnimAngle || 0);
      if (v.parts.doorL) v.parts.doorL.rotation.y = (v.parts.doorLSign || -1) * angL;
      if (v.parts.doorR) v.parts.doorR.rotation.y = (v.parts.doorRSign || 1) * angR;
      if (v.parts.doorLR) v.parts.doorLR.rotation.y = (v.parts.doorLRSign || -1) * v.doorAngle;
      if (v.parts.doorRR) v.parts.doorRR.rotation.y = (v.parts.doorRRSign || 1) * v.doorAngle;
      if (v.parts.hood) {
        const targetHood = v.hoodOpen ? -0.78 : 0.0;
        v.hoodAngle = (v.hoodAngle || 0) + (targetHood - (v.hoodAngle || 0)) * Math.min(1, dt * 7.5);
        v.parts.hood.rotation.x = v.hoodAngle;
      }

      if (v.parts.steeringWheel) {
        _steerWheelQuat.setFromAxisAngle(_steerWheelAxis, v.steerAngle * 2.2);
        if (v.parts.steeringInitQ) {
          v.parts.steeringWheel.quaternion.copy(v.parts.steeringInitQ).multiply(_steerWheelQuat);
        } else {
          v.parts.steeringWheel.quaternion.copy(_steerWheelQuat);
        }
      }

      const wheelSpin = v.speed * dt * 2.9 * fs;
      const burnoutRearSpin = v.burnoutActive ? (28 + 26 * (v.burnoutHeat || 0.5)) * dt * fs : 0;
      const steerMax = v.wheelSteerMax || 0.34;
      v.parts.wheels.forEach((w) => {
        if (w.front) w.steerPivot.rotation.y = v.steerAngle * steerMax;
        const spin = v.burnoutActive ? (w.front ? 0 : burnoutRearSpin) : wheelSpin;
        w.spinObj.rotation.x = (w.spinObj.rotation.x + spin) % (Math.PI * 2);
      });

      const interiorLit = v.doorsOpen || (v.leftDoorAnimAngle > 0.06) || (v.rightDoorAnimAngle > 0.06) || (v === player.inCar && v.lightsOn && v.doorsOpen);
      const braking = (v === player.inCar) && (input.brake || padState.brake || keys['KeyS'] || keys['ArrowDown']);
      if (v.parts.headLightGroup) {
        v.parts.headLightGroup.visible = Boolean(v.lightsOn);
        if (v.parts.headBeamMat) v.parts.headBeamMat.opacity = 0.02 + streetLampState.nightFactor * 0.075;
      }
      const bothHeadBroken = Boolean(v.headLightLBroken && v.headLightRBroken);
      const oneHeadBroken = Boolean(v.headLightLBroken !== v.headLightRBroken);
      const headWorking = Boolean(v.lightsOn && !bothHeadBroken && !v.exploded);
      if (v.parts.headLightGroup) {
        v.parts.headLightGroup.visible = headWorking;
        if (headWorking && v.parts.headLightGroup.children && v.parts.headLightGroup.children.length >= 2) {
          v.parts.headLightGroup.children[0].visible = !v.headLightLBroken;
          v.parts.headLightGroup.children[1].visible = !v.headLightRBroken;
        }
      }
      if (v.parts.tailLightGroup) {
        v.parts.tailLightGroup.visible = Boolean((v.lightsOn || braking) && !v.tailLightBroken && !v.exploded);
        if (v.parts.tailMat) v.parts.tailMat.opacity = braking ? 0.98 : 0.58;
      }

      if (v === player.inCar && headWorking && window._sharedCarHeadSpot) {
        activeSpotUsed = true;
        const hs = window._sharedCarHeadSpot;
        const hm = v.parts.headMidLocal || { x: 0, y: 0.68, z: 2.0 * fs };
        const hwx = v.pos.x + hm.x * cosY + hm.z * sinY;
        const hwz = v.pos.z - hm.x * sinY + hm.z * cosY;
        hs.position.set(hwx, v.pos.y + hm.y, hwz);
        hs.target.position.set(hwx + sinY * 24 * fs, v.pos.y - 0.15, hwz + cosY * 24 * fs);
        if (hs.color) hs.color.set(v.xenonHex || '#fff4d8');
        const baseInt = (v.xenonHex && v.xenonHex !== '#fff4d8' ? 3.4 : 2.6) + streetLampState.nightFactor * 1.4;
        hs.intensity = oneHeadBroken ? (baseInt * 0.48) : baseInt;
      }
      if (interiorLit && (v === player.inCar || (gameMode === 'lobby' && v === vehicles[0])) && window._sharedCarDomeLight) {
        activeDomeUsed = true;
        const dl = window._sharedCarDomeLight;
        dl.position.set(v.pos.x + sinY * 0.15 * fs, v.pos.y + 1.15, v.pos.z + cosY * 0.15 * fs);
        dl.intensity = 1.6;
      }
      v.parts.headMats.forEach((m) => { if (m.emissiveIntensity !== undefined) m.emissiveIntensity = headWorking ? (oneHeadBroken ? 1.1 : 2.8) : 0.0; });
      v.parts.tailMats.forEach((m) => { if (m.emissiveIntensity !== undefined) m.emissiveIntensity = (!v.tailLightBroken && !v.exploded) ? (braking ? 4.5 : (v.lightsOn ? 1.8 : 0.1)) : 0.0; });
      v.parts.intLightMats.forEach((m) => { if (m.emissiveIntensity !== undefined) m.emissiveIntensity = interiorLit ? 3.0 : 0.2; });
    }
    if (!activeSpotUsed && window._sharedCarHeadSpot) window._sharedCarHeadSpot.intensity = 0.0;
    if (!activeDomeUsed && window._sharedCarDomeLight) window._sharedCarDomeLight.intensity = 0.0;
  }

  const _tmpEuler = new THREE.Euler();
  const _tmpQuat = new THREE.Quaternion();
  const _tmpInvWQ = new THREE.Quaternion();
  const _tmpWorldQ = new THREE.Quaternion();
  function setBoneDelta(n, name, rx, ry, rz) {
    const bone = n.bones && n.bones[name];
    const initQ = n.boneInitQ && n.boneInitQ[name];
    if (!bone || !initQ) return;
    _tmpEuler.set(rx, ry, rz, 'XYZ');
    _tmpQuat.setFromEuler(_tmpEuler);
    bone.quaternion.copy(initQ).multiply(_tmpQuat);
  }

  // Aplica rotação desejada no espaço do personagem (+Y cima, +Z frente, +X esquerda), convertendo para o espaço local do osso
  function setBoneWorldDelta(n, name, wx, wy, wz) {
    const bone = n.bones && n.bones[name];
    const initQ = n.boneInitQ && n.boneInitQ[name];
    const wInitQ = n.boneWorldInitQ && n.boneWorldInitQ[name];
    if (!bone || !initQ || !wInitQ) return;
    _tmpEuler.set(wx, wy, wz, 'XYZ');
    _tmpWorldQ.setFromEuler(_tmpEuler);
    _tmpInvWQ.copy(wInitQ).invert();
    _tmpQuat.copy(_tmpInvWQ).multiply(_tmpWorldQ).multiply(wInitQ);
    bone.quaternion.copy(initQ).multiply(_tmpQuat);
  }

  // Retargeting leve (zero-GC, 60 FPS) da animação "Snake Hip Hop Dance" (Mixamo FBX) para os NPCs Job (NPC 1 21-bones e NPC 2 DOA)
  let jobSnakeDanceData = null;
  fetch('models/chars/snake_hiphop_retarget.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => { if (d && d.tracks && d.frames > 1) jobSnakeDanceData = d; })
    .catch(() => {});

  const _danceQ0 = new THREE.Quaternion();
  const _danceQ1 = new THREE.Quaternion();
  const _danceQ = new THREE.Quaternion();
  const JOB_DANCE_MAP_NPC1 = {
    hips: 'Hips', spine: 'Spine', chest: 'Chest', neck: 'Neck', head: 'Head',
    armL: 'UpperArmL', foreL: 'ForeArmL', armR: 'UpperArmR', foreR: 'ForeArmR',
    thighL: 'ThighL', calfL: 'ShinL', thighR: 'ThighR', calfR: 'ShinR'
  };
  const JOB_DANCE_MAP_DOA = {
    hips: 'pelvis_07', spine: 'spine_lower_0168', chest: 'spine_upper_0169',
    neck: 'head_neck_lower_0170', head: 'head_neck_upper_0171',
    armL: 'arm_left_shoulder_2_0266', foreL: 'arm_left_elbow_0267',
    armR: 'arm_right_shoulder_2_0292', foreR: 'arm_right_elbow_0293',
    thighL: 'leg_left_thigh_08', calfL: 'leg_left_knee_09',
    thighR: 'leg_right_thigh_015', calfR: 'leg_right_knee_016'
  };
  const JOB_DANCE_KEYS = ['hips', 'spine', 'chest', 'neck', 'head', 'armL', 'foreL', 'armR', 'foreR', 'thighL', 'calfL', 'thighR', 'calfR'];

  function setBoneWorldDeltaQuat(n, name, worldDeltaQ) {
    const bone = n.bones && n.bones[name];
    const initQ = n.boneInitQ && n.boneInitQ[name];
    const wInitQ = n.boneWorldInitQ && n.boneWorldInitQ[name];
    if (!bone || !initQ || !wInitQ) return;
    _tmpInvWQ.copy(wInitQ).invert();
    _tmpQuat.copy(_tmpInvWQ).multiply(worldDeltaQ).multiply(wInitQ);
    bone.quaternion.copy(initQ).multiply(_tmpQuat);
  }

  function applyJobSnakeDance(n, dt) {
    const data = jobSnakeDanceData;
    if (!data || !n || !n.bones) return false;
    const isDoa = Boolean(n.isDoa && n.bones['pelvis_07']);
    const boneMap = isDoa ? JOB_DANCE_MAP_DOA : JOB_DANCE_MAP_NPC1;
    if (!n.bones[boneMap.hips]) return false;

    // Roda primeiro a física secundária (seios, cabelo, saia, piscar) em idle
    animateJobNpcBones(n, dt, false);

    // Avança o tempo em loop contínuo
    n.danceTime = ((n.danceTime || 0) + dt) % data.duration;
    const fPos = n.danceTime * data.fps;
    const i0 = Math.floor(fPos) % data.frames;
    const i1 = (i0 + 1) % data.frames;
    const alpha = fPos - Math.floor(fPos);

    // Aplica subida/descida natural do quadril na dança
    if (data.hipsDy && data.hipsDy.length === data.frames) {
      const dy = data.hipsDy[i0] + (data.hipsDy[i1] - data.hipsDy[i0]) * alpha;
      const clampedDy = Math.max(-0.22, Math.min(0.14, dy));
      if (isDoa && n.doaRoot) {
        n.doaRoot.position.y = (n.doaBaseY || 0) + clampedDy;
      } else if (n.bones.Hips) {
        if (n._hipsBaseY === undefined) n._hipsBaseY = n.bones.Hips.position.y;
        n.bones.Hips.position.y = n._hipsBaseY + clampedDy;
      }
    }

    // SLERP por osso (zero alocação)
    const o0 = i0 * 4;
    const o1 = i1 * 4;
    for (let k = 0; k < JOB_DANCE_KEYS.length; k++) {
      const key = JOB_DANCE_KEYS[k];
      const arr = data.tracks[key];
      const bName = boneMap[key];
      if (!arr || !bName || !n.bones[bName]) continue;
      _danceQ0.set(arr[o0], arr[o0 + 1], arr[o0 + 2], arr[o0 + 3]);
      _danceQ1.set(arr[o1], arr[o1 + 1], arr[o1 + 2], arr[o1 + 3]);
      _danceQ.slerpQuaternions(_danceQ0, _danceQ1, alpha);
      setBoneWorldDeltaQuat(n, bName, _danceQ);
    }
    return true;
  }

  function animateDoaNpcBones(n, dt, isWalking) {
    const t = performance.now() * 0.001;
    n.moveBlend = (n.moveBlend || 0) + ((isWalking ? 1 : 0) - (n.moveBlend || 0)) * Math.min(1, dt * 11);
    const isJumping = (n.grounded === false) || Math.abs(n.velY || 0) > 1.2;
    n.airBlend = (n.airBlend || 0) + ((isJumping ? 1 : 0) - (n.airBlend || 0)) * Math.min(1, dt * 12);
    const mb = n.moveBlend * (1 - n.airBlend);
    const ab = n.airBlend;
    const ib = (1 - n.moveBlend) * (1 - n.airBlend);

    n.phase += dt * (2.0 + n.moveBlend * 4.4);
    const s = Math.sin(n.phase);
    const c = Math.cos(n.phase);

    // Mesma física real de mola-amortecedor da protagonista (npc_outer_plane.glb)!
    const isCrouching = (n.crouchTimer || 0) > 0;
    const isAirborne = Math.abs(n.velY) > 0.15;
    let targetBounce = mb > 0.1 ? Math.abs(c) * 0.16 * mb : Math.sin(t * 2.2) * 0.025;
    if (isCrouching) targetBounce = -0.14;
    else if (isAirborne) targetBounce = Math.max(-0.32, Math.min(0.32, -n.velY * 0.055));

    n.springVel += ((targetBounce - n.springPos) * 46 - n.springVel * 4.6) * dt;
    n.springPos = Math.max(-0.38, Math.min(0.38, n.springPos + n.springVel * dt));

    const targetHair = (0.04 + Math.sin(t * 1.8) * 0.05) * (1 - mb) + (0.14 + s * 0.11) * mb;
    n.hairVel += ((targetHair - n.hairSway) * 32 - n.hairVel * 4.8 - n.velY * 0.05) * dt;
    n.hairSway = Math.max(-0.42, Math.min(0.42, n.hairSway + n.hairVel * dt));

    // Agachamento + bounce natural da passada no root
    if (n.doaRoot) {
      const stepBob = Math.abs(c) * 0.028 * mb;
      n.doaRoot.position.y = n.doaBaseY - (isCrouching ? 0.12 : 0) + stepBob;
    }
    setBoneWorldDelta(
      n, 'pelvis_07',
      (isCrouching ? 0.08 : 0) + ab * 0.10,
      s * 0.10 * mb,
      c * 0.045 * mb + Math.sin(t * 1.4) * 0.015 * ib
    );
    setBoneWorldDelta(
      n, 'spine_lower_0168',
      (isCrouching ? 0.12 : 0) + 0.06 * mb + Math.sin(t * 2.2) * 0.025 * ib + ab * 0.08,
      -s * 0.06 * mb,
      0
    );
    setBoneWorldDelta(n, 'spine_upper_0169', Math.sin(t * 2.4) * 0.028 * (1 - mb * 0.5) + 0.04 * mb, -s * 0.04 * mb, 0);

    // Seios & Glúteos com direção exata igual à protagonista (-wx levanta +Z para +Y)
    const bustL = n.springPos + (isWalking ? s * 0.04 : 0);
    const bustR = n.springPos - (isWalking ? s * 0.04 : 0);
    const bustRz = isWalking ? c * 0.04 : Math.sin(t * 2.1) * 0.015;
    ['breast_left_base_0317', 'breast_left_a_0319', 'breast_left_b_0300', 'breast_left_tip_0318'].forEach((bn, bi) => {
      const m = bi === 0 ? 1.0 : 0.35;
      setBoneWorldDelta(n, bn, -bustL * m, 0, bustRz * m);
    });
    ['breast_right_base_0323', 'breast_right_a_0325', 'breast_right_b_0326', 'breast_right_tip_0324'].forEach((bn, bi) => {
      const m = bi === 0 ? 1.0 : 0.35;
      setBoneWorldDelta(n, bn, -bustR * m, 0, -bustRz * m);
    });
    setBoneWorldDelta(n, 'leg_left_butt_ctr_022', (isWalking ? s * 0.12 : 0) - n.springPos * 0.65, 0, 0);
    setBoneWorldDelta(n, 'leg_right_butt_ctr_023', (isWalking ? -s * 0.12 : 0) - n.springPos * 0.65, 0, 0);

    // Física real da saia abrindo radialmente com pulo/vento/mola
    const skirtLift = isAirborne ? Math.max(-0.18, Math.min(0.45, n.velY * 0.055)) : (isCrouching ? 0.16 : 0);
    const skirtBounce = Math.abs(n.springPos) * 0.48;
    if (n.skirtBones) {
      for (const sb of n.skirtBones) {
        const info = (n.skirtInfo && n.skirtInfo[sb]) || { dx: 0, dz: 0 };
        const isFront = info.dz > 0.015 || sb.includes('front');
        const isBack = info.dz < -0.015 || sb.includes('back');
        const sideSign = info.dx >= 0 ? 1 : -1;
        const legPush = isWalking ? (isFront ? Math.max(0, s * 0.20) : (isBack ? Math.max(0, -s * 0.18) : 0)) : 0;
        const sideSway = isWalking ? c * 0.05 : Math.sin(t * 1.6 + (sideSign > 0 ? 0.5 : 0)) * 0.025;
        const flare = skirtLift + skirtBounce + legPush;
        const wx = isFront ? -flare * 0.72 : (isBack ? flare * 0.72 : 0);
        const wz = sideSign * flare * 0.42 + (sideSign > 0 ? sideSway : -sideSway);
        setBoneWorldDelta(n, sb, wx, 0, wz);
      }
    }

    // Cabelo longo balançando apenas para trás (nunca entra na cintura/corpo)
    const doaHairBack = -Math.max(0.08, Math.abs(n.hairSway) * 0.95);
    ['hair_root_tail_left_0234', 'hair_tail_left_a_0235', 'hair_tail_left_b_0236', 'hair_tail_left_c_0237'].forEach((hn, hi) => {
      const m = hi === 0 ? 0.9 : 0.4;
      setBoneWorldDelta(n, hn, doaHairBack * m, 0, (isWalking ? c * 0.07 : Math.sin(t * 1.4 + hi * 0.5) * 0.03) * m);
    });
    ['hair_root_tail_right_0249', 'hair_tail_right_a_0250', 'hair_tail_right_b_0251', 'hair_tail_right_c_0252'].forEach((hn, hi) => {
      const m = hi === 0 ? 0.9 : 0.4;
      setBoneWorldDelta(n, hn, doaHairBack * m, 0, (isWalking ? -s * 0.09 : Math.cos(t * 1.4 + hi * 0.5) * 0.04) * m);
    });

    // Pernas fechadas naturalmente (corrige A-pose 15° da DOA!) + joelhos, tornozelos, braços, cotovelos e pescoço articulados!
    const legCloseZ = 0.22;
    const armDownZ = 0.68;
    const headLookY = Math.sin(t * 1.1 + n.phase * 0.2) * 0.16;
    const headNodX = Math.sin(t * 1.6) * 0.06;
    const headTiltZ = Math.sin(t * 0.9) * 0.05;

    if (isCrouching) {
      setBoneWorldDelta(n, 'leg_left_thigh_08', -0.55, 0, -legCloseZ);
      setBoneWorldDelta(n, 'leg_right_thigh_015', -0.55, 0, legCloseZ);
      setBoneWorldDelta(n, 'leg_left_knee_09', 1.05, 0, 0);
      setBoneWorldDelta(n, 'leg_right_knee_016', 1.05, 0, 0);
      setBoneWorldDelta(n, 'leg_left_ankle_010', -0.35, 0, 0);
      setBoneWorldDelta(n, 'leg_right_ankle_017', -0.35, 0, 0);
      setBoneWorldDelta(n, 'arm_left_shoulder_2_0266', -0.22, 0, -armDownZ - 0.04);
      setBoneWorldDelta(n, 'arm_right_shoulder_2_0292', -0.22, 0, armDownZ + 0.04);
      setBoneWorldDelta(n, 'arm_left_elbow_0267', -0.65, 0, 0);
      setBoneWorldDelta(n, 'arm_right_elbow_0293', -0.65, 0, 0);
      setBoneWorldDelta(n, 'head_neck_lower_0170', -0.06, 0, 0);
      setBoneWorldDelta(n, 'head_neck_upper_0171', -0.08, 0, 0);
    } else {
      const kneeLWalk = Math.max(0, -c) * 0.85 + Math.max(0, s) * 0.22;
      const kneeRWalk = Math.max(0, c) * 0.85 + Math.max(0, -s) * 0.22;
      const footLWalk = Math.max(0, -s) * 0.16 - Math.max(0, c) * 0.06;
      const footRWalk = Math.max(0, s) * 0.16 - Math.max(0, -c) * 0.06;
      const g1 = Math.sin(t * 2.1 + n.phase * 0.5);
      const g2 = Math.cos(t * 1.7 + n.phase * 0.3);

      setBoneWorldDelta(n, 'leg_left_thigh_08', (-s * 0.52) * mb + (-0.42) * ab, 0, -legCloseZ);
      setBoneWorldDelta(n, 'leg_right_thigh_015', (s * 0.52) * mb + (0.18) * ab, 0, legCloseZ);
      setBoneWorldDelta(n, 'leg_left_knee_09', 0.05 * ib + kneeLWalk * mb + 0.85 * ab, 0, 0);
      setBoneWorldDelta(n, 'leg_right_knee_016', 0.05 * ib + kneeRWalk * mb + 0.45 * ab, 0, 0);
      setBoneWorldDelta(n, 'leg_left_ankle_010', footLWalk * mb + 0.18 * ab, 0, 0);
      setBoneWorldDelta(n, 'leg_right_ankle_017', footRWalk * mb + 0.15 * ab, 0, 0);
      setBoneWorldDelta(n, 'arm_left_shoulder_2_0266', (-0.14 + g1 * 0.10) * ib + (s * 0.44) * mb + (-0.55) * ab, 0, -armDownZ - g2 * 0.04 * ib + 0.28 * ab);
      setBoneWorldDelta(n, 'arm_right_shoulder_2_0292', (-0.12 - g2 * 0.09) * ib + (-s * 0.44) * mb + (-0.45) * ab, 0, armDownZ + g1 * 0.04 * ib - 0.28 * ab);
      setBoneWorldDelta(n, 'arm_left_elbow_0267', (-0.42 + g1 * 0.16) * ib + (-0.28 - Math.max(0, -s) * 0.52) * mb - 0.55 * ab, 0, 0);
      setBoneWorldDelta(n, 'arm_right_elbow_0293', (-0.40 - g2 * 0.15) * ib + (-0.28 - Math.max(0, s) * 0.52) * mb - 0.55 * ab, 0, 0);
      setBoneWorldDelta(n, 'head_neck_lower_0170', headNodX * 0.5 * ib + Math.abs(c) * 0.04 * mb, headLookY * (0.5 * ib + 0.4 * mb), headTiltZ * 0.4 * ib);
      setBoneWorldDelta(n, 'head_neck_upper_0171', headNodX * ib + (-0.03 + Math.abs(c) * 0.05) * mb, headLookY * (ib + 0.6 * mb), headTiltZ * (ib + 0.5 * mb));
    }

    // Piscar real das pálpebras e movimento suave dos globos oculares no espaço mundial
    n.blinkTimer -= dt;
    if (n.blinkTimer <= 0) n.blinkTimer = 2.2 + Math.random() * 1.8;
    const blinkAmt = n.blinkTimer < 0.18 ? Math.sin((n.blinkTimer / 0.18) * Math.PI) * 0.52 : 0.0;
    setBoneWorldDelta(n, 'head_eyelid_left_upper_01', blinkAmt, 0, 0);
    setBoneWorldDelta(n, 'head_eyelid_right_upper_0192', blinkAmt, 0, 0);
    const eyeYaw = Math.sin(t * 0.9) * 0.12;
    setBoneWorldDelta(n, 'head_eyeball_left_0180', 0, eyeYaw, 0);
    setBoneWorldDelta(n, 'head_eyeball_right_0213', 0, eyeYaw, 0);

    // Animação de Combo de Soco na Lutadora DOA (NPC 2)
    if (n.punchAnim && n.punchAnim > 0) {
      const maxDur = n.punchCombo === 2 ? 0.34 : 0.26;
      const pT = Math.sin((n.punchAnim / maxDur) * Math.PI);
      const isLeft = n.punchCombo === 1;
      setBoneWorldDelta(n, 'spine_upper_025', 0.16 * pT, (isLeft ? -0.45 : 0.45) * pT, 0);
      if (isLeft) {
        setBoneWorldDelta(n, 'arm_left_shoulder_2_0266', -1.52 * pT, 0.16 * pT, -0.25);
        setBoneWorldDelta(n, 'arm_left_elbow_0267', -0.22 * (1 - pT), 0, 0);
      } else {
        setBoneWorldDelta(n, 'arm_right_shoulder_2_0292', -1.58 * pT, -0.20 * pT, 0.25);
        setBoneWorldDelta(n, 'arm_right_elbow_0293', (n.punchCombo === 2 ? -0.58 : -0.18) * pT, 0, 0);
      }
    }
  }

  // Parâmetros de Ragdoll Ativo e Cinemática Inversa (IK) estilo Euphoria com limites articulares anatômicos
  const EUPHORIA_PHYS = {
    massKg: 78,
    stiffness: { spine: 38, chest: 36, neck: 34, head: 30, arm: 28, fore: 26, thigh: 42, calf: 40 },
    damping: { spine: 7.2, chest: 7.0, neck: 6.8, head: 6.2, arm: 5.5, fore: 5.2, thigh: 7.8, calf: 7.4 },
    // [minX, maxX, minY, maxY, minZ, maxZ] em radianos para impedir dobras não naturais
    limits: {
      hips: [-0.65, 0.75, -0.55, 0.55, -0.45, 0.45],
      spine: [-0.45, 0.55, -0.45, 0.45, -0.38, 0.38],
      chest: [-0.40, 0.50, -0.40, 0.40, -0.35, 0.35],
      neck: [-0.55, 0.55, -0.65, 0.65, -0.45, 0.45],
      head: [-0.60, 0.60, -0.75, 0.75, -0.45, 0.45],
      thigh: [-1.75, 0.95, -0.45, 0.45, -0.55, 0.55],
      calf: [0.0, 2.25, -0.15, 0.15, -0.15, 0.15],
      foot: [-0.65, 0.75, -0.25, 0.25, -0.30, 0.30],
      arm: [-2.40, 1.45, -1.20, 1.20, -1.65, 1.65],
      fore: [-2.30, 0.05, -0.35, 0.35, -0.35, 0.35]
    }
  };

  function clampJointDelta(slot, dx, dy, dz) {
    const lim = EUPHORIA_PHYS.limits[slot];
    if (!lim) return [dx, dy, dz];
    return [
      Math.max(lim[0], Math.min(lim[1], dx)),
      Math.max(lim[2], Math.min(lim[3], dy)),
      Math.max(lim[4], Math.min(lim[5], dz))
    ];
  }

  function applyClampedBoneDelta(n, boneName, slot, dx, dy, dz) {
    if (!boneName) return;
    const [cx, cy, cz] = clampJointDelta(slot, dx, dy, dz);
    setBoneWorldDelta(n, boneName, cx, cy, cz);
  }

  function updateActiveRagdoll(n, dt, isDead, impactSpeed) {
    const r = n.customRig;
    if (!r) return;
    if (!n._ragState) {
      n._ragState = {
        ang: { spine: [0, 0, 0], head: [0, 0, 0], armL: [0, 0, 0], armR: [0, 0, 0], foreL: [0, 0, 0], foreR: [0, 0, 0], thighL: [0, 0, 0], thighR: [0, 0, 0], calfL: [0, 0, 0], calfR: [0, 0, 0] },
        vel: { spine: [0, 0, 0], head: [0, 0, 0], armL: [0, 0, 0], armR: [0, 0, 0], foreL: [0, 0, 0], foreR: [0, 0, 0], thighL: [0, 0, 0], thighR: [0, 0, 0], calfL: [0, 0, 0], calfR: [0, 0, 0] }
      };
    }
    const rs = n._ragState;
    const limp = isDead ? 0.25 : 1.0;
    const tgt = {
      spine: [isDead ? 0.35 : -0.22, 0, Math.sin(impactSpeed) * 0.15],
      head: [isDead ? 0.42 : -0.25, 0.20, 0.15],
      armL: [-0.85, 0, 0.75],
      armR: [-0.70, 0, -0.82],
      foreL: [-0.95, 0, 0],
      foreR: [-1.05, 0, 0],
      thighL: [isDead ? -0.35 : -0.45, 0, 0.15],
      thighR: [isDead ? 0.18 : 0.22, 0, -0.15],
      calfL: [0.65, 0, 0],
      calfR: [0.45, 0, 0]
    };
    const keys = Object.keys(tgt);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const slot = k.replace(/[LR]$/, '');
      const kStiff = (EUPHORIA_PHYS.stiffness[slot] || 30) * limp;
      const kDamp = EUPHORIA_PHYS.damping[slot] || 6.0;
      const a = rs.ang[k], v = rs.vel[k], t = tgt[k];
      for (let axis = 0; axis < 3; axis++) {
        v[axis] += ((t[axis] - a[axis]) * kStiff - v[axis] * kDamp) * dt;
        a[axis] += v[axis] * dt;
      }
      const boneName = r[k];
      if (boneName) applyClampedBoneDelta(n, boneName, slot, a[0], a[1], a[2]);
    }
  }

  // --- NPCs FÍSICOS DE MISSÃO EM LIBERTY CITY (Streaming por proximidade < 55m para manter 60 FPS) ---
  const MISSION_GIVERS = [
    { id: 'marta', name: 'Dona Marta',     x: -175.4, z: -182.2, yaw: 1.57,  model: 'models/chars/gta5_ped_business_f.glb',        kind: 'custom_female', color: '#ffd41f', sideType: 'uber' },
    { id: 'bola',  name: 'Mecânico Bola',  x: -136.8, z: -182.8, yaw: 0.0,   model: 'models/chars/gta5_ped_man.glb',               kind: 'custom_male',   color: '#ffd41f', sideType: null },
    { id: 'ruan',  name: 'DJ Ruan',        x: -52.5,  z: -343.5, yaw: -1.57, model: 'models/chars/gta5_ped_beach_m.glb',           kind: 'custom_male',   color: '#ffd41f', sideType: 'race' },
    { id: 'nina',  name: 'Nina',           x: -168.5, z: -171.2, yaw: 3.14,  model: 'models/chars/gta5_ped_beach_f.glb',           kind: 'custom_female', color: '#ffd41f', sideType: null },
    { id: 'silva', name: 'Delegado Silva', x: -182.5, z: -163.5, yaw: 1.57,  model: 'models/chars/gta5_ped_cop.glb',               kind: 'custom_male',   color: '#38bdf8', sideType: 'police' }
  ];

  function createMissionExclamationSprite(bgColor, borderColor) {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.beginPath();
    ctx.arc(64, 64, 48, 0, Math.PI * 2);
    ctx.fillStyle = bgColor || '#ffd41f';
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = borderColor || '#111827';
    ctx.stroke();
    ctx.fillStyle = '#111827';
    ctx.font = '900 74px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 64, 68);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sp.scale.set(1.15, 1.15, 1);
    sp.visible = false;
    scene.add(sp);
    return sp;
  }

  function ensureMissionGiverLoaded(g) {
    if (g.loading || g.loaded) return;
    g.loading = true;
    const finishSetup = (built, isCustom) => {
      g.loading = false;
      if (!built) return;
      built.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
      const gy = getSafeGroundForSpawn(g.x, g.z, 0.05);
      g.y = gy;
      built.position.set(g.x, gy, g.z);
      built.rotation.y = g.yaw;
      scene.add(built);

      const bones = {};
      const boneInitQ = {};
      const boneWorldInitQ = {};
      built.updateMatrixWorld(true);
      const invMeshQ = new THREE.Quaternion();
      built.getWorldQuaternion(invMeshQ);
      invMeshQ.invert();
      const _wq = new THREE.Quaternion();
      built.traverse((o) => {
        if (o.isBone && o.name) {
          bones[o.name] = o;
          boneInitQ[o.name] = o.quaternion.clone();
          o.getWorldQuaternion(_wq);
          boneWorldInitQ[o.name] = invMeshQ.clone().multiply(_wq);
        }
      });
      g.npcObj = {
        mesh: built,
        pos: built.position,
        bones,
        boneInitQ,
        boneWorldInitQ,
        isCustomChar: isCustom,
        isMaleNpc: g.kind === 'custom_male',
        customRig: isCustom ? buildCustomRigMap(Object.values(bones), { armDownZ: 0.62 }, []) : null,
        customRoot: built.userData ? built.userData.customRoot : null,
        customBaseY: built.userData ? (built.userData.customBaseY || 0) : 0,
        phase: Math.random() * 6.28,
        moveBlend: 0,
        airBlend: 0,
        springPos: 0,
        springVel: 0,
        hairSway: 0,
        hairVel: 0,
        blinkTimer: 1.5 + Math.random() * 2.5,
        velY: 0,
        grounded: true,
        armRestZ: 0.38
      };
      g.loaded = true;
    };

    // Reutiliza clones leves dos templates já carregados na VRAM (zero texturas/GLBs duplicados -> 60 FPS!)
    if (g.id === 'marta' && citizenTemplates && citizenTemplates[0]) {
      finishSetup(cloneSkinnedObject(citizenTemplates[0]), true);
      return;
    }
    if ((g.id === 'bola' || g.id === 'ruan') && citizenTemplates && citizenTemplates[1]) {
      finishSetup(cloneSkinnedObject(citizenTemplates[1]), true);
      return;
    }
    if (g.id === 'nina' && npcJobTemplate) {
      finishSetup(cloneSkinnedObject(npcJobTemplate), false);
      return;
    }

    loadGLB(g.model).then((raw) => {
      if (!raw) { g.loading = false; return; }
      let built;
      if (g.kind === 'npc1') {
        built = raw;
      } else {
        if (g.model.includes('claude')) raw.rotation.y = -Math.PI * 0.5;
        built = normalizeCustomCharScene(raw, 1.76);
      }
      finishSetup(built, g.kind !== 'npc1');
    }).catch(() => { g.loading = false; });
  }

  let _mgAnimTick = 0;
  function updateMissionGivers(dt) {
    const inLC = (activeMapMode === 'lc');
    const missionActive = Boolean(window.BrasilMissions && window.BrasilMissions.isActive && window.BrasilMissions.isActive());
    const nextStory = (window.BrasilMissions && window.BrasilMissions.getNextStoryMission) ? window.BrasilMissions.getNextStoryMission() : null;
    const bob = Math.sin(performance.now() * 0.0045) * 0.16;
    _mgAnimTick = (_mgAnimTick + 1) & 1;

    for (let i = 0; i < MISSION_GIVERS.length; i++) {
      const g = MISSION_GIVERS[i];
      // Mostra ícone "!" no NPC da próxima missão da história (e azul no Delegado Silva quando livre)
      const isNextStory = Boolean(nextStory && nextStory.contact === g.id);
      const isPoliceAvailable = (g.id === 'silva' && !missionActive);
      g.hasIcon = inLC && !missionActive && (isNextStory || isPoliceAvailable);

      const d = Math.hypot(player.pos.x - g.x, player.pos.z - g.z);
      if (g.hasIcon && d < 190) {
        if (!g.sprite) g.sprite = createMissionExclamationSprite(isNextStory ? '#ffd41f' : '#38bdf8', '#0f172a');
        if (g.y === undefined) g.y = getSafeGroundForSpawn(g.x, g.z, 0.05);
        g.sprite.visible = true;
        g.sprite.position.set(g.x, g.y + 2.35 + bob, g.z);
      } else if (g.sprite) {
        g.sprite.visible = false;
      }

      // Streaming ultra-leve: só carrega/exibe o NPC ativo quando < 34m (e oculta > 44m) para manter 60 FPS!
      if (inLC && g.hasIcon && d < 34) {
        ensureMissionGiverLoaded(g);
        if (g.loaded && g.npcObj && g.npcObj.mesh) {
          g.npcObj.mesh.visible = true;
          if (d < 8.0) {
            const lookYaw = Math.atan2(player.pos.x - g.x, player.pos.z - g.z);
            g.npcObj.mesh.rotation.y = lookYaw;
          }
          if (d < 22 && _mgAnimTick === 0) {
            animateJobNpcBones(g.npcObj, dt * 2.0, false);
          }
        }
      } else if (g.loaded && g.npcObj && g.npcObj.mesh && (d > 44 || !inLC || !g.hasIcon)) {
        g.npcObj.mesh.visible = false;
      }
    }
  }

  function animateJobNpcBones(n, dt, isWalking) {
    if (n && n.ual2Clip && window.BrasilUAL2 && window.BrasilUAL2.applyToEntity(n, dt, isWalking)) {
      return;
    }
    if (n.isDoa && n.bones && n.bones['pelvis_07']) {
      animateDoaNpcBones(n, dt, isWalking);
      return;
    }
    if (n.isCustomChar) {
      // NPCs e Policiais (isCopNpc) com customRig usam 100% Mixamo v3 sincronizado com estado e velocidade reais!
      if (n !== player && n.customRig && n.boneWorldInitQ && window.BrasilMixamo && window.BrasilMixamo.isReady()) {
        const isCop = Boolean(n.isCopNpc || n.isPolice);
        const realSpd = typeof n._realSpeed === 'number' ? n._realSpeed : (isWalking ? (isCop ? 3.8 : 1.65) : 0);
        const effWalk = isWalking && realSpd > 0.18;
        const isPanic = !isCop && (n.aiState === 'panic_flee' || n.aiState === 'flee' || n.aiState === 'cower' || (n.panicTimer || 0) > 0);
        const copAlert = isCop && ((player.wanted || 0) >= 1 || n.hostileToPlayer);
        let mood = '';
        if (!effWalk && !isPanic && !isCop && !n.hostileToPlayer) {
          if (n.aiState === 'chat') {
            mood = 'talk';
          } else if (n.aiState === 'idle_look') {
            if (n._idleLookMood === undefined) {
              n._idleLookMood = Math.random() < 0.45 ? 'phone' : '';
            }
            mood = n._idleLookMood;
          }
        } else {
          n._idleLookMood = undefined;
        }
        const okMix = window.BrasilMixamo.updatePlayer(n, dt, {
          speed: effWalk ? realSpd : 0,
          isSprinting: effWalk && (realSpd >= 3.2 || n.aiState === 'panic_flee' || n.aiState === 'flee' || copAlert),
          armed: Boolean(copAlert || n.weaponEquipped),
          weaponCat: n.weaponCat || (isCop ? 'Pistola' : ''),
          isAiming: Boolean(copAlert && !effWalk),
          isFiring: Boolean(isCop && (n.shootTimer || 0) > 0),
          grounded: n.grounded !== false && Math.abs(n.velY || 0) <= 1.2,
          velY: n.velY || 0,
          isDead: Boolean(n.dead),
          hp: n.hp,
          legInjured: Boolean(n.legInjured),
          armInjured: Boolean(n.armInjured),
          isFemale: !n.isMaleNpc && !isCop,
          isPanicking: isPanic,
          npcMood: mood
        });
        if (okMix) return;
      }
      if (n.customRig) {
        const t = performance.now() * 0.001;
        n.moveBlend = (n.moveBlend || 0) + ((isWalking ? 1 : 0) - (n.moveBlend || 0)) * Math.min(1, dt * 11);
        const isJumping = (n.grounded === false) || Math.abs(n.velY || 0) > 1.2;
        n.airBlend = (n.airBlend || 0) + ((isJumping ? 1 : 0) - (n.airBlend || 0)) * Math.min(1, dt * 12);
        const mb = n.moveBlend * (1 - n.airBlend);
        const ab = n.airBlend;
        const ib = (1 - n.moveBlend) * (1 - n.airBlend);

        n.phase = (n.phase || 0) + dt * (2.0 + n.moveBlend * 4.4);
        const s = Math.sin(n.phase);
        const c = Math.cos(n.phase);
        const r = n.customRig;

        // Mesma física real de mola-amortecedor da NPC 1 (seios, cabelo/orelhas, agachamento, rolamento, pulo e pouso!)
        const isRollingNow = (n.rollTimer || 0) > 0;
        const isCrouching = !isRollingNow && (Boolean(n.crouching) || (n.crouchTimer || 0) > 0);
        const isAirborne = Math.abs(n.velY || 0) > 0.15;
        let targetBounce = mb > 0.1 ? Math.abs(c) * 0.16 * mb : Math.sin(t * 2.2) * 0.025;
        if (isCrouching) targetBounce = -0.14;
        else if (isAirborne) targetBounce = Math.max(-0.32, Math.min(0.32, -(n.velY || 0) * 0.055));

        const bSp = stepSpring(n.springPos || 0, n.springVel || 0, targetBounce, 46, 5.2, dt, -0.38, 0.38);
        n.springPos = bSp.val;
        n.springVel = bSp.vel;

        const fallAmt = Math.max(0, Math.min(1, n.fallIntensity || ((n.grounded === false && (n.velY || 0) < -7.5) ? ((-n.velY - 7.5) / 12.0) : 0)));
        const fallWindUp = fallAmt * (0.85 + Math.sin(t * 21.0) * 0.25);

        const targetHair = (0.04 + Math.sin(t * 1.8) * 0.05) * (1 - mb) + (0.14 + s * 0.11) * mb + fallWindUp * 0.95;
        const hSp = stepSpring(n.hairSway || 0, (n.hairVel || 0) - (n.velY || 0) * (0.05 + fallAmt * 0.08) * Math.min(0.05, dt), targetHair, 32 + fallAmt * 28, 5.0, dt, -0.55, 1.15);
        n.hairSway = hSp.val;
        n.hairVel = hSp.vel;

        if (n.customRoot) {
          const stepBob = Math.abs(c) * (isCrouching ? 0.016 : 0.028) * mb;
          // Compensa exatamente o encurtamento das pernas dobradas no agachamento para os pés ficarem PLANTADOS no asfalto!
          const crouchDrop = isCrouching ? 0.28 : (isRollingNow ? 0.18 : 0);
          n.customRoot.position.y = n.customBaseY - crouchDrop + stepBob;
        }

        const sb = (n.sprintBlend || 0) * mb;
        const flailA = Math.sin(t * 15.5) * fallAmt;
        const flailB = Math.cos(t * 13.8) * fallAmt;
        if (r.hips) setBoneWorldDelta(n, r.hips, (isCrouching ? 0.14 : (isRollingNow ? 0.42 : 0)) + ab * 0.12 + fallAmt * 0.18, s * (0.11 * mb + 0.06 * sb) + flailB * 0.14, c * 0.045 * mb + Math.sin(t * 1.4) * 0.015 * ib + flailA * 0.10);
        if (r.spine) setBoneWorldDelta(n, r.spine, (isCrouching ? 0.26 : (isRollingNow ? 0.55 : 0)) + (0.06 * mb + 0.18 * sb) + Math.sin(t * 2.2) * 0.025 * ib + ab * 0.10 + fallAmt * 0.22, -s * (0.08 * mb + 0.06 * sb) - flailA * 0.12, flailB * 0.08);
        if (r.chest) setBoneWorldDelta(n, r.chest, (isCrouching ? 0.14 : (isRollingNow ? 0.45 : 0)) + Math.sin(t * 2.4) * 0.028 * (1 - mb * 0.5) + 0.05 * mb + 0.09 * sb + fallAmt * 0.12, -s * (0.06 * mb + 0.05 * sb) + flailA * 0.09, 0);

        // Física real de busto (CC_Base_L_Breast / CC_Base_R_Breast)
        const bustL = n.springPos + (isWalking ? s * 0.04 : 0);
        const bustR = n.springPos - (isWalking ? s * 0.04 : 0);
        const bustRz = isWalking ? c * 0.04 : Math.sin(t * 2.1) * 0.015;
        if (r.bustL) setBoneWorldDelta(n, r.bustL, -bustL, 0, bustRz);
        if (r.bustR) setBoneWorldDelta(n, r.bustR, -bustR, 0, -bustRz);

        // Cabelo / Roupas (jaqueta/casaco/saia) balançando com física de mola e vento forte na queda livre
        if (r.extraHair && r.extraHair.length > 0) {
          for (let i = 0; i < r.extraHair.length; i++) {
            const bName = r.extraHair[i];
            const lb = bName.toLowerCase();
            const windFlutter = fallAmt > 0.02 ? (Math.sin(t * 24.0 + i * 1.7) * 0.36 * fallAmt) : 0;
            const windLift = fallAmt > 0.02 ? (0.68 * fallAmt + Math.cos(t * 19.0 + i * 1.1) * 0.20 * fallAmt) : 0;
            if (lb.includes('cloth') || lb.includes('coat') || lb.includes('jacket') || lb.includes('skirt')) {
              const dirSign = lb.includes('front') ? -1 : 1;
              const clothPitch = (n.hairSway * 0.52 + windLift + (isWalking ? Math.abs(s) * (0.12 + 0.14 * sb) : Math.sin(t * 1.9) * 0.025)) * dirSign;
              const clothRoll = (isWalking ? (c * (0.09 + 0.06 * sb)) : Math.sin(t * 1.5 + i) * 0.02) + windFlutter;
              setBoneWorldDelta(n, bName, clothPitch, 0, clothRoll);
            } else {
              setBoneWorldDelta(n, bName, n.hairSway * 0.78 + windLift * 0.85, 0, (isWalking ? c * 0.08 : Math.sin(t * 1.6 + i) * 0.03) + windFlutter);
            }
          }
        }

        const headLookY = Math.sin(t * 1.1 + n.phase * 0.2) * 0.14;
        const headNodX = Math.sin(t * 1.5) * 0.05;
        const headTiltZ = Math.sin(t * 0.9) * 0.04;

        if (n.knockTimer > 0 || n.dead) {
          updateActiveRagdoll(n, dt, !!n.dead, Math.hypot((n.vel && n.vel.x) || 0, (n.vel && n.vel.z) || 0));
          return;
        }
        if (isRollingNow) {
          // Postura recolhida de cambalhota tática (Combat Roll GTA V)
          if (r.thighL) setBoneWorldDelta(n, r.thighL, -1.12, 0, 0.08);
          if (r.thighR) setBoneWorldDelta(n, r.thighR, -1.12, 0, -0.08);
          if (r.calfL) setBoneWorldDelta(n, r.calfL, 1.82, 0, 0);
          if (r.calfR) setBoneWorldDelta(n, r.calfR, 1.82, 0, 0);
          if (r.footL) setBoneWorldDelta(n, r.footL, -0.45, 0, 0);
          if (r.footR) setBoneWorldDelta(n, r.footR, -0.45, 0, 0);
          if (r.armL) setBoneWorldDelta(n, r.armL, -1.05, 0.35, 0.15);
          if (r.armR) setBoneWorldDelta(n, r.armR, -1.05, -0.35, -0.15);
          if (r.foreL) setBoneWorldDelta(n, r.foreL, -1.45, 0, 0);
          if (r.foreR) setBoneWorldDelta(n, r.foreR, -1.45, 0, 0);
          if (r.head) setBoneWorldDelta(n, r.head, 0.45, 0, 0);
        } else if (isCrouching) {
          // Agachado furtivo estilo GTA V: joelhos dobrados de verdade + passos furtivos quando anda!
          const cStep = mb * 0.36;
          if (r.thighL) setBoneWorldDelta(n, r.thighL, -0.74 - s * cStep, 0, 0.06);
          if (r.thighR) setBoneWorldDelta(n, r.thighR, -0.74 + s * cStep, 0, -0.06);
          if (r.calfL) setBoneWorldDelta(n, r.calfL, 1.32 + Math.max(0, -c) * 0.35 * mb, 0, 0);
          if (r.calfR) setBoneWorldDelta(n, r.calfR, 1.32 + Math.max(0, c) * 0.35 * mb, 0, 0);
          if (r.footL) setBoneWorldDelta(n, r.footL, -0.48, 0, 0);
          if (r.footR) setBoneWorldDelta(n, r.footR, -0.48, 0, 0);
          if (r.armL) setBoneWorldDelta(n, r.armL, -0.36 + s * 0.24 * mb, 0.12, 0.08);
          if (r.armR) setBoneWorldDelta(n, r.armR, -0.36 - s * 0.24 * mb, -0.12, -0.08);
          if (r.foreL) setBoneWorldDelta(n, r.foreL, -0.95, 0, 0);
          if (r.foreR) setBoneWorldDelta(n, r.foreR, -0.95, 0, 0);
          if (r.head) setBoneWorldDelta(n, r.head, -0.22, headLookY * 0.5, 0);
        } else {
          const strideAmp = 0.48 * mb + 0.24 * sb;
          const kneeAmp = 0.80 * mb + 0.35 * sb;
          const kneeLWalk = Math.max(0, -c) * kneeAmp + Math.max(0, s) * 0.20;
          const kneeRWalk = Math.max(0, c) * kneeAmp + Math.max(0, -s) * 0.20;
          const footLWalk = Math.max(0, -s) * 0.16 - Math.max(0, c) * 0.06;
          const footRWalk = Math.max(0, s) * 0.16 - Math.max(0, -c) * 0.06;
          const g1 = Math.sin(t * 2.1 + n.phase * 0.5);
          const g2 = Math.cos(t * 1.7 + n.phase * 0.3);

          // Cinemática Inversa (IK) de Pés em rampas/degraus quando parado ou andando devagar
          let ikKneeL = 0, ikKneeR = 0, ikThighL = 0, ikThighR = 0, ikHipDrop = 0;
          if (!isAirborne && ib > 0.35 && n.pos) {
            const yaw = (n.mesh && n.mesh.rotation) ? n.mesh.rotation.y : 0;
            const sideX = Math.cos(yaw) * 0.16;
            const sideZ = -Math.sin(yaw) * 0.16;
            const hL = getWalkableGround(n.pos.x + sideX, n.pos.z + sideZ, n.pos.y, 0.55);
            const hR = getWalkableGround(n.pos.x - sideX, n.pos.z - sideZ, n.pos.y, 0.55);
            if (hL !== null && hR !== null) {
              const diff = Math.max(-0.28, Math.min(0.28, hL - hR));
              if (Math.abs(diff) > 0.03) {
                ikHipDrop = -Math.abs(diff) * 0.45 * ib;
                if (diff > 0) {
                  ikThighL = -diff * 1.45 * ib;
                  ikKneeL = diff * 2.55 * ib;
                } else {
                  ikThighR = diff * 1.45 * ib;
                  ikKneeR = -diff * 2.55 * ib;
                }
              }
            }
          }
          if (n.customRoot && ikHipDrop !== 0) {
            n.customRoot.position.y += ikHipDrop;
          }

          const fallLegCycle = Math.sin(t * 13.0) * 0.58 * fallAmt;
          applyClampedBoneDelta(n, r.thighL, 'thigh', (-s * strideAmp) + (-0.75) * ab + ikThighL - fallAmt * 0.35 + fallLegCycle, 0, -0.18 * fallAmt);
          applyClampedBoneDelta(n, r.thighR, 'thigh', (s * strideAmp) + (0.20) * ab + ikThighR - fallAmt * 0.55 - fallLegCycle, 0, 0.18 * fallAmt);
          applyClampedBoneDelta(n, r.calfL, 'calf', 0.05 * ib + kneeLWalk + 1.25 * ab + ikKneeL + Math.max(0, -fallLegCycle) * 0.85, 0, 0);
          applyClampedBoneDelta(n, r.calfR, 'calf', 0.05 * ib + kneeRWalk + 0.55 * ab + ikKneeR + 0.65 * fallAmt + Math.max(0, fallLegCycle) * 0.85, 0, 0);
          applyClampedBoneDelta(n, r.footL, 'foot', footLWalk * mb + 0.25 * ab - ikKneeL * 0.35 + 0.35 * fallAmt, 0, 0);
          applyClampedBoneDelta(n, r.footR, 'foot', footRWalk * mb + 0.20 * ab - ikKneeR * 0.35 + 0.35 * fallAmt, 0, 0);
          // Mobilidade natural estilo GTA V: postura relaxada ao lado das coxas (ZERO A-pose!) + balanço solto do ombro
          const hasWeapon = Boolean(n.weaponEquippedId && !n.inCar);
          if (n.weaponAimTimer > 0) n.weaponAimTimer = Math.max(0, n.weaponAimTimer - dt);
          if (n.weaponRecoilTimer > 0) n.weaponRecoilTimer = Math.max(0, n.weaponRecoilTimer - dt);
          const aimBlend = hasWeapon ? Math.min(1, (n.weaponAimTimer || 0) * 3.5) : 0;
          const recoilKick = (n.weaponRecoilTimer > 0) ? Math.sin((n.weaponRecoilTimer / 0.16) * Math.PI) : 0;
          const isTwoHandWeapon = hasWeapon && n.weaponCat !== 'Pistola' && n.weaponCat !== 'Revólver';
          const doorPushAmt = (n.doorPushTimer > 0) ? Math.min(1, n.doorPushTimer * 2.2) : 0;

          if (hasWeapon && doorPushAmt <= 0.02 && fallAmt < 0.25) {
            // Postura real de segurar arma + mira ao atirar + recuo físico estilo GTA V!
            const aimSway = Math.sin(t * 2.4) * 0.018;
            if (isTwoHandWeapon) {
              // Fuzil / SMG / Escopeta / Sniper: duas mãos (coronha no ombro direito + mão esquerda no guarda-mão)
              const chestYaw = -(0.16 + 0.16 * aimBlend);
              if (r.chest) setBoneWorldDelta(n, r.chest, 0.04 + 0.05 * aimBlend - recoilKick * 0.08, chestYaw, 0);
              if (r.clavR) setBoneWorldDelta(n, r.clavR, 0, -0.10 * aimBlend, 0.04 * aimBlend);
              if (r.clavL) setBoneWorldDelta(n, r.clavL, 0, 0.18 + 0.14 * aimBlend, 0.04 * aimBlend);
              if (r.armR) setBoneWorldDelta(n, r.armR, (-0.78 - 0.62 * aimBlend) - recoilKick * 0.28 + aimSway, 0.26 + 0.08 * aimBlend, -0.10 - 0.06 * aimBlend);
              if (r.foreR) setBoneWorldDelta(n, r.foreR, -(0.96 - 0.22 * aimBlend) - recoilKick * 0.12, 0.12, 0);
              if (r.armL) setBoneWorldDelta(n, r.armL, (-0.82 - 0.60 * aimBlend) - recoilKick * 0.24 + aimSway, -0.52 - 0.12 * aimBlend, 0.08);
              if (r.foreL) setBoneWorldDelta(n, r.foreL, -(0.84 - 0.36 * aimBlend) - recoilKick * 0.10, -0.16, 0);
              if (r.head) setBoneWorldDelta(n, r.head, -0.04 * aimBlend - recoilKick * 0.06, 0.16 + 0.12 * aimBlend, -0.05 * aimBlend);
            } else {
              // Pistola / Revólver: postura pronta (1 mão) -> mira tática de 2 mãos estendidas ao atirar!
              if (r.chest) setBoneWorldDelta(n, r.chest, 0.03 * aimBlend - recoilKick * 0.06, -0.18 * aimBlend, 0);
              if (r.clavR) setBoneWorldDelta(n, r.clavR, 0, -0.08 * aimBlend, 0.03 * aimBlend);
              if (r.clavL) setBoneWorldDelta(n, r.clavL, 0, 0.16 * aimBlend, 0.02 * aimBlend);
              if (r.armR) setBoneWorldDelta(n, r.armR, (-0.58 - 0.90 * aimBlend) - recoilKick * 0.30 + aimSway, 0.08 + 0.16 * aimBlend, -0.06 - 0.04 * aimBlend);
              if (r.foreR) setBoneWorldDelta(n, r.foreR, -(0.62 - 0.44 * aimBlend) - recoilKick * 0.14, 0, 0);
              if (aimBlend > 0.05) {
                if (r.armL) setBoneWorldDelta(n, r.armL, (-0.30 - 1.08 * aimBlend) - recoilKick * 0.26 + aimSway, -0.56 * aimBlend, 0.06 * aimBlend);
                if (r.foreL) setBoneWorldDelta(n, r.foreL, -(0.52 * aimBlend), -0.18 * aimBlend, 0);
              } else {
                if (r.armL) setBoneWorldDelta(n, r.armL, (-0.04 + g1 * 0.035) * ib + (s * 0.42 * mb), 0.06 * ib, 0.03 * mb);
                if (r.foreL) setBoneWorldDelta(n, r.foreL, -(0.20 * ib + 0.22 * mb), 0, 0);
              }
              if (r.head) setBoneWorldDelta(n, r.head, -0.03 * aimBlend - recoilKick * 0.05, 0.16 * aimBlend, -0.04 * aimBlend);
            }
          } else {
            const armSwing = 0.56 * mb + 0.55 * sb;
            const armClearIdle = 0.0;
            const armClearMove = 0.03 + 0.05 * sb;
            const fallArmL = (-1.65 + flailA * 0.52) * fallAmt;
            const fallArmR = (-1.65 - flailA * 0.52) * fallAmt;
            if (r.clavL) setBoneWorldDelta(n, r.clavL, 0, -s * (0.09 * mb + 0.08 * sb), Math.sin(t * 2.2) * 0.014 * ib + 0.08 * ab);
            if (r.clavR) setBoneWorldDelta(n, r.clavR, 0, -s * (0.09 * mb + 0.08 * sb), -Math.sin(t * 2.2) * 0.014 * ib - 0.08 * ab);
            const armYawL = (0.06 * ib) + (s * 0.10 * mb);
            const armYawR = (-0.06 * ib) + (s * 0.10 * mb);
            if (r.armL) setBoneWorldDelta(n, r.armL, (-0.04 + g1 * 0.035) * ib + (s * armSwing - 0.14 * sb) + (-0.75) * ab * (1 - fallAmt) + fallArmL, armYawL, (armClearIdle + g2 * 0.015) * ib + armClearMove * mb + 0.30 * ab + (0.58 + flailB * 0.28) * fallAmt);
            if (r.armR) {
              if (doorPushAmt > 0.02) {
                // Braço direito estendido para frente empurrando a porta estilo GTA V!
                setBoneWorldDelta(n, r.armR, -1.25 * doorPushAmt, -0.18 * doorPushAmt, -0.06 * doorPushAmt);
              } else {
                setBoneWorldDelta(n, r.armR, (-0.04 - g2 * 0.035) * ib + (-s * armSwing - 0.14 * sb) + (-0.65) * ab * (1 - fallAmt) + fallArmR, armYawR, (-armClearIdle - g1 * 0.015) * ib - armClearMove * mb - 0.30 * ab + (-0.58 + flailB * 0.28) * fallAmt);
              }
            }
            // Antebraço relaxado perto das coxas no idle e acompanhando o ombro na caminhada/sprint
            const idleBendL = 0.20 + Math.max(0, g1) * 0.04;
            const idleBendR = 0.20 + Math.max(0, -g2) * 0.04;
            const walkBendL = (0.18 * mb + 0.68 * sb) + Math.max(0, -s) * (0.28 * mb + 0.34 * sb);
            const walkBendR = (0.18 * mb + 0.68 * sb) + Math.max(0, s) * (0.28 * mb + 0.34 * sb);
            if (r.foreL) setBoneWorldDelta(n, r.foreL, -(idleBendL * ib + walkBendL + 0.55 * ab), 0, 0);
            if (r.foreR) setBoneWorldDelta(n, r.foreR, doorPushAmt > 0.02 ? -0.18 * doorPushAmt : -(idleBendR * ib + walkBendR + 0.55 * ab), 0, 0);
            if (r.neck) setBoneWorldDelta(n, r.neck, headNodX * 0.45 * ib + Math.abs(c) * 0.03 * mb, headLookY * (0.45 * ib + 0.35 * mb), headTiltZ * 0.4 * ib);
            if (r.head) setBoneWorldDelta(n, r.head, headNodX * ib + (-0.02 + Math.abs(c) * 0.04) * mb, headLookY * (ib + 0.65 * mb), headTiltZ * (ib + 0.5 * mb));
          }
        }

        // Olhos realistas + piscar natural igual à NPC 1
        n.blinkTimer = (n.blinkTimer || 2.5) - dt;
        if (n.blinkTimer <= 0) n.blinkTimer = 2.4 + Math.random() * 2.2;
        const eyeScaleY = n.blinkTimer < 0.14 ? 0.12 : 1.0;
        const eyeYaw = Math.sin(t * 0.9) * 0.10;
        if (r.eyeL && n.bones[r.eyeL]) {
          n.bones[r.eyeL].scale.y = eyeScaleY;
          setBoneWorldDelta(n, r.eyeL, 0, eyeYaw, 0);
        }
        if (r.eyeR && n.bones[r.eyeR]) {
          n.bones[r.eyeR].scale.y = eyeScaleY;
          setBoneWorldDelta(n, r.eyeR, 0, eyeYaw, 0);
        }
        if (r.eyelidL && r.eyelidR) {
          const blinking = n.blinkTimer < 0.14;
          const lidS = blinking ? Math.sin((n.blinkTimer / 0.14) * Math.PI) : 0.04;
          r.eyelidL.visible = blinking;
          r.eyelidR.visible = blinking;
          r.eyelidL.scale.y = Math.max(0.04, lidS);
          r.eyelidR.scale.y = Math.max(0.04, lidS);
        }
        // Postura de guarda de luta (NPCs de gangue / hostis em combate)
        if (n.combatGuard && !n.dead) {
          if (r.spine) setBoneWorldDelta(n, r.spine, 0.10, -0.14, 0);
          if (r.chest) setBoneWorldDelta(n, r.chest, 0.12, -0.18, 0);
          if (r.armL) setBoneWorldDelta(n, r.armL, -0.82, 0.22, 0.18);
          if (r.foreL) setBoneWorldDelta(n, r.foreL, -1.18, 0.15, 0);
          if (r.armR) setBoneWorldDelta(n, r.armR, -0.78, -0.20, -0.18);
          if (r.foreR) setBoneWorldDelta(n, r.foreR, -1.25, -0.15, 0);
        }
        // Animação de Combo de Soco nos ossos CustomRig (Player, Gangues e NPCs)
        if (n.punchAnim && n.punchAnim > 0) {
          const maxDur = n.punchCombo === 2 ? 0.38 : 0.30;
          const pT = Math.sin(Math.max(0, Math.min(1, n.punchAnim / maxDur)) * Math.PI);
          const isLeft = n.punchCombo === 1;
          const isHook = n.punchCombo === 2;
          if (r.hips) setBoneWorldDelta(n, r.hips, 0.06 * pT, (isLeft ? -0.22 : (isHook ? 0.34 : 0.24)) * pT, 0);
          if (r.spine) setBoneWorldDelta(n, r.spine, 0.12 * pT, (isLeft ? -0.26 : (isHook ? 0.38 : 0.28)) * pT, 0);
          if (r.chest) setBoneWorldDelta(n, r.chest, (isHook ? 0.20 : 0.16) * pT, (isLeft ? -0.46 : (isHook ? 0.62 : 0.46)) * pT, 0);
          if (isLeft) {
            if (r.armL) setBoneWorldDelta(n, r.armL, -1.55 * pT, 0.22 * pT, 0.10);
            if (r.foreL) setBoneWorldDelta(n, r.foreL, -0.22 * (1 - pT), 0, 0);
            if (r.armR) setBoneWorldDelta(n, r.armR, -0.85 * pT, -0.22 * pT, -0.16);
            if (r.foreR) setBoneWorldDelta(n, r.foreR, -1.25 * pT, 0, 0);
          } else {
            if (r.armR) setBoneWorldDelta(n, r.armR, (isHook ? -1.42 : -1.58) * pT, (isHook ? 0.45 : -0.22) * pT, isHook ? -0.35 : -0.10);
            if (r.foreR) setBoneWorldDelta(n, r.foreR, (isHook ? -0.95 : -0.18) * pT, 0, 0);
            if (r.armL) setBoneWorldDelta(n, r.armL, -0.85 * pT, 0.22 * pT, 0.16);
            if (r.foreL) setBoneWorldDelta(n, r.foreL, -1.25 * pT, 0, 0);
          }
        }
        return;
      }
      if (n.mixer) {
        n.mixer.update(dt * (isWalking ? 1.0 : 0.12));
        return;
      }
      if (n.customRoot) {
        // Movimento procedural leve para protagonistas sem esqueleto (ex: obj_gta_5_protagonist)
        n.phase = (n.phase || 0) + dt * (isWalking ? 7.5 : 2.2);
        n.moveBlend = (n.moveBlend || 0) + ((isWalking ? 1 : 0) - (n.moveBlend || 0)) * Math.min(1, dt * 10);
        const mb = n.moveBlend;
        n.customRoot.position.y = (n.customBaseY || 0) + Math.abs(Math.sin(n.phase)) * 0.045 * mb;
        n.customRoot.rotation.z = Math.sin(n.phase) * 0.035 * mb;
      }
      return;
    }
    const b = n.bones;
    if (!b || !b.Hips) return;
    const t = performance.now() * 0.001;

    n.moveBlend = (n.moveBlend || 0) + ((isWalking ? 1 : 0) - (n.moveBlend || 0)) * Math.min(1, dt * 11);
    const isJumping = (n.grounded === false) || Math.abs(n.velY || 0) > 1.2;
    n.airBlend = (n.airBlend || 0) + ((isJumping ? 1 : 0) - (n.airBlend || 0)) * Math.min(1, dt * 12);
    const mb = n.moveBlend * (1 - n.airBlend);
    const ab = n.airBlend;
    const ib = (1 - n.moveBlend) * (1 - n.airBlend);

    n.phase += dt * (2.0 + n.moveBlend * 4.4);
    const s = Math.sin(n.phase);
    const c = Math.cos(n.phase);

    // Física real de mola-amortecedor
    const isCrouching = (n.crouchTimer || 0) > 0;
    const isAirborne = Math.abs(n.velY) > 0.15;
    let targetBounce = mb > 0.1 ? Math.abs(c) * 0.16 * mb : Math.sin(t * 2.2) * 0.025;
    if (isCrouching) targetBounce = -0.14;
    else if (isAirborne) targetBounce = Math.max(-0.32, Math.min(0.32, -n.velY * 0.055));

    n.springVel += ((targetBounce - n.springPos) * 46 - n.springVel * 4.6) * dt;
    n.springPos = Math.max(-0.38, Math.min(0.38, n.springPos + n.springVel * dt));

    const targetHair = (0.04 + Math.sin(t * 1.8) * 0.05) * (1 - mb) + (0.14 + s * 0.11) * mb;
    n.hairVel += ((targetHair - n.hairSway) * 32 - n.hairVel * 4.8 - n.velY * 0.05) * dt;
    n.hairSway = Math.max(-0.42, Math.min(0.42, n.hairSway + n.hairVel * dt));

    // Quadril, coluna e respiração fluidos (deltas suaves sobre a pose de repouso)
    if (b.Hips) {
      if (n.hipsInitY === undefined) n.hipsInitY = b.Hips.position.y;
      const stepBob = Math.abs(c) * 0.026 * mb;
      b.Hips.position.y = n.hipsInitY - (isCrouching ? 0.12 : 0) + stepBob;
    }
    setBoneDelta(
      n, 'Hips',
      (isCrouching ? 0.08 : 0) + ab * 0.08,
      s * 0.10 * mb,
      c * 0.045 * mb + Math.sin(t * 1.4) * 0.015 * ib
    );
    const sb = (n.sprintBlend || 0) * mb;
    setBoneDelta(
      n, 'Spine',
      (isCrouching ? 0.12 : 0) + (0.04 * mb + 0.12 * sb) + Math.sin(t * 2.2) * 0.025 * ib + ab * 0.06,
      -s * (0.06 * mb + 0.04 * sb),
      0
    );
    setBoneDelta(n, 'Chest', Math.sin(t * 2.4) * 0.028 * (1 - mb * 0.5) + 0.04 * mb + 0.06 * sb, -s * 0.04 * mb, 0);

    // Busto (seios) e Glúteos (bumbum) com física secundária realista
    const bustL = n.springPos + s * 0.04 * mb;
    const bustR = n.springPos - s * 0.04 * mb;
    setBoneDelta(n, 'BustL', bustL, 0, c * 0.04 * mb + Math.sin(t * 2.1) * 0.015 * ib);
    setBoneDelta(n, 'BustR', bustR, 0, -c * 0.04 * mb - Math.sin(t * 2.1) * 0.015 * ib);
    setBoneDelta(n, 'GluteL', s * 0.12 * mb - n.springPos * 0.65, 0, 0);
    setBoneDelta(n, 'GluteR', -s * 0.12 * mb - n.springPos * 0.65, 0, 0);

    // Cabelo longo balançando para trás (nunca atravessa as costas/cintura)
    const hairBack = -Math.max(0.06, Math.abs(n.hairSway) * 0.95);
    setBoneDelta(n, 'HairMid', hairBack, 0, c * 0.07 * mb + Math.sin(t * 1.4) * 0.03 * ib);
    setBoneDelta(n, 'HairTip', hairBack * 1.25, 0, -s * 0.09 * mb + Math.cos(t * 1.4) * 0.04 * ib);

    // Braços, joelhos, tornozelos e cabeça com transição suave (idle / caminhada / sprint / pulo)
    const armRestZ = (n.armRestZ !== undefined) ? n.armRestZ : 0.38;
    if (isCrouching) {
      setBoneDelta(n, 'ThighL', -0.45, 0, 0);
      setBoneDelta(n, 'ThighR', -0.45, 0, 0);
      setBoneDelta(n, 'ShinL', 0.85, 0, 0);
      setBoneDelta(n, 'ShinR', 0.85, 0, 0);
      setBoneDelta(n, 'UpperArmL', -0.18, 0, armRestZ + 0.08);
      setBoneDelta(n, 'UpperArmR', -0.18, 0, -armRestZ - 0.08);
      setBoneDelta(n, 'ForeArmL', -0.55, 0, 0.18);
      setBoneDelta(n, 'ForeArmR', -0.55, 0, -0.18);
    } else {
      const g1 = Math.sin(t * 2.1 + n.phase * 0.5);
      const g2 = Math.cos(t * 1.7 + n.phase * 0.3);
      const strideAmp = 0.46 * mb + 0.22 * sb;
      const kneeAmp = 0.60 * mb + 0.28 * sb;
      const kneeLWalk = Math.max(0, -c * kneeAmp) + Math.max(0, s) * 0.18;
      const kneeRWalk = Math.max(0, c * kneeAmp) + Math.max(0, -s) * 0.18;

      setBoneDelta(n, 'ThighL', s * strideAmp + (-0.38) * ab, 0, 0);
      setBoneDelta(n, 'ThighR', -s * strideAmp + (0.16) * ab, 0, 0);
      setBoneDelta(n, 'ShinL', 0.05 * ib + kneeLWalk + 0.78 * ab, 0, 0);
      setBoneDelta(n, 'ShinR', 0.05 * ib + kneeRWalk + 0.42 * ab, 0, 0);

      const armSwing = 0.32 * mb + 0.24 * sb;
      const elbowBase = 0.24 * mb + 0.38 * sb;
      setBoneDelta(n, 'UpperArmL', (-0.10 + g1 * 0.09) * ib + (-0.08 * mb - s * armSwing) + (-0.42) * ab, 0, armRestZ + g2 * 0.04 * ib + 0.24 * ab);
      setBoneDelta(n, 'UpperArmR', (-0.09 - g2 * 0.08) * ib + (-0.08 * mb + s * armSwing) + (-0.36) * ab, 0, -armRestZ - g1 * 0.04 * ib - 0.24 * ab);
      setBoneDelta(n, 'ForeArmL', (-0.36 + g1 * 0.14) * ib + (-elbowBase - Math.max(0, s) * (0.42 * mb + 0.24 * sb)) - 0.52 * ab, 0, 0.16);
      setBoneDelta(n, 'ForeArmR', (-0.34 - g2 * 0.12) * ib + (-elbowBase - Math.max(0, -s) * (0.42 * mb + 0.24 * sb)) - 0.52 * ab, 0, -0.16);
      setBoneDelta(n, 'Head', Math.sin(t * 1.5) * 0.05 * ib - 0.04 * mb - 0.06 * sb, Math.cos(t * 1.1) * 0.09 * ib + s * 0.03 * mb, Math.sin(t * 0.9) * 0.035 * ib);
    }

    if (n === player && n.mesh && !n.inCar && (!n.bones || Object.keys(n.bones).length === 0)) {
      if (walking) {
        n.walkPhase = (n.walkPhase || 0) + dt * 9.5;
        n.mesh.position.y += Math.abs(Math.sin(n.walkPhase)) * 0.045;
        n.mesh.rotation.z = Math.sin(n.walkPhase) * 0.04;
      } else {
        n.mesh.rotation.z *= 0.85;
      }
    }

    // Animação de Combo de Soco nos ossos de 21-bones (NPC 1 / Walking)
    if (n.punchAnim && n.punchAnim > 0) {
      const maxDur = n.punchCombo === 2 ? 0.34 : 0.26;
      const pT = Math.sin((n.punchAnim / maxDur) * Math.PI);
      const isLeft = n.punchCombo === 1;
      setBoneDelta(n, 'Chest', 0.16 * pT, (isLeft ? -0.45 : 0.45) * pT, 0);
      if (isLeft) {
        setBoneDelta(n, 'UpperArmL', -1.52 * pT, 0.15 * pT, armRestZ * 0.4);
        setBoneDelta(n, 'ForeArmL', -0.22 * (1 - pT), 0, 0.12);
      } else {
        setBoneDelta(n, 'UpperArmR', -1.58 * pT, -0.18 * pT, -armRestZ * 0.4);
        setBoneDelta(n, 'ForeArmR', (n.punchCombo === 2 ? -0.58 : -0.20) * pT, 0, -0.12);
      }
    }

    // Olhos realistas + piscar sutil
    n.blinkTimer -= dt;
    if (n.blinkTimer <= 0) n.blinkTimer = 2.8 + Math.random() * 2.5;
    const eyeScaleY = n.blinkTimer < 0.12 ? 0.15 : 1.0;
    if (b.EyeL) b.EyeL.scale.y = eyeScaleY;
    if (b.EyeR) b.EyeR.scale.y = eyeScaleY;
    setBoneDelta(n, 'EyeL', 0, Math.sin(t * 0.9) * 0.05, 0);
    setBoneDelta(n, 'EyeR', 0, Math.sin(t * 0.9) * 0.05, 0);
  }

  function isNpcBlockedAt(x, z, curY, selfNpc) {
    if (activeMapMode === 'ls' && window.BrasilLosSantos && window.BrasilLosSantos.isWalkablePedSpot) {
      const lh = window.BrasilLosSantos.isWalkablePedSpot(x, z, curY);
      if (lh === null || Math.abs(curY - lh) > 2.2) return true;
    } else if (colMeta && colGrid) {
      const ix = Math.floor((x - colMeta.minX) / colMeta.step);
      const iy = Math.floor((-z - colMeta.minY) / colMeta.step);
      const h = sampleCellWalkableH(ix, iy, curY, 1.15);
      if (h === null || curY - h > 1.65) return true;
    }
    for (const v of vehicles) {
      if (Math.hypot(x - v.pos.x, z - v.pos.z) < 2.35) return true;
    }
    for (const o of npcs) {
      if (o !== selfNpc && Math.hypot(x - o.pos.x, z - o.pos.z) < 0.95) return true;
    }
    return false;
  }

  function steerNpcSmart(n, desiredYaw, curY) {
    const offsets = [0, 0.6, -0.6, 1.25, -1.25, 2.0, -2.0, Math.PI];
    for (const off of offsets) {
      const testYaw = desiredYaw + off;
      const tx = n.pos.x - Math.sin(testYaw) * 1.9;
      const tz = n.pos.z - Math.cos(testYaw) * 1.9;
      if (!isNpcBlockedAt(tx, tz, curY, n)) return testYaw;
    }
    return desiredYaw + Math.PI * 0.75;
  }

  const _npcCamFwd = new THREE.Vector3();
  function notifyGta5PedAlert(ax, az, alertType = 'gunshot', radius = 44) {
    if (!npcs || !npcs.length) return;
    const radSq = radius * radius;
    for (let i = 0; i < npcs.length; i++) {
      const n = npcs[i];
      if (!n || n.dead || n.isJobNpc || n.aiState === 'mc_worker' || n.aiState === 'mc_eater') continue;
      const dx = n.pos.x - ax;
      const dz = n.pos.z - az;
      const dSq = dx * dx + dz * dz;
      if (dSq > radSq) continue;
      n.ual2Clip = null;
      n.chatPartner = null;
      if (n.isGangNpc || n.isCopNpc) {
        // Policiais e gangues SÓ perseguem/atacam automaticamente quando o jogador tiver 1+ estrela (sacar arma com 0 estrelas não gera perseguição!)
        if ((player.wanted || 0) >= 1 && (alertType === 'gang_aggro' || alertType === 'gunshot' || alertType === 'explosion')) {
          n.hostileToPlayer = true;
          n.aiState = 'walk';
        }
      } else {
        if (Math.random() < 0.28 && alertType !== 'horn') {
          n.aiState = 'cower';
          n.aiTimer = 1.8 + Math.random() * 1.6;
          n.crouchTimer = n.aiTimer;
          n.yaw = Math.atan2(dx, dz);
        } else {
          n.aiState = 'panic_flee';
          n.aiTimer = 4.5 + Math.random() * 3.5;
          n.yaw = Math.atan2(-dx, -dz) + (Math.random() - 0.5) * 0.45;
        }
      }
    }
  }
  window.notifyGta5PedAlert = notifyGta5PedAlert;

  function updateNPCs(dt) {
    camera.getWorldDirection(_npcCamFwd);
    for (const n of npcs) {
      if (n.isJobNpc) {
        const dxP = player.pos.x - n.pos.x;
        const dzP = player.pos.z - n.pos.z;
        const distToPlayer = Math.hypot(dxP, dzP);
        let walking = false;

        if (n.knockTimer > 0) {
          n.knockTimer -= dt;
          n.pos.x += n.vel.x * dt; n.pos.z += n.vel.z * dt;
          n.velY -= 20 * dt;
          n.pos.y += n.velY * dt;
          n.vel.multiplyScalar(0.88);
          resolveMapWallCollision(n.pos, 0.5);
          n.mesh.rotation.x = (n.dead || n.knockTimer > 0.5) ? Math.PI * 0.48 : 0;
          const gyk = getWalkableGround(n.pos.x, n.pos.z, n.pos.y);
          if (gyk !== null && n.pos.y <= gyk) { n.pos.y = gyk; n.velY = 0; }
          continue;
        }
        n.mesh.rotation.x = 0;

        if (n.inCar && n.seat) {
          const c = n.inCar;
          c.mesh.updateMatrixWorld(true);
          const bodyRef = (c.parts && c.parts.chassis) ? c.parts.chassis : c.mesh;
          if (!window._npcSeatPos) {
            window._npcSeatPos = new THREE.Vector3();
            window._npcSeatQuat = new THREE.Quaternion();
          }
          window._npcSeatPos.set(n.seat.x, n.seat.y, n.seat.z).applyMatrix4(bodyRef.matrixWorld);
          bodyRef.getWorldQuaternion(window._npcSeatQuat);
          n.pos.copy(c.pos);
          if (n.mesh) {
            n.mesh.visible = true;
            n.mesh.scale.setScalar(1.0);
            n.mesh.position.copy(window._npcSeatPos);
            n.mesh.quaternion.copy(window._npcSeatQuat);
          }
          applyDriverPoseBlend(1.0, 0, 0, 0, n.seat.x >= 0 ? 1 : -1, 0, n);
          continue;
        }
        if (n.carTarget && n.carSeatTarget) {
          const c = n.carTarget;
          const s = n.carSeatTarget;
          const doorWorld = localCarToWorld(c, s.standX, s.standZ);
          const ddx = doorWorld.x - n.pos.x;
          const ddz = doorWorld.z - n.pos.z;
          const ddist = Math.hypot(ddx, ddz);
          if (ddist > 0.45 && !n.carAnim) {
            walking = true;
            const spd = Math.min(4.6, 2.8 + ddist * 0.35);
            n.pos.x += (ddx / ddist) * spd * dt;
            n.pos.z += (ddz / ddist) * spd * dt;
            n.mesh.rotation.y = Math.atan2(ddx, ddz);
            const gyCar = getWalkableGround(n.pos.x, n.pos.z, n.pos.y);
            if (gyCar !== null) n.pos.y = gyCar;
            if (n.mesh) { n.mesh.position.copy(n.pos); n.mesh.scale.setScalar(1.0); }
            animateJobNpcBones(n, dt * 1.4, true);
            continue;
          } else {
            // Chegou na porta: abre, entra no banco e fecha a porta!
            if (!n.carAnim) {
              n.carAnim = { t: 0, dur: 0.95, latch: false, slam: false };
            }
            n.carAnim.t += dt;
            const u = Math.min(1, n.carAnim.t / n.carAnim.dur);
            const baseSeat = (c.parts && c.parts.driverSeatOffset) ? c.parts.driverSeatOffset : { x: 0.36, y: 0.12, z: -0.05 };
            const drvSide = baseSeat.x >= 0 ? 1 : -1;
            const isDrvSide = s.doorSide === drvSide;
            const useLeft = (c.parts && c.parts.driverIsLeftNode !== false) ? isDrvSide : !isDrvSide;
            const dAng = u < 0.35 ? smoothStep01(0.05, 0.35, u) * 1.04 : u < 0.72 ? 1.04 : (1.0 - Math.pow((u - 0.72) / 0.28, 2)) * 1.04;
            if (useLeft) c.leftDoorAnimAngle = Math.max(c.leftDoorAnimAngle || 0, Math.max(0, dAng));
            else c.rightDoorAnimAngle = Math.max(c.rightDoorAnimAngle || 0, Math.max(0, dAng));
            if (u >= 0.08 && !n.carAnim.latch) { n.carAnim.latch = true; AudioFX.doorLatch(); }
            if (u >= 0.95 && !n.carAnim.slam) { n.carAnim.slam = true; AudioFX.doorSlam(); }

            const sinY = Math.sin(c.yaw), cosY = Math.cos(c.yaw);
            const seatWX = c.pos.x + s.x * cosY + s.z * sinY;
            const seatWY = c.pos.y + s.y;
            const seatWZ = c.pos.z - s.x * sinY + s.z * cosY;
            const ew = smoothStep01(0.25, 0.72, u);
            if (n.mesh) {
              n.mesh.position.set(doorWorld.x + (seatWX - doorWorld.x) * ew, c.pos.y + (seatWY - c.pos.y) * ew, doorWorld.z + (seatWZ - doorWorld.z) * ew);
              n.mesh.scale.setScalar(1.0);
              n.mesh.rotation.y = lerpAngleRad(c.yaw - s.doorSide * Math.PI * 0.5, c.yaw, ew);
            }
            applyDriverPoseBlend(ew, Math.sin(ew * Math.PI), 0, u > 0.68 ? Math.sin(((u - 0.68) / 0.3) * Math.PI) : 0, s.doorSide, 0, n);
            if (u >= 1.0) {
              if (useLeft) c.leftDoorAnimAngle = 0; else c.rightDoorAnimAngle = 0;
              n.inCar = c;
              n.seat = s;
              n.carTarget = null;
              n.carSeatTarget = null;
              n.carAnim = null;
              showToast(`💃 Entrou no ${c.name} com você!`);
            }
            continue;
          }
        }
        if (n.summoned) {
          if (player.inCar) {
            orderJobNpcBoardCar(player.inCar);
            continue;
          }
          // Segue rota real pelas ruas até chegar ao jogador
          n.routeTimer = (n.routeTimer || 0) + dt;
          if (n.routeTimer > 1.2 && distToPlayer > 5.0) {
            n.routeTimer = 0;
            n.routeWaypoints = computeGpsRoute(n.pos.x, n.pos.z, player.pos.x, player.pos.z);
            n.routeIdx = 1;
          }
          let tx = player.pos.x, tz = player.pos.z;
          if (n.routeWaypoints && n.routeIdx < n.routeWaypoints.length && distToPlayer > 5.0) {
            const wp = n.routeWaypoints[n.routeIdx];
            if (Math.hypot(wp.x - n.pos.x, wp.z - n.pos.z) < 2.2) n.routeIdx++;
            if (n.routeIdx < n.routeWaypoints.length) { tx = n.routeWaypoints[n.routeIdx].x; tz = n.routeWaypoints[n.routeIdx].z; }
          }
          if (distToPlayer > 1.85) {
            walking = true;
            const tdx = tx - n.pos.x, tdz = tz - n.pos.z;
            const td = Math.hypot(tdx, tdz) || 1;
            n.pos.x += (tdx / td) * 2.4 * dt;
            n.pos.z += (tdz / td) * 2.4 * dt;
            resolveMapWallCollision(n.pos, 0.5);
            n.mesh.rotation.y = Math.atan2(tdx, tdz);
          } else {
            n.summoned = false;
            n.followingPlayer = true;
            n.mesh.rotation.y = Math.atan2(dxP, dzP);
            AudioFX.coin();
            showToast('💃 Cheguei! Estou aqui do seu lado.', 2600);
          }
        } else if (n.followingPlayer) {
          // Fica parada no lugar; antes de pular, flexiona os joelhos (crouchTimer) e depois pula com altura natural!
          if (!player.grounded && player.velY > 3.8 && n.velY === 0 && (n.crouchTimer || 0) <= 0 && distToPlayer < 8.5) {
            n.crouchTimer = 0.18;
          }
          if ((n.crouchTimer || 0) > 0) {
            n.crouchTimer -= dt;
            if (n.crouchTimer <= 0) {
              n.crouchTimer = 0;
              n.velY = 5.1; // pulo realista natural
              n.hairVel += 2.2;
            }
          }
          if (distToPlayer > 18) {
            walking = true;
            n.pos.x += (dxP / distToPlayer) * 2.4 * dt;
            n.pos.z += (dzP / distToPlayer) * 2.4 * dt;
            resolveMapWallCollision(n.pos, 0.55);
            n.mesh.rotation.y = Math.atan2(dxP, dzP);
          }
        } else {
          // Fica visível perto da Central Delivery / Spawn (ronda num raio curto de 7m) e reage quando o jogador pula perto!
          if (!player.grounded && player.velY > 3.8 && n.velY === 0 && (n.crouchTimer || 0) <= 0 && distToPlayer < 8.5) {
            n.crouchTimer = 0.18;
          }
          if ((n.crouchTimer || 0) > 0) {
            n.crouchTimer -= dt;
            if (n.crouchTimer <= 0) {
              n.crouchTimer = 0;
              n.velY = 5.1;
              n.hairVel += 2.2;
            }
          }
          const distHome = Math.hypot(n.pos.x - n.homePos.x, n.pos.z - n.homePos.z);
          if (distToPlayer < 6.0) {
            // Quando o jogador chega perto, ela para e olha para ele gesticulando
            walking = false;
            n.mesh.rotation.y = Math.atan2(dxP, dzP);
          } else {
            walking = true;
            if (distHome > 6.5) {
              n.yaw = Math.atan2(-(n.homePos.x - n.pos.x), -(n.homePos.z - n.pos.z));
            } else {
              n.turnTimer -= dt;
              if (n.turnTimer <= 0) { n.yaw += (Math.random() - 0.5) * 1.4; n.turnTimer = 2.5 + Math.random() * 3.5; }
              n.yaw = steerNpcSmart(n, n.yaw, n.pos.y);
            }
            const dx = -Math.sin(n.yaw), dz = -Math.cos(n.yaw);
            n.pos.x += dx * 1.35 * dt; n.pos.z += dz * 1.35 * dt;
            if (resolveMapWallCollision(n.pos, 0.55)) n.yaw = steerNpcSmart(n, n.yaw + Math.PI * 0.5, n.pos.y);
            n.mesh.rotation.y = n.yaw + Math.PI;
          }
        }

        n.velY -= 20 * dt;
        n.pos.y += n.velY * dt;
        const gy = getWalkableGround(n.pos.x, n.pos.z, n.pos.y);
        if (gy !== null && n.pos.y <= gy) {
          if (n.velY < -1.8) n.springVel -= n.velY * 0.9; // impacto do pouso faz seios balançarem
          n.pos.y = gy;
          n.velY = 0;
        } else if (gy === null && !n.summoned && !n.followingPlayer) {
          n.yaw += Math.PI;
        }
        // Colisão sólida da NPC do Job com carros e pessoas
        for (const v of vehicles) {
          const vdx = n.pos.x - v.pos.x, vdz = n.pos.z - v.pos.z;
          const vd = Math.hypot(vdx, vdz);
          if (vd > 0.001 && vd < 1.85) { n.pos.x += (vdx / vd) * (1.85 - vd); n.pos.z += (vdz / vd) * (1.85 - vd); }
        }
        // Quando a NPC Job está parada no chão, toca a dança "Snake Hip Hop Dance" em loop
        const canDanceIdle = !walking && (n.crouchTimer || 0) <= 0 && Math.abs(n.velY || 0) <= 0.15 && !(mutualAnim && mutualAnim.active && mutualAnim.npc === n);
        if (!canDanceIdle || !applyJobSnakeDance(n, dt)) {
          if (n._hipsBaseY !== undefined && n.bones && n.bones.Hips) n.bones.Hips.position.y = n._hipsBaseY;
          animateJobNpcBones(n, dt, walking);
        }
        continue;
      }

      if (n.aiState === 'mc_worker' || n.aiState === 'mc_eater') {
        // Trabalhadores no balcão/cozinha e clientes nas mesas dentro do McDonald's
        const tMc = performance.now() * 0.004 + n.phase;
        n.mesh.rotation.y = n.yaw;
        if (n.isCitizen && n.animRoot) {
          if (n.aiState === 'mc_worker') {
            n.animRoot.position.y = Math.abs(Math.sin(tMc)) * 0.03;
            n.animRoot.rotation.z = Math.sin(tMc * 0.7) * 0.04;
            if (n.citizenHead) n.citizenHead.rotation.y = Math.sin(tMc * 0.5) * 0.15;
          } else {
            n.animRoot.position.y = -0.28;
            if (n.citizenHead) n.citizenHead.rotation.x = Math.sin(tMc * 0.8) * 0.08;
          }
        } else if (n.aiState === 'mc_worker') {
          if (n.parts.ArmL) n.parts.ArmL.rotation.x = -0.55 + Math.sin(tMc) * 0.35;
          if (n.parts.ArmR) n.parts.ArmR.rotation.x = -0.55 - Math.cos(tMc) * 0.35;
        } else {
          if (n.parts.LegL) n.parts.LegL.rotation.x = -1.25;
          if (n.parts.LegR) n.parts.LegR.rotation.x = -1.25;
          if (n.parts.ArmR) n.parts.ArmR.rotation.x = -0.65 + Math.sin(tMc * 0.8) * 0.25;
        }
        continue;
      }

      // Recicla NPCs muito longe para ruas válidas no chão (no topo de prédios ou zoom 4x/8x amplia visibilidade para ver pedestres na rua lá embaixo!)
      const distP = Math.hypot(n.pos.x - player.pos.x, n.pos.z - player.pos.z);
      const _aimZoom = (player.aiming && typeof window._gta5AimZoom === 'number') ? window._gta5AimZoom : 1;
      const _isOnRoof = !player.inCar && ((player.pos.y - (n.pos.y || 0)) > 6.5 || player.pos.y > 16.0);
      const npcVisDist = _aimZoom >= 8 ? 240 : (_aimZoom >= 4 ? 170 : (_isOnRoof ? 165 : 65));
      // Culling de distância + frustum traseiro: oculta NPCs > npcVisDist ou atrás da câmera (liberado quando olhando de cima de prédio!)
      let inCamFront = true;
      if (!_isOnRoof && distP > 14 && distP < npcVisDist) {
        const toNpcX = n.pos.x - camera.position.x;
        const toNpcZ = n.pos.z - camera.position.z;
        const invD = 1.0 / (Math.hypot(toNpcX, toNpcZ) || 1);
        inCamFront = ((toNpcX * invD) * _npcCamFwd.x + (toNpcZ * invD) * _npcCamFwd.z) > -0.25;
      }
      n.mesh.visible = (distP < npcVisDist) && inCamFront;
      const recycleDist = _aimZoom >= 8 ? 260 : (_aimZoom >= 4 ? 185 : (_isOnRoof ? 180 : (activeMapMode === 'ls' ? 74 : 100)));
      if (distP > recycleDist || (n.dead && n.knockTimer <= 0.1)) {
        if (activeMapMode === 'ls' && window.BrasilLosSantos && window.BrasilLosSantos.pickPedSpawn) {
          // Quando no zoom 4x/8x, tenta spawnar pedestres na rua à frente da luneta!
          let spawnRefX = player.pos.x, spawnRefZ = player.pos.z;
          let minR = 14, maxR = 64;
          if (_aimZoom >= 4) {
            const lookDist = _aimZoom >= 8 ? 85 : 55;
            spawnRefX = player.pos.x + _npcCamFwd.x * lookDist;
            spawnRefZ = player.pos.z + _npcCamFwd.z * lookDist;
            minR = 8;
            maxR = 62;
          }
          const sp = window.BrasilLosSantos.pickPedSpawn(spawnRefX, spawnRefZ, minR, maxR, player.pos.y);
          if (sp && !isNpcBlockedAt(sp.x, sp.z, sp.y, n)) {
            n.pos.set(sp.x, sp.y, sp.z);
            n.yaw = sp.yaw;
            n.hp = 100; n.dead = false; n.knockTimer = 0; n.velY = 0; n.fallTilt = 0;
            n.legInjured = false; n.armInjured = false; n.hostileToPlayer = false;
            if (window.BrasilMixamo && window.BrasilMixamo.resetState) window.BrasilMixamo.resetState(n);
            if (window.BrasilPhysics && window.BrasilPhysics.stopRagdoll) window.BrasilPhysics.stopRagdoll(n);
            n.aiState = 'walk';
            n.aiTimer = 3.0 + Math.random() * 5.0;
            n.mesh.rotation.x = 0;
            n.mesh.rotation.z = 0;
            n.mesh.position.copy(n.pos);
            n.mesh.visible = true;
          }
        } else {
          for (let t = 0; t < 16; t++) {
            const a = Math.random() * Math.PI * 2;
            const r = 18 + Math.random() * 44;
            const rx = player.pos.x + Math.cos(a) * r;
            const rz = player.pos.z + Math.sin(a) * r;
            const rc = getRoadCellAt(rx, rz);
            if (t < 12 ? (rc !== 2) : (rc < 1)) continue;
            const rgy = getSafeGroundForSpawn(rx, rz, player.pos.y);
            if (rgy !== null && Math.abs(rgy - player.pos.y) <= 14.0 && !isNpcBlockedAt(rx, rz, rgy, n)) {
              n.pos.set(rx, rgy, rz);
              n.hp = 100; n.dead = false; n.knockTimer = 0; n.velY = 0; n.fallTilt = 0;
            n.legInjured = false; n.armInjured = false; n.hostileToPlayer = false;
              if (window.BrasilMixamo && window.BrasilMixamo.resetState) window.BrasilMixamo.resetState(n);
              if (window.BrasilPhysics && window.BrasilPhysics.stopRagdoll) window.BrasilPhysics.stopRagdoll(n);
              n.mesh.rotation.x = 0;
              n.mesh.rotation.z = 0;
              break;
            }
          }
        }
      }
      if (!n.mesh.visible) continue;

      if (n.knockTimer > 0) {
        n.knockTimer -= dt;
        n.pos.x += n.vel.x * dt; n.pos.z += n.vel.z * dt;
        n.velY -= 20 * dt;
        n.pos.y += n.velY * dt;
        n.vel.multiplyScalar(0.86);
        resolveMapWallCollision(n.pos, 0.5);
        if (n.dead) {
          // Queda progressiva suave no chão
          n.fallTilt = Math.min(Math.PI * 0.48, (n.fallTilt || 0) + dt * 5.5);
          n.mesh.rotation.x = n.fallTilt;
        } else {
          // Stagger de impacto (curva o tronco para trás/lado sem virar tábua dura!)
          const stg = Math.sin(Math.min(1, n.knockTimer / 0.6) * Math.PI);
          n.mesh.rotation.x = -0.36 * stg;
          n.mesh.rotation.z = 0.18 * stg;
        }
        if (n.isCustomChar && n.customRig) animateJobNpcBones(n, dt, false);
        const gy = getWalkableGround(n.pos.x, n.pos.z, n.pos.y) ?? getGroundHeight(n.pos.x, n.pos.z);
        if (gy !== null && n.pos.y <= gy + 0.06) { n.pos.y = gy; n.velY = 0; }
        continue;
      }
      n.fallTilt = 0;
      n.mesh.rotation.x = 0;
      n.mesh.rotation.z = 0;

      // Policial a pé (isCopNpc) em perseguição quando o jogador está procurado (1+ estrela): YUKA Pursuit + Mixamo v3 armado + dano local!
      if (n.isCopNpc && !n.dead && (player.wanted || 0) >= 1 && distP < 65) {
        // Garante arma 3D na mão direita do policial!
        if (!n._copGunMesh && n.customRig && n.customRig.handR && n.bones && n.bones[n.customRig.handR]) {
          try {
            const gGrp = new THREE.Group();
            const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.26), new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.35 }));
            barrel.position.set(0, 0.03, 0.12);
            const grip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.12, 0.06), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 }));
            grip.position.set(0, -0.04, 0.02);
            gGrp.add(barrel, grip);
            n.bones[n.customRig.handR].add(gGrp);
            n._copGunMesh = gGrp;
          } catch (_) {}
        }
        if ((n.shootTimer || 0) > 0) n.shootTimer = Math.max(0, n.shootTimer - dt);
        if ((n.copShotCd || 0) > 0) n.copShotCd = Math.max(0, n.copShotCd - dt);
        const cdx = player.pos.x - n.pos.x;
        const cdz = player.pos.z - n.pos.z;
        const cdy = (player.pos.y + 1.15) - (n.pos.y + 1.45);
        const cDist = Math.hypot(cdx, cdz) || 1;
        const cDist3D = Math.hypot(cdx, cdy, cdz) || 1;
        const aimYaw = Math.atan2(-cdx, -cdz);
        const prevCX = n.pos.x, prevCZ = n.pos.z;
        // Line of Sight (LOS) real por raycast BVH: se o policial NÃO vê o jogador (parede/prédio/obstáculo), NÃO atira!
        let hasLOS = true;
        if (window.BrasilBVH && window.BrasilBVH.isEnabled && window.BrasilBVH.isEnabled() && window.BrasilBVH.getColliderCount && window.BrasilBVH.getColliderCount() > 0) {
          const losOrig = new THREE.Vector3(n.pos.x, n.pos.y + 1.45, n.pos.z);
          const losDir = new THREE.Vector3(cdx / cDist3D, cdy / cDist3D, cdz / cDist3D);
          const losHit = window.BrasilBVH.raycastShot(losOrig, losDir, Math.max(0.5, cDist3D - 0.65));
          if (losHit && losHit.distance < cDist3D - 0.65) {
            hasLOS = false;
          }
        }
        // Também não atira se o jogador estiver muito acima no topo de prédio sem visada direta (> 12m acima e muito perto da parede)
        if (Math.abs(player.pos.y - n.pos.y) > 10 && cDist < 10) hasLOS = false;
        let copMoving = false;
        if (cDist > 13.5 || !hasLOS) {
          copMoving = true;
          n.shootTimer = 0;
          let moveYaw = aimYaw;
          if (window.BrasilNavMesh && window.BrasilNavMesh.isEnabled()) {
            const nav = window.BrasilNavMesh.computeSteering(n, player.pos.x, player.pos.z, { vehicles, crowd: npcs, sepRadius: 1.25 });
            if (nav) moveYaw = nav.yaw;
          } else if (window.BrasilAI && window.BrasilAI.isEnabled()) {
            const st = window.BrasilAI.steerAgent(n, 'police', dt);
            if (st) moveYaw = Math.atan2(-st.vx, -st.vz);
          }
          n.yaw = lerpAngleRad(n.yaw, moveYaw, Math.min(1, dt * 6.5));
          const baseCopSpd = cDist > 22 ? 4.2 : 3.0;
          const copSpd = n.legInjured ? Math.min(1.15, baseCopSpd * 0.35) : baseCopSpd;
          n.pos.x -= Math.sin(n.yaw) * copSpd * dt;
          n.pos.z -= Math.cos(n.yaw) * copSpd * dt;
          resolveMapWallCollision(n.pos, 0.58);
        } else {
          n.yaw = lerpAngleRad(n.yaw, aimYaw, Math.min(1, dt * 8.0));
          // Escalada tática policial (1★ abordagem leve -> 2★+ fogo real com cadência maior quando tem LOS!)
          const wLvl = player.wanted || 1;
          const allowLethalFire = wLvl >= 2 || Boolean(player.weaponEquippedId) || (player.weaponAimTimer || 0) > 0;
          if (hasLOS && allowLethalFire && (n.copShotCd || 0) <= 0 && !isPlayerSlowMoProtected() && !player.dead) {
            const baseCd = wLvl >= 4 ? 0.65 : (wLvl >= 3 ? 0.85 : 1.15);
            n.copShotCd = (n.armInjured ? 2.1 : baseCd) + Math.random() * 0.55;
            n.shootTimer = 0.42;
            if (window.BrasilGTA5Audio && window.BrasilGTA5Audio.playSfx) {
              window.BrasilGTA5Audio.playSfx('weapon_pistol', 0.48, 0.98 + Math.random() * 0.1);
            }
            const acc = n.armInjured ? 0.10 : (player.inCover ? 0.20 : 0.48);
            if (!player.inCar && !player.rollInvuln && Math.random() < acc) {
              const dmg = player.inCover ? 2 : 7;
              player.hp = Math.max(0, player.hp - dmg);
              if (ui && ui.hpFill) ui.hpFill.style.width = player.hp + '%';
              if (window.BrasilMixamo && window.BrasilMixamo.triggerHitReact) window.BrasilMixamo.triggerHitReact(player, 0.32);
              if (player.hp <= 0) { respawnAtHospital('Baleado pela Polícia!'); return; }
            }
          }
        }
        const cMoved = Math.hypot(n.pos.x - prevCX, n.pos.z - prevCZ);
        const cInstSpd = dt > 0.001 ? (cMoved / dt) : 0;
        n._realSpeed = (n._realSpeed || 0) + (cInstSpd - (n._realSpeed || 0)) * Math.min(1, dt * 10);
        const cgy = getWalkableGround(n.pos.x, n.pos.z, n.pos.y);
        const copPad = activeMapMode === 'ls' ? 0.14 : 0.02;
        if (cgy !== null) n.pos.y = cgy + copPad;
        n.mesh.position.copy(n.pos);
        n.mesh.rotation.x = 0;
        n.mesh.rotation.z = 0;
        n.mesh.rotation.y = n.isCustomChar ? (n.yaw + Math.PI) : n.yaw;
        animateJobNpcBones(n, dt, copMoving);
        continue;
      }

      // Se o NPC ficou hostil após ser agredido (ou procurado com 1+ estrela), persegue com corrida Mixamo e revida com socos/chutes Mixamo + física real!
      if (n.hostileToPlayer && (!n.isCopNpc || (player.wanted || 0) >= 1) && !player.inCar && distP < 18) {
        const hdx = player.pos.x - n.pos.x;
        const hdz = player.pos.z - n.pos.z;
        const hd = Math.hypot(hdx, hdz) || 1;
        n.yaw = Math.atan2(-hdx, -hdz);
        n.combatGuard = hd <= 2.6;
        if (n.punchAnim && n.punchAnim > 0) n.punchAnim = Math.max(0, n.punchAnim - dt);

        // Impacto sincronizado com o pico da extensão do golpe Mixamo (+ empurrão físico real!)
        if (n.punchHitPending) {
          n.punchHitDelay = (n.punchHitDelay || 0) - dt;
          if (n.punchHitDelay <= 0) {
            n.punchHitPending = false;
            if (hd <= 1.95 && !player.inCar && !isPlayerSlowMoProtected()) {
              const isHeavy = n.punchCombo === 2;
              const baseDmg = isHeavy ? 12 : 8;
              const dmg = player.rollInvuln ? 0 : (player.inCover ? Math.max(1, Math.round(baseDmg * 0.25)) : baseDmg);
              if (dmg > 0) {
                player.hp = Math.max(0, player.hp - dmg);
                player._lastMeleeAttacker = n;
                // Ao sofrer dano por soco, vira automaticamente de frente para o agressor para facilitar o contra-ataque!
                if (!player.inCar && !player.aiming && !player.climbingLadder) {
                  player.yaw = Math.atan2(hdx, hdz);
                  if (player.mesh) player.mesh.rotation.y = player.isCustomChar ? (player.yaw + Math.PI) : player.yaw;
                }
                player.velX = (player.velX || 0) + (hdx / hd) * (isHeavy ? 4.2 : 2.2);
                player.velZ = (player.velZ || 0) + (hdz / hd) * (isHeavy ? 4.2 : 2.2);
                if (window.BrasilMixamo && window.BrasilMixamo.triggerHitReact) window.BrasilMixamo.triggerHitReact(player, 0.38, isHeavy);
              }
              ui.hpFill.style.width = player.hp + '%';
              spawnPunchImpact(player.pos.x, player.pos.y + 1.2, player.pos.z, isHeavy);
              AudioFX.punchHit(isHeavy);
              vibratePreset(isHeavy ? 'punch_heavy' : 'punch_light', 1.0);
              camShakeTimer = Math.max(camShakeTimer, isHeavy ? 0.18 : 0.11);
              camShakePower = Math.max(camShakePower, isHeavy ? 0.14 : 0.08);
              if (player.hp <= 0) { respawnAtHospital('Nocauteado na briga de rua!'); return; }
            }
          }
        }

        if (hd > 1.38) {
          const prevHX = n.pos.x, prevHZ = n.pos.z;
          let mvX = hdx / hd, mvZ = hdz / hd;
          if (window.BrasilNavMesh && window.BrasilNavMesh.isEnabled()) {
            const navH = window.BrasilNavMesh.computeSteering(n, player.pos.x, player.pos.z, { vehicles, crowd: npcs, sepRadius: 1.15 });
            if (navH) { mvX = navH.vx; mvZ = navH.vz; n.yaw = Math.atan2(-mvX, -mvZ); }
          }
          n.pos.x += mvX * 3.25 * dt;
          n.pos.z += mvZ * 3.25 * dt;
          resolveMapWallCollision(n.pos, 0.55);
          const movedH = Math.hypot(n.pos.x - prevHX, n.pos.z - prevHZ);
          n._realSpeed = dt > 0.001 ? Math.max(2.6, movedH / dt) : 3.25;
          if (n.isCustomChar || (n.isCitizen && n.bones && n.bones.Hips)) animateJobNpcBones(n, dt, true);
        } else {
          n._realSpeed = 0;
          n.attackCool = (n.attackCool || 0) - dt;
          if (n.attackCool <= 0) {
            n.punchCombo = ((n.punchCombo === undefined ? -1 : n.punchCombo) + 1) % 3;
            const isHeavy = n.punchCombo === 2;
            n.punchAnim = isHeavy ? 0.44 : 0.34;
            n.punchHitPending = true;
            n.punchHitDelay = isHeavy ? 0.18 : 0.14;
            n.attackCool = isHeavy ? 1.15 : 0.78;
            // Dispara animação Mixamo real de soco / soco pesado / chute no NPC!
            if (window.BrasilMixamo && window.BrasilMixamo.triggerPunch) {
              window.BrasilMixamo.triggerPunch(n);
            }
            AudioFX.punchWhoosh(isHeavy);
            n.pos.x += (hdx / hd) * 0.18;
            n.pos.z += (hdz / hd) * 0.18;
            resolveMapWallCollision(n.pos, 0.55);
          }
          if (n.isCustomChar || (n.isCitizen && n.bones && n.bones.Hips)) animateJobNpcBones(n, dt, false);
        }
        const hgy = getWalkableGround(n.pos.x, n.pos.z, n.pos.y);
        const hostPad = activeMapMode === 'ls' ? 0.14 : 0.02;
        if (hgy !== null) n.pos.y = hgy + hostPad;
        n.mesh.rotation.y = n.isCustomChar ? (n.yaw + Math.PI) : n.yaw;
        continue;
      } else if (n.combatGuard) {
        n.combatGuard = false;
      }

      // IA Autônoma: calçadas, faixas de pedestres, conversa entre si, famílias e fuga de acidentes!
      if (n.chatCooldown > 0) n.chatCooldown -= dt;
      n.aiTimer -= dt;
      if (n.aiTimer <= 0) {
        if (n.aiState === 'walk') {
          n.aiState = Math.random() < (n.role === 'tourist' ? 0.45 : 0.22) ? 'idle_look' : 'walk';
          n.aiTimer = n.aiState === 'idle_look' ? (1.8 + Math.random() * 3.2) : (3.5 + Math.random() * 6.0);
        } else {
          n.aiState = 'walk';
          n.chatPartner = null;
          n.aiTimer = 4.0 + Math.random() * 7.0;
          n.yaw += (Math.random() - 0.5) * 1.2;
        }
      }

      // Parar para conversar entre si quando dois pedestres próximos se encontram
      if (n.aiState === 'walk' && !n.familyLeader && (n.chatCooldown || 0) <= 0) {
        for (const other of npcs) {
          if (other === n || other.isJobNpc || other.dead || other.familyLeader === n || n.familyLeader === other) continue;
          if (other.aiState === 'walk' && (other.chatCooldown || 0) <= 0) {
            const dChat = Math.hypot(other.pos.x - n.pos.x, other.pos.z - n.pos.z);
            if (dChat > 0.8 && dChat < 1.85 && Math.random() < 0.04) {
              const dur = 3.5 + Math.random() * 3.0;
              n.aiState = 'chat'; n.aiTimer = dur; n.chatPartner = other; n.chatCooldown = 18;
              other.aiState = 'chat'; other.aiTimer = dur; other.chatPartner = n; other.chatCooldown = 18;
              break;
            }
          }
        }
      }

      // Foge se houver carro em alta velocidade muito perto; ou aguarda na guia se houver carro cruzando à frente!
      let curSpeed = n.baseSpeed || 1.7;
      let waitingAtCurb = false;
      const nFwdX = -Math.sin(n.yaw), nFwdZ = -Math.cos(n.yaw);
      for (const v of vehicles) {
        const dCar = Math.hypot(v.pos.x - n.pos.x, v.pos.z - n.pos.z);
        if (Math.abs(v.speed) > 10 && dCar < 9.5) {
          n.aiState = 'flee';
          n.chatPartner = null;
          n.aiTimer = 2.2;
          n.yaw = Math.atan2(-(n.pos.x - v.pos.x), -(n.pos.z - v.pos.z));
          break;
        } else if (n.aiState === 'walk' && Math.abs(v.speed) > 3.2 && dCar < 11.5) {
          const toCX = v.pos.x - n.pos.x, toCZ = v.pos.z - n.pos.z;
          if ((toCX * nFwdX + toCZ * nFwdZ) > 0.35 * dCar) waitingAtCurb = true;
        }
      }
      if (!waitingAtCurb && n.aiState === 'walk') {
        for (let ti = 0; ti < trafficCars.length; ti++) {
          const tc = trafficCars[ti];
          if (!tc || !tc.pos || (tc.speed || 0) < 3.0) continue;
          const dTc = Math.hypot(tc.pos.x - n.pos.x, tc.pos.z - n.pos.z);
          if (dTc < 10.5) {
            const toTX = tc.pos.x - n.pos.x, toTZ = tc.pos.z - n.pos.z;
            if ((toTX * nFwdX + toTZ * nFwdZ) > 0.35 * dTc) { waitingAtCurb = true; break; }
          }
        }
      }

      let isMoving = !waitingAtCurb;
      if (n.familyLeader && !n.familyLeader.dead && n.familyLeader.knockTimer <= 0) {
        const fl = n.familyLeader;
        const sideAng = fl.yaw + Math.PI * 0.5;
        const tx = fl.pos.x - Math.sin(sideAng) * (n.familyOffset || 0.8);
        const tz = fl.pos.z - Math.cos(sideAng) * (n.familyOffset || 0.8);
        const fdx = tx - n.pos.x, fdz = tz - n.pos.z;
        const fdist = Math.hypot(fdx, fdz);
        if (fdist > 0.35 && fdist < 22) {
          n.yaw = Math.atan2(-fdx, -fdz);
          curSpeed = Math.min(3.4, fdist * 2.2 + 0.8);
        } else if (fl.aiState === 'idle_look' || fl.aiState === 'chat') {
          isMoving = false;
          n.yaw = fl.yaw;
        } else {
          isMoving = true;
          n.yaw = fl.yaw;
          curSpeed = fl.baseSpeed || 1.6;
        }
      } else if (n.aiState === 'chat' && n.chatPartner && !n.chatPartner.dead) {
        isMoving = false;
        const cdx = n.chatPartner.pos.x - n.pos.x;
        const cdz = n.chatPartner.pos.z - n.pos.z;
        n.yaw = Math.atan2(-cdx, -cdz);
      } else if (n.aiState === 'cower') {
        isMoving = false;
        n.ual2Clip = null;
        n.crouchTimer = Math.max(0.15, n.aiTimer);
        if (n.aiTimer <= 0.15) {
          n.aiState = 'panic_flee';
          n.aiTimer = 4.5 + Math.random() * 3.0;
          n.yaw = Math.atan2(-(n.pos.x - player.pos.x), -(n.pos.z - player.pos.z));
        }
      } else if (n.aiState === 'panic_flee') {
        n.ual2Clip = null;
        n.sprintBlend = Math.min(1, (n.sprintBlend || 0) + dt * 6);
        curSpeed = 4.1;
        // Steering YUKA (Mugen87/yuka): fuga orgânica afastando-se do jogador/perigo
        if (window.BrasilAI && window.BrasilAI.isEnabled()) {
          const st = window.BrasilAI.steerAgent(n, 'flee', dt, player.pos.x, player.pos.z);
          if (st) n.yaw = lerpAngleRad(n.yaw, Math.atan2(-st.vx, -st.vz), Math.min(1, dt * 6.0));
        }
      } else if (n.aiState === 'idle_look') {
        isMoving = false;
        n.ual2Clip = null;
        n.sprintBlend = Math.max(0, (n.sprintBlend || 0) - dt * 5);
        n.yaw += Math.sin(performance.now() * 0.001 + n.phase) * 0.18 * dt;
      } else if (n.aiState === 'flee') {
        n.ual2Clip = null;
        n.sprintBlend = Math.min(1, (n.sprintBlend || 0) + dt * 5);
        curSpeed = 3.6;
        if (window.BrasilAI && window.BrasilAI.isEnabled()) {
          const st = window.BrasilAI.steerAgent(n, 'flee', dt, player.pos.x, player.pos.z);
          if (st) n.yaw = lerpAngleRad(n.yaw, Math.atan2(-st.vx, -st.vz), Math.min(1, dt * 5.5));
        }
      } else {
        n.ual2Clip = null;
        n.sprintBlend = Math.max(0, (n.sprintBlend || 0) - dt * 5);
        // Steering suave via YUKA WanderBehavior (sem giros loucos nem travamento no lugar!)
        if (window.BrasilAI && window.BrasilAI.isEnabled()) {
          const st = window.BrasilAI.steerAgent(n, 'wander', dt);
          if (st) n.yaw = lerpAngleRad(n.yaw, Math.atan2(-st.vx, -st.vz), Math.min(1, dt * 2.2));
        } else {
          n.turnTimer -= dt;
          if (n.turnTimer <= 0) { n.yaw += (Math.random() - 0.5) * 0.85; n.turnTimer = 3.0 + Math.random() * 4.5; }
        }
        // Mantém pedestres nas calçadas com curva suave (sem isMoving=false travando igual pião!)
        const nextX = n.pos.x - Math.sin(n.yaw) * 2.4;
        const nextZ = n.pos.z - Math.cos(n.yaw) * 2.4;
        if (activeMapMode !== 'ls') {
          const curCell = getRoadCellAt(n.pos.x, n.pos.z);
          const nextCell = getRoadCellAt(nextX, nextZ);
          if (curCell === 2 && nextCell === 1) {
            let nearCrosswalk = false;
            for (const cw of crosswalks) {
              if (Math.hypot(n.pos.x - cw.x, n.pos.z - cw.z) < 7.5) { nearCrosswalk = true; break; }
            }
            if (!nearCrosswalk) {
              n.yaw = lerpAngleRad(n.yaw, n.yaw + Math.PI * 0.65, Math.min(1, dt * 5.0));
            }
          } else if (curCell === 1) {
            for (let a = 0; a < 8; a++) {
              const ang = a * (Math.PI * 0.25);
              if (getRoadCellAt(n.pos.x - Math.sin(ang) * 3.5, n.pos.z - Math.cos(ang) * 3.5) === 2) {
                n.yaw = lerpAngleRad(n.yaw, ang, Math.min(1, dt * 5.0));
                break;
              }
            }
          }
        } else if (window.BrasilLosSantos && typeof window.BrasilLosSantos.isSidewalkPos === 'function') {
          const curSw = window.BrasilLosSantos.isSidewalkPos(n.pos.x, n.pos.z, n.pos.y);
          const nextSw = window.BrasilLosSantos.isSidewalkPos(nextX, nextZ, n.pos.y);
          if (curSw && !nextSw) {
            n.yaw = lerpAngleRad(n.yaw, n.yaw + Math.PI * 0.65, Math.min(1, dt * 5.0));
          } else if (!curSw) {
            for (let a = 0; a < 8; a++) {
              const ang = a * (Math.PI * 0.25);
              if (window.BrasilLosSantos.isSidewalkPos(n.pos.x - Math.sin(ang) * 3.5, n.pos.z - Math.cos(ang) * 3.5, n.pos.y)) {
                n.yaw = lerpAngleRad(n.yaw, ang, Math.min(1, dt * 5.0));
                break;
              }
            }
          }
        }
      }

      const prevNpcX = n.pos.x, prevNpcZ = n.pos.z;
      if (isMoving) {
        const smartYaw = steerNpcSmart(n, n.yaw, n.pos.y);
        n.yaw = lerpAngleRad(n.yaw, smartYaw, Math.min(1, dt * 6.5));
        const effWalkSpd = n.legInjured ? Math.min(0.95, curSpeed * 0.42) : curSpeed;
        const dx = -Math.sin(n.yaw), dz = -Math.cos(n.yaw);
        n.pos.x += dx * effWalkSpd * dt; n.pos.z += dz * effWalkSpd * dt;
        if (resolveMapWallCollision(n.pos, 0.65)) {
          n.yaw = lerpAngleRad(n.yaw, n.yaw + Math.PI * 0.6, Math.min(1, dt * 8.0));
        }
      }
      const movedDist = Math.hypot(n.pos.x - prevNpcX, n.pos.z - prevNpcZ);
      const instSpd = dt > 0.001 ? (movedDist / dt) : 0;
      n._realSpeed = (n._realSpeed || 0) + (instSpd - (n._realSpeed || 0)) * Math.min(1, dt * 10);

      // Colisão sólida de NPCs com carros (apenas perto do jogador) e outros NPCs (otimizado com distSq)
      if (distP < 52) {
        for (const v of vehicles) {
          const vdx = n.pos.x - v.pos.x, vdz = n.pos.z - v.pos.z;
          const vdSq = vdx * vdx + vdz * vdz;
          if (vdSq > 1e-6 && vdSq < 3.4225) {
            const vd = Math.sqrt(vdSq);
            n.pos.x += (vdx / vd) * (1.85 - vd);
            n.pos.z += (vdz / vd) * (1.85 - vd);
            n.yaw += Math.PI * 0.6;
          }
        }
        for (const tc of trafficCars) {
          const vdx = n.pos.x - tc.pos.x, vdz = n.pos.z - tc.pos.z;
          const minD = tc.radius + 0.45;
          const vdSq = vdx * vdx + vdz * vdz;
          if (vdSq > 1e-6 && vdSq < minD * minD) {
            const vd = Math.sqrt(vdSq);
            n.pos.x += (vdx / vd) * (minD - vd);
            n.pos.z += (vdz / vd) * (minD - vd);
            if (tc.speed > 8.5 && !n.dead) {
              n.hp = Math.max(0, n.hp - tc.speed * 4.5);
              n.knockTimer = n.hp <= 0 ? 10.0 : 2.8;
              n.vel.set((vdx / vd) * 6, 0, (vdz / vd) * 6);
              n.velY = 3.2;
              if (n.hp <= 0) n.dead = true;
            }
          }
        }
      }
      if (distP < 34) {
        for (const other of npcs) {
          if (other === n) continue;
          const ndx = n.pos.x - other.pos.x, ndz = n.pos.z - other.pos.z;
          const ndSq = ndx * ndx + ndz * ndz;
          if (ndSq > 1e-6 && ndSq < 0.6084) {
            const nd = Math.sqrt(ndSq);
            const push = (0.78 - nd) * 0.5;
            n.pos.x += (ndx / nd) * push;
            n.pos.z += (ndz / nd) * push;
          }
        }
      }

      const gyRaw = getWalkableGround(n.pos.x, n.pos.z, n.pos.y) ?? getGroundHeight(n.pos.x, n.pos.z);
      const pedPad = activeMapMode === 'ls' ? 0.14 : 0.02;
      const gy = gyRaw !== null ? (gyRaw + pedPad) : null;
      if (gy !== null && gy >= -30.0 && gy <= 75.0) {
        const diffY = gy - n.pos.y;
        if (Math.abs(diffY) < 1.8) {
          n.pos.y += diffY * expFactor(22.0, dt);
        } else if (n.pos.y > gy && (n.pos.y - gy) < 6.5) {
          n.pos.y = Math.max(gy, n.pos.y - 9.8 * dt);
        } else {
          n.yaw += Math.PI * 0.75;
          n.pos.x -= Math.sin(n.yaw) * 0.45;
          n.pos.z -= Math.cos(n.yaw) * 0.45;
          const safeGy = getWalkableGround(n.pos.x, n.pos.z, n.pos.y);
          if (safeGy !== null && Math.abs((safeGy + pedPad) - n.pos.y) < 2.2) n.pos.y = safeGy + pedPad;
        }
      } else {
        // Evita cair em bordas de cais/pontes ou entrar em paredes
        n.yaw += Math.PI * 0.75;
        n.pos.x -= Math.sin(n.yaw) * 0.45;
        n.pos.z -= Math.cos(n.yaw) * 0.45;
        const safeGy = getWalkableGround(n.pos.x, n.pos.z, n.pos.y);
        if (safeGy !== null && Math.abs((safeGy + pedPad) - n.pos.y) < 2.2) n.pos.y = safeGy + pedPad;
      }

      n.mesh.rotation.y = n.isCustomChar ? (n.yaw + Math.PI) : n.yaw;
      if (n.mesh.visible && (n.isCustomChar || (n.isCitizen && n.bones && n.bones.Hips))) {
        // Atualização de animação em 100% dos frames (60 FPS nativo sem frame-skip!)
        const speedScale = isMoving ? Math.max(0.65, Math.min(1.15, curSpeed / 1.1)) : 1.0;
        animateJobNpcBones(n, dt * speedScale, isMoving);
      } else if (n.mesh.visible && n.isCitizen && n.animRoot) {
        if (isMoving) {
          n.phase += dt * (curSpeed * 4.2);
          n.animRoot.position.y = Math.abs(Math.sin(n.phase)) * 0.055;
          n.animRoot.rotation.z = Math.sin(n.phase) * 0.045;
          n.animRoot.rotation.y = Math.PI + Math.cos(n.phase) * 0.06;
          if (n.citizenHead) n.citizenHead.rotation.y = Math.sin(n.phase * 0.5) * 0.05;
        } else if (n.aiState === 'chat') {
          const tc = performance.now() * 0.004 + n.phase;
          n.animRoot.position.y = Math.abs(Math.sin(tc * 0.7)) * 0.02;
          n.animRoot.rotation.z = Math.sin(tc) * 0.03;
          n.animRoot.rotation.y = Math.PI;
          if (n.citizenHead) n.citizenHead.rotation.y = Math.sin(tc * 1.1) * 0.16;
        } else {
          n.animRoot.position.y *= 0.85;
          n.animRoot.rotation.z *= 0.85;
          n.animRoot.rotation.y = Math.PI;
          if (n.citizenHead) n.citizenHead.rotation.y = Math.sin(performance.now() * 0.0012 + n.phase) * 0.14;
        }
      } else if (isMoving) {
        n.phase += dt * (curSpeed * 3.4);
        const s = Math.sin(n.phase) * 0.48;
        if (n.parts.LegL) n.parts.LegL.rotation.x = s;
        if (n.parts.LegR) n.parts.LegR.rotation.x = -s;
        if (n.parts.ArmL) n.parts.ArmL.rotation.x = -s * 0.65;
        if (n.parts.ArmR) n.parts.ArmR.rotation.x = s * 0.65;
      } else if (n.aiState === 'chat') {
        const g = Math.sin(performance.now() * 0.005 + n.phase) * 0.32;
        if (n.parts.LegL) n.parts.LegL.rotation.x *= 0.85;
        if (n.parts.LegR) n.parts.LegR.rotation.x *= 0.85;
        if (n.parts.ArmL) n.parts.ArmL.rotation.x = -0.35 + g;
        if (n.parts.ArmR) n.parts.ArmR.rotation.x = -0.35 - g;
      } else {
        ['LegL', 'LegR', 'ArmL', 'ArmR'].forEach((k) => { if (n.parts[k]) n.parts[k].rotation.x *= 0.85; });
      }
    }
  }

  // --- Sistema de Tráfego de Veículos (8 direções + Grid 1024x1024) ---
  const TRAFFIC_DIRS = [
    { dx: 0,  dy: -1, yaw: Math.PI,           axis: 'NS' },   // 0: Norte (-Z)
    { dx: 1,  dy: -1, yaw: Math.PI * 0.75,    axis: 'DIAG' }, // 1: Nordeste
    { dx: 1,  dy: 0,  yaw: Math.PI * 0.5,     axis: 'EW' },   // 2: Leste (+X)
    { dx: 1,  dy: 1,  yaw: Math.PI * 0.25,    axis: 'DIAG' }, // 3: Sudeste
    { dx: 0,  dy: 1,  yaw: 0,                 axis: 'NS' },   // 4: Sul (+Z)
    { dx: -1, dy: 1,  yaw: -Math.PI * 0.25,   axis: 'DIAG' }, // 5: Sudoeste
    { dx: -1, dy: 0,  yaw: -Math.PI * 0.5,    axis: 'EW' },   // 6: Oeste (-X)
    { dx: -1, dy: -1, yaw: -Math.PI * 0.75,   axis: 'DIAG' }  // 7: Noroeste
  ];

  function buildRoadCells() {
    roadCells = [];
    const N = roadGridN;
    driveableGrid = new Uint8Array(N * N);
    if (!colMeta || !roadGrid) return;
    const worldW = colMeta.W * colMeta.step;
    const worldH = colMeta.H * colMeta.step;
    for (let gy = 4; gy < N - 4; gy++) {
      for (let gx = 4; gx < N - 4; gx++) {
        if (roadGrid[gy * N + gx] !== 1) continue;
        const wx = colMeta.minX + ((gx + 0.5) / N) * worldW;
        const wz = -(colMeta.minY + (1.0 - (gy + 0.5) / N) * worldH);
        if (isOutsideIsland(wx, wz)) continue;
        const ix = Math.floor((wx - colMeta.minX) / colMeta.step);
        const iy = Math.floor((-wz - colMeta.minY) / colMeta.step);
        if (ix < 0 || iy < 0 || ix >= colMeta.W || iy >= colMeta.H) continue;
        const raw = getCellRaw(ix, iy);
        const hasTop = (raw !== -32768 && raw < 29500 && raw >= -3000 && raw <= 7500);
        let hasUnder = false;
        if (colFloor) {
          const fi = (iy * colMeta.W + ix) * 2;
          const f = colFloor[fi];
          const c = colFloor[fi + 1];
          if (f !== -32768 && (c - f) >= 200 && f >= -3000 && f <= 7500) hasUnder = true;
        }
        if (!hasTop && !hasUnder) continue;
        driveableGrid[gy * N + gx] = 1;
      }
    }
    // Marca com 2 o miolo seguro da via (afastado >= 1 célula de meio-fio, calçada ou mureta)
    for (let gy = 5; gy < N - 5; gy++) {
      const row = gy * N;
      for (let gx = 5; gx < N - 5; gx++) {
        if (driveableGrid[row + gx] === 0) continue;
        if (driveableGrid[row + gx + 1] > 0 &&
            driveableGrid[row + gx - 1] > 0 &&
            driveableGrid[row + N + gx] > 0 &&
            driveableGrid[row - N + gx] > 0) {
          driveableGrid[row + gx] = 2;
        }
      }
    }
    const stride = N >= 512 ? 2 : 1;
    for (let gy = 6; gy < N - 6; gy += stride) {
      for (let gx = 6; gx < N - 6; gx += stride) {
        if (driveableGrid[gy * N + gx] !== 2) continue;
        const wx = colMeta.minX + ((gx + 0.5) / N) * worldW;
        const wz = -(colMeta.minY + (1.0 - (gy + 0.5) / N) * worldH);
        roadCells.push({ gx, gy, wx, wz });
      }
    }
  }

  function getDriveableLevel(gx, gy) {
    const N = roadGridN;
    if (!driveableGrid || gx < 4 || gy < 4 || gx >= N - 4 || gy >= N - 4) return 0;
    return driveableGrid[gy * N + gx];
  }

  function gridCellToWorld(gx, gy) {
    const N = roadGridN;
    const worldW = colMeta.W * colMeta.step;
    const worldH = colMeta.H * colMeta.step;
    return {
      x: colMeta.minX + ((gx + 0.5) / N) * worldW,
      z: -(colMeta.minY + (1.0 - (gy + 0.5) / N) * worldH)
    };
  }

  // Retorna altura real de pista contínua (funciona embaixo de viadutos E em cima de pontes/ladeiras, sem subir muretas)
  function getTrafficGroundY(wx, wz, refY) {
    const topY = getGroundHeight(wx, wz);
    if (refY === undefined || refY === null) {
      const uf0 = getUnderFloorWorld(wx, wz, 0.2, 65.0, 2.1);
      if (topY !== null && topY >= -30 && topY <= 75 && !isSolidMapCell(wx, wz, topY, 0.42)) return topY;
      if (uf0 !== null && uf0 >= -30 && uf0 <= 75 && !isSolidMapCell(wx, wz, uf0, 0.42)) return uf0;
      return null;
    }
    let best = null;
    let bestDiff = 0.38;
    const uf = getUnderFloorWorld(wx, wz, refY, 0.38, 2.0);
    if (uf !== null) {
      const d = Math.abs(uf - refY);
      if (d <= bestDiff) { best = uf; bestDiff = d; }
    }
    if (topY !== null) {
      const d = Math.abs(topY - refY);
      if (d <= bestDiff) { best = topY; bestDiff = d; }
    }
    return best;
  }

  function isCarPoseClear(wx, wz, y, pad = 1.0) {
    // Proíbe pisar fora da faixa, cruzar faixa amarela/branca (3) ou subir no meio-fio/calçada (2/0)
    if (getRoadCellAt(wx, wz) !== 1) return false;
    const lp = Math.min(pad, 0.95);
    if (getRoadCellAt(wx + lp, wz) !== 1) return false;
    if (getRoadCellAt(wx - lp, wz) !== 1) return false;
    if (getRoadCellAt(wx, wz + lp) !== 1) return false;
    if (getRoadCellAt(wx, wz - lp) !== 1) return false;
    if (isSolidMapCell(wx, wz, y, 0.40)) return false;
    if (isSolidMapCell(wx + pad, wz, y, 0.40)) return false;
    if (isSolidMapCell(wx - pad, wz, y, 0.40)) return false;
    if (isSolidMapCell(wx, wz + pad, y, 0.40)) return false;
    if (isSolidMapCell(wx, wz - pad, y, 0.40)) return false;
    return true;
  }

  function canStepTraffic(gx, gy, curY, dirIdx, stepCells = 3, requireCore = true) {
    const d = TRAFFIC_DIRS[dirIdx];
    const minLv = requireCore ? 2 : 1;
    let runY = curY;
    for (let k = 1; k <= stepCells; k++) {
      const nx = gx + d.dx * k;
      const ny = gy + d.dy * k;
      if (getDriveableLevel(nx, ny) < minLv) return false;
      const wp = gridCellToWorld(nx, ny);
      const hy = getTrafficGroundY(wp.x, wp.z, runY);
      if (hy === null || Math.abs(hy - runY) > 0.65) return false;
      if (!isCarPoseClear(wp.x, wp.z, hy, 0.92)) return false;
      runY = hy;
    }
    return true;
  }

  function getLaneTargetPos(gx, gy, curY, dirIdx) {
    const c = gridCellToWorld(gx, gy);
    const baseH = getTrafficGroundY(c.x, c.z, curY) ?? curY;
    const d = TRAFFIC_DIRS[dirIdx];
    const rightDir = TRAFFIC_DIRS[(dirIdx + 2) % 8];
    const rx = -Math.cos(d.yaw);
    const rz = Math.sin(d.yaw);
    if (getDriveableLevel(gx + rightDir.dx * 2, gy + rightDir.dy * 2) >= 2) {
      for (const off of [1.30, 0.75]) {
        const tx = c.x + rx * off;
        const tz = c.z + rz * off;
        const th = getTrafficGroundY(tx, tz, baseH);
        if (th !== null && Math.abs(th - baseH) <= 0.35 && isCarPoseClear(tx, tz, th, 1.05)) {
          return { x: tx, y: th, z: tz };
        }
      }
    }
    return { x: c.x, y: baseH, z: c.z };
  }

  function pickBridgeTrafficSpawn(px, pz, minDist, maxDist) {
    const u = toUnifiedCoords(px, pz);
    if (u.x < BRIDGE_START_X - 180 || u.x > BRIDGE_END_X + 180 || Math.abs(u.z - BRIDGE_Z) > 220) return null;
    for (let t = 0; t < 18; t++) {
      const sign = Math.random() < 0.5 ? 1 : -1;
      const dist = minDist + Math.random() * Math.max(10, maxDist - minDist);
      let ux = u.x + sign * dist;
      if (ux < BRIDGE_START_X + 18 || ux > BRIDGE_END_X - 18) {
        ux = BRIDGE_START_X + 24 + Math.random() * (BRIDGE_END_X - BRIDGE_START_X - 48);
      }
      const bridgeDir = Math.random() < 0.5 ? 1 : -1;
      const laneOff = Math.random() < 0.5 ? 2.8 : 6.0;
      const uz = BRIDGE_Z + (bridgeDir > 0 ? laneOff : -laneOff);
      const wx = activeMapMode === 'ls' ? (ux - LS_HORIZON_OFFSET_X) : ux;
      const wz = activeMapMode === 'ls' ? (uz - LS_HORIZON_OFFSET_Z) : uz;
      const dPlayer = Math.hypot(wx - px, wz - pz);
      if (dPlayer < minDist * 0.7 || dPlayer > maxDist + 25) continue;
      const wy = getBridgeGroundY(wx, wz);
      if (wy === null) continue;
      let busy = false;
      for (const tc of trafficCars) {
        if (Math.hypot(tc.pos.x - wx, tc.pos.z - wz) < 18.0) { busy = true; break; }
      }
      for (const v of vehicles) {
        if (Math.hypot(v.pos.x - wx, v.pos.z - wz) < 13.0) { busy = true; break; }
      }
      if (busy) continue;
      const yaw = bridgeDir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      return {
        bridgeMode: true,
        bridgeDir,
        lsMode: activeMapMode === 'ls',
        gx: 0, gy: 0,
        nextGx: 0, nextGy: 0,
        dirIdx: bridgeDir > 0 ? 2 : 6,
        segStartX: wx, segStartZ: wz,
        segEndX: wx + bridgeDir * 40, segEndZ: wz,
        segLen: 40,
        x: wx, y: wy, z: wz, yaw
      };
    }
    return null;
  }

  function pickTrafficSpawnNear(px, pz, minDist, maxDist) {
    const uP = toUnifiedCoords(px, pz);
    const onBridgeNow = isOnBridge(px, pz);
    const nearBridgeNow = uP.x >= BRIDGE_START_X - 160 && uP.x <= BRIDGE_END_X + 160 && Math.abs(uP.z - BRIDGE_Z) <= 200;
    if (onBridgeNow || (nearBridgeNow && Math.random() < 0.55)) {
      const bsp = pickBridgeTrafficSpawn(px, pz, minDist, maxDist);
      if (bsp) return bsp;
    }
    if (activeMapMode === 'ls' && window.BrasilLosSantos && window.BrasilLosSantos.pickTrafficSpawn) {
      const refY = player && player.pos ? player.pos.y : null;
      const lsSp = window.BrasilLosSantos.pickTrafficSpawn(px, pz, minDist, Math.min(maxDist, 74), refY);
      if (!lsSp) return null;
      for (const tc of trafficCars) {
        if (Math.hypot(tc.pos.x - lsSp.x, tc.pos.z - lsSp.z) < 12.0) return null;
      }
      for (const v of vehicles) {
        if (Math.hypot(v.pos.x - lsSp.x, v.pos.z - lsSp.z) < 9.5) return null;
      }
      const fx = Math.sin(lsSp.yaw), fz = Math.cos(lsSp.yaw);
      return {
        lsMode: true,
        gx: 0, gy: 0,
        nextGx: 0, nextGy: 0,
        dirIdx: 0,
        segStartX: lsSp.x, segStartZ: lsSp.z,
        segEndX: lsSp.x + fx * 12, segEndZ: lsSp.z + fz * 12,
        segLen: 12,
        x: lsSp.x, y: lsSp.y, z: lsSp.z, yaw: lsSp.yaw
      };
    }
    if (roadCells.length === 0) return null;
    const stepCells = roadGridN >= 512 ? 4 : 1;
    for (let t = 0; t < 110; t++) {
      const cell = roadCells[Math.floor(Math.random() * roadCells.length)];
      const dist = Math.hypot(cell.wx - px, cell.wz - pz);
      if (dist < minDist || dist > maxDist) continue;
      const gyH = getTrafficGroundY(cell.wx, cell.wz, null);
      if (gyH === null || !isCarPoseClear(cell.wx, cell.wz, gyH, 1.1)) continue;
      // Prefere spawnar nas 4 direções cardinais da via (0, 2, 4, 6) com pista longa à frente
      const validDirs = [];
      for (let di = 0; di < 8; di += 2) {
        if (canStepTraffic(cell.gx, cell.gy, gyH, di, stepCells + 2, true)) validDirs.push(di);
      }
      if (validDirs.length === 0) {
        for (let di = 1; di < 8; di += 2) {
          if (canStepTraffic(cell.gx, cell.gy, gyH, di, stepCells + 2, true)) validDirs.push(di);
        }
      }
      if (validDirs.length === 0) continue;
      const dirIdx = validDirs[Math.floor(Math.random() * validDirs.length)];
      const d = TRAFFIC_DIRS[dirIdx];
      const nextGx = cell.gx + d.dx * stepCells;
      const nextGy = cell.gy + d.dy * stepCells;
      const startPos = getLaneTargetPos(cell.gx, cell.gy, gyH, dirIdx);
      const endPos = getLaneTargetPos(nextGx, nextGy, startPos.y, dirIdx);
      const segYaw = Math.atan2(endPos.x - startPos.x, endPos.z - startPos.z);
      let busy = false;
      for (const tc of trafficCars) {
        if (Math.hypot(tc.pos.x - startPos.x, tc.pos.z - startPos.z) < 18.0) { busy = true; break; }
      }
      for (const v of vehicles) {
        if (Math.hypot(v.pos.x - startPos.x, v.pos.z - startPos.z) < 12.0) { busy = true; break; }
      }
      if (busy) continue;
      return {
        gx: cell.gx, gy: cell.gy,
        nextGx, nextGy,
        dirIdx,
        segStartX: startPos.x, segStartZ: startPos.z,
        segEndX: endPos.x, segEndZ: endPos.z,
        segLen: Math.max(0.5, Math.hypot(endPos.x - startPos.x, endPos.z - startPos.z)),
        x: startPos.x, y: startPos.y, z: startPos.z, yaw: segYaw
      };
    }
    return null;
  }

  function setupTrafficSystem(px, pz) {
    if (trafficTemplates.length === 0 || (activeMapMode !== 'ls' && roadCells.length === 0)) return;
    const lightPool = trafficTemplates.filter((t) => !t.isHeavy);
    const heavyPool = trafficTemplates.filter((t) => t.isHeavy);
    const pool = lightPool.length >= 4 ? lightPool : trafficTemplates;
    const TARGET_TRAFFIC = isTvOrLowRam ? 10 : 16;
    for (let i = 0; i < TARGET_TRAFFIC; i++) {
      const sp = pickTrafficSpawnNear(px, pz, i < 8 ? 18 : 34, i < 8 ? 65 : 115);
      if (!sp) continue;
      const tpl = (i % 5 === 4 && heavyPool.length > 0)
        ? heavyPool[Math.floor(Math.random() * heavyPool.length)]
        : pool[i % pool.length];
      createTrafficCarFromTemplate(tpl, sp);
    }

    // Garotas do Job circulando pelas ruas (1 Lexus + 1 Mustang com LOD para manter +60 FPS)
    const jobCarConfigs = [
      { key: 'lexus_lc_500_wald' },
      { key: 'ford_mustang_gtd' }
    ];
    for (let j = 0; j < jobCarConfigs.length; j++) {
      const cfg = jobCarConfigs[j];
      const tplMesh = vehicleTemplates[cfg.key];
      if (!tplMesh) continue;
      const sp = pickTrafficSpawnNear(px, pz, 24 + j * 18, 85 + j * 15);
      if (!sp) continue;
      const mesh = tplMesh.clone(true);
      const wheels = [];
      mesh.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = false;
          o.receiveShadow = false;
        }
        if (['WheelFL', 'WheelFR', 'WheelRL', 'WheelRR'].includes(o.name)) wheels.push(o);
      });
      let driverMesh = null;
      const driverTpl = (j === 0 && npcDoaTemplate) ? npcDoaTemplate : (npcJobTemplate || npcDoaTemplate);
      if (driverTpl) {
        try {
          driverMesh = cloneSkinnedObject(driverTpl);
          const drvBones = {};
          const drvInitQ = {};
          driverMesh.traverse((o) => {
            if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; }
            if (o.isBone && o.name) {
              drvBones[o.name] = o;
              drvInitQ[o.name] = o.quaternion.clone();
            }
          });
          const drvState = {
            mesh: driverMesh,
            bones: drvBones,
            boneInitQ: drvInitQ,
            isDoa: Boolean(j === 0 && npcDoaTemplate),
            customRig: (driverTpl.userData && driverTpl.userData._cachedRigInit) ? driverTpl.userData._cachedRigInit : null
          };
          applyDriverPoseBlend(drvState, 1.0, 0, true);
          driverMesh.position.set(0.36, -0.26, -0.16);
          driverMesh.scale.setScalar(0.92);
          mesh.add(driverMesh);
        } catch (e) {}
      }
      mesh.position.set(sp.x, sp.y, sp.z);
      mesh.rotation.order = 'YXZ';
      mesh.rotation.y = sp.yaw;
      scene.add(mesh);
      trafficCars.push({
        mesh,
        driverMesh,
        wheels,
        type: cfg.key,
        pos: mesh.position,
        radius: 1.75,
        mass: 1.35,
        yaw: sp.yaw,
        speed: 7.5 + Math.random() * 2.5,
        maxSpeed: 11.2 + Math.random() * 2.5,
        gx: sp.gx,
        gy: sp.gy,
        nextGx: sp.nextGx,
        nextGy: sp.nextGy,
        dirIdx: sp.dirIdx,
        segStartX: sp.segStartX,
        segStartZ: sp.segStartZ,
        segEndX: sp.segEndX,
        segEndZ: sp.segEndZ,
        segLen: sp.segLen,
        segProgress: 0,
        turning: false,
        waitTimer: 0,
        physVel: new THREE.Vector3(),
        physVelY: 0,
        angVel: 0,
        knockTimer: 0,
        impactPitch: 0,
        impactRoll: 0,
        slopePitch: 0,
        hornCooldown: 0,
        isTraffic: true,
        isJobNpcCar: true
      });
    }
  }

  function updateTraffic(dt) {
    if (trafficCars.length === 0) return;
    const pFocus = player.inCar ? player.inCar.pos : player.pos;
    let nsRed = false, ewRed = false;
    for (const tl of trafficLights) {
      if (tl.axis === 'NS' && tl.state !== 'GREEN') nsRed = true;
      if (tl.axis === 'EW' && tl.state !== 'GREEN') ewRed = true;
    }

    const highFlying = Boolean(
      (player.inCar && player.inCar.isHelicopter && player.inCar.pos.y > 28) ||
      (window.BrasilAirplanes && window.BrasilAirplanes.getShuttleState && window.BrasilAirplanes.getShuttleState()?.aboard)
    );

    const _tAimZoom = (player.aiming && typeof window._gta5AimZoom === 'number') ? window._gta5AimZoom : 1;
    const _tOnRoof = !player.inCar && pFocus.y > 14.0;
    const carVisDist = _tAimZoom >= 8 ? 280 : ((_tAimZoom >= 4 || _tOnRoof) ? 225 : 145);

    for (const tc of trafficCars) {
      const distP = Math.hypot(tc.pos.x - pFocus.x, tc.pos.z - pFocus.z);
      tc.mesh.visible = tc.isJobNpcCar ? (distP < (_tOnRoof ? 165 : 75)) : (distP < carVisDist);
      if (tc.driverMesh) tc.driverMesh.visible = distP < (_tOnRoof ? 95 : 50);

      if (highFlying) continue;

      // Recicla quando longe para manter a cidade viva (em LS o localGrid tem raio 80m, recicla em >82m!)
      // Carros NPC explodidos NUNCA somem na cara do jogador por stuckTimer — só são limpos quando o jogador se afastar!
      const maxTrafficDist = activeMapMode === 'ls' ? 82 : 190;
      const shouldRecycleExploded = Boolean(tc.exploded && (distP > maxTrafficDist || ((tc.explodedAge || 0) > 45 && distP > 35)));
      const shouldRecycleNormal = !tc.exploded && (distP > maxTrafficDist || isOutsideIsland(tc.pos.x, tc.pos.z) || (activeMapMode === 'ls' && !tc.lsMode) || (activeMapMode === 'ls' && (tc.stuckTimer || 0) > 4.0));
      if (shouldRecycleExploded || shouldRecycleNormal) {
        const sp = pickTrafficSpawnNear(pFocus.x, pFocus.z, activeMapMode === 'ls' ? 18 : 45, activeMapMode === 'ls' ? 70 : 165);
        if (sp) {
          if (!tc.isJobNpcCar && trafficTemplates.length > 0 && (tc.exploded || (trafficTemplates.length > 5 && Math.random() < 0.65))) {
            const newTpl = trafficTemplates[Math.floor(Math.random() * trafficTemplates.length)];
            if (newTpl && newTpl.mesh && (tc.exploded || newTpl.name !== tc.name)) {
              if (tc.mesh && tc.mesh.parent) tc.mesh.parent.remove(tc.mesh);
              const nm = newTpl.mesh.clone(true);
              const nw = [];
              nm.traverse((o) => { if (o.name === 'TrafficWheel' || /^WHEEL_/i.test(o.name)) nw.push(o); });
              nm.rotation.order = 'YXZ';
              scene.add(nm);
              tc.mesh = nm;
              tc.pos = nm.position;
              tc.wheels = nw;
              tc.name = newTpl.name;
              tc.radius = newTpl.radius || 1.55;
              tc.mass = newTpl.isHeavy ? 2.5 : 1.15;
              tc.maxSpeed = newTpl.isHeavy ? (6.5 + Math.random() * 1.8) : (8.6 + Math.random() * 3.2);
              tc._detachParts = null;
              tc._deformMeshes = null;
            }
          }
          tc.exploded = false;
          tc.broken = false;
          tc.burning = false;
          tc.explodedAge = 0;
          tc.hp = 100;
          tc.rolloverActive = false;
          tc.roll = 0;
          tc.rolloverVel = 0;
          tc.blockedTimer = 0;
          tc.pos.set(sp.x, sp.y + (activeMapMode === 'ls' ? 0.22 : 0.08), sp.z);
          tc.lsMode = Boolean(sp.lsMode);
          tc.lsRoute = null;
          tc.lsWpIdx = 0;
          tc.bridgeMode = Boolean(sp.bridgeMode);
          tc.bridgeDir = sp.bridgeDir || 1;
          tc.gx = sp.gx; tc.gy = sp.gy;
          tc.nextGx = sp.nextGx; tc.nextGy = sp.nextGy;
          tc.dirIdx = sp.dirIdx;
          tc.segStartX = sp.segStartX; tc.segStartZ = sp.segStartZ;
          tc.segEndX = sp.segEndX; tc.segEndZ = sp.segEndZ;
          tc.segLen = sp.segLen; tc.segProgress = 0;
          tc.yaw = sp.yaw;
          tc.speed = tc.maxSpeed * 0.6;
          tc.turning = false;
          tc.waitTimer = 0;
          tc.stuckTimer = 0;
          tc.physVel.set(0, 0, 0);
          tc.physVelY = 0;
          tc.angVel = 0;
          tc.knockTimer = 0;
          tc.impactPitch = 0;
          tc.impactRoll = 0;
          tc.slopePitch = 0;
          if (tc.mesh) {
            tc.mesh.position.copy(tc.pos);
            tc.mesh.rotation.y = tc.yaw;
            tc.mesh.visible = true;
          }
        }
        continue;
      }

      if (tc.exploded) {
        // Carcaça explodida permanece no local (como no GTA V), com física de queda/repouso acima do asfalto e fumaça!
        tc.explodedAge = (tc.explodedAge || 0) + dt;
        tc.speed = 0;
        tc.stuckTimer = 0;
        tc.blockedTimer = 0;
        if (tc.physVel && tc.physVel.lengthSq() > 0.01) {
          tc.pos.x += tc.physVel.x * dt;
          tc.pos.z += tc.physVel.z * dt;
          tc.physVel.multiplyScalar(Math.max(0, 1 - dt * 3.5));
        }
        if (Math.abs(tc.angVel || 0) > 0.01) {
          tc.yaw += tc.angVel * dt;
          tc.angVel *= Math.max(0, 1 - dt * 3.2);
        }
        tc.velY = (tc.velY || 0) - 22.0 * dt;
        tc.pos.y += tc.velY * dt;
        const expGy = getGroundHeight(tc.pos.x, tc.pos.z, tc.pos.y);
        const expLift = tc.rolloverActive ? getRolloverGroundOffset(tc, tc.roll || 0) : 0;
        if (expGy !== null && tc.pos.y <= expGy + expLift) {
          tc.pos.y = expGy + expLift;
          if (tc.velY < -3.0) tc.velY = -tc.velY * 0.22;
          else tc.velY = 0;
          tc.grounded = true;
        } else {
          tc.grounded = false;
        }
        if (tc.mesh) {
          tc.mesh.rotation.order = 'YXZ';
          tc.mesh.rotation.y = tc.yaw;
          tc.mesh.rotation.z = tc.rolloverActive ? (tc.roll || 0) : 0;
        }
        if (tc.explodedAge < 22 && distP < 55 && Math.random() < dt * 3.2) {
          spawnSmoke(new THREE.Vector3(tc.pos.x, tc.pos.y + 0.75, tc.pos.z), new THREE.Vector3(0, 1.4, 0), { spread: 0.5, upVel: 1.8, life: 1.0 });
        }
        continue;
      }

      if (tc.hornCooldown > 0) tc.hornCooldown -= dt;

      // MODO FÍSICO LIVRE: carro aleatório foi empurrado/atingido — desliza, derrapa, gira (spin) e empurra outros (efeito dominó)!
      if (tc.knockTimer > 0 || (tc.physVel && tc.physVel.lengthSq() > 0.06)) {
        tc.knockTimer = Math.max(0, (tc.knockTimer || 0) - dt);

        // Atrito anisotrópico real dos pneus (rola mais fácil na frente/trás, derrapa forte de lado com fumaça!)
        const fX = Math.sin(tc.yaw), fZ = Math.cos(tc.yaw);
        const rX = fZ, rZ = -fX;
        const vFwd = tc.physVel.x * fX + tc.physVel.z * fZ;
        const vLat = tc.physVel.x * rX + tc.physVel.z * rZ;
        const newVFwd = vFwd * Math.max(0, 1 - dt * 1.9);
        const newVLat = vLat * Math.max(0, 1 - dt * 5.6);
        tc.physVel.x = fX * newVFwd + rX * newVLat;
        tc.physVel.z = fZ * newVFwd + rZ * newVLat;

        // Fumaça branca de pneu ao derrapar de lado após colisão
        if (Math.abs(vLat) > 3.2 && Math.random() < 0.45) {
          spawnSmoke(new THREE.Vector3(tc.pos.x, tc.pos.y + 0.25, tc.pos.z), tc.physVel);
        }

        // Integração linear + rotação angular real
        tc.pos.x += tc.physVel.x * dt;
        tc.pos.z += tc.physVel.z * dt;
        tc.yaw += (tc.angVel || 0) * dt;
        tc.angVel = (tc.angVel || 0) * Math.max(0, 1 - dt * 3.8);

        // Colisão do carro aleatório empurrado com prédios/muros (com deformação e faíscas!)
        const preWallSpd = tc.physVel.length();
        if (resolveMapWallCollision(tc.pos, tc.radius * 0.85, tc.physVel, 1.05)) {
          const wallKmh = preWallSpd * 3.6;
          if (wallKmh >= 14 && tc.mesh) {
            const wDir = tc.physVel.clone().normalize();
            const wHit = new THREE.Vector3(tc.pos.x - wDir.x * (tc.radius * 0.75), tc.pos.y + 0.65, tc.pos.z - wDir.z * (tc.radius * 0.75));
            spawnCrashSparksAndDebris(wHit, wDir, wallKmh);
            deformVehicleMesh(tc, wHit, wDir, wallKmh);
            applyUniversalVehicleDamage(tc, wallKmh, 1.0, false);
          }
          tc.physVel.multiplyScalar(0.55);
          tc.angVel *= 0.6;
        }

        // Efeito dominó: carro aleatório empurrado colide, empurra e DEFORMA outros carros aleatórios!
        for (const other of trafficCars) {
          if (other === tc || Math.abs(other.pos.y - tc.pos.y) > 2.6) continue;
          const odx = other.pos.x - tc.pos.x;
          const odz = other.pos.z - tc.pos.z;
          if (odx * odx + odz * odz > 180.0) continue;
          const tcExt = getVehicleOBBExtents(tc);
          const oExt = getVehicleOBBExtents(other);
          const obb = resolveVehicleOBB(tc.pos.x, tc.pos.z, tc.yaw || 0, tcExt.hw, tcExt.hl, other.pos.x, other.pos.z, other.yaw || 0, oExt.hw, oExt.hl);
          if (obb) {
            const onx = obb.nx, onz = obb.nz, pen = obb.pen;
            tc.pos.x -= onx * pen * 0.45; tc.pos.z -= onz * pen * 0.45;
            other.pos.x += onx * pen * 0.55; other.pos.z += onz * pen * 0.55;
            const oVx = other.knockTimer > 0 ? other.physVel.x : Math.sin(other.yaw) * other.speed;
            const oVz = other.knockTimer > 0 ? other.physVel.z : Math.cos(other.yaw) * other.speed;
            const rVn = (tc.physVel.x - oVx) * onx + (tc.physVel.z - oVz) * onz;
            if (rVn > 0.5) {
              const invA = 1 / (tc.mass || 1.15), invB = 1 / (other.mass || 1.15);
              const jj = (1.18 * rVn) / (invA + invB);
              if (other.knockTimer <= 0) other.physVel.set(oVx, 0, oVz);
              tc.physVel.x -= onx * jj * invA * 0.85;
              tc.physVel.z -= onz * jj * invA * 0.85;
              other.physVel.x += onx * jj * invB * 1.10;
              other.physVel.z += onz * jj * invB * 1.10;
              other.angVel = (other.angVel || 0) + (onx * Math.cos(other.yaw) - onz * Math.sin(other.yaw)) * rVn * 0.18;
              other.knockTimer = Math.max(other.knockTimer || 0, 1.5);
              other.waitTimer = 0;
              if (rVn > 3.2) {
                const domKmh = rVn * 3.6;
                const cPos = new THREE.Vector3(obb.cx, tc.pos.y + 0.65, obb.cz);
                const pushA = new THREE.Vector3(-onx, 0.2, -onz).normalize();
                const pushB = new THREE.Vector3(onx, 0.2, onz).normalize();
                spawnCrashSparksAndDebris(cPos, pushA, domKmh);
                if (tc.mesh) deformVehicleMesh(tc, cPos, pushA, domKmh);
                if (other.mesh) deformVehicleMesh(other, cPos, pushB, domKmh);
                applyUniversalVehicleDamage(tc, domKmh, (other.mass || 1.15) / (tc.mass || 1.15), false);
                applyUniversalVehicleDamage(other, domKmh, (tc.mass || 1.15) / (other.mass || 1.15), false);
              }
            }
          }
        }

        // Chão sólido realista: o carro atingido SEMPRE acompanha o asfalto e NUNCA entra debaixo do solo!
        const refGroundY = Number.isFinite(tc._lastSafeGroundY) ? tc._lastSafeGroundY : tc.pos.y;
        const kGy = getWalkableGround(tc.pos.x, tc.pos.z, refGroundY + 1.5, 4.0) ?? getGroundHeight(tc.pos.x, tc.pos.z);
        const tcPad = activeMapMode === 'ls' ? 0.22 : 0.08;
        if (kGy !== null && Number.isFinite(kGy) && Math.abs(kGy - refGroundY) < 4.5) {
          tc._lastSafeGroundY = kGy;
          tc.pos.y += ((kGy + tcPad) - tc.pos.y) * Math.min(1, dt * 22);
          if (tc.pos.y < kGy + tcPad - 0.02) tc.pos.y = kGy + tcPad;
          tc.physVelY = 0;
        } else {
          // Sem amostra válida (borda/calçada): segura no nível do asfalto anterior — nunca afunda!
          tc.pos.y = refGroundY + tcPad;
          tc.physVelY = 0;
        }

        // Inclinação suave de rampa + amortecimento realista de suspensão (sem rolar/capotar bugado!)
        const fhT = getWalkableGround(tc.pos.x + fX * 1.35, tc.pos.z + fZ * 1.35, tc.pos.y + 0.8, 2.0) ?? tc.pos.y;
        const rhT = getWalkableGround(tc.pos.x - fX * 1.35, tc.pos.z - fZ * 1.35, tc.pos.y + 0.8, 2.0) ?? tc.pos.y;
        const targetSp = Math.max(-0.26, Math.min(0.26, -Math.atan2(fhT - rhT, 2.7)));
        tc.slopePitch = (tc.slopePitch || 0) + (targetSp - (tc.slopePitch || 0)) * Math.min(1, dt * 10);
        tc.impactPitch = Math.max(-0.08, Math.min(0.08, (tc.impactPitch || 0) * Math.max(0, 1 - dt * 8.0)));
        tc.impactRoll = Math.max(-0.10, Math.min(0.10, (tc.impactRoll || 0) * Math.max(0, 1 - dt * 8.0)));

        tc.mesh.rotation.order = 'YXZ';
        tc.mesh.rotation.set(tc.slopePitch + tc.impactPitch, tc.yaw, tc.impactRoll);
        if (tc.mesh.visible && Math.abs(newVFwd) > 0.2) {
          const wSpin = newVFwd * dt * 2.5;
          for (const w of tc.wheels) w.rotation.x = (w.rotation.x + wSpin) % (Math.PI * 2);
        }

        // Quando desacelerou quase por completo e acabou o knockTimer, retoma a IA na ponte ou na rua mais próxima
        if (tc.knockTimer <= 0 && tc.physVel.lengthSq() < 0.25 && Math.abs(tc.angVel || 0) < 0.25) {
          tc.physVel.set(0, 0, 0);
          tc.angVel = 0;
          tc.speed = 0;
          if (isOnBridge(tc.pos.x, tc.pos.z)) {
            tc.bridgeMode = true;
            const uPos = toUnifiedCoords(tc.pos.x, tc.pos.z);
            tc.bridgeDir = uPos.z >= BRIDGE_Z ? 1 : -1;
            tc.yaw = tc.bridgeDir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
          } else if (colMeta && roadGrid) {
            tc.bridgeMode = false;
            const N = roadGridN;
            const worldW = colMeta.W * colMeta.step, worldH = colMeta.H * colMeta.step;
            const gx0 = Math.max(4, Math.min(N - 5, Math.floor(((tc.pos.x - colMeta.minX) / worldW) * N)));
            const gy0 = Math.max(4, Math.min(N - 5, Math.floor((1.0 - (-tc.pos.z - colMeta.minY) / worldH) * N)));
            const [rgx, rgy] = snapNodeToNearestRoad(gx0, gy0, N, 18);
            tc.gx = rgx; tc.gy = rgy;
            tc.nextGx = rgx; tc.nextGy = rgy;
          } else if (activeMapMode === 'ls') {
            tc.bridgeMode = false;
            tc._lsCor = null;
            tc.lsProbeTimer = 0;
            tc.lsTargetYaw = NaN;
            tc.overtakeTimer = 0;
            tc.overtakeOffset = 0;
          }
          tc.segStartX = tc.pos.x; tc.segStartZ = tc.pos.z;
          tc.segEndX = tc.pos.x; tc.segEndZ = tc.pos.z;
          tc.segLen = 0.5; tc.segProgress = 0.5;
          tc.waitTimer = 0.4;
        }
        continue;
      }

      if (tc.waitTimer > 0) {
        tc.waitTimer -= dt;
        tc.speed *= Math.max(0, 1 - dt * 6);
        continue;
      }

      const fwdX = Math.sin(tc.yaw);
      const fwdZ = Math.cos(tc.yaw);
      let shouldBrake = false;
      let hardStop = false;
      let stoppedByLight = false;

      // Só para no semáforo se estiver VERMELHO (em traffic_lights.json, axis='EW' aponta para vias NS e 'NS' para vias EW)
      let lsCor = null;
      if (activeMapMode === 'ls' && !tc.bridgeMode && window.BrasilLosSantos && window.BrasilLosSantos.probeRoadCorridor) {
        const ls = window.BrasilLosSantos;
        tc.lsProbeTimer = (tc.lsProbeTimer || 0) - dt;
        if (tc.lsProbeTimer <= 0 || !tc._lsCor) {
          tc._lsCor = ls.probeRoadCorridor(tc.pos.x, tc.pos.z, tc.yaw, tc.pos.y);
          tc.lsProbeTimer = 0.22 + Math.random() * 0.08;
        }
        lsCor = tc._lsCor;
        if (lsCor && !lsCor.isIntersection && lsCor.aheadIntersection) {
          // Ciclo sincronizado de semáforos reais em Los Santos (34s: 14s verde, 3s amarelo, 17s vermelho, alternando NS x EW)
          const lsCycleT = (performance.now() * 0.001) % 34.0;
          const lsNsGreen = lsCycleT < 14.0;
          const lsEwGreen = lsCycleT >= 17.0 && lsCycleT < 31.0;
          const isAxisNS = Math.abs(Math.cos(tc.yaw)) >= Math.abs(Math.sin(tc.yaw));
          const signalGreen = isAxisNS ? lsNsGreen : lsEwGreen;
          if (!signalGreen) {
            shouldBrake = true;
            hardStop = true;
            stoppedByLight = true;
          }
        }
      } else {
        for (const tl of trafficLights) {
          if (tl.state !== 'RED') continue;
          const aligned = (tl.axis === 'EW') ? (Math.abs(fwdZ) > 0.42) : (Math.abs(fwdX) > 0.42);
          if (!aligned) continue;
          const cdx = tl.x - tc.pos.x;
          const cdz = tl.z - tc.pos.z;
          const proj = cdx * fwdX + cdz * fwdZ;
          const lat = Math.abs(-cdx * fwdZ + cdz * fwdX);
          if (proj > 2.2 && proj < 20.0 && lat < 9.5 && Math.abs((tl.y || tc.pos.y) - tc.pos.y) < 4.5) {
            shouldBrake = true;
            stoppedByLight = true;
            if (proj < 10.5) hardStop = true;
            break;
          }
        }
      }

      if (!shouldBrake) {
        for (const other of trafficCars) {
          if (other === tc) continue;
          if (Math.abs(other.pos.y - tc.pos.y) > 2.8) continue;
          const odx = other.pos.x - tc.pos.x;
          const odz = other.pos.z - tc.pos.z;
          const proj = odx * fwdX + odz * fwdZ;
          const lat = Math.abs(-odx * fwdZ + odz * fwdX);
          if (proj > 0 && proj < tc.radius + other.radius + 5.8 && lat < 2.4) {
            shouldBrake = true;
            if (proj < tc.radius + other.radius + 2.4) hardStop = true;
            break;
          }
        }
      }
      if (!shouldBrake) {
        for (const v of vehicles) {
          if (Math.abs(v.pos.y - tc.pos.y) > 2.8) continue;
          const vdx = v.pos.x - tc.pos.x;
          const vdz = v.pos.z - tc.pos.z;
          const proj = vdx * fwdX + vdz * fwdZ;
          const lat = Math.abs(-vdx * fwdZ + vdz * fwdX);
          if (proj > 0 && proj < tc.radius + 6.5 && lat < 2.7) {
            shouldBrake = true;
            if (proj < tc.radius + 3.2) hardStop = true;
            if (v === player.inCar && (tc.hornCooldown || 0) <= 0 && distP < 42) {
              tc.hornCooldown = 2.4;
              if (window.BrasilAudio && window.BrasilAudio.playHornBurst) {
                window.BrasilAudio.playHornBurst(0.28, 0.20, 0.88 + Math.random() * 0.24);
              }
            }
            break;
          }
        }
      }
      if (!shouldBrake && !player.inCar && Math.abs(player.pos.y - tc.pos.y) < 2.8) {
        const pdx = player.pos.x - tc.pos.x;
        const pdz = player.pos.z - tc.pos.z;
        const proj = pdx * fwdX + pdz * fwdZ;
        const lat = Math.abs(-pdx * fwdZ + pdz * fwdX);
        if (proj > 0 && proj < tc.radius + 5.2 && lat < 2.3) {
          shouldBrake = true;
          hardStop = true;
          if ((tc.hornCooldown || 0) <= 0 && distP < 36) {
            tc.hornCooldown = 2.2;
            if (window.BrasilAudio && window.BrasilAudio.playHornBurst) {
              window.BrasilAudio.playHornBurst(0.25, 0.24, 0.94 + Math.random() * 0.22);
            }
          }
        }
      }
      if (!shouldBrake) {
        for (const n of npcs) {
          if (n.dead || Math.abs(n.pos.y - tc.pos.y) > 2.8) continue;
          const ndx = n.pos.x - tc.pos.x;
          const ndz = n.pos.z - tc.pos.z;
          const proj = ndx * fwdX + ndz * fwdZ;
          const lat = Math.abs(-ndx * fwdZ + ndz * fwdX);
          if (proj > 0 && proj < tc.radius + 4.4 && lat < 2.0) { shouldBrake = true; break; }
        }
      }

      // 4. CEDER PASSAGEM PARA VIATURA LSPD COM SIRENE (gta5_police3 em velocidade!)
      let yieldingForPolice = false;
      if (player.inCar && player.inCar.type === 'gta5_police3' && Math.abs(player.inCar.speed || 0) > 4.5 && distP < 44) {
        const pCar = player.inCar;
        const pFwdX = Math.sin(pCar.yaw) * (pCar.forwardSign || 1);
        const pFwdZ = Math.cos(pCar.yaw) * (pCar.forwardSign || 1);
        const toTcX = tc.pos.x - pCar.pos.x;
        const toTcZ = tc.pos.z - pCar.pos.z;
        const ahead = toTcX * pFwdX + toTcZ * pFwdZ;
        const sideD = Math.abs(-toTcX * pFwdZ + toTcZ * pFwdX);
        if (ahead > -2 && ahead < 42 && sideD < 8.5) {
          yieldingForPolice = true;
          tc.yieldOffset = THREE.MathUtils.lerp(tc.yieldOffset || 0, 2.5, Math.min(1, dt * 3.5));
          shouldBrake = true;
        }
      }
      if (!yieldingForPolice && tc.yieldOffset) {
        tc.yieldOffset = THREE.MathUtils.lerp(tc.yieldOffset, 0, Math.min(1, dt * 2.2));
        if (Math.abs(tc.yieldOffset) < 0.05) tc.yieldOffset = 0;
      }

      // 3. REGRAS ESTRITAS DE FAIXA EM LOS SANTOS (sem jogar carro na contramão!) + Anti-Deadlock limpo
      if (activeMapMode === 'ls') {
        tc.overtakeTimer = 0;
        tc.overtakeOffset = 0;
        if (!stoppedByLight && !yieldingForPolice && (shouldBrake || hardStop) && tc.speed < 0.8) {
          tc.blockedTimer = (tc.blockedTimer || 0) + dt;
          // Se ficou preso em deadlock > 7.5s fora de semáforo, recicla suavemente para manter o trânsito fluindo limpo!
          if (tc.blockedTimer > 7.5 && distP > 14) {
            tc.blockedTimer = 0;
            tc.pos.x = 99999; // força reciclagem limpa na próxima avenida
            continue;
          }
        } else {
          tc.blockedTimer = Math.max(0, (tc.blockedTimer || 0) - dt * 2.0);
        }
      } else {
        const overtakeWaitThreshold = 1.85;
        if (!stoppedByLight && !yieldingForPolice && (shouldBrake || hardStop) && tc.speed < 1.2) {
          tc.blockedTimer = (tc.blockedTimer || 0) + dt;
          if (tc.blockedTimer > overtakeWaitThreshold && !(tc.overtakeTimer > 0)) {
            tc.overtakeTimer = 3.0;
            tc.overtakeSide = 1;
            tc.blockedTimer = 0;
          }
        } else if (!shouldBrake) {
          tc.blockedTimer = Math.max(0, (tc.blockedTimer || 0) - dt * 2);
        }
        if ((tc.overtakeTimer || 0) > 0) {
          tc.overtakeTimer = Math.max(0, tc.overtakeTimer - dt);
          const wantOff = tc.overtakeTimer > 0.75 ? (tc.overtakeSide || 1) * 2.4 : 0;
          tc.overtakeOffset = THREE.MathUtils.lerp(tc.overtakeOffset || 0, wantOff, Math.min(1, dt * 3.0));
        } else if (tc.overtakeOffset) {
          tc.overtakeOffset = THREE.MathUtils.lerp(tc.overtakeOffset, 0, Math.min(1, dt * 2.5));
          if (Math.abs(tc.overtakeOffset) < 0.04) tc.overtakeOffset = 0;
        }
      }

      const overtakingNow = (tc.overtakeTimer || 0) > 0.75 && !stoppedByLight && !yieldingForPolice;
      const cruiseSpeed = yieldingForPolice ? 2.2 : (tc.turning ? Math.min(tc.maxSpeed, 4.8) : (overtakingNow ? tc.maxSpeed * 1.15 : tc.maxSpeed));
      const targetSpd = shouldBrake ? (yieldingForPolice ? 1.5 : 0) : cruiseSpeed;
      if (hardStop) {
        tc.speed = Math.max(0, tc.speed - 28 * dt);
      } else {
        tc.speed += (targetSpd - tc.speed) * Math.min(1, dt * (shouldBrake ? 10.0 : 2.8));
      }

      if (tc.bridgeMode) {
        const dir = tc.bridgeDir || 1;
        const targetYaw = dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        let dyaw = targetYaw - tc.yaw;
        while (dyaw > Math.PI) dyaw -= Math.PI * 2;
        while (dyaw < -Math.PI) dyaw += Math.PI * 2;
        tc.yaw += dyaw * Math.min(1, dt * 6.0);
        tc.pos.x += dir * tc.speed * dt;
        const laneZ = (activeMapMode === 'ls' ? BRIDGE_Z - LS_HORIZON_OFFSET_Z : BRIDGE_Z) + (dir > 0 ? 4.6 : -4.6);
        tc.pos.z += (laneZ - tc.pos.z) * Math.min(1, dt * 4.0);
        const by = getBridgeGroundY(tc.pos.x, tc.pos.z);
        if (by !== null) tc.pos.y = by + 0.08;
        const uCur = toUnifiedCoords(tc.pos.x, tc.pos.z);
        if ((dir < 0 && uCur.x <= BRIDGE_START_X + 6) || (dir > 0 && uCur.x >= BRIDGE_END_X - 6)) {
          tc.bridgeMode = false;
          tc.lsMode = (activeMapMode === 'ls');
          if (activeMapMode === 'lc' && colMeta && roadGrid) {
            const N = roadGridN;
            const worldW = colMeta.W * colMeta.step, worldH = colMeta.H * colMeta.step;
            const gx0 = Math.max(4, Math.min(N - 5, Math.floor(((tc.pos.x - colMeta.minX) / worldW) * N)));
            const gy0 = Math.max(4, Math.min(N - 5, Math.floor((1.0 - (-tc.pos.z - colMeta.minY) / worldH) * N)));
            const [rgx, rgy] = snapNodeToNearestRoad(gx0, gy0, N, 18);
            tc.gx = rgx; tc.gy = rgy;
            tc.nextGx = rgx; tc.nextGy = rgy;
          } else if (activeMapMode === 'ls') {
            tc.bridgeMode = false;
            tc._lsCor = null;
            tc.lsProbeTimer = 0;
            tc.lsTargetYaw = NaN;
            tc.overtakeTimer = 0;
            tc.overtakeOffset = 0;
          }
          tc.segStartX = tc.pos.x; tc.segStartZ = tc.pos.z;
          tc.segEndX = tc.pos.x; tc.segEndZ = tc.pos.z;
          tc.segLen = 0.5; tc.segProgress = 0.5;
        }
        const fX = Math.sin(tc.yaw), fZ = Math.cos(tc.yaw);
        const fhB = getBridgeGroundY(tc.pos.x + fX * 1.35, tc.pos.z + fZ * 1.35) ?? tc.pos.y;
        const rhB = getBridgeGroundY(tc.pos.x - fX * 1.35, tc.pos.z - fZ * 1.35) ?? tc.pos.y;
        const targetSp = Math.max(-0.35, Math.min(0.35, -Math.atan2(fhB - rhB, 2.7)));
        tc.slopePitch = (tc.slopePitch || 0) + (targetSp - (tc.slopePitch || 0)) * Math.min(1, dt * 10);
        tc.mesh.position.copy(tc.pos);
        tc.mesh.rotation.order = 'YXZ';
        tc.mesh.rotation.set(tc.slopePitch || 0, tc.yaw, 0);
        if (tc.mesh.visible && tc.speed > 0.2) {
          const wSpin = tc.speed * dt * 2.5;
          for (const w of tc.wheels) w.rotation.x = (w.rotation.x + wSpin) % (Math.PI * 2);
        }
        continue;
      }

      if (activeMapMode === 'ls' && window.BrasilLosSantos && window.BrasilLosSantos.probeRoadCorridor) {
        const ls = window.BrasilLosSantos;
        const cor = lsCor;
        const checkLsRoad = ls.isRoadPoseClear || ls.isRoadSurface;

        if (!cor) {
          // Saiu do asfalto (calçada/fora do grid): não anda por todo lado — freia e recicla para uma rua real!
          tc.speed *= Math.max(0, 1 - dt * 8);
          tc.stuckTimer = (tc.stuckTimer || 0) + dt * 2.5;
        } else if (stoppedByLight) {
          // 1. SEMÁFORO VERMELHO/AMARELO EM LOS SANTOS: espera antes do cruzamento sem contar travamento!
          tc.speed = Math.max(0, tc.speed - 22 * dt);
          tc.stuckTimer = 0;
        } else {
          // 2. CONVERSÃO LIMPA DE 90° SOMENTE EM CRUZAMENTO REAL (após trecho reto, igual LC) OU FIM DE RUA + RETORNO EM BECO!
          if (cor.isIntersection && !tc._inCrossNow) {
            tc._inCrossNow = true;
            // Em cruzamento: após rodar trecho reto, 68% segue reto (se houver pista) e 32% dobra 90° para via transversal real
            const canTurnHere = (tc.straightSteps || 0) >= 3;
            if (cor.fwd < 10.0 || (canTurnHere && Math.random() < 0.32)) {
              const cands = [tc.yaw + Math.PI * 0.5, tc.yaw - Math.PI * 0.5];
              if (Math.random() < 0.5) cands.reverse();
              for (const cyaw of cands) {
                const cc = ls.probeRoadCorridor(tc.pos.x, tc.pos.z, cyaw, tc.pos.y);
                if (cc && cc.fwd >= 14.0) {
                  tc.lsTargetYaw = cyaw;
                  tc.straightSteps = 0;
                  break;
                }
              }
            }
          } else if (!cor.isIntersection) {
            tc._inCrossNow = false;
            if (tc.speed > 2.0) tc.straightSteps = (tc.straightSteps || 0) + dt;
            if (cor.fwd < 6.5) {
              // Fim de rua / curva fechada: procura continuação real de asfalto (±20°, ±90°, ou retorno 180° em beco sem saída!)
              const turnCands = [tc.yaw + 0.35, tc.yaw - 0.35, tc.yaw + Math.PI * 0.5, tc.yaw - Math.PI * 0.5, tc.yaw + Math.PI];
              let foundTurn = false;
              for (const cyaw of turnCands) {
                const cc = ls.probeRoadCorridor(tc.pos.x, tc.pos.z, cyaw, tc.pos.y);
                if (cc && cc.fwd >= 10.0) {
                  tc.lsTargetYaw = cyaw;
                  tc.straightSteps = 0;
                  foundTurn = true;
                  break;
                }
              }
              if (!foundTurn) {
                tc.speed *= 0.4;
                tc.stuckTimer = (tc.stuckTimer || 0) + dt * 2.2;
              }
            }
          }

          if (Number.isFinite(tc.lsTargetYaw)) {
            let yDiff = tc.lsTargetYaw - tc.yaw;
            while (yDiff > Math.PI) yDiff -= Math.PI * 2;
            while (yDiff < -Math.PI) yDiff += Math.PI * 2;
            tc.turning = Math.abs(yDiff) > 0.25;
            tc.yaw += yDiff * Math.min(1, dt * 4.8);
            if (Math.abs(yDiff) < 0.04) {
              tc.yaw = tc.lsTargetYaw;
              tc.lsTargetYaw = NaN;
              tc.turning = false;
            }
          }

          // 3. MÃO DIREITA FIXA NA FAIXA (puxa suavemente para ~2.2m do meio-fio direito — suspenso durante ultrapassagem!)
          const fxLs = Math.sin(tc.yaw);
          const fzLs = Math.cos(tc.yaw);
          const rxLs = -fzLs;
          const rzLs = fxLs;
          let latStep = 0;
          if (!cor.isIntersection && cor.width >= 5.5 && !tc.turning && !overtakingNow) {
            const baseTargetRight = Math.min(2.6, Math.max(1.8, cor.width * 0.26));
            // Se estiver cedendo passagem para viatura com sirene, encosta mais no meio-fio direito
            const targetRight = yieldingForPolice ? Math.max(1.35, baseTargetRight - 0.85) : baseTargetRight;
            const errRight = cor.right - targetRight; // >0 = muito à esquerda, puxa pra direita
            latStep = Math.max(-1.6, Math.min(1.6, errRight * 0.9)) * dt;
          }

          const stepM = Math.max(0, tc.speed) * dt;
          const nextTx = tc.pos.x + fxLs * stepM + rxLs * latStep;
          const nextTz = tc.pos.z + fzLs * stepM + rzLs * latStep;
          const roadH = checkLsRoad(nextTx, nextTz, tc.pos.y, 0.88);
          if (roadH !== null) {
            tc.pos.x = nextTx;
            tc.pos.z = nextTz;
            tc.pos.y += ((roadH + 0.22) - tc.pos.y) * Math.min(1, dt * 14);
            tc.stuckTimer = Math.max(0, (tc.stuckTimer || 0) - dt * 2.5);
          } else {
            // Fallback: tenta avançar reto sem o deslocamento lateral antes de frear
            const straightTx = tc.pos.x + fxLs * stepM;
            const straightTz = tc.pos.z + fzLs * stepM;
            const straightH = ls.isRoadSurface(straightTx, straightTz, tc.pos.y);
            if (straightH !== null) {
              tc.pos.x = straightTx;
              tc.pos.z = straightTz;
              tc.pos.y += ((straightH + 0.22) - tc.pos.y) * Math.min(1, dt * 14);
            } else {
              tc.speed *= 0.45;
              tc.lsProbeTimer = 0;
              tc.stuckTimer = (tc.stuckTimer || 0) + dt * 2.0;
            }
          }
        }
        // Mantém segStart/segEnd alinhados com o movimento real da faixa
        const fSegX = Math.sin(tc.yaw), fSegZ = Math.cos(tc.yaw);
        tc.segStartX = tc.pos.x;
        tc.segStartZ = tc.pos.z;
        tc.segEndX = tc.pos.x + fSegX * 12;
        tc.segEndZ = tc.pos.z + fSegZ * 12;

        if (distP < 70 && resolveMapWallCollision(tc.pos, tc.radius * 0.72, null, 0.38)) {
          tc.lsProbeTimer = 0;
          tc.speed *= 0.4;
          tc.stuckTimer = (tc.stuckTimer || 0) + dt * 1.5;
        }
      } else {
        const stepCells = roadGridN >= 512 ? 3 : 1;
        tc.segProgress += tc.speed * dt;
        if (tc.segProgress >= tc.segLen) {
          tc.gx = tc.nextGx;
          tc.gy = tc.nextGy;
          const straight = tc.dirIdx;
          const diagR = (tc.dirIdx + 1) % 8;
          const diagL = (tc.dirIdx + 7) % 8;
          const right = (tc.dirIdx + 2) % 8;
          const left = (tc.dirIdx + 6) % 8;

          const chooseNextDir = (requireCore) => {
            const canS = canStepTraffic(tc.gx, tc.gy, tc.pos.y, straight, stepCells, requireCore);
            // Só permite virar no cruzamento real (rua transversal com >= 9 células ~15m livres!) após rodar reto
            const crossCheck = stepCells * 3;
            if (canS) {
              tc.straightSteps = (tc.straightSteps || 0) + 1;
              if (tc.straightSteps >= 5) {
                const crossDirs = [];
                if (canStepTraffic(tc.gx, tc.gy, tc.pos.y, right, crossCheck, requireCore)) crossDirs.push(right);
                if (canStepTraffic(tc.gx, tc.gy, tc.pos.y, left, crossCheck, requireCore)) crossDirs.push(left);
                if (crossDirs.length > 0 && Math.random() < 0.32) {
                  tc.straightSteps = 0;
                  return crossDirs[Math.floor(Math.random() * crossDirs.length)];
                }
              }
              return straight;
            }
            // Quando a rua à frente termina ou curva, exige pista longa (>= 2 passos) na nova direção
            tc.straightSteps = 0;
            const longTurn = stepCells * 2;
            const sharp = [];
            if (canStepTraffic(tc.gx, tc.gy, tc.pos.y, right, longTurn, requireCore)) sharp.push(right);
            if (canStepTraffic(tc.gx, tc.gy, tc.pos.y, left, longTurn, requireCore)) sharp.push(left);
            if (sharp.length > 0) return sharp[Math.floor(Math.random() * sharp.length)];
            const soft = [];
            if (canStepTraffic(tc.gx, tc.gy, tc.pos.y, diagR, stepCells, requireCore)) soft.push(diagR);
            if (canStepTraffic(tc.gx, tc.gy, tc.pos.y, diagL, stepCells, requireCore)) soft.push(diagL);
            if (soft.length > 0) return soft[0];
            if (canStepTraffic(tc.gx, tc.gy, tc.pos.y, right, stepCells, requireCore)) return right;
            if (canStepTraffic(tc.gx, tc.gy, tc.pos.y, left, stepCells, requireCore)) return left;
            return -1;
          };

          let chosenDir = chooseNextDir(true);
          if (chosenDir < 0) chosenDir = chooseNextDir(false);
          if (chosenDir < 0) {
            // Nunca para à toa: se chegou num beco/fim de pista, faz retorno para manter movimento contínuo
            const uTurn = (tc.dirIdx + 4) % 8;
            if (canStepTraffic(tc.gx, tc.gy, tc.pos.y, uTurn, stepCells, false)) {
              chosenDir = uTurn;
            } else {
              for (let dTry = 0; dTry < 8; dTry++) {
                if (canStepTraffic(tc.gx, tc.gy, tc.pos.y, dTry, 1, false)) { chosenDir = dTry; break; }
              }
            }
          }
          if (chosenDir < 0) {
            if (distP > 115) tc.pos.x = 99999;
            else tc.dirIdx = (tc.dirIdx + 4) % 8;
            continue;
          }

          tc.turning = (chosenDir !== tc.dirIdx);
          tc.dirIdx = chosenDir;
          const nd = TRAFFIC_DIRS[chosenDir];
          tc.nextGx = tc.gx + nd.dx * stepCells;
          tc.nextGy = tc.gy + nd.dy * stepCells;
          tc.segStartX = tc.pos.x;
          tc.segStartZ = tc.pos.z;
          const nextLane = getLaneTargetPos(tc.nextGx, tc.nextGy, tc.pos.y, chosenDir);
          tc.segEndX = nextLane.x;
          tc.segEndZ = nextLane.z;
          tc.segLen = Math.max(0.5, Math.hypot(tc.segEndX - tc.segStartX, tc.segEndZ - tc.segStartZ));
          tc.segProgress = 0;
        }

        const prevTx = tc.pos.x, prevTz = tc.pos.z;
        const u = Math.min(1, tc.segProgress / tc.segLen);
        const nextTx = tc.segStartX + (tc.segEndX - tc.segStartX) * u;
        const nextTz = tc.segStartZ + (tc.segEndZ - tc.segStartZ) * u;
        if (getRoadCellAt(nextTx, nextTz) === 1) {
          tc.pos.x = nextTx;
          tc.pos.z = nextTz;
        } else {
          tc.pos.x = prevTx;
          tc.pos.z = prevTz;
          tc.segProgress = tc.segLen;
          tc.speed *= 0.3;
        }
        if (distP < 70) {
          if (resolveMapWallCollision(tc.pos, tc.radius * 0.78, null, 0.42)) {
            // Não puxa o carro de volta contra a mureta; realinha o segmento a partir da posição limpa
            tc.segStartX = tc.pos.x;
            tc.segStartZ = tc.pos.z;
            tc.segProgress = tc.segLen;
            tc.speed *= 0.35;
          }
        }
        const gy = getTrafficGroundY(tc.pos.x, tc.pos.z, tc.pos.y);
        if (gy !== null) {
          tc.pos.y += ((gy + 0.08) - tc.pos.y) * Math.min(1, dt * 14);
        }
      }

      const segDx = tc.segEndX - tc.segStartX;
      const segDz = tc.segEndZ - tc.segStartZ;
      if (segDx * segDx + segDz * segDz > 0.04) {
        const segYaw = Math.atan2(segDx, segDz);
        let yDiff = segYaw - tc.yaw;
        while (yDiff > Math.PI) yDiff -= Math.PI * 2;
        while (yDiff < -Math.PI) yDiff += Math.PI * 2;
        tc.yaw += yDiff * Math.min(1, dt * 9.5);
      }

      for (const other of trafficCars) {
        if (other === tc || Math.abs(other.pos.y - tc.pos.y) > 2.5) continue;
        const odx = tc.pos.x - other.pos.x;
        const odz = tc.pos.z - other.pos.z;
        const od = Math.hypot(odx, odz);
        const minSep = tc.radius + other.radius + 0.35;
        if (od > 0.01 && od < minSep) {
          const push = (minSep - od) * 0.45;
          const px2 = tc.pos.x + (odx / od) * push;
          const pz2 = tc.pos.z + (odz / od) * push;
          // Nunca empurra o carro para cima da calçada ou escada!
          const onRoad = (activeMapMode === 'ls' && window.BrasilLosSantos)
            ? ((window.BrasilLosSantos.isRoadPoseClear || window.BrasilLosSantos.isRoadSurface)(px2, pz2, tc.pos.y, 0.85) !== null)
            : (getRoadCellAt(px2, pz2) === 1);
          if (onRoad) {
            tc.pos.x = px2;
            tc.pos.z = pz2;
          } else {
            tc.speed = 0;
          }
        }
      }

      if (!stoppedByLight && tc.speed < 0.35) {
        tc.stuckTimer = (tc.stuckTimer || 0) + dt;
        // Nunca faz carro desaparecer perto ou visível para o jogador; só recicla se estiver bem longe (>115m)
        if (tc.stuckTimer > 5.0 && distP > 115) {
          tc.stuckTimer = 0;
          tc.pos.x = 99999;
          continue;
        }
      } else {
        tc.stuckTimer = 0;
      }

      // Inclinação suave de rampa + esterço real das rodas dianteiras + luz de freio dinâmica + desvio lateral!
      const fX0 = Math.sin(tc.yaw), fZ0 = Math.cos(tc.yaw);
      const rX0 = fZ0, rZ0 = -fX0;
      const latShift = (tc.overtakeOffset || 0) + (tc.yieldOffset || 0);
      const prevLat = tc._appliedLat || 0;
      const dLat = latShift - prevLat;
      if (Math.abs(dLat) > 0.001) {
        const candX = tc.pos.x + rX0 * dLat;
        const candZ = tc.pos.z + rZ0 * dLat;
        const latOk = (activeMapMode === 'ls' && window.BrasilLosSantos)
          ? ((window.BrasilLosSantos.isRoadPoseClear || window.BrasilLosSantos.isRoadSurface)(candX, candZ, tc.pos.y, 0.85) !== null)
          : (getRoadCellAt(candX, candZ) === 1);
        if (latOk) {
          tc.pos.x = candX;
          tc.pos.z = candZ;
          tc._appliedLat = latShift;
        }
      }

      const prevYaw0 = tc._prevYaw !== undefined ? tc._prevYaw : tc.yaw;
      let yawDelta0 = tc.yaw - prevYaw0;
      while (yawDelta0 > Math.PI) yawDelta0 -= Math.PI * 2;
      while (yawDelta0 < -Math.PI) yawDelta0 += Math.PI * 2;
      tc._prevYaw = tc.yaw;
      const wantSteer = Math.max(-0.46, Math.min(0.46, (yawDelta0 / Math.max(0.01, dt)) * 0.35 + dLat * 2.2));
      tc.steerAngle = (tc.steerAngle || 0) + (wantSteer - (tc.steerAngle || 0)) * Math.min(1, dt * 10);
      const curveRoll = -tc.steerAngle * Math.min(1, tc.speed / 12) * 0.085;

      const fh0 = getWalkableGround(tc.pos.x + fX0 * 1.35, tc.pos.z + fZ0 * 1.35, tc.pos.y, 1.2) ?? tc.pos.y;
      const rh0 = getWalkableGround(tc.pos.x - fX0 * 1.35, tc.pos.z - fZ0 * 1.35, tc.pos.y, 1.2) ?? tc.pos.y;
      const tSlope0 = Math.max(-0.4, Math.min(0.4, -Math.atan2(fh0 - rh0, 2.7)));
      tc.slopePitch = (tc.slopePitch || 0) + (tSlope0 - (tc.slopePitch || 0)) * Math.min(1, dt * 8);
      tc.impactPitch = (tc.impactPitch || 0) * Math.max(0, 1 - dt * 6);
      tc.impactRoll = (tc.impactRoll || 0) * Math.max(0, 1 - dt * 6);
      tc.mesh.position.copy(tc.pos);
      tc.mesh.rotation.order = 'YXZ';
      tc.mesh.rotation.set(tc.slopePitch + tc.impactPitch, tc.yaw, tc.impactRoll + curveRoll);

      // Luz de freio vermelha dinâmica na traseira do carro NPC
      if (!tc._brakeLights && tc.mesh) {
        const bMat = new THREE.MeshBasicMaterial({ color: 0xff1111 });
        const bGeo = new THREE.BoxGeometry(0.32, 0.14, 0.08);
        const bL = new THREE.Mesh(bGeo, bMat);
        bL.position.set(0.62, 0.68, -(tc.length || 4.5) * 0.47);
        const bR = new THREE.Mesh(bGeo, bMat);
        bR.position.set(-0.62, 0.68, -(tc.length || 4.5) * 0.47);
        const bGrp = new THREE.Group();
        bGrp.add(bL, bR);
        bGrp.visible = false;
        tc.mesh.add(bGrp);
        tc._brakeLights = bGrp;
      }
      if (tc._brakeLights) {
        tc._brakeLights.visible = Boolean(tc.mesh.visible && (shouldBrake || hardStop));
      }

      if (tc.mesh.visible) {
        const wSpin = tc.speed > 0.15 ? (tc.speed * dt * 2.95) : 0;
        for (const w of tc.wheels) {
          if (wSpin) w.rotation.x = (w.rotation.x + wSpin) % (Math.PI * 2);
          if (/FL|FR|LF|RF/i.test(w.name || '')) {
            w.rotation.y = tc.steerAngle;
          }
        }
      }
    }
  }

  let gpsRecalcTimer = 0;
  function updateDelivery(dt) {
    if (gpsRoute.active) {
      if (gpsRoute.beacon) gpsRoute.beacon.rotation.y += dt * 2.0;
      const gp = (typeof shuttleSt !== 'undefined' && shuttleSt && shuttleSt.aboard && shuttleSt.pos)
        ? shuttleSt.pos
        : (player.inCar ? player.inCar.pos : player.pos);
      if (isPlayerInAircraft()) {
        if (gpsRoute.waypoints.length) gpsRoute.waypoints = [];
        gpsRecalcTimer = 0.75; // recalcula imediatamente ao sair da aeronave
      } else {
        gpsRecalcTimer += dt;
        if (gpsRecalcTimer > 0.75 || gpsRoute.waypoints.length < 2) {
          gpsRecalcTimer = 0;
          gpsRoute.waypoints = computeGpsRoute(gp.x, gp.z, gpsRoute.target.x, gpsRoute.target.z, gp.y, gpsRoute.target.y);
        }
      }
      if (Math.hypot(gp.x - gpsRoute.target.x, gp.z - gpsRoute.target.z) < 5.5) {
        clearGpsDestination();
        showToast('📍 Você chegou ao seu destino GPS!');
        AudioFX.coin();
      }
    }

    if (!delivery.active) return;
    delivery.beacon.rotation.y += dt * 1.8;
    const p = player.inCar ? player.inCar.pos : player.pos;
    const dist = Math.hypot(p.x - delivery.targetPos.x, p.z - delivery.targetPos.z);
    if (dist < 4.5) {
      delivery.active = false;
      delivery.beacon.visible = false;
      ui.missionBanner.classList.add('hidden');
      save.cash += delivery.reward;
      save.deliveries += 1;
      persistSave();
      refreshMoneyUI();
      AudioFX.coin();
      vibrate(80);
      showToast(`✅ Entrega concluída! +R$ ${delivery.reward}`, 3500);
    }
  }

  const swatUnits = [];
  let swatAlerted = false;
  let swatSirenPhase = 0;
  let swatSurroundTimer = 0;

  const bustAnim = {
    active: false,
    phase: 'approach',
    timer: 0,
    unit: null,
    startPos: new THREE.Vector3(),
    endPos: new THREE.Vector3()
  };

  function setSwatUnitDoors(u, openRatio) {
    if (!u) return;
    u.doorOpen = openRatio;
    const ang = openRatio * 1.18;
    if (u.doorL) u.doorL.rotation.z = (u.doorLInitZ || 0) + ang;
    if (u.doorR) u.doorR.rotation.z = (u.doorRInitZ || 0) - ang;
  }

  function startSwatBustSequence(u) {
    if (bustAnim.active || !u) return;
    if (player.inCar) {
      player.inCar.driver = null;
      player.inCar = null;
      ui.carControls.classList.add('hidden');
      if (ui.heliControls) ui.heliControls.classList.add('hidden');
      if (ui.heliTelemetryBadge) ui.heliTelemetryBadge.classList.add('hidden');
      ui.footControls.classList.remove('hidden');
    }
    bustAnim.active = true;
    bustAnim.phase = 'approach';
    bustAnim.timer = 0;
    bustAnim.unit = u;
    bustAnim.startPos.copy(player.pos);
    u.speed = 0;
    swatSurroundTimer = 0;
    showToast('🚔🚨 PRESO PELA SWAT! Jogando no camburão...', 3800);
    if (AudioFX && AudioFX.beep) AudioFX.beep(520, 0.22, 'sawtooth', 0.12);
    vibrate([80, 40, 120]);
  }

  function updateSwatBustSequence(dt) {
    if (!bustAnim.active) return false;
    const u = bustAnim.unit;
    if (!u || !u.mesh) { bustAnim.active = false; return false; }

    bustAnim.timer += dt;
    swatSirenPhase += dt * 13.0;
    const blueOn = Math.sin(swatSirenPhase) > 0;
    if (u.sBlue) u.sBlue.visible = blueOn;
    if (u.sRed) u.sRed.visible = !blueOn;

    const fwdX = Math.sin(u.yaw);
    const fwdZ = Math.cos(u.yaw);

    if (bustAnim.phase === 'approach') {
      // Abre as portas do camburão enquanto o jogador é rendido
      const k = Math.min(1, bustAnim.timer / 0.85);
      setSwatUnitDoors(u, k);
      if (player.mesh) {
        player.mesh.visible = true;
        player.mesh.position.copy(player.pos);
        player.mesh.rotation.y = u.yaw + Math.PI;
      }
      camera.position.set(u.pos.x + fwdZ * 7.2 - fwdX * 3.5, u.pos.y + 2.6, u.pos.z - fwdX * 7.2 - fwdZ * 3.5);
      camera.lookAt(player.pos.x, player.pos.y + 1.0, player.pos.z);

      if (bustAnim.timer >= 1.1) {
        bustAnim.phase = 'throw_in';
        bustAnim.timer = 0;
        bustAnim.startPos.copy(player.pos);
        bustAnim.endPos.set(u.pos.x + fwdX * 0.2, u.pos.y + 0.85, u.pos.z + fwdZ * 0.2);
      }
      return true;
    }

    if (bustAnim.phase === 'throw_in') {
      // Jogador é arremessado/embarcado no camburão pelas portas abertas
      setSwatUnitDoors(u, 1.0);
      const t = Math.min(1, bustAnim.timer / 1.05);
      const ease = t * t * (3 - 2 * t);
      player.pos.lerpVectors(bustAnim.startPos, bustAnim.endPos, ease);
      player.pos.y += Math.sin(t * Math.PI) * 0.55;
      if (player.mesh) {
        player.mesh.visible = t < 0.88;
        player.mesh.position.copy(player.pos);
        player.mesh.rotation.x = Math.sin(t * Math.PI) * 0.45;
      }
      camera.position.set(u.pos.x + fwdZ * 6.8 - fwdX * 4.0, u.pos.y + 2.5, u.pos.z - fwdX * 6.8 - fwdZ * 4.0);
      camera.lookAt(u.pos.x, u.pos.y + 1.1, u.pos.z);

      if (bustAnim.timer >= 1.15) {
        bustAnim.phase = 'close_drive';
        bustAnim.timer = 0;
        if (player.mesh) {
          player.mesh.visible = false;
          player.mesh.rotation.x = 0;
        }
        showToast('🔒 Portas fechadas! Levando você para a Delegacia...', 3200);
      }
      return true;
    }

    if (bustAnim.phase === 'close_drive') {
      // Fecha as portas e dirige até a Delegacia da cidade
      const stPos = (window.BrasilRPBridge && window.BrasilRPBridge.policeStationPos) || { x: -162.0, y: 0, z: -172.0 };
      const closeK = Math.max(0, 1.0 - bustAnim.timer / 0.55);
      setSwatUnitDoors(u, closeK);

      if (bustAnim.timer > 0.5) {
        const dx = stPos.x - u.pos.x;
        const dz = stPos.z - u.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 6.5) {
          const tYaw = Math.atan2(dx, dz);
          let dY = tYaw - u.yaw;
          while (dY > Math.PI) dY -= Math.PI * 2;
          while (dY < -Math.PI) dY += Math.PI * 2;
          u.yaw += Math.max(-2.6 * dt, Math.min(2.6 * dt, dY));
          u.speed = Math.min(22.0, u.speed + 16.0 * dt);
          u.pos.x += Math.sin(u.yaw) * u.speed * dt;
          u.pos.z += Math.cos(u.yaw) * u.speed * dt;
          const gy = getWalkableGround(u.pos.x, u.pos.z, u.pos.y) ?? getGroundHeight(u.pos.x, u.pos.z);
          if (gy !== null && Math.abs(gy - u.pos.y) < 4.5) u.pos.y = gy;
          u.mesh.rotation.y = u.yaw;
        }
        // Após 3.2s de trajeto cinematográfico, chega à porta da Delegacia
        if (bustAnim.timer >= 3.2 || dist <= 6.5) {
          const dropX = stPos.x + 3.2;
          const dropZ = stPos.z + 2.5;
          const dropY = getSafeGroundForSpawn(dropX, dropZ, stPos.y);
          u.pos.set(dropX, dropY, dropZ);
          u.yaw = Math.PI * 0.5;
          u.mesh.rotation.y = u.yaw;
          u.speed = 0;
          bustAnim.phase = 'arrive_open';
          bustAnim.timer = 0;
        }
      }

      player.pos.copy(u.pos);
      camera.position.set(u.pos.x - Math.sin(u.yaw) * 8.5 + 3.5, u.pos.y + 3.4, u.pos.z - Math.cos(u.yaw) * 8.5 + 3.5);
      camera.lookAt(u.pos.x, u.pos.y + 1.1, u.pos.z);
      return true;
    }

    if (bustAnim.phase === 'arrive_open') {
      // Abre as portas na Delegacia, solta o jogador na porta e encerra a ocorrência
      const stPos = (window.BrasilRPBridge && window.BrasilRPBridge.policeStationPos) || { x: -162.0, y: 0, z: -172.0 };
      const openK = Math.min(1, bustAnim.timer / 0.55);
      setSwatUnitDoors(u, openK);
      const exitX = stPos.x + 0.6;
      const exitZ = stPos.z + 1.8;
      const exitY = getSafeGroundForSpawn(exitX, exitZ, stPos.y);
      player.pos.set(exitX, exitY, exitZ);
      if (player.mesh) {
        player.mesh.visible = true;
        player.mesh.position.copy(player.pos);
        player.mesh.rotation.set(0, 0, 0);
      }
      camera.position.set(exitX + 4.5, exitY + 2.6, exitZ + 5.5);
      camera.lookAt(exitX, exitY + 1.0, exitZ);

      if (bustAnim.timer >= 1.55) {
        setSwatUnitDoors(u, 0.0);
        bustAnim.active = false;
        player.wanted = 0;
        player.wantedTimer = 0;
        player.hp = 100;
        ui.hpFill.style.width = '100%';
        const bail = Math.min(save.cash || 0, 250);
        if (bail > 0) { save.cash -= bail; persistSave(); refreshMoneyUI(); }
        showToast(bail > 0 ? `🏛️ Liberado na Delegacia! Fiança: R$ ${bail}` : '🏛️ Entregue na Delegacia! Ficha limpa.', 4200);
        swatUnits.forEach((su) => { if (su.mesh && su.mesh.parent) su.mesh.parent.remove(su.mesh); });
        swatUnits.length = 0;
        swatAlerted = false;
      }
      return true;
    }

    return true;
  }

  function updateSwatPatrol(dt) {
    if (gameMode !== 'playing' || (!window._swatVehicleTemplate && !window._createGta5PoliceChaser)) return;
    if (bustAnim.active) {
      updateSwatBustSequence(dt);
      return;
    }
    if ((player.wanted || 0) < 1) {
      swatSurroundTimer = 0;
      if (swatUnits.length > 0) {
        swatUnits.forEach((u) => { if (u.mesh && u.mesh.parent) u.mesh.parent.remove(u.mesh); });
        swatUnits.length = 0;
      }
      swatAlerted = false;
      return;
    }

    const wantUnits = (player.wanted >= 3) ? 2 : 1;
    if (!swatAlerted) {
      swatAlerted = true;
      showToast(player.wanted >= 4 ? '🚔🚨 SWAT & LSPD A CAMINHO!' : '🚓 Viaturas LSPD despachadas para sua posição!', 3800);
    }

    const focus = player.inCar ? player.inCar.pos : player.pos;
    // Viaturas vêm de LONGE (95m–130m) pelas ruas como no GTA V — nunca surgem do nada na sua frente!
    while (swatUnits.length < wantUnits) {
      const ang0 = Math.random() * Math.PI * 2;
      let sx = focus.x + Math.cos(ang0) * 112;
      let sz = focus.z + Math.sin(ang0) * 112;
      for (let att = 0; att < 24; att++) {
        const ang = Math.random() * Math.PI * 2;
        const r = 95 + Math.random() * 38;
        const tx = focus.x + Math.cos(ang) * r;
        const tz = focus.z + Math.sin(ang) * r;
        if (activeMapMode === 'ls' && window.BrasilLosSantos && window.BrasilLosSantos.findDriveablePointNear) {
          const rp = window.BrasilLosSantos.findDriveablePointNear(tx, tz, focus.y, 18);
          if (rp && Math.hypot(rp.x - focus.x, rp.z - focus.z) >= 85) { sx = rp.x; sz = rp.z; break; }
        } else if (getRoadCellAt(tx, tz) >= 1 && !isWaterAt(tx, tz)) {
          sx = tx; sz = tz; break;
        }
      }
      const sy = getSafeGroundForSpawn(sx, sz, focus.y);
      let mesh, sBlue = null, sRed = null, doorL = null, doorR = null;
      if (window._createGta5PoliceChaser) {
        const built = window._createGta5PoliceChaser(player.wanted >= 3);
        mesh = built.grp; sBlue = built.lightB; sRed = built.lightR;
      } else {
        mesh = cloneSkinnedObject(window._swatVehicleTemplate);
        mesh.traverse((o) => {
          if (o.name === 'SwatSirenBlue') sBlue = o;
          if (o.name === 'SwatSirenRed') sRed = o;
          if (o.isBone && o.name === 'puerta_01') doorL = o;
          if (o.isBone && o.name === 'puerta1_03') doorR = o;
        });
      }
      mesh.position.set(sx, sy, sz);
      scene.add(mesh);
      swatUnits.push({
        mesh,
        pos: mesh.position,
        yaw: Math.atan2(focus.x - sx, focus.z - sz),
        speed: 14,
        sBlue,
        sRed,
        doorL,
        doorR,
        doorLInitZ: doorL ? doorL.rotation.z : 0,
        doorRInitZ: doorR ? doorR.rotation.z : 0,
        doorOpen: 0,
        hitCooldown: 0,
        deployedCops: false
      });
    }

    swatSirenPhase += dt * 11.0;
    const blueOn = Math.sin(swatSirenPhase) > 0;
    let anyClose = false;

    for (let i = 0; i < swatUnits.length; i++) {
      const u = swatUnits[i];
      if (u.sBlue) u.sBlue.visible = blueOn;
      if (u.sRed) u.sRed.visible = !blueOn;

      const dx = focus.x - u.pos.x;
      const dz = focus.z - u.pos.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 185) {
        const ang = Math.random() * Math.PI * 2;
        const rx = focus.x + Math.cos(ang) * 65;
        const rz = focus.z + Math.sin(ang) * 65;
        u.pos.set(rx, getSafeGroundForSpawn(rx, rz, focus.y), rz);
        continue;
      }

      const targetYaw = Math.atan2(dx, dz);
      let dYaw = targetYaw - u.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      u.yaw += Math.max(-2.1 * dt, Math.min(2.1 * dt, dYaw));

      const targetSpd = dist > 20.0 ? 17.5 : (dist > 14.0 ? 6.5 : 0.0);
      u.speed += (targetSpd - u.speed) * Math.min(1, dt * 2.8);

      // Quando a viatura chega perto (< 22m), desembarca um policial armado (Mixamo v3) da porta da viatura!
      if (!u.deployedCops && dist < 22.0) {
        u.deployedCops = true;
        const copPool = citizenTemplates.concat(gangTemplates).filter((t) => t && t.userData && t.userData.isCopNpc);
        if (copPool.length > 0 && npcs.length < 48) {
          const sideX = Math.cos(u.yaw) * 2.1;
          const sideZ = -Math.sin(u.yaw) * 2.1;
          const cpx = u.pos.x + sideX;
          const cpz = u.pos.z + sideZ;
          const cpy = getWalkableGround(cpx, cpz, u.pos.y) ?? u.pos.y;
          const copTpl = copPool[Math.floor(Math.random() * copPool.length)];
          const deployed = spawnNpc(copTpl, cpx, cpy, cpz, false);
          if (deployed) {
            deployed.isCopNpc = true;
            deployed.hostileToPlayer = true;
            deployed.weaponEquipped = true;
            deployed.weaponCat = 'Pistola';
            npcs.push(deployed);
          }
        }
      }

      u.pos.x += Math.sin(u.yaw) * u.speed * dt;
      u.pos.z += Math.cos(u.yaw) * u.speed * dt;
      if (resolveMapWallCollision(u.pos, 1.85)) {
        u.yaw += 0.95;
        u.speed *= 0.55;
      }
      const gy = getWalkableGround(u.pos.x, u.pos.z, u.pos.y) ?? getGroundHeight(u.pos.x, u.pos.z);
      if (gy !== null && Math.abs(gy - u.pos.y) < 3.5) u.pos.y = gy;
      u.mesh.rotation.y = u.yaw;

      if (u.hitCooldown > 0) u.hitCooldown -= dt;
      // Policiais / SWAT ATIRAM de verdade à distância (até 32m), pausados durante câmera lenta/cinemáticas!
      if (dist < 32.0 && u.hitCooldown <= 0 && (player.wanted || 0) >= 2 && !isPlayerSlowMoProtected()) {
        u.hitCooldown = 0.95 + Math.random() * 0.55;
        const shotOrigin = new THREE.Vector3(u.pos.x, u.pos.y + 1.35, u.pos.z);
        const shotTarget = new THREE.Vector3(
          focus.x + (Math.random() - 0.5) * 0.9,
          focus.y + (player.inCar ? 0.95 : 1.15),
          focus.z + (Math.random() - 0.5) * 0.9
        );
        if (window.BrasilGTA5Audio && window.BrasilGTA5Audio.playSfx) {
          window.BrasilGTA5Audio.playSfx('gunshot', 0.55, 0.95 + Math.random() * 0.12);
        }
        const tGeo = new THREE.BufferGeometry().setFromPoints([shotOrigin, shotTarget]);
        const tMat = new THREE.LineBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.9 });
        const tLine = new THREE.Line(tGeo, tMat);
        scene.add(tLine);
        setTimeout(() => { scene.remove(tLine); tGeo.dispose(); tMat.dispose(); }, 95);

        if (player.inCar) {
          const sDir = shotTarget.clone().sub(shotOrigin).normalize();
          applyBulletDamageToVehicle(player.inCar, shotTarget, sDir, 18, null);
        } else {
          const hitChance = player.inCover ? 0.25 : 0.68;
          if (!player.rollInvuln && Math.random() < hitChance) {
            const copDmg = player.inCover ? 3 : 10;
            player.hp = Math.max(0, player.hp - copDmg);
            ui.hpFill.style.width = player.hp + '%';
            vibrate(35);
            if (player.hp <= 0) {
              respawnAtHospital('Baleado pela Polícia!');
              return;
            }
          }
        }
      }
      if (dist < 5.2 && (!player.inCar || Math.abs(player.inCar.speed || 0) < 1.5)) {
        anyClose = true;
        if (swatSurroundTimer >= 3.2) {
          startSwatBustSequence(u);
          return;
        }
      }
    }
    if (anyClose) swatSurroundTimer += dt;
    else swatSurroundTimer = Math.max(0, swatSurroundTimer - dt * 0.5);
  }

  function updateWanted(dt) {
    if (player.wanted > 0) {
      player.wantedTimer -= dt;
      if (player.wantedTimer <= 0) { player.wanted = Math.max(0, player.wanted - 1); player.wantedTimer = 15; }
    }
    ui.wantedStars.textContent = '★'.repeat(player.wanted) + '☆'.repeat(5 - player.wanted);
    try { updateSwatPatrol(dt); } catch (e) {}
  }

  const camFollow = new THREE.Vector3();
  let camFollowInit = false;
  let camBaseFov = null;

  function updateCamera(dt) {
    const shuttleStCam = (window.BrasilAirplanes && window.BrasilAirplanes.getShuttleState) ? window.BrasilAirplanes.getShuttleState() : null;
    if (shuttleStCam && shuttleStCam.aboard) {
      if (player.mesh) player.mesh.visible = false;
      const yaw = shuttleStCam.yaw + Math.PI + input.camYaw;
      const pitch = Math.max(-0.55, Math.min(0.85, input.camPitch || 0.22));
      const dist = 38.0;
      const horiz = Math.cos(pitch) * dist;
      const cx = shuttleStCam.pos.x + Math.sin(yaw) * horiz;
      const cy = shuttleStCam.pos.y + 4.0 + Math.sin(pitch) * dist;
      const cz = shuttleStCam.pos.z + Math.cos(yaw) * horiz;
      camera.position.set(cx, cy, cz);
      camera.lookAt(shuttleStCam.pos.x, shuttleStCam.pos.y + 1.5, shuttleStCam.pos.z);
      if (skyVisuals && skyVisuals.skyDome) {
        skyVisuals.skyDome.position.copy(camera.position);
        skyVisuals.cloudDome.position.copy(camera.position);
      }
      return;
    }
    if (camBaseFov === null) camBaseFov = camera.fov;
    // Controle unificado de FOV (elimina conflito entre wantFov e zoom de mira!)
    // Fórmula óptica exata: tan(fov/2) = tan(48°/2) / zoom => cada degrau (1x -> 2x -> 4x -> 8x) dobra EXATAMENTE 2.00x!
    // 1x: 48.00° | 2x: 25.10° (2.00x) | 4x: 12.70° (4.00x) | 8x: 6.37° (8.00x real / 11.66x vs visão livre 66°)
    const isFootAiming = Boolean(!player.inCar && player.aiming);
    const isSniperAim = isFootAiming && window.BrasilWeapons && window.BrasilWeapons.getEquippedId && window.BrasilWeapons.getEquippedId() === 'sniper_awp';
    const zoomLvl = isFootAiming ? (window._gta5AimZoom || (isSniperAim ? 4 : 1)) : 1;
    const useScopeView = isFootAiming && (isSniperAim || zoomLvl >= 4);
    let wantFov;
    if (isFootAiming) {
      const baseHalfTan = Math.tan((48 * Math.PI) / 360);
      wantFov = (2 * Math.atan(baseHalfTan / Math.max(1, zoomLvl))) * (180 / Math.PI);
    } else {
      let fovDelta = 0;
      if (player.inCar && !player.firstPersonCar) {
        const carKmh = Math.abs(player.inCar.speed || 0) * 3.6;
        fovDelta = Math.min(16.0, Math.max(0, (carKmh - 55) * 0.085));
      } else if (!player.inCar && !player.firstPersonFoot) {
        fovDelta = GTA.sprintFovBoost * (player.sprintBlend || 0);
        if ((player.weaponAimTimer || 0) > 0.1) fovDelta -= 6.5;
      }
      wantFov = camBaseFov + fovDelta;
    }
    const fovDiff = wantFov - camera.fov;
    if (Math.abs(fovDiff) > 0.02) {
      camera.fov += fovDiff * Math.min(1, dt * (isFootAiming ? 16 : 8));
      camera.updateProjectionMatrix();
    } else if (camera.fov !== wantFov) {
      camera.fov = wantFov;
      camera.updateProjectionMatrix();
    }
    if (player.inCar || player.firstPersonFoot) camFollowInit = false;

    const wantNear = (player.inCar && player.firstPersonCar) ? 0.05 : (!player.inCar && player.firstPersonFoot ? 0.12 : 0.28);
    if (Math.abs(camera.near - wantNear) > 0.01) {
      camera.near = wantNear;
      camera.updateProjectionMatrix();
    }
    if (!player.inCar && player.firstPersonFoot) {
      if (player.mesh) player.mesh.visible = false;
      const eye = new THREE.Vector3(player.pos.x, player.pos.y + 1.62, player.pos.z);
      const fpPitch = Math.max(-1.42, Math.min(1.42, (0.24 - input.camPitch) * 1.8));
      const cosP = Math.cos(fpPitch);
      // Em 3ª pessoa câmera fica em +sin(camYaw), +cos(camYaw) olhando para -sin(camYaw), -cos(camYaw)
      const lookDir = new THREE.Vector3(-Math.sin(input.camYaw) * cosP, Math.sin(fpPitch), -Math.cos(input.camYaw) * cosP);
      camera.position.copy(eye);
      camera.lookAt(eye.clone().add(lookDir.multiplyScalar(10)));
      return;
    } else if (!player.inCar && player.mesh) {
      player.mesh.visible = true;
    }
    if (player.inCar && player.firstPersonCar) {
      const car = player.inCar;
      if (car.isHelicopter) {
        const seat = (car.parts && car.parts.driverSeatOffset) ? car.parts.driverSeatOffset : { x: 0.44, y: 0.55, z: 3.76 };
        const localEye = new THREE.Vector3(seat.x, seat.y + 0.98, seat.z + 0.26).applyEuler(car.mesh.rotation).add(car.pos);
        const totalYaw = car.yaw + input.interiorYaw;
        const cosP = Math.cos(input.interiorPitch);
        const lookDir = new THREE.Vector3(
          Math.sin(totalYaw) * cosP,
          Math.sin(input.interiorPitch) - Math.sin(car.pitch || 0) * 0.65,
          Math.cos(totalYaw) * cosP
        );
        camera.position.copy(localEye);
        camera.lookAt(localEye.clone().add(lookDir.multiplyScalar(12)));
        return;
      }
      const fSign = car.forwardSign || -1;
      const eyeX = fSign > 0 ? 0.36 : -0.34;
      const eyeY = fSign > 0 ? 1.22 : 1.25;
      const eyeZ = fSign > 0 ? -0.02 : 0.04;
      const localEye = new THREE.Vector3(eyeX, eyeY, eyeZ).applyAxisAngle(new THREE.Vector3(0, 1, 0), car.yaw).add(car.pos);
      const totalYaw = car.yaw + (fSign > 0 ? 0 : Math.PI) + input.interiorYaw;
      const cosP = Math.cos(input.interiorPitch);
      const lookDir = new THREE.Vector3(
        Math.sin(totalYaw) * cosP,
        Math.sin(input.interiorPitch),
        Math.cos(totalYaw) * cosP
      );
      camera.position.copy(localEye);
      camera.lookAt(localEye.clone().add(lookDir.multiplyScalar(10)));
      return;
    }

    const realTarget = player.inCar ? player.inCar.pos : player.pos;
    if (!Number.isFinite(camFollow.x) || !Number.isFinite(camFollow.y) || !Number.isFinite(camFollow.z) || !camFollowInit || camFollow.distanceTo(realTarget) > 4.0) {
      if (Number.isFinite(realTarget.x) && Number.isFinite(realTarget.y) && Number.isFinite(realTarget.z)) {
        camFollow.copy(realTarget);
        camFollowInit = true;
      }
    } else if (player.inCar) {
      // No carro: trava X/Z diretamente no carro (ZERO judder/trepidação ao acelerar!) e suaviza apenas Y
      camFollow.x = realTarget.x;
      camFollow.z = realTarget.z;
      const ky = 1.0 - Math.exp(-12.0 * dt);
      camFollow.y += (realTarget.y - camFollow.y) * ky;
    } else {
      const kXZ = expFactor(GTA.camFollowRate, dt);
      const kY = expFactor(GTA.camFollowRateY, dt);
      camFollow.x += (realTarget.x - camFollow.x) * kXZ;
      camFollow.z += (realTarget.z - camFollow.z) * kXZ;
      camFollow.y += (realTarget.y - camFollow.y) * kY;
    }
    const target = camFollow;
    const isHeliCam = !!(player.inCar && player.inCar.isHelicopter);
    const baseDist = isHeliCam ? 13.5 : (player.inCar ? 6.2 : 3.7);
    const dist = Math.max(player.inCar ? 1.25 : 0.75, Math.min(24.0, baseDist + input.camZoomOffset));
    const closeT = player.inCar ? Math.max(0, Math.min(1, (3.8 - dist) / 2.55)) : 0;
    const height = isHeliCam ? (3.8 - closeT * 1.2) : (player.inCar ? (2.15 - closeT * 1.15) : (dist < 1.8 ? 1.62 : 1.78));

    if (camManualTimer > 0) camManualTimer -= dt;
    if (player.inCar && !player.carFreeCam360 && (isHeliCam || Math.abs(player.inCar.speed) > 0.8) && camTouchId === null && camManualTimer <= 0) {
      const fSign = player.inCar.forwardSign || -1;
      const desiredYaw = fSign > 0 ? (player.inCar.yaw + Math.PI) : player.inCar.yaw;
      let diff = desiredYaw - input.camYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const followRate = player.inCar.speed >= 0 ? 2.4 : 1.6;
      input.camYaw += diff * (1.0 - Math.exp(-followRate * dt));
    }

    // Câmera oficial Over-the-Shoulder (sobre o ombro direito) + Zoom óptico exato 1x / 2x / 4x / 8x ao mirar a pé — estilo GTA V!
    if (isFootAiming) {
      const aimDist = useScopeView ? 0.35 : (zoomLvl === 2 ? 1.25 : 1.72);
      const shoulderRight = useScopeView ? 0.0 : 0.56;
      const rightX = Math.cos(input.camYaw);
      const rightZ = -Math.sin(input.camYaw);
      const lookDirX = -Math.sin(input.camYaw) * Math.cos(input.camPitch);
      const lookDirY = -Math.sin(input.camPitch);
      const lookDirZ = -Math.cos(input.camYaw) * Math.cos(input.camPitch);
      const cx = target.x + rightX * shoulderRight - lookDirX * aimDist;
      const cy = target.y + (player.crouching ? 1.18 : 1.56) - lookDirY * aimDist * 0.55;
      const cz = target.z + rightZ * shoulderRight - lookDirZ * aimDist;
      camera.position.set(cx, cy, cz);
      if (camShakeTimer > 0) {
        const s = camShakePower * (camShakeTimer / 0.65);
        camera.position.x += (Math.random() - 0.5) * s;
        camera.position.y += (Math.random() - 0.5) * s;
        camera.position.z += (Math.random() - 0.5) * s;
      }
      camera.lookAt(cx + lookDirX * 45, cy + lookDirY * 45, cz + lookDirZ * 45);
      if (player.mesh) player.mesh.visible = !useScopeView;
    } else {
      if (!player.inCar && player.mesh && !player.firstPersonFoot) player.mesh.visible = true;
      let cx = target.x + Math.sin(input.camYaw) * Math.cos(input.camPitch) * dist;
      let cy = target.y + height + Math.sin(input.camPitch) * dist;
      let cz = target.z + Math.cos(input.camYaw) * Math.cos(input.camPitch) * dist;
      if (player.inCar && cy < target.y + 0.26) cy = target.y + 0.26;

      if (activeMapMode === 'ls' && window.BrasilLosSantos && !isHeliCam) {
        if (!player.inCar && window.BrasilLosSantos.getCeilingHeight) {
          const ceilY = window.BrasilLosSantos.getCeilingHeight(target.x, target.z, target.y);
          if (ceilY !== null && cy > ceilY - 0.32) cy = ceilY - 0.32;
        }
        if (window.BrasilLosSantos.raycastWallDist) {
          const frac = window.BrasilLosSantos.raycastWallDist(target.x, target.z, cx, cz, target.y);
          if (frac < 0.99) {
            cx = target.x + (cx - target.x) * frac;
            cz = target.z + (cz - target.z) * frac;
            if (!player.inCar) {
              cy = target.y + (height - (1 - frac) * 0.22) + Math.sin(input.camPitch) * (dist * frac);
            }
          }
        }
      }

      if (!player.inCar) {
        const camGy = getWalkableGround(cx, cz, target.y, 1.35);
        if (camGy !== null && cy < camGy + 0.35) cy = camGy + 0.35;
      }
      // Posicionamento direto sem lerp defasado em X/Z = 100% fluido e ZERO trepidação em qualquer velocidade!
      camera.position.set(cx, cy, cz);
      if (camShakeTimer > 0) {
        const s = camShakePower * (camShakeTimer / 0.65);
        camera.position.x += (Math.random() - 0.5) * s;
        camera.position.y += (Math.random() - 0.5) * s;
        camera.position.z += (Math.random() - 0.5) * s;
      }
      const upSkyLook = input.camPitch < -0.15 ? (-input.camPitch - 0.15) * 6.8 : 0;
      const lookY = (player.inCar ? (1.12 - closeT * 0.30) : 1.48) + upSkyLook;
      camera.lookAt(target.x, target.y + lookY, target.z);
    }
    if (skyVisuals && skyVisuals.skyDome) {
      skyVisuals.skyDome.position.copy(camera.position);
      skyVisuals.cloudDome.position.copy(camera.position);
      skyVisuals.cloudDome.rotation.y += dt * 0.0045;
      if (skyVisuals.sunSprite) {
        skyVisuals.sunSprite.position.copy(camera.position).addScaledVector(skyVisuals.sunDir, 190);
      }
      if (skyVisuals.moonSprite) {
        skyVisuals.moonSprite.position.copy(camera.position).addScaledVector(skyVisuals.sunDir, -190);
      }
    }

    // Efeito subaquático real: muda brilho, exposição e neblina quando a câmera mergulha na água
    const nowSec = performance.now() * 0.001;
    const camWaveY = getWaveHeightAt(camera.position.x, camera.position.z, nowSec);
    const camSubmerged = isWaterAt(camera.position.x, camera.position.z) && camera.position.y < camWaveY;
    if (camSubmerged !== isCameraUnderwater) {
      isCameraUnderwater = camSubmerged;
      const uwEl = el('underwaterFx');
      if (uwEl) uwEl.classList.toggle('hidden', !camSubmerged);
    }
    if (camSubmerged) {
      if (scene.fog) {
        scene.fog.color.setHex(0x0b5b7a);
        scene.fog.density = 0.032;
      }
      renderer.toneMappingExposure = 0.74;
    }
  }

  const MAP_STATIC_POIS = [
    { type: 'airport', x: -560.6, z: -317.5, label: 'Aeroporto' },
    { type: 'stadium', x: -52.3, z: -750.0, label: 'Estádio' }
  ];

  function drawMapPoiBadge(ctx, x, y, type, r, label) {
    let bg = '#00e676';
    let glyph = '•';
    if (type === 'airport') { bg = '#0284c7'; glyph = '✈️'; }
    else if (type === 'police_station') { bg = '#1d4ed8'; glyph = '👮'; }
    else if (type === 'hospital') { bg = '#dc2626'; glyph = '🏥'; }
    else if (type === 'workshop') { bg = '#ea580c'; glyph = '🔧'; }
    else if (type === 'shop') { bg = '#059669'; glyph = '🛒'; }
    else if (type === 'gunshop') { bg = '#334155'; glyph = '🔫'; }
    else if (type === 'clothes') { bg = '#7c3aed'; glyph = '👕'; }
    else if (type === 'barber') { bg = '#0891b2'; glyph = '💈'; }
    else if (type === 'nightclub') { bg = '#9333ea'; glyph = '🍸'; }
    else if (type === 'casino') { bg = '#ca8a04'; glyph = '🎰'; }
    else if (type === 'atm') { bg = '#16a34a'; glyph = '$'; }
    else if (type === 'job') { bg = '#db2777'; glyph = '👠'; }
    else if (type === 'mcdonalds') { bg = '#dc2626'; glyph = '🍔'; }
    else if (type === 'safehouse') { bg = '#d97706'; glyph = '🏠'; }
    else if (type === 'stadium') { bg = '#0891b2'; glyph = '🎡'; }

    ctx.save();
    ctx.fillStyle = bg;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.1, r * 0.18);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold ${Math.round(r * (glyph === '$' ? 1.35 : 1.15))}px sans-serif`;
    ctx.fillText(glyph, x, y + r * 0.05);

    if (label) {
      ctx.font = `bold ${Math.max(8, Math.round(r * 0.92))}px sans-serif`;
      ctx.strokeStyle = 'rgba(0,0,0,0.88)';
      ctx.lineWidth = Math.max(2, r * 0.25);
      ctx.strokeText(label, x, y + r * 1.55);
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(label, x, y + r * 1.55);
    }
    ctx.restore();
  }

  function drawMinimap() {
    const ctx = ui.minimap;
    const W = 128, H = 128, R = W / 2;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#0b1c30';
    ctx.fillRect(0, 0, W, H);

    const p = player.inCar ? player.inCar.pos : player.pos;
    const scale = 0.52;

    if (activeMapMode === 'ls' && window.BrasilLosSantos && window.BrasilLosSantos.drawMinimapBackground) {
      if (p.x < -1000 && mapAiReady && colMeta) {
        const lcSrc = mapAiCleanCanvas || mapAiImage;
        const worldW = colMeta.W * colMeta.step;
        const worldH = colMeta.H * colMeta.step;
        const iw = lcSrc.width;
        const ih = lcSrc.height;
        const lcPx = p.x + LS_HORIZON_OFFSET_X;
        const lcPz = p.z + LS_HORIZON_OFFSET_Z;
        const pImgX = ((lcPx - colMeta.minX) / worldW) * iw;
        const pImgY = ih - ((-lcPz - colMeta.minY) / worldH) * ih;
        const pxPerMeter = iw / worldW;
        const drawScale = scale / pxPerMeter;
        ctx.save();
        ctx.translate(R, R);
        ctx.rotate(input.camYaw);
        ctx.scale(drawScale, drawScale);
        ctx.drawImage(lcSrc, -pImgX, -pImgY);
        ctx.restore();
      }
      window.BrasilLosSantos.drawMinimapBackground(ctx, p.x, p.z, scale, R, input.camYaw);
    } else {
      if (p.x > 650 && window.BrasilLosSantos && window.BrasilLosSantos.drawMinimapBackground) {
        window.BrasilLosSantos.drawMinimapBackground(ctx, p.x - LS_HORIZON_OFFSET_X, p.z - LS_HORIZON_OFFSET_Z, scale, R, input.camYaw);
      }
      if (mapAiReady && colMeta) {
        const lcSrc = mapAiCleanCanvas || mapAiImage;
        const worldW = colMeta.W * colMeta.step;
        const worldH = colMeta.H * colMeta.step;
        const iw = lcSrc.width;
        const ih = lcSrc.height;
        const pImgX = ((p.x - colMeta.minX) / worldW) * iw;
        const pImgY = ih - ((-p.z - colMeta.minY) / worldH) * ih;
        const pxPerMeter = iw / worldW;
        const drawScale = scale / pxPerMeter;

        ctx.save();
        ctx.translate(R, R);
        // Frente da câmera = -(sin yaw, cos yaw) → gira +camYaw para a frente ficar sempre para cima
        ctx.rotate(input.camYaw);
        ctx.scale(drawScale, drawScale);
        ctx.drawImage(lcSrc, -pImgX, -pImgY);
        ctx.restore();
      }
    }

    const rotCos = Math.cos(input.camYaw);
    const rotSin = Math.sin(input.camYaw);
    function toMini(wx, wz) {
      const dx = (wx - p.x) * scale;
      const dz = (wz - p.z) * scale;
      return { x: R + dx * rotCos - dz * rotSin, y: R + dx * rotSin + dz * rotCos };
    }

    // Desenha a Ponte Golden Gate vista de satélite no minimapa circular
    {
      const bx0 = activeMapMode === 'ls' ? BRIDGE_START_X - LS_HORIZON_OFFSET_X : BRIDGE_START_X;
      const bx1 = activeMapMode === 'ls' ? BRIDGE_END_X - LS_HORIZON_OFFSET_X : BRIDGE_END_X;
      const bz = activeMapMode === 'ls' ? BRIDGE_Z - LS_HORIZON_OFFSET_Z : BRIDGE_Z;
      const pA = toMini(bx0, bz);
      const pB = toMini(bx1, bz);
      ctx.save();
      ctx.lineCap = 'butt';
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = Math.max(4, BRIDGE_HALF_W * 2 * scale);
      ctx.beginPath();
      ctx.moveTo(pA.x, pA.y);
      ctx.lineTo(pB.x, pB.y);
      ctx.stroke();
      ctx.strokeStyle = '#323842';
      ctx.lineWidth = Math.max(2.5, (BRIDGE_HALF_W * 2 - 2.2) * scale);
      ctx.beginPath();
      ctx.moveTo(pA.x, pA.y);
      ctx.lineTo(pB.x, pB.y);
      ctx.stroke();
      ctx.restore();
    }

    if (gpsRoute.active && !isPlayerInAircraft() && gpsRoute.waypoints.length > 1) {
      ctx.strokeStyle = '#d500f9';
      ctx.lineWidth = 3;
      ctx.beginPath();
      gpsRoute.waypoints.forEach((wp, idx) => {
        const pt = toMini(wp.x, wp.z);
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();
    }

    vehicles.forEach((v) => {
      const pt = toMini(v.pos.x, v.pos.z);
      ctx.fillStyle = v.type === 'ford_mustang_gtd' ? '#ff1744' : v.type === 'saveiro_brasil' ? '#00e676' : '#ffd43b';
      ctx.fillRect(pt.x - 2.5, pt.y - 2.5, 5, 5);
    });
    trafficCars.forEach((tc) => {
      const pt = toMini(tc.pos.x, tc.pos.z);
      ctx.fillStyle = '#ffa726';
      ctx.fillRect(pt.x - 1.8, pt.y - 1.8, 3.6, 3.6);
    });
    npcs.forEach((n) => {
      if (n.dead) return;
      const pt = toMini(n.pos.x, n.pos.z);
      ctx.fillStyle = n.isJobNpc ? '#ff4081' : '#cfd8dc';
      ctx.fillRect(pt.x - 1, pt.y - 1, 2, 2);
    });

    if (activeMapMode !== 'ls') {
      rpProps.forEach((pr) => {
        const pt = toMini(pr.pos.x, pr.pos.z);
        if (pt.x >= -12 && pt.x <= W + 12 && pt.y >= -12 && pt.y <= H + 12) {
          drawMapPoiBadge(ctx, pt.x, pt.y, pr.type, 7.2, null);
        }
      });
      MAP_STATIC_POIS.forEach((spoi) => {
        const pt = toMini(spoi.x, spoi.z);
        if (pt.x >= -12 && pt.x <= W + 12 && pt.y >= -12 && pt.y <= H + 12) {
          drawMapPoiBadge(ctx, pt.x, pt.y, spoi.type, 7.2, null);
        }
      });
    } else {
      const lsPois = (window.BrasilLosSantos && window.BrasilLosSantos.getPois) ? window.BrasilLosSantos.getPois() : [];
      for (let i = 0; i < lsPois.length; i++) {
        const spoi = lsPois[i];
        const pt = toMini(spoi.x, spoi.z);
        if (pt.x >= -12 && pt.x <= W + 12 && pt.y >= -12 && pt.y <= H + 12) {
          drawMapPoiBadge(ctx, pt.x, pt.y, spoi.type, 7.2, null);
        }
      }
    }
    if (window.BrasilAirplanes && window.BrasilAirplanes.getMinimapMarkers) {
      const airM = window.BrasilAirplanes.getMinimapMarkers();
      for (let i = 0; i < airM.length; i++) {
        const am = airM[i];
        const pt = toMini(am.x, am.z);
        if (pt.x >= -14 && pt.x <= W + 14 && pt.y >= -14 && pt.y <= H + 14) {
          ctx.save();
          ctx.translate(pt.x, pt.y);
          ctx.fillStyle = am.color || '#38bdf8';
          ctx.font = 'bold 12px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('✈️', 0, 0);
          ctx.restore();
        }
      }
    }

    // Jogadores reais online no Minimapa (azul/verde neon pulsante)
    if (window.BrasilMP && typeof window.BrasilMP.getRemotePlayers === 'function') {
      const remotes = window.BrasilMP.getRemotePlayers();
      for (let i = 0; i < remotes.length; i++) {
        const rp = remotes[i];
        const pt = toMini(rp.x, rp.z);
        ctx.fillStyle = rp.speaking ? '#00e676' : '#00e5ff';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }

    if (gpsRoute.active) {
      const pt = toMini(gpsRoute.target.x, gpsRoute.target.z);
      const cx = Math.max(8, Math.min(W - 8, pt.x));
      const cy = Math.max(8, Math.min(H - 8, pt.y));
      ctx.fillStyle = '#d500f9';
      ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill();
    }
    if (window.BrasilMissions && typeof window.BrasilMissions.getActiveMarker === 'function') {
      const mm = window.BrasilMissions.getActiveMarker();
      if (mm) {
        const pt = toMini(mm.x, mm.z);
        const cx = Math.max(8, Math.min(W - 8, pt.x));
        const cy = Math.max(8, Math.min(H - 8, pt.y));
        ctx.fillStyle = '#' + (mm.color || 0xffd41f).toString(16).padStart(6, '0');
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(cx, cy, 5.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }
    if (activeMapMode === 'lc') {
      for (let gi = 0; gi < MISSION_GIVERS.length; gi++) {
        const g = MISSION_GIVERS[gi];
        if (!g.hasIcon) continue;
        const pt = toMini(g.x, g.z);
        const cx = Math.max(9, Math.min(W - 9, pt.x));
        const cy = Math.max(9, Math.min(H - 9, pt.y));
        ctx.fillStyle = g.id === 'silva' ? '#38bdf8' : '#ffd41f';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(cx, cy, 6.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.font = '900 9px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('!', cx, cy + 0.5);
      }
    }

    // Seta do jogador apontando para onde o personagem/carro realmente está virado
    let hx, hz;
    if (player.inCar) {
      const fs = player.inCar.forwardSign || -1;
      hx = Math.sin(player.inCar.yaw) * fs;
      hz = Math.cos(player.inCar.yaw) * fs;
    } else {
      hx = -Math.sin(player.yaw);
      hz = -Math.cos(player.yaw);
    }
    const sdx = hx * rotCos - hz * rotSin;
    const sdy = hx * rotSin + hz * rotCos;
    drawAnimatedPlayerMapIcon(ctx, R, R, Math.atan2(sdx, -sdy), 0.92);
  }

  // Ícone vetorial SVG animado do jogador no minimapa e mapa completo (Helicóptero / Carro / Personagem)
  function drawAnimatedPlayerMapIcon(ctx, x, y, angleRad, scale = 1.0) {
    const t = performance.now() * 0.001;
    const isHeli = Boolean(player.inCar && player.inCar.isHelicopter);
    const isCar = Boolean(player.inCar && !player.inCar.isHelicopter);
    const pulse = (t * 1.4) % 1.0;

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // Anel radar suave pulsando
    ctx.strokeStyle = isHeli
      ? `rgba(56, 189, 248, ${(1 - pulse) * 0.55})`
      : (isCar ? `rgba(74, 222, 128, ${(1 - pulse) * 0.45})` : `rgba(255, 255, 255, ${(1 - pulse) * 0.45})`);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, 7 + pulse * 8.5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.rotate(angleRad);

    if (isHeli) {
      const rpm = Math.max(0.25, player.inCar.rotorRpm || 0.25);
      // Disco sutil do rotor em rotação
      ctx.fillStyle = `rgba(56, 189, 248, ${0.10 + rpm * 0.14})`;
      ctx.beginPath();
      ctx.arc(0, -1, 10.5, 0, Math.PI * 2);
      ctx.fill();

      // Cauda + estabilizador traseiro
      ctx.fillStyle = '#e2e8f0';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-1.3, 2.5);
      ctx.lineTo(-0.9, 10.2);
      ctx.lineTo(0.9, 10.2);
      ctx.lineTo(1.3, 2.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-4.2, 8.6);
      ctx.lineTo(4.2, 8.6);
      ctx.lineTo(3.6, 10.2);
      ctx.lineTo(-3.6, 10.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Fuselagem principal
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(0, -1.2, 3.6, 6.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Para-brisa do cockpit
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.ellipse(0, -3.5, 2.3, 2.5, 0, Math.PI, Math.PI * 2);
      ctx.fill();

      // Estrobo traseiro piscando
      if ((t % 1.0) < 0.18) {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(0, 10.3, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4 Pás do rotor girando animadas
      ctx.save();
      ctx.translate(0, -1.0);
      ctx.rotate(t * (4.5 + rpm * 16.0));
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-10.5, 0); ctx.lineTo(10.5, 0);
      ctx.moveTo(0, -10.5); ctx.lineTo(0, 10.5);
      ctx.stroke();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-10.2, 0); ctx.lineTo(10.2, 0);
      ctx.moveTo(0, -10.2); ctx.lineTo(0, 10.2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (isCar) {
      const car = player.inCar;
      // Feixe de faróis dianteiros
      const beamAlpha = car.lightsOn ? 0.34 : 0.14;
      ctx.fillStyle = `rgba(254, 240, 138, ${beamAlpha})`;
      ctx.beginPath();
      ctx.moveTo(-3.2, -7.2); ctx.lineTo(-6.8, -15.5); ctx.lineTo(-0.5, -15.5); ctx.lineTo(-1.2, -7.2);
      ctx.moveTo(3.2, -7.2); ctx.lineTo(6.8, -15.5); ctx.lineTo(0.5, -15.5); ctx.lineTo(1.2, -7.2);
      ctx.fill();

      // Chama de nitro animada atrás
      if (car.nitroActive) {
        const fl = 4.5 + Math.sin(t * 45.0) * 2.2;
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(-2.2, 7.6); ctx.lineTo(0, 7.6 + fl); ctx.lineTo(2.2, 7.6);
        ctx.closePath();
        ctx.fill();
      }

      // Carroceria top-down estilo SVG
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-4.6, -7.8, 9.2, 15.6, 3.0) : ctx.rect(-4.6, -7.8, 9.2, 15.6);
      ctx.fill();
      ctx.stroke();

      // Para-brisa dianteiro + vidro traseiro
      ctx.fillStyle = '#0ea5e9';
      ctx.beginPath();
      ctx.moveTo(-3.2, -3.8); ctx.lineTo(3.2, -3.8); ctx.lineTo(2.6, -1.2); ctx.lineTo(-2.6, -1.2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#0369a1';
      ctx.beginPath();
      ctx.moveTo(-2.6, 2.4); ctx.lineTo(2.6, 2.4); ctx.lineTo(3.1, 4.6); ctx.lineTo(-3.1, 4.6);
      ctx.closePath();
      ctx.fill();

      // Lanternas traseiras
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-3.8, 6.4, 2.2, 1.3);
      ctx.fillRect(1.6, 6.4, 2.2, 1.3);
    } else {
      // Personagem a pé: cone de visão + ombros animados + cabeça
      const spd = Math.hypot(player.velX || 0, player.velZ || 0);
      const sway = spd > 0.35 ? Math.sin(t * 10.5) * 1.15 : Math.sin(t * 2.2) * 0.25;

      // Cone de visão frontal
      ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.beginPath();
      ctx.moveTo(0, -2);
      ctx.lineTo(-5.8, -13.5);
      ctx.lineTo(5.8, -13.5);
      ctx.closePath();
      ctx.fill();

      // Ombros / tronco
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, 0.8, 5.4, 3.0, sway * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Cabeça + seta direcional
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, -0.5, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(0, -5.6);
      ctx.lineTo(-2.2, -2.5);
      ctx.lineTo(2.2, -2.5);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  // --- Mapa em Tela Cheia com Zoom & GPS ---
  let roadOverlayCanvas = null;
  function getRoadOverlayCanvas() {
    if (roadOverlayCanvas || !roadGrid || !roadGridN) return roadOverlayCanvas;
    const c = document.createElement('canvas');
    c.width = roadGridN;
    c.height = roadGridN;
    const rctx = c.getContext('2d');
    const img = rctx.createImageData(roadGridN, roadGridN);
    const d = img.data;
    for (let i = 0; i < roadGridN * roadGridN; i++) {
      const cell = roadGrid[i];
      const o = i * 4;
      if (cell === 1 || cell === 3) {
        const isCore = driveableGrid && driveableGrid[i] === 2;
        d[o] = isCore ? 56 : 38;
        d[o + 1] = isCore ? 189 : 99;
        d[o + 2] = isCore ? 248 : 165;
        d[o + 3] = isCore ? 140 : 85;
      } else {
        d[o + 3] = 0;
      }
    }
    rctx.putImageData(img, 0, 0);
    roadOverlayCanvas = c;
    return roadOverlayCanvas;
  }

  function clampFullMapPan(W, H) {
    if (fullMapZoom <= 0.45) {
      fullMapZoom = 0.45;
    }
    const maxPanX = Math.max(W * 0.45, (W * Math.max(1, fullMapZoom) - W * 0.35));
    const maxPanY = Math.max(H * 1.4, (H * Math.max(1, fullMapZoom) * 1.4));
    fullMapPanX = Math.max(-maxPanX, Math.min(maxPanX, fullMapPanX));
    fullMapPanY = Math.max(-maxPanY, Math.min(maxPanY, fullMapPanY));
  }

  function getUnifiedWorldBounds() {
    let lc = null;
    if (colMeta) {
      const lcW = colMeta.W * colMeta.step;
      const lcH = colMeta.H * colMeta.step;
      lc = {
        minX: colMeta.minX,
        maxX: colMeta.minX + lcW,
        minZ: -(colMeta.minY + lcH),
        maxZ: -colMeta.minY,
        w: lcW,
        h: lcH
      };
    }
    let ls = null;
    if (window.BrasilLosSantos && window.BrasilLosSantos.getWorldBounds) {
      const b = window.BrasilLosSantos.getWorldBounds();
      ls = {
        minX: b.minX + LS_HORIZON_OFFSET_X,
        maxX: b.maxX + LS_HORIZON_OFFSET_X,
        minZ: b.minZ + LS_HORIZON_OFFSET_Z,
        maxZ: b.maxZ + LS_HORIZON_OFFSET_Z,
        w: b.maxX - b.minX,
        h: b.maxZ - b.minZ,
        raw: b
      };
    }
    const minX = (lc && ls) ? Math.min(lc.minX, ls.minX) : (ls ? ls.minX : lc.minX);
    const maxX = (lc && ls) ? Math.max(lc.maxX, ls.maxX) : (ls ? ls.maxX : lc.maxX);
    const minZ = (lc && ls) ? Math.min(lc.minZ, ls.minZ) : (ls ? ls.minZ : lc.minZ);
    const maxZ = (lc && ls) ? Math.max(lc.maxZ, ls.maxZ) : (ls ? ls.maxZ : lc.maxZ);
    return { minX, maxX, minZ, maxZ, worldW: maxX - minX, worldH: maxZ - minZ, lc, ls };
  }

  function getFullMapBounds(W, H) {
    const ub = getUnifiedWorldBounds();
    const { worldW, worldH } = ub;
    // Enquadra 100% do mapa completo (LC + Ponte + Los Santos inteira) com margem de 6% (contain, sem cortar bordas!)
    const padX = worldW * 0.06;
    const padZ = worldH * 0.06;
    const focusW = Math.max(1000, worldW + padX * 2);
    const focusH = Math.max(1000, worldH + padZ * 2);
    const pxPerMeter = Math.min(W / focusW, H / focusH);
    const mapW = worldW * pxPerMeter;
    const mapH = worldH * pxPerMeter;
    const offX = (W - mapW) * 0.5;
    const offY = (H - mapH) * 0.5;
    return { offX, offY, mapW, mapH, worldW, worldH, ub };
  }

  function drawFullMap() {
    if (!colMeta && !(window.BrasilLosSantos && window.BrasilLosSantos.getWorldBounds)) return;
    const fCanvas = el('fullMapCanvas');
    const rect = fCanvas.getBoundingClientRect();
    const dpr = Math.min(2.0, window.devicePixelRatio || 1);
    const targetW = Math.max(720, Math.round((rect.width || 720) * dpr));
    const targetH = Math.max(440, Math.round((rect.height || 440) * dpr));
    if (fCanvas.width !== targetW || fCanvas.height !== targetH) {
      fCanvas.width = targetW;
      fCanvas.height = targetH;
    }
    const ctx = fCanvas.getContext('2d');
    const W = fCanvas.width;
    const H = fCanvas.height;
    clampFullMapPan(W, H);

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#0b1c30';
    ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const { offX, offY, mapW, mapH, worldW, worldH, ub } = getFullMapBounds(W, H);
    const iconScale = dpr * 0.72;
    const toFull = (ux, uz) => ({
      x: offX + ((ux - ub.minX) / worldW) * mapW,
      y: offY + ((uz - ub.minZ) / worldH) * mapH
    });

    ctx.save();
    ctx.translate(W / 2 + fullMapPanX, H / 2 + fullMapPanY);
    ctx.scale(fullMapZoom, fullMapZoom);
    ctx.translate(-W / 2, -H / 2);

    if (ub.ls && window.BrasilLosSantos && window.BrasilLosSantos.drawFullMapBackground) {
      const lsTopLeft = toFull(ub.ls.minX, ub.ls.minZ);
      const lsW = (ub.ls.w / worldW) * mapW;
      const lsH = (ub.ls.h / worldH) * mapH;
      const rawLeft = (0 - W / 2 - fullMapPanX) / fullMapZoom + W / 2;
      const rawRight = (W - W / 2 - fullMapPanX) / fullMapZoom + W / 2;
      const rawTop = (0 - H / 2 - fullMapPanY) / fullMapZoom + H / 2;
      const rawBot = (H - H / 2 - fullMapPanY) / fullMapZoom + H / 2;
      const viewBox = {
        minX: ub.ls.raw.minX + ((rawLeft - lsTopLeft.x) / lsW) * ub.ls.w,
        maxX: ub.ls.raw.minX + ((rawRight - lsTopLeft.x) / lsW) * ub.ls.w,
        minZ: ub.ls.raw.minZ + ((rawTop - lsTopLeft.y) / lsH) * ub.ls.h,
        maxZ: ub.ls.raw.minZ + ((rawBot - lsTopLeft.y) / lsH) * ub.ls.h
      };
      window.BrasilLosSantos.drawFullMapBackground(ctx, lsTopLeft.x, lsTopLeft.y, lsW, lsH, fullMapZoom, viewBox);
    }

    if (ub.lc && mapAiReady) {
      const lcTopLeft = toFull(ub.lc.minX, ub.lc.minZ);
      const lcW = (ub.lc.w / worldW) * mapW;
      const lcH = (ub.lc.h / worldH) * mapH;
      ctx.drawImage(mapAiCleanCanvas || mapAiImage, lcTopLeft.x, lcTopLeft.y, lcW, lcH);
      if (fullMapZoom >= 1.35) {
        const ro = getRoadOverlayCanvas();
        if (ro) {
          ctx.save();
          ctx.globalAlpha = Math.min(0.65, (fullMapZoom - 1.25) * 0.25);
          ctx.drawImage(ro, lcTopLeft.x, lcTopLeft.y, lcW, lcH);
          ctx.restore();
        }
      }
    }

    const toUnifiedX = (wx) => (activeMapMode === 'ls' ? wx + LS_HORIZON_OFFSET_X : wx);
    const toUnifiedZ = (wz) => (activeMapMode === 'ls' ? wz + LS_HORIZON_OFFSET_Z : wz);

    // Desenha a Ponte Golden Gate vista de satélite conectando LC <-> LS no Mapa Completo
    {
      const bA = toFull(BRIDGE_START_X, BRIDGE_Z);
      const bB = toFull(BRIDGE_END_X, BRIDGE_Z);
      const pxPerM = mapW / worldW;
      const deckPxW = Math.max(3.4, BRIDGE_HALF_W * 2 * pxPerM);
      ctx.save();
      ctx.lineCap = 'butt';
      // Sombra na água
      ctx.strokeStyle = 'rgba(2, 8, 18, 0.55)';
      ctx.lineWidth = deckPxW + 2.0 / fullMapZoom;
      ctx.beginPath();
      ctx.moveTo(bA.x, bA.y + 1.5 / fullMapZoom);
      ctx.lineTo(bB.x, bB.y + 1.5 / fullMapZoom);
      ctx.stroke();
      // Estrutura lateral / guarda-corpos em aço escuro
      ctx.strokeStyle = '#525866';
      ctx.lineWidth = deckPxW;
      ctx.beginPath();
      ctx.moveTo(bA.x, bA.y);
      ctx.lineTo(bB.x, bB.y);
      ctx.stroke();
      // Pista asfáltica vista de satélite
      ctx.strokeStyle = '#2d333d';
      ctx.lineWidth = Math.max(2.0, deckPxW * 0.78);
      ctx.beginPath();
      ctx.moveTo(bA.x, bA.y);
      ctx.lineTo(bB.x, bB.y);
      ctx.stroke();
      // Pórticos das torres da ponte vistos de cima
      ctx.fillStyle = '#7f2f2f';
      const towerW = Math.max(1.8, 4.5 * pxPerM);
      const towerH = deckPxW * 1.25;
      for (let i = 0; i <= 11; i++) {
        const tx = BRIDGE_DECK_START_X + (i / 11) * (BRIDGE_DECK_END_X - BRIDGE_DECK_START_X);
        const tp = toFull(tx, BRIDGE_Z);
        ctx.fillRect(tp.x - towerW * 0.5, tp.y - towerH * 0.5, towerW, towerH);
      }
      ctx.restore();
    }

    if (gpsRoute.active && !isPlayerInAircraft() && gpsRoute.waypoints.length > 1) {
      ctx.strokeStyle = '#d500f9';
      ctx.lineWidth = 4 / fullMapZoom;
      ctx.beginPath();
      gpsRoute.waypoints.forEach((wp, i) => {
        const pt = toFull(toUnifiedX(wp.x), toUnifiedZ(wp.z));
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();
    }

    const poiLabels = {
      police_station: 'Delegacia',
      atm: 'Banco',
      job: 'Boate',
      mcdonalds: "McDonald's",
      safehouse: 'Minha Casa'
    };

    // Desenha marcadores e rótulos no espaço de tela (diminuem suavemente ao dar zoom para não cobrir as ruas!)
    ctx.restore();
    const toScreen = (wx, wz) => {
      const fp = toFull(wx, wz);
      return {
        x: (fp.x - W / 2) * fullMapZoom + W / 2 + fullMapPanX,
        y: (fp.y - H / 2) * fullMapZoom + H / 2 + fullMapPanY
      };
    };
    const zoomShrink = 1.0 / (1.0 + Math.max(0, fullMapZoom - 1.0) * 0.09);
    const poiR = Math.max(5.2, 10.2 * iconScale * zoomShrink);
    if (fullMapZoom < 3.2) {
      ctx.save();
      ctx.font = `800 ${Math.max(11, Math.round(13 * iconScale))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(2,6,23,0.9)';
      ctx.lineWidth = 3.5;
      if (ub.lc) {
        const lblLc = toScreen((ub.lc.minX + ub.lc.maxX) * 0.5, ub.lc.minZ - 140);
        ctx.strokeText('🗽 LIBERTY CITY', lblLc.x, lblLc.y);
        ctx.fillStyle = '#38bdf8';
        ctx.fillText('🗽 LIBERTY CITY', lblLc.x, lblLc.y);
      }
      if (ub.ls) {
        const lblLs = toScreen((ub.ls.minX + ub.ls.maxX) * 0.5, ub.ls.minZ + 320);
        ctx.strokeText('🌴 LOS SANTOS', lblLs.x, lblLs.y);
        ctx.fillStyle = '#facc15';
        ctx.fillText('🌴 LOS SANTOS', lblLs.x, lblLs.y);
      }
      ctx.restore();
    }
    if (ub.lc) {
      rpProps.forEach((pr) => {
        const pt = toScreen(pr.pos.x, pr.pos.z);
        if (pt.x < -40 || pt.x > W + 40 || pt.y < -40 || pt.y > H + 40) return;
        const lbl = fullMapZoom >= 2.2 ? (poiLabels[pr.type] || pr.label || '') : '';
        drawMapPoiBadge(ctx, pt.x, pt.y, pr.type, poiR, lbl);
      });
      MAP_STATIC_POIS.forEach((spoi) => {
        const pt = toScreen(spoi.x, spoi.z);
        if (pt.x < -40 || pt.x > W + 40 || pt.y < -40 || pt.y > H + 40) return;
        const lbl = fullMapZoom >= 1.8 ? spoi.label : '';
        drawMapPoiBadge(ctx, pt.x, pt.y, spoi.type, poiR, lbl);
      });
    }
    if (ub.ls) {
      const lsPois = (window.BrasilLosSantos && window.BrasilLosSantos.getPois) ? window.BrasilLosSantos.getPois() : [];
      for (let i = 0; i < lsPois.length; i++) {
        const spoi = lsPois[i];
        const pt = toScreen(spoi.x + LS_HORIZON_OFFSET_X, spoi.z + LS_HORIZON_OFFSET_Z);
        if (pt.x < -40 || pt.x > W + 40 || pt.y < -40 || pt.y > H + 40) continue;
        const showLbl = fullMapZoom >= 3.2 ? spoi.label : '';
        drawMapPoiBadge(ctx, pt.x, pt.y, spoi.type, poiR, showLbl);
      }
    }
    if (window.BrasilAirplanes && window.BrasilAirplanes.getMinimapMarkers) {
      const airM = window.BrasilAirplanes.getMinimapMarkers();
      for (let i = 0; i < airM.length; i++) {
        const am = airM[i];
        const pt = toScreen(toUnifiedX(am.x), toUnifiedZ(am.z));
        ctx.save();
        ctx.font = `bold ${Math.max(10, Math.round(14 * iconScale * zoomShrink))}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('✈️', pt.x, pt.y);
        ctx.restore();
      }
    }

    vehicles.forEach((v) => {
      const pt = toScreen(toUnifiedX(v.pos.x), toUnifiedZ(v.pos.z));
      ctx.fillStyle = v.type === 'ford_mustang_gtd' ? '#ff1744' : v.type === 'saveiro_brasil' ? '#00e676' : '#00f0ff';
      ctx.beginPath(); ctx.arc(pt.x, pt.y, 4.5, 0, Math.PI * 2); ctx.fill();
    });
    trafficCars.forEach((tc) => {
      const pt = toScreen(toUnifiedX(tc.pos.x), toUnifiedZ(tc.pos.z));
      ctx.fillStyle = '#ffa726';
      ctx.beginPath(); ctx.arc(pt.x, pt.y, 3.0, 0, Math.PI * 2); ctx.fill();
    });

    // Jogadores reais online no Mapa Completo com Nome
    if (window.BrasilMP && typeof window.BrasilMP.getRemotePlayers === 'function') {
      const remotes = window.BrasilMP.getRemotePlayers();
      ctx.font = `bold ${Math.max(9, Math.round(11 * zoomShrink))}px sans-serif`;
      ctx.textAlign = 'center';
      for (let i = 0; i < remotes.length; i++) {
        const rp = remotes[i];
        const pt = toScreen(toUnifiedX(rp.x), toUnifiedZ(rp.z));
        ctx.fillStyle = rp.speaking ? '#00e676' : '#00e5ff';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.fillText(rp.name || 'Jogador', pt.x, pt.y - 9);
      }
    }

    if (gpsRoute.active) {
      const pt = toScreen(toUnifiedX(gpsRoute.target.x), toUnifiedZ(gpsRoute.target.z));
      ctx.fillStyle = '#d500f9';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    if (window.BrasilMissions && typeof window.BrasilMissions.getActiveMarker === 'function') {
      const mm = window.BrasilMissions.getActiveMarker();
      if (mm) {
        const pt = toScreen(toUnifiedX(mm.x), toUnifiedZ(mm.z));
        ctx.fillStyle = '#' + (mm.color || 0xffd41f).toString(16).padStart(6, '0');
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }

    const p = player.inCar ? player.inCar.pos : player.pos;
    const pp = toScreen(toUnifiedX(p.x), toUnifiedZ(p.z));
    let fhx, fhz;
    if (player.inCar) {
      const fs = player.inCar.forwardSign || -1;
      fhx = Math.sin(player.inCar.yaw) * fs;
      fhz = Math.cos(player.inCar.yaw) * fs;
    } else {
      fhx = -Math.sin(player.yaw);
      fhz = -Math.cos(player.yaw);
    }
    drawAnimatedPlayerMapIcon(ctx, pp.x, pp.y, Math.atan2(fhx, -fhz), dpr * 1.05);
  }

  let _fullMapAnimTimer = null;
  function stopFullMapAnim() {
    if (_fullMapAnimTimer) { clearInterval(_fullMapAnimTimer); _fullMapAnimTimer = null; }
  }
  function startFullMapAnim() {
    stopFullMapAnim();
    _fullMapAnimTimer = setInterval(() => {
      if (!el('fullMapModal') || el('fullMapModal').classList.contains('hidden')) {
        stopFullMapAnim();
        return;
      }
      drawFullMap();
    }, 60);
  }

  el('minimapBtn').onclick = () => {
    fullMapZoom = 1.0; fullMapPanX = 0; fullMapPanY = 0;
    el('fullMapModal').classList.remove('hidden');
    drawFullMap();
    startFullMapAnim();
    if (window.BrasilLosSantos && window.BrasilLosSantos.preloadSlod2ForMap) {
      try {
        window.BrasilLosSantos.init({
          scene,
          gltfLoader,
          renderer,
          waterMaterial: waterMat,
          isLowRam: isTvOrLowRam,
          maxAnisotropy: Math.min(16, (renderer.capabilities && renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 8) || 8),
          convertMaterial: convertToFastMapMaterial
        });
        window.BrasilLosSantos.preloadSlod2ForMap(() => {
          if (!el('fullMapModal').classList.contains('hidden')) drawFullMap();
        });
      } catch (e) {}
    }
  };
  el('btnCloseFullMap').onclick = () => { stopFullMapAnim(); el('fullMapModal').classList.add('hidden'); };
  el('btnClearRoute').onclick = () => { clearGpsDestination(); drawFullMap(); };
  el('btnMapZoomIn').onclick = () => {
    fullMapZoom = Math.min(90.0, fullMapZoom * 1.55);
    drawFullMap();
  };
  el('btnMapZoomOut').onclick = () => {
    fullMapZoom = Math.max(0.45, fullMapZoom / 1.45);
    drawFullMap();
  };

  function markMapPointFromClient(clientX, clientY) {
    if (!colMeta && !(window.BrasilLosSantos && window.BrasilLosSantos.getWorldBounds)) return;
    const fCanvas = el('fullMapCanvas');
    const rect = fCanvas.getBoundingClientRect();
    const cx = ((clientX - rect.left) / rect.width) * fCanvas.width;
    const cy = ((clientY - rect.top) / rect.height) * fCanvas.height;
    const rawX = (cx - fCanvas.width / 2 - fullMapPanX) / fullMapZoom + fCanvas.width / 2;
    const rawY = (cy - fCanvas.height / 2 - fullMapPanY) / fullMapZoom + fCanvas.height / 2;
    const { offX, offY, mapW, mapH, worldW, worldH, ub } = getFullMapBounds(fCanvas.width, fCanvas.height);
    const nx = Math.max(0, Math.min(1, (rawX - offX) / mapW));
    const ny = Math.max(0, Math.min(1, (rawY - offY) / mapH));
    const ux = ub.minX + nx * worldW;
    const uz = ub.minZ + ny * worldH;
    const wx = activeMapMode === 'ls' ? (ux - LS_HORIZON_OFFSET_X) : ux;
    const wz = activeMapMode === 'ls' ? (uz - LS_HORIZON_OFFSET_Z) : uz;
    setGpsDestination(wx, wz, 'Destino GPS');
    drawFullMap();
    AudioFX.beep(780, 0.08, 'triangle', 0.1);
  }

  (function bindFullMapGestures() {
    const fCanvas = el('fullMapCanvas');
    if (!fCanvas) return;
    const targetEl = fCanvas.parentElement || fCanvas;
    let pinchStartDist = 0;
    let pinchStartZoom = 1.0;
    let pinchStartPanX = 0;
    let pinchStartPanY = 0;
    let pinchStartMidX = 0;
    let pinchStartMidY = 0;
    let panStartX = 0, panStartY = 0;
    let startPanX = 0, startPanY = 0;
    let tapStartX = 0, tapStartY = 0;
    let moved = false;
    let isDragging = false;
    let wasPinching = false;
    let touchUsed = false;

    const getCanvasMid = (t1, t2, rect) => ({
      x: ((t1.clientX + t2.clientX) * 0.5 - rect.left) / (rect.width || 1) * fCanvas.width,
      y: ((t1.clientY + t2.clientY) * 0.5 - rect.top) / (rect.height || 1) * fCanvas.height
    });

    const beginPinch = (t1, t2) => {
      const rect = fCanvas.getBoundingClientRect();
      isDragging = false;
      wasPinching = true;
      moved = true;
      pinchStartDist = Math.max(8, Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY));
      pinchStartZoom = fullMapZoom;
      pinchStartPanX = fullMapPanX;
      pinchStartPanY = fullMapPanY;
      const mid = getCanvasMid(t1, t2, rect);
      pinchStartMidX = mid.x;
      pinchStartMidY = mid.y;
    };

    targetEl.addEventListener('touchstart', (e) => {
      touchUsed = true;
      e.preventDefault();
      if (e.touches.length >= 2) {
        beginPinch(e.touches[0], e.touches[1]);
      } else if (e.touches.length === 1) {
        const t = e.touches[0];
        isDragging = true;
        wasPinching = false;
        moved = false;
        tapStartX = t.clientX;
        tapStartY = t.clientY;
        panStartX = t.clientX;
        panStartY = t.clientY;
        startPanX = fullMapPanX;
        startPanY = fullMapPanY;
      }
    }, { passive: false });

    targetEl.addEventListener('touchmove', (e) => {
      e.preventDefault();
      const rect = fCanvas.getBoundingClientRect();
      if (e.touches.length >= 2) {
        const t1 = e.touches[0], t2 = e.touches[1];
        if (pinchStartDist <= 0) {
          beginPinch(t1, t2);
          return;
        }
        moved = true;
        const dist = Math.max(8, Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY));
        const newZoom = Math.max(0.45, Math.min(60.0, pinchStartZoom * (dist / pinchStartDist)));
        const mid = getCanvasMid(t1, t2, rect);
        const scaleRatio = newZoom / pinchStartZoom;
        const worldMidX = pinchStartMidX - fCanvas.width * 0.5 - pinchStartPanX;
        const worldMidY = pinchStartMidY - fCanvas.height * 0.5 - pinchStartPanY;
        fullMapPanX = (mid.x - fCanvas.width * 0.5) - worldMidX * scaleRatio;
        fullMapPanY = (mid.y - fCanvas.height * 0.5) - worldMidY * scaleRatio;
        fullMapZoom = newZoom;
        drawFullMap();
      } else if (e.touches.length === 1 && isDragging && !wasPinching) {
        const t = e.touches[0];
        const dx = t.clientX - tapStartX;
        const dy = t.clientY - tapStartY;
        if (Math.hypot(dx, dy) > 8) moved = true;
        if (moved) {
          const sx = fCanvas.width / (rect.width || 1);
          const sy = fCanvas.height / (rect.height || 1);
          fullMapPanX = startPanX + (t.clientX - panStartX) * sx;
          fullMapPanY = startPanY + (t.clientY - panStartY) * sy;
          drawFullMap();
        }
      }
    }, { passive: false });

    targetEl.addEventListener('touchend', (e) => {
      if (e.touches.length === 1 && wasPinching) {
        // Transição suave de 2 dedos para 1 dedo sem pular o mapa
        const t = e.touches[0];
        pinchStartDist = 0;
        wasPinching = false;
        isDragging = true;
        moved = true;
        panStartX = t.clientX;
        panStartY = t.clientY;
        startPanX = fullMapPanX;
        startPanY = fullMapPanY;
      } else if (e.touches.length === 0) {
        if (isDragging && !moved && !wasPinching) {
          markMapPointFromClient(tapStartX, tapStartY);
        }
        isDragging = false;
        wasPinching = false;
        pinchStartDist = 0;
      }
    });

    fCanvas.addEventListener('click', (e) => {
      if (touchUsed) { touchUsed = false; return; }
      markMapPointFromClient(e.clientX, e.clientY);
    });

    targetEl.addEventListener('wheel', (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.25 : 0.8;
      fullMapZoom = Math.max(0.45, Math.min(60.0, fullMapZoom * factor));
      drawFullMap();
    }, { passive: false });
  })();

  initGame();
})();
