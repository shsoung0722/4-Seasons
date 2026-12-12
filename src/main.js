import { ParticleSceneEngine } from './engine.js';

const canvas = document.getElementById('gl-canvas');
const errorBanner = document.getElementById('error-banner');
const hint = document.getElementById('hint');
const panel = document.getElementById('panel');
const btnToggle = document.getElementById('btn-toggle');
const btnRush = document.getElementById('btn-rush');
const btnReset = document.getElementById('btn-reset');
const btnLamp = document.getElementById('btn-lamp');
const modeButtons = Array.from(document.querySelectorAll('.mode-btn'));

let engine;
try {
  engine = new ParticleSceneEngine(canvas);
  engine.start();
} catch (err) {
  console.error(err);
  errorBanner.textContent = `WebGL2 initialization failed: ${err.message}`;
  errorBanner.hidden = false;
}

if (engine) {
  let hasInteracted = false;
  const markInteracted = () => {
    if (!hasInteracted) {
      hasInteracted = true;
      hint.dataset.faded = 'true';
    }
  };

  const updatePointer = (e) => {
    const rect = canvas.getBoundingClientRect();
    const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    engine.setPointer(ndcX, ndcY, true);
  };

  canvas.addEventListener('pointermove', (e) => {
    updatePointer(e);
    markInteracted();
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    updatePointer(e);
    engine.setRush(true);
    btnRush.dataset.active = 'true';
    markInteracted();
  });

  const endPointerRush = () => {
    engine.setRush(false);
    btnRush.dataset.active = 'false';
  };
  canvas.addEventListener('pointerup', endPointerRush);
  canvas.addEventListener('pointercancel', endPointerRush);
  window.addEventListener('blur', () => {
    engine.setPointer(0, 0, false);
    endPointerRush();
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !e.repeat && document.activeElement?.tagName !== 'BUTTON') {
      e.preventDefault();
      engine.setRush(true);
      btnRush.dataset.active = 'true';
      markInteracted();
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') {
      engine.setRush(false);
      btnRush.dataset.active = 'false';
    }
  });

  window.addEventListener('resize', () => engine.resize());

  btnToggle.addEventListener('click', () => {
    const open = panel.dataset.open === 'true';
    panel.dataset.open = String(!open);
    btnToggle.setAttribute('aria-expanded', String(!open));
  });

  let rushPinned = false;
  btnRush.addEventListener('click', () => {
    rushPinned = !rushPinned;
    engine.setRush(rushPinned);
    btnRush.dataset.active = String(rushPinned);
  });

  btnReset.addEventListener('click', () => {
    engine.triggerReset();
  });

  btnLamp.addEventListener('click', () => {
    const next = !engine.params.cursorLampEnabled;
    engine.params.cursorLampEnabled = next;
    btnLamp.setAttribute('aria-pressed', String(next));
    btnLamp.textContent = next ? 'On' : 'Off';
  });

  const bindSlider = (id, outId, key) => {
    const input = document.getElementById(id);
    const out = document.getElementById(outId);
    input.addEventListener('input', () => {
      const v = parseFloat(input.value);
      engine.params[key] = v;
      out.textContent = v.toFixed(2);
    });
  };
  bindSlider('ctrl-wind', 'val-wind', 'windStrength');
  bindSlider('ctrl-attract', 'val-attract', 'mouseAttract');
  bindSlider('ctrl-curl', 'val-curl', 'curlAmplitude');
  bindSlider('ctrl-brightness', 'val-brightness', 'brightness');
  bindSlider('ctrl-bloom', 'val-bloom', 'bloomStrength');

  for (const btn of modeButtons) {
    btn.addEventListener('click', () => {
      const mode = parseInt(btn.dataset.mode, 10);
      engine.params.debugMode = mode;
      for (const b of modeButtons) {
        b.setAttribute('aria-checked', String(b === btn));
      }
    });
  }
}
