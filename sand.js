// Bhoomi sand: grains on a vibrating plate. Where the plate shakes hard, grains are thrown about;
// where it is still (the nodal lines of a Chladni figure) they come to rest. Grains glide downhill
// into those lines, then the plate goes to sleep: once settled, nothing on screen moves.
(() => {
  const PI = Math.PI;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');

  // Chladni field of a square plate, modes n and m. Range about -2..2.
  const chladni = (n, m, u, v) => Math.cos(n * PI * u) * Math.cos(m * PI * v) - Math.cos(m * PI * u) * Math.cos(n * PI * v);

  // Hold the simulation until the page has painted, so it never delays the first view.
  let ready = false; const waiting = [];
  const go = () => { ready = true; waiting.splice(0).forEach((f) => f()); };
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 200));
  if (document.readyState === 'complete') idle(go); else addEventListener('load', () => idle(go), { once: true });

  function Sand(canvas, opts = {}) {
    const ctx = canvas.getContext('2d');
    const css = getComputedStyle(document.documentElement);
    const tok = (n) => css.getPropertyValue(n).trim();
    const GROUND = tok('--color-paper'), GLOW = tok('--color-accent'), SAND = tok('--color-ink-2'), DUST = tok('--color-muted');
    const small = innerWidth < 700;
    const N = opts.count || (small ? 3500 : 7000);
    const x = new Float32Array(N), y = new Float32Array(N), b = new Uint8Array(N);
    for (let i = 0; i < N; i++) { x[i] = Math.random(); y[i] = Math.random(); }

    let W = 0, H = 0, dpr = 1, running = false, visible = true, asleep = false, raf = 0;
    let A = [1, 4], B = [1, 4], t = 0; // blend from mode A to mode B by t
    let px = -1, py = -1, pAge = 99; // pointer in plate units
    let heat = 1, calm = 0; // heat: how much grains still wander; calm: frames with almost no movement

    function resize() {
      dpr = Math.min(devicePixelRatio || 1, 1.75);
      W = canvas.clientWidth; H = canvas.clientHeight;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();
    }

    function field(u, v) {
      const fa = chladni(A[0], A[1], u, v);
      if (t <= 0) return fa;
      return fa * (1 - t) + chladni(B[0], B[1], u, v) * t;
    }

    // Grains glide downhill toward the still lines instead of jittering, then stop.
    function step() {
      const aspect = W / Math.max(1, H);
      const e = 0.0025, rate = 0.00012, cap = 0.0035;
      let moved = 0;
      for (let i = 0; i < N; i++) {
        let u = x[i], v = y[i];
        const f = field(u, v), a = Math.abs(f) * 0.5;
        // descend f squared: the pull fades to nothing on the line itself, so grains stop instead of rocking across it
        const gu = (field(u + e, v) - field(u - e, v)) / (2 * e);
        const gv = (field(u, v + e) - field(u, v - e)) / (2 * e);
        let du = -f * gu * rate / Math.max(1, aspect * 0.8), dv = -f * gv * rate;
        const m = Math.hypot(du, dv); if (m > cap) { du *= cap / m; dv *= cap / m; }
        // a little wandering while the plate is warm, so grains can leave flat spots
        if (heat > 0.01) { const n = a * 0.01 * heat; du += (Math.random() - 0.5) * n; dv += (Math.random() - 0.5) * n; }
        if (pAge < 4) {
          const dx = (u - px) * aspect, dy = v - py, d2 = dx * dx + dy * dy;
          if (d2 < 0.006) { const d = Math.sqrt(d2) + 1e-4, f = (0.078 - d) * 0.05; du += (dx / d) * f / aspect; dv += (dy / d) * f; }
        }
        u += du; v += dv;
        if (u < 0) u = -u; else if (u > 1) u = 2 - u;
        if (v < 0) v = -v; else if (v > 1) v = 2 - v;
        x[i] = u; y[i] = v;
        moved = Math.max(moved, Math.abs(du) + Math.abs(dv));
        b[i] = a < 0.03 ? 0 : a < 0.14 ? 1 : 2;
      }
      heat *= 0.97; pAge++;
      calm = moved < 0.0004 && heat < 0.05 && pAge > 4 ? calm + 1 : 0;
    }

    function draw() {
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = GROUND; ctx.fillRect(0, 0, W, H);
      // moving grains are faint; resting grains carry the figure; only the stillest ones are lime
      const passes = [[2, DUST, 1.1, 0.16], [1, SAND, 1.3, 0.5], [0, GLOW, 1.5, 0.75]];
      for (const [bucket, col, size, al] of passes) {
        ctx.fillStyle = col; ctx.globalAlpha = al;
        for (let i = 0; i < N; i++) if (b[i] === bucket) ctx.fillRect(x[i] * W, y[i] * H, size, size);
      }
      ctx.globalAlpha = 1;
    }

    function settle(n = 160) { heat = 0.6; for (let i = 0; i < n; i++) step(); heat = 0; draw(); }

    function frame() {
      if (!running) return;
      step(); draw();
      if (calm > 20) { asleep = true; running = false; return; } // still: stop drawing entirely
      raf = requestAnimationFrame(frame);
    }
    function update() {
      if (!ready) { if (!waiting.includes(update)) waiting.push(update); return; }
      const go = visible && !asleep && !reduce.matches && !document.hidden;
      if (go && !running) { running = true; raf = requestAnimationFrame(frame); }
      if (!go && running) { running = false; cancelAnimationFrame(raf); }
    }
    function wake(h = 0) { heat = Math.max(heat, h); calm = 0; asleep = false; update(); }

    if (fine.matches && opts.touchable !== false) {
      const host = opts.pointerHost || canvas;
      host.addEventListener('pointermove', (e) => {
        const r = canvas.getBoundingClientRect();
        px = (e.clientX - r.left) / r.width; py = (e.clientY - r.top) / r.height; pAge = 0;
        if (px >= 0 && px <= 1 && py >= 0 && py <= 1) wake();
      });
    }

    new ResizeObserver(() => { resize(); if (!reduce.matches) wake(); }).observe(canvas);
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; update(); }).observe(canvas);
    document.addEventListener('visibilitychange', update);
    reduce.addEventListener('change', update);
    resize();
    if (reduce.matches) settle(220);
    update();

    return {
      /** Show mode a, blending toward mode b by amount (0..1). */
      set(a, bMode = a, amount = 0) {
        const changed = a[0] !== A[0] || a[1] !== A[1] || bMode[0] !== B[0] || bMode[1] !== B[1] || Math.abs(amount - t) > 0.02;
        A = a; B = bMode; t = amount;
        if (!changed) return;
        if (reduce.matches) settle(140); else wake(0.15);
      },
    };
  }

  window.Sand = Sand;
  window.chladniModeFor = (text) => {
    // A pattern of its own for each title: a pair of plate modes picked from the title's letters
    const PAIRS = [[1, 4], [2, 5], [3, 7], [1, 6], [4, 7], [2, 9], [3, 5], [5, 8], [1, 8], [3, 10], [6, 9], [2, 7], [4, 9], [1, 10]];
    let h = 0; for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return PAIRS[h % PAIRS.length];
  };

  // Standalone plates: <canvas class="sand" data-mode="3,7">
  document.querySelectorAll('canvas.sand[data-mode]').forEach((c) => {
    const s = Sand(c, { count: Math.round(Math.min(5000, c.clientWidth * c.clientHeight / 50)) });
    s.set(c.dataset.mode.split(',').map(Number));
  });
})();
