// ASCEND website behaviour: navigation, reveal animations, showcase tabs and the waitlist form.
(() => {
  'use strict';

  // ---- Site details. Leave empty until real accounts exist; empty entries are not shown. ----
  const SITE = {
    contactEmail: '', // e.g. 'hello@yourdomain.com'
    socials: [
      // { label: 'Instagram', url: 'https://instagram.com/…' },
    ],
  };

  const STORAGE_KEY = 'ascend-waitlist';
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => Array.from(root.querySelectorAll(s));
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.documentElement.classList.add('js');

  // ---- Nav ----
  const nav = $('[data-nav]');
  const onScroll = () => nav && nav.classList.toggle('is-scrolled', window.scrollY > 8);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  const toggle = $('[data-menu-toggle]');
  const menu = $('[data-menu]');
  const setMenu = (open) => {
    if (!toggle || !menu) return;
    toggle.setAttribute('aria-expanded', String(open));
    menu.hidden = !open;
  };
  toggle?.addEventListener('click', () => setMenu(toggle.getAttribute('aria-expanded') !== 'true'));
  menu?.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });

  // Highlight the nav link for the section in view.
  const links = $$('.nav__links a');
  const sections = links.map((a) => $(a.getAttribute('href'))).filter(Boolean);
  if ('IntersectionObserver' in window && sections.length) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        links.forEach((a) => a.classList.toggle('is-active', a.getAttribute('href') === `#${en.target.id}`));
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    sections.forEach((s) => io.observe(s));
  }

  // ---- Reveal on scroll ----
  const revealables = $$('.reveal, .hero__visual, .card, .mini');
  if ('IntersectionObserver' in window && !reduced) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    // Stagger siblings that reveal together.
    $$('.bento, .steps, .perks, .faq__list').forEach((group) => {
      $$(':scope > .reveal', group).forEach((el, i) => el.style.setProperty('--delay', `${Math.min(i, 6) * 70}ms`));
    });
    revealables.forEach((el) => io.observe(el));
  } else {
    revealables.forEach((el) => el.classList.add('is-in'));
  }

  // ---- Habit heatmap (deterministic pattern that ends in a 21-day streak) ----
  const heat = $('[data-heat]');
  if (heat) {
    const cells = 56;
    const seed = [0, 2, 1, 3, 0, 2, 4, 1, 0, 3, 2, 0, 1, 2, 3, 1, 0, 2, 4, 2, 1, 3, 0, 1, 2, 3, 2, 4, 1, 0, 2, 3, 1, 2];
    for (let i = 0; i < cells; i++) {
      const cell = document.createElement('i');
      const streakDay = i >= cells - 21;
      cell.dataset.l = String(streakDay ? 2 + ((i * 7) % 3) : seed[i % seed.length]);
      cell.style.transitionDelay = `${i * 12}ms`;
      heat.appendChild(cell);
    }
  }

  // ---- Card spotlight ----
  $$('.card').forEach((card) => {
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${e.clientX - r.left}px`);
      card.style.setProperty('--my', `${e.clientY - r.top}px`);
    });
  });

  // ---- Hero phone tilt (pointer devices only) ----
  const tilt = $('[data-tilt]');
  if (tilt && !reduced && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    const hero = $('.hero');
    hero.addEventListener('pointermove', (e) => {
      const r = hero.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      tilt.style.transform = `rotateY(${x * 10}deg) rotateX(${-y * 8}deg)`;
    });
    hero.addEventListener('pointerleave', () => { tilt.style.transform = ''; });
  }

  // ---- Showcase tabs ----
  const showcase = $('[data-showcase]');
  if (showcase) {
    const tabs = $$('[role="tab"]', showcase);
    const img = $('[data-shot-img]', showcase);
    const cap = $('[data-shot-cap]', showcase);
    const panel = $('[role="tabpanel"]', showcase);
    // Warm the cache so switching is instant.
    const preload = () => tabs.forEach((t) => { const i = new Image(); i.src = `/assets/shots/${t.dataset.shot}.webp`; });
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((en) => { if (en[0].isIntersecting) { preload(); io.disconnect(); } }, { rootMargin: '400px' });
      io.observe(showcase);
    }
    const select = (tab, focus) => {
      tabs.forEach((t) => {
        const on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
      });
      panel.setAttribute('aria-labelledby', tab.id);
      const src = `/assets/shots/${tab.dataset.shot}.webp`;
      const label = tab.textContent.replace(/\s+/g, ' ').trim();
      cap.textContent = tab.dataset.cap || '';
      if (focus) tab.focus();
      tab.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
      if (img.getAttribute('src') === src) return;
      img.classList.add('is-swapping');
      setTimeout(() => {
        img.src = src;
        img.alt = `ASCEND app screen: ${label}`;
        const done = () => img.classList.remove('is-swapping');
        if (img.complete) requestAnimationFrame(done); else img.addEventListener('load', done, { once: true });
      }, reduced ? 0 : 180);
    };
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => select(tab, false));
      tab.addEventListener('keydown', (e) => {
        const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
        if (e.key in keys) { e.preventDefault(); select(tabs[(i + keys[e.key] + tabs.length) % tabs.length], true); }
        if (e.key === 'Home') { e.preventDefault(); select(tabs[0], true); }
        if (e.key === 'End') { e.preventDefault(); select(tabs[tabs.length - 1], true); }
      });
    });
  }

  // ---- Footer details ----
  const year = $('[data-year]');
  if (year) year.textContent = String(new Date().getFullYear());
  const contact = $('[data-contact]');
  if (contact) {
    if (SITE.contactEmail) {
      const a = document.createElement('a');
      a.href = `mailto:${SITE.contactEmail}`;
      a.textContent = SITE.contactEmail;
      contact.appendChild(a);
    } else {
      const p = document.createElement('p');
      p.textContent = 'Already on the list? Your confirmation screen lets you leave at any time.';
      contact.appendChild(p);
    }
  }
  const socials = $('[data-socials]');
  if (socials) {
    SITE.socials.filter((s) => s.url).forEach((s) => {
      const a = document.createElement('a');
      a.href = s.url; a.textContent = s.label; a.target = '_blank'; a.rel = 'noopener noreferrer';
      socials.appendChild(a);
    });
  }

  // ---- Waitlist ----
  const box = $('[data-waitlist]');
  if (!box) return;
  const form = $('[data-form]', box);
  const success = $('[data-success]', box);
  const submit = $('[data-submit]', box);
  const msg = $('[data-form-msg]', box);
  const email = $('#wl-email', box);
  const name = $('#wl-name', box);
  const consent = $('#wl-consent', box);
  const emailErr = $('#wl-email-err', box);
  const consentErr = $('#wl-consent-err', box);
  const shownAt = Date.now();

  const params = new URLSearchParams(location.search);
  const source = params.get('utm_source') || (document.referrer && !document.referrer.startsWith(location.origin) ? safeHost(document.referrer) : '');

  function safeHost(u) { try { return new URL(u).hostname; } catch { return ''; } }
  const read = () => { try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); } catch { return null; } };
  const write = (v) => { try { v ? localStorage.setItem(STORAGE_KEY, JSON.stringify(v)) : localStorage.removeItem(STORAGE_KEY); } catch { /* private mode */ } };

  const setMsg = (text, kind = 'error') => { msg.textContent = text; msg.className = `form__msg is-${kind}`; };
  const setFieldError = (input, el, text) => {
    el.textContent = text;
    if (text) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
  };
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  email.addEventListener('input', () => { if (email.getAttribute('aria-invalid')) setFieldError(email, emailErr, ''); setMsg('', 'info'); });
  email.addEventListener('blur', () => { if (email.value.trim() && !EMAIL_RE.test(email.value.trim())) setFieldError(email, emailErr, 'That email address doesn’t look right.'); });
  consent.addEventListener('change', () => setFieldError(consent, consentErr, ''));

  function showSuccess({ code, firstName, emailed = false, returning = false }) {
    form.hidden = true;
    success.hidden = false;
    $('[data-success-eyebrow]', box).textContent = firstName ? `WELCOME, ${firstName.toUpperCase()}` : 'WELCOME, FOUNDER';
    $('[data-success-sub]', box).textContent = returning
      ? 'Welcome back. Your spot is saved.'
      : 'Your spot is saved. Here’s what happens next.';
    $('[data-next-now]', box).textContent = returning
      ? 'Your welcome email is in your inbox. Check spam if you can’t find it.'
      : emailed
        ? 'Check your inbox. Your welcome email is on its way.'
        : 'You’re confirmed. Keep an eye on your inbox for launch news.';
    $('[data-leave]', box).hidden = !code;
  }

  // Returning visitor: show their saved spot if it still exists.
  const saved = read();
  if (saved && saved.code) {
    showSuccess({ ...saved, returning: true });
    fetch(`/api/waitlist?code=${encodeURIComponent(saved.code)}`, { headers: { Accept: 'application/json' } })
      .then((r) => { if (r.status === 404) { write(null); location.reload(); } })
      .catch(() => {});
  }

  async function leave(code, { fromEmail = false } = {}) {
    const res = await fetch(`/api/waitlist?code=${encodeURIComponent(code)}`, { method: 'DELETE' });
    if (!(res.ok || res.status === 404)) throw new Error('failed');
    const mine = read();
    if (!mine || mine.code === code) write(null);
    success.hidden = true;
    form.hidden = false;
    form.reset();
    setMsg(fromEmail && res.status === 404
      ? 'You’re not on the waitlist anymore. You can rejoin any time.'
      : 'You’ve been removed from the waitlist. You can rejoin any time.', 'info');
  }

  // One-click leave from the link in the welcome email: /?leave=CODE
  const leaveCode = (params.get('leave') || '').trim().toUpperCase();
  if (/^[A-F0-9]{10}$/.test(leaveCode)) {
    history.replaceState(null, '', `${location.pathname}#join`);
    requestAnimationFrame(() => box.scrollIntoView({ block: 'center' }));
    if (window.confirm('Leave the ASCEND waitlist? We’ll delete your email and stop sending you updates.')) {
      leave(leaveCode, { fromEmail: true }).catch(() => setMsg('We couldn’t remove you right now. Please try the link again in a moment.'));
    }
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    setMsg('', 'info');
    const value = email.value.trim();
    let bad = false;
    if (!value) { setFieldError(email, emailErr, 'Please enter your email address.'); bad = true; }
    else if (!EMAIL_RE.test(value) || value.length > 254) { setFieldError(email, emailErr, 'That email address doesn’t look right.'); bad = true; }
    if (!consent.checked) { setFieldError(consent, consentErr, 'Please tick the box to agree to the privacy notice.'); bad = !bad ? 'consent' : bad; }
    if (bad) { (bad === 'consent' ? consent : email).focus(); return; }

    submit.classList.add('is-loading');
    submit.disabled = true;
    submit.setAttribute('aria-busy', 'true');
    $('.btn__label', submit).textContent = 'Joining…';

    const payload = {
      email: value,
      firstName: name.value.trim(),
      consent: true,
      company: $('#wl-company', box).value,
      elapsed: Date.now() - shownAt,
      source: source || undefined,
    };

    try {
      const res = await fetch('/api/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 201 || (res.ok && data.status === 'joined')) {
        const entry = { code: data.code, firstName: payload.firstName || '' };
        if (data.code) write(entry);
        showSuccess({ ...entry, emailed: data.emailed === true });
        success.focus();
        if (!reduced) success.scrollIntoView({ block: 'center', behavior: 'smooth' });
        return;
      }
      if (res.status === 409) { setMsg(data.error || 'You’re already on the list with this email.', 'info'); return; }
      if (data.field === 'email') { setFieldError(email, emailErr, data.error); email.focus(); return; }
      if (data.field === 'consent') { setFieldError(consent, consentErr, data.error); consent.focus(); return; }
      setMsg(data.error || 'Something went wrong. Please try again.');
    } catch {
      setMsg('We couldn’t reach the server. Check your connection and try again.');
    } finally {
      submit.classList.remove('is-loading');
      submit.disabled = false;
      submit.removeAttribute('aria-busy');
      $('.btn__label', submit).textContent = 'Join the waitlist';
    }
  });

  // Leave the waitlist from the confirmation card
  $('[data-leave]', box).addEventListener('click', async () => {
    const entry = read();
    if (!entry?.code) return;
    if (!window.confirm('Leave the ASCEND waitlist? We’ll delete your email and stop sending you updates.')) return;
    try { await leave(entry.code); }
    catch { window.alert('We couldn’t remove you right now. Please try again in a moment.'); }
  });

  // ---- Privacy-friendly analytics (cookieless Vercel Web Analytics) ----
  // Off on localhost and for visitors who send Do Not Track or Global Privacy Control.
  const optOut = navigator.doNotTrack === '1' || navigator.globalPrivacyControl === true;
  const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  if (document.documentElement.dataset.analytics === 'vercel' && !optOut && !isLocal) {
    window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
    const s = document.createElement('script');
    s.defer = true; s.src = '/_vercel/insights/script.js';
    document.head.appendChild(s);
  }
})();
