(() => {
  'use strict';

  // =========================================================================
  // BRASIL RP — PÓS-PROCESSAMENTO CINEMATOGRÁFICO (pmndrs/postprocessing)
  // Pass único fundido na GPU: Bloom seletivo (faróis/sirenes/explosões) + Vignette
  // 100% compatível com Three.js r128 + fallback seguro para renderer.render
  // =========================================================================

  let composer = null;
  let bloomEffect = null;
  let vignetteEffect = null;
  let enabled = false;
  let initialized = false;
  let _renderer = null;
  let _scene = null;
  let _camera = null;

  function init(renderer, scene, camera, quality = 'high') {
    _renderer = renderer;
    _scene = scene;
    _camera = camera;
    if (initialized) return true;
    if (typeof window.POSTPROCESSING === 'undefined' || !renderer || !scene || !camera) {
      return false;
    }
    try {
      const PP = window.POSTPROCESSING;
      composer = new PP.EffectComposer(renderer, {
        frameBufferType: THREE.HalfFloatType
      });
      const renderPass = new PP.RenderPass(scene, camera);
      composer.addPass(renderPass);

      bloomEffect = new PP.BloomEffect({
        blendFunction: PP.BlendFunction.SCREEN,
        luminanceThreshold: 0.88,
        luminanceSmoothing: 0.22,
        intensity: 0.55,
        mipmapBlur: false
      });

      vignetteEffect = new PP.VignetteEffect({
        eskil: false,
        offset: 0.26,
        darkness: 0.34
      });

      const effectPass = new PP.EffectPass(camera, bloomEffect, vignetteEffect);
      effectPass.renderToScreen = true;
      composer.addPass(effectPass);

      initialized = true;
      setQuality(quality);
      return true;
    } catch (e) {
      console.warn('[BrasilPostFX] Fallback para render padrão:', e);
      composer = null;
      enabled = false;
      return false;
    }
  }

  function setQuality(level) {
    // Mantém renderização direta com MSAA nativo de hardware no Ultra/Alto (zero serrilhado/linhas no WebGL r128!).
    // O EffectComposer offscreen em r128 desativa o MSAA do canvas; só ativa se habilitado manualmente.
    enabled = false;
    const q = String(level || 'high').toLowerCase();
    if (bloomEffect) {
      bloomEffect.intensity = (q === 'ultra') ? 0.45 : 0.35;
    }
  }

  function resize(w, h) {
    if (composer && initialized && w > 0 && h > 0) {
      try { composer.setSize(w, h, false); } catch (_) {}
    }
  }

  function render(dt) {
    if (enabled && composer) {
      try {
        composer.render(dt || 0.016);
        return true;
      } catch (e) {
        console.warn('[BrasilPostFX] Erro no pass, revertendo para render padrão:', e);
        enabled = false;
      }
    }
    if (_renderer && _scene && _camera) {
      _renderer.render(_scene, _camera);
    }
    return false;
  }

  window.BrasilPostFX = {
    init,
    setQuality,
    resize,
    render,
    setEnabled: (on) => { enabled = Boolean(on) && initialized && Boolean(composer); },
    isEnabled: () => enabled
  };
})();
