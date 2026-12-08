// Streaming online HD (GTN1 + KTX2) + SLOD1/SLOD2 GLB e física O(1) de Los Santos (GTA V v5)
(function () {
  'use strict';

  const BASE_URL = 'https://static.electron-services.com/gtav/map/v5/';
  const IDB_NAME = 'brasilrp_ls_online_v3';
  const IDB_STORE = 'tiles';
  const IS_NATIVE_ANDROID_CACHE = Boolean(
    typeof window !== 'undefined' &&
    window.BrasilNative &&
    typeof location !== 'undefined' &&
    location.hostname === 'appassets.androidplatform.net'
  );

  // Spawn na rua em frente à Casa do Protagonista (Franklin - Forum Drive, Strawberry - GTA V)
  const DEFAULT_SPAWN = { x: -10.5, y: 31.0, z: 1422.0 };
  const GTN_KINDS = ['opaque', 'decal', 'cutout', 'glow'];

  // === CONSTANTES DE STREAMING ESPACIAL EM 3 ZONAS + CACHE LRU EM RAM/VRAM ===
  const STREAM_CFG = {
    BOOT_RADIUS: 200,                  // Boot leve: carrega o entorno imediato do spawn em HD
    ACTIVE_RADIUS: 225,                // Teto da Zona Ativa HD (escalado por qualidade: 115..220m, mantendo 60 FPS)
    PREFETCH_RADIUS: 420,              // Zona de Pré-carregamento base (parado / a pé)
    UNLOAD_RADIUS: 580,                // Zona mínima antes de ficar elegível para eviction LRU
    HYSTERESIS_GAP: 150,               // Folga mínima entre PREFETCH_RADIUS e UNLOAD_RADIUS
    SLOD2_ACTIVE_RADIUS: 1450,         // Horizonte SLOD2 visível em terra
    SLOD2_UNLOAD_RADIUS: 2400,         // Em aparelhos >= 4GB RAM, SLOD2 nunca é descarregado
    LOOKAHEAD_SEC: 3.0,                // Antecipação direcional base (parado / a pé)
    MAX_LOOKAHEAD_M: 180,              // Limite base do ponto de antecipação
    HIGH_SPEED_LOOKAHEAD_SEC: 5.5,     // Antecipação em alta velocidade
    HIGH_SPEED_MAX_LOOKAHEAD_M: 340,   // Limite em alta velocidade
    HIGH_SPEED_PREFETCH_RADIUS: 660,   // Zona de prefetch em alta velocidade
    HIGH_SPEED_THRESHOLD_MPS: 22.0,    // ~80 km/h para atingir escala máxima
    GPU_UPLOAD_BUDGET_MS: 2.2          // Orçamento máximo por frame (ms) para upload na GPU
  };

  let _placeholderAtlasTex = null;
  function getPlaceholderAtlasTex() {
    if (_placeholderAtlasTex) return _placeholderAtlasTex;
    const data = new Uint8Array([
      138, 143, 150, 255, 132, 137, 144, 255,
      132, 137, 144, 255, 138, 143, 150, 255
    ]);
    const tex = new THREE.DataTexture(data, 2, 2, THREE.RGBAFormat);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    _placeholderAtlasTex = tex;
    return tex;
  }

  let idbPromise = null;
  function openDB() {
    if (idbPromise) return idbPromise;
    idbPromise = new Promise((resolve) => {
      try {
        if (navigator.storage && navigator.storage.persist) {
          navigator.storage.persist().catch(() => {});
        }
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
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(val, key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch (e) {
        resolve(false);
      }
    });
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
    waterQuadsMesh: null,
    waterQuads: null,
    waterMat: null,
    gltfLoader: null,
    ktx2Loader: null,
    renderer: null,
    scene: null,
    convertMaterial: null,
    isLowRam: false,
    ramMb: 4096,
    isHighRam: false,
    isLoadingMode: false,
    maxAnisotropy: 8,
    anisotropyLevel: 4,
    lastHdActiveR: 165,
    lastPx: 1e9,
    lastPz: 1e9,
    lastCfX: 0,
    lastCfZ: -1,
    curPx: DEFAULT_SPAWN.x,
    curPz: DEFAULT_SPAWN.z,
    curVelX: 0,
    curVelZ: 0,
    curCfX: 0,
    curCfZ: -1,
    curAerial: false,
    hasPendingStream: false,
    streamDirty: true,
    hdBoxUniform: null,
    preloadPromise: null,
    preloadDone: false,
    preloadSpawn: null,
    preloadProgressCb: null,
    preloadLastMsg: 'Conectando a Los Santos Online...',
    preloadLastPct: 12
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
      let bMinX = 65535, bMinY = 65535, bMinZ = 65535;
      let bMaxX = 0, bMaxY = 0, bMaxZ = 0;
      for (let i = 0; i < n; i++) {
        const px = posRaw[i];
        const py = posRaw[2 * n + i];
        const pz = 65535 - posRaw[n + i];
        pos[3 * i] = px;
        pos[3 * i + 1] = py;
        pos[3 * i + 2] = pz;
        if (px < bMinX) bMinX = px;
        if (px > bMaxX) bMaxX = px;
        if (py < bMinY) bMinY = py;
        if (py > bMaxY) bMaxY = py;
        if (pz < bMinZ) bMinZ = pz;
        if (pz > bMaxZ) bMaxZ = pz;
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
        idx: n <= 65536 ? Uint16Array.from(idxDelta) : new Uint32Array(idxDelta.buffer),
        bbMin: [bMinX / 65535, bMinY / 65535, bMinZ / 65535],
        bbMax: [bMaxX / 65535, bMaxY / 65535, bMaxZ / 65535]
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

  // --- Pool de Web Workers para gunzip + parseGTN1 + buildGTNSpatialIndex (ZERO bloqueio na main thread!) ---
  const _gtnWorkerPool = {
    workers: [],
    idle: [],
    queue: [],
    pending: new Map(),
    nextId: 1,
    blobUrl: null,
    disabled: false
  };

  function buildGtnWorkerSource() {
    return `'use strict';
const GTN_KINDS = ['opaque', 'decal', 'cutout', 'glow'];
${deinterleave.toString()}
${gunzipIfNeeded.toString()}
${parseGTN1.toString()}
${buildGTNSpatialIndex.toString()}
self.onmessage = async function(ev) {
  const msg = ev.data;
  if (!msg || !msg.buf) return;
  try {
    const raw = await gunzipIfNeeded(msg.buf);
    const gtn = parseGTN1(raw);
    buildGTNSpatialIndex(gtn);
    const transfers = new Set();
    if (gtn.materials && gtn.materials.buffer) transfers.add(gtn.materials.buffer);
    for (let i = 0; i < gtn.classes.length; i++) {
      const c = gtn.classes[i];
      if (c.pos) transfers.add(c.pos.buffer);
      if (c.nrm) transfers.add(c.nrm.buffer);
      if (c.uv0) transfers.add(c.uv0.buffer);
      if (c.uv1) transfers.add(c.uv1.buffer);
      if (c.c0) transfers.add(c.c0.buffer);
      if (c.c1) transfers.add(c.c1.buffer);
      if (c.mat) transfers.add(c.mat.buffer);
      if (c.idx) transfers.add(c.idx.buffer);
      if (c._bucketOffsets) transfers.add(c._bucketOffsets.buffer);
      if (c._bucketTris) transfers.add(c._bucketTris.buffer);
    }
    self.postMessage({ id: msg.id, ok: true, gtn }, Array.from(transfers));
  } catch (err) {
    self.postMessage({ id: msg.id, ok: false, error: String(err && err.message || err) });
  }
};`;
  }

  function pumpGtnWorkerQueue() {
    while (_gtnWorkerPool.idle.length > 0 && _gtnWorkerPool.queue.length > 0) {
      const job = _gtnWorkerPool.queue.shift();
      if (job.signal && job.signal.aborted) {
        job.reject(new DOMException('Aborted', 'AbortError'));
        continue;
      }
      const worker = _gtnWorkerPool.idle.pop();
      _gtnWorkerPool.pending.set(job.id, { resolve: job.resolve, reject: job.reject, worker, signal: job.signal });
      try {
        worker.postMessage({ id: job.id, buf: job.buf }, [job.buf]);
      } catch (e) {
        _gtnWorkerPool.pending.delete(job.id);
        _gtnWorkerPool.idle.push(worker);
        job.reject(e);
      }
    }
  }

  function initGtnWorkerPool() {
    if (_gtnWorkerPool.disabled || _gtnWorkerPool.workers.length > 0) return;
    if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
      _gtnWorkerPool.disabled = true;
      return;
    }
    try {
      const src = buildGtnWorkerSource();
      _gtnWorkerPool.blobUrl = URL.createObjectURL(new Blob([src], { type: 'application/javascript' }));
      const count = state.isLowRam ? 1 : Math.max(2, Math.min(3, (navigator.hardwareConcurrency || 4) - 2));
      for (let i = 0; i < count; i++) {
        const w = new Worker(_gtnWorkerPool.blobUrl);
        w.onmessage = (ev) => {
          const data = ev.data || {};
          const p = _gtnWorkerPool.pending.get(data.id);
          if (p) {
            _gtnWorkerPool.pending.delete(data.id);
            _gtnWorkerPool.idle.push(p.worker);
            if (p.signal && p.signal.aborted) {
              p.reject(new DOMException('Aborted', 'AbortError'));
            } else if (data.ok) {
              p.resolve(data.gtn);
            } else {
              p.reject(new Error(data.error || 'GTN Worker error'));
            }
          } else {
            _gtnWorkerPool.idle.push(w);
          }
          pumpGtnWorkerQueue();
        };
        w.onerror = () => {
          // Em caso de falha no WebView, desabilita pool e cai no fallback local
          _gtnWorkerPool.disabled = true;
        };
        _gtnWorkerPool.workers.push(w);
        _gtnWorkerPool.idle.push(w);
      }
    } catch (e) {
      _gtnWorkerPool.disabled = true;
    }
  }

  async function parseGTN1Async(rawBuf, signal = null) {
    if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');
    if (!_gtnWorkerPool.disabled && _gtnWorkerPool.workers.length === 0) {
      initGtnWorkerPool();
    }
    if (!_gtnWorkerPool.disabled && _gtnWorkerPool.workers.length > 0) {
      return await new Promise((resolve, reject) => {
        const id = _gtnWorkerPool.nextId++;
        _gtnWorkerPool.queue.push({ id, buf: rawBuf, resolve, reject, signal });
        pumpGtnWorkerQueue();
      });
    }
    const unzipped = await gunzipIfNeeded(rawBuf);
    if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');
    const gtn = parseGTN1(unzipped);
    buildGTNSpatialIndex(gtn);
    return gtn;
  }

  // --- Shader WebGL2 (GLSL 3.00 es) otimizado para GPU Mobile (FP16 + zero sqrt + fog no vertex) ---
  const GTN_VERT = `
    uniform float uFogDensity;
    in vec3 aNormal;
    in vec2 aUv0;
    in vec2 aUv1;
    in vec4 aC0;
    in vec4 aC1;
    in float aMat;
    out highp vec2 vUv0;
    out highp vec2 vUv1;
    out mediump vec4 vC0;
    out mediump vec4 vC1;
    flat out float vMatF;
    out mediump vec3 vLitCol;
    out mediump float vFogF;
    void main() {
      highp vec4 wp = modelMatrix * vec4(position, 1.0);
      vec3 nrm = normalize(aNormal);
      float ndl = max(dot(nrm, vec3(0.525, 0.783, 0.334)), 0.0);
      float skyMix = nrm.y * 0.5 + 0.5;
      // Iluminação hemisférica GTA V: sol dourado + céu azul nas sombras + AO real de vértice
      vec3 hemi = mix(vec3(0.34, 0.38, 0.44), vec3(0.54, 0.64, 0.78), skyMix);
      vec3 sun = vec3(0.92, 0.85, 0.72) * ndl;
      float ao = mix(0.48, 1.04, aC0.r);
      vLitCol = (hemi + sun) * ao;
      highp vec3 dCam = wp.xyz - cameraPosition;
      highp float distSq = dot(dCam, dCam);
      vFogF = clamp(1.0 - exp(-uFogDensity * uFogDensity * distSq), 0.0, 1.0);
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
    uniform highp vec2 uAtlasSize;
    uniform highp float uPadLod;
    uniform float uHasAtlas;
    uniform mediump vec3 uFogColor;
    in highp vec2 vUv0;
    in highp vec2 vUv1;
    in mediump vec4 vC0;
    in mediump vec4 vC1;
    flat in float vMatF;
    in mediump vec3 vLitCol;
    in mediump float vFogF;
    out mediump vec4 outFragColor;

    #define vMat int(vMatF + 0.5)

    mediump vec4 sampleSlot(int i, highp vec2 uv) {
      highp vec4 r = texelFetch(uMats, ivec2(i, vMat), 0);
      if (r.z <= 0.0) return vec4(0.5, 0.5, 0.5, 1.0);
      if (uHasAtlas < 0.5) return texelFetch(uMats, ivec2(i + 7, vMat), 0);
      highp vec2 sc = r.zw * uAtlasSize;
      highp vec2 dx = dFdx(uv) * sc;
      highp vec2 dy = dFdy(uv) * sc;
      // Usa o menor eixo para o fade de distância, preservando texturas HD nítidas até 500m de altitude!
      highp float minLod = 0.5 * log2(max(min(dot(dx, dx), dot(dy, dy)), 1e-6));
      highp float farLod = uPadLod + 3.8;
      if (minLod >= farLod + 2.2) return texelFetch(uMats, ivec2(i + 7, vMat), 0);
      // Recua halfTex proporcionalmente ao nível de mip para ZERO sangramento/linhas brilhantes nas emendas do atlas!
      highp float effLod = clamp(minLod + 0.25, 0.0, uPadLod);
      highp vec2 halfTex = min(r.zw * 0.45, (0.55 * exp2(effLod)) / uAtlasSize);
      highp vec2 sampleUv = clamp(r.xy + fract(uv) * r.zw, r.xy + halfTex, r.xy + r.zw - halfTex);
      // textureGrad nítido (1.06x) aproveita Full HD+ + MSAA + Anisotropia máxima sem linhas brilhantes
      highp float maxGrad = exp2(uPadLod);
      highp vec2 gdx = dx * 1.06;
      highp vec2 gdy = dy * 1.06;
      highp float gMax = max(length(gdx), length(gdy));
      if (gMax > maxGrad) {
        highp float k = maxGrad / gMax;
        gdx *= k;
        gdy *= k;
      }
      mediump vec4 c = textureGrad(uAtlas, sampleUv, gdx / uAtlasSize, gdy / uAtlasSize);
      float distBlend = smoothstep(farLod, farLod + 2.2, minLod);
      if (distBlend > 0.005) {
        c = mix(c, texelFetch(uMats, ivec2(i + 7, vMat), 0), distBlend);
      }
      return c;
    }

    void main() {
      highp vec4 head = texelFetch(uMats, ivec2(0, vMat), 0);
      float mType = head.x;
      float flags = head.z;
      mediump vec3 col = vec3(0.0);
      mediump float alpha = 1.0;

      if (mType > 0.5 && mType < 1.5) {
        mediump vec4 w = vC1;
        mediump float ws = max(w.r + w.g + w.b + w.a, 0.001);
        w /= ws;
        if (w.r > 0.02) col += w.r * sampleSlot(3, vUv0).rgb;
        if (w.g > 0.02) col += w.g * sampleSlot(4, vUv0).rgb;
        if (w.b > 0.02) col += w.b * sampleSlot(5, vUv0).rgb;
        if (w.a > 0.02) col += w.a * sampleSlot(6, vUv0).rgb;
      } else if (mType > 4.5 && mType < 5.5) {
        mediump vec4 w = vC1;
        mediump float ws = max(w.r + w.g + w.b + w.a, 0.001);
        w /= ws;
        highp vec4 tile = texelFetch(uMats, ivec2(15, vMat), 0);
        if (w.r > 0.02) col += w.r * sampleSlot(3, vUv0 * max(tile.x, 1.0)).rgb;
        if (w.g > 0.02) col += w.g * sampleSlot(4, vUv0 * max(tile.y, 1.0)).rgb;
        if (w.b > 0.02) col += w.b * sampleSlot(5, vUv0 * max(tile.z, 1.0)).rgb;
        if (w.a > 0.02) col += w.a * sampleSlot(6, vUv0 * max(tile.w, 1.0)).rgb;
      } else {
        mediump vec4 d = sampleSlot(1, vUv0);
        col = d.rgb;
        alpha = d.a;
        if (mod(flags, 2.0) > 0.5) {
          mediump vec4 d2 = sampleSlot(2, vUv1);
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

      // Contraste cinematográfico GTA V + saturação viva + fog atmosférico
      mediump vec3 shaded = col * vLitCol;
      mediump float lum = dot(shaded, vec3(0.299, 0.587, 0.114));
      shaded = mix(vec3(lum), shaded, 1.14);
      shaded = (shaded * (2.51 * shaded + 0.03)) / (shaded * (2.43 * shaded + 0.59) + 0.14);
      mediump vec3 lit = mix(clamp(shaded, 0.0, 1.0), uFogColor, vFogF);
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
      customProgramCacheKey: () => 'ls_gtn_v4_' + kind,
      defines,
      vertexShader: GTN_VERT,
      fragmentShader: GTN_FRAG,
      uniforms: {
        uAtlas: { value: atlasTex },
        uMats: { value: matsTex },
        uAtlasSize: { value: new THREE.Vector2(atlasW, atlasH) },
        uPadLod: { value: Math.log2(Math.max(1, pad || 8)) },
        uHasAtlas: { value: (atlasTex && atlasTex !== _placeholderAtlasTex) ? 1.0 : 0.0 },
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
      if (cls.bbMin && cls.bbMax) {
        geo.boundingBox = new THREE.Box3(
          new THREE.Vector3(cls.bbMin[0], cls.bbMin[1], cls.bbMin[2]),
          new THREE.Vector3(cls.bbMax[0], cls.bbMax[1], cls.bbMax[2])
        );
        geo.boundingSphere = geo.boundingBox.getBoundingSphere(new THREE.Sphere());
      } else {
        geo.computeBoundingBox();
        geo.computeBoundingSphere();
      }
      if (geo.boundingSphere) geo.boundingSphere.radius *= 1.45;

      const mat = createGTNMaterial(cls.kind, atlasTex, matsTex, w, h, Math.pow(2, padLod));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = cls.kind === 'opaque' ? 0 : (cls.kind === 'cutout' ? 1 : 2);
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

  // --- Grid Local Multi-Camada O(1) ancorado no jogador (160m x 160m, passo 1.25m, sub-precisão 0.625m para portas) ---
  const GRID_N = 128;
  const GRID_STEP = 1.25;
  const INV_GRID_STEP = 1.0 / GRID_STEP;
  const GRID_HALF = (GRID_N * GRID_STEP) * 0.5;
  const EMPTY_H = -9999.0;
  const MAX_LAYERS = 6;
  const MAX_WALLS = 4;
  const localGrid = {
    cx: 1e9,
    cz: 1e9,
    minX: 0,
    minZ: 0,
    tileVersion: -1,
    lastRebuildMs: 0,
    dirty: false,
    layers: new Float32Array(GRID_N * GRID_N * MAX_LAYERS),
    layerCounts: new Uint8Array(GRID_N * GRID_N),
    wallMin: new Float32Array(GRID_N * GRID_N * MAX_WALLS),
    wallMax: new Float32Array(GRID_N * GRID_N * MAX_WALLS),
    wallCounts: new Uint8Array(GRID_N * GRID_N),
    subWallMask: new Uint8Array(GRID_N * GRID_N)
  };
  localGrid.layers.fill(EMPTY_H);

  // Buffer secundário para reconstrução assíncrona fatiada (double-buffering: 0ms de trava no gameplay!)
  const stagingGrid = {
    layers: new Float32Array(GRID_N * GRID_N * MAX_LAYERS),
    layerCounts: new Uint8Array(GRID_N * GRID_N),
    wallMin: new Float32Array(GRID_N * GRID_N * MAX_WALLS),
    wallMax: new Float32Array(GRID_N * GRID_N * MAX_WALLS),
    wallCounts: new Uint8Array(GRID_N * GRID_N),
    subWallMask: new Uint8Array(GRID_N * GRID_N)
  };
  let activeWriteGrid = localGrid;
  let _gridJob = null;

  let localGridCanvas = null;
  let localGridCtx = null;
  let localGridImgData = null;

  function bakeLocalGridMinimapCanvas() {
    if (!localGridCanvas) {
      localGridCanvas = document.createElement('canvas');
      localGridCanvas.width = GRID_N;
      localGridCanvas.height = GRID_N;
      localGridCtx = localGridCanvas.getContext('2d');
      localGridImgData = localGridCtx.createImageData(GRID_N, GRID_N);
    }
    const data = localGridImgData.data;
    const total = GRID_N * GRID_N;
    for (let i = 0; i < total; i++) {
      const cnt = localGrid.layerCounts[i];
      const o = i * 4;
      if (cnt === 0) {
        data[o + 3] = 0;
        continue;
      }
      const hasWall = localGrid.wallCounts[i] > 0;
      if (hasWall) {
        data[o] = 27; data[o + 1] = 36; data[o + 2] = 48; data[o + 3] = 235;
      } else if (cnt > 1) {
        data[o] = 100; data[o + 1] = 116; data[o + 2] = 139; data[o + 3] = 225;
      } else {
        data[o] = 71; data[o + 1] = 85; data[o + 2] = 105; data[o + 3] = 220;
      }
    }
    localGridCtx.putImageData(localGridImgData, 0, 0);
  }

  function addFloorSample(cellIdx, hy) {
    const g = activeWriteGrid;
    const cnt = g.layerCounts[cellIdx];
    const base = cellIdx * MAX_LAYERS;
    for (let i = 0; i < cnt; i++) {
      const existing = g.layers[base + i];
      if (Math.abs(hy - existing) < 0.85) {
        if (hy > existing) g.layers[base + i] = hy;
        return;
      }
    }
    if (cnt < MAX_LAYERS) {
      g.layers[base + cnt] = hy;
      g.layerCounts[cellIdx] = cnt + 1;
    } else {
      let minIdx = 0;
      for (let i = 1; i < MAX_LAYERS; i++) {
        if (g.layers[base + i] < g.layers[base + minIdx]) minIdx = i;
      }
      if (hy > g.layers[base + minIdx]) {
        g.layers[base + minIdx] = hy;
      }
    }
  }

  function addWallSample(cellIdx, wMin, wMax, subBit = 15) {
    if (wMax - wMin < 0.65) return;
    const g = activeWriteGrid;
    g.subWallMask[cellIdx] |= subBit;
    const cnt = g.wallCounts[cellIdx];
    const base = cellIdx * MAX_WALLS;
    for (let i = 0; i < cnt; i++) {
      const eMin = g.wallMin[base + i];
      const eMax = g.wallMax[base + i];
      if (wMin <= eMax + 0.15 && wMax >= eMin - 0.15) {
        if (wMin < eMin) g.wallMin[base + i] = wMin;
        if (wMax > eMax) g.wallMax[base + i] = wMax;
        return;
      }
    }
    if (cnt < MAX_WALLS) {
      g.wallMin[base + cnt] = wMin;
      g.wallMax[base + cnt] = wMax;
      g.wallCounts[cellIdx] = cnt + 1;
    }
  }

  function rasterWallSegment(minX, minZ, x0, z0, x1, z1, wMin, wMax) {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.min(64, Math.ceil(len / (GRID_STEP * 0.35))));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const px = x0 + dx * t;
      const pz = z0 + dz * t;
      const fx = (px - minX) * INV_GRID_STEP;
      const fz = (pz - minZ) * INV_GRID_STEP;
      const ix = Math.floor(fx);
      const iz = Math.floor(fz);
      if (ix < 0 || ix >= GRID_N || iz < 0 || iz >= GRID_N) continue;
      const sx = (fx - ix) >= 0.5 ? 1 : 0;
      const sz = (fz - iz) >= 0.5 ? 1 : 0;
      const subBit = 1 << (sz * 2 + sx);
      addWallSample(iz * GRID_N + ix, wMin, wMax, subBit);
    }
  }

  function rasterTriangle(minX, minZ, ax, ay, az, bx, by, bz, cx, cy, cz) {
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const ny = uz * vx - ux * vz;
    const nx = uy * vz - uz * vy;
    const nz = ux * vy - uy * vx;
    const nLenSq = nx * nx + ny * ny + nz * nz;
    if (nLenSq < 1e-8) return;

    const slopeRatio = (ny * ny) / nLenSq;
    if (slopeRatio < 0.14) {
      // Parede / muro / pilar realmente vertical (>68°): rasteriza apenas ao longo das arestas 2D (nunca AABB!)
      const wMin = Math.min(ay, by, cy);
      const wMax = Math.max(ay, by, cy);
      if (wMax - wMin < 0.70) return;
      rasterWallSegment(minX, minZ, ax, az, bx, bz, wMin, wMax);
      rasterWallSegment(minX, minZ, bx, bz, cx, cz, wMin, wMax);
      rasterWallSegment(minX, minZ, cx, cz, ax, az, wMin, wMax);
      return;
    }

    const tMinX = Math.max(0, Math.floor((Math.min(ax, bx, cx) - minX) * INV_GRID_STEP));
    const tMaxX = Math.min(GRID_N - 1, Math.floor((Math.max(ax, bx, cx) - minX) * INV_GRID_STEP));
    const tMinZ = Math.max(0, Math.floor((Math.min(az, bz, cz) - minZ) * INV_GRID_STEP));
    const tMaxZ = Math.min(GRID_N - 1, Math.floor((Math.max(az, bz, cz) - minZ) * INV_GRID_STEP));

    const avgY = (ay + by + cy) / 3;
    const denom = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(denom) < 1e-6) {
      for (let iz = tMinZ; iz <= tMaxZ; iz++) {
        const row = iz * GRID_N;
        for (let ix = tMinX; ix <= tMaxX; ix++) {
          addFloorSample(row + ix, avgY);
        }
      }
      return;
    }
    const invD = 1.0 / denom;
    for (let iz = tMinZ; iz <= tMaxZ; iz++) {
      const pz = minZ + (iz + 0.5) * GRID_STEP;
      const row = iz * GRID_N;
      for (let ix = tMinX; ix <= tMaxX; ix++) {
        const px = minX + (ix + 0.5) * GRID_STEP;
        const w0 = ((bz - cz) * (px - cx) + (cx - bx) * (pz - cz)) * invD;
        const w1 = ((cz - az) * (px - cx) + (ax - cx) * (pz - cz)) * invD;
        const w2 = 1.0 - w0 - w1;
        if (w0 >= -0.05 && w1 >= -0.05 && w2 >= -0.05) {
          const hy = w0 * ay + w1 * by + w2 * cy;
          addFloorSample(row + ix, hy);
        }
      }
    }
  }

  function createGridJob(wx, wz) {
    const minX = Math.floor(wx - GRID_HALF);
    const minZ = Math.floor(wz - GRID_HALF);
    const maxX = minX + GRID_N * GRID_STEP;
    const maxZ = minZ + GRID_N * GRID_STEP;

    const hdTasks = [];
    const slod1Tasks = [];
    const slod2Tasks = [];
    for (const entry of state.loadedTiles.values()) {
      if (!entry.group || entry.empty) continue;
      const t = entry.tile;
      if (t.maxX < minX || t.minX > maxX || t.maxZ < minZ || t.minZ > maxZ) continue;
      if (entry.level === 'hd' && entry.gtn) {
        const gtn = entry.gtn;
        if (!gtn._spatialBuckets) buildGTNSpatialIndex(gtn);
        const px0 = gtn.position[0], py0 = gtn.position[1], pz0 = gtn.position[2];
        const sx = gtn.scale[0] / 65535, sy = gtn.scale[1] / 65535, sz = gtn.scale[2] / 65535;
        const bMinX = Math.max(0, Math.min(7, Math.floor(((minX - px0) / gtn.scale[0]) * 8)));
        const bMaxX = Math.max(0, Math.min(7, Math.floor(((maxX - px0) / gtn.scale[0]) * 8)));
        const bMinZ = Math.max(0, Math.min(7, Math.floor(((minZ - pz0) / gtn.scale[2]) * 8)));
        const bMaxZ = Math.max(0, Math.min(7, Math.floor(((maxZ - pz0) / gtn.scale[2]) * 8)));
        for (const cls of gtn.classes) {
          if (cls.kind !== 'opaque' || !cls._bucketOffsets || !cls._bucketTris) continue;
          const offsets = cls._bucketOffsets;
          const bTris = cls._bucketTris;
          for (let bz = bMinZ; bz <= bMaxZ; bz++) {
            const row = bz << 3;
            for (let bx = bMinX; bx <= bMaxX; bx++) {
              const bIdx = row + bx;
              const start = offsets[bIdx];
              const end = offsets[bIdx + 1];
              if (end > start) {
                hdTasks.push({
                  kind: 'hd',
                  p: cls.pos,
                  idx: cls.idx,
                  bTris,
                  cursor: start,
                  end,
                  px0, py0, pz0, sx, sy, sz
                });
              }
            }
          }
        }
      } else if (entry.level === 'slod1' || entry.level === 'slod2') {
        const dstList = entry.level === 'slod1' ? slod1Tasks : slod2Tasks;
        for (const mesh of entry.meshes) {
          const geo = mesh.geometry;
          if (!geo || !geo.attributes || !geo.attributes.position) continue;
          const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
          if (mat && mat.name && mat.name.includes('cutout')) continue;
          const posArr = geo.attributes.position.array;
          const iArr = geo.index ? geo.index.array : null;
          const triCount = iArr ? (iArr.length / 3) : (geo.attributes.position.count / 3);
          if (triCount > 0) {
            dstList.push({
              kind: 'slod',
              m: mesh.matrixWorld.elements,
              posArr,
              iArr,
              cursor: 0,
              end: triCount
            });
          }
        }
      }
    }

    // Mantém custo leve de CPU: usa HD quando presente; cai para SLOD1 e depois SLOD2 apenas quando não há HD
    const combinedTasks = hdTasks.length > 0
      ? hdTasks
      : (slod1Tasks.length > 0 ? slod1Tasks : slod2Tasks);

    return {
      wx, wz, minX, minZ, maxX, maxZ,
      tileVersion: state.tileVersion,
      tasks: combinedTasks,
      taskIdx: 0
    };
  }

  function runGridJobSlice(job, targetGrid, budgetMs) {
    activeWriteGrid = targetGrid;
    const minX = job.minX, minZ = job.minZ, maxX = job.maxX, maxZ = job.maxZ;
    const t0 = budgetMs > 0 ? performance.now() : 0;
    const CHUNK = 192;

    while (job.taskIdx < job.tasks.length) {
      const task = job.tasks[job.taskIdx];
      if (task.kind === 'hd') {
        const { p, idx, bTris, px0, py0, pz0, sx, sy, sz } = task;
        const limit = Math.min(task.end, task.cursor + CHUNK);
        for (let k = task.cursor; k < limit; k++) {
          const t = bTris[k];
          const i0 = idx[t] * 3, i1 = idx[t + 1] * 3, i2 = idx[t + 2] * 3;
          const ax = px0 + p[i0] * sx, bxv = px0 + p[i1] * sx, cx = px0 + p[i2] * sx;
          if ((ax < minX && bxv < minX && cx < minX) || (ax > maxX && bxv > maxX && cx > maxX)) continue;
          const az = pz0 + p[i0 + 2] * sz, bzv = pz0 + p[i1 + 2] * sz, cz = pz0 + p[i2 + 2] * sz;
          if ((az < minZ && bzv < minZ && cz < minZ) || (az > maxZ && bzv > maxZ && cz > maxZ)) continue;
          const ay = py0 + p[i0 + 1] * sy, byv = py0 + p[i1 + 1] * sy, cy = py0 + p[i2 + 1] * sy;
          rasterTriangle(minX, minZ, ax, ay, az, bxv, byv, bzv, cx, cy, cz);
        }
        task.cursor = limit;
      } else {
        const { m, posArr, iArr } = task;
        const m0 = m[0], m1 = m[1], m2 = m[2], m4 = m[4], m5 = m[5], m6 = m[6];
        const m8 = m[8], m9 = m[9], m10 = m[10], m12 = m[12], m13 = m[13], m14 = m[14];
        const limit = Math.min(task.end, task.cursor + CHUNK);
        for (let t = task.cursor; t < limit; t++) {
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
          rasterTriangle(minX, minZ, ax, ay, az, bx, by, bz, cx, cy, cz);
        }
        task.cursor = limit;
      }
      if (task.cursor >= task.end) job.taskIdx++;
      if (budgetMs > 0 && (performance.now() - t0) >= budgetMs) {
        activeWriteGrid = localGrid;
        return false;
      }
    }
    activeWriteGrid = localGrid;
    return true;
  }

  function startIncrementalGridJob(wx, wz) {
    stagingGrid.layerCounts.fill(0);
    stagingGrid.wallCounts.fill(0);
    stagingGrid.subWallMask.fill(0);
    _gridJob = createGridJob(wx, wz);
    localGrid.dirty = false;
  }

  function stepLocalGridJob(budgetMs = 2.0) {
    if (!_gridJob) return;
    const done = runGridJobSlice(_gridJob, stagingGrid, budgetMs);
    if (!done) return;
    // Swap atômico O(1) entre localGrid e stagingGrid
    let tmp;
    tmp = localGrid.layers; localGrid.layers = stagingGrid.layers; stagingGrid.layers = tmp;
    tmp = localGrid.layerCounts; localGrid.layerCounts = stagingGrid.layerCounts; stagingGrid.layerCounts = tmp;
    tmp = localGrid.wallMin; localGrid.wallMin = stagingGrid.wallMin; stagingGrid.wallMin = tmp;
    tmp = localGrid.wallMax; localGrid.wallMax = stagingGrid.wallMax; stagingGrid.wallMax = tmp;
    tmp = localGrid.wallCounts; localGrid.wallCounts = stagingGrid.wallCounts; stagingGrid.wallCounts = tmp;
    tmp = localGrid.subWallMask; localGrid.subWallMask = stagingGrid.subWallMask; stagingGrid.subWallMask = tmp;
    localGrid.cx = _gridJob.wx;
    localGrid.cz = _gridJob.wz;
    localGrid.minX = _gridJob.minX;
    localGrid.minZ = _gridJob.minZ;
    localGrid.tileVersion = _gridJob.tileVersion;
    localGrid.lastRebuildMs = performance.now();
    _gridJob = null;
    bakeLocalGridMinimapCanvas();
  }

  function rebuildLocalGrid(wx, wz) {
    _gridJob = null;
    localGrid.layerCounts.fill(0);
    localGrid.wallCounts.fill(0);
    localGrid.subWallMask.fill(0);
    const job = createGridJob(wx, wz);
    runGridJobSlice(job, localGrid, 0);
    localGrid.cx = wx;
    localGrid.cz = wz;
    localGrid.minX = job.minX;
    localGrid.minZ = job.minZ;
    localGrid.tileVersion = job.tileVersion;
    localGrid.dirty = false;
    localGrid.lastRebuildMs = performance.now();
    bakeLocalGridMinimapCanvas();
  }

  // Ancora o localGrid exclusivamente na posição do jogador (evita thrashing por NPCs/carros distantes!)
  function tileOverlapsLocalGrid(tile) {
    if (!tile || localGrid.cx > 1e8) return true;
    const minX = localGrid.minX;
    const minZ = localGrid.minZ;
    const maxX = minX + GRID_N * GRID_STEP;
    const maxZ = minZ + GRID_N * GRID_STEP;
    return !(tile.maxX < minX || tile.minX > maxX || tile.maxZ < minZ || tile.minZ > maxZ);
  }

  function setPlayerAnchor(px, pz, force = false, isAerial = false) {
    if (!Number.isFinite(px) || !Number.isFinite(pz)) return;
    if (force || localGrid.cx > 1e8) {
      rebuildLocalGrid(px, pz);
      return;
    }
    const dx = px - localGrid.cx;
    const dz = pz - localGrid.cz;
    const distSq = dx * dx + dz * dz;
    const tileChanged = localGrid.tileVersion !== state.tileVersion;
    const moveThresholdSq = isAerial ? 6400.0 : 1225.0;
    const minRebuildInterval = isAerial ? 900 : 500;
    if (_gridJob) {
      // Já existe rebuild incremental rodando; só reinicia se o jogador se afastou muito do alvo do job
      const jdx = px - _gridJob.wx, jdz = pz - _gridJob.wz;
      if (jdx * jdx + jdz * jdz > (isAerial ? 8100.0 : 1600.0)) startIncrementalGridJob(px, pz);
      return;
    }
    if (!localGrid.dirty && distSq < moveThresholdSq && !tileChanged) return;
    if (!localGrid.dirty && tileChanged && distSq < moveThresholdSq && (performance.now() - localGrid.lastRebuildMs) < minRebuildInterval) return;
    if (isAerial && (performance.now() - localGrid.lastRebuildMs) < minRebuildInterval) return;
    startIncrementalGridJob(px, pz);
  }

  function ensureLocalGrid(wx, wz) {
    if (!Number.isFinite(wx) || !Number.isFinite(wz)) return;
    // Só constrói aqui se o grid ainda não foi inicializado nenhuma vez;
    // durante o gameplay quem move o grid é setPlayerAnchor(player.x, player.z)!
    if (localGrid.cx > 1e8) {
      rebuildLocalGrid(wx, wz);
    }
  }

  function sampleCellLayer(ix, iz, refY, maxUp) {
    if (ix < 0 || iz < 0 || ix >= GRID_N || iz >= GRID_N) return null;
    const cellIdx = iz * GRID_N + ix;
    const cnt = localGrid.layerCounts[cellIdx];
    if (cnt === 0) return null;
    const base = cellIdx * MAX_LAYERS;
    if (!Number.isFinite(refY)) {
      let top = localGrid.layers[base];
      for (let i = 1; i < cnt; i++) {
        if (localGrid.layers[base + i] > top) top = localGrid.layers[base + i];
      }
      return top;
    }
    let best = null;
    let bestDiff = 1e9;
    const upLimit = Number.isFinite(maxUp) ? refY + maxUp : 1e9;
    for (let i = 0; i < cnt; i++) {
      const h = localGrid.layers[base + i];
      if (h > upLimit) continue;
      const d = Math.abs(h - refY);
      if (d < bestDiff) {
        bestDiff = d;
        best = h;
      }
    }
    return best;
  }

  function sampleGrid(wx, wz, refY = null, maxUp = null) {
    ensureLocalGrid(wx, wz);
    const fx = (wx - localGrid.minX) / GRID_STEP - 0.5;
    const fz = (wz - localGrid.minZ) / GRID_STEP - 0.5;
    const ix = Math.floor(fx);
    const iz = Math.floor(fz);
    const tx = Math.max(0, Math.min(1, fx - ix));
    const tz = Math.max(0, Math.min(1, fz - iz));

    const h00 = sampleCellLayer(ix, iz, refY, maxUp);
    if (h00 !== null) {
      // Interpolação bilinear suave na mesma camada (elimina trepidação do boneco em rampas/ruas)
      const h10 = sampleCellLayer(ix + 1, iz, h00, 1.1);
      const h01 = sampleCellLayer(ix, iz + 1, h00, 1.1);
      const h11 = sampleCellLayer(ix + 1, iz + 1, h00, 1.1);
      const a = (h10 !== null && Math.abs(h10 - h00) <= 0.85) ? h00 + (h10 - h00) * tx : h00;
      const b = (h01 !== null && Math.abs(h01 - h00) <= 0.85) ? h01 : h00;
      const c = (h11 !== null && Math.abs(h11 - h00) <= 0.85) ? h11 : b;
      const d = b + (c - b) * tx;
      return a + (d - a) * tz;
    }
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dz === 0) continue;
        const nh = sampleCellLayer(ix + dx, iz + dz, refY, maxUp);
        if (nh !== null) return nh;
      }
    }
    return null;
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
    if (onProgress) onProgress('Carregando índice de Los Santos...', 10);

    let data = null;
    try {
      const localRes = await fetch('ls_base/manifest.json');
      if (localRes.ok) data = await localRes.json();
    } catch (e) {}
    if (!data) {
      data = await idbGet('manifest_v5');
    }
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

  const HAS_NATIVE_HD_DISK = Boolean(
    IS_NATIVE_ANDROID_CACHE &&
    window.BrasilNative &&
    typeof window.BrasilNative.hasNativeHdDiskCache === 'function' &&
    window.BrasilNative.hasNativeHdDiskCache()
  );

  async function fetchRangeCached(relUrl, offset, length, signal = null) {
    const useIdbFallback = !IS_NATIVE_ANDROID_CACHE && !HAS_NATIVE_HD_DISK;
    const cacheKey = relUrl + ':' + offset + ':' + length;
    if (useIdbFallback) {
      const cached = await idbGet(cacheKey);
      if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');
      if (cached && cached.byteLength >= 64) {
        return (cached instanceof ArrayBuffer) ? cached : cached.buffer.slice(cached.byteOffset, cached.byteOffset + cached.byteLength);
      }
    }

    const headers = (offset > 0 || length > 0)
      ? { Range: 'bytes=' + offset + '-' + (offset + length - 1) }
      : {};
    // Timeout de segurança (12s) para nenhum tile HD travar em loading infinito
    let timeoutId = null;
    let localCtrl = null;
    let effSignal = signal;
    if (typeof AbortController !== 'undefined') {
      localCtrl = new AbortController();
      if (signal) {
        if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
        signal.addEventListener('abort', () => { try { localCtrl.abort(); } catch (e) {} }, { once: true });
      }
      timeoutId = setTimeout(() => { try { localCtrl.abort(); } catch (e) {} }, 12000);
      effSignal = localCtrl.signal;
    }
    const fetchOpts = effSignal ? { headers, signal: effSignal } : { headers };
    let res;
    try {
      res = await fetch(BASE_URL + relUrl, fetchOpts);
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
    if (!res.ok) throw new Error('HTTP ' + res.status + ' em ' + relUrl);
    let buf = await res.arrayBuffer();
    if (res.status === 200 && length > 0 && buf.byteLength > length) {
      buf = buf.slice(offset, offset + length);
    }
    if (useIdbFallback) {
      await idbPut(cacheKey, buf.slice(0));
    }
    return buf;
  }

  function buildGTNSpatialIndex(gtn) {
    if (!gtn || gtn._spatialBuckets) return;
    const counts = new Uint32Array(64);
    const cursor = new Uint32Array(64);
    for (const cls of gtn.classes) {
      if (cls.kind !== 'opaque') continue;
      counts.fill(0);
      const p = cls.pos;
      const idx = cls.idx;
      const idxLen = idx.length;
      for (let t = 0; t < idxLen; t += 3) {
        const i0 = idx[t] * 3, i1 = idx[t + 1] * 3, i2 = idx[t + 2] * 3;
        const u0 = p[i0], u1 = p[i1], u2 = p[i2];
        const v0 = p[i0 + 2], v1 = p[i1 + 2], v2 = p[i2 + 2];
        const minU = u0 < u1 ? (u0 < u2 ? u0 : u2) : (u1 < u2 ? u1 : u2);
        const maxU = u0 > u1 ? (u0 > u2 ? u0 : u2) : (u1 > u2 ? u1 : u2);
        const minV = v0 < v1 ? (v0 < v2 ? v0 : v2) : (v1 < v2 ? v1 : v2);
        const maxV = v0 > v1 ? (v0 > v2 ? v0 : v2) : (v1 > v2 ? v1 : v2);
        const bx0 = minU >> 13;
        const bx1 = maxU >> 13;
        const bz0 = minV >> 13;
        const bz1 = maxV >> 13;
        for (let bz = bz0; bz <= bz1; bz++) {
          const row = bz << 3;
          for (let bx = bx0; bx <= bx1; bx++) {
            counts[row + bx]++;
          }
        }
      }
      const offsets = new Uint32Array(65);
      let total = 0;
      for (let b = 0; b < 64; b++) {
        offsets[b] = total;
        cursor[b] = total;
        total += counts[b];
      }
      offsets[64] = total;
      const tris = new Uint32Array(total);
      for (let t = 0; t < idxLen; t += 3) {
        const i0 = idx[t] * 3, i1 = idx[t + 1] * 3, i2 = idx[t + 2] * 3;
        const u0 = p[i0], u1 = p[i1], u2 = p[i2];
        const v0 = p[i0 + 2], v1 = p[i1 + 2], v2 = p[i2 + 2];
        const minU = u0 < u1 ? (u0 < u2 ? u0 : u2) : (u1 < u2 ? u1 : u2);
        const maxU = u0 > u1 ? (u0 > u2 ? u0 : u2) : (u1 > u2 ? u1 : u2);
        const minV = v0 < v1 ? (v0 < v2 ? v0 : v2) : (v1 < v2 ? v1 : v2);
        const maxV = v0 > v1 ? (v0 > v2 ? v0 : v2) : (v1 > v2 ? v1 : v2);
        const bx0 = minU >> 13;
        const bx1 = maxU >> 13;
        const bz0 = minV >> 13;
        const bz1 = maxV >> 13;
        for (let bz = bz0; bz <= bz1; bz++) {
          const row = bz << 3;
          for (let bx = bx0; bx <= bx1; bx++) {
            tris[cursor[row + bx]++] = t;
          }
        }
      }
      cls._bucketOffsets = offsets;
      cls._bucketTris = tris;
    }
    gtn._spatialBuckets = true;
  }

  function getGpuTexFormatTag() {
    const r = state.renderer;
    if (!r || !r.extensions) return 'rgba';
    if (r.extensions.has('WEBGL_compressed_texture_astc')) return 'astc';
    if (r.extensions.has('WEBGL_compressed_texture_etc')) return 'etc2';
    return 'rgba';
  }

  function serializeCompressedTex(tex) {
    if (!tex || !Array.isArray(tex.mipmaps) || tex.mipmaps.length === 0) return null;
    const isCompressed = !!tex.isCompressedTexture;
    const fmt = tex.format || 0;
    const mips = tex.mipmaps;
    let totalData = 0;
    for (let i = 0; i < mips.length; i++) {
      if (!mips[i] || !mips[i].data || !mips[i].data.byteLength) return null;
      totalData += mips[i].data.byteLength;
    }
    const headerInts = 6 + mips.length * 3;
    const out = new Uint8Array(headerInts * 4 + totalData);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, 0x4C535458, true); // 'LSTX'
    dv.setUint32(4, isCompressed ? 1 : 0, true);
    dv.setUint32(8, mips[0].width || (tex.image && tex.image.width) || 0, true);
    dv.setUint32(12, mips[0].height || (tex.image && tex.image.height) || 0, true);
    dv.setUint32(16, fmt, true);
    dv.setUint32(20, mips.length, true);
    let off = 24;
    for (let i = 0; i < mips.length; i++) {
      dv.setUint32(off, mips[i].width || 0, true);
      dv.setUint32(off + 4, mips[i].height || 0, true);
      dv.setUint32(off + 8, mips[i].data.byteLength, true);
      off += 12;
    }
    for (let i = 0; i < mips.length; i++) {
      const src = new Uint8Array(mips[i].data.buffer, mips[i].data.byteOffset, mips[i].data.byteLength);
      out.set(src, off);
      off += src.byteLength;
    }
    return out;
  }

  function deserializeCompressedTex(buf) {
    if (!buf || buf.byteLength < 32) return null;
    const dv = new DataView(buf);
    if (dv.getUint32(0, true) !== 0x4C535458) return null;
    const isCompressed = dv.getUint32(4, true) === 1;
    const w = dv.getUint32(8, true);
    const h = dv.getUint32(12, true);
    const fmt = dv.getUint32(16, true);
    const mipCount = dv.getUint32(20, true);
    if (!isCompressed || mipCount < 1 || mipCount > 16) return null;
    const mips = [];
    let metaOff = 24;
    let dataOff = 24 + mipCount * 12;
    if (dataOff > buf.byteLength) return null;
    for (let i = 0; i < mipCount; i++) {
      const mw = dv.getUint32(metaOff, true);
      const mh = dv.getUint32(metaOff + 4, true);
      const mlen = dv.getUint32(metaOff + 8, true);
      metaOff += 12;
      if (dataOff + mlen > buf.byteLength) return null;
      const bytes = new Uint8Array(buf.slice(dataOff, dataOff + mlen));
      mips.push({ width: mw, height: mh, data: bytes });
      dataOff += mlen;
    }
    const tex = new THREE.CompressedTexture(mips, w, h, fmt);
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
  }

  function uint8ToBase64(u8) {
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < u8.length; i += chunk) {
      bin += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  async function decodeKTX2Buffer(buf, atlasRel = '') {
    // Se já houver .texbin pré-transcodificado no cache nativo antigo, aproveita;
    // caso contrário, decodifica no pool de Web Workers (basis_transcoder.wasm) sem bloquear a main thread com Base64!
    if (IS_NATIVE_ANDROID_CACHE && atlasRel && !HAS_NATIVE_HD_DISK) {
      const texKey = atlasRel.replace(/[^a-zA-Z0-9._-]/g, '_') + '_' + getGpuTexFormatTag() + '.texbin';
      try {
        const res = await fetch('https://appassets.androidplatform.net/__ls_tex_cache/' + texKey);
        if (res.ok) {
          const cachedBuf = await res.arrayBuffer();
          const fastTex = deserializeCompressedTex(cachedBuf);
          if (fastTex) return fastTex;
        }
      } catch (e) {}
    }

    return await new Promise((resolve, reject) => {
      if (!state.ktx2Loader) return reject(new Error('KTX2Loader indisponível'));
      state.ktx2Loader.parse(buf, resolve, reject);
    });
  }

  const pendingGpuUploads = [];
  function enqueueGpuUpload(tex) {
    if (!tex || !state.renderer || !state.renderer.initTexture) return;
    if (state.isLoadingMode || !state.active) {
      try { state.renderer.initTexture(tex); } catch (e) {}
      return;
    }
    pendingGpuUploads.push(tex);
  }

  function tickGpuUploads() {
    if (!state.renderer || !state.renderer.initTexture || pendingGpuUploads.length === 0) return;
    const budgetMs = STREAM_CFG.GPU_UPLOAD_BUDGET_MS || 2.5;
    const t0 = performance.now();
    let heavyUploads = 0;
    while (pendingGpuUploads.length > 0) {
      const item = pendingGpuUploads[0];
      const isHeavy = Boolean(item && item.heavy);
      if (heavyUploads >= 2 && isHeavy) break;
      if (heavyUploads > 0 && (performance.now() - t0) >= budgetMs) break;
      pendingGpuUploads.shift();
      if (!item) continue;
      if (item.tex) {
        try {
          state.renderer.initTexture(item.tex);
        } catch (e) {}
        if (item.onReady) {
          try { item.onReady(item.tex); } catch (e) {}
        }
        if (isHeavy) heavyUploads++;
      } else {
        try { state.renderer.initTexture(item); } catch (e) {}
      }
      if ((performance.now() - t0) >= budgetMs) break;
    }
  }

  const nextFrame = () => new Promise((r) => requestAnimationFrame(r));
  let _slodParseChain = Promise.resolve();
  function enqueueSlodWork(fn) {
    const run = _slodParseChain.then(fn, fn);
    _slodParseChain = run.catch(() => {});
    return run;
  }

  function loadTile(tile) {
    if (state.loadedTiles.has(tile.key)) {
      return Promise.resolve(state.loadedTiles.get(tile.key));
    }
    const abortCtrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    const signal = abortCtrl ? abortCtrl.signal : null;
    const entry = {
      tile,
      level: tile.level,
      group: null,
      meshes: [],
      gtn: null,
      matsTex: null,
      atlasTex: null,
      texLoading: false,
      texRetryAt: 0,
      texRetries: 0,
      applyAtlasTexFn: null,
      abortCtrl,
      loading: true,
      empty: false,
      startedAt: performance.now(),
      lastUsedMs: performance.now()
    };
    state.loadedTiles.set(tile.key, entry);
    state.activeLoads++;

    if (tile.level === 'hd') {
      const atlasRel = tile.atlases && (tile.atlases[0] || tile.atlases[1]);
      if (!atlasRel) {
        entry.empty = true;
        entry.loading = false;
        state.activeLoads = Math.max(0, state.activeLoads - 1);
        return Promise.resolve(entry);
      }

      // Textura baixa/decodifica no pool KTX2 em paralelo ao Worker GTN1 (com fallback a0 -> a1)
      const atlasFallback = (tile.atlases && tile.atlases[1] && tile.atlases[1] !== atlasRel) ? tile.atlases[1] : null;
      const texPromise = fetchRangeCached(atlasRel, 0, 0, signal)
        .then((b) => (signal && signal.aborted) ? null : decodeKTX2Buffer(b, atlasRel))
        .catch(() => {
          if (!atlasFallback || (signal && signal.aborted)) return null;
          return fetchRangeCached(atlasFallback, 0, 0, signal)
            .then((b) => (signal && signal.aborted) ? null : decodeKTX2Buffer(b, atlasFallback))
            .catch(() => null);
        });

      return fetchRangeCached(tile.file, tile.offset, tile.length, signal)
        .then((rawGeoBuf) => parseGTN1Async(rawGeoBuf, signal))
        .then(async (gtn) => {
          if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');

          // Quando já está no cache nativo em disco, aguarda o Worker KTX2 antes de exibir para não piscar sem textura
          let readyTex = null;
          if (HAS_NATIVE_HD_DISK || state.isLoadingMode) {
            readyTex = await texPromise;
            if (signal && signal.aborted) {
              if (readyTex && readyTex.dispose) readyTex.dispose();
              throw new DOMException('Aborted', 'AbortError');
            }
          }

          const initTex = readyTex || getPlaceholderAtlasTex();
          const built = buildGTNGroup(gtn, initTex);
          if (!gtn._spatialBuckets) buildGTNSpatialIndex(gtn);
          // Mantém invisível até o upload GPU dentro do orçamento (evita travamento síncrono no renderer.render)
          built.grp.visible = Boolean(state.isLoadingMode || !state.active);
          if (state.rootGroup) state.rootGroup.add(built.grp);
          entry.group = built.grp;
          entry.meshes = built.meshes;
          entry.gtn = gtn;
          entry.matsTex = built.matsTex;
          entry.gpuReady = Boolean(state.isLoadingMode || !state.active);
          entry.lastUsedMs = performance.now();
          const targetAniso = state.isLowRam ? 1 : Math.min(state.maxAnisotropy || 8, state.anisotropyLevel || 8);
          if (readyTex) {
            readyTex.anisotropy = targetAniso;
            readyTex.minFilter = state.isLowRam ? THREE.LinearMipmapNearestFilter : THREE.LinearMipmapLinearFilter;
            readyTex.magFilter = THREE.LinearFilter;
            readyTex.needsUpdate = true;
            entry.atlasTex = readyTex;
          }
          if (built.matsTex) enqueueGpuUpload(built.matsTex);
          if (readyTex) {
            if (state.isLoadingMode || !state.active) {
              enqueueGpuUpload(readyTex);
            } else {
              const actRNow = state.lastHdActiveR || 200;
              const isNearNow = distToTileSq(tile, state.curPx, state.curPz) <= actRNow * actRNow;
              const uploadJob = {
                tex: readyTex,
                heavy: true,
                onReady: () => {
                  entry.gpuReady = true;
                  state.streamDirty = true;
                  if (entry.group && state.active) {
                    const actR = state.lastHdActiveR || 200;
                    const dSq = distToTileSq(tile, state.curPx, state.curPz);
                    entry.group.visible = (!_isAerialModeNow && dSq <= actR * actR);
                    if (entry.group.visible) {
                      const insideTile = dSq < 400;
                      const fogColor = (state.scene && state.scene.fog) ? state.scene.fog.color : null;
                      const fogDensity = (state.scene && state.scene.fog && state.scene.fog.density) ? state.scene.fog.density : 0.0007;
                      for (const m of entry.meshes) {
                        m.frustumCulled = !insideTile;
                        if (fogColor && m.material && m.material.uniforms && m.material.uniforms.uFogColor) {
                          m.material.uniforms.uFogColor.value.copy(fogColor);
                          m.material.uniforms.uFogDensity.value = fogDensity;
                        }
                      }
                    }
                  }
                }
              };
              if (isNearNow) pendingGpuUploads.unshift(uploadJob);
              else pendingGpuUploads.push(uploadJob);
            }
          } else {
            entry.gpuReady = true;
            state.streamDirty = true;
          }
          entry.loading = false;
          if (tileOverlapsLocalGrid(tile)) state.tileVersion++;

          // Aplica a textura KTX2 assim que ficar pronta, respeitando o orçamento de GPU por frame
          const applyAtlasTex = (atlasTex) => {
            entry.texLoading = false;
            if (!entry.group || entry.empty) {
              if (atlasTex && atlasTex.dispose) atlasTex.dispose();
              return;
            }
            if (!atlasTex) {
              // Falha transitória de rede/decode: agenda retry automático para nunca ficar preso em blur!
              entry.texRetries = (entry.texRetries || 0) + 1;
              entry.texRetryAt = performance.now() + Math.min(8000, 1800 * entry.texRetries);
              state.streamDirty = true;
              return;
            }
            const an = state.isLowRam ? 1 : Math.min(state.maxAnisotropy || 8, state.anisotropyLevel || 8);
            atlasTex.anisotropy = an;
            atlasTex.minFilter = state.isLowRam ? THREE.LinearMipmapNearestFilter : THREE.LinearMipmapLinearFilter;
            atlasTex.magFilter = THREE.LinearFilter;
            atlasTex.needsUpdate = true;
            const w = (atlasTex.image && atlasTex.image.width) || gtn.atlas.width || 2048;
            const h = (atlasTex.image && atlasTex.image.height) || gtn.atlas.height || 2048;
            const isReducedAtlas = gtn.atlas.width && w < gtn.atlas.width;
            const padLod = Math.max(0, Math.log2(Math.max(1, gtn.atlas.pad || 8)) - (isReducedAtlas ? 1 : 0));
            const swapUniforms = (tex) => {
              if (!entry.group || !entry.meshes) {
                if (tex && tex.dispose) tex.dispose();
                return;
              }
              entry.atlasTex = tex;
              entry.texRetryAt = 0;
              for (const m of entry.meshes) {
                if (m.material && m.material.uniforms && m.material.uniforms.uAtlas) {
                  m.material.uniforms.uAtlas.value = tex;
                  if (m.material.uniforms.uAtlasSize) m.material.uniforms.uAtlasSize.value.set(w, h);
                  if (m.material.uniforms.uPadLod) m.material.uniforms.uPadLod.value = padLod;
                  if (m.material.uniforms.uHasAtlas) m.material.uniforms.uHasAtlas.value = 1.0;
                }
              }
            };
            if (state.isLoadingMode || !state.active) {
              if (state.renderer && state.renderer.initTexture) {
                try { state.renderer.initTexture(atlasTex); } catch (e) {}
              }
              swapUniforms(atlasTex);
            } else {
              pendingGpuUploads.push({ tex: atlasTex, heavy: true, onReady: swapUniforms });
            }
          };
          entry.applyAtlasTexFn = applyAtlasTex;

          if (!readyTex) {
            if (HAS_NATIVE_HD_DISK || state.isLoadingMode) {
              // Já aguardou texPromise e voltou null: agenda retry automático
              entry.texRetries = 1;
              entry.texRetryAt = performance.now() + 2000;
              state.streamDirty = true;
            } else {
              entry.texLoading = true;
              texPromise.then(applyAtlasTex);
            }
          }
          return entry;
        })
        .catch((err) => {
          if (err && err.name !== 'AbortError') {
            console.warn('Falha tile HD', tile.id, err);
          }
          state.loadedTiles.delete(tile.key);
          return null;
        })
        .finally(() => {
          entry.abortCtrl = null;
          state.activeLoads = Math.max(0, state.activeLoads - 1);
        });
    }

    // SLOD1 / SLOD2 (prioriza arquivo embutido em ls_base/ para abertura instantânea offline)
    return fetch('ls_base/' + tile.level + '/' + tile.id + '.glb', signal ? { signal } : undefined)
      .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error('local_miss'))))
      .catch((err) => {
        if (err && err.name === 'AbortError') throw err;
        return fetchRangeCached(tile.file, tile.offset, tile.length, signal);
      })
      .then((buf) => {
        if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');
        if (!buf || buf.byteLength < 128) {
          entry.empty = true;
          entry.loading = false;
          return entry;
        }
        return enqueueSlodWork(async () => {
          if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');
          if (state.active && !state.isLoadingMode) await nextFrame();
          if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');
          const gltf = await new Promise((resolve, reject) => {
            state.gltfLoader.parse(buf, BASE_URL, resolve, reject);
          }).catch(() => null);
          if (!gltf) {
            entry.empty = true;
            entry.loading = false;
            return entry;
          }
          if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');
          if (state.active && !state.isLoadingMode) await nextFrame();
          const grp = gltf.scene;
          const meshes = [];
          const texSet = new Set();
          grp.traverse((o) => {
            if (o.isMesh) {
              o.castShadow = false;
              o.receiveShadow = false;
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
                    m.map.anisotropy = state.isLowRam ? 1 : Math.min(4, state.anisotropyLevel || 4);
                    m.map.minFilter = state.isLowRam ? THREE.LinearMipmapNearestFilter : THREE.LinearMipmapLinearFilter;
                    m.map.magFilter = THREE.LinearFilter;
                    if (m.map.colorSpace !== undefined && THREE.SRGBColorSpace) {
                      m.map.colorSpace = THREE.SRGBColorSpace;
                    }
                    texSet.add(m.map);
                  }
                  if (m.normalMap) texSet.add(m.normalMap);
                  if (m.roughnessMap) texSet.add(m.roughnessMap);
                  const outM = state.convertMaterial ? state.convertMaterial(m, o) : m;
                  if (outM && (tile.level === 'slod1' || tile.level === 'slod2')) {
                    // Recorta SLOD1 E SLOD2 sob a área HD (vertex + fragment discard) -> ZERO lençol borrado de SLOD2 cobrindo pátios/casas/ruas HD!
                    if (!state.hdBoxUniform) {
                      state.hdBoxUniform = { value: new THREE.Vector4(1e9, 1e9, -1e9, -1e9) };
                    }
                    outM.polygonOffset = true;
                    outM.polygonOffsetFactor = tile.level === 'slod2' ? 10 : 6;
                    outM.polygonOffsetUnits = tile.level === 'slod2' ? 10 : 6;
                    const prevOBC = outM.onBeforeCompile;
                    outM.customProgramCacheKey = () => 'ls_slod_vclip_v3_' + tile.level + '_' + (outM.type || 'mat');
                    outM.onBeforeCompile = (shader) => {
                      if (prevOBC) prevOBC(shader);
                      shader.uniforms.uHdBox = state.hdBoxUniform;
                      shader.vertexShader = 'uniform vec4 uHdBox;\nvarying vec2 vLsWorldXZ;\n' + shader.vertexShader;
                      shader.vertexShader = shader.vertexShader.replace(
                        '#include <project_vertex>',
                        `vec4 mvPosition = vec4( transformed, 1.0 );
                        #ifdef USE_INSTANCING
                          mvPosition = instanceMatrix * mvPosition;
                        #endif
                        vec4 lsWorldPos = modelMatrix * mvPosition;
                        vLsWorldXZ = lsWorldPos.xz;
                        if (lsWorldPos.x > uHdBox.x && lsWorldPos.x < uHdBox.z && lsWorldPos.z > uHdBox.y && lsWorldPos.z < uHdBox.w) {
                          lsWorldPos.y -= 38.0;
                        }
                        mvPosition = viewMatrix * lsWorldPos;
                        gl_Position = projectionMatrix * mvPosition;`
                      );
                      shader.fragmentShader = 'uniform vec4 uHdBox;\nvarying vec2 vLsWorldXZ;\n' + shader.fragmentShader;
                      shader.fragmentShader = shader.fragmentShader.replace(
                        '#include <clipping_planes_fragment>',
                        `#include <clipping_planes_fragment>
                        if (vLsWorldXZ.x > uHdBox.x && vLsWorldXZ.x < uHdBox.z && vLsWorldXZ.y > uHdBox.y && vLsWorldXZ.y < uHdBox.w) discard;`
                      );
                    };
                  }
                  return outM;
                });
                o.material = isArr ? nextMats : nextMats[0];
              }
              if (tile.level === 'slod1') o.renderOrder = 3;
              else if (tile.level === 'slod2') o.renderOrder = 4;
              meshes.push(o);
            }
          });
          if (state.renderer && state.renderer.initTexture && texSet.size > 0) {
            let uploaded = 0;
            for (const tex of texSet) {
              enqueueGpuUpload(tex);
              uploaded++;
              if (state.active && !state.isLoadingMode && uploaded % 2 === 0) await nextFrame();
            }
          }
          if (state.active && !state.isLoadingMode) await nextFrame();
          if (tile.level === 'slod1') {
            // Rebaixo vertical (-1.10m) garante que ruas/calçadas/prédios HD (renderOrder 0..2) vençam o Z-buffer sem `discard`
            grp.position.y = -1.10;
          }
          grp.matrixAutoUpdate = false;
          grp.updateMatrix();
          grp.updateMatrixWorld(true);
          if (state.rootGroup) state.rootGroup.add(grp);
          entry.group = grp;
          entry.meshes = meshes;
          entry.loading = false;
          entry.lastUsedMs = performance.now();
          if (tile.level === 'slod1') {
            const curR = state.isLowRam ? 480 : 620;
            if (distToTileSq(tile, state.curPx, state.curPz) > curR * curR) {
              grp.visible = false;
            }
          }
          state.tileVersion++;
          state.streamDirty = true;
          return entry;
        });
      })
      .catch(() => {
        state.loadedTiles.delete(tile.key);
        return null;
      })
      .finally(() => {
        entry.abortCtrl = null;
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
    state.renderer = opts.renderer || null;
    state.convertMaterial = opts.convertMaterial || null;
    state.isLowRam = !!opts.isLowRam;
    let detectedRamMb = opts.ramMb || 0;
    if (!detectedRamMb) {
      try {
        if (window.BrasilNative && typeof window.BrasilNative.getTotalRamMb === 'function') {
          detectedRamMb = window.BrasilNative.getTotalRamMb() || 0;
        }
      } catch (e) {}
    }
    if (!detectedRamMb && navigator.deviceMemory) detectedRamMb = navigator.deviceMemory * 1024;
    state.ramMb = detectedRamMb || (state.isLowRam ? 2048 : 4096);
    state.isHighRam = !state.isLowRam && state.ramMb >= 5500;
    state.maxAnisotropy = Math.min(16, Math.max(4, opts.maxAnisotropy || 8));
    state.anisotropyLevel = state.isLowRam ? 1 : Math.min(state.maxAnisotropy, opts.anisotropy || 8);
    initGtnWorkerPool();
    loadRoadGraph().catch(() => {});

    const grp = new THREE.Group();
    grp.name = 'LosSantosOnlineRoot';
    grp.visible = false;
    state.scene.add(grp);
    state.rootGroup = grp;

    // Usa o mesmo fundo oceânico azul escuro limpo de Liberty City (sem malha transparente piscando)
    state.waterMat = opts.waterMaterial || null;
    state.oceanMesh = null;

    loadWaterQuads();
    state.initialized = true;
  }

  function createGTA5WaterMaterial() {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(0.45, 0.72, 0.52).normalize() },
        uDeepColor: { value: new THREE.Color(0x042d4a) },
        uShallowColor: { value: new THREE.Color(0x0f7ea3) },
        uSkyColor: { value: new THREE.Color(0x88c9f0) },
        uFoamColor: { value: new THREE.Color(0xeef9ff) },
        uFogColor: { value: new THREE.Color(0x8ec5e8) },
        uFogNear: { value: 260.0 },
        uFogFar: { value: 1450.0 }
      },
      vertexShader: `
        uniform float uTime;
        varying vec3 vWorldPos;
        varying vec3 vNormal;
        varying float vWaveH;

        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          float x = wp.x;
          float z = wp.z;
          float t = uTime;

          float p1 = x * 0.032 + z * 0.014 + t * 1.35;
          float p2 = x * 0.018 - z * 0.029 + t * 1.05;
          float h = sin(p1) * 0.22 + sin(p2) * 0.16;
          float dHdx = cos(p1) * 0.00704 + cos(p2) * 0.00288;
          float dHdz = cos(p1) * 0.00308 - cos(p2) * 0.00464;

          wp.y += h;
          vWaveH = h;
          vWorldPos = wp.xyz;
          vNormal = normalize(vec3(-dHdx * 4.8, 1.0, -dHdz * 4.8));
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        precision mediump float;
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uDeepColor;
        uniform vec3 uShallowColor;
        uniform vec3 uSkyColor;
        uniform vec3 uFoamColor;
        uniform vec3 uFogColor;
        uniform float uFogNear;
        uniform float uFogFar;
        varying vec3 vWorldPos;
        varying vec3 vNormal;
        varying float vWaveH;

        void main() {
          vec3 toCam = cameraPosition - vWorldPos;
          float dist = length(toCam);
          vec3 V = toCam / max(dist, 0.001);

          // Ripples leves em FP16
          float r1 = sin(vWorldPos.x * 0.36 + uTime * 2.0) * cos(vWorldPos.z * 0.34 - uTime * 1.6);
          vec3 N = normalize(vNormal + vec3(r1 * 0.08, 0.0, -r1 * 0.08));

          float f1 = 1.0 - clamp(dot(N, V), 0.0, 1.0);
          float fresnel = f1 * f1 * f1;

          vec3 waterCol = mix(uDeepColor, uShallowColor, clamp(0.36 + vWaveH * 1.2 + (1.0 - fresnel) * 0.22, 0.0, 1.0));
          waterCol = mix(waterCol, uSkyColor, fresnel * 0.52);

          // Brilho especular solar sem pow() caro (multiplicações puras)
          vec3 H = normalize(uSunDir + V);
          float s = max(dot(N, H), 0.0);
          float s2 = s * s;
          float s4 = s2 * s2;
          float s8 = s4 * s4;
          float s32 = s8 * s8 * s8 * s8;
          waterCol += vec3(1.0, 0.96, 0.86) * (s32 * 1.25 + s8 * 0.18);

          // Espuma nas cristas
          float foamMask = smoothstep(0.20, 0.36, vWaveH + r1 * 0.05);
          waterCol = mix(waterCol, uFoamColor, foamMask * 0.48);

          float fogFactor = clamp((dist - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);
          waterCol = mix(waterCol, uFogColor, fogFactor * 0.85);

          gl_FragColor = vec4(waterCol, 1.0);
        }
      `,
      transparent: false,
      depthWrite: true,
      side: THREE.FrontSide
    });
  }

  async function loadWaterQuads() {
    if (state.waterQuads) return;
    try {
      let data = null;
      try {
        const rLocal = await fetch('ls_base/water.json');
        if (rLocal.ok) data = await rLocal.json();
      } catch (e) {}
      if (!data) {
        const rNet = await fetch(BASE_URL + 'water.json');
        if (rNet.ok) data = await rNet.json();
      }
      const rawQuads = (data && Array.isArray(data.quads)) ? data.quads : [];
      if (rawQuads.length === 0) return;

      const parsed = [];
      const pos = [];
      const nrm = [];
      const uv = [];
      const idx = [];
      let vBase = 0;

      for (let i = 0; i < rawQuads.length; i++) {
        const q = rawQuads[i];
        const minX = q[0], maxX = q[2];
        const minZ = -q[3], maxZ = -q[1];
        const wy = q[4];
        if (maxX <= minX || maxZ <= minZ) continue;
        parsed.push({ minX, maxX, minZ, maxZ, y: wy });

        // Renderiza todos os 938 quads reais do GTA V com malha ultra-leve (~3.8k tris) para 60 FPS lisos no mobile!
        const w = maxX - minX;
        const h = maxZ - minZ;
        const segX = Math.max(1, Math.min(4, Math.ceil(w / 240.0)));
        const segZ = Math.max(1, Math.min(4, Math.ceil(h / 240.0)));
        const yDraw = wy;
        const uvScale = 0.04;

        for (let iz = 0; iz <= segZ; iz++) {
          const tz = iz / segZ;
          const pz = minZ + h * tz;
          for (let ix = 0; ix <= segX; ix++) {
            const tx = ix / segX;
            const px = minX + w * tx;
            pos.push(px, yDraw, pz);
            nrm.push(0, 1, 0);
            uv.push(px * uvScale, pz * uvScale);
          }
        }
        const stride = segX + 1;
        for (let iz = 0; iz < segZ; iz++) {
          for (let ix = 0; ix < segX; ix++) {
            const a = vBase + iz * stride + ix;
            const b = a + 1;
            const c = a + stride;
            const d = c + 1;
            // Winding CCW para cima (+Y) compatível com FrontSide
            idx.push(a, c, b, b, c, d);
          }
        }
        vBase += (segX + 1) * (segZ + 1);
      }

      state.waterQuads = parsed;
      if (idx.length === 0) return;
      state.gta5WaterShaderMat = createGTA5WaterMaterial();
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      const mesh = new THREE.Mesh(geo, state.gta5WaterShaderMat);
      mesh.renderOrder = 2;
      mesh.frustumCulled = false;
      mesh.visible = state.active;
      state.scene.add(mesh);
      state.waterQuadsMesh = mesh;
    } catch (e) {}
  }

  function getWaterLevelAt(x, z) {
    if (state.waterQuads) {
      for (let i = 0; i < state.waterQuads.length; i++) {
        const q = state.waterQuads[i];
        if (x >= q.minX && x <= q.maxX && z >= q.minZ && z <= q.maxZ) {
          return q.y;
        }
      }
    }
    return isOutsideIsland(x, z) ? 0.0 : null;
  }

  function tickWater(timeSec) {
    tickGpuUploads();
    stepLocalGridJob(2.0);
    stepFullMapCanvasBake(1.4);
    if (!state.active) return;
    if (state.gta5WaterShaderMat && state.gta5WaterShaderMat.uniforms) {
      state.gta5WaterShaderMat.uniforms.uTime.value = timeSec;
    }
    if (state.waterMat) {
      if (state.waterMat.map) {
        state.waterMat.map.offset.x = (timeSec * 0.012) % 1;
        state.waterMat.map.offset.y = (timeSec * 0.008) % 1;
      }
      if (state.waterMat.normalMap) {
        state.waterMat.normalMap.offset.x = (-timeSec * 0.018) % 1;
        state.waterMat.normalMap.offset.y = (timeSec * 0.014) % 1;
      }
    }
  }

  async function preloadAroundSpawn(onProgress, targetX = null, targetZ = null) {
    if (onProgress) state.preloadProgressCb = onProgress;
    const sx = Number.isFinite(targetX) ? targetX : DEFAULT_SPAWN.x;
    const sz = Number.isFinite(targetZ) ? targetZ : DEFAULT_SPAWN.z;
    if (state.preloadDone && state.preloadSpawn) {
      if (Math.hypot(state.preloadSpawn.x - sx, state.preloadSpawn.z - sz) < 40) {
        if (state.preloadProgressCb) state.preloadProgressCb('Los Santos pronto!', 100);
        return state.preloadSpawn;
      }
      state.preloadDone = false;
      state.preloadPromise = null;
    }
    if (state.preloadPromise) {
      if (state.preloadProgressCb) state.preloadProgressCb(state.preloadLastMsg, state.preloadLastPct);
      return state.preloadPromise;
    }

    const notify = (msg, pct) => {
      state.preloadLastMsg = msg;
      state.preloadLastPct = pct;
      if (state.preloadProgressCb) state.preloadProgressCb(msg, pct);
    };

    state.preloadPromise = (async () => {
      state.isLoadingMode = true;
      try {
      await ensureManifest(notify);

      // Boot leve: carrega todo o entorno imediato visível em HD do spawn e libera o gameplay
      const bootHdR = state.isLowRam ? 150 : 230;
      const bootHdSq = bootHdR * bootHdR;
      const bootSlod1R = Math.max(STREAM_CFG.ACTIVE_RADIUS, 320);
      const bootSlod1Sq = bootSlod1R * bootSlod1R;
      const bootSlod2Sq = 950 * 950;
      const initialHd = state.levels.hd
        .filter((t) => distToTileSq(t, sx, sz) <= bootHdSq)
        .sort((a, b) => distToTileSq(a, sx, sz) - distToTileSq(b, sx, sz));
      const initialSlod1 = state.levels.slod1
        .filter((t) => distToTileSq(t, sx, sz) <= bootSlod1Sq)
        .sort((a, b) => distToTileSq(a, sx, sz) - distToTileSq(b, sx, sz));
      const initialSlod2 = state.levels.slod2
        .filter((t) => distToTileSq(t, sx, sz) <= bootSlod2Sq)
        .sort((a, b) => distToTileSq(a, sx, sz) - distToTileSq(b, sx, sz))
        .slice(0, 4);
      const queue = [...initialHd, ...initialSlod1, ...initialSlod2];
      const total = Math.max(1, queue.length);
      let done = 0;

      const batchSize = state.isLowRam ? 2 : 4;
      for (let i = 0; i < queue.length; i += batchSize) {
        const batch = queue.slice(i, i + batchSize);
        await Promise.all(batch.map((t) => loadTile(t).catch(() => null).then(() => {
          done++;
          const pct = 18 + Math.round((done / total) * 78);
          notify('Carregando entorno de Los Santos (' + done + '/' + total + ')...', pct);
        })));
      }

      if (state.active) updateStreaming(sx, sz, true);
      rebuildLocalGrid(sx, sz);
      const gy = getGroundHeight(sx, sz);
      state.preloadSpawn = {
        x: sx,
        y: gy !== null ? gy : DEFAULT_SPAWN.y,
        z: sz
      };
      state.preloadDone = true;
      notify('Los Santos pronto!', 100);
      return state.preloadSpawn;
      } finally {
        state.isLoadingMode = false;
      }
    })().catch((err) => {
      state.preloadPromise = null;
      throw err;
    });

    return state.preloadPromise;
  }

  function isPreloaded() {
    return !!state.preloadDone;
  }

  let _slod1WarmupStarted = false;
  let _isAerialModeNow = false;
  function startBackgroundSlod1Warmup() {
    if (_slod1WarmupStarted || state.isLowRam) return;
    _slod1WarmupStarted = true;
    const stepNext = () => {
      if (!state.active || document.hidden || _isAerialModeNow) {
        setTimeout(stepNext, 1200);
        return;
      }
      if (state.activeLoads > 0) {
        setTimeout(stepNext, 300);
        return;
      }
      const px = state.lastPx < 1e8 ? state.lastPx : DEFAULT_SPAWN.x;
      const pz = state.lastPz < 1e8 ? state.lastPz : DEFAULT_SPAWN.z;
      let nextTile = null;
      let bestDist = Infinity;
      for (const t of state.levels.slod1) {
        if (state.loadedTiles.has(t.key)) continue;
        const dSq = distToTileSq(t, px, pz);
        if (dSq < bestDist) {
          bestDist = dSq;
          nextTile = t;
        }
      }
      if (!nextTile) return;
      loadTile(nextTile)
        .catch(() => {})
        .finally(() => {
          setTimeout(stepNext, 260);
        });
    };
    setTimeout(stepNext, 1800);
  }

  let _horizonPreviewActive = false;
  let _horizonPreviewLoading = false;
  const LS_FULL_CACHE_FLAG = 'brasilrp_ls_full_cache_v1';
  async function ensureFirstLaunchCache(onProgress) {
    try {
      if (localStorage.getItem(LS_FULL_CACHE_FLAG) === '1') return true;
    } catch (e) {}
    try {
      await ensureManifest(onProgress);
      const notify = (msg, pct) => { if (onProgress) onProgress(msg, pct); };
      // Garante em cache os 23 SLOD2, 81 SLOD1 e os tiles HD das áreas centrais, heliportos e costa da ponte
      const focalCenters = [
        { x: -10.5, z: 1422.0, rSq: 280 * 280 },   // Spawn / Centro Sul
        { x: -75.0, z: 818.0, rSq: 320 * 320 },     // Downtown / Maze Bank / Heliportos
        { x: -1540.0, z: 720.0, rSq: 320 * 320 },   // Del Perro / Chegada da Ponte
        { x: -1355.0, z: 3140.0, rSq: 560 * 560 }   // Aeroporto LSIA completo (Pistas 12L/30R, 12R/30L e Terminais)
      ];
      const hdFocus = state.levels.hd.filter((t) =>
        focalCenters.some((c) => distToTileSq(t, c.x, c.z) <= c.rSq)
      );
      const tasks = [];
      for (const t of state.levels.slod2) tasks.push({ kind: 'slod', t });
      for (const t of state.levels.slod1) tasks.push({ kind: 'slod', t });
      const seenAtlas = new Set();
      for (const t of hdFocus) {
        tasks.push({ kind: 'hd', t });
        const atlasRel = t.atlases && (t.atlases[0] || t.atlases[1]);
        if (atlasRel && !seenAtlas.has(atlasRel)) {
          seenAtlas.add(atlasRel);
          tasks.push({ kind: 'atlas', url: atlasRel });
        }
      }
      const total = Math.max(1, tasks.length);
      let done = 0;
      const batchSize = 8;
      state.isLoadingMode = true;
      for (let i = 0; i < tasks.length; i += batchSize) {
        const batch = tasks.slice(i, i + batchSize);
        await Promise.all(batch.map(async (item) => {
          try {
            if (item.kind === 'slod') {
              await fetch('ls_base/' + item.t.level + '/' + item.t.id + '.glb').catch(() => {});
            } else if (item.kind === 'hd') {
              await fetchRangeCached(item.t.file, item.t.offset, item.t.length);
            } else if (item.kind === 'atlas') {
              await fetchRangeCached(item.url, 0, 0);
            }
          } catch (e) {}
          done++;
          if (done % 6 === 0 || done === total) {
            const pct = 15 + Math.round((done / total) * 80);
            notify(`Salvando Los Santos em cache (${done}/${total})...`, pct);
          }
        }));
      }
      try { localStorage.setItem(LS_FULL_CACHE_FLAG, '1'); } catch (e) {}
      return true;
    } catch (e) {
      return false;
    } finally {
      state.isLoadingMode = false;
    }
  }

  let _slod2MapPreloadPromise = null;
  function preloadSlod2ForMap(onDone) {
    if (_slod2MapPreloadPromise) return _slod2MapPreloadPromise.then(() => { if (onDone) onDone(); });
    _slod2MapPreloadPromise = (async () => {
      await ensureManifest();
      for (const t of state.levels.slod2) {
        if (!state.loadedTiles.has(t.key)) {
          await loadTile(t).catch(() => {});
          const entry = state.loadedTiles.get(t.key);
          if (entry && entry.group && !state.active && !_horizonPreviewActive) {
            entry.group.visible = false;
          }
        }
      }
      if (onDone) onDone();
    })();
    return _slod2MapPreloadPromise;
  }

  async function setHorizonPreview(active, offsetX = 5200, offsetZ = 0) {
    const want = !!active;
    if (state.active) {
      _horizonPreviewActive = false;
      if (state.rootGroup) state.rootGroup.position.set(0, 0, 0);
      return;
    }
    _horizonPreviewActive = want;
    if (!want) {
      if (state.rootGroup && !state.active) state.rootGroup.visible = false;
      return;
    }
    if (!state.rootGroup || !state.scene) return;
    state.rootGroup.position.set(offsetX, 0, offsetZ);
    state.rootGroup.visible = true;
    const fogColor = (state.scene && state.scene.fog) ? state.scene.fog.color : null;
    const fogDensity = (state.scene && state.scene.fog && state.scene.fog.density) ? state.scene.fog.density : 0.00014;
    for (const entry of state.loadedTiles.values()) {
      if (!entry.group || entry.empty) continue;
      const isSlod2 = (entry.level === 'slod2');
      entry.group.visible = isSlod2;
      if (isSlod2) {
        for (const m of entry.meshes) {
          if (fogColor && m.material && m.material.uniforms && m.material.uniforms.uFogColor) {
            m.material.uniforms.uFogColor.value.copy(fogColor);
            m.material.uniforms.uFogDensity.value = fogDensity;
          }
        }
      }
    }
    if (_horizonPreviewLoading) return;
    _horizonPreviewLoading = true;
    try {
      await ensureManifest();
      for (const t of state.levels.slod2) {
        if (!_horizonPreviewActive || state.active) break;
        if (state.loadedTiles.has(t.key)) continue;
        await loadTile(t).catch(() => {});
        const entry = state.loadedTiles.get(t.key);
        if (entry && entry.group && !entry.empty && _horizonPreviewActive && !state.active) {
          entry.group.visible = true;
        }
      }
    } finally {
      _horizonPreviewLoading = false;
    }
  }

  function setActive(active) {
    state.active = !!active;
    if (state.active) {
      _horizonPreviewActive = false;
      if (state.rootGroup) state.rootGroup.position.set(0, 0, 0);
    }
    if (state.rootGroup) state.rootGroup.visible = state.active;
    if (state.oceanMesh) state.oceanMesh.visible = state.active;
    if (state.waterQuadsMesh) state.waterQuadsMesh.visible = state.active;
  }

  function setQuality(q, anisoVal) {
    state.gfxQuality = q || 'medium';
    if (typeof anisoVal === 'number' && anisoVal > 0) {
      state.anisotropyLevel = state.isLowRam ? 1 : Math.min(state.maxAnisotropy || 8, anisoVal);
    } else {
      const defAn = state.isLowRam ? 1 : (state.gfxQuality === 'low' ? 1 : (state.gfxQuality === 'medium' ? 4 : 8));
      state.anisotropyLevel = Math.min(state.maxAnisotropy || 8, defAn);
    }
    const mf = state.anisotropyLevel <= 1 ? THREE.LinearMipmapNearestFilter : THREE.LinearMipmapLinearFilter;
    for (const entry of state.loadedTiles.values()) {
      if (entry.atlasTex) {
        entry.atlasTex.anisotropy = state.anisotropyLevel;
        entry.atlasTex.minFilter = mf;
        entry.atlasTex.needsUpdate = true;
      }
    }
    state.lastPx = 1e9;
    state.lastPz = 1e9;
  }

  let _wasAerialStreaming = false;
  function updateStreaming(px, pz, force, isAerial, velX = 0, velZ = 0, camFwdX = 0, camFwdZ = -1) {
    if (!state.active || !state.manifest) return;
    const aerial = !!isAerial;
    const modeChanged = (_wasAerialStreaming !== aerial);
    _wasAerialStreaming = aerial;
    _isAerialModeNow = aerial;
    const cLen0 = Math.hypot(camFwdX || 0, camFwdZ || 0) || 1;
    const nCfX = (camFwdX || 0) / cLen0;
    const nCfZ = (camFwdZ || -1) / cLen0;
    state.curPx = px;
    state.curPz = pz;
    state.curVelX = velX || 0;
    state.curVelZ = velZ || 0;
    state.curCfX = nCfX;
    state.curCfZ = nCfZ;
    state.curAerial = aerial;

    // Só força rebuild síncrono do localGrid em boot/teleporte real (não na troca aéreo/terra!)
    setPlayerAnchor(px, pz, !!force, aerial);
    const movedSq = (px - state.lastPx) ** 2 + (pz - state.lastPz) ** 2;
    const camDot = nCfX * state.lastCfX + nCfZ * state.lastCfZ;
    const camTurned = camDot < 0.94;
    let hasBlurUnderPlayer = false;
    const nowCheckMs = performance.now();
    if (!aerial) {
      // Verifica se algum tile HD sob/muito perto do jogador (<= 80m) está faltando, travado ou sem textura (blur)!
      for (const t of state.levels.hd) {
        if (distToTileSq(t, px, pz) > 6400) continue;
        const e = state.loadedTiles.get(t.key);
        if (!e) {
          hasBlurUnderPlayer = true;
          break;
        }
        if (e.loading && (nowCheckMs - (e.startedAt || 0)) > 8000) {
          // Tile travado em loading há >8s: aborta e libera para recarregar imediatamente!
          try { if (e.abortCtrl) e.abortCtrl.abort(); } catch (err) {}
          state.loadedTiles.delete(t.key);
          state.activeLoads = Math.max(0, state.activeLoads - 1);
          hasBlurUnderPlayer = true;
          break;
        }
        if (!e.loading && !e.empty && e.group) {
          if (e.gpuReady === false && (nowCheckMs - (e.startedAt || 0)) > 3000) {
            e.gpuReady = true;
            e.group.visible = true;
            hasBlurUnderPlayer = true;
            break;
          }
          if (!e.atlasTex && !e.texLoading && (e.texRetries || 0) < 6 && nowCheckMs >= (e.texRetryAt || 0)) {
            hasBlurUnderPlayer = true;
            break;
          }
        }
      }
    }
    if (!force && !modeChanged && !state.streamDirty && !state.hasPendingStream && !hasBlurUnderPlayer && !camTurned && movedSq < (aerial ? 400 : 100)) return;
    state.lastPx = px;
    state.lastPz = pz;
    state.lastCfX = nCfX;
    state.lastCfZ = nCfZ;
    state.streamDirty = false;

    const nowMs = performance.now();
    const q = state.gfxQuality || 'medium';

    // Antecipação dinâmica conforme a velocidade do veículo
    const speedMps = Math.hypot(velX || 0, velZ || 0);
    const speedT = Math.max(0, Math.min(1, (speedMps - 5.0) / Math.max(1.0, STREAM_CFG.HIGH_SPEED_THRESHOLD_MPS - 5.0)));
    const dynLookaheadSec = STREAM_CFG.LOOKAHEAD_SEC + (STREAM_CFG.HIGH_SPEED_LOOKAHEAD_SEC - STREAM_CFG.LOOKAHEAD_SEC) * speedT;
    const dynMaxLookaheadM = STREAM_CFG.MAX_LOOKAHEAD_M + (STREAM_CFG.HIGH_SPEED_MAX_LOOKAHEAD_M - STREAM_CFG.MAX_LOOKAHEAD_M) * speedT;
    const dynPrefetchR = STREAM_CFG.PREFETCH_RADIUS + (STREAM_CFG.HIGH_SPEED_PREFETCH_RADIUS - STREAM_CFG.PREFETCH_RADIUS) * speedT;

    // Raios calibrados para 60 FPS estáveis mantendo gráficos Ultra bonitos (Worker Pool + mapa em disco + 12GB RAM)
    // Raios leves no chão (60 FPS cravados); alcance expandido apenas em modo aéreo para picos altos
    const baseHdR = state.isLowRam ? 115 : (q === 'low' ? 115 : (q === 'medium' ? 155 : (q === 'high' ? 185 : 220)));
    const baseSlod1R = state.isLowRam ? 200 : (q === 'low' ? 220 : (q === 'medium' ? 310 : (q === 'high' ? 400 : 480)));
    const baseSlod2R = state.isLowRam ? 700 : (q === 'low' ? 720 : (q === 'medium' ? 980 : (q === 'high' ? 1200 : 1450)));

    const hdActiveR = aerial ? 0 : Math.min(STREAM_CFG.ACTIVE_RADIUS, baseHdR);
    state.lastHdActiveR = hdActiveR;
    const hdPrefetchMargin = HAS_NATIVE_HD_DISK ? Math.round(115 + 145 * speedT) : Math.round(95 + 125 * speedT);
    const hdPrefetchR = aerial ? 0 : Math.min(440, hdActiveR + hdPrefetchMargin);
    const hdUnloadR = Math.round(Math.max(hdPrefetchR, baseHdR + 140) + STREAM_CFG.HYSTERESIS_GAP);

    const slod1ActiveR = aerial
      ? (state.isLowRam ? 220 : (q === 'ultra' ? 620 : (q === 'high' ? 480 : 340)))
      : baseSlod1R;
    const slod1PrefetchR = Math.max(slod1ActiveR + 120, Math.round(dynPrefetchR * 0.95));
    const slod1UnloadR = Math.round(slod1PrefetchR + STREAM_CFG.HYSTERESIS_GAP);

    const slod2ActiveR = aerial ? (state.isLowRam ? 1600 : 2600) : baseSlod2R;
    const slod2UnloadR = aerial ? 3100 : Math.max(1500, baseSlod2R + 450);

    const hdActiveSq = hdActiveR * hdActiveR;
    const hdPrefetchSq = hdPrefetchR * hdPrefetchR;
    const hdUnloadSq = hdUnloadR * hdUnloadR;
    const slod1ActiveSq = slod1ActiveR * slod1ActiveR;
    const slod1PrefetchSq = slod1PrefetchR * slod1PrefetchR;
    const slod1UnloadSq = slod1UnloadR * slod1UnloadR;
    const slod2ActiveSq = slod2ActiveR * slod2ActiveR;
    const slod2UnloadSq = slod2UnloadR * slod2UnloadR;

    // Limites de cache LRU residente em RAM/VRAM (evita reload/re-parse constante com o mapa já no disco!)
    const maxResidentHd = state.isHighRam ? 42 : (state.isLowRam ? 10 : 20);
    const maxResidentSlod1 = state.isHighRam ? 50 : (state.isLowRam ? 12 : 24);
    const keepSlod2Resident = !state.isLowRam;

    // Ponto de antecipação direcional (velocidade + direção da câmera)
    const leadX = Math.max(-dynMaxLookaheadM, Math.min(dynMaxLookaheadM, (velX || 0) * dynLookaheadSec));
    const leadZ = Math.max(-dynMaxLookaheadM, Math.min(dynMaxLookaheadM, (velZ || 0) * dynLookaheadSec));
    const cLen = Math.hypot(camFwdX || 0, camFwdZ || 0) || 1;
    const cfX = (camFwdX || 0) / cLen;
    const cfZ = (camFwdZ || -1) / cLen;
    const lookX = px + leadX + cfX * 55;
    const lookZ = pz + leadZ + cfZ * 55;

    // Cancela downloads em andamento se saíram fora da zona de interesse
    for (const [key, entry] of state.loadedTiles.entries()) {
      if (entry.loading && entry.abortCtrl) {
        const dSq = distToTileSq(entry.tile, px, pz);
        const cancelSq = entry.level === 'hd' ? hdUnloadSq : (entry.level === 'slod1' ? slod1UnloadSq : slod2UnloadSq);
        if (dSq > cancelSq) {
          try { entry.abortCtrl.abort(); } catch (e) {}
          state.loadedTiles.delete(key);
        }
      }
    }

    const fogColor = (state.scene && state.scene.fog) ? state.scene.fog.color : null;
    const fogDensity = (state.scene && state.scene.fog && state.scene.fog.density) ? state.scene.fog.density : 0.0007;

    const loadedHd = [];
    const evictableHd = [];
    let residentHdCount = 0;
    for (const entry of state.loadedTiles.values()) {
      if (entry.level === 'hd' && entry.group && !entry.empty) {
        residentHdCount++;
        if (entry.gpuReady === false) {
          entry.group.visible = false;
          continue;
        }
        const dSq = distToTileSq(entry.tile, px, pz);
        if (!aerial && dSq <= hdActiveSq) {
          entry.group.visible = true;
          entry.lastUsedMs = nowMs;
          const insideTile = dSq < 400;
          for (const m of entry.meshes) {
            m.frustumCulled = !insideTile;
            if (fogColor && m.material && m.material.uniforms && m.material.uniforms.uFogColor) {
              m.material.uniforms.uFogColor.value.copy(fogColor);
              m.material.uniforms.uFogDensity.value = fogDensity;
            }
          }
          loadedHd.push(entry.tile);
          // Se o tile HD perto do jogador ficou sem textura (blur), faz retry automático (alternando a0/a1)!
          if (!entry.atlasTex && !entry.texLoading && entry.applyAtlasTexFn && (entry.texRetries || 0) < 6 && nowMs >= (entry.texRetryAt || 0)) {
            const a0 = entry.tile.atlases && entry.tile.atlases[0];
            const a1 = entry.tile.atlases && entry.tile.atlases[1];
            const primary = ((entry.texRetries || 0) % 2 === 1 && a1) ? a1 : (a0 || a1);
            const fallback = (primary === a0) ? a1 : a0;
            if (primary) {
              entry.texLoading = true;
              fetchRangeCached(primary, 0, 0, null)
                .then((b) => decodeKTX2Buffer(b, primary))
                .catch(() => fallback ? fetchRangeCached(fallback, 0, 0, null).then((b) => decodeKTX2Buffer(b, fallback)).catch(() => null) : null)
                .then((tex) => {
                  if (entry.applyAtlasTexFn) entry.applyAtlasTexFn(tex);
                });
            }
          }
        } else {
          // Fora do ACTIVE_RADIUS: oculta (0 custo GPU) e mantém residente em RAM/VRAM pelo cache LRU!
          entry.group.visible = false;
          if (dSq > hdUnloadSq) {
            evictableHd.push({ entry, dSq });
          }
        }
      }
    }
    if (residentHdCount > maxResidentHd && evictableHd.length > 0) {
      evictableHd.sort((a, b) => (a.entry.lastUsedMs || 0) - (b.entry.lastUsedMs || 0) || b.dSq - a.dSq);
      const toEvict = Math.min(2, residentHdCount - maxResidentHd, evictableHd.length);
      for (let i = 0; i < toEvict; i++) {
        const e = evictableHd[i].entry;
        disposeEntry(e);
        state.loadedTiles.delete(e.tile.key);
      }
    }

    // Recorta SLOD1 e SLOD2 apenas dentro dos limites reais cobertos pelos tiles HD já carregados (evita buracos em picos de montanhas!)
    if (state.hdBoxUniform) {
      const playerOnHd = !aerial && loadedHd.some((t) => px >= t.minX && px <= t.maxX && pz >= t.minZ && pz <= t.maxZ);
      if (playerOnHd && loadedHd.length >= 1) {
        let covMinX = Infinity, covMinZ = Infinity, covMaxX = -Infinity, covMaxZ = -Infinity;
        for (const t of loadedHd) {
          if (t.minX < covMinX) covMinX = t.minX;
          if (t.minZ < covMinZ) covMinZ = t.minZ;
          if (t.maxX > covMaxX) covMaxX = t.maxX;
          if (t.maxZ > covMaxZ) covMaxZ = t.maxZ;
        }
        const safeR = Math.max(95, hdActiveR - 20);
        const bx0 = Math.max(covMinX + 4, px - safeR);
        const bz0 = Math.max(covMinZ + 4, pz - safeR);
        const bx1 = Math.min(covMaxX - 4, px + safeR);
        const bz1 = Math.min(covMaxZ - 4, pz + safeR);
        if (bx1 > bx0 && bz1 > bz0) {
          state.hdBoxUniform.value.set(bx0, bz0, bx1, bz1);
        } else {
          state.hdBoxUniform.value.set(1e9, 1e9, -1e9, -1e9);
        }
      } else {
        state.hdBoxUniform.value.set(1e9, 1e9, -1e9, -1e9);
      }
    }

    const loadedSlod1 = [];
    const evictableSlod1 = [];
    let residentSlod1Count = 0;
    for (const entry of state.loadedTiles.values()) {
      if (entry.level === 'slod1' && entry.group && !entry.empty) {
        residentSlod1Count++;
        const dSq = distToTileSq(entry.tile, px, pz);
        if (dSq <= slod1ActiveSq) {
          entry.group.visible = true;
          entry.lastUsedMs = nowMs;
          for (const m of entry.meshes) {
            if (fogColor && m.material && m.material.uniforms && m.material.uniforms.uFogColor) {
              m.material.uniforms.uFogColor.value.copy(fogColor);
              m.material.uniforms.uFogDensity.value = fogDensity;
            }
          }
          loadedSlod1.push(entry.tile);
        } else {
          entry.group.visible = false;
          if (dSq > slod1UnloadSq) {
            evictableSlod1.push({ entry, dSq });
          }
        }
      }
    }
    if (residentSlod1Count > maxResidentSlod1 && evictableSlod1.length > 0) {
      evictableSlod1.sort((a, b) => (a.entry.lastUsedMs || 0) - (b.entry.lastUsedMs || 0) || b.dSq - a.dSq);
      const toEvict = Math.min(2, residentSlod1Count - maxResidentSlod1, evictableSlod1.length);
      for (let i = 0; i < toEvict; i++) {
        const e = evictableSlod1[i].entry;
        disposeEntry(e);
        state.loadedTiles.delete(e.tile.key);
      }
    }

    for (const entry of state.loadedTiles.values()) {
      if (entry.level !== 'slod2' || !entry.group || entry.empty) continue;
      const dSq = distToTileSq(entry.tile, px, pz);
      if (!keepSlod2Resident && dSq > slod2UnloadSq) {
        disposeEntry(entry);
        state.loadedTiles.delete(entry.tile.key);
        continue;
      }
      const t = entry.tile;
      const w = (t.maxX - t.minX) * 0.25;
      const h = (t.maxZ - t.minZ) * 0.25;
      const pts = [
        [t.minX + w, t.minZ + h],
        [t.maxX - w, t.minZ + h],
        [t.minX + w, t.maxZ - h],
        [t.maxX - w, t.maxZ - h]
      ];
      const coveredBySlod1 = pts.every(([qx, qz]) =>
        loadedSlod1.some((st) => qx >= st.minX && qx <= st.maxX && qz >= st.minZ && qz <= st.maxZ)
      );
      entry.group.visible = !coveredBySlod1 && dSq <= slod2ActiveSq;
      if (entry.group.visible) {
        entry.lastUsedMs = nowMs;
        for (const m of entry.meshes) {
          if (fogColor && m.material && m.material.uniforms && m.material.uniforms.uFogColor) {
            m.material.uniforms.uFogColor.value.copy(fogColor);
            m.material.uniforms.uFogDensity.value = fogDensity;
          }
        }
      }
    }

    const baseMaxConc = aerial ? 3 : (state.isLowRam ? 2 : (HAS_NATIVE_HD_DISK ? 6 : 4));
    const maxConcurrent = hasBlurUnderPlayer ? (baseMaxConc + 2) : baseMaxConc;
    if (state.activeLoads >= maxConcurrent) {
      state.hasPendingStream = true;
      return;
    }

    // Fila de prioridade: 0 = HD ativo na frente/muito perto, 1 = HD ativo 360°, 2 = SLOD1 ativo, 3 = HD prefetch, 4 = SLOD1 prefetch / SLOD2
    const scoreCandidate = (t, dSq, activeSq, level) => {
      const tx = (t.minX + t.maxX) * 0.5;
      const tz = (t.minZ + t.maxZ) * 0.5;
      const vx = tx - px, vz = tz - pz;
      const vLen = Math.hypot(vx, vz) || 1;
      const dotCam = (vx / vLen) * cfX + (vz / vLen) * cfZ;
      const dLookSq = distToTileSq(t, lookX, lookZ);
      let prio = 3;
      if (level === 'hd') {
        if (dSq <= activeSq) {
          prio = (dSq <= 6400 || dotCam > -0.15) ? 0 : 1;
        } else {
          prio = (dotCam > -0.1 || dLookSq < dSq) ? 3 : 4;
        }
      } else if (level === 'slod1') {
        prio = (dSq <= activeSq) ? 2 : 4;
      } else {
        prio = aerial ? 0 : 4;
      }
      return { tile: t, prio, score: (prio <= 1 ? dSq : (dLookSq * 0.65 + dSq * 0.35)) };
    };

    const candidates = [];
    for (const t of state.levels.hd) {
      if (state.loadedTiles.has(t.key)) continue;
      const dSq = distToTileSq(t, px, pz);
      if (dSq <= hdPrefetchSq) candidates.push(scoreCandidate(t, dSq, hdActiveSq, 'hd'));
    }
    for (const t of state.levels.slod1) {
      if (state.loadedTiles.has(t.key)) continue;
      const dSq = distToTileSq(t, px, pz);
      if (dSq <= slod1PrefetchSq) candidates.push(scoreCandidate(t, dSq, slod1ActiveSq, 'slod1'));
    }
    for (const t of state.levels.slod2) {
      if (state.loadedTiles.has(t.key)) continue;
      const dSq = distToTileSq(t, px, pz);
      if (dSq <= slod2ActiveSq) candidates.push(scoreCandidate(t, dSq, slod2ActiveSq, 'slod2'));
    }

    candidates.sort((a, b) => a.prio - b.prio || a.score - b.score);
    const toStart = Math.min(candidates.length, maxConcurrent - state.activeLoads);
    state.hasPendingStream = candidates.length > toStart;
    for (let i = 0; i < toStart; i++) {
      loadTile(candidates[i].tile).then(() => {
        if (state.active && !state.isLoadingMode) {
          state.streamDirty = true;
          updateStreaming(state.curPx, state.curPz, false, state.curAerial, state.curVelX, state.curVelZ, state.curCfX, state.curCfZ);
        }
      });
    }
  }

  function getGroundHeight(x, z, refY = null) {
    return sampleGrid(x, z, refY, refY !== null ? 2.5 : null);
  }

  function getWalkableGround(x, z, curY, maxStep = 1.15) {
    const h = sampleGrid(x, z, curY, maxStep);
    if (h === null) return Number.isFinite(curY) ? curY : DEFAULT_SPAWN.y;
    if (Number.isFinite(curY) && h - curY > maxStep) {
      return curY;
    }
    return h;
  }

  function getCeilingHeight(x, z, curY) {
    if (!Number.isFinite(curY)) return null;
    ensureLocalGrid(x, z);
    const ix = Math.floor((x - localGrid.minX) * INV_GRID_STEP);
    const iz = Math.floor((z - localGrid.minZ) * INV_GRID_STEP);
    if (ix < 0 || iz < 0 || ix >= GRID_N || iz >= GRID_N) return null;
    const cellIdx = iz * GRID_N + ix;
    const cnt = localGrid.layerCounts[cellIdx];
    if (cnt < 2) return null;
    const base = cellIdx * MAX_LAYERS;
    let ceil = null;
    for (let i = 0; i < cnt; i++) {
      const h = localGrid.layers[base + i];
      if (h > curY + 1.65 && h < curY + 6.5) {
        if (ceil === null || h < ceil) ceil = h;
      }
    }
    return ceil;
  }

  function raycastWallDist(x0, z0, x1, z1, y) {
    ensureLocalGrid(x0, z0);
    const dx = x1 - x0;
    const dz = z1 - z0;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.25) return 1.0;
    const steps = Math.min(24, Math.ceil(dist / 0.35));
    const yLow = y + 0.55;
    const yHigh = y + 1.75;
    const halfSub = GRID_STEP * 0.5;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const px = x0 + dx * t;
      const pz = z0 + dz * t;
      const fx = (px - localGrid.minX) * INV_GRID_STEP;
      const fz = (pz - localGrid.minZ) * INV_GRID_STEP;
      const ix = Math.floor(fx);
      const iz = Math.floor(fz);
      if (ix < 0 || iz < 0 || ix >= GRID_N || iz >= GRID_N) continue;
      const cellIdx = iz * GRID_N + ix;
      if (!hasWallAtCell(cellIdx, yLow, yHigh)) continue;
      const mask = localGrid.subWallMask[cellIdx];
      const sx = (fx - ix) >= 0.5 ? 1 : 0;
      const sz = (fz - iz) >= 0.5 ? 1 : 0;
      if (mask & (1 << (sz * 2 + sx))) {
        return Math.max(0.15, (s - 0.8) / steps);
      }
    }
    return 1.0;
  }

  function hasWallAtCell(cellIdx, yLow, yHigh) {
    const wCnt = localGrid.wallCounts[cellIdx];
    if (wCnt > 0) {
      const base = cellIdx * MAX_WALLS;
      for (let i = 0; i < wCnt; i++) {
        if (localGrid.wallMax[base + i] > yLow && localGrid.wallMin[base + i] < yHigh) {
          return true;
        }
      }
    }
    return false;
  }

  function resolveMapWallCollision(pos, radius, vel = null, maxStep = 1.15) {
    ensureLocalGrid(pos.x, pos.z);
    const minIx = Math.floor((pos.x - radius - localGrid.minX) / GRID_STEP);
    const maxIx = Math.floor((pos.x + radius - localGrid.minX) / GRID_STEP);
    const minIz = Math.floor((pos.z - radius - localGrid.minZ) / GRID_STEP);
    const maxIz = Math.floor((pos.z + radius - localGrid.minZ) / GRID_STEP);

    const yLow = pos.y + maxStep;
    const yHigh = pos.y + 1.95;

    let hitWall = false;
    const halfSub = GRID_STEP * 0.5;
    for (let iz = minIz; iz <= maxIz; iz++) {
      if (iz < 0 || iz >= GRID_N) continue;
      const row = iz * GRID_N;
      const cellZ = localGrid.minZ + iz * GRID_STEP;
      for (let ix = minIx; ix <= maxIx; ix++) {
        if (ix < 0 || ix >= GRID_N) continue;
        const cellIdx = row + ix;
        if (!hasWallAtCell(cellIdx, yLow, yHigh)) continue;
        const mask = localGrid.subWallMask[cellIdx] || 15;
        const cellX = localGrid.minX + ix * GRID_STEP;

        for (let sz = 0; sz < 2; sz++) {
          const cMinZ = cellZ + sz * halfSub;
          const cMaxZ = cMinZ + halfSub;
          for (let sx = 0; sx < 2; sx++) {
            if (!(mask & (1 << (sz * 2 + sx)))) continue;
            const cMinX = cellX + sx * halfSub;
            const cMaxX = cMinX + halfSub;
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
      }
    }
    return hitWall;
  }

  function isClearDriveable(wx, wz, refY) {
    ensureLocalGrid(wx, wz);
    const h = sampleGrid(wx, wz, refY, 2.5);
    if (h === null || h < -40 || h > 220) return null;
    // Verifica se há parede no raio de 2.1m ao redor
    const ix0 = Math.floor((wx - localGrid.minX) / GRID_STEP);
    const iz0 = Math.floor((wz - localGrid.minZ) / GRID_STEP);
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        const ix = ix0 + dx, iz = iz0 + dz;
        if (ix < 0 || iz < 0 || ix >= GRID_N || iz >= GRID_N) return null;
        if (hasWallAtCell(iz * GRID_N + ix, h + 0.55, h + 2.1)) return null;
      }
    }
    // Verifica inclinação suave da pista
    const hx1 = sampleCellLayer(ix0 + 1, iz0, h, 1.5);
    const hx2 = sampleCellLayer(ix0 - 1, iz0, h, 1.5);
    const hz1 = sampleCellLayer(ix0, iz0 + 1, h, 1.5);
    const hz2 = sampleCellLayer(ix0, iz0 - 1, h, 1.5);
    if (hx1 === null || hx2 === null || hz1 === null || hz2 === null) return null;
    if (Math.abs(hx1 - hx2) > 0.75 || Math.abs(hz1 - hz2) > 0.75) return null;
    return h;
  }

  function findDriveablePointNear(wx, wz, refY = null, maxR = 26) {
    ensureLocalGrid(wx, wz);
    const h0 = isClearDriveable(wx, wz, refY);
    if (h0 !== null) return { x: wx, y: h0, z: wz };
    for (let r = 3; r <= maxR; r += 3) {
      for (let a = 0; a < 12; a++) {
        const ang = (a / 12) * Math.PI * 2;
        const tx = wx + Math.cos(ang) * r;
        const tz = wz + Math.sin(ang) * r;
        const th = isClearDriveable(tx, tz, refY);
        if (th !== null) return { x: tx, y: th, z: tz };
      }
    }
    const fallbackH = sampleGrid(wx, wz, refY, 3.0);
    return { x: wx, y: fallbackH !== null ? fallbackH : (refY ?? DEFAULT_SPAWN.y), z: wz };
  }

  function isDriveableRelaxed(wx, wz, refY) {
    ensureLocalGrid(wx, wz);
    const h = sampleGrid(wx, wz, refY, 3.0);
    if (h === null || h < 0.2 || h > 220) return null;
    const ix0 = Math.floor((wx - localGrid.minX) / GRID_STEP);
    const iz0 = Math.floor((wz - localGrid.minZ) / GRID_STEP);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const ix = ix0 + dx, iz = iz0 + dz;
        if (ix < 0 || iz < 0 || ix >= GRID_N || iz >= GRID_N) return null;
        if (hasWallAtCell(iz * GRID_N + ix, h + 0.55, h + 2.0)) return null;
      }
    }
    const hx1 = sampleCellLayer(ix0 + 1, iz0, h, 1.8);
    const hx2 = sampleCellLayer(ix0 - 1, iz0, h, 1.8);
    const hz1 = sampleCellLayer(ix0, iz0 + 1, h, 1.8);
    const hz2 = sampleCellLayer(ix0, iz0 - 1, h, 1.8);
    if (hx1 === null || hx2 === null || hz1 === null || hz2 === null) return null;
    if (Math.abs(hx1 - hx2) > 1.15 || Math.abs(hz1 - hz2) > 1.15) return null;
    return h;
  }

  function isWalkablePedSpot(wx, wz, refY = null) {
    ensureLocalGrid(wx, wz);
    const h = sampleGrid(wx, wz, refY, 2.8);
    if (h === null || h < 0.25 || h > 220) return null;
    if (Number.isFinite(refY) && Math.abs(h - refY) > 14.0) return null;
    const ix0 = Math.floor((wx - localGrid.minX) / GRID_STEP);
    const iz0 = Math.floor((wz - localGrid.minZ) / GRID_STEP);
    if (ix0 < 1 || iz0 < 1 || ix0 >= GRID_N - 1 || iz0 >= GRID_N - 1) return null;
    // Evita spawnar pedestres no topo de prédios quando existe rua/calçada abaixo
    const lowSelf = getLowestCellLayer(ix0, iz0);
    if (lowSelf !== null && (h - lowSelf) > 3.2) return null;
    if (hasWallAtCell(iz0 * GRID_N + ix0, h + 0.45, h + 1.85)) return null;
    const hx1 = sampleCellLayer(ix0 + 1, iz0, h, 1.4);
    const hx2 = sampleCellLayer(ix0 - 1, iz0, h, 1.4);
    const hz1 = sampleCellLayer(ix0, iz0 + 1, h, 1.4);
    const hz2 = sampleCellLayer(ix0, iz0 - 1, h, 1.4);
    if (hx1 === null && hx2 === null && hz1 === null && hz2 === null) return null;
    return h;
  }

  function pickPedSpawn(px, pz, minDist = 14, maxDist = 66, refY = null) {
    if (localGrid.cx > 1e8 || Math.hypot(px - localGrid.cx, pz - localGrid.cz) > 45) {
      rebuildLocalGrid(px, pz);
    }
    const halfSpan = Math.min(GRID_HALF - 4, maxDist);
    // Se o jogador estiver no topo de um prédio, usa o nível mais baixo da rua ao redor para spawnar pedestres na rua lá embaixo!
    const pxIdx = Math.floor((px - localGrid.minX) / GRID_STEP);
    const pzIdx = Math.floor((pz - localGrid.minZ) / GRID_STEP);
    let streetBaseY = getLowestCellLayer(pxIdx, pzIdx);
    const r1 = Math.max(4, Math.round(16 / GRID_STEP));
    const r2 = Math.max(8, Math.round(30 / GRID_STEP));
    for (const [ox, oz] of [[r1, 0], [-r1, 0], [0, r1], [0, -r1], [r2, 0], [-r2, 0], [0, r2], [0, -r2]]) {
      const ly = getLowestCellLayer(pxIdx + ox, pzIdx + oz);
      if (ly !== null && (streetBaseY === null || ly < streetBaseY)) streetBaseY = ly;
    }
    const baseY = (streetBaseY !== null && (!Number.isFinite(refY) || (refY - streetBaseY) > 4.0))
      ? streetBaseY
      : (Number.isFinite(refY) ? refY : (sampleGrid(px, pz, null, 3.0) ?? DEFAULT_SPAWN.y));
    for (let t = 0; t < 64; t++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = Math.min(halfSpan, minDist + Math.random() * Math.max(6, halfSpan - minDist));
      const tx = px + Math.cos(ang) * dist;
      const tz = pz + Math.sin(ang) * dist;
      const h = isWalkablePedSpot(tx, tz, baseY);
      if (h === null) continue;
      // Nos primeiros 32 attempts prefere calçadas (próximo a borda/muro ou terreno plano fora do meio exato da avenida)
      if (t < 32) {
        const ix0 = Math.floor((tx - localGrid.minX) / GRID_STEP);
        const iz0 = Math.floor((tz - localGrid.minZ) / GRID_STEP);
        let nearBuilding = false;
        for (let dz = -4; dz <= 4 && !nearBuilding; dz += 2) {
          for (let dx = -4; dx <= 4 && !nearBuilding; dx += 2) {
            const ix = ix0 + dx, iz = iz0 + dz;
            if (ix >= 0 && iz >= 0 && ix < GRID_N && iz < GRID_N) {
              if (hasWallAtCell(iz * GRID_N + ix, h + 0.6, h + 2.5)) nearBuilding = true;
            }
          }
        }
        if (!nearBuilding && t < 20) continue;
      }
      return { x: tx, y: h, z: tz, yaw: Math.random() * Math.PI * 2 };
    }
    return null;
  }

  function getLowestCellLayer(ix, iz) {
    if (ix < 0 || iz < 0 || ix >= GRID_N || iz >= GRID_N) return null;
    const cellIdx = iz * GRID_N + ix;
    const cnt = localGrid.layerCounts[cellIdx];
    if (cnt === 0) return null;
    const base = cellIdx * MAX_LAYERS;
    let low = 1e9;
    for (let i = 0; i < cnt; i++) {
      const v = localGrid.layers[base + i];
      if (v > 0.2 && v < low) low = v;
    }
    return low < 1e8 ? low : null;
  }

  // Verifica se (wx, wz) está em pista plana contínua de rua (sem parede, sem degrau e NUNCA em telhado de prédio)
  function isRoadSurface(wx, wz, refY) {
    ensureLocalGrid(wx, wz);
    const h = sampleGrid(wx, wz, refY, 2.2);
    if (h === null || h < 0.2 || h > 220) return null;
    const ix0 = Math.floor((wx - localGrid.minX) / GRID_STEP);
    const iz0 = Math.floor((wz - localGrid.minZ) / GRID_STEP);
    if (ix0 < 2 || iz0 < 2 || ix0 >= GRID_N - 2 || iz0 >= GRID_N - 2) return null;
    // Anti-telhado 1: se existir piso/rua abaixo na mesma célula (> 2.5m abaixo), esta camada é laje/telhado!
    const lowSelf = getLowestCellLayer(ix0, iz0);
    if (lowSelf !== null && (h - lowSelf) > 2.5) return null;
    // Anti-telhado 2: verifica anel de 10m e 18m ao redor — se o solo ao redor cair > 4.2m, é topo de prédio!
    const r1 = Math.max(3, Math.round(10 / GRID_STEP));
    const r2 = Math.max(5, Math.round(18 / GRID_STEP));
    let minAround = h;
    const offsets = [
      [r1, 0], [-r1, 0], [0, r1], [0, -r1],
      [r2, 0], [-r2, 0], [0, r2], [0, -r2],
      [r1, r1], [-r1, r1], [r1, -r1], [-r1, -r1]
    ];
    for (let oi = 0; oi < offsets.length; oi++) {
      const ly = getLowestCellLayer(ix0 + offsets[oi][0], iz0 + offsets[oi][1]);
      if (ly !== null && ly < minAround) minAround = ly;
    }
    if ((h - minAround) > 4.2) return null;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (hasWallAtCell((iz0 + dz) * GRID_N + (ix0 + dx), h + 0.45, h + 2.1)) return null;
      }
    }
    const hx1 = sampleCellLayer(ix0 + 1, iz0, h, 1.2);
    const hx2 = sampleCellLayer(ix0 - 1, iz0, h, 1.2);
    const hz1 = sampleCellLayer(ix0, iz0 + 1, h, 1.2);
    const hz2 = sampleCellLayer(ix0, iz0 - 1, h, 1.2);
    if (hx1 === null || hx2 === null || hz1 === null || hz2 === null) return null;
    // Ruas/avenidas podem ter ladeira suave (até ~16° contínuos), mas NÃO degraus/meios-fios (curvatura/2ª derivada próxima de zero!)
    const maxSlopeSpan = Math.max(0.42, GRID_STEP * 0.56);
    if (Math.abs(hx1 - hx2) > maxSlopeSpan || Math.abs(hz1 - hz2) > maxSlopeSpan) return null;
    if (Math.abs((hx1 + hx2) * 0.5 - h) > 0.14 || Math.abs((hz1 + hz2) * 0.5 - h) > 0.14) return null;
    return h;
  }

  // Identifica se (wx, wz) está em CALÇADA real (piso caminhável fora do miolo largo de asfalto dos carros)
  function isSidewalkPos(wx, wz, refY) {
    ensureLocalGrid(wx, wz);
    const h = sampleGrid(wx, wz, refY, 2.2);
    if (h === null || h < 0.2 || h > 220) return false;
    const ix0 = Math.floor((wx - localGrid.minX) / GRID_STEP);
    const iz0 = Math.floor((wz - localGrid.minZ) / GRID_STEP);
    if (ix0 < 2 || iz0 < 2 || ix0 >= GRID_N - 2 || iz0 >= GRID_N - 2) return false;
    if (hasWallAtCell(iz0 * GRID_N + ix0, h + 0.45, h + 1.9)) return false;
    // Se está bem no miolo plano da pista asfaltada (2.4m livres em volta), é RUA e não calçada!
    if (isRoadPoseClear(wx, wz, h, 2.45) !== null) return false;
    return true;
  }

  // Equivalente ao isCarPoseClear de Liberty City: garante que centro + 4 bordas do veículo estão no asfalto sem meio-fio/parede
  function isRoadPoseClear(wx, wz, refY, pad = 0.92) {
    const h = isRoadSurface(wx, wz, refY);
    if (h === null) return null;
    const h1 = isRoadSurface(wx + pad, wz, h);
    if (h1 === null || Math.abs(h1 - h) > 0.30) return null;
    const h2 = isRoadSurface(wx - pad, wz, h);
    if (h2 === null || Math.abs(h2 - h) > 0.30) return null;
    const h3 = isRoadSurface(wx, wz + pad, h);
    if (h3 === null || Math.abs(h3 - h) > 0.30) return null;
    const h4 = isRoadSurface(wx, wz - pad, h);
    if (h4 === null || Math.abs(h4 - h) > 0.30) return null;
    return h;
  }

  // Mede o corredor real da rua: largura à esquerda/direita (até meio-fio/parede), pista à frente e se é cruzamento!
  function probeRoadCorridor(wx, wz, yaw, refY) {
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    // Em Three.js (+Y cima, frente=(fx,fz)): direita = (-fz, fx), esquerda = (fz, -fx)
    const rx = -fz, rz = fx;
    const baseH = isRoadSurface(wx, wz, refY);
    if (baseH === null) return null;

    const measureDir = (dx, dz, maxM, stepM) => {
      let curH = baseH;
      let dist = 0;
      for (let d = stepM; d <= maxM; d += stepM) {
        const nh = isRoadSurface(wx + dx * d, wz + dz * d, curH);
        if (nh === null || Math.abs(nh - curH) > 0.62) break;
        curH = nh;
        dist = d;
      }
      return dist;
    };

    const fwd = measureDir(fx, fz, 26, 2.5);
    const right = measureDir(rx, rz, 22, 1.8);
    const left = measureDir(-rx, -rz, 22, 1.8);
    const width = left + right;
    // Rejeita campos/praias abertos gigantes (> 44m livres pros dois lados) e becos estreitos (< 5.2m), mas ACEITA rodovias largas!
    if (width < 5.2) return null;
    if (left >= 21.5 && right >= 21.5) return null;
    const isIntersection = left >= 8.5 && right >= 8.5 && width <= 36.0;
    // Verifica se 8m à frente já entra em um cruzamento real (para parar na faixa antes do semáforo!)
    let aheadIntersection = false;
    if (fwd >= 10) {
      const ax = wx + fx * 8.0, az = wz + fz * 8.0;
      const ah = isRoadSurface(ax, az, baseH);
      if (ah !== null) {
        let aL = 0, aR = 0;
        for (let d = 2.0; d <= 10.0; d += 2.0) {
          if (isRoadSurface(ax + rx * d, az + rz * d, ah) !== null) aR = d; else break;
        }
        for (let d = 2.0; d <= 10.0; d += 2.0) {
          if (isRoadSurface(ax - rx * d, az - rz * d, ah) !== null) aL = d; else break;
        }
        aheadIntersection = (aL >= 7.5 && aR >= 7.5);
      }
    }
    return { h: baseH, fwd, left, right, width, isIntersection, aheadIntersection };
  }

  // =========================================================================
  // GRAFO OFICIAL DE RUAS E FAIXAS DO GTA V (BRG1 extraído de update.rpf/paths.ipl)
  // 54.971 nós + 56.489 segmentos com mão única/dupla, nº de faixas, rodovias e semáforos!
  // =========================================================================
  const RG_CELL = 64.0;
  const roadGraph = {
    loaded: false,
    loading: false,
    nodeCount: 0,
    edgeCount: 0,
    nx: null,
    ny: null,
    nz: null,
    nFlags: null,
    nDens: null,
    adjStart: null,
    adjTo: null,
    adjLanesFwd: null,
    adjLanesRev: null,
    adjFlags: null,
    cells: new Map()
  };

  function rgCellKey(cx, cz) {
    return ((cx + 512) << 12) | ((cz + 512) & 0xFFF);
  }

  async function loadRoadGraph() {
    if (roadGraph.loaded || roadGraph.loading) return roadGraph.loaded;
    roadGraph.loading = true;
    try {
      const resp = await fetch('data/ls_road_graph.bin');
      if (!resp || !resp.ok) { roadGraph.loading = false; return false; }
      const ab = await resp.arrayBuffer();
      if (!ab || ab.byteLength < 16) { roadGraph.loading = false; return false; }
      const dv = new DataView(ab);
      // Magic "BRG1"
      if (dv.getUint8(0) !== 66 || dv.getUint8(1) !== 82 || dv.getUint8(2) !== 71 || dv.getUint8(3) !== 49) {
        roadGraph.loading = false;
        return false;
      }
      const N = dv.getUint32(4, true);
      const L = dv.getUint32(8, true);
      const nx = new Float32Array(N);
      const ny = new Float32Array(N);
      const nz = new Float32Array(N);
      const nFlags = new Uint8Array(N);
      const nDens = new Uint8Array(N);

      let off = 16;
      const cells = new Map();
      for (let i = 0; i < N; i++) {
        const x = dv.getInt16(off, true) * 0.25;
        const y = dv.getInt16(off + 2, true) * 0.125;
        const z = dv.getInt16(off + 4, true) * 0.25;
        nx[i] = x;
        ny[i] = y;
        nz[i] = z;
        nFlags[i] = dv.getUint8(off + 6);
        nDens[i] = dv.getUint8(off + 7);
        off += 8;
        const ck = rgCellKey(Math.floor(x / RG_CELL), Math.floor(z / RG_CELL));
        let arr = cells.get(ck);
        if (!arr) { arr = []; cells.set(ck, arr); }
        arr.push(i);
      }

      const linksOff = off;
      const deg = new Uint16Array(N);
      let totalDirected = 0;
      for (let i = 0; i < L; i++) {
        const a = dv.getUint16(off, true);
        const b = dv.getUint16(off + 2, true);
        const lanes = dv.getUint8(off + 4);
        const lAB = (lanes >> 4) & 0xF;
        const lBA = lanes & 0xF;
        if (lAB > 0 && a < N && b < N) { deg[a]++; totalDirected++; }
        if (lBA > 0 && a < N && b < N) { deg[b]++; totalDirected++; }
        off += 6;
      }

      const adjStart = new Int32Array(N + 1);
      for (let i = 0; i < N; i++) adjStart[i + 1] = adjStart[i] + deg[i];
      const cursor = new Int32Array(adjStart.subarray(0, N));
      const adjTo = new Uint16Array(totalDirected);
      const adjLanesFwd = new Uint8Array(totalDirected);
      const adjLanesRev = new Uint8Array(totalDirected);
      const adjFlags = new Uint8Array(totalDirected);

      off = linksOff;
      for (let i = 0; i < L; i++) {
        const a = dv.getUint16(off, true);
        const b = dv.getUint16(off + 2, true);
        const lanes = dv.getUint8(off + 4);
        const lFlags = dv.getUint8(off + 5);
        const lAB = (lanes >> 4) & 0xF;
        const lBA = lanes & 0xF;
        if (lAB > 0 && a < N && b < N) {
          const p = cursor[a]++;
          adjTo[p] = b;
          adjLanesFwd[p] = lAB;
          adjLanesRev[p] = lBA;
          adjFlags[p] = lFlags;
        }
        if (lBA > 0 && a < N && b < N) {
          const p = cursor[b]++;
          adjTo[p] = a;
          adjLanesFwd[p] = lBA;
          adjLanesRev[p] = lAB;
          adjFlags[p] = lFlags;
        }
        off += 6;
      }

      roadGraph.nodeCount = N;
      roadGraph.edgeCount = totalDirected;
      roadGraph.nx = nx;
      roadGraph.ny = ny;
      roadGraph.nz = nz;
      roadGraph.nFlags = nFlags;
      roadGraph.nDens = nDens;
      roadGraph.adjStart = adjStart;
      roadGraph.adjTo = adjTo;
      roadGraph.adjLanesFwd = adjLanesFwd;
      roadGraph.adjLanesRev = adjLanesRev;
      roadGraph.adjFlags = adjFlags;
      roadGraph.cells = cells;
      roadGraph.loaded = true;
      roadGraph.loading = false;
      try { window.dispatchEvent(new CustomEvent('brp-ls-roadgraph-ready')); } catch (_) {}
      return true;
    } catch (e) {
      roadGraph.loading = false;
      return false;
    }
  }

  function hasRoadGraph() {
    return roadGraph.loaded;
  }

  function buildGraphSegment(fromNode, toNode, lanesFwd, lanesRev, linkFlags, laneIdx) {
    const ax = roadGraph.nx[fromNode], ay = roadGraph.ny[fromNode], az = roadGraph.nz[fromNode];
    const bx = roadGraph.nx[toNode], by = roadGraph.ny[toNode], bz = roadGraph.nz[toNode];
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz) || 1;
    const fx = dx / len, fz = dz / len;
    // Direita do sentido A->B em Three.js (+Y cima): (-fz, fx)
    const rx = -fz, rz = fx;
    const isHighway = Boolean((roadGraph.nFlags[fromNode] & 1) || (roadGraph.nFlags[toNode] & 1));
    const isNarrow = Boolean(linkFlags & 16);
    const laneW = isNarrow ? 2.0 : (isHighway ? 3.45 : 2.85);
    const safeLanes = Math.max(1, lanesFwd || 1);
    const lIdx = Math.max(0, Math.min(safeLanes - 1, laneIdx || 0));
    let latOff = 0;
    if (lanesRev > 0) {
      // Via de mão dupla: linha central divide sentidos; faixa 0 = +0.5*laneW à direita, limitado para não subir na grama/meio-fio
      latOff = Math.min(isHighway ? 5.2 : 3.1, (lIdx + 0.5) * laneW);
    } else if (safeLanes > 1) {
      // Via de mão única multi-faixa: centrada no eixo
      latOff = Math.max(-4.5, Math.min(4.5, (lIdx - (safeLanes - 1) * 0.5) * laneW));
    }
    const segStartX = ax + rx * latOff;
    const segStartZ = az + rz * latOff;
    const segEndX = bx + rx * latOff;
    const segEndZ = bz + rz * latOff;
    return {
      lsMode: true,
      graphMode: true,
      fromNode,
      toNode,
      laneIdx: lIdx,
      lanesFwd: safeLanes,
      lanesRev: lanesRev || 0,
      linkFlags: linkFlags || 0,
      segStartX,
      segStartY: ay,
      segStartZ,
      segEndX,
      segEndY: by,
      segEndZ,
      segLen: len,
      yaw: Math.atan2(fx, fz),
      isHighway,
      toIsJunction: Boolean(roadGraph.nFlags[toNode] & 2)
    };
  }

  function queryRoadGraphNodesNear(px, pz, maxDist) {
    const res = [];
    if (!roadGraph.loaded) return res;
    const rCells = Math.ceil(maxDist / RG_CELL);
    const cx0 = Math.floor(px / RG_CELL);
    const cz0 = Math.floor(pz / RG_CELL);
    const maxSq = maxDist * maxDist;
    const nx = roadGraph.nx, nz = roadGraph.nz;
    for (let dz = -rCells; dz <= rCells; dz++) {
      for (let dx = -rCells; dx <= rCells; dx++) {
        const arr = roadGraph.cells.get(rgCellKey(cx0 + dx, cz0 + dz));
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const id = arr[i];
          const ddx = nx[id] - px, ddz = nz[id] - pz;
          if (ddx * ddx + ddz * ddz <= maxSq) res.push(id);
        }
      }
    }
    return res;
  }

  function pickGraphTrafficSpawn(px, pz, minDist = 18, maxDist = 74, refY = null, isHeavy = false) {
    if (!roadGraph.loaded) return null;
    const cands = queryRoadGraphNodesNear(px, pz, maxDist + 10);
    if (!cands.length) return null;
    const minSq = minDist * minDist;
    const maxSq = maxDist * maxDist;
    const nFlags = roadGraph.nFlags;
    const adjStart = roadGraph.adjStart;
    const adjTo = roadGraph.adjTo;
    const adjLanesFwd = roadGraph.adjLanesFwd;
    const adjLanesRev = roadGraph.adjLanesRev;
    const adjFlags = roadGraph.adjFlags;

    const tries = Math.min(48, cands.length * 2);
    for (let t = 0; t < tries; t++) {
      const a = cands[Math.floor(Math.random() * cands.length)];
      if (isHeavy && (nFlags[a] & 4)) continue;
      const eStart = adjStart[a], eEnd = adjStart[a + 1];
      if (eEnd <= eStart) continue;
      // Prefere ruas principais nas primeiras 26 tentativas
      if (t < 26 && (nFlags[a] & 8) && roadGraph.nDens[a] < 40) continue;
      if (Number.isFinite(refY) && Math.abs(roadGraph.ny[a] - refY) > 18.0 && t < 32) continue;

      const eIdx = eStart + Math.floor(Math.random() * (eEnd - eStart));
      const b = adjTo[eIdx];
      if (isHeavy && (nFlags[b] & 4)) continue;
      const lFwd = adjLanesFwd[eIdx];
      const lRev = adjLanesRev[eIdx];
      const lf = adjFlags[eIdx];
      const laneIdx = Math.floor(Math.random() * Math.max(1, lFwd));
      const seg = buildGraphSegment(a, b, lFwd, lRev, lf, laneIdx);
      const frac = 0.2 + Math.random() * 0.55;
      const sx = seg.segStartX + (seg.segEndX - seg.segStartX) * frac;
      const sz = seg.segStartZ + (seg.segEndZ - seg.segStartZ) * frac;
      const dSq = (sx - px) * (sx - px) + (sz - pz) * (sz - pz);
      if (dSq < minSq || dSq > maxSq) continue;
      const rawY = seg.segStartY + (seg.segEndY - seg.segStartY) * frac;
      const groundH = getWalkableGround(sx, sz, rawY + 1.5, 3.0);
      const sy = (groundH !== null && Math.abs(groundH - rawY) <= 2.6) ? groundH : rawY;
      // Garante que o ponto spawnado na faixa não colide com parede/mureta/canteiro
      const probe = { x: sx, y: sy, z: sz };
      if (resolveMapWallCollision(probe, 1.15, null, 0.45)) continue;
      seg.x = sx;
      seg.y = sy;
      seg.z = sz;
      seg.segProgress = seg.segLen * frac;
      return seg;
    }
    return null;
  }

  function pickNextGraphEdge(curNode, prevNode, curYaw, curLaneIdx = 0, isHeavy = false) {
    if (!roadGraph.loaded || curNode < 0 || curNode >= roadGraph.nodeCount) return null;
    const eStart = roadGraph.adjStart[curNode];
    const eEnd = roadGraph.adjStart[curNode + 1];
    if (eEnd <= eStart) return null;
    const fx = Math.sin(curYaw), fz = Math.cos(curYaw);
    const straight = [];
    const turns = [];
    const fallback = [];

    for (let e = eStart; e < eEnd; e++) {
      const nb = roadGraph.adjTo[e];
      if (isHeavy && (roadGraph.nFlags[nb] & 4)) continue;
      const dx = roadGraph.nx[nb] - roadGraph.nx[curNode];
      const dz = roadGraph.nz[nb] - roadGraph.nz[curNode];
      const len = Math.hypot(dx, dz);
      if (len < 0.4) continue;
      const dot = (dx / len) * fx + (dz / len) * fz;
      const item = {
        nb,
        lFwd: roadGraph.adjLanesFwd[e],
        lRev: roadGraph.adjLanesRev[e],
        lf: roadGraph.adjFlags[e],
        dot
      };
      if (nb === prevNode) {
        fallback.push(item);
      } else if (dot >= 0.78) {
        straight.push(item);
      } else if (dot >= -0.25) {
        turns.push(item);
      } else {
        fallback.push(item);
      }
    }

    let chosen = null;
    if (straight.length > 0 && (turns.length === 0 || Math.random() < 0.72)) {
      // Escolhe a continuação mais alinhada com a via atual
      straight.sort((a, b) => b.dot - a.dot);
      chosen = straight[0];
    } else if (turns.length > 0) {
      chosen = turns[Math.floor(Math.random() * turns.length)];
    } else if (straight.length > 0) {
      chosen = straight[0];
    } else if (fallback.length > 0) {
      chosen = fallback[0];
    }
    if (!chosen) return null;
    const nextLane = Math.min(Math.max(0, curLaneIdx || 0), Math.max(0, chosen.lFwd - 1));
    return buildGraphSegment(curNode, chosen.nb, chosen.lFwd, chosen.lRev, chosen.lf, nextLane);
  }

  function findNearestGraphEdge(wx, wz, refY, curYaw = 0, isHeavy = false) {
    if (!roadGraph.loaded) return null;
    const cands = queryRoadGraphNodesNear(wx, wz, 42.0);
    if (!cands.length) return null;
    const fx = Math.sin(curYaw), fz = Math.cos(curYaw);
    let bestSeg = null;
    let bestScore = Infinity;

    for (let i = 0; i < cands.length; i++) {
      const a = cands[i];
      if (isHeavy && (roadGraph.nFlags[a] & 4)) continue;
      if (Number.isFinite(refY) && Math.abs(roadGraph.ny[a] - refY) > 6.5) continue;
      const eStart = roadGraph.adjStart[a], eEnd = roadGraph.adjStart[a + 1];
      for (let e = eStart; e < eEnd; e++) {
        const b = roadGraph.adjTo[e];
        if (isHeavy && (roadGraph.nFlags[b] & 4)) continue;
        const lFwd = roadGraph.adjLanesFwd[e];
        const lRev = roadGraph.adjLanesRev[e];
        const lf = roadGraph.adjFlags[e];
        const seg = buildGraphSegment(a, b, lFwd, lRev, lf, 0);
        const sdx = seg.segEndX - seg.segStartX;
        const sdz = seg.segEndZ - seg.segStartZ;
        const lenSq = sdx * sdx + sdz * sdz;
        if (lenSq < 0.25) continue;
        const t = Math.max(0, Math.min(1, ((wx - seg.segStartX) * sdx + (wz - seg.segStartZ) * sdz) / lenSq));
        const px = seg.segStartX + sdx * t;
        const pz = seg.segStartZ + sdz * t;
        const dist = Math.hypot(wx - px, wz - pz);
        const dot = Math.sin(seg.yaw) * fx + Math.cos(seg.yaw) * fz;
        const score = dist + (1 - dot) * 4.0;
        if (score < bestScore) {
          bestScore = score;
          seg.segProgress = seg.segLen * t;
          seg.x = px;
          seg.z = pz;
          seg.y = seg.segStartY + (seg.segEndY - seg.segStartY) * t;
          bestSeg = seg;
        }
      }
    }
    return bestSeg;
  }

  function pickTrafficSpawn(px, pz, minDist = 20, maxDist = 72, refY = null, isHeavy = false) {
    // Prioridade absoluta: Grafo oficial de ruas/faixas do GTA V (paths.ipl -> BRG1)!
    if (roadGraph.loaded) {
      const gsp = pickGraphTrafficSpawn(px, pz, minDist, maxDist, refY, isHeavy);
      if (gsp) return gsp;
    }
    if (localGrid.cx > 1e8 || Math.hypot(px - localGrid.cx, pz - localGrid.cz) > 45) {
      rebuildLocalGrid(px, pz);
    }
    const halfSpan = Math.min(GRID_HALF - 6, maxDist);
    // Se o jogador estiver no topo de um prédio, usa o nível mais baixo do solo ao redor para spawnar carros na rua, nunca no telhado!
    const pxIdx = Math.floor((px - localGrid.minX) / GRID_STEP);
    const pzIdx = Math.floor((pz - localGrid.minZ) / GRID_STEP);
    let streetBaseY = getLowestCellLayer(pxIdx, pzIdx);
    const ring = Math.max(4, Math.round(16 / GRID_STEP));
    for (const [ox, oz] of [[ring, 0], [-ring, 0], [0, ring], [0, -ring]]) {
      const ly = getLowestCellLayer(pxIdx + ox, pzIdx + oz);
      if (ly !== null && (streetBaseY === null || ly < streetBaseY)) streetBaseY = ly;
    }
    const baseY = (streetBaseY !== null && (!Number.isFinite(refY) || (refY - streetBaseY) > 4.0))
      ? streetBaseY
      : (Number.isFinite(refY) ? refY : (sampleGrid(px, pz, null, 3.0) ?? null));
    // Testa eixos cardinais primeiro e faz fallback para diagonais (±45°/±135°) em avenidas inclinadas de Los Santos!
    const cardinalYaws = [0, Math.PI * 0.5, Math.PI, -Math.PI * 0.5];
    const diagonalYaws = [Math.PI * 0.25, Math.PI * 0.75, -Math.PI * 0.25, -Math.PI * 0.75];
    for (let t = 0; t < 44; t++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = Math.min(halfSpan, minDist + Math.random() * Math.max(8, halfSpan - minDist));
      const tx = px + Math.cos(ang) * dist;
      const tz = pz + Math.sin(ang) * dist;
      const h = isRoadSurface(tx, tz, baseY);
      if (h === null) continue;
      if (Number.isFinite(baseY) && Math.abs(h - baseY) > 16.0) continue;

      // Encontra o eixo mais longo da rua passando por (tx, tz)
      let bestYaw = null;
      let bestScore = 0;
      let bestCor = null;
      const startIdx = Math.floor(Math.random() * 4);
      for (let k = 0; k < 4; k++) {
        const yaw = cardinalYaws[(startIdx + k) % 4];
        const c = probeRoadCorridor(tx, tz, yaw, h);
        if (!c) continue;
        if (c.fwd >= 14 && c.width >= 5.2) {
          const score = c.fwd + (c.width >= 6 && c.width <= 32 ? 10 : 0);
          if (score > bestScore) {
            bestScore = score;
            bestYaw = yaw;
            bestCor = c;
          }
          if (score >= 34) break;
        }
      }
      if (bestScore < 26) {
        for (let k = 0; k < 4; k++) {
          const yaw = diagonalYaws[(startIdx + k) % 4];
          const c = probeRoadCorridor(tx, tz, yaw, h);
          if (!c) continue;
          if (c.fwd >= 15 && c.width >= 5.2) {
            const score = c.fwd + (c.width >= 6 && c.width <= 32 ? 8 : 0);
            if (score > bestScore) {
              bestScore = score;
              bestYaw = yaw;
              bestCor = c;
            }
          }
        }
      }
      if (bestYaw !== null) {
        // Desloca o spawn para a faixa da MÃO DIREITA da rua!
        const c = bestCor || probeRoadCorridor(tx, tz, bestYaw, h);
        let sx = tx, sz = tz, sy = h;
        if (c && c.width >= 5.5 && !c.isIntersection) {
          const targetRight = Math.min(2.6, Math.max(1.8, c.width * 0.26));
          const shiftRight = Math.max(-3.0, Math.min(3.0, c.right - targetRight));
          const rx = -Math.cos(bestYaw), rz = Math.sin(bestYaw);
          const candX = tx + rx * shiftRight;
          const candZ = tz + rz * shiftRight;
          const ch = isRoadPoseClear(candX, candZ, h, 0.90);
          if (ch !== null) { sx = candX; sz = candZ; sy = ch; }
        }
        if (isRoadPoseClear(sx, sz, sy, 0.85) === null) continue;
        return { x: sx, y: sy, z: sz, yaw: bestYaw };
      }
    }
    return null;
  }

  const LS_WORLD_BOUNDS = { minX: -4100, maxX: 4400, minZ: -8100, maxZ: 4100 };
  const LS_POIS = [
    // Casas / Interiores acessíveis
    { type: 'safehouse', x: -14.5, z: 1441.5, label: 'Casa Franklin (Forum Dr)' },
    { type: 'safehouse', x: 7.5, z: -536.0, label: 'Mansão Vinewood Hills' },
    { type: 'safehouse', x: -812.0, z: -179.0, label: 'Casa Michael (Rockford)' },
    { type: 'safehouse', x: 1972.0, z: -3816.0, label: 'Trailer Trevor' },
    // Delegacias
    { type: 'police_station', x: 428.0, z: 981.0, label: 'Delegacia LSPD' },
    { type: 'police_station', x: -1096.0, z: 814.0, label: 'Delegacia Vespucci' },
    { type: 'police_station', x: 1854.0, z: -3686.0, label: 'Delegacia Sandy Shores' },
    { type: 'police_station', x: -447.0, z: -6012.0, label: 'Delegacia Paleto Bay' },
    // Hospitais
    { type: 'hospital', x: 307.0, z: 595.0, label: 'Hospital Pillbox' },
    { type: 'hospital', x: 340.0, z: 1395.0, label: 'Hospital Central LS' },
    { type: 'hospital', x: -450.0, z: 340.0, label: 'Hospital Mount Zonah' },
    { type: 'hospital', x: 1839.0, z: -3672.0, label: 'Hospital Sandy Shores' },
    // Oficinas
    { type: 'workshop', x: -356.0, z: 134.0, label: 'LS Customs Centro' },
    { type: 'workshop', x: -1155.0, z: 2002.0, label: 'LS Customs Aeroporto' },
    { type: 'workshop', x: 731.0, z: 1088.0, label: 'LS Customs La Mesa' },
    { type: 'workshop', x: -205.0, z: 1313.0, label: "Benny's Oficina" },
    { type: 'workshop', x: 1175.0, z: -2640.0, label: 'LS Customs Harmony' },
    // Boates (Vanilla Unicorn removida)
    { type: 'nightclub', x: -564.0, z: -275.0, label: 'Boate Tequi-la-la' },
    { type: 'nightclub', x: -1388.0, z: 588.0, label: 'Bahama Mamas' },
    // Lojas (24/7, Armas, Roupas, Barbearia)
    { type: 'shop', x: 26.0, z: 1347.0, label: 'Loja 24/7 Strawberry' },
    { type: 'shop', x: 374.0, z: -326.0, label: 'Loja 24/7 Vinewood' },
    { type: 'shop', x: -707.0, z: 914.0, label: 'Loja 24/7 Vespucci' },
    { type: 'gunshop', x: 22.0, z: 1106.0, label: 'Loja de Armas' },
    { type: 'gunshop', x: 810.0, z: 2157.0, label: 'Loja de Armas Porto' },
    { type: 'clothes', x: -1193.0, z: 768.0, label: 'Loja de Roupas' },
    { type: 'clothes', x: -710.0, z: 152.0, label: 'Ponsonbys Roupas' },
    { type: 'barber', x: -32.0, z: 152.0, label: 'Barbearia' },
    // Bancos, Aeroporto, Cassino, Pier
    { type: 'atm', x: 235.0, z: -216.0, label: 'Banco Pacific' },
    { type: 'airport', x: -1037.0, z: 2738.0, label: 'Aeroporto LSIA' },
    { type: 'casino', x: 925.0, z: -47.0, label: 'Cassino Diamond' },
    { type: 'stadium', x: -1668.0, z: 1122.0, label: 'Pier Del Perro' }
  ];
  let lsMapCacheCanvas = null;
  let lsMapCacheVer = -1;
  let lsMapCacheLastBakeMs = 0;

  function getWorldBounds() {
    return LS_WORLD_BOUNDS;
  }

  function getPois() {
    return LS_POIS;
  }

  const _bakedMapTileKeys = new Set();
  const _mapBakeQueue = [];
  let _mapBakeActiveTask = null;

  function ensureMapCanvasAllocated() {
    if (!lsMapCacheCanvas) {
      lsMapCacheCanvas = document.createElement('canvas');
      lsMapCacheCanvas.width = 1024;
      lsMapCacheCanvas.height = 1440;
    }
    return lsMapCacheCanvas;
  }

  function enqueueMapCanvasTiles() {
    for (const entry of state.loadedTiles.values()) {
      if (!entry.group || entry.empty) continue;
      if (entry.level !== 'slod2' && entry.level !== 'slod1') continue;
      if (_bakedMapTileKeys.has(entry.tile.key)) continue;
      _bakedMapTileKeys.add(entry.tile.key);
      for (const mesh of entry.meshes) {
        const geo = mesh.geometry;
        if (!geo || !geo.attributes || !geo.attributes.position) continue;
        const posArr = geo.attributes.position.array;
        const iArr = geo.index ? geo.index.array : null;
        const triCount = iArr ? (iArr.length / 3) : (geo.attributes.position.count / 3);
        if (triCount <= 0) continue;
        const m = mesh.matrixWorld.elements;
        if (entry.level === 'slod2') {
          _mapBakeQueue.push({ level: 'slod2', roadsOnly: false, m, posArr, iArr, cursor: 0, end: triCount });
        } else {
          _mapBakeQueue.push({ level: 'slod1', roadsOnly: false, m, posArr, iArr, cursor: 0, end: triCount });
          _mapBakeQueue.push({ level: 'slod1', roadsOnly: true, m, posArr, iArr, cursor: 0, end: triCount });
        }
      }
    }
  }

  function stepFullMapCanvasBake(budgetMs = 1.4) {
    if (!_mapBakeActiveTask && _mapBakeQueue.length === 0) return;
    const canvas = ensureMapCanvasAllocated();
    const ctx = canvas.getContext('2d');
    const cw = canvas.width, ch = canvas.height;
    const wSpan = LS_WORLD_BOUNDS.maxX - LS_WORLD_BOUNDS.minX;
    const zSpan = LS_WORLD_BOUNDS.maxZ - LS_WORLD_BOUNDS.minZ;
    const sx = cw / wSpan, sz = ch / zSpan;
    const offX = -LS_WORLD_BOUNDS.minX * sx;
    const offZ = -LS_WORLD_BOUNDS.minZ * sz;
    const t0 = budgetMs > 0 ? performance.now() : 0;
    const SLICE = 160;

    while (_mapBakeActiveTask || _mapBakeQueue.length > 0) {
      if (!_mapBakeActiveTask) _mapBakeActiveTask = _mapBakeQueue.shift();
      const task = _mapBakeActiveTask;
      const { m, posArr, iArr, level, roadsOnly } = task;
      const m0 = m[0], m1 = m[1], m2 = m[2], m4 = m[4], m5 = m[5], m6 = m[6];
      const m8 = m[8], m9 = m[9], m10 = m[10], m12 = m[12], m13 = m[13], m14 = m[14];
      const limit = Math.min(task.end, task.cursor + SLICE);
      let lastStyle = '';

      for (let t = task.cursor; t < limit; t++) {
        const i0 = (iArr ? iArr[t * 3] : t * 3) * 3;
        const i1 = (iArr ? iArr[t * 3 + 1] : t * 3 + 1) * 3;
        const i2 = (iArr ? iArr[t * 3 + 2] : t * 3 + 2) * 3;
        const ax = m0 * posArr[i0] + m4 * posArr[i0 + 1] + m8 * posArr[i0 + 2] + m12;
        const ay = m1 * posArr[i0] + m5 * posArr[i0 + 1] + m9 * posArr[i0 + 2] + m13;
        const az = m2 * posArr[i0] + m6 * posArr[i0 + 1] + m10 * posArr[i0 + 2] + m14;
        const bx = m0 * posArr[i1] + m4 * posArr[i1 + 1] + m8 * posArr[i1 + 2] + m12;
        const by = m1 * posArr[i1] + m5 * posArr[i1 + 1] + m9 * posArr[i1 + 2] + m13;
        const bz = m2 * posArr[i1] + m6 * posArr[i1 + 1] + m10 * posArr[i1 + 2] + m14;
        const cx = m0 * posArr[i2] + m4 * posArr[i2 + 1] + m8 * posArr[i2 + 2] + m12;
        const cy = m1 * posArr[i2] + m5 * posArr[i2 + 1] + m9 * posArr[i2 + 2] + m13;
        const cz = m2 * posArr[i2] + m6 * posArr[i2 + 1] + m10 * posArr[i2 + 2] + m14;
        const avgY = (ay + by + cy) * 0.3333333;
        if (avgY < 0.15) continue;

        const px0 = ax * sx + offX, py0 = az * sz + offZ;
        const px1 = bx * sx + offX, py1 = bz * sz + offZ;
        const px2 = cx * sx + offX, py2 = cz * sz + offZ;
        // Descarta triângulos sub-pixel invisíveis no canvas 1024x1440 (ganho enorme de velocidade!)
        const area2 = Math.abs((px1 - px0) * (py2 - py0) - (px2 - px0) * (py1 - py0));
        if (area2 < 0.35) continue;

        let style;
        if (level === 'slod2') {
          style = avgY < 3.2 ? '#786d52' : (avgY < 48 ? '#2b3642' : '#2c3d32');
        } else {
          const ux = bx - ax, uy = by - ay, uz = bz - az;
          const vx = cx - ax, vy = cy - ay, vz = cz - az;
          const ny = uz * vx - ux * vz;
          const nx = uy * vz - uz * vy;
          const nz = ux * vy - uy * vx;
          const nLenSq = nx * nx + ny * ny + nz * nz;
          if (nLenSq < 1e-8) continue;
          const slopeSq = (ny * ny) / nLenSq;
          const isFlat = slopeSq >= 0.94 && avgY < 62;
          if (roadsOnly !== isFlat) continue;
          style = roadsOnly
            ? (avgY < 3.0 ? '#968868' : '#6b788a')
            : (slopeSq < 0.40 ? '#18222e' : (avgY < 4.0 ? '#786d52' : '#314237'));
        }
        if (style !== lastStyle) {
          ctx.fillStyle = style;
          lastStyle = style;
        }
        ctx.beginPath();
        ctx.moveTo(px0, py0);
        ctx.lineTo(px1, py1);
        ctx.lineTo(px2, py2);
        ctx.closePath();
        ctx.fill();
      }

      task.cursor = limit;
      if (task.cursor >= task.end) _mapBakeActiveTask = null;
      if (budgetMs > 0 && (performance.now() - t0) >= budgetMs) break;
    }
  }

  function ensureFullMapCanvas(flushNow = false) {
    const canvas = ensureMapCanvasAllocated();
    enqueueMapCanvasTiles();
    if (flushNow) {
      stepFullMapCanvasBake(12.0);
    }
    return canvas;
  }

  // =========================================================================
  // MAPA DE SATÉLITE REAL ORTOGRÁFICO DE LOS SANTOS (WebGL Top-Down HD)
  // Renderiza os próprios chunks 3D reais de Los Santos (SLOD2 + SLOD1) vistos de cima!
  // =========================================================================
  const _realSat = {
    scene: null,
    cam: null,
    fullRT: null,
    fullCanvas: null,
    fullBuf: null,
    fullTileCount: -1,
    fullLastMs: 0,
    localRT: null,
    localCanvas: null,
    localBuf: null,
    localCx: 1e9,
    localCz: 1e9,
    localHalf: 180,
    localTileVer: -1,
    localLastMs: 0
  };

  function _ensureRealSatSetup() {
    if (_realSat.scene || typeof THREE === 'undefined') return;
    _realSat.scene = new THREE.Scene();
    _realSat.scene.add(new THREE.AmbientLight(0xffffff, 1.35));
    const dl = new THREE.DirectionalLight(0xfff6e5, 0.85);
    dl.position.set(1800, 3200, 1200);
    _realSat.scene.add(dl);
    _realSat.cam = new THREE.OrthographicCamera(-100, 100, 100, -100, 10, 3200);
    _realSat.cam.up.set(0, 0, -1); // Norte (-Z) para cima!
  }

  function _renderOrthoToCanvas(cx, cz, halfW, halfH, rtKey, canvasKey, bufKey, sizePx) {
    const r = state.renderer;
    const root = state.rootGroup;
    if (!r || !root || !root.parent || typeof THREE === 'undefined') return null;
    _ensureRealSatSetup();
    if (!_realSat.scene || !_realSat.cam) return null;

    if (!_realSat[rtKey]) {
      _realSat[rtKey] = new THREE.WebGLRenderTarget(sizePx, sizePx, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        depthBuffer: true,
        stencilBuffer: false
      });
      _realSat[bufKey] = new Uint8Array(sizePx * sizePx * 4);
      const c = document.createElement('canvas');
      c.width = sizePx;
      c.height = sizePx;
      _realSat[canvasKey] = c;
    }

    const rt = _realSat[rtKey];
    const buf = _realSat[bufKey];
    const canvas = _realSat[canvasKey];
    const cam = _realSat.cam;
    cam.left = -halfW;
    cam.right = halfW;
    cam.top = halfH;
    cam.bottom = -halfH;
    cam.position.set(cx, 1500, cz);
    cam.lookAt(cx, 0, cz);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();

    const prevParent = root.parent;
    const prevVis = root.visible;
    const prevPosX = root.position.x, prevPosY = root.position.y, prevPosZ = root.position.z;
    const prevRT = r.getRenderTarget();
    const prevShadow = r.shadowMap ? r.shadowMap.enabled : false;
    const prevAutoClear = r.autoClear;
    const prevClearCol = new THREE.Color();
    r.getClearColor(prevClearCol);
    const prevClearAlpha = r.getClearAlpha();

    try {
      root.position.set(0, 0, 0);
      root.visible = true;
      _realSat.scene.add(root);
      if (r.shadowMap) r.shadowMap.enabled = false;
      r.autoClear = true;
      r.setClearColor(0x0b2a4a, 1);
      r.setRenderTarget(rt);
      r.clear(true, true, false);
      r.render(_realSat.scene, cam);
      r.readRenderTargetPixels(rt, 0, 0, sizePx, sizePx, buf);
    } catch (_) {
      return null;
    } finally {
      prevParent.add(root);
      root.position.set(prevPosX, prevPosY, prevPosZ);
      root.visible = prevVis;
      r.setRenderTarget(prevRT);
      if (r.shadowMap) r.shadowMap.enabled = prevShadow;
      r.autoClear = prevAutoClear;
      r.setClearColor(prevClearCol, prevClearAlpha);
    }

    const c2d = canvas.getContext('2d');
    const imgData = c2d.createImageData(sizePx, sizePx);
    const dst = imgData.data;
    const rowBytes = sizePx * 4;
    // Inverte eixo Y (WebGL bottom-up -> Canvas 2D top-down)
    for (let y = 0; y < sizePx; y++) {
      const srcOff = (sizePx - 1 - y) * rowBytes;
      dst.set(buf.subarray(srcOff, srcOff + rowBytes), y * rowBytes);
    }
    c2d.putImageData(imgData, 0, 0);
    return canvas;
  }

  function ensureRealFullSatelliteCanvas() {
    let loadedCount = 0;
    for (const entry of state.loadedTiles.values()) {
      if (entry && entry.group && !entry.empty) loadedCount++;
    }
    if (loadedCount === 0) return null;
    const now = performance.now();
    if (!_realSat.fullCanvas || (loadedCount > _realSat.fullTileCount && (now - _realSat.fullLastMs) > 2500)) {
      const cx = (LS_WORLD_BOUNDS.minX + LS_WORLD_BOUNDS.maxX) * 0.5;
      const cz = (LS_WORLD_BOUNDS.minZ + LS_WORLD_BOUNDS.maxZ) * 0.5;
      const halfW = (LS_WORLD_BOUNDS.maxX - LS_WORLD_BOUNDS.minX) * 0.5;
      const halfH = (LS_WORLD_BOUNDS.maxZ - LS_WORLD_BOUNDS.minZ) * 0.5;
      const res = _renderOrthoToCanvas(cx, cz, halfW, halfH, 'fullRT', 'fullCanvas', 'fullBuf', 1024);
      if (res) {
        _realSat.fullTileCount = loadedCount;
        _realSat.fullLastMs = now;
      }
    }
    return _realSat.fullCanvas;
  }

  function ensureRealLocalSatelliteCanvas(pX, pZ) {
    let slod1Loaded = 0;
    for (const entry of state.loadedTiles.values()) {
      if (entry && entry.level === 'slod1' && entry.group && !entry.empty) slod1Loaded++;
    }
    if (slod1Loaded === 0) return null;
    const now = performance.now();
    const moved = Math.hypot(pX - _realSat.localCx, pZ - _realSat.localCz);
    const needUpdate = !_realSat.localCanvas || moved > 24 || (slod1Loaded !== _realSat.localTileVer && (now - _realSat.localLastMs) > 1200);
    if (needUpdate && (now - _realSat.localLastMs) > 280) {
      const res = _renderOrthoToCanvas(pX, pZ, _realSat.localHalf, _realSat.localHalf, 'localRT', 'localCanvas', 'localBuf', 256);
      if (res) {
        _realSat.localCx = pX;
        _realSat.localCz = pZ;
        _realSat.localTileVer = slod1Loaded;
        _realSat.localLastMs = now;
      }
    }
    return _realSat.localCanvas;
  }

  function drawFullMapBackground(ctx, offX, offY, mapW, mapH, zoom = 1.0, viewWorldBox = null) {
    const realSatC = ensureRealFullSatelliteCanvas();
    if (realSatC) {
      ctx.drawImage(realSatC, offX, offY, mapW, mapH);
      return;
    }
    const c = ensureFullMapCanvas(true);
    ctx.drawImage(c, offX, offY, mapW, mapH);

    // Em zoom alto (>= 6x), renderiza vetorialmente os triângulos reais de SLOD1 dentro da janela visível (nitidez total até 90x!)
    if (zoom >= 6.0 && viewWorldBox) {
      const wSpan = LS_WORLD_BOUNDS.maxX - LS_WORLD_BOUNDS.minX;
      const zSpan = LS_WORLD_BOUNDS.maxZ - LS_WORLD_BOUNDS.minZ;
      const toFX = (wx) => offX + ((wx - LS_WORLD_BOUNDS.minX) / wSpan) * mapW;
      const toFY = (wz) => offY + ((wz - LS_WORLD_BOUNDS.minZ) / zSpan) * mapH;
      const vMinX = viewWorldBox.minX, vMaxX = viewWorldBox.maxX;
      const vMinZ = viewWorldBox.minZ, vMaxZ = viewWorldBox.maxZ;

      for (const passRoads of [false, true]) {
        ctx.fillStyle = passRoads ? '#6c7a8e' : '#1b2634';
        ctx.beginPath();
        for (const entry of state.loadedTiles.values()) {
          if (entry.level !== 'slod1' || !entry.group || entry.empty) continue;
          const t = entry.tile;
          if (t.maxX < vMinX || t.minX > vMaxX || t.maxZ < vMinZ || t.minZ > vMaxZ) continue;
          for (const mesh of entry.meshes) {
            const geo = mesh.geometry;
            if (!geo || !geo.attributes || !geo.attributes.position) continue;
            const m = mesh.matrixWorld.elements;
            const m0 = m[0], m1 = m[1], m2 = m[2], m4 = m[4], m5 = m[5], m6 = m[6];
            const m8 = m[8], m9 = m[9], m10 = m[10], m12 = m[12], m13 = m[13], m14 = m[14];
            const posArr = geo.attributes.position.array;
            const iArr = geo.index ? geo.index.array : null;
            const triCount = iArr ? (iArr.length / 3) : (geo.attributes.position.count / 3);
            for (let tri = 0; tri < triCount; tri++) {
              const i0 = (iArr ? iArr[tri * 3] : tri * 3) * 3;
              const i1 = (iArr ? iArr[tri * 3 + 1] : tri * 3 + 1) * 3;
              const i2 = (iArr ? iArr[tri * 3 + 2] : tri * 3 + 2) * 3;
              const ax = m0 * posArr[i0] + m4 * posArr[i0 + 1] + m8 * posArr[i0 + 2] + m12;
              const bx = m0 * posArr[i1] + m4 * posArr[i1 + 1] + m8 * posArr[i1 + 2] + m12;
              const cx = m0 * posArr[i2] + m4 * posArr[i2 + 1] + m8 * posArr[i2 + 2] + m12;
              if ((ax < vMinX && bx < vMinX && cx < vMinX) || (ax > vMaxX && bx > vMaxX && cx > vMaxX)) continue;
              const az = m2 * posArr[i0] + m6 * posArr[i0 + 1] + m10 * posArr[i0 + 2] + m14;
              const bz = m2 * posArr[i1] + m6 * posArr[i1 + 1] + m10 * posArr[i1 + 2] + m14;
              const cz = m2 * posArr[i2] + m6 * posArr[i2 + 1] + m10 * posArr[i2 + 2] + m14;
              if ((az < vMinZ && bz < vMinZ && cz < vMinZ) || (az > vMaxZ && bz > vMaxZ && cz > vMaxZ)) continue;
              const ay = m1 * posArr[i0] + m5 * posArr[i0 + 1] + m9 * posArr[i0 + 2] + m13;
              const by = m1 * posArr[i1] + m5 * posArr[i1 + 1] + m9 * posArr[i1 + 2] + m13;
              const cy = m1 * posArr[i2] + m5 * posArr[i2 + 1] + m9 * posArr[i2 + 2] + m13;
              if ((ay + by + cy) < 0.45) continue;
              const ux = bx - ax, uy = by - ay, uz = bz - az;
              const vx = cx - ax, vy = cy - ay, vz = cz - az;
              const ny = uz * vx - ux * vz;
              const nx = uy * vz - uz * vy;
              const nz = ux * vy - uy * vx;
              const nLenSq = nx * nx + ny * ny + nz * nz;
              if (nLenSq < 1e-8) continue;
              const isFlat = ((ny * ny) / nLenSq) >= 0.94 && (ay + by + cy) < 186;
              if (passRoads !== isFlat) continue;
              ctx.moveTo(toFX(ax), toFY(az));
              ctx.lineTo(toFX(bx), toFY(bz));
              ctx.lineTo(toFX(cx), toFY(cz));
            }
          }
        }
        ctx.fill();
      }
    }

    if (localGridCanvas && localGrid.cx < 1e8) {
      const wSpan = LS_WORLD_BOUNDS.maxX - LS_WORLD_BOUNDS.minX;
      const zSpan = LS_WORLD_BOUNDS.maxZ - LS_WORLD_BOUNDS.minZ;
      const gridWorldSize = GRID_N * GRID_STEP;
      const gx = offX + ((localGrid.minX - LS_WORLD_BOUNDS.minX) / wSpan) * mapW;
      const gy = offY + ((localGrid.minZ - LS_WORLD_BOUNDS.minZ) / zSpan) * mapH;
      const gw = (gridWorldSize / wSpan) * mapW;
      const gh = (gridWorldSize / zSpan) * mapH;
      ctx.save();
      ctx.globalAlpha = 0.72;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(localGridCanvas, gx, gy, gw, gh);
      ctx.restore();
    }
  }

  function drawMinimapBackground(ctx, pX, pZ, scale, R, camYaw) {
    const fullC = ensureRealFullSatelliteCanvas() || ensureFullMapCanvas();
    const wSpan = LS_WORLD_BOUNDS.maxX - LS_WORLD_BOUNDS.minX;
    const zSpan = LS_WORLD_BOUNDS.maxZ - LS_WORLD_BOUNDS.minZ;
    const pxPerMeter = fullC.width / wSpan;
    const drawScale = scale / pxPerMeter;
    const pImgX = ((pX - LS_WORLD_BOUNDS.minX) / wSpan) * fullC.width;
    const pImgY = ((pZ - LS_WORLD_BOUNDS.minZ) / zSpan) * fullC.height;

    ctx.save();
    ctx.translate(R, R);
    ctx.rotate(camYaw);
    ctx.scale(drawScale, drawScale);
    ctx.drawImage(fullC, -pImgX, -pImgY);
    ctx.restore();

    // Camada HD real vista de cima (360m x 360m dos prédios, ruas e texturas reais de Los Santos!)
    const localSat = ensureRealLocalSatelliteCanvas(pX, pZ);
    if (localSat && _realSat.localCx < 1e8) {
      const worldSpan = _realSat.localHalf * 2;
      const drawW = worldSpan * scale;
      const dx = (_realSat.localCx - _realSat.localHalf - pX) * scale;
      const dy = (_realSat.localCz - _realSat.localHalf - pZ) * scale;
      ctx.save();
      ctx.translate(R, R);
      ctx.rotate(camYaw);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(localSat, dx, dy, drawW, drawW);
      ctx.restore();
    } else if (localGridCanvas && localGrid.cx < 1e8) {
      const gridWorldSize = GRID_N * GRID_STEP;
      const drawW = gridWorldSize * scale;
      const dx = (localGrid.minX - pX) * scale;
      const dy = (localGrid.minZ - pZ) * scale;
      ctx.save();
      ctx.translate(R, R);
      ctx.rotate(camYaw);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(localGridCanvas, dx, dy, drawW, drawW);
      ctx.restore();
    }
  }

  // --- Roteador GPS Multi-Camada A* para Los Santos (distingue ruas, pontes/viadutos e túneis) ---
  const NAV_STEP = 32;
  const NAV_W = Math.ceil((LS_WORLD_BOUNDS.maxX - LS_WORLD_BOUNDS.minX) / NAV_STEP);
  const NAV_H = Math.ceil((LS_WORLD_BOUNDS.maxZ - LS_WORLD_BOUNDS.minZ) / NAV_STEP);
  const NAV_LAYERS = 4;
  let navGraph = null;
  let navGraphVer = -1;

  function ensureNavGraph() {
    let slod1Count = 0;
    for (const entry of state.loadedTiles.values()) {
      if (entry.level === 'slod1' && entry.group && !entry.empty) slod1Count++;
    }
    if (navGraph && navGraphVer === slod1Count && slod1Count > 0) return navGraph;

    const totalCells = NAV_W * NAV_H;
    const heights = new Float32Array(totalCells * NAV_LAYERS).fill(-9999);
    const slopes = new Uint8Array(totalCells * NAV_LAYERS); // 1 = plano/via, 0 = inclinado
    const counts = new Uint8Array(totalCells);

    const addNavSample = (cx, cz, hy, isFlat) => {
      if (cx < 0 || cx >= NAV_W || cz < 0 || cz >= NAV_H) return;
      const cIdx = cz * NAV_W + cx;
      const cnt = counts[cIdx];
      const base = cIdx * NAV_LAYERS;
      for (let i = 0; i < cnt; i++) {
        if (Math.abs(heights[base + i] - hy) < 3.2) {
          if (isFlat && !slopes[base + i]) {
            heights[base + i] = hy;
            slopes[base + i] = 1;
          }
          return;
        }
      }
      if (cnt < NAV_LAYERS) {
        heights[base + cnt] = hy;
        slopes[base + cnt] = isFlat ? 1 : 0;
        counts[cIdx] = cnt + 1;
      }
    };

    for (const entry of state.loadedTiles.values()) {
      if (entry.level !== 'slod1' || !entry.group || entry.empty) continue;
      for (const mesh of entry.meshes) {
        const geo = mesh.geometry;
        if (!geo || !geo.attributes || !geo.attributes.position) continue;
        const m = mesh.matrixWorld.elements;
        const m0 = m[0], m1 = m[1], m2 = m[2], m4 = m[4], m5 = m[5], m6 = m[6];
        const m8 = m[8], m9 = m[9], m10 = m[10], m12 = m[12], m13 = m[13], m14 = m[14];
        const posArr = geo.attributes.position.array;
        const iArr = geo.index ? geo.index.array : null;
        const triCount = iArr ? (iArr.length / 3) : (geo.attributes.position.count / 3);
        for (let t = 0; t < triCount; t += 2) {
          const i0 = (iArr ? iArr[t * 3] : t * 3) * 3;
          const i1 = (iArr ? iArr[t * 3 + 1] : t * 3 + 1) * 3;
          const i2 = (iArr ? iArr[t * 3 + 2] : t * 3 + 2) * 3;
          const ax = m0 * posArr[i0] + m4 * posArr[i0 + 1] + m8 * posArr[i0 + 2] + m12;
          const ay = m1 * posArr[i0] + m5 * posArr[i0 + 1] + m9 * posArr[i0 + 2] + m13;
          const az = m2 * posArr[i0] + m6 * posArr[i0 + 1] + m10 * posArr[i0 + 2] + m14;
          const bx = m0 * posArr[i1] + m4 * posArr[i1 + 1] + m8 * posArr[i1 + 2] + m12;
          const by = m1 * posArr[i1] + m5 * posArr[i1 + 1] + m9 * posArr[i1 + 2] + m13;
          const bz = m2 * posArr[i1] + m6 * posArr[i1 + 1] + m10 * posArr[i1 + 2] + m14;
          const cx = m0 * posArr[i2] + m4 * posArr[i2 + 1] + m8 * posArr[i2 + 2] + m12;
          const cy = m1 * posArr[i2] + m5 * posArr[i2 + 1] + m9 * posArr[i2 + 2] + m13;
          const cz = m2 * posArr[i2] + m6 * posArr[i2 + 1] + m10 * posArr[i2 + 2] + m14;

          const ux = bx - ax, uy = by - ay, uz = bz - az;
          const vx = cx - ax, vy = cy - ay, vz = cz - az;
          const ny = uz * vx - ux * vz;
          const nx = uy * vz - uz * vy;
          const nz = ux * vy - uy * vx;
          const nLenSq = nx * nx + ny * ny + nz * nz;
          if (nLenSq < 1e-6) continue;
          const slopeSq = (ny * ny) / nLenSq;
          if (slopeSq < 0.72) continue; // apenas superfícies trafegáveis (< 32°)
          const avgY = (ay + by + cy) / 3;
          if (avgY < 0.25) continue;
          const mx = (ax + bx + cx) / 3;
          const mz = (az + bz + cz) / 3;
          const gx = Math.floor((mx - LS_WORLD_BOUNDS.minX) / NAV_STEP);
          const gz = Math.floor((mz - LS_WORLD_BOUNDS.minZ) / NAV_STEP);
          addNavSample(gx, gz, avgY, slopeSq >= 0.90);
        }
      }
    }

    navGraph = { heights, slopes, counts };
    navGraphVer = slod1Count;
    return navGraph;
  }

  function snapToNavNode(ng, wx, wz, refY) {
    const gx0 = Math.max(0, Math.min(NAV_W - 1, Math.floor((wx - LS_WORLD_BOUNDS.minX) / NAV_STEP)));
    const gz0 = Math.max(0, Math.min(NAV_H - 1, Math.floor((wz - LS_WORLD_BOUNDS.minZ) / NAV_STEP)));
    let bestNode = -1;
    let bestScore = 1e9;
    for (let r = 0; r <= 6; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (r > 0 && Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
          const gx = gx0 + dx, gz = gz0 + dz;
          if (gx < 0 || gx >= NAV_W || gz < 0 || gz >= NAV_H) continue;
          const cIdx = gz * NAV_W + gx;
          const cnt = ng.counts[cIdx];
          if (cnt === 0) continue;
          const base = cIdx * NAV_LAYERS;
          for (let l = 0; l < cnt; l++) {
            const hy = ng.heights[base + l];
            const yPen = Number.isFinite(refY) ? Math.abs(hy - refY) * 2.5 : 0;
            const dPen = (dx * dx + dz * dz) * 10 + (ng.slopes[base + l] ? 0 : 12);
            const sc = dPen + yPen;
            if (sc < bestScore) {
              bestScore = sc;
              bestNode = base + l;
            }
          }
        }
      }
      if (bestNode >= 0 && r >= 1) break;
    }
    return bestNode;
  }

  function computeGpsRoute(startX, startZ, endX, endZ, startY = null) {
    const ng = ensureNavGraph();
    if (!ng) return [{ x: startX, z: startZ }, { x: endX, z: endZ }];
    const startNode = snapToNavNode(ng, startX, startZ, startY);
    const endNode = snapToNavNode(ng, endX, endZ, null);
    if (startNode < 0 || endNode < 0 || startNode === endNode) {
      return [{ x: startX, z: startZ }, { x: endX, z: endZ }];
    }

    const totalNodes = NAV_W * NAV_H * NAV_LAYERS;
    const gScore = new Float32Array(totalNodes).fill(1e9);
    const prev = new Int32Array(totalNodes).fill(-1);
    const closed = new Uint8Array(totalNodes);

    const endCell = Math.floor(endNode / NAV_LAYERS);
    const endGx = endCell % NAV_W;
    const endGz = Math.floor(endCell / NAV_W);

    gScore[startNode] = 0;
    const startCell = Math.floor(startNode / NAV_LAYERS);
    const startGx = startCell % NAV_W;
    const startGz = Math.floor(startCell / NAV_W);
    const heapN = [startNode];
    const heapF = [Math.hypot(endGx - startGx, endGz - startGz)];

    const pushH = (node, f) => {
      heapN.push(node); heapF.push(f);
      let i = heapN.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heapF[p] <= heapF[i]) break;
        [heapN[p], heapN[i]] = [heapN[i], heapN[p]];
        [heapF[p], heapF[i]] = [heapF[i], heapF[p]];
        i = p;
      }
    };
    const popH = () => {
      const top = heapN[0];
      const ln = heapN.pop();
      const lf = heapF.pop();
      if (heapN.length > 0) {
        heapN[0] = ln; heapF[0] = lf;
        let i = 0, n = heapN.length;
        while (true) {
          let l = i * 2 + 1, r = l + 1, s = i;
          if (l < n && heapF[l] < heapF[s]) s = l;
          if (r < n && heapF[r] < heapF[s]) s = r;
          if (s === i) break;
          [heapN[i], heapN[s]] = [heapN[s], heapN[i]];
          [heapF[i], heapF[s]] = [heapF[s], heapF[i]];
          i = s;
        }
      }
      return top;
    };

    const dirs = [
      [1, 0, 1.0], [-1, 0, 1.0], [0, 1, 1.0], [0, -1, 1.0],
      [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]
    ];
    let found = false;
    let iters = 0;
    while (heapN.length > 0 && iters < 24000) {
      iters++;
      const cur = popH();
      if (cur === endNode || Math.floor(cur / NAV_LAYERS) === endCell) {
        found = true;
        // Se chegou na mesma célula por outra camada válida próxima, usa cur como final
        var finalNode = cur;
        break;
      }
      if (closed[cur]) continue;
      closed[cur] = 1;

      const curCell = Math.floor(cur / NAV_LAYERS);
      const curGx = curCell % NAV_W;
      const curGz = Math.floor(curCell / NAV_W);
      const curY = ng.heights[cur];
      const curG = gScore[cur];

      for (let d = 0; d < 8; d++) {
        const nx = curGx + dirs[d][0];
        const nz = curGz + dirs[d][1];
        if (nx < 0 || nx >= NAV_W || nz < 0 || nz >= NAV_H) continue;
        const nCell = nz * NAV_W + nx;
        const nCnt = ng.counts[nCell];
        if (nCnt === 0) continue;
        const nBase = nCell * NAV_LAYERS;

        // Escolhe apenas a camada contínua (separa pontes/viadutos/túneis da rua embaixo/cima!)
        let bestL = -1;
        let bestDy = 1e9;
        for (let l = 0; l < nCnt; l++) {
          const dy = Math.abs(ng.heights[nBase + l] - curY);
          if (dy <= 4.5 && dy < bestDy) {
            bestDy = dy;
            bestL = l;
          }
        }
        if (bestL < 0) continue;

        const nxt = nBase + bestL;
        if (closed[nxt]) continue;
        const slopePen = ng.slopes[nxt] ? 0 : 0.85;
        const stepCost = dirs[d][2] + bestDy * 0.15 + slopePen;
        const candG = curG + stepCost;
        if (candG < gScore[nxt]) {
          gScore[nxt] = candG;
          prev[nxt] = cur;
          const h = Math.hypot(endGx - nx, endGz - nz);
          pushH(nxt, candG + h);
        }
      }
    }

    if (!found) {
      return [{ x: startX, z: startZ }, { x: endX, z: endZ }];
    }

    const rawWps = [];
    let c = finalNode;
    while (c >= 0) {
      const cell = Math.floor(c / NAV_LAYERS);
      const gx = cell % NAV_W;
      const gz = Math.floor(cell / NAV_W);
      rawWps.push({
        x: LS_WORLD_BOUNDS.minX + (gx + 0.5) * NAV_STEP,
        z: LS_WORLD_BOUNDS.minZ + (gz + 0.5) * NAV_STEP
      });
      c = prev[c];
    }
    rawWps.reverse();

    // Suaviza pontos intermediários mantendo curvas e transições de ponte/túnel
    const wps = [{ x: startX, z: startZ }];
    for (let i = 1; i < rawWps.length - 1; i += 2) {
      wps.push(rawWps[i]);
    }
    wps.push({ x: endX, z: endZ });
    return wps;
  }

  function isOutsideIsland(x, z) {
    return x < -4300 || x > 5300 || z < -8500 || z > 4900;
  }

  const LS_INTERIOR_PORTALS = [
    { name: 'Casa Franklin', out: { x: -14, y: 29.65, z: 1446 }, in: { x: -15, y: 30.10, z: 1442 }, customInterior: 'franklin' },
    { name: 'Casa Michael', out: { x: -820, y: 70.63, z: -178 }, in: { x: -816, y: 71.23, z: -178 } },
    { name: 'Trailer Trevor', out: { x: 1972, y: 31.91, z: -3820 }, in: { x: 1972, y: 31.40, z: -3816 } },
    { name: 'Delegacia LSPD', out: { x: 420, y: 28.61, z: 981 }, in: { x: 424, y: 30.15, z: 981 }, customInterior: 'lspd' },
    { name: 'Hospital Pillbox', out: { x: 305, y: 56.72, z: 589 }, in: { x: 309, y: 58.04, z: 591 } },
    { name: 'LS Customs Centro', out: { x: -360, y: 37.68, z: 131 }, in: { x: -356, y: 38.43, z: 132 }, customInterior: 'lsc' },
    { name: 'Loja 24/7 Strawberry', out: { x: 28, y: 28.34, z: 1353 }, in: { x: 27, y: 29.23, z: 1349 } },
    { name: 'Loja de Armas', out: { x: 22, y: 37.15, z: 1100 }, in: { x: 22, y: 37.15, z: 1104 }, customInterior: 'ammu' },
    { name: 'Barbearia', out: { x: -32, y: 62.33, z: 147 }, in: { x: -32, y: 61.31, z: 151 } }
  ];
  let portalMeshes = [];
  let portalCooldown = 0;

  function makePortalSignSprite(text, bgHex, borderHex) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = bgHex || 'rgba(20, 8, 28, 0.88)';
    ctx.strokeStyle = borderHex || '#ff2d95';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(10, 14, 492, 100, 22) : ctx.rect(10, 14, 492, 100);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 66);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sp.scale.set(4.6, 1.15, 1);
    return sp;
  }

  function ensurePortalMeshes() {
    if (portalMeshes.length > 0 || !state.rootGroup) return;
    const ringGeo = new THREE.CylinderGeometry(0.95, 0.95, 1.45, 22, 1, true);
    const enterMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.48, side: THREE.DoubleSide, depthWrite: false });
    const exitMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
    for (const p of LS_INTERIOR_PORTALS) {
      const mOut = new THREE.Group();
      const ringOut = new THREE.Mesh(ringGeo, enterMat);
      ringOut.position.y = 0.72;
      mOut.add(ringOut);
      mOut.position.set(p.out.x, p.out.y, p.out.z);
      mOut.visible = false;
      state.rootGroup.add(mOut);

      const mIn = new THREE.Group();
      const ringIn = new THREE.Mesh(ringGeo, exitMat);
      ringIn.position.y = 0.72;
      mIn.add(ringIn);
      mIn.position.set(p.in.x, p.in.y, p.in.z);
      mIn.visible = false;
      state.rootGroup.add(mIn);
      portalMeshes.push({ portal: p, mOut, mIn });
    }
  }

  function tickPortals(dt, playerPos, onTeleport, allowTeleport = true) {
    if (!state.active || !playerPos) return;
    ensurePortalMeshes();
    if (portalCooldown > 0) portalCooldown -= dt;
    const pulse = 0.92 + Math.sin(performance.now() * 0.005) * 0.10;
    for (let i = 0; i < portalMeshes.length; i++) {
      const pm = portalMeshes[i];
      const p = pm.portal;
      const dOutSq = (playerPos.x - p.out.x) ** 2 + (playerPos.z - p.out.z) ** 2;
      const dInSq = (playerPos.x - p.in.x) ** 2 + (playerPos.z - p.in.z) ** 2;
      pm.mOut.visible = dOutSq < 8100;
      pm.mIn.visible = dInSq < 8100;
      if (pm.mOut.visible) pm.mOut.scale.set(pulse, 1, pulse);
      if (pm.mIn.visible) pm.mIn.scale.set(pulse, 1, pulse);
      if (allowTeleport && portalCooldown <= 0) {
        if (dOutSq < 2.25 && Math.abs(playerPos.y - p.out.y) < 2.5) {
          portalCooldown = 2.4;
          if (!p.customInterior) {
            setPlayerAnchor(p.in.x, p.in.z, true);
            updateStreaming(p.in.x, p.in.z, true);
          }
          if (onTeleport) onTeleport(p.in, p.name, true, p.customInterior || null);
          return;
        }
        if (dInSq < 2.25 && Math.abs(playerPos.y - p.in.y) < 2.5) {
          portalCooldown = 2.4;
          setPlayerAnchor(p.out.x, p.out.z, true);
          updateStreaming(p.out.x, p.out.z, true);
          if (onTeleport) onTeleport(p.out, p.name, false, p.customInterior || null);
          return;
        }
      }
    }
  }

  function getLoadedCount() {
    let cnt = 0;
    for (const entry of state.loadedTiles.values()) {
      if (entry.group && !entry.empty) cnt++;
    }
    return cnt;
  }

  function getTileVersion() {
    return state.tileVersion;
  }

  // Coleta triângulos reais da malha 3D de Los Santos (HD/SLOD1) ao redor do veículo para física circular de pneu (rampas, calçadas e degraus)
  function collectMeshPatch(wx, wz, halfBox, outTmp) {
    const minX = wx - halfBox, maxX = wx + halfBox;
    const minZ = wz - halfBox, maxZ = wz + halfBox;
    let foundHd = false;

    for (const entry of state.loadedTiles.values()) {
      if (!entry.group || entry.empty || entry.level !== 'hd' || !entry.gtn) continue;
      const t = entry.tile;
      if (t.maxX < minX || t.minX > maxX || t.maxZ < minZ || t.minZ > maxZ) continue;
      foundHd = true;
      const gtn = entry.gtn;
      if (!gtn._spatialBuckets) buildGTNSpatialIndex(gtn);
      const px0 = gtn.position[0], py0 = gtn.position[1], pz0 = gtn.position[2];
      const sx = gtn.scale[0] / 65535, sy = gtn.scale[1] / 65535, sz = gtn.scale[2] / 65535;
      const bMinX = Math.max(0, Math.min(7, Math.floor(((minX - px0) / gtn.scale[0]) * 8)));
      const bMaxX = Math.max(0, Math.min(7, Math.floor(((maxX - px0) / gtn.scale[0]) * 8)));
      const bMinZ = Math.max(0, Math.min(7, Math.floor(((minZ - pz0) / gtn.scale[2]) * 8)));
      const bMaxZ = Math.max(0, Math.min(7, Math.floor(((maxZ - pz0) / gtn.scale[2]) * 8)));

      for (const cls of gtn.classes) {
        if (cls.kind !== 'opaque' || !cls._bucketOffsets || !cls._bucketTris) continue;
        const p = cls.pos;
        const idx = cls.idx;
        const offsets = cls._bucketOffsets;
        const bTris = cls._bucketTris;
        for (let bz = bMinZ; bz <= bMaxZ; bz++) {
          const row = bz << 3;
          for (let bx = bMinX; bx <= bMaxX; bx++) {
            const bIdx = row + bx;
            const bStart = offsets[bIdx];
            const bEnd = offsets[bIdx + 1];
            for (let k = bStart; k < bEnd; k++) {
              const tri = bTris[k];
              const i0 = idx[tri] * 3, i1 = idx[tri + 1] * 3, i2 = idx[tri + 2] * 3;
              const ax = px0 + p[i0] * sx, bxv = px0 + p[i1] * sx, cx = px0 + p[i2] * sx;
              if ((ax < minX && bxv < minX && cx < minX) || (ax > maxX && bxv > maxX && cx > maxX)) continue;
              const az = pz0 + p[i0 + 2] * sz, bzv = pz0 + p[i1 + 2] * sz, cz = pz0 + p[i2 + 2] * sz;
              if ((az < minZ && bzv < minZ && cz < minZ) || (az > maxZ && bzv > maxZ && cz > maxZ)) continue;
              const ay = py0 + p[i0 + 1] * sy, byv = py0 + p[i1 + 1] * sy, cy = py0 + p[i2 + 1] * sy;
              const ux = bxv - ax, uy = byv - ay, uz = bzv - az;
              const vx = cx - ax, vy = cy - ay, vz = cz - az;
              const nx = uy * vz - uz * vy;
              const ny = uz * vx - ux * vz;
              const nz = ux * vy - uy * vx;
              const nlSq = nx * nx + ny * ny + nz * nz;
              if (nlSq < 1e-10) continue;
              if ((ny * ny) / nlSq < 0.27) continue; // |ny/nl| >= 0.52 (pisos, calçadas, rampas e degraus)
              const tMinX = ax < bxv ? (ax < cx ? ax : cx) : (bxv < cx ? bxv : cx);
              const tMaxX = ax > bxv ? (ax > cx ? ax : cx) : (bxv > cx ? bxv : cx);
              const tMinZ = az < bzv ? (az < cz ? az : cz) : (bzv < cz ? bzv : cz);
              const tMaxZ = az > bzv ? (az > cz ? az : cz) : (bzv > cz ? bzv : cz);
              outTmp.push(tMinX, tMaxX, tMinZ, tMaxZ, ax, ay, az, bxv, byv, bzv, cx, cy, cz);
            }
          }
        }
      }
    }

    if (!foundHd) {
      for (const entry of state.loadedTiles.values()) {
        if (!entry.group || entry.empty || entry.level !== 'slod1') continue;
        const t = entry.tile;
        if (t.maxX < minX || t.minX > maxX || t.maxZ < minZ || t.minZ > maxZ) continue;
        for (const mesh of entry.meshes) {
          const geo = mesh.geometry;
          if (!geo || !geo.attributes || !geo.attributes.position) continue;
          const m = mesh.matrixWorld.elements;
          const m0 = m[0], m1 = m[1], m2 = m[2], m4 = m[4], m5 = m[5], m6 = m[6];
          const m8 = m[8], m9 = m[9], m10 = m[10], m12 = m[12], m13 = m[13], m14 = m[14];
          const posArr = geo.attributes.position.array;
          const iArr = geo.index ? geo.index.array : null;
          const triCount = iArr ? (iArr.length / 3) : (geo.attributes.position.count / 3);
          for (let tri = 0; tri < triCount; tri++) {
            const i0 = (iArr ? iArr[tri * 3] : tri * 3) * 3;
            const i1 = (iArr ? iArr[tri * 3 + 1] : tri * 3 + 1) * 3;
            const i2 = (iArr ? iArr[tri * 3 + 2] : tri * 3 + 2) * 3;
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
            const ux = bx - ax, uy = by - ay, uz = bz - az;
            const vx = cx - ax, vy = cy - ay, vz = cz - az;
            const nx = uy * vz - uz * vy;
            const ny = uz * vx - ux * vz;
            const nz = ux * vy - uy * vx;
            const nlSq = nx * nx + ny * ny + nz * nz;
            if (nlSq < 1e-10 || (ny * ny) / nlSq < 0.27) continue;
            const tMinX = ax < bx ? (ax < cx ? ax : cx) : (bx < cx ? bx : cx);
            const tMaxX = ax > bx ? (ax > cx ? ax : cx) : (bx > cx ? bx : cx);
            const tMinZ = az < bz ? (az < cz ? az : cz) : (bz < cz ? bz : cz);
            const tMaxZ = az > bz ? (az > cz ? az : cz) : (bz > cz ? bz : cz);
            outTmp.push(tMinX, tMaxX, tMinZ, tMaxZ, ax, ay, az, bx, by, bz, cx, cy, cz);
          }
        }
      }
    }
  }

  async function getHdPreloadManifestItems() {
    await ensureManifest();
    const seen = new Set();
    const items = [];
    const addRel = (rel) => {
      if (!rel || seen.has(rel)) return;
      seen.add(rel);
      items.push({ rel, url: BASE_URL + rel });
    };
    for (const t of state.levels.hd) {
      if (t.atlases) {
        for (const a of t.atlases) addRel(a);
      }
      if (t.file) addRel(t.file);
    }
    return items;
  }

  // Roteador real de trânsito GTA V (Los Santos): usa o navGraph real (vias/viadutos/túneis) + mão direita fixa!
  function pickTrafficRoute(startX, startZ, startY) {
    const ng = buildNavGraph();
    if (!ng) return null;
    const pois = (typeof getPois === 'function') ? getPois() : [];
    let bestDest = null;
    // Tenta escolher um destino real de avenida/POI entre 110m e 420m
    for (let attempt = 0; attempt < 14; attempt++) {
      let tx, tz;
      if (attempt < 6 && pois && pois.length > 0) {
        const p = pois[Math.floor(Math.random() * pois.length)];
        tx = p.x + (Math.random() - 0.5) * 90;
        tz = p.z + (Math.random() - 0.5) * 90;
      } else {
        const ang = Math.random() * Math.PI * 2;
        const dist = 120 + Math.random() * 240;
        tx = startX + Math.sin(ang) * dist;
        tz = startZ + Math.cos(ang) * dist;
      }
      const d = Math.hypot(tx - startX, tz - startZ);
      if (d < 95 || d > 460) continue;
      const h = isClearDriveable(tx, tz, null);
      if (h !== null) {
        bestDest = { x: tx, z: tz };
        break;
      }
    }
    if (!bestDest) return null;
    const rawRoute = computeGpsRoute(startX, startZ, startY, bestDest.x, bestDest.z);
    if (!rawRoute || rawRoute.length < 3) return null;

    // Aplica mão direita fixa (+2.2m para a direita do sentido da via) validando que continua no asfalto!
    const laneRoute = [];
    for (let i = 0; i < rawRoute.length; i++) {
      const pt = rawRoute[i];
      const nxt = rawRoute[Math.min(rawRoute.length - 1, i + 1)];
      const prv = rawRoute[Math.max(0, i - 1)];
      const dx = nxt.x - prv.x;
      const dz = nxt.z - prv.z;
      const len = Math.hypot(dx, dz);
      let lx = pt.x, lz = pt.z;
      if (len > 0.1) {
        // Direita do vetor (dx, dz) em Three.js (+Y cima): (-dz, dx) / len
        const rx = -dz / len;
        const rz = dx / len;
        const candX = pt.x + rx * 2.2;
        const candZ = pt.z + rz * 2.2;
        if (isClearDriveable(candX, candZ, pt.y) !== null) {
          lx = candX;
          lz = candZ;
        }
      }
      laneRoute.push({ x: lx, y: pt.y, z: lz });
    }
    return laneRoute;
  }

  window.BrasilLosSantos = {
    init,
    ensureManifest,
    getHdPreloadManifestItems,
    ensureFirstLaunchCache,
    preloadAroundSpawn,
    isPreloaded,
    setActive,
    setHorizonPreview,
    preloadSlod2ForMap,
    setQuality,
    setPlayerAnchor,
    updateStreaming,
    getGroundHeight,
    getWalkableGround,
    getCeilingHeight,
    raycastWallDist,
    resolveMapWallCollision,
    isClearDriveable,
    isDriveableRelaxed,
    isRoadSurface,
    isRoadPoseClear,
    isSidewalkPos,
    probeRoadCorridor,
    isWalkablePedSpot,
    findDriveablePointNear,
    pickTrafficSpawn,
    pickGraphTrafficSpawn,
    pickNextGraphEdge,
    findNearestGraphEdge,
    hasRoadGraph,
    loadRoadGraph,
    pickPedSpawn,
    forceRebuildGrid: rebuildLocalGrid,
    getWorldBounds,
    getPois,
    drawFullMapBackground,
    drawMinimapBackground,
    computeGpsRoute,
    pickTrafficRoute,
    isOutsideIsland,
    getWaterLevelAt,
    tickWater,
    tickPortals,
    getLoadedCount,
    getTileVersion,
    collectMeshPatch,
    DEFAULT_SPAWN
  };
})();
