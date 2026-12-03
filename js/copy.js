/*
 * Copy buttons for every figure.cmd. A click copies the command text to the
 * clipboard and shows "Copied" for 2 s. If the clipboard API is missing or refuses,
 * the command text is selected and the status says "Press Ctrl+C to copy".
 * Classic script (loaded with defer). Exposes window.GraveyardCopy for tests.
 */
(function () {
  'use strict';

  var FIGURE_SELECTOR = 'figure.cmd';
  var STATUS_REGION = 'copy-status';
  var COPY_LABEL = 'Copy';
  var COPIED_LABEL = 'Copied';
  var HINT_LABEL = 'Press Ctrl+C to copy';
  var COPIED_MS = 2000;

  function commandNode(figure) {
    return figure.querySelector('pre code') || figure.querySelector('pre') ||
      figure.querySelector('code');
  }

  function commandText(node) {
    return node.textContent.replace(/\n$/, '');
  }

  function ensureStatus(doc) {
    var status = doc.querySelector('[data-region="' + STATUS_REGION + '"]');
    if (!status) {
      status = doc.createElement('p');
      status.className = 'copy-status';
      status.setAttribute('data-region', STATUS_REGION);
      status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');
      doc.body.appendChild(status);
    }
    return status;
  }

  function selectText(win, node) {
    if (typeof win.getSelection !== 'function' || !node.ownerDocument.createRange) {
      return false;
    }
    var range = node.ownerDocument.createRange();
    range.selectNodeContents(node);
    var selection = win.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    return true;
  }

  function addButton(doc, figure) {
    var button = doc.createElement('button');
    button.type = 'button';
    button.className = 'copy-button';
    button.textContent = COPY_LABEL;
    figure.appendChild(button);
    return button;
  }

  function wireFigure(doc, win, status, figure) {
    var node = commandNode(figure);
    if (!node || figure.getAttribute('data-copy-ready') === 'true') {
      return;
    }
    figure.setAttribute('data-copy-ready', 'true');

    var button = figure.querySelector('button.copy-button') || addButton(doc, figure);
    var timer = null;

    function reset() {
      timer = null;
      button.textContent = COPY_LABEL;
      status.textContent = '';
    }

    function showCopied() {
      if (timer !== null) {
        clearTimeout(timer);
      }
      button.textContent = COPIED_LABEL;
      status.textContent = COPIED_LABEL;
      timer = setTimeout(reset, COPIED_MS);
    }

    function fallback() {
      selectText(win, node);
      status.textContent = HINT_LABEL;
    }

    button.addEventListener('click', function () {
      var clipboard = win.navigator && win.navigator.clipboard;
      if (!clipboard || typeof clipboard.writeText !== 'function') {
        fallback();
        return;
      }
      var written;
      try {
        written = clipboard.writeText(commandText(node));
      } catch (err) {
        fallback();
        return;
      }
      Promise.resolve(written).then(showCopied, fallback);
    });
  }

  /**
   * Add a Copy button to every figure.cmd in the document and create the live
   * status element if it is missing. Calling init twice does not add duplicates.
   * @param {Document} doc
   * @param {Window} win
   */
  function init(doc, win) {
    var status = ensureStatus(doc);
    var figures = doc.querySelectorAll(FIGURE_SELECTOR);
    for (var i = 0; i < figures.length; i += 1) {
      wireFigure(doc, win, status, figures[i]);
    }
  }

  var api = { init: init };
  var host = typeof window !== 'undefined' ? window : globalThis;
  host.GraveyardCopy = api;

  if (typeof document !== 'undefined' && typeof host.addEventListener === 'function') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () {
        init(document, host);
      });
    } else {
      init(document, host);
    }
  }
})();
