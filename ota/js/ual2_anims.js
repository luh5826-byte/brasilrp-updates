(() => {
  'use strict';

  function B() { return window.BrasilRPBridge; }

  // =========================================================================
  // CATÁLOGO COMPLETO DAS 42 ANIMAÇÕES UAL2 (QUATERNIUS - CC0)
  // =========================================================================
  const UAL2_CATALOG = [
    // RP & Cidade
    { id: 'Idle_TalkingPhone_Loop', label: 'Falar no Celular', cat: 'rp', icon: '📱', allowMove: false },
    { id: 'Idle_FoldArms_Loop',     label: 'Braços Cruzados',  cat: 'rp', icon: '🧍', allowMove: false },
    { id: 'Idle_Rail_Loop',         label: 'Encostado Mureta', cat: 'rp', icon: '😎', allowMove: false },
    { id: 'Idle_Rail_Call',         label: 'Chamar Alguém',    cat: 'rp', icon: '👋', allowMove: false },
    { id: 'Yes',                    label: 'Sim (Concordar)',  cat: 'rp', icon: '👍', allowMove: true },
    { id: 'Idle_No_Loop',           label: 'Não (Negar)',      cat: 'rp', icon: '👎', allowMove: false },
    { id: 'Consume',                label: 'Comer / Beber',    cat: 'rp', icon: '🥤', allowMove: true },
    { id: 'Walk_Carry_Loop',        label: 'Carregar Caixa',   cat: 'rp', icon: '📦', allowMove: true },
    { id: 'LayToIdle',              label: 'Levantar do Chão', cat: 'rp', icon: '🛌', allowMove: false },
    { id: 'Idle_Lantern_Loop',      label: 'Segurar Lanterna', cat: 'rp', icon: '🔦', allowMove: true },

    // Combate & Ação
    { id: 'Melee_Hook',             label: 'Gancho de Direita',cat: 'combat', icon: '🥊', allowMove: true },
    { id: 'Melee_Hook_Rec',         label: 'Recuo do Gancho',  cat: 'combat', icon: '🥊', allowMove: true },
    { id: 'Hit_Knockback',          label: 'Impacto / Recuo',  cat: 'combat', icon: '💥', allowMove: false },
    { id: 'OverhandThrow',          label: 'Arremessar',       cat: 'combat', icon: '💣', allowMove: true },
    { id: 'Sword_Regular_A',        label: 'Golpe Espada A',   cat: 'combat', icon: '⚔️', allowMove: true },
    { id: 'Sword_Regular_A_Rec',    label: 'Recuo Espada A',   cat: 'combat', icon: '⚔️', allowMove: true },
    { id: 'Sword_Regular_B',        label: 'Golpe Espada B',   cat: 'combat', icon: '⚔️', allowMove: true },
    { id: 'Sword_Regular_B_Rec',    label: 'Recuo Espada B',   cat: 'combat', icon: '⚔️', allowMove: true },
    { id: 'Sword_Regular_C',        label: 'Golpe Espada C',   cat: 'combat', icon: '⚔️', allowMove: true },
    { id: 'Sword_Regular_Combo',    label: 'Combo Espada',     cat: 'combat', icon: '⚔️', allowMove: true },
    { id: 'Sword_Heavy_Combo',      label: 'Combo Pesado',     cat: 'combat', icon: '🗡️', allowMove: true },
    { id: 'Sword_Block',            label: 'Defesa Espada',    cat: 'combat', icon: '🛡️', allowMove: false },
    { id: 'Sword_Dash',             label: 'Avanço Espada',    cat: 'combat', icon: '💨', allowMove: true },
    { id: 'Idle_Shield_Loop',       label: 'Guarda c/ Escudo', cat: 'combat', icon: '🛡️', allowMove: true },
    { id: 'Idle_Shield_Break',      label: 'Quebra de Escudo', cat: 'combat', icon: '💢', allowMove: false },
    { id: 'Shield_Dash',            label: 'Investida Escudo', cat: 'combat', icon: '🛡️', allowMove: true },
    { id: 'Shield_OneShot',         label: 'Golpe de Escudo',  cat: 'combat', icon: '💥', allowMove: true },

    // Parkour & Mobilidade
    { id: 'ClimbUp_1m',             label: 'Escalar Mureta',   cat: 'parkour', icon: '🧗', allowMove: false },
    { id: 'Slide_Start',            label: 'Deslize (Início)', cat: 'parkour', icon: '🛝', allowMove: true },
    { id: 'Slide_Loop',             label: 'Deslize (Loop)',   cat: 'parkour', icon: '🛝', allowMove: true },
    { id: 'Slide_Exit',             label: 'Deslize (Saída)',  cat: 'parkour', icon: '🛝', allowMove: true },
    { id: 'NinjaJump_Start',        label: 'Pulo Ninja',       cat: 'parkour', icon: '🥷', allowMove: true },
    { id: 'NinjaJump_Idle_Loop',    label: 'Flutuar Ninja',    cat: 'parkour', icon: '🥷', allowMove: true },
    { id: 'NinjaJump_Land',         label: 'Pouso Ninja',      cat: 'parkour', icon: '🥷', allowMove: true },

    // Zumbi & Trabalho
    { id: 'Zombie_Idle_Loop',       label: 'Zumbi Parado',     cat: 'extra', icon: '🧟', allowMove: false },
    { id: 'Zombie_Walk_Fwd_Loop',   label: 'Andar de Zumbi',   cat: 'extra', icon: '🧟', allowMove: true },
    { id: 'Zombie_Scratch',         label: 'Ataque Zumbi',     cat: 'extra', icon: '🩸', allowMove: true },
    { id: 'Chest_Open',             label: 'Abrir Baú / Mala', cat: 'extra', icon: '🧰', allowMove: false },
    { id: 'TreeChopping_Loop',      label: 'Lenhador',         cat: 'extra', icon: '🪓', allowMove: false },
    { id: 'Farm_Harvest',           label: 'Colher',           cat: 'extra', icon: '🌾', allowMove: false },
    { id: 'Farm_PlantSeed',         label: 'Plantar',          cat: 'extra', icon: '🌱', allowMove: false },
    { id: 'Farm_Watering',          label: 'Regar',            cat: 'extra', icon: '💧', allowMove: false }
  ];

  const META_BY_ID = {};
  for (const item of UAL2_CATALOG) META_BY_ID[item.id] = item;

  // Hierarquia de parentesco para decomposicao exata de world-delta -> rel-delta
  const PARENT_KEY = {
    hips: null,
    spine: 'hips',
    chest: 'spine',
    neck: 'chest',
    head: 'neck',
    armL: 'chest',
    foreL: 'armL',
    handL: 'foreL',
    armR: 'chest',
    foreR: 'armR',
    handR: 'foreR',
    thighL: 'hips',
    calfL: 'thighL',
    footL: 'calfL',
    thighR: 'hips',
    calfR: 'thighR',
    footR: 'calfR'
  };

  // Fallback de nomes para rigs DOA e NPC1 (alem de customRig)
  const DOA_MAP = {
    hips: 'pelvis_07', spine: 'spine_lower_0168', chest: 'spine_upper_0169',
    neck: 'head_neck_lower_0170', head: 'head_neck_upper_0171',
    armL: 'arm_left_shoulder_2_0266', foreL: 'arm_left_elbow_0267', handL: 'arm_left_wrist_0268',
    armR: 'arm_right_shoulder_2_0292', foreR: 'arm_right_elbow_0293', handR: 'arm_right_wrist_0294',
    thighL: 'leg_left_thigh_08', calfL: 'leg_left_knee_09', footL: 'leg_left_ankle_010',
    thighR: 'leg_right_thigh_015', calfR: 'leg_right_knee_016', footR: 'leg_right_ankle_017'
  };
  const NPC1_MAP = {
    hips: 'Hips', spine: 'Spine', chest: 'Chest', neck: 'Neck', head: 'Head',
    armL: 'UpperArmL', foreL: 'ForeArmL', handL: 'HandL',
    armR: 'UpperArmR', foreR: 'ForeArmR', handR: 'HandR',
    thighL: 'ThighL', calfL: 'ShinL', footL: 'FootL',
    thighR: 'ThighR', calfR: 'ShinR', footR: 'FootR'
  };

  let rawData = null;
  let boneOrder = [];
  const decodedCache = new Map();

  // Carrega o pacote de 42 animacoes (238 KB) em segundo plano
  fetch('data/ual2_anims.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (d && d.clips && Array.isArray(d.bones)) {
        rawData = d;
        boneOrder = d.bones;
      }
    })
    .catch(() => {});

  function getDecodedClip(clipId) {
    if (!rawData || !rawData.clips || !rawData.clips[clipId]) return null;
    if (decodedCache.has(clipId)) return decodedCache.get(clipId);
    const c = rawData.clips[clipId];
    try {
      const bin = atob(c.b);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const shorts = new Int16Array(bytes.buffer);
      const obj = {
        id: clipId,
        dur: c.d || 1.0,
        frames: c.n || 2,
        loop: !!c.l,
        stride: 1 + boneOrder.length * 4,
        data: shorts
      };
      decodedCache.set(clipId, obj);
      return obj;
    } catch (_) {
      return null;
    }
  }

  // Temporarios zero-GC para 60 FPS
  const _q0 = new THREE.Quaternion();
  const _q1 = new THREE.Quaternion();
  const _invParent = new THREE.Quaternion();
  const _relQ = new THREE.Quaternion();
  const _invWQ = new THREE.Quaternion();
  const _tmpQ = new THREE.Quaternion();
  const _worldDeltas = {};

  function resolveRigBoneName(n, key) {
    if (n.customRig && n.customRig[key]) return n.customRig[key];
    if (n.isDoa && n.bones && n.bones['pelvis_07']) return DOA_MAP[key] || null;
    if (n.bones && n.bones['Hips']) return NPC1_MAP[key] || null;
    return null;
  }

  function applyWorldDeltaQuat(n, boneName, worldDeltaQ) {
    const bone = n.bones && n.bones[boneName];
    const initQ = n.boneInitQ && n.boneInitQ[boneName];
    const wInitQ = n.boneWorldInitQ && n.boneWorldInitQ[boneName];
    if (!bone || !initQ || !wInitQ) return;
    _invWQ.copy(wInitQ).invert();
    _tmpQ.copy(_invWQ).multiply(worldDeltaQ).multiply(wInitQ);
    bone.quaternion.copy(initQ).multiply(_tmpQ);
  }

  // Aplica a animacao UAL2 ativa sobre qualquer entidade (player ou remotePlayer)
  function applyToEntity(n, dt, isMoving) {
    if (!n || !n.ual2Clip || !n.bones) return false;
    const clip = getDecodedClip(n.ual2Clip);
    if (!clip) return false;

    const meta = META_BY_ID[n.ual2Clip];
    if (isMoving && meta && !meta.allowMove && n._ual2CancelOnMove !== false) {
      n.ual2Clip = '';
      n.ual2Time = 0;
      return false;
    }

    n.ual2Time = (n.ual2Time || 0) + dt;
    if (clip.loop) {
      n.ual2Time = n.ual2Time % clip.dur;
    } else if (n.ual2Time >= clip.dur) {
      n.ual2Clip = '';
      n.ual2Time = 0;
      return false;
    }

    const fPos = (n.ual2Time / clip.dur) * (clip.frames - 1);
    const i0 = Math.min(clip.frames - 1, Math.floor(fPos));
    const i1 = Math.min(clip.frames - 1, i0 + 1);
    const alpha = fPos - i0;

    const s0 = i0 * clip.stride;
    const s1 = i1 * clip.stride;
    const arr = clip.data;

    // 1. Altura do quadril (hipsDy em metros)
    const dy0 = arr[s0] * 0.001;
    const dy1 = arr[s1] * 0.001;
    const dy = Math.max(-0.55, Math.min(0.45, dy0 + (dy1 - dy0) * alpha));
    if (n.customRoot && typeof n.customBaseY === 'number') {
      n.customRoot.position.y = n.customBaseY + dy;
    } else if (n.doaRoot && typeof n.doaBaseY === 'number') {
      n.doaRoot.position.y = n.doaBaseY + dy;
    }

    // 2. Interpola os world-deltas de todos os 17 ossos
    const INV = 1.0 / 32767.0;
    for (let bi = 0; bi < boneOrder.length; bi++) {
      const key = boneOrder[bi];
      const off0 = s0 + 1 + bi * 4;
      const off1 = s1 + 1 + bi * 4;
      _q0.set(arr[off0] * INV, arr[off0 + 1] * INV, arr[off0 + 2] * INV, arr[off0 + 3] * INV).normalize();
      _q1.set(arr[off1] * INV, arr[off1 + 1] * INV, arr[off1 + 2] * INV, arr[off1 + 3] * INV).normalize();
      if (!_worldDeltas[key]) _worldDeltas[key] = new THREE.Quaternion();
      _worldDeltas[key].copy(_q0).slerp(_q1, alpha).normalize();
    }

    // 3. Converte cada world-delta em delta relativo ao pai e aplica no rig destino
    for (let bi = 0; bi < boneOrder.length; bi++) {
      const key = boneOrder[bi];
      const boneName = resolveRigBoneName(n, key);
      if (!boneName) continue;
      const pKey = PARENT_KEY[key];
      const wd = _worldDeltas[key];
      if (pKey && _worldDeltas[pKey] && resolveRigBoneName(n, pKey)) {
        _invParent.copy(_worldDeltas[pKey]).invert();
        _relQ.copy(_invParent).multiply(wd).normalize();
      } else {
        _relQ.copy(wd);
      }
      applyWorldDeltaQuat(n, boneName, _relQ);
    }

    return true;
  }

  // Controle no protagonista
  function playPlayerAnim(clipId, opts = {}) {
    const b = B();
    if (!b || !b.player) return false;
    if (!clipId) {
      b.player.ual2Clip = '';
      b.player.ual2Time = 0;
      return true;
    }
    if (!META_BY_ID[clipId]) return false;
    b.player.ual2Clip = clipId;
    b.player.ual2Time = 0;
    b.player._ual2CancelOnMove = opts.cancelOnMove !== false;
    if (!opts.silent && b.showToast) {
      const m = META_BY_ID[clipId];
      b.showToast(`${m.icon} Animação: ${m.label}`, 1600);
    }
    return true;
  }

  function stopPlayerAnim() {
    const b = B();
    if (b && b.player) {
      b.player.ual2Clip = '';
      b.player.ual2Time = 0;
    }
  }

  function getActiveClip() {
    const b = B();
    return (b && b.player && b.player.ual2Clip) ? b.player.ual2Clip : '';
  }

  // UI de Emotes & Animações dentro do modal de equipamentos
  let activeCat = 'rp';
  function renderEmotesSection(containerEl, onCloseModal) {
    if (!containerEl) return;
    const cur = getActiveClip();
    const cats = [
      { key: 'rp', label: '🎭 RP' },
      { key: 'combat', label: '⚔️ Combate' },
      { key: 'parkour', label: '🏃 Parkour' },
      { key: 'extra', label: '🧟 Extras' }
    ];
    const filtered = UAL2_CATALOG.filter((x) => x.cat === activeCat);
    containerEl.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:8px">
        <div style="font-size:11px;font-weight:800;color:#c084fc;letter-spacing:.4px">🎭 ANIMAÇÕES &amp; EMOTES (42 UAL2)</div>
        ${cur ? '<button class="pill-btn" id="ual2StopBtn" style="background:#ef4444;color:#fff">Parar</button>' : ''}
      </div>
      <div style="display:flex;gap:4px;flex-wrap:wrap;margin:4px 0">
        ${cats.map((c) => `<button class="pill-btn ${activeCat === c.key ? 'active' : ''}" data-ual2cat="${c.key}">${c.label}</button>`).join('')}
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px">
        ${filtered.map((item) => `
          <button class="pill-btn ${cur === item.id ? 'active' : ''}" data-ual2play="${item.id}" style="text-align:left;padding:7px 8px;font-size:11px">
            ${item.icon} ${item.label}
          </button>
        `).join('')}
      </div>`;

    const stopBtn = containerEl.querySelector('#ual2StopBtn');
    if (stopBtn) {
      stopBtn.onclick = () => {
        stopPlayerAnim();
        renderEmotesSection(containerEl, onCloseModal);
      };
    }
    containerEl.querySelectorAll('[data-ual2cat]').forEach((btn) => {
      btn.onclick = () => {
        activeCat = btn.getAttribute('data-ual2cat');
        renderEmotesSection(containerEl, onCloseModal);
      };
    });
    containerEl.querySelectorAll('[data-ual2play]').forEach((btn) => {
      btn.onclick = () => {
        const id = btn.getAttribute('data-ual2play');
        playPlayerAnim(id);
        if (onCloseModal) onCloseModal();
      };
    });
  }

  window.BrasilUAL2 = {
    CATALOG: UAL2_CATALOG,
    isReady: () => !!rawData,
    applyToEntity,
    playPlayerAnim,
    stopPlayerAnim,
    getActiveClip,
    renderEmotesSection
  };
})();
