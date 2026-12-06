(() => {
  'use strict';

  const API_BASE = 'https://brasilrp-server.onrender.com';
  const $ = (id) => document.getElementById(id);
  function B() { return window.BrasilRPBridge; }

  const VEHICLE_SHOP = [
    { key: 'saveiro_brasil',       name: 'VW Saveiro Cross',     desc: 'FRW4A84 • Bandeira BR',     price: 0,      coins: 0,   icon: '🛻' },
    { key: 'car_gol',              name: 'Gol Bola GTi G2',      desc: 'Clássico BR • Turbo',       price: 0,      coins: 0,   icon: '🚗' },
    { key: 'ford_mustang_gtd',     name: 'Ford Mustang GTD',     desc: 'Supercharged • 296 km/h',   price: 35000,  coins: 120, icon: '🏎️' },
    { key: 'lexus_lc_500_wald',    name: 'Lexus LC 500 Wald',    desc: 'V8 477cv • 270 km/h',       price: 28000,  coins: 95,  icon: '🚘' },
    { key: 'toyota_gr_supra_gt300',name: 'Supra GT300 Apex',     desc: 'Corrida GT • 296 km/h',     price: 45000,  coins: 150, icon: '🏁' },
    { key: 'helicopter',           name: 'Helicóptero Executivo',desc: 'Voo Livre • 400 km/h',      price: 85000,  coins: 240, icon: '🚁' }
  ];

  const VIP_PACKS = [
    { id: 'pack_cash_10k',  name: 'Maleta R$ 10.000',     desc: 'Converte BRP Coins em dinheiro na hora', coins: 25,  icon: '💵', grant: { cash: 10000 } },
    { id: 'pack_cash_30k',  name: 'Maleta R$ 30.000',     desc: 'Melhor custo-benefício em dinheiro RP',  coins: 60,  icon: '💰', grant: { cash: 30000 } },
    { id: 'pack_cash_100k', name: 'Cofre R$ 100.000',     desc: 'Fortuna instantânea no banco',           coins: 150, icon: '🏦', grant: { bank: 100000 } },
    { id: 'pack_tactical',  name: 'Pacote Tático VIP',    desc: '3x Kit Médico + 3x Energético + Colete 100% + Taser', coins: 30, icon: '🎖️', grant: { tactical: true } }
  ];

  const REWARD_VIDEOS = [
    { type: 'cash',         icon: '💵', title: '+R$ 3.500 Dinheiro RP',    desc: 'Assista um vídeo rápido e ganhe dinheiro na hora' },
    { type: 'coins',        icon: '💎', title: '+15 BRP Coins VIP',        desc: 'Acumule moedas VIP grátis para carros e pacotes' },
    { type: 'supply',       icon: '📦', title: 'Kit Sobrevivência',        desc: '+1 Kit Médico, +1 Energético, Colete 100% e +30 balas' },
    { type: 'repair',       icon: '🔧', title: 'Reparo + Nitro 150%',      desc: 'Restaura 100% do veículo atual e enche o Nitro' },
    { type: 'clear_wanted', icon: '⭐', title: 'Zerar Procurado',          desc: 'Remove todas as estrelas da polícia imediatamente' }
  ];

  let activeTab = 'rewards';
  let serverShopState = null;
  let rewardBusy = false;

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
        if ($('brpShopModal') && !$('brpShopModal').classList.contains('hidden')) {
          renderBody();
        }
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
      renderBody();
    } catch (_) {
      b.showToast('⚠️ Sem conexão com o servidor para validar o Bônus Diário.');
    }
  }

  // Ponte oficial para Rewarded Video: usa AdMob nativo se disponível; senão prévia validada no servidor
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
        renderBody();
      } catch (_) {
        b.showToast('⚠️ Erro de conexão ao validar recompensa no servidor.');
      } finally {
        rewardBusy = false;
      }
    };

    // Se o SDK AdMob nativo já estiver disponível no APK, chama direto!
    if (window.BrasilNative && typeof window.BrasilNative.showRewardedAd === 'function') {
      window._brpPendingRewardCb = finalizeOnServer;
      window._brpPendingRewardCancel = () => { rewardBusy = false; };
      try {
        window.BrasilNative.showRewardedAd(rewardType);
        return;
      } catch (_) {}
    }

    // Modo prévia (5s) até plugar os IDs do AdMob no APK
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

  function renderBody() {
    const b = B();
    const body = $('shopModalBody');
    if (!body || !b || !b.save) return;
    syncLobbyBalances();

    document.querySelectorAll('#shopTabsBar [data-shoptab]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-shoptab') === activeTab);
    });

    if (activeTab === 'rewards') {
      const st = serverShopState || { streak: 0, claimedToday: false, rewardCountToday: 0, maxRewardsPerDay: 12, cooldownLeftSec: 0 };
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
              <div style="font-size:13px;font-weight:900;color:#fde047">🎁 BÔNUS DIÁRIO • DIA ${nextDay}/7</div>
              <div style="font-size:11px;color:#cbd5e1;margin-top:2px">Prêmio de hoje: <b>R$ ${curPrize.cash.toLocaleString('pt-BR')}</b> + <b>${curPrize.coins} 💎</b> (validado no servidor)</div>
            </div>
            <button class="pill-btn ${st.claimedToday ? '' : 'active'}" id="btnShopClaimDaily" ${st.claimedToday ? 'disabled style="opacity:.55"' : ''}>
              ${st.claimedToday ? '✔ Resgatado Hoje' : '🎁 Resgatar Agora'}
            </button>
          </div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin:6px 0 4px">
          <span style="font-size:11px;font-weight:800;color:#38bdf8">🎬 RECOMPENSAS POR VÍDEO PREMIADO</span>
          <span style="font-size:11px;color:#94a3b8">${rem}/12 disponíveis hoje</span>
        </div>
        <div class="shop-grid">
          ${REWARD_VIDEOS.map((rv) => `
            <div class="shop-card">
              <div class="shop-card-top"><span class="shop-ico">${rv.icon}</span><b>${rv.title}</b></div>
              <div class="shop-card-desc">${rv.desc}</div>
              <button class="pill-btn active shop-buy-btn" data-rv="${rv.type}">▶ Assistir &amp; Ganhar</button>
            </div>
          `).join('')}
        </div>`;

      const dBtn = $('btnShopClaimDaily');
      if (dBtn && !st.claimedToday) dBtn.onclick = claimDailyBonus;
      body.querySelectorAll('[data-rv]').forEach((btn) => {
        btn.onclick = () => triggerRewardedVideo(btn.getAttribute('data-rv'));
      });
      return;
    }

    if (activeTab === 'vehicles') {
      const owned = Array.isArray(b.save.ownedVehicles) ? b.save.ownedVehicles : ['saveiro_brasil', 'car_gol'];
      const prices = b.VEHICLE_PRICES || {};
      body.innerHTML = `<div class="shop-grid">${VEHICLE_SHOP.map((v) => {
        const isOwned = owned.includes(v.key) || v.price === 0;
        const pCash = prices[v.key] !== undefined ? prices[v.key] : v.price;
        return `
          <div class="shop-card">
            <div class="shop-card-top"><span class="shop-ico">${v.icon}</span><b>${v.name}</b></div>
            <div class="shop-card-desc">${v.desc}</div>
            ${isOwned
              ? `<div class="shop-owned-tag">✔ NA GARAGEM</div>`
              : `<div style="display:flex;gap:5px;margin-top:auto">
                   <button class="pill-btn active" style="flex:1" data-vbuycash="${v.key}" data-vprice="${pCash}">R$ ${pCash.toLocaleString('pt-BR')}</button>
                   <button class="pill-btn" style="flex:1;border-color:#c084fc;color:#e9d5ff" data-vbuycoins="${v.key}" data-vcoins="${v.coins}">${v.coins} 💎</button>
                 </div>`
            }
          </div>`;
      }).join('')}</div>`;

      body.querySelectorAll('[data-vbuycash]').forEach((btn) => {
        btn.onclick = () => {
          const key = btn.getAttribute('data-vbuycash');
          const price = Number(btn.getAttribute('data-vprice')) || 0;
          if (!b.spendMoney(price)) { b.showToast(`💰 Faltam R$ ${(price - ((b.save.cash||0)+(b.save.bank||0))).toLocaleString('pt-BR')}!`); return; }
          if (!Array.isArray(b.save.ownedVehicles)) b.save.ownedVehicles = ['saveiro_brasil', 'car_gol'];
          if (!b.save.ownedVehicles.includes(key)) b.save.ownedVehicles.push(key);
          b.persistSave();
          if (b.AudioFX) b.AudioFX.coin();
          b.showToast('🚗 Veículo comprado e enviado para sua Garagem!');
          renderBody();
        };
      });
      body.querySelectorAll('[data-vbuycoins]').forEach((btn) => {
        btn.onclick = () => {
          const key = btn.getAttribute('data-vbuycoins');
          const coins = Number(btn.getAttribute('data-vcoins')) || 0;
          if (!spendCoins(coins)) { b.showToast(`💎 Precisa de ${coins} BRP Coins! Assista vídeos na aba Recompensas.`); return; }
          if (!Array.isArray(b.save.ownedVehicles)) b.save.ownedVehicles = ['saveiro_brasil', 'car_gol'];
          if (!b.save.ownedVehicles.includes(key)) b.save.ownedVehicles.push(key);
          b.persistSave();
          if (b.AudioFX) b.AudioFX.coin();
          b.showToast('💎 Veículo VIP desbloqueado na sua Garagem!');
          renderBody();
        };
      });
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
          <div class="shop-card">
            <div class="shop-card-top"><span class="shop-ico">${w.icon}</span><b>${w.name}</b></div>
            <div class="shop-card-desc">${w.cat} • Dano ${dmgTxt} • Alcance ${w.range}m${owned ? ` • <b>${ammo} balas</b>` : ''}</div>
            <div style="display:flex;gap:5px;margin-top:auto">
              ${owned
                ? `<button class="pill-btn ${isEq ? 'active' : ''}" style="flex:1" data-sweq="${w.id}">${isEq ? '✔ Equipada' : 'Equipar'}</button>
                   <button class="pill-btn" data-swammo="${w.id}">+${w.ammoPack} (R$${w.ammoPrice})</button>`
                : `<button class="pill-btn active" style="flex:1" data-swbuy="${w.id}">Comprar R$ ${w.price.toLocaleString('pt-BR')}</button>`
              }
            </div>
          </div>`;
      }).join('')}</div>`;

      body.querySelectorAll('[data-swbuy]').forEach((btn) => {
        btn.onclick = () => { if (bw.buyWeapon(btn.getAttribute('data-swbuy'))) renderBody(); };
      });
      body.querySelectorAll('[data-sweq]').forEach((btn) => {
        btn.onclick = () => { bw.equipWeapon(btn.getAttribute('data-sweq')); renderBody(); };
      });
      body.querySelectorAll('[data-swammo]').forEach((btn) => {
        btn.onclick = () => { if (bw.buyAmmo(btn.getAttribute('data-swammo'))) renderBody(); };
      });
      return;
    }

    if (activeTab === 'vip') {
      body.innerHTML = `<div class="shop-grid">${VIP_PACKS.map((pk) => `
        <div class="shop-card">
          <div class="shop-card-top"><span class="shop-ico">${pk.icon}</span><b>${pk.name}</b></div>
          <div class="shop-card-desc">${pk.desc}</div>
          <button class="pill-btn active shop-buy-btn" data-vippack="${pk.id}">Trocar por ${pk.coins} 💎</button>
        </div>
      `).join('')}</div>`;

      body.querySelectorAll('[data-vippack]').forEach((btn) => {
        btn.onclick = () => {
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
          renderBody();
        };
      });
      return;
    }

    if (activeTab === 'items') {
      if (!b.save.items) b.save.items = { medkit: 1, energy: 1, armor: 0, taser: 0 };
      const it = b.save.items;
      const itemsList = [
        { id: 'medkit', icon: '🩹', name: 'Kit Médico (+60 HP)', desc: `No inventário: ${it.medkit || 0}x`, price: 150 },
        { id: 'energy', icon: '⚡', name: 'Energético (100% Stamina)', desc: `No inventário: ${it.energy || 0}x`, price: 80 },
        { id: 'armor',  icon: '🦺', name: 'Colete Balístico (100%)', desc: `Ativo: ${Math.round((b.player && b.player.armor) || 0)}%`, price: 600 },
        { id: 'taser',  icon: '⚡', name: 'Taser Tático RP', desc: it.taser ? '✔ Já equipado' : 'Imobiliza alvos no RP', price: 1200, owned: !!it.taser }
      ];
      body.innerHTML = `<div class="shop-grid">${itemsList.map((item) => `
        <div class="shop-card">
          <div class="shop-card-top"><span class="shop-ico">${item.icon}</span><b>${item.name}</b></div>
          <div class="shop-card-desc">${item.desc}</div>
          ${item.owned
            ? '<div class="shop-owned-tag">✔ EQUIPADO</div>'
            : `<button class="pill-btn active shop-buy-btn" data-ibuy="${item.id}" data-iprice="${item.price}">Comprar R$ ${item.price.toLocaleString('pt-BR')}</button>`
          }
        </div>
      `).join('')}</div>`;

      body.querySelectorAll('[data-ibuy]').forEach((btn) => {
        btn.onclick = () => {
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
          renderBody();
        };
      });
    }
  }

  function openShop(initialTab) {
    if (initialTab) activeTab = initialTab;
    const modal = $('brpShopModal');
    if (!modal) return;
    modal.classList.remove('hidden');
    syncLobbyBalances();
    renderBody();
    fetchServerStatus();
  }

  function closeShop() {
    const modal = $('brpShopModal');
    if (modal) modal.classList.add('hidden');
  }

  // Bind de eventos assim que o DOM e o BrasilRPBridge estiverem prontos
  function bindUI() {
    const btnLobby = $('btnLobbyShop');
    if (btnLobby && !btnLobby.dataset.bound) {
      btnLobby.dataset.bound = '1';
      btnLobby.addEventListener('click', () => openShop('rewards'));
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
    }
    document.querySelectorAll('#shopTabsBar [data-shoptab]').forEach((btn) => {
      if (!btn.dataset.bound) {
        btn.dataset.bound = '1';
        btn.addEventListener('click', () => {
          activeTab = btn.getAttribute('data-shoptab');
          renderBody();
        });
      }
    });
  }

  // Callback global para o futuro SDK AdMob nativo chamar ao concluir o vídeo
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
