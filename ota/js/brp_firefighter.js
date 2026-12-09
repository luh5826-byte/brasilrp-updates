/* ============================================================================
 * BRASIL RP — MISSÃO DE BOMBEIRO (LSFD) COM MANGUEIRA REAL + JATO D'ÁGUA
 * - Inicia automaticamente ao entrar em qualquer Caminhão de Bombeiros (GTA5_Firetruk)
 *   ou pelo Hub de Missões (spawna o caminhão na rua mais próxima)
 * - Marca acidente real no mapa/GPS com carro pegando fogo (chamas 3D + fumaça)
 * - Mangueira + canhão d'água 3D acoplados ao caminhão que miram com a câmera
 * - Jato d'água parabólico físico (60 FPS) que apaga o fogo com vapor + som de pressão
 * - Recompensa em dinheiro + bônus de rapidez + bônus de ocorrências seguidas + XP
 * ============================================================================ */
(() => {
  'use strict';

  function B() { return window.BrasilRPBridge; }

  // =========================================================================
  // ESTILOS COMPACTOS (IDENTIDADE VISUAL BRASIL RP / LSFD)
  // =========================================================================
  const style = document.createElement('style');
  style.textContent = `
    #brpFireHud {
      position: fixed;
      top: 62px;
      left: 50%;
      transform: translateX(-50%);
      min-width: 205px;
      max-width: 72vw;
      padding: 6px 12px;
      border-radius: 10px;
      background: linear-gradient(135deg, rgba(16, 12, 18, 0.90), rgba(32, 14, 16, 0.86));
      border: 1.5px solid rgba(239, 68, 68, 0.65);
      box-shadow: 0 6px 18px rgba(0, 0, 0, 0.55);
      color: #fff;
      text-align: center;
      font-family: 'Chalet', 'Segoe UI', system-ui, sans-serif;
      z-index: 64;
      pointer-events: none;
    }
    #brpFireHud.hidden { display: none !important; }
    #brpFireHudTop {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    #brpFireTitle {
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.5px;
      color: #fca5a5;
      text-transform: uppercase;
      flex: 1;
      text-align: left;
    }
    #brpFireCancelBtn {
      pointer-events: auto;
      background: rgba(239, 68, 68, 0.25);
      border: 1px solid rgba(248, 113, 113, 0.55);
      color: #fecaca;
      border-radius: 6px;
      font-size: 10px;
      font-weight: 800;
      padding: 1px 6px;
      cursor: pointer;
    }
    #brpFireSub {
      font-size: 10px;
      color: #e2e8f0;
      margin-top: 2px;
      text-align: left;
    }
    #brpFireBarWrap {
      height: 5px;
      background: rgba(255, 255, 255, 0.14);
      border-radius: 99px;
      overflow: hidden;
      margin-top: 5px;
      display: none;
    }
    #brpFireBarFill {
      height: 100%;
      width: 100%;
      background: linear-gradient(90deg, #38bdf8, #f97316, #ef4444);
      transition: width 0.12s linear;
    }
    #btnFireHose {
      position: fixed;
      right: 16px;
      bottom: max(156px, calc(env(safe-area-inset-bottom, 0px) + 148px));
      z-index: 75;
      width: 66px;
      height: 66px;
      border-radius: 50%;
      border: 2px solid rgba(56, 189, 248, 0.85);
      background: radial-gradient(circle at 35% 30%, rgba(14, 116, 144, 0.92), rgba(15, 23, 42, 0.92));
      color: #e0f2fe;
      font-family: 'Chalet', 'Segoe UI', system-ui, sans-serif;
      font-weight: 800;
      font-size: 10px;
      letter-spacing: 0.4px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 2px;
      box-shadow: 0 6px 20px rgba(2, 132, 199, 0.45);
      cursor: pointer;
      user-select: none;
      -webkit-tap-highlight-color: transparent;
      touch-action: none;
    }
    #btnFireHose.hidden { display: none !important; }
    #btnFireHose.active {
      transform: scale(0.93);
      background: radial-gradient(circle at 35% 30%, #38bdf8, #0284c7);
      border-color: #ffffff;
      box-shadow: 0 0 24px rgba(56, 189, 248, 0.85);
      color: #ffffff;
    }
    #btnFireHose span { font-size: 22px; line-height: 1; }
  `;
  document.head.appendChild(style);

  // HUD da ocorrência
  const hud = document.createElement('div');
  hud.id = 'brpFireHud';
  hud.className = 'hidden';
  hud.innerHTML = `
    <div id="brpFireHudTop">
      <div id="brpFireTitle">🚒 BOMBEIROS LSFD</div>
      <button type="button" id="brpFireCancelBtn" title="Encerrar missão">✕</button>
    </div>
    <div id="brpFireSub">Entre no caminhão de bombeiros</div>
    <div id="brpFireBarWrap"><div id="brpFireBarFill"></div></div>
  `;
  document.body.appendChild(hud);

  const hudTitle = hud.querySelector('#brpFireTitle');
  const hudSub = hud.querySelector('#brpFireSub');
  const hudBarWrap = hud.querySelector('#brpFireBarWrap');
  const hudBarFill = hud.querySelector('#brpFireBarFill');
  hud.querySelector('#brpFireCancelBtn').addEventListener('click', () => stopMission(true));

  // Botão touch da mangueira de água
  const btnHose = document.createElement('button');
  btnHose.id = 'btnFireHose';
  btnHose.type = 'button';
  btnHose.className = 'hidden';
  btnHose.innerHTML = '<span>💧</span><small>ÁGUA</small>';
  document.body.appendChild(btnHose);

  let hoseTouchHeld = false;
  const setHoseHeld = (on) => {
    hoseTouchHeld = Boolean(on);
    btnHose.classList.toggle('active', hoseTouchHeld);
  };
  btnHose.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); setHoseHeld(true); });
  btnHose.addEventListener('pointerup', (e) => { e.preventDefault(); e.stopPropagation(); setHoseHeld(false); });
  btnHose.addEventListener('pointercancel', () => setHoseHeld(false));
  btnHose.addEventListener('pointerleave', () => setHoseHeld(false));

  // =========================================================================
  // SOM SINTETIZADO DE JATO D'ÁGUA SOB PRESSÃO (WEBAUDIO ZERO DEPENDÊNCIA)
  // =========================================================================
  let waterAudioCtx = null;
  let waterGainNode = null;
  let waterSoundPlaying = false;

  function setWaterStreamAudio(on) {
    const b = B();
    const soundOk = !b || !b.getSoundEnabled || b.getSoundEnabled();
    const want = Boolean(on && soundOk);
    if (want === waterSoundPlaying) return;
    waterSoundPlaying = want;
    try {
      if (want) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        if (!waterAudioCtx) {
          waterAudioCtx = new AC();
          const len = waterAudioCtx.sampleRate * 1.5;
          const buf = waterAudioCtx.createBuffer(1, len, waterAudioCtx.sampleRate);
          const data = buf.getChannelData(0);
          for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * 0.65;
          const src = waterAudioCtx.createBufferSource();
          src.buffer = buf;
          src.loop = true;
          const bp = waterAudioCtx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = 1150;
          bp.Q.value = 0.75;
          waterGainNode = waterAudioCtx.createGain();
          waterGainNode.gain.value = 0.0001;
          src.connect(bp);
          bp.connect(waterGainNode);
          waterGainNode.connect(waterAudioCtx.destination);
          src.start();
        }
        if (waterAudioCtx.state === 'suspended') waterAudioCtx.resume();
        waterGainNode.gain.setTargetAtTime(0.14, waterAudioCtx.currentTime, 0.06);
      } else if (waterGainNode && waterAudioCtx) {
        waterGainNode.gain.setTargetAtTime(0.0001, waterAudioCtx.currentTime, 0.07);
      }
    } catch (_) {}
  }

  // =========================================================================
  // POOL 3D DE JATO D'ÁGUA (60 FPS, ZERO GC)
  // =========================================================================
  const WATER_COUNT = 110;
  let waterPoints = null;
  let waterGeo = null;
  let waterPosArr = null;
  const waterVel = [];
  const waterLife = new Float32Array(WATER_COUNT);
  let waterCursor = 0;
  let waterBeamMesh = null;

  function ensureWaterPool(scene) {
    if (waterPoints || !scene || typeof THREE === 'undefined') return;
    waterPosArr = new Float32Array(WATER_COUNT * 3);
    for (let i = 0; i < WATER_COUNT; i++) {
      waterPosArr[i * 3 + 1] = -999;
      waterVel.push(new THREE.Vector3());
    }
    waterGeo = new THREE.BufferGeometry();
    waterGeo.setAttribute('position', new THREE.BufferAttribute(waterPosArr, 3));
    const waterMat = new THREE.PointsMaterial({
      color: 0xbae6fd,
      size: 0.46,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      blending: THREE.NormalBlending
    });
    waterPoints = new THREE.Points(waterGeo, waterMat);
    waterPoints.frustumCulled = false;
    waterPoints.userData = { noBvh: true };
    scene.add(waterPoints);

    // Feixe contínuo translúcido saindo do bico da mangueira
    const beamGeo = new THREE.CylinderGeometry(0.05, 0.19, 1.0, 8, 1, true);
    beamGeo.translate(0, 0.5, 0);
    beamGeo.rotateX(Math.PI / 2);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.58,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    waterBeamMesh = new THREE.Mesh(beamGeo, beamMat);
    waterBeamMesh.visible = false;
    waterBeamMesh.frustumCulled = false;
    waterBeamMesh.userData = { noBvh: true };
    scene.add(waterBeamMesh);
  }

  // =========================================================================
  // MANGUEIRA + CANHÃO REAL ACOPLADO NO CAMINHÃO DE BOMBEIROS
  // =========================================================================
  function isFireTruck(car) {
    if (!car) return false;
    const t = String(car.type || '');
    const n = String(car.name || '');
    return t === 'firetruk' || /firetruk|bombeiro|lsfd/i.test(t + ' ' + n);
  }

  function ensureTruckHoseVisual(car) {
    if (!car || !car.mesh || car._fireHoseRig || typeof THREE === 'undefined') return car && car._fireHoseRig;
    const root = new THREE.Group();
    root.name = 'BRP_FireHoseRig';
    root.userData = { noBvh: true };

    // Calcula posição no teto dianteiro/central do caminhão com base no bounding box real
    const box = new THREE.Box3().setFromObject(car.mesh);
    const size = new THREE.Vector3();
    box.getSize(size);
    const roofY = Math.max(2.1, Math.min(3.4, size.y * 0.90));
    const fSign = car.forwardSign || -1;
    const mountZ = fSign * Math.min(2.6, size.z * 0.28);

    root.position.set(0, roofY, mountZ);

    const metalMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.78, roughness: 0.28 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, metalness: 0.35, roughness: 0.42 });
    const hoseMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.65, metalness: 0.1 });

    // Base fixa + mangueira amarela de alta pressão subindo do tanque
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.22, 12), redMat);
    base.castShadow = false;
    root.add(base);

    const hoseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.45, -0.42, -fSign * 0.55),
      new THREE.Vector3(0.35, -0.05, -fSign * 0.25),
      new THREE.Vector3(0.12, 0.18, 0),
      new THREE.Vector3(0, 0.24, 0)
    ]);
    const hosePipe = new THREE.Mesh(new THREE.TubeGeometry(hoseCurve, 12, 0.055, 8, false), hoseMat);
    hosePipe.castShadow = false;
    root.add(hosePipe);

    // Torreta giratória (yaw)
    const yawPivot = new THREE.Group();
    yawPivot.position.set(0, 0.22, 0);
    root.add(yawPivot);

    const turretBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.30), redMat);
    turretBody.castShadow = false;
    yawPivot.add(turretBody);

    // Cano/bico inclinável (pitch)
    const pitchPivot = new THREE.Group();
    pitchPivot.position.set(0, 0.08, 0);
    yawPivot.add(pitchPivot);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.85, 10), metalMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0, 0.42);
    barrel.castShadow = false;
    pitchPivot.add(barrel);

    const nozzleTip = new THREE.Object3D();
    nozzleTip.position.set(0, 0, 0.88);
    pitchPivot.add(nozzleTip);

    car.mesh.add(root);
    car._fireHoseRig = { root, yawPivot, pitchPivot, nozzleTip };
    return car._fireHoseRig;
  }

  // =========================================================================
  // ESTADO DA MISSÃO DE BOMBEIRO
  // =========================================================================
  const st = {
    active: false,
    phase: 'idle', // 'get_truck' | 'go_fire' | 'extinguish' | 'cooldown'
    truck: null,
    waitingBeacon: null,
    firePos: new THREE.Vector3(),
    accidentGroup: null,
    fireBeacon: null,
    flames: [], // { mesh, core, baseScale, hp, maxHp, worldPos, phase }
    totalMaxHp: 0,
    elapsedSec: 0,
    bonusLimitSec: 95,
    streak: 0,
    cooldownTimer: 0,
    wasInFireTruck: false,
    smokeTick: 0,
    hudTick: 0,
    lastHudTitle: '',
    lastHudSub: '',
    lastHudBar: -1,
    lastHoseBtnVis: false
  };

  // Temporários zero-GC
  const _nozzleWorld = new THREE.Vector3();
  const _aimDir = new THREE.Vector3();
  const _camPos = new THREE.Vector3();
  const _invCarQuat = new THREE.Quaternion();
  const _localDir = new THREE.Vector3();
  const _beamTarget = new THREE.Vector3();
  const _smokePos = new THREE.Vector3();
  const _smokeVel = new THREE.Vector3();

  function safeGround(x, z, refY) {
    const b = B();
    if (!b) return refY || 0;
    if (b.getWalkableGround) {
      const g = b.getWalkableGround(x, z, refY, 8);
      if (Number.isFinite(g)) return g;
    }
    if (b.getGroundHeight) {
      const g = b.getGroundHeight(x, z, refY);
      if (Number.isFinite(g)) return g;
    }
    return refY || 0;
  }

  function createBeacon(colorHex, x, y, z) {
    const b = B();
    if (!b || !b.scene) return null;
    const grp = new THREE.Group();
    const cyl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.55, 24, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })
    );
    cyl.position.y = 12;
    grp.add(cyl);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.8, 3.8, 24),
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.25;
    grp.add(ring);
    grp.position.set(x, y, z);
    grp.userData = { noBvh: true };
    b.scene.add(grp);
    return grp;
  }

  function removeObj(o) {
    if (o && o.parent) o.parent.remove(o);
  }

  function updateHud(title, sub, firePct) {
    if (!title) {
      if (!hud.classList.contains('hidden')) hud.classList.add('hidden');
      st.lastHudTitle = '';
      return;
    }
    if (hud.classList.contains('hidden')) hud.classList.remove('hidden');
    if (title !== st.lastHudTitle) {
      st.lastHudTitle = title;
      hudTitle.textContent = title;
    }
    if (sub !== st.lastHudSub) {
      st.lastHudSub = sub;
      hudSub.textContent = sub || '';
    }
    if (typeof firePct === 'number' && Number.isFinite(firePct)) {
      const pct = Math.max(0, Math.min(100, Math.round(firePct)));
      if (st.lastHudBar !== pct) {
        st.lastHudBar = pct;
        hudBarWrap.style.display = 'block';
        hudBarFill.style.width = pct + '%';
      }
    } else if (st.lastHudBar !== -1) {
      st.lastHudBar = -1;
      hudBarWrap.style.display = 'none';
    }
  }

  function clearAccidentScene() {
    removeObj(st.accidentGroup);
    removeObj(st.fireBeacon);
    st.accidentGroup = null;
    st.fireBeacon = null;
    st.flames.length = 0;
    st.totalMaxHp = 0;
  }

  function pickAccidentRoadSpot(refPos) {
    if (window.BrasilLosSantos && typeof window.BrasilLosSantos.pickTrafficSpawn === 'function') {
      const sp = window.BrasilLosSantos.pickTrafficSpawn(refPos.x, refPos.z, 115, 250, refPos.y, false)
        || window.BrasilLosSantos.pickTrafficSpawn(refPos.x, refPos.z, 75, 280, refPos.y, false);
      if (sp && Number.isFinite(sp.x) && Number.isFinite(sp.z)) {
        const y = safeGround(sp.x, sp.z, sp.y ?? refPos.y);
        return { x: sp.x, y, z: sp.z, yaw: Number.isFinite(sp.yaw) ? sp.yaw : Math.random() * Math.PI * 2 };
      }
    }
    const ang = Math.random() * Math.PI * 2;
    const dist = 135 + Math.random() * 85;
    const tx = refPos.x + Math.cos(ang) * dist;
    const tz = refPos.z + Math.sin(ang) * dist;
    return { x: tx, y: safeGround(tx, tz, refPos.y), z: tz, yaw: ang };
  }

  function spawnAccidentAt(spot) {
    const b = B();
    if (!b || !b.scene) return;
    clearAccidentScene();

    st.firePos.set(spot.x, spot.y, spot.z);
    const grp = new THREE.Group();
    grp.position.set(spot.x, spot.y, spot.z);
    grp.userData = { noBvh: true };

    // 1) Carro acidentado real (clona um modelo de trânsito GTA V escurecido e tombado/inclinado)
    let wreckMesh = null;
    if (b.trafficTemplates && b.trafficTemplates.length > 0) {
      const candidates = b.trafficTemplates.filter((t) => t && t.mesh && !t.isHeavy);
      const picked = candidates.length > 0
        ? candidates[Math.floor(Math.random() * candidates.length)]
        : b.trafficTemplates[0];
      if (picked && picked.mesh) {
        wreckMesh = picked.mesh.clone(true);
        wreckMesh.traverse((ch) => {
          if (ch.isMesh) {
            ch.castShadow = false;
            if (ch.material) {
              const mats = Array.isArray(ch.material) ? ch.material : [ch.material];
              const cloned = mats.map((m) => {
                if (!m || !m.clone) return m;
                const cm = m.clone();
                if (cm.color) cm.color.multiplyScalar(0.32);
                return cm;
              });
              ch.material = Array.isArray(ch.material) ? cloned : cloned[0];
            }
          }
        });
      }
    }
    if (!wreckMesh) {
      // Fallback 3D sólido de carcaça acidentada
      wreckMesh = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0x262626, roughness: 0.75, metalness: 0.45 });
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.85, 4.4), bodyMat);
      hull.position.y = 0.65;
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.65, 2.2), bodyMat);
      cabin.position.set(0, 1.32, -0.2);
      wreckMesh.add(hull, cabin);
    }
    wreckMesh.rotation.set(0.10, spot.yaw, 0.24);
    wreckMesh.position.set(0, 0.22, 0);
    grp.add(wreckMesh);

    // 2) Cones de sinalização ao redor do acidente
    const coneGeo = new THREE.ConeGeometry(0.18, 0.58, 8);
    const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0x9a3412, emissiveIntensity: 0.45, roughness: 0.5 });
    const coneOffsets = [[-3.4, -3.2], [3.4, -3.0], [-3.2, 3.4], [3.5, 3.1]];
    for (let i = 0; i < coneOffsets.length; i++) {
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(coneOffsets[i][0], 0.29, coneOffsets[i][1]);
      grp.add(cone);
    }

    // 3) 4 focos de fogo 3D animados sobre o carro acidentado
    const outerGeo = new THREE.ConeGeometry(0.72, 2.0, 8);
    const innerGeo = new THREE.ConeGeometry(0.42, 1.35, 7);
    const fireOffsets = [
      { x: 0.0, y: 0.95, z: 1.45, sc: 1.15, hp: 100 },  // Motor / capô
      { x: -0.55, y: 1.15, z: 0.15, sc: 1.0, hp: 90 },  // Cabine esquerda
      { x: 0.55, y: 1.05, z: -0.35, sc: 0.95, hp: 90 }, // Cabine direita
      { x: 0.0, y: 0.85, z: -1.55, sc: 1.05, hp: 95 }   // Traseira / tanque
    ];

    st.flames.length = 0;
    st.totalMaxHp = 0;
    for (let i = 0; i < fireOffsets.length; i++) {
      const f = fireOffsets[i];
      const fGrp = new THREE.Group();
      fGrp.position.set(f.x, f.y, f.z);

      const outerMat = new THREE.MeshBasicMaterial({
        color: 0xff4500,
        transparent: true,
        opacity: 0.86,
        depthWrite: false
      });
      const outer = new THREE.Mesh(outerGeo, outerMat);
      outer.position.y = 0.85;
      fGrp.add(outer);

      const innerMat = new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.92,
        depthWrite: false
      });
      const inner = new THREE.Mesh(innerGeo, innerMat);
      inner.position.y = 0.55;
      fGrp.add(inner);

      grp.add(fGrp);
      st.totalMaxHp += f.hp;
      st.flames.push({
        group: fGrp,
        outer,
        inner,
        baseScale: f.sc,
        hp: f.hp,
        maxHp: f.hp,
        worldPos: new THREE.Vector3(spot.x + f.x, spot.y + f.y + 0.5, spot.z + f.z),
        phase: i * 1.7 + Math.random() * 2.0
      });
    }

    b.scene.add(grp);
    st.accidentGroup = grp;
    st.fireBeacon = createBeacon(0xef4444, spot.x, spot.y, spot.z);
    st.elapsedSec = 0;

    if (b.setGpsDestination) {
      b.setGpsDestination(spot.x, spot.z, '🔥 Acidente com Incêndio');
    }
    if (b.showToast) {
      b.showToast('🚒 OCORRÊNCIA LSFD! Vá até o acidente no GPS e apague o fogo com a mangueira!', 3400);
    }
  }

  function dispatchNextCall() {
    const b = B();
    if (!b || !b.player) return;
    const focus = b.player.inCar ? b.player.inCar.pos : b.player.pos;
    const spot = pickAccidentRoadSpot(focus);
    st.phase = 'go_fire';
    spawnAccidentAt(spot);
  }

  // Inicia missão pelo Hub (spawna o Caminhão de Bombeiros se o jogador não estiver nele)
  async function startMission() {
    const b = B();
    if (!b || !b.player) return;

    st.active = true;
    st.cooldownTimer = 0;

    if (b.player.inCar && isFireTruck(b.player.inCar)) {
      st.truck = b.player.inCar;
      ensureTruckHoseVisual(st.truck);
      dispatchNextCall();
      return;
    }

    // Procura se já existe um firetruk spawnado próximo
    let foundTruck = null;
    for (let i = 0; i < (b.vehicles || []).length; i++) {
      const v = b.vehicles[i];
      if (v && isFireTruck(v) && !v.exploded) {
        foundTruck = v;
        break;
      }
    }

    if (!foundTruck && b.ensureVehicleTemplate && b.spawnVehicle) {
      if (b.showToast) b.showToast('🚒 Chamando Caminhão de Bombeiros LSFD...', 2000);
      const tpl = await b.ensureVehicleTemplate('firetruk');
      if (tpl) {
        let sx = b.player.pos.x + 8;
        let sz = b.player.pos.z + 8;
        let sy = b.player.pos.y;
        let syaw = b.player.yaw || 0;
        if (window.BrasilLosSantos && window.BrasilLosSantos.pickTrafficSpawn) {
          const sp = window.BrasilLosSantos.pickTrafficSpawn(b.player.pos.x, b.player.pos.z, 10, 42, b.player.pos.y, false);
          if (sp) { sx = sp.x; sz = sp.z; sy = sp.y ?? sy; syaw = sp.yaw ?? syaw; }
        }
        sy = safeGround(sx, sz, sy);
        foundTruck = b.spawnVehicle('firetruk', sx, sy + 0.2, sz, syaw);
        if (foundTruck) {
          foundTruck.name = 'Bombeiros LSFD (GTA V)';
          foundTruck.isHeavy = true;
          foundTruck.isPolice = true; // Habilita trânsito cedendo passagem!
          if (b.vehicles && !b.vehicles.includes(foundTruck)) b.vehicles.push(foundTruck);
        }
      }
    }

    if (!foundTruck) {
      st.active = false;
      if (b.showToast) b.showToast('❌ Não foi possível chamar o Caminhão de Bombeiros.', 2600);
      return;
    }

    st.truck = foundTruck;
    ensureTruckHoseVisual(foundTruck);
    st.phase = 'get_truck';
    removeObj(st.waitingBeacon);
    st.waitingBeacon = createBeacon(0xfacc15, foundTruck.pos.x, foundTruck.pos.y, foundTruck.pos.z);
    if (b.setGpsDestination) {
      b.setGpsDestination(foundTruck.pos.x, foundTruck.pos.z, '🚒 Caminhão de Bombeiros');
    }
    if (b.showToast) {
      b.showToast('🚒 Caminhão de Bombeiros chegou! Entre nele para iniciar a ocorrência!', 3200);
    }
  }

  function stopMission(notify = false) {
    const b = B();
    st.active = false;
    st.phase = 'idle';
    st.streak = 0;
    st.cooldownTimer = 0;
    removeObj(st.waitingBeacon);
    st.waitingBeacon = null;
    clearAccidentScene();
    setHoseHeld(false);
    setWaterStreamAudio(false);
    if (waterBeamMesh) waterBeamMesh.visible = false;
    updateHud(null);
    if (b && b.clearGpsDestination) b.clearGpsDestination();
    if (notify && b && b.showToast) b.showToast('🚒 Turno de Bombeiro encerrado.', 2000);
  }

  function completeFireMission() {
    const b = B();
    st.streak++;
    const basePay = 3500;
    const timeLeft = Math.max(0, st.bonusLimitSec - st.elapsedSec);
    const speedBonus = Math.round((timeLeft / st.bonusLimitSec) * 2500);
    const streakBonus = (st.streak - 1) * 800;
    const totalPay = basePay + speedBonus + streakBonus;
    const xpGain = 250 + Math.min(200, st.streak * 40);

    if (b && b.save) {
      b.save.cash = (b.save.cash || 0) + totalPay;
      b.save.xp = (b.save.xp || 0) + xpGain;
      if (b.persistSave) b.persistSave();
      if (b.refreshMoneyUI) b.refreshMoneyUI();
    }
    if (b && b.AudioFX && b.AudioFX.coin) b.AudioFX.coin();
    if (b && b.vibrate) b.vibrate(90);
    if (b && b.clearGpsDestination) b.clearGpsDestination();

    const bonusTxt = speedBonus > 0 ? ` (+R$ ${speedBonus.toLocaleString('pt-BR')} bônus rapidez)` : '';
    const streakTxt = streakBonus > 0 ? ` • Combo x${st.streak}!` : '';
    if (b && b.showToast) {
      b.showToast(`🚒 INCÊNDIO APAGADO! +R$ ${totalPay.toLocaleString('pt-BR')}${bonusTxt}${streakTxt}`, 3800);
    }

    // Remove fogo/beacon mas mantém carcaça por alguns segundos antes da próxima chamada
    removeObj(st.fireBeacon);
    st.fireBeacon = null;
    for (let i = 0; i < st.flames.length; i++) {
      if (st.flames[i].group) st.flames[i].group.visible = false;
    }
    st.flames.length = 0;
    st.phase = 'cooldown';
    st.cooldownTimer = 6.0;
  }

  // =========================================================================
  // SIMULAÇÃO DA MANGUEIRA + JATO D'ÁGUA + CHAMAS (60 FPS)
  // =========================================================================
  function updateWaterParticles(dt, sprayActive, truck) {
    const b = B();
    if (!b || !b.scene) return;
    ensureWaterPool(b.scene);
    if (!waterPoints) return;

    if (sprayActive && truck && truck.mesh && b.camera) {
      const rig = ensureTruckHoseVisual(truck);
      b.camera.getWorldDirection(_aimDir);
      // Eleva levemente o arco para ficar natural em 3ª pessoa
      _aimDir.y = Math.max(-0.22, Math.min(0.55, _aimDir.y + 0.14));
      _aimDir.normalize();

      // Gira e inclina o canhão 3D do caminhão para a mira da câmera
      if (rig && rig.yawPivot && rig.pitchPivot) {
        truck.mesh.getWorldQuaternion(_invCarQuat).invert();
        _localDir.copy(_aimDir).applyQuaternion(_invCarQuat).normalize();
        const targetYaw = Math.atan2(_localDir.x, _localDir.z);
        const targetPitch = -Math.asin(Math.max(-0.65, Math.min(0.65, _localDir.y)));
        rig.yawPivot.rotation.y = targetYaw;
        rig.pitchPivot.rotation.x = targetPitch;
        rig.nozzleTip.updateMatrixWorld(true);
        rig.nozzleTip.getWorldPosition(_nozzleWorld);
      } else {
        _nozzleWorld.set(truck.pos.x, truck.pos.y + 2.6, truck.pos.z);
      }

      // Feixe contínuo saindo do bico
      if (waterBeamMesh) {
        waterBeamMesh.visible = true;
        waterBeamMesh.position.copy(_nozzleWorld);
        _beamTarget.copy(_nozzleWorld).addScaledVector(_aimDir, 10.0);
        waterBeamMesh.lookAt(_beamTarget);
        waterBeamMesh.scale.set(1, 1, 9.5 + Math.sin(performance.now() * 0.03) * 0.6);
      }

      // Spawna 3 gotas por frame a partir do bico da mangueira
      const jetSpeed = 24.0;
      for (let s = 0; s < 3; s++) {
        const idx = waterCursor;
        waterCursor = (waterCursor + 1) % WATER_COUNT;
        waterPosArr[idx * 3] = _nozzleWorld.x + (Math.random() - 0.5) * 0.12;
        waterPosArr[idx * 3 + 1] = _nozzleWorld.y + (Math.random() - 0.5) * 0.12;
        waterPosArr[idx * 3 + 2] = _nozzleWorld.z + (Math.random() - 0.5) * 0.12;
        waterVel[idx].set(
          _aimDir.x * jetSpeed + (Math.random() - 0.5) * 1.4,
          _aimDir.y * jetSpeed + (Math.random() - 0.5) * 1.2,
          _aimDir.z * jetSpeed + (Math.random() - 0.5) * 1.4
        );
        waterLife[idx] = 1.15 + Math.random() * 0.25;
      }
    } else if (waterBeamMesh && waterBeamMesh.visible) {
      waterBeamMesh.visible = false;
    }

    // Integra física das gotas + checa colisão com os focos de fogo
    let dirty = false;
    let hitFireThisFrame = false;
    const hasFlames = st.active && st.flames.length > 0;
    const floorLimit = (st.firePos ? st.firePos.y : 0) - 2.0;

    for (let i = 0; i < WATER_COUNT; i++) {
      if (waterLife[i] <= 0) continue;
      dirty = true;
      waterLife[i] -= dt;
      waterVel[i].y -= 13.5 * dt;
      const o = i * 3;
      const nx = waterPosArr[o] + waterVel[i].x * dt;
      const ny = waterPosArr[o + 1] + waterVel[i].y * dt;
      const nz = waterPosArr[o + 2] + waterVel[i].z * dt;
      waterPosArr[o] = nx;
      waterPosArr[o + 1] = ny;
      waterPosArr[o + 2] = nz;

      if (hasFlames) {
        for (let fi = 0; fi < st.flames.length; fi++) {
          const fl = st.flames[fi];
          if (fl.hp <= 0) continue;
          const dx = nx - fl.worldPos.x;
          const dy = ny - fl.worldPos.y;
          const dz = nz - fl.worldPos.z;
          if (dx * dx + dy * dy + dz * dz < 11.5) {
            fl.hp = Math.max(0, fl.hp - 18.5 * dt);
            waterLife[i] = 0;
            waterPosArr[o + 1] = -999;
            hitFireThisFrame = true;
            // Vapor branco ao apagar o fogo!
            if (b.spawnSmoke && Math.random() < 0.24) {
              _smokePos.set(fl.worldPos.x + (Math.random() - 0.5) * 0.8, fl.worldPos.y + 0.4, fl.worldPos.z + (Math.random() - 0.5) * 0.8);
              _smokeVel.set((Math.random() - 0.5) * 1.2, 2.4 + Math.random() * 1.4, (Math.random() - 0.5) * 1.2);
              b.spawnSmoke(_smokePos, _smokeVel, { spread: 0.4, upVel: 2.2, life: 0.85 });
            }
            break;
          }
        }
      }

      if (waterLife[i] <= 0 || ny < floorLimit) {
        waterLife[i] = 0;
        waterPosArr[o + 1] = -999;
      }
    }

    if (dirty) waterGeo.attributes.position.needsUpdate = true;
    if (hitFireThisFrame && b.vibrate && Math.random() < 0.16) {
      b.vibrate(14);
    }
  }

  function tick(dt) {
    const b = B();
    if (!b || !b.player) return;
    const playing = !b.getGameMode || b.getGameMode() === 'playing';
    if (!playing) {
      if (st.lastHoseBtnVis) {
        st.lastHoseBtnVis = false;
        btnHose.classList.add('hidden');
        setHoseHeld(false);
        setWaterStreamAudio(false);
      }
      if (st.active) updateHud(null);
      return;
    }

    const inCar = b.player.inCar;
    const inFireTruck = isFireTruck(inCar);

    // Monta mangueira 3D no caminhão e exibe botão de ÁGUA sempre que o jogador estiver em um Caminhão de Bombeiros!
    if (inFireTruck) {
      ensureTruckHoseVisual(inCar);
      st.truck = inCar;
      if (!st.wasInFireTruck) {
        st.wasInFireTruck = true;
        // Inicia automaticamente a Missão de Bombeiros ao entrar no caminhão!
        if (!st.active) {
          st.active = true;
          st.streak = 0;
          dispatchNextCall();
        } else if (st.phase === 'get_truck') {
          removeObj(st.waitingBeacon);
          st.waitingBeacon = null;
          dispatchNextCall();
        }
      }
    } else {
      st.wasInFireTruck = false;
      if (hoseTouchHeld) setHoseHeld(false);
    }

    // Botão touch de mangueira visível sempre que estiver no Caminhão de Bombeiros
    if (st.lastHoseBtnVis !== inFireTruck) {
      st.lastHoseBtnVis = inFireTruck;
      btnHose.classList.toggle('hidden', !inFireTruck);
    }

    // Acionamento da mangueira: Botão Touch ÁGUA, Tecla F, ou no Controle Bluetooth (LB/RB quando no caminhão)
    const keyHose = Boolean(b.keys && (b.keys['KeyF'] || b.keys['KeyE']));
    let padHose = false;
    if (inFireTruck && b.padState && b.padState.active) {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      for (let i = 0; i < pads.length; i++) {
        const gp = pads[i];
        if (gp && gp.connected && gp.buttons) {
          if ((gp.buttons[4] && gp.buttons[4].pressed) || (gp.buttons[5] && gp.buttons[5].pressed)) {
            padHose = true;
            break;
          }
        }
      }
    }
    const sprayActive = Boolean(inFireTruck && (hoseTouchHeld || keyHose || padHose));
    setWaterStreamAudio(sprayActive);
    updateWaterParticles(dt, sprayActive, inFireTruck ? inCar : st.truck);

    if (!st.active) return;

    // Atualiza fases da missão
    if (st.phase === 'get_truck') {
      if (!st.truck || st.truck.exploded) {
        stopMission(true);
        return;
      }
      const d = Math.round(Math.hypot(b.player.pos.x - st.truck.pos.x, b.player.pos.z - st.truck.pos.z));
      updateHud('🚒 MISSÃO BOMBEIRO LSFD', `Entre no caminhão de bombeiros (${d}m)`, null);
      return;
    }

    if (st.phase === 'cooldown') {
      st.cooldownTimer -= dt;
      if (st.cooldownTimer <= 0) {
        clearAccidentScene();
        if (inFireTruck) {
          dispatchNextCall();
        } else {
          st.phase = 'get_truck';
          if (st.truck) {
            st.waitingBeacon = createBeacon(0xfacc15, st.truck.pos.x, st.truck.pos.y, st.truck.pos.z);
          }
        }
      } else {
        updateHud('🚒 OCORRÊNCIA CONCLUÍDA!', `Próximo chamado em ${Math.ceil(st.cooldownTimer)}s...`, null);
      }
      return;
    }

    // Fases 'go_fire' / 'extinguish'
    st.elapsedSec += dt;
    const pPos = inCar ? inCar.pos : b.player.pos;
    const distFire = Math.hypot(pPos.x - st.firePos.x, pPos.z - st.firePos.z);

    // Anima chamas 3D e fumaça escura do carro acidentado
    const nowT = performance.now() * 0.012;
    let totalHp = 0;
    for (let i = 0; i < st.flames.length; i++) {
      const fl = st.flames[i];
      if (fl.hp <= 0) {
        fl.group.visible = false;
        continue;
      }
      totalHp += fl.hp;
      const ratio = fl.hp / fl.maxHp;
      const flicker = 0.85 + Math.sin(nowT + fl.phase) * 0.18 + Math.cos(nowT * 1.7 + fl.phase) * 0.10;
      const sc = fl.baseScale * (0.28 + ratio * 0.72) * flicker;
      fl.group.scale.set(sc, sc * (0.95 + ratio * 0.35), sc);
      fl.outer.rotation.y += dt * 2.4;
      fl.inner.rotation.y -= dt * 3.1;
    }

    // Fumaça preta subindo do acidente (leve, a cada 0.22s quando perto)
    st.smokeTick += dt;
    if (st.smokeTick >= 0.22 && distFire < 110 && totalHp > 0 && b.spawnSmoke) {
      st.smokeTick = 0;
      _smokePos.set(st.firePos.x + (Math.random() - 0.5) * 2.2, st.firePos.y + 1.6, st.firePos.z + (Math.random() - 0.5) * 2.2);
      _smokeVel.set((Math.random() - 0.5) * 0.9, 2.2 + Math.random() * 1.2, (Math.random() - 0.5) * 0.9);
      b.spawnSmoke(_smokePos, _smokeVel, { spread: 0.65, upVel: 2.0, life: 1.25 });
    }

    if (totalHp <= 0.1) {
      completeFireMission();
      return;
    }

    const firePct = st.totalMaxHp > 0 ? (totalHp / st.totalMaxHp) * 100 : 0;
    const bonusLeft = Math.max(0, Math.ceil(st.bonusLimitSec - st.elapsedSec));
    if (distFire > 34) {
      st.phase = 'go_fire';
      updateHud(
        `🚒 INCÊNDIO EM VEÍCULO (${Math.round(distFire)}m)`,
        `Siga o GPS • Bônus rapidez: ${bonusLeft}s`,
        firePct
      );
    } else {
      st.phase = 'extinguish';
      updateHud(
        `🔥 APAGUE O FOGO (${Math.round(firePct)}%)`,
        inFireTruck ? 'Mire a câmera e segure 💧 ÁGUA (ou LB/RB)' : 'Entre no caminhão para usar a mangueira!',
        firePct
      );
    }
  }

  window.BrasilFirefighter = {
    startMission,
    stopMission,
    tick,
    isActive: () => st.active,
    isFireTruck
  };
})();
