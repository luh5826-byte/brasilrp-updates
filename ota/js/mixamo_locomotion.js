(() => {
  'use strict';

  // =========================================================================
  // MOTOR DE MOBILIDADE COMPLETA MIXAMO v2 (21 CLIPS OFICIAIS CALIBRADOS)
  // Desarmado: idle, walk, run, jump, fall, punch, roll, hit_react, death_front
  // Agachado/Cover: crouch_idle, crouch_walk
  // Pistola: pistol_idle, pistol_walk, pistol_run, pistol_shoot
  // Rifle/Armas longas: rifle_idle, rifle_walk, rifle_run, firing_rifle
  // Água: swim, tread_water
  // Retargeting quaternion exato + crossfade SLERP + camadas superior/inferior
  // =========================================================================

  const PARENT_KEY = {
    hips: null,
    spine: 'hips',
    chest: 'spine',
    neck: 'chest',
    head: 'neck',
    clavL: 'chest',
    armL: 'clavL',
    foreL: 'armL',
    handL: 'foreL',
    clavR: 'chest',
    armR: 'clavR',
    foreR: 'armR',
    handR: 'foreR',
    thighL: 'hips',
    calfL: 'thighL',
    footL: 'calfL',
    thighR: 'hips',
    calfR: 'thighR',
    footR: 'calfR'
  };

  const UPPER_BODY_KEYS = new Set([
    'chest', 'neck', 'head',
    'clavL', 'armL', 'foreL', 'handL',
    'clavR', 'armR', 'foreR', 'handR'
  ]);

  let rawData = null;
  let boneOrder = [];
  const decodedCache = new Map();

  fetch('data/mixamo_locomotion.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (d && d.clips && Array.isArray(d.bones)) {
        rawData = d;
        boneOrder = d.bones;
      }
    })
    .catch(() => {});

  function getClip(clipId) {
    if (!clipId || !rawData || !rawData.clips || !rawData.clips[clipId]) return null;
    if (decodedCache.has(clipId)) return decodedCache.get(clipId);
    const c = rawData.clips[clipId];
    try {
      const bin = atob(c.b);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const shorts = new Int16Array(bytes.buffer);
      const obj = {
        id: clipId,
        dur: c.d || 1.0,
        frames: c.n || 2,
        loop: !!c.l,
        stride: 1 + boneOrder.length * 4,
        data: shorts
      };
      decodedCache.set(clipId, obj);
      return obj;
    } catch (_) {
      return null;
    }
  }

  // Temporários zero-GC
  const _q0 = new THREE.Quaternion();
  const _q1 = new THREE.Quaternion();
  const _invParent = new THREE.Quaternion();
  const _relQ = new THREE.Quaternion();
  const _invWQ = new THREE.Quaternion();
  const _tmpQ = new THREE.Quaternion();
  const _poseCur = {};
  const _posePrev = {};
  const _poseUpper = {};
  const _poseFinal = {};
  const INV_I16 = 1.0 / 32767.0;

  function sampleClipInto(clip, timeSec, outMap) {
    let t = timeSec;
    if (clip.loop) {
      t = ((t % clip.dur) + clip.dur) % clip.dur;
    } else {
      t = Math.max(0, Math.min(clip.dur, t));
    }
    const fPos = (t / clip.dur) * (clip.frames - 1);
    const i0 = Math.min(clip.frames - 1, Math.floor(fPos));
    const i1 = Math.min(clip.frames - 1, i0 + 1);
    const alpha = fPos - i0;
    const s0 = i0 * clip.stride;
    const s1 = i1 * clip.stride;
    const arr = clip.data;

    const dy0 = arr[s0] * 0.001;
    const dy1 = arr[s1] * 0.001;
    const dy = dy0 + (dy1 - dy0) * alpha;

    for (let bi = 0; bi < boneOrder.length; bi++) {
      const key = boneOrder[bi];
      const off0 = s0 + 1 + bi * 4;
      const off1 = s1 + 1 + bi * 4;
      _q0.set(arr[off0] * INV_I16, arr[off0 + 1] * INV_I16, arr[off0 + 2] * INV_I16, arr[off0 + 3] * INV_I16).normalize();
      _q1.set(arr[off1] * INV_I16, arr[off1 + 1] * INV_I16, arr[off1 + 2] * INV_I16, arr[off1 + 3] * INV_I16).normalize();
      if (!outMap[key]) outMap[key] = new THREE.Quaternion();
      outMap[key].copy(_q0).slerp(_q1, alpha).normalize();
    }
    return dy;
  }

  function applyWorldDeltaQuat(n, boneName, worldDeltaQ) {
    const bone = n.bones && n.bones[boneName];
    const initQ = n.boneInitQ && n.boneInitQ[boneName];
    const wInitQ = n.boneWorldInitQ && n.boneWorldInitQ[boneName];
    if (!bone || !initQ || !wInitQ) return;
    _invWQ.copy(wInitQ).invert();
    _tmpQ.copy(_invWQ).multiply(worldDeltaQ).multiply(wInitQ);
    bone.quaternion.copy(initQ).multiply(_tmpQ);
  }

  function resolveParentKey(n, key) {
    let pk = PARENT_KEY[key];
    while (pk) {
      if (n.customRig && n.customRig[pk] && _poseFinal[pk]) return pk;
      pk = PARENT_KEY[pk];
    }
    return null;
  }

  function triggerPunch(n, heavy = false) {
    if (!n || !rawData) return false;
    n._mixPunchStep = ((n._mixPunchStep || 0) + 1) % 3;
    const desired = heavy
      ? (getClip('punch_heavy') ? 'punch_heavy' : 'punch')
      : (n._mixPunchStep === 2 && getClip('kick') ? 'kick' : (n._mixPunchStep === 1 && getClip('punch_heavy') ? 'punch_heavy' : 'punch'));
    if (!getClip(desired)) return false;
    if (n._mixState && n._mixState !== desired) {
      n._mixPrevState = n._mixState;
      n._mixPrevTime = n._mixTime || 0;
    }
    n._mixPunchClip = desired;
    n._mixState = desired;
    n._mixTime = 0;
    n._mixFade = 0;
    n._mixFadeDur = 0.08;
    n._mixPunchTimer = desired === 'kick' ? 0.78 : 0.68;
    return true;
  }

  function triggerFirePose(n, durSec = 0.42) {
    if (!n || !rawData) return false;
    n._mixFireTimer = Math.max(n._mixFireTimer || 0, durSec);
    return true;
  }

  function triggerReload(n, durSec = 1.6) {
    if (!n || !rawData || !getClip('rifle_reload')) return false;
    n._mixReloadTimer = Math.max(n._mixReloadTimer || 0, durSec);
    return true;
  }

  function triggerHitReact(n, durSec = 0.45, heavy = false) {
    if (!n || !rawData) return false;
    const clip = (heavy && getClip('hit_react_heavy')) ? 'hit_react_heavy' : (getClip('hit_react') ? 'hit_react' : null);
    if (!clip) return false;
    n._mixHitClip = clip;
    n._mixHitTimer = Math.max(n._mixHitTimer || 0, durSec);
    return true;
  }

  function triggerBlock(n, durSec = 0.62) {
    if (!n || !rawData || !getClip('inward_block')) return false;
    n._mixPrevState = n._mixState || 'idle';
    n._mixPrevTime = n._mixTime || 0;
    n._mixState = 'inward_block';
    n._mixTime = 0;
    n._mixFade = 0;
    n._mixFadeDur = 0.06;
    n._mixBlockTimer = Math.max(0.35, durSec || 0.62);
    return true;
  }

  function triggerDiveRoll(n) {
    if (!n || !rawData || !getClip('running_dive_roll')) return false;
    const c = getClip('running_dive_roll');
    n._mixPrevState = n._mixState || 'run';
    n._mixPrevTime = n._mixTime || 0;
    n._mixState = 'running_dive_roll';
    n._mixTime = 0;
    n._mixFade = 0;
    n._mixFadeDur = 0.07;
    n._mixDiveRollTimer = Math.min(1.45, Math.max(0.75, (c.dur || 1.2) * 0.92));
    return true;
  }

  function triggerVehicleEject(n, durAirSec = 2.6) {
    if (!n || !rawData) return false;
    const clip = getClip('car_eject') ? 'car_eject' : (getClip('explosion_knockdown') ? 'explosion_knockdown' : 'fall');
    if (!getClip(clip)) return false;
    n._mixPrevState = n._mixState || 'idle';
    n._mixPrevTime = n._mixTime || 0;
    n._mixState = clip;
    n._mixTime = 0;
    n._mixFade = 0;
    n._mixFadeDur = 0.06;
    n._mixEjectAirTimer = Math.max(0.45, durAirSec || 2.6);
    n._mixEjectImpactTimer = 0;
    n._mixGetUpPending = !!getClip('get_up');
    return true;
  }

  function triggerEjectImpact(n) {
    if (!n || !rawData) return false;
    n._mixEjectAirTimer = 0;
    const imp = getClip('eject_impact') ? 'eject_impact' : (getClip('explosion_knockdown') ? 'explosion_knockdown' : null);
    if (!imp) return false;
    n._mixPrevState = n._mixState || 'car_eject';
    n._mixPrevTime = n._mixTime || 0;
    n._mixState = imp;
    n._mixTime = 0;
    n._mixFade = 0;
    n._mixFadeDur = 0.07;
    n._mixEjectImpactTimer = Math.min(2.0, (getClip(imp).dur || 1.45));
    n._mixGetUpPending = !!getClip('get_up');
    return true;
  }

  function triggerExplosionKnockdown(n) {
    if (!n || !rawData) return false;
    const kd = getClip('explosion_knockdown') ? 'explosion_knockdown' : null;
    if (!kd) return triggerHitReact(n, 0.7, true);
    n._mixPrevState = n._mixState || 'idle';
    n._mixPrevTime = n._mixTime || 0;
    n._mixState = kd;
    n._mixTime = 0;
    n._mixFade = 0;
    n._mixFadeDur = 0.09;
    n._mixKnockdownTimer = getClip(kd).dur + 0.15;
    n._mixGetUpPending = !!getClip('get_up');
    return true;
  }

  function pickDeathClip(cause, armed, weaponCat, isCrouching = false) {
    const c = String(cause || '').toLowerCase();
    if (isCrouching && getClip('crouch_death')) {
      return 'crouch_death';
    }
    if ((c.includes('explo') || c.includes('boom') || c.includes('bomba')) && getClip('death_explosion')) {
      return 'death_explosion';
    }
    // Se estiver segurando qualquer arma -> usa morte segurando arma do Mixamo (death_rifle)
    if (armed && getClip('death_rifle')) return 'death_rifle';
    // Sem arma -> morte por tiro limpa do Mixamo (death_front / death_back / death_headshot)
    if (c.includes('head') && getClip('death_headshot')) return 'death_headshot';
    if (c.includes('chest') || c.includes('peito')) {
      return getClip('death_back') ? 'death_back' : 'death_front';
    }
    const pool = ['death_front', 'death_back', 'death_headshot'].filter((k) => !!getClip(k));
    if (pool.length === 0) return 'death_front';
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function triggerDeath(n, cause = '', armed = false, weaponCat = '') {
    if (!n || !rawData) return false;
    const wasCrouching = Boolean(n.crouching || (n.crouchTimer || 0) > 0);
    const clip = pickDeathClip(cause, armed, weaponCat, wasCrouching);
    if (!getClip(clip)) return false;
    if (!n._mixDeathActive || n._mixDeathClip !== clip) {
      n._mixPrevState = n._mixState || 'idle';
      n._mixPrevTime = n._mixTime || 0;
      n._mixDeathClip = clip;
      n._mixState = clip;
      n._mixTime = 0;
      n._mixFade = 0;
      n._mixFadeDur = 0.10;
    }
    n._mixDeathActive = true;
    return true;
  }

  function triggerDeathFront(n, cause = '') {
    return triggerDeath(n, cause, !!(n && n.weaponEquipped), (n && n.weaponCat) || '');
  }

  /**
   * Máquina de estados completa de mobilidade Mixamo v3 (47 clipes calibrados).
   * opts: {
   *   speed, isSprinting, phaseRate, lowerBodyOnly, forceIdle,
   *   armed, weaponCat, isAiming, isFiring, isDead, isCrouching, inWater,
   *   grounded, velY, isRolling, hp, isFemale, isPanicking, npcMood
   * }
   */
  function updatePlayer(n, dt, opts) {
    if (!rawData || !n || !n.customRig || !n.bones || !n.boneInitQ || !n.boneWorldInitQ) return false;
    const o = opts || {};
    const speed = o.speed || 0;
    const isSprinting = !!o.isSprinting;
    const phaseRate = o.phaseRate || 0;
    const lowerBodyOnly = !!o.lowerBodyOnly;
    const forceIdle = !!o.forceIdle;
    const armed = !!o.armed;
    const isAiming = armed && !!o.isAiming;
    const isPistol = armed && (o.weaponCat === 'Pistola' || o.weaponCat === 'Revólver');
    const isLongWeapon = armed && !isPistol;
    const isDead = !!o.isDead || !!n._mixDeathActive;
    const isCrouching = !!o.isCrouching;
    const inWater = !!o.inWater;
    const grounded = o.grounded !== false;
    const velY = o.velY || 0;
    const isRolling = !!o.isRolling;
    const isInjured = Boolean(o.legInjured) || (typeof o.hp === 'number' && o.hp > 0 && o.hp <= 28);
    const isArmInjured = Boolean(o.armInjured);
    const isFemale = !!o.isFemale;
    const isPanicking = !!o.isPanicking;
    const npcMood = o.npcMood || '';
    const turnRate = typeof o.turnRate === 'number' ? o.turnRate : 0;

    if ((n._mixFireTimer || 0) > 0) n._mixFireTimer = Math.max(0, n._mixFireTimer - dt);
    if ((n._mixHitTimer || 0) > 0) n._mixHitTimer = Math.max(0, n._mixHitTimer - dt);
    if ((n._mixReloadTimer || 0) > 0) n._mixReloadTimer = Math.max(0, n._mixReloadTimer - dt);
    if ((n._mixBlockTimer || 0) > 0) n._mixBlockTimer = Math.max(0, n._mixBlockTimer - dt);
    if ((n._mixDiveRollTimer || 0) > 0) n._mixDiveRollTimer = Math.max(0, n._mixDiveRollTimer - dt);
    if ((n._mixEjectAirTimer || 0) > 0) {
      n._mixEjectAirTimer = Math.max(0, n._mixEjectAirTimer - dt);
      if (grounded && n._mixEjectAirTimer < 2.45) {
        triggerEjectImpact(n);
      }
    }
    if ((n._mixEjectImpactTimer || 0) > 0) {
      n._mixEjectImpactTimer = Math.max(0, n._mixEjectImpactTimer - dt);
      if (n._mixEjectImpactTimer <= 0 && n._mixGetUpPending && getClip('get_up') && !isDead) {
        n._mixGetUpPending = false;
        n._mixGetUpTimer = getClip('get_up').dur;
      }
    }
    if ((n._mixKnockdownTimer || 0) > 0) {
      n._mixKnockdownTimer = Math.max(0, n._mixKnockdownTimer - dt);
      if (n._mixKnockdownTimer <= 0 && n._mixGetUpPending && getClip('get_up')) {
        n._mixGetUpPending = false;
        n._mixGetUpTimer = getClip('get_up').dur;
      }
    }
    if ((n._mixGetUpTimer || 0) > 0) n._mixGetUpTimer = Math.max(0, n._mixGetUpTimer - dt);

    const isFiring = armed && (!!o.isFiring || (n._mixFireTimer || 0) > 0);
    const isReloading = armed && (n._mixReloadTimer || 0) > 0 && !!getClip('rifle_reload');
    const shootClipId = isPistol ? (getClip('pistol_shoot') ? 'pistol_shoot' : 'firing_rifle') : 'firing_rifle';

    let wantState = 'idle';
    let wantUpper = null;
    let tScale = 1.0;

    if (isDead) {
      const dc = (n._mixDeathClip && getClip(n._mixDeathClip)) ? n._mixDeathClip : 'death_front';
      wantState = getClip(dc) ? dc : 'idle';
      tScale = 1.0;
    } else if ((n._mixEjectAirTimer || 0) > 0 && getClip('car_eject')) {
      wantState = 'car_eject';
      tScale = 1.05;
    } else if ((n._mixEjectImpactTimer || 0) > 0 && getClip('eject_impact')) {
      wantState = 'eject_impact';
      tScale = 1.1;
    } else if ((n._mixDiveRollTimer || 0) > 0 && getClip('running_dive_roll')) {
      wantState = 'running_dive_roll';
      tScale = 1.15;
    } else if ((n._mixBlockTimer || 0) > 0 && getClip('inward_block')) {
      wantState = 'inward_block';
      tScale = 1.15;
    } else if ((n._mixKnockdownTimer || 0) > 0 && getClip('explosion_knockdown')) {
      wantState = 'explosion_knockdown';
      tScale = 1.1;
    } else if ((n._mixGetUpTimer || 0) > 0 && getClip('get_up')) {
      wantState = 'get_up';
      tScale = 1.25;
    } else if (forceIdle) {
      wantState = (isFemale && getClip('npc_idle_female')) ? 'npc_idle_female' : 'idle';
      tScale = 1.0;
    } else if (inWater) {
      wantState = (speed >= 0.45 && getClip('swim')) ? 'swim' : (getClip('tread_water') ? 'tread_water' : 'idle');
      tScale = wantState === 'swim' ? Math.max(0.85, Math.min(1.5, speed * 0.45)) : 1.0;
    } else if (!grounded && (velY > 1.2 || velY < -2.4 || (n.airTime || 0) > 0.16)) {
      if (velY > 1.2 && isPistol && getClip('pistol_jump')) {
        wantState = 'pistol_jump';
        tScale = 1.2;
      } else if (velY > 1.2 && getClip('jump')) {
        wantState = 'jump';
        tScale = 1.25;
      } else if (getClip('fall')) {
        wantState = 'fall';
        tScale = 1.0;
      } else {
        wantState = 'idle';
      }
    } else if (isCrouching) {
      if (speed >= 0.25 && getClip('crouch_walk')) {
        wantState = 'crouch_walk';
        tScale = Math.max(0.75, Math.min(1.45, speed * 0.55));
      } else if (isLongWeapon && getClip('crouch_rifle_idle')) {
        wantState = 'crouch_rifle_idle';
        tScale = 1.0;
      } else if (getClip('crouch_idle')) {
        wantState = 'crouch_idle';
        tScale = 1.0;
      }
      if (armed) {
        wantUpper = isReloading ? 'rifle_reload' : (isFiring ? shootClipId : (isLongWeapon ? (isAiming && getClip('rifle_aim_idle') ? 'rifle_aim_idle' : 'rifle_idle') : (isAiming && getClip('pistol_aim_idle') ? 'pistol_aim_idle' : 'pistol_idle')));
      }
    } else if (!lowerBodyOnly && (n._mixHitTimer || 0) > 0) {
      wantState = (n._mixHitClip && getClip(n._mixHitClip)) ? n._mixHitClip : (getClip('hit_react') ? 'hit_react' : 'idle');
      tScale = 1.35;
    } else if (!lowerBodyOnly && !armed && (n._mixPunchTimer || 0) > 0) {
      wantState = (n._mixPunchClip && getClip(n._mixPunchClip)) ? n._mixPunchClip : 'punch';
      tScale = wantState === 'kick' ? 1.35 : 1.5;
      n._mixPunchTimer = Math.max(0, n._mixPunchTimer - dt);
    } else {
      const cyclesPerSec = phaseRate > 0 ? (phaseRate / (Math.PI * 2)) : (speed * 0.42);
      // Histerese suave de corrida/sprint (evita oscilar entre walk <-> run <-> sprint e trepidar o boneco!)
      const wasSprint = Boolean(n._mixWasSprint);
      const wasRun = Boolean(n._mixWasRun);
      const isFastSprint = isSprinting && (wasSprint ? speed >= 4.0 : speed >= 4.5);
      const isRunning = isSprinting || (wasRun ? speed >= 3.35 : speed >= 3.9);
      n._mixWasSprint = isFastSprint;
      n._mixWasRun = isRunning;
      const isWalking = speed >= 0.28;

      if (isInjured && isWalking && getClip('npc_injured_walk')) {
        // Tiro na perna: manca visivelmente com animação Mixamo Injured Walk (mesmo armado ou correndo!)
        wantState = 'npc_injured_walk';
        tScale = Math.max(0.65, Math.min(1.25, cyclesPerSec * getClip('npc_injured_walk').dur));
        if (armed && !isArmInjured && isFiring) wantUpper = shootClipId;
      } else if (isPanicking && !armed) {
        if (isWalking && getClip('npc_flee_run')) {
          wantState = 'npc_flee_run';
          tScale = Math.max(0.85, Math.min(1.4, cyclesPerSec * getClip('npc_flee_run').dur));
        } else if (getClip('npc_scared_idle')) {
          wantState = 'npc_scared_idle';
          tScale = 1.0;
        }
      } else if (isPistol) {
        if (isRunning && Math.abs(turnRate) > 0.72 && getClip('pistol_run_arc')) {
          wantState = 'pistol_run_arc';
          tScale = Math.max(0.82, Math.min(1.42, cyclesPerSec * getClip('pistol_run_arc').dur));
          if (isReloading) wantUpper = 'rifle_reload';
          else if (isFiring) wantUpper = shootClipId;
        } else if (isRunning && getClip('pistol_run')) {
          wantState = 'pistol_run';
          tScale = Math.max(0.78, Math.min(isFastSprint ? 1.48 : 1.3, cyclesPerSec * getClip('pistol_run').dur));
          if (isReloading) wantUpper = 'rifle_reload';
          else if (isFiring) wantUpper = shootClipId;
        } else if (isWalking && getClip('pistol_walk')) {
          wantState = 'pistol_walk';
          tScale = Math.max(0.65, Math.min(1.35, cyclesPerSec * getClip('pistol_walk').dur));
          if (isReloading) wantUpper = 'rifle_reload';
          else if (isFiring) wantUpper = shootClipId;
        } else {
          wantState = isReloading ? 'rifle_reload'
            : (isFiring && getClip(shootClipId) ? shootClipId
            : (isAiming && getClip('pistol_aim_idle') ? 'pistol_aim_idle'
            : (getClip('pistol_idle') ? 'pistol_idle' : 'idle')));
          tScale = 1.0;
        }
      } else if (isLongWeapon) {
        if (isFastSprint && getClip('rifle_sprint')) {
          wantState = 'rifle_sprint';
          tScale = Math.max(0.85, Math.min(1.4, cyclesPerSec * getClip('rifle_sprint').dur));
          if (isReloading) wantUpper = 'rifle_reload';
          else if (isFiring) wantUpper = shootClipId;
        } else if (isRunning && getClip('rifle_run')) {
          wantState = 'rifle_run';
          tScale = Math.max(0.75, Math.min(1.3, cyclesPerSec * getClip('rifle_run').dur));
          if (isReloading) wantUpper = 'rifle_reload';
          else if (isFiring) wantUpper = shootClipId;
        } else if (isWalking && getClip('rifle_walk')) {
          wantState = 'rifle_walk';
          tScale = Math.max(0.65, Math.min(1.35, cyclesPerSec * getClip('rifle_walk').dur));
          if (isReloading) wantUpper = 'rifle_reload';
          else if (isFiring) wantUpper = shootClipId;
        } else {
          wantState = isReloading ? 'rifle_reload'
            : (isFiring && getClip(shootClipId) ? shootClipId
            : (isAiming && getClip('rifle_aim_idle') ? 'rifle_aim_idle'
            : (getClip('rifle_idle') ? 'rifle_idle' : 'idle')));
          tScale = 1.0;
        }
      } else {
        if (isFastSprint && getClip('sprint')) {
          wantState = 'sprint';
          tScale = Math.max(0.82, Math.min(1.35, cyclesPerSec * getClip('sprint').dur));
        } else if (isRunning && getClip('run')) {
          wantState = 'run';
          tScale = Math.max(0.72, Math.min(1.25, cyclesPerSec * getClip('run').dur));
        } else if (isWalking) {
          if (isInjured && getClip('npc_injured_walk')) {
            wantState = 'npc_injured_walk';
            tScale = Math.max(0.65, Math.min(1.2, cyclesPerSec * getClip('npc_injured_walk').dur));
          } else if (isFemale && getClip('npc_walk_female')) {
            wantState = 'npc_walk_female';
            tScale = Math.max(0.60, Math.min(1.25, cyclesPerSec * getClip('npc_walk_female').dur));
          } else if (getClip('walk')) {
            wantState = 'walk';
            tScale = Math.max(0.58, Math.min(1.25, cyclesPerSec * getClip('walk').dur));
          }
        } else {
          const moodClip = npcMood ? ('npc_' + npcMood) : '';
          if (moodClip && getClip(moodClip)) {
            wantState = moodClip;
          } else if (turnRate < -1.15 && getClip('turn_right')) {
            wantState = 'turn_right';
          } else if (isFemale && getClip('npc_idle_female')) {
            wantState = 'npc_idle_female';
          } else {
            wantState = 'idle';
          }
          tScale = 1.0;
        }
      }
    }

    const curClip = getClip(wantState) || getClip('idle');
    if (!curClip) return false;

    // Transição suave (crossfade SLERP) ao trocar de estado
    if (n._mixState !== wantState) {
      if (n._mixState && getClip(n._mixState)) {
        n._mixPrevState = n._mixState;
        n._mixPrevTime = n._mixTime || 0;
        n._mixFade = 0;
        n._mixFadeDur = (wantState === 'punch' || wantState === 'roll' || wantState === 'jump' || wantState === 'hit_react')
          ? 0.08
          : (wantState === 'firing_rifle' || wantState === 'pistol_shoot' ? 0.11 : 0.18);
      } else {
        n._mixPrevState = null;
        n._mixFade = 1;
        n._mixFadeDur = 0.18;
      }
      n._mixState = wantState;
      const isLoco = (s) => s && (s.includes('walk') || s.includes('run'));
      if (isLoco(n._mixPrevState) && isLoco(wantState)) {
        const prevC = getClip(n._mixPrevState);
        const phaseFrac = prevC ? (((n._mixPrevTime || 0) % prevC.dur) / prevC.dur) : 0;
        n._mixTime = phaseFrac * curClip.dur;
      } else {
        n._mixTime = 0;
      }
    }

    n._mixTime = (n._mixTime || 0) + dt * tScale;
    if (curClip.loop) {
      n._mixTime = n._mixTime % curClip.dur;
    }

    let dy = sampleClipInto(curClip, n._mixTime, _poseCur);

    // Crossfade SLERP com estado anterior
    if (n._mixPrevState && n._mixFade < 1) {
      const prevClip = getClip(n._mixPrevState);
      if (prevClip) {
        n._mixPrevTime = (n._mixPrevTime || 0) + dt;
        const prevDy = sampleClipInto(prevClip, n._mixPrevTime, _posePrev);
        const fadeDur = n._mixFadeDur || 0.18;
        n._mixFade = Math.min(1, n._mixFade + dt / fadeDur);
        const w = n._mixFade * n._mixFade * (3 - 2 * n._mixFade);
        dy = prevDy + (dy - prevDy) * w;
        for (let bi = 0; bi < boneOrder.length; bi++) {
          const key = boneOrder[bi];
          if (!_poseFinal[key]) _poseFinal[key] = new THREE.Quaternion();
          _poseFinal[key].copy(_posePrev[key]).slerp(_poseCur[key], w).normalize();
        }
        if (n._mixFade >= 1) n._mixPrevState = null;
      } else {
        n._mixPrevState = null;
        for (let bi = 0; bi < boneOrder.length; bi++) {
          const key = boneOrder[bi];
          if (!_poseFinal[key]) _poseFinal[key] = new THREE.Quaternion();
          _poseFinal[key].copy(_poseCur[key]);
        }
      }
    } else {
      for (let bi = 0; bi < boneOrder.length; bi++) {
        const key = boneOrder[bi];
        if (!_poseFinal[key]) _poseFinal[key] = new THREE.Quaternion();
        _poseFinal[key].copy(_poseCur[key]);
      }
    }

    // Camada superior Mixamo armada (atirando andando/correndo/agachado)
    if (wantUpper && !lowerBodyOnly) {
      const uClip = getClip(wantUpper);
      if (uClip) {
        if (n._mixUpperState !== wantUpper) {
          n._mixUpperState = wantUpper;
          n._mixUpperTime = 0;
        }
        n._mixUpperTime = ((n._mixUpperTime || 0) + dt) % uClip.dur;
        sampleClipInto(uClip, n._mixUpperTime, _poseUpper);
        for (let bi = 0; bi < boneOrder.length; bi++) {
          const key = boneOrder[bi];
          if (UPPER_BODY_KEYS.has(key) && _poseUpper[key]) {
            if (!_poseFinal[key]) _poseFinal[key] = new THREE.Quaternion();
            _poseFinal[key].copy(_poseUpper[key]);
          }
        }
      }
    } else {
      n._mixUpperState = null;
    }

    // Deslocamento vertical do quadril calibrado por estado
    if (n.customRoot && typeof n.customBaseY === 'number') {
      const isLowBody = wantState.startsWith('death_') || wantState === 'crouch_death' || wantState === 'running_dive_roll' || wantState === 'explosion_knockdown' || wantState === 'car_eject' || wantState === 'eject_impact' || wantState === 'get_up';
      const isMidLow = wantState.startsWith('crouch_') || wantState.startsWith('hit_react') || wantState === 'npc_sit_idle';
      const minDy = isLowBody ? -0.95 : (isMidLow ? -0.58 : -0.32);
      const maxDy = (wantState === 'jump') ? 0.08 : 0.20;
      const clampedDy = Math.max(minDy, Math.min(maxDy, dy));
      n.customRoot.position.y = n.customBaseY + clampedDy;
    }

    // Aplica deltas relativos ao pai em cada osso do customRig
    const r = n.customRig;
    for (let bi = 0; bi < boneOrder.length; bi++) {
      const key = boneOrder[bi];
      if (lowerBodyOnly && UPPER_BODY_KEYS.has(key)) continue;
      const boneName = r[key];
      if (!boneName) continue;
      const pk = resolveParentKey(n, key);
      const wd = _poseFinal[key];
      if (pk && _poseFinal[pk]) {
        _invParent.copy(_poseFinal[pk]).invert();
        _relQ.copy(_invParent).multiply(wd).normalize();
      } else {
        _relQ.copy(wd);
      }
      applyWorldDeltaQuat(n, boneName, _relQ);
    }

    // Piscar natural dos olhos
    n.blinkTimer = (n.blinkTimer || 2.5) - dt;
    if (n.blinkTimer <= 0) n.blinkTimer = 2.4 + Math.random() * 2.2;
    if (r.eyelidL && r.eyelidR) {
      const blinking = n.blinkTimer < 0.14;
      const lidS = blinking ? Math.sin((n.blinkTimer / 0.14) * Math.PI) : 0.04;
      r.eyelidL.visible = blinking;
      r.eyelidR.visible = blinking;
      r.eyelidL.scale.y = Math.max(0.04, lidS);
      r.eyelidR.scale.y = Math.max(0.04, lidS);
    }

    return lowerBodyOnly ? 'lower' : true;
  }

  function resetState(n) {
    if (!n) return;
    n._mixState = null;
    n._mixPrevState = null;
    n._mixUpperState = null;
    n._mixTime = 0;
    n._mixPrevTime = 0;
    n._mixUpperTime = 0;
    n._mixFade = 1;
    n._mixPunchTimer = 0;
    n._mixFireTimer = 0;
    n._mixHitTimer = 0;
    n._mixReloadTimer = 0;
    n._mixKnockdownTimer = 0;
    n._mixBlockTimer = 0;
    n._mixDiveRollTimer = 0;
    n._mixEjectAirTimer = 0;
    n._mixEjectImpactTimer = 0;
    n._mixGetUpTimer = 0;
    n._mixGetUpPending = false;
    n._mixDeathActive = false;
    n._mixDeathClip = null;
  }

  window.BrasilMixamo = {
    isReady: () => !!rawData,
    getClipCount: () => rawData && rawData.clips ? Object.keys(rawData.clips).length : 0,
    updatePlayer,
    triggerPunch,
    triggerFirePose,
    triggerReload,
    triggerHitReact,
    triggerBlock,
    triggerDiveRoll,
    triggerVehicleEject,
    triggerEjectImpact,
    triggerExplosionKnockdown,
    triggerDeath,
    triggerDeathFront,
    resetState
  };
})();
