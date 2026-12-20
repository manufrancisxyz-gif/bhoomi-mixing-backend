// One rAF loop runs the page: Lenis advances first, then the sand field reads its own
// scroll progress and writes styles. Content is visible without this file.
(() => {
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const range = (v, a, b) => clamp((v - a) / (b - a));
  const smoothstep = (t) => t * t * (3 - 2 * t);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- engine ----------
  const subs = new Set();
  let lenis = null;
  if (!reduce && window.Lenis) lenis = new Lenis({ lerp: 0.09, smoothWheel: true, wheelMultiplier: 0.9 });
  const loop = (time) => { lenis?.raf(time); subs.forEach((fn) => fn(time)); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  const go = (y) => (lenis ? lenis.scrollTo(y, { duration: 1.6 }) : window.scrollTo({ top: y }));

  // ---------- reveals ----------
  const reveals = document.querySelectorAll('[data-reveal]');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
    }, { rootMargin: '0px 0px -10% 0px' });
    reveals.forEach((el) => io.observe(el));
  } else reveals.forEach((el) => el.classList.add('is-in'));
  setTimeout(() => reveals.forEach((el) => el.classList.add('is-in')), 4000);

  // ---------- the sand field: hero, then one sand pattern per release ----------
  const field = document.getElementById('field');
  const canvas = field?.querySelector('.field-sand');
  const items = field ? [...field.querySelectorAll('.rel-list > li')] : [];
  if (!field || !canvas || !items.length || !window.Sand) {
    bindLinks(null);
    return;
  }

  // 0.00–0.03  the hero holds; the sand finds the label's own figure
  // 0.03–0.10  the hero lifts away while the sand starts to shift
  // 0.08–0.14  the release list arrives
  // 0.12–0.97  one window per release: hold on its pattern for 40%, then morph into the next
  const BEATS = { heroOut: [0.03, 0.1], relIn: [0.08, 0.14], dig: [0.12, 0.97], hold: 0.4 };
  const HERO_MODE = [2, 5];
  const PAIRS = [[3, 7], [1, 6], [4, 7], [2, 9], [3, 5], [1, 4], [5, 8], [3, 10], [6, 9], [1, 8], [2, 7], [4, 9]];
  const modes = items.map((_, i) => PAIRS[i % PAIRS.length]);

  const hero = field.querySelector('[data-beat="hero"]');
  const rel = field.querySelector('[data-beat="releases"]');
  const yearEl = field.querySelector('[data-year]');
  const modeEl = field.querySelector('[data-mode]');
  const sand = Sand(canvas, { pointerHost: field });
  sand.set(HERO_MODE);

  document.documentElement.classList.add('field-on');
  field.style.setProperty('--rel-count', items.length);

  let current = -1, last = -1;
  function setCurrent(i) {
    if (i === current) return;
    current = i;
    items.forEach((li, k) => {
      li.classList.toggle('is-current', k === i);
      li.classList.toggle('is-above', k < i);
      li.classList.toggle('is-below', k > i);
      li.toggleAttribute('inert', k !== i);
    });
    yearEl.textContent = items[i].dataset.year;
  }
  const showMode = (m) => { const s = `${m[0]} : ${m[1]}`; if (modeEl.textContent !== s) modeEl.textContent = s; };

  function render() {
    const rect = field.getBoundingClientRect();
    const vh = window.innerHeight;
    if (rect.bottom < 0 || rect.top > vh) return;
    const p = clamp(-rect.top / Math.max(1, rect.height - vh));
    if (Math.abs(p - last) < 0.00005) return;
    last = p;

    const out = smoothstep(range(p, ...BEATS.heroOut));
    hero.style.opacity = String(1 - out);
    hero.style.transform = `translate3d(0, ${(-out * 8).toFixed(2)}vh, 0)`;
    hero.toggleAttribute('inert', out > 0.6);
    const inn = smoothstep(range(p, ...BEATS.relIn));
    rel.style.opacity = String(inn);
    rel.style.transform = `translate3d(0, ${((1 - inn) * 6).toFixed(2)}vh, 0)`;
    rel.toggleAttribute('inert', inn < 0.4);

    if (p < BEATS.dig[0]) {
      sand.set(HERO_MODE, modes[0], smoothstep(range(p, 0.04, 0.12)));
      showMode(p < 0.08 ? HERO_MODE : modes[0]);
      setCurrent(0);
      return;
    }
    const g = range(p, ...BEATS.dig) * (items.length - 1);
    const i = Math.min(items.length - 2, Math.floor(g));
    const travel = smoothstep(range(g - i, BEATS.hold, 1));
    sand.set(modes[i], modes[i + 1], travel);
    const now = Math.round(i + travel);
    showMode(modes[now]);
    setCurrent(now);
  }
  render();
  subs.add(render);
  addEventListener('resize', () => { last = -1; });
  bindLinks(field);

  // "Releases" links land where the release list has arrived, not at the top of the pinned stage
  function bindLinks(f) {
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[href^="#"]');
      if (!a) return;
      const id = a.getAttribute('href');
      if (id === '#releases' && f) {
        e.preventDefault();
        go(f.offsetTop + (f.offsetHeight - innerHeight) * (BEATS.dig[0] + 0.01));
        return;
      }
      const target = id.length > 1 && document.querySelector(id);
      if (!target || !lenis) return;
      e.preventDefault();
      lenis.scrollTo(target, { duration: 1.4, offset: -72 });
    });
  }
})();
