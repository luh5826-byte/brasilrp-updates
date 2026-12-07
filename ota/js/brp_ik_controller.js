(() => {
  'use strict';

  // =========================================================================
  // BRASIL RP — CINEMÁTICA INVERSA (FOOT IK + AIM IK + STEERING WHEEL IK)
  // Inspirado em jsantell/THREE.IK (FABRIK / 2-Bone IK) para Three.js r128
  // =========================================================================

  if (typeof THREE === 'undefined') return;

  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler(0, 0, 0, 'YXZ');

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  // Foot IK em rampas e escadas: ajusta flexão das pernas pela diferença de altura esquerda/direita
  function applyFootIK(entity, dt, getGroundFn) {
    if (!entity || !entity.customRig || !entity.bones || !entity.pos) return;
    if (!entity.grounded || entity.inCar || entity.dead || entity._ragdollActive) return;
    if (typeof getGroundFn !== 'function') return;

    const yaw = entity.yaw || 0;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const footOff = 0.22;

    const lx = entity.pos.x + cosY * footOff;
    const lz = entity.pos.z - sinY * footOff;
    const rx = entity.pos.x - cosY * footOff;
    const rz = entity.pos.z + sinY * footOff;

    const baseY = entity.pos.y;
    const gyL = getGroundFn(lx, lz, baseY);
    const gyR = getGroundFn(rx, rz, baseY);
    if (!Number.isFinite(gyL) || !Number.isFinite(gyR)) return;

    const diffL = clamp(gyL - baseY, -0.28, 0.28);
    const diffR = clamp(gyR - baseY, -0.28, 0.28);

    entity._ikFootL = (entity._ikFootL || 0) + (diffL - (entity._ikFootL || 0)) * Math.min(1, (dt || 0.016) * 14);
    entity._ikFootR = (entity._ikFootR || 0) + (diffR - (entity._ikFootR || 0)) * Math.min(1, (dt || 0.016) * 14);

    const r = entity.customRig;
    const bones = entity.bones;

    const bendLeg = (thighKey, calfKey, footKey, elev) => {
      if (Math.abs(elev) < 0.025) return;
      const bend = clamp(elev * 2.1, -0.35, 0.55);
      if (r[thighKey] && bones[r[thighKey]]) {
        _e.set(-bend * 0.75, 0, 0, 'YXZ');
        _q.setFromEuler(_e);
        bones[r[thighKey]].quaternion.multiply(_q);
      }
      if (r[calfKey] && bones[r[calfKey]]) {
        _e.set(Math.max(0, bend * 1.15), 0, 0, 'YXZ');
        _q.setFromEuler(_e);
        bones[r[calfKey]].quaternion.multiply(_q);
      }
      if (r[footKey] && bones[r[footKey]]) {
        _e.set(-bend * 0.35, 0, 0, 'YXZ');
        _q.setFromEuler(_e);
        bones[r[footKey]].quaternion.multiply(_q);
      }
    };

    bendLeg('thighL', 'calfL', 'footL', entity._ikFootL);
    bendLeg('thighR', 'calfR', 'footR', entity._ikFootR);
  }

  // Aim IK superior: acompanha o pitch vertical da câmera ao mirar com arma
  function applyAimIK(entity, camPitch, isArmed, dt) {
    if (!entity || !entity.customRig || !entity.bones || entity.dead || entity._ragdollActive) return;
    const targetPitch = isArmed ? clamp((camPitch || 0) * 0.65, -0.48, 0.42) : 0;
    entity._ikAimPitch = (entity._ikAimPitch || 0) + (targetPitch - (entity._ikAimPitch || 0)) * Math.min(1, (dt || 0.016) * 12);
    if (Math.abs(entity._ikAimPitch) < 0.01) return;

    const r = entity.customRig;
    const bones = entity.bones;
    const applyPitch = (key, weight) => {
      if (!r[key] || !bones[r[key]]) return;
      _e.set(entity._ikAimPitch * weight, 0, 0, 'YXZ');
      _q.setFromEuler(_e);
      bones[r[key]].quaternion.multiply(_q);
    };
    applyPitch('spine', 0.35);
    applyPitch('chest', 0.45);
    applyPitch('head', 0.30);
  }

  // Steering Wheel IK: mãos e braços acompanham o ângulo do volante ao dirigir
  function applySteeringIK(entity, steerAngle, dt) {
    if (!entity || !entity.customRig || !entity.bones || !entity.inCar) return;
    const target = clamp((steerAngle || 0) * 1.35, -0.75, 0.75);
    entity._ikSteer = (entity._ikSteer || 0) + (target - (entity._ikSteer || 0)) * Math.min(1, (dt || 0.016) * 14);

    const r = entity.customRig;
    const bones = entity.bones;
    const s = entity._ikSteer;
    if (r.armL && bones[r.armL]) {
      _e.set(-0.62 - s * 0.28, s * 0.22, 0.18, 'YXZ');
      _q.setFromEuler(_e);
      bones[r.armL].quaternion.multiply(_q);
    }
    if (r.armR && bones[r.armR]) {
      _e.set(-0.62 + s * 0.28, s * 0.22, -0.18, 'YXZ');
      _q.setFromEuler(_e);
      bones[r.armR].quaternion.multiply(_q);
    }
  }

  window.BrasilIK = {
    applyFootIK,
    applyAimIK,
    applySteeringIK
  };
})();
