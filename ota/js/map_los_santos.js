// Streaming online e física 3D do mapa de Los Santos (GTA V v5) para BrasilRP
(function () {
  'use strict';

  const BASE_URL = 'https://static.electron-services.com/gtav/map/v5/';
  const IDB_NAME = 'brasilrp_ls_online_v1';
  const IDB_STORE = 'tiles';

  // Spawn inicial em Los Santos (Pillbox Hill / Legion Square - rua central plana)
  // Em coordenadas Three.js: x = gta.x, y = gta.z, z = -gta.y
  const DEFAULT_SPAWN = { x: 195.0, y: 31.5, z: 935.0 };

  let idbPromise = null;
  function openDB() {
    if (idbPromise) return idbPromise;
    idbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch (e) {
        resolve(null);
      }
    });
    return idbPromise;
  }

  async function idbGet(key) {
    const db = await openDB();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch (e) {
        resolve(null);
      }
    });
  }

  async function idbPut(key, val) {
    const db = await openDB();
    if (!db) return;
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(val, key);
    } catch (e) {}
  }

  const state = {
    initialized: false,
    active: false,
    manifest: null,
    levels: { hd: [], near: [], slod1: [], slod2: [] },
    loadedTiles: new Map(), // key -> { tile, level, group, meshes, loading, empty }
    activeLoads: 0,
    rootGroup: null,
    oceanMesh: null,
    gltfLoader: null,
    scene: null,
    isLowRam: false,
    lastPx: 1e9,
    lastPz: 1e9
  };

  function normalizeTile(raw, levelName) {
    const mn = raw.min || [0, 0, 0];
    const mx = raw.max || [0, 0, 0];
    // three(x,y,z) = gta(x,z,-y)
    const threeMinX = mn[0];
    const threeMaxX = mx[0];
    const threeMinY = mn[2];
    const threeMaxY = mx[2];
    const threeMinZ = -mx[1];
    const threeMaxZ = -mn[1];
    const parts = raw.parts || {};
    const glbRange = parts.glb || parts.near || parts.hd || [0, raw.bytes || 0];
    return {
      key: levelName + ':' + raw.id,
      id: raw.id,
      level: levelName,
      file: raw.file,
      offset: glbRange[0] || 0,
      length: glbRange[1] || 0,
      minX: threeMinX,
      maxX: threeMaxX,
      minY: threeMinY,
      maxY: threeMaxY,
      minZ: threeMinZ,
      maxZ: threeMaxZ,
      cx: (threeMinX + threeMaxX) * 0.5,
      cz: (threeMinZ + threeMaxZ) * 0.5
    };
  }

  async function ensureManifest(onProgress) {
    if (state.manifest) return state.manifest;
    if (onProgress) onProgress('Baixando índice do mapa de Los Santos...', 10);

    let data = await idbGet('manifest_v5');
    if (!data) {
      const res = await fetch(BASE_URL + 'manifest.json');
      if (!res.ok) throw new Error('Falha ao baixar manifest.json (' + res.status + ')');
      data = await res.json();
      await idbPut('manifest_v5', data);
    }

    state.manifest = data;
    for (const lv of data.levels || []) {
      const name = lv.name;
      if (!state.levels[name]) state.levels[name] = [];
      state.levels[name] = (lv.tiles || []).map((t) => normalizeTile(t, name));
    }
    return data;
  }

  async function fetchTileGLBBuffer(tile) {
    if (!tile.length || tile.length < 32) return null;
    const cacheKey = tile.file + ':' + tile.offset + ':' + tile.length;
    const cached = await idbGet(cacheKey);
    if (cached && cached.byteLength >= 32) return cached;

    const endByte = tile.offset + tile.length - 1;
    const res = await fetch(BASE_URL + tile.file, {
      headers: { Range: 'bytes=' + tile.offset + '-' + endByte }
    });
    if (!res.ok) throw new Error('HTTP ' + res.status + ' em ' + tile.file);
    let buf = await res.arrayBuffer();
    // Caso algum proxy/CDN ignore Range e retorne o arquivo inteiro (200)
    if (res.status === 200 && buf.byteLength > tile.length) {
      buf = buf.slice(tile.offset, tile.offset + tile.length);
    }
    if (buf.byteLength < 32) return null;
    idbPut(cacheKey, buf);
    return buf;
  }

  function loadTile(tile) {
    if (state.loadedTiles.has(tile.key)) {
      return Promise.resolve(state.loadedTiles.get(tile.key));
    }
    const entry = { tile, level: tile.level, group: null, meshes: [], loading: true, empty: false };
    state.loadedTiles.set(tile.key, entry);
    state.activeLoads++;

    return fetchTileGLBBuffer(tile)
      .then((buf) => {
        if (!buf) {
          entry.empty = true;
          entry.loading = false;
          return entry;
        }
        return new Promise((resolve) => {
          state.gltfLoader.parse(
            buf,
            BASE_URL,
            (gltf) => {
              const grp = gltf.scene;
              const meshes = [];
              grp.traverse((o) => {
                if (o.isMesh) {
                  o.castShadow = false;
                  o.receiveShadow = true;
                  o.frustumCulled = true;
                  if (o.material) {
                    const mats = Array.isArray(o.material) ? o.material : [o.material];
                    mats.forEach((m) => {
                      if (m.map && m.map.colorSpace !== undefined && THREE.SRGBColorSpace) {
                        m.map.colorSpace = THREE.SRGBColorSpace;
                      }
                    });
                  }
                  meshes.push(o);
                }
              });
              grp.matrixAutoUpdate = false;
              grp.updateMatrix();
              grp.updateMatrixWorld(true);
              if (state.rootGroup) state.rootGroup.add(grp);
              entry.group = grp;
              entry.meshes = meshes;
              entry.loading = false;
              resolve(entry);
            },
            () => {
              entry.empty = true;
              entry.loading = false;
              resolve(entry);
            }
          );
        });
      })
      .catch(() => {
        state.loadedTiles.delete(tile.key);
        return null;
      })
      .finally(() => {
        state.activeLoads = Math.max(0, state.activeLoads - 1);
      });
  }

  function disposeEntry(entry) {
    if (!entry || !entry.group) return;
    if (state.rootGroup) state.rootGroup.remove(entry.group);
    entry.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => {
          if (m.map) m.map.dispose();
          if (m.normalMap) m.normalMap.dispose();
          if (m.roughnessMap) m.roughnessMap.dispose();
          m.dispose();
        });
      }
    });
    entry.group = null;
    entry.meshes = [];
  }

  function distToTileSq(tile, x, z) {
    const dx = x < tile.minX ? tile.minX - x : (x > tile.maxX ? x - tile.maxX : 0);
    const dz = z < tile.minZ ? tile.minZ - z : (z > tile.maxZ ? z - tile.maxZ : 0);
    return dx * dx + dz * dz;
  }

  function init(opts) {
    if (state.initialized) return;
    state.scene = opts.scene;
    state.gltfLoader = opts.gltfLoader;
    state.isLowRam = !!opts.isLowRam;

    const grp = new THREE.Group();
    grp.name = 'LosSantosOnlineRoot';
    grp.visible = false;
    state.scene.add(grp);
    state.rootGroup = grp;

    // Oceano amplo para toda a costa de San Andreas (y = -0.25)
    const oceanGeo = new THREE.PlaneGeometry(18000, 18000, 1, 1);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMat = new THREE.MeshStandardMaterial({
      color: 0x0c4b6e,
      roughness: 0.22,
      metalness: 0.35
    });
    const ocean = new THREE.Mesh(oceanGeo, oceanMat);
    ocean.position.set(0, -0.25, 0);
    ocean.receiveShadow = true;
    ocean.visible = false;
    state.scene.add(ocean);
    state.oceanMesh = ocean;

    state.initialized = true;
  }

  async function preloadAroundSpawn(onProgress) {
    await ensureManifest(onProgress);
    const sx = DEFAULT_SPAWN.x;
    const sz = DEFAULT_SPAWN.z;

    const hdRadiusSq = 280 * 280;
    const slod2RadiusSq = 4500 * 4500;

    const initialHd = state.levels.hd.filter((t) => distToTileSq(t, sx, sz) <= hdRadiusSq);
    const initialSlod2 = state.levels.slod2.filter((t) => distToTileSq(t, sx, sz) <= slod2RadiusSq);
    const queue = [...initialHd, ...initialSlod2];
    const total = Math.max(1, queue.length);
    let done = 0;

    for (let i = 0; i < queue.length; i += 4) {
      const slice = queue.slice(i, i + 4);
      await Promise.all(
        slice.map((t) =>
          loadTile(t).finally(() => {
            done++;
            if (onProgress) {
              const pct = 20 + Math.round((done / total) * 75);
              onProgress('Carregando Los Santos Online (' + done + '/' + total + ')...', pct);
            }
          })
        )
      );
    }

    updateStreaming(sx, sz, true);
    const gy = getGroundHeight(sx, sz);
    return {
      x: sx,
      y: gy !== null ? gy : DEFAULT_SPAWN.y,
      z: sz
    };
  }

  function setActive(active) {
    state.active = !!active;
    if (state.rootGroup) state.rootGroup.visible = state.active;
    if (state.oceanMesh) state.oceanMesh.visible = state.active;
  }

  function updateStreaming(px, pz, force) {
    if (!state.active || !state.manifest) return;
    if (!force && (px - state.lastPx) ** 2 + (pz - state.lastPz) ** 2 < 25) return;
    state.lastPx = px;
    state.lastPz = pz;

    const hdVisR = state.isLowRam ? 260 : 380;
    const nearVisR = state.isLowRam ? 580 : 850;
    const slod2VisR = state.isLowRam ? 2800 : 4800;
    const unloadR = state.isLowRam ? 520 : 950;

    const hdVisSq = hdVisR * hdVisR;
    const nearVisSq = nearVisR * nearVisR;
    const slod2VisSq = slod2VisR * slod2VisR;
    const unloadSq = unloadR * unloadR;

    // 1. Atualiza visibilidade e descarrega tiles muito distantes (exceto slod2)
    const hdLoadedPositions = [];
    for (const entry of state.loadedTiles.values()) {
      if (entry.level === 'hd' && entry.group && !entry.empty) {
        const dSq = distToTileSq(entry.tile, px, pz);
        if (dSq <= hdVisSq) {
          entry.group.visible = true;
          hdLoadedPositions.push(entry.tile);
        } else if (dSq > unloadSq) {
          disposeEntry(entry);
          state.loadedTiles.delete(entry.tile.key);
        } else {
          entry.group.visible = false;
        }
      }
    }

    for (const entry of state.loadedTiles.values()) {
      if (!entry.group || entry.empty) continue;
      if (entry.level === 'near') {
        const dSq = distToTileSq(entry.tile, px, pz);
        if (dSq > unloadSq * 2.2) {
          disposeEntry(entry);
          state.loadedTiles.delete(entry.tile.key);
        } else {
          // Oculta 'near' se já estiver coberto por tiles 'hd' visíveis no centro
          const coveredByHd = hdLoadedPositions.some(
            (ht) =>
              entry.tile.cx >= ht.minX &&
              entry.tile.cx <= ht.maxX &&
              entry.tile.cz >= ht.minZ &&
              entry.tile.cz <= ht.maxZ
          );
          entry.group.visible = !coveredByHd && dSq <= nearVisSq;
        }
      } else if (entry.level === 'slod2') {
        const dSq = distToTileSq(entry.tile, px, pz);
        entry.group.visible = dSq <= slod2VisSq;
      }
    }

    // 2. Dispara novos downloads por prioridade: HD perto -> NEAR médio -> SLOD2 longe
    const maxConcurrent = state.isLowRam ? 2 : 4;
    if (state.activeLoads >= maxConcurrent) return;

    const candidates = [];
    for (const t of state.levels.hd) {
      if (state.loadedTiles.has(t.key)) continue;
      const dSq = distToTileSq(t, px, pz);
      if (dSq <= hdVisSq) candidates.push({ tile: t, dSq, prio: 0 });
    }
    for (const t of state.levels.near) {
      if (state.loadedTiles.has(t.key)) continue;
      const dSq = distToTileSq(t, px, pz);
      if (dSq <= nearVisSq && dSq > hdVisSq * 0.5) candidates.push({ tile: t, dSq, prio: 1 });
    }
    for (const t of state.levels.slod2) {
      if (state.loadedTiles.has(t.key)) continue;
      const dSq = distToTileSq(t, px, pz);
      if (dSq <= slod2VisSq) candidates.push({ tile: t, dSq, prio: 2 });
    }

    candidates.sort((a, b) => a.prio - b.prio || a.dSq - b.dSq);
    for (const c of candidates) {
      if (state.activeLoads >= maxConcurrent) break;
      loadTile(c.tile);
    }
  }

  // --- FÍSICA 3D COMPATÍVEL COM LIBERTY CITY ---
  const _ray = new THREE.Raycaster();
  const _orig = new THREE.Vector3();
  const _down = new THREE.Vector3(0, -1, 0);
  const _hDir = new THREE.Vector3();
  const _normalMatrix = new THREE.Matrix3();
  const _hitNormal = new THREE.Vector3();

  function getMeshesAt(x, z, pad = 2.0) {
    const hdMeshes = [];
    const fallbackMeshes = [];
    for (const entry of state.loadedTiles.values()) {
      if (!entry.group || entry.empty || entry.meshes.length === 0) continue;
      const t = entry.tile;
      if (x >= t.minX - pad && x <= t.maxX + pad && z >= t.minZ - pad && z <= t.maxZ + pad) {
        if (entry.level === 'hd') {
          for (let i = 0; i < entry.meshes.length; i++) hdMeshes.push(entry.meshes[i]);
        } else {
          for (let i = 0; i < entry.meshes.length; i++) fallbackMeshes.push(entry.meshes[i]);
        }
      }
    }
    return hdMeshes.length > 0 ? hdMeshes : fallbackMeshes;
  }

  function getGroundHeight(x, z) {
    const meshes = getMeshesAt(x, z, 2.0);
    if (meshes.length === 0) return null;
    _orig.set(x, 650, z);
    _ray.set(_orig, _down);
    _ray.near = 0;
    _ray.far = 900;
    const hits = _ray.intersectObjects(meshes, false);
    if (hits && hits.length > 0) return hits[0].point.y;
    return null;
  }

  function getWalkableGround(x, z, curY, maxStep = 1.25) {
    const meshes = getMeshesAt(x, z, 2.0);
    if (meshes.length === 0) return null;
    const startY = (Number.isFinite(curY) ? curY : 30) + maxStep + 0.35;
    _orig.set(x, startY, z);
    _ray.set(_orig, _down);
    _ray.near = 0;
    _ray.far = 160;
    const hits = _ray.intersectObjects(meshes, false);
    if (hits && hits.length > 0) return hits[0].point.y;
    return null;
  }

  const WALL_DIRS = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [0.7071, 0.7071],
    [-0.7071, 0.7071],
    [0.7071, -0.7071],
    [-0.7071, -0.7071]
  ];

  function resolveMapWallCollision(pos, radius, vel = null, maxStep = 1.15) {
    const meshes = getMeshesAt(pos.x, pos.z, radius + 2.0);
    if (meshes.length === 0) return false;

    const rayY = pos.y + Math.max(0.75, maxStep * 0.72);
    let hitAny = false;
    for (let i = 0; i < WALL_DIRS.length; i++) {
      const dx = WALL_DIRS[i][0];
      const dz = WALL_DIRS[i][1];
      _orig.set(pos.x, rayY, pos.z);
      _hDir.set(dx, 0, dz);
      _ray.set(_orig, _hDir);
      _ray.near = 0.05;
      _ray.far = radius + 0.25;
      const hits = _ray.intersectObjects(meshes, false);
      if (!hits || hits.length === 0) continue;

      const h = hits[0];
      if (h.distance >= radius) continue;

      // Calcula normal da parede no espaço mundo para empurrar suavemente
      let nx = -dx;
      let nz = -dz;
      if (h.face && h.object) {
        _normalMatrix.getNormalMatrix(h.object.matrixWorld);
        _hitNormal.copy(h.face.normal).applyMatrix3(_normalMatrix).normalize();
        const lenXZ = Math.hypot(_hitNormal.x, _hitNormal.z);
        if (lenXZ > 0.35) {
          nx = _hitNormal.x / lenXZ;
          nz = _hitNormal.z / lenXZ;
        }
      }

      const pen = radius - h.distance;
      pos.x += nx * pen;
      pos.z += nz * pen;
      if (vel) {
        const vn = vel.x * nx + vel.z * nz;
        if (vn < 0) {
          vel.x -= vn * nx;
          vel.z -= vn * nz;
        }
      }
      hitAny = true;
    }
    return hitAny;
  }

  function isOutsideIsland(x, z) {
    return x < -4200 || x > 4500 || z < -8200 || z > 4200;
  }

  function getLoadedGroups() {
    const list = [];
    for (const entry of state.loadedTiles.values()) {
      if (entry.level === 'hd' && entry.group && entry.group.visible && !entry.empty) {
        list.push(entry.group);
      }
    }
    return list;
  }

  function getLoadedCount() {
    let cnt = 0;
    for (const entry of state.loadedTiles.values()) {
      if (entry.group && !entry.empty) cnt++;
    }
    return cnt;
  }

  window.BrasilLosSantos = {
    init,
    preloadAroundSpawn,
    setActive,
    updateStreaming,
    getGroundHeight,
    getWalkableGround,
    resolveMapWallCollision,
    isOutsideIsland,
    getLoadedGroups,
    getLoadedCount,
    DEFAULT_SPAWN
  };
})();
