(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  function B() { return window.BrasilRPBridge; }

  // =========================================================================
  // 1. GARAGEM & CONCESSIONÁRIA (DESBLOQUEIO POR DINHEIRO)
  // =========================================================================
  const GARAGE_BUTTONS = [
    { id: 'phCallGta5Adder',     key: 'gta5_adder',     desc: 'GTA V • 348 km/h • AWD' },
    { id: 'phCallGta5EntityXf',  key: 'gta5_entityxf',  desc: 'GTA V • 352 km/h • Super' },
    { id: 'phCallGta5Cheetah',   key: 'gta5_cheetah',   desc: 'GTA V • 344 km/h • Super' },
    { id: 'phCallGta5Infernus',  key: 'gta5_infernus',  desc: 'GTA V • 340 km/h • Super' },
    { id: 'phCallGta5Vacca',     key: 'gta5_vacca',     desc: 'GTA V • 332 km/h • Super' },
    { id: 'phCallGta5Banshee',   key: 'gta5_banshee',   desc: 'GTA V • 315 km/h • Sport' },
    { id: 'phCallGta5Buffalo2',  key: 'gta5_buffalo2',  desc: 'GTA V • Franklin • 285 km/h' },
    { id: 'phCallGta5Police3',   key: 'gta5_police3',   desc: 'GTA V • Viatura LSPD' },
    { id: 'phCallGta5Bati',      key: 'gta5_bati',      desc: 'GTA V • Moto 295 km/h' },
    { id: 'phCallGta5Sanchez',   key: 'gta5_sanchez',   desc: 'GTA V • Trilha 215 km/h' },
    { id: 'phCallHeli',          key: 'helicopter',     desc: 'Voo Livre • 205 km/h' },
    { id: 'phCallGt300',         key: 'toyota_gr_supra_gt300', desc: 'Corrida • 296 km/h' },
    { id: 'phCallLexus',         key: 'lexus_lc_500_wald', desc: 'V8 477cv • 270 km/h' },
    { id: 'phCallGol',           key: 'car_gol',        desc: 'Clássico BR • Turbo' }
  ];

  function renderPhoneGarage() {
    const b = B();
    if (!b || !b.save) return;
    const owned = Array.isArray(b.save.ownedVehicles) ? b.save.ownedVehicles : ['saveiro_brasil', 'car_gol'];
    const prices = b.VEHICLE_PRICES || {};
    const activeTypes = new Set((b.vehicles || []).map(v => v && v.type).filter(Boolean));
    for (const item of GARAGE_BUTTONS) {
      const btn = $(item.id);
      if (!btn) continue;
      const small = btn.querySelector('small');
      if (!small) continue;
      const price = prices[item.key] || 0;
      if (activeTypes.has(item.key)) {
        small.innerHTML = `${item.desc} • <b style="color:#38bdf8">🅿️ NA RUA (TOQUE P/ ESTACIONAR)</b>`;
        btn.style.opacity = '1';
      } else if (owned.includes(item.key) || price === 0) {
        small.innerHTML = `${item.desc} • <b style="color:#4ade80">✔ NA GARAGEM</b>`;
        btn.style.opacity = '1';
      } else {
        small.innerHTML = `${item.desc} • <b style="color:#fbbf24">🔒 R$ ${price.toLocaleString('pt-BR')}</b>`;
        btn.style.opacity = '0.92';
      }
    }
  }

  // =========================================================================
  // 2. OFICINA DO MECÂNICO BOLA (REPARO, MOTOR/TURBO, NITRO, PINTURA)
  // =========================================================================
  const ENGINE_COSTS = [0, 2500, 6000, 12000];
  const TUNING_PAINTS = [
    { name: 'Azul BR', hex: '#0b4fe0' },
    { name: 'Vermelho', hex: '#e11d48' },
    { name: 'Ouro', hex: '#f59e0b' },
    { name: 'Branco', hex: '#f8fafc' },
    { name: 'Preto', hex: '#18181b' },
    { name: 'Verde', hex: '#10b981' },
    { name: 'Roxo', hex: '#8b5cf6' }
  ];

  function getTargetCarForTuning() {
    const b = B();
    if (!b) return null;
    if (b.player && b.player.inCar) return b.player.inCar;
    if (b.vehicles && b.vehicles.length) {
      const p = b.player.pos;
      let best = null, bestD = 18;
      for (const v of b.vehicles) {
        if (!v || !v.pos) continue;
        const d = Math.hypot(v.pos.x - p.x, v.pos.z - p.z);
        if (d < bestD) { bestD = d; best = v; }
      }
      return best;
    }
    return null;
  }

  let _lscTab = 'perf';
  let _lscPaintCat = 'metallic';

  function renderTuningUI() {
    const b = B();
    if (!b || !b.save) return;
    const box = $('phTuningBody');
    if (!box) return;
    const car = getTargetCarForTuning();
    if (!car) {
      box.innerHTML = `
        <div class="m-story-card" style="text-align:center">
          <div class="m-card-title">🔧 Los Santos Customs</div>
          <div class="m-card-desc">Entre em um veículo ou fique ao lado dele (até 18m) para personalizar com peças, física e cores reais do GTA V.</div>
        </div>`;
      return;
    }

    const data = window.BrasilLSCustomsData;
    const up = (data && data.upgrades) ? data.upgrades : null;
    const hInfo = (data && data.handling && data.handling[car.type]) || car.gta5Handling || {
      handlingName: (car.type || 'CUSTOM').toUpperCase(),
      brand: 'BrasilRP',
      class: 'Custom',
      fMass: Math.round((car.mass || 1.45) * 1000),
      fInitialDriveMaxFlatVel: Math.round((car.baseTopSpeedMs || 65) * 2.1),
      fInitialDriveForce: 0.30,
      fDriveBiasFront: 0.0,
      nInitialDriveGears: 5,
      fBrakeForce: 0.80,
      fTractionCurveMax: 2.30
    };

    if (!b.save.tuning) b.save.tuning = {};
    if (!b.save.tuning[car.type]) b.save.tuning[car.type] = {};
    const t = b.save.tuning[car.type];

    const engLv = Math.max(0, Math.min(4, t.engineLv || 0));
    const transLv = Math.max(0, Math.min(3, t.transLv || 0));
    const turboLv = Math.max(0, Math.min(1, t.turboLv || 0));
    const brakeLv = Math.max(0, Math.min(3, t.brakeLv || 0));
    const suspLv = Math.max(0, Math.min(4, t.suspLv || 0));
    const armorLv = Math.max(0, Math.min(5, t.armorLv || 0));
    const nitroLv = Math.max(0, Math.min(2, t.nitroLv || 0));
    const tintLv = Math.max(0, Math.min(3, t.tintLv || 0));
    const hpPct = Math.round(car.hp || 100);

    const driveTag = hInfo.fDriveBiasFront >= 0.9 ? 'FWD' : (hInfo.fDriveBiasFront <= 0.05 ? 'RWD' : 'AWD');
    const curTopKmh = Math.round((car.maxTopSpeedMs || car.baseTopSpeedMs || 70) * 3.6);
    const spdPct = Math.min(100, Math.round((curTopKmh / 440) * 100));
    const accPct = Math.min(100, Math.round(((car.accelPower || 30) / 62) * 100));
    const brkPct = Math.min(100, Math.round(((hInfo.fBrakeForce || 0.8) * (car.brakeMult || 1.0) / 1.55) * 100));
    const grpPct = Math.min(100, Math.round(((hInfo.fTractionCurveMax || 2.3) * (car.gripMult || 1.0) / 3.25) * 100));
    const armPct = Math.min(100, Math.round(armorLv * 20));

    const statBar = (label, pct, valText, color) => `
      <div style="display:flex;align-items:center;gap:6px;font-size:10px;margin:2px 0">
        <span style="width:66px;color:#cbd5e1;font-weight:700">${label}</span>
        <div style="flex:1;height:6px;background:rgba(15,23,42,0.85);border-radius:3px;overflow:hidden;border:1px solid rgba(148,163,184,0.2)">
          <div style="width:${pct}%;height:100%;background:${color};transition:width 0.25s"></div>
        </div>
        <span style="width:48px;text-align:right;color:#f8fafc;font-weight:700">${valText}</span>
      </div>`;

    const tabBtn = (id, label) => `
      <button data-lsc-tab="${id}" style="flex:1;padding:6px 4px;border-radius:7px;font-size:10px;font-weight:800;cursor:pointer;border:1px solid ${_lscTab === id ? '#f59e0b' : 'rgba(148,163,184,0.25)'};background:${_lscTab === id ? 'linear-gradient(180deg,#f59e0b,#d97706)' : 'rgba(15,23,42,0.75)'};color:${_lscTab === id ? '#111827' : '#e2e8f0'}">${label}</button>`;

    const fmtR = (n) => 'R$ ' + Number(n || 0).toLocaleString('pt-BR');
    let bodyHtml = '';

    if (_lscTab === 'perf') {
      const nextRow = (arr, cur) => (arr && cur + 1 < arr.length) ? arr[cur + 1] : null;
      const nEng = nextRow(up && up.engine, engLv);
      const nTr = nextRow(up && up.transmission, transLv);
      const nTb = nextRow(up && up.turbo, turboLv);
      const nBr = nextRow(up && up.brakes, brakeLv);
      const nSp = nextRow(up && up.suspension, suspLv);
      const nAr = nextRow(up && up.armor, armorLv);
      const nNt = nextRow(up && up.nitro, nitroLv);

      const upBtn = (id, icon, title, curLabel, nextObj) => `
        <button class="m-btn gold" id="${id}" ${!nextObj ? 'disabled style="opacity:0.55"' : ''} style="text-align:left;padding:7px 10px;font-size:11px">
          ${icon} <b>${title}:</b> ${curLabel}${nextObj ? ` → <span style="color:#fef08a">${nextObj.label} (${fmtR(nextObj.price)})</span>` : ' — MÁXIMO'}
        </button>`;

      bodyHtml = `
        <div style="display:flex;flex-direction:column;gap:6px;margin-top:8px">
          <button class="m-btn gold" id="btnTunRepair" style="text-align:left;padding:7px 10px;font-size:11px">🛠️ <b>Reparar Veículo</b> (HP ${hpPct}%) — R$ 250</button>
          ${upBtn('btnLscEng', '⚡', 'Motor', `EMS Nv ${engLv}/4`, nEng)}
          ${upBtn('btnLscTrans', '⚙️', 'Transmissão', `Nv ${transLv}/3`, nTr)}
          ${upBtn('btnLscTurbo', '💨', 'Turbo', turboLv ? 'Instalado' : 'Sem Turbo', nTb)}
          ${upBtn('btnLscBrake', '🛑', 'Freios', `Nv ${brakeLv}/3`, nBr)}
          ${upBtn('btnLscSusp', '📐', 'Suspensão', `Nv ${suspLv}/4`, nSp)}
          ${upBtn('btnLscArmor', '🛡️', 'Blindagem', `${armorLv * 20}%`, nAr)}
          ${upBtn('btnLscNitro', '🔥', 'Nitro', `${car.nitroMax || 100}%`, nNt)}
        </div>`;
    } else if (_lscTab === 'paint') {
      const allCols = (data && Array.isArray(data.colors) && data.colors.length) ? data.colors : TUNING_PAINTS.map((p, i) => ({ id: i, name: p.name, hex: p.hex, cat: 'metallic' }));
      const catTabs = [
        ['metallic', 'Metálico'],
        ['matte', 'Fosco'],
        ['classic', 'Clássico'],
        ['metal', 'Cromo/Metal'],
        ['util', 'Utilitário']
      ];
      const filtered = allCols.filter((c) => c.cat === _lscPaintCat);
      const paintPrice = _lscPaintCat === 'metal' ? 2800 : (_lscPaintCat === 'matte' ? 1400 : 950);
      bodyHtml = `
        <div style="display:flex;gap:4px;margin-top:8px;flex-wrap:wrap">
          ${catTabs.map(([cid, clab]) => `<button data-pcat="${cid}" style="padding:4px 7px;border-radius:6px;font-size:10px;font-weight:700;cursor:pointer;border:1px solid ${_lscPaintCat === cid ? '#38bdf8' : 'rgba(148,163,184,0.25)'};background:${_lscPaintCat === cid ? '#0284c7' : 'rgba(15,23,42,0.75)'};color:#f8fafc">${clab}</button>`).join('')}
        </div>
        <div style="margin-top:6px;font-size:10px;color:#cbd5e1;font-weight:700">🎨 Paleta Oficial GTA V (carcols.ymt • ${filtered.length} cores) — ${fmtR(paintPrice)}</div>
        <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:5px;margin-top:6px;max-height:190px;overflow-y:auto;padding-right:2px">
          ${filtered.map((c) => {
            const active = (t.paint || '').toLowerCase() === c.hex.toLowerCase() && (t.paintCat || 'metallic') === c.cat;
            return `<button data-lsc-paint="${c.hex}" data-lsc-pcat="${c.cat}" data-lsc-pname="${c.name}" title="${c.name}" style="height:26px;border-radius:6px;background:${c.hex};border:${active ? '2px solid #facc15' : '1px solid rgba(255,255,255,0.28)'};cursor:pointer"></button>`;
          }).join('')}
        </div>`;
    } else if (_lscTab === 'wheels') {
      const wheelCols = [
        { name: 'Liga Prata', hex: '#c7cdd6' },
        { name: 'Preto Brilhante', hex: '#0d1014' },
        { name: 'Grafite', hex: '#383e46' },
        { name: 'Ouro Corrida', hex: '#d4af37' },
        { name: 'Bronze', hex: '#8c6239' },
        { name: 'Branco Gelo', hex: '#f1f5f9' },
        { name: 'Vermelho Torino', hex: '#b91c1c' },
        { name: 'Azul Ultra', hex: '#1d4ed8' },
        { name: 'Verde Limão', hex: '#65a30d' },
        { name: 'Laranja', hex: '#ea580c' },
        { name: 'Roxo', hex: '#7e22ce' },
        { name: 'Rosa', hex: '#db2777' }
      ];
      const tints = (up && up.tint) || [
        { lv: 0, label: 'Vidro Transparente', price: 0 },
        { lv: 1, label: 'Fumê Claro (G35)', price: 900 },
        { lv: 2, label: 'Fumê Escuro (G20)', price: 1600 },
        { lv: 3, label: 'Limousine (G5)', price: 2500 }
      ];
      bodyHtml = `
        <div style="margin-top:8px;font-size:10px;color:#cbd5e1;font-weight:700">🛞 COR DOS AROS / RODAS — R$ 750</div>
        <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:5px;margin-top:5px">
          ${wheelCols.map((wc) => `<button data-wheel-paint="${wc.hex}" title="${wc.name}" style="height:26px;border-radius:6px;background:${wc.hex};border:${t.wheelPaint === wc.hex ? '2px solid #facc15' : '1px solid rgba(255,255,255,0.28)'};cursor:pointer"></button>`).join('')}
        </div>
        <div style="margin-top:10px;font-size:10px;color:#cbd5e1;font-weight:700">🪟 INSULFILM NOS VIDROS</div>
        <div style="display:flex;flex-direction:column;gap:5px;margin-top:5px">
          ${tints.map((tn) => `<button class="m-btn gold" data-tint-lv="${tn.lv}" data-tint-price="${tn.price}" style="text-align:left;padding:6px 9px;font-size:11px;${tintLv === tn.lv ? 'outline:2px solid #facc15' : ''}">${tintLv === tn.lv ? '✅ ' : ''}${tn.label} — ${tn.price ? fmtR(tn.price) : 'Grátis'}</button>`).join('')}
        </div>`;
    } else {
      const xenons = (up && up.xenon) || [];
      const neons = (up && up.neon) || [];
      bodyHtml = `
        <div style="margin-top:8px;font-size:10px;color:#cbd5e1;font-weight:700">💡 FARÓIS XENON</div>
        <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:5px;margin-top:5px">
          ${xenons.map((x) => `<button class="m-btn gold" data-xenon-hex="${x.hex}" data-xenon-price="${x.price}" style="padding:6px 7px;font-size:10px;text-align:left;${(t.xenonHex || '#fff4d8') === x.hex ? 'outline:2px solid #facc15' : ''}"><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${x.hex};margin-right:4px"></span>${x.label} (${x.price ? fmtR(x.price) : 'Padrão'})</button>`).join('')}
        </div>
        <div style="margin-top:10px;font-size:10px;color:#cbd5e1;font-weight:700">✨ KIT NEON INFERIOR</div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:5px;margin-top:5px">
          ${neons.map((n) => `<button class="m-btn gold" data-neon-hex="${n.hex}" data-neon-price="${n.price}" style="padding:5px 6px;font-size:10px;text-align:left;${(t.neonHex || '') === n.hex ? 'outline:2px solid #facc15' : ''}"><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${n.hex || '#334155'};margin-right:4px"></span>${n.label}</button>`).join('')}
        </div>`;
    }

    box.innerHTML = `
      <div class="m-story-card" style="padding:10px">
        <div class="m-card-head" style="margin-bottom:4px">
          <span class="m-badge story">🔧 LS CUSTOMS • ${car.name || car.type}</span>
          <span class="m-reward" style="font-size:10px">${hInfo.brand} • ${hInfo.class}</span>
        </div>
        <div style="font-size:10px;color:#94a3b8;margin-bottom:6px">
          Handling: <b>${hInfo.handlingName}</b> • ${hInfo.fMass} kg • ${driveTag} • ${hInfo.nInitialDriveGears} marchas
        </div>
        ${statBar('Velocidade', spdPct, curTopKmh + ' km/h', '#38bdf8')}
        ${statBar('Aceleração', accPct, accPct + '%', '#f59e0b')}
        ${statBar('Frenagem', brkPct, brkPct + '%', '#ef4444')}
        ${statBar('Tração', grpPct, grpPct + '%', '#22c55e')}
        ${statBar('Blindagem', armPct, armPct + '%', '#a855f7')}
        <div style="display:flex;gap:4px;margin-top:8px">
          ${tabBtn('perf', '⚡ Perf.')}
          ${tabBtn('paint', '🎨 Pintura')}
          ${tabBtn('wheels', '🛞 Rodas')}
          ${tabBtn('lights', '💡 Luzes')}
        </div>
        ${bodyHtml}
      </div>`;

    box.querySelectorAll('[data-lsc-tab]').forEach((btn) => {
      btn.onclick = () => { _lscTab = btn.getAttribute('data-lsc-tab'); renderTuningUI(); };
    });
    box.querySelectorAll('[data-pcat]').forEach((btn) => {
      btn.onclick = () => { _lscPaintCat = btn.getAttribute('data-pcat'); renderTuningUI(); };
    });

    const installUpgrade = (btnId, field, arr, curLv, labelOk) => {
      const btn = $(btnId);
      if (!btn || !arr || curLv + 1 >= arr.length) return;
      const next = arr[curLv + 1];
      btn.onclick = () => {
        if (!b.spendMoney(next.price)) {
          b.showToast(`💰 Precisa de ${fmtR(next.price)}!`);
          return;
        }
        t[field] = next.lv;
        if (field === 'nitroLv' && next.nitroMax) { t.nitroMax = next.nitroMax; car.nitro = next.nitroMax; }
        b.persistSave();
        b.applyVehicleTuning(car);
        b.AudioFX.coin();
        b.showToast(`✅ ${labelOk}: ${next.label}!`);
        renderTuningUI();
      };
    };

    const btnRep = $('btnTunRepair');
    if (btnRep) btnRep.onclick = () => {
      const hasPartDmg = Boolean(car.headLightLBroken || car.headLightRBroken || car.tailLightBroken || (car._detachParts && car._detachParts.some((d) => d.state !== 'intact')));
      if (car.hp >= 99 && !car.broken && !hasPartDmg) { b.showToast('✨ Veículo já está 100% intacto!'); return; }
      if (!b.spendMoney(250)) { b.showToast('💰 Precisa de R$ 250!'); return; }
      car.hp = 100; car.broken = false; car.burning = false; car.exploded = false;
      if (b.restoreVehiclePartsAndLights) b.restoreVehiclePartsAndLights(car);
      b.AudioFX.coin();
      b.showToast('🛠️ Veículo, lataria, peças e faróis restaurados na LS Customs!');
      renderTuningUI();
    };

    if (up) {
      installUpgrade('btnLscEng', 'engineLv', up.engine, engLv, 'Motor');
      installUpgrade('btnLscTrans', 'transLv', up.transmission, transLv, 'Transmissão');
      installUpgrade('btnLscTurbo', 'turboLv', up.turbo, turboLv, 'Turbo');
      installUpgrade('btnLscBrake', 'brakeLv', up.brakes, brakeLv, 'Freios');
      installUpgrade('btnLscSusp', 'suspLv', up.suspension, suspLv, 'Suspensão');
      installUpgrade('btnLscArmor', 'armorLv', up.armor, armorLv, 'Blindagem');
      installUpgrade('btnLscNitro', 'nitroLv', up.nitro, nitroLv, 'Nitro');
    }

    box.querySelectorAll('[data-lsc-paint]').forEach((sw) => {
      sw.onclick = () => {
        const hex = sw.getAttribute('data-lsc-paint');
        const pcat = sw.getAttribute('data-lsc-pcat') || 'metallic';
        const pname = sw.getAttribute('data-lsc-pname') || 'Pintura GTA V';
        const price = pcat === 'metal' ? 2800 : (pcat === 'matte' ? 1400 : 950);
        if (!b.spendMoney(price)) { b.showToast(`💰 Pintura custa ${fmtR(price)}!`); return; }
        t.paint = hex;
        t.paintCat = pcat;
        b.persistSave();
        b.paintVehicle(car, hex, pcat);
        b.AudioFX.coin();
        b.showToast(`🎨 ${pname} aplicada!`);
        renderTuningUI();
      };
    });

    box.querySelectorAll('[data-wheel-paint]').forEach((sw) => {
      sw.onclick = () => {
        const hex = sw.getAttribute('data-wheel-paint');
        if (!b.spendMoney(750)) { b.showToast('💰 Cor das rodas custa R$ 750!'); return; }
        t.wheelPaint = hex;
        b.persistSave();
        b.applyVehicleTuning(car);
        b.AudioFX.coin();
        b.showToast('🛞 Cor dos aros aplicada!');
        renderTuningUI();
      };
    });

    box.querySelectorAll('[data-tint-lv]').forEach((btn) => {
      btn.onclick = () => {
        const lv = Number(btn.getAttribute('data-tint-lv') || 0);
        const price = Number(btn.getAttribute('data-tint-price') || 0);
        if (lv === tintLv) return;
        if (price > 0 && !b.spendMoney(price)) { b.showToast(`💰 Insulfilm custa ${fmtR(price)}!`); return; }
        t.tintLv = lv;
        b.persistSave();
        b.applyVehicleTuning(car);
        b.AudioFX.coin();
        b.showToast('🪟 Insulfilm aplicado nos vidros!');
        renderTuningUI();
      };
    });

    box.querySelectorAll('[data-xenon-hex]').forEach((btn) => {
      btn.onclick = () => {
        const hex = btn.getAttribute('data-xenon-hex');
        const price = Number(btn.getAttribute('data-xenon-price') || 0);
        if ((t.xenonHex || '#fff4d8') === hex) return;
        if (price > 0 && !b.spendMoney(price)) { b.showToast(`💰 Xenon custa ${fmtR(price)}!`); return; }
        t.xenonHex = hex;
        b.persistSave();
        b.applyVehicleTuning(car);
        b.AudioFX.coin();
        b.showToast('💡 Faróis Xenon instalados!');
        renderTuningUI();
      };
    });

    box.querySelectorAll('[data-neon-hex]').forEach((btn) => {
      btn.onclick = () => {
        const hex = btn.getAttribute('data-neon-hex') || '';
        const price = Number(btn.getAttribute('data-neon-price') || 0);
        if ((t.neonHex || '') === hex) return;
        if (price > 0 && !b.spendMoney(price)) { b.showToast(`💰 Kit Neon custa ${fmtR(price)}!`); return; }
        t.neonHex = hex;
        b.persistSave();
        b.applyVehicleTuning(car);
        b.AudioFX.coin();
        b.showToast(hex ? '✨ Kit Neon instalado!' : '✨ Neon removido!');
        renderTuningUI();
      };
    });
  }

  // =========================================================================
  // 3. EQUIPAMENTOS & LOJA RÁPIDA (btnWeaponHud)
  // =========================================================================
  let lastTaserTime = 0;

  function updatePlayerBars() {
    const b = B();
    if (!b || !b.player) return;
    const hpEl = $('hpFill');
    const stEl = $('stamFill');
    if (hpEl) hpEl.style.width = Math.max(0, Math.min(100, b.player.hp)) + '%';
    if (stEl) stEl.style.width = Math.max(0, Math.min(100, b.player.stamina)) + '%';
  }

  function renderEquipModal() {
    const b = B();
    if (!b || !b.save) return;
    if (!b.save.items) b.save.items = { medkit: 1, energy: 1, armor: 0, taser: 0 };
    const it = b.save.items;
    const armorVal = Math.round(b.player.armor || 0);
    const body = $('equipModalBody');
    if (!body) return;

    const bw = window.BrasilWeapons;
    const wSave = bw ? bw.ensureSaveWeapons() : null;
    const eqId = bw ? bw.getEquippedId() : '';

    let weaponsHtml = '';
    if (bw && wSave) {
      weaponsHtml += `
        <div style="font-size:11px;font-weight:800;color:#fbbf24;letter-spacing:.4px;margin-top:2px">🔫 ARSENAL &amp; LOJA DE ARMAS 3D</div>
        <div class="eq-row">
          <div><b>👊 Punhos (Desarmado)</b> <small>${!eqId ? '✔ Equipado' : 'Combate corpo a corpo'}</small></div>
          <div class="eq-btns">
            <button class="pill-btn ${!eqId ? 'active' : ''}" data-weq="fists">${!eqId ? 'Em uso' : 'Equipar'}</button>
          </div>
        </div>`;
      for (const w of bw.CATALOG) {
        const owned = wSave.owned.includes(w.id);
        const isEq = eqId === w.id;
        const ammo = bw.getAmmo(w.id);
        const dmgLabel = w.pellets > 1 ? `${w.dmg}x${w.pellets}` : `${w.dmg}`;
        weaponsHtml += `
          <div class="eq-row">
            <div>
              <b>${w.icon} ${w.name}</b>
              <small>${w.cat} • Dano ${dmgLabel}${owned ? ` • <b>${ammo} balas</b>` : ''}</small>
            </div>
            <div class="eq-btns">
              ${owned
                ? `<button class="pill-btn ${isEq ? 'active' : ''}" data-weq="${w.id}">${isEq ? 'Equipado' : 'Equipar'}</button>
                   <button class="pill-btn" data-wammo="${w.id}">+${w.ammoPack} (R$${w.ammoPrice})</button>`
                : `<button class="pill-btn" data-wbuy="${w.id}">R$ ${w.price.toLocaleString('pt-BR')}</button>`
              }
            </div>
          </div>`;
      }
      weaponsHtml += `<div style="font-size:11px;font-weight:800;color:#38bdf8;letter-spacing:.4px;margin-top:6px">🎒 ITENS RP</div>`;
    }

    body.innerHTML = weaponsHtml + `
      <div class="eq-row">
        <div><b>🩹 Kit Médico</b> <small>(${it.medkit || 0}x) • +60 HP</small></div>
        <div class="eq-btns">
          <button class="pill-btn active" id="eqUseMed">Usar</button>
          <button class="pill-btn" id="eqBuyMed">R$ 150</button>
        </div>
      </div>
      <div class="eq-row">
        <div><b>⚡ Energético</b> <small>(${it.energy || 0}x) • 100% Stamina</small></div>
        <div class="eq-btns">
          <button class="pill-btn active" id="eqUseEng">Usar</button>
          <button class="pill-btn" id="eqBuyEng">R$ 80</button>
        </div>
      </div>
      <div class="eq-row">
        <div><b>🦺 Colete Balístico</b> <small>(${armorVal}% ativo)</small></div>
        <div class="eq-btns">
          <button class="pill-btn" id="eqBuyArm">R$ 600</button>
        </div>
      </div>
      <div class="eq-row">
        <div><b>🔫 Taser Tático RP</b> <small>${it.taser ? '✔ Equipado' : '🔒 Bloqueado'}</small></div>
        <div class="eq-btns">
          ${it.taser ? '<button class="pill-btn active" id="eqFireTaser">Disparar</button>' : '<button class="pill-btn" id="eqBuyTaser">R$ 1.200</button>'}
        </div>
      </div>
      <div id="ual2EmotesBox"></div>`;

    const bind = (id, fn) => { const e = $(id); if (e) e.onclick = fn; };

    body.style.maxHeight = '62vh';
    body.style.overflowY = 'auto';
    body.style.paddingRight = '4px';

    if (bw) {
      body.querySelectorAll('[data-weq]').forEach((btn) => {
        btn.onclick = () => {
          const wid = btn.getAttribute('data-weq');
          bw.equipWeapon(wid);
          renderEquipModal();
        };
      });
      body.querySelectorAll('[data-wbuy]').forEach((btn) => {
        btn.onclick = () => {
          const wid = btn.getAttribute('data-wbuy');
          if (bw.buyWeapon(wid)) renderEquipModal();
        };
      });
      body.querySelectorAll('[data-wammo]').forEach((btn) => {
        btn.onclick = () => {
          const wid = btn.getAttribute('data-wammo');
          if (bw.buyAmmo(wid)) renderEquipModal();
        };
      });
    }

    bind('eqBuyMed', () => {
      if (!b.spendMoney(150)) { b.showToast('💰 Precisa de R$ 150!'); return; }
      it.medkit = (it.medkit || 0) + 1;
      b.persistSave(); b.AudioFX.coin(); renderEquipModal();
    });
    bind('eqUseMed', () => {
      if ((it.medkit || 0) <= 0) { b.showToast('Sem Kit Médico! Compre por R$ 150.'); return; }
      if (b.player.hp >= 99) { b.showToast('Sua vida já está cheia!'); return; }
      it.medkit--; b.player.hp = Math.min(100, b.player.hp + 60);
      b.persistSave(); updatePlayerBars(); b.AudioFX.beep(720, 0.1);
      if (window.BrasilUAL2) window.BrasilUAL2.playPlayerAnim('Consume', { silent: true });
      b.showToast('🩹 +60 HP recuperado!'); renderEquipModal();
    });

    bind('eqBuyEng', () => {
      if (!b.spendMoney(80)) { b.showToast('💰 Precisa de R$ 80!'); return; }
      it.energy = (it.energy || 0) + 1;
      b.persistSave(); b.AudioFX.coin(); renderEquipModal();
    });
    bind('eqUseEng', () => {
      if ((it.energy || 0) <= 0) { b.showToast('Sem Energético! Compre por R$ 80.'); return; }
      it.energy--; b.player.stamina = 100;
      b.persistSave(); updatePlayerBars(); b.AudioFX.beep(860, 0.1);
      if (window.BrasilUAL2) window.BrasilUAL2.playPlayerAnim('Consume', { silent: true });
      b.showToast('⚡ Stamina 100% restaurada!'); renderEquipModal();
    });

    bind('eqBuyArm', () => {
      if ((b.player.armor || 0) >= 95) { b.showToast('Colete já está 100%!'); return; }
      if (!b.spendMoney(600)) { b.showToast('💰 Precisa de R$ 600!'); return; }
      b.player.armor = 100;
      b.AudioFX.coin(); b.showToast('🦺 Colete Balístico equipado (100%)!');
      renderEquipModal();
    });

    bind('eqBuyTaser', () => {
      if (!b.spendMoney(1200)) { b.showToast('💰 Taser Tático custa R$ 1.200!'); return; }
      it.taser = 1;
      b.persistSave(); b.AudioFX.coin();
      b.showToast('🔫 Taser Tático RP adquirido!');
      renderEquipModal();
    });

    bind('eqFireTaser', () => {
      const now = performance.now();
      if (now - lastTaserTime < 3500) { b.showToast('⏳ Recarregando Taser...'); return; }
      lastTaserTime = now;
      $('equipModal').classList.add('hidden');
      const p = b.player.pos;
      let hit = null, bestD = 9.5;
      for (const n of (b.npcs || [])) {
        if (!n || n.dead || !n.pos) continue;
        const d = Math.hypot(n.pos.x - p.x, n.pos.z - p.z);
        if (d < bestD) { bestD = d; hit = n; }
      }
      b.AudioFX.beep(1250, 0.16, 'sawtooth', 0.12);
      if (hit) {
        hit.hp = Math.max(0, (hit.hp || 100) - 45);
        hit.fleeTimer = 0;
        hit.stunTimer = 4.0;
        if (hit.hp <= 0) hit.dead = true;
        b.vibrate(45);
        b.showToast('⚡ Taser acertou o alvo! (-45 HP / Imobilizado)');
      } else {
        b.showToast('⚡ Taser disparado (nenhum NPC a menos de 9m)');
      }
    });
    if (window.BrasilUAL2 && window.BrasilUAL2.renderEmotesSection) {
      window.BrasilUAL2.renderEmotesSection($('ual2EmotesBox'), () => {
        const m = $('equipModal');
        if (m) m.classList.add('hidden');
      });
    }
  }

  function openEquipModal() {
    const m = $('equipModal');
    if (!m) return;
    renderEquipModal();
    m.classList.remove('hidden');
  }

  // =========================================================================
  // 4. PACOTES SECRETOS (12) + RADARES DE VELOCIDADE (6)
  // =========================================================================
  const PACKAGES_DATA = [
    { id: 'pkg_01', x: -165.0, z: -158.0, label: 'Beco Central' },
    { id: 'pkg_02', x: -35.0,  z: 22.0,   label: 'Atrás do McDonald\'s' },
    { id: 'pkg_03', x: -135.0, z: -195.0, label: 'Quintal da Safehouse' },
    { id: 'pkg_04', x: -52.0,  z: -750.0, label: 'Entrada Estádio Memorial' },
    { id: 'pkg_05', x: -190.0, z: -750.0, label: 'Arquibancada Oeste' },
    { id: 'pkg_06', x: 139.6,  z: -498.7, label: 'Ponte Callahan' },
    { id: 'pkg_07', x: 540.2,  z: -256.8, label: 'Docas de Portland' },
    { id: 'pkg_08', x: 435.8,  z: -449.7, label: 'Centro de Portland' },
    { id: 'pkg_09', x: 459.4,  z: -750.0, label: 'Portland Norte' },
    { id: 'pkg_10', x: -397.3, z: -593.5, label: 'Ponte Levadiça' },
    { id: 'pkg_11', x: -560.6, z: -359.6, label: 'Terminal Aeroporto' },
    { id: 'pkg_12', x: -28.0,  z: -118.0, label: 'Avenida Leste VIP' }
  ];

  const RADARS_DATA = [
    { id: 'rad_01', x: -47.2,  z: -346.9, targetKmh: 130, label: 'Radar Av. Norte' },
    { id: 'rad_02', x: -50.6,  z: -536.6, targetKmh: 165, label: 'Radar Reta Staunton' },
    { id: 'rad_03', x: 139.6,  z: -498.7, targetKmh: 155, label: 'Radar Ponte Callahan' },
    { id: 'rad_04', x: 445.0,  z: -590.0, targetKmh: 145, label: 'Radar Via Portland' },
    { id: 'rad_05', x: -397.3, z: -593.5, targetKmh: 150, label: 'Radar Ponte Levadiça' },
    { id: 'rad_06', x: -100.0, z: -175.0, targetKmh: 120, label: 'Radar Centro Staunton' }
  ];

  const JUMPS_DATA = [
    { id: 'jmp_01', x: -50.6,  z: -440.0, yaw: 0,           label: 'Rampa Reta Staunton' },
    { id: 'jmp_02', x: -114.5, z: -680.0, yaw: Math.PI / 2, label: 'Rampa Estádio Memorial' },
    { id: 'jmp_03', x: 110.0,  z: -498.7, yaw: Math.PI / 2, label: 'Rampa Ponte Callahan' },
    { id: 'jmp_04', x: 435.8,  z: -520.0, yaw: 0,           label: 'Rampa Centro Portland' },
    { id: 'jmp_05', x: 510.0,  z: -256.8, yaw: Math.PI / 2, label: 'Rampa Docas do Porto' },
    { id: 'jmp_06', x: -350.0, z: -593.5, yaw: Math.PI / 2, label: 'Rampa Ponte Levadiça' },
    { id: 'jmp_07', x: -560.6, z: -410.0, yaw: 0,           label: 'Rampa Pista Aeroporto' },
    { id: 'jmp_08', x: -155.0, z: -173.0, yaw: Math.PI / 2, label: 'Rampa Avenida Central' }
  ];

  let worldPropsBuilt = false;
  const packageMeshes = [];
  const radarCooldown = {};
  const jumpCooldown = {};
  let prevHpForArmor = 100;
  let chaserPolice = null; // { grp, lightB, lightR, pos, yaw, bustTimer }

  function buildWorldProps() {
    const b = B();
    if (!b || !b.scene || worldPropsBuilt || typeof THREE === 'undefined') return;
    worldPropsBuilt = true;
    const collected = Array.isArray(b.save.collectedPackages) ? b.save.collectedPackages : [];

    const pkgGeo = new THREE.BoxGeometry(0.95, 0.65, 0.95);
    const pkgMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.75, metalness: 0.7, roughness: 0.2 });
    const haloGeo = new THREE.RingGeometry(0.8, 1.15, 24);
    const haloMat = new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide, transparent: true, opacity: 0.55 });

    for (const p of PACKAGES_DATA) {
      if (collected.includes(p.id)) continue;
      const gy = b.getSafeGroundForSpawn(p.x, p.z, 2.0);
      const grp = new THREE.Group();
      grp.position.set(p.x, gy + 1.15, p.z);
      const box = new THREE.Mesh(pkgGeo, pkgMat);
      const ring = new THREE.Mesh(haloGeo, haloMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -0.95;
      grp.add(box, ring);
      b.scene.add(grp);
      packageMeshes.push({ def: p, grp, box, baseY: gy + 1.15 });
    }

    // Postes visuais discretos nos radares
    const poleGeo = new THREE.CylinderGeometry(0.14, 0.18, 4.5, 8);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.4 });
    const camGeo = new THREE.BoxGeometry(0.65, 0.5, 0.75);
    const camMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.8 });
    for (const r of RADARS_DATA) {
      const gy = b.getSafeGroundForSpawn(r.x, r.z, 2.0);
      const grp = new THREE.Group();
      grp.position.set(r.x + 6.5, gy, r.z);
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.y = 2.25;
      const cam = new THREE.Mesh(camGeo, camMat);
      cam.position.y = 4.5;
      grp.add(pole, cam);
      b.scene.add(grp);
    }

    // 8 Rampas de Saltos Unicos
    const rampGeo = new THREE.BoxGeometry(4.2, 0.35, 6.2);
    const rampMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0x78350f, emissiveIntensity: 0.45, metalness: 0.5, roughness: 0.35 });
    for (const jp of JUMPS_DATA) {
      const gy = b.getSafeGroundForSpawn(jp.x, jp.z, 2.0);
      const rGrp = new THREE.Group();
      rGrp.position.set(jp.x, gy + 0.65, jp.z);
      rGrp.rotation.y = jp.yaw;
      const ramp = new THREE.Mesh(rampGeo, rampMat);
      ramp.rotation.x = -0.32;
      rGrp.add(ramp);
      b.scene.add(rGrp);
    }
  }

  function spawnChaserPolice(b, p, wantedLevel) {
    if (chaserPolice || typeof THREE === 'undefined' || !b.scene) return;
    let grp = null, lightB = null, lightR = null, wheels = [];
    if (typeof window._createGta5PoliceChaser === 'function') {
      const built = window._createGta5PoliceChaser((wantedLevel || 2) >= 4);
      if (built && built.grp) {
        grp = built.grp;
        lightB = built.lightB;
        lightR = built.lightR;
        wheels = built.wheels || [];
      }
    }
    if (!grp) return;
    let sx = null, sz = null, sy = null, syaw = null;
    if (window.BrasilLosSantos && window.BrasilLosSantos.pickTrafficSpawn) {
      const sp = window.BrasilLosSantos.pickTrafficSpawn(p.x, p.z, 26, 72, p.y);
      if (!sp) return; // Nunca spawna viatura dentro de prédios/paredes — espera achar rua real!
      sx = sp.x; sz = sp.z; sy = sp.y; syaw = sp.yaw;
    } else {
      const ang = Math.random() * Math.PI * 2;
      sx = p.x + Math.cos(ang) * 42;
      sz = p.z + Math.sin(ang) * 42;
      sy = b.getSafeGroundForSpawn(sx, sz, p.y);
      syaw = Math.atan2(p.x - sx, p.z - sz);
    }
    grp.position.set(sx, sy + 0.08, sz);
    grp.rotation.y = syaw;
    b.scene.add(grp);
    chaserPolice = {
      grp, mesh: grp, lightB, lightR, wheels, pos: grp.position,
      vel: new THREE.Vector3(), forwardSign: 1,
      yaw: syaw, bustTimer: 0,
      hp: 100, engineHp: 100, broken: false, burning: false, exploded: false,
      isPoliceChaser: true, shootCooldown: 1.2, steerAvoidDir: 1, stuckTimer: 0
    };
    window._activePoliceChaser = chaserPolice;
    b.showToast('🚨 Viatura POLÍCIA 190 em perseguição!', 2600);
  }

  function removeChaserPolice(b) {
    if (!chaserPolice) return;
    if (b && b.scene && chaserPolice.grp) b.scene.remove(chaserPolice.grp);
    chaserPolice = null;
    window._activePoliceChaser = null;
  }

  // =========================================================================
  // 5. CONTRATOS DIÁRIOS (3 METAS POR DIA)
  // =========================================================================
  function getTodayKey() {
    return new Date().toISOString().slice(0, 10);
  }

  function ensureDailyContracts() {
    const b = B();
    if (!b || !b.save) return null;
    const today = getTodayKey();
    if (!b.save.dailyContracts || b.save.dailyContracts.date !== today) {
      b.save.dailyContracts = {
        date: today,
        baseSide: b.save.sideDone || 0,
        basePkg: (b.save.collectedPackages || []).length,
        radarsHit: 0,
        claimed: { c1: false, c2: false, c3: false }
      };
      b.persistSave();
    }
    return b.save.dailyContracts;
  }

  function rewardPlayer(cash, xp, msg) {
    const b = B();
    if (!b || !b.save) return;
    b.save.cash = (b.save.cash || 0) + cash;
    b.save.xp = (b.save.xp || 0) + xp;
    b.persistSave();
    b.refreshMoneyUI();
    b.AudioFX.coin();
    b.showToast(msg, 3600);
  }

  function renderDailyUI() {
    const b = B();
    const dc = ensureDailyContracts();
    const box = $('phDailyList');
    if (!dc || !box || !b) return;

    const sideProg = Math.min(2, Math.max(0, (b.save.sideDone || 0) - (dc.baseSide || 0)));
    const radProg = Math.min(2, dc.radarsHit || 0);
    const pkgProg = Math.min(3, Math.max(0, (b.save.collectedPackages || []).length - (dc.basePkg || 0)));

    const rows = [
      { title: '🚕 Trabalhador da Cidade', desc: 'Conclua 2 missões secundárias hoje', prog: sideProg, max: 2, reward: 'R$ 1.500', done: dc.claimed.c1 },
      { title: '📸 Pé Pesado nos Radares', desc: 'Bata a meta em 2 radares hoje', prog: radProg, max: 2, reward: 'R$ 1.800', done: dc.claimed.c2 },
      { title: '💼 Caçador de Pacotes', desc: 'Colete 3 pacotes secretos hoje', prog: pkgProg, max: 3, reward: 'R$ 2.000', done: dc.claimed.c3 }
    ];

    box.innerHTML = rows.map(r => `
      <div class="daily-item ${r.done ? 'done' : ''}">
        <div><b>${r.title}</b><small>${r.desc} (${r.prog}/${r.max})</small></div>
        <span class="daily-rew">${r.done ? '✔ PAGO' : r.reward}</span>
      </div>`).join('');
  }

  // =========================================================================
  // 5B. CORRIDA DE RUA — DRAG RACING (SEU CARRO VS MUSTANG GTD IA - APEX)
  // =========================================================================
  const DRAG_ROUTE = [
    { x: -46.5, z: -260.0 },
    { x: -47.2, z: -346.9 },
    { x: -49.0, z: -480.0 },
    { x: -50.6, z: -580.0 },
    { x: -51.8, z: -735.0 }
  ];
  let dragState = null; // { phase: 'countdown'|'racing'|'done', timer, elapsed, rivalMesh, rivalWheels, rivalPos, rivalYaw, rivalSpeed, wpIdx, finishArch, playerFinished, rivalFinished, playerTime, rivalTime }

  function cleanupDragRace() {
    const b = B();
    if (!dragState) return;
    if (b && b.scene) {
      if (dragState.rivalMesh) b.scene.remove(dragState.rivalMesh);
      if (dragState.finishArch) b.scene.remove(dragState.finishArch);
    }
    dragState = null;
    if (b && b.clearGpsDestination) b.clearGpsDestination();
    const mb = $('missionBanner');
    if (mb) mb.classList.add('hidden');
  }

  function startDragRace() {
    const b = B();
    if (!b || !b.player || !b.scene) return;
    if (!b.player.inCar || b.player.inCar.isHelicopter) {
      b.showToast('🚗 Entre em um carro primeiro para disputar o Drag Racing!', 3000);
      return;
    }
    if (dragState) cleanupDragRace();

    if ($('phoneModal')) $('phoneModal').classList.add('hidden');

    // Posiciona carro do jogador na faixa esquerda da largada (-51.5, -260) apontando para -Z (yaw = Math.PI)
    const car = b.player.inCar;
    const startY = b.getSafeGroundForSpawn(-51.5, -260.0, car.pos.y);
    car.pos.set(-51.5, startY + 0.05, -260.0);
    car.yaw = Math.PI;
    car.speed = 0;
    car.vel.set(0, 0, 0);
    if (car.mesh) {
      car.mesh.position.copy(car.pos);
      car.mesh.rotation.y = car.yaw;
    }

    // Spawna Mustang GTD IA na faixa direita (-45.5, -260)
    const tpl = b.vehicleTemplates && (b.vehicleTemplates.gta5_entityxf || b.vehicleTemplates.gta5_adder);
    let rivalMesh = null;
    const rivalWheels = [];
    if (tpl) {
      rivalMesh = tpl.clone(true);
      rivalMesh.traverse((o) => {
        if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; }
        if (['WheelFL', 'WheelFR', 'WheelRL', 'WheelRR'].includes(o.name)) rivalWheels.push(o);
      });
    } else {
      rivalMesh = new THREE.Mesh(
        new THREE.BoxGeometry(1.9, 1.1, 4.4),
        new THREE.MeshStandardMaterial({ color: 0xe11d48, metalness: 0.7, roughness: 0.25 })
      );
    }
    const rY = b.getSafeGroundForSpawn(-45.5, -260.0, startY);
    rivalMesh.position.set(-45.5, rY + 0.04, -260.0);
    rivalMesh.rotation.order = 'YXZ';
    rivalMesh.rotation.y = Math.PI;
    b.scene.add(rivalMesh);

    // Arco de chegada luminoso no final da reta (-51.8, -735)
    const fin = DRAG_ROUTE[DRAG_ROUTE.length - 1];
    const finY = b.getSafeGroundForSpawn(fin.x, fin.z, startY);
    const finishArch = new THREE.Group();
    finishArch.position.set(fin.x, finY, fin.z);
    const postGeo = new THREE.CylinderGeometry(0.22, 0.25, 6.5, 10);
    const postMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.7 });
    const pL = new THREE.Mesh(postGeo, postMat); pL.position.set(-6.5, 3.25, 0);
    const pR = new THREE.Mesh(postGeo, postMat); pR.position.set(6.5, 3.25, 0);
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(13.6, 1.1, 0.5), postMat); topBar.position.set(0, 6.5, 0);
    finishArch.add(pL, pR, topBar);
    b.scene.add(finishArch);

    if (b.setGpsDestination) b.setGpsDestination(fin.x, fin.z, '🏁 Chegada Drag Racing');

    dragState = {
      phase: 'countdown',
      timer: 3.2,
      lastBeep: 4,
      elapsed: 0,
      rivalMesh,
      rivalWheels,
      rivalPos: rivalMesh.position,
      rivalYaw: Math.PI,
      rivalSpeed: 0,
      wpIdx: 1,
      finishArch,
      playerFinished: false,
      rivalFinished: false,
      playerTime: 0,
      rivalTime: 0
    };

    const mb = $('missionBanner');
    const mt = $('missionText');
    if (mb && mt) {
      mb.classList.remove('hidden');
      mt.textContent = '🔥 DRAG RACING: Prepare-se... 3';
    }
    b.AudioFX.beep(520, 0.12);
  }

  function updateDragRace(dt) {
    if (!dragState) return;
    const b = B();
    if (!b || !b.player) return;

    const car = b.player.inCar;
    if (!car || car.isHelicopter) {
      b.showToast('❌ Drag Racing cancelado (você saiu do carro).');
      cleanupDragRace();
      return;
    }

    const mt = $('missionText');
    const mTimer = $('missionTimerTag');

    if (dragState.phase === 'countdown') {
      dragState.timer -= dt;
      // Mantém carro do jogador alinhado na largada até o JÁ!
      car.speed = 0;
      car.vel.set(0, 0, 0);
      const sec = Math.ceil(dragState.timer);
      if (sec < dragState.lastBeep && sec >= 1) {
        dragState.lastBeep = sec;
        b.AudioFX.beep(520, 0.1);
        if (mt) mt.textContent = `🔥 DRAG RACING: Prepare-se... ${sec}`;
      }
      if (dragState.timer <= 0) {
        dragState.phase = 'racing';
        dragState.elapsed = 0;
        b.AudioFX.beep(920, 0.22);
        b.vibrate(45);
        b.showToast('🚀 VALENDO! ACELERA TUDO!', 2000);
      }
      return;
    }

    if (dragState.phase === 'racing') {
      dragState.elapsed += dt;
      const fin = DRAG_ROUTE[DRAG_ROUTE.length - 1];

      // IA do Mustang GTD estilo Apex Circuit (segue waypoints + rubber-banding justo)
      const wp = DRAG_ROUTE[Math.min(dragState.wpIdx, DRAG_ROUTE.length - 1)];
      const dx = wp.x - dragState.rivalPos.x;
      const dz = wp.z - dragState.rivalPos.z;
      const distWp = Math.hypot(dx, dz);
      if (distWp < 12 && dragState.wpIdx < DRAG_ROUTE.length - 1) {
        dragState.wpIdx++;
      }

      const targetYaw = Math.atan2(dx, dz);
      let dyaw = targetYaw - dragState.rivalYaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      dragState.rivalYaw += Math.max(-2.2 * dt, Math.min(2.2 * dt, dyaw * 4.5 * dt));

      // Rubber-banding suave: Mustang IA acompanha o ritmo para duelo emocionante
      const playerDistFin = Math.hypot(car.pos.x - fin.x, car.pos.z - fin.z);
      const rivalDistFin = Math.hypot(dragState.rivalPos.x - fin.x, dragState.rivalPos.z - fin.z);
      const gap = rivalDistFin - playerDistFin; // positivo = rival está atrás
      let targetTopMs = 56.0; // ~201 km/h base
      if (gap > 18) targetTopMs = 68.0; // ~245 km/h se ficar para trás
      else if (gap < -22) targetTopMs = 46.0; // ~165 km/h se abrir muito na frente

      const accel = dragState.rivalSpeed < 25 ? 21.5 : 15.5;
      if (dragState.rivalSpeed < targetTopMs) {
        dragState.rivalSpeed = Math.min(targetTopMs, dragState.rivalSpeed + accel * dt);
      } else {
        dragState.rivalSpeed = Math.max(targetTopMs, dragState.rivalSpeed - 8.0 * dt);
      }

      dragState.rivalPos.x += Math.sin(dragState.rivalYaw) * dragState.rivalSpeed * dt;
      dragState.rivalPos.z += Math.cos(dragState.rivalYaw) * dragState.rivalSpeed * dt;
      dragState.rivalPos.y = b.getSafeGroundForSpawn(dragState.rivalPos.x, dragState.rivalPos.z, car.pos.y) + 0.04;
      dragState.rivalMesh.rotation.y = dragState.rivalYaw;

      const spinDelta = (dragState.rivalSpeed * dt) / 0.34;
      for (const w of dragState.rivalWheels) {
        w.rotation.x += spinDelta;
      }

      // HUD ao vivo
      const posTxt = playerDistFin <= rivalDistFin ? '1º LUGAR' : '2º LUGAR';
      if (mt) mt.textContent = `🔥 DRAG RACING (${posTxt}) • ${Math.round(playerDistFin)}m até a chegada`;
      if (mTimer) {
        mTimer.classList.remove('hidden');
        mTimer.textContent = `${dragState.elapsed.toFixed(1)}s`;
      }

      // Chegada
      if (!dragState.rivalFinished && (rivalDistFin < 11 || dragState.rivalPos.z <= fin.z)) {
        dragState.rivalFinished = true;
        dragState.rivalTime = dragState.elapsed;
      }
      if (!dragState.playerFinished && (playerDistFin < 11 || car.pos.z <= fin.z)) {
        dragState.playerFinished = true;
        dragState.playerTime = dragState.elapsed;
      }

      if (dragState.playerFinished || dragState.rivalFinished) {
        dragState.phase = 'done';
        const won = dragState.playerFinished && (!dragState.rivalFinished || dragState.playerTime <= dragState.rivalTime);
        if (won) {
          b.save.sideDone = (b.save.sideDone || 0) + 1;
          const tStr = dragState.playerTime.toFixed(2);
          if (!b.save.bestDragTime || dragState.playerTime < b.save.bestDragTime) {
            b.save.bestDragTime = Number(tStr);
          }
          rewardPlayer(3500, 300, `🏆 VITÓRIA NO DRAG RACING (${tStr}s)! +R$ 3.500 • +300 XP`);
        } else {
          b.AudioFX.beep(220, 0.25);
          b.showToast(`🏁 O Mustang GTD IA venceu (${dragState.rivalTime.toFixed(2)}s)! Tente tunar seu carro na Oficina do Bola.`, 4000);
        }
        setTimeout(cleanupDragRace, 2600);
      }
    }
  }

  // =========================================================================
  // 6. TICK PRINCIPAL DO CONTEÚDO DE MUNDO
  // =========================================================================
  let uiCheckTimer = 0;

  function tick(dt) {
    const b = B();
    if (!b || !b.save || !b.player) return;
    if (b.getGameMode && b.getGameMode() !== 'playing') return;

    if (!worldPropsBuilt) buildWorldProps();
    updateDragRace(dt);

    // Colete Balístico: absorve metade do dano recebido
    if ((b.player.armor || 0) > 0 && b.player.hp < prevHpForArmor) {
      const dmg = prevHpForArmor - b.player.hp;
      const absorb = Math.min(b.player.armor, dmg * 0.5);
      b.player.hp = Math.min(100, b.player.hp + absorb);
      b.player.armor = Math.max(0, b.player.armor - absorb);
      updatePlayerBars();
    }
    prevHpForArmor = b.player.hp;

    const p = b.player.inCar ? b.player.inCar.pos : b.player.pos;
    const now = performance.now();

    // Pacotes Secretos
    for (let i = packageMeshes.length - 1; i >= 0; i--) {
      const pm = packageMeshes[i];
      pm.box.rotation.y += dt * 1.8;
      pm.grp.position.y = pm.baseY + Math.sin(now * 0.003 + i) * 0.18;
      const dist = Math.hypot(p.x - pm.def.x, p.z - pm.def.z);
      if (dist < 3.4) {
        b.scene.remove(pm.grp);
        packageMeshes.splice(i, 1);
        if (!b.save.collectedPackages.includes(pm.def.id)) {
          b.save.collectedPackages.push(pm.def.id);
          const count = b.save.collectedPackages.length;
          rewardPlayer(750, 80, `💼 Pacote Secreto (${count}/${PACKAGES_DATA.length}): +R$ 750 • +80 XP!`);
          if (count === PACKAGES_DATA.length) {
            rewardPlayer(10000, 1000, '🏆 TODOS OS 12 PACOTES COLETADOS! Super Bônus +R$ 10.000!');
          }
        }
      }
    }

    // Radares de Velocidade (quando dirigindo)
    if (b.player.inCar && !b.player.inCar.isHelicopter) {
      const car = b.player.inCar;
      const kmh = Math.round(Math.abs(car.speed || 0) * 3.6);
      for (const r of RADARS_DATA) {
        const dist = Math.hypot(p.x - r.x, p.z - r.z);
        if (dist < 14 && kmh >= r.targetKmh && (!radarCooldown[r.id] || now - radarCooldown[r.id] > 12000)) {
          radarCooldown[r.id] = now;
          const prevRec = b.save.radarRecords[r.id] || 0;
          const firstTime = prevRec < r.targetKmh;
          if (kmh > prevRec) b.save.radarRecords[r.id] = kmh;
          const dc = ensureDailyContracts();
          if (dc) dc.radarsHit = (dc.radarsHit || 0) + 1;
          b.persistSave();
          if (firstTime) {
            rewardPlayer(600, 60, `📸 ${r.label}: ${kmh} km/h! Meta batida (+R$ 600 • +60 XP)`);
          } else {
            b.AudioFX.beep(980, 0.08);
            b.showToast(`📸 ${r.label}: ${kmh} km/h (Recorde: ${b.save.radarRecords[r.id]} km/h)`);
          }
        }
      }

      // 8 Rampas de Saltos Unicos
      if (!Array.isArray(b.save.completedJumps)) b.save.completedJumps = [];
      for (const jp of JUMPS_DATA) {
        const dist = Math.hypot(p.x - jp.x, p.z - jp.z);
        if (dist < 4.5 && kmh >= 65 && (!jumpCooldown[jp.id] || now - jumpCooldown[jp.id] > 5000)) {
          jumpCooldown[jp.id] = now;
          car.velY = Math.max(car.velY || 0, Math.min(13.5, kmh * 0.085));
          car.grounded = false;
          b.vibrate(45);
          b.AudioFX.beep(660, 0.14);
          if (!b.save.completedJumps.includes(jp.id)) {
            b.save.completedJumps.push(jp.id);
            const cnt = b.save.completedJumps.length;
            rewardPlayer(900, 90, `🦅 SALTO ÚNICO (${cnt}/${JUMPS_DATA.length}): ${jp.label} (+R$ 900 • +90 XP)!`);
            if (cnt === JUMPS_DATA.length) {
              rewardPlayer(8000, 800, '🏆 TODOS OS 8 SALTOS ÚNICOS COMPLETOS! +R$ 8.000!');
            }
          } else {
            b.showToast(`🦅 ${jp.label} (${kmh} km/h)!`);
          }
        }
      }
    }

    // Perseguicao Policial Real (LSPD GTA V) apenas a partir de 2 estrelas (wanted >= 2)
    const wanted = b.player.wanted || 0;
    if (wanted >= 2) {
      if (!chaserPolice) spawnChaserPolice(b, p, wanted);
      if (chaserPolice) {
        if (chaserPolice.burning && !chaserPolice.exploded) {
          chaserPolice.burnTimer = (chaserPolice.burnTimer || 2.2) - dt;
          if (b.spawnCrashSparksAndDebris && Math.random() < dt * 10) {
            b.spawnCrashSparksAndDebris(new THREE.Vector3(chaserPolice.pos.x, chaserPolice.pos.y + 1.0, chaserPolice.pos.z), new THREE.Vector3(0, 1, 0), 32);
          }
          if (chaserPolice.burnTimer <= 0 && b.triggerCarExplosion) {
            b.triggerCarExplosion(chaserPolice);
            setTimeout(() => removeChaserPolice(b), 6500);
          }
        }
        if (chaserPolice.exploded || chaserPolice.broken) {
          if (chaserPolice.lightB) chaserPolice.lightB.visible = false;
          if (chaserPolice.lightR) chaserPolice.lightR.visible = false;
        } else {
        const dx = p.x - chaserPolice.pos.x;
        const dz = p.z - chaserPolice.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 145) {
          removeChaserPolice(b);
        } else {
          const flash = Math.floor(now / 160) % 2 === 0;
          if (chaserPolice.lightB) chaserPolice.lightB.visible = flash;
          if (chaserPolice.lightR) chaserPolice.lightR.visible = !flash;
          if (dist > 6.5) {
            let desiredYaw = Math.atan2(dx, dz);
            if (window.BrasilNavMesh && window.BrasilNavMesh.isEnabled()) {
              const navCar = window.BrasilNavMesh.computeSteering(chaserPolice, p.x, p.z, { isCar: true });
              if (navCar && navCar.waypoint) {
                desiredYaw = Math.atan2(navCar.waypoint.x - chaserPolice.pos.x, navCar.waypoint.z - chaserPolice.pos.z);
              }
            }
            let targetYaw = desiredYaw;
            const prevPX = chaserPolice.pos.x, prevPZ = chaserPolice.pos.z;
            const hasBvh = Boolean(window.BrasilBVH && window.BrasilBVH.isEnabled && window.BrasilBVH.isEnabled() && window.BrasilBVH.getColliderCount && window.BrasilBVH.getColliderCount() > 0);
            let blockedAhead = false;
            if (hasBvh) {
              const orig = new THREE.Vector3(chaserPolice.pos.x, chaserPolice.pos.y + 0.95, chaserPolice.pos.z);
              const fDir = new THREE.Vector3(Math.sin(chaserPolice.yaw), 0, Math.cos(chaserPolice.yaw));
              const hitF = window.BrasilBVH.raycastShot(orig, fDir, 6.0);
              if (hitF && hitF.distance < 5.5) {
                blockedAhead = true;
                // Testa esquerda vs direita (±55°) para contornar prédios e muros pelas ruas!
                const yawL = chaserPolice.yaw + 0.96;
                const yawR = chaserPolice.yaw - 0.96;
                const hL = window.BrasilBVH.raycastShot(orig, new THREE.Vector3(Math.sin(yawL), 0, Math.cos(yawL)), 8.0);
                const hR = window.BrasilBVH.raycastShot(orig, new THREE.Vector3(Math.sin(yawR), 0, Math.cos(yawR)), 8.0);
                const dL = hL ? hL.distance : 9.0;
                const dR = hR ? hR.distance : 9.0;
                targetYaw = (dL >= dR) ? yawL : yawR;
              }
            }
            let diffY = targetYaw - chaserPolice.yaw;
            while (diffY > Math.PI) diffY -= Math.PI * 2;
            while (diffY < -Math.PI) diffY += Math.PI * 2;
            chaserPolice.yaw += diffY * Math.min(1, dt * (blockedAhead ? 5.5 : 3.4));
            // Escalada tática de velocidade da viatura por nível de estrela (1★ leve -> 2★ PIT -> 3★–5★ interceptação alta!)
            const baseChaseSpd = wanted <= 1 ? 11.5 : (wanted === 2 ? 14.5 : (wanted === 3 ? 17.2 : 20.5));
            const spdMs = blockedAhead ? 6.5 : baseChaseSpd;
            const stepX = Math.sin(chaserPolice.yaw) * spdMs * dt;
            const stepZ = Math.cos(chaserPolice.yaw) * spdMs * dt;
            chaserPolice.pos.x += stepX;
            chaserPolice.pos.z += stepZ;
            // Colisão real com paredes/prédios (nunca entra em prédios!)
            if (window.BrasilLosSantos && window.BrasilLosSantos.resolveMapWallCollision) {
              window.BrasilLosSantos.resolveMapWallCollision(chaserPolice.pos, 1.55, null, 1.0);
            }
            if (hasBvh) {
              const mdx = chaserPolice.pos.x - prevPX, mdz = chaserPolice.pos.z - prevPZ;
              const mLen = Math.hypot(mdx, mdz);
              if (mLen > 0.04) {
                const bh = window.BrasilBVH.raycastShot(new THREE.Vector3(prevPX, chaserPolice.pos.y + 0.95, prevPZ), new THREE.Vector3(mdx / mLen, 0, mdz / mLen), mLen + 1.5);
                if (bh && bh.distance < mLen + 1.4) {
                  chaserPolice.pos.x = prevPX;
                  chaserPolice.pos.z = prevPZ;
                  chaserPolice.yaw += 0.95 * dt * 4.0;
                }
              }
            }
            const gyP = b.getSafeGroundForSpawn(chaserPolice.pos.x, chaserPolice.pos.z, chaserPolice.pos.y);
            if (Number.isFinite(gyP) && Math.abs(gyP - chaserPolice.pos.y) < 3.5) {
              chaserPolice.pos.y += (gyP + 0.08 - chaserPolice.pos.y) * Math.min(1, dt * 12);
            }
            chaserPolice.grp.rotation.y = chaserPolice.yaw;
            if (chaserPolice.wheels && chaserPolice.wheels.length > 0) {
              const wSpin = spdMs * dt * 2.5;
              for (const w of chaserPolice.wheels) w.rotation.x = (w.rotation.x + wSpin) % (Math.PI * 2);
            }
          }
          const playerKmh = b.player.inCar ? Math.abs(b.player.inCar.speed || 0) * 3.6 : 0;
          if (dist < 7.5 && playerKmh < 8) {
            chaserPolice.bustTimer += dt;
            if (chaserPolice.bustTimer >= 4.0) {
              const fine = 300 * wanted;
              b.spendMoney(Math.min((b.save.cash || 0) + (b.save.bank || 0), fine));
              b.player.wanted = 0;
              b.player.wantedTimer = 0;
              b.AudioFX.beep(220, 0.2);
              b.showToast(`🚓 Abordado pela LSPD! Multa de R$ ${fine.toLocaleString('pt-BR')} aplicada.`, 3500);
              removeChaserPolice(b);
            }
          } else {
            chaserPolice.bustTimer = Math.max(0, chaserPolice.bustTimer - dt * 0.5);
          }
        }
        }
      }
    } else if (chaserPolice) {
      removeChaserPolice(b);
    }

    // Verifica Contratos Diários a cada 1s
    uiCheckTimer += dt;
    if (uiCheckTimer >= 1.0) {
      uiCheckTimer = 0;
      const dc = ensureDailyContracts();
      if (dc) {
        const sideProg = (b.save.sideDone || 0) - (dc.baseSide || 0);
        const pkgProg = (b.save.collectedPackages || []).length - (dc.basePkg || 0);
        if (!dc.claimed.c1 && sideProg >= 2) {
          dc.claimed.c1 = true;
          rewardPlayer(1500, 150, '✅ Contrato Diário: Trabalhador da Cidade (+R$ 1.500)!');
        }
        if (!dc.claimed.c2 && (dc.radarsHit || 0) >= 2) {
          dc.claimed.c2 = true;
          rewardPlayer(1800, 180, '✅ Contrato Diário: Pé Pesado (+R$ 1.800)!');
        }
        if (!dc.claimed.c3 && pkgProg >= 3) {
          dc.claimed.c3 = true;
          rewardPlayer(2000, 200, '✅ Contrato Diário: Caçador de Pacotes (+R$ 2.000)!');
        }
      }
    }
  }

  // Bind botão fechar modal equipamentos e Drag Racing
  document.addEventListener('DOMContentLoaded', () => {
    const closeEq = $('btnCloseEquip');
    if (closeEq) closeEq.onclick = () => { if ($('equipModal')) $('equipModal').classList.add('hidden'); };
    const dragBtn = $('phSideDrag');
    if (dragBtn) dragBtn.onclick = () => startDragRace();
    renderPhoneGarage();
  });

  window.BrasilWorldContent = {
    tick,
    renderPhoneGarage,
    renderTuningUI,
    renderDailyUI,
    openEquipModal,
    startDragRace
  };
})();
