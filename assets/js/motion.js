// ASCEND motion: headline reveal, HUD text decode, count-ups, scroll-linked kinetic type,
// the rank ladder climb, phone parallax, the final headline fill and magnetic buttons.
// Everything is skipped when the visitor prefers reduced motion.
(() => {
  'use strict';
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  if (reduced) { document.documentElement.classList.add('no-motion'); return; }
  document.documentElement.classList.add('motion');

  // ---- Hero headline: split into words, each rises out of a mask ----
  const title = $('.hero__title');
  if (title) {
    const words = title.textContent.trim().split(/\s+/);
    title.setAttribute('aria-label', title.textContent.trim());
    // Built with DOM APIs (not innerHTML) so the strict CSP still allows the --i styles.
    title.textContent = '';
    words.forEach((w, i) => {
      const outer = document.createElement('span');
      outer.className = 'w';
      outer.setAttribute('aria-hidden', 'true');
      const inner = document.createElement('span');
      inner.textContent = w;
      inner.style.setProperty('--i', String(i));
      outer.appendChild(inner);
      title.append(outer, i < words.length - 1 ? ' ' : '');
    });
    title.classList.remove('reveal');
    requestAnimationFrame(() => requestAnimationFrame(() => title.classList.add('is-split')));
  }

  // ---- HUD decode: letters scramble before settling ----
  const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#/+-';
  function decode(el) {
    const final = el.textContent;
    const len = final.length;
    const start = performance.now();
    const dur = Math.min(900, 300 + len * 22);
    el.style.minWidth = `${el.offsetWidth}px`;
    const tick = (now) => {
      const p = Math.min(1, (now - start) / dur);
      const settled = Math.floor(p * len);
      let out = '';
      for (let i = 0; i < len; i++) {
        const c = final[i];
        out += i < settled || c === ' ' || c === '·' ? c : GLYPHS[(Math.random() * GLYPHS.length) | 0];
      }
      el.textContent = out;
      if (p < 1) requestAnimationFrame(tick); else { el.textContent = final; el.style.minWidth = ''; }
    };
    requestAnimationFrame(tick);
  }

  // ---- Count-ups ----
  function countUp(el) {
    const raw = el.dataset.countTo ?? el.firstChild?.nodeValue ?? '';
    const m = String(raw).match(/^([+]?)([\d,]+)$/);
    if (!m) return;
    const target = Number(m[2].replace(/,/g, ''));
    const pad = m[2].length > 1 && m[2].startsWith('0') ? m[2].length : 0;
    const node = el.firstChild;
    const start = performance.now();
    const dur = 1100 + Math.min(900, target / 30);
    const fmt = (n) => m[1] + (pad ? String(n).padStart(pad, '0') : n.toLocaleString('en-US'));
    const tick = (now) => {
      const p = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - p, 4);
      node.nodeValue = fmt(Math.round(target * eased));
      if (p < 1) requestAnimationFrame(tick);
    };
    node.nodeValue = fmt(0);
    requestAnimationFrame(tick);
  }

  const onView = (els, fn, opts = {}) => {
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.isIntersecting) { fn(e.target); io.unobserve(e.target); }
    }), { threshold: opts.threshold ?? 0.4, rootMargin: opts.rootMargin ?? '0px' });
    els.forEach((el) => io.observe(el));
  };
  onView($$('.kicker, .feature__n, .step__n, .readout dt'), decode, { threshold: 0.8 });
  onView($$('.fact b, .readout dd'), (el) => countUp(el));
  onView($$('.ladder__row:not(.ladder__row--head) span:nth-child(2)'), countUp, { threshold: 1 });

  // ---- Feature rows: hairline draws across, title slides in ----
  onView($$('.feature, .perk, .qa, .step'), (el) => el.classList.add('is-drawn'), { threshold: 0.25 });

  // ---- Magnetic buttons ----
  if (fine) {
    $$('.btn--lg, .nav__cta').forEach((btn) => {
      btn.addEventListener('pointermove', (e) => {
        const r = btn.getBoundingClientRect();
        const x = (e.clientX - r.left - r.width / 2) * 0.18;
        const y = (e.clientY - r.top - r.height / 2) * 0.28;
        btn.style.transform = `translate(${x}px, ${y}px)`;
      });
      btn.addEventListener('pointerleave', () => { btn.style.transform = ''; });
    });
  }

  // ---- Scroll-linked effects, one rAF loop ----
  const bar = $('[data-progress]');
  const bands = $$('[data-band]');
  const ladder = $('.ladder');
  const rows = ladder ? $$('.ladder__row:not(.ladder__row--head)', ladder) : [];
  const meter = $('[data-ladder-meter]');
  const device = $('.hero__device .device');
  const finalTitle = $('.final__title');
  let ticking = false;

  const progressOf = (el, startAt = 0.85, endAt = 0.35) => {
    const r = el.getBoundingClientRect();
    const vh = window.innerHeight;
    const start = vh * startAt;          // element top reaches this line → 0
    const end = vh * endAt - r.height;   // element bottom passes this line → 1
    return Math.min(1, Math.max(0, (start - r.top) / (start - end)));
  };

  function frame() {
    ticking = false;
    const y = window.scrollY;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    if (bar) bar.style.transform = `scaleX(${max > 0 ? y / max : 0})`;

    bands.forEach((band) => {
      const r = band.getBoundingClientRect();
      if (r.bottom < -200 || r.top > window.innerHeight + 200) return;
      const t = (window.innerHeight - r.top) / (window.innerHeight + r.height);
      const dir = Number(band.dataset.band);
      band.style.transform = `translate3d(${(dir * (t - 0.5) * 38).toFixed(2)}%, 0, 0)`;
    });

    if (ladder) {
      const p = progressOf(ladder, 0.8, 0.55);
      const lit = Math.round(p * rows.length);
      rows.forEach((row, i) => row.classList.toggle('is-lit', i < lit));
      if (meter) meter.style.transform = `scaleY(${p})`;
    }

    if (device && y < window.innerHeight * 1.5) {
      device.style.setProperty('--py', `${(y * -0.08).toFixed(1)}px`);
    }

    if (finalTitle) {
      const p = progressOf(finalTitle, 0.95, 0.5);
      finalTitle.style.setProperty('--fill', `${(p * 100).toFixed(1)}%`);
    }
  }
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  frame();
})();
