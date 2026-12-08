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

  // 2-Bone Analytical IK em espaço de mundo para braço segurando guarda-mão da arma (independe do eixo local do rig!)
  const _ikA = new THREE.Vector3();
  const _ikB = new THREE.Vector3();
  const _ikC = new THREE.Vector3();
  const _ikDir = new THREE.Vector3();
  const _ikBend = new THREE.Vector3();
  const _ikBTarget = new THREE.Vector3();
  const _ikV1 = new THREE.Vector3();
  const _ikV2 = new THREE.Vector3();
  const _ikDeltaQ = new THREE.Quaternion();
  const _ikParentQ = new THREE.Quaternion();
  const _ikBoneQ = new THREE.Quaternion();

  function solveTwoBoneArmIK(armBone, foreBone, handBone, targetWorldPos, poleDirWorld) {
    if (!armBone || !foreBone || !handBone || !targetWorldPos) return false;
    armBone.updateMatrixWorld(true);
    armBone.getWorldPosition(_ikA);
    foreBone.getWorldPosition(_ikB);
    handBone.getWorldPosition(_ikC);

    const len1 = _ikA.distanceTo(_ikB);
    const len2 = _ikB.distanceTo(_ikC);
    if (len1 < 0.05 || len2 < 0.05) return false;

    _ikDir.copy(targetWorldPos).sub(_ikA);
    const rawDist = _ikDir.length();
    if (rawDist < 0.04) return false;
    _ikDir.divideScalar(rawDist);

    const maxReach = (len1 + len2) * 0.992;
    const minReach = Math.max(0.06, Math.abs(len1 - len2) + 0.02);
    const dist = clamp(rawDist, minReach, maxReach);

    // Eixo de dobra do cotovelo perpendicular a dirAT (aponta para baixo/fora)
    if (poleDirWorld && poleDirWorld.lengthSq() > 1e-4) {
      _ikBend.copy(poleDirWorld);
    } else {
      _ikBend.set(0, -1, 0);
    }
    const dotP = _ikBend.dot(_ikDir);
    _ikBend.addScaledVector(_ikDir, -dotP);
    if (_ikBend.lengthSq() < 1e-5) {
      _ikBend.set(0, -1, 0).addScaledVector(_ikDir, _ikDir.y);
    }
    _ikBend.normalize();

    const cosAlpha = clamp((len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist), -1, 1);
    const sinAlpha = Math.sqrt(Math.max(0, 1 - cosAlpha * cosAlpha));
    _ikBTarget.copy(_ikA)
      .addScaledVector(_ikDir, len1 * cosAlpha)
      .addScaledVector(_ikBend, len1 * sinAlpha);

    // 1) Rotaciona o braço superior (armBone) para alinhar ombro->cotovelo com ombro->B_target
    _ikV1.copy(_ikB).sub(_ikA).normalize();
    _ikV2.copy(_ikBTarget).sub(_ikA).normalize();
    _ikDeltaQ.setFromUnitVectors(_ikV1, _ikV2);
    if (armBone.parent) {
      armBone.parent.getWorldQuaternion(_ikParentQ);
      armBone.getWorldQuaternion(_ikBoneQ);
      _ikBoneQ.premultiply(_ikDeltaQ);
      armBone.quaternion.copy(_ikParentQ).invert().multiply(_ikBoneQ).normalize();
      armBone.updateMatrixWorld(true);
    }

    // 2) Rotaciona o antebraço (foreBone) para alinhar cotovelo->pulso com cotovelo->targetWorldPos
    foreBone.getWorldPosition(_ikB);
    handBone.getWorldPosition(_ikC);
    _ikV1.copy(_ikC).sub(_ikB);
    _ikV2.copy(targetWorldPos).sub(_ikB);
    if (_ikV1.lengthSq() > 1e-5 && _ikV2.lengthSq() > 1e-5) {
      _ikV1.normalize();
      _ikV2.normalize();
      _ikDeltaQ.setFromUnitVectors(_ikV1, _ikV2);
      if (foreBone.parent) {
        foreBone.parent.getWorldQuaternion(_ikParentQ);
        foreBone.getWorldQuaternion(_ikBoneQ);
        _ikBoneQ.premultiply(_ikDeltaQ);
        foreBone.quaternion.copy(_ikParentQ).invert().multiply(_ikBoneQ).normalize();
        foreBone.updateMatrixWorld(true);
      }
    }
    return true;
  }

  window.BrasilIK = {
    applyFootIK,
    applyAimIK,
    applySteeringIK,
    solveTwoBoneArmIK
  };
})();
