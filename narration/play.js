/* Narration playback — plays the per-slide Heami TTS audio on slide change.
 * Framework-agnostic: watches each .slide for the "active" class (set by deck.js /
 * deck.m.js) instead of touching the runtime. Manual mode with a sound on/off toggle;
 * audio is unlocked by the toggle tap (browsers block autoplay with sound). */
(function () {
  'use strict';
  var cfg = window.NARRATION;
  if (!cfg || !cfg.slides) return;

  // base dir of this script (…/narration/) so audio paths work from / and /m/ and file://
  var me = document.currentScript || (function () { var ss = document.getElementsByTagName('script'); return ss[ss.length - 1]; })();
  var base = (me && me.src ? me.src : '').replace(/[^/]*$/, '');
  var ext = (cfg.ext && cfg.ext[0]) || 'wav';

  var map = {};
  cfg.slides.forEach(function (s) { map[s.id] = s; });

  var audio = new Audio();
  audio.preload = 'none';
  var on = localStorage.getItem('narr') !== '0';   // default ON (user can turn it off)
  var leadTimer = null;
  var curId = null;

  var btn = document.createElement('button');
  btn.className = 'narr-btn';
  btn.setAttribute('aria-label', '나레이션 켜기/끄기');
  function label() { btn.innerHTML = (on ? '🔊' : '🔇') + ' <span>나레이션</span>'; btn.classList.toggle('on', on); }
  label();
  btn.addEventListener('click', function (e) {
    e.stopPropagation();
    on = !on;
    localStorage.setItem('narr', on ? '1' : '0');
    label();
    if (on) playFor(curId, true); else stop();
  });
  document.body.appendChild(btn);

  function stop() {
    if (leadTimer) { clearTimeout(leadTimer); leadTimer = null; }
    audio.pause();
    try { audio.currentTime = 0; } catch (e) { /* not seekable yet */ }
  }

  function run(s) {
    audio.src = base + 'audio/' + s.file + '.' + ext;
    var p = audio.play();
    if (p && p.catch) p.catch(function () { /* blocked until a user gesture */ });
  }
  function playFor(id, immediate) {
    stop();
    if (!on || !id) return;
    var s = map[id];
    if (!s) return;
    if (immediate) run(s);  // synchronous — must stay in the user-gesture call stack to unlock audio
    else leadTimer = setTimeout(function () { run(s); }, (cfg.leadIn || 0) * 1000);
  }

  function activeId() {
    var el = document.querySelector('.slide.active');
    return el ? el.dataset.compositionId : null;
  }

  var mo = new MutationObserver(function () {
    var id = activeId();
    if (id && id !== curId) { curId = id; playFor(id, false); }
  });
  document.querySelectorAll('.slide').forEach(function (sl) {
    mo.observe(sl, { attributes: true, attributeFilter: ['class'] });
  });

  curId = activeId();

  // Default-on: audio with sound can't autoplay, so unlock + start on the first user gesture.
  // Playing synchronously inside the gesture activates the element; later slide changes
  // (async, via the observer) are then allowed to play on their own.
  if (on) {
    var unlock = function () {
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
      if (on) playFor(activeId(), true);
    };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
  }
})();
