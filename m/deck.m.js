/* HyperFrames portrait runtime — mobile-native animated deck (1080×1920).
 *
 * Same composition/clip/data-fx model as the desktop deck.js, but the canvas is a
 * portrait 1080×1920 that scales to fit the phone, and navigation adds vertical swipe.
 * No reflow / rotate / mode-toggle — this build is portrait by design.
 */
(function () {
  'use strict';

  const W = 1080, H = 1920;
  document.documentElement.classList.add('js');

  const stage = document.getElementById('stage');
  const slides = Array.from(stage.querySelectorAll('.slide'));
  const N = slides.length;
  const progress = document.getElementById('progress');
  const pageNo = document.getElementById('page-no');
  const hooks = window.HF_SLIDES || {};
  window.__timelines = window.__timelines || {};

  const STATIC = /[?&]static\b/.test(location.search);
  const prepared = new Set();
  let current = -1;
  let ambient = [];
  let playCall = null;

  /* ------------------------------------------------------------ fit the 1080×1920 stage */
  function fit() {
    const vw = document.documentElement.clientWidth || window.innerWidth;
    const vh = document.documentElement.clientHeight || window.innerHeight;
    const s = Math.min(vw / W, vh / H);
    stage.style.transform = `translate(-50%, -50%) scale(${s})`;
  }
  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', fit);
  window.addEventListener('load', fit);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', fit);
  fit();
  // re-measure after the viewport settles (device-mode / late layout can give wrong dims at first)
  requestAnimationFrame(fit);
  setTimeout(fit, 150);
  setTimeout(fit, 500);

  /* ------------------------------------------------------------ text splitting */
  function split(el, mode) {
    if (el._parts) return el._parts;
    const parts = [];
    (function walk(node) {
      Array.from(node.childNodes).forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((tok) => {
            if (!tok) return;
            if (/^\s+$/.test(tok)) { frag.appendChild(document.createTextNode(tok)); return; }
            const w = document.createElement('span');
            w.className = 'w';
            if (mode === 'chars') {
              Array.from(tok).forEach((c) => {
                const s = document.createElement('span');
                s.className = 'ch';
                s.textContent = c;
                w.appendChild(s);
                parts.push(s);
              });
            } else {
              w.textContent = tok;
              parts.push(w);
            }
            frag.appendChild(w);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1) {
          walk(n);
        }
      });
    })(el);
    el._parts = parts;
    return parts;
  }

  /* ------------------------------------------------------------ effect library (data-fx) */
  const num = (v, d) => (v == null || v === '' ? d : parseFloat(v));
  const FX = {
    none() {},
    fade: (tl, el, t, d, e) => tl.from(el, { opacity: 0, duration: d, ease: e }, t),
    rise: (tl, el, t, d, e) => tl.from(el, { opacity: 0, y: 40, duration: d, ease: e }, t),
    drop: (tl, el, t, d, e) => tl.from(el, { opacity: 0, y: -40, duration: d, ease: e }, t),
    left: (tl, el, t, d, e) => tl.from(el, { opacity: 0, x: -70, duration: d, ease: e }, t),
    right: (tl, el, t, d, e) => tl.from(el, { opacity: 0, x: 70, duration: d, ease: e }, t),
    pop: (tl, el, t, d) => tl.from(el, { opacity: 0, scale: 0.6, duration: d, ease: 'back.out(1.8)' }, t),
    zoom: (tl, el, t, d, e) => tl.from(el, { opacity: 0, scale: 1.14, filter: 'blur(14px)', duration: d, ease: e }, t),
    blur: (tl, el, t, d, e) => tl.from(el, { opacity: 0, filter: 'blur(18px)', duration: d, ease: e }, t),
    flip: (tl, el, t, d, e) => tl.from(el, { opacity: 0, rotateY: -80, transformPerspective: 900, transformOrigin: 'left center', duration: d, ease: e }, t),
    grow: (tl, el, t, d, e) => tl.from(el, { scaleX: 0, transformOrigin: 'left center', duration: d, ease: e }, t),
    growy: (tl, el, t, d, e) => tl.from(el, { scaleY: 0, transformOrigin: 'center bottom', duration: d, ease: e }, t),
    wipe: (tl, el, t, d, e) => tl.fromTo(el, { clipPath: 'inset(0% 100% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: d, ease: e }, t),
    wipeup: (tl, el, t, d, e) => tl.fromTo(el, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: d, ease: e }, t),
    chars: (tl, el, t, d, e) => tl.from(split(el, 'chars'), {
      opacity: 0, y: 60, rotateX: -80, transformOrigin: '50% 100%', duration: d, ease: e, stagger: num(el.dataset.stagger, 0.035),
    }, t),
    words: (tl, el, t, d, e) => tl.from(split(el, 'words'), {
      opacity: 0, y: 26, filter: 'blur(8px)', duration: d, ease: e, stagger: num(el.dataset.stagger, 0.06),
    }, t),
    stagger: (tl, el, t, d, e) => tl.from(Array.from(el.children), {
      opacity: 0, y: 30, duration: d, ease: e, stagger: num(el.dataset.stagger, 0.12),
    }, t),
    pops: (tl, el, t, d) => tl.from(Array.from(el.children), {
      opacity: 0, scale: 0.5, duration: d, ease: 'back.out(2)', stagger: num(el.dataset.stagger, 0.1),
    }, t),
    type(tl, el, t, d) {
      const text = el.textContent;
      const o = { n: 0 };
      tl.to(o, { n: text.length, duration: d, ease: 'none', onUpdate: () => { el.textContent = text.slice(0, Math.round(o.n)); } }, t);
    },
    count(tl, el, t, d) {
      tl.from(el, { opacity: 0, y: 24, duration: 0.5, ease: 'power2.out' }, t);
      countUp(tl, el, t, d);
    },
    draw(tl, el, t, d, e) {
      const shapes = el instanceof SVGGeometryElement
        ? [el]
        : Array.from(el.querySelectorAll('path,line,polyline,polygon,circle,ellipse,rect')).filter((p) => !p.closest('[data-nodraw]'));
      const st = num(el.dataset.stagger, 0);
      shapes.forEach((p, i) => {
        let L = 0;
        try { L = p.getTotalLength(); } catch (_) { /* not measurable */ }
        if (!L) return;
        p.style.strokeDasharray = `${L} ${L}`;
        tl.fromTo(p, { strokeDashoffset: L }, { strokeDashoffset: 0, duration: d, ease: e }, t + i * st);
      });
    },
  };
  function countUp(tl, el, t, d) {
    const to = parseFloat(el.dataset.to);
    const from = num(el.dataset.from, 0);
    const dec = num(el.dataset.dec, 0);
    const pre = el.dataset.pre || '';
    const suf = el.dataset.suf || '';
    const grouping = !('nogroup' in el.dataset);
    const fmt = (v) => pre + v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: grouping }) + suf;
    const o = { v: from };
    tl.fromTo(o, { v: from }, { v: to, duration: d, ease: 'power2.out', onUpdate: () => { el.textContent = fmt(o.v); } }, t);
  }

  const FX_DUR = { chars: 0.9, words: 0.8, count: 1.8, draw: 1.4, type: 1.2, stagger: 0.7, pops: 0.6, wipe: 1.0 };

  /* ------------------------------------------------------------ build one composition */
  function compose(i) {
    const s = slides[i];
    const id = s.dataset.compositionId;
    if (prepared.has(i)) return window.__timelines[id];
    const hook = hooks[id] || {};
    if (hook.prepare) hook.prepare(s, gsap);

    const total = num(s.dataset.duration, 8);
    const tl = gsap.timeline({ paused: true });

    const clips = Array.from(s.querySelectorAll('.clip'))
      .sort((a, b) => num(a.dataset.trackIndex, 0) - num(b.dataset.trackIndex, 0));
    clips.forEach((el) => {
      const t = num(el.dataset.start, 0);
      const dur = num(el.dataset.duration, total - t);
      const fx = el.dataset.fx || 'fade';
      const d = num(el.dataset.fxDur, FX_DUR[fx] || 0.8);
      const ease = el.dataset.ease || 'power3.out';
      el.style.zIndex = el.style.zIndex || String(10 + num(el.dataset.trackIndex, 0));
      tl.set(el, { visibility: 'visible' }, t);
      (FX[fx] || FX.fade)(tl, el, t, d, ease);
      el.querySelectorAll('.cnum').forEach((c) => countUp(tl, c, t + 0.2, 1.6));
      if (t + dur < total - 0.01) tl.to(el, { autoAlpha: 0, duration: 0.35, ease: 'power1.in' }, t + dur - 0.35);
    });

    if (hook.build) hook.build(tl, s, gsap);
    tl.set({}, {}, total);

    window.__timelines[id] = tl;
    prepared.add(i);
    return tl;
  }

  /* ------------------------------------------------------------ ambient loops */
  function stopAmbient() {
    ambient.forEach((a) => a && a.kill && a.kill());
    ambient = [];
  }
  function startAmbient(i) {
    const s = slides[i];
    const hook = hooks[s.dataset.compositionId];
    if (!hook || !hook.ambient) return;
    const out = hook.ambient(s, gsap);
    ambient = Array.isArray(out) ? out : [out];
  }

  /* ------------------------------------------------------------ navigation */
  function go(n, opts = {}) {
    n = Math.max(0, Math.min(N - 1, n));
    if (n === current && !opts.force) return;
    const prev = current;
    const back = prev > n;
    current = n;

    if (playCall) { playCall.kill(); playCall = null; }
    stopAmbient();

    if (prev >= 0 && prev !== n) {
      const ps = slides[prev];
      const ptl = window.__timelines[ps.dataset.compositionId];
      gsap.killTweensOf(ps);
      gsap.to(ps, {
        opacity: 0, scale: back ? 1.025 : 0.975, filter: 'blur(10px)', duration: 0.42, ease: 'power2.in',
        onComplete: () => {
          if (current !== prev) ps.classList.remove('active');
          gsap.set(ps, { clearProps: 'opacity,filter,transform' });
          if (ptl) ptl.pause();
        },
      });
    }

    const s = slides[n];
    s.classList.add('active');
    gsap.killTweensOf(s);
    const tl = compose(n);
    if (STATIC) {
      if (prev >= 0 && prev !== n) { slides[prev].classList.remove('active'); gsap.set(slides[prev], { clearProps: 'all' }); }
      gsap.set(s, { opacity: 1, clearProps: 'filter,transform' });
      tl.progress(1).pause();
      updateChrome(n);
      return;
    }
    const enterDelay = prev >= 0 && prev !== n ? 0.22 : 0;
    gsap.fromTo(s,
      { opacity: 0, scale: back ? 0.975 : 1.025, filter: 'blur(10px)' },
      { opacity: 1, scale: 1, filter: 'blur(0px)', duration: 0.6, delay: enterDelay, ease: 'power2.out', clearProps: 'filter,transform' });

    if (back && !opts.replay) {
      tl.progress(1).pause();
    } else {
      tl.pause(0);
      playCall = gsap.delayedCall(enterDelay + 0.05, () => { if (current === n) tl.play(0); });
    }
    startAmbient(n);
    updateChrome(n);
  }
  function updateChrome(n) {
    if (progress) progress.style.width = `${((n + 1) / N) * 100}%`;
    if (pageNo) pageNo.innerHTML = `<b>${String(n + 1).padStart(2, '0')}</b> / ${String(N).padStart(2, '0')}`;
    try { history.replaceState(null, '', `${location.search}#${n + 1}`); } catch (_) { /* file:// may refuse */ }
  }
  const next = () => go(current + 1);
  const prev = () => go(current - 1);

  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    switch (e.key) {
      case 'ArrowRight': case 'ArrowDown': case 'PageDown': case ' ': case 'Enter':
        e.preventDefault(); next(); break;
      case 'ArrowLeft': case 'ArrowUp': case 'PageUp': case 'Backspace':
        e.preventDefault(); prev(); break;
      case 'Home': go(0); break;
      case 'End': go(N - 1); break;
      case 'r': case 'R': go(current, { force: true, replay: true }); break;
      case 'f': case 'F':
        if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
        else document.exitFullscreen?.();
        break;
      default: break;
    }
  });

  document.addEventListener('click', (e) => {
    if (e.target.closest('.navbtns, a, button')) return;
    if (e.clientX < window.innerWidth * 0.25) prev(); else next();
  });

  let wheelLock = 0;
  document.addEventListener('wheel', (e) => {
    const now = Date.now();
    if (now < wheelLock || Math.abs(e.deltaY) < 24) return;
    wheelLock = now + 800;
    if (e.deltaY > 0) next(); else prev();
  }, { passive: true });

  // touch: swipe up/left = next, down/right = prev
  let tx = null, ty = null;
  document.addEventListener('touchstart', (e) => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
  document.addEventListener('touchend', (e) => {
    if (tx == null) return;
    const dx = e.changedTouches[0].clientX - tx;
    const dy = e.changedTouches[0].clientY - ty;
    tx = ty = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 45) return;
    if (Math.abs(dx) > Math.abs(dy)) (dx < 0 ? next : prev)();
    else (dy < 0 ? next : prev)();
  }, { passive: true });

  const bp = document.getElementById('btn-prev');
  const bn = document.getElementById('btn-next');
  if (bp) bp.addEventListener('click', prev);
  if (bn) bn.addEventListener('click', next);

  const hint = document.getElementById('hint');
  if (hint) {
    gsap.fromTo(hint, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.5, delay: 0.6 });
    gsap.to(hint, { opacity: 0, duration: 0.6, delay: 4.5 });
  }

  const start = parseInt((location.hash || '').replace('#', ''), 10);
  go(Number.isFinite(start) ? start - 1 : 0);
})();
