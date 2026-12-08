(() => {
  'use strict';

  // =========================================================================
  // BRASIL RP — MOTOR DE IA TÁTICA & NAVEGAÇÃO (Mugen87/yuka)
  // Steering behaviors para Polícia (Pursuit/Intercept) e Pedestres (Evade/Wander)
  // =========================================================================

  const hasYuka = typeof window.YUKA !== 'undefined';
  const entityManager = hasYuka ? new window.YUKA.EntityManager() : null;
  const agents = new WeakMap();
  const targetVehicle = hasYuka ? new window.YUKA.Vehicle() : null;
  const threatPosVec = hasYuka ? new window.YUKA.Vector3() : null;

  function getOrCreateAgent(entity, role = 'ped') {
    if (!hasYuka || !entity) return null;
    let rec = agents.get(entity);
    if (rec) return rec;

    const v = new window.YUKA.Vehicle();
    v.maxSpeed = role === 'police' ? 5.2 : 3.2;
    v.maxForce = role === 'police' ? 14.0 : 9.0;
    v.mass = 1.0;

    const wander = new window.YUKA.WanderBehavior(1.4, 2.5, 0.8);
    wander.weight = role === 'police' ? 0.25 : 0.75;
    v.steering.add(wander);

    const pursuit = new window.YUKA.PursuitBehavior(targetVehicle, 0.9);
    pursuit.active = false;
    pursuit.weight = 1.4;
    v.steering.add(pursuit);

    const evade = new window.YUKA.FleeBehavior(threatPosVec, 24.0);
    evade.active = false;
    evade.weight = 1.6;
    v.steering.add(evade);

    // Mantém apenas no WeakMap (evita vazamento infinito de entidades no EntityManager quando NPCs são descartados)
    rec = { vehicle: v, wander, pursuit, evade, role };
    agents.set(entity, rec);
    return rec;
  }

  function updateTargetPlayer(px, py, pz, vx, vz) {
    if (!hasYuka || !targetVehicle) return;
    targetVehicle.position.set(px || 0, py || 0, pz || 0);
    targetVehicle.velocity.set(vx || 0, 0, vz || 0);
  }

  function steerAgent(entity, mode, dt, threatX, threatZ) {
    if (!hasYuka || !entity || !entity.pos) return null;
    const rec = getOrCreateAgent(entity, mode === 'police' ? 'police' : 'ped');
    if (!rec) return null;

    const v = rec.vehicle;
    v.position.set(entity.pos.x, entity.pos.y, entity.pos.z);

    if (mode === 'police') {
      rec.pursuit.active = true;
      rec.evade.active = false;
      rec.wander.active = false;
      v.maxSpeed = 5.4;
    } else if (mode === 'flee' && Number.isFinite(threatX) && Number.isFinite(threatZ)) {
      threatPosVec.set(threatX, entity.pos.y, threatZ);
      rec.pursuit.active = false;
      rec.evade.active = true;
      rec.wander.active = false;
      v.maxSpeed = 4.5;
    } else {
      rec.pursuit.active = false;
      rec.evade.active = false;
      rec.wander.active = true;
      v.maxSpeed = 2.0;
    }

    v.update(Math.min(0.05, dt || 0.016));
    v.velocity.y = 0;
    const speed = Math.hypot(v.velocity.x, v.velocity.z);
    if (speed < 0.05) return null;
    return {
      vx: v.velocity.x,
      vz: v.velocity.z,
      yaw: Math.atan2(v.velocity.x, v.velocity.z),
      speed
    };
  }

  window.BrasilAI = {
    isEnabled: () => hasYuka,
    updateTargetPlayer,
    steerAgent
  };
})();
