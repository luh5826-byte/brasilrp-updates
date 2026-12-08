(() => {
  'use strict';

  // =========================================================================
  // BRASIL RP — BVH ACCELERATED COLLISION & CAMERA/PLAYER CONTROLLER
  // Baseado em gkjohnson/three-mesh-bvh + hh-hang/three-player-controller + Sketchbook
  // 100% compatível com Three.js r128
  // =========================================================================

  if (typeof THREE === 'undefined') return;

  let bvhEnabled = false;
  if (typeof window.MeshBVHLib !== 'undefined' && window.MeshBVHLib.computeBoundsTree) {
    try {
      THREE.BufferGeometry.prototype.computeBoundsTree = window.MeshBVHLib.computeBoundsTree;
      THREE.BufferGeometry.prototype.disposeBoundsTree = window.MeshBVHLib.disposeBoundsTree;
      THREE.Mesh.prototype.raycast = window.MeshBVHLib.acceleratedRaycast;
      bvhEnabled = true;
    } catch (e) {
      console.warn('[BrasilBVH] Falha ao registrar prototypes BVH:', e);
    }
  }

  const colliders = [];
  const colliderSet = new WeakSet();
  const pendingBuildQueue = [];
  const pendingBuildSet = new WeakSet();
  const _nearbyOut = [];
  const _raycaster = new THREE.Raycaster();
  _raycaster.firstHitOnly = true;

  const _dir = new THREE.Vector3();
  const _down = new THREE.Vector3(0, -1, 0);
  const _origin = new THREE.Vector3();
  const _hitNormal = new THREE.Vector3();
  const _normalMat = new THREE.Matrix3();
  const _camSmoothDist = { value: -1 };
  let _camRayFrame = 0;
  let _camLastTargetDist = -1;
  let _camLastClipped = false;
  let _pruneTick = 0;

  function buildTreeForMesh(mesh) {
    if (!bvhEnabled || !mesh || !mesh.isMesh || mesh.isSkinnedMesh) return false;
    const geom = mesh.geometry;
    if (!geom || !geom.isBufferGeometry) return false;
    if (geom.boundsTree) return true;
    const pos = geom.attributes && geom.attributes.position;
    if (!pos || pos.count < 3) return false;
    try {
      geom.computeBoundsTree({
        maxLeafTris: 12,
        strategy: window.MeshBVHLib.CENTER || 0
      });
      return true;
    } catch (_) {
      return false;
    }
  }

  function stepBuildQueue(budgetMs = 1.6) {
    if (!bvhEnabled || pendingBuildQueue.length === 0) return 0;
    const t0 = performance.now();
    let built = 0;
    while (pendingBuildQueue.length > 0) {
      const item = pendingBuildQueue.shift();
      if (!item || !item.mesh || !item.mesh.parent) continue;
      if (buildTreeForMesh(item.mesh)) {
        built++;
        if (item.register && !colliderSet.has(item.mesh)) {
          colliderSet.add(item.mesh);
          colliders.push(item.mesh);
        }
      }
      if ((performance.now() - t0) >= budgetMs) break;
    }
    return built;
  }

  function buildTreeForObject(root, registerAsCollider = false) {
    if (!root || !bvhEnabled) return 0;
    let queued = 0;
    root.traverse((child) => {
      if (!child || !child.isMesh || child.isSkinnedMesh) return;
      if (child.userData && (child.userData.noBvh || child.userData.isWater || child.userData.isSky)) return;
      if (colliderSet.has(child)) return;
      const geom = child.geometry;
      if (geom && geom.boundsTree) {
        if (registerAsCollider) {
          colliderSet.add(child);
          colliders.push(child);
          queued++;
        }
        return;
      }
      if (!pendingBuildSet.has(child)) {
        pendingBuildSet.add(child);
        pendingBuildQueue.push({ mesh: child, register: registerAsCollider });
        queued++;
      }
    });
    return queued;
  }

  function registerCollider(obj) {
    pruneColliders();
    return buildTreeForObject(obj, true);
  }

  function pruneColliders() {
    let write = 0;
    for (let i = 0; i < colliders.length; i++) {
      const m = colliders[i];
      if (m && m.parent) {
        colliders[write++] = m;
      }
    }
    colliders.length = write;
  }

  function getActiveCollidersNear(px, pz, maxDistSq) {
    _nearbyOut.length = 0;
    const maxDist = Math.sqrt(maxDistSq);
    for (let i = 0; i < colliders.length; i++) {
      const m = colliders[i];
      if (!m || !m.visible || !m.parent) continue;
      const geom = m.geometry;
      if (geom && geom.boundingSphere) {
        const bs = geom.boundingSphere;
        const e = m.matrixWorld.elements;
        const dx = (e[12] + bs.center.x) - px;
        const dz = (e[14] + bs.center.z) - pz;
        const r = bs.radius + maxDist;
        if (dx * dx + dz * dz > r * r) continue;
      }
      _nearbyOut.push(m);
    }
    return _nearbyOut;
  }

  // Câmera Anti-Clipping BVH (estilo Sketchbook / three-player-controller)
  function resolveCameraAntiClip(pivot, desiredPos, outPos, dt, margin = 0.38) {
    outPos.copy(desiredPos);
    if (!bvhEnabled) return false;
    if (pendingBuildQueue.length > 0) stepBuildQueue(1.4);
    if ((++_pruneTick & 255) === 0) pruneColliders();
    if (colliders.length === 0) return false;

    _dir.subVectors(desiredPos, pivot);
    const fullDist = _dir.length();
    if (fullDist < 0.25) return false;
    _dir.multiplyScalar(1 / fullDist);

    // Raycast BVH a 30Hz (a cada 2 frames) + interpolação suave a 60Hz -> zero impacto visual, -50% CPU!
    _camRayFrame = (_camRayFrame + 1) & 1;
    let targetDist = (_camLastTargetDist > 0) ? Math.min(fullDist, _camLastTargetDist) : fullDist;
    let clipped = _camLastClipped && targetDist < fullDist;

    if (_camRayFrame === 0 || _camLastTargetDist < 0) {
      const nearby = getActiveCollidersNear(pivot.x, pivot.z, (fullDist + 8) * (fullDist + 8));
      if (nearby.length === 0) {
        _camSmoothDist.value = fullDist;
        _camLastTargetDist = fullDist;
        _camLastClipped = false;
        return false;
      }

      _raycaster.near = 0.15;
      _raycaster.far = fullDist;
      _raycaster.set(pivot, _dir);

      targetDist = fullDist;
      clipped = false;
      const hits = _raycaster.intersectObjects(nearby, false);
      if (hits && hits.length > 0) {
        const hitDist = hits[0].distance;
        if (hitDist > 0.25 && hitDist < fullDist) {
          targetDist = Math.max(0.65, hitDist - margin);
          clipped = true;
        }
      }
      _camLastTargetDist = targetDist;
      _camLastClipped = clipped;
    }

    if (_camSmoothDist.value < 0) _camSmoothDist.value = targetDist;
    // Aproxima instantaneamente se bateu em parede; afasta suavemente ao sair
    const speed = targetDist < _camSmoothDist.value ? 22.0 : 6.5;
    const alpha = Math.min(1, (dt || 0.016) * speed);
    _camSmoothDist.value += (targetDist - _camSmoothDist.value) * alpha;

    outPos.copy(pivot).addScaledVector(_dir, _camSmoothDist.value);
    return clipped || (_camSmoothDist.value < fullDist - 0.05);
  }

  // Amostragem BVH de altura + normal do terreno (para Foot IK e rampas)
  function sampleGroundAndNormal(x, y, z, maxDist = 2.6) {
    if (!bvhEnabled || colliders.length === 0) return null;
    const nearby = getActiveCollidersNear(x, z, 16);
    if (nearby.length === 0) return null;

    _origin.set(x, y + 0.9, z);
    _raycaster.near = 0.05;
    _raycaster.far = maxDist + 0.9;
    _raycaster.set(_origin, _down);

    const hits = _raycaster.intersectObjects(nearby, false);
    if (!hits || hits.length === 0) return null;
    const h = hits[0];
    if (h.face && h.object) {
      _normalMat.getNormalMatrix(h.object.matrixWorld);
      _hitNormal.copy(h.face.normal).applyMatrix3(_normalMat).normalize();
    } else {
      _hitNormal.set(0, 1, 0);
    }
    return {
      y: h.point.y,
      normal: _hitNormal.clone(),
      object: h.object
    };
  }

  // Raycast acelerado para tiros (com pré-filtro espacial para ZERO travamento + ignora folhas/planos transparentes!)
  function raycastShot(origin, direction, maxDist = 140) {
    if (!bvhEnabled || colliders.length === 0) return null;
    const midX = origin.x + direction.x * (maxDist * 0.45);
    const midZ = origin.z + direction.z * (maxDist * 0.45);
    const rad = maxDist * 0.58 + 16;
    const nearby = getActiveCollidersNear(midX, midZ, rad * rad);
    if (nearby.length === 0) return null;

    _raycaster.near = 0.15;
    _raycaster.far = maxDist;
    _raycaster.set(origin, direction);
    const hits = _raycaster.intersectObjects(nearby, false);
    if (!hits || hits.length === 0) return null;
    for (let i = 0; i < hits.length; i++) {
      const h = hits[i];
      const obj = h && h.object;
      if (!obj || !obj.visible) continue;
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      const nm = ((obj.name || '') + ' ' + ((mat && mat.name) || '')).toLowerCase();
      if (/tree|leaf|leaves|bush|foliage|grass|hedge|palm|wire|cable|decal|shadow|col_/.test(nm)) continue;
      // NUNCA ignora vidros/janelas/vitrines (vidro é vidro em qualquer distância!)
      const isGlassObj = /glass|window|vidro|vitrine|windshield|windscreen|parabrisa|mirror/.test(nm);
      if (!isGlassObj && mat) {
        if (mat.depthWrite === false) continue;
        if (mat.transparent && typeof mat.opacity === 'number' && mat.opacity < 0.35) continue;
        if (mat.alphaTest && mat.alphaTest > 0.05) continue;
      }
      return h;
    }
    return null;
  }

  window.BrasilBVH = {
    isEnabled: () => bvhEnabled,
    buildTreeForMesh,
    buildTreeForObject,
    registerCollider,
    pruneColliders,
    resolveCameraAntiClip,
    sampleGroundAndNormal,
    raycastShot,
    getColliderCount: () => colliders.length
  };
})();
