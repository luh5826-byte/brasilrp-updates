(() => {
  'use strict';

  const API_BASE = 'https://brasilrp-server.onrender.com';
  const $ = (id) => document.getElementById(id);
  function B() { return window.BrasilRPBridge; }

  const VEHICLE_SHOP = [
    { key: 'gta5_adder',            glb: 'models/vehicles/gta5_adder.glb',            name: 'Truffade Adder (GTA V)',    desc: 'Supercarro • 348 km/h',  price: 0,     coins: 0,   icon: '🏎️', stats: [['Velocidade', 99], ['Aceleração', 98], ['Resistência', 86]] },
    { key: 'gta5_entityxf',         glb: 'models/vehicles/gta5_entityxf.glb',         name: 'Överflöd Entity XF (GTA V)',desc: 'Supercarro • 352 km/h',  price: 0,     coins: 0,   icon: '🏎️', stats: [['Velocidade', 100], ['Aceleração', 99], ['Resistência', 85]] },
    { key: 'gta5_cheetah',          glb: 'models/vehicles/gta5_cheetah.glb',          name: 'Grotti Cheetah (GTA V)',    desc: 'Supercarro • 344 km/h',  price: 0,     coins: 0,   icon: '🏎️', stats: [['Velocidade', 98], ['Aceleração', 97], ['Resistência', 84]] },
    { key: 'gta5_infernus',         glb: 'models/vehicles/gta5_infernus.glb',         name: 'Pegassi Infernus (GTA V)',  desc: 'Supercarro • 340 km/h',  price: 0,     coins: 0,   icon: '🏎️', stats: [['Velocidade', 97], ['Aceleração', 96], ['Resistência', 84]] },
    { key: 'gta5_vacca',            glb: 'models/vehicles/gta5_vacca.glb',            name: 'Pegassi Vacca (GTA V)',     desc: 'Supercarro • 332 km/h',  price: 0,     coins: 0,   icon: '🏎️', stats: [['Velocidade', 95], ['Aceleração', 94], ['Resistência', 84]] },
    { key: 'gta5_banshee',          glb: 'models/vehicles/gta5_banshee.glb',          name: 'Bravado Banshee (GTA V)',   desc: 'Esportivo • 315 km/h',   price: 0,     coins: 0,   icon: '🏎️', stats: [['Velocidade', 92], ['Aceleração', 91], ['Resistência', 82]] },
    { key: 'gta5_buffalo2',         glb: 'models/vehicles/gta5_buffalo2.glb',         name: 'Buffalo S (Franklin)',      desc: 'Esportivo • 285 km/h',   price: 0,     coins: 0,   icon: '🚗', stats: [['Velocidade', 88], ['Aceleração', 89], ['Resistência', 90]] },
    { key: 'gta5_police3',          glb: 'models/vehicles/gta5_police3.glb',          name: 'Interceptor LSPD',          desc: 'Viatura GTA V • 265 km/h',price: 0,    coins: 0,   icon: '🚓', stats: [['Velocidade', 86], ['Aceleração', 88], ['Resistência', 94]] },
    { key: 'gta5_bati',             glb: 'models/vehicles/gta5_bati.glb',             name: 'Pegassi Bati 801',          desc: 'Moto GTA V • 295 km/h',  price: 0,     coins: 0,   icon: '🏍️', stats: [['Velocidade', 93], ['Aceleração', 99], ['Agilidade', 98]] },
    { key: 'gta5_sanchez',          glb: 'models/vehicles/gta5_sanchez.glb',          name: 'Maibatsu Sanchez',          desc: 'Trilha GTA V • 215 km/h',price: 0,     coins: 0,   icon: '🏍️', stats: [['Velocidade', 78], ['Aceleração', 92], ['Off-Road', 99]] },
    { key: 'car_gol',               glb: 'models/vehicles/gol_gti_g2.glb',            name: 'Gol Bola GTi G2',           desc: 'Clássico BR • Turbo',    price: 0,     coins: 0,   icon: '🚗', stats: [['Velocidade', 76], ['Aceleração', 78], ['Resistência', 74]] },
    { key: 'lexus_lc_500_wald',     glb: 'models/vehicles/lexus_lc_500_wald.glb',     name: 'Lexus LC 500 Wald',         desc: 'V8 477cv • 270 km/h',    price: 28000, coins: 95,  icon: '🚘', stats: [['Velocidade', 88], ['Aceleração', 86], ['Resistência', 88]] },
    { key: 'toyota_gr_supra_gt300', glb: 'models/vehicles/toyota_gr_supra_gt300.glb', name: 'Supra GT300 Corrida',       desc: 'Corrida GT • 296 km/h',  price: 45000, coins: 150, icon: '🏁', stats: [['Velocidade', 98], ['Aceleração', 97], ['Resistência', 78]] },
    { key: 'helicopter',            glb: 'models/vehicles/helicopter.glb',            name: 'Helicóptero Executivo',     desc: 'Voo Livre • 400 km/h',   price: 85000, coins: 240, icon: '🚁', stats: [['Velocidade', 100], ['Altitude', 100], ['Blindagem', 92]] }
  ];

  const VIP_PACKS = [
    { id: 'pack_cash_10k',  kind3d: 'cash',     name: 'Maleta R$ 10.000',   desc: 'Converte BRP Coins em dinheiro na hora', coins: 25,  icon: '💵', grant: { cash: 10000 }, stats: [['Dinheiro', 40], ['Entrega', 100]] },
    { id: 'pack_cash_30k',  kind3d: 'cash',     name: 'Maleta R$ 30.000',   desc: 'Melhor custo-benefício em dinheiro RP',  coins: 60,  icon: '💰', grant: { cash: 30000 }, stats: [['Dinheiro', 72], ['Custo-Benefício', 95]] },
    { id: 'pack_cash_100k', kind3d: 'vault',    name: 'Cofre R$ 100.000',   desc: 'Fortuna instantânea no banco',           coins: 150, icon: '🏦', grant: { bank: 100000 }, stats: [['Dinheiro', 100], ['Status VIP', 100]] },
    { id: 'pack_tactical',  kind3d: 'tactical', name: 'Pacote Tático VIP',  desc: '3x Kit Médico + 3x Energético + Colete 100% + Taser', coins: 30, icon: '🎖️', grant: { tactical: true }, stats: [['Cura & Energia', 100], ['Combate RP', 95]] }
  ];

  const REWARD_VIDEOS = [
    { type: 'cash',         kind3d: 'cash',   icon: '💵', title: '+R$ 3.500 Dinheiro RP', desc: 'Assista um vídeo rápido e ganhe dinheiro na hora', stats: [['Recompensa', 80], ['Custo', 100]] },
    { type: 'coins',        kind3d: 'coin',   icon: '💎', title: '+15 BRP Coins VIP',     desc: 'Acumule moedas VIP grátis para carros e pacotes', stats: [['Moeda VIP', 90], ['Raridade', 95]] },
    { type: 'supply',       kind3d: 'supply', icon: '📦', title: 'Kit Sobrevivência',     desc: '+1 Kit Médico, +1 Energético, Colete 100% e +30 balas', stats: [['Sobrevivência', 100], ['Munição', 75]] },
    { type: 'repair',       kind3d: 'nitro',  icon: '🔧', title: 'Reparo + Nitro 150%',   desc: 'Restaura 100% do veículo atual e enche o Nitro', stats: [['Integridade', 100], ['Turbo Nitro', 100]] },
    { type: 'clear_wanted', kind3d: 'star',   icon: '⭐', title: 'Zerar Procurado',       desc: 'Remove todas as estrelas da polícia imediatamente', stats: [['Fuga Policial', 100], ['Alívio', 100]] }
  ];

  let activeTab = 'rewards';
  let selectedKey = '';
  let serverShopState = null;
  let rewardBusy = false;

  // =========================================================================
  // PALCO DE PRÉ-VISUALIZAÇÃO 3D AO VIVO (0 CPU/GPU QUANDO A LOJA ESTÁ FECHADA)
  // =========================================================================
  let pvRenderer = null;
  let pvScene = null;
  let pvCamera = null;
  let pvTurntable = null;
  let pvActiveObj = null;
  let pvRafId = 0;
  let pvOpen = false;
  let pvDragging = false;
  let pvLastX = 0;
  let pvTargetRotY = 0.6;
  let pvLoadToken = 0;
  let pvGltfLoader = null;
  const pvGlbCache = new Map();

  function ensurePreview3D() {
    if (pvRenderer || !window.THREE) return !!pvRenderer;
    const canvas = $('shopPreviewCanvas');
    if (!canvas) return false;
    try {
      pvRenderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'low-power' });
      pvRenderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
      pvRenderer.setSize(canvas.clientWidth || 280, canvas.clientHeight || 158, false);
      pvScene = new THREE.Scene();

      pvCamera = new THREE.PerspectiveCamera(38, (canvas.clientWidth || 280) / (canvas.clientHeight || 158), 0.1, 100);
      pvCamera.position.set(0, 1.15, 3.6);
      pvCamera.lookAt(0, 0.25, 0);

      // Iluminação de estúdio estilo Showroom GTA
      const amb = new THREE.AmbientLight(0xdbeafe, 0.95);
      const keyL = new THREE.DirectionalLight(0xfff3d6, 1.35);
      keyL.position.set(3.5, 5.0, 4.0);
      const rimL = new THREE.DirectionalLight(0x38bdf8, 0.75);
      rimL.position.set(-4.0, 2.5, -3.5);
      pvScene.add(amb, keyL, rimL);

      // Plataforma giratória iluminada
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(1.45, 1.62, 0.12, 28),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.75, roughness: 0.25 })
      );
      base.position.y = -0.58;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.36, 1.46, 32),
        new THREE.MeshBasicMaterial({ color: 0xf5c451, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -0.51;
      pvScene.add(base, ring);

      pvTurntable = new THREE.Group();
      pvScene.add(pvTurntable);

      // Arrastar com o dedo/mouse para girar 360°
      const wrap = $('shopPreviewWrap');
      if (wrap && !wrap.dataset.dragBound) {
        wrap.dataset.dragBound = '1';
        const startDrag = (x) => { pvDragging = true; pvLastX = x; };
        const moveDrag = (x) => {
          if (!pvDragging) return;
          pvTargetRotY += (x - pvLastX) * 0.014;
          pvLastX = x;
        };
        const endDrag = () => { pvDragging = false; };
        wrap.addEventListener('pointerdown', (e) => startDrag(e.clientX));
        window.addEventListener('pointermove', (e) => moveDrag(e.clientX));
        window.addEventListener('pointerup', endDrag);
        wrap.addEventListener('touchstart', (e) => { if (e.touches[0]) startDrag(e.touches[0].clientX); }, { passive: true });
        wrap.addEventListener('touchmove', (e) => { if (e.touches[0]) moveDrag(e.touches[0].clientX); }, { passive: true });
        wrap.addEventListener('touchend', endDrag);
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  function startPreviewLoop() {
    if (pvRafId || !pvOpen || !pvRenderer) return;
    const step = () => {
      if (!pvOpen || !pvRenderer) { pvRafId = 0; return; }
      pvRafId = requestAnimationFrame(step);
      const canvas = $('shopPreviewCanvas');
      if (canvas) {
        const cw = canvas.clientWidth || 280;
        const ch = canvas.clientHeight || 158;
        if (Math.abs(canvas.width - cw) > 4 || Math.abs(canvas.height - ch) > 4) {
          pvRenderer.setSize(cw, ch, false);
          pvCamera.aspect = cw / Math.max(1, ch);
          pvCamera.updateProjectionMatrix();
        }
      }
      if (!pvDragging) pvTargetRotY += 0.012;
      if (pvTurntable) {
        pvTurntable.rotation.y += (pvTargetRotY - pvTurntable.rotation.y) * 0.14;
      }
      pvRenderer.render(pvScene, pvCamera);
    };
    pvRafId = requestAnimationFrame(step);
  }

  function stopPreviewLoop() {
    if (pvRafId) {
      cancelAnimationFrame(pvRafId);
      pvRafId = 0;
    }
  }

  function setPreviewObject(obj, targetSize) {
    if (!pvTurntable || !obj) return;
    if (pvActiveObj) {
      pvTurntable.remove(pvActiveObj);
      pvActiveObj = null;
    }
    const holder = new THREE.Group();
    holder.add(obj);
    const box = new THREE.Box3().setFromObject(obj);
    const sz = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(sz.x, sz.y, sz.z, 0.001);
    const sc = (targetSize || 2.15) / maxDim;
    obj.scale.multiplyScalar(sc);
    obj.position.sub(center.multiplyScalar(sc));
    // Apoia levemente acima da plataforma
    const box2 = new THREE.Box3().setFromObject(obj);
    obj.position.y += (-0.46 - box2.min.y);
    pvTurntable.add(holder);
    pvActiveObj = holder;
  }

  function buildProceduralProp3D(kind) {
    const g = new THREE.Group();
    const std = (col, met = 0.35, rough = 0.35, em = 0x000000) =>
      new THREE.MeshStandardMaterial({ color: col, metalness: met, roughness: rough, emissive: em, emissiveIntensity: em ? 0.35 : 0 });

    if (kind === 'coin') {
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.72, 0), std(0xc084fc, 0.85, 0.12, 0x7e22ce));
      gem.scale.set(0.95, 1.25, 0.95);
      g.add(gem);
    } else if (kind === 'cash' || kind === 'vault') {
      const col = kind === 'vault' ? 0xf59e0b : 0x16a34a;
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.85, 0.45), std(col, 0.45, 0.35));
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.88, 0.48), std(0xfde047, 0.85, 0.2));
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.05, 8, 16, Math.PI), std(0x1e293b, 0.8, 0.3));
      handle.position.y = 0.42;
      g.add(body, band, handle);
    } else if (kind === 'medkit') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.9, 0.48), std(0xf8fafc, 0.15, 0.4));
      const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.52), std(0xef4444, 0.1, 0.4));
      const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.52), std(0xef4444, 0.1, 0.4));
      g.add(box, c1, c2);
    } else if (kind === 'energy' || kind === 'nitro') {
      const col = kind === 'nitro' ? 0x0284c7 : 0x22d3ee;
      const can = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.25, 20), std(col, 0.75, 0.22, 0x0369a1));
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.18, 20), std(0xfde047, 0.85, 0.2));
      cap.position.y = 0.71;
      g.add(can, cap);
    } else if (kind === 'armor' || kind === 'tactical') {
      const vest = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.25, 0.45), std(0x1e293b, 0.3, 0.65));
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.62, 0.52), std(0x334155, 0.6, 0.4));
      const badge = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.55), std(0xf59e0b, 0.85, 0.2));
      badge.position.set(0.22, 0.38, 0);
      g.add(vest, plate, badge);
    } else if (kind === 'taser') {
      const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 1.05), std(0xfacc15, 0.4, 0.35));
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.62, 0.28), std(0x0f172a, 0.2, 0.7));
      grip.position.set(0, -0.36, 0.28);
      grip.rotation.x = 0.22;
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.12), std(0x38bdf8, 0.9, 0.1, 0x0ea5e9));
      tip.position.set(0, 0.04, -0.56);
      g.add(barrel, grip, tip);
    } else if (kind === 'star') {
      const star = new THREE.Mesh(new THREE.DodecahedronGeometry(0.72, 0), std(0xfacc15, 0.9, 0.18, 0xca8a04));
      g.add(star);
    } else {
      // Caixa de suprimentos
      const crate = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.9, 1.15), std(0x4d7c0f, 0.2, 0.7));
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.16, 1.18), std(0xf59e0b, 0.7, 0.3));
      g.add(crate, stripe);
    }
    return g;
  }

  function loadGlbIntoPreview(glbPath, targetSize, fallbackKind, token) {
    const ld = $('shopPreviewLoading');
    if (pvGlbCache.has(glbPath)) {
      if (token !== pvLoadToken) return;
      if (ld) ld.classList.add('hidden');
      setPreviewObject(pvGlbCache.get(glbPath).clone(true), targetSize);
      return;
    }
    if (!pvGltfLoader && window.THREE && THREE.GLTFLoader) {
      pvGltfLoader = new THREE.GLTFLoader();
    }
    if (!pvGltfLoader) {
      setPreviewObject(buildProceduralProp3D(fallbackKind), 1.65);
      return;
    }
    if (ld) ld.classList.remove('hidden');
    pvGltfLoader.load(
      glbPath,
      (gltf) => {
        const root = gltf.scene || new THREE.Group();
        pvGlbCache.set(glbPath, root);
        if (token !== pvLoadToken) return;
        if (ld) ld.classList.add('hidden');
        setPreviewObject(root.clone(true), targetSize);
      },
      undefined,
      () => {
        if (token !== pvLoadToken) return;
        if (ld) ld.classList.add('hidden');
        setPreviewObject(buildProceduralProp3D(fallbackKind), 1.65);
      }
    );
  }

  function showPreview(info) {
    if (!info) return;
    selectedKey = info.selKey || '';
    if ($('shopPreviewBadge')) $('shopPreviewBadge').textContent = info.badge || '3D AO VIVO';
    if ($('shopPreviewName')) $('shopPreviewName').textContent = info.name || '';
    if ($('shopPreviewDesc')) $('shopPreviewDesc').textContent = info.desc || '';
    const statsEl = $('shopPreviewStats');
    if (statsEl) {
      statsEl.innerHTML = (info.stats || []).map(([lbl, pct]) => `
        <div class="shop-stat-row">
          <div class="shop-stat-lbl"><span>${lbl}</span><span>${pct}%</span></div>
          <div class="shop-stat-bar"><div class="shop-stat-fill" style="width:${Math.max(5, Math.min(100, pct))}%"></div></div>
        </div>
      `).join('');
    }

    document.querySelectorAll('#shopModalBody .shop-card').forEach((c) => {
      c.classList.toggle('selected', c.getAttribute('data-selkey') === selectedKey);
    });

    if (!ensurePreview3D()) return;
    pvLoadToken++;
    const tok = pvLoadToken;
    const ld = $('shopPreviewLoading');
    if (ld) ld.classList.add('hidden');

    if (info.vehicleKey) {
      const b = B();
      const tpl = b && b.vehicleTemplates && b.vehicleTemplates[info.vehicleKey];
      if (tpl && tpl.scene) {
        setPreviewObject(tpl.scene.clone(true), 2.35);
      } else if (info.glb) {
        loadGlbIntoPreview(info.glb, 2.35, 'supply', tok);
      }
    } else if (info.glb) {
      loadGlbIntoPreview(info.glb, 2.15, 'taser', tok);
    } else {
      setPreviewObject(buildProceduralProp3D(info.kind3d || 'supply'), 1.55);
    }
  }

  // =========================================================================
  // ECONOMIA, SALDOS E RECOMPENSAS VALIDADAS NO SERVIDOR
  // =========================================================================
  function ensureCoins() {
    const b = B();
    if (!b || !b.save) return 0;
    if (typeof b.save.brpCoins !== 'number' || !Number.isFinite(b.save.brpCoins)) {
      b.save.brpCoins = 0;
    }
    return Math.max(0, Math.floor(b.save.brpCoins));
  }

  function getDeviceId() {
    try {
      if (window.BrasilNative && typeof window.BrasilNative.getPermanentId === 'function') {
        const pid = window.BrasilNative.getPermanentId();
        if (pid) return pid;
      }
    } catch (_) {}
    try {
      let id = localStorage.getItem('brasilrp_device_id');
      if (!id) {
        id = 'WEB-' + Math.random().toString(36).slice(2, 8).toUpperCase();
        localStorage.setItem('brasilrp_device_id', id);
      }
      return id;
    } catch (_) {
      return 'ANON-001';
    }
  }

  function syncLobbyBalances() {
    const b = B();
    if (!b || !b.save) return;
    const coins = ensureCoins();
    const lc = $('lobbyCoins');
    if (lc) lc.textContent = coins.toLocaleString('pt-BR');
    const sc = $('shopBalCash');
    const sb = $('shopBalBank');
    const sd = $('shopBalCoins');
    if (sc) sc.textContent = 'R$ ' + Math.floor(b.save.cash || 0).toLocaleString('pt-BR');
    if (sb) sb.textContent = 'R$ ' + Math.floor(b.save.bank || 0).toLocaleString('pt-BR');
    if (sd) sd.textContent = coins.toLocaleString('pt-BR') + ' 💎';
    if (b.refreshMoneyUI) b.refreshMoneyUI();
  }

  async function fetchServerStatus() {
    try {
      const devId = encodeURIComponent(getDeviceId());
      const res = await fetch(`${API_BASE}/api/shop/status?deviceId=${devId}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.ok) {
        serverShopState = data;
        const dot = $('lobbyShopDot');
        if (dot) dot.style.display = data.claimedToday ? 'none' : 'inline-block';
        if (pvOpen) renderBody(false);
      }
    } catch (_) {}
  }

  function spendCoins(amount) {
    const b = B();
    if (!b || !b.save) return false;
    const cur = ensureCoins();
    if (cur < amount) return false;
    b.save.brpCoins = cur - amount;
    b.persistSave();
    syncLobbyBalances();
    return true;
  }

  async function claimDailyBonus() {
    const b = B();
    if (!b || !b.save) return;
    try {
      const res = await fetch(`${API_BASE}/api/shop/daily-claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId: getDeviceId() })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        b.showToast(data.alreadyClaimed ? '🎁 Você já resgatou o Bônus Diário de hoje! Volte amanhã.' : (data.error || 'Erro ao resgatar bônus.'));
        return;
      }
      b.save.cash = (b.save.cash || 0) + (data.cash || 0);
      b.save.brpCoins = ensureCoins() + (data.coins || 0);
      b.persistSave();
      syncLobbyBalances();
      if (b.AudioFX) b.AudioFX.coin();
      b.showToast(`🎁 Dia ${data.day} resgatado: +R$ ${(data.cash || 0).toLocaleString('pt-BR')} e +${data.coins || 0} 💎!`, 3000);
      await fetchServerStatus();
      renderBody(false);
    } catch (_) {
      b.showToast('⚠️ Sem conexão com o servidor para validar o Bônus Diário.');
    }
  }

  function triggerRewardedVideo(rewardType) {
    const b = B();
    if (!b || rewardBusy) return;
    rewardBusy = true;

    const finalizeOnServer = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/shop/reward-claim`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ deviceId: getDeviceId(), rewardType })
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          b.showToast('⏳ ' + (data.error || 'Não foi possível validar a recompensa agora.'));
          return;
        }
        if (data.cash > 0) b.save.cash = (b.save.cash || 0) + data.cash;
        if (data.coins > 0) b.save.brpCoins = ensureCoins() + data.coins;
        if (rewardType === 'supply') {
          if (!b.save.items) b.save.items = { medkit: 1, energy: 1, armor: 0, taser: 0 };
          b.save.items.medkit = (b.save.items.medkit || 0) + 1;
          b.save.items.energy = (b.save.items.energy || 0) + 1;
          if (b.player) b.player.armor = 100;
          if (window.BrasilWeapons) {
            const ws = window.BrasilWeapons.ensureSaveWeapons();
            const eq = window.BrasilWeapons.getEquippedId() || 'pistol_9mm';
            if (ws) ws.ammo[eq] = (ws.ammo[eq] || 0) + 30;
            window.BrasilWeapons.updateHudBadges();
          }
        } else if (rewardType === 'repair') {
          const car = (b.player && b.player.inCar) || (b.vehicles && b.vehicles[0]);
          if (car) { car.hp = 100; car.broken = false; car.nitro = 150; }
        } else if (rewardType === 'clear_wanted') {
          if (b.player) { b.player.wanted = 0; b.player.wantedTimer = 0; }
        }
        b.persistSave();
        syncLobbyBalances();
        if (b.AudioFX) b.AudioFX.coin();
        b.showToast(`🎬 Recompensa recebida: ${data.label}! (${data.remainingToday} vídeos restantes hoje)`, 3000);
        await fetchServerStatus();
        renderBody(false);
      } catch (_) {
        b.showToast('⚠️ Erro de conexão ao validar recompensa no servidor.');
      } finally {
        rewardBusy = false;
      }
    };

    if (window.BrasilNative && typeof window.BrasilNative.showRewardedAd === 'function') {
      window._brpPendingRewardCb = finalizeOnServer;
      window._brpPendingRewardCancel = () => { rewardBusy = false; };
      try {
        window.BrasilNative.showRewardedAd(rewardType);
        return;
      } catch (_) {}
    }

    const ov = $('shopAdOverlay');
    const txt = $('shopAdCountdown');
    if (ov && txt) {
      ov.classList.remove('hidden');
      let sec = 5;
      txt.textContent = `Validando recompensa de vídeo... ${sec}s`;
      const iv = setInterval(() => {
        sec--;
        if (sec > 0) {
          txt.textContent = `Validando recompensa de vídeo... ${sec}s`;
        } else {
          clearInterval(iv);
          ov.classList.add('hidden');
          finalizeOnServer();
        }
      }, 1000);
    } else {
      finalizeOnServer();
    }
  }

  function renderBody(autoSelectFirst = true) {
    const b = B();
    const body = $('shopModalBody');
    if (!body || !b || !b.save) return;
    syncLobbyBalances();

    document.querySelectorAll('#shopTabsBar [data-shoptab]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-shoptab') === activeTab);
    });

    if (activeTab === 'rewards') {
      const st = serverShopState || { streak: 0, claimedToday: false, rewardCountToday: 0, maxRewardsPerDay: 12 };
      const nextDay = st.claimedToday ? (st.streak || 1) : ((st.streak || 0) % 7) + 1;
      const dailyPrizes = (st.dailyTable && st.dailyTable.length) ? st.dailyTable : [
        { day: 1, cash: 1500, coins: 10 }, { day: 2, cash: 2500, coins: 15 }, { day: 3, cash: 3500, coins: 20 },
        { day: 4, cash: 5000, coins: 25 }, { day: 5, cash: 7500, coins: 35 }, { day: 6, cash: 10000, coins: 50 },
        { day: 7, cash: 20000, coins: 100 }
      ];
      const curPrize = dailyPrizes[nextDay - 1] || dailyPrizes[0];
      const rem = Math.max(0, (st.maxRewardsPerDay || 12) - (st.rewardCountToday || 0));

      body.innerHTML = `
        <div class="shop-banner-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <div>
              <div style="font-size:12.5px;font-weight:900;color:#fde047">🎁 BÔNUS DIÁRIO • DIA ${nextDay}/7</div>
              <div style="font-size:10.5px;color:#cbd5e1;margin-top:2px">Hoje: <b>R$ ${curPrize.cash.toLocaleString('pt-BR')}</b> + <b>${curPrize.coins} 💎</b></div>
            </div>
            <button class="pill-btn ${st.claimedToday ? '' : 'active'}" id="btnShopClaimDaily" ${st.claimedToday ? 'disabled style="opacity:.55"' : ''}>
              ${st.claimedToday ? '✔ Resgatado' : '🎁 Resgatar'}
            </button>
          </div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin:4px 0">
          <span style="font-size:10.5px;font-weight:800;color:#38bdf8">🎬 RECOMPENSAS POR VÍDEO</span>
          <span style="font-size:10.5px;color:#94a3b8">${rem}/12 hoje</span>
        </div>
        <div class="shop-grid">
          ${REWARD_VIDEOS.map((rv) => `
            <div class="shop-card" data-selkey="rv_${rv.type}">
              <div class="shop-card-top"><span class="shop-ico">${rv.icon}</span><b>${rv.title}</b></div>
              <div class="shop-card-desc">${rv.desc}</div>
              <button class="pill-btn active shop-buy-btn" data-rv="${rv.type}">▶ Assistir &amp; Ganhar</button>
            </div>
          `).join('')}
        </div>`;

      const dBtn = $('btnShopClaimDaily');
      if (dBtn && !st.claimedToday) dBtn.onclick = claimDailyBonus;
      body.querySelectorAll('[data-selkey]').forEach((card) => {
        const key = card.getAttribute('data-selkey');
        const rv = REWARD_VIDEOS.find((x) => 'rv_' + x.type === key);
        if (!rv) return;
        card.addEventListener('click', () => showPreview({
          selKey: key, badge: 'RECOMPENSA', name: rv.icon + ' ' + rv.title, desc: rv.desc, kind3d: rv.kind3d, stats: rv.stats
        }));
      });
      body.querySelectorAll('[data-rv]').forEach((btn) => {
        btn.onclick = (e) => { e.stopPropagation(); triggerRewardedVideo(btn.getAttribute('data-rv')); };
      });
      if (autoSelectFirst) {
        const rv = REWARD_VIDEOS[0];
        showPreview({ selKey: 'rv_' + rv.type, badge: 'RECOMPENSA', name: rv.icon + ' ' + rv.title, desc: rv.desc, kind3d: rv.kind3d, stats: rv.stats });
      }
      return;
    }

    if (activeTab === 'vehicles') {
      const owned = Array.isArray(b.save.ownedVehicles) ? b.save.ownedVehicles : ['saveiro_brasil', 'car_gol'];
      const prices = b.VEHICLE_PRICES || {};
      body.innerHTML = `<div class="shop-grid">${VEHICLE_SHOP.map((v) => {
        const isOwned = owned.includes(v.key) || v.price === 0;
        const pCash = prices[v.key] !== undefined ? prices[v.key] : v.price;
        return `
          <div class="shop-card" data-selkey="veh_${v.key}">
            <div class="shop-card-top"><span class="shop-ico">${v.icon}</span><b>${v.name}</b></div>
            <div class="shop-card-desc">${v.desc}</div>
            ${isOwned
              ? `<div class="shop-owned-tag">✔ NA GARAGEM</div>`
              : `<div style="display:flex;gap:4px;margin-top:auto">
                   <button class="pill-btn active" style="flex:1;font-size:10.5px" data-vbuycash="${v.key}" data-vprice="${pCash}">R$ ${pCash.toLocaleString('pt-BR')}</button>
                   <button class="pill-btn" style="flex:1;font-size:10.5px;border-color:#c084fc;color:#e9d5ff" data-vbuycoins="${v.key}" data-vcoins="${v.coins}">${v.coins} 💎</button>
                 </div>`
            }
          </div>`;
      }).join('')}</div>`;

      body.querySelectorAll('[data-selkey]').forEach((card) => {
        const key = card.getAttribute('data-selkey');
        const v = VEHICLE_SHOP.find((x) => 'veh_' + x.key === key);
        if (!v) return;
        card.addEventListener('click', () => showPreview({
          selKey: key, badge: 'VEÍCULO 3D', name: v.icon + ' ' + v.name, desc: v.desc, vehicleKey: v.key, glb: v.glb, stats: v.stats
        }));
      });
      body.querySelectorAll('[data-vbuycash]').forEach((btn) => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const key = btn.getAttribute('data-vbuycash');
          const price = Number(btn.getAttribute('data-vprice')) || 0;
          if (!b.spendMoney(price)) { b.showToast(`💰 Faltam R$ ${(price - ((b.save.cash||0)+(b.save.bank||0))).toLocaleString('pt-BR')}!`); return; }
          if (!Array.isArray(b.save.ownedVehicles)) b.save.ownedVehicles = ['saveiro_brasil', 'car_gol'];
          if (!b.save.ownedVehicles.includes(key)) b.save.ownedVehicles.push(key);
          b.persistSave();
          if (b.AudioFX) b.AudioFX.coin();
          b.showToast('🚗 Veículo comprado e enviado para sua Garagem!');
          renderBody(false);
        };
      });
      body.querySelectorAll('[data-vbuycoins]').forEach((btn) => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const key = btn.getAttribute('data-vbuycoins');
          const coins = Number(btn.getAttribute('data-vcoins')) || 0;
          if (!spendCoins(coins)) { b.showToast(`💎 Precisa de ${coins} BRP Coins! Assista vídeos na aba Recompensas.`); return; }
          if (!Array.isArray(b.save.ownedVehicles)) b.save.ownedVehicles = ['saveiro_brasil', 'car_gol'];
          if (!b.save.ownedVehicles.includes(key)) b.save.ownedVehicles.push(key);
          b.persistSave();
          if (b.AudioFX) b.AudioFX.coin();
          b.showToast('💎 Veículo VIP desbloqueado na sua Garagem!');
          renderBody(false);
        };
      });
      if (autoSelectFirst) {
        const v = VEHICLE_SHOP[2] || VEHICLE_SHOP[0];
        showPreview({ selKey: 'veh_' + v.key, badge: 'VEÍCULO 3D', name: v.icon + ' ' + v.name, desc: v.desc, vehicleKey: v.key, glb: v.glb, stats: v.stats });
      }
      return;
    }

    if (activeTab === 'weapons') {
      const bw = window.BrasilWeapons;
      if (!bw) { body.innerHTML = '<div class="shop-card-desc">Carregando arsenal 3D...</div>'; return; }
      const ws = bw.ensureSaveWeapons();
      const eq = bw.getEquippedId();
      body.innerHTML = `<div class="shop-grid">${bw.CATALOG.map((w) => {
        const owned = ws && ws.owned.includes(w.id);
        const isEq = eq === w.id;
        const ammo = bw.getAmmo(w.id);
        const dmgTxt = w.pellets > 1 ? `${w.dmg}x${w.pellets}` : `${w.dmg}`;
        return `
          <div class="shop-card" data-selkey="wpn_${w.id}">
            <div class="shop-card-top"><span class="shop-ico">${w.icon}</span><b>${w.name}</b></div>
            <div class="shop-card-desc">${w.cat} • Dano ${dmgTxt}${owned ? ` • <b>${ammo} balas</b>` : ''}</div>
            <div style="display:flex;gap:4px;margin-top:auto">
              ${owned
                ? `<button class="pill-btn ${isEq ? 'active' : ''}" style="flex:1;font-size:10.5px" data-sweq="${w.id}">${isEq ? '✔ Equipada' : 'Equipar'}</button>
                   <button class="pill-btn" style="font-size:10.5px" data-swammo="${w.id}">+${w.ammoPack}</button>`
                : `<button class="pill-btn active" style="flex:1;font-size:10.5px" data-swbuy="${w.id}">R$ ${w.price.toLocaleString('pt-BR')}</button>`
              }
            </div>
          </div>`;
      }).join('')}</div>`;

      const wStats = (w) => [
        ['Dano', Math.min(100, Math.round((w.dmg * w.pellets) / 1.15))],
        ['Alcance', Math.min(100, Math.round((w.range / 135) * 100))],
        ['Cadência', Math.min(100, Math.round((120 / Math.max(100, w.cooldownMs)) * 100))]
      ];
      body.querySelectorAll('[data-selkey]').forEach((card) => {
        const key = card.getAttribute('data-selkey');
        const w = bw.CATALOG.find((x) => 'wpn_' + x.id === key);
        if (!w) return;
        card.addEventListener('click', () => showPreview({
          selKey: key, badge: 'ARMA 3D • ' + w.cat.toUpperCase(), name: w.icon + ' ' + w.name,
          desc: `Pente: ${w.mag} • Munição +${w.ammoPack} por R$ ${w.ammoPrice}`, glb: w.glb, stats: wStats(w)
        }));
      });
      body.querySelectorAll('[data-swbuy]').forEach((btn) => {
        btn.onclick = (e) => { e.stopPropagation(); if (bw.buyWeapon(btn.getAttribute('data-swbuy'))) renderBody(false); };
      });
      body.querySelectorAll('[data-sweq]').forEach((btn) => {
        btn.onclick = (e) => { e.stopPropagation(); bw.equipWeapon(btn.getAttribute('data-sweq')); renderBody(false); };
      });
      body.querySelectorAll('[data-swammo]').forEach((btn) => {
        btn.onclick = (e) => { e.stopPropagation(); if (bw.buyAmmo(btn.getAttribute('data-swammo'))) renderBody(false); };
      });
      if (autoSelectFirst && bw.CATALOG[0]) {
        const w = bw.CATALOG[7] || bw.CATALOG[0];
        showPreview({
          selKey: 'wpn_' + w.id, badge: 'ARMA 3D • ' + w.cat.toUpperCase(), name: w.icon + ' ' + w.name,
          desc: `Pente: ${w.mag} • Munição +${w.ammoPack} por R$ ${w.ammoPrice}`, glb: w.glb, stats: wStats(w)
        });
      }
      return;
    }

    if (activeTab === 'vip') {
      body.innerHTML = `<div class="shop-grid">${VIP_PACKS.map((pk) => `
        <div class="shop-card" data-selkey="vip_${pk.id}">
          <div class="shop-card-top"><span class="shop-ico">${pk.icon}</span><b>${pk.name}</b></div>
          <div class="shop-card-desc">${pk.desc}</div>
          <button class="pill-btn active shop-buy-btn" data-vippack="${pk.id}">Trocar por ${pk.coins} 💎</button>
        </div>
      `).join('')}</div>`;

      body.querySelectorAll('[data-selkey]').forEach((card) => {
        const key = card.getAttribute('data-selkey');
        const pk = VIP_PACKS.find((x) => 'vip_' + x.id === key);
        if (!pk) return;
        card.addEventListener('click', () => showPreview({
          selKey: key, badge: 'PACOTE VIP', name: pk.icon + ' ' + pk.name, desc: pk.desc, kind3d: pk.kind3d, stats: pk.stats
        }));
      });
      body.querySelectorAll('[data-vippack]').forEach((btn) => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const pk = VIP_PACKS.find((x) => x.id === btn.getAttribute('data-vippack'));
          if (!pk) return;
          if (!spendCoins(pk.coins)) { b.showToast(`💎 Precisa de ${pk.coins} BRP Coins!`); return; }
          if (pk.grant.cash) b.save.cash = (b.save.cash || 0) + pk.grant.cash;
          if (pk.grant.bank) b.save.bank = (b.save.bank || 0) + pk.grant.bank;
          if (pk.grant.tactical) {
            if (!b.save.items) b.save.items = { medkit: 1, energy: 1, armor: 0, taser: 0 };
            b.save.items.medkit = (b.save.items.medkit || 0) + 3;
            b.save.items.energy = (b.save.items.energy || 0) + 3;
            b.save.items.taser = 1;
            if (b.player) b.player.armor = 100;
          }
          b.persistSave();
          syncLobbyBalances();
          if (b.AudioFX) b.AudioFX.coin();
          b.showToast(`💎 ${pk.name} adquirido com sucesso!`);
          renderBody(false);
        };
      });
      if (autoSelectFirst) {
        const pk = VIP_PACKS[0];
        showPreview({ selKey: 'vip_' + pk.id, badge: 'PACOTE VIP', name: pk.icon + ' ' + pk.name, desc: pk.desc, kind3d: pk.kind3d, stats: pk.stats });
      }
      return;
    }

    if (activeTab === 'items') {
      if (!b.save.items) b.save.items = { medkit: 1, energy: 1, armor: 0, taser: 0 };
      const it = b.save.items;
      const itemsList = [
        { id: 'medkit', kind3d: 'medkit', icon: '🩹', name: 'Kit Médico (+60 HP)', desc: `No inventário: ${it.medkit || 0}x`, price: 150, stats: [['Cura', 60], ['Utilidade', 100]] },
        { id: 'energy', kind3d: 'energy', icon: '⚡', name: 'Energético (100% Stamina)', desc: `No inventário: ${it.energy || 0}x`, price: 80, stats: [['Stamina', 100], ['Velocidade', 85]] },
        { id: 'armor',  kind3d: 'armor',  icon: '🦺', name: 'Colete Balístico (100%)', desc: `Ativo: ${Math.round((b.player && b.player.armor) || 0)}%`, price: 600, stats: [['Proteção', 100], ['Durabilidade', 90]] },
        { id: 'taser',  kind3d: 'taser',  icon: '⚡', name: 'Taser Tático RP', desc: it.taser ? '✔ Já equipado' : 'Imobiliza alvos no RP', price: 1200, owned: !!it.taser, stats: [['Imobilização', 100], ['Alcance', 65]] }
      ];
      body.innerHTML = `<div class="shop-grid">${itemsList.map((item) => `
        <div class="shop-card" data-selkey="it_${item.id}">
          <div class="shop-card-top"><span class="shop-ico">${item.icon}</span><b>${item.name}</b></div>
          <div class="shop-card-desc">${item.desc}</div>
          ${item.owned
            ? '<div class="shop-owned-tag">✔ EQUIPADO</div>'
            : `<button class="pill-btn active shop-buy-btn" data-ibuy="${item.id}" data-iprice="${item.price}">R$ ${item.price.toLocaleString('pt-BR')}</button>`
          }
        </div>
      `).join('')}</div>`;

      body.querySelectorAll('[data-selkey]').forEach((card) => {
        const key = card.getAttribute('data-selkey');
        const item = itemsList.find((x) => 'it_' + x.id === key);
        if (!item) return;
        card.addEventListener('click', () => showPreview({
          selKey: key, badge: 'ITEM RP 3D', name: item.icon + ' ' + item.name, desc: item.desc, kind3d: item.kind3d, stats: item.stats
        }));
      });
      body.querySelectorAll('[data-ibuy]').forEach((btn) => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const id = btn.getAttribute('data-ibuy');
          const price = Number(btn.getAttribute('data-iprice')) || 0;
          if (!b.spendMoney(price)) { b.showToast(`💰 Precisa de R$ ${price}!`); return; }
          if (id === 'medkit') it.medkit = (it.medkit || 0) + 1;
          else if (id === 'energy') it.energy = (it.energy || 0) + 1;
          else if (id === 'armor' && b.player) b.player.armor = 100;
          else if (id === 'taser') it.taser = 1;
          b.persistSave();
          syncLobbyBalances();
          if (b.AudioFX) b.AudioFX.coin();
          b.showToast('🎒 Item adicionado ao seu inventário!');
          renderBody(false);
        };
      });
      if (autoSelectFirst) {
        const item = itemsList[0];
        showPreview({ selKey: 'it_' + item.id, badge: 'ITEM RP 3D', name: item.icon + ' ' + item.name, desc: item.desc, kind3d: item.kind3d, stats: item.stats });
      }
    }
  }

  function openShop(initialTab) {
    if (initialTab) activeTab = initialTab;
    const modal = $('brpShopModal');
    if (!modal) return;
    modal.classList.remove('hidden');
    pvOpen = true;
    syncLobbyBalances();
    renderBody(true);
    startPreviewLoop();
    fetchServerStatus();
  }

  function closeShop() {
    pvOpen = false;
    stopPreviewLoop();
    const modal = $('brpShopModal');
    if (modal) modal.classList.add('hidden');
  }

  function bindUI() {
    const btnLobby = $('btnLobbyShop');
    if (btnLobby && !btnLobby.dataset.bound) {
      btnLobby.dataset.bound = '1';
      btnLobby.addEventListener('click', () => openShop('vehicles'));
    }
    const btnClose = $('btnCloseShopModal');
    if (btnClose && !btnClose.dataset.bound) {
      btnClose.dataset.bound = '1';
      btnClose.addEventListener('click', closeShop);
    }
    const modal = $('brpShopModal');
    if (modal && !modal.dataset.bound) {
      modal.dataset.bound = '1';
      modal.addEventListener('click', (e) => { if (e.target === modal) closeShop(); });
      // Impede o canvas/controles do jogo de sequestrar o gesto de scroll dentro da loja
      ['touchstart', 'touchmove', 'touchend', 'wheel'].forEach((evName) => {
        modal.addEventListener(evName, (e) => { e.stopPropagation(); }, { passive: true });
      });
    }
    document.querySelectorAll('#shopTabsBar [data-shoptab]').forEach((btn) => {
      if (!btn.dataset.bound) {
        btn.dataset.bound = '1';
        btn.addEventListener('click', () => {
          activeTab = btn.getAttribute('data-shoptab');
          renderBody(true);
        });
      }
    });
  }

  window.onRewardedAdComplete = function() {
    if (typeof window._brpPendingRewardCb === 'function') {
      const fn = window._brpPendingRewardCb;
      window._brpPendingRewardCb = null;
      fn();
    }
  };
  window.onRewardedAdCancelled = function() {
    if (typeof window._brpPendingRewardCancel === 'function') {
      const fn = window._brpPendingRewardCancel;
      window._brpPendingRewardCancel = null;
      fn();
    }
  };

  const bootIv = setInterval(() => {
    bindUI();
    const b = B();
    if (b && b.save) {
      clearInterval(bootIv);
      syncLobbyBalances();
      fetchServerStatus();
    }
  }, 400);

  window.BrasilShop = { openShop, closeShop, syncLobbyBalances, fetchServerStatus };
})();
