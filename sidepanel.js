/* ============================================================
   Password Saver — side panel logic
   Vanilla JS. No network, no dependencies.
   Storage: chrome.storage.local  |  Optional: PIN + AES-256-GCM
   ============================================================ */

'use strict';

/* ------------------------------------------------------------
   Small utilities
   ------------------------------------------------------------ */

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ESCAPES[ch]);

function uid() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

function randomBytes(length) {
  return crypto.getRandomValues(new Uint8Array(length));
}

function bytesToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/* ------------------------------------------------------------
   Crypto (PIN -> PBKDF2 -> AES-256-GCM)
   ------------------------------------------------------------ */

const PBKDF2_ITERATIONS = 150000;
const VAULT_KEY = 'vault';
const SETTINGS_KEY = 'settings';

async function deriveKey(pin, saltBytes, iterations) {
  const material = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(pin),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: saltBytes, iterations, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function encryptJSON(key, value) {
  const iv = randomBytes(12);
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    textEncoder.encode(JSON.stringify(value))
  );
  return { iv: bytesToBase64(iv), data: bytesToBase64(new Uint8Array(cipher)) };
}

async function decryptJSON(key, payload) {
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(payload.iv) },
    key,
    base64ToBytes(payload.data)
  );
  return JSON.parse(textDecoder.decode(plain));
}

/* ------------------------------------------------------------
   App state
   ------------------------------------------------------------ */

const state = {
  entries: [],
  pinEnabled: false,
  locked: false,
  key: null,
  salt: null,
  iterations: PBKDF2_ITERATIONS,
  settings: { autoLockMinutes: 5, theme: 'system', ui: 'classic' },
  query: '',
  editingId: null,
  detailId: null,
};

let lockTimer = null;
let toastTimer = null;
let pinDialogMode = 'set';
let detailRevealed = false;

/* ------------------------------------------------------------
   Storage helpers
   ------------------------------------------------------------ */

async function readVault() {
  const store = await chrome.storage.local.get(VAULT_KEY);
  return store[VAULT_KEY] || null;
}

async function writePlainVault(entries) {
  await chrome.storage.local.set({
    [VAULT_KEY]: { version: 1, pinEnabled: false, entries },
  });
}

async function writeEncryptedVault(key, entries, salt, iterations) {
  const payload = await encryptJSON(key, { entries });
  await chrome.storage.local.set({
    [VAULT_KEY]: {
      version: 1,
      pinEnabled: true,
      salt,
      iterations,
      iv: payload.iv,
      data: payload.data,
    },
  });
}

async function persist() {
  if (!state.pinEnabled) {
    await writePlainVault(state.entries);
    return;
  }
  if (!state.key) throw new Error('Vault is locked');
  await writeEncryptedVault(state.key, state.entries, state.salt, state.iterations);
}

async function loadSettings() {
  const store = await chrome.storage.local.get(SETTINGS_KEY);
  const saved = store[SETTINGS_KEY] || {};

  /* Older builds stored the UI style inside `theme`. Migrate it. */
  const legacyUi = saved.theme === 'mono' || saved.theme === 'glass' ? saved.theme : null;
  const ui = ['classic', 'mono', 'glass', 'md3', 'gradient', 'minimal', 'enterprise', 'memphis'].includes(
    saved.ui
  )
    ? saved.ui
    : legacyUi || 'classic';
  const theme = ['system', 'light', 'dark'].includes(saved.theme)
    ? saved.theme
    : 'system';

  return {
    autoLockMinutes: Number.isFinite(Number(saved.autoLockMinutes))
      ? Number(saved.autoLockMinutes)
      : 5,
    theme,
    ui,
  };
}

async function saveSettings() {
  await chrome.storage.local.set({ [SETTINGS_KEY]: state.settings });
}

/* ------------------------------------------------------------
   Appearance: light/dark + UI style
   `theme` is only light / dark / system (home screen icon).
   `ui` is the whole design language: classic / mono / glass.
   Both are independent, so every UI has a light AND dark look.
   ------------------------------------------------------------ */

const themeMedia = window.matchMedia('(prefers-color-scheme: dark)');

function effectiveTheme() {
  const preference = state.settings.theme;
  if (preference === 'light' || preference === 'dark') return preference;
  return themeMedia.matches ? 'dark' : 'light';
}

function applyTheme() {
  const theme = effectiveTheme();
  const root = document.documentElement;
  root.setAttribute('data-theme', theme);
  root.setAttribute('data-ui', state.settings.ui);
  try {
    localStorage.setItem('ps-theme', state.settings.theme);
    localStorage.setItem('ps-ui', state.settings.ui);
  } catch (err) {
    /* ignore storage errors */
  }
  updateThemeControls(theme);
}

function updateThemeControls(theme = effectiveTheme()) {
  const target = theme === 'dark' ? 'light' : 'dark';
  const label = target === 'light' ? 'Switch to light mode' : 'Switch to dark mode';
  const isDark = theme === 'dark';

  /* Light mode shows the night icon; dark mode shows the light bulb. */
  const moon = $('#themeIconMoon');
  const light = $('#themeIconLight');
  if (moon) moon.classList.toggle('hidden', isDark);
  if (light) light.classList.toggle('hidden', !isDark);

  const button = $('#btnTheme');
  if (button) {
    button.title = label;
    button.setAttribute('aria-label', label);
  }

  document.querySelectorAll('#uiGrid .theme-option').forEach((option) => {
    const active = option.dataset.uiChoice === state.settings.ui;
    option.setAttribute('aria-checked', active ? 'true' : 'false');
  });
}

const THEME_MESSAGES = {
  system: 'Following system theme',
  light: 'Light mode on',
  dark: 'Dark mode on',
};

const UI_MESSAGES = {
  classic: 'Classic UI on',
  mono: 'Monochromatic UI on',
  glass: 'Liquid Glass UI on',
  md3: 'Material 3 UI on',
  gradient: 'Gradient UI on',
  minimal: 'Minimal UI on',
  enterprise: 'Enterprise Dashboard UI on',
  memphis: 'Memphis UI on',
};

async function setTheme(theme) {
  state.settings.theme = theme;
  applyTheme();
  await saveSettings();
  toast(THEME_MESSAGES[theme] || 'Theme updated');
}

async function setUi(ui) {
  state.settings.ui = ui;
  applyTheme();
  await saveSettings();
  toast(UI_MESSAGES[ui] || 'UI updated');
}

/* ------------------------------------------------------------
   Entries
   ------------------------------------------------------------ */

function normalizeEntry(raw = {}) {
  const now = Date.now();
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : uid(),
    company: String(raw.company || '').slice(0, 120),
    username: String(raw.username || '').slice(0, 200),
    password: String(raw.password || '').slice(0, 300),
    note: String(raw.note || '').slice(0, 4000),
    createdAt: Number(raw.createdAt) || now,
    updatedAt: Number(raw.updatedAt) || now,
    lastUsedAt: Number(raw.lastUsedAt) || 0,
  };
}

function visibleEntries() {
  const query = state.query.trim().toLowerCase();
  let list = state.entries.slice();
  if (query) {
    list = list.filter((entry) =>
      [entry.company, entry.username, entry.note]
        .some((value) => String(value || '').toLowerCase().includes(query))
    );
  }
  list.sort((a, b) => {
    const aTime = a.lastUsedAt || a.updatedAt || 0;
    const bTime = b.lastUsedAt || b.updatedAt || 0;
    return bTime - aTime;
  });
  return list;
}

/* ------------------------------------------------------------
   Rendering
   ------------------------------------------------------------ */

function render() {
  $('#lockScreen').classList.toggle('hidden', !state.locked);
  $('#app').classList.toggle('hidden', state.locked);
  if (state.locked) return;

  renderList();
  updateSecurityUI();
}

function renderList() {
  const total = state.entries.length;
  $('#countLabel').textContent = `${total} saved`;

  if (total === 0) {
    $('#list').innerHTML = emptyStateHTML();
    return;
  }

  const list = visibleEntries();
  if (list.length === 0) {
    $('#list').innerHTML = `
      <div class="empty">
        <div class="empty-art"><svg class="icon"><use href="#i-search"/></svg></div>
        <h2>No matches</h2>
        <p>No results for "${esc(state.query)}". Try a different spelling.</p>
      </div>`;
    return;
  }

  $('#list').innerHTML = list.map(cardHTML).join('');
}

function emptyStateHTML() {
  return `
    <div class="empty">
      <div class="empty-art"><svg class="icon"><use href="#i-shield"/></svg></div>
      <h2>No passwords yet</h2>
      <p>Add your first password. Everything is saved offline on this device.</p>
      <button class="btn primary" id="btnAddEmpty" type="button">
        <svg class="icon"><use href="#i-plus"/></svg> Add password
      </button>
    </div>`;
}

function cardHTML(entry) {
  const title = entry.company || entry.username || 'Untitled';
  const initial = title.trim().charAt(0).toUpperCase() || '?';
  return `
    <article class="card" data-id="${esc(entry.id)}" tabindex="0" role="button"
             aria-label="Open ${esc(title)}">
      <div class="avatar">${esc(initial)}</div>
      <div class="card-body">
        <div class="card-title">${esc(title)}</div>
      </div>
    </article>`;
}

function updateSecurityUI() {
  $('#btnLock').classList.toggle('hidden', !state.pinEnabled);
  $('#pinStatusText').textContent = state.pinEnabled
    ? 'On — entries encrypted with AES-256-GCM'
    : 'Off — entries are stored as plain text on this device';
  $('#btnPinSet').textContent = state.pinEnabled ? 'Change PIN' : 'Set PIN';
  $('#btnPinOff').classList.toggle('hidden', !state.pinEnabled);
  $('#selAutoLock').value = String(state.settings.autoLockMinutes);
}

/* ------------------------------------------------------------
   Sheets (add/edit + settings)
   ------------------------------------------------------------ */

function openSheet(id) {
  $(id).classList.add('open');
  $(id).setAttribute('aria-hidden', 'false');
}

function closeSheet(id) {
  const sheet = $(id);
  sheet.classList.remove('open');
  sheet.setAttribute('aria-hidden', 'true');
}

function closeAllSheets() {
  closeSheet('#detailSheet');
  closeSheet('#editorSheet');
  closeSheet('#settingsSheet');
}

/* ------------------------------------------------------------
   Editor
   ------------------------------------------------------------ */

function openEditor(id) {
  const entry = id ? state.entries.find((item) => item.id === id) : null;
  state.editingId = entry ? entry.id : null;

  $('#editorTitle').textContent = entry ? 'Edit entry' : 'New entry';
  $('#fCompany').value = entry ? entry.company : '';
  $('#fUser').value = entry ? entry.username : '';
  $('#fPass').value = entry ? entry.password : '';
  $('#fNote').value = entry ? entry.note : '';
  $('#fPass').type = 'password';
  $('#revealUse').setAttribute('href', '#i-eye');
  $('#btnDelete').classList.toggle('hidden', !entry);

  openSheet('#editorSheet');
  setTimeout(() => $('#fCompany').focus(), 70);
}

/* ------------------------------------------------------------
   Detail view (tap a saved card)
   ------------------------------------------------------------ */

function findEntry(id) {
  return state.entries.find((item) => item.id === id) || null;
}

function openDetail(id) {
  const entry = findEntry(id);
  if (!entry) return;

  state.detailId = entry.id;
  detailRevealed = false;

  const title = entry.company || entry.username || 'Untitled';
  $('#detailAvatar').textContent = title.trim().charAt(0).toUpperCase() || '?';
  $('#detailCompany').textContent = title;
  $('#detailUser').textContent = entry.username || 'No email / mobile';
  $('#detailUser').classList.toggle('is-empty', !entry.username);
  $('#detailUserBlock').classList.toggle('is-empty', !entry.username);

  $('#detailNote').textContent = entry.note || 'No note added';
  $('#detailNoteBlock').classList.toggle('is-empty', !entry.note);

  renderDetailPassword();
  openSheet('#detailSheet');
}

function renderDetailPassword() {
  const entry = findEntry(state.detailId);
  const password = entry ? entry.password : '';
  const valueEl = $('#detailPass');

  if (!password) {
    valueEl.textContent = 'No password saved';
    valueEl.classList.add('is-empty');
  } else {
    valueEl.textContent = detailRevealed ? password : '••••••••••';
    valueEl.classList.remove('is-empty');
  }
  valueEl.classList.toggle('revealed', detailRevealed && Boolean(password));
  $('#detailEyeUse').setAttribute('href', detailRevealed ? '#i-eye-off' : '#i-eye');
  $('#btnDetailShowPass').title = detailRevealed ? 'Hide password' : 'Show password';
}

function closeDetail() {
  closeSheet('#detailSheet');
  state.detailId = null;
  detailRevealed = false;
}

async function saveEditor() {
  const company = $('#fCompany').value.trim();
  const username = $('#fUser').value.trim();
  const password = $('#fPass').value;
  const note = $('#fNote').value.trim();

  if (!company) {
    toast('Company name is required');
    $('#fCompany').focus();
    return;
  }

  const now = Date.now();
  if (state.editingId) {
    const entry = state.entries.find((item) => item.id === state.editingId);
    if (entry) {
      Object.assign(entry, { company, username, password, note, updatedAt: now });
    }
  } else {
    state.entries.push({
      id: uid(),
      company,
      username,
      password,
      note,
      createdAt: now,
      updatedAt: now,
      lastUsedAt: 0,
    });
  }

  try {
    await persist();
  } catch (err) {
    toast('Save failed: ' + err.message);
    return;
  }

  closeSheet('#editorSheet');
  state.editingId = null;
  renderList();
  toast('Saved');
}

async function deleteEntryById(id, sheetId) {
  if (!id) return;
  const entry = findEntry(id);
  const ok = await confirmDialog(
    `Delete "${entry ? entry.company || entry.username : 'this entry'}"? This cannot be undone.`,
    'Delete'
  );
  if (!ok) return;

  state.entries = state.entries.filter((item) => item.id !== id);
  try {
    await persist();
  } catch (err) {
    toast('Delete failed: ' + err.message);
    return;
  }

  closeSheet(sheetId);
  if (sheetId === '#editorSheet') state.editingId = null;
  if (sheetId === '#detailSheet') {
    state.detailId = null;
    detailRevealed = false;
  }
  renderList();
  toast('Deleted');
}

function deleteCurrentEntry() {
  return deleteEntryById(state.editingId, '#editorSheet');
}

function deleteDetailEntry() {
  return deleteEntryById(state.detailId, '#detailSheet');
}

function togglePasswordVisibility() {
  const input = $('#fPass');
  const show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  $('#revealUse').setAttribute('href', show ? '#i-eye-off' : '#i-eye');
}

/* ------------------------------------------------------------
   Clipboard + toast
   ------------------------------------------------------------ */

async function copyText(text, label) {
  if (!text) {
    toast(`No ${label.toLowerCase()} saved`);
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
  } catch (err) {
    fallbackCopy(text);
  }
  toast(`${label} copied`);
}

function fallbackCopy(text) {
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  try {
    document.execCommand('copy');
  } catch (err) {
    /* ignore */
  }
  area.remove();
}

function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 1900);
}

/* ------------------------------------------------------------
   Confirm dialog
   ------------------------------------------------------------ */

function confirmDialog(message, confirmLabel = 'Confirm') {
  return new Promise((resolve) => {
    const dialog = $('#confirmDialog');
    const okBtn = $('#confirmOk');
    const cancelBtn = $('#confirmCancel');

    $('#confirmText').textContent = message;
    okBtn.textContent = confirmLabel;

    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      okBtn.onclick = null;
      cancelBtn.onclick = null;
      dialog.onclose = null;
      if (dialog.open) dialog.close();
      resolve(value);
    };

    okBtn.onclick = () => finish(true);
    cancelBtn.onclick = () => finish(false);
    dialog.onclose = () => finish(false);
    dialog.showModal();
  });
}

/* ------------------------------------------------------------
   PIN flow
   ------------------------------------------------------------ */

async function verifyCurrentPin(pin) {
  if (!state.salt) throw new Error('No PIN is set');
  const key = await deriveKey(pin, base64ToBytes(state.salt), state.iterations);
  const vault = await readVault();
  if (!vault || !vault.pinEnabled) throw new Error('Encrypted vault not found');
  try {
    const payload = await decryptJSON(key, { iv: vault.iv, data: vault.data });
    return { key, entries: Array.isArray(payload.entries) ? payload.entries : [] };
  } catch (err) {
    throw new Error('Wrong current PIN');
  }
}

async function enableOrChangePin(newPin, currentPin) {
  if (currentPin !== null) {
    const verified = await verifyCurrentPin(currentPin);
    state.entries = verified.entries.map(normalizeEntry);
  }
  const saltBytes = randomBytes(16);
  const salt = bytesToBase64(saltBytes);
  const key = await deriveKey(newPin, saltBytes, PBKDF2_ITERATIONS);

  await writeEncryptedVault(key, state.entries, salt, PBKDF2_ITERATIONS);

  state.pinEnabled = true;
  state.salt = salt;
  state.iterations = PBKDF2_ITERATIONS;
  state.key = key;
  state.locked = false;
}

async function disablePin(currentPin) {
  const verified = await verifyCurrentPin(currentPin);
  state.entries = verified.entries.map(normalizeEntry);
  await writePlainVault(state.entries);

  state.pinEnabled = false;
  state.key = null;
  state.salt = null;
  clearTimeout(lockTimer);
  lockTimer = null;
}

function openPinDialog(mode) {
  pinDialogMode = mode;
  $('#pinDialogError').textContent = '';
  $('#pinCurrent').value = '';
  $('#pinNew').value = '';
  $('#pinConfirm').value = '';

  $('#pinTitle').textContent =
    mode === 'change' ? 'Change PIN' : mode === 'disable' ? 'Turn off PIN lock' : 'Set PIN';
  $('#pinHint').textContent =
    mode === 'disable'
      ? 'Enter your current PIN. Data will then be stored without encryption.'
      : 'At least 4 characters. If you forget it, the data cannot be recovered.';

  $('#pinCurrentWrap').classList.toggle('hidden', mode === 'set');
  $('#pinNewWrap').classList.toggle('hidden', mode === 'disable');
  $('#pinConfirmWrap').classList.toggle('hidden', mode === 'disable');

  $('#pinDialog').showModal();
  setTimeout(() => (mode === 'set' ? $('#pinNew') : $('#pinCurrent')).focus(), 60);
}

/* ------------------------------------------------------------
   Auto lock
   ------------------------------------------------------------ */

function armAutoLock() {
  clearTimeout(lockTimer);
  lockTimer = null;
  if (!state.pinEnabled || state.locked) return;
  const minutes = Number(state.settings.autoLockMinutes);
  if (!minutes || minutes <= 0) return;
  lockTimer = setTimeout(lockVault, minutes * 60 * 1000);
}

function lockVault() {
  if (!state.pinEnabled) return;
  clearTimeout(lockTimer);
  lockTimer = null;

  state.locked = true;
  state.key = null;
  state.entries = [];
  state.query = '';
  state.detailId = null;
  state.editingId = null;
  detailRevealed = false;
  $('#search').value = '';

  closeAllSheets();
  if ($('#pinDialog').open) $('#pinDialog').close();

  render();
  setTimeout(() => $('#pinInput').focus(), 80);
}

async function unlockVault() {
  const input = $('#pinInput');
  const pin = input.value;
  const errorEl = $('#pinError');
  errorEl.textContent = '';

  if (!pin) {
    errorEl.textContent = 'Enter your PIN';
    return;
  }

  const button = $('#btnUnlock');
  button.disabled = true;
  button.textContent = 'Unlocking…';

  try {
    const key = await deriveKey(pin, base64ToBytes(state.salt), state.iterations);
    const vault = await readVault();
    if (!vault || !vault.pinEnabled) throw new Error('Vault not found');

    let payload;
    try {
      payload = await decryptJSON(key, { iv: vault.iv, data: vault.data });
    } catch (err) {
      throw new Error('Wrong PIN');
    }

    state.key = key;
    state.entries = (Array.isArray(payload.entries) ? payload.entries : []).map(normalizeEntry);
    state.locked = false;
    input.value = '';

    render();
    armAutoLock();
  } catch (err) {
    errorEl.textContent = err.message === 'Wrong PIN' ? 'Wrong PIN. Try again.' : 'Unlock failed.';
    input.select();
  } finally {
    button.disabled = false;
    button.textContent = 'Unlock';
  }
}

/* ------------------------------------------------------------
   Backup: export / import
   ------------------------------------------------------------ */

function exportBackup() {
  const data = {
    app: 'password-saver',
    version: 1,
    exportedAt: new Date().toISOString(),
    entries: state.entries,
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `password-saver-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  toast('Backup exported (plain JSON)');
}

async function exportPdf() {
  if (!state.entries.length) {
    toast('No saved passwords to export');
    return;
  }
  if (!window.PasswordPdf || typeof window.PasswordPdf.build !== 'function') {
    toast('PDF export is unavailable');
    return;
  }

  const button = $('#btnExportPdf');
  const label = $('#pdfBtnLabel');
  const originalLabel = label ? label.textContent : 'Export PDF';
  button.disabled = true;
  if (label) label.textContent = 'Creating PDF…';

  try {
    const blob = await window.PasswordPdf.build(state.entries);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `password-saver-${new Date().toISOString().slice(0, 10)}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    toast('PDF exported');
  } catch (err) {
    console.error(err);
    toast('PDF export failed');
  } finally {
    button.disabled = false;
    if (label) label.textContent = originalLabel;
  }
}

async function importBackup(file) {
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const rawEntries = Array.isArray(parsed) ? parsed : parsed.entries;
    if (!Array.isArray(rawEntries)) throw new Error('Invalid file');

    const entries = rawEntries.map(normalizeEntry);
    const ok = await confirmDialog(
      `Import ${entries.length} entries? This will replace your current list.`,
      'Import'
    );
    if (!ok) return;

    state.entries = entries;
    await persist();
    renderList();
    toast('Imported ' + entries.length + ' entries');
  } catch (err) {
    toast('Invalid backup file');
  }
}

/* ------------------------------------------------------------
   Init + events
   ------------------------------------------------------------ */

async function init() {
  state.settings = await loadSettings();
  applyTheme();

  const vault = await readVault();
  if (!vault) {
    state.pinEnabled = false;
    state.entries = [];
    await writePlainVault([]);
  } else if (vault.pinEnabled) {
    state.pinEnabled = true;
    state.salt = vault.salt || null;
    state.iterations = Number(vault.iterations) || PBKDF2_ITERATIONS;
    state.locked = true;
  } else {
    state.pinEnabled = false;
    state.entries = (Array.isArray(vault.entries) ? vault.entries : []).map(normalizeEntry);
  }

  render();

  if (state.locked) {
    setTimeout(() => $('#pinInput').focus(), 100);
  }
}

function bindEvents() {
  /* top bar / toolbar */
  $('#btnAdd').addEventListener('click', () => openEditor(null));
  $('#btnSettings').addEventListener('click', () => {
    updateSecurityUI();
    openSheet('#settingsSheet');
  });
  $('#btnLock').addEventListener('click', lockVault);

  const toggleTheme = () => setTheme(effectiveTheme() === 'dark' ? 'light' : 'dark');
  $('#btnTheme').addEventListener('click', toggleTheme);
  $('#uiGrid').addEventListener('click', (event) => {
    const option = event.target.closest('[data-ui-choice]');
    if (option) setUi(option.dataset.uiChoice);
  });

  themeMedia.addEventListener('change', () => {
    if (state.settings.theme === 'system') applyTheme();
  });

  $('#search').addEventListener('input', (event) => {
    state.query = event.target.value;
    renderList();
  });

  /* list delegation */
  $('#list').addEventListener('click', (event) => {
    if (event.target.closest('#btnAddEmpty')) {
      openEditor(null);
      return;
    }
    const card = event.target.closest('.card');
    if (!card) return;

    const entry = state.entries.find((item) => item.id === card.dataset.id);
    if (!entry) return;

    openDetail(entry.id);
  });

  $('#list').addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const card = event.target.closest('.card');
    if (!card) return;
    event.preventDefault();
    openDetail(card.dataset.id);
  });

  /* detail view */
  $('#btnDetailShowPass').addEventListener('click', () => {
    detailRevealed = !detailRevealed;
    renderDetailPassword();
  });

  $('#btnDetailCopyPass').addEventListener('click', () => {
    const entry = findEntry(state.detailId);
    if (entry) copyPassword(entry);
  });

  $('#btnDetailCopyUser').addEventListener('click', () => {
    const entry = findEntry(state.detailId);
    if (entry) copyText(entry.username, 'Email / mobile');
  });

  $('#btnDetailDelete').addEventListener('click', deleteDetailEntry);

  $('#btnDetailEdit').addEventListener('click', () => {
    const id = state.detailId;
    if (!id) return;
    closeDetail();
    openEditor(id);
  });

  /* editor */
  $('#btnSave').addEventListener('click', saveEditor);
  $('#btnDelete').addEventListener('click', deleteCurrentEntry);
  $('#btnReveal').addEventListener('click', togglePasswordVisibility);

  $$('[data-copy]').forEach((button) => {
    button.addEventListener('click', () => {
      const field = document.getElementById(button.dataset.copy);
      copyText(field ? field.value : '', button.dataset.copy === 'fPass' ? 'Password' : 'Email / mobile');
    });
  });

  /* close buttons + backdrop */
  $$('[data-close]').forEach((button) => {
    button.addEventListener('click', () => {
      const id = '#' + button.dataset.close;
      if (id === '#detailSheet') closeDetail();
      else closeSheet(id);
    });
  });

  ['#detailSheet', '#editorSheet', '#settingsSheet'].forEach((id) => {
    $(id).addEventListener('click', (event) => {
      if (event.target !== event.currentTarget) return;
      if (id === '#detailSheet') closeDetail();
      else closeSheet(id);
    });
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if ($('#detailSheet').classList.contains('open')) closeDetail();
    else if ($('#editorSheet').classList.contains('open')) closeSheet('#editorSheet');
    else if ($('#settingsSheet').classList.contains('open')) closeSheet('#settingsSheet');
  });

  /* lock screen */
  $('#unlockForm').addEventListener('submit', (event) => {
    event.preventDefault();
    unlockVault();
  });
  $('#pinInput').addEventListener('input', () => {
    $('#pinError').textContent = '';
  });

  /* settings */
  $('#selAutoLock').addEventListener('change', async (event) => {
    state.settings.autoLockMinutes = Number(event.target.value) || 0;
    await saveSettings();
    armAutoLock();
    toast('Auto-lock updated');
  });

  $('#btnExport').addEventListener('click', exportBackup);
  $('#btnExportPdf').addEventListener('click', exportPdf);
  $('#btnImport').addEventListener('click', () => $('#importFile').click());
  $('#importFile').addEventListener('change', async (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = '';
    if (!file) return;
    await importBackup(file);
  });

  $('#btnWipe').addEventListener('click', async () => {
    const ok = await confirmDialog(
      'All saved passwords will be deleted. Export a backup first if you need one. Continue?',
      'Delete all'
    );
    if (!ok) return;
    state.entries = [];
    await persist();
    renderList();
    toast('All entries deleted');
  });

  $('#btnPinSet').addEventListener('click', () => {
    openPinDialog(state.pinEnabled ? 'change' : 'set');
  });
  $('#btnPinOff').addEventListener('click', () => openPinDialog('disable'));

  $('#pinCancel').addEventListener('click', () => {
    $('#pinDialog').close();
  });

  $('#pinForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const errorEl = $('#pinDialogError');
    errorEl.textContent = '';

    try {
      if (pinDialogMode === 'disable') {
        await disablePin($('#pinCurrent').value);
        toast('PIN lock turned off');
      } else {
        const newPin = $('#pinNew').value;
        const confirmPin = $('#pinConfirm').value;
        if (newPin.length < 4) throw new Error('PIN must be at least 4 characters');
        if (newPin !== confirmPin) throw new Error('The two PINs do not match');

        if (pinDialogMode === 'change') {
          await enableOrChangePin(newPin, $('#pinCurrent').value);
          toast('PIN updated');
        } else {
          await enableOrChangePin(newPin, null);
          toast('PIN lock enabled');
        }
      }

      $('#pinDialog').close();
      render();
      armAutoLock();
    } catch (err) {
      errorEl.textContent = err.message || 'Something went wrong';
    }
  });

  /* auto-lock reset on any activity */
  ['pointerdown', 'keydown'].forEach((type) => {
    document.addEventListener(type, () => {
      if (state.pinEnabled && !state.locked) armAutoLock();
    }, { passive: true });
  });
}

async function copyPassword(entry) {
  if (!entry.password) {
    toast('No password saved');
    return;
  }
  await copyText(entry.password, 'Password');
  entry.lastUsedAt = Date.now();
  try {
    await persist();
  } catch (err) {
    /* copying already succeeded; ignore storage hiccup */
  }
  renderList();
}

document.addEventListener('DOMContentLoaded', () => {
  bindEvents();
  init().catch((err) => {
    console.error(err);
    toast('Failed to load vault');
  });
});
