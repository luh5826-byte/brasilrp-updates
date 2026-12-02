// Streaming online HD (GTN1 + KTX2) + SLOD1/SLOD2 GLB e física O(1) de Los Santos (GTA V v5)
(function () {
  'use strict';

  const BASE_URL = 'https://static.electron-services.com/gtav/map/v5/';
  const IDB_NAME = 'brasilrp_ls_online_v3';
  const IDB_STORE = 'tiles';

  // Spawn na rua em frente à Casa do Protagonista (Franklin - Forum Drive, Strawberry - GTA V)
  const DEFAULT_SPAWN = { x: -10.5, y: 31.0, z: 1422.0 };
  const GTN_KINDS = ['opaque', 'decal', 'cutout', 'glow'];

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
    levels: { hd: [], slod1: [], slod2: [] },
    loadedTiles: new Map(), // key -> { tile, level, group, meshes, gtn, loading, empty }
    activeLoads: 0,
    tileVersion: 0,
    rootGroup: null,
    oceanMesh: null,
    gltfLoader: null,
    ktx2Loader: null,
    scene: null,
    convertMaterial: null,
    isLowRam: false,
    lastPx: 1e9,
    lastPz: 1e9
  };

  // --- Decoder GTN1 (blocos HD detalhados do GTA V) ---
  function deinterleave(bytes, count, stride) {
    const out = new Uint8Array(count * stride);
    for (let s = 0; s < stride; s++) {
      const base = s * count;
      for (let i = 0; i < count; i++) {
        out[i * stride + s] = bytes[base + i];
      }
    }
    return out;
  }

  async function gunzipIfNeeded(buf) {
    const u8 = new Uint8Array(buf);
    if (u8.length >= 2 && u8[0] === 0x1f && u8[1] === 0x8b && typeof DecompressionStream !== 'undefined') {
      const ds = new DecompressionStream('gzip');
      return await new Response(new Blob([u8]).stream().pipeThrough(ds)).arrayBuffer();
    }
    return buf;
  }

  function parseGTN1(buf) {
    const dv = new DataView(buf);
    const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
    const ver = dv.getUint32(4, true);
    if (magic !== 'GTN1' || ver < 7 || ver > 11) {
      throw new Error('GTN1 inválido/não suportado: ' + magic + ' v' + ver);
    }

    let o = 8;
    const f32 = () => { const v = dv.getFloat32(o, true); o += 4; return v; };
    const u32 = () => { const v = dv.getUint32(o, true); o += 4; return v; };
    const u16 = () => { const v = dv.getUint16(o, true); o += 2; return v; };

    const origin = [f32(), f32(), f32()];
    const scale = [f32(), f32(), f32()];
    const matCount = u32();
    const classCount = u32();
    const classHeaders = [];
    for (let i = 0; i < classCount; i++) {
      classHeaders.push({ n: u32(), m: u32(), parts: u32() });
    }

    const matStrideFloats = ver >= 10 ? 20 : (ver === 9 ? 16 : 15);
    const matStride4 = matStrideFloats * 4;
    const rawMats = new Float32Array(buf.slice(o, o + matCount * matStride4 * 4));
    o += matCount * matStride4 * 4;

    let mats = rawMats;
    if (matStride4 !== 80) {
      mats = new Float32Array(80 * matCount);
      for (let i = 0; i < matCount; i++) {
        mats.set(rawMats.subarray(i * matStride4, (i + 1) * matStride4), 80 * i);
      }
    }

    const partTables = classHeaders.map(({ parts }) => {
      const arr = [];
      for (let i = 0; i < parts; i++) {
        arr.push({
          start: u32(),
          count: u32(),
          uv0: [f32(), f32(), f32(), f32()],
          uv1: [f32(), f32(), f32(), f32()]
        });
      }
      return arr;
    });

    if (ver >= 8) {
      // Pula grid/cells espaciais internos (não necessários para render)
      o += 16; // x, y, size, side
      for (let i = 0; i < classCount; i++) {
        const cellCount = u32();
        o += cellCount * 28; // 3*u32 + 4*f32
      }
    }

    const atlasWidth = u32();
    const atlasHeight = u32();
    const atlasPad = u32();
    const texCount = u32();
    o += texCount * 20; // 3*u32 + 4*u16
    u32();
    const extraLen = u32();
    o += extraLen + ((4 - (extraLen % 4)) % 4);

    let needUv1 = false;
    let needC1 = false;
    for (let i = 0; i < matCount; i++) {
      const type = mats[80 * i];
      const flags = mats[80 * i + 2];
      const isTerrain = type > 0.5 && type < 1.5;
      const isTerrain5 = type > 4.5 && type < 5.5;
      if ((flags % 2 >= 1) || ((isTerrain || isTerrain5) && Math.floor(flags / 2) % 2 >= 1)) needUv1 = true;
      if (isTerrain || Math.floor(flags / 4) % 2 >= 1) needC1 = true;
    }

    const rawU8 = new Uint8Array(buf);
    const readAligned = (len) => {
      const sl = rawU8.subarray(o, o + len);
      o += len + ((4 - (len % 4)) % 4);
      return sl;
    };
    const readDeltaU16 = (count, channels) => {
      const deint = deinterleave(readAligned(count * channels * 2), count * channels, 2);
      const arr = new Uint16Array(deint.buffer);
      for (let c = 0; c < channels; c++) {
        let acc = 0;
        const start = c * count;
        const end = start + count;
        for (let i = start; i < end; i++) {
          acc = (acc + arr[i]) & 65535;
          arr[i] = acc;
        }
      }
      return arr;
    };

    const classes = [];
    classHeaders.forEach(({ n, m }, cIdx) => {
      if (n === 0) return;
      const posRaw = readDeltaU16(n, 3);
      const nrmRaw = new Int8Array(readAligned(3 * n).slice().buffer);
      const uv0Raw = readDeltaU16(n, 2);
      const uv1Raw = readDeltaU16(n, 2);
      const c0 = readAligned(4 * n).slice();
      const c1 = readAligned(4 * n);
      const matIdx = new Uint16Array(deinterleave(readAligned(2 * n), n, 2).buffer);
      const idxDelta = new Int32Array(deinterleave(readAligned(4 * m), m, 4).buffer);
      for (let i = 1; i < m; i++) idxDelta[i] += idxDelta[i - 1];

      const pos = new Uint16Array(3 * n);
      const nrm = new Int8Array(3 * n);
      for (let i = 0; i < n; i++) {
        pos[3 * i] = posRaw[i];
        pos[3 * i + 1] = posRaw[2 * n + i];
        pos[3 * i + 2] = 65535 - posRaw[n + i];
        nrm[3 * i] = nrmRaw[3 * i];
        nrm[3 * i + 1] = nrmRaw[3 * i + 2];
        nrm[3 * i + 2] = -nrmRaw[3 * i + 1];
      }

      const uv0 = new Float32Array(2 * n);
      const uv1 = needUv1 ? new Float32Array(2 * n) : null;
      for (const p of partTables[cIdx]) {
        for (let i = p.start; i < p.start + p.count; i++) {
          uv0[2 * i] = p.uv0[0] + uv0Raw[i] * p.uv0[2];
          uv0[2 * i + 1] = p.uv0[1] + uv0Raw[n + i] * p.uv0[3];
          if (uv1) {
            uv1[2 * i] = p.uv1[0] + uv1Raw[i] * p.uv1[2];
            uv1[2 * i + 1] = p.uv1[1] + uv1Raw[n + i] * p.uv1[3];
          }
        }
      }

      const matF = new Float32Array(n);
      for (let i = 0; i < n; i++) matF[i] = matIdx[i];

      classes.push({
        kind: GTN_KINDS[cIdx % GTN_KINDS.length],
        n,
        pos,
        nrm,
        uv0,
        uv1,
        c0,
        c1: needC1 ? c1.slice() : null,
        mat: matF,
        idx: n <= 65536 ? Uint16Array.from(idxDelta) : new Uint32Array(idxDelta.buffer)
      });
    });

    return {
      position: [origin[0], origin[2], -origin[1] - 65535 * scale[1]],
      scale: [65535 * scale[0], 65535 * scale[2], 65535 * scale[1]],
      materials: mats,
      materialCount: matCount,
      classes,
      atlas: { width: atlasWidth, height: atlasHeight, pad: atlasPad }
    };
  }

  // --- Shader WebGL2 (GLSL 3.00 es) para GTN1 HD ---
  const GTN_VERT = `
    in vec3 aNormal;
    in vec2 aUv0;
    in vec2 aUv1;
    in vec4 aC0;
    in vec4 aC1;
    in float aMat;
    out vec2 vUv0;
    out vec2 vUv1;
    out vec4 vC0;
    out vec4 vC1;
    out float vMatF;
    out vec3 vNormal;
    out vec3 vWorld;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorld = wp.xyz;
      vNormal = normalize(aNormal);
      vUv0 = aUv0;
      vUv1 = aUv1;
      vC0 = aC0;
      vC1 = aC1;
      vMatF = aMat;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  const GTN_FRAG = `
    uniform sampler2D uAtlas;
    uniform highp sampler2D uMats;
    uniform vec2 uAtlasSize;
    uniform float uPadLod;
    uniform vec3 uFogColor;
    uniform float uFogDensity;
    in vec2 vUv0;
    in vec2 vUv1;
    in vec4 vC0;
    in vec4 vC1;
    in float vMatF;
    in vec3 vNormal;
    in vec3 vWorld;
    out vec4 outFragColor;

    #define vMat int(vMatF + 0.5)

    vec4 sampleSlot(int i, vec2 uv) {
      vec4 r = texelFetch(uMats, ivec2(i, vMat), 0);
      if (r.z <= 0.0) return vec4(0.5, 0.5, 0.5, 1.0);
      vec2 dx = dFdx(uv) * r.zw;
      vec2 dy = dFdy(uv) * r.zw;
      float lod = log2(max(max(length(dx * uAtlasSize), length(dy * uAtlasSize)), 1e-6));
      if (lod >= uPadLod + 2.0) return texelFetch(uMats, ivec2(i + 7, vMat), 0);
      float s = exp2(min(0.0, uPadLod - lod));
      vec4 c = textureGrad(uAtlas, r.xy + fract(uv) * r.zw, dx * s, dy * s);
      if (lod > uPadLod) {
        c = mix(c, texelFetch(uMats, ivec2(i + 7, vMat), 0), smoothstep(uPadLod, uPadLod + 2.0, lod));
      }
      return c;
    }

    void main() {
      vec4 head = texelFetch(uMats, ivec2(0, vMat), 0);
      float mType = head.x;
      float flags = head.z;
      vec3 col;
      float alpha = 1.0;

      if (mType > 0.5 && mType < 1.5) {
        vec4 w = vC1;
        float ws = max(w.r + w.g + w.b + w.a, 0.001);
        w /= ws;
        col = w.r * sampleSlot(3, vUv0).rgb
            + w.g * sampleSlot(4, vUv0).rgb
            + w.b * sampleSlot(5, vUv0).rgb
            + w.a * sampleSlot(6, vUv0).rgb;
      } else if (mType > 4.5 && mType < 5.5) {
        vec4 w = vC1;
        float ws = max(w.r + w.g + w.b + w.a, 0.001);
        w /= ws;
        vec4 tile = texelFetch(uMats, ivec2(15, vMat), 0);
        col = w.r * sampleSlot(3, vUv0 * max(tile.x, 1.0)).rgb
            + w.g * sampleSlot(4, vUv0 * max(tile.y, 1.0)).rgb
            + w.b * sampleSlot(5, vUv0 * max(tile.z, 1.0)).rgb
            + w.a * sampleSlot(6, vUv0 * max(tile.w, 1.0)).rgb;
      } else {
        vec4 d = sampleSlot(1, vUv0);
        col = d.rgb;
        alpha = d.a;
        if (mod(flags, 2.0) > 0.5) {
          vec4 d2 = sampleSlot(2, vUv1);
          col = mix(col, d2.rgb, d2.a);
        }
      }

      if (mod(floor(flags / 4.0), 2.0) > 0.5) {
        col *= vC1.rgb;
      }

      #ifdef IS_DECAL
        alpha *= vC0.a;
        if (alpha < 0.02) discard;
      #endif
      #ifdef IS_CUTOUT
        if (alpha < 0.35) discard;
      #endif

      vec3 sunDir = normalize(vec3(0.55, 0.82, 0.35));
      float ndl = max(dot(normalize(vNormal), sunDir), 0.0);
      float ao = mix(0.62, 1.0, vC0.r);
      vec3 lit = col * (0.58 + 0.52 * ndl) * ao;

      float dist = length(vWorld - cameraPosition);
      float fogF = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
      lit = mix(lit, uFogColor, clamp(fogF, 0.0, 1.0));

      outFragColor = vec4(lit, alpha);
    }
  `;

  function createGTNMaterial(kind, atlasTex, matsTex, atlasW, atlasH, pad) {
    const defines = {};
    if (kind === 'cutout') defines.IS_CUTOUT = '';
    if (kind === 'decal') defines.IS_DECAL = '';
    const fogColor = (state.scene && state.scene.fog) ? state.scene.fog.color : new THREE.Color(0x9ec5e6);
    const fogDensity = (state.scene && state.scene.fog && state.scene.fog.density) ? state.scene.fog.density : 0.0007;

    return new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      defines,
      vertexShader: GTN_VERT,
      fragmentShader: GTN_FRAG,
      uniforms: {
        uAtlas: { value: atlasTex },
        uMats: { value: matsTex },
        uAtlasSize: { value: new THREE.Vector2(atlasW, atlasH) },
        uPadLod: { value: Math.log2(Math.max(1, pad || 8)) },
        uFogColor: { value: fogColor },
        uFogDensity: { value: fogDensity }
      },
      transparent: kind === 'decal' || kind === 'glow',
      depthWrite: kind !== 'decal' && kind !== 'glow',
      polygonOffset: kind === 'decal',
      polygonOffsetFactor: kind === 'decal' ? -2 : 0,
      polygonOffsetUnits: kind === 'decal' ? -2 : 0,
      side: kind === 'cutout' ? THREE.DoubleSide : THREE.FrontSide
    });
  }

  function buildGTNGroup(gtn, atlasTex) {
    const matsTex = new THREE.DataTexture(
      gtn.materials,
      20,
      gtn.materialCount,
      THREE.RGBAFormat,
      THREE.FloatType
    );
    matsTex.minFilter = THREE.NearestFilter;
    matsTex.magFilter = THREE.NearestFilter;
    matsTex.needsUpdate = true;

    const grp = new THREE.Group();
    grp.position.set(gtn.position[0], gtn.position[1], gtn.position[2]);
    grp.scale.set(gtn.scale[0], gtn.scale[1], gtn.scale[2]);

    const w = (atlasTex && atlasTex.image && atlasTex.image.width) || gtn.atlas.width || 2048;
    const h = (atlasTex && atlasTex.image && atlasTex.image.height) || gtn.atlas.height || 2048;
    const isReducedAtlas = gtn.atlas.width && w < gtn.atlas.width;
    const padLod = Math.max(0, Math.log2(Math.max(1, gtn.atlas.pad || 8)) - (isReducedAtlas ? 1 : 0));

    const meshes = [];
    for (const cls of gtn.classes) {
      if (cls.kind === 'glow') continue; // evita brilho excessivo/additive no dia
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(cls.pos, 3, true));
      geo.setAttribute('aNormal', new THREE.BufferAttribute(cls.nrm, 3, true));
      geo.setAttribute('aUv0', new THREE.BufferAttribute(cls.uv0, 2, false));
      geo.setAttribute('aUv1', new THREE.BufferAttribute(cls.uv1 || cls.uv0, 2, false));
      geo.setAttribute('aC0', new THREE.BufferAttribute(cls.c0, 4, true));
      geo.setAttribute('aC1', new THREE.BufferAttribute(cls.c1 || cls.c0, 4, true));
      geo.setAttribute('aMat', new THREE.BufferAttribute(cls.mat, 1, false));
      geo.setIndex(new THREE.BufferAttribute(cls.idx, 1));

      const mat = createGTNMaterial(cls.kind, atlasTex, matsTex, w, h, Math.pow(2, padLod));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = true;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      grp.add(mesh);
      meshes.push(mesh);
    }

    grp.matrixAutoUpdate = false;
    grp.updateMatrix();
    grp.updateMatrixWorld(true);
    return { grp, meshes, matsTex };
  }

  // --- Grid Local O(1) de Altura & Colisão (64m x 64m, passo 1.0m) ---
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

  function rasterTriangle(heights, minX, minZ, ax, ay, az, bx, by, bz, cx, cy, cz) {
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const ny = uz * vx - ux * vz;
    const nx = uy * vz - uz * vy;
    const nz = ux * vy - uy * vx;
    const nLenSq = nx * nx + ny * ny + nz * nz;
    if (nLenSq < 1e-8 || (ny * ny) / nLenSq < 0.08) return;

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
      return;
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

    const hdEntries = [];
    const fallbackEntries = [];
    for (const entry of state.loadedTiles.values()) {
      if (!entry.group || entry.empty) continue;
      const t = entry.tile;
      if (t.maxX < minX || t.minX > maxX || t.maxZ < minZ || t.minZ > maxZ) continue;
      if (entry.level === 'hd' && entry.gtn) hdEntries.push(entry);
      else if (entry.level === 'slod1') fallbackEntries.push(entry);
    }

    const heights = localGrid.heights;
    if (hdEntries.length > 0) {
      for (const entry of hdEntries) {
        const gtn = entry.gtn;
        const px0 = gtn.position[0], py0 = gtn.position[1], pz0 = gtn.position[2];
        const sx = gtn.scale[0] / 65535, sy = gtn.scale[1] / 65535, sz = gtn.scale[2] / 65535;
        for (const cls of gtn.classes) {
          if (cls.kind !== 'opaque') continue;
          const p = cls.pos;
          const idx = cls.idx;
          for (let t = 0; t < idx.length; t += 3) {
            const i0 = idx[t] * 3, i1 = idx[t + 1] * 3, i2 = idx[t + 2] * 3;
            const ax = px0 + p[i0] * sx, bx = px0 + p[i1] * sx, cx = px0 + p[i2] * sx;
            if ((ax < minX && bx < minX && cx < minX) || (ax > maxX && bx > maxX && cx > maxX)) continue;
            const az = pz0 + p[i0 + 2] * sz, bz = pz0 + p[i1 + 2] * sz, cz = pz0 + p[i2 + 2] * sz;
            if ((az < minZ && bz < minZ && cz < minZ) || (az > maxZ && bz > maxZ && cz > maxZ)) continue;
            const ay = py0 + p[i0 + 1] * sy, by = py0 + p[i1 + 1] * sy, cy = py0 + p[i2 + 1] * sy;
            rasterTriangle(heights, minX, minZ, ax, ay, az, bx, by, bz, cx, cy, cz);
          }
        }
      }
      return;
    }

    for (const entry of fallbackEntries) {
      for (const mesh of entry.meshes) {
        const geo = mesh.geometry;
        if (!geo || !geo.attributes || !geo.attributes.position) continue;
        const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
        if (mat && mat.name && mat.name.includes('cutout')) continue;
        const m = mesh.matrixWorld.elements;
        const m0 = m[0], m1 = m[1], m2 = m[2], m4 = m[4], m5 = m[5], m6 = m[6];
        const m8 = m[8], m9 = m[9], m10 = m[10], m12 = m[12], m13 = m[13], m14 = m[14];
        const posArr = geo.attributes.position.array;
        const iArr = geo.index ? geo.index.array : null;
        const triCount = iArr ? (iArr.length / 3) : (geo.attributes.position.count / 3);
        for (let t = 0; t < triCount; t++) {
          const i0 = (iArr ? iArr[t * 3] : t * 3) * 3;
          const i1 = (iArr ? iArr[t * 3 + 1] : t * 3 + 1) * 3;
          const i2 = (iArr ? iArr[t * 3 + 2] : t * 3 + 2) * 3;
          const ax = m0 * posArr[i0] + m4 * posArr[i0 + 1] + m8 * posArr[i0 + 2] + m12;
          const bx = m0 * posArr[i1] + m4 * posArr[i1 + 1] + m8 * posArr[i1 + 2] + m12;
          const cx = m0 * posArr[i2] + m4 * posArr[i2 + 1] + m8 * posArr[i2 + 2] + m12;
          if ((ax < minX && bx < minX && cx < minX) || (ax > maxX && bx > maxX && cx > maxX)) continue;
          const az = m2 * posArr[i0] + m6 * posArr[i0 + 1] + m10 * posArr[i0 + 2] + m14;
          const bz = m2 * posArr[i1] + m6 * posArr[i1 + 1] + m10 * posArr[i1 + 2] + m14;
          const cz = m2 * posArr[i2] + m6 * posArr[i2 + 1] + m10 * posArr[i2 + 2] + m14;
          if ((az < minZ && bz < minZ && cz < minZ) || (az > maxZ && bz > maxZ && cz > maxZ)) continue;
          const ay = m1 * posArr[i0] + m5 * posArr[i0 + 1] + m9 * posArr[i0 + 2] + m13;
          const by = m1 * posArr[i1] + m5 * posArr[i1 + 1] + m9 * posArr[i1 + 2] + m13;
          const cy = m1 * posArr[i2] + m5 * posArr[i2 + 1] + m9 * posArr[i2 + 2] + m13;
          rasterTriangle(heights, minX, minZ, ax, ay, az, bx, by, bz, cx, cy, cz);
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
    const threeMinX = mn[0], threeMaxX = mx[0];
    const threeMinY = mn[2], threeMaxY = mx[2];
    const threeMinZ = -mx[1], threeMaxZ = -mn[1];
    const parts = raw.parts || {};
    const mainRange = parts.glb || parts.near || [0, raw.bytes || 0];
    return {
      key: levelName + ':' + raw.id,
      id: raw.id,
      level: levelName,
      file: raw.file,
      atlases: raw.atlases || null,
      offset: mainRange[0] || 0,
      length: mainRange[1] || 0,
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
    if (onProgress) onProgress('Baixando índice de Los Santos HD...', 10);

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
      if (name !== 'hd' && name !== 'slod1' && name !== 'slod2') continue;
      state.levels[name] = (lv.tiles || [])
        .filter((t) => {
          const p = t.parts || {};
          const r = p.glb || p.near;
          return r && r[1] >= 128;
        })
        .map((t) => normalizeTile(t, name));
    }
    return data;
  }

  async function fetchRangeCached(relUrl, offset, length) {
    const cacheKey = relUrl + ':' + offset + ':' + length;
    const cached = await idbGet(cacheKey);
    if (cached && cached.byteLength >= 64) return cached;

    const headers = (offset > 0 || length > 0)
      ? { Range: 'bytes=' + offset + '-' + (offset + length - 1) }
      : {};
    const res = await fetch(BASE_URL + relUrl, { headers });
    if (!res.ok) throw new Error('HTTP ' + res.status + ' em ' + relUrl);
    let buf = await res.arrayBuffer();
    if (res.status === 200 && length > 0 && buf.byteLength > length) {
      buf = buf.slice(offset, offset + length);
    }
    idbPut(cacheKey, buf);
    return buf;
  }

  function decodeKTX2Buffer(buf) {
    return new Promise((resolve, reject) => {
      if (!state.ktx2Loader) return reject(new Error('KTX2Loader indisponível'));
      state.ktx2Loader.parse(buf, resolve, reject);
    });
  }

  function loadTile(tile) {
    if (state.loadedTiles.has(tile.key)) {
      return Promise.resolve(state.loadedTiles.get(tile.key));
    }
    const entry = { tile, level: tile.level, group: null, meshes: [], gtn: null, matsTex: null, atlasTex: null, loading: true, empty: false };
    state.loadedTiles.set(tile.key, entry);
    state.activeLoads++;

    if (tile.level === 'hd') {
      const atlasRel = tile.atlases && (tile.atlases[1] || tile.atlases[0]);
      if (!atlasRel) {
        entry.empty = true;
        entry.loading = false;
        state.activeLoads = Math.max(0, state.activeLoads - 1);
        return Promise.resolve(entry);
      }

      return Promise.all([
        fetchRangeCached(tile.file, tile.offset, tile.length).then(gunzipIfNeeded),
        fetchRangeCached(atlasRel, 0, 0).then(decodeKTX2Buffer)
      ])
        .then(([rawGeoBuf, atlasTex]) => {
          if (atlasTex) {
            atlasTex.anisotropy = 4;
            atlasTex.needsUpdate = true;
          }
          const gtn = parseGTN1(rawGeoBuf);
          const built = buildGTNGroup(gtn, atlasTex);
          if (state.rootGroup) state.rootGroup.add(built.grp);
          entry.group = built.grp;
          entry.meshes = built.meshes;
          entry.gtn = gtn;
          entry.matsTex = built.matsTex;
          entry.atlasTex = atlasTex;
          entry.loading = false;
          state.tileVersion++;
          return entry;
        })
        .catch((err) => {
          console.warn('Falha tile HD', tile.id, err);
          state.loadedTiles.delete(tile.key);
          return null;
        })
        .finally(() => {
          state.activeLoads = Math.max(0, state.activeLoads - 1);
        });
    }

    // SLOD1 / SLOD2 (GLB padrão)
    return fetchRangeCached(tile.file, tile.offset, tile.length)
      .then((buf) => {
        if (!buf || buf.byteLength < 128) {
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
                      const outM = state.convertMaterial ? state.convertMaterial(m, o) : m;
                      if (outM && tile.level === 'slod1') {
                        outM.polygonOffset = true;
                        outM.polygonOffsetFactor = 2;
                        outM.polygonOffsetUnits = 2;
                      }
                      return outM;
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
    if (entry.atlasTex) entry.atlasTex.dispose();
    if (entry.matsTex) entry.matsTex.dispose();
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
    entry.gtn = null;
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
    state.ktx2Loader = opts.ktx2Loader || (opts.gltfLoader && opts.gltfLoader.ktx2Loader) || null;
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

    // Carrega os blocos HD (256m) ao redor do spawn + o bloco SLOD1 de base
    const hdInitSq = 220 * 220;
    const slod1InitSq = 450 * 450;
    const initialHd = state.levels.hd.filter((t) => distToTileSq(t, sx, sz) <= hdInitSq);
    const initialSlod1 = state.levels.slod1.filter((t) => distToTileSq(t, sx, sz) <= slod1InitSq);
    const queue = [...initialHd, ...initialSlod1];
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
              onProgress('Carregando Los Santos HD (' + done + '/' + total + ')...', pct);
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
    if (!force && (px - state.lastPx) ** 2 + (pz - state.lastPz) ** 2 < 100) return;
    state.lastPx = px;
    state.lastPz = pz;

    const hdVisR = state.isLowRam ? 220 : 320;
    const hdUnloadR = state.isLowRam ? 400 : 560;
    const slod1VisR = state.isLowRam ? 850 : 1200;
    const slod2VisR = state.isLowRam ? 2100 : 3200;
    const slod1UnloadR = state.isLowRam ? 1500 : 2200;

    const hdVisSq = hdVisR * hdVisR;
    const hdUnloadSq = hdUnloadR * hdUnloadR;
    const slod1VisSq = slod1VisR * slod1VisR;
    const slod2VisSq = slod2VisR * slod2VisR;
    const slod1UnloadSq = slod1UnloadR * slod1UnloadR;

    const loadedHd = [];
    for (const entry of state.loadedTiles.values()) {
      if (entry.level === 'hd' && entry.group && !entry.empty) {
        const dSq = distToTileSq(entry.tile, px, pz);
        if (dSq <= hdVisSq) {
          entry.group.visible = true;
          loadedHd.push(entry.tile);
        } else if (dSq > hdUnloadSq) {
          disposeEntry(entry);
          state.loadedTiles.delete(entry.tile.key);
        } else {
          entry.group.visible = false;
        }
      }
    }

    const loadedSlod1 = [];
    for (const entry of state.loadedTiles.values()) {
      if (entry.level === 'slod1' && entry.group && !entry.empty) {
        const dSq = distToTileSq(entry.tile, px, pz);
        if (dSq <= slod1VisSq) {
          // Mantém slod1 visível se ainda não houver HD cobrindo o centro ou como fundo distante
          entry.group.visible = true;
          loadedSlod1.push(entry.tile);
        } else if (dSq > slod1UnloadSq) {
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
    for (const t of state.levels.hd) {
      if (state.loadedTiles.has(t.key)) continue;
      const dSq = distToTileSq(t, px, pz);
      if (dSq <= hdVisSq) candidates.push({ tile: t, dSq, prio: 0 });
    }
    for (const t of state.levels.slod1) {
      if (state.loadedTiles.has(t.key)) continue;
      const dSq = distToTileSq(t, px, pz);
      if (dSq <= slod1VisSq) candidates.push({ tile: t, dSq, prio: 1 });
    }
    for (const t of state.levels.slod2) {
      if (state.loadedTiles.has(t.key)) continue;
      const dSq = distToTileSq(t, px, pz);
      if (dSq <= slod2VisSq) candidates.push({ tile: t, dSq, prio: 2 });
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
