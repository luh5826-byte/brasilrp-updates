/* ============================================================================
 * BRASIL RP — SISTEMA DE REALISMO DA VIDA REAL (brp_realism.js)
 * - Abate de motoristas dentro de veículos (integração com weapons.js / game.js)
 * - Intimidação / Rendição ao mirar arma (motoristas e pedestres)
 * - Sangramento (Bleedout) de NPCs feridos
 * - Combustível real, abastecimento em postos e bombas explosivas
 * - Dano progressivo no motor (fumaça branca -> preta -> falhando -> fogo)
 * - Ejeção pelo para-brisa em colisões frontais de alta velocidade
 * - Física de pneu furado (puxão no volante) + Trânsito cedendo à sirene
 * - Sistema de Testemunhas (Ligação 190) + SAMU / Bombeiros + Clima/Noite
 * ============================================================================ */
(function () {
  'use strict';

  function B() { return window.BrasilRPBridge; }

  const st = {
    aimCheckTimer: 0,
    prevCarSpeed: 0,
    prevCarRef: null,
    ejectionCooldown: 0,
    witnessNpc: null,
    witnessTimer: 0,
    witnessCooldown: 0,
    emsTimer: 0,
    emsType: null,
    smokeTimer: 0,
    fuelHudEl: null,
    fuelPctEl: null,
    fuelBarEl: null,
    fuelHudVis: false,
    lastFuelPct: -1,
    lastFuelColor: '',
    witnessHudEl: null,
    witnessHudVis: false,
    lastWitnessStr: '',
    lastToastAt: 0,
    droppedWeapons: [],
    _tmpCamDir: null,
    _tmpHoodPos: null,
    _tmpSmokeVel: null
  };

  function safeToast(msg, ms) {
    const b = B();
    const now = performance.now();
    if (now - st.lastToastAt < 650) return;
    st.lastToastAt = now;
    if (b && typeof b.showToast === 'function') b.showToast(msg, ms || 1800);
  }

  // --------------------------------------------------------------------------
  // HUD DISCRETO (Combustível no carro + Alerta de Testemunha 190)
  // --------------------------------------------------------------------------
  function ensureHud() {
    if (!st.fuelHudEl && document.body) {
      const el = document.createElement('div');
      el.id = 'brp-fuel-hud';
      el.style.cssText = [
        'position:fixed;bottom:14px;right:14px;z-index:900;display:none;',
        'background:rgba(10,14,20,0.78);border:1px solid rgba(255,255,255,0.16);',
        'border-radius:8px;padding:5px 9px;color:#fff;font-family:sans-serif;',
        'font-size:11px;font-weight:700;letter-spacing:0.4px;pointer-events:none;',
        'box-shadow:0 2px 8px rgba(0,0,0,0.45);min-width:96px;'
      ].join('');
      el.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:3px;"><span>⛽ COMB.</span><span id="brp-fuel-pct">100%</span></div>'
        + '<div style="width:100%;height:5px;background:rgba(255,255,255,0.15);border-radius:3px;overflow:hidden;">'
        + '<div id="brp-fuel-bar" style="width:100%;height:100%;background:#22c55e;transition:width 0.25s;"></div></div>';
      document.body.appendChild(el);
      st.fuelHudEl = el;
      st.fuelPctEl = el.querySelector('#brp-fuel-pct');
      st.fuelBarEl = el.querySelector('#brp-fuel-bar');
    }
    if (!st.witnessHudEl && document.body) {
      const w = document.createElement('div');
      w.id = 'brp-witness-hud';
      w.style.cssText = [
        'position:fixed;top:64px;left:50%;transform:translateX(-50%);z-index:950;display:none;',
        'background:rgba(185,28,28,0.88);border:1px solid rgba(255,255,255,0.28);',
        'border-radius:10px;padding:6px 14px;color:#fff;font-family:sans-serif;',
        'font-size:12px;font-weight:800;letter-spacing:0.3px;pointer-events:none;',
        'box-shadow:0 4px 14px rgba(0,0,0,0.5);'
      ].join('');
      document.body.appendChild(w);
      st.witnessHudEl = w;
    }
  }

  // --------------------------------------------------------------------------
  // 1. TESTEMUNHAS (LIGAÇÃO 190) & DESPACHO SAMU / BOMBEIROS
  // --------------------------------------------------------------------------
  function triggerWitness(crimePos, severity) {
    const b = B();
    if (!b || !b.npcs || !crimePos || st.witnessCooldown > 0) return false;
    let best = null;
    let bestD = 26;
    for (let i = 0; i < b.npcs.length; i++) {
      const n = b.npcs[i];
      if (!n || n.dead || n.isJobNpc || n.isCopNpc || !n.pos) continue;
      const d = Math.hypot(n.pos.x - crimePos.x, n.pos.z - crimePos.z);
      if (d < bestD && d > 1.8) {
        bestD = d;
        best = n;
      }
    }
    if (!best) return false;
    st.witnessNpc = best;
    st.witnessTimer = 4.6;
    st.witnessCooldown = 14.0;
    best.aiState = 'flee';
    best.aiTimer = 8.0;
    best._isWitness = true;
    best._crimeSeverity = severity || 1;
    return true;
  }

  function dispatchEmergency(type) {
    if (st.emsTimer > 0) return;
    st.emsType = type; // 'samu' | 'fire'
    st.emsTimer = 7.5;
  }

  function onDriverKilled(car, isHeadshot, weaponName) {
    const b = B();
    if (!b) return;
    safeToast(isHeadshot
      ? `💀 HEADSHOT no motorista dentro do carro (${weaponName || 'arma'})!`
      : `💀 Motorista abatido no volante! Carro desgovernado!`, 2400);
    const hasWitness = triggerWitness(car && car.pos ? car.pos : b.player.pos, 1);
    if (!hasWitness) {
      b.player.wanted = Math.min(5, (b.player.wanted || 0) + 1);
      b.player.wantedTimer = 30;
    }
    dispatchEmergency('samu');
  }

  function onPlayerShot(origin, dir, lastHitNpc, didHitNpc) {
    const b = B();
    if (!b || !b.player || !b.player.pos) return;
    const p = b.player.pos;

    // Pânico no trânsito próximo ao ouvir tiros
    const tCars = b.trafficCars || [];
    for (let i = 0; i < tCars.length; i++) {
      const tc = tCars[i];
      if (!tc || tc.exploded || tc.driverDead || tc.driverOut || !tc.pos) continue;
      const d = Math.hypot(tc.pos.x - p.x, tc.pos.z - p.z);
      if (d < 24) {
        tc.driverPanic = Math.max(tc.driverPanic || 0, 7.5);
      }
    }

    // Se atirou em NPC, tenta acionar testemunha ou SAMU
    if (didHitNpc && lastHitNpc && lastHitNpc.dead) {
      dispatchEmergency('samu');
    } else if (origin) {
      triggerWitness(p, 1);
    }
  }

  // --------------------------------------------------------------------------
  // 2. INTIMIDAÇÃO / RENDIÇÃO AO MIRAR ARMA (SEM ATIRAR)
  // --------------------------------------------------------------------------
  function intimidatePed(b, n) {
    if (!n || n.dead || n.isJobNpc || n.isCopNpc || n._intimidated) return;
    n._intimidated = true;
    setTimeout(() => { if (n) n._intimidated = false; }, 12000);
    if (n.isGangNpc) {
      n.hostileToPlayer = true;
      safeToast('😡 Membro de gangue reagiu à sua arma!', 1600);
      return;
    }
    n.aiState = 'panic_flee';
    n.panicTimer = 9.0;
    n.aiTimer = 9.0;
    if (b.player && b.player.pos && n.pos) {
      n.yaw = Math.atan2(n.pos.x - b.player.pos.x, n.pos.z - b.player.pos.z);
    }
    if (Math.random() < 0.45 && b.save) {
      const drop = 25 + Math.floor(Math.random() * 60);
      b.save.cash = (b.save.cash || 0) + drop;
      if (b.refreshMoneyUI) b.refreshMoneyUI();
      safeToast(`🙌 Cidadão rendido largou R$ ${drop} e correu!`, 1800);
    } else {
      safeToast('🙌 Cidadão se assustou com a arma e saiu correndo!', 1600);
    }
  }

  function tickAimIntimidation(b, dt) {
    st.aimCheckTimer -= dt;
    if (st.aimCheckTimer > 0) return;
    st.aimCheckTimer = 0.2;

    if (!b.player || b.player.inCar || !b.camera) return;
    const isAiming = Boolean(b.player.aiming || (b.input && b.input.aim));
    if (!isAiming) return;

    const bw = window.BrasilWeapons;
    const eqId = bw && typeof bw.getEquippedId === 'function' ? bw.getEquippedId() : (b.player.weaponEquippedId || null);
    if (!eqId || eqId === 'fists' || eqId === 'none') return;

    // 1. Se a mira assistida do GTA V já travou em um NPC, reage imediatamente!
    if (window._gta5AimTarget && !window._gta5AimTarget.dead) {
      intimidatePed(b, window._gta5AimTarget);
      return;
    }

    const camPos = b.camera.position;
    if (!st._tmpCamDir) st._tmpCamDir = new THREE.Vector3();
    const camDir = st._tmpCamDir;
    b.camera.getWorldDirection(camDir);

    // 2. Varre pedestres na linha da câmera (cone generoso em 3ª pessoa, até 18m)
    const npcs = b.npcs || [];
    for (let i = 0; i < npcs.length; i++) {
      const n = npcs[i];
      if (!n || n.dead || n.isJobNpc || n.isCopNpc || n._intimidated || !n.pos) continue;
      const dx = n.pos.x - camPos.x;
      const dy = (n.pos.y + 1.0) - camPos.y;
      const dz = n.pos.z - camPos.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > 18.0 || dist < 0.8) continue;
      const dot = (dx * camDir.x + dy * camDir.y + dz * camDir.z) / dist;
      if (dot > 0.85) {
        intimidatePed(b, n);
        return;
      }
    }
  }

  // --------------------------------------------------------------------------
  // 3. VEÍCULO DO JOGADOR: COMBUSTÍVEL, DANO PROGRESSIVO, EJEÇÃO E PNEU FURADO
  // --------------------------------------------------------------------------
  function tickPlayerVehicleRealism(b, dt) {
    ensureHud();
    const car = b.player && b.player.inCar ? b.player.inCar : null;
    if (!car) {
      if (st.fuelHudEl && st.fuelHudVis) {
        st.fuelHudEl.style.display = 'none';
        st.fuelHudVis = false;
      }
      st.prevCarRef = null;
      st.prevCarSpeed = 0;
      return;
    }

    if (typeof car.fuel !== 'number') car.fuel = 100;
    const curSpd = Math.abs(car.speed || 0);

    // 3a. Consumo real de combustível proporcional à velocidade
    if (curSpd > 0.4 && !car.exploded) {
      const burnRate = 0.08 + curSpd * 0.014;
      car.fuel = Math.max(0, car.fuel - burnRate * dt);
    }

    // Sem combustível: motor morre aos poucos
    if (car.fuel <= 0.1) {
      car.speed = (car.speed || 0) * Math.max(0, 1 - dt * 2.2);
      if (curSpd > 1.0) safeToast('⛽ Tanque vazio! Pare em um posto para abastecer!', 2200);
    }

    // Abastecimento automático quando para devagar perto de posto (ou quando combustível < 25% e para o carro por 3s)
    if (curSpd < 0.6 && car.fuel < 99 && !car.burning && !car.exploded) {
      const p = car.pos;
      const nearStation = p && (
        (Math.abs(p.x - 42) < 18 && Math.abs(p.z - 18) < 18) ||
        (Math.abs(p.x + 65) < 22 && Math.abs(p.z - 80) < 22) ||
        (Math.abs(p.x - 160) < 25 && Math.abs(p.z + 110) < 25)
      );
      if (nearStation) {
        car.fuel = Math.min(100, car.fuel + 22 * dt);
        if (car.fuel >= 99) safeToast('⛽ Tanque cheio!', 1400);
      }
    }

    // Atualiza HUD de combustível (dirty-checking: zero escrita DOM quando valor não mudou)
    if (st.fuelHudEl) {
      if (!st.fuelHudVis) {
        st.fuelHudEl.style.display = 'block';
        st.fuelHudVis = true;
      }
      const pct = Math.round(car.fuel);
      if (pct !== st.lastFuelPct) {
        st.lastFuelPct = pct;
        if (st.fuelPctEl) st.fuelPctEl.textContent = pct + '%';
        if (st.fuelBarEl) st.fuelBarEl.style.width = pct + '%';
        const col = pct > 35 ? '#22c55e' : (pct > 15 ? '#f59e0b' : '#ef4444');
        if (col !== st.lastFuelColor && st.fuelBarEl) {
          st.lastFuelColor = col;
          st.fuelBarEl.style.background = col;
        }
      }
    }

    // 3b. Ejeção pelo para-brisa em batida frontal forte
    if (st.ejectionCooldown > 0) st.ejectionCooldown -= dt;
    if (st.prevCarRef === car && st.ejectionCooldown <= 0) {
      const decel = st.prevCarSpeed - curSpd;
      if (st.prevCarSpeed > 22 && decel > 15.5) {
        st.ejectionCooldown = 5.0;
        b.player.hp = Math.max(10, (b.player.hp || 100) - 22);
        safeToast('💥 Batida frontal violenta! Impacto no para-brisa (-22 HP)!', 2200);
      }
    }
    st.prevCarRef = car;
    st.prevCarSpeed = curSpd;

    // 3c. Dano progressivo no motor (fumaça + perda de potência)
    const hp = typeof car.hp === 'number' ? car.hp : 100;
    if (hp < 55 && !car.exploded) {
      if (hp < 32 && Math.abs(car.speed || 0) > 12) {
        car.speed *= Math.max(0.85, 1 - dt * 0.65); // Motor falhando
      }
      st.smokeTimer -= dt;
      if (st.smokeTimer <= 0 && b.spawnSmoke && car.pos) {
        st.smokeTimer = hp < 30 ? 0.14 : 0.28;
        if (!st._tmpHoodPos) st._tmpHoodPos = new THREE.Vector3();
        if (!st._tmpSmokeVel) st._tmpSmokeVel = new THREE.Vector3(0, 1.3, 0);
        st._tmpHoodPos.set(
          car.pos.x + Math.sin(car.yaw || 0) * 1.4,
          car.pos.y + 0.95,
          car.pos.z + Math.cos(car.yaw || 0) * 1.4
        );
        b.spawnSmoke(st._tmpHoodPos, st._tmpSmokeVel, { spread: 0.25, upVel: 1.5, life: 0.7 });
      }
    }

    // 3d. Pneu furado puxando volante para o lado
    if (car.blownTires && car.blownTires > 0 && curSpd > 3.5) {
      car.yaw = (car.yaw || 0) + 0.28 * dt * Math.min(1, curSpd / 14);
    }

    // 3e. Trânsito cedendo passagem quando sirene/viatura policial se aproxima
    const isSirenOn = Boolean(car.isPolice || car.sirenOn || /police|viatura|cop/i.test(car.type || ''));
    if (isSirenOn && curSpd > 4.0 && car.pos) {
      const tCars = b.trafficCars || [];
      for (let i = 0; i < tCars.length; i++) {
        const tc = tCars[i];
        if (!tc || tc.exploded || tc.driverDead || !tc.pos) continue;
        const d = Math.hypot(tc.pos.x - car.pos.x, tc.pos.z - car.pos.z);
        if (d < 22) {
          tc.speed = Math.max(0, (tc.speed || 0) - 7.5 * dt);
          tc.yieldOffset = 1.35;
        }
      }
    }
  }

  // --------------------------------------------------------------------------
  // 4. SANGRAMENTO (BLEEDOUT), TESTEMUNHAS 190, SAMU & TRÂNSITO EM PÂNICO
  // --------------------------------------------------------------------------
  function tickWorldRealism(b, dt) {
    // 4a. Sangramento de NPCs feridos
    const npcs = b.npcs || [];
    for (let i = 0; i < npcs.length; i++) {
      const n = npcs[i];
      if (!n || n.dead || !n.bleeding) continue;
      n.hp = Math.max(0, (n.hp || 0) - (n.bleedRate || 5) * dt);
      if (n.hp <= 0) {
        n.dead = true;
        n.bleeding = false;
        if (window.BrasilMixamo && window.BrasilMixamo.triggerDeath) {
          try { window.BrasilMixamo.triggerDeath(n, 'chest', Boolean(n.isCopNpc), n.weaponCat || ''); } catch (_) {}
        }
        dispatchEmergency('samu');
      }
    }

    // 4b. Tráfego em pânico acelera em fuga
    const tCars = b.trafficCars || [];
    for (let i = 0; i < tCars.length; i++) {
      const tc = tCars[i];
      if (!tc || tc.exploded || tc.driverDead || tc.driverOut) continue;
      if ((tc.driverPanic || 0) > 0) {
        tc.driverPanic = Math.max(0, tc.driverPanic - dt);
        tc.speed = Math.min((tc.maxSpeed || 10) * 1.45, (tc.speed || 6) + 6.5 * dt);
      }
    }

    // 4c. Contagem regressiva da Testemunha ligando 190
    if (st.witnessCooldown > 0) st.witnessCooldown -= dt;
    if (st.witnessNpc) {
      if (st.witnessNpc.dead || !st.witnessNpc.pos) {
        st.witnessNpc = null;
        st.witnessTimer = 0;
        if (st.witnessHudEl) st.witnessHudEl.style.display = 'none';
        safeToast('✅ Testemunha silenciada antes de ligar para o 190!', 1700);
      } else {
        st.witnessTimer -= dt;
        if (st.witnessHudEl) {
          if (!st.witnessHudVis) {
            st.witnessHudEl.style.display = 'block';
            st.witnessHudVis = true;
          }
          const wStr = `📱 TESTEMUNHA LIGANDO 190 (${Math.max(0, st.witnessTimer).toFixed(1)}s)`;
          if (wStr !== st.lastWitnessStr) {
            st.lastWitnessStr = wStr;
            st.witnessHudEl.textContent = wStr;
          }
        }
        if (st.witnessTimer <= 0) {
          const sev = st.witnessNpc._crimeSeverity || 1;
          st.witnessNpc = null;
          if (st.witnessHudEl && st.witnessHudVis) {
            st.witnessHudEl.style.display = 'none';
            st.witnessHudVis = false;
            st.lastWitnessStr = '';
          }
          b.player.wanted = Math.min(5, (b.player.wanted || 0) + sev);
          b.player.wantedTimer = 32;
          safeToast('🚨 Testemunha denunciou ao 190! Polícia acionada!', 2200);
        }
      }
    }

    // 4d. Atendimento SAMU / Bombeiros
    if (st.emsTimer > 0) {
      st.emsTimer -= dt;
      if (st.emsTimer <= 0) {
        if (st.emsType === 'samu') {
          safeToast('🚑 SAMU acionado para atender ocorrência na região!', 2000);
        } else if (st.emsType === 'fire') {
          safeToast('🚒 Corpo de Bombeiros a caminho do incêndio!', 2000);
        }
        st.emsType = null;
      }
    }
  }

  // --------------------------------------------------------------------------
  // 5. EXPLOSÃO: JOGADOR CAI NO CHÃO E LARGA A ARMA LONGE (PRECISA PEGAR DE VOLTA)
  // --------------------------------------------------------------------------
  function onPlayerExplosionHit(exPos) {
    const b = B();
    if (!b || !b.player || !b.player.pos || b.player.inCar) return;
    const p = b.player;

    // Empurrão da onda de choque + queda no chão
    let dx = p.pos.x - (exPos ? exPos.x : p.pos.x);
    let dz = p.pos.z - (exPos ? exPos.z : p.pos.z);
    const dLen = Math.hypot(dx, dz) || 1;
    dx /= dLen;
    dz /= dLen;
    if (p.vel) {
      p.vel.x = dx * 7.5;
      p.vel.z = dz * 7.5;
    }
    p.knockTimer = Math.max(p.knockTimer || 0, 1.8);

    // Se estiver segurando uma arma, larga ela longe no chão!
    const bw = window.BrasilWeapons;
    const droppedId = bw && typeof bw.getEquippedId === 'function' ? bw.getEquippedId() : (p.weaponEquippedId || null);
    if (!droppedId || droppedId === 'fists' || droppedId === 'none') return;

    const droppedDef = bw && typeof bw.getEquippedDef === 'function' ? bw.getEquippedDef() : null;
    const droppedName = (droppedDef && droppedDef.name) ? droppedDef.name : droppedId;

    // Desequipa imediatamente (fica de mãos vazias até pegar de volta)
    if (bw.equipWeapon) {
      try { bw.equipWeapon('fists'); } catch (_) {}
    }

    // Cria objeto visual da arma lançada longe + anel brilhante no chão para localizar fácil
    if (b.scene && window.THREE) {
      const grp = new THREE.Group();
      const bodyMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.14, 0.62),
        new THREE.MeshStandardMaterial({ color: 0x22262e, metalness: 0.7, roughness: 0.35 })
      );
      bodyMesh.position.y = 0.08;
      const ringMesh = new THREE.Mesh(
        new THREE.RingGeometry(0.32, 0.48, 20),
        new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
      );
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.y = 0.03;
      grp.add(bodyMesh, ringMesh);

      const startX = p.pos.x + dx * 0.6;
      const startY = p.pos.y + 1.1;
      const startZ = p.pos.z + dz * 0.6;
      grp.position.set(startX, startY, startZ);
      b.scene.add(grp);

      // Arremessa 5.5m a 8.5m longe na direção da onda de choque + leve desvio lateral
      const side = (Math.random() < 0.5 ? -1 : 1) * (0.25 + Math.random() * 0.45);
      const vx = (dx - dz * side) * (7.2 + Math.random() * 2.8);
      const vz = (dz + dx * side) * (7.2 + Math.random() * 2.8);

      st.droppedWeapons.push({
        id: droppedId,
        name: droppedName,
        mesh: grp,
        ring: ringMesh,
        vx,
        vy: 4.8 + Math.random() * 1.4,
        vz,
        grounded: false,
        pickupDelay: 1.4,
        age: 0
      });
    }
    safeToast(`💥 Explosão! Você caiu e largou sua ${droppedName} longe — vá pegar!`, 2800);
  }

  function tickDroppedWeapons(b, dt) {
    if (!st.droppedWeapons.length || !b || !b.player || !b.player.pos) return;
    const p = b.player.pos;
    for (let i = st.droppedWeapons.length - 1; i >= 0; i--) {
      const dw = st.droppedWeapons[i];
      dw.age += dt;
      if (dw.pickupDelay > 0) dw.pickupDelay -= dt;

      if (!dw.grounded) {
        dw.vy -= 18.0 * dt;
        dw.mesh.position.x += dw.vx * dt;
        dw.mesh.position.y += dw.vy * dt;
        dw.mesh.position.z += dw.vz * dt;
        dw.mesh.rotation.x += 5.5 * dt;
        dw.mesh.rotation.y += 4.2 * dt;
        const gy = (typeof b.getGroundHeight === 'function')
          ? b.getGroundHeight(dw.mesh.position.x, dw.mesh.position.z, dw.mesh.position.y)
          : p.y;
        const floorY = (gy !== null && gy !== undefined) ? gy : p.y;
        if (dw.mesh.position.y <= floorY + 0.04) {
          dw.mesh.position.y = floorY + 0.04;
          dw.mesh.rotation.x = 0;
          dw.grounded = true;
        }
      } else if (dw.ring) {
        const pulse = 0.85 + 0.25 * Math.sin(dw.age * 5.0);
        dw.ring.scale.set(pulse, pulse, 1);
      }

      // Coleta automática ao se aproximar da arma caída (< 2.0m)
      if (dw.pickupDelay <= 0 && !b.player.inCar) {
        const dist = Math.hypot(dw.mesh.position.x - p.x, dw.mesh.position.z - p.z);
        if (dist < 2.0) {
          if (dw.mesh.parent) dw.mesh.parent.remove(dw.mesh);
          st.droppedWeapons.splice(i, 1);
          if (window.BrasilWeapons && window.BrasilWeapons.equipWeapon) {
            try { window.BrasilWeapons.equipWeapon(dw.id); } catch (_) {}
          }
          safeToast(`🔫 Você recuperou sua ${dw.name}!`, 1800);
          continue;
        }
      }

      // Limpeza após 180s se o jogador abandonar muito longe
      if (dw.age > 180) {
        if (dw.mesh.parent) dw.mesh.parent.remove(dw.mesh);
        st.droppedWeapons.splice(i, 1);
      }
    }
  }

  function tick(dt) {
    const b = B();
    if (!b || !b.player) return;
    const cdt = Math.min(0.05, Math.max(0.001, dt || 0.016));
    tickAimIntimidation(b, cdt);
    tickPlayerVehicleRealism(b, cdt);
    tickWorldRealism(b, cdt);
    tickDroppedWeapons(b, cdt);
  }

  // Loop leve sincronizado ao requestAnimationFrame com throttle de ~15Hz (66ms) para zero impacto no FPS
  let lastT = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = (now - lastT) * 0.001;
    if (dt < 0.066 && st.droppedWeapons.length === 0) return;
    lastT = now;
    if (dt > 0 && dt < 0.25) {
      try { tick(dt); } catch (_) {}
    }
  }
  requestAnimationFrame(loop);

  function onPlayerDeathOrRespawn() {
    st.witnessNpc = null;
    st.witnessTimer = 0;
    st.witnessCooldown = 8.0;
    if (st.witnessHudEl) st.witnessHudEl.style.display = 'none';
  }

  window.BrasilRealism = {
    tick,
    onDriverKilled,
    onPlayerShot,
    onPlayerExplosionHit,
    onPlayerDeathOrRespawn,
    triggerWitness,
    dispatchEmergency
  };
})();
