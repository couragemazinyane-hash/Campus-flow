/* CampusFlow — shared.js */
'use strict';
window.CF = window.CF || {};
CF.currency = localStorage.getItem('cf_cur') || 'USD';
CF.USD_ZMW  = 27000;
CF.USD_ZAR  = 18.5;
CF.WA       = 'https://chat.whatsapp.com/Bl8Gj6OKGdo5UcsGz3nbCw?mode=gi_t';

/* ── CURRENCY FORMATTING ── */
CF.fmt = function(usd, dec) {
  dec = dec || 0;
  if (usd === 0) return 'Free / Custom';
  if (CF.currency === 'USD') return '$' + Number(usd).toFixed(dec);
  if (CF.currency === 'ZMW') return 'K' + Math.round(usd * CF.USD_ZMW).toLocaleString();
  if (CF.currency === 'ZAR') return 'R' + (usd * CF.USD_ZAR).toFixed(0);
  return '$' + Number(usd).toFixed(dec);
};

CF.fmtRange = function(min, max) {
  if (min === 0) return 'Free / Custom';
  return CF.fmt(min) + ' \u2013 ' + CF.fmt(max);
};

CF.updateAllPrices = function() {
  document.querySelectorAll('[data-usd]').forEach(function(el) {
    var usd = parseFloat(el.getAttribute('data-usd'));
    if (!isNaN(usd)) el.textContent = CF.fmt(usd);
  });
  document.querySelectorAll('[data-usd-min]').forEach(function(el) {
    var min = parseFloat(el.getAttribute('data-usd-min'));
    var max = parseFloat(el.getAttribute('data-usd-max') || min);
    if (!isNaN(min)) el.textContent = CF.fmtRange(min, max);
  });
  document.querySelectorAll('.live-zmw').forEach(function(el) {
    el.textContent = 'K' + CF.USD_ZMW.toLocaleString();
  });
  document.querySelectorAll('.live-zar').forEach(function(el) {
    el.textContent = 'R' + CF.USD_ZAR.toFixed(2);
  });
  if (typeof CF.onCurrencyChange === 'function') CF.onCurrencyChange();
};

CF.setCurrency = function(c) {
  CF.currency = c;
  localStorage.setItem('cf_cur', c);
  document.querySelectorAll('.cur-btn').forEach(function(b) {
    b.classList.toggle('active', b.dataset.cur === c);
  });
  CF.updateAllPrices();
};

/* ── LIVE EXCHANGE RATES ── */
CF.fetchRate = function() {
  var apis = [
    'https://api.exchangerate-api.com/v4/latest/USD',
    'https://open.er-api.com/v6/latest/USD'
  ];
  var tryApi = function(idx) {
    if (idx >= apis.length) return;
    fetch(apis[idx])
      .then(function(r) { return r.json(); })
      .then(function(d) {
        var rates = d.rates || d.conversion_rates || {};
        if (rates.ZMW) { CF.USD_ZMW = Math.round(rates.ZMW); }
        if (rates.ZAR) { CF.USD_ZAR = parseFloat(parseFloat(rates.ZAR).toFixed(2)); }
        CF.updateAllPrices();
      })
      .catch(function() { tryApi(idx + 1); });
  };
  tryApi(0);
};

/* ── ANNOUNCE BAR ── */
CF.initAnnounce = function() {
  /* New bar: rotate .announce-msg items on the right side */
  var msgs = document.querySelectorAll('.announce-msg');
  if (msgs.length) {
    var cur = 0;
    msgs[0].classList.add('visible');
    setInterval(function() {
      msgs[cur].classList.remove('visible');
      cur = (cur + 1) % msgs.length;
      msgs[cur].classList.add('visible');
    }, 4000);
    return;
  }
  /* Fallback for old .announce-item style */
  var items = document.querySelectorAll('.announce-item');
  if (!items.length) return;
  var idx = 0;
  if (items[0]) items[0].classList.add('visible');
  setInterval(function() {
    if (items[idx]) items[idx].classList.remove('visible');
    idx = (idx + 1) % items.length;
    if (items[idx]) items[idx].classList.add('visible');
  }, 4500);
};

/* ── TOAST NOTIFICATIONS ── */
CF.toast = function(msg, type) {
  var el = document.getElementById('cf-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'cf-toast';
    el.className = 'toast';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.style.background = type === 'success' ? '#15803d' : type === 'error' ? '#dc2626' : '#0c4a6e';
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(function() { el.classList.remove('show'); }, 3500);
};

/* ── HAMBURGER — works on every page ── */
CF.initHamburger = function() {
  var btn   = document.getElementById('hamburger');
  var menu  = document.getElementById('mobileMenu');
  var close = document.getElementById('mobileClose');

  if (!btn || !menu) {
    setTimeout(CF.initHamburger, 200);
    return;
  }

  /* Clone to remove any stale listeners */
  var fresh = btn.cloneNode(true);
  btn.parentNode.replaceChild(fresh, btn);
  btn = fresh;

  function toggle(open) {
    btn.classList.toggle('open', open);
    menu.classList.toggle('open', open);
    document.body.style.overflow = open ? 'hidden' : '';
  }

  /* Open / close */
  btn.addEventListener('click', function(e) {
    e.stopPropagation();
    toggle(!menu.classList.contains('open'));
  });

  /* Close button inside menu */
  if (close) {
    var freshClose = close.cloneNode(true);
    close.parentNode.replaceChild(freshClose, close);
    freshClose.addEventListener('click', function() { toggle(false); });
  }

  /* Close when any mobile link is clicked */
  menu.querySelectorAll('a, button').forEach(function(el) {
    el.addEventListener('click', function() { toggle(false); });
  });

  /* Close on outside tap */
  document.addEventListener('click', function(e) {
    if (
      menu.classList.contains('open') &&
      !menu.contains(e.target) &&
      e.target !== btn &&
      !btn.contains(e.target)
    ) {
      toggle(false);
    }
  });

  /* Escape key */
  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') toggle(false);
  });
};

/* ── NAV DROPDOWNS ── */
CF.initDropdowns = function() {
  document.querySelectorAll('.nav-dropdown').forEach(function(d) {
    var trigger = d.querySelector('button.nav-link');
    if (!trigger) return;
    trigger.addEventListener('click', function(e) {
      e.stopPropagation();
      var isOpen = d.classList.contains('open');
      document.querySelectorAll('.nav-dropdown').forEach(function(x) { x.classList.remove('open'); });
      if (!isOpen) d.classList.add('open');
    });
  });
  document.addEventListener('click', function() {
    document.querySelectorAll('.nav-dropdown').forEach(function(d) { d.classList.remove('open'); });
  });
};

/* ── ACCORDIONS ── */
CF.initAccordions = function() {
  document.querySelectorAll('.accordion-header').forEach(function(h) {
    h.addEventListener('click', function() {
      var body = h.nextElementSibling;
      var isOpen = h.classList.contains('open');
      h.closest('.accordion-item').parentElement
        .querySelectorAll(':scope > .accordion-item > .accordion-header')
        .forEach(function(oh) {
          oh.classList.remove('open');
          if (oh.nextElementSibling) oh.nextElementSibling.classList.remove('open');
        });
      if (!isOpen) {
        h.classList.add('open');
        if (body) body.classList.add('open');
      }
    });
  });
  document.querySelectorAll('.acc-sub-header').forEach(function(h) {
    h.addEventListener('click', function() {
      var body = h.nextElementSibling;
      var isOpen = h.classList.contains('open');
      h.closest('.accordion-body').querySelectorAll('.acc-sub-header').forEach(function(oh) {
        oh.classList.remove('open');
        if (oh.nextElementSibling) oh.nextElementSibling.classList.remove('open');
      });
      if (!isOpen) {
        h.classList.add('open');
        if (body) body.classList.add('open');
      }
    });
  });
};

/* ── ACTIVE NAV LINK ── */
CF.setActiveNav = function() {
  var path = location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.nav-link, .mobile-link').forEach(function(a) {
    var href = (a.getAttribute('href') || '').split('?')[0];
    a.classList.toggle('active', href === path);
  });
};

/* ── WHATSAPP LINKS ── */
CF.setWALinks = function() {
  document.querySelectorAll('.cf-wa').forEach(function(a) {
    if (!a.href || a.href.endsWith('#')) a.href = CF.WA;
  });
};

/* ── INIT ON DOM READY ── */
document.addEventListener('DOMContentLoaded', function() {
  /* Currency buttons */
  document.querySelectorAll('.cur-btn').forEach(function(b) {
    b.classList.toggle('active', b.dataset.cur === CF.currency);
    b.addEventListener('click', function() { CF.setCurrency(b.dataset.cur); });
  });

  CF.setActiveNav();
  CF.setWALinks();
  CF.initHamburger();
  CF.initDropdowns();
  CF.initAccordions();
  CF.initAnnounce();
  CF.updateAllPrices();
  CF.fetchRate();
  setInterval(CF.fetchRate, 60000);
});

/* ── OFFLINE BANNER ── */
(function() {
  var banner = null;

  function showOffline() {
    if (banner) return;
    banner = document.createElement('div');
    banner.id = 'cf-offline-banner';
    banner.innerHTML = '&#128246; No internet — browsing cached pages. Bookings will sync when reconnected.';
    banner.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:99999;background:#dc2626;color:#fff;text-align:center;padding:10px 16px;font-size:13px;font-weight:600;font-family:sans-serif;';
    document.body.insertBefore(banner, document.body.firstChild);
  }

  function hideOffline() {
    if (!banner) return;
    banner.style.background = '#16a34a';
    banner.innerHTML = '&#10003; Back online — syncing your data...';
    setTimeout(function() {
      if (banner && banner.parentNode) banner.parentNode.removeChild(banner);
      banner = null;
      /* Trigger background sync if supported */
      if ('serviceWorker' in navigator && 'SyncManager' in window) {
        navigator.serviceWorker.ready.then(function(reg) {
          reg.sync.register('sync-bookings');
          reg.sync.register('sync-listings');
        }).catch(function(){});
      }
    }, 3000);
  }

  window.addEventListener('online',  hideOffline);
  window.addEventListener('offline', showOffline);
  if (!navigator.onLine) showOffline();

  /* Listen for sync messages from service worker */
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', function(e) {
      if (e.data && e.data.type === 'SYNC_BOOKINGS') {
        var pending = JSON.parse(localStorage.getItem('cf_bookings') || '[]')
          .filter(function(b) { return b.id && b.id.toString().startsWith('local_'); });
        if (pending.length && window.DB) {
          pending.forEach(function(b) {
            DB.createBooking(b).then(function() {
              var all = JSON.parse(localStorage.getItem('cf_bookings') || '[]');
              localStorage.setItem('cf_bookings', JSON.stringify(
                all.filter(function(x) { return x.id !== b.id; })
              ));
            }).catch(function(){});
          });
        }
      }
    });
  }
})();

/* ══════════════════════════════════════════════
   NETWORK RESILIENCE — added v16
   - Shows offline banner when connection drops
   - Retries failed PocketBase calls automatically
   - Queues bookings/listings for background sync
   ══════════════════════════════════════════════ */

/* ── Offline Banner ── */
CF.initNetworkBanner = function() {
  var banner = document.createElement('div');
  banner.id = 'cf-net-banner';
  banner.style.cssText = [
    'position:fixed;top:0;left:0;right:0;z-index:99999',
    'background:#ef4444;color:#fff;text-align:center',
    'padding:10px 16px;font-size:13px;font-weight:700',
    'font-family:var(--font,-apple-system,sans-serif)',
    'display:none;align-items:center;justify-content:center;gap:8px',
    'box-shadow:0 2px 8px rgba(0,0,0,.2)'
  ].join(';');
  banner.innerHTML = '📡 No internet — changes will sync when you reconnect';
  document.body.appendChild(banner);

  function show() {
    banner.style.display = 'flex';
    document.body.style.paddingTop = (parseInt(document.body.style.paddingTop)||0) + 44 + 'px';
  }
  function hide() {
    banner.style.display = 'none';
    document.body.style.paddingTop = '';
    /* Trigger background sync when back online */
    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.ready.then(function(reg) {
        if (reg.sync) {
          reg.sync.register('sync-bookings').catch(function(){});
          reg.sync.register('sync-listings').catch(function(){});
        }
      });
    }
    /* Sync any queued offline bookings */
    CF.syncOfflineQueue();
  }

  window.addEventListener('offline', show);
  window.addEventListener('online', hide);
  if (!navigator.onLine) show();
};

/* ── Offline Queue ── */
CF.queueOfflineAction = function(type, data) {
  var queue = JSON.parse(localStorage.getItem('cf_offline_queue') || '[]');
  queue.push({ type: type, data: data, ts: Date.now() });
  localStorage.setItem('cf_offline_queue', JSON.stringify(queue));
  CF.toast('Saved offline — will sync when reconnected', 'info');
};

CF.syncOfflineQueue = function() {
  if (!window._pb || !navigator.onLine) return;
  var queue = JSON.parse(localStorage.getItem('cf_offline_queue') || '[]');
  if (!queue.length) return;

  var remaining = [];
  var promises = queue.map(function(item) {
    if (item.type === 'booking') {
      return _pb.collection('bookings').create(item.data).catch(function() {
        remaining.push(item);
      });
    }
    if (item.type === 'listing') {
      return _pb.collection('providers').create(item.data).catch(function() {
        remaining.push(item);
      });
    }
    if (item.type === 'boarding_house') {
      return _pb.collection('boarding_houses').create(item.data).catch(function() {
        remaining.push(item);
      });
    }
    return Promise.resolve();
  });

  Promise.all(promises).then(function() {
    localStorage.setItem('cf_offline_queue', JSON.stringify(remaining));
    if (queue.length - remaining.length > 0) {
      CF.toast('✅ ' + (queue.length - remaining.length) + ' offline actions synced!', 'success');
    }
  });
};

/* ── Retry wrapper for PocketBase calls ── */
CF.withRetry = async function(fn, retries) {
  retries = retries || 3;
  var delay = 1000;
  for (var i = 0; i < retries; i++) {
    try {
      return await fn();
    } catch(e) {
      if (i === retries - 1) throw e;
      await new Promise(function(r) { setTimeout(r, delay); });
      delay *= 2; /* exponential backoff */
    }
  }
};

/* ── Connection quality indicator ── */
CF.checkConnection = function() {
  if (!navigator.connection) return 'unknown';
  var conn = navigator.connection;
  var type = conn.effectiveType || conn.type || 'unknown';
  /* Warn on slow connections */
  if (type === '2g' || type === 'slow-2g') {
    CF.toast('⚠️ Slow connection detected — loading may take longer', 'info');
  }
  return type;
};

/* Auto-init on DOM ready */
document.addEventListener('DOMContentLoaded', function() {
  CF.initNetworkBanner();
  CF.checkConnection();
  /* Listen for SW sync messages */
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', function(e) {
      if (e.data && e.data.type === 'SYNC_BOOKINGS') CF.syncOfflineQueue();
      if (e.data && e.data.type === 'SYNC_LISTINGS') CF.syncOfflineQueue();
    });
  }
});
