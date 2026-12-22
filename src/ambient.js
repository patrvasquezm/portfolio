// Subtle animated dot field + scroll progress hairline.
// Monochrome, theme-aware, pauses off-screen and respects reduced motion.

const SPACING = 34;
const BASE_ALPHA = 0.1;
const WAVE_ALPHA = 0.11;
const POINTER_RADIUS = 170;

// Keep the dot field calmer behind the 630px text column and stronger on the sides.
const CONTENT_HALF = 315;
const SIDE_FADE = 120;
const CENTER_FACTOR = 0.35;
const SIDE_FACTOR = 1.7;

export function initAmbient() {
  const canvas = document.getElementById('bg-canvas');
  const progress = document.querySelector('.scroll-progress');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---- Scroll progress ------------------------------------------------ */

  let progressQueued = false;

  const paintProgress = () => {
    progressQueued = false;
    if (!progress) return;
    const doc = document.documentElement;
    const max = doc.scrollHeight - window.innerHeight;
    const ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    progress.style.transform = `scaleX(${ratio})`;
  };

  const queueProgress = () => {
    if (progressQueued) return;
    progressQueued = true;
    requestAnimationFrame(paintProgress);
  };

  window.addEventListener('scroll', queueProgress, { passive: true });
  window.addEventListener('resize', queueProgress);
  paintProgress();

  /* ---- Animated background ------------------------------------------- */

  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let width = 0;
  let height = 0;
  let color = { r: 240, g: 240, b: 240 };
  let rafId = null;
  let running = false;
  let scrollShift = 0;

  const pointer = { x: -9999, y: -9999, active: false };

  const readTheme = () => {
    const light = document.documentElement.dataset.theme === 'light';
    color = light ? { r: 23, g: 23, b: 23 } : { r: 240, g: 240, b: 240 };
  };
  readTheme();

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (reduceMotion.matches) draw(0);
  };

  const draw = timeMs => {
    if (!width || !height) return;

    const animate = !reduceMotion.matches;
    const time = animate ? timeMs * 0.001 : 0;
    const { r, g, b } = color;
    const rgb = `${r}, ${g}, ${b}`;

    ctx.clearRect(0, 0, width, height);

    if (animate) {
      const target = (window.scrollY || 0) * 0.04;
      scrollShift += (target - scrollShift) * 0.075;
    } else {
      scrollShift = 0;
    }

    const parallaxX = pointer.active ? (pointer.x - width / 2) * 0.012 : 0;
    const parallaxY = pointer.active ? (pointer.y - height / 2) * 0.012 : 0;
    const offsetX = ((parallaxX % SPACING) + SPACING) % SPACING;
    const offsetY = (((parallaxY - scrollShift) % SPACING) + SPACING) % SPACING;

    const cols = Math.ceil(width / SPACING) + 2;
    const rows = Math.ceil(height / SPACING) + 2;

    const centerX = width / 2;
    const fadeStart = Math.min(centerX, CONTENT_HALF);
    const invFade = 1 / SIDE_FADE;

    const sideFactor = x => {
      const t = Math.min(1, Math.max(0, (Math.abs(x - centerX) - fadeStart) * invFade));
      const s = t * t * (3 - 2 * t);
      return CENTER_FACTOR + (SIDE_FACTOR - CENTER_FACTOR) * s;
    };

    // Connection lines to the cursor first, so dots sit on top.
    if (animate && pointer.active) {
      ctx.strokeStyle = `rgb(${rgb})`;
      ctx.lineWidth = 0.6;
      for (let iy = -1; iy <= rows; iy++) {
        for (let ix = -1; ix <= cols; ix++) {
          const x = ix * SPACING + offsetX;
          const y = iy * SPACING + offsetY;
          const dist = Math.hypot(x - pointer.x, y - pointer.y);
          if (dist >= POINTER_RADIUS) continue;

          const force = 1 - dist / POINTER_RADIUS;
          const ease = force * force * (3 - 2 * force);
          ctx.globalAlpha = Math.min(0.22, ease * 0.15 * sideFactor(x));
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(pointer.x, pointer.y);
          ctx.stroke();
        }
      }
    }

    ctx.fillStyle = `rgb(${rgb})`;

    for (let iy = -1; iy <= rows; iy++) {
      for (let ix = -1; ix <= cols; ix++) {
        const x = ix * SPACING + offsetX;
        const y = iy * SPACING + offsetY;

        const wave =
          (Math.sin(x * 0.018 + y * 0.012 + time * 0.7) * 0.5 + 0.5) *
          (Math.sin(x * 0.006 - y * 0.015 - time * 0.35) * 0.5 + 0.5);

        let alpha = BASE_ALPHA + wave * WAVE_ALPHA;
        let radius = 1;

        if (animate && pointer.active) {
          const dist = Math.hypot(x - pointer.x, y - pointer.y);
          if (dist < POINTER_RADIUS) {
            const force = 1 - dist / POINTER_RADIUS;
            const ease = force * force * (3 - 2 * force);
            alpha += ease * 0.42;
            radius += ease * 1.15;
          }
        }

        ctx.globalAlpha = Math.min(0.75, alpha * sideFactor(x));
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.globalAlpha = 1;
  };

  const frame = time => {
    if (!running) return;
    draw(time);
    rafId = requestAnimationFrame(frame);
  };

  const start = () => {
    if (running || reduceMotion.matches || document.hidden) return;
    running = true;
    rafId = requestAnimationFrame(frame);
  };

  const stop = () => {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = null;
  };

  window.addEventListener('resize', resize);

  window.addEventListener(
    'pointermove',
    e => {
      if (e.pointerType === 'touch') return;
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    },
    { passive: true }
  );

  document.addEventListener('mouseleave', () => {
    pointer.active = false;
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else start();
  });

  const onMotionChange = () => {
    stop();
    if (reduceMotion.matches) draw(0);
    else start();
  };
  if (reduceMotion.addEventListener) reduceMotion.addEventListener('change', onMotionChange);
  else if (reduceMotion.addListener) reduceMotion.addListener(onMotionChange);

  new MutationObserver(() => {
    readTheme();
    if (reduceMotion.matches) draw(0);
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  resize();
  start();
}
