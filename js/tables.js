/*
 * Mapping table and related list: fetch the data files, validate them, render them
 * with DOM calls and textContent. On any failure the build-time fallback list stays
 * in place and the region gets data-state="fallback". On success it gets data-state="live".
 * Classic script (loaded with defer). Exposes window.GraveyardTables for tests.
 */
(function () {
  'use strict';

  var MAPPING_URL = 'data/mapping.json';
  var RELATED_URL = 'data/related.json';
  var MAPPING_FIELDS = ['concept', 'bbs', 'graveyard', 'fixes'];
  var MAPPING_COLUMNS = [
    { field: 'bbs', label: '1990s BBS' },
    { field: 'graveyard', label: 'Graveyard BBS' },
    { field: 'fixes', label: 'What it fixes' }
  ];
  var RELATED_FIELDS = ['name', 'url', 'what', 'difference'];

  function isNonEmptyString(value) {
    return typeof value === 'string' && value.trim().length > 0;
  }

  function isHttps(url) {
    try {
      return new URL(url).protocol === 'https:';
    } catch (err) {
      return false;
    }
  }

  function validateMapping(data) {
    if (!data || !Array.isArray(data.rows) || data.rows.length === 0) {
      return false;
    }
    return data.rows.every(function (row) {
      return !!row && MAPPING_FIELDS.every(function (field) {
        return isNonEmptyString(row[field]);
      });
    });
  }

  function validateRelated(data) {
    if (!data || !Array.isArray(data.entries) || data.entries.length === 0) {
      return false;
    }
    return data.entries.every(function (entry) {
      return !!entry && RELATED_FIELDS.every(function (field) {
        return isNonEmptyString(entry[field]);
      }) && isHttps(entry.url);
    });
  }

  function element(doc, tag, text) {
    var node = doc.createElement(tag);
    if (text !== undefined) {
      node.textContent = text;
    }
    return node;
  }

  function buildMappingTable(doc, data) {
    var table = element(doc, 'table');
    table.className = 'pairs';
    table.appendChild(element(doc, 'caption', 'BBS concepts and their Graveyard BBS equivalents'));

    var thead = element(doc, 'thead');
    var headRow = element(doc, 'tr');
    var conceptHead = element(doc, 'th', 'Concept');
    conceptHead.setAttribute('scope', 'col');
    headRow.appendChild(conceptHead);
    MAPPING_COLUMNS.forEach(function (column) {
      var th = element(doc, 'th', column.label);
      th.setAttribute('scope', 'col');
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);
    table.appendChild(thead);

    var tbody = element(doc, 'tbody');
    data.rows.forEach(function (row) {
      var tr = element(doc, 'tr');
      var concept = element(doc, 'th', row.concept);
      concept.setAttribute('scope', 'row');
      tr.appendChild(concept);
      MAPPING_COLUMNS.forEach(function (column) {
        var td = element(doc, 'td', row[column.field]);
        td.setAttribute('data-label', column.label);
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    return table;
  }

  function buildRelatedList(doc, data) {
    var list = element(doc, 'ul');
    list.className = 'related-list';
    data.entries.forEach(function (entry) {
      var item = element(doc, 'li');
      item.className = 'related-card';
      var link = element(doc, 'a', entry.name);
      link.setAttribute('href', entry.url);
      link.setAttribute('rel', 'noopener');
      var heading = element(doc, 'h3');
      heading.appendChild(link);
      item.appendChild(heading);
      item.appendChild(element(doc, 'p', entry.what));
      item.appendChild(element(doc, 'p', entry.difference));
      list.appendChild(item);
    });
    return list;
  }

  function loadJson(fetchFn, url) {
    return Promise.resolve()
      .then(function () {
        return fetchFn(url);
      })
      .then(function (response) {
        if (!response || !response.ok) {
          throw new Error('HTTP ' + (response && response.status));
        }
        return response.json();
      });
  }

  function replaceContent(region, node) {
    while (region.firstChild) {
      region.removeChild(region.firstChild);
    }
    region.appendChild(node);
  }

  function renderRegion(doc, fetchFn, region, url, validate, build) {
    if (!region) {
      return Promise.resolve(false);
    }
    return loadJson(fetchFn, url)
      .then(function (data) {
        if (!validate(data)) {
          throw new Error('invalid data in ' + url);
        }
        // Build the whole node before touching the region, so a failure keeps the fallback.
        var node = build(doc, data);
        replaceContent(region, node);
        region.setAttribute('data-state', 'live');
        return true;
      })
      .catch(function () {
        region.setAttribute('data-state', 'fallback');
        return false;
      });
  }

  function init(doc, fetchFn) {
    var mapping = doc.querySelector('[data-region="mapping"]');
    var related = doc.querySelector('[data-region="related"]');
    return Promise.all([
      renderRegion(doc, fetchFn, mapping, MAPPING_URL, validateMapping, buildMappingTable),
      renderRegion(doc, fetchFn, related, RELATED_URL, validateRelated, buildRelatedList)
    ]);
  }

  window.GraveyardTables = {
    init: init,
    validateMapping: validateMapping,
    validateRelated: validateRelated
  };

  if (typeof window.fetch === 'function' && window.document) {
    init(window.document, function (url) {
      return window.fetch(url);
    });
  }
})();
