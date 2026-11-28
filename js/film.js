/* The 33-second film: starts by itself (muted), loops, and shows captions in the site language.
   The video has no text in it; the captions are drawn here so they can be in any language. */
(function () {
  const APN = window.APN = window.APN || {};
  const CAPS = [
    [0, 5, 'One network for every property.', 'Aether Property Networks connects owners and managers with vetted, certified field professionals.'],
    [5, 10, 'Turnovers that run themselves.', 'Short-term rental resets, restocks and re-keys, dispatched the moment a guest checks out.'],
    [10, 15, 'Grounds measured from the sky.', 'Satellite measurement separates building from land, so every quote is exact before anyone arrives.'],
    [15, 20, 'One price structure. Everywhere.', 'Three clear tiers per square foot in every sector. No surprises on the invoice.'],
    [20, 25, 'Paid when the work is proven.', 'Funds are held in escrow and released only after ten-photo verification.'],
    [25, 30, 'Our vision', 'Property care that is transparent, verified and fair to the people who do the work.'],
    [30, 33.5, '', 'A division of Environmental Wellness Lab Groups Inc']
  ];
  APN.FILM_CAPS = CAPS;
  let el = null, vid, ft, fs, cap, btn, idx = -2, want = true, visible = false, raf = 0;
  const reduce = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tr = (s) => (APN.i18n ? APN.i18n.tr(s) : s);
  const label = () => tr(vid && vid.paused ? 'Play film' : 'Pause film');

  function build(src, poster) {
    el = document.createElement('div'); el.className = 'film'; el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Our goals and vision, 33 second film');
    el.innerHTML = '<video muted loop playsinline preload="auto" aria-hidden="true"></video><div class="fcap" aria-hidden="true"><div class="ft"></div><div class="fs"></div></div><button type="button" class="fpp"></button>';
    vid = el.querySelector('video'); vid.muted = true; vid.defaultMuted = true; vid.poster = poster; vid.src = src;
    cap = el.querySelector('.fcap'); ft = el.querySelector('.ft'); fs = el.querySelector('.fs'); btn = el.querySelector('.fpp');
    btn.onclick = () => { if (vid.paused) { want = true; vid.play().catch(() => {}); } else { want = false; vid.pause(); } sync(); };
    ['play', 'pause'].forEach((e) => vid.addEventListener(e, sync));
    if ('IntersectionObserver' in window) new IntersectionObserver((es) => { visible = es[0].isIntersecting; go(); }, { threshold: 0.35 }).observe(el); else { visible = true; }
    document.addEventListener('visibilitychange', go);
    if (APN.i18n) APN.i18n.listeners.push(() => { idx = -2; show(); sync(); });
    want = !reduce();
  }
  const go = () => { if (!vid) return; if (want && visible && !document.hidden) { if (vid.paused) vid.play().catch(() => { want = false; sync(); }); } else if (!vid.paused && (!visible || document.hidden)) vid.pause(); };
  const sync = () => { if (!btn) return; const p = vid.paused; btn.textContent = p ? '▶' : '❚❚'; btn.setAttribute('aria-label', label()); el.classList.toggle('paused', p); };
  function show() {
    const t = vid.currentTime || 0; let i = CAPS.findIndex((c) => t >= c[0] && t < c[1]); if (i < 0) i = t >= 33 ? CAPS.length - 1 : 0;
    if (i === idx) return; idx = i; const c = CAPS[i];
    cap.classList.remove('in'); cap.classList.toggle('end', i === CAPS.length - 1);
    ft.textContent = c[2] ? tr(c[2]) : ''; fs.textContent = tr(c[3]);
    void cap.offsetWidth; cap.classList.add('in');
  }
  const loop = () => { show(); raf = requestAnimationFrame(loop); };
  APN.film = {
    /* put the one film player into the page slot; it keeps playing across page redraws */
    mount(slot, src, poster) {
      if (!slot) return;
      if (!el) { build(src, poster); loop(); }
      slot.appendChild(el); idx = -2; show(); sync(); go();
    }
  };
})();
