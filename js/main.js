/* ==========================================================================
   H.K FASHION — front-end behaviour
   The site is fully readable without JavaScript. This file only adds
   catalogue updates (prices/photos), WhatsApp links, the mobile menu and
   gentle scroll reveals.
   ========================================================================== */
(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  var catalog = window.HK_CATALOG || {};
  var prefersReducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var FALLBACK_WA_NUMBER = '918660663399';

  function qs(selector, context) {
    return (context || doc).querySelector(selector);
  }

  function qsa(selector, context) {
    return Array.prototype.slice.call((context || doc).querySelectorAll(selector));
  }

  function safeInit(name, fn) {
    try {
      fn();
    } catch (error) {
      // A single feature failing must never hide the rest of the site.
      if (window.console && console.error) console.error('[H.K Fashion] ' + name + ' failed:', error);
    }
  }

  /* ---------- Catalogue: prices, names, photos, WhatsApp links ---------- */
  function initCatalogue() {
    var currency = typeof catalog.currency === 'string' && catalog.currency ? catalog.currency : '₹';
    var waNumber = String(catalog.whatsappNumber || FALLBACK_WA_NUMBER).replace(/\D/g, '') || FALLBACK_WA_NUMBER;
    var shelves = catalog.shelves && typeof catalog.shelves === 'object' ? catalog.shelves : {};

    function formatPrice(value) {
      if (typeof value !== 'number' || !isFinite(value) || value < 0) return '';
      return currency + Math.round(value).toLocaleString('en-IN');
    }

    function waLink(message) {
      return 'https://wa.me/' + waNumber + '?text=' + encodeURIComponent(message);
    }

    // Update simple [data-wa] links whose whole message lives in the attribute.
    qsa('a[data-wa]').forEach(function (link) {
      var message = link.getAttribute('data-wa');
      if (message) {
        link.setAttribute('href', waLink(message));
        link.setAttribute('target', '_blank');
        link.setAttribute('rel', 'noopener noreferrer');
      }
    });

    // Update phone links from the single catalogue setting.
    var rawPhone = String(catalog.phoneNumber || '+' + FALLBACK_WA_NUMBER).replace(/[^\d+]/g, '');
    var displayPhone = typeof catalog.phoneDisplay === 'string' ? catalog.phoneDisplay : '';
    qsa('a[href^="tel:"]').forEach(function (link) {
      link.setAttribute('href', 'tel:' + rawPhone);
    });
    if (displayPhone) {
      qsa('.announcement-contact a, .contact-method[href^="tel:"] strong, .visit-details a[href^="tel:"], .footer-col a[href^="tel:"], .mobile-bar-btn[href^="tel:"] span').forEach(function (el) {
        el.textContent = displayPhone.replace(/\s/g, '\u00a0');
      });
    }

    var cardMap = {};
    qsa('[data-product]').forEach(function (card) {
      cardMap[card.getAttribute('data-product')] = card;
    });

    Object.keys(shelves).forEach(function (shelfId) {
      var shelf = shelves[shelfId];
      if (!shelf || !Array.isArray(shelf.products)) return;

      var shelfName = typeof shelf.name === 'string' && shelf.name ? shelf.name : 'Our collection';
      var numericPrices = shelf.products
        .map(function (product) { return product && product.price; })
        .filter(function (price) { return typeof price === 'number' && isFinite(price) && price >= 0; });

      var startingPrice = (typeof shelf.startingPrice === 'number' && isFinite(shelf.startingPrice) && shelf.startingPrice >= 0)
        ? shelf.startingPrice
        : (numericPrices.length ? Math.min.apply(null, numericPrices) : null);
      var startingText = formatPrice(startingPrice);

      // Shelf heading and quick-link price labels.
      var startValue = qs('[data-shelf-start="' + shelfId + '"]');
      var startLabel = qs('[data-shelf-start-label="' + shelfId + '"]');
      if (startValue) startValue.textContent = startingText || 'Ask for price';
      if (startLabel) startLabel.textContent = startingText ? 'Starting from' : 'Prices';
      qsa('[data-shelf-link-price="' + shelfId + '"]').forEach(function (el) {
        el.textContent = startingText ? 'From ' + startingText : 'Ask for price';
      });

      shelf.products.forEach(function (product) {
        if (!product || typeof product !== 'object') return;
        var card = cardMap[product.id];
        if (!card) return;

        var nameEl = qs('[data-product-name]', card);
        var name = (typeof product.name === 'string' && product.name.trim())
          ? product.name.trim()
          : (nameEl ? nameEl.textContent.trim() : 'This style');
        if (nameEl) nameEl.textContent = name;

        var priceEl = qs('[data-product-price]', card);
        var ownPrice = formatPrice(product.price);
        if (priceEl) {
          priceEl.textContent = ownPrice || (startingText ? 'From ' + startingText : 'Ask for price');
        }

        var enquireLink = qs('[data-product-enquire]', card);
        if (enquireLink) {
          var enquiryMessage = "Hello H.K Fashion! I'm interested in " + name + ' (' + shelfName + '). Could you share the price and details?';
          enquireLink.setAttribute('href', waLink(enquiryMessage));
          enquireLink.setAttribute('target', '_blank');
          enquireLink.setAttribute('rel', 'noopener noreferrer');
          enquireLink.setAttribute('aria-label', 'Enquire about ' + name + ' from ' + shelfName + ' on WhatsApp (opens in a new tab)');
        }

        // Swap the illustration for a real photo when one is configured.
        var imagePath = typeof product.image === 'string' ? product.image.trim() : '';
        if (!imagePath) return;
        var img = qs('.product-photo', card);
        var badge = qs('[data-photo-badge]', card);
        if (!img) return;

        img.alt = (typeof product.alt === 'string' && product.alt.trim())
          ? product.alt.trim()
          : name + ' — ' + shelfName + ' at H.K Fashion';

        var settled = false;
        function showPhoto() {
          if (settled) return;
          settled = true;
          img.hidden = false;
          card.classList.add('has-photo');
          card.classList.remove('photo-error');
          if (badge) badge.hidden = true;
        }
        function showPlaceholder(error) {
          if (settled) return;
          settled = true;
          img.hidden = true;
          card.classList.add('photo-error');
          card.classList.remove('has-photo');
          if (badge) badge.hidden = false;
          // Do not keep firing the same broken request.
          if (error) img.removeAttribute('src');
        }
        img.addEventListener('load', showPhoto);
        img.addEventListener('error', function () { showPlaceholder(true); });
        // The photo is hidden until it loads, so lazy-loading could wait forever.
        img.loading = 'eager';
        img.src = imagePath;
        if (img.complete && img.naturalWidth > 0) showPhoto();
      });
    });

    /* ---------- Quick WhatsApp enquiry form ---------- */
    var form = qs('[data-wa-form]');
    if (!form) return;
    var select = qs('#enquiry-shelf', form);
    var textarea = qs('#enquiry-message', form);

    function buildMessage() {
      var choice = select ? select.value : 'Something else';
      var details = textarea ? textarea.value.trim() : '';
      var opening = choice === 'Something else'
        ? "Hello H.K Fashion! I have a question about your collection."
        : "Hello H.K Fashion! I'm interested in your " + choice + ' collection.';
      if (details) return opening + '\n' + details;
      return opening + '\nCould you share the price and details?';
    }

    function openInNewTab(url) {
      var anchor = doc.createElement('a');
      anchor.href = url;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.style.display = 'none';
      doc.body.appendChild(anchor);
      anchor.click();
      doc.body.removeChild(anchor);
    }

    function syncFormAction() {
      // Keeps the form's action meaningful without ever submitting data anywhere else.
      form.setAttribute('action', waLink(buildMessage()));
    }

    if (select) select.addEventListener('change', syncFormAction);
    if (textarea) textarea.addEventListener('input', syncFormAction);
    syncFormAction();

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      openInNewTab(waLink(buildMessage()));
    });
  }

  /* ---------- Mobile menu ---------- */
  function initMobileMenu() {
    var toggle = qs('[data-menu-toggle]');
    var menu = qs('#mobile-menu');
    var header = qs('#site-header');
    if (!toggle || !menu || !header) return;

    function setMenuTop() {
      var bottom = Math.round(header.getBoundingClientRect().bottom);
      root.style.setProperty('--menu-top', Math.max(0, bottom) + 'px');
    }

    function closeMenu(returnFocus) {
      if (menu.hidden) return;
      menu.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', 'Open menu');
      doc.body.classList.remove('menu-open');
      if (returnFocus) toggle.focus();
    }

    function openMenu() {
      setMenuTop();
      menu.hidden = false;
      toggle.setAttribute('aria-expanded', 'true');
      toggle.setAttribute('aria-label', 'Close menu');
      doc.body.classList.add('menu-open');
      var firstLink = qs('a', menu);
      if (firstLink) firstLink.focus({ preventScroll: true });
    }

    toggle.addEventListener('click', function () {
      if (menu.hidden) openMenu();
      else closeMenu(true);
    });

    qsa('a', menu).forEach(function (link) {
      link.addEventListener('click', function () { closeMenu(false); });
    });

    var brand = qs('.brand', header);
    if (brand) brand.addEventListener('click', function () { closeMenu(false); });

    doc.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !menu.hidden) closeMenu(true);
    });

    window.addEventListener('resize', function () {
      if (menu.hidden) return;
      if (window.innerWidth > 980) closeMenu(false);
      else setMenuTop();
    });
  }

  /* ---------- Header shadow on scroll ---------- */
  function initHeaderScroll() {
    var header = qs('#site-header');
    if (!header) return;
    var ticking = false;
    function update() {
      header.classList.toggle('is-scrolled', window.scrollY > 14);
      ticking = false;
    }
    window.addEventListener('scroll', function () {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    }, { passive: true });
    update();
  }

  /* ---------- Reveal on scroll ---------- */
  function initReveal() {
    var items = qsa('.reveal');
    if (!items.length) return;

    // Gentle stagger for each row of product cards.
    qsa('.product-grid').forEach(function (grid) {
      Array.prototype.forEach.call(grid.children, function (child, index) {
        if (child.classList && child.classList.contains('reveal')) {
          child.style.setProperty('--reveal-delay', ((index % 4) * 70) + 'ms');
        }
      });
    });

    function revealAll() {
      items.forEach(function (item) { item.classList.add('is-visible'); });
    }

    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
      revealAll();
      return;
    }

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.06, rootMargin: '0px 0px -32px 0px' });

    items.forEach(function (item) { observer.observe(item); });

    // Safety net: if anything goes wrong with the observer, show everything.
    window.setTimeout(function () {
      items.forEach(function (item) {
        if (!item.classList.contains('is-visible')) {
          var rect = item.getBoundingClientRect();
          if (rect.top < window.innerHeight && rect.bottom > 0) item.classList.add('is-visible');
        }
      });
    }, 1200);
  }

  /* ---------- Footer year ---------- */
  function initYear() {
    var yearEl = qs('#year');
    if (yearEl) yearEl.textContent = String(new Date().getFullYear());
  }

  /* ---------- Start ---------- */
  safeInit('reveal', initReveal);
  safeInit('catalogue', initCatalogue);
  safeInit('mobile-menu', initMobileMenu);
  safeInit('header-scroll', initHeaderScroll);
  safeInit('year', initYear);
})();
