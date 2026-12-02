// Streaming online e física 3D do mapa de Los Santos (GTA V v5 - SLOD1 + SLOD2 GLB) para BrasilRP
(function () {
  'use strict';

  const BASE_URL = 'https://static.electron-services.com/gtav/map/v5/';
  const IDB_NAME = 'brasilrp_ls_online_v2';
  const IDB_STORE = 'tiles';

  // Spawn na Casa do Protagonista (Franklin - Forum Drive, Strawberry - GTA V)
  // Em coordenadas Three.js: x = gta.x (-14.4), y = gta.z (31.5), z = -gta.y (1441.2)
  const DEFAULT_SPAWN = { x: -14.4, y: 31.5, z: 1441.2 };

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
    levels: { slod1: [], slod2: [] },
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
    const glbRange = parts.glb || [0, raw.bytes || 0];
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
      if (name !== 'slod1' && name !== 'slod2') continue;
      state.levels[name] = (lv.tiles || [])
        .filter((t) => t.parts && t.parts.glb && t.parts.glb[1] >= 128)
        .map((t) => normalizeTile(t, name));
    }
    return data;
  }

  async function fetchTileGLBBuffer(tile) {
    if (!tile.length || tile.length < 128) return null;
    const cacheKey = tile.file + ':' + tile.offset + ':' + tile.length;
    const cached = await idbGet(cacheKey);
    if (cached && cached.byteLength >= 128) return cached;

    const endByte = tile.offset + tile.length - 1;
    const res = await fetch(BASE_URL + tile.file, {
      headers: { Range: 'bytes=' + tile.offset + '-' + endByte }
    });
    if (!res.ok) throw new Error('HTTP ' + res.status + ' em ' + tile.file);
    let buf = await res.arrayBuffer();
    if (res.status === 200 && buf.byteLength > tile.length) {
      buf = buf.slice(tile.offset, tile.offset + tile.length);
    }
    if (buf.byteLength < 128) return null;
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
                      m.side = THREE.DoubleSide;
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

    const oceanGeo = new THREE.PlaneGeometry(18000, 18000, 1, 1);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMat = new THREE.MeshStandardMaterial({
      color: 0x0c4b6e,
      roughness: 0.22,
      metalness: 0.35
    });
    const ocean = new THREE.Mesh(oceanGeo, oceanMat);
    ocean.position.set(0, -0.35, 0);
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

    const slod1RadiusSq = 1200 * 1200;
    const slod2RadiusSq = 4500 * 4500;

    const initialSlod1 = state.levels.slod1.filter((t) => distToTileSq(t, sx, sz) <= slod1RadiusSq);
    const initialSlod2 = state.levels.slod2.filter((t) => distToTileSq(t, sx, sz) <= slod2RadiusSq);
    const queue = [...initialSlod1, ...initialSlod2];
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
              onProgress('Carregando Hospital de Los Santos (' + done + '/' + total + ')...', pct);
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
    if (!force && (px - state.lastPx) ** 2 + (pz - state.lastPz) ** 2 < 100) return;
    state.lastPx = px;
    state.lastPz = pz;

    const slod1VisR = state.isLowRam ? 1300 : 2000;
    const slod2VisR = state.isLowRam ? 3200 : 5200;
    const unloadR = state.isLowRam ? 2400 : 3400;

    const slod1VisSq = slod1VisR * slod1VisR;
    const slod2VisSq = slod2VisR * slod2VisR;
    const unloadSq = unloadR * unloadR;

    const loadedSlod1 = [];
    for (const entry of state.loadedTiles.values()) {
      if (entry.level === 'slod1' && entry.group && !entry.empty) {
        const dSq = distToTileSq(entry.tile, px, pz);
        if (dSq <= slod1VisSq) {
          entry.group.visible = true;
          loadedSlod1.push(entry.tile);
        } else if (dSq > unloadSq) {
          disposeEntry(entry);
          state.loadedTiles.delete(entry.tile.key);
        } else {
          entry.group.visible = false;
        }
      }
    }

    for (const entry of state.loadedTiles.values()) {
      if (entry.level !== 'slod2' || !entry.group || entry.empty) continue;
      const dSq = distToTileSq(entry.tile, px, pz);
      const coveredBySlod1 = loadedSlod1.some(
        (st) =>
          entry.tile.cx >= st.minX &&
          entry.tile.cx <= st.maxX &&
          entry.tile.cz >= st.minZ &&
          entry.tile.cz <= st.maxZ
      );
      entry.group.visible = !coveredBySlod1 && dSq <= slod2VisSq;
    }

    const maxConcurrent = state.isLowRam ? 2 : 4;
    if (state.activeLoads >= maxConcurrent) return;

    const candidates = [];
    for (const t of state.levels.slod1) {
      if (state.loadedTiles.has(t.key)) continue;
      const dSq = distToTileSq(t, px, pz);
      if (dSq <= slod1VisSq) candidates.push({ tile: t, dSq, prio: 0 });
    }
    for (const t of state.levels.slod2) {
      if (state.loadedTiles.has(t.key)) continue;
      const dSq = distToTileSq(t, px, pz);
      if (dSq <= slod2VisSq) candidates.push({ tile: t, dSq, prio: 1 });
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

  function getMeshesAt(x, z, pad = 6.0) {
    const slod1Meshes = [];
    const slod2Meshes = [];
    for (const entry of state.loadedTiles.values()) {
      if (!entry.group || entry.empty || entry.meshes.length === 0) continue;
      const t = entry.tile;
      if (x >= t.minX - pad && x <= t.maxX + pad && z >= t.minZ - pad && z <= t.maxZ + pad) {
        if (entry.level === 'slod1') {
          for (let i = 0; i < entry.meshes.length; i++) slod1Meshes.push(entry.meshes[i]);
        } else {
          for (let i = 0; i < entry.meshes.length; i++) slod2Meshes.push(entry.meshes[i]);
        }
      }
    }
    return slod1Meshes.length > 0 ? slod1Meshes : slod2Meshes;
  }

  function getGroundHeight(x, z) {
    const meshes = getMeshesAt(x, z, 6.0);
    if (meshes.length === 0) return null;
    _orig.set(x, 850, z);
    _ray.set(_orig, _down);
    _ray.near = 0;
    _ray.far = 1100;
    const hits = _ray.intersectObjects(meshes, false);
    if (hits && hits.length > 0) return hits[0].point.y;
    return null;
  }

  function getWalkableGround(x, z, curY, maxStep = 1.25) {
    const meshes = getMeshesAt(x, z, 6.0);
    if (meshes.length === 0) return Number.isFinite(curY) ? curY : null;
    const startY = (Number.isFinite(curY) ? curY : DEFAULT_SPAWN.y) + maxStep + 0.5;
    _orig.set(x, startY, z);
    _ray.set(_orig, _down);
    _ray.near = 0;
    _ray.far = 180;
    const hits = _ray.intersectObjects(meshes, false);
    if (hits && hits.length > 0) return hits[0].point.y;

    // Se o jogador estiver embaixo da malha (ex.: durante carregamento), puxa para o piso de cima
    const topY = getGroundHeight(x, z);
    if (topY !== null && Number.isFinite(curY) && curY < topY - 1.5) {
      return topY;
    }
    return topY;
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
    const meshes = getMeshesAt(pos.x, pos.z, radius + 4.0);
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
    getLoadedCount,
    DEFAULT_SPAWN
  };
})();
