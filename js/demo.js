/*
 * Scripted terminal replay of the demo (R5, R9.6, R9.7, R11.4).
 * Classic script (loaded with defer). Exposes window.GraveyardDemo for tests.
 *
 * Still image and steps stay on the page if demo.json fails. Lines are written
 * with textContent, never innerHTML. No sound.
 */
(function () {
  'use strict';

  var DEMO_URL = 'data/demo.json';
  var MAX_AT_MS = 30000;      // frames never run past 30 s (R5.1)
  var LOOP_PAUSE_MS = 3000;   // pause before the replay restarts
  var BLINK_MS = 1000;        // cursor toggles at most once a second (R9.7)
  var CURSOR_ON = '_';
  var CURSOR_OFF = ' ';
  var IDLE_CAPTION = 'Still image of the BBS thread list. The steps below describe the demo.';

  function reducedMotion(win) {
    return typeof win.matchMedia === 'function' &&
      win.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function isValid(data) {
    if (!data || typeof data !== 'object') {
      return false;
    }
    if (typeof data.caption !== 'string' || data.caption.trim() === '') {
      return false;
    }
    if (typeof data.real !== 'boolean') {
      return false;
    }
    if (!Array.isArray(data.steps) || data.steps.length === 0 ||
        !data.steps.every(function (s) { return typeof s === 'string'; })) {
      return false;
    }
    if (!Array.isArray(data.frames) || data.frames.length === 0) {
      return false;
    }
    var last = 0;
    return data.frames.every(function (frame) {
      if (!frame || typeof frame.at !== 'number' || typeof frame.text !== 'string') {
        return false;
      }
      if (frame.at < last || frame.at > MAX_AT_MS) {
        return false;
      }
      last = frame.at;
      return true;
    });
  }

  function init(doc, win, fetchImpl) {
    var section = doc.getElementById('demo');
    var caption = doc.getElementById('demo-caption');
    var terminal = doc.getElementById('demo-terminal');
    var frame = terminal ? terminal.querySelector('.terminal-frame') : null;
    var playButton = doc.getElementById('demo-play');
    var still = doc.getElementById('demo-still');
    if (!section || !caption || !terminal || !frame || !playButton || !still) {
      return null;
    }

    var reduced = reducedMotion(win);
    var data = null;
    var loading = false;
    var loaded = false;
    var failed = false;
    var wantPlay = false;
    var userPaused = false;
    var playing = false;
    var lines = [];
    var cursorOn = true;
    var timers = [];

    function later(fn, ms) {
      var id = win.setTimeout(function () {
        timers = timers.filter(function (t) { return t !== id; });
        fn();
      }, ms);
      timers.push(id);
      return id;
    }

    function clearTimers() {
      timers.forEach(function (id) { win.clearTimeout(id); });
      timers = [];
    }

    function render() {
      var cursor = reduced ? '' : (cursorOn ? CURSOR_ON : CURSOR_OFF);
      frame.textContent = lines.join('\n') + cursor;
    }

    function showStill() {
      terminal.hidden = true;
      still.hidden = false;
    }

    function showTerminal() {
      still.hidden = true;
      terminal.hidden = false;
    }

    function setState(name) {
      terminal.setAttribute('data-state', name);
    }

    function blink() {
      cursorOn = !cursorOn;
      render();
      later(blink, BLINK_MS);
    }

    // Runs one pass of the replay, then schedules the next pass.
    function play() {
      clearTimers();
      lines = [];
      cursorOn = true;
      render();
      data.frames.forEach(function (f) {
        later(function () {
          lines.push(f.text);
          render();
        }, f.at);
      });
      var lastAt = data.frames[data.frames.length - 1].at;
      later(function () {
        if (playing) {
          play();
        }
      }, lastAt + LOOP_PAUSE_MS);
      if (!reduced) {
        later(blink, BLINK_MS);
      }
    }

    function start() {
      if (!loaded) {
        return;
      }
      playing = true;
      userPaused = false;
      showTerminal();
      setState('playing');
      playButton.textContent = 'Pause demo';
      play();
    }

    function pause() {
      if (!playing) {
        return;
      }
      playing = false;
      clearTimers();
      setState('paused');
      playButton.textContent = 'Play demo';
    }

    function fail(err) {
      loading = false;
      failed = true;
      data = null;
      playing = false;
      clearTimers();
      showStill();
      playButton.hidden = true;
      setState('fallback');
      win.console.warn('Demo replay unavailable. Still image and steps are shown.',
        err && err.message ? err.message : err);
    }

    function accept(json) {
      data = json;
      loaded = true;
      loading = false;
      caption.textContent = json.caption;
      playButton.hidden = false;
      if (wantPlay || (!reduced && !userPaused)) {
        start();
      } else {
        showStill();
        setState('idle');
        playButton.textContent = 'Play demo';
      }
    }

    function load() {
      if (loading || loaded || failed) {
        return;
      }
      loading = true;
      if (typeof fetchImpl !== 'function') {
        fail(new Error('fetch is not available'));
        return;
      }
      Promise.resolve()
        .then(function () { return fetchImpl(DEMO_URL); })
        .then(function (res) {
          if (!res || !res.ok) {
            throw new Error('HTTP ' + (res && res.status));
          }
          return res.json();
        })
        .then(function (json) {
          if (!isValid(json)) {
            throw new Error('demo.json failed validation');
          }
          accept(json);
        })
        .catch(fail);
    }

    function onPlayClick() {
      if (playing) {
        userPaused = true;
        pause();
        return;
      }
      if (loaded) {
        start();
        return;
      }
      wantPlay = true;
      load();
    }

    caption.textContent = IDLE_CAPTION;
    playButton.addEventListener('click', onPlayClick);

    if (typeof win.matchMedia === 'function') {
      var query = win.matchMedia('(prefers-reduced-motion: reduce)');
      if (query && typeof query.addEventListener === 'function') {
        query.addEventListener('change', function (event) {
          reduced = event.matches;
          if (reduced && playing) {
            pause();
            showStill();
          }
        });
      }
    }

    // Lazy load: fetch demo.json once the section nears the viewport (R11.4).
    if (typeof win.IntersectionObserver === 'function') {
      var observer = new win.IntersectionObserver(function (entries) {
        if (entries.some(function (e) { return e.isIntersecting; })) {
          observer.disconnect();
          load();
        }
      }, { rootMargin: '200px' });
      observer.observe(section);
    } else {
      load();
    }

    return { load: load, start: start, pause: pause };
  }

  window.GraveyardDemo = { init: init };
  init(document, window, typeof window.fetch === 'function' ? window.fetch.bind(window) : null);
})();
