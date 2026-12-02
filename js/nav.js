/*
 * Top navigation: scroll to the section, focus its heading, update the hash.
 * Classic script (loaded with defer). Exposes window.GraveyardNav for tests.
 */
(function () {
  'use strict';

  function prefersReducedMotion(win) {
    return typeof win.matchMedia === 'function' &&
      win.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function headingOf(section) {
    return section.querySelector(':scope > h1, :scope > h2') ||
      section.querySelector('h1, h2');
  }

  function isPlainLeftClick(event) {
    return event.button === 0 && !event.metaKey && !event.ctrlKey &&
      !event.shiftKey && !event.altKey;
  }

  function init(doc, win) {
    doc.addEventListener('click', function (event) {
      if (event.defaultPrevented || !isPlainLeftClick(event)) {
        return;
      }
      var target = event.target;
      if (!target || typeof target.closest !== 'function') {
        return;
      }
      var link = target.closest('nav a[href^="#"]');
      if (!link) {
        return;
      }
      var hash = link.getAttribute('href');
      var section = doc.getElementById(hash.slice(1));
      if (!section) {
        return; // Unknown id: the browser handles the link.
      }
      event.preventDefault();
      section.scrollIntoView({
        behavior: prefersReducedMotion(win) ? 'auto' : 'smooth',
        block: 'start'
      });
      var heading = headingOf(section);
      if (heading) {
        heading.focus({ preventScroll: true });
      }
      win.history.pushState(null, '', hash);
    });
  }

  window.GraveyardNav = { init: init };
  init(document, window);
})();
