import { ParticleSceneEngine, SEASON_NAMES } from './engine.js?v=4';

const SEASON_LABELS = ['Spring', 'Summer', 'Autumn', 'Winter'];

const canvas = document.getElementById('gl-canvas');
const errorBanner = document.getElementById('error-banner');
const hint = document.getElementById('hint');
const panel = document.getElementById('panel');
const panelTitle = document.getElementById('panel-title');
const btnToggle = document.getElementById('btn-toggle');
const btnNight = document.getElementById('btn-night');
const btnDay = document.getElementById('btn-day');
const btnRush = document.getElementById('btn-rush');
const btnResetView = document.getElementById('btn-reset-view');
const btnReset = document.getElementById('btn-reset');
const btnAutoSeason = document.getElementById('btn-auto-season');
const btnAutoOrbit = document.getElementById('btn-auto-orbit');
const btnLamp = document.getElementById('btn-lamp');
const seasonButtons = Array.from(document.querySelectorAll('.season-btn'));
const modeButtons = Array.from(document.querySelectorAll('.mode-btn'));

let currentSeason = 0;
let currentIsDay = false;

const syncSeasonUI = (idx) => {
  currentSeason = idx;
  document.documentElement.dataset.season = SEASON_NAMES[idx];
  for (const btn of seasonButtons) {
    btn.setAttribute('aria-checked', String(parseInt(btn.dataset.seasonIdx, 10) === idx));
  }
  panelTitle.textContent = `${SEASON_LABELS[idx]} · ${currentIsDay ? 'Day' : 'Night'}`;
};

let engine;
try {
  engine = new ParticleSceneEngine(canvas, {
    onSeasonChange: (idx) => syncSeasonUI(idx),
  });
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

  const applyTimeMode = (isDay) => {
    currentIsDay = Boolean(isDay);
    engine.setDayMode(currentIsDay);
    document.documentElement.dataset.theme = currentIsDay ? 'day' : 'night';
    btnNight.setAttribute('aria-checked', String(!currentIsDay));
    btnDay.setAttribute('aria-checked', String(currentIsDay));
    panelTitle.textContent = `${SEASON_LABELS[currentSeason]} · ${currentIsDay ? 'Day' : 'Night'}`;
  };

  const selectSeason = (idx) => {
    engine.setSeason(idx);
    syncSeasonUI(idx);
    markInteracted();
  };

  for (const btn of seasonButtons) {
    btn.addEventListener('click', () => {
      selectSeason(parseInt(btn.dataset.seasonIdx, 10));
    });
  }

  btnNight.addEventListener('click', () => {
    applyTimeMode(false);
    markInteracted();
  });

  btnDay.addEventListener('click', () => {
    applyTimeMode(true);
    markInteracted();
  });

  const updateHoverPointer = (e) => {
    const rect = canvas.getBoundingClientRect();
    const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    engine.setPointer(ndcX, ndcY, true);
  };

  const activePointers = new Map();
  let lastPinchDist = null;

  const getPinchDistance = () => {
    const pts = Array.from(activePointers.values());
    if (pts.length < 2) return null;
    return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  };

  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    lastPinchDist = activePointers.size >= 2 ? getPinchDistance() : null;
    engine.setDragging(true);
    canvas.dataset.dragging = 'true';
    markInteracted();
  });

  canvas.addEventListener('pointermove', (e) => {
    if (activePointers.has(e.pointerId)) {
      const prev = activePointers.get(e.pointerId);
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (activePointers.size >= 2) {
        const pinchDist = getPinchDistance();
        if (pinchDist && lastPinchDist && lastPinchDist > 4) {
          engine.zoomBy(lastPinchDist / pinchDist);
        }
        lastPinchDist = pinchDist;
      } else {
        const sensitivity = 0.0055;
        engine.orbitBy(-dx * sensitivity, dy * sensitivity);
      }
      return;
    }

    updateHoverPointer(e);
  });

  const endPointer = (e) => {
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) lastPinchDist = null;
    if (activePointers.size === 0) {
      engine.setDragging(false);
      canvas.dataset.dragging = 'false';
    }
  };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  canvas.addEventListener('pointerleave', () => {
    if (activePointers.size === 0) {
      engine.setPointer(0, 0, false);
    }
  });

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const clamped = Math.max(-180, Math.min(180, e.deltaY));
    engine.zoomBy(Math.exp(clamped * 0.0012));
    markInteracted();
  }, { passive: false });

  canvas.addEventListener('dblclick', () => {
    engine.resetCamera();
    markInteracted();
  });

  window.addEventListener('blur', () => {
    activePointers.clear();
    lastPinchDist = null;
    engine.setDragging(false);
    canvas.dataset.dragging = 'false';
    engine.setPointer(0, 0, false);
    engine.setRush(false);
    btnRush.dataset.active = 'false';
  });

  window.addEventListener('keydown', (e) => {
    if (document.activeElement?.tagName === 'INPUT') return;
    if (e.code === 'Space' && !e.repeat && document.activeElement?.tagName !== 'BUTTON') {
      e.preventDefault();
      engine.setRush(true);
      btnRush.dataset.active = 'true';
      markInteracted();
    } else if (!e.repeat && !e.ctrlKey && !e.metaKey) {
      if (e.code === 'KeyR') {
        engine.resetCamera();
        markInteracted();
      } else if (e.code === 'KeyT') {
        applyTimeMode(!currentIsDay);
        markInteracted();
      } else if (e.code === 'Digit1') {
        selectSeason(0);
      } else if (e.code === 'Digit2') {
        selectSeason(1);
      } else if (e.code === 'Digit3') {
        selectSeason(2);
      } else if (e.code === 'Digit4') {
        selectSeason(3);
      }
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

  btnResetView.addEventListener('click', () => {
    engine.resetCamera();
  });

  btnReset.addEventListener('click', () => {
    engine.triggerReset();
  });

  btnAutoSeason.addEventListener('click', () => {
    const next = !engine.params.autoSeason;
    engine.params.autoSeason = next;
    btnAutoSeason.setAttribute('aria-pressed', String(next));
    btnAutoSeason.textContent = next ? 'On' : 'Off';
  });

  btnAutoOrbit.addEventListener('click', () => {
    const next = !engine.params.autoOrbit;
    engine.params.autoOrbit = next;
    btnAutoOrbit.setAttribute('aria-pressed', String(next));
    btnAutoOrbit.textContent = next ? 'On' : 'Off';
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
