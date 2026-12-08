// gta5_mechanics.js — Mecânicas oficiais estilo GTA V para o BrasilRP:
// 1) Troca de Personagem com Zoom Aéreo (Michael <-> Franklin <-> Trevor)
// 3) Roda de Armas Radial (Weapon Wheel) com Slow-Motion
// 4) Sistema de Cobertura (Cover) & Rolamento Tático
// 5) Paraquedas 3D + Salto de Aeronaves / Prédios (Queda Livre + Planagem)
(function () {
  'use strict';

  const B = () => window.BrasilRPBridge;
  const W = () => window.BrasilWeapons;
  const A = () => window.BrasilGTA5Audio;

  // =========================================================================
  // ESTILOS GTA V (Identidade visual limpa, fonte Chalet, translúcido)
  // =========================================================================
  const styleEl = document.createElement('style');
  styleEl.textContent = `
    .gta5-mech-font { font-family: 'Chalet', 'Pricedown', system-ui, sans-serif; }
    /* Dock superior esquerdo (logo abaixo do minimapa): Trocar Protagonista + Roda de Armas */
    #gta5ActionDock {
      position: fixed; left: 14px; top: 142px; z-index: 44;
      display: flex; flex-direction: row; gap: 8px; pointer-events: none;
    }
    #gta5ActionDock.hidden { display: none !important; }
    .gta5-mini-btn {
      pointer-events: auto;
      width: 44px; height: 44px; border-radius: 10px;
      border: 1.5px solid rgba(255,255,255,0.28);
      background: rgba(10,14,22,0.74);
      color: #fff; font-size: 16px;
      display: flex; align-items: center; justify-content: center;
      flex-direction: column;
      backdrop-filter: blur(6px);
      box-shadow: 0 4px 14px rgba(0,0,0,0.45);
      cursor: pointer; user-select: none; -webkit-tap-highlight-color: transparent;
      touch-action: none;
      transition: transform 0.12s, border-color 0.15s, background 0.15s;
    }
    .gta5-mini-btn:active { transform: scale(0.92); }
    .gta5-mini-btn.active {
      border-color: #38bdf8; background: rgba(14,116,144,0.84);
      box-shadow: 0 0 14px rgba(56,189,248,0.65);
    }
    .gta5-mini-btn small {
      font-size: 7.5px; letter-spacing: 0.3px; opacity: 0.88; margin-top: -1px;
      font-weight: 700; text-transform: uppercase;
    }

    /* Botões táticos de combate integrados à coluna esquerda do pad a pé (ZERO sobreposição!) */
    #gta5CombatPad {
      position: fixed; right: 168px; bottom: 84px; z-index: 44;
      display: flex; flex-direction: column; align-items: center; gap: 10px;
      pointer-events: none;
    }
    #gta5CombatPad.hidden { display: none !important; }
    #btnGta5Aim {
      width: 56px; height: 56px; border-radius: 50%;
      border: 2px solid rgba(255,255,255,0.38);
      background: rgba(28,34,44,0.62);
    }
    #btnGta5Aim img {
      width: 28px; height: 28px; object-fit: contain; pointer-events: none;
      filter: drop-shadow(0 1px 3px rgba(0,0,0,0.85));
    }
    #btnGta5Aim.active {
      border-color: #ef4444; background: rgba(185,28,28,0.88);
      box-shadow: 0 0 16px rgba(239,68,68,0.75);
    }
    #btnGta5Cover {
      width: 48px; height: 48px; border-radius: 50%;
      border: 2px solid rgba(255,255,255,0.32);
      background: rgba(28,34,44,0.58);
    }
    #btnGta5Zoom {
      width: 44px; height: 32px; border-radius: 8px;
      border: 1.5px solid rgba(56,189,248,0.75);
      background: rgba(14,116,144,0.85);
      font-size: 12px; font-weight: 900; letter-spacing: 0.5px;
    }
    #btnGta5Zoom.hidden { display: none !important; }

    /* Retícula Oficial GTA V no centro da tela */
    #gta5Reticle {
      position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%);
      z-index: 64; pointer-events: none; width: 34px; height: 34px;
      display: flex; align-items: center; justify-content: center;
    }
    #gta5Reticle.hidden { display: none !important; }
    #gta5Reticle .ret-dot {
      width: 5px; height: 5px; border-radius: 50%;
      background: #ffffff;
      box-shadow: 0 0 0 1.5px rgba(0,0,0,0.85), 0 0 6px rgba(255,255,255,0.65);
      transition: background 0.08s, transform 0.08s;
    }
    #gta5Reticle .ret-ring {
      position: absolute; width: 22px; height: 22px; border-radius: 50%;
      border: 1.5px solid rgba(255,255,255,0.45);
      box-shadow: 0 0 2px rgba(0,0,0,0.75);
      transition: border-color 0.08s, transform 0.1s;
    }
    #gta5Reticle.locked .ret-dot { background: #ef4444; transform: scale(1.25); }
    #gta5Reticle.locked .ret-ring { border-color: #ef4444; transform: scale(0.84); }
    #gta5Reticle .ret-hit {
      position: absolute; width: 24px; height: 24px; opacity: 0;
      transition: opacity 0.09s;
    }
    #gta5Reticle .ret-hit::before, #gta5Reticle .ret-hit::after {
      content: ''; position: absolute; left: 50%; top: 50%;
      width: 18px; height: 2.2px; background: #ef4444;
      box-shadow: 0 0 4px rgba(0,0,0,0.9);
    }
    #gta5Reticle .ret-hit::before { transform: translate(-50%,-50%) rotate(45deg); }
    #gta5Reticle .ret-hit::after { transform: translate(-50%,-50%) rotate(-45deg); }
    #gta5Reticle.hit .ret-hit { opacity: 1; }

    /* Luneta Sniper estilo GTA V (z-index:15 abaixo do #hud:20 para o botão de atirar ficar 100% visível e clicável na mira 4x/8x!) */
    #gta5SniperScope {
      position: fixed; inset: 0; z-index: 15; pointer-events: none;
      background: radial-gradient(circle at center, transparent 34%, rgba(0,0,0,0.96) 36%);
    }
    #gta5SniperScope.hidden { display: none !important; }
    #gta5SniperScope::before {
      content: ''; position: absolute; left: 0; right: 0; top: 50%; height: 1.5px;
      background: rgba(255,255,255,0.65);
    }
    #gta5SniperScope::after {
      content: ''; position: absolute; top: 0; bottom: 0; left: 50%; width: 1.5px;
      background: rgba(255,255,255,0.65);
    }

    /* Botão de Paraquedas (só aparece em queda livre ou planando) */
    #gta5ChuteHud {
      position: fixed; left: 50%; bottom: 118px; transform: translateX(-50%);
      z-index: 56; display: flex; flex-direction: column; align-items: center; gap: 6px;
      pointer-events: none;
    }
    #gta5ChuteHud.hidden { display: none !important; }
    #gta5ChuteAlt {
      background: rgba(8,12,20,0.76); border: 1px solid rgba(255,255,255,0.22);
      color: #e2e8f0; padding: 3px 12px; border-radius: 4px;
      font-size: 12px; font-weight: 700; letter-spacing: 1px;
      text-transform: uppercase; backdrop-filter: blur(4px);
    }
    #gta5ChuteBtn {
      pointer-events: auto;
      background: linear-gradient(180deg, rgba(16,185,129,0.92), rgba(5,150,105,0.95));
      border: 1.5px solid rgba(255,255,255,0.55);
      color: #fff; font-weight: 800; font-size: 14px; letter-spacing: 0.8px;
      padding: 10px 22px; border-radius: 6px;
      box-shadow: 0 6px 20px rgba(0,0,0,0.55);
      cursor: pointer; text-transform: uppercase;
    }
    #gta5ChuteBtn.cut {
      background: linear-gradient(180deg, rgba(239,68,68,0.88), rgba(185,28,28,0.92));
    }

    /* Banner discreto de cobertura ativa */
    #gta5CoverBadge {
      position: fixed; left: 50%; top: 74px; transform: translateX(-50%);
      z-index: 48; padding: 4px 14px; border-radius: 4px;
      background: rgba(10,16,28,0.80); border-left: 3px solid #38bdf8;
      color: #e0f2fe; font-size: 11px; font-weight: 700; letter-spacing: 0.8px;
      text-transform: uppercase; pointer-events: none;
    }
    #gta5CoverBadge.hidden { display: none !important; }

    /* =====================================================================
       RODA DE TROCA DE PERSONAGEM (CANTO INFERIOR DIREITO — ESTILO GTA V)
       ===================================================================== */
    #gta5CharWheel {
      position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 75;
      width: 190px; height: 190px; border-radius: 50%;
      background: radial-gradient(circle, rgba(12,16,24,0.88) 30%, rgba(8,11,18,0.95) 100%);
      border: 2px solid rgba(255,255,255,0.28);
      box-shadow: 0 10px 38px rgba(0,0,0,0.78);
      backdrop-filter: blur(8px);
      display: flex; align-items: center; justify-content: center;
    }
    #gta5CharWheel.hidden { display: none !important; }
    .gta5-cw-slot {
      position: absolute; width: 62px; height: 62px; border-radius: 50%;
      background: rgba(20,26,38,0.92);
      border: 2.5px solid rgba(255,255,255,0.28);
      color: #fff; display: flex; flex-direction: column;
      align-items: center; justify-content: center;
      cursor: pointer; user-select: none;
      transition: transform 0.14s, box-shadow 0.14s;
    }
    .gta5-cw-slot:active { transform: scale(0.92); }
    .gta5-cw-slot .cw-init { font-size: 20px; font-weight: 900; line-height: 1; }
    .gta5-cw-slot .cw-name { font-size: 9px; font-weight: 700; letter-spacing: 0.5px; margin-top: 2px; text-transform: uppercase; }
    .gta5-cw-slot.active { transform: scale(1.08); }
    .gta5-cw-slot[data-char="gta5_p1"] { left: 12px; top: 34px; border-color: #38bdf8; }
    .gta5-cw-slot[data-char="gta5_p1"].active { background: rgba(14,116,144,0.9); box-shadow: 0 0 18px #38bdf8; }
    .gta5-cw-slot[data-char="gta5_p2"] { left: 57px; top: 8px; border-color: #22c55e; }
    .gta5-cw-slot[data-char="gta5_p2"].active { background: rgba(21,128,61,0.9); box-shadow: 0 0 18px #22c55e; }
    .gta5-cw-slot[data-char="gta5_p3"] { right: 12px; top: 34px; border-color: #f97316; }
    .gta5-cw-slot[data-char="gta5_p3"].active { background: rgba(194,65,12,0.9); box-shadow: 0 0 18px #f97316; }
    #gta5CwClose {
      position: absolute; bottom: 10px; left: 50%; transform: translateX(-50%);
      background: rgba(255,255,255,0.12); border: 1px solid rgba(255,255,255,0.22);
      color: #cbd5e1; font-size: 10px; font-weight: 700; padding: 3px 10px;
      border-radius: 10px; cursor: pointer;
    }

    /* Flash cinematográfico da troca de personagem */
    #gta5SwitchFlash {
      position: fixed; inset: 0; z-index: 90; pointer-events: none;
      opacity: 0; transition: opacity 0.14s ease-out;
    }

    /* Crash Cam cinematográfica (barras letterbox + botão sutil de pular) */
    #gta5CrashBars {
      position: fixed; inset: 0; z-index: 72; pointer-events: none;
    }
    #gta5CrashBars.hidden { display: none !important; }
    #gta5CrashBars .bar-top, #gta5CrashBars .bar-bot {
      position: absolute; left: 0; right: 0; height: 42px;
      background: linear-gradient(180deg, rgba(0,0,0,0.86), rgba(0,0,0,0.25));
    }
    #gta5CrashBars .bar-top { top: 0; }
    #gta5CrashBars .bar-bot {
      bottom: 0;
      background: linear-gradient(0deg, rgba(0,0,0,0.88), rgba(0,0,0,0.25));
      display: flex; align-items: center; justify-content: center;
    }
    #gta5CrashSkip {
      pointer-events: auto; cursor: pointer;
      color: rgba(255,255,255,0.82); font-size: 11px; font-weight: 800;
      letter-spacing: 1.4px; text-transform: uppercase;
      background: rgba(255,255,255,0.10); border: 1px solid rgba(255,255,255,0.22);
      padding: 4px 14px; border-radius: 12px;
    }

    /* =====================================================================
       RODA DE ARMAS RADIAL (WEAPON WHEEL — ESTILO GTA V EM SLOW-MO)
       ===================================================================== */
    #gta5WeaponWheelOverlay {
      position: fixed; inset: 0; z-index: 82;
      background: radial-gradient(circle, rgba(6,10,18,0.52) 0%, rgba(4,7,14,0.78) 100%);
      display: flex; align-items: center; justify-content: center;
      backdrop-filter: blur(3px);
    }
    #gta5WeaponWheelOverlay.hidden { display: none !important; }
    #gta5WeaponWheel {
      position: relative; width: 310px; height: 310px; border-radius: 50%;
      background: radial-gradient(circle, rgba(12,18,28,0.92) 38%, rgba(8,12,20,0.82) 100%);
      border: 2px solid rgba(255,255,255,0.2);
      box-shadow: 0 14px 48px rgba(0,0,0,0.78);
    }
    .gta5-ww-sector {
      position: absolute; width: 84px; height: 64px; border-radius: 12px;
      background: rgba(15,23,42,0.88);
      border: 1.5px solid rgba(255,255,255,0.18);
      color: #f1f5f9; display: flex; flex-direction: column;
      align-items: center; justify-content: center;
      cursor: pointer; user-select: none; transform: translate(-50%, -50%);
      transition: transform 0.12s, border-color 0.12s, background 0.12s;
    }
    .gta5-ww-sector.selected {
      background: rgba(14,116,144,0.92);
      border-color: #38bdf8;
      box-shadow: 0 0 18px rgba(56,189,248,0.6);
      transform: translate(-50%, -50%) scale(1.08);
    }
    .gta5-ww-sector.locked { opacity: 0.42; }
    .gta5-ww-sector .ww-ico { font-size: 20px; line-height: 1.1; }
    .gta5-ww-sector .ww-cat { font-size: 9px; font-weight: 800; letter-spacing: 0.5px; text-transform: uppercase; margin-top: 2px; }
    .gta5-ww-sector .ww-cnt { font-size: 9px; color: #93c5fd; font-weight: 700; }
    #gta5WwCenter {
      position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%);
      width: 128px; height: 128px; border-radius: 50%;
      background: rgba(8,12,20,0.94); border: 1.5px solid rgba(56,189,248,0.45);
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      text-align: center; padding: 8px; box-sizing: border-box;
    }
    #gta5WwName { font-size: 12px; font-weight: 800; color: #fff; line-height: 1.15; }
    #gta5WwMeta { font-size: 10px; color: #38bdf8; font-weight: 700; margin-top: 3px; }
    #gta5WwCycle {
      display: flex; align-items: center; gap: 10px; margin-top: 6px;
    }
    #gta5WwCycle button {
      background: rgba(255,255,255,0.14); border: 1px solid rgba(255,255,255,0.28);
      color: #fff; width: 24px; height: 22px; border-radius: 4px; font-weight: 800; cursor: pointer;
    }
    #gta5WwEquipBtn {
      margin-top: 6px; background: #0284c7; border: 1px solid #38bdf8;
      color: #fff; font-size: 10px; font-weight: 800; padding: 4px 12px;
      border-radius: 4px; text-transform: uppercase; cursor: pointer;
    }
  `;
  document.head.appendChild(styleEl);

  // =========================================================================
  // CONSTRUÇÃO DO DOM DOS NOVOS ELEMENTOS HUD
  // =========================================================================
  const dock = document.createElement('div');
  dock.id = 'gta5ActionDock';
  dock.className = 'gta5-mech-font hidden';
  dock.innerHTML = `
    <button class="gta5-mini-btn" id="btnGta5Switch" title="Trocar Protagonista (Michael / Franklin / Trevor)">
      <span>🔄</span><small>Trocar</small>
    </button>
    <button class="gta5-mini-btn" id="btnGta5Wheel" title="Roda de Armas (Slow-Mo)">
      <span>🎡</span><small>Armas</small>
    </button>
    <button class="gta5-mini-btn" id="btnGta5RadioOff" style="display:none" title="Desligar/Ligar Rádio Rapidamente">
      <span>🔇</span><small>Rádio</small>
    </button>
  `;
  document.body.appendChild(dock);

  const combatPad = document.createElement('div');
  combatPad.id = 'gta5CombatPad';
  combatPad.className = 'gta5-mech-font hidden';
  combatPad.innerHTML = `
    <button class="gta5-mini-btn hidden" id="btnGta5Zoom" title="Alternar Zoom da Mira (1x / 2x / 4x / 8x)">1x</button>
    <button class="gta5-mini-btn" id="btnGta5Cover" title="Cobertura atrás de carros/muros (Q)">
      <span>🛡️</span><small>Cover</small>
    </button>
    <button class="gta5-mini-btn" id="btnGta5Aim" title="Mirar com Auto-Aim (Botão Direito)">
      <img src="img/touch/aim.png" alt="Mira" />
    </button>
  `;
  document.body.appendChild(combatPad);

  const reticleEl = document.createElement('div');
  reticleEl.id = 'gta5Reticle';
  reticleEl.className = 'hidden';
  reticleEl.innerHTML = `<div class="ret-ring"></div><div class="ret-dot"></div><div class="ret-hit"></div>`;
  document.body.appendChild(reticleEl);

  const sniperScopeEl = document.createElement('div');
  sniperScopeEl.id = 'gta5SniperScope';
  sniperScopeEl.className = 'hidden';
  document.body.appendChild(sniperScopeEl);

  const chuteHud = document.createElement('div');
  chuteHud.id = 'gta5ChuteHud';
  chuteHud.className = 'gta5-mech-font hidden';
  chuteHud.innerHTML = `
    <div id="gta5ChuteAlt">ALT 0m</div>
    <button id="gta5ChuteBtn">🪂 ABRIR PARAQUEDAS</button>
  `;
  document.body.appendChild(chuteHud);

  const coverBadge = document.createElement('div');
  coverBadge.id = 'gta5CoverBadge';
  coverBadge.className = 'gta5-mech-font hidden';
  coverBadge.textContent = '🛡️ EM COBERTURA • MIRE/ATIRE PARA ESPIAR';
  document.body.appendChild(coverBadge);

  const charWheel = document.createElement('div');
  charWheel.id = 'gta5CharWheel';
  charWheel.className = 'gta5-mech-font hidden';
  charWheel.innerHTML = `
    <div class="gta5-cw-slot" data-char="gta5_p1"><span class="cw-init" style="color:#38bdf8">M</span><span class="cw-name">Michael</span></div>
    <div class="gta5-cw-slot" data-char="gta5_p2"><span class="cw-init" style="color:#22c55e">F</span><span class="cw-name">Franklin</span></div>
    <div class="gta5-cw-slot" data-char="gta5_p3"><span class="cw-init" style="color:#f97316">T</span><span class="cw-name">Trevor</span></div>
    <button id="gta5CwClose">FECHAR</button>
  `;
  document.body.appendChild(charWheel);

  const switchFlash = document.createElement('div');
  switchFlash.id = 'gta5SwitchFlash';
  document.body.appendChild(switchFlash);

  const crashBars = document.createElement('div');
  crashBars.id = 'gta5CrashBars';
  crashBars.className = 'gta5-mech-font hidden';
  crashBars.innerHTML = `<div class="bar-top"></div><div class="bar-bot"><button id="gta5CrashSkip">💥 IMPACTO • TOQUE PARA PULAR</button></div>`;
  document.body.appendChild(crashBars);

  const wwOverlay = document.createElement('div');
  wwOverlay.id = 'gta5WeaponWheelOverlay';
  wwOverlay.className = 'gta5-mech-font hidden';
  wwOverlay.innerHTML = `
    <div id="gta5WeaponWheel">
      <div id="gta5WwCenter">
        <div id="gta5WwName">Punhos</div>
        <div id="gta5WwMeta">Corpo a corpo</div>
        <div id="gta5WwCycle">
          <button id="gta5WwPrev">‹</button>
          <span id="gta5WwIdx" style="font-size:10px;color:#cbd5e1">1/1</span>
          <button id="gta5WwNext">›</button>
        </div>
        <button id="gta5WwEquipBtn">EQUIPAR</button>
      </div>
    </div>
  `;
  document.body.appendChild(wwOverlay);

  // =========================================================================
  // 1) TROCA DE PERSONAGEM COM ZOOM AÉREO (MICHAEL <-> FRANKLIN <-> TREVOR)
  // =========================================================================
  const PROTAGS = {
    gta5_p1: { name: 'Michael', color: '#38bdf8', flash: 'rgba(56,189,248,0.34)', defaultOffset: { x: 42, z: -28 } },
    gta5_p2: { name: 'Franklin', color: '#22c55e', flash: 'rgba(34,197,94,0.34)', defaultOffset: { x: 0, z: 0 } },
    gta5_p3: { name: 'Trevor', color: '#f97316', flash: 'rgba(249,115,22,0.34)', defaultOffset: { x: -48, z: 36 } }
  };
  const protagStates = {};

  const switchSt = {
    active: false,
    phase: 0, // 1=subindo 3 passos, 2=voando até destino, 3=descendo 3 passos
    t: 0,
    stepIdx: -1,
    fromId: 'gta5_p2',
    toId: 'gta5_p1',
    fromPos: { x: 0, y: 0, z: 0 },
    toPos: { x: 0, y: 0, z: 0 },
    swapped: false
  };

  function getActiveProtagId() {
    const b = B();
    const cur = (b && b.save && b.save.playerChar) ? b.save.playerChar : 'gta5_p2';
    return PROTAGS[cur] ? cur : 'gta5_p2';
  }

  function flashScreen(colorStr, durMs = 170) {
    switchFlash.style.background = colorStr || 'rgba(255,255,255,0.28)';
    switchFlash.style.opacity = '1';
    setTimeout(() => { switchFlash.style.opacity = '0'; }, durMs);
  }

  function refreshCharWheelUI() {
    const activeId = getActiveProtagId();
    charWheel.querySelectorAll('.gta5-cw-slot').forEach((slot) => {
      slot.classList.toggle('active', slot.dataset.char === activeId);
    });
  }

  function toggleCharWheel(force) {
    if (switchSt.active) return;
    const show = (typeof force === 'boolean') ? force : charWheel.classList.contains('hidden');
    if (show) {
      closeWeaponWheel(false);
      refreshCharWheelUI();
      charWheel.classList.remove('hidden');
      window._gta5TimeScale = 0.25;
      if (A() && A().playSfx) A().playSfx('ui_nav', 0.5, 1.0);
    } else {
      charWheel.classList.add('hidden');
      if (wwOverlay.classList.contains('hidden')) window._gta5TimeScale = 1.0;
    }
  }

  function startCharacterSwitch(targetId) {
    const b = B();
    if (!b || !b.player || !PROTAGS[targetId] || switchSt.active) return;
    const curId = getActiveProtagId();
    toggleCharWheel(false);
    if (curId === targetId) {
      if (b.showToast) b.showToast(`Você já está jogando com ${PROTAGS[targetId].name}`);
      return;
    }
    // Se estiver em veículo, sai antes de trocar para evitar bugs de assento
    if (b.player.inCar && typeof b.exitCar === 'function') {
      try { b.exitCar(); } catch (_) {}
    }
    exitCover(true);
    resetParachuteState();

    // Salva estado atual do protagonista atual
    protagStates[curId] = {
      x: b.player.pos.x,
      y: b.player.pos.y,
      z: b.player.pos.z,
      yaw: b.player.yaw || 0,
      hp: b.player.hp || 100
    };

    // Determina posição de destino do novo protagonista
    let dest = protagStates[targetId];
    if (!dest) {
      const off = PROTAGS[targetId].defaultOffset;
      const tx = b.player.pos.x + off.x;
      const tz = b.player.pos.z + off.z;
      const ty = (b.getWalkableGround ? b.getWalkableGround(tx, tz, b.player.pos.y + 8, 40) : null) ?? b.player.pos.y;
      dest = { x: tx, y: ty, z: tz, yaw: b.player.yaw || 0, hp: 100 };
      protagStates[targetId] = dest;
    }

    switchSt.active = true;
    switchSt.phase = 1;
    switchSt.t = 0;
    switchSt.stepIdx = -1;
    switchSt.fromId = curId;
    switchSt.toId = targetId;
    switchSt.fromPos = { x: b.player.pos.x, y: b.player.pos.y, z: b.player.pos.z };
    switchSt.toPos = { x: dest.x, y: dest.y, z: dest.z };
    switchSt.swapped = false;
    window._gta5CameraOverride = true;
    window._gta5TimeScale = 1.0;

    if (A() && A().playSfx) A().playSfx('player_switch', 0.85, 1.0);
    flashScreen(PROTAGS[curId].flash, 160);
  }

  function tickCharacterSwitch(rawDt) {
    if (!switchSt.active) return;
    const b = B();
    if (!b || !b.camera || !b.player) {
      switchSt.active = false;
      window._gta5CameraOverride = false;
      return;
    }
    switchSt.t += rawDt;
    const cam = b.camera;
    const heightsUp = [26, 82, 185];
    const heightsDown = [185, 78, 22];

    if (switchSt.phase === 1) {
      // 3 degraus de subida (0.38s cada = 1.14s)
      const step = Math.min(2, Math.floor(switchSt.t / 0.36));
      if (step !== switchSt.stepIdx) {
        switchSt.stepIdx = step;
        flashScreen(PROTAGS[switchSt.fromId].flash, 120);
        if (step > 0 && A() && A().playSfx) A().playSfx('ui_nav', 0.45, 0.72 + step * 0.1);
      }
      const targetH = heightsUp[step];
      const cx = switchSt.fromPos.x;
      const cz = switchSt.fromPos.z;
      cam.position.set(cx, switchSt.fromPos.y + targetH, cz + targetH * 0.24);
      cam.lookAt(cx, switchSt.fromPos.y + 1.0, cz);
      if (switchSt.t >= 1.08) {
        switchSt.phase = 2;
        switchSt.t = 0;
        switchSt.stepIdx = -1;
      }
    } else if (switchSt.phase === 2) {
      // Deslize aéreo suave até o outro protagonista (0.72s)
      const u = Math.min(1, switchSt.t / 0.72);
      const ease = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      const cx = switchSt.fromPos.x + (switchSt.toPos.x - switchSt.fromPos.x) * ease;
      const cz = switchSt.fromPos.z + (switchSt.toPos.z - switchSt.fromPos.z) * ease;
      const cy = switchSt.fromPos.y + (switchSt.toPos.y - switchSt.fromPos.y) * ease;
      cam.position.set(cx, cy + 185, cz + 44);
      cam.lookAt(cx, cy + 1.0, cz);

      if (u >= 0.5 && !switchSt.swapped) {
        switchSt.swapped = true;
        if (typeof b.selectPlayableCharacter === 'function') {
          try { b.selectPlayableCharacter(switchSt.toId); } catch (_) {}
        }
        const st = protagStates[switchSt.toId];
        const gy = (b.getWalkableGround ? b.getWalkableGround(st.x, st.z, st.y + 6, 35) : null) ?? st.y;
        b.player.pos.set(st.x, gy, st.z);
        b.player.velX = 0; b.player.velY = 0; b.player.velZ = 0;
        b.player.grounded = true;
        b.player.fallStartY = gy;
        b.player.yaw = st.yaw || 0;
        if (Number.isFinite(st.hp) && st.hp > 15) b.player.hp = st.hp;
        switchSt.toPos.y = gy;
      }
      if (u >= 1) {
        switchSt.phase = 3;
        switchSt.t = 0;
        switchSt.stepIdx = -1;
      }
    } else if (switchSt.phase === 3) {
      // 3 degraus de descida (0.34s cada = 1.02s)
      const step = Math.min(2, Math.floor(switchSt.t / 0.34));
      if (step !== switchSt.stepIdx) {
        switchSt.stepIdx = step;
        flashScreen(PROTAGS[switchSt.toId].flash, 130);
        if (A() && A().playSfx) A().playSfx('ui_nav', 0.5, 1.15 - step * 0.12);
      }
      const targetH = heightsDown[step];
      const cx = switchSt.toPos.x;
      const cz = switchSt.toPos.z;
      cam.position.set(cx, switchSt.toPos.y + targetH, cz + targetH * 0.24);
      cam.lookAt(cx, switchSt.toPos.y + 1.2, cz);
      if (switchSt.t >= 1.02) {
        switchSt.active = false;
        window._gta5CameraOverride = false;
        flashScreen(PROTAGS[switchSt.toId].flash, 180);
        if (A() && A().playSfx) A().playSfx('ui_accept', 0.65, 1.0);
        if (b.showToast) b.showToast(`🔄 Agora jogando como ${PROTAGS[switchSt.toId].name}`);
      }
    }
  }

  // =========================================================================
  // 3) RODA DE ARMAS RADIAL (WEAPON WHEEL) EM SLOW-MOTION
  // =========================================================================
  const WW_SLOTS = [
    { key: 'unarmed', label: 'Punhos', icon: '✊', cats: [] },
    { key: 'pistol', label: 'Pistolas', icon: '🔫', cats: ['Pistola', 'Revólver'] },
    { key: 'smg', label: 'SMGs', icon: '⚡', cats: ['SMG'] },
    { key: 'shotgun', label: 'Shotguns', icon: '💥', cats: ['Shotgun'] },
    { key: 'rifle', label: 'Rifles', icon: '🎯', cats: ['Rifle'] },
    { key: 'sniper', label: 'Snipers', icon: '🔭', cats: ['Sniper'] }
  ];
  let wwSelectedSlotIdx = 0;
  const wwSubIdx = { unarmed: 0, pistol: 0, smg: 0, shotgun: 0, rifle: 0, sniper: 0 };
  const wwSectorEls = [];

  function getSlotOwnedWeapons(slotKey) {
    if (slotKey === 'unarmed') return [{ id: null, name: 'Desarmado (Punhos)', dmg: 12, cat: 'Corpo a corpo' }];
    const wApi = W();
    const b = B();
    if (!wApi || !wApi.CATALOG || !b || !b.save) return [];
    const ownedIds = (b.save.weapons && Array.isArray(b.save.weapons.owned)) ? b.save.weapons.owned : [];
    const slotDef = WW_SLOTS.find((s) => s.key === slotKey);
    if (!slotDef) return [];
    return wApi.CATALOG.filter((item) => slotDef.cats.includes(item.cat) && ownedIds.includes(item.id));
  }

  function buildWeaponWheelSectors() {
    const wheel = document.getElementById('gta5WeaponWheel');
    if (!wheel || wwSectorEls.length) return;
    const radius = 112;
    WW_SLOTS.forEach((slot, idx) => {
      const ang = (-Math.PI / 2) + (idx / WW_SLOTS.length) * Math.PI * 2;
      const cx = 155 + Math.cos(ang) * radius;
      const cy = 155 + Math.sin(ang) * radius;
      const el = document.createElement('div');
      el.className = 'gta5-ww-sector';
      el.style.left = `${cx}px`;
      el.style.top = `${cy}px`;
      el.dataset.idx = String(idx);
      el.innerHTML = `<span class="ww-ico">${slot.icon}</span><span class="ww-cat">${slot.label}</span><span class="ww-cnt"></span>`;
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        if (wwSelectedSlotIdx === idx) {
          const list = getSlotOwnedWeapons(slot.key);
          if (list.length > 1) wwSubIdx[slot.key] = (wwSubIdx[slot.key] + 1) % list.length;
        } else {
          wwSelectedSlotIdx = idx;
        }
        renderWeaponWheelState();
        if (A() && A().playSfx) A().playSfx('ui_nav', 0.45, 1.05);
      });
      wheel.appendChild(el);
      wwSectorEls.push(el);
    });
  }

  function renderWeaponWheelState() {
    const wApi = W();
    WW_SLOTS.forEach((slot, idx) => {
      const el = wwSectorEls[idx];
      if (!el) return;
      const list = getSlotOwnedWeapons(slot.key);
      el.classList.toggle('selected', idx === wwSelectedSlotIdx);
      el.classList.toggle('locked', slot.key !== 'unarmed' && list.length === 0);
      const cntEl = el.querySelector('.ww-cnt');
      if (cntEl) cntEl.textContent = slot.key === 'unarmed' ? 'Livre' : (list.length ? `${list.length} disp.` : 'Bloq.');
    });

    const curSlot = WW_SLOTS[wwSelectedSlotIdx] || WW_SLOTS[0];
    const list = getSlotOwnedWeapons(curSlot.key);
    const nameEl = document.getElementById('gta5WwName');
    const metaEl = document.getElementById('gta5WwMeta');
    const idxEl = document.getElementById('gta5WwIdx');
    const eqBtn = document.getElementById('gta5WwEquipBtn');
    if (!list.length) {
      if (nameEl) nameEl.textContent = curSlot.label;
      if (metaEl) metaEl.textContent = 'Compre na Ammu-Nation';
      if (idxEl) idxEl.textContent = '0/0';
      if (eqBtn) eqBtn.disabled = true;
      return;
    }
    const sub = ((wwSubIdx[curSlot.key] || 0) % list.length + list.length) % list.length;
    wwSubIdx[curSlot.key] = sub;
    const item = list[sub];
    if (nameEl) nameEl.textContent = item.name;
    if (metaEl) {
      if (!item.id) metaEl.textContent = 'Corpo a corpo';
      else {
        const ammo = (wApi && wApi.getAmmo) ? wApi.getAmmo(item.id) : 0;
        metaEl.textContent = `Dano ${item.dmg || 25} • Mun: ${ammo}`;
      }
    }
    if (idxEl) idxEl.textContent = `${sub + 1}/${list.length}`;
    if (eqBtn) eqBtn.disabled = false;
  }

  function openWeaponWheel() {
    if (switchSt.active) return;
    buildWeaponWheelSectors();
    toggleCharWheel(false);
    // Sincroniza setor inicial com arma atualmente equipada
    const wApi = W();
    const eqId = (wApi && wApi.getEquippedId) ? wApi.getEquippedId() : null;
    if (!eqId) {
      wwSelectedSlotIdx = 0;
    } else {
      const def = wApi.getById ? wApi.getById(eqId) : null;
      const foundIdx = def ? WW_SLOTS.findIndex((s) => s.cats.includes(def.cat)) : -1;
      wwSelectedSlotIdx = foundIdx >= 0 ? foundIdx : 0;
    }
    renderWeaponWheelState();
    wwOverlay.classList.remove('hidden');
    window._gta5TimeScale = 0.18; // Slow-motion clássico do GTA V!
    if (A() && A().playSfx) A().playSfx('ui_nav', 0.55, 0.9);
  }

  function closeWeaponWheel(applySelection = true) {
    if (wwOverlay.classList.contains('hidden')) return;
    if (applySelection) {
      const curSlot = WW_SLOTS[wwSelectedSlotIdx] || WW_SLOTS[0];
      const list = getSlotOwnedWeapons(curSlot.key);
      if (list.length) {
        const item = list[wwSubIdx[curSlot.key] || 0];
        if (W() && typeof W().equipWeapon === 'function') {
          W().equipWeapon(item.id || null);
        }
        if (A() && A().playSfx) A().playSfx('ui_accept', 0.55, 1.05);
      }
    }
    wwOverlay.classList.add('hidden');
    if (charWheel.classList.contains('hidden')) window._gta5TimeScale = 1.0;
  }

  // =========================================================================
  // 4) SISTEMA DE COBERTURA (COVER) & ROLAMENTO TÁTICO
  // =========================================================================
  const coverSt = {
    active: false,
    peeking: false,
    normalX: 0,
    normalZ: 1,
    anchorX: 0,
    anchorZ: 0,
    coverCar: null
  };

  const rollSt = {
    active: false,
    t: 0,
    dur: 0.52,
    dirX: 0,
    dirZ: 1,
    cooldown: 0,
    invuln: false
  };

  function findNearbyCover() {
    const b = B();
    if (!b || !b.player || b.player.inCar) return null;
    const p = b.player.pos;
    // 1) Verifica veículos próximos (carros jogáveis + tráfego)
    const lists = [b.vehicles || [], b.trafficCars || []];
    let best = null;
    let bestDist = 3.1;
    for (let li = 0; li < lists.length; li++) {
      const arr = lists[li];
      for (let i = 0; i < arr.length; i++) {
        const c = arr[i];
        if (!c || !c.pos || c.isHelicopter) continue;
        const dx = p.x - c.pos.x;
        const dz = p.z - c.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 4.6) continue;
        const cos = Math.cos(c.yaw || 0);
        const sin = Math.sin(c.yaw || 0);
        const lx = dx * cos - dz * sin;
        const lz = dx * sin + dz * cos;
        const hw = (c.halfW || 1.02) + 0.45;
        const hl = (c.halfL || 2.30) + 0.45;
        const cx = Math.max(-hw, Math.min(hw, lx));
        const cz = Math.max(-hl, Math.min(hl, lz));
        const edgeDist = Math.hypot(lx - cx, lz - cz);
        if (edgeDist < bestDist) {
          bestDist = edgeDist;
          // Normal apontando para fora do carro em direção ao jogador
          let nlx = 0, nlz = 0;
          if (Math.abs(lx / hw) >= Math.abs(lz / hl)) nlx = lx >= 0 ? 1 : -1;
          else nlz = lz >= 0 ? 1 : -1;
          const wnx = nlx * cos + nlz * sin;
          const wnz = -nlx * sin + nlz * cos;
          const snapLx = nlx !== 0 ? nlx * hw : cx;
          const snapLz = nlz !== 0 ? nlz * hl : cz;
          const wx = c.pos.x + snapLx * cos + snapLz * sin;
          const wz = c.pos.z - snapLx * sin + snapLz * cos;
          best = { anchorX: wx, anchorZ: wz, normalX: wnx, normalZ: wnz, coverCar: c };
        }
      }
    }
    if (best) return best;

    // 2) Fallback: verifica se há parede/obstáculo sólido num raio de 1.8m (via resolveMapWallCollision)
    if (typeof b.resolveMapWallCollision === 'function') {
      const testDirs = [
        [Math.sin(b.player.yaw), Math.cos(b.player.yaw)],
        [1, 0], [-1, 0], [0, 1], [0, -1],
        [0.707, 0.707], [-0.707, 0.707], [0.707, -0.707], [-0.707, -0.707]
      ];
      const tmp = new THREE.Vector3();
      for (let i = 0; i < testDirs.length; i++) {
        const [dx, dz] = testDirs[i];
        tmp.set(p.x + dx * 1.15, p.y, p.z + dz * 1.15);
        const origX = tmp.x, origZ = tmp.z;
        b.resolveMapWallCollision(tmp, 0.55);
        const pushed = Math.hypot(tmp.x - origX, tmp.z - origZ);
        if (pushed > 0.14) {
          const nx = (tmp.x - origX) / pushed;
          const nz = (tmp.z - origZ) / pushed;
          return { anchorX: tmp.x, anchorZ: tmp.z, normalX: nx, normalZ: nz, coverCar: null };
        }
      }
    }
    return null;
  }

  function toggleCover() {
    const b = B();
    if (!b || !b.player || b.player.inCar || chuteSt.skydive || chuteSt.open) return;
    if (coverSt.active) {
      exitCover(false);
      return;
    }
    const found = findNearbyCover();
    if (!found) {
      if (b.showToast) b.showToast('🛡️ Chegue perto de um carro ou muro para pegar cobertura');
      return;
    }
    coverSt.active = true;
    coverSt.peeking = false;
    coverSt.anchorX = found.anchorX;
    coverSt.anchorZ = found.anchorZ;
    coverSt.normalX = found.normalX;
    coverSt.normalZ = found.normalZ;
    coverSt.coverCar = found.coverCar;
    window._gta5CoverCar = found.coverCar || null;
    b.player.crouching = true;
    b.player.inCover = true;
    coverBadge.classList.remove('hidden');
    const btn = document.getElementById('btnGta5Cover');
    if (btn) btn.classList.add('active');
    if (A() && A().playSfx) A().playSfx('ui_nav', 0.45, 0.85);
  }

  function exitCover(silent = false) {
    if (!coverSt.active) return;
    const b = B();
    coverSt.active = false;
    coverSt.peeking = false;
    coverSt.coverCar = null;
    window._gta5CoverCar = null;
    if (b && b.player) {
      b.player.inCover = false;
      b.player.crouching = false;
    }
    coverBadge.classList.add('hidden');
    const btn = document.getElementById('btnGta5Cover');
    if (btn) btn.classList.remove('active');
    if (!silent && A() && A().playSfx) A().playSfx('ui_back', 0.35, 1.0);
  }

  function triggerTacticalRoll() {
    // Animação de rolamento removida a pedido do usuário
    rollSt.active = false;
    rollSt.invuln = false;
    return;
  }

  function _unusedOldRoll() {
    const b = B();
    if (!b || !b.player || b.player.inCar || !b.player.grounded || chuteSt.skydive || chuteSt.open) return;
    if (rollSt.active || rollSt.cooldown > 0) return;
    exitCover(true);
    const inp = b.input || {};
    const camYaw = inp.camYaw || b.player.yaw || 0;
    let dx = -Math.sin(b.player.yaw || 0);
    let dz = -Math.cos(b.player.yaw || 0);
    // Se o jogador estiver empurrando o joystick/teclado, rola na direção escolhida
    const jx = inp.joyX || 0;
    const jy = inp.joyY || 0;
    if (Math.hypot(jx, jy) > 0.25) {
      const forwardX = -Math.sin(camYaw);
      const forwardZ = -Math.cos(camYaw);
      const rightX = Math.cos(camYaw);
      const rightZ = -Math.sin(camYaw);
      dx = forwardX * (-jy) + rightX * jx;
      dz = forwardZ * (-jy) + rightZ * jx;
      const len = Math.hypot(dx, dz) || 1;
      dx /= len; dz /= len;
    }
    rollSt.active = true;
    rollSt.t = 0;
    rollSt.dur = 0.78;
    rollSt.dirX = dx;
    rollSt.dirZ = dz;
    // Alinha o corpo na direção do rolamento e dispara a animação real Mixamo 'roll' (funciona com e sem arma!)
    b.player.yaw = Math.atan2(-dx, -dz);
    b.player.rollTimer = 0.78;
    b.player.rollDirX = dx;
    b.player.rollDirZ = dz;
    b.player.rollInvuln = true;
    rollSt.cooldown = 1.15;
    rollSt.invuln = true;
    if (A() && A().playSfx) A().playSfx('melee_hit', 0.35, 1.35);
    if (b.vibrate) b.vibrate(28);
  }

  function tickCoverAndRoll(dt) {
    const b = B();
    if (!b || !b.player) return;
    const p = b.player;
    if (rollSt.cooldown > 0) rollSt.cooldown = Math.max(0, rollSt.cooldown - dt);

    if (p.inCar || chuteSt.skydive || chuteSt.open) {
      if (coverSt.active) exitCover(true);
      if (rollSt.active) {
        rollSt.active = false;
        rollSt.invuln = false;
        p.rollInvuln = false;
        if (p.mesh) p.mesh.rotation.x = 0;
      }
      return;
    }

    // Atualiza cobertura
    if (coverSt.active) {
      // Se o carro usado como cobertura se afastou, sai da cobertura
      if (coverSt.coverCar && coverSt.coverCar.pos) {
        const dc = Math.hypot(p.pos.x - coverSt.coverCar.pos.x, p.pos.z - coverSt.coverCar.pos.z);
        if (dc > 5.0 || Math.abs(coverSt.coverCar.speed || 0) > 2.5) {
          exitCover(false);
          return;
        }
      }
      const inp = b.input || {};
      const moveMag = Math.hypot(inp.joyX || 0, inp.joyY || 0);
      if (moveMag > 0.72) {
        exitCover(false);
        return;
      }
      // Espia automaticamente ao mirar ou atirar
      const isAimingOrFiring = Boolean(inp.aim || inp.fire || p.aiming);
      coverSt.peeking = isAimingOrFiring;
      p.crouching = !coverSt.peeking;
      p.pos.x += (coverSt.anchorX - p.pos.x) * Math.min(1, dt * 10);
      p.pos.z += (coverSt.anchorZ - p.pos.z) * Math.min(1, dt * 10);
      if (!coverSt.peeking) {
        // De costas para a cobertura (estilo GTA V)
        p.yaw = Math.atan2(coverSt.normalX, coverSt.normalZ);
      } else if (inp.camYaw !== undefined) {
        p.yaw = inp.camYaw + Math.PI;
      }
    }

    // Atualiza rolamento tático
    if (rollSt.active) {
      rollSt.t += dt;
      const u = Math.min(1, rollSt.t / rollSt.dur);
      const speed = 7.4 * (1 - u * 0.55);
      p.pos.x += rollSt.dirX * speed * dt;
      p.pos.z += rollSt.dirZ * speed * dt;
      if (typeof b.resolveMapWallCollision === 'function') {
        b.resolveMapWallCollision(p.pos, 0.52);
      }
      if (p.mesh) {
        // Deixa o clipe real Mixamo 'roll' fazer a rolagem natural no chão sem girar o mesh artificialmente!
        p.mesh.rotation.x = 0;
      }
      if (u >= 1) {
        rollSt.active = false;
        rollSt.invuln = false;
        p.rollInvuln = false;
        if (p.mesh) p.mesh.rotation.x = 0;
      }
    }
  }

  // =========================================================================
  // 5) PARAQUEDAS 3D + SALTO DE AERONAVES / PRÉDIOS (SKYDIVE + PLANAGEM)
  // =========================================================================
  const chuteSt = {
    skydive: false,
    open: false,
    mesh: null,
    rollAngle: 0,
    pitchAngle: 0
  };

  function createParachuteMesh() {
    if (chuteSt.mesh) return chuteSt.mesh;
    const grp = new THREE.Group();
    grp.name = 'GTA5Parachute3D';

    // Dossel arqueado colorido estilo GTA V / Brasil (verde, amarelo, azul)
    const panelColors = [0x16a34a, 0xfacc15, 0x2563eb, 0xfacc15, 0x16a34a];
    const segCount = panelColors.length;
    const spanW = 4.6;
    const chordD = 1.9;
    const canopyY = 3.2;

    for (let i = 0; i < segCount; i++) {
      const frac = (i / (segCount - 1)) - 0.5; // -0.5 .. 0.5
      const segW = spanW / segCount + 0.06;
      const geo = new THREE.BoxGeometry(segW, 0.14, chordD);
      const mat = new THREE.MeshStandardMaterial({
        color: panelColors[i],
        roughness: 0.62,
        metalness: 0.05,
        side: THREE.DoubleSide
      });
      const panel = new THREE.Mesh(geo, mat);
      const arcDrop = (frac * frac) * 1.45;
      panel.position.set(frac * (spanW - segW * 0.7), canopyY - arcDrop, 0);
      panel.rotation.z = -frac * 0.78;
      grp.add(panel);
    }

    // Mochila nas costas do personagem
    const pack = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.50, 0.20),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 })
    );
    pack.position.set(0, 1.15, -0.22);
    grp.add(pack);

    // 8 cordas conectando mochila ao dossel
    const lineMat = new THREE.LineBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.75 });
    const anchorsX = [-2.0, -1.1, 1.1, 2.0];
    const anchorsZ = [-0.75, 0.75];
    anchorsX.forEach((ax) => {
      const frac = ax / spanW;
      const topY = canopyY - (frac * frac) * 1.45 - 0.05;
      anchorsZ.forEach((az) => {
        const pts = [
          new THREE.Vector3(ax > 0 ? 0.14 : -0.14, 1.32, -0.18),
          new THREE.Vector3(ax, topY, az)
        ];
        const lGeo = new THREE.BufferGeometry().setFromPoints(pts);
        grp.add(new THREE.Line(lGeo, lineMat));
      });
    });

    chuteSt.mesh = grp;
    return grp;
  }

  function openParachute() {
    const b = B();
    if (!b || !b.player || b.player.inCar || b.player.grounded || chuteSt.open) return;
    chuteSt.open = true;
    chuteSt.skydive = false;
    b.player.fallStartY = b.player.pos.y;
    b.player.airTime = 0;
    b.player.velY = Math.max(b.player.velY || 0, -4.5);

    const mesh = createParachuteMesh();
    if (b.player.mesh && mesh.parent !== b.player.mesh) {
      b.player.mesh.add(mesh);
    }
    mesh.visible = true;
    mesh.scale.set(0.2, 0.2, 0.2);

    const btn = document.getElementById('gta5ChuteBtn');
    if (btn) {
      btn.textContent = '✂️ SOLTAR PARAQUEDAS';
      btn.classList.add('cut');
    }
    if (A() && A().playSfx) A().playSfx('weather_wind', 0.8, 1.15);
    if (b.showToast) b.showToast('🪂 Paraquedas aberto! Controle no ar para pousar.');
  }

  function resetParachuteState() {
    chuteSt.skydive = false;
    chuteSt.open = false;
    chuteSt.rollAngle = 0;
    chuteSt.pitchAngle = 0;
    if (chuteSt.mesh) {
      chuteSt.mesh.visible = false;
      if (chuteSt.mesh.parent) chuteSt.mesh.parent.remove(chuteSt.mesh);
    }
    chuteHud.classList.add('hidden');
    const btn = document.getElementById('gta5ChuteBtn');
    if (btn) {
      btn.textContent = '🪂 ABRIR PARAQUEDAS';
      btn.classList.remove('cut');
    }
    const b = B();
    if (b && b.player && b.player.mesh) {
      b.player.mesh.rotation.x = 0;
      b.player.mesh.rotation.z = 0;
    }
  }

  function tickParachute(dt) {
    const b = B();
    if (!b || !b.player) return;
    const p = b.player;
    if (p.inCar || switchSt.active) {
      if (chuteSt.skydive || chuteSt.open) resetParachuteState();
      return;
    }

    const gy = (b.getWalkableGround ? b.getWalkableGround(p.pos.x, p.pos.z, p.pos.y, 120) : null) ??
               (b.getGroundHeight ? b.getGroundHeight(p.pos.x, p.pos.z) : 0) ?? 0;
    const agl = Math.max(0, p.pos.y - gy);

    // Ativa queda livre automaticamente ao cair de lugar alto (> 9m) ou pular de aeronave
    if (!p.grounded && !chuteSt.open && agl > 9.0 && (p.velY || 0) < -5.5) {
      if (!chuteSt.skydive) {
        chuteSt.skydive = true;
        chuteHud.classList.remove('hidden');
        const btn = document.getElementById('gta5ChuteBtn');
        if (btn) {
          btn.textContent = '🪂 ABRIR PARAQUEDAS';
          btn.classList.remove('cut');
        }
      }
    }

    if (chuteSt.skydive) {
      const altEl = document.getElementById('gta5ChuteAlt');
      if (altEl) altEl.textContent = `QUEDA LIVRE • ALT ${Math.round(agl)}m`;
      const inp = b.input || {};
      const camYaw = inp.camYaw || p.yaw || 0;
      const jx = inp.joyX || 0;
      const jy = inp.joyY || 0;
      const fwdX = -Math.sin(camYaw), fwdZ = -Math.cos(camYaw);
      const rightX = Math.cos(camYaw), rightZ = -Math.sin(camYaw);
      p.pos.x += (fwdX * (-jy) + rightX * jx) * 11.5 * dt;
      p.pos.z += (fwdZ * (-jy) + rightZ * jx) * 11.5 * dt;
      if (p.mesh) {
        p.mesh.rotation.x = 0.72; // Pose de skydive
      }
      if (p.grounded || agl < 1.2) {
        resetParachuteState();
      }
      return;
    }

    if (chuteSt.open) {
      chuteHud.classList.remove('hidden');
      const altEl = document.getElementById('gta5ChuteAlt');
      if (altEl) altEl.textContent = `PARAQUEDAS • ALT ${Math.round(agl)}m`;

      // Animação suave de abertura do dossel
      if (chuteSt.mesh) {
        const s = Math.min(1, chuteSt.mesh.scale.x + dt * 3.8);
        chuteSt.mesh.scale.set(s, s, s);
      }

      const inp = b.input || {};
      const jx = inp.joyX || 0;
      const jy = inp.joyY || 0;
      // Curva esquerda/direita + velocidade de planagem
      p.yaw = (p.yaw || 0) - jx * 1.65 * dt;
      const braking = jy > 0.35; // puxar para trás reduz descida para pouso suave
      const forwardSpd = braking ? 4.2 : (jy < -0.35 ? 13.5 : 9.2);
      const sinkSpd = braking ? -2.1 : (jy < -0.35 ? -5.4 : -3.6);

      p.velY = sinkSpd;
      p.pos.x += Math.sin(p.yaw) * forwardSpd * dt;
      p.pos.z += Math.cos(p.yaw) * forwardSpd * dt;
      p.fallStartY = p.pos.y; // Zera dano de queda continuamente!
      p.airTime = 0;

      chuteSt.rollAngle += (-jx * 0.28 - chuteSt.rollAngle) * Math.min(1, dt * 6);
      chuteSt.pitchAngle += ((braking ? -0.16 : 0.14) - chuteSt.pitchAngle) * Math.min(1, dt * 6);
      if (p.mesh) {
        p.mesh.rotation.z = chuteSt.rollAngle;
        p.mesh.rotation.x = chuteSt.pitchAngle;
      }

      // Pouso suave automático ao encostar no chão
      if (p.grounded || agl <= 0.95) {
        p.pos.y = gy;
        p.velY = 0;
        p.grounded = true;
        p.fallStartY = gy;
        resetParachuteState();
        if (b.showToast) b.showToast('🪂 Pouso perfeito!');
      }
    }
  }

  // =========================================================================
  // EVENTOS DE BOTÕES E TECLADO
  // =========================================================================
  function bindMultiTouchTap(elId, fn) {
    const node = document.getElementById(elId);
    if (!node) return;
    let lastTouchMs = 0;
    node.addEventListener('touchstart', (e) => {
      e.preventDefault();
      e.stopPropagation();
      lastTouchMs = performance.now();
      fn();
    }, { passive: false });
    node.addEventListener('click', (e) => {
      e.stopPropagation();
      if (performance.now() - lastTouchMs < 450) return;
      fn();
    });
  }

  bindMultiTouchTap('btnGta5Switch', () => toggleCharWheel());
  bindMultiTouchTap('btnGta5Wheel', () => {
    if (wwOverlay.classList.contains('hidden')) openWeaponWheel();
    else closeWeaponWheel(true);
  });
  bindMultiTouchTap('btnGta5RadioOff', () => {
    if (typeof window.BrasilQuickRadioToggle === 'function') window.BrasilQuickRadioToggle();
  });
  bindMultiTouchTap('btnGta5Roll', () => triggerTacticalRoll());
  bindMultiTouchTap('btnGta5Cover', () => toggleCover());
  bindMultiTouchTap('btnGta5Aim', () => setAiming(!aimSt.active));
  bindMultiTouchTap('btnGta5Zoom', () => cycleAimZoom());
  bindMultiTouchTap('gta5ChuteBtn', () => {
    if (chuteSt.open) {
      resetParachuteState();
      chuteSt.skydive = true;
      chuteHud.classList.remove('hidden');
      if (B() && B().showToast) B().showToast('✂️ Paraquedas solto!');
    } else {
      openParachute();
    }
  });
  document.getElementById('gta5CwClose').addEventListener('click', (e) => {
    e.stopPropagation();
    toggleCharWheel(false);
  });
  charWheel.querySelectorAll('.gta5-cw-slot').forEach((slot) => {
    slot.addEventListener('click', (e) => {
      e.stopPropagation();
      startCharacterSwitch(slot.dataset.char);
    });
  });

  wwOverlay.addEventListener('click', () => closeWeaponWheel(true));
  document.getElementById('gta5WeaponWheel').addEventListener('click', (e) => e.stopPropagation());
  document.getElementById('gta5WwPrev').addEventListener('click', () => {
    const slot = WW_SLOTS[wwSelectedSlotIdx];
    const list = getSlotOwnedWeapons(slot.key);
    if (list.length > 1) {
      wwSubIdx[slot.key] = (wwSubIdx[slot.key] - 1 + list.length) % list.length;
      renderWeaponWheelState();
    }
  });
  document.getElementById('gta5WwNext').addEventListener('click', () => {
    const slot = WW_SLOTS[wwSelectedSlotIdx];
    const list = getSlotOwnedWeapons(slot.key);
    if (list.length > 1) {
      wwSubIdx[slot.key] = (wwSubIdx[slot.key] + 1) % list.length;
      renderWeaponWheelState();
    }
  });
  document.getElementById('gta5WwEquipBtn').addEventListener('click', () => closeWeaponWheel(true));

  // Conecta o botão nativo btnRoll do HUD a pé (evita botão duplicado!)
  const nativeRollBtn = document.getElementById('btnRoll');
  if (nativeRollBtn) {
    nativeRollBtn.addEventListener('touchstart', () => {
      if (coverSt.active || aimSt.active) triggerTacticalRoll();
    }, { passive: true });
    nativeRollBtn.addEventListener('click', () => {
      if (coverSt.active || aimSt.active) triggerTacticalRoll();
    });
  }

  window.addEventListener('keydown', (e) => {
    const b = B();
    if (!b || (b.getGameMode && b.getGameMode() !== 'playing')) return;
    if (e.code === 'Tab') {
      e.preventDefault();
      if (wwOverlay.classList.contains('hidden')) openWeaponWheel();
      else closeWeaponWheel(true);
    } else if (e.code === 'KeyQ' && !b.player.inCar) {
      toggleCover();
    } else if (e.code === 'KeyR' && !b.player.inCar && e.shiftKey) {
      triggerTacticalRoll();
    } else if (e.code === 'Space' && chuteSt.skydive && !chuteSt.open) {
      e.preventDefault();
      openParachute();
    } else if (e.code === 'KeyB' && e.altKey) {
      toggleCharWheel();
    }
  });

  // =========================================================================
  // CRASH CAM CINEMÁTICA EM SLOW-MOTION FOCADA NOS ESTILHAÇOS/PEÇAS SEM OBSTÁCULOS
  // =========================================================================
  const crashCam = {
    active: false,
    car: null,
    t: 0,
    dur: 1.4,
    timeScale: 0.30,
    baseAngle: 0,
    orbitDir: 1,
    hitOffset: { x: 0, y: 0.7, z: 0 },
    lastTriggerMs: 0,
    _pivot: new THREE.Vector3(),
    _desired: new THREE.Vector3(),
    _safe: new THREE.Vector3()
  };

  function isCrashViewClear(pivot, candidatePos) {
    if (!window.BrasilBVH || !window.BrasilBVH.isEnabled || !window.BrasilBVH.isEnabled()) return true;
    const dir = candidatePos.clone().sub(pivot);
    const dist = dir.length();
    if (dist < 0.3) return true;
    dir.multiplyScalar(1 / dist);
    const hit = window.BrasilBVH.raycastShot(pivot, dir, dist - 0.25);
    return !hit;
  }

  function findDamagedFocusOffset(car, worldHitPos) {
    // Prioriza portas soltas, capô, rodas ou ponto exato de impacto com estilhaços
    if (worldHitPos && car && car.pos) {
      const dx = worldHitPos.x - car.pos.x;
      const dz = worldHitPos.z - car.pos.z;
      return {
        x: Math.max(-1.8, Math.min(1.8, dx * 0.65)),
        y: 0.65,
        z: Math.max(-2.3, Math.min(2.3, dz * 0.65))
      };
    }
    if (car && Array.isArray(car.detachableParts)) {
      for (let i = 0; i < car.detachableParts.length; i++) {
        const dp = car.detachableParts[i];
        if (dp && (dp.state === 'loose' || dp.state === 'detached') && dp.node) {
          const wp = new THREE.Vector3();
          dp.node.getWorldPosition(wp);
          return {
            x: Math.max(-1.8, Math.min(1.8, wp.x - car.pos.x)),
            y: Math.max(0.45, Math.min(1.3, wp.y - car.pos.y)),
            z: Math.max(-2.3, Math.min(2.3, wp.z - car.pos.z))
          };
        }
      }
    }
    return { x: 0, y: 0.72, z: 0 };
  }

  function stopCrashCam() {
    if (!crashCam.active) return;
    crashCam.active = false;
    crashCam.car = null;
    crashBars.classList.add('hidden');
    if (!switchSt.active) window._gta5CameraOverride = false;
    if (charWheel.classList.contains('hidden') && wwOverlay.classList.contains('hidden')) {
      window._gta5TimeScale = 1.0;
    }
  }

  function triggerCrashCam(car, worldHitPos, impactKmh) {
    const b = B();
    if (!b || !b.camera || !car || !car.pos || switchSt.active || crashCam.active) return;
    if (b.player && b.player.dead) return;
    const now = performance.now();
    const isLight = (impactKmh || 0) < 72;
    const minCooldown = isLight ? 4200 : 5200;
    if (now - crashCam.lastTriggerMs < minCooldown) return;
    crashCam.lastTriggerMs = now;
    crashCam.active = true;
    crashCam.car = car;
    crashCam.t = 0;
    // Acidentes leves: câmera lenta mais curta (1.15s–1.45s); graves/capotamento: 2.0s–2.35s
    crashCam.dur = isLight
      ? Math.max(1.15, Math.min(1.45, 0.95 + (impactKmh || 40) * 0.007))
      : Math.max(1.95, Math.min(2.35, 1.55 + (impactKmh || 80) * 0.007));
    crashCam.timeScale = isLight ? 0.34 : 0.24;
    crashCam.orbitDir = Math.random() < 0.5 ? 1 : -1;
    crashCam.hitOffset = findDamagedFocusOffset(car, worldHitPos);

    // Escolhe ângulo inicial do lado do impacto garantindo ZERO obstáculo na frente da visão
    let preferredAngle = (car.yaw || 0) + 0.75;
    if (worldHitPos) {
      const dx = worldHitPos.x - car.pos.x;
      const dz = worldHitPos.z - car.pos.z;
      preferredAngle = Math.atan2(dx, dz) - crashCam.orbitDir * 0.32;
    }
    const pivot = crashCam._pivot.set(
      car.pos.x + crashCam.hitOffset.x,
      car.pos.y + crashCam.hitOffset.y,
      car.pos.z + crashCam.hitOffset.z
    );
    const probeDist = isLight ? 4.3 : 5.1;
    let chosenAngle = preferredAngle;
    const offsets = [0, 0.45, -0.45, 0.95, -0.95, 1.55, -1.55, Math.PI];
    for (let i = 0; i < offsets.length; i++) {
      const candAng = preferredAngle + offsets[i];
      crashCam._desired.set(
        pivot.x + Math.sin(candAng) * probeDist,
        pivot.y + 1.35,
        pivot.z + Math.cos(candAng) * probeDist
      );
      if (isCrashViewClear(pivot, crashCam._desired)) {
        chosenAngle = candAng;
        break;
      }
    }
    crashCam.baseAngle = chosenAngle;
    window._gta5CameraOverride = true;
    window._gta5TimeScale = crashCam.timeScale;
    crashBars.classList.remove('hidden');
    flashScreen('rgba(255,255,255,0.18)', 110);
  }

  function tickCrashCam(rawDt) {
    if (!crashCam.active) return;
    const b = B();
    if (!b || !b.camera || !crashCam.car || !crashCam.car.pos || (b.player && b.player.dead)) {
      stopCrashCam();
      return;
    }
    crashCam.t += rawDt;
    const u = Math.min(1, crashCam.t / crashCam.dur);
    const baseTs = crashCam.timeScale || 0.28;
    if (u < 0.70) {
      window._gta5TimeScale = baseTs;
    } else {
      const ramp = (u - 0.70) / 0.30;
      window._gta5TimeScale = baseTs + (1.0 - baseTs) * ramp;
    }

    const car = crashCam.car;
    const pivot = crashCam._pivot.set(
      car.pos.x + crashCam.hitOffset.x * (1 - u * 0.35),
      car.pos.y + crashCam.hitOffset.y,
      car.pos.z + crashCam.hitOffset.z * (1 - u * 0.35)
    );
    const orbitArc = crashCam.dur < 1.6 ? 1.35 : 2.15;
    const angle = crashCam.baseAngle + crashCam.orbitDir * (u * orbitArc);
    const dist = (crashCam.dur < 1.6 ? 4.2 : 5.0) + Math.sin(u * Math.PI) * 0.65;
    const camY = Math.max(car.pos.y + 1.25, pivot.y + 0.95 + Math.sin(u * Math.PI) * 0.55);
    crashCam._desired.set(
      pivot.x + Math.sin(angle) * dist,
      camY,
      pivot.z + Math.cos(angle) * dist
    );

    // Garante 100% que NENHUM obstáculo (prédio, muro, poste) fique na frente da visão
    if (window.BrasilBVH && window.BrasilBVH.resolveCameraAntiClip) {
      window.BrasilBVH.resolveCameraAntiClip(pivot, crashCam._desired, crashCam._safe, rawDt, 0.45);
      // Se ficou muito colado por causa de muro, eleva o ângulo por cima para manter visão limpa das peças
      if (crashCam._safe.distanceTo(pivot) < 2.2) {
        crashCam._safe.y = Math.max(crashCam._safe.y, pivot.y + 2.4);
      }
      b.camera.position.copy(crashCam._safe);
    } else {
      b.camera.position.copy(crashCam._desired);
    }
    b.camera.lookAt(pivot);

    if (u >= 1) stopCrashCam();
  }

  // =========================================================================
  // SISTEMA OFICIAL DE MIRA GTA V (ASSISTÊNCIA SUAVE COM LINE-OF-SIGHT + SCOPE)
  // =========================================================================
  const aimSt = {
    active: false,
    targetNpc: null,
    hitTimer: 0,
    zoomIdx: 0, // 0=1x, 1=2x, 2=4x, 3=8x
    lastScanMs: 0,
    lastCamYaw: null,
    lastCamPitch: null,
    manualMoveCooldown: 0
  };
  const ZOOM_LEVELS = [1, 2, 4, 8];
  const _losFrom = new THREE.Vector3();
  const _losTo = new THREE.Vector3();
  const _losDir = new THREE.Vector3();
  const _losProbe = new THREE.Vector3();
  const _aimCamDir = new THREE.Vector3();
  const _aimEyePos = new THREE.Vector3();
  const _aimTargetPos = new THREE.Vector3();

  function hasLineOfSight(fromPos, toPos) {
    _losFrom.copy(fromPos);
    _losTo.copy(toPos);
    _losDir.subVectors(_losTo, _losFrom);
    const dist = _losDir.length();
    if (dist < 0.4) return true;
    _losDir.multiplyScalar(1 / dist);

    // 1) Checagem real BVH contra prédios, muros e terrenos
    if (window.BrasilBVH && window.BrasilBVH.isEnabled && window.BrasilBVH.isEnabled()) {
      const hit = window.BrasilBVH.raycastShot(_losFrom, _losDir, dist - 0.45);
      if (hit && hit.distance < dist - 0.55) return false;
    }

    // 2) Fallback: amostragem contra colisão de paredes do mapa (se disponível no bridge)
    const b = B();
    if (b && typeof b.resolveMapWallCollision === 'function') {
      const steps = Math.min(12, Math.max(4, Math.ceil(dist / 3.5)));
      for (let s = 1; s < steps; s++) {
        const f = s / steps;
        _losProbe.lerpVectors(_losFrom, _losTo, f);
        const ox = _losProbe.x, oz = _losProbe.z;
        b.resolveMapWallCollision(_losProbe, 0.28);
        if (Math.hypot(_losProbe.x - ox, _losProbe.z - oz) > 0.08) {
          return false;
        }
      }
    }
    return true;
  }

  function cycleAimZoom() {
    if (!aimSt.active) return;
    // Se já está no máximo (8x), mais um toque sai da mira facilmente!
    if (aimSt.zoomIdx >= ZOOM_LEVELS.length - 1) {
      setAiming(false);
      return;
    }
    aimSt.zoomIdx = aimSt.zoomIdx + 1;
    const z = ZOOM_LEVELS[aimSt.zoomIdx];
    window._gta5AimZoom = z;
    const zBtn = document.getElementById('btnGta5Zoom');
    if (zBtn) zBtn.textContent = z + 'x';
    if (A() && A().playSfx) A().playSfx('ui_nav', 0.4, 1.0 + aimSt.zoomIdx * 0.14);
  }

  function findBestAimTarget(maxAngleRad) {
    const b = B();
    if (!b || !b.player || !b.camera || !b.npcs) return null;
    const camPos = b.camera.position;
    b.camera.getWorldDirection(_aimCamDir);
    _aimEyePos.set(b.player.pos.x, b.player.pos.y + 1.45, b.player.pos.z);
    let bestNpc = null;
    let bestScore = 1e9;
    const maxRange = 48;
    for (let i = 0; i < b.npcs.length; i++) {
      const n = b.npcs[i];
      if (!n || n.dead || !n.pos) continue;
      const tx = n.pos.x;
      const ty = n.pos.y + 1.15;
      const tz = n.pos.z;
      const dx = tx - camPos.x;
      const dy = ty - camPos.y;
      const dz = tz - camPos.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 1.2 || dist > maxRange) continue;
      const dot = (dx * _aimCamDir.x + dy * _aimCamDir.y + dz * _aimCamDir.z) / dist;
      const ang = Math.acos(Math.max(-1, Math.min(1, dot)));
      if (ang > maxAngleRad) continue;
      const score = ang * 34 + dist * 0.25;
      if (score < bestScore) {
        _aimTargetPos.set(tx, ty, tz);
        if (!hasLineOfSight(_aimEyePos, _aimTargetPos)) continue;
        bestScore = score;
        bestNpc = n;
      }
    }
    return bestNpc;
  }

  function setAiming(on) {
    const b = B();
    const playing = Boolean(b && (!b.getGameMode || b.getGameMode() === 'playing'));
    if (!playing || !b || !b.player || b.player.dead || b.player.inCar || chuteSt.skydive || chuteSt.open || switchSt.active) {
      on = false;
    }
    aimSt.active = Boolean(on);
    if (b && b.player) {
      b.player.aiming = aimSt.active;
      if (b.input) b.input.aim = aimSt.active;
    }
    const btn = document.getElementById('btnGta5Aim');
    if (btn) {
      btn.classList.toggle('active', aimSt.active);
      btn.innerHTML = aimSt.active
        ? '<span>✕</span><small>Sair</small>'
        : '<span>🎯</span><small>Mira</small>';
    }
    const zBtn = document.getElementById('btnGta5Zoom');
    if (aimSt.active) {
      aimSt.unlockedByUser = false; // Puxa inicialmente no alvo; mexer na tela destrava imediatamente!
      const wApi = W();
      const isSnip = wApi && wApi.getEquippedId && wApi.getEquippedId() === 'sniper_awp';
      aimSt.zoomIdx = isSnip ? 2 : 0; // Sniper abre em 4x; demais em 1x (2x -> 4x -> 8x -> sair)
      window._gta5AimZoom = ZOOM_LEVELS[aimSt.zoomIdx];
      if (zBtn) {
        zBtn.textContent = window._gta5AimZoom + 'x';
        zBtn.classList.remove('hidden');
      }
      // Assistência suave apenas com linha de visão livre (cone moderado 0.24 rad)
      aimSt.targetNpc = findBestAimTarget(0.24);
      window._gta5AimTarget = aimSt.targetNpc;
      if (A() && A().playSfx) A().playSfx('ui_nav', 0.35, 1.25);
    } else {
      aimSt.zoomIdx = 0;
      aimSt.targetNpc = null;
      window._gta5AimTarget = null;
      window._gta5AimZoom = 1;
      if (zBtn) zBtn.classList.add('hidden');
      reticleEl.classList.add('hidden');
      sniperScopeEl.classList.add('hidden');
    }
  }

  function flashHitmarker() {
    aimSt.hitTimer = 0.18;
    reticleEl.classList.add('hit');
  }

  function tickAimSystem(dt) {
    const b = B();
    if (!b || !b.player || !b.camera) return;
    if (aimSt.hitTimer > 0) {
      aimSt.hitTimer -= dt;
      if (aimSt.hitTimer <= 0) reticleEl.classList.remove('hit');
    }
    const playing = !b.getGameMode || b.getGameMode() === 'playing';
    if (!playing) {
      if (aimSt.active || !sniperScopeEl.classList.contains('hidden') || !reticleEl.classList.contains('hidden')) {
        setAiming(false);
      }
      return;
    }
    if (!aimSt.active) return;
    if (b.player.dead || b.player.inCar || chuteSt.skydive || chuteSt.open || switchSt.active) {
      setAiming(false);
      return;
    }

    const wApi = W();
    const eqId = (wApi && wApi.getEquippedId) ? wApi.getEquippedId() : null;
    const isSniper = eqId === 'sniper_awp';
    b.player.weaponAimTimer = Math.max(b.player.weaponAimTimer || 0, 0.4);

    // Se o jogador mexer na tela/analógico durante a mira, DESTRAVA o auto-aim imediatamente para mira livre!
    if (b.input) {
      if (aimSt.lastCamYaw !== null) {
        const dY = Math.abs((b.input.camYaw || 0) - aimSt.lastCamYaw);
        const dP = Math.abs((b.input.camPitch || 0) - (aimSt.lastCamPitch || 0));
        if (dY > 0.008 || dP > 0.008) {
          aimSt.unlockedByUser = true;
          aimSt.targetNpc = null;
          window._gta5AimTarget = null;
          aimSt.manualMoveCooldown = 0.25;
        }
      }
      if (aimSt.manualMoveCooldown > 0) aimSt.manualMoveCooldown = Math.max(0, aimSt.manualMoveCooldown - dt);
    }

    // Throttle de scan BVH/Line-of-Sight para 8 Hz (125ms) -> mantém 60 FPS cravados enquanto gira a mira!
    const nowScanMs = performance.now();
    if (!aimSt.unlockedByUser && nowScanMs - aimSt.lastScanMs >= 125) {
      aimSt.lastScanMs = nowScanMs;
      _aimEyePos.set(b.player.pos.x, b.player.pos.y + 1.45, b.player.pos.z);
      if (aimSt.targetNpc) {
        const tPos = aimSt.targetNpc.pos;
        const outOfRange = !tPos || Math.hypot(tPos.x - b.player.pos.x, tPos.z - b.player.pos.z) > 50;
        let blocked = false;
        if (!outOfRange) {
          _aimTargetPos.set(tPos.x, tPos.y + 1.15, tPos.z);
          blocked = !hasLineOfSight(_aimEyePos, _aimTargetPos);
        }
        if (aimSt.targetNpc.dead || outOfRange || blocked) {
          aimSt.targetNpc = null;
        }
      }
      if (!aimSt.targetNpc) {
        const underReticle = findBestAimTarget(0.14);
        if (underReticle) aimSt.targetNpc = underReticle;
      }
    }
    window._gta5AimTarget = aimSt.unlockedByUser ? null : aimSt.targetNpc;

    // Assistência de mira SUAVE (só puxa enquanto não destravada pelo jogador!)
    if (!aimSt.unlockedByUser && aimSt.targetNpc && b.input && aimSt.manualMoveCooldown <= 0) {
      const tx = aimSt.targetNpc.pos.x;
      const ty = aimSt.targetNpc.pos.y + 1.15;
      const tz = aimSt.targetNpc.pos.z;
      const dx = tx - b.player.pos.x;
      const dz = tz - b.player.pos.z;
      const horiz = Math.max(0.5, Math.hypot(dx, dz));
      const desiredCamYaw = Math.atan2(-dx, -dz);
      let dYaw = desiredCamYaw - (b.input.camYaw || 0);
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      if (Math.abs(dYaw) < 0.20) {
        b.input.camYaw += dYaw * Math.min(1, dt * 2.4);
      } else {
        aimSt.targetNpc = null;
        window._gta5AimTarget = null;
      }
      if (aimSt.targetNpc) {
        const desiredPitch = Math.max(-0.55, Math.min(0.45, -Math.atan2(ty - (b.player.pos.y + 1.48), horiz)));
        b.input.camPitch = (b.input.camPitch || 0) + (desiredPitch - (b.input.camPitch || 0)) * Math.min(1, dt * 2.0);
      }
    }
    if (b.input) {
      aimSt.lastCamYaw = b.input.camYaw || 0;
      aimSt.lastCamPitch = b.input.camPitch || 0;
    }

    // Alinha o personagem exatamente na direção da mira
    if (b.input && Number.isFinite(b.input.camYaw)) {
      b.player.yaw = b.input.camYaw;
    }

    reticleEl.classList.remove('hidden');
    reticleEl.classList.toggle('locked', Boolean(aimSt.targetNpc));
    sniperScopeEl.classList.toggle('hidden', !(isSniper || (window._gta5AimZoom || 1) >= 4));
  }

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && aimSt.active) {
      setAiming(false);
    }
  });

  window.addEventListener('mousedown', (e) => {
    if (e.button === 2) setAiming(true);
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 2) setAiming(false);
  });
  window.addEventListener('contextmenu', (e) => {
    if (B() && (!B().getGameMode || B().getGameMode() === 'playing')) e.preventDefault();
  });

  document.getElementById('gta5CrashSkip').addEventListener('click', (e) => {
    e.stopPropagation();
    stopCrashCam();
  });

  // =========================================================================
  // TICK PRINCIPAL CHAMADO PELO GAME LOOP
  // =========================================================================
  function tick(dt, rawDt) {
    const b = B();
    if (!b || !b.player) return;
    const playing = !b.getGameMode || b.getGameMode() === 'playing';
    const inCar = Boolean(b.player.inCar);

    // Ao sair para o Lobby/Menu: limpa imediatamente mira 2x/4x/8x, scope, retícula e crashCam!
    if (!playing) {
      if (aimSt.active || !sniperScopeEl.classList.contains('hidden') || !reticleEl.classList.contains('hidden')) {
        setAiming(false);
      }
      if (crashCam.active) stopCrashCam();
      if (coverSt.active) exitCover();
    }

    // Mostra dock superior-esquerdo (Trocar + Armas) e pad tático de combate (Cover + Mira) com cache de estado (zero DOM thrashing)
    const hideDock = !playing || switchSt.active || crashCam.active;
    if (tick._lastHideDock !== hideDock) {
      tick._lastHideDock = hideDock;
      dock.classList.toggle('hidden', hideDock);
    }
    const hideCombat = !playing || inCar || switchSt.active || crashCam.active || chuteSt.skydive || chuteSt.open;
    if (tick._lastHideCombat !== hideCombat) {
      tick._lastHideCombat = hideCombat;
      combatPad.classList.toggle('hidden', hideCombat);
    }
    if (!tick._btnWheelEl) tick._btnWheelEl = document.getElementById('btnGta5Wheel');
    if (tick._btnWheelEl && tick._lastWheelInCar !== inCar) {
      tick._lastWheelInCar = inCar;
      tick._btnWheelEl.style.display = inCar ? 'none' : 'flex';
    }
    if (!tick._btnRadOffEl) tick._btnRadOffEl = document.getElementById('btnGta5RadioOff');
    const showRadOff = Boolean(inCar && !(b.player.inCar && b.player.inCar.isHelicopter));
    if (tick._btnRadOffEl && tick._lastShowRadOff !== showRadOff) {
      tick._lastShowRadOff = showRadOff;
      tick._btnRadOffEl.style.display = showRadOff ? 'flex' : 'none';
    }

    tickCharacterSwitch(rawDt || dt);
    tickCrashCam(rawDt || dt);
    // Garante câmera lenta contínua estilo GTA V enquanto a Roda de Armas, Seletor de Personagem ou Celular iFruit estiver aberto
    if (!crashCam.active && !switchSt.active && !(b.player && b.player.dead)) {
      if (!tick._phoneEl) tick._phoneEl = document.getElementById('phoneModal');
      const phoneOpen = Boolean(tick._phoneEl && !tick._phoneEl.classList.contains('hidden'));
      if (phoneOpen) {
        window._gta5TimeScale = 0.08; // Tempo quase congelado ao usar o iFruit!
      } else if (!wwOverlay.classList.contains('hidden')) {
        window._gta5TimeScale = 0.18;
      } else if (!charWheel.classList.contains('hidden')) {
        window._gta5TimeScale = 0.22;
      } else {
        window._gta5TimeScale = 1.0;
      }
    }
    if (!switchSt.active) {
      tickAimSystem(dt);
      tickCoverAndRoll(dt);
      tickParachute(dt);
    }
  }

  window.BrasilGTA5Mechanics = {
    tick,
    toggleCharWheel,
    startCharacterSwitch,
    openWeaponWheel,
    closeWeaponWheel,
    toggleCover,
    exitCover,
    triggerTacticalRoll,
    openParachute,
    resetParachuteState,
    triggerCrashCam,
    stopCrashCam,
    setAiming,
    cycleAimZoom,
    flashHitmarker,
    isAiming: () => aimSt.active,
    getAimTarget: () => aimSt.targetNpc,
    isInCover: () => coverSt.active,
    isRolling: () => false,
    isRollInvuln: () => false,
    isParachuting: () => chuteSt.open,
    isSkydiving: () => chuteSt.skydive,
    isSwitchingCharacter: () => switchSt.active,
    isCrashCamActive: () => crashCam.active
  };
})();
