(() => {
  'use strict';

  // =========================================================================
  // SISTEMA SINCRONIZADO DE VOOS COMERCIAIS (TAM & GOL) — BRASIL RP
  // - Opera na Pista Principal do Aeroporto Internacional (Shoreside Vale)
  // - Física real de voo: aceleração na pista, rotação (Vr), sustentação,
  //   subida, inclinação coordenada (bank), cruzeiro panorâmico sobre a cidade,
  //   desaparecimento no horizonte, retorno, aproximação ILS, flare e pouso.
  // - Controle de Tráfego Aéreo (ATC) sincronizado: TAM e GOL nunca se
  //   encontram na pista nem colidem no espaço aéreo.
  // =========================================================================

  // Pista 1: Aeroporto Internacional de Liberty City (LC)
  const RUNWAY = {
    y: -7.56,          // Altura exata do asfalto da pista em LC (Shoreside Vale)
    z: -317.5,         // Eixo central da pista principal com luzes
    taxiZ: -338.0,     // Faixa lateral de taxiamento interna
    xStart: -820.0,    // Cabeceira Oeste (09)
    xEnd: -455.0,      // Fim útil da pista antes da cabeceira Leste (27)
    horizonEast: 1180.0,
    horizonWest: -1580.0
  };

  // Pista 2: Pista anexa em LC (Shoreside/LSIA)
  const LSIA_RUNWAY = {
    y: 13.94,
    xStart: 2290.0,    // Cabeceira Sudoeste (06R)
    zStart: -285.0,
    xEnd: 2905.0,      // Cabeceira Nordeste (24L)
    zEnd: 70.0,
    yaw: Math.atan2(2905.0 - 2290.0, 70.0 - (-285.0)) // ~60° (Leste-Sudeste)
  };

  // Pistas Oficiais Mapeadas do Aeroporto Internacional de Los Santos (LSIA — coordenadas exatas GTA V)
  // Pista Principal Norte 12L / 30R (704m de asfalto reto)
  const LS_REAL_RUNWAY = {
    name: 'LSIA 12L/30R',
    y: 13.94,
    xStart: -1660.0,
    zStart: 2965.0,
    xEnd: -1050.0,
    zEnd: 3318.0,
    yaw: Math.atan2(-1050.0 - (-1660.0), 3318.0 - 2965.0) // ~1.0462 rad (eixo exato do asfalto!)
  };
  // Pista Paralela Sul 12R / 30L (704m de asfalto reto junto à costa)
  const LS_RUNWAY_SOUTH = {
    name: 'LSIA 12R/30L',
    y: 13.94,
    xStart: -1730.0,
    zStart: 3085.0,
    xEnd: -1120.0,
    zEnd: 3438.0,
    yaw: Math.atan2(-1120.0 - (-1730.0), 3438.0 - 3085.0)
  };
  const LS_AIR_OFFSET_X = 4395;
  const LS_AIR_OFFSET_Z = -1280;
  function getActiveLsRealRunway() {
    if (_activeMapMode === 'ls') return LS_REAL_RUNWAY;
    return {
      y: LS_REAL_RUNWAY.y,
      xStart: LS_REAL_RUNWAY.xStart + LS_AIR_OFFSET_X,
      zStart: LS_REAL_RUNWAY.zStart + LS_AIR_OFFSET_Z,
      xEnd: LS_REAL_RUNWAY.xEnd + LS_AIR_OFFSET_X,
      zEnd: LS_REAL_RUNWAY.zEnd + LS_AIR_OFFSET_Z,
      yaw: LS_REAL_RUNWAY.yaw
    };
  }
  let _activeMapMode = 'lc';

  // Escala realista (modelo bruto ~14.2m -> ~32m de comprimento / ~31m de envergadura)
  const PLANE_SCALE = 2.25;
  // Altura da barriga/rodas após rotação (+90° em X): Z_max bruto = 1.30 * 2.25 = 2.925m
  const WHEEL_OFFSET_Y = 2.92;

  const GRAVITY = 9.81;
  const V_ROTATE = 52.0;   // Velocidade de rotação para decolagem (unidades/s)
  const V_CRUISE = 88.0;   // Velocidade de cruzeiro sobre a cidade
  const V_APPROACH = 48.0; // Velocidade de aproximação final

  let _scene = null;
  let _loader = null;
  let _getGroundHeight = null;
  let _spawnSmoke = null;
  let _initialized = false;
  let _loadingStarted = false;
  let _simTime = 0;

  const planes = [];
  let runwayOwner = null; // ID do avião com autorização exclusiva de pista ('TAM' | 'GOL' | null)

  function createNavLights(parentGroup) {
    const lights = { strobe: null, timer: 0 };

    const makeBeacon = (colorHex, x, y, z, size) => {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        fog: false,
        transparent: true,
        opacity: 0.95
      });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(size, 6, 6), mat);
      mesh.position.set(x, y, z);
      parentGroup.add(mesh);
      return mesh;
    };

    // Luz vermelha asa esquerda (+X no sistema do grupo com nariz em +Z), verde asa direita (-X)
    // Envergadura ~15.5m para cada lado (6.94 * 2.25)
    makeBeacon(0xff1744, 15.4, 0.4, -1.2, 0.42);
    makeBeacon(0x00e676, -15.4, 0.4, -1.2, 0.42);
    // Farol de pouso/decolagem no nariz
    makeBeacon(0xfff8e1, 0, -1.1, 15.2, 0.48);
    // Estrobo branco anticolisão no topo da cauda
    lights.strobe = makeBeacon(0xffffff, 0, 7.6, -14.8, 0.52);

    return lights;
  }

  function setupPlaneModel(gltf, id, label) {
    const root = new THREE.Group();
    root.name = 'CommercialPlane_' + id;

    const model = gltf.scene;
    // Os nós internos do GLB já trazem matrizes convertendo para Y-up (+Y = cima, -Z = nariz, ±X = asas).
    // Girando apenas 180° em Y, o nariz aponta exatamente para +Z (e +Y permanece para cima).
    model.rotation.set(0, Math.PI, 0);
    model.scale.setScalar(PLANE_SCALE);

    // Remove objetos de cena extras do Sketchfab (bola gigante "Esfera UV" e plano de chão "Plano")
    const toRemove = [];
    const gearSystem = {
      frontNodes: [],
      mainNodes: [],
      coverNodes: []
    };

    model.traverse((o) => {
      const nm = (o.name || '').toLowerCase();
      if (nm.includes('esfera') || nm.includes('sphere') || nm.includes('plano')) {
        toRemove.push(o);
        return;
      }
      if (o.isMesh) {
        o.castShadow = false;
        o.receiveShadow = false;
        o.frustumCulled = true;
      }
      if (o.name) {
        if (o.name.startsWith('LandingGearFront')) {
          gearSystem.frontNodes.push(o);
        } else if (o.name.startsWith('MainLandingGearRight')) {
          gearSystem.mainNodes.push(o);
        } else if (o.name.startsWith('LGCover') || o.name.startsWith('CoversMainLandingGear') || o.name.startsWith('MLGCover')) {
          gearSystem.coverNodes.push(o);
        }
      }
    });
    toRemove.forEach((o) => {
      o.visible = false;
      if (o.parent) o.parent.remove(o);
    });

    root.add(model);
    const navLights = createNavLights(root);
    const mixer = null;

    root.visible = false;
    _scene.add(root);

    return {
      id,
      label,
      group: root,
      mixer,
      navLights,
      gearSystem,
      gearDeploy: 1.0,
      targetGear: 1.0,
      smokeTrailTimer: 0,
      pos: new THREE.Vector3(RUNWAY.xStart, RUNWAY.y + WHEEL_OFFSET_Y, RUNWAY.z),
      prevPos: new THREE.Vector3(RUNWAY.xStart, RUNWAY.y + WHEEL_OFFSET_Y, RUNWAY.z),
      vel: new THREE.Vector3(0, 0, 0),
      speed: 0,
      throttle: 0,
      pitch: 0,
      roll: 0,
      yaw: Math.PI / 2, // +X (rumo Leste)
      state: 'PARKED_READY',
      stateTime: 0,
      waitTimer: 0,
      touchdownDone: false,
      routeIdx: 0
    };
  }

  // Pontos panorâmicos altos sobre Liberty City (sempre acima de TODOS os prédios!)
  const DEPARTURE_WAYPOINTS = [
    { x: -160, y: 175, z: -260 },
    { x: 260, y: 205, z: -310 },
    { x: 760, y: 215, z: -200 },
    { x: 960, y: 210, z: 60 }
  ];

  // Pontos panorâmicos altos de retorno pelo céu de Liberty City (Leste -> Oeste -> aproximação Aeroporto LC)
  const RETURN_WAYPOINTS = [
    { x: 780, y: 205, z: 160 },
    { x: 320, y: 200, z: 85 },
    { x: -160, y: 190, z: 10 },
    { x: -720, y: 155, z: -130 },
    { x: -1220, y: 95, z: -260 },
    { x: -1360, y: 68, z: -317.5 }
  ];

  function resetToApproach(p) {
    p.state = 'RETURN_CITY';
    p.stateTime = 0;
    p.routeIdx = 0;
    p.touchdownDone = false;
    p.gearDeploy = 0.0;
    p.targetGear = 0.0;
    p.pos.set(780.0, 205.0, 160.0);
    p.prevPos.copy(p.pos);
    p.speed = V_CRUISE;
    p.yaw = Math.atan2(320.0 - 780.0, 85.0 - 160.0);
    p.pitch = 0.0;
    p.roll = 0;
    p.throttle = 0.84;
    p.group.visible = true;
  }

  function resetToRunwayStart(p) {
    p.state = 'HOLDING_SHORT';
    p.stateTime = 0;
    p.touchdownDone = false;
    p.gearDeploy = 1.0;
    p.targetGear = 1.0;
    p.pos.set(RUNWAY.xStart, RUNWAY.y + WHEEL_OFFSET_Y, RUNWAY.z);
    p.prevPos.copy(p.pos);
    p.speed = 0;
    p.yaw = Math.PI / 2;
    p.pitch = 0;
    p.roll = 0;
    p.throttle = 0.12;
    p.group.visible = true;
  }

  function getOtherPlane(p) {
    for (let i = 0; i < planes.length; i++) {
      if (planes[i].id !== p.id) return planes[i];
    }
    return null;
  }

  function isRunwayClearFor(p) {
    if (runwayOwner && runwayOwner !== p.id) return false;
    const other = getOtherPlane(p);
    if (!other) return true;
    // Garante separação segura perto da pista (nunca se encontram na pista, taxi ou cabeceira)
    if (
      other.state === 'TAKEOFF_ROLL' ||
      other.state === 'LANDING_ROLL' ||
      other.state === 'FLARE_TOUCHDOWN' ||
      other.state === 'TAXI_RETURN' ||
      (other.state === 'HOLDING_SHORT' && p.state === 'APPROACH_HIGH')
    ) {
      return false;
    }
    if (other.state === 'CLIMB_OUT' && other.pos.x < -300) return false;
    if (other.state === 'APPROACH_FINAL' && other.pos.x > -1280) return false;
    const d3 = Math.hypot(p.pos.x - other.pos.x, p.pos.y - other.pos.y, p.pos.z - other.pos.z);
    if (d3 < 140) return false;
    return true;
  }

  function getRunwaySurfaceY(x, z) {
    if (_getGroundHeight) {
      const h = _getGroundHeight(x, z);
      if (typeof h === 'number' && Number.isFinite(h) && h > -11.0 && h < -5.5) {
        return h;
      }
    }
    return RUNWAY.y;
  }

  function lerpAngle(a, b, t) {
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return a + d * Math.min(1, t);
  }

  function updatePlanePhysics(p, dt) {
    p.stateTime += dt;
    p.prevPos.copy(p.pos);
    const other = getOtherPlane(p);

    // Atualiza luz estroboscópica (pisca 2x a cada 1.4s como aeronave real)
    if (p.navLights && p.navLights.strobe) {
      p.navLights.timer = (p.navLights.timer + dt) % 1.4;
      const flash = (p.navLights.timer < 0.08) || (p.navLights.timer > 0.18 && p.navLights.timer < 0.26);
      p.navLights.strobe.visible = flash;
    }

    if (p.mixer) {
      p.mixer.update(dt * (0.4 + p.throttle * 1.4));
    }

    // Animação suave de recolher / abaixar o trem de pouso (1 = baixado, 0 = guardado)
    if (p.gearDeploy !== p.targetGear) {
      const rate = 0.30; // ~3.3s para ciclo completo
      if (p.gearDeploy < p.targetGear) p.gearDeploy = Math.min(p.targetGear, p.gearDeploy + rate * dt);
      else p.gearDeploy = Math.max(p.targetGear, p.gearDeploy - rate * dt);
    }
    updateLandingGearNodes(p);

    switch (p.state) {
      case 'HOLDING_SHORT': {
        // Aguarda liberação da Torre de Controle na cabeceira Oeste
        p.speed = 0;
        p.throttle = 0.15;
        p.pitch = 0;
        p.roll = 0;
        p.yaw = Math.PI / 2;
        p.pos.set(RUNWAY.xStart, getRunwaySurfaceY(RUNWAY.xStart, RUNWAY.z) + WHEEL_OFFSET_Y, RUNWAY.z);
        if ((p.stateTime > 3.5 && isRunwayClearFor(p)) || p.stateTime > 16.0) {
          runwayOwner = p.id;
          p.state = 'TAKEOFF_ROLL';
          p.stateTime = 0;
          p.routeIdx = 0;
        }
        break;
      }

      case 'TAKEOFF_ROLL': {
        // Física real de corrida de decolagem: empuxo - arrasto aerodinâmico - atrito de rolagem
        p.throttle = 1.0;
        const thrustAccel = 7.4;
        const aeroDrag = 0.00052 * p.speed * p.speed;
        const rollingFric = 0.25;
        p.speed = Math.min(V_ROTATE + 12, p.speed + Math.max(1.5, thrustAccel - aeroDrag - rollingFric) * dt);

        p.pos.x += Math.sin(p.yaw) * p.speed * dt;
        p.pos.z += Math.cos(p.yaw) * p.speed * dt;

        const groundY = getRunwaySurfaceY(p.pos.x, p.pos.z) + WHEEL_OFFSET_Y;

        if (p.speed >= V_ROTATE) {
          // Rotação do nariz (Rotate!) e sustentação vencendo o peso
          const liftRatio = Math.min(1.35, (p.speed * p.speed) / (V_ROTATE * V_ROTATE));
          p.pitch = Math.min(0.22, p.pitch + 0.16 * dt);
          const climbRate = (liftRatio - 0.96) * GRAVITY * 1.15;
          p.pos.y = Math.max(groundY, p.pos.y + climbRate * dt);
          if (p.pos.y > groundY + 1.8) {
            p.state = 'CLIMB_OUT';
            p.stateTime = 0;
          }
        } else {
          p.pitch = 0;
          p.pos.y = groundY;
        }
        p.roll = 0;
        break;
      }

      case 'CLIMB_OUT': {
        // Libera a pista assim que estiver em voo seguro sobre a cabeceira Leste
        if (runwayOwner === p.id && p.pos.x > -340) {
          runwayOwner = null;
        }
        // Recolhe o trem de pouso logo após ganhar altura segura na decolagem
        if (p.pos.y > RUNWAY.y + WHEEL_OFFSET_Y + 6.5) {
          p.targetGear = 0.0;
        }
        p.throttle = 0.92;
        const wp = DEPARTURE_WAYPOINTS[p.routeIdx] || DEPARTURE_WAYPOINTS[DEPARTURE_WAYPOINTS.length - 1];
        const dx = wp.x - p.pos.x;
        const dy = wp.y - p.pos.y;
        const dz = wp.z - p.pos.z;
        const horizDist = Math.hypot(dx, dz);

        const targetSpeed = p.routeIdx === 0 ? 74.0 : V_CRUISE;
        p.speed += (targetSpeed - p.speed) * Math.min(1, dt * 0.75);

        const desiredYaw = Math.atan2(dx, dz);
        const prevYaw = p.yaw;
        p.yaw = lerpAngle(p.yaw, desiredYaw, dt * 0.65);

        // Inclinação coordenada das asas (bank) proporcional à curva
        let yawRate = (p.yaw - prevYaw) / Math.max(0.001, dt);
        while (yawRate > Math.PI) yawRate -= Math.PI * 2;
        while (yawRate < -Math.PI) yawRate += Math.PI * 2;
        const targetRoll = Math.max(-0.42, Math.min(0.42, -Math.atan((p.speed * yawRate) / (GRAVITY * 1.8))));
        p.roll += (targetRoll - p.roll) * Math.min(1, dt * 2.5);

        const desiredPitch = Math.max(-0.06, Math.min(0.30, Math.atan2(dy, Math.max(10, horizDist))));
        p.pitch += (desiredPitch - p.pitch) * Math.min(1, dt * 2.4);

        const cosP = Math.cos(p.pitch);
        p.pos.x += Math.sin(p.yaw) * cosP * p.speed * dt;
        p.pos.z += Math.cos(p.yaw) * cosP * p.speed * dt;
        p.pos.y += Math.sin(p.pitch) * p.speed * dt;

        if (horizDist < 75) {
          if (p.routeIdx < DEPARTURE_WAYPOINTS.length - 1) {
            p.routeIdx++;
          } else {
            // Completa a volta panorâmica sobre Liberty City e retorna para pousar no Aeroporto de LC!
            p.state = 'RETURN_CITY';
            p.stateTime = 0;
            p.routeIdx = 0;
          }
        }
        break;
      }

      case 'LSIA_APPROACH': {
        // Alinha e desce suavemente até a cabeceira da pista principal do LSIA (Y=13.94)
        p.targetGear = 1.0;
        p.throttle = 0.44;
        const aimX = LSIA_RUNWAY.xStart + 42.0;
        const aimZ = LSIA_RUNWAY.zStart + 24.0;
        const aimY = LSIA_RUNWAY.y + WHEEL_OFFSET_Y + 0.5;
        const dx = aimX - p.pos.x;
        const dy = aimY - p.pos.y;
        const dz = aimZ - p.pos.z;
        const dist = Math.hypot(dx, dz);

        p.speed += (V_APPROACH - p.speed) * Math.min(1, dt * 1.1);
        p.yaw = lerpAngle(p.yaw, Math.atan2(dx, dz), dt * 2.2);
        p.roll += (0 - p.roll) * Math.min(1, dt * 3.0);
        const desiredPitch = Math.max(-0.14, Math.min(0.04, Math.atan2(dy, Math.max(10, dist))));
        p.pitch += (desiredPitch - p.pitch) * Math.min(1, dt * 2.4);

        const cosP = Math.cos(p.pitch);
        p.pos.x += Math.sin(p.yaw) * cosP * p.speed * dt;
        p.pos.z += Math.cos(p.yaw) * cosP * p.speed * dt;
        p.pos.y += Math.sin(p.pitch) * p.speed * dt;

        const groundY = LSIA_RUNWAY.y + WHEEL_OFFSET_Y;
        if (p.pos.y <= groundY + 0.35 || dist < 30.0) {
          p.pos.y = groundY;
          if (!p.touchdownDone) {
            p.touchdownDone = true;
            p.smokeTrailTimer = 1.3;
            if (_spawnSmoke) {
              const sy = LSIA_RUNWAY.y + 0.28;
              for (let k = 0; k < 6; k++) {
                _spawnSmoke(p.pos.x + (Math.random() - 0.5) * 2.0, sy, p.pos.z + (Math.random() - 0.5) * 2.0, 2.4);
              }
            }
            if (window.BrasilAudio && window.BrasilAudio.playAirplaneTouchdown) {
              window.BrasilAudio.playAirplaneTouchdown(p.pos.x, p.pos.y, p.pos.z);
            }
          }
          p.state = 'LSIA_LANDING_ROLL';
          p.stateTime = 0;
        }
        break;
      }

      case 'LSIA_LANDING_ROLL': {
        // Rola e freia com reverso ao longo da pista principal do LSIA
        p.targetGear = 1.0;
        p.throttle = p.speed > 16 ? 0.60 : 0.18;
        p.pitch += (0 - p.pitch) * Math.min(1, dt * 4.0);
        p.roll = 0;
        p.yaw = LSIA_RUNWAY.yaw;
        p.speed = Math.max(10.0, p.speed - 6.8 * dt);
        p.pos.x += Math.sin(p.yaw) * p.speed * dt;
        p.pos.z += Math.cos(p.yaw) * p.speed * dt;
        p.pos.y = LSIA_RUNWAY.y + WHEEL_OFFSET_Y;

        if (p.smokeTrailTimer > 0 && _spawnSmoke) {
          p.smokeTrailTimer -= dt;
          if (Math.random() < 0.6) _spawnSmoke(p.pos.x, LSIA_RUNWAY.y + 0.25, p.pos.z, 1.8);
        }

        const distToEnd = Math.hypot(LSIA_RUNWAY.xEnd - p.pos.x, LSIA_RUNWAY.zEnd - p.pos.z);
        if (distToEnd < 40.0 || p.stateTime > 12.0) {
          // Prepara retorno: alinha na pista do LSIA rumo a LC!
          p.state = 'LSIA_TAKEOFF_ROLL';
          p.stateTime = 0;
          p.touchdownDone = false;
          p.yaw = LSIA_RUNWAY.yaw + Math.PI; // Volta no sentido oposto da pista do LSIA rumo a LC!
        }
        break;
      }

      case 'LSIA_TAKEOFF_ROLL': {
        // Decola da pista do LSIA de volta para Liberty City (LC)!
        p.targetGear = 1.0;
        p.throttle = 1.0;
        p.speed = Math.min(V_ROTATE + 14, p.speed + 7.2 * dt);
        p.pos.x += Math.sin(p.yaw) * p.speed * dt;
        p.pos.z += Math.cos(p.yaw) * p.speed * dt;
        const groundY = LSIA_RUNWAY.y + WHEEL_OFFSET_Y;
        if (p.speed >= V_ROTATE) {
          p.pitch = Math.min(0.24, p.pitch + 0.18 * dt);
          p.pos.y = Math.max(groundY, p.pos.y + 11.5 * dt);
          if (p.pos.y > groundY + 4.5) {
            p.targetGear = 0.0;
            p.state = 'RETURN_CITY';
            p.stateTime = 0;
            p.routeIdx = 0;
          }
        } else {
          p.pitch = 0;
          p.pos.y = groundY;
        }
        p.roll = 0;
        break;
      }

      case 'HORIZON_AWAY': {
        // Sobe suavemente e some no horizonte Leste antes de retornar pelo Oeste
        p.throttle = 0.85;
        p.roll += (0 - p.roll) * Math.min(1, dt * 2.0);
        p.pitch += (0.08 - p.pitch) * Math.min(1, dt * 1.5);
        const cosP = Math.cos(p.pitch);
        p.pos.x += Math.sin(p.yaw) * cosP * p.speed * dt;
        p.pos.z += Math.cos(p.yaw) * cosP * p.speed * dt;
        p.pos.y += Math.sin(p.pitch) * p.speed * dt;

        if (p.pos.x > RUNWAY.horizonEast + 220 || p.stateTime > 12) {
          p.group.visible = false;
          p.state = 'OFFSCREEN_CRUISE';
          p.stateTime = 0;
        }
        break;
      }

      case 'OFFSCREEN_CRUISE': {
        // Aguarda intervalo sincronizado para retornar do horizonte Leste cruzando a cidade de volta
        p.throttle = 0.0;
        const canEnterApproach = p.stateTime > 3.5 && (!other || (other.state !== 'RETURN_CITY' && other.state !== 'APPROACH_HIGH' && other.state !== 'APPROACH_FINAL'));
        if (canEnterApproach) {
          if (_activeMapMode === 'ls') {
            resetToLsCycle(p, true);
          } else {
            resetToApproach(p);
          }
        }
        break;
      }

      case 'LS_MAP_APPROACH': {
        // Aproxima e pousa na pista do Aeroporto de Los Santos antes de iniciar voo para LC
        const lsRw = getActiveLsRealRunway();
        p.throttle = 0.45;
        p.targetGear = 1.0;
        const dx = lsRw.xStart - p.pos.x;
        const dz = lsRw.zStart - p.pos.z;
        const dist = Math.hypot(dx, dz);
        p.yaw = lerpAngle(p.yaw, Math.atan2(dx, dz), dt * 3.0);
        p.roll = 0;
        p.speed = Math.max(V_APPROACH, p.speed - 8.0 * dt);
        const groundY = lsRw.y + WHEEL_OFFSET_Y;
        const targetY = groundY + Math.max(0, dist * 0.10);
        p.pos.y += (targetY - p.pos.y) * Math.min(1, dt * 3.2);
        p.pitch = Math.max(-0.08, Math.min(0.04, (targetY - p.pos.y) * 0.018));
        const sinY = Math.sin(p.yaw), cosY = Math.cos(p.yaw);
        p.pos.x += sinY * p.speed * dt;
        p.pos.z += cosY * p.speed * dt;
        if (dist < 28.0 || p.pos.y <= groundY + 1.2) {
          p.pos.y = groundY;
          p.pitch = 0;
          p.state = 'LS_MAP_ROLL';
          p.stateTime = 0;
          p.smokeTrailTimer = 1.6;
        }
        break;
      }

      case 'LS_MAP_ROLL': {
        // Rola na pista de Los Santos desacelerando e alinha para decolagem rumo a LC
        const lsRw = getActiveLsRealRunway();
        p.throttle = 0.35;
        p.targetGear = 1.0;
        p.pitch = 0;
        p.roll = 0;
        p.yaw = lerpAngle(p.yaw, lsRw.yaw, dt * 3.0);
        p.speed = Math.max(20.0, p.speed - 9.0 * dt);
        p.pos.x += Math.sin(p.yaw) * p.speed * dt;
        p.pos.z += Math.cos(p.yaw) * p.speed * dt;
        p.pos.y = lsRw.y + WHEEL_OFFSET_Y;
        if (p.smokeTrailTimer > 0 && _spawnSmoke) {
          p.smokeTrailTimer -= dt;
          if (Math.random() < 0.5) _spawnSmoke(p.pos.x, lsRw.y + 0.25, p.pos.z, 1.5);
        }
        if (p.stateTime > 2.2) {
          p.state = 'LS_MAP_TAKEOFF';
          p.stateTime = 0;
        }
        break;
      }

      case 'LS_MAP_TAKEOFF': {
        // Decola da pista do LSIA em Los Santos subindo suavemente para o circuito panorâmico da cidade
        const lsRw = getActiveLsRealRunway();
        p.throttle = 1.0;
        p.targetGear = 1.0;
        p.roll = 0;
        p.yaw = lerpAngle(p.yaw, lsRw.yaw, dt * 3.5);
        p.speed = Math.min(V_CRUISE, p.speed + 18.0 * dt);
        const groundY = lsRw.y + WHEEL_OFFSET_Y;
        if (p.speed >= V_ROTATE) {
          p.pitch = Math.min(0.22, p.pitch + 0.15 * dt);
          p.targetGear = 0.0;
          p.pos.y = Math.max(groundY, p.pos.y + Math.sin(p.pitch) * p.speed * dt);
        } else {
          p.pitch = 0;
          p.pos.y = groundY;
        }
        const cosP = Math.cos(p.pitch);
        p.pos.x += Math.sin(p.yaw) * cosP * p.speed * dt;
        p.pos.z += Math.cos(p.yaw) * cosP * p.speed * dt;
        if (p.pos.y > groundY + 26.0 && p.stateTime > 4.2) {
          if (_activeMapMode === 'lc') {
            p.state = 'RETURN_CITY';
            p.stateTime = 0;
            p.routeIdx = 0;
          } else {
            p.state = 'LS_MAP_CRUISE_TO_LC';
            p.stateTime = 0;
            p.routeIdx = 0;
          }
        }
        break;
      }

      case 'LS_MAP_CRUISE_TO_LC': {
        // Circuito panorâmico alto sobre Los Santos (sempre acima da Maze Bank e de todos os prédios!)
        const lsTour = [
          { x: -320, y: 185, z: 2350 },   // Subida saindo do LSIA
          { x: 140, y: 235, z: 1520 },    // Passagem alta sobre Strawberry / Casa do Franklin
          { x: 40, y: 285, z: 620 },      // Sobrevoo alto acima de Downtown / Maze Bank
          { x: -540, y: 255, z: 180 },    // Curva alta sobre Vinewood / Rockford Hills
          { x: -1320, y: 195, z: 1150 },  // Costa de Del Perro / Praia
          { x: -1950, y: 95, z: 2200 },   // Alinhamento ILS sobre o mar para cabeceira do LSIA
          { x: LS_REAL_RUNWAY.xStart - Math.sin(LS_REAL_RUNWAY.yaw) * 440, y: LS_REAL_RUNWAY.y + WHEEL_OFFSET_Y + 48, z: LS_REAL_RUNWAY.zStart - Math.cos(LS_REAL_RUNWAY.yaw) * 440 }
        ];
        p.throttle = 0.85;
        p.targetGear = (p.routeIdx >= lsTour.length - 1) ? 1.0 : 0.0;
        const wp = lsTour[p.routeIdx] || lsTour[lsTour.length - 1];
        const dx = wp.x - p.pos.x;
        const dy = wp.y - p.pos.y;
        const dz = wp.z - p.pos.z;
        const distH = Math.hypot(dx, dz);
        const wantYaw = Math.atan2(dx, dz);
        let dYaw = wantYaw - p.yaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        const turnRate = Math.max(-0.55, Math.min(0.55, dYaw * 1.4));
        p.yaw += turnRate * dt;
        const targetRoll = Math.max(-0.42, Math.min(0.42, -turnRate * 0.85));
        p.roll += (targetRoll - p.roll) * Math.min(1, dt * 2.5);
        const targetPitch = Math.max(-0.14, Math.min(0.18, Math.atan2(dy, Math.max(40, distH))));
        p.pitch += (targetPitch - p.pitch) * Math.min(1, dt * 2.2);
        const wantSpd = p.routeIdx >= lsTour.length - 1 ? 66.0 : V_CRUISE;
        p.speed += (wantSpd - p.speed) * Math.min(1, dt * 1.5);
        const cosP = Math.cos(p.pitch);
        p.pos.x += Math.sin(p.yaw) * cosP * p.speed * dt;
        p.pos.z += Math.cos(p.yaw) * cosP * p.speed * dt;
        p.pos.y += Math.sin(p.pitch) * p.speed * dt;
        if (distH < 130.0) {
          p.routeIdx++;
          if (p.routeIdx >= lsTour.length) {
            p.state = 'LS_MAP_APPROACH';
            p.stateTime = 0;
            p.routeIdx = 0;
          }
        }
        break;
      }

      case 'RETURN_CITY': {
        // Sobrevoa a cidade de volta (Leste -> Oeste) em corredor paralelo alto até alinhar na curva sobre o mar
        p.throttle = 0.74;
        const wp = RETURN_WAYPOINTS[p.routeIdx] || RETURN_WAYPOINTS[RETURN_WAYPOINTS.length - 1];
        const dx = wp.x - p.pos.x;
        const dy = wp.y - p.pos.y;
        const dz = wp.z - p.pos.z;
        const horizDist = Math.hypot(dx, dz);

        if (p.pos.x < -900) p.targetGear = 1.0; // Começa a baixar o trem de pouso na curva sobre o mar

        const targetSpeed = p.routeIdx >= 3 ? 60.0 : V_CRUISE;
        p.speed += (targetSpeed - p.speed) * Math.min(1, dt * 0.75);

        const desiredYaw = Math.atan2(dx, dz);
        const prevYaw = p.yaw;
        p.yaw = lerpAngle(p.yaw, desiredYaw, dt * 0.9);

        let yawRate = (p.yaw - prevYaw) / Math.max(0.001, dt);
        while (yawRate > Math.PI) yawRate -= Math.PI * 2;
        while (yawRate < -Math.PI) yawRate += Math.PI * 2;
        const targetRoll = Math.max(-0.42, Math.min(0.42, -Math.atan((p.speed * yawRate) / (GRAVITY * 1.8))));
        p.roll += (targetRoll - p.roll) * Math.min(1, dt * 2.5);

        const desiredPitch = Math.max(-0.16, Math.min(0.05, Math.atan2(dy, Math.max(15, horizDist))));
        p.pitch += (desiredPitch - p.pitch) * Math.min(1, dt * 2.0);

        const cosP = Math.cos(p.pitch);
        p.pos.x += Math.sin(p.yaw) * cosP * p.speed * dt;
        p.pos.z += Math.cos(p.yaw) * cosP * p.speed * dt;
        p.pos.y += Math.sin(p.pitch) * p.speed * dt;

        if (horizDist < 58) {
          if (p.routeIdx < RETURN_WAYPOINTS.length - 1) {
            p.routeIdx++;
          } else {
            p.state = 'APPROACH_HIGH';
            p.stateTime = 0;
          }
        }
        break;
      }

      case 'APPROACH_HIGH': {
        // Vem do horizonte Oeste sobre o mar aberto alinhado com Z=-322, bem acima de qualquer obstáculo
        if (p.pos.x > -1420.0) {
          p.targetGear = 1.0; // Abaixa o trem de pouso na aproximação
        }
        p.throttle = 0.52;
        const targetX = -1140.0;
        const targetY = 55.0;
        const dx = targetX - p.pos.x;
        const dy = targetY - p.pos.y;
        const dz = RUNWAY.z - p.pos.z;
        const dist = Math.hypot(dx, dz);

        p.speed += (56.0 - p.speed) * Math.min(1, dt * 0.7);
        p.yaw = lerpAngle(p.yaw, Math.atan2(dx, dz), dt * 1.5);
        p.roll += (0 - p.roll) * Math.min(1, dt * 2.0);
        const desiredPitch = Math.max(-0.14, Math.min(0.02, Math.atan2(dy, Math.max(20, dist))));
        p.pitch += (desiredPitch - p.pitch) * Math.min(1, dt * 2.0);

        const cosP = Math.cos(p.pitch);
        p.pos.x += Math.sin(p.yaw) * cosP * p.speed * dt;
        p.pos.z += Math.cos(p.yaw) * cosP * p.speed * dt;
        p.pos.y += Math.sin(p.pitch) * p.speed * dt;

        if (p.pos.x >= targetX) {
          // Se a pista ainda estiver ocupada pelo outro avião, faz arremetida / espera em órbita alta!
          if (!isRunwayClearFor(p)) {
            p.state = 'GO_AROUND';
            p.stateTime = 0;
          } else {
            runwayOwner = p.id;
            p.state = 'APPROACH_FINAL';
            p.stateTime = 0;
          }
        }
        break;
      }

      case 'GO_AROUND': {
        // Arremetida realista caso a pista esteja ocupada (recolhe trem de pouso e sobe)
        p.targetGear = 0.0;
        p.throttle = 0.95;
        p.speed += (72.0 - p.speed) * Math.min(1, dt * 0.8);
        p.pitch += (0.14 - p.pitch) * Math.min(1, dt * 1.5);
        p.roll += (-0.18 - p.roll) * Math.min(1, dt * 1.5);
        p.yaw += 0.14 * dt;
        const cosP = Math.cos(p.pitch);
        p.pos.x += Math.sin(p.yaw) * cosP * p.speed * dt;
        p.pos.z += Math.cos(p.yaw) * cosP * p.speed * dt;
        p.pos.y += Math.sin(p.pitch) * p.speed * dt;
        if (p.stateTime > 8.0) {
          p.group.visible = false;
          p.state = 'OFFSCREEN_CRUISE';
          p.stateTime = 0;
        }
        break;
      }

      case 'APPROACH_FINAL': {
        // Rampa final até a cabeceira Oeste (X = -810, Y = -7.56 + WHEEL_OFFSET_Y)
        p.throttle = 0.44;
        const aimX = RUNWAY.xStart + 38.0;
        const aimY = RUNWAY.y + WHEEL_OFFSET_Y + 0.6;
        const dx = aimX - p.pos.x;
        const dy = aimY - p.pos.y;
        const dz = RUNWAY.z - p.pos.z;
        const dist = Math.hypot(dx, dz);

        p.speed += (V_APPROACH - p.speed) * Math.min(1, dt * 1.0);
        p.yaw = lerpAngle(p.yaw, Math.atan2(dx, dz), dt * 2.2);
        p.roll += (0 - p.roll) * Math.min(1, dt * 3.0);

        const desiredPitch = Math.max(-0.12, Math.min(0.02, Math.atan2(dy, Math.max(10, dist))));
        p.pitch += (desiredPitch - p.pitch) * Math.min(1, dt * 2.4);

        const cosP = Math.cos(p.pitch);
        p.pos.x += Math.sin(p.yaw) * cosP * p.speed * dt;
        p.pos.z += Math.cos(p.yaw) * cosP * p.speed * dt;
        p.pos.y += Math.sin(p.pitch) * p.speed * dt;

        if (p.pos.x >= RUNWAY.xStart - 25.0 || p.pos.y <= aimY + 3.0) {
          p.state = 'FLARE_TOUCHDOWN';
          p.stateTime = 0;
        }
        break;
      }

      case 'FLARE_TOUCHDOWN': {
        // Flare: ergue o nariz suavemente antes do toque das rodas traseiras
        p.throttle = 0.25;
        p.speed += ((V_APPROACH - 5) - p.speed) * Math.min(1, dt * 0.8);
        p.yaw = lerpAngle(p.yaw, Math.PI / 2, dt * 3.0);
        p.pitch += (0.065 - p.pitch) * Math.min(1, dt * 3.5);
        p.roll += (0 - p.roll) * Math.min(1, dt * 4.0);

        p.pos.x += Math.sin(p.yaw) * p.speed * dt;
        p.pos.z += (RUNWAY.z - p.pos.z) * Math.min(1, dt * 2.5);
        p.pos.y -= 2.2 * dt;

        const groundY = getRunwaySurfaceY(p.pos.x, p.pos.z) + WHEEL_OFFSET_Y;
        if (p.pos.y <= groundY) {
          p.pos.y = groundY;
          if (!p.touchdownDone) {
            p.touchdownDone = true;
            p.smokeTrailTimer = 1.35;
            if (_spawnSmoke) {
              const sy = p.pos.y - WHEEL_OFFSET_Y + 0.28;
              for (let k = 0; k < 6; k++) {
                const ox = (Math.random() - 0.5) * 1.6;
                _spawnSmoke(p.pos.x - 1.5 + ox, sy, p.pos.z - 2.1, 2.4);
                _spawnSmoke(p.pos.x - 1.5 + ox, sy, p.pos.z + 2.1, 2.4);
              }
            }
            if (window.BrasilAudio && window.BrasilAudio.playAirplaneTouchdown) {
              window.BrasilAudio.playAirplaneTouchdown(p.pos.x, p.pos.y, p.pos.z);
            }
          }
          p.state = 'LANDING_ROLL';
          p.stateTime = 0;
        }
        break;
      }

      case 'LANDING_ROLL': {
        // Desaceleração com reverso e freios até o fim da pista
        p.targetGear = 1.0;
        p.throttle = p.speed > 14 ? 0.62 : 0.18;
        p.pitch += (0 - p.pitch) * Math.min(1, dt * 4.0);
        p.roll = 0;
        p.yaw = Math.PI / 2;
        const brakeDecel = p.speed > 18 ? 7.8 : 4.6;
        p.speed = Math.max(8.0, p.speed - brakeDecel * dt);

        p.pos.x += p.speed * dt;
        p.pos.z += (RUNWAY.z - p.pos.z) * Math.min(1, dt * 3.0);
        p.pos.y = getRunwaySurfaceY(p.pos.x, p.pos.z) + WHEEL_OFFSET_Y;

        if (p.smokeTrailTimer > 0 && _spawnSmoke) {
          p.smokeTrailTimer -= dt;
          if (Math.random() < 0.65) {
            const sy = p.pos.y - WHEEL_OFFSET_Y + 0.25;
            _spawnSmoke(p.pos.x - 1.8, sy, p.pos.z - 2.1, 1.8);
            _spawnSmoke(p.pos.x - 1.8, sy, p.pos.z + 2.1, 1.8);
          }
        }

        if (p.pos.x >= RUNWAY.xEnd - 15.0 || p.stateTime > 12.0) {
          if (runwayOwner === p.id) runwayOwner = null;
          p.state = 'TAXI_RETURN';
          p.stateTime = 0;
        }
        break;
      }

      case 'TAXI_RETURN': {
        // Sai pela pista lateral de taxiamento (Z=-343) voltando para a cabeceira Oeste sem bloquear a pista ativa!
        p.throttle = 0.16;
        p.pitch = 0;
        p.roll = 0;
        const targetZ = p.pos.x > RUNWAY.xStart + 35 ? RUNWAY.taxiZ : RUNWAY.z;
        const targetX = RUNWAY.xStart;
        const dx = targetX - p.pos.x;
        const dz = targetZ - p.pos.z;
        const dist = Math.hypot(dx, dz);

        p.speed = 16.0;
        p.yaw = lerpAngle(p.yaw, Math.atan2(dx, dz), dt * 2.5);
        p.pos.x += Math.sin(p.yaw) * p.speed * dt;
        p.pos.z += Math.cos(p.yaw) * p.speed * dt;
        p.pos.y = getRunwaySurfaceY(p.pos.x, p.pos.z) + WHEEL_OFFSET_Y;

        if (dist < 14.0) {
          resetToRunwayStart(p);
        }
        break;
      }
    }

    // Calcula vetor velocidade real para efeito Doppler no áudio 3D
    if (dt > 0.0001) {
      p.vel.subVectors(p.pos, p.prevPos).divideScalar(dt);
    }

    applyPlaneTransform(p);
  }

  function updateLandingGearNodes(p) {
    if (!p || !p.gearSystem) return;
    const g = p.gearDeploy;
    const vis = g > 0.04;
    for (let i = 0; i < p.gearSystem.frontNodes.length; i++) {
      const nd = p.gearSystem.frontNodes[i];
      nd.visible = vis;
      nd.position.z = (1.0 - g) * -0.95;
    }
    for (let i = 0; i < p.gearSystem.mainNodes.length; i++) {
      const nd = p.gearSystem.mainNodes[i];
      nd.visible = vis;
      nd.position.z = (1.0 - g) * -0.90;
    }
    for (let ci = 0; ci < p.gearSystem.coverNodes.length; ci++) {
      p.gearSystem.coverNodes[ci].visible = g > 0.12;
    }
  }

  function applyPlaneTransform(p) {
    if (!p || !p.group || !p.pos) return;
    p.group.position.copy(p.pos);
    p.group.rotation.order = 'YXZ';
    p.group.rotation.y = p.yaw || 0;
    p.group.rotation.x = -(p.pitch || 0);
    p.group.rotation.z = p.roll || 0;
  }

  function createRunwayLights() {
    if (!_scene) return;
    const grp = new THREE.Group();
    grp.name = 'AirportRunwayLights';
    const bulbGeo = new THREE.SphereGeometry(0.28, 6, 6);
    const yEdge = RUNWAY.y + 0.18;
    const zTop = RUNWAY.z - 9.0;
    const zBot = RUNWAY.z + 9.0;

    const addInstancedGroup = (colorHex, positions, scale = 1.0) => {
      if (!positions.length) return;
      const mat = new THREE.MeshBasicMaterial({ color: colorHex, fog: false });
      const inst = new THREE.InstancedMesh(bulbGeo, mat, positions.length);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < positions.length; i++) {
        dummy.position.set(positions[i][0], positions[i][1], positions[i][2]);
        dummy.scale.setScalar(scale);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      grp.add(inst);
    };

    const edgePos = [];
    const amberPos = [];
    for (let x = -830; x <= -450; x += 22) {
      const target = x > -530 ? amberPos : edgePos;
      target.push([x, yEdge, zTop], [x, yEdge, zBot]);
    }
    const centerPos = [];
    for (let x = -815; x <= -465; x += 28) {
      centerPos.push([x, RUNWAY.y + 0.08, RUNWAY.z]);
    }
    const greenPos = [];
    const redPos = [];
    for (let dz = -8; dz <= 8; dz += 4) {
      greenPos.push([-834, yEdge, RUNWAY.z + dz]);
      redPos.push([-446, yEdge, RUNWAY.z + dz]);
    }

    // 5 InstancedMesh no lugar de 59 draw calls individuais (mesmo visual, 90% menos draw calls)
    addInstancedGroup(0xfff3c4, edgePos, 1.0);
    addInstancedGroup(0xffb300, amberPos, 1.0);
    addInstancedGroup(0xe0f2fe, centerPos, 0.75);
    addInstancedGroup(0x00e676, greenPos, 1.0);
    addInstancedGroup(0xff1744, redPos, 1.0);

    _scene.add(grp);
  }

  function init(opts) {
    if (_initialized || _loadingStarted) return;
    if (!opts || !opts.scene || !opts.loader) return;
    _loadingStarted = true;
    _scene = opts.scene;
    _loader = opts.loader;
    _getGroundHeight = opts.getGroundHeight || null;
    _spawnSmoke = opts.spawnSmoke || null;
    createRunwayLights();

    const loadPlane = (url) => new Promise((resolve) => {
      _loader.load(url, (gltf) => resolve(gltf), undefined, () => resolve(null));
    });

    Promise.all([
      loadPlane('models/vehicles/aviao_da_tam.glb'),
      loadPlane('models/vehicles/aviao_da_gol.glb'),
      loadPlane('models/vehicles/aviao_da_gol.glb')
    ]).then(([tamGltf, golGltf, shuttleGltf]) => {
      if (tamGltf) {
        const tam = setupPlaneModel(tamGltf, 'TAM', 'TAM Linhas Aéreas');
        resetToRunwayStart(tam);
        tam.stateTime = 2.0; // TAM decola logo nos primeiros segundos do jogo
        applyPlaneTransform(tam);
        planes.push(tam);
      }
      if (golGltf) {
        const gol = setupPlaneModel(golGltf, 'GOL', 'GOL Linhas Aéreas');
        // GOL já inicia em voo alto acima de todos os prédios sobrevoando a cidade!
        resetToApproach(gol);
        gol.pos.set(520.0, 200.0, 110.0);
        gol.routeIdx = 1;
        applyPlaneTransform(gol);
        planes.push(gol);
      }
      if (shuttleGltf || tamGltf) {
        try { initShuttlePlane(shuttleGltf || tamGltf); } catch (e) { console.warn('[Airplanes] Shuttle init:', e); }
      }
      _initialized = true;
    });
  }

  function update(dt) {
    if (!_initialized || planes.length === 0) return;
    const clampedDt = Math.min(0.05, Math.max(0.001, dt || 0.016));
    _simTime += clampedDt;
    for (let i = 0; i < planes.length; i++) {
      updatePlanePhysics(planes[i], clampedDt);
    }
  }

  function getNearestAudioState(px, py, pz) {
    if (!_initialized || planes.length === 0) return null;
    let best = null;
    let bestD2 = Infinity;
    for (let i = 0; i < planes.length; i++) {
      const p = planes[i];
      if (!p.group.visible || p.state === 'OFFSCREEN_CRUISE') continue;
      const dx = p.pos.x - px;
      const dy = p.pos.y - py;
      const dz = p.pos.z - pz;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        const dist = Math.sqrt(d2);
        // Efeito Doppler: velocidade relativa na direção do ouvinte
        let doppler = 1.0;
        if (dist > 1.0) {
          const vApproach = -(p.vel.x * dx + p.vel.y * dy + p.vel.z * dz) / dist;
          const cSound = 340.0;
          doppler = cSound / Math.max(120.0, cSound - vApproach);
        }
        best = {
          id: p.id,
          dist,
          speed: p.speed,
          throttle: p.throttle,
          doppler,
          state: p.state
        };
      }
    }
    return best;
  }

  function getMinimapMarkers() {
    const out = [];
    for (let i = 0; i < planes.length; i++) {
      const p = planes[i];
      if (!p.group.visible || p.state === 'OFFSCREEN_CRUISE') continue;
      out.push({
        id: p.id,
        x: p.pos.x,
        y: p.pos.y,
        z: p.pos.z,
        yaw: p.yaw,
        color: p.id === 'TAM' ? '#ef4444' : '#f97316'
      });
    }
    if (shuttle && shuttle.group.visible) {
      out.push({
        id: 'SHUTTLE',
        x: shuttle.pos.x,
        y: shuttle.pos.y,
        z: shuttle.pos.z,
        yaw: shuttle.yaw,
        color: '#00e5ff'
      });
    }
    return out;
  }

  // --- Ponte Aérea Embarcável (Liberty City <-> Los Santos) — 100% sobre o asfalto das pistas! ---
  const SHUTTLE_LC_PARK = { x: -775.0, y: -7.56, z: -317.5, yaw: Math.PI / 2 };
  const SHUTTLE_LS_PARK = { x: -1150.0, y: 13.94, z: 3260.0, yaw: LS_REAL_RUNWAY.yaw };
  const LSIA_TERMINAL_KIOSK = { x: -1037.0, z: 2738.0 };
  let shuttle = null;
  let shuttleRing = null;
  let shuttleCooldown = 0;
  let shuttleSwitching = false;
  let _shuttleLiveryCity = '';
  let _adiosTex = null;
  const _shuttleOrigColors = new WeakMap();

  function getAdiosTexture() {
    if (_adiosTex) return _adiosTex;
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 128;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 92, 512, 16);
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 42px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ADIOS AIRLINES', 256, 52);
    _adiosTex = new THREE.CanvasTexture(cv);
    _adiosTex.colorSpace = THREE.SRGBColorSpace || THREE.sRGBEncoding;
    return _adiosTex;
  }

  function applyShuttleLivery(city) {
    if (!shuttle || !shuttle.group || _shuttleLiveryCity === city) return;
    _shuttleLiveryCity = city;
    const isLs = (city === 'ls');
    shuttle.group.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => {
        if (!m || !m.color) return;
        if (!_shuttleOrigColors.has(m)) {
          _shuttleOrigColors.set(m, { color: m.color.clone(), map: m.map || null });
        }
        const orig = _shuttleOrigColors.get(m);
        const lum = orig.color.r * 0.3 + orig.color.g * 0.59 + orig.color.b * 0.11;
        if (isLs) {
          // Pinta fuselagem e superfícies claras em amarelo Adios Airlines (mantém janelas/rodas escuras)
          if (lum > 0.25) {
            m.color.setHex(0xfacc15);
            if ((m.name || '').toLowerCase().includes('body') || (m.name || '').toLowerCase().includes('fuselage') || lum > 0.72) {
              m.map = getAdiosTexture();
            }
            m.needsUpdate = true;
          }
        } else {
          m.color.copy(orig.color);
          m.map = orig.map;
          m.needsUpdate = true;
        }
      });
    });
    if (shuttleRing && shuttleRing.material) {
      shuttleRing.material.color.setHex(isLs ? 0xfacc15 : 0x00e5ff);
    }
  }

  function placeShuttleParked(city) {
    if (!shuttle) return;
    const isLs = (city === 'ls');
    const cfg = isLs ? SHUTTLE_LS_PARK : SHUTTLE_LC_PARK;
    let gy = cfg.y;
    if (isLs && _getGroundHeight) {
      const h = _getGroundHeight(cfg.x, cfg.z);
      if (typeof h === 'number' && Number.isFinite(h) && h > -5 && h < 50) gy = h;
    } else if (!isLs) {
      gy = getRunwaySurfaceY(cfg.x, cfg.z);
    }
    cfg.y = gy;
    shuttle.city = isLs ? 'ls' : 'lc';
    shuttle.state = isLs ? 'PARKED_LS' : 'PARKED_LC';
    shuttle.pos.set(cfg.x, gy + WHEEL_OFFSET_Y, cfg.z);
    shuttle.prevPos.copy(shuttle.pos);
    shuttle.yaw = cfg.yaw;
    shuttle.pitch = 0;
    shuttle.roll = 0;
    shuttle.speed = 0;
    shuttle.gearDeploy = 1.0;
    shuttle.targetGear = 1.0;
    shuttle.group.visible = true;
    applyShuttleLivery(shuttle.city);
    updateLandingGearNodes(shuttle);
    applyPlaneTransform(shuttle);
  }

  function initShuttlePlane(gltf) {
    if (shuttle || !gltf || !_scene) return;
    shuttle = setupPlaneModel(gltf, 'SHUTTLE', 'GOL Ponte Aérea LC ↔ LS');
    shuttle.aboard = false;
    placeShuttleParked('lc');

    const ringGeo = new THREE.CylinderGeometry(2.2, 2.2, 2.2, 26, 1, true);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false });
    shuttleRing = new THREE.Mesh(ringGeo, ringMat);
    const bp = getShuttleBoardPos();
    shuttleRing.position.set(bp.x, bp.y + 1.1, bp.z);
    _scene.add(shuttleRing);
  }

  function getShuttleBoardPos() {
    if (!shuttle) return { x: SHUTTLE_LC_PARK.x + 4.0, y: SHUTTLE_LC_PARK.y, z: SHUTTLE_LC_PARK.z + 7.5 };
    if (shuttle.city === 'ls') {
      return { x: SHUTTLE_LS_PARK.x + 8.0, y: SHUTTLE_LS_PARK.y, z: SHUTTLE_LS_PARK.z - 12.0 };
    }
    return { x: SHUTTLE_LC_PARK.x + 4.0, y: SHUTTLE_LC_PARK.y, z: SHUTTLE_LC_PARK.z + 7.5 };
  }

  function resetToLsCycle(p, startApproach) {
    if (!p) return;
    p.group.visible = true;
    p.stateTime = 0;
    p.roll = 0;
    p.smokeTrailTimer = 0;
    p.yaw = LS_REAL_RUNWAY.yaw;
    if (startApproach) {
      p.state = 'LS_MAP_APPROACH';
      const backX = Math.sin(LS_REAL_RUNWAY.yaw) * 420.0;
      const backZ = Math.cos(LS_REAL_RUNWAY.yaw) * 420.0;
      p.pos.set(LS_REAL_RUNWAY.xStart - backX, LS_REAL_RUNWAY.y + WHEEL_OFFSET_Y + 46.0, LS_REAL_RUNWAY.zStart - backZ);
      p.pitch = -0.08;
      p.speed = 62.0;
      p.targetGear = 1.0;
    } else {
      // Inicia já sobrevoando o céu de Los Santos (bem visível em Strawberry / Casa do Franklin desde o 1º segundo!)
      p.state = 'LS_MAP_CRUISE_TO_LC';
      p.routeIdx = 1;
      p.pos.set(220.0, 122.0, 1780.0);
      p.yaw = Math.atan2(140.0 - 220.0, 1520.0 - 1780.0);
      p.pitch = 0.01;
      p.speed = V_CRUISE;
      p.targetGear = 0.0;
    }
    p.prevPos.copy(p.pos);
  }

  function tickShuttle(dt, activeMapMode, playerPos, isInCar, callbacks) {
    if (!_initialized || !shuttle || !playerPos) return;
    const clampedDt = Math.min(0.05, Math.max(0.001, dt || 0.016));
    if (shuttleCooldown > 0) shuttleCooldown -= clampedDt;

    const nextMode = (activeMapMode === 'ls') ? 'ls' : 'lc';
    if (_activeMapMode !== nextMode) {
      const dxShift = nextMode === 'ls' ? -LS_AIR_OFFSET_X : LS_AIR_OFFSET_X;
      const dzShift = nextMode === 'ls' ? -LS_AIR_OFFSET_Z : LS_AIR_OFFSET_Z;
      for (let i = 0; i < planes.length; i++) {
        const pl = planes[i];
        if (!pl) continue;
        pl.pos.x += dxShift;
        pl.pos.z += dzShift;
        pl.prevPos.copy(pl.pos);
        if (pl.group) pl.group.position.copy(pl.pos);
        if (nextMode === 'ls' && (pl.state === 'HOLDING_SHORT' || pl.state === 'TAKEOFF_ROLL' || pl.state === 'TAXI_RETURN' || pl.state === 'LANDING_ROLL' || pl.state === 'FLARE_TOUCHDOWN')) {
          resetToLsCycle(pl, true);
        }
      }
      _activeMapMode = nextMode;
      for (let i = 0; i < planes.length; i++) {
        if (nextMode === 'ls') {
          resetToLsCycle(planes[i], i % 2 === 1);
        } else {
          // Ao voltar para LC: um avião decola na pista de LC e o outro cruza o céu para pousar!
          if (i % 2 === 0) {
            resetToRunwayStart(planes[i]);
            planes[i].stateTime = 2.0;
          } else {
            resetToApproach(planes[i]);
          }
        }
      }
    }

    if (shuttle.state === 'PARKED_LC' || shuttle.state === 'PARKED_LS') {
      const wantCity = (activeMapMode === 'ls') ? 'ls' : 'lc';
      if (shuttle.city !== wantCity) {
        placeShuttleParked(wantCity);
      }
      if (wantCity === 'ls' && _getGroundHeight) {
        const hLive = _getGroundHeight(SHUTTLE_LS_PARK.x, SHUTTLE_LS_PARK.z);
        if (typeof hLive === 'number' && Number.isFinite(hLive) && hLive > -5 && hLive < 60) {
          SHUTTLE_LS_PARK.y = hLive;
          shuttle.pos.y = hLive + WHEEL_OFFSET_Y;
        }
      }
      shuttle.group.visible = true;
      applyPlaneTransform(shuttle);
      const bp = getShuttleBoardPos();
      if (shuttleRing) {
        shuttleRing.visible = true;
        shuttleRing.position.set(bp.x, bp.y + 1.1, bp.z);
        const pulse = 0.92 + Math.sin(_simTime * 5.0) * 0.12;
        shuttleRing.scale.set(pulse, 1, pulse);
      }
      const dSq = (playerPos.x - bp.x) ** 2 + (playerPos.z - bp.z) ** 2;
      const nearPlane = (dSq < 1225.0) && Math.abs(playerPos.y - bp.y) < 12.0;
      const dTermSq = wantCity === 'ls'
        ? (playerPos.x - LSIA_TERMINAL_KIOSK.x) ** 2 + (playerPos.z - LSIA_TERMINAL_KIOSK.z) ** 2
        : Infinity;
      const nearZone = nearPlane || (wantCity === 'ls' && dTermSq < 900.0);
      if (callbacks && callbacks.onNearBoardZone) callbacks.onNearBoardZone(nearZone, wantCity);
      if (!isInCar && shuttleCooldown <= 0) {
        if (dSq < 25.0 && Math.abs(playerPos.y - bp.y) < 6.0) {
          if (wantCity === 'ls' && callbacks && callbacks.onRequestTicket) {
            shuttleCooldown = 1.5;
            callbacks.onRequestTicket(shuttle, wantCity);
            return;
          }
          confirmShuttleBoard(callbacks);
        }
      }
      return;
    }

    if (callbacks && callbacks.onNearBoardZone) callbacks.onNearBoardZone(false, shuttle.city);

    shuttle.group.visible = true;
    if (shuttleRing) shuttleRing.visible = false;
    shuttle.stateTime += clampedDt;
    shuttle.prevPos.copy(shuttle.pos);

    if (shuttle.state === 'LC_TAKEOFF') {
      // Alinha na pista de LC e decola sobrevoando a cidade rumo ao horizonte Leste
      shuttle.pos.z += (RUNWAY.z - shuttle.pos.z) * Math.min(1, clampedDt * 1.4);
      shuttle.speed = Math.min(V_CRUISE, shuttle.speed + 24.0 * clampedDt);
      if (shuttle.speed >= V_ROTATE) {
        shuttle.pitch = Math.min(0.24, shuttle.pitch + 0.14 * clampedDt);
        shuttle.targetGear = 0.0;
      } else {
        shuttle.pitch = 0;
      }
      const sinY = Math.sin(shuttle.yaw), cosY = Math.cos(shuttle.yaw);
      const cosP = Math.cos(shuttle.pitch), sinP = Math.sin(shuttle.pitch);
      shuttle.pos.x += sinY * cosP * shuttle.speed * clampedDt;
      shuttle.pos.z += cosY * cosP * shuttle.speed * clampedDt;
      shuttle.pos.y = Math.max(RUNWAY.y + WHEEL_OFFSET_Y, shuttle.pos.y + sinP * shuttle.speed * clampedDt);
      if (shuttle.pos.x >= 720.0 && !shuttleSwitching) {
        shuttleSwitching = true;
        shuttle.state = 'LS_APPROACH_LAND';
        shuttle.city = 'ls';
        shuttle.stateTime = 0;
        // Entra alinhado 520m antes da cabeceira 12L da Pista Principal do LSIA (eixo exato do asfalto!)
        const appBackX = Math.sin(LS_REAL_RUNWAY.yaw) * 520.0;
        const appBackZ = Math.cos(LS_REAL_RUNWAY.yaw) * 520.0;
        shuttle.pos.set(LS_REAL_RUNWAY.xStart - appBackX, LS_REAL_RUNWAY.y + WHEEL_OFFSET_Y + 52.0, LS_REAL_RUNWAY.zStart - appBackZ);
        shuttle.yaw = LS_REAL_RUNWAY.yaw;
        shuttle.pitch = -0.08;
        shuttle.speed = 64.0;
        shuttle.targetGear = 1.0;
        if (callbacks && callbacks.onSwitchCity) {
          Promise.resolve(callbacks.onSwitchCity('ls')).finally(() => { shuttleSwitching = false; });
        } else {
          shuttleSwitching = false;
        }
      }
    } else if (shuttle.state === 'LS_APPROACH_LAND') {
      if (shuttleSwitching) return;
      // Rampa ILS estrita ao longo do eixo central da Pista 12L/30R até parar no asfalto em SHUTTLE_LS_PARK!
      const dx = SHUTTLE_LS_PARK.x - shuttle.pos.x;
      const dz = SHUTTLE_LS_PARK.z - shuttle.pos.z;
      const distHoriz = Math.hypot(dx, dz);
      shuttle.yaw = lerpAngle(shuttle.yaw, LS_REAL_RUNWAY.yaw, clampedDt * 5.0);
      const groundTargetY = SHUTTLE_LS_PARK.y + WHEEL_OFFSET_Y;
      // Toca as rodas na cabeceira 12L (~580m antes do ponto final) e rola sobre todo o asfalto da pista!
      const distToTouchdown = Math.max(0, distHoriz - 480.0);
      if (distToTouchdown > 15.0) {
        shuttle.speed = Math.max(50.0, shuttle.speed - 4.0 * clampedDt);
        const targetY = groundTargetY + Math.min(55.0, distToTouchdown * 0.105);
        shuttle.pos.y += (targetY - shuttle.pos.y) * Math.min(1, clampedDt * 2.8);
        shuttle.pitch = Math.max(-0.09, Math.min(0.03, (targetY - shuttle.pos.y) * 0.015));
      } else {
        // Toque suave das rodas no asfalto da cabeceira 12L + frenagem com fumaça ao longo da pista!
        shuttle.pos.y += (groundTargetY - shuttle.pos.y) * Math.min(1, clampedDt * 6.0);
        shuttle.pitch += (0 - shuttle.pitch) * Math.min(1, clampedDt * 4.5);
        const wantRollSpd = distHoriz > 160 ? 38.0 : Math.max(12.0, distHoriz * 0.22);
        shuttle.speed += (wantRollSpd - shuttle.speed) * Math.min(1, clampedDt * 2.2);
        if (_spawnSmoke && shuttle.pos.y <= groundTargetY + 0.6 && distHoriz > 280 && Math.random() < 0.45) {
          _spawnSmoke(shuttle.pos.x, SHUTTLE_LS_PARK.y + 0.25, shuttle.pos.z, 1.4);
        }
      }
      const step = Math.min(distHoriz, shuttle.speed * clampedDt);
      if (distHoriz > 1.5) {
        shuttle.pos.x += (dx / distHoriz) * step;
        shuttle.pos.z += (dz / distHoriz) * step;
      }
      if (distHoriz <= 6.0) {
        shuttle.pos.set(SHUTTLE_LS_PARK.x, groundTargetY, SHUTTLE_LS_PARK.z);
        shuttle.yaw = SHUTTLE_LS_PARK.yaw;
        shuttle.pitch = 0;
        shuttle.roll = 0;
        shuttle.speed = 0;
        shuttle.state = 'PARKED_LS';
        shuttle.aboard = false;
        shuttleCooldown = 4.0;
        const exitPos = getShuttleBoardPos();
        if (callbacks && callbacks.onDisembark) callbacks.onDisembark(exitPos, 'ls');
      }
    } else if (shuttle.state === 'LS_TAXI') {
      // Adios Airlines taxia do pátio até a cabeceira da pista de voo em Los Santos
      const dx = LS_REAL_RUNWAY.xStart - shuttle.pos.x;
      const dz = LS_REAL_RUNWAY.zStart - shuttle.pos.z;
      const dist = Math.hypot(dx, dz);
      shuttle.pitch = 0;
      shuttle.roll = 0;
      shuttle.targetGear = 1.0;
      shuttle.speed = Math.min(22.0, shuttle.speed + 10.0 * clampedDt);
      if (dist > 18.0) {
        const wantYaw = Math.atan2(dx, dz);
        shuttle.yaw = lerpAngle(shuttle.yaw, wantYaw, clampedDt * 2.4);
        shuttle.pos.x += Math.sin(shuttle.yaw) * shuttle.speed * clampedDt;
        shuttle.pos.z += Math.cos(shuttle.yaw) * shuttle.speed * clampedDt;
        let gy = LS_REAL_RUNWAY.y;
        if (_getGroundHeight) {
          const h = _getGroundHeight(shuttle.pos.x, shuttle.pos.z);
          if (typeof h === 'number' && Number.isFinite(h) && h > -5 && h < 50) gy = h;
        }
        shuttle.pos.y = gy + WHEEL_OFFSET_Y;
      } else {
        // Alinha na pista de voo e inicia decolagem rumo a Liberty City
        shuttle.yaw = LS_REAL_RUNWAY.yaw;
        shuttle.state = 'LS_TAKEOFF';
        shuttle.stateTime = 0;
      }
    } else if (shuttle.state === 'LS_TAKEOFF') {
      // Decolagem da pista de LS sobrevoando a cidade rumo a Liberty City
      shuttle.yaw = lerpAngle(shuttle.yaw, LS_REAL_RUNWAY.yaw, clampedDt * 3.0);
      shuttle.speed = Math.min(V_CRUISE, shuttle.speed + 24.0 * clampedDt);
      if (shuttle.speed >= V_ROTATE) {
        shuttle.pitch = Math.min(0.24, shuttle.pitch + 0.14 * clampedDt);
        shuttle.targetGear = 0.0;
      }
      const sinY = Math.sin(shuttle.yaw), cosY = Math.cos(shuttle.yaw);
      const cosP = Math.cos(shuttle.pitch), sinP = Math.sin(shuttle.pitch);
      shuttle.pos.x += sinY * cosP * shuttle.speed * clampedDt;
      shuttle.pos.z += cosY * cosP * shuttle.speed * clampedDt;
      shuttle.pos.y = Math.max(SHUTTLE_LS_PARK.y + WHEEL_OFFSET_Y, shuttle.pos.y + sinP * shuttle.speed * clampedDt);
      if (shuttle.stateTime >= 6.5 && !shuttleSwitching) {
        shuttleSwitching = true;
        shuttle.state = 'LC_APPROACH_LAND';
        shuttle.city = 'lc';
        shuttle.stateTime = 0;
        shuttle.pos.set(-1420.0, 76.0, RUNWAY.z);
        shuttle.yaw = Math.PI / 2;
        shuttle.pitch = -0.07;
        shuttle.speed = 60.0;
        shuttle.targetGear = 1.0;
        if (callbacks && callbacks.onSwitchCity) {
          Promise.resolve(callbacks.onSwitchCity('lc')).finally(() => { shuttleSwitching = false; });
        } else {
          shuttleSwitching = false;
        }
      }
    } else if (shuttle.state === 'LC_APPROACH_LAND') {
      if (shuttleSwitching) return;
      const dx = SHUTTLE_LC_PARK.x - shuttle.pos.x;
      const dz = SHUTTLE_LC_PARK.z - shuttle.pos.z;
      const distHoriz = Math.hypot(dx, dz);
      shuttle.yaw = Math.atan2(dx, dz);
      const groundTargetY = SHUTTLE_LC_PARK.y + WHEEL_OFFSET_Y;
      if (distHoriz > 110) {
        shuttle.speed = Math.max(46.0, shuttle.speed - 6.0 * clampedDt);
        const targetY = groundTargetY + Math.max(0, (distHoriz - 90) * 0.11);
        shuttle.pos.y += (targetY - shuttle.pos.y) * Math.min(1, clampedDt * 2.2);
        shuttle.pitch = Math.max(-0.08, Math.min(0.05, (targetY - shuttle.pos.y) * 0.015));
      } else {
        shuttle.pos.y += (groundTargetY - shuttle.pos.y) * Math.min(1, clampedDt * 5.0);
        shuttle.pitch += (0 - shuttle.pitch) * Math.min(1, clampedDt * 4.0);
        shuttle.speed = Math.max(18.0, shuttle.speed - 22.0 * clampedDt);
      }
      const step = Math.min(distHoriz, shuttle.speed * clampedDt);
      if (distHoriz > 1.5) {
        shuttle.pos.x += (dx / distHoriz) * step;
        shuttle.pos.z += (dz / distHoriz) * step;
      }
      if (distHoriz <= 6.0) {
        shuttle.pos.set(SHUTTLE_LC_PARK.x, groundTargetY, SHUTTLE_LC_PARK.z);
        shuttle.yaw = SHUTTLE_LC_PARK.yaw;
        shuttle.pitch = 0;
        shuttle.roll = 0;
        shuttle.speed = 0;
        shuttle.state = 'PARKED_LC';
        shuttle.aboard = false;
        shuttleCooldown = 4.0;
        const exitPos = getShuttleBoardPos();
        if (callbacks && callbacks.onDisembark) callbacks.onDisembark(exitPos, 'lc');
      }
    }

    shuttle.gearDeploy += (shuttle.targetGear - shuttle.gearDeploy) * Math.min(1, clampedDt * 1.4);
    updateLandingGearNodes(shuttle);
    applyPlaneTransform(shuttle);
    if (shuttle.navLights && shuttle.navLights.strobe) {
      shuttle.navLights.timer = (shuttle.navLights.timer + clampedDt) % 1.25;
      shuttle.navLights.strobe.visible = shuttle.navLights.timer < 0.11;
    }
    if (callbacks && callbacks.onFlightTick) callbacks.onFlightTick(shuttle);
  }

  function confirmShuttleBoard(callbacks) {
    if (!shuttle) return false;
    const wantCity = (shuttle.city === 'ls') ? 'ls' : 'lc';
    shuttle.aboard = true;
    shuttle.stateTime = 0;
    shuttle.state = (wantCity === 'lc') ? 'LC_TAKEOFF' : 'LS_TAXI';
    shuttle.speed = 4.0;
    shuttle.throttle = 1.0;
    shuttle.targetGear = 1.0;
    if (shuttleRing) shuttleRing.visible = false;
    if (callbacks && callbacks.onBoard) callbacks.onBoard(shuttle, wantCity);
    return true;
  }

  function cancelShuttlePrompt() {
    shuttleCooldown = 5.0;
  }

  function getShuttleState() {
    if (!shuttle) return null;
    return {
      aboard: !!shuttle.aboard,
      state: shuttle.state,
      city: shuttle.city,
      pos: shuttle.pos,
      yaw: shuttle.yaw,
      pitch: shuttle.pitch,
      speed: shuttle.speed
    };
  }

  function getAirplaneMeshes() {
    const out = [];
    for (let i = 0; i < planes.length; i++) {
      if (planes[i] && planes[i].group && planes[i].group.visible) out.push(planes[i].group);
    }
    if (shuttle && shuttle.group && shuttle.group.visible) out.push(shuttle.group);
    return out;
  }

  window.BrasilAirplanes = {
    init,
    update,
    tickShuttle,
    confirmShuttleBoard,
    cancelShuttlePrompt,
    getShuttleState,
    getNearestAudioState,
    getMinimapMarkers,
    getAirplaneMeshes
  };
})();
