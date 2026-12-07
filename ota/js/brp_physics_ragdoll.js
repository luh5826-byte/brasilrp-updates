(() => {
  'use strict';

  // =========================================================================
  // BRASIL RP — MOTOR DE RAGDOLL ARTICULADO & SUSPENSÃO FÍSICA 4 RODAS
  // Inspirado em Rapier/Jolt + Raycast Vehicle Suspension (60 FPS mobile)
  // =========================================================================

  if (typeof THREE === 'undefined') return;

  const activeRagdolls = new Map(); // entity -> state
  const _tmpQ = new THREE.Quaternion();
  const _tmpE = new THREE.Euler(0, 0, 0, 'YXZ');

  function triggerRagdoll(entity, impulseX = 0, impulseY = 3.2, impulseZ = 0, duration = 2.6) {
    if (!entity || !entity.pos) return;
    const st = {
      timer: duration,
      maxDur: duration,
      vx: impulseX,
      vy: Math.max(1.2, impulseY),
      vz: impulseZ,
      angPitch: (Math.random() - 0.5) * 4.5,
      angRoll: (Math.random() - 0.5) * 5.2,
      pitch: 0,
      roll: 0,
      limbPhase: Math.random() * 6.28,
      settled: false,
      bounces: 0
    };
    activeRagdolls.set(entity, st);
    entity._ragdollActive = true;
  }

  function stopRagdoll(entity) {
    if (!entity) return;
    activeRagdolls.delete(entity);
    entity._ragdollActive = false;
    if (entity.mesh) {
      entity.mesh.rotation.x = 0;
      entity.mesh.rotation.z = 0;
    }
  }

  function isRagdollActive(entity) {
    return Boolean(entity && activeRagdolls.has(entity));
  }

  function applyRagdollLimbPose(entity, st) {
    const r = entity.customRig;
    const bones = entity.bones;
    const initQ = entity.boneInitQ;
    if (!r || !bones || !initQ) return;

    const spd = Math.hypot(st.vx, st.vy, st.vz);
    const flail = Math.min(1.0, spd * 0.14);
    const ph = st.limbPhase;

    const setBoneRot = (key, rx, ry, rz) => {
      const bName = r[key];
      if (!bName || !bones[bName] || !initQ[bName]) return;
      _tmpE.set(rx, ry, rz, 'YXZ');
      _tmpQ.setFromEuler(_tmpE);
      bones[bName].quaternion.copy(initQ[bName]).multiply(_tmpQ);
    };

    // Pose orgânica de queda / impacto no solo
    const limp = st.settled ? 0.35 : 1.0;
    setBoneRot('spine', 0.25 * limp + Math.sin(ph) * 0.18 * flail, 0, Math.cos(ph * 0.8) * 0.15 * flail);
    setBoneRot('head', -0.3 * limp + Math.cos(ph * 1.3) * 0.35 * flail, Math.sin(ph) * 0.25 * flail, 0);
    setBoneRot('armL', -0.85 * limp + Math.sin(ph * 1.4) * 0.65 * flail, 0, 0.55 + Math.cos(ph) * 0.35 * flail);
    setBoneRot('armR', -0.75 * limp + Math.cos(ph * 1.5) * 0.65 * flail, 0, -0.55 - Math.sin(ph) * 0.35 * flail);
    setBoneRot('foreL', -0.55 * limp, 0, 0);
    setBoneRot('foreR', -0.62 * limp, 0, 0);
    setBoneRot('thighL', 0.42 * limp + Math.sin(ph * 1.1) * 0.45 * flail, 0, 0.18);
    setBoneRot('thighR', 0.28 * limp + Math.cos(ph * 1.1) * 0.45 * flail, 0, -0.18);
    setBoneRot('calfL', 0.65 * limp, 0, 0);
    setBoneRot('calfR', 0.48 * limp, 0, 0);
  }

  function updateRagdolls(dt, getGroundFn) {
    if (activeRagdolls.size === 0) return;
    const clampedDt = Math.min(0.05, dt || 0.016);

    activeRagdolls.forEach((st, entity) => {
      st.timer -= clampedDt;
      st.limbPhase += clampedDt * (st.settled ? 1.2 : 9.5);

      // Gravidade e integração
      st.vy -= 21.0 * clampedDt;
      entity.pos.x += st.vx * clampedDt;
      entity.pos.y += st.vy * clampedDt;
      entity.pos.z += st.vz * clampedDt;

      const gy = typeof getGroundFn === 'function'
        ? (getGroundFn(entity.pos.x, entity.pos.z, entity.pos.y) ?? 0)
        : 0;

      if (entity.pos.y <= gy + 0.12) {
        entity.pos.y = gy + 0.12;
        if (Math.abs(st.vy) > 2.2 && st.bounces < 2) {
          st.vy = -st.vy * 0.34;
          st.vx *= 0.62;
          st.vz *= 0.62;
          st.angPitch *= 0.45;
          st.angRoll *= 0.45;
          st.bounces++;
        } else {
          st.vy = 0;
          const damp = Math.exp(-clampedDt * 7.5);
          st.vx *= damp;
          st.vz *= damp;
          st.angPitch *= damp;
          st.angRoll *= damp;
          st.settled = true;
        }
      }

      // Inclina o corpo até deitar no chão (~1.48 rad)
      if (!st.settled) {
        st.pitch += st.angPitch * clampedDt;
        st.roll += st.angRoll * clampedDt;
      } else {
        const targetPitch = st.pitch >= 0 ? 1.48 : -1.48;
        st.pitch += (targetPitch - st.pitch) * Math.min(1, clampedDt * 8.0);
        st.roll += (0 - st.roll) * Math.min(1, clampedDt * 6.0);
      }

      if (entity.mesh) {
        entity.mesh.position.copy(entity.pos);
        entity.mesh.rotation.x = Math.max(-1.55, Math.min(1.55, st.pitch));
        entity.mesh.rotation.z = Math.max(-1.2, Math.min(1.2, st.roll));
      }

      applyRagdollLimbPose(entity, st);

      if (st.timer <= 0 && !entity.dead) {
        stopRagdoll(entity);
      }
    });
  }

  // Suspensão independente 4 rodas (amostra 4 cantos + pitch de aceleração/freio + roll lateral)
  function updateVehicleSuspension(car, dt, getGroundFn) {
    if (!car || !car.mesh || car.isHelicopter || car.rolloverActive) return;
    const cDt = Math.min(0.05, dt || 0.016);
    const spd = car.speed || 0;
    const prevSpd = car._suspPrevSpd !== undefined ? car._suspPrevSpd : spd;
    const accel = (spd - prevSpd) / Math.max(0.008, cDt);
    car._suspPrevSpd = spd;

    // Alvo de pitch (nariz sobe ao acelerar, mergulha ao frear) e roll (inclina em curva)
    const targetPitch = Math.max(-0.11, Math.min(0.11, -accel * 0.0032));
    const steer = car.steerAngle || 0;
    const latForce = steer * spd * 0.022;
    const targetRoll = Math.max(-0.14, Math.min(0.14, latForce));

    // Inclinação do terreno nos 4 cantos do chassi
    let terrainPitch = 0;
    let terrainRoll = 0;
    if (typeof getGroundFn === 'function' && car.grounded !== false) {
      const sinY = Math.sin(car.yaw || 0);
      const cosY = Math.cos(car.yaw || 0);
      const halfL = car.isMoto ? 0.85 : 1.75;
      const halfW = car.isMoto ? 0.25 : 0.88;
      const py = car.pos.y;
      const gF = getGroundFn(car.pos.x + sinY * halfL, car.pos.z + cosY * halfL, py);
      const gB = getGroundFn(car.pos.x - sinY * halfL, car.pos.z - cosY * halfL, py);
      const gR = getGroundFn(car.pos.x + cosY * halfW, car.pos.z - sinY * halfW, py);
      const gL = getGroundFn(car.pos.x - cosY * halfW, car.pos.z + sinY * halfW, py);
      if (Number.isFinite(gF) && Number.isFinite(gB)) {
        terrainPitch = Math.max(-0.35, Math.min(0.35, Math.atan2(gB - gF, halfL * 2)));
      }
      if (Number.isFinite(gR) && Number.isFinite(gL) && !car.isMoto) {
        terrainRoll = Math.max(-0.28, Math.min(0.28, Math.atan2(gL - gR, halfW * 2)));
      }
    }

    // Inclinação física permanente de pneus murchos/estourados (cada canto furado rebaixa o chassi!)
    let flatPitch = 0;
    let flatRoll = 0;
    let rimRumble = 0;
    if (car._flatTires) {
      const ft = car._flatTires;
      const fl = ft.fl ? 1 : 0, fr = ft.fr ? 1 : 0, rl = ft.rl ? 1 : 0, rr = ft.rr ? 1 : 0;
      const totalFlat = fl + fr + rl + rr;
      if (totalFlat > 0) {
        flatPitch = ((fl + fr) - (rl + rr)) * 0.048; // frente furada -> nariz abaixa; traseira furada -> traseira abaixa
        flatRoll = ((fl + rl) - (fr + rr)) * 0.068;  // esquerda furada -> tomba pra esquerda
        // Vibração do aro metálico raspando no asfalto em movimento + puxa a direção para o lado furado!
        if (Math.abs(spd) > 1.5) {
          rimRumble = Math.sin(performance.now() * 0.045) * 0.016 * Math.min(2, totalFlat);
          if (Math.abs(flatRoll) > 0.01) {
            car.yaw = (car.yaw || 0) - Math.sign(flatRoll) * 0.14 * cDt * Math.min(1, Math.abs(spd) / 14);
          }
          // Limita velocidade máxima com pneu furado
          const capFactor = Math.max(0.45, 1.0 - totalFlat * 0.18);
          if (car.maxTopSpeedMs && Math.abs(car.speed) > car.maxTopSpeedMs * capFactor) {
            car.speed *= Math.exp(-cDt * 2.5);
          }
        }
      }
    }

    // Mola amortecida (spring-damper)
    car._suspPitch = car._suspPitch || 0;
    car._suspPitchVel = car._suspPitchVel || 0;
    car._suspRoll = car._suspRoll || 0;
    car._suspRollVel = car._suspRollVel || 0;

    const kSpring = 48.0;
    const kDamp = 9.5;
    const pGoal = targetPitch + terrainPitch + flatPitch + rimRumble;
    const rGoal = targetRoll + terrainRoll + flatRoll + rimRumble * 0.8;

    car._suspPitchVel += ((pGoal - car._suspPitch) * kSpring - car._suspPitchVel * kDamp) * cDt;
    car._suspPitch += car._suspPitchVel * cDt;

    car._suspRollVel += ((rGoal - car._suspRoll) * kSpring - car._suspRollVel * kDamp) * cDt;
    car._suspRoll += car._suspRollVel * cDt;

    // Aplica suavemente no chassi (se a moto já usa car.roll para deitar na curva, preserva)
    car.mesh.rotation.x = car._suspPitch;
    if (!car.isMoto) {
      car.mesh.rotation.z = car._suspRoll;
    }
  }

  // Impulso elástico carro × carro
  function resolveVehicleToVehicleImpact(carA, carB) {
    if (!carA || !carB || carA === carB) return false;
    const dx = carB.pos.x - carA.pos.x;
    const dz = carB.pos.z - carA.pos.z;
    const dist = Math.hypot(dx, dz);
    const minDist = (carA.isMoto ? 1.3 : 2.3) + (carB.isMoto ? 1.3 : 2.3);
    if (dist <= 0.001 || dist >= minDist) return false;

    const nx = dx / dist;
    const nz = dz / dist;
    const overlap = (minDist - dist) * 0.52;
    carA.pos.x -= nx * overlap;
    carA.pos.z -= nz * overlap;
    carB.pos.x += nx * overlap;
    carB.pos.z += nz * overlap;

    const relSpd = Math.abs((carA.speed || 0) - (carB.speed || 0));
    if (relSpd > 2.0) {
      const impulse = Math.min(12.0, relSpd * 0.45);
      carA.speed = (carA.speed || 0) * 0.55;
      carB.speed = (carB.speed || 0) * 0.55;
      carA._suspPitchVel = (carA._suspPitchVel || 0) + impulse * 0.14;
      carB._suspPitchVel = (carB._suspPitchVel || 0) - impulse * 0.14;
    }
    return true;
  }

  window.BrasilPhysics = {
    triggerRagdoll,
    stopRagdoll,
    isRagdollActive,
    updateRagdolls,
    updateVehicleSuspension,
    resolveVehicleToVehicleImpact,
    getActiveRagdollCount: () => activeRagdolls.size
  };
})();
