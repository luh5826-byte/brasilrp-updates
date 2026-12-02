// Streaming online e física O(1) do mapa de Los Santos (GTA V v5 - SLOD1 + SLOD2 GLB) para BrasilRP
(function () {
  'use strict';

  const BASE_URL = 'https://static.electron-services.com/gtav/map/v5/';
  const IDB_NAME = 'brasilrp_ls_online_v2';
  const IDB_STORE = 'tiles';

  // Spawn na rua em frente à Casa do Protagonista (Franklin - Forum Drive, Strawberry - GTA V)
  // Em coordenadas Three.js: x = gta.x (-10.5), y = gta.z (31.0), z = -gta.y (1422.0)
  const DEFAULT_SPAWN = { x: -10.5, y: 31.0, z: 1422.0 };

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
    tileVersion: 0,
    rootGroup: null,
    oceanMesh: null,
    gltfLoader: null,
    scene: null,
    convertMaterial: null,
    isLowRam: false,
    lastPx: 1e9,
    lastPz: 1e9
  };

  // --- Grid Local O(1) de Altura & Colisão (64m x 64m, passo 1.0m) ---
  // Substitui raycasts pesados em 50k+ triângulos por leitura direta de array em 0.001ms!
  const GRID_N = 64;
  const GRID_STEP = 1.0;
  const GRID_HALF = (GRID_N * GRID_STEP) * 0.5;
  const EMPTY_H = -9999.0;
  const localGrid = {
    cx: 1e9,
    cz: 1e9,
    minX: 0,
    minZ: 0,
    tileVersion: -1,
    heights: new Float32Array(GRID_N * GRID_N)
  };
  localGrid.heights.fill(EMPTY_H);

  function rebuildLocalGrid(wx, wz) {
    const minX = Math.floor(wx - GRID_HALF);
    const minZ = Math.floor(wz - GRID_HALF);
    const maxX = minX + GRID_N * GRID_STEP;
    const maxZ = minZ + GRID_N * GRID_STEP;

    localGrid.cx = wx;
    localGrid.cz = wz;
    localGrid.minX = minX;
    localGrid.minZ = minZ;
    localGrid.tileVersion = state.tileVersion;
    localGrid.heights.fill(EMPTY_H);

    const candidateEntries = [];
    for (const entry of state.loadedTiles.values()) {
      if (!entry.group || entry.empty || entry.meshes.length === 0) continue;
      if (entry.level !== 'slod1') continue;
      const t = entry.tile;
      if (t.maxX < minX || t.minX > maxX || t.maxZ < minZ || t.minZ > maxZ) continue;
      candidateEntries.push(entry);
    }
    if (candidateEntries.length === 0) {
      for (const entry of state.loadedTiles.values()) {
        if (!entry.group || entry.empty || entry.meshes.length === 0) continue;
        const t = entry.tile;
        if (t.maxX < minX || t.minX > maxX || t.maxZ < minZ || t.minZ > maxZ) continue;
        candidateEntries.push(entry);
      }
    }

    const heights = localGrid.heights;
    for (let eIdx = 0; eIdx < candidateEntries.length; eIdx++) {
      const meshes = candidateEntries[eIdx].meshes;
      for (let mIdx = 0; mIdx < meshes.length; mIdx++) {
        const mesh = meshes[mIdx];
        const geo = mesh.geometry;
        if (!geo || !geo.attributes || !geo.attributes.position) continue;
        const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
        if (mat && mat.name && mat.name.includes('cutout')) continue;

        const m = mesh.matrixWorld.elements;
        const m0 = m[0], m1 = m[1], m2 = m[2];
        const m4 = m[4], m5 = m[5], m6 = m[6];
        const m8 = m[8], m9 = m[9], m10 = m[10];
        const m12 = m[12], m13 = m[13], m14 = m[14];

        const posArr = geo.attributes.position.array;
        const idxAttr = geo.index;
        const iArr = idxAttr ? idxAttr.array : null;
        const triCount = iArr ? (iArr.length / 3) : (geo.attributes.position.count / 3);

        for (let t = 0; t < triCount; t++) {
          const i0 = (iArr ? iArr[t * 3] : t * 3) * 3;
          const i1 = (iArr ? iArr[t * 3 + 1] : t * 3 + 1) * 3;
          const i2 = (iArr ? iArr[t * 3 + 2] : t * 3 + 2) * 3;

          const lx0 = posArr[i0], ly0 = posArr[i0 + 1], lz0 = posArr[i0 + 2];
          const lx1 = posArr[i1], ly1 = posArr[i1 + 1], lz1 = posArr[i1 + 2];
          const lx2 = posArr[i2], ly2 = posArr[i2 + 1], lz2 = posArr[i2 + 2];

          const ax = m0 * lx0 + m4 * ly0 + m8 * lz0 + m12;
          const bx = m0 * lx1 + m4 * ly1 + m8 * lz1 + m12;
          const cx = m0 * lx2 + m4 * ly2 + m8 * lz2 + m12;
          if ((ax < minX && bx < minX && cx < minX) || (ax > maxX && bx > maxX && cx > maxX)) continue;

          const az = m2 * lx0 + m6 * ly0 + m10 * lz0 + m14;
          const bz = m2 * lx1 + m6 * ly1 + m10 * lz1 + m14;
          const cz = m2 * lx2 + m6 * ly2 + m10 * lz2 + m14;
          if ((az < minZ && bz < minZ && cz < minZ) || (az > maxZ && bz > maxZ && cz > maxZ)) continue;

          const ay = m1 * lx0 + m5 * ly0 + m9 * lz0 + m13;
          const by = m1 * lx1 + m5 * ly1 + m9 * lz1 + m13;
          const cy = m1 * lx2 + m5 * ly2 + m9 * lz2 + m13;

          // Ignora paredes estritamente verticais no cálculo de piso
          const ux = bx - ax, uy = by - ay, uz = bz - az;
          const vx = cx - ax, vy = cy - ay, vz = cz - az;
          const ny = uz * vx - ux * vz;
          const nx = uy * vz - uz * vy;
          const nz = ux * vy - uy * vx;
          const nLenSq = nx * nx + ny * ny + nz * nz;
          if (nLenSq < 1e-8) continue;
          if ((ny * ny) / nLenSq < 0.08) continue;

          const tMinX = Math.max(0, Math.floor(Math.min(ax, bx, cx) - minX));
          const tMaxX = Math.min(GRID_N - 1, Math.floor(Math.max(ax, bx, cx) - minX));
          const tMinZ = Math.max(0, Math.floor(Math.min(az, bz, cz) - minZ));
          const tMaxZ = Math.min(GRID_N - 1, Math.floor(Math.max(az, bz, cz) - minZ));

          const avgY = (ay + by + cy) / 3;
          const denom = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
          if (Math.abs(denom) < 1e-6) {
            for (let iz = tMinZ; iz <= tMaxZ; iz++) {
              const row = iz * GRID_N;
              for (let ix = tMinX; ix <= tMaxX; ix++) {
                if (avgY > heights[row + ix]) heights[row + ix] = avgY;
              }
            }
            continue;
          }
          const invD = 1.0 / denom;
          for (let iz = tMinZ; iz <= tMaxZ; iz++) {
            const pz = minZ + iz + 0.5;
            const row = iz * GRID_N;
            for (let ix = tMinX; ix <= tMaxX; ix++) {
              const px = minX + ix + 0.5;
              const w0 = ((bz - cz) * (px - cx) + (cx - bx) * (pz - cz)) * invD;
              const w1 = ((cz - az) * (px - cx) + (ax - cx) * (pz - cz)) * invD;
              const w2 = 1.0 - w0 - w1;
              if (w0 >= -0.05 && w1 >= -0.05 && w2 >= -0.05) {
                const hy = w0 * ay + w1 * by + w2 * cy;
                if (hy > heights[row + ix]) heights[row + ix] = hy;
              }
            }
          }
        }
      }
    }
  }

  function ensureLocalGrid(wx, wz) {
    if (!Number.isFinite(wx) || !Number.isFinite(wz)) return;
    const dx = wx - localGrid.cx;
    const dz = wz - localGrid.cz;
    if (dx * dx + dz * dz < 324.0 && localGrid.tileVersion === state.tileVersion) return;
    rebuildLocalGrid(wx, wz);
  }

  function sampleGrid(wx, wz) {
    ensureLocalGrid(wx, wz);
    const ix = Math.floor((wx - localGrid.minX) / GRID_STEP);
    const iz = Math.floor((wz - localGrid.minZ) / GRID_STEP);
    if (ix < 0 || iz < 0 || ix >= GRID_N || iz >= GRID_N) return null;
    const h = localGrid.heights[iz * GRID_N + ix];
    if (h <= EMPTY_H + 1) {
      // Costura micro-frestas de 1 célula
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = ix + dx, nz = iz + dz;
          if (nx < 0 || nz < 0 || nx >= GRID_N || nz >= GRID_N) continue;
          const nh = localGrid.heights[nz * GRID_N + nx];
          if (nh > EMPTY_H + 1) return nh;
        }
      }
      return null;
    }
    return h;
  }

  function normalizeTile(raw, levelName) {
    const mn = raw.min || [0, 0, 0];
    const mx = raw.max || [0, 0, 0];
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
                    const isArr = Array.isArray(o.material);
                    const mats = isArr ? o.material : [o.material];
                    const nextMats = mats.map((m) => {
                      if (!m) return m;
                      if (m.name && m.name.includes('cutout')) {
                        m.transparent = false;
                        m.alphaTest = 0.45;
                      }
                      if (m.map) {
                        m.map.wrapS = THREE.ClampToEdgeWrapping;
                        m.map.wrapT = THREE.ClampToEdgeWrapping;
                        if (m.map.colorSpace !== undefined && THREE.SRGBColorSpace) {
                          m.map.colorSpace = THREE.SRGBColorSpace;
                        }
                      }
                      return state.convertMaterial ? state.convertMaterial(m, o) : m;
                    });
                    o.material = isArr ? nextMats : nextMats[0];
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
              state.tileVersion++;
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
    state.convertMaterial = opts.convertMaterial || null;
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

    // Carrega apenas os 1-4 tiles SLOD1 imediatos ao redor da casa do protagonista para abrir rápido
    const slod1RadiusSq = 450 * 450;
    const initialSlod1 = state.levels.slod1.filter((t) => distToTileSq(t, sx, sz) <= slod1RadiusSq);
    const queue = initialSlod1.length > 0 ? initialSlod1 : state.levels.slod1.slice(0, 2);
    const total = Math.max(1, queue.length);
    let done = 0;

    for (let i = 0; i < queue.length; i += 2) {
      const slice = queue.slice(i, i + 2);
      await Promise.all(
        slice.map((t) =>
          loadTile(t).finally(() => {
            done++;
            if (onProgress) {
              const pct = 20 + Math.round((done / total) * 75);
              onProgress('Carregando Los Santos (' + done + '/' + total + ')...', pct);
            }
          })
        )
      );
    }

    updateStreaming(sx, sz, true);
    rebuildLocalGrid(sx, sz);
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
    if (!force && (px - state.lastPx) ** 2 + (pz - state.lastPz) ** 2 < 144) return;
    state.lastPx = px;
    state.lastPz = pz;

    const slod1VisR = state.isLowRam ? 750 : 1050;
    const slod2VisR = state.isLowRam ? 1900 : 2800;
    const unloadR = state.isLowRam ? 1500 : 2100;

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

    if (state.activeLoads >= 1) return;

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
    if (candidates.length > 0) {
      loadTile(candidates[0].tile);
    }
  }

  function getGroundHeight(x, z) {
    return sampleGrid(x, z);
  }

  function getWalkableGround(x, z, curY, maxStep = 1.25) {
    const h = sampleGrid(x, z);
    if (h === null) return Number.isFinite(curY) ? curY : DEFAULT_SPAWN.y;
    if (Number.isFinite(curY) && h - curY > maxStep + 1.5) {
      return curY;
    }
    return h;
  }

  function resolveMapWallCollision(pos, radius, vel = null, maxStep = 1.15) {
    ensureLocalGrid(pos.x, pos.z);
    const minIx = Math.floor((pos.x - radius - localGrid.minX) / GRID_STEP);
    const maxIx = Math.floor((pos.x + radius - localGrid.minX) / GRID_STEP);
    const minIz = Math.floor((pos.z - radius - localGrid.minZ) / GRID_STEP);
    const maxIz = Math.floor((pos.z + radius - localGrid.minZ) / GRID_STEP);

    let hitWall = false;
    for (let iz = minIz; iz <= maxIz; iz++) {
      if (iz < 0 || iz >= GRID_N) continue;
      const row = iz * GRID_N;
      const cMinZ = localGrid.minZ + iz * GRID_STEP;
      const cMaxZ = cMinZ + GRID_STEP;
      for (let ix = minIx; ix <= maxIx; ix++) {
        if (ix < 0 || ix >= GRID_N) continue;
        const h = localGrid.heights[row + ix];
        if (h <= EMPTY_H + 1) continue;
        if (h - pos.y <= maxStep) continue;

        const cMinX = localGrid.minX + ix * GRID_STEP;
        const cMaxX = cMinX + GRID_STEP;
        const closestX = Math.max(cMinX, Math.min(pos.x, cMaxX));
        const closestZ = Math.max(cMinZ, Math.min(pos.z, cMaxZ));
        const dx = pos.x - closestX;
        const dz = pos.z - closestZ;
        const distSq = dx * dx + dz * dz;
        if (distSq < radius * radius) {
          const dist = Math.sqrt(distSq);
          const nx = dist > 0.0001 ? dx / dist : 1;
          const nz = dist > 0.0001 ? dz / dist : 0;
          const pen = radius - dist;
          pos.x += nx * pen;
          pos.z += nz * pen;
          if (vel) {
            const vn = vel.x * nx + vel.z * nz;
            if (vn < 0) {
              vel.x -= vn * nx;
              vel.z -= vn * nz;
            }
          }
          hitWall = true;
        }
      }
    }
    return hitWall;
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
