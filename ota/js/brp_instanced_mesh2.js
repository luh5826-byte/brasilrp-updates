(() => {
  'use strict';

  // =========================================================================
  // BRASIL RP — INSTANCED MESH 2 (FRUSTUM CULLING POR INSTÂNCIA + LOD)
  // Baseado em @three.ez/instanced-mesh (InstancedMesh2), adaptado p/ Three.js r128
  // =========================================================================

  if (typeof THREE === 'undefined') return;

  const managed = [];
  const _frustum = new THREE.Frustum();
  const _projScreenMat = new THREE.Matrix4();
  const _sphere = new THREE.Sphere();
  const _camPos = new THREE.Vector3();
  const _lastCamPos = new THREE.Vector3(1e9, 1e9, 1e9);
  const _lastCamQuat = new THREE.Quaternion();
  let _frameSkip = 0;

  function wrapExisting(instMesh, opts = {}) {
    if (!instMesh || !instMesh.isInstancedMesh) return null;
    if (instMesh.userData && instMesh.userData._brpInst2) return instMesh.userData._brpInst2;

    const total = instMesh.count || 0;
    if (total <= 12) return null; // Só vale o overhead acima de 12 instâncias

    const maxDist = opts.maxDist || 320;
    const shadowDist = opts.shadowDist || 90;
    const radius = opts.instanceRadius ||
      (instMesh.geometry && instMesh.geometry.boundingSphere ? instMesh.geometry.boundingSphere.radius : 4.5);

    const fullMatrices = new Float32Array(instMesh.instanceMatrix.array.length);
    fullMatrices.set(instMesh.instanceMatrix.array);

    const centers = new Float32Array(total * 3);
    for (let i = 0; i < total; i++) {
      const o = i * 16;
      centers[i * 3] = fullMatrices[o + 12];
      centers[i * 3 + 1] = fullMatrices[o + 13];
      centers[i * 3 + 2] = fullMatrices[o + 14];
    }

    instMesh.frustumCulled = false; // Nós fazemos frustum culling por instância!
    const rec = {
      mesh: instMesh,
      total,
      fullMatrices,
      centers,
      radius: Math.max(1.5, radius),
      maxDistSq: maxDist * maxDist,
      shadowDistSq: shadowDist * shadowDist,
      visibleCount: total,
      lastVisHash: -1
    };
    instMesh.userData._brpInst2 = rec;
    managed.push(rec);
    return rec;
  }

  function scanSceneForInstancedMeshes(scene) {
    if (!scene) return 0;
    let added = 0;
    scene.traverse((obj) => {
      if (obj && obj.isInstancedMesh && obj.count > 12 && !(obj.userData && obj.userData._brpInst2)) {
        if (wrapExisting(obj)) added++;
      }
    });
    return added;
  }

  function updateAll(camera) {
    if (!camera || managed.length === 0) return;
    _frameSkip = (_frameSkip + 1) & 3; // Atualiza a cada 4 frames (~15Hz) para custo mínimo na CPU/GPU
    if (_frameSkip !== 0) return;

    camera.getWorldPosition(_camPos);
    const moved = _camPos.distanceToSquared(_lastCamPos) > 1.0 ||
      Math.abs(camera.quaternion.dot(_lastCamQuat)) < 0.9985;
    if (!moved) return;
    _lastCamPos.copy(_camPos);
    _lastCamQuat.copy(camera.quaternion);

    _projScreenMat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    _frustum.setFromProjectionMatrix(_projScreenMat);

    for (let m = managed.length - 1; m >= 0; m--) {
      const rec = managed[m];
      const mesh = rec.mesh;
      if (!mesh || !mesh.parent) {
        managed.splice(m, 1);
        continue;
      }
      if (!mesh.visible) continue;

      const dst = mesh.instanceMatrix.array;
      const src = rec.fullMatrices;
      const centers = rec.centers;
      const rad = rec.radius;
      const maxDistSq = rec.maxDistSq;
      let vis = 0;
      let hash = 2166136261;

      for (let i = 0; i < rec.total; i++) {
        const cx = centers[i * 3];
        const cy = centers[i * 3 + 1];
        const cz = centers[i * 3 + 2];
        const dx = cx - _camPos.x;
        const dy = cy - _camPos.y;
        const dz = cz - _camPos.z;
        if (dx * dx + dy * dy + dz * dz > maxDistSq) continue;

        _sphere.center.set(cx, cy, cz);
        _sphere.radius = rad;
        if (!_frustum.intersectsSphere(_sphere)) continue;

        hash = Math.imul(hash ^ i, 16777619);
        const so = i * 16;
        dst.set(src.subarray(so, so + 16), vis * 16);
        vis++;
      }

      if (vis !== rec.visibleCount || hash !== rec.lastVisHash) {
        mesh.count = vis;
        mesh.instanceMatrix.needsUpdate = true;
        rec.visibleCount = vis;
        rec.lastVisHash = hash;
      }
    }
  }

  window.BrasilInstanced2 = {
    wrapExisting,
    scanSceneForInstancedMeshes,
    updateAll,
    getManagedCount: () => managed.length
  };
})();
