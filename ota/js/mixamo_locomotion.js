(() => {
  'use strict';

  // =========================================================================
  // MOTOR DE MOBILIDADE MIXAMO (idle / walk / run / punch)
  // Retargeting quaternion exato (pose neutra -> world-delta -> rel-delta)
  // com crossfade SLERP suave, máscara de camada superior (armas/portas)
  // e zero-GC para 60 FPS nos protagonistas GTA V (Franklin/Michael/Trevor/Peds).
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
    if (!rawData || !rawData.clips || !rawData.clips[clipId]) return null;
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

  function triggerPunch(n) {
    if (!n || !rawData || !getClip('punch')) return false;
    if (n._mixState && n._mixState !== 'punch') {
      n._mixPrevState = n._mixState;
      n._mixPrevTime = n._mixTime || 0;
    }
    n._mixState = 'punch';
    n._mixTime = 0;
    n._mixFade = 0;
    n._mixFadeDur = 0.09;
    // Clip original tem 2.3s; executamos o trecho de impacto principal (~1.35s) a 1.65x (~0.82s)
    n._mixPunchTimer = 0.82;
    return true;
  }

  function triggerFirePose(n, durSec = 0.42) {
    if (!n || !rawData || !getClip('firing_rifle')) return false;
    n._mixFireTimer = Math.max(n._mixFireTimer || 0, durSec);
    return true;
  }

  function triggerDeathFront(n) {
    if (!n || !rawData || !getClip('death_front')) return false;
    if (n._mixState !== 'death_front') {
      n._mixPrevState = n._mixState || 'idle';
      n._mixPrevTime = n._mixTime || 0;
      n._mixState = 'death_front';
      n._mixTime = 0;
      n._mixFade = 0;
      n._mixFadeDur = 0.12;
    }
    n._mixDeathActive = true;
    return true;
  }

  /**
   * Aplica a mobilidade Mixamo sobre um personagem customRig (ex: protagonista GTA V).
   * opts: { speed, isSprinting, phaseRate, lowerBodyOnly, forceIdle, armed, weaponCat, isFiring, isDead }
   * Retorna true se aplicou a pose completa; 'lower' se aplicou apenas metade inferior.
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
    const isLongWeapon = armed && o.weaponCat !== 'Pistola' && o.weaponCat !== 'Revólver';
    const isDead = !!o.isDead || !!n._mixDeathActive;

    if ((n._mixFireTimer || 0) > 0) n._mixFireTimer = Math.max(0, n._mixFireTimer - dt);
    const isFiring = armed && (!!o.isFiring || (n._mixFireTimer || 0) > 0);

    // Decide estado alvo (corpo inteiro ou camada inferior) + camada superior armada (Mixamo!)
    let wantState = 'idle';
    let wantUpper = null;
    let tScale = 1.0;

    if (isDead && getClip('death_front')) {
      wantState = 'death_front';
      tScale = 1.0;
    } else if (!forceIdle && !lowerBodyOnly && !armed && (n._mixPunchTimer || 0) > 0) {
      wantState = 'punch';
      tScale = 1.65;
      n._mixPunchTimer = Math.max(0, n._mixPunchTimer - dt);
    } else if (!forceIdle) {
      const cyclesPerSec = phaseRate > 0 ? (phaseRate / (Math.PI * 2)) : (speed * 0.42);
      if ((isSprinting || speed >= 4.4) && getClip('run')) {
        wantState = 'run';
        const runClip = getClip('run');
        tScale = Math.max(0.72, Math.min(1.22, cyclesPerSec * runClip.dur));
        if (armed) {
          wantUpper = isFiring && getClip('firing_rifle')
            ? 'firing_rifle'
            : (isLongWeapon && getClip('rifle_idle') ? 'rifle_idle' : (getClip('armed_idle') ? 'armed_idle' : 'rifle_idle'));
        }
      } else if (speed >= 0.30 && getClip('walk')) {
        wantState = 'walk';
        const walkClip = getClip('walk');
        tScale = Math.max(0.58, Math.min(1.25, cyclesPerSec * walkClip.dur));
        if (armed) {
          wantUpper = isFiring && getClip('firing_rifle')
            ? 'firing_rifle'
            : (isLongWeapon && getClip('rifle_idle') ? 'rifle_idle' : (getClip('armed_idle') ? 'armed_idle' : 'rifle_idle'));
        }
      } else {
        if (armed) {
          if (isFiring && getClip('firing_rifle')) wantState = 'firing_rifle';
          else if (isLongWeapon && getClip('rifle_idle')) wantState = 'rifle_idle';
          else if (getClip('armed_idle')) wantState = 'armed_idle';
          else wantState = 'idle';
        } else {
          wantState = 'idle';
        }
        tScale = 1.0;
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
        n._mixFadeDur = (wantState === 'punch') ? 0.09 : (n._mixState === 'punch' ? 0.16 : 0.20);
      } else {
        n._mixPrevState = null;
        n._mixFade = 1;
        n._mixFadeDur = 0.20;
      }
      n._mixState = wantState;
      // Mantém fase proporcional entre walk <-> run para não dar "pulo" nas pernas
      if ((n._mixPrevState === 'walk' && wantState === 'run') || (n._mixPrevState === 'run' && wantState === 'walk')) {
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
        const fadeDur = n._mixFadeDur || 0.20;
        n._mixFade = Math.min(1, n._mixFade + dt / fadeDur);
        // Smoothstep para transição ainda mais orgânica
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

    // Camada superior Mixamo armada enquanto anda/corre (pernas walk/run + tronco/braços rifle_idle/armed_idle/firing_rifle)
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

    // Aplica deslocamento vertical do quadril (em death_front permite cair até o solo -0.92m!)
    if (n.customRoot && typeof n.customBaseY === 'number') {
      const minDy = (wantState === 'death_front') ? -0.95 : -0.28;
      const clampedDy = Math.max(minDy, Math.min(0.20, dy));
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

    // Mantém olhos piscando naturalmente mesmo sob controle do Mixamo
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
    n._mixDeathActive = false;
  }

  window.BrasilMixamo = {
    isReady: () => !!rawData,
    updatePlayer,
    triggerPunch,
    triggerFirePose,
    triggerDeathFront,
    resetState
  };
})();
