(() => {
  'use strict';

  // =========================================================================
  // BRASIL RP — NAVMESH A* & CROWD AVOIDANCE (Estilo Recast Detour Crowd)
  // Pathfinding real sobre o terreno/paredes de Los Santos + separação de multidão
  // 100% leve (0ms de freeze, sem overhead WASM de reconstrução de trimesh em streaming)
  // =========================================================================

  const CELL = 2.5;          // Resolução de navegação (2.5m por nó -> contorna quinas, becos e carros!)
  const MAX_STEPS = 220;     // Limite de nós expandidos por busca A* (< 0.25ms no celular!)
  const PATH_TTL_MS = 950;   // Recalcula rota a cada ~1s por agente
  const agentPaths = new WeakMap();

  const DIRS = [
    [1, 0, 1.0], [-1, 0, 1.0], [0, 1, 1.0], [0, -1, 1.0],
    [1, 1, 1.414], [-1, 1, 1.414], [1, -1, 1.414], [-1, -1, 1.414]
  ];

  function isCellWalkable(wx, wz, refY, vehicles, trafficCars, isCar = false) {
    const ls = window.BrasilLosSantos;
    if (ls && ls.isActive && ls.isActive()) {
      if (isCar) {
        if (ls.isRoadPoseClear) {
          const h = ls.isRoadPoseClear(wx, wz, refY, 1.2);
          if (h === null) return false;
        }
      } else {
        if (ls.getWalkableGround) {
          const h = ls.getWalkableGround(wx, wz, refY, 2.2);
          if (h === null) return false;
          // Checa se há parede/prédio bloqueando na altura do corpo
          if (ls.resolveMapWallCollision) {
            const probe = { x: wx, y: h, z: wz };
            if (ls.resolveMapWallCollision(probe, 0.52, null, 1.0)) {
              const pushed = Math.hypot(probe.x - wx, probe.z - wz);
              if (pushed > 0.28) return false;
            }
          }
        }
      }
    }
    // Evita carros estacionados / obstáculos físicos para pedestres e policiais a pé
    if (!isCar && vehicles && vehicles.length) {
      for (let i = 0; i < vehicles.length; i++) {
        const v = vehicles[i];
        if (!v || !v.pos) continue;
        if (Math.abs(v.pos.y - refY) > 2.4) continue;
        const dx = wx - v.pos.x, dz = wz - v.pos.z;
        if (dx * dx + dz * dz < 4.4) return false;
      }
    }
    return true;
  }

  function findPathAStar(startX, startZ, goalX, goalZ, refY, opts = {}) {
    const isCar = Boolean(opts.isCar);
    const vehicles = opts.vehicles || null;
    const trafficCars = opts.trafficCars || null;
    const gx0 = Math.round(startX / CELL);
    const gz0 = Math.round(startZ / CELL);
    const gx1 = Math.round(goalX / CELL);
    const gz1 = Math.round(goalZ / CELL);

    if (gx0 === gx1 && gz0 === gz1) return [{ x: goalX, z: goalZ }];

    const keyOf = (x, z) => x + ',' + z;
    const startKey = keyOf(gx0, gz0);
    const open = [{ x: gx0, z: gz0, g: 0, f: Math.hypot(gx1 - gx0, gz1 - gz0), parent: null }];
    const gScore = new Map([[startKey, 0]]);
    const closed = new Set();

    let bestNode = open[0];
    let bestH = open[0].f;
    let steps = 0;

    while (open.length > 0 && steps < MAX_STEPS) {
      steps++;
      // Pega nó de menor f
      let bestIdx = 0;
      for (let i = 1; i < open.length; i++) {
        if (open[i].f < open[bestIdx].f) bestIdx = i;
      }
      const cur = open.splice(bestIdx, 1)[0];
      const ck = keyOf(cur.x, cur.z);
      if (closed.has(ck)) continue;
      closed.add(ck);

      const hCur = Math.hypot(gx1 - cur.x, gz1 - cur.z);
      if (hCur < bestH) {
        bestH = hCur;
        bestNode = cur;
      }
      if (hCur <= 1.2) {
        bestNode = cur;
        break;
      }

      for (let di = 0; di < DIRS.length; di++) {
        const nx = cur.x + DIRS[di][0];
        const nz = cur.z + DIRS[di][1];
        const nk = keyOf(nx, nz);
        if (closed.has(nk)) continue;
        const wx = nx * CELL;
        const wz = nz * CELL;
        if (!isCellWalkable(wx, wz, refY, vehicles, trafficCars, isCar)) continue;

        const ng = cur.g + DIRS[di][2];
        const prevG = gScore.get(nk);
        if (prevG === undefined || ng < prevG) {
          gScore.set(nk, ng);
          const nh = Math.hypot(gx1 - nx, gz1 - nz);
          open.push({ x: nx, z: nz, g: ng, f: ng + nh * 1.18, parent: cur });
        }
      }
    }

    const path = [];
    let node = bestNode;
    while (node && node.parent) {
      path.push({ x: node.x * CELL, z: node.z * CELL });
      node = node.parent;
    }
    path.reverse();
    if (bestH <= 1.5) path.push({ x: goalX, z: goalZ });
    return path;
  }

  /**
   * Retorna direção normalizada (vx, vz) seguindo o NavMesh A* + separação de multidão (Crowd).
   */
  function computeSteering(agent, goalX, goalZ, opts = {}) {
    if (!agent || !agent.pos) return null;
    const now = performance.now();
    let rec = agentPaths.get(agent);
    if (!rec) {
      rec = { path: [], idx: 0, lastAt: 0, lastGoalX: 1e9, lastGoalZ: 1e9 };
      agentPaths.set(agent, rec);
    }

    const goalMoved = Math.hypot(goalX - rec.lastGoalX, goalZ - rec.lastGoalZ);
    if (!rec.path.length || (now - rec.lastAt) > PATH_TTL_MS || goalMoved > 6.0) {
      rec.path = findPathAStar(agent.pos.x, agent.pos.z, goalX, goalZ, agent.pos.y, opts);
      rec.idx = 0;
      rec.lastAt = now;
      rec.lastGoalX = goalX;
      rec.lastGoalZ = goalZ;
    }

    // Avança waypoint se já chegou perto
    while (rec.idx < rec.path.length - 1) {
      const wp = rec.path[rec.idx];
      if (Math.hypot(wp.x - agent.pos.x, wp.z - agent.pos.z) < 1.8) {
        rec.idx++;
      } else {
        break;
      }
    }

    const target = rec.path[rec.idx] || { x: goalX, z: goalZ };
    let vx = target.x - agent.pos.x;
    let vz = target.z - agent.pos.z;
    const len = Math.hypot(vx, vz) || 1;
    vx /= len;
    vz /= len;

    // Crowd Separation (estilo Recast Detour Crowd): evita aglomeração de policiais/NPCs um dentro do outro!
    const crowd = opts.crowd;
    if (crowd && crowd.length > 1) {
      let sepX = 0, sepZ = 0;
      const minSep = opts.sepRadius || 1.15;
      const minSepSq = minSep * minSep;
      for (let i = 0; i < crowd.length; i++) {
        const o = crowd[i];
        if (!o || o === agent || o.dead || !o.pos) continue;
        const dx = agent.pos.x - o.pos.x;
        const dz = agent.pos.z - o.pos.z;
        const dSq = dx * dx + dz * dz;
        if (dSq > 0.001 && dSq < minSepSq) {
          const d = Math.sqrt(dSq);
          const push = (minSep - d) / minSep;
          sepX += (dx / d) * push;
          sepZ += (dz / d) * push;
        }
      }
      vx += sepX * 0.85;
      vz += sepZ * 0.85;
      const fLen = Math.hypot(vx, vz) || 1;
      vx /= fLen;
      vz /= fLen;
    }

    return { vx, vz, yaw: Math.atan2(-vx, -vz), waypoint: target, pathLen: rec.path.length };
  }

  window.BrasilNavMesh = {
    isEnabled: () => true,
    findPathAStar,
    computeSteering
  };
})();
