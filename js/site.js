(function () {
  'use strict';
  var KEY = 'coralmint_consent';

  function getStored() { try { return window.localStorage.getItem(KEY); } catch (e) { return null; } }
  function store(v) { try { window.localStorage.setItem(KEY, v); } catch (e) {} }

  function applyConsent(choice) {
    if (typeof window.gtag !== 'function') { return; }
    var value = choice === 'all' ? 'granted' : 'denied';
    window.gtag('consent', 'update', {
      ad_storage: value,
      ad_user_data: value,
      ad_personalization: value,
      analytics_storage: value
    });
  }

  function setBanner(banner, show) {
    if (!banner) { return; }
    banner.hidden = !show;
    document.body.classList.toggle('cm-consent-showing', show);
  }

  function initConsent() {
    var banner = document.getElementById('cm-consent');
    var stored = getStored();
    if (stored === 'all' || stored === 'essential') { applyConsent(stored); }
    if (banner && !stored) { setBanner(banner, true); }
    document.addEventListener('click', function (ev) {
      var target = ev.target;
      if (!target || !target.closest) { return; }
      var choiceBtn = target.closest('[data-consent-choice]');
      if (choiceBtn) {
        var choice = choiceBtn.getAttribute('data-consent-choice');
        store(choice);
        applyConsent(choice);
        setBanner(banner, false);
        return;
      }
      var openBtn = target.closest('[data-consent-open]');
      if (openBtn) { setBanner(banner, true); }
    });
  }

  // --- Category bottom sheet ---
  var sheetOpeners = [];
  function initSheet() {
    var sheet = document.getElementById('cm-sheet');
    if (!sheet) { return; }
    sheetOpeners = Array.prototype.slice.call(document.querySelectorAll('[data-cm-sheet-open]'));
    var closeBtn = sheet.querySelector('.cm-sheet-close');
    var lastOpener = null;

    function setSheet(open) {
      sheet.hidden = !open;
      sheetOpeners.forEach(function (b) { b.setAttribute('aria-expanded', open ? 'true' : 'false'); });
      document.body.classList.toggle('cm-sheet-open', open);
      if (open && closeBtn) { lastOpener = document.activeElement; closeBtn.focus(); }
      if (!open && lastOpener && lastOpener.focus) { lastOpener.focus(); lastOpener = null; }
    }
    sheetOpeners.forEach(function (btn) {
      btn.addEventListener('click', function () { setSheet(sheet.hidden); });
    });
    sheet.addEventListener('click', function (ev) {
      var t = ev.target;
      if (t && t.closest && t.closest('[data-cm-sheet-close]')) { setSheet(false); }
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && !sheet.hidden) { setSheet(false); }
    });
    window.cmCloseSheet = function () { if (!sheet.hidden) { setSheet(false); } };
  }

  // --- Search + category filter ---
  function norm(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function withinOneEdit(a, b) {
    if (a === b) { return true; }
    var la = a.length, lb = b.length;
    if (Math.abs(la - lb) > 1) { return false; }
    if (la === lb) {
      var diff = 0, i;
      for (i = 0; i < la; i++) { if (a.charAt(i) !== b.charAt(i)) { diff++; } if (diff > 2) { return false; } }
      if (diff === 1) { return true; }
      var swapped = false;
      for (i = 0; i < la - 1; i++) {
        if (a.charAt(i) === b.charAt(i)) { continue; }
        if (!swapped && a.charAt(i) === b.charAt(i + 1) && a.charAt(i + 1) === b.charAt(i)) { swapped = true; i++; continue; }
        return false;
      }
      return swapped;
    }
    var sh = la < lb ? a : b, lo = la < lb ? b : a, i2 = 0, j2 = 0, skip = 0;
    while (i2 < sh.length && j2 < lo.length) {
      if (sh.charAt(i2) === lo.charAt(j2)) { i2++; j2++; continue; }
      skip++;
      if (skip > 1) { return false; }
      j2++;
    }
    return true;
  }
  function tokenMatches(tok, hay) {
    if (hay.indexOf(tok) !== -1) { return true; }
    if (tok.length < 3) { return false; }
    if (hay.split(' ').some(function (w) { return w && withinOneEdit(tok, w); })) { return true; }
    return false;
  }

  function initFilter() {
    var board = document.querySelector('[data-cm-board]');
    var allChip = document.querySelector('.cm-chip[data-cm-chip="all"]');
    var input = document.querySelector('[data-cm-search]');
    var form = document.querySelector('[data-cm-search-form]');
    if (form) {
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        if (!board) {
          var q = input ? input.value.trim() : '';
          window.location.href = '/' + (q ? ('?q=' + encodeURIComponent(q)) : '') + '#games';
        }
      });
    }
    if (!board || !allChip) { return; }

    var cards = Array.prototype.slice.call(board.querySelectorAll('[data-cm-card]'));
    var items = cards.map(function (c) {
      return { el: c, cat: c.getAttribute('data-cat') || '', hay: norm(c.getAttribute('data-search')) };
    });
    var chips = Array.prototype.slice.call(document.querySelectorAll('.cm-filterbar [data-cm-chip]'));
    var sheetLinks = Array.prototype.slice.call(document.querySelectorAll('[data-cm-chip-link]'));
    var countEl = document.querySelector('[data-cm-count]');
    var emptyEl = document.querySelector('[data-cm-empty]');
    var total = items.length;
    var state = { cat: 'all', q: '' };

    function apply() {
      var tokens = state.q ? state.q.split(' ').filter(Boolean) : [];
      var shown = 0;
      items.forEach(function (item) {
        var ok = (state.cat === 'all' || item.cat === state.cat) &&
          tokens.every(function (t) { return tokenMatches(t, item.hay); });
        item.el.hidden = !ok;
        item.el.style.display = ok ? '' : 'none';
        if (ok) { shown++; }
      });
      chips.forEach(function (c) {
        var on = c.getAttribute('data-cm-chip') === state.cat;
        c.classList.toggle('cm-chip-on', on);
        if (on) { c.setAttribute('aria-current', 'true'); } else { c.removeAttribute('aria-current'); }
      });
      if (emptyEl) { emptyEl.hidden = shown !== 0; }
      if (countEl) {
        countEl.textContent = (tokens.length || state.cat !== 'all') ? ('Showing ' + shown + ' of ' + total) : (total + ' games');
      }
    }

    chips.forEach(function (chip) {
      chip.addEventListener('click', function (ev) {
        if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) { return; }
        ev.preventDefault();
        state.cat = chip.getAttribute('data-cm-chip') || 'all';
        apply();
      });
    });
    sheetLinks.forEach(function (link) {
      link.addEventListener('click', function (ev) {
        if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) { return; }
        ev.preventDefault();
        var val = link.getAttribute('data-cm-chip-link') || 'all';
        state.cat = val;
        apply();
        if (typeof window.cmCloseSheet === 'function') { window.cmCloseSheet(); }
        var shelf = document.getElementById('games');
        if (shelf && shelf.scrollIntoView) { shelf.scrollIntoView({ block: 'start' }); }
      });
    });

    if (input) {
      input.addEventListener('input', function () { state.q = norm(input.value); apply(); });
      try {
        var params = new URLSearchParams(window.location.search);
        var preset = params.get('q');
        if (preset) { input.value = preset; state.q = norm(preset); }
      } catch (e) {}
    }
    apply();
  }

  function initGameReload() {
    document.addEventListener('click', function (ev) {
      var target = ev.target;
      if (!target || !target.closest) { return; }
      var btn = target.closest('[data-game-reload]');
      if (!btn) { return; }
      var stage = btn.closest('.game-stage');
      if (!stage) { return; }
      var frame = stage.querySelector('.game-frame iframe');
      if (frame) { frame.src = frame.src; }
    });
  }

  function initSurprise() {
    var btn = document.querySelector('[data-cm-surprise]');
    if (!btn) { return; }
    btn.addEventListener('click', function () {
      var links = Array.prototype.slice.call(document.querySelectorAll('[data-cm-card] a'));
      if (!links.length) { return; }
      var pick = links[Math.floor(Math.random() * links.length)];
      var href = pick.getAttribute('href');
      if (href) { window.location.href = href; }
    });
  }

  function init() { initConsent(); initSheet(); initFilter(); initSurprise(); initGameReload(); }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
