(() => {
  'use strict';

  // =========================================================================
  // BRASIL RP — LOS SANTOS ALIVE & ACTION PACK
  // 1. Eventos Aleatórios Espontâneos (Assalto Relâmpago, Carro-Forte, Gangues)
  // 2. Polícia Escalonada 3★-5★ (Faixa de Pregos + Helicóptero com Holofote)
  // 3. 8 Rampas Stunt Jump 3D + 3 Corridas Clandestinas com Rivais IA
  // 4. Missões GTA V (Assalto a Banco/Loja + Roubo de Supercarro) + XP/Nível
  // 5. NPCs se rendendo com Mixamo (npc_hands_up) ao mirar neles
  // =========================================================================

  if (typeof THREE === 'undefined') return;
  const B = () => window.BrasilRPBridge;

  // ---------- CSS (Identidade visual GTA V / BrasilRP Glass Dark) ----------
  const style = document.createElement('style');
  style.textContent = `
    #btnAliveHub {
      position: fixed;
      right: 14px;
      top: 172px;
      width: 48px;
      height: 48px;
      border-radius: 50%;
      border: 1.5px solid rgba(250, 204, 21, 0.55);
      background: rgba(10, 14, 22, 0.72);
      backdrop-filter: blur(8px);
      color: #fde047;
      font-size: 20px;
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 62;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.45);
      cursor: pointer;
      user-select: none;
      -webkit-tap-highlight-color: transparent;
    }
    #btnAliveHub.hidden { display: none !important; }
    #btnAliveHub:active { transform: scale(0.92); }
    #aliveBanner {
      position: fixed;
      top: 66px;
      left: 50%;
      transform: translateX(-50%);
      min-width: 240px;
      max-width: 78vw;
      padding: 8px 16px;
      border-radius: 10px;
      background: linear-gradient(135deg, rgba(10, 14, 24, 0.88), rgba(18, 24, 38, 0.82));
      border: 1px solid rgba(250, 204, 21, 0.48);
      box-shadow: 0 6px 22px rgba(0, 0, 0, 0.5);
      color: #fff;
      text-align: center;
      font-family: 'Chalet', 'Segoe UI', system-ui, sans-serif;
      z-index: 60;
      pointer-events: none;
    }
    #aliveBanner.hidden { display: none !important; }
    #aliveBannerTitle {
      font-size: 13px;
      font-weight: 800;
      letter-spacing: 0.7px;
      color: #fde047;
      text-transform: uppercase;
    }
    #aliveBannerSub {
      font-size: 11px;
      color: #e2e8f0;
      margin-top: 2px;
    }
    #aliveBannerBarWrap {
      height: 5px;
      background: rgba(255, 255, 255, 0.14);
      border-radius: 99px;
      overflow: hidden;
      margin-top: 6px;
      display: none;
    }
    #aliveBannerBarFill {
      height: 100%;
      width: 0%;
      background: linear-gradient(90deg, #22c55e, #fde047);
      transition: width 0.2s ease;
    }
    #aliveModal {
      position: fixed;
      inset: 0;
      background: rgba(6, 10, 18, 0.76);
      backdrop-filter: blur(10px);
      z-index: 120;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: 'Chalet', 'Segoe UI', system-ui, sans-serif;
    }
    #aliveModal.hidden { display: none !important; }
    .alive-card {
      width: min(520px, 92vw);
      max-height: 84vh;
      overflow-y: auto;
      background: linear-gradient(160deg, rgba(15, 21, 34, 0.96), rgba(9, 13, 22, 0.96));
      border: 1px solid rgba(250, 204, 21, 0.35);
      border-radius: 16px;
      padding: 16px;
      color: #f8fafc;
      box-shadow: 0 18px 48px rgba(0, 0, 0, 0.65);
    }
    .alive-hdr {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 1px solid rgba(255, 255, 255, 0.10);
      padding-bottom: 10px;
      margin-bottom: 12px;
    }
    .alive-hdr h3 { margin: 0; font-size: 16px; color: #fde047; letter-spacing: 0.6px; }
    .alive-close {
      background: rgba(239, 68, 68, 0.22);
      border: 1px solid rgba(239, 68, 68, 0.5);
      color: #fecaca;
      border-radius: 8px;
      padding: 4px 10px;
      font-weight: 700;
      cursor: pointer;
    }
    .alive-xp-bar {
      background: rgba(255, 255, 255, 0.08);
      border-radius: 99px;
      height: 8px;
      overflow: hidden;
      margin: 6px 0 12px;
    }
    .alive-xp-fill {
      height: 100%;
      background: linear-gradient(90deg, #22c55e, #fde047);
      width: 15%;
      transition: width 0.3s ease;
    }
    .alive-tabs {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 6px;
      margin-bottom: 12px;
    }
    .alive-tab {
      background: rgba(255, 255, 255, 0.07);
      border: 1px solid rgba(255, 255, 255, 0.12);
      color: #cbd5e1;
      border-radius: 8px;
      padding: 7px 4px;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
    }
    .alive-tab.on {
      background: rgba(250, 204, 21, 0.2);
      border-color: #fde047;
      color: #fde047;
    }
    .alive-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 10px 12px;
      margin-bottom: 8px;
      border-radius: 10px;
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(255, 255, 255, 0.09);
    }
    .alive-item-title { font-size: 13px; font-weight: 700; color: #fff; }
    .alive-item-desc { font-size: 11px; color: #94a3b8; margin-top: 2px; }
    .alive-go {
      background: linear-gradient(135deg, #22c55e, #16a34a);
      border: none;
      color: #fff;
      font-weight: 800;
      font-size: 11px;
      padding: 8px 12px;
      border-radius: 8px;
      cursor: pointer;
      white-space: nowrap;
    }
    #aliveInvite {
      position: fixed;
      top: max(62px, env(safe-area-inset-top, 18px) + 46px);
      left: 50%;
      transform: translateX(-50%);
      width: min(360px, 90vw);
      background: linear-gradient(160deg, rgba(15, 21, 34, 0.96), rgba(9, 13, 22, 0.96));
      border: 1.5px solid rgba(250, 204, 21, 0.52);
      border-radius: 14px;
      padding: 12px 14px;
      color: #f8fafc;
      font-family: 'Chalet', 'Segoe UI', system-ui, sans-serif;
      box-shadow: 0 14px 36px rgba(0, 0, 0, 0.68);
      z-index: 125;
      backdrop-filter: blur(8px);
    }
    #aliveInvite.hidden { display: none !important; }
    .alive-inv-badge {
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.9px;
      color: #fde047;
      text-transform: uppercase;
    }
    .alive-inv-title {
      font-size: 14px;
      font-weight: 800;
      color: #ffffff;
      margin-top: 2px;
    }
    .alive-inv-desc {
      font-size: 11.5px;
      color: #cbd5e1;
      margin-top: 3px;
      line-height: 1.3;
    }
    .alive-inv-bar {
      height: 4px;
      background: rgba(255, 255, 255, 0.12);
      border-radius: 99px;
      overflow: hidden;
      margin: 8px 0 10px;
    }
    .alive-inv-bar-fill {
      height: 100%;
      width: 100%;
      background: linear-gradient(90deg, #22c55e, #fde047);
      transition: width 0.15s linear;
    }
    .alive-inv-actions {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
    }
    .alive-inv-accept {
      background: linear-gradient(135deg, #22c55e, #16a34a);
      border: 1px solid rgba(74, 222, 128, 0.55);
      color: #fff;
      font-weight: 800;
      font-size: 12px;
      padding: 9px 10px;
      border-radius: 9px;
      cursor: pointer;
      letter-spacing: 0.4px;
    }
    .alive-inv-decline {
      background: rgba(239, 68, 68, 0.22);
      border: 1px solid rgba(239, 68, 68, 0.55);
      color: #fecaca;
      font-weight: 800;
      font-size: 12px;
      padding: 9px 10px;
      border-radius: 9px;
      cursor: pointer;
      letter-spacing: 0.4px;
    }
    .alive-go.warn { background: linear-gradient(135deg, #f59e0b, #d97706); }
    .alive-go.danger { background: linear-gradient(135deg, #ef4444, #b91c1c); }
  `;
  document.head.appendChild(style);

  // ---------- DOM HUD ----------
  const hubBtn = document.createElement('button');
  hubBtn.id = 'btnAliveHub';
  hubBtn.className = 'hidden';
  hubBtn.title = 'Atividades de Los Santos (Missões, Corridas, Gangues, Saltos)';
  hubBtn.textContent = '⚡';
  document.body.appendChild(hubBtn);

  const banner = document.createElement('div');
  banner.id = 'aliveBanner';
  banner.className = 'hidden';
  banner.innerHTML = '<div id="aliveBannerTitle"></div><div id="aliveBannerSub"></div><div id="aliveBannerBarWrap"><div id="aliveBannerBarFill"></div></div>';
  document.body.appendChild(banner);
  const bannerTitle = banner.querySelector('#aliveBannerTitle');
  const bannerSub = banner.querySelector('#aliveBannerSub');
  const bannerBarWrap = banner.querySelector('#aliveBannerBarWrap');
  const bannerBarFill = banner.querySelector('#aliveBannerBarFill');

  const modal = document.createElement('div');
  modal.id = 'aliveModal';
  modal.className = 'hidden';
  modal.innerHTML = `
    <div class="alive-card">
      <div class="alive-hdr">
        <h3>⚡ ATIVIDADES DE LOS SANTOS</h3>
        <button class="alive-close" id="aliveCloseBtn">✕</button>
      </div>
      <div id="aliveRankRow" style="display:flex;justify-content:space-between;font-size:12px;color:#cbd5e1;"></div>
      <div class="alive-xp-bar"><div class="alive-xp-fill" id="aliveXpFill"></div></div>
      <div class="alive-tabs">
        <button class="alive-tab on" data-tab="missions">🎯 Missões</button>
        <button class="alive-tab" data-tab="races">🏁 Corridas</button>
        <button class="alive-tab" data-tab="gangs">💀 Gangues</button>
        <button class="alive-tab" data-tab="events">🔥 Eventos</button>
      </div>
      <div id="aliveList"></div>
    </div>
  `;
  document.body.appendChild(modal);

  let activeTab = 'missions';
  modal.querySelector('#aliveCloseBtn').addEventListener('click', () => modal.classList.add('hidden'));
  modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.add('hidden'); });
  modal.querySelectorAll('.alive-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.tab;
      modal.querySelectorAll('.alive-tab').forEach((b2) => b2.classList.toggle('on', b2 === btn));
      renderHubModal();
    });
  });
  hubBtn.addEventListener('click', () => {
    renderHubModal();
    modal.classList.toggle('hidden');
  });

  // ---------- PROGRESSÃO XP / PATENTE / TERRITÓRIOS ----------
  const RANKS = [
    'Novato em LS', 'Cria da Rua', 'Piloto de Fuga', 'Assaltante Pro',
    'Chefe de Bairro', 'Barão do Crime', 'Rei de Los Santos', 'Lenda Absoluta'
  ];
  const TERRITORIES = [
    { id: 'grove', name: 'Grove Street', gang: 'Ballas', reward: 9000, income: 1200, offset: { x: 45, z: 55 } },
    { id: 'downtown', name: 'Downtown LS', gang: 'Vagos', reward: 12000, income: 1600, offset: { x: -55, z: 45 } },
    { id: 'vespucci', name: 'Vespucci Beach', gang: 'Lost MC', reward: 11000, income: 1400, offset: { x: -65, z: -50 } },
    { id: 'vinewood', name: 'Vinewood Hills', gang: 'Máfia', reward: 15000, income: 2000, offset: { x: 60, z: -60 } },
    { id: 'airport', name: 'Aeroporto LS', gang: 'Cartel', reward: 18000, income: 2500, offset: { x: 25, z: -85 } }
  ];

  function ensureAliveSave() {
    const b = B();
    if (!b || !b.save) return null;
    if (typeof b.save.xp !== 'number') b.save.xp = 0;
    if (typeof b.save.level !== 'number') b.save.level = 1;
    if (!Array.isArray(b.save.territories)) b.save.territories = [];
    if (typeof b.save.stuntsDone !== 'number') b.save.stuntsDone = 0;
    if (typeof b.save.racesWon !== 'number') b.save.racesWon = 0;
    return b.save;
  }

  function xpForNextLevel(lv) {
    return 400 + (lv - 1) * 280;
  }

  function addReward(cash, xp, reason) {
    const b = B();
    const s = ensureAliveSave();
    if (!b || !s) return;
    if (cash > 0) s.cash = (s.cash || 0) + Math.round(cash);
    if (xp > 0) {
      s.xp += Math.round(xp);
      let leveled = false;
      while (s.xp >= xpForNextLevel(s.level)) {
        s.xp -= xpForNextLevel(s.level);
        s.level = Math.min(50, s.level + 1);
        leveled = true;
      }
      if (leveled) {
        const rankName = RANKS[Math.min(RANKS.length - 1, Math.floor((s.level - 1) / 3))];
        b.showToast(`⭐ LEVEL UP! Nível ${s.level} — ${rankName}!`, 3200);
        if (b.AudioFX && b.AudioFX.coin) b.AudioFX.coin();
      }
    }
    const lvEl = document.getElementById('hudLevel') || document.querySelector('.lv-badge');
    if (lvEl) lvEl.textContent = `LV ${s.level}`;
    if (b.persistSave) b.persistSave();
    if (b.refreshMoneyUI) b.refreshMoneyUI();
    if (reason) b.showToast(reason, 2600);
  }

  const _camDirTmp = new THREE.Vector3();
  function getDirectionArrowTo(targetPos) {
    const b = B();
    if (!b || !b.player || !b.camera || !targetPos) return '📍';
    b.camera.getWorldDirection(_camDirTmp);
    const camAng = Math.atan2(_camDirTmp.x, _camDirTmp.z);
    const tgtAng = Math.atan2(targetPos.x - b.player.pos.x, targetPos.z - b.player.pos.z);
    let diff = tgtAng - camAng;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    // Em Three.js, diff positivo gira para a esquerda da câmera, negativo para a direita
    const idx = ((Math.round((-diff) / (Math.PI / 4)) % 8) + 8) % 8;
    return ['⬆️', '↗️', '➡️', '↘️', '⬇️', '↙️', '⬅️', '↖️'][idx];
  }

  function setBanner(title, sub, progressPct = null, targetPos = null) {
    if (!title) {
      banner.classList.add('hidden');
      return;
    }
    const arrow = targetPos ? (getDirectionArrowTo(targetPos) + ' ') : '';
    bannerTitle.textContent = arrow + title;
    bannerSub.textContent = sub || '';
    if (typeof progressPct === 'number' && Number.isFinite(progressPct)) {
      bannerBarWrap.style.display = 'block';
      bannerBarFill.style.width = `${Math.max(0, Math.min(100, Math.round(progressPct)))}%`;
    } else {
      bannerBarWrap.style.display = 'none';
    }
    banner.classList.remove('hidden');
  }

  // ---------- HELPERS 3D ----------
  const beaconGeo = new THREE.CylinderGeometry(0.55, 0.55, 22, 12, 1, true);
  const ringGeo = new THREE.RingGeometry(2.6, 3.6, 24);
  const bagGeo = new THREE.BoxGeometry(0.55, 0.36, 0.28);
  const bagMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.7, roughness: 0.3, metalness: 0.6 });
  const cpGeo = new THREE.CylinderGeometry(3.8, 3.8, 10, 18, 1, true);
  const cpMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false });

  function createBeacon(colorHex, x, y, z) {
    const b = B();
    if (!b || !b.scene) return null;
    const grp = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false });
    const cyl = new THREE.Mesh(beaconGeo, mat);
    cyl.position.y = 11;
    grp.add(cyl);
    const rMat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(ringGeo, rMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.25;
    grp.add(ring);
    grp.position.set(x, y, z);
    grp.userData = { noBvh: true };
    b.scene.add(grp);
    return grp;
  }

  function pickAccessibleRoadSpot(p, minDist, maxDist) {
    if (window.BrasilLosSantos && typeof window.BrasilLosSantos.isRoadSurface === 'function') {
      for (let t = 0; t < 40; t++) {
        const ang = Math.random() * Math.PI * 2;
        const dist = minDist + Math.random() * Math.max(8, maxDist - minDist);
        const tx = p.x + Math.cos(ang) * dist;
        const tz = p.z + Math.sin(ang) * dist;
        const h = window.BrasilLosSantos.isRoadSurface(tx, tz, p.y);
        if (h !== null && Math.abs(h - p.y) < 12) {
          return { x: tx, y: h + 0.14, z: tz };
        }
      }
    }
    const ang = Math.random() * Math.PI * 2;
    const dist = (minDist + maxDist) * 0.5;
    const tx = p.x + Math.cos(ang) * dist;
    const tz = p.z + Math.sin(ang) * dist;
    return { x: tx, y: safeGround(tx, tz, p.y) + 0.14, z: tz };
  }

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

  function removeObj(obj) {
    if (obj && obj.parent) obj.parent.remove(obj);
  }

  // ---------- ESTADO GLOBAL DE ATIVIDADES ----------
  let currentActivity = null; // { type, ... }
  let autoEventTimer = 42;
  let incomeTimer = 60;

  function clearActivity(msg) {
    const b = B();
    if (!currentActivity) return;
    if (currentActivity.beacons) currentActivity.beacons.forEach(removeObj);
    if (currentActivity.bags) currentActivity.bags.forEach((bg) => removeObj(bg.mesh));
    if (currentActivity.rivals) currentActivity.rivals.forEach((rv) => removeObj(rv.mesh));
    if (currentActivity.cpMesh) removeObj(currentActivity.cpMesh);
    if (b && b.clearGpsDestination) b.clearGpsDestination();
    currentActivity = null;
    setBanner('', '');
    if (msg && b && b.showToast) b.showToast(msg, 2200);
  }

  // =========================================================================
  // 1) EVENTOS ALEATÓRIOS: ASSALTO RELÂMPAGO & CARRO-FORTE BLINDADO
  // =========================================================================
  function startThiefEvent() {
    const b = B();
    if (!b || !b.player || !b.scene) return;
    clearActivity();
    const p = b.player.pos;
    const ang = Math.random() * Math.PI * 2;
    const dist = 32 + Math.random() * 22;
    const tx = p.x + Math.cos(ang) * dist;
    const tz = p.z + Math.sin(ang) * dist;
    const ty = safeGround(tx, tz, p.y);

    let thief = null;
    if (typeof b.spawnNPC === 'function') {
      try { thief = b.spawnNPC(tx, ty, tz, 'gang'); } catch (_) {}
    }
    if (!thief && b.npcs && b.npcs.length) {
      // Reaproveita um NPC vivo próximo se spawnNPC não retornar objeto
      thief = b.npcs.find((n) => n && !n.dead && n.pos && n.pos.distanceTo(p) < 70);
      if (thief) thief.pos.set(tx, ty, tz);
    }
    if (!thief) return;
    thief.hp = 85;
    thief.aiState = 'flee';
    thief.aiTimer = 45;
    thief.hostileToPlayer = false;

    const bagMesh = new THREE.Mesh(bagGeo, bagMat);
    bagMesh.position.set(tx, ty + 1.15, tz);
    b.scene.add(bagMesh);
    const bc = createBeacon(0xfacc15, tx, ty, tz);
    if (b.setGpsDestination) b.setGpsDestination(tx, tz, 'Assaltante em Fuga');

    currentActivity = {
      type: 'thief',
      thief,
      bags: [{ mesh: bagMesh, dropped: false, cash: 3800 + Math.floor(Math.random() * 2400) }],
      beacons: bc ? [bc] : [],
      timer: 75
    };
    b.showToast('🚨 ASSALTO RELÂMPAGO! Derrube o ladrão e pegue a maleta!', 2800);
  }

  function startArmoredTruckEvent() {
    const b = B();
    if (!b || !b.player || !b.scene) return;
    clearActivity();
    const p = b.player.pos;
    const spot = pickAccessibleRoadSpot(p, 35, 58);
    const tx = spot.x, ty = spot.y, tz = spot.z;

    let truck = null;
    if (typeof b.spawnVehicle === 'function') {
      try { truck = b.spawnVehicle('swat_vehicle', tx, ty + 0.15, tz, Math.random() * Math.PI * 2); } catch (_) {}
      if (!truck) {
        try { truck = b.spawnVehicle('gta5_police3', tx, ty + 0.15, tz, Math.random() * Math.PI * 2); } catch (_) {}
      }
    }
    if (!truck && b.trafficCars && b.trafficCars.length) {
      truck = b.trafficCars.find((tc) => tc && !tc.exploded && tc.pos && tc.pos.distanceTo(p) < 90);
    }
    if (!truck) {
      b.showToast('⚠️ Nenhum carro-forte disponível nesta área.', 1800);
      return;
    }
    truck.hp = 140;
    const bc = createBeacon(0x38bdf8, truck.pos.x, truck.pos.y, truck.pos.z);
    if (b.setGpsDestination) b.setGpsDestination(truck.pos.x, truck.pos.z, 'Carro-Forte Blindado');

    currentActivity = {
      type: 'armored_truck',
      truck,
      looted: false,
      bags: [],
      beacons: bc ? [bc] : [],
      timer: 110
    };
    b.showToast('💰 CARRO-FORTE DETECTADO! Atire/exploda o blindado para saquear R$ 18.000!', 3000);
  }

  // =========================================================================
  // 2) GUERRA DE GANGUES & CONQUISTA DE TERRITÓRIOS
  // =========================================================================
  function startGangWar(territoryId) {
    const b = B();
    if (!b || !b.player || !b.scene) return;
    const terr = TERRITORIES.find((t) => t.id === territoryId) || TERRITORIES[0];
    clearActivity();
    const p = b.player.pos;
    const cx = p.x + terr.offset.x * 0.55;
    const cz = p.z + terr.offset.z * 0.55;
    const cy = safeGround(cx, cz, p.y);

    const enemies = [];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const ex = cx + Math.cos(a) * (7 + Math.random() * 5);
      const ez = cz + Math.sin(a) * (7 + Math.random() * 5);
      const ey = safeGround(ex, ez, cy);
      let npc = null;
      if (typeof b.spawnNPC === 'function') {
        try { npc = b.spawnNPC(ex, ey, ez, 'gang'); } catch (_) {}
      }
      if (!npc && b.npcs && b.npcs.length) {
        npc = b.npcs.find((n) => n && !n.dead && !enemies.includes(n) && !n.isJobNpc);
        if (npc) npc.pos.set(ex, ey, ez);
      }
      if (npc) {
        npc.hp = 95;
        npc.isGangNpc = true;
        npc.hostileToPlayer = true;
        enemies.push(npc);
      }
    }
    if (enemies.length === 0) return;

    const bc = createBeacon(0xef4444, cx, cy, cz);
    if (b.setGpsDestination) b.setGpsDestination(cx, cz, `Guerra: ${terr.name}`);

    currentActivity = {
      type: 'gang_war',
      territory: terr,
      enemies,
      beacons: bc ? [bc] : [],
      timer: 140
    };
    b.showToast(`💀 GUERRA DE GANGUES em ${terr.name}! Elimine os ${enemies.length} membros dos ${terr.gang}!`, 3000);
  }

  // =========================================================================
  // 3) MISSÕES GTA V: ASSALTO A BANCO/LOJA & ROUBO DE SUPERCARRO
  // =========================================================================
  function startBankRobbery() {
    const b = B();
    if (!b || !b.player || !b.scene) return;
    clearActivity();
    const p = b.player.pos;
    const spot = pickAccessibleRoadSpot(p, 28, 46);
    const tx = spot.x, ty = spot.y, tz = spot.z;
    const bc = createBeacon(0x22c55e, tx, ty, tz);
    if (b.setGpsDestination) b.setGpsDestination(tx, tz, 'Cofre do Banco / Loja');

    currentActivity = {
      type: 'bank_robbery',
      stage: 'reach', // reach -> loot -> escape
      target: new THREE.Vector3(tx, ty, tz),
      progress: 0,
      beacons: bc ? [bc] : [],
      timer: 150
    };
    b.showToast('🏦 ASSALTO INICIADO! Vá até o marcador verde para abrir o cofre!', 2800);
  }

  function startCarStealMission() {
    const b = B();
    if (!b || !b.player || !b.scene) return;
    clearActivity();
    const p = b.player.pos;
    const sp1 = pickAccessibleRoadSpot(p, 32, 55);
    const sp2 = pickAccessibleRoadSpot(p, 85, 130);
    const sx = sp1.x, sy = sp1.y, sz = sp1.z;
    const dx = sp2.x, dy = sp2.y, dz = sp2.z;
    const ang = Math.atan2(dx - sx, dz - sz);

    let targetCar = null;
    if (typeof b.spawnVehicle === 'function') {
      const pool = ['gta5_sultan', 'gta5_dominator', 'lexus_lc_500_wald'];
      const pick = pool[Math.floor(Math.random() * pool.length)];
      try { targetCar = b.spawnVehicle(pick, sx, sy + 0.12, sz, ang); } catch (_) {}
    }
    if (!targetCar && b.vehicles && b.vehicles.length) targetCar = b.vehicles[0];
    if (!targetCar) return;

    const bc = createBeacon(0xa855f7, targetCar.pos.x, targetCar.pos.y, targetCar.pos.z);
    if (b.setGpsDestination) b.setGpsDestination(targetCar.pos.x, targetCar.pos.z, 'Supercarro Alvo');

    currentActivity = {
      type: 'car_steal',
      stage: 'steal',
      car: targetCar,
      dropoff: new THREE.Vector3(dx, dy, dz),
      beacons: bc ? [bc] : [],
      timer: 180
    };
    b.showToast('🚗 IMPORT/EXPORT: Roube o supercarro marcado e entregue na oficina!', 3000);
  }

  // =========================================================================
  // 4) CORRIDAS CLANDESTINAS COM 2 RIVAIS IA E CHECKPOINTS DOURADOS
  // =========================================================================
  function startStreetRace(raceIdx = 0) {
    const b = B();
    if (!b || !b.player || !b.scene) return;
    if (!b.player.inCar) {
      b.showToast('🏎️ Entre em um carro ou moto primeiro para iniciar a corrida!', 2400);
      return;
    }
    clearActivity();
    const p = b.player.pos;
    const yaw = b.player.inCar.yaw || 0;
    const fwdX = -Math.sin(yaw), fwdZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw), rightZ = -Math.sin(yaw);

    // Gera 8 checkpoints em circuito aberto/fechado à frente do jogador
    const cps = [];
    const radius = 58 + raceIdx * 18;
    for (let i = 1; i <= 8; i++) {
      const t = (i / 8) * Math.PI * 2;
      const cx = p.x + fwdX * (Math.sin(t) * radius + radius * 0.55) + rightX * ((1 - Math.cos(t)) * radius * 0.72);
      const cz = p.z + fwdZ * (Math.sin(t) * radius + radius * 0.55) + rightZ * ((1 - Math.cos(t)) * radius * 0.72);
      const cy = safeGround(cx, cz, p.y);
      cps.push(new THREE.Vector3(cx, cy, cz));
    }

    // 2 Carros Rivais IA leves (malha esportiva estilizada com faróis e rodas)
    const rivals = [];
    const rivalColors = [0xff1744, 0x00e5ff];
    for (let r = 0; r < 2; r++) {
      const grp = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(1.9, 0.82, 4.2),
        new THREE.MeshStandardMaterial({ color: rivalColors[r], roughness: 0.25, metalness: 0.7 })
      );
      body.position.y = 0.65;
      grp.add(body);
      const cab = new THREE.Mesh(
        new THREE.BoxGeometry(1.55, 0.52, 2.0),
        new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.15, metalness: 0.8 })
      );
      cab.position.set(0, 1.24, -0.2);
      grp.add(cab);
      const sideOff = r === 0 ? -3.4 : 3.4;
      const rx = p.x + rightX * sideOff + fwdX * 2.5;
      const rz = p.z + rightZ * sideOff + fwdZ * 2.5;
      const ry = safeGround(rx, rz, p.y);
      grp.position.set(rx, ry, rz);
      grp.userData = { noBvh: true };
      b.scene.add(grp);
      rivals.push({ mesh: grp, cpIdx: 0, speed: 18.5 + r * 2.2 + raceIdx * 1.4, finished: false });
    }

    const cpMesh = new THREE.Mesh(cpGeo, cpMat);
    cpMesh.position.set(cps[0].x, cps[0].y + 5, cps[0].z);
    cpMesh.userData = { noBvh: true };
    b.scene.add(cpMesh);
    if (b.setGpsDestination) b.setGpsDestination(cps[0].x, cps[0].z, 'Checkpoint 1/8');

    currentActivity = {
      type: 'street_race',
      raceName: ['Circuito Downtown', 'Orla Vespucci', 'Racha do Aeroporto'][raceIdx] || 'Corrida Clandestina',
      cps,
      cpIdx: 0,
      cpMesh,
      rivals,
      beacons: [],
      timer: 160
    };
    b.showToast(`🏁 CORRIDA INICIADA: ${currentActivity.raceName}! Passe pelos 8 checkpoints dourados!`, 2800);
  }

  // =========================================================================
  // 5) 8 RAMPAS STUNT JUMP 3D PELO MAPA
  // =========================================================================
  const stuntRamps = [];
  let stuntState = { active: false, startPos: new THREE.Vector3(), airTime: 0, slowTimer: 0 };

  function ensureStuntRamps() {
    const b = B();
    if (!b || !b.scene || !b.player || stuntRamps.length > 0) return;
    const base = b.player.pos;
    const rampGeo = new THREE.BoxGeometry(4.2, 0.35, 7.5);
    const rampMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45, metalness: 0.3 });
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
    const offsets = [
      { x: 26, z: 32, yaw: 0 }, { x: -38, z: 54, yaw: Math.PI * 0.5 },
      { x: 75, z: -28, yaw: Math.PI }, { x: -72, z: -48, yaw: -Math.PI * 0.5 },
      { x: 115, z: 85, yaw: 0.4 }, { x: -110, z: 95, yaw: 1.9 },
      { x: 45, z: -115, yaw: 2.8 }, { x: -55, z: -120, yaw: -0.6 }
    ];
    for (let i = 0; i < offsets.length; i++) {
      const o = offsets[i];
      const rx = base.x + o.x;
      const rz = base.z + o.z;
      const ry = safeGround(rx, rz, base.y);
      const grp = new THREE.Group();
      const slab = new THREE.Mesh(rampGeo, rampMat);
      slab.rotation.x = -0.26; // Inclinação de salto ~15°
      slab.position.y = 0.85;
      grp.add(slab);
      const arrow = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.4, 5.2), stripeMat);
      arrow.rotation.x = -0.26;
      arrow.position.y = 0.90;
      grp.add(arrow);
      grp.position.set(rx, ry, rz);
      grp.rotation.y = o.yaw;
      grp.userData = { noBvh: true };
      b.scene.add(grp);
      stuntRamps.push({ mesh: grp, pos: new THREE.Vector3(rx, ry, rz), yaw: o.yaw, cool: 0 });
    }
  }

  function tickStuntJumps(dt) {
    const b = B();
    if (!b || !b.player) return;
    ensureStuntRamps();
    if (stuntState.slowTimer > 0) {
      stuntState.slowTimer -= dt;
      if (stuntState.slowTimer <= 0) window._gta5TimeScale = 1.0;
    }
    const car = b.player.inCar;
    for (let i = 0; i < stuntRamps.length; i++) {
      const r = stuntRamps[i];
      if (r.cool > 0) r.cool = Math.max(0, r.cool - dt);
      if (!car || car.isHelicopter || r.cool > 0) continue;
      const dx = car.pos.x - r.pos.x;
      const dz = car.pos.z - r.pos.z;
      if (dx * dx + dz * dz < 14.5 && Math.abs(car.speed || 0) > 12.5) {
        r.cool = 6.0;
        car.velY = Math.max(car.velY || 0, Math.min(13.5, 6.2 + Math.abs(car.speed) * 0.24));
        car.grounded = false;
        stuntState.active = true;
        stuntState.startPos.copy(car.pos);
        stuntState.airTime = 0;
        stuntState.slowTimer = 0.42;
        if (b.vibrate) b.vibrate(40);
        b.showToast('🚀 SALTO ÚNICO!', 1400);
      }
    }
    if (stuntState.active && car) {
      stuntState.airTime += dt;
      if (car.grounded && stuntState.airTime > 0.45) {
        const distM = Math.round(car.pos.distanceTo(stuntState.startPos));
        stuntState.active = false;
        if (distM >= 12) {
          const s = ensureAliveSave();
          if (s) s.stuntsDone = (s.stuntsDone || 0) + 1;
          const prize = Math.min(8000, distM * 120);
          addReward(prize, 140 + distM * 3, `🏆 STUNT JUMP! ${distM}m — +R$ ${prize.toLocaleString('pt-BR')}`);
        }
      } else if (stuntState.airTime > 6.5) {
        stuntState.active = false;
      }
    }
  }

  // =========================================================================
  // 6) POLÍCIA ESCALONADA 3★-5★: FAIXA DE PREGOS + HELICÓPTERO COM HOLOFOTE
  // =========================================================================
  const spikeStrips = [];
  let spikeSpawnCool = 12;
  let policeHeli = null;

  function spawnSpikeStripAhead(car) {
    const b = B();
    if (!b || !b.scene || !car || !car.pos) return;
    const yaw = car.yaw || 0;
    const fwdX = -Math.sin(yaw), fwdZ = -Math.cos(yaw);
    const sx = car.pos.x + fwdX * 52;
    const sz = car.pos.z + fwdZ * 52;
    const sy = safeGround(sx, sz, car.pos.y);

    const grp = new THREE.Group();
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 0.14, 0.55),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.85, roughness: 0.25 })
    );
    bar.position.y = 0.08;
    grp.add(bar);
    const coneMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    const cL = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.75, 6), coneMat);
    cL.position.set(-3.1, 0.38, 0);
    const cR = cL.clone();
    cR.position.x = 3.1;
    grp.add(cL, cR);

    grp.position.set(sx, sy, sz);
    grp.rotation.y = yaw;
    grp.userData = { noBvh: true };
    b.scene.add(grp);
    spikeStrips.push({ mesh: grp, pos: new THREE.Vector3(sx, sy, sz), life: 28, triggered: false });
    b.showToast('⚠️ BLOQUEIO POLICIAL! Faixa de pregos na pista à frente!', 2400);
  }

  function ensurePoliceHeli() {
    const b = B();
    if (!b || !b.scene || !b.player || policeHeli) return;
    const grp = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 1.6, 6.2),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.6 })
    );
    grp.add(body);
    const tail = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.7, 5.2),
      new THREE.MeshStandardMaterial({ color: 0x1e293b })
    );
    tail.position.set(0, 0.2, 4.8);
    grp.add(tail);
    const rotor = new THREE.Mesh(
      new THREE.BoxGeometry(10.5, 0.08, 0.45),
      new THREE.MeshBasicMaterial({ color: 0x94a3b8 })
    );
    rotor.position.set(0, 1.15, 0);
    grp.add(rotor);
    // Cone de holofote policial varrendo o chão!
    const spotCone = new THREE.Mesh(
      new THREE.ConeGeometry(7.5, 34, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })
    );
    spotCone.position.set(0, -17.5, 0);
    grp.add(spotCone);

    grp.position.set(b.player.pos.x + 35, b.player.pos.y + 34, b.player.pos.z + 35);
    grp.userData = { noBvh: true };
    b.scene.add(grp);
    policeHeli = { mesh: grp, rotor, angle: 0, hp: 160, shotCool: 3.5 };
    b.showToast('🚁 HELICÓPTERO DA POLÍCIA NO AR! (4★+) Holofote travado em você!', 3000);
  }

  function removePoliceHeli() {
    if (!policeHeli) return;
    removeObj(policeHeli.mesh);
    policeHeli = null;
  }

  function tickPoliceEscalation(dt) {
    const b = B();
    if (!b || !b.player) return;
    const wanted = b.player.wanted || 0;
    const car = b.player.inCar;

    // 3★+: Faixa de pregos na avenida
    if (wanted >= 3 && car && !car.isHelicopter && Math.abs(car.speed || 0) > 10.5) {
      spikeSpawnCool -= dt;
      if (spikeSpawnCool <= 0) {
        spikeSpawnCool = 24;
        spawnSpikeStripAhead(car);
      }
    }
    for (let i = spikeStrips.length - 1; i >= 0; i--) {
      const sp = spikeStrips[i];
      sp.life -= dt;
      if (!sp.triggered && car && !car.isHelicopter) {
        const d = Math.hypot(car.pos.x - sp.pos.x, car.pos.z - sp.pos.z);
        if (d < 3.4) {
          sp.triggered = true;
          if (typeof b.applyBulletDamageToVehicle === 'function') {
            // Estoura 2 pneus (dianteiro esq + dir) instantaneamente!
            const yaw = car.yaw || 0;
            const rx = Math.cos(yaw), rz = -Math.sin(yaw);
            const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
            const hitL = new THREE.Vector3(car.pos.x + rx * 0.9 + fx * 1.4, car.pos.y + 0.25, car.pos.z + rz * 0.9 + fz * 1.4);
            const hitR = new THREE.Vector3(car.pos.x - rx * 0.9 + fx * 1.4, car.pos.y + 0.25, car.pos.z - rz * 0.9 + fz * 1.4);
            b.applyBulletDamageToVehicle(car, hitL, new THREE.Vector3(0, 1, 0), 50, null, null);
            b.applyBulletDamageToVehicle(car, hitR, new THREE.Vector3(0, 1, 0), 50, null, null);
          }
          if (b.spawnCrashSparksAndDebris) b.spawnCrashSparksAndDebris(car.pos.clone(), new THREE.Vector3(0, 1, 0), 65);
          if (b.vibrate) b.vibrate(120);
          b.showToast('💥 VOCÊ PASSOU NA FAIXA DE PREGOS! Pneus furados!', 2600);
        }
      }
      if (sp.life <= 0) {
        removeObj(sp.mesh);
        spikeStrips.splice(i, 1);
      }
    }

    // 4★+: Helicóptero policial com holofote
    if (wanted >= 4 && !b.player.dead) {
      ensurePoliceHeli();
      if (policeHeli) {
        policeHeli.angle += dt * 0.52;
        policeHeli.rotor.rotation.y += dt * 26;
        const targetX = b.player.pos.x + Math.cos(policeHeli.angle) * 24;
        const targetZ = b.player.pos.z + Math.sin(policeHeli.angle) * 24;
        const targetY = b.player.pos.y + 30;
        policeHeli.mesh.position.x += (targetX - policeHeli.mesh.position.x) * Math.min(1, dt * 2.2);
        policeHeli.mesh.position.y += (targetY - policeHeli.mesh.position.y) * Math.min(1, dt * 2.2);
        policeHeli.mesh.position.z += (targetZ - policeHeli.mesh.position.z) * Math.min(1, dt * 2.2);
        policeHeli.mesh.lookAt(b.player.pos.x, policeHeli.mesh.position.y, b.player.pos.z);

        policeHeli.shotCool -= dt;
        if (policeHeli.shotCool <= 0) {
          policeHeli.shotCool = 4.2;
          if (b.spawnCrashSparksAndDebris) {
            const nearPt = new THREE.Vector3(
              b.player.pos.x + (Math.random() - 0.5) * 4.5,
              b.player.pos.y + 0.3,
              b.player.pos.z + (Math.random() - 0.5) * 4.5
            );
            b.spawnCrashSparksAndDebris(nearPt, new THREE.Vector3(0, 1, 0), 26);
          }
          if (!car && Math.random() < 0.35 && b.player.hp > 15) {
            b.player.hp = Math.max(8, b.player.hp - 6);
            const hpEl = document.getElementById('hpFill');
            if (hpEl) hpEl.style.width = `${b.player.hp}%`;
          }
        }
      }
    } else if (policeHeli) {
      removePoliceHeli();
    }
  }

  // =========================================================================
  // 7) NPCs SE RENDENDO (MIXAMO npc_hands_up) AO MIRAR NELES
  // =========================================================================
  let surrenderCheckCool = 0;
  function tickNpcSurrender(dt) {
    const b = B();
    if (!b || !b.player || !b.npcs) return;
    surrenderCheckCool -= dt;
    if (surrenderCheckCool > 0) return;
    surrenderCheckCool = 0.25;
    const aimingArmed = Boolean(b.player.aiming && b.player.weaponEquippedId && !b.player.inCar);
    if (!aimingArmed) return;
    const p = b.player.pos;
    const fwdX = -Math.sin(b.player.yaw || 0);
    const fwdZ = -Math.cos(b.player.yaw || 0);
    for (let i = 0; i < b.npcs.length; i++) {
      const n = b.npcs[i];
      if (!n || n.dead || n.isCopNpc || n.isGangNpc || n.isJobNpc || !n.pos) continue;
      const dx = n.pos.x - p.x;
      const dz = n.pos.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d > 10.5 || d < 0.8) continue;
      const dot = (dx * fwdX + dz * fwdZ) / d;
      if (dot > 0.72) {
        n.npcMood = 'hands_up';
        n.aiState = 'idle_look';
        n.aiTimer = 4.5;
        n.yaw = Math.atan2(dx, dz);
      }
    }
  }

  // =========================================================================
  // TICK DA ATIVIDADE ATIVA
  // =========================================================================
  function tickActivity(dt) {
    const b = B();
    if (!b || !b.player || !currentActivity) return;
    const p = b.player.pos;
    currentActivity.timer -= dt;
    if (currentActivity.timer <= 0) {
      clearActivity('⏱️ Tempo da atividade esgotado!');
      return;
    }

    if (currentActivity.type === 'thief') {
      const th = currentActivity.thief;
      const bag = currentActivity.bags[0];
      if (!th || !th.pos) { clearActivity(); return; }
      const d = Math.round(p.distanceTo(bag.mesh.position));
      if (!th.dead && !bag.dropped) {
        bag.mesh.position.set(th.pos.x, th.pos.y + 1.18, th.pos.z);
        bag.mesh.rotation.y += dt * 3.0;
        if (currentActivity.beacons[0]) currentActivity.beacons[0].position.set(th.pos.x, th.pos.y, th.pos.z);
        setBanner(`ASSALTO RELÂMPAGO (${d}m)`, `Passo 1/2: Derrube o ladrão em fuga • Prêmio: R$ ${bag.cash.toLocaleString('pt-BR')}`, null, th.pos);
      } else {
        if (!bag.dropped) {
          bag.dropped = true;
          bag.mesh.position.set(th.pos.x, safeGround(th.pos.x, th.pos.z, th.pos.y) + 0.3, th.pos.z);
        }
        bag.mesh.rotation.y += dt * 4.0;
        setBanner(`PEGUE A MALETA (${d}m)`, `Passo 2/2: Passe por cima da maleta dourada!`, 50, bag.mesh.position);
        if (d < 2.8) {
          addReward(bag.cash, 220, `💰 Maleta recuperada! +R$ ${bag.cash.toLocaleString('pt-BR')} (+220 XP)`);
          clearActivity();
        }
      }
    } else if (currentActivity.type === 'armored_truck') {
      const tr = currentActivity.truck;
      if (!tr || !tr.pos) { clearActivity(); return; }
      if (!currentActivity.looted) {
        const d = Math.round(p.distanceTo(tr.pos));
        if (currentActivity.beacons[0]) currentActivity.beacons[0].position.set(tr.pos.x, tr.pos.y, tr.pos.z);
        const hpNow = Math.max(0, Math.round(tr.hp || 0));
        setBanner(`CARRO-FORTE (${d}m)`, `Passo 1/2: Atire ou exploda o blindado • Blindagem: ${hpNow}%`, 100 - Math.min(100, hpNow), tr.pos);
        if (tr.exploded || (tr.hp !== undefined && tr.hp <= 35)) {
          currentActivity.looted = true;
          b.player.wanted = Math.max(b.player.wanted || 0, 3);
          b.player.wantedTimer = 45;
          for (let i = 0; i < 3; i++) {
            const bm = new THREE.Mesh(bagGeo, bagMat);
            const a = (i / 3) * Math.PI * 2;
            const bx = tr.pos.x + Math.cos(a) * 3.0;
            const bz = tr.pos.z + Math.sin(a) * 3.0;
            bm.position.set(bx, safeGround(bx, bz, tr.pos.y) + 0.32, bz);
            b.scene.add(bm);
            currentActivity.bags.push({ mesh: bm, taken: false, cash: 6000 });
          }
          b.showToast('💥 PORTAS ABERTAS! Pegue os 3 malotes de R$ 6.000 e fuja da polícia (3★)!', 3000);
        }
      } else {
        let left = 0;
        for (const bg of currentActivity.bags) {
          if (bg.taken) continue;
          left++;
          bg.mesh.rotation.y += dt * 4.0;
          if (p.distanceTo(bg.mesh.position) < 2.8) {
            bg.taken = true;
            removeObj(bg.mesh);
            addReward(bg.cash, 160, `💵 Malote coletado! +R$ ${bg.cash.toLocaleString('pt-BR')}`);
          }
        }
        const totalBags = currentActivity.bags.length || 3;
        const nextBag = currentActivity.bags.find((bg) => !bg.taken);
        setBanner('SAQUEIE OS MALOTES', `Passo 2/2: Pegue os malotes dourados (${totalBags - left}/${totalBags})`, ((totalBags - left) / totalBags) * 100, nextBag ? nextBag.mesh.position : null);
        if (left === 0) clearActivity('✅ Carro-Forte saqueado por completo!');
      }
    } else if (currentActivity.type === 'gang_war') {
      const alive = currentActivity.enemies.filter((e) => e && !e.dead);
      const totalE = currentActivity.enemies.length || 1;
      const doneE = totalE - alive.length;
      const nearE = alive[0] || null;
      setBanner(`GUERRA: ${currentActivity.territory.name}`, `Elimine a gangue rival: ${doneE}/${totalE} abatidos`, (doneE / totalE) * 100, nearE ? nearE.pos : null);
      if (alive.length === 0) {
        const s = ensureAliveSave();
        const tid = currentActivity.territory.id;
        if (s && !s.territories.includes(tid)) s.territories.push(tid);
        addReward(
          currentActivity.territory.reward,
          380,
          `🏴 ${currentActivity.territory.name} CONQUISTADO! +R$ ${currentActivity.territory.reward.toLocaleString('pt-BR')} (+R$ ${currentActivity.territory.income}/min)`
        );
        clearActivity();
      }
    } else if (currentActivity.type === 'bank_robbery') {
      const d = Math.round(p.distanceTo(currentActivity.target));
      if (currentActivity.stage === 'reach') {
        setBanner(`ASSALTO AO COFRE (${d}m)`, `Passo 1/3: Entre no anel verde no chão`, 0, currentActivity.target);
        if (d < 5.5) {
          currentActivity.stage = 'loot';
          b.player.wanted = Math.max(b.player.wanted || 0, 3);
          b.player.wantedTimer = 45;
          b.showToast('🚨 ALARME DISPARADO! Fique dentro do anel verde por 10s para saquear!', 2800);
        }
      } else if (currentActivity.stage === 'loot') {
        if (d < 9.5) currentActivity.progress += dt * 10;
        const pct = Math.min(100, Math.round(currentActivity.progress));
        setBanner(`SAQUEANDO COFRE (${pct}%)`, `Passo 2/3: Mantenha-se dentro do anel verde!`, pct, currentActivity.target);
        if (pct >= 100) {
          currentActivity.stage = 'escape';
          currentActivity.beacons.forEach(removeObj);
          currentActivity.beacons = [];
          addReward(20000, 300, '💰 R$ 20.000 no bolso! Agora despiste a polícia para ganhar +R$ 10.000!');
        }
      } else if (currentActivity.stage === 'escape') {
        const w = b.player.wanted || 0;
        setBanner(`FUJA DA POLÍCIA (${w}★)`, `Passo 3/3: Zere as estrelas para bônus de +R$ 10.000`, 100 - w * 20, null);
        if (w === 0) {
          addReward(10000, 350, '🏆 FUGA PERFEITA! Bônus +R$ 10.000 (+350 XP)');
          clearActivity();
        }
      }
    } else if (currentActivity.type === 'car_steal') {
      const car = currentActivity.car;
      if (!car || car.exploded) { clearActivity('❌ O supercarro foi destruído!'); return; }
      if (currentActivity.stage === 'steal') {
        const d = Math.round(p.distanceTo(car.pos));
        setBanner(`ROUBO DE SUPERCARRO (${d}m)`, `Passo 1/2: Entre no supercarro no anel roxo`, 25, car.pos);
        if (b.player.inCar === car) {
          currentActivity.stage = 'deliver';
          b.player.wanted = Math.max(b.player.wanted || 0, 2);
          b.player.wantedTimer = 35;
          currentActivity.beacons.forEach(removeObj);
          const bc = createBeacon(0x22c55e, currentActivity.dropoff.x, currentActivity.dropoff.y, currentActivity.dropoff.z);
          currentActivity.beacons = bc ? [bc] : [];
          if (b.setGpsDestination) b.setGpsDestination(currentActivity.dropoff.x, currentActivity.dropoff.z, 'Entrega da Oficina');
          b.showToast('🚨 Polícia acionada! Leve o supercarro até o anel verde!', 2600);
        }
      } else {
        const d = Math.round(car.pos.distanceTo(currentActivity.dropoff));
        setBanner(`ENTREGUE O SUPERCARRO (${d}m)`, `Passo 2/2: Pare dentro do anel verde na oficina`, 75, currentActivity.dropoff);
        if (d < 8.5 && b.player.inCar === car) {
          addReward(22000, 500, '🏆 ENTREGA CONCLUÍDA! +R$ 22.000 (+500 XP)');
          clearActivity();
        }
      }
    } else if (currentActivity.type === 'street_race') {
      const cp = currentActivity.cps[currentActivity.cpIdx];
      const d = Math.round(p.distanceTo(cp));
      // Atualiza rivais IA
      let aheadCount = 0;
      for (const rv of currentActivity.rivals) {
        if (rv.finished) { aheadCount++; continue; }
        const rcp = currentActivity.cps[rv.cpIdx];
        const rdx = rcp.x - rv.mesh.position.x;
        const rdz = rcp.z - rv.mesh.position.z;
        const rd = Math.hypot(rdx, rdz);
        if (rd < 4.5) {
          rv.cpIdx++;
          if (rv.cpIdx >= currentActivity.cps.length) rv.finished = true;
        } else {
          rv.mesh.position.x += (rdx / rd) * rv.speed * dt;
          rv.mesh.position.z += (rdz / rd) * rv.speed * dt;
          rv.mesh.position.y = safeGround(rv.mesh.position.x, rv.mesh.position.z, rv.mesh.position.y);
          rv.mesh.rotation.y = Math.atan2(rdx, rdz);
        }
        if (rv.cpIdx > currentActivity.cpIdx || (rv.cpIdx === currentActivity.cpIdx && rd < d)) aheadCount++;
      }
      const posPlace = aheadCount + 1;
      setBanner(`${currentActivity.raceName} • ${posPlace}º/3 (${d}m)`, `Checkpoint ${currentActivity.cpIdx + 1}/${currentActivity.cps.length}`, (currentActivity.cpIdx / currentActivity.cps.length) * 100, cp);
      if (d < 7.5) {
        currentActivity.cpIdx++;
        if (b.AudioFX && b.AudioFX.coin) b.AudioFX.coin();
        if (currentActivity.cpIdx >= currentActivity.cps.length) {
          const prize = posPlace === 1 ? 14000 : (posPlace === 2 ? 6000 : 2000);
          const s = ensureAliveSave();
          if (s && posPlace === 1) s.racesWon = (s.racesWon || 0) + 1;
          addReward(prize, posPlace === 1 ? 420 : 180, `🏆 CORRIDA FINALIZADA (${posPlace}º lugar)! +R$ ${prize.toLocaleString('pt-BR')}`);
          clearActivity();
        } else {
          const next = currentActivity.cps[currentActivity.cpIdx];
          currentActivity.cpMesh.position.set(next.x, next.y + 5, next.z);
          if (b.setGpsDestination) b.setGpsDestination(next.x, next.z, `Checkpoint ${currentActivity.cpIdx + 1}/${currentActivity.cps.length}`);
        }
      }
    }
  }

  // ---------- RENDER DO PAINEL DE ATIVIDADES ----------
  function renderHubModal() {
    const s = ensureAliveSave() || { level: 1, xp: 0, territories: [], stuntsDone: 0, racesWon: 0 };
    const need = xpForNextLevel(s.level);
    const rankName = RANKS[Math.min(RANKS.length - 1, Math.floor((s.level - 1) / 3))];
    modal.querySelector('#aliveRankRow').innerHTML =
      `<span>⭐ <b>LV ${s.level}</b> — ${rankName}</span><span>${s.xp}/${need} XP</span>`;
    modal.querySelector('#aliveXpFill').style.width = `${Math.min(100, Math.round((s.xp / need) * 100))}%`;

    const list = modal.querySelector('#aliveList');
    const items = [];
    if (activeTab === 'missions') {
      items.push({ title: '🏦 Assalto ao Banco / Cofre', desc: 'Saqueie o cofre e despiste a polícia (3★) — até R$ 30.000', btn: 'INICIAR', cls: 'danger', fn: startBankRobbery });
      items.push({ title: '🚗 Roubo de Supercarro (Import/Export)', desc: 'Roube o veículo de luxo e entregue na oficina — R$ 22.000', btn: 'INICIAR', cls: 'warn', fn: startCarStealMission });
      if (currentActivity) {
        items.push({ title: '❌ Cancelar Atividade Atual', desc: 'Limpa o marcador e encerra a missão em andamento', btn: 'CANCELAR', cls: 'danger', fn: () => clearActivity('Atividade cancelada.') });
      }
    } else if (activeTab === 'races') {
      items.push({ title: '🏁 Circuito Downtown (8 CPs)', desc: 'Contra 2 rivais IA • Prêmio 1º lugar: R$ 14.000', btn: 'CORRER', cls: '', fn: () => startStreetRace(0) });
      items.push({ title: '🌊 Orla Vespucci (8 CPs)', desc: 'Curvas rápidas + 2 rivais IA • Prêmio: R$ 14.000', btn: 'CORRER', cls: '', fn: () => startStreetRace(1) });
      items.push({ title: '✈️ Racha do Aeroporto (8 CPs)', desc: 'Alta velocidade + 2 rivais IA • Prêmio: R$ 14.000', btn: 'CORRER', cls: 'warn', fn: () => startStreetRace(2) });
    } else if (activeTab === 'gangs') {
      for (const t of TERRITORIES) {
        const owned = s.territories.includes(t.id);
        items.push({
          title: `${owned ? '✅' : '💀'} ${t.name} (${t.gang})`,
          desc: owned ? `Conquistado! Gera R$ ${t.income}/min automaticamente` : `Elimine a gangue — Prêmio R$ ${t.reward.toLocaleString('pt-BR')} + R$ ${t.income}/min`,
          btn: owned ? 'DEFENDER' : 'CONQUISTAR',
          cls: owned ? '' : 'danger',
          fn: () => startGangWar(t.id)
        });
      }
    } else {
      items.push({ title: '🚨 Assalto Relâmpago na Rua', desc: 'Persiga o ladrão em fuga e recupere a maleta — até R$ 6.000', btn: 'ATIVAR', cls: 'warn', fn: startThiefEvent });
      items.push({ title: '💰 Carro-Forte Blindado', desc: 'Intercepte o blindado e saqueie 3 malotes — R$ 18.000 (3★)', btn: 'ATIVAR', cls: 'danger', fn: startArmoredTruckEvent });
      items.push({ title: `🚀 Rampas Stunt Jump (${s.stuntsDone || 0} feitos)`, desc: '8 rampas amarelas espalhadas ao redor! Suba acima de 45 km/h para voar e ganhar R$', btn: 'OK', cls: '', fn: () => {} });
    }

    list.innerHTML = '';
    for (const it of items) {
      const row = document.createElement('div');
      row.className = 'alive-item';
      row.innerHTML = `<div><div class="alive-item-title">${it.title}</div><div class="alive-item-desc">${it.desc}</div></div>`;
      const btn = document.createElement('button');
      btn.className = 'alive-go ' + (it.cls || '');
      btn.textContent = it.btn;
      btn.addEventListener('click', () => {
        modal.classList.add('hidden');
        it.fn();
      });
      row.appendChild(btn);
      list.appendChild(row);
    }
  }

  // ---------- CONVITE DE MISSÃO (SÓ INICIA SE O JOGADOR ACEITAR!) ----------
  let pendingInvite = null;
  const inviteBox = document.createElement('div');
  inviteBox.id = 'aliveInvite';
  inviteBox.className = 'hidden';
  inviteBox.innerHTML = `
    <div class="alive-inv-badge" id="aliveInvBadge">📡 CONVITE DE MISSÃO</div>
    <div class="alive-inv-title" id="aliveInvTitle">Missão Disponível</div>
    <div class="alive-inv-desc" id="aliveInvDesc"></div>
    <div class="alive-inv-bar"><div class="alive-inv-bar-fill" id="aliveInvFill"></div></div>
    <div class="alive-inv-actions">
      <button type="button" class="alive-inv-accept" id="aliveInvAccept">✅ ACEITAR</button>
      <button type="button" class="alive-inv-decline" id="aliveInvDecline">❌ RECUSAR</button>
    </div>
  `;
  document.body.appendChild(inviteBox);

  function closeMissionInvite() {
    pendingInvite = null;
    inviteBox.classList.add('hidden');
  }

  function offerMissionInvite(opts) {
    if (!opts || typeof opts.onAccept !== 'function') return;
    const b = B();
    const maxT = Math.max(6, opts.timeoutSec || 16);
    pendingInvite = {
      timer: maxT,
      maxTimer: maxT,
      onAccept: opts.onAccept,
      onDecline: opts.onDecline || null
    };
    const badgeEl = document.getElementById('aliveInvBadge');
    const titleEl = document.getElementById('aliveInvTitle');
    const descEl = document.getElementById('aliveInvDesc');
    const fillEl = document.getElementById('aliveInvFill');
    if (badgeEl) badgeEl.textContent = opts.badge || '📡 CONVITE DE MISSÃO';
    if (titleEl) titleEl.textContent = opts.title || 'Nova Missão';
    if (descEl) descEl.textContent = opts.desc || 'Aceite para iniciar esta missão.';
    if (fillEl) fillEl.style.width = '100%';
    inviteBox.classList.remove('hidden');
    if (b && b.AudioFX && b.AudioFX.beep) b.AudioFX.beep(740, 0.08, 'triangle', 0.09);
  }

  document.getElementById('aliveInvAccept').onclick = () => {
    const fn = pendingInvite && pendingInvite.onAccept;
    closeMissionInvite();
    if (typeof fn === 'function') fn();
  };
  document.getElementById('aliveInvDecline').onclick = () => {
    const fn = pendingInvite && pendingInvite.onDecline;
    closeMissionInvite();
    const b = B();
    if (b && b.showToast) b.showToast('❌ Missão recusada.', 1800);
    if (typeof fn === 'function') fn();
  };

  // ---------- TICK PRINCIPAL ----------
  function tick(dt) {
    const b = B();
    if (!b || !b.player) return;
    const playing = !b.getGameMode || b.getGameMode() === 'playing';
    if (tick._lastPlaying !== playing) {
      tick._lastPlaying = playing;
      hubBtn.classList.toggle('hidden', !playing);
      if (!playing) {
        banner.classList.add('hidden');
        closeMissionInvite();
      }
    }
    if (!playing) return;

    if (pendingInvite) {
      pendingInvite.timer -= dt;
      const fillEl = document.getElementById('aliveInvFill');
      if (fillEl) {
        const pct = Math.max(0, Math.min(100, (pendingInvite.timer / pendingInvite.maxTimer) * 100));
        fillEl.style.width = pct.toFixed(1) + '%';
      }
      if (pendingInvite.timer <= 0) closeMissionInvite();
    }

    tickStuntJumps(dt);
    tickPoliceEscalation(dt);
    tickNpcSurrender(dt);
    tickActivity(dt);

    // Renda passiva automática de territórios conquistados (1x por minuto)
    const s = ensureAliveSave();
    if (s && s.territories.length > 0) {
      incomeTimer -= dt;
      if (incomeTimer <= 0) {
        incomeTimer = 60;
        let totalInc = 0;
        for (const tid of s.territories) {
          const found = TERRITORIES.find((t) => t.id === tid);
          if (found) totalInc += found.income;
        }
        if (totalInc > 0) addReward(totalInc, 40, `🏴 Renda dos Territórios: +R$ ${totalInc.toLocaleString('pt-BR')}`);
      }
    }

    // Eventos espontâneos na rua: NUNCA começam sozinhos — apenas oferecem convite para o jogador ACEITAR ou RECUSAR!
    const storyBusy = Boolean(window.BrasilMissions && window.BrasilMissions.isActive && window.BrasilMissions.isActive());
    if (!currentActivity && !pendingInvite && !storyBusy && (b.player.wanted || 0) === 0 && !b.player.dead) {
      autoEventTimer -= dt;
      if (autoEventTimer <= 0) {
        autoEventTimer = 78 + Math.random() * 34;
        if (Math.random() < 0.55) {
          offerMissionInvite({
            badge: '🚨 ALERTA NA CIDADE • OPCIONAL',
            title: 'Assalto Relâmpago na Rua',
            desc: 'Um ladrão fugiu com uma maleta de dinheiro por perto. Prêmio: até R$ 6.000.',
            timeoutSec: 15,
            onAccept: startThiefEvent
          });
        } else {
          offerMissionInvite({
            badge: '💰 OPORTUNIDADE • OPCIONAL',
            title: 'Carro-Forte Blindado Avistado',
            desc: 'Intercepte o carro-forte e saqueie 3 malotes de dinheiro. Prêmio: R$ 18.000 (3★).',
            timeoutSec: 15,
            onAccept: startArmoredTruckEvent
          });
        }
      }
    }
  }

  window.BrasilAliveEvents = {
    tick,
    openHub: () => { renderHubModal(); modal.classList.remove('hidden'); },
    offerMissionInvite,
    closeMissionInvite,
    startThiefEvent,
    startArmoredTruckEvent,
    startGangWar,
    startBankRobbery,
    startCarStealMission,
    startStreetRace,
    addReward
  };
})();
