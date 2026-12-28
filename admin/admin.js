/* ==========================================================================
   H.K FASHION — Owner Studio
   A private, server-free admin page. It talks directly to the GitHub API
   using the owner's fine-grained token and commits changes to the
   hk-fashion repository, which GitHub Pages publishes automatically.
   ========================================================================== */
(function () {
  'use strict';

  var OWNER = 'DanishMaaz';
  var REPO = 'hk-fashion';
  var BRANCH = 'main';
  var REPO_URL = 'https://github.com/' + OWNER + '/' + REPO;
  var TOKEN_KEY = 'hkf_owner_studio_token_v1';
  var PHOTO_DIR = 'assets/images/products/';
  var PHOTO_W = 800;
  var PHOTO_H = 1000;
  var MAX_FILE_BYTES = 30 * 1024 * 1024;
  var TARGET_PHOTO_BYTES = 420 * 1024;

  var dom = {};
  var state = {
    token: null,
    user: null,
    ref: null,
    header: '',
    baseline: null,
    catalog: null,
    pendingPhotos: {},
    activeTab: 'products',
    activeShelf: null,
    phoneDraft: '',
    loaded: false,
    saving: false,
    loginBusy: false,
    statusNote: '',
    lastSynced: null,
    cropper: null
  };

  /* ======================================================================
     Errors & small helpers
     ====================================================================== */

  function HttpError(status, message) {
    this.name = 'HttpError';
    this.status = status;
    this.message = message || 'GitHub request failed';
  }
  HttpError.prototype = Object.create(Error.prototype);
  HttpError.prototype.constructor = HttpError;

  function ConflictError() {
    this.name = 'ConflictError';
    this.message = 'The website changed somewhere else.';
  }
  ConflictError.prototype = Object.create(Error.prototype);
  ConflictError.prototype.constructor = ConflictError;

  function $(selector, context) {
    return (context || document).querySelector(selector);
  }

  function $$(selector, context) {
    return Array.prototype.slice.call((context || document).querySelectorAll(selector));
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function pad2(number) {
    return String(number).padStart(2, '0');
  }

  function escapeHtml(value) {
    var map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (character) {
      return map[character];
    });
  }

  function icon(name) {
    return '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"></use></svg>';
  }

  function cssEscape(value) {
    if (window.CSS && typeof window.CSS.escape === 'function') return window.CSS.escape(value);
    return String(value).replace(/["\\]/g, '\\$&');
  }

  function formatPrice(value) {
    if (typeof value !== 'number' || !isFinite(value) || value < 0) return '';
    return '₹' + Math.round(value).toLocaleString('en-IN');
  }

  function formatTime(date) {
    try {
      return new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' }).format(date);
    } catch (error) {
      return date.toLocaleTimeString();
    }
  }

  function sanitizeDigits(value, maxLength) {
    return String(value == null ? '' : value).replace(/\D/g, '').slice(0, maxLength);
  }

  function friendlyError(error) {
    if (!error) return 'Something went wrong. Please try again.';
    if (error instanceof ConflictError) {
      return 'The website was updated somewhere else since you opened this tab. Reload the studio, check the latest version, and make your changes again.';
    }
    if (error instanceof HttpError) {
      if (error.status === 0) return error.message;
      if (error.status === 401) return 'GitHub did not accept this token. Check that it is complete and not expired, then try again.';
      if (error.status === 403) {
        if (error.message === 'no-push') {
          return 'This token can read the website but not save changes. Create or edit your token so Repository permissions → Contents is set to Read and write for hk-fashion.';
        }
        if (/rate limit/i.test(error.message || '')) {
          return 'GitHub is temporarily limiting requests. Please wait a few minutes and try again.';
        }
        return 'GitHub refused this action. Check that your token gives Read and write access to Contents for the hk-fashion repository.';
      }
      if (error.status === 404) return 'GitHub could not find the hk-fashion repository with this token. Check that the token has access to ' + OWNER + '/' + REPO + '.';
      if (error.status === 409 || error.status === 422) {
        return 'The website was updated somewhere else since you opened this tab. Reload the studio and try again.';
      }
      return 'GitHub replied: ' + (error.message || ('request failed (' + error.status + ')'));
    }
    return error.message || 'Something went wrong. Please try again.';
  }

  /* ======================================================================
     Token storage
     ====================================================================== */

  function readStoredToken() {
    try {
      return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY) || '';
    } catch (error) {
      return '';
    }
  }

  function writeStoredToken(token, remember) {
    try {
      sessionStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(TOKEN_KEY);
      (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token);
    } catch (error) {
      // Private browsing may block storage; the session still works until reload.
    }
  }

  function clearStoredToken() {
    try {
      sessionStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(TOKEN_KEY);
    } catch (error) {
      // Nothing else to clear.
    }
  }

  /* ======================================================================
     GitHub API
     ====================================================================== */

  async function api(path, options) {
    var opts = options || {};
    var headers = {
      'Accept': 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28'
    };
    if (state.token) headers.Authorization = 'Bearer ' + state.token;
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';

    var response;
    try {
      response = await fetch('https://api.github.com' + path, {
        method: opts.method || 'GET',
        headers: headers,
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
        cache: 'no-store'
      });
    } catch (error) {
      throw new HttpError(0, 'Could not reach GitHub. Check your internet connection and try again.');
    }

    if (!response.ok) {
      var message = '';
      try {
        var data = await response.json();
        if (data && typeof data.message === 'string') message = data.message;
      } catch (error) {
        // Response was not JSON.
      }
      throw new HttpError(response.status, message || ('Request failed (' + response.status + ')'));
    }

    var text = await response.text();
    return text ? JSON.parse(text) : null;
  }

  function repoPath(suffix) {
    return '/repos/' + OWNER + '/' + REPO + suffix;
  }

  function decodeBase64Utf8(base64) {
    var binary = atob(String(base64 || '').replace(/\s/g, ''));
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder('utf-8').decode(bytes);
  }

  async function verifyToken() {
    var user = await api('/user');
    var repo = await api(repoPath(''));
    if (repo && repo.permissions && repo.permissions.push === false) {
      throw new HttpError(403, 'no-push');
    }
    state.user = user && user.login ? user.login : '';
  }

  /* ======================================================================
     Catalogue parsing, normalising & saving
     ====================================================================== */

  // js/catalog.js is a JavaScript object literal (unquoted keys, comments).
  // This small recursive-descent reader understands just that data format —
  // objects, arrays, strings, numbers, true/false/null — without running any
  // code from the file, so a malformed catalogue can never execute in the studio.
  function parseDataLiteral(source, startIndex, mustReachEnd) {
    var index = startIndex || 0;
    var length = source.length;

    function fail(message) {
      throw new Error(message || 'Unexpected data');
    }

    function skipSpace() {
      for (;;) {
        var ch = source.charAt(index);
        if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\uFEFF') {
          index += 1;
          continue;
        }
        if (ch === '/' && source.charAt(index + 1) === '/') {
          index += 2;
          while (index < length && source.charAt(index) !== '\n' && source.charAt(index) !== '\r') index += 1;
          continue;
        }
        if (ch === '/' && source.charAt(index + 1) === '*') {
          var close = source.indexOf('*/', index + 2);
          if (close === -1) fail('Unclosed comment');
          index = close + 2;
          continue;
        }
        return;
      }
    }

    function readString() {
      var quote = source.charAt(index);
      index += 1;
      var value = '';
      while (index < length) {
        var ch = source.charAt(index);
        if (ch === quote) {
          index += 1;
          return value;
        }
        if (ch === '\\') {
          index += 1;
          if (index >= length) fail('Unclosed string');
          var escape = source.charAt(index);
          index += 1;
          if (escape === 'n') value += '\n';
          else if (escape === 'r') value += '\r';
          else if (escape === 't') value += '\t';
          else if (escape === 'b') value += '\b';
          else if (escape === 'f') value += '\f';
          else if (escape === 'v') value += '\v';
          else if (escape === '0') value += '\0';
          else if (escape === 'x') {
            var hex = source.slice(index, index + 2);
            if (!/^[0-9a-fA-F]{2}$/.test(hex)) fail('Bad string escape');
            value += String.fromCharCode(parseInt(hex, 16));
            index += 2;
          } else if (escape === 'u') {
            var unicode = source.slice(index, index + 4);
            if (!/^[0-9a-fA-F]{4}$/.test(unicode)) fail('Bad string escape');
            value += String.fromCharCode(parseInt(unicode, 16));
            index += 4;
          } else if (escape === '\n') {
            // Line continuation: contributes nothing.
          } else if (escape === '\r') {
            if (source.charAt(index) === '\n') index += 1;
          } else {
            value += escape;
          }
          continue;
        }
        if (ch === '\n' || ch === '\r') fail('Unclosed string');
        value += ch;
        index += 1;
      }
      fail('Unclosed string');
    }

    function readKey() {
      var ch = source.charAt(index);
      if (ch === '"' || ch === "'") return readString();
      var match = /^[A-Za-z_$][A-Za-z0-9_$]*/.exec(source.slice(index));
      if (!match) fail('A property name was expected');
      index += match[0].length;
      return match[0];
    }

    function readValue() {
      skipSpace();
      var ch = source.charAt(index);
      if (ch === '{') return readObject();
      if (ch === '[') return readArray();
      if (ch === '"' || ch === "'") return readString();
      if (ch === '-' || (ch >= '0' && ch <= '9')) {
        var numberMatch = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(source.slice(index));
        if (!numberMatch) fail('Invalid number');
        index += numberMatch[0].length;
        var number = Number(numberMatch[0]);
        if (!isFinite(number)) fail('Invalid number');
        return number;
      }
      var wordMatch = /^[A-Za-z_$][A-Za-z0-9_$]*/.exec(source.slice(index));
      if (wordMatch) {
        index += wordMatch[0].length;
        if (wordMatch[0] === 'true') return true;
        if (wordMatch[0] === 'false') return false;
        if (wordMatch[0] === 'null') return null;
        if (wordMatch[0] === 'undefined') return null;
        fail('Unsupported value "' + wordMatch[0] + '"');
      }
      fail('A value was expected');
    }

    function readObject() {
      index += 1; // {
      var object = {};
      for (;;) {
        skipSpace();
        if (source.charAt(index) === '}') {
          index += 1;
          return object;
        }
        var key = readKey();
        skipSpace();
        if (source.charAt(index) !== ':') fail('":" was expected after ' + key);
        index += 1;
        var value = readValue();
        Object.defineProperty(object, key, { value: value, enumerable: true, writable: true, configurable: true });
        skipSpace();
        var ch = source.charAt(index);
        if (ch === ',') {
          index += 1;
          continue;
        }
        if (ch === '}') {
          index += 1;
          return object;
        }
        fail('"," or "}" was expected');
      }
    }

    function readArray() {
      index += 1; // [
      var array = [];
      for (;;) {
        skipSpace();
        if (source.charAt(index) === ']') {
          index += 1;
          return array;
        }
        array.push(readValue());
        skipSpace();
        var ch = source.charAt(index);
        if (ch === ',') {
          index += 1;
          continue;
        }
        if (ch === ']') {
          index += 1;
          return array;
        }
        fail('"," or "]" was expected');
      }
    }

    var result = readValue();
    skipSpace();
    if (mustReachEnd !== false && index !== length) fail('Unexpected text after the data');
    return { value: result, end: index };
  }

  function parseCatalogFile(text) {
    var marker = 'window.HK_CATALOG =';
    var markerIndex = text.indexOf(marker);
    if (markerIndex === -1) {
      throw new Error('The catalogue file (js/catalog.js) has an unexpected format.');
    }
    var openIndex = text.indexOf('{', markerIndex + marker.length);
    if (openIndex === -1) {
      throw new Error('The catalogue file (js/catalog.js) has an unexpected format.');
    }
    var catalog;
    try {
      catalog = parseDataLiteral(text, openIndex, false).value;
    } catch (error) {
      throw new Error('The catalogue file (js/catalog.js) could not be read. Check that its object syntax is intact (commas, quotes and brackets), or restore the last working version from GitHub history.');
    }
    if (!catalog || typeof catalog !== 'object' || Array.isArray(catalog)) {
      throw new Error('The catalogue file (js/catalog.js) has an unexpected format.');
    }
    return { header: text.slice(0, markerIndex), catalog: catalog };
  }

  function serializeCatalog(header, catalog) {
    var prefix = header || '';
    if (prefix && !/\n$/.test(prefix)) prefix += '\n';
    return prefix + 'window.HK_CATALOG = ' + JSON.stringify(catalog, null, 2) + ';\n';
  }

  function normalizeCatalog(catalog) {
    if (!catalog || typeof catalog !== 'object') return;
    if (!catalog.shelves || typeof catalog.shelves !== 'object') catalog.shelves = {};
    Object.keys(catalog.shelves).forEach(function (shelfId) {
      var shelf = catalog.shelves[shelfId];
      if (!shelf || typeof shelf !== 'object') shelf = catalog.shelves[shelfId] = {};
      if (typeof shelf.name !== 'string' || !shelf.name.trim()) shelf.name = shelfId;
      if (!(typeof shelf.startingPrice === 'number' && isFinite(shelf.startingPrice) && shelf.startingPrice >= 0)) {
        shelf.startingPrice = null;
      }
      if (!Array.isArray(shelf.products)) shelf.products = [];
      shelf.products.forEach(function (product, index) {
        if (!product || typeof product !== 'object') product = shelf.products[index] = {};
        if (typeof product.id !== 'string' || !product.id) product.id = shelfId + '-slot-' + (index + 1);
        if (typeof product.name !== 'string') product.name = '';
        if (!(typeof product.price === 'number' && isFinite(product.price) && product.price >= 0)) product.price = null;
        if (typeof product.image !== 'string' || !product.image.trim()) product.image = null;
        else product.image = product.image.trim();
        if (typeof product.alt !== 'string') product.alt = '';
      });
    });
  }

  function findInCatalog(catalog, productId) {
    if (!catalog || !catalog.shelves) return null;
    var shelfIds = Object.keys(catalog.shelves);
    for (var s = 0; s < shelfIds.length; s++) {
      var shelfId = shelfIds[s];
      var shelf = catalog.shelves[shelfId];
      if (!shelf || !Array.isArray(shelf.products)) continue;
      for (var i = 0; i < shelf.products.length; i++) {
        if (shelf.products[i] && shelf.products[i].id === productId) {
          return { shelfId: shelfId, shelf: shelf, index: i, product: shelf.products[i] };
        }
      }
    }
    return null;
  }

  function findProduct(productId) {
    return findInCatalog(state.catalog, productId);
  }

  function baselineProduct(productId) {
    return findInCatalog(state.baseline, productId);
  }

  function normalizeAssetPath(path) {
    return String(path == null ? '' : path).trim().replace(/^\.?\//, '');
  }

  function isProductAsset(path) {
    var clean = normalizeAssetPath(path);
    return clean.indexOf(PHOTO_DIR) === 0 && clean.indexOf('..') === -1 && !/^[a-z]+:\/\//i.test(clean);
  }

  function remotePhotoUrl(path) {
    if (!path) return '';
    if (/^(https?:)?\/\//i.test(path) || path.indexOf('data:') === 0) return path;
    var clean = normalizeAssetPath(path);
    return 'https://raw.githubusercontent.com/' + OWNER + '/' + REPO + '/' +
      encodeURIComponent(state.ref) + '/' +
      clean.split('/').map(encodeURIComponent).join('/');
  }

  function newPhotoPath(productId) {
    // A fresh filename for every upload keeps browsers and the GitHub Pages CDN
    // from showing a cached copy of the photo that was just replaced.
    var stamp = Date.now().toString(36);
    var random = Math.random().toString(36).slice(2, 6) || 'hk';
    return PHOTO_DIR + productId + '-' + stamp + random + '.jpg';
  }

  function getPhotoInfo(product) {
    var pending = state.pendingPhotos[product.id];
    if (pending && pending.type === 'upload') {
      return { status: 'pending', src: pending.dataUrl, chip: 'New photo', chipClass: 'photo-chip--pending', placeholder: 'No photo yet' };
    }
    if (pending && pending.type === 'remove') {
      return { status: 'removed', src: null, chip: 'To remove', chipClass: 'photo-chip--removed', placeholder: 'Removed on save' };
    }
    if (product.image) {
      return { status: 'saved', src: remotePhotoUrl(product.image), chip: 'Saved', chipClass: 'photo-chip--saved', placeholder: 'No photo yet' };
    }
    return { status: 'empty', src: null, chip: '', chipClass: '', placeholder: 'No photo yet' };
  }

  /* ======================================================================
     Phone helpers
     ====================================================================== */

  function phoneDigits10(value) {
    var digits = String(value == null ? '' : value).replace(/\D/g, '');
    if (digits.length === 12 && digits.indexOf('91') === 0) digits = digits.slice(2);
    if (digits.length === 11 && digits.charAt(0) === '0') digits = digits.slice(1);
    return digits.slice(0, 10);
  }

  function isValidPhone(digits) {
    return /^[6-9]\d{9}$/.test(digits);
  }

  function displayPhone(digits) {
    if (digits.length <= 5) return '+91 ' + digits;
    return '+91 ' + digits.slice(0, 5) + ' ' + digits.slice(5);
  }

  function nbspPhone(digits) {
    return '+91&nbsp;' + digits.slice(0, 5) + '&nbsp;' + digits.slice(5);
  }

  function baselinePhoneDigits() {
    if (!state.baseline) return '';
    return phoneDigits10(state.baseline.phoneNumber || state.baseline.whatsappNumber);
  }

  function applyPhoneToCatalog(catalog, digits) {
    catalog.whatsappNumber = '91' + digits;
    catalog.phoneNumber = '+91' + digits;
    catalog.phoneDisplay = displayPhone(digits);
  }

  function patchPhoneInHtml(html, oldCatalog, newCatalog) {
    var oldDigits = phoneDigits10(oldCatalog.phoneNumber || oldCatalog.whatsappNumber);
    var newDigits = phoneDigits10(newCatalog.phoneNumber || newCatalog.whatsappNumber);
    if (!oldDigits || !newDigits || oldDigits === newDigits) return html;

    var oldRaw = String(oldCatalog.whatsappNumber || ('91' + oldDigits)).replace(/\D/g, '');
    var newRaw = String(newCatalog.whatsappNumber || ('91' + newDigits)).replace(/\D/g, '');
    var oldPhoneRaw = String(oldCatalog.phoneNumber || '').replace(/\D/g, '');
    var oldDisplay = String(oldCatalog.phoneDisplay || displayPhone(oldDigits));
    var newDisplay = String(newCatalog.phoneDisplay || displayPhone(newDigits));

    var pairs = [];
    function addPair(from, to) {
      if (!from || !to || from === to) return;
      for (var i = 0; i < pairs.length; i++) if (pairs[i][0] === from) return;
      pairs.push([from, to]);
    }

    addPair(oldDisplay, newDisplay);
    addPair(oldDisplay.replace(/ /g, '&nbsp;'), newDisplay.replace(/ /g, '&nbsp;'));
    addPair(displayPhone(oldDigits), displayPhone(newDigits));
    addPair(nbspPhone(oldDigits), nbspPhone(newDigits));
    addPair('+91-' + oldDigits, '+91-' + newDigits);
    addPair(oldRaw, newRaw);
    if (oldPhoneRaw && oldPhoneRaw !== oldRaw) addPair(oldPhoneRaw, newRaw);

    var result = html;
    pairs.forEach(function (pair) {
      result = result.split(pair[0]).join(pair[1]);
    });
    return result;
  }

  /* ======================================================================
     Dirty state & UI status
     ====================================================================== */

  function isDirty() {
    if (!state.loaded || !state.baseline || !state.catalog) return false;
    if (JSON.stringify(state.catalog) !== JSON.stringify(state.baseline)) return true;
    if (Object.keys(state.pendingPhotos).length > 0) return true;
    return state.phoneDraft !== baselinePhoneDigits();
  }

  function updateDirtyUi() {
    if (!dom.saveBtn) return;
    var dirty = isDirty();
    var saving = state.saving;
    if (!state.loaded) {
      dom.saveBtn.disabled = true;
      dom.saveBtn.classList.remove('is-dirty', 'is-saving');
      dom.saveLabel.textContent = 'Save changes';
      dom.saveSpinner.hidden = true;
      dom.dirtyPill.dataset.state = 'clean';
      dom.dirtyText.textContent = 'All changes saved';
      return;
    }
    dom.saveBtn.disabled = !dirty || saving;
    dom.saveBtn.classList.toggle('is-dirty', dirty && !saving);
    dom.saveBtn.classList.toggle('is-saving', saving);
    dom.saveLabel.textContent = saving ? 'Saving…' : (dirty ? 'Save changes' : 'Saved');
    dom.saveSpinner.hidden = !saving;
    dom.dirtyPill.dataset.state = saving ? 'saving' : (dirty ? 'dirty' : 'clean');
    dom.dirtyText.textContent = saving ? 'Publishing to GitHub…' : (dirty ? 'Unsaved changes' : 'All changes saved');
  }

  function setSaving(saving) {
    state.saving = saving;
    updateDirtyUi();
  }

  /* ======================================================================
     Views: login & app shell
     ====================================================================== */

  function showLoginError(message) {
    dom.loginError.textContent = message;
    dom.loginError.hidden = false;
  }

  function hideLoginError() {
    dom.loginError.textContent = '';
    dom.loginError.hidden = true;
  }

  function setLoginBusy(busy) {
    state.loginBusy = busy;
    dom.loginSubmit.disabled = busy;
    dom.loginSpinner.hidden = !busy;
    dom.loginSubmitLabel.textContent = busy ? 'Connecting to GitHub…' : 'Open my studio';
    dom.tokenInput.disabled = busy;
    dom.rememberInput.disabled = busy;
    dom.loginForm.setAttribute('aria-busy', busy ? 'true' : 'false');
  }

  function resetLoginForm() {
    dom.tokenInput.value = '';
    dom.tokenInput.type = 'password';
    dom.tokenToggle.setAttribute('aria-label', 'Show token');
    dom.tokenToggle.setAttribute('aria-pressed', 'false');
    dom.tokenToggleIcon.setAttribute('href', '#i-eye');
  }

  function setAppState(kind, message) {
    dom.loadingView.hidden = kind !== 'loading';
    dom.errorView.hidden = kind !== 'error';
    dom.studio.hidden = kind !== 'ready';
    if (kind === 'error') {
      dom.errorMessage.textContent = message || 'Something went wrong while loading your catalogue.';
      updateDirtyUi();
    }
    if (kind === 'ready') renderStudio();
  }

  async function showAppAndLoad() {
    dom.loginView.hidden = true;
    dom.appView.hidden = false;
    setAppState('loading');
    try {
      await loadStudio();
      setAppState('ready');
    } catch (error) {
      setAppState('error', friendlyError(error));
    }
  }

  function signOut() {
    clearStoredToken();
    if (state.cropper) closeCropper();
    state.token = null;
    state.user = null;
    state.ref = null;
    state.header = '';
    state.baseline = null;
    state.catalog = null;
    state.pendingPhotos = {};
    state.activeTab = 'products';
    state.activeShelf = null;
    state.phoneDraft = '';
    state.loaded = false;
    state.saving = false;
    state.statusNote = '';
    dom.appView.hidden = true;
    dom.loginView.hidden = false;
    dom.studio.hidden = true;
    dom.errorView.hidden = true;
    dom.loadingView.hidden = true;
    dom.saveBtn.disabled = true;
    dom.saveBtn.classList.remove('is-dirty', 'is-saving');
    dom.saveLabel.textContent = 'Save changes';
    dom.saveSpinner.hidden = true;
    hideLoginError();
    resetLoginForm();
    setLoginBusy(false);
    updateDirtyUi();
  }

  function requestSignOut() {
    if (state.loaded && isDirty()) {
      var proceed = window.confirm('You have unsaved changes. Sign out anyway?');
      if (!proceed) return;
    }
    signOut();
  }

  async function retryLoad() {
    if (!state.token) {
      signOut();
      return;
    }
    setAppState('loading');
    try {
      await loadStudio();
      setAppState('ready');
    } catch (error) {
      if (error instanceof HttpError && error.status === 401) {
        signOut();
        showLoginError('Your GitHub token is no longer accepted. Please sign in again with a new token.');
        return;
      }
      setAppState('error', friendlyError(error));
    }
  }

  async function handleLoginSubmit(event) {
    event.preventDefault();
    if (state.loginBusy) return;
    var token = dom.tokenInput.value.trim();
    if (!token) {
      showLoginError('Paste your GitHub token first to connect your studio.');
      dom.tokenInput.focus();
      return;
    }
    hideLoginError();
    setLoginBusy(true);
    state.token = token;
    try {
      await verifyToken();
      writeStoredToken(token, dom.rememberInput.checked);
      resetLoginForm();
      setLoginBusy(false);
      await showAppAndLoad();
    } catch (error) {
      state.token = null;
      state.user = null;
      setLoginBusy(false);
      showLoginError(friendlyError(error));
      dom.tokenInput.focus();
      dom.tokenInput.select();
    }
  }

  function toggleTokenVisibility() {
    var showing = dom.tokenInput.type === 'text';
    dom.tokenInput.type = showing ? 'password' : 'text';
    var nowShowing = !showing;
    dom.tokenToggle.setAttribute('aria-label', nowShowing ? 'Hide token' : 'Show token');
    dom.tokenToggle.setAttribute('aria-pressed', nowShowing ? 'true' : 'false');
    dom.tokenToggleIcon.setAttribute('href', nowShowing ? '#i-eye-off' : '#i-eye');
  }

  async function boot() {
    var saved = readStoredToken();
    if (!saved) {
      resetLoginForm();
      return;
    }
    state.token = saved;
    dom.loginView.hidden = true;
    dom.appView.hidden = false;
    setAppState('loading');
    try {
      await verifyToken();
      await showAppAndLoad();
    } catch (error) {
      if (error instanceof HttpError && (error.status === 401 || (error.status === 403 && error.message === 'no-push'))) {
        clearStoredToken();
        state.token = null;
        state.user = null;
        dom.appView.hidden = true;
        dom.loginView.hidden = false;
        dom.loadingView.hidden = true;
        dom.studio.hidden = true;
        showLoginError(error.status === 401
          ? 'Your saved GitHub token is no longer accepted. Please sign in again with a new token.'
          : friendlyError(error));
        return;
      }
      setAppState('error', friendlyError(error));
    }
  }

  async function loadStudio() {
    state.loaded = false;
    state.statusNote = '';
    var refData = await api(repoPath('/git/ref/heads/' + encodeURIComponent(BRANCH)));
    var ref = refData && refData.object ? refData.object.sha : '';
    if (!ref) throw new Error('Could not find the main branch of the website repository.');

    var file = await api(repoPath('/contents/js/catalog.js?ref=' + encodeURIComponent(ref)));
    if (!file || typeof file.content !== 'string') {
      throw new Error('The catalogue file (js/catalog.js) is missing from the repository.');
    }
    var parsed = parseCatalogFile(decodeBase64Utf8(file.content));
    normalizeCatalog(parsed.catalog);

    state.ref = ref;
    state.header = parsed.header;
    state.baseline = clone(parsed.catalog);
    state.catalog = clone(parsed.catalog);
    state.pendingPhotos = {};
    state.phoneDraft = baselinePhoneDigits();

    var shelfIds = Object.keys(state.catalog.shelves);
    if (!state.activeShelf || !state.catalog.shelves[state.activeShelf]) {
      state.activeShelf = shelfIds[0] || null;
    }
    state.lastSynced = new Date();
    state.loaded = true;
  }

  function renderStudio() {
    if (!state.loaded) return;
    dom.userChip.hidden = !state.user;
    dom.userChip.textContent = state.user ? '@' + state.user : '';
    dom.syncStatus.textContent = state.statusNote || ('Connected to GitHub · synced ' + formatTime(state.lastSynced));
    applyTabUi();
    if (state.activeTab === 'products') renderProductsTab();
    else if (state.activeTab === 'phone') syncPhonePanel();
    updateDirtyUi();
  }

  /* ======================================================================
     Tabs
     ====================================================================== */

  var TAB_META = {
    products: { tab: 'tab-products', panel: 'panel-products' },
    phone: { tab: 'tab-phone', panel: 'panel-phone' },
    help: { tab: 'tab-help', panel: 'panel-help' }
  };

  function applyTabUi() {
    Object.keys(TAB_META).forEach(function (key) {
      var active = key === state.activeTab;
      var tab = $('#' + TAB_META[key].tab);
      var panel = $('#' + TAB_META[key].panel);
      if (tab) {
        tab.setAttribute('aria-selected', active ? 'true' : 'false');
        tab.tabIndex = active ? 0 : -1;
      }
      if (panel) panel.hidden = !active;
    });
  }

  function switchTab(tab) {
    if (!TAB_META[tab]) return;
    state.activeTab = tab;
    applyTabUi();
    if (tab === 'products') renderProductsTab();
    else if (tab === 'phone') syncPhonePanel();
    updateDirtyUi();
  }

  /* ======================================================================
     Products & photos tab
     ====================================================================== */

  function shelfStartHintText(shelf) {
    var price = formatPrice(shelf.startingPrice);
    return price ? 'Shelf heading will show Starting from ' + price : 'Shelf heading will show Ask for price';
  }

  function productPriceHint(product, shelf) {
    var own = formatPrice(product.price);
    var start = formatPrice(shelf.startingPrice);
    if (own) return { text: 'Card will show ' + own, isSet: true };
    if (start) return { text: 'Card will show From ' + start, isSet: true };
    return { text: 'Card will show Ask for price', isSet: false };
  }

  function photoActionsTemplate(info) {
    if (info.status === 'pending') {
      return '<button type="button" class="photo-btn" data-photo-action="choose">' + icon('upload') + 'Choose another</button>' +
        '<button type="button" class="photo-btn photo-btn--quiet" data-photo-action="revert">' + icon('close') + 'Cancel new photo</button>';
    }
    if (info.status === 'removed') {
      return '<button type="button" class="photo-btn" data-photo-action="revert">' + icon('refresh') + 'Undo removal</button>';
    }
    if (info.status === 'saved') {
      return '<button type="button" class="photo-btn" data-photo-action="choose">' + icon('upload') + 'Replace photo</button>' +
        '<button type="button" class="photo-btn photo-btn--quiet photo-btn--danger" data-photo-action="remove">' + icon('trash') + 'Remove photo</button>';
    }
    return '<button type="button" class="photo-btn" data-photo-action="choose">' + icon('upload') + 'Upload photo</button>';
  }

  function productCardTemplate(product, shelf, productIndex) {
    var info = getPhotoInfo(product);
    var designLabel = 'Design ' + pad2(productIndex + 1);
    var priceHint = productPriceHint(product, shelf);
    var safeId = escapeHtml(product.id);
    var imageHtml = info.src
      ? '<img class="editor-photo-img" src="' + escapeHtml(info.src) + '" alt="" loading="lazy" decoding="async">'
      : '';
    var chipHtml = info.chip
      ? '<span class="photo-chip ' + info.chipClass + '" data-photo-chip>' + escapeHtml(info.chip) + '</span>'
      : '';

    return '' +
      '<article class="editor-card" data-product-card="' + safeId + '">' +
        '<div class="editor-photo">' +
          '<div class="editor-photo-frame">' +
            '<div class="photo-placeholder" aria-hidden="true">' + icon('camera') + '<span>' + escapeHtml(info.placeholder) + '</span></div>' +
            imageHtml +
            chipHtml +
          '</div>' +
          '<div class="editor-photo-actions">' + photoActionsTemplate(info) + '</div>' +
        '</div>' +
        '<div class="editor-fields">' +
          '<div class="editor-card-top"><span class="editor-design">' + designLabel + '</span></div>' +
          '<div class="field">' +
            '<label for="name-' + safeId + '">Product name</label>' +
            '<input id="name-' + safeId + '" data-field="name" type="text" maxlength="60" autocomplete="off" value="' + escapeHtml(product.name || '') + '" placeholder="For example: Floral Printed Kurti" aria-label="Product name, ' + designLabel + '">' +
          '</div>' +
          '<div class="field field-price">' +
            '<label for="price-' + safeId + '">Price</label>' +
            '<div class="price-input-wrap">' +
              '<span class="input-prefix" aria-hidden="true">₹</span>' +
              '<input id="price-' + safeId + '" data-field="price" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="9" autocomplete="off" value="' + (product.price == null ? '' : escapeHtml(String(product.price))) + '" placeholder="Ask for price" aria-describedby="price-hint-' + safeId + '">' +
            '</div>' +
            '<p class="field-hint' + (priceHint.isSet ? ' is-set' : '') + '" id="price-hint-' + safeId + '" data-price-hint>' + escapeHtml(priceHint.text) + '</p>' +
          '</div>' +
          '<div class="field">' +
            '<label for="alt-' + safeId + '">Photo description <span>(optional)</span></label>' +
            '<input id="alt-' + safeId + '" data-field="alt" type="text" maxlength="140" autocomplete="off" value="' + escapeHtml(product.alt || '') + '" placeholder="For example: Maroon floral kurti with white print">' +
          '</div>' +
        '</div>' +
        '<input class="visually-hidden" data-photo-input type="file" accept="image/*" tabindex="-1" aria-hidden="true">' +
      '</article>';
  }

  function shelfPanelTemplate(shelfId, shelf, shelfIndex, totalShelves) {
    var products = shelf.products || [];
    var photoCount = 0;
    var dots = products.map(function (product) {
      var info = getPhotoInfo(product);
      if (!info.src) return '<span class="photo-dot"></span>';
      photoCount += 1;
      return '<span class="photo-dot is-on' + (info.status === 'pending' ? ' is-pending' : '') + '"></span>';
    }).join('');

    var waiting = products.filter(function (product) { return !!state.pendingPhotos[product.id]; }).length;
    var waitingText = waiting ? ' · ' + waiting + ' photo change' + (waiting > 1 ? 's' : '') + ' waiting to save' : '';
    var startHint = shelfStartHintText(shelf);
    var startIsSet = !!formatPrice(shelf.startingPrice);
    var cards = products.map(function (product, index) {
      return productCardTemplate(product, shelf, index);
    }).join('');

    return '' +
      '<section class="shelf-overview" aria-label="' + escapeHtml(shelf.name) + ' shelf settings">' +
        '<div class="shelf-overview-copy">' +
          '<p class="shelf-kicker">Shelf ' + pad2(shelfIndex + 1) + ' of ' + pad2(totalShelves) + '</p>' +
          '<h2>' + escapeHtml(shelf.name) + '</h2>' +
          '<p class="shelf-progress"><span class="photo-dots" aria-hidden="true">' + dots + '</span><span>' + photoCount + ' of ' + products.length + ' photos added' + waitingText + '</span></p>' +
        '</div>' +
        '<div class="starting-field">' +
          '<label for="shelf-starting-price">Starting price <span>(optional)</span></label>' +
          '<div class="price-input-wrap">' +
            '<span class="input-prefix" aria-hidden="true">₹</span>' +
            '<input id="shelf-starting-price" data-shelf-start-input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="9" autocomplete="off" value="' + (shelf.startingPrice == null ? '' : escapeHtml(String(shelf.startingPrice))) + '" placeholder="Not set" aria-describedby="shelf-start-hint">' +
          '</div>' +
          '<p class="field-hint' + (startIsSet ? ' is-set' : '') + '" id="shelf-start-hint" data-shelf-start-hint>' + escapeHtml(startHint) + '</p>' +
        '</div>' +
      '</section>' +
      (products.length
        ? '<div class="editor-grid">' + cards + '</div>'
        : '<div class="help-card"><h2>No products on this shelf yet</h2><p>Add products to this shelf in <code>js/catalog.js</code> on GitHub.</p></div>') +
      '<p class="shelf-tip">' + icon('spark') + '<span>Photos are cropped to a neat 4:5 portrait card. Uploaded pictures are resized in your browser before saving, so the website stays fast.</span></p>';
  }

  function renderProductsTab() {
    if (!state.catalog) return;
    var shelves = state.catalog.shelves;
    var shelfIds = Object.keys(shelves);
    if (!state.activeShelf || !shelves[state.activeShelf]) state.activeShelf = shelfIds[0] || null;

    dom.shelfTabs.innerHTML = shelfIds.map(function (shelfId) {
      var shelf = shelves[shelfId];
      var products = shelf.products || [];
      var count = products.filter(function (product) { return !!getPhotoInfo(product).src; }).length;
      var complete = products.length > 0 && count === products.length;
      return '<button class="shelf-tab" type="button" data-shelf-tab="' + escapeHtml(shelfId) + '" aria-pressed="' + (shelfId === state.activeShelf ? 'true' : 'false') + '">' +
        escapeHtml(shelf.name) +
        '<span class="shelf-tab-count' + (complete ? ' is-complete' : '') + '">' + count + '/' + products.length + '</span>' +
      '</button>';
    }).join('');

    if (!state.activeShelf) {
      dom.shelfPanel.innerHTML = '<div class="help-card"><h2>No shelves found</h2><p>Add your shelves to <code>js/catalog.js</code> on GitHub, then reload the studio.</p></div>';
      return;
    }

    var shelfIndex = shelfIds.indexOf(state.activeShelf);
    dom.shelfPanel.innerHTML = shelfPanelTemplate(state.activeShelf, shelves[state.activeShelf], shelfIndex, shelfIds.length);
  }

  function onShelfTabsClick(event) {
    var button = event.target.closest ? event.target.closest('[data-shelf-tab]') : null;
    if (!button) return;
    var shelfId = button.getAttribute('data-shelf-tab');
    if (!shelfId || shelfId === state.activeShelf) return;
    state.activeShelf = shelfId;
    renderProductsTab();
    var freshButton = dom.shelfTabs.querySelector('[data-shelf-tab="' + cssEscape(shelfId) + '"]');
    if (freshButton) freshButton.focus();
  }

  function updateCardPriceHint(card, product, shelf) {
    var hint = $('[data-price-hint]', card);
    if (!hint) return;
    var info = productPriceHint(product, shelf);
    hint.textContent = info.text;
    hint.classList.toggle('is-set', info.isSet);
  }

  function onShelfPanelInput(event) {
    var target = event.target;
    if (!target || !target.matches) return;

    if (target.matches('[data-shelf-start-input]')) {
      var cleanStart = sanitizeDigits(target.value, 9);
      if (target.value !== cleanStart) target.value = cleanStart;
      var shelf = state.catalog.shelves[state.activeShelf];
      if (!shelf) return;
      shelf.startingPrice = cleanStart ? parseInt(cleanStart, 10) : null;
      var startHint = $('[data-shelf-start-hint]', dom.shelfPanel);
      if (startHint) {
        startHint.textContent = shelfStartHintText(shelf);
        startHint.classList.toggle('is-set', !!formatPrice(shelf.startingPrice));
      }
      $$('[data-product-card]', dom.shelfPanel).forEach(function (card) {
        var found = findProduct(card.getAttribute('data-product-card'));
        if (found) updateCardPriceHint(card, found.product, found.shelf);
      });
      updateDirtyUi();
      return;
    }

    var field = target.getAttribute('data-field');
    if (!field) return;
    var card = target.closest('[data-product-card]');
    if (!card) return;
    var found = findProduct(card.getAttribute('data-product-card'));
    if (!found) return;

    if (field === 'name') {
      found.product.name = target.value;
      target.removeAttribute('aria-invalid');
    } else if (field === 'alt') {
      found.product.alt = target.value;
    } else if (field === 'price') {
      var cleanPrice = sanitizeDigits(target.value, 9);
      if (target.value !== cleanPrice) target.value = cleanPrice;
      found.product.price = cleanPrice ? parseInt(cleanPrice, 10) : null;
      updateCardPriceHint(card, found.product, found.shelf);
    }
    updateDirtyUi();
  }

  function onShelfPanelFocusOut(event) {
    var target = event.target;
    if (!target || !target.matches || !target.matches('[data-field="name"]')) return;
    var card = target.closest('[data-product-card]');
    if (!card) return;
    var found = findProduct(card.getAttribute('data-product-card'));
    if (!found) return;
    var trimmed = target.value.trim();
    if (trimmed !== target.value) target.value = trimmed;
    found.product.name = trimmed;
    updateDirtyUi();
  }

  function stagePhotoRemoval(productId) {
    var found = findProduct(productId);
    if (!found) return;
    found.product.image = null;
    state.pendingPhotos[productId] = { type: 'remove' };
    renderProductsTab();
    updateDirtyUi();
  }

  function revertPhoto(productId) {
    var found = findProduct(productId);
    if (!found) return;
    var base = baselineProduct(productId);
    found.product.image = base && base.product.image ? base.product.image : null;
    delete state.pendingPhotos[productId];
    renderProductsTab();
    updateDirtyUi();
  }

  function onShelfPanelClick(event) {
    var button = event.target.closest ? event.target.closest('[data-photo-action]') : null;
    if (!button) return;
    var card = button.closest('[data-product-card]');
    if (!card) return;
    var productId = card.getAttribute('data-product-card');
    var action = button.getAttribute('data-photo-action');

    if (action === 'choose') {
      var input = $('[data-photo-input]', card);
      if (input) input.click();
    } else if (action === 'remove') {
      stagePhotoRemoval(productId);
    } else if (action === 'revert') {
      revertPhoto(productId);
    }
  }

  function onShelfPanelChange(event) {
    var input = event.target;
    if (!input || !input.matches || !input.matches('[data-photo-input]')) return;
    var card = input.closest('[data-product-card]');
    var file = input.files && input.files[0];
    input.value = '';
    if (card && file) handlePhotoFile(card.getAttribute('data-product-card'), file);
  }

  function onShelfPanelError(event) {
    var img = event.target;
    if (!img || !img.classList || !img.classList.contains('editor-photo-img')) return;
    img.hidden = true;
    var frame = img.closest('.editor-photo-frame');
    var chip = frame ? $('[data-photo-chip]', frame) : null;
    if (chip) {
      chip.textContent = 'Photo missing';
      chip.classList.remove('photo-chip--pending', 'photo-chip--saved');
      chip.classList.add('photo-chip--removed');
    }
  }

  /* ======================================================================
     Photo selection, cropping & compression
     ====================================================================== */

  async function loadImageSource(file) {
    if (typeof window.createImageBitmap === 'function') {
      try {
        var bitmap = await window.createImageBitmap(file, { imageOrientation: 'from-image' });
        if (bitmap && bitmap.width && bitmap.height) {
          return {
            drawable: bitmap,
            width: bitmap.width,
            height: bitmap.height,
            cleanup: function () { if (typeof bitmap.close === 'function') bitmap.close(); }
          };
        }
      } catch (error) {
        // Some browsers do not support the options argument; try again without it.
        try {
          var fallbackBitmap = await window.createImageBitmap(file);
          if (fallbackBitmap && fallbackBitmap.width && fallbackBitmap.height) {
            return {
              drawable: fallbackBitmap,
              width: fallbackBitmap.width,
              height: fallbackBitmap.height,
              cleanup: function () { if (typeof fallbackBitmap.close === 'function') fallbackBitmap.close(); }
            };
          }
        } catch (secondError) {
          // Fall through to the <img> decoder below.
        }
      }
    }

    return await new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var image = new Image();
      image.onload = function () {
        if (!image.naturalWidth || !image.naturalHeight) {
          URL.revokeObjectURL(url);
          reject(new Error('empty-image'));
          return;
        }
        resolve({
          drawable: image,
          width: image.naturalWidth,
          height: image.naturalHeight,
          cleanup: function () { URL.revokeObjectURL(url); }
        });
      };
      image.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('decode-failed'));
      };
      image.src = url;
    });
  }

  async function handlePhotoFile(productId, file) {
    if (!file) return;
    if (file.type && file.type.indexOf('image/') !== 0) {
      showToast('error', 'That file is not a photo', 'Choose a JPG, PNG or WebP image.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      showToast('error', 'This photo is very large', 'Choose a photo smaller than 30 MB.');
      return;
    }
    try {
      var source = await loadImageSource(file);
      openCropper(productId, source, file.name || 'Selected photo');
    } catch (error) {
      showToast('error', 'Could not open that photo', 'Try a JPG, PNG or WebP image instead.');
    }
  }

  function drawCropped(context, source, targetWidth, targetHeight, zoom, offsetX, offsetY) {
    var scale = Math.max(targetWidth / source.width, targetHeight / source.height) * zoom;
    var drawWidth = source.width * scale;
    var drawHeight = source.height * scale;
    var maxX = Math.max(0, (drawWidth - targetWidth) / 2);
    var maxY = Math.max(0, (drawHeight - targetHeight) / 2);
    var dx = (targetWidth - drawWidth) / 2 + (offsetX / 100) * maxX;
    var dy = (targetHeight - drawHeight) / 2 + (offsetY / 100) * maxY;

    context.save();
    context.fillStyle = '#f0e4d0';
    context.fillRect(0, 0, targetWidth, targetHeight);
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(source.drawable, dx, dy, drawWidth, drawHeight);
    context.restore();
  }

  function drawCropPreview() {
    if (!state.cropper) return;
    var context = dom.cropCanvas.getContext('2d');
    if (!context) return;
    drawCropped(
      context,
      state.cropper.source,
      dom.cropCanvas.width,
      dom.cropCanvas.height,
      state.cropper.zoom,
      state.cropper.x,
      state.cropper.y
    );
  }

  function openCropper(productId, source, fileName) {
    if (state.cropper) {
      try { state.cropper.source.cleanup(); } catch (error) { /* ignore */ }
      state.cropper = null;
    }
    state.cropper = { productId: productId, source: source, fileName: fileName, zoom: 1, x: 0, y: 0 };
    dom.cropZoom.value = '1';
    dom.cropX.value = '0';
    dom.cropY.value = '0';
    dom.cropApply.disabled = false;
    dom.cropApply.innerHTML = icon('check') + 'Use this photo';
    dom.cropLead.textContent = (fileName ? fileName + ' — ' : '') + 'zoom in and slide to choose exactly what shows in the 4:5 product card.';
    drawCropPreview();

    if (typeof dom.cropDialog.showModal === 'function') {
      try {
        dom.cropDialog.showModal();
      } catch (error) {
        dom.cropDialog.setAttribute('open', '');
      }
    } else {
      dom.cropDialog.setAttribute('open', '');
    }
    if (dom.cropApply.focus) dom.cropApply.focus();
  }

  function cleanupCropper() {
    if (state.cropper && state.cropper.source) {
      try { state.cropper.source.cleanup(); } catch (error) { /* ignore */ }
    }
    state.cropper = null;
  }

  function closeCropper() {
    if (dom.cropDialog.open && typeof dom.cropDialog.close === 'function') dom.cropDialog.close();
    else {
      dom.cropDialog.removeAttribute('open');
      cleanupCropper();
    }
  }

  function onCropSliderChange() {
    if (!state.cropper) return;
    state.cropper.zoom = parseFloat(dom.cropZoom.value) || 1;
    state.cropper.x = parseFloat(dom.cropX.value) || 0;
    state.cropper.y = parseFloat(dom.cropY.value) || 0;
    drawCropPreview();
  }

  function applyCrop() {
    if (!state.cropper) return;
    var crop = state.cropper;
    var dataUrl;
    var base64;
    try {
      var out = document.createElement('canvas');
      out.width = PHOTO_W;
      out.height = PHOTO_H;
      var context = out.getContext('2d');
      if (!context) throw new Error('no-canvas');
      drawCropped(context, crop.source, PHOTO_W, PHOTO_H, crop.zoom, crop.x, crop.y);

      var quality = 0.86;
      dataUrl = out.toDataURL('image/jpeg', quality);
      while (dataUrl.length * 0.75 > TARGET_PHOTO_BYTES && quality > 0.57) {
        quality -= 0.07;
        dataUrl = out.toDataURL('image/jpeg', quality);
      }
      base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
      if (!base64) throw new Error('empty-image');
    } catch (error) {
      closeCropper();
      showToast('error', 'Could not prepare this photo', 'Please try another image. JPG, PNG and WebP work best.');
      return;
    }

    var productId = crop.productId;
    var photoPath = newPhotoPath(productId);
    state.pendingPhotos[productId] = { type: 'upload', dataUrl: dataUrl, base64: base64, path: photoPath };
    var found = findProduct(productId);
    if (found) found.product.image = photoPath;
    closeCropper();
    renderProductsTab();
    updateDirtyUi();
  }

  /* ======================================================================
     Shop phone tab
     ====================================================================== */

  function renderPhonePreview() {
    var digits = state.phoneDraft;
    dom.phonePreview.textContent = digits ? displayPhone(digits) : 'Enter a number';
  }

  function showPhoneError(message) {
    dom.phoneError.textContent = message;
    dom.phoneError.hidden = false;
    dom.phoneInput.setAttribute('aria-invalid', 'true');
  }

  function hidePhoneError() {
    dom.phoneError.textContent = '';
    dom.phoneError.hidden = true;
    dom.phoneInput.removeAttribute('aria-invalid');
  }

  function syncPhonePanel() {
    dom.phoneInput.value = state.phoneDraft || '';
    renderPhonePreview();
    hidePhoneError();
  }

  function onPhoneInput() {
    var digits = sanitizeDigits(dom.phoneInput.value, 10);
    if (dom.phoneInput.value !== digits) dom.phoneInput.value = digits;
    state.phoneDraft = digits;
    renderPhonePreview();
    hidePhoneError();
    updateDirtyUi();
  }

  function onPhonePaste(event) {
    var clipboard = event.clipboardData || window.clipboardData;
    if (!clipboard || typeof clipboard.getData !== 'function') return;
    var text = clipboard.getData('text');
    if (!text) return;
    event.preventDefault();
    var digits = phoneDigits10(text);
    dom.phoneInput.value = digits;
    onPhoneInput();
  }

  /* ======================================================================
     Publishing: build commit & update main branch
     ====================================================================== */

  function buildCommitMessage(parts) {
    var pieces = [];
    if (parts.photos > 0) pieces.push(parts.photos === 1 ? '1 photo' : parts.photos + ' photos');
    if (parts.productDetails) pieces.push('product details');
    if (parts.phone) pieces.push('shop phone');
    if (!pieces.length) pieces.push('website');
    return 'Owner studio: update ' + pieces.join(', ');
  }

  async function commitFiles(options) {
    var refData = await api(repoPath('/git/ref/heads/' + encodeURIComponent(BRANCH)));
    var headSha = refData && refData.object ? refData.object.sha : '';
    if (!headSha) throw new Error('Could not read the main branch.');
    if (headSha !== options.expectedHead) throw new ConflictError();

    var headCommit = await api(repoPath('/git/commits/' + encodeURIComponent(headSha)));
    if (!headCommit || !headCommit.tree) throw new Error('Could not read the latest commit.');
    var treeEntries = [];

    for (var i = 0; i < options.uploads.length; i++) {
      var upload = options.uploads[i];
      var blob = await api(repoPath('/git/blobs'), {
        method: 'POST',
        body: { content: upload.content, encoding: upload.encoding }
      });
      if (!blob || !blob.sha) throw new Error('GitHub did not return a blob for ' + upload.path + '.');
      treeEntries.push({ path: upload.path, mode: '100644', type: 'blob', sha: blob.sha });
    }

    options.deletions.forEach(function (path) {
      treeEntries.push({ path: path, mode: '100644', type: 'blob', sha: null });
    });

    var newTree = await api(repoPath('/git/trees'), {
      method: 'POST',
      body: { base_tree: headCommit.tree.sha, tree: treeEntries }
    });
    if (!newTree || !newTree.sha) throw new Error('GitHub did not return a tree for the new commit.');

    var newCommit = await api(repoPath('/git/commits'), {
      method: 'POST',
      body: { message: options.message, tree: newTree.sha, parents: [headSha] }
    });
    if (!newCommit || !newCommit.sha) throw new Error('GitHub did not return the new commit.');

    try {
      await api(repoPath('/git/refs/heads/' + encodeURIComponent(BRANCH)), {
        method: 'PATCH',
        body: { sha: newCommit.sha, force: false }
      });
    } catch (error) {
      if (error instanceof HttpError && (error.status === 409 || error.status === 422)) throw new ConflictError();
      throw error;
    }

    return {
      sha: newCommit.sha,
      url: newCommit.html_url || (REPO_URL + '/commit/' + newCommit.sha)
    };
  }

  async function saveChanges() {
    if (state.saving || !state.loaded) return;

    // 1. Validate product names and tidy stray spaces.
    var shelfIds = Object.keys(state.catalog.shelves);
    for (var s = 0; s < shelfIds.length; s++) {
      var shelf = state.catalog.shelves[shelfIds[s]];
      for (var i = 0; i < shelf.products.length; i++) {
        var product = shelf.products[i];
        product.name = String(product.name || '').trim();
        product.alt = String(product.alt || '').trim();
        if (!product.name) {
          state.activeTab = 'products';
          state.activeShelf = shelfIds[s];
          renderStudio();
          var card = dom.shelfPanel.querySelector('[data-product-card="' + cssEscape(product.id) + '"]');
          var input = card ? $('[data-field="name"]', card) : null;
          if (input) {
            input.setAttribute('aria-invalid', 'true');
            input.scrollIntoView({ block: 'center', behavior: 'smooth' });
            input.focus();
          }
          showToast('error', 'Product name needed', 'Give every product a name before saving. ' + shelf.name + ' — Design ' + pad2(i + 1) + ' is blank.');
          return;
        }
      }
    }

    // 2. Validate the phone number if it was edited.
    var oldPhoneDigits = baselinePhoneDigits();
    var phoneChanged = state.phoneDraft !== oldPhoneDigits;
    if (phoneChanged && !isValidPhone(state.phoneDraft)) {
      switchTab('phone');
      showPhoneError('Enter a valid 10-digit mobile number starting with 6, 7, 8 or 9.');
      dom.phoneInput.focus();
      showToast('error', 'Check the phone number', 'The shop phone number must be a 10-digit Indian mobile number.');
      return;
    }

    // 3. Work out everything that changed compared with the saved catalogue.
    //    The new phone number is applied to a copy: if publishing fails, the
    //    studio keeps showing the last saved number so nothing drifts apart.
    var oldCatalogSnapshot = clone(state.baseline);
    var productDetailsChanged = JSON.stringify(state.catalog) !== JSON.stringify(state.baseline);
    var nextCatalog = clone(state.catalog);
    if (phoneChanged) applyPhoneToCatalog(nextCatalog, state.phoneDraft);
    var catalogChanged = JSON.stringify(nextCatalog) !== JSON.stringify(state.baseline);

    if (!isDirty()) {
      showToast('info', 'Nothing to save', 'You have no unsaved changes yet.');
      return;
    }

    setSaving(true);
    try {
      var uploads = [];
      var deletions = new Set();
      var uploadPaths = new Set();

      Object.keys(state.pendingPhotos).forEach(function (productId) {
        var pending = state.pendingPhotos[productId];
        if (pending.type === 'upload') uploadPaths.add(pending.path);
      });

      // Photos currently referenced after the pending changes.
      var referencedPaths = new Set();
      Object.keys(nextCatalog.shelves).forEach(function (id) {
        nextCatalog.shelves[id].products.forEach(function (item) {
          if (item.image) referencedPaths.add(normalizeAssetPath(item.image));
        });
      });

      // Old photo files that can now be removed (replaced with another filename, or removed).
      Object.keys(state.pendingPhotos).forEach(function (productId) {
        var base = baselineProduct(productId);
        if (!base || !base.product.image) return;
        var oldPath = normalizeAssetPath(base.product.image);
        if (!isProductAsset(oldPath)) return;
        var pending = state.pendingPhotos[productId];
        var newPath = pending.type === 'upload' ? pending.path : null;
        if (oldPath === newPath) return;
        if (referencedPaths.has(oldPath)) return;
        if (uploadPaths.has(oldPath)) return;
        deletions.add(oldPath);
      });
      uploadPaths.forEach(function (path) { deletions.delete(path); });

      // The catalogue file.
      if (catalogChanged) {
        uploads.push({
          path: 'js/catalog.js',
          content: serializeCatalog(state.header, nextCatalog),
          encoding: 'utf-8'
        });
      }

      // New / replaced photos (all stored as optimised JPEGs).
      Object.keys(state.pendingPhotos).forEach(function (productId) {
        var pending = state.pendingPhotos[productId];
        if (pending.type === 'upload') {
          uploads.push({
            path: pending.path,
            content: pending.base64,
            encoding: 'base64'
          });
        }
      });

      // When the phone number changes, keep the no-JavaScript fallbacks in the
      // HTML pages (links, visible numbers, metadata and JSON-LD) in step.
      if (phoneChanged) {
        var htmlFiles = ['index.html', '404.html'];
        for (var h = 0; h < htmlFiles.length; h++) {
          var htmlPath = htmlFiles[h];
          var htmlFile = await api(repoPath('/contents/' + htmlPath + '?ref=' + encodeURIComponent(state.ref)));
          if (!htmlFile || typeof htmlFile.content !== 'string') continue;
          var original = decodeBase64Utf8(htmlFile.content);
          var patched = patchPhoneInHtml(original, oldCatalogSnapshot, nextCatalog);
          if (patched !== original) {
            uploads.push({ path: htmlPath, content: patched, encoding: 'utf-8' });
          }
        }
      }

      if (!uploads.length && deletions.size === 0) {
        setSaving(false);
        showToast('info', 'Nothing to save', 'You have no unsaved changes yet.');
        updateDirtyUi();
        return;
      }

      var photoChangeCount = Object.keys(state.pendingPhotos).length;
      var message = buildCommitMessage({
        photos: photoChangeCount,
        productDetails: productDetailsChanged,
        phone: phoneChanged
      });

      var result = await commitFiles({
        expectedHead: state.ref,
        uploads: uploads,
        deletions: Array.from(deletions),
        message: message
      });

      state.ref = result.sha;
      state.catalog = clone(nextCatalog);
      state.baseline = clone(nextCatalog);
      state.pendingPhotos = {};
      state.phoneDraft = baselinePhoneDigits();
      state.lastSynced = new Date();
      state.statusNote = 'Published just now — your website updates within about a minute.';
      setSaving(false);
      renderStudio();
      showToast('success', 'Changes published', 'Your website will show them in about a minute.', {
        link: result.url,
        linkText: 'View this save on GitHub'
      });
    } catch (error) {
      setSaving(false);
      showToast('error', 'Could not publish changes', friendlyError(error));
      updateDirtyUi();
    }
  }

  /* ======================================================================
     Toasts
     ====================================================================== */

  function removeToast(toast) {
    if (toast && toast.parentNode) toast.parentNode.removeChild(toast);
  }

  function showToast(type, title, message, options) {
    var opts = options || {};
    var kind = type === 'error' ? 'error' : (type === 'success' ? 'success' : 'info');
    var toast = document.createElement('div');
    toast.className = 'toast toast--' + kind;
    toast.setAttribute('role', kind === 'error' ? 'alert' : 'status');

    var iconWrap = document.createElement('span');
    iconWrap.className = 'toast-icon';
    iconWrap.setAttribute('aria-hidden', 'true');
    iconWrap.innerHTML = icon(kind === 'success' ? 'check' : (kind === 'error' ? 'alert' : 'info'));

    var body = document.createElement('div');
    body.className = 'toast-body';
    var titleEl = document.createElement('strong');
    titleEl.className = 'toast-title';
    titleEl.textContent = title || '';
    body.appendChild(titleEl);
    if (message) {
      var msgEl = document.createElement('p');
      msgEl.className = 'toast-msg';
      msgEl.textContent = message;
      body.appendChild(msgEl);
    }
    if (opts.link) {
      var link = document.createElement('a');
      link.className = 'toast-link';
      link.href = opts.link;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = (opts.linkText || 'Open link') + ' ↗';
      body.appendChild(link);
    }

    var close = document.createElement('button');
    close.type = 'button';
    close.className = 'toast-close';
    close.setAttribute('aria-label', 'Dismiss notification');
    close.innerHTML = icon('close');
    close.addEventListener('click', function () { removeToast(toast); });

    toast.appendChild(iconWrap);
    toast.appendChild(body);
    toast.appendChild(close);
    dom.toastRegion.appendChild(toast);
    while (dom.toastRegion.children.length > 3) {
      dom.toastRegion.removeChild(dom.toastRegion.firstElementChild);
    }

    var timer = window.setTimeout(function () { removeToast(toast); }, kind === 'error' ? 11000 : 8000);
    toast.addEventListener('mouseenter', function () { window.clearTimeout(timer); });
    toast.addEventListener('mouseleave', function () {
      timer = window.setTimeout(function () { removeToast(toast); }, 4000);
    });
  }

  /* ======================================================================
     Wiring
     ====================================================================== */

  function cacheDom() {
    dom.loginView = $('#login-view');
    dom.loginForm = $('#login-form');
    dom.loginError = $('#login-error');
    dom.tokenInput = $('#token-input');
    dom.tokenToggle = $('#token-toggle');
    dom.tokenToggleIcon = $('#token-toggle-icon');
    dom.rememberInput = $('#remember-token');
    dom.loginSubmit = $('#login-submit');
    dom.loginSubmitLabel = $('#login-submit-label');
    dom.loginSpinner = $('#login-spinner');

    dom.appView = $('#app-view');
    dom.userChip = $('#user-chip');
    dom.saveBtn = $('#save-btn');
    dom.saveLabel = $('#save-label');
    dom.saveSpinner = $('#save-spinner');

    dom.loadingView = $('#loading-view');
    dom.errorView = $('#error-view');
    dom.errorMessage = $('#error-message');
    dom.retryBtn = $('#retry-btn');
    dom.errorSignoutBtn = $('#error-signout-btn');
    dom.studio = $('#studio');

    dom.syncStatus = $('#sync-status');
    dom.dirtyPill = $('#dirty-pill');
    dom.dirtyText = $('#dirty-text');
    dom.studioTabs = $('.studio-tabs');

    dom.shelfTabs = $('#shelf-tabs');
    dom.shelfPanel = $('#shelf-panel');

    dom.phoneInput = $('#phone-input');
    dom.phoneError = $('#phone-error');
    dom.phonePreview = $('#phone-preview');

    dom.cropDialog = $('#crop-dialog');
    dom.cropClose = $('#crop-close');
    dom.cropLead = $('#crop-lead');
    dom.cropCanvas = $('#crop-canvas');
    dom.cropZoom = $('#crop-zoom');
    dom.cropX = $('#crop-x');
    dom.cropY = $('#crop-y');
    dom.cropCancel = $('#crop-cancel');
    dom.cropApply = $('#crop-apply');

    dom.toastRegion = $('#toast-region');
  }

  function bindEvents() {
    dom.loginForm.addEventListener('submit', handleLoginSubmit);
    dom.tokenToggle.addEventListener('click', toggleTokenVisibility);
    dom.tokenInput.addEventListener('input', hideLoginError);

    dom.studioTabs.addEventListener('click', function (event) {
      var tab = event.target.closest ? event.target.closest('[data-tab]') : null;
      if (tab) switchTab(tab.getAttribute('data-tab'));
    });
    dom.studioTabs.addEventListener('keydown', function (event) {
      var keys = Object.keys(TAB_META);
      var index = keys.indexOf(state.activeTab);
      var next = null;
      if (event.key === 'ArrowRight') next = keys[(index + 1) % keys.length];
      else if (event.key === 'ArrowLeft') next = keys[(index - 1 + keys.length) % keys.length];
      else if (event.key === 'Home') next = keys[0];
      else if (event.key === 'End') next = keys[keys.length - 1];
      if (!next) return;
      event.preventDefault();
      switchTab(next);
      var nextTab = $('#' + TAB_META[next].tab);
      if (nextTab) nextTab.focus();
    });

    dom.shelfTabs.addEventListener('click', onShelfTabsClick);
    dom.shelfPanel.addEventListener('click', onShelfPanelClick);
    dom.shelfPanel.addEventListener('input', onShelfPanelInput);
    dom.shelfPanel.addEventListener('change', onShelfPanelChange);
    dom.shelfPanel.addEventListener('focusout', onShelfPanelFocusOut);
    dom.shelfPanel.addEventListener('error', onShelfPanelError, true);

    dom.phoneInput.addEventListener('input', onPhoneInput);
    dom.phoneInput.addEventListener('paste', onPhonePaste);

    dom.saveBtn.addEventListener('click', saveChanges);
    $('#signout-btn').addEventListener('click', requestSignOut);
    dom.errorSignoutBtn.addEventListener('click', requestSignOut);
    dom.retryBtn.addEventListener('click', retryLoad);

    [dom.cropZoom, dom.cropX, dom.cropY].forEach(function (slider) {
      slider.addEventListener('input', onCropSliderChange);
    });
    dom.cropApply.addEventListener('click', applyCrop);
    dom.cropCancel.addEventListener('click', closeCropper);
    dom.cropClose.addEventListener('click', closeCropper);
    dom.cropDialog.addEventListener('close', cleanupCropper);
    dom.cropDialog.addEventListener('click', function (event) {
      if (event.target === dom.cropDialog) closeCropper();
    });

    window.addEventListener('beforeunload', function (event) {
      if (!isDirty()) return;
      event.preventDefault();
      event.returnValue = '';
      return '';
    });
  }

  function init() {
    cacheDom();
    bindEvents();
    updateDirtyUi();
    boot();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
