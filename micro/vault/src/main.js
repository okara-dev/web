/* =========================================================
   VAULT – Sicheres Passwort-Tresor (6-stelliger PIN)
   ========================================================= */

(() => {
  'use strict';

  // ---------- Konstanten ----------
  const STORAGE_KEY     = 'vault_data_v1';
  const FAILS_KEY       = 'vault_fails';
  const LOCKOUT_KEY     = 'vault_lockout';
  const PBKDF2_ITER     = 310000;
  const SALT_LEN        = 16;
  const IV_LEN          = 12;
  const MASTER_CHECK    = 'VAULT_OK';
  const PIN_LENGTH      = 6;
  const PIN_REGEX       = /^\d{6}$/;
  const MAX_FREE_TRIES  = 5;
  const LOCKOUT_BASE_MS = 30_000;
  const IDLE_LOCK_MS    = 5 * 60_000;
  const CLIPBOARD_CLEAR_MS = 30_000;

  // ---------- DOM ----------
  const $ = (id) => document.getElementById(id);
  const lockScreen    = $('lockScreen');
  const vaultScreen   = $('vaultScreen');
  const setupForm     = $('setupForm');
  const unlockForm    = $('unlockForm');
  const setupPin      = $('setupPin');
  const setupPin2     = $('setupPin2');
  const unlockPin     = $('unlockPin');
  const lockoutHint   = $('lockoutHint');
  const resetVaultBtn = $('resetVault');
  const lockBtn       = $('lockBtn');
  const exportBtn     = $('exportBtn');
  const importBtn     = $('importBtn');
  const importFile    = $('importFile');
  const entryForm     = $('entryForm');
  const entryName     = $('entryName');
  const entryPassword = $('entryPassword');
  const entryList     = $('entryList');
  const entryCount    = $('entryCount');
  const emptyMsg      = $('emptyMsg');
  const searchInput   = $('searchInput');
  const toastEl       = $('toast');

  // Tabs & neue Einträge
  const tabs          = document.querySelectorAll('.tab');
  const tabPanels     = document.querySelectorAll('.tab-panel');
  const addTab        = $('addTab');
  const newEntryBtn   = $('newEntryBtn');
  const cancelAdd     = $('cancelAdd');

  // Edit-Modal
  const editModal     = $('editModal');
  const editForm      = $('editForm');
  const editName      = $('editName');
  const editPassword  = $('editPassword');
  const editCancel    = $('editCancel');

  // Generator
  const genResult  = $('genResult');
  const genLen     = $('genLen');
  const genLenVal  = $('genLenVal');
  const genUpper   = $('genUpper');
  const genLower   = $('genLower');
  const genDigits  = $('genDigits');
  const genSymbols = $('genSymbols');
  const genBtn     = $('genBtn');
  const genCopy    = $('genCopy');
  const genRefresh = $('genRefresh');

  // ---------- State ----------
  let masterKey  = null;
  let vaultData  = null;
  let entries    = [];
  let searchTerm = '';
  let editingId  = null;
  let idleTimer  = null;

  // =========================================================
  // Hilfsfunktionen
  // =========================================================
  const enc = new TextEncoder();
  const dec = new TextDecoder();

  function bufToB64(buf) {
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  function b64ToBuf(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }
  function randomBytes(n) {
    const b = new Uint8Array(n);
    crypto.getRandomValues(b);
    return b;
  }
  function toast(msg, type = '') {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.className = 'toast show ' + type;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { toastEl.className = 'toast'; }, 2600);
  }
  function showScreen(id) {
    lockScreen.classList.toggle('active', id === 'lock');
    vaultScreen.classList.toggle('active', id === 'vault');
  }
  function isValidPin(pin) {
    return typeof pin === 'string' && PIN_REGEX.test(pin);
  }
  function attachPinFilter(input) {
    if (!input) return;
    input.addEventListener('input', () => {
      input.value = input.value.replace(/\D/g, '').slice(0, PIN_LENGTH);
    });
  }
  attachPinFilter(setupPin);
  attachPinFilter(setupPin2);
  attachPinFilter(unlockPin);

  // =========================================================
  // Tabs
  // =========================================================
  function activateTab(name) {
    tabs.forEach(t => {
      const active = t.dataset.tab === name;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', active);
    });
    tabPanels.forEach(p => {
      p.classList.toggle('active', p.dataset.panel === name);
    });
  }
  tabs.forEach(tab => {
    tab.addEventListener('click', () => activateTab(tab.dataset.tab));
  });

  // „Eintrag erstellen“: Tab „Hinzufügen“ einblenden und aktivieren
  if (newEntryBtn) {
    newEntryBtn.addEventListener('click', () => {
      addTab.classList.remove('hidden');
      activateTab('add');
      setTimeout(() => entryName && entryName.focus(), 80);
    });
  }
  // Abbrechen: zurück zu Einträge, Tab ausblenden
  if (cancelAdd) {
    cancelAdd.addEventListener('click', () => {
      entryForm.reset();
      addTab.classList.add('hidden');
      activateTab('entries');
    });
  }

  // =========================================================
  // Clipboard mit Auto-Clear
  // =========================================================
  async function copyWithAutoClear(text) {
    try {
      await navigator.clipboard.writeText(text);
      toast('Kopiert – wird in 30 s geleert', 'ok');
      setTimeout(async () => {
        try {
          const current = await navigator.clipboard.readText();
          if (current === text) await navigator.clipboard.writeText('');
        } catch { /* ignorieren */ }
      }, CLIPBOARD_CLEAR_MS);
    } catch {
      toast('Kopieren fehlgeschlagen', 'error');
    }
  }

  // =========================================================
  // Brute-Force-Schutz
  // =========================================================
  function getFails() {
    return parseInt(localStorage.getItem(FAILS_KEY) || '0', 10);
  }
  function getLockoutUntil() {
    return parseInt(localStorage.getItem(LOCKOUT_KEY) || '0', 10);
  }
  function setFails(n)    { localStorage.setItem(FAILS_KEY, String(n)); }
  function setLockout(t)  { localStorage.setItem(LOCKOUT_KEY, String(t)); }
  function resetFails()   { setFails(0); setLockout(0); }

  function updateLockoutUI() {
    if (!lockoutHint || !unlockPin) return;
    const until = getLockoutUntil();
    const remaining = until - Date.now();
    if (remaining > 0) {
      lockoutHint.style.display = 'block';
      lockoutHint.textContent = `🔒 Zu viele Fehlversuche. Warte ${Math.ceil(remaining/1000)} s.`;
      lockoutHint.classList.add('warn');
      unlockPin.disabled = true;
      setTimeout(updateLockoutUI, 1000);
    } else {
      lockoutHint.style.display = 'none';
      lockoutHint.classList.remove('warn');
      unlockPin.disabled = false;
    }
  }

  function registerFailedAttempt() {
    const fails = getFails() + 1;
    setFails(fails);
    if (fails >= MAX_FREE_TRIES) {
      const extra = fails - MAX_FREE_TRIES;
      const wait = LOCKOUT_BASE_MS * Math.pow(2, extra);
      setLockout(Date.now() + wait);
      updateLockoutUI();
    }
  }

  // =========================================================
  // Auto-Lock
  // =========================================================
  function resetIdleTimer() {
    if (!masterKey) return;
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      toast('Automatisch gesperrt (Inaktivität)', '');
      lockVault();
    }, IDLE_LOCK_MS);
  }
  ['mousemove','keydown','click','touchstart','scroll'].forEach(ev =>
    document.addEventListener(ev, resetIdleTimer, { passive: true })
  );

  // =========================================================
  // Krypto
  // =========================================================
  async function deriveKey(pin, salt) {
    const baseKey = await crypto.subtle.importKey(
      'raw', enc.encode(pin), 'PBKDF2', false, ['deriveKey']
    );
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: PBKDF2_ITER, hash: 'SHA-256' },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }
  async function encryptText(key, text) {
    const iv = randomBytes(IV_LEN);
    const cipher = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv }, key, enc.encode(text)
    );
    return { iv: bufToB64(iv), cipher: bufToB64(cipher) };
  }
  async function decryptText(key, ivB64, cipherB64) {
    const iv     = b64ToBuf(ivB64);
    const cipher = b64ToBuf(cipherB64);
    const plain  = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv }, key, cipher
    );
    return dec.decode(plain);
  }

  // =========================================================
  // Vault-Daten
  // =========================================================
  function loadVaultData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }
  function saveVaultData() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(vaultData));
  }

  async function createVault(pin) {
    const salt  = randomBytes(SALT_LEN);
    const key   = await deriveKey(pin, salt);
    const check = await encryptText(key, MASTER_CHECK);
    const payload = await encryptText(key, JSON.stringify([]));

    vaultData = {
      salt: bufToB64(salt),
      checkIv: check.iv,
      checkCipher: check.cipher,
      iv: payload.iv,
      cipher: payload.cipher
    };
    saveVaultData();
    masterKey = key;
    entries = [];
  }

  async function tryUnlock(pin) {
    if (!vaultData) return false;
    try {
      const salt = b64ToBuf(vaultData.salt);
      const key  = await deriveKey(pin, salt);
      const check = await decryptText(key, vaultData.checkIv, vaultData.checkCipher);
      if (check !== MASTER_CHECK) return false;
      const json = await decryptText(key, vaultData.iv, vaultData.cipher);
      entries = JSON.parse(json);
      masterKey = key;
      return true;
    } catch {
      return false;
    }
  }

  async function persistEntries() {
    const payload = await encryptText(masterKey, JSON.stringify(entries));
    vaultData.iv     = payload.iv;
    vaultData.cipher = payload.cipher;
    saveVaultData();
  }

  // =========================================================
  // Rendering
  // =========================================================
  function renderEntries() {
    if (!entryList) return;
    entryList.innerHTML = '';
    const filtered = entries.filter(e =>
      e.name.toLowerCase().includes(searchTerm.toLowerCase())
    );
    entryCount.textContent = entries.length;
    emptyMsg.style.display = entries.length === 0 ? 'block' : 'none';

    filtered.forEach((e, idx) => {
      const li = document.createElement('li');
      li.className = 'entry';
      li.style.animationDelay = (idx * 0.04) + 's';

      const nameEl = document.createElement('span');
      nameEl.className = 'entry-name';
      nameEl.textContent = e.name;

      const pwEl = document.createElement('span');
      pwEl.className = 'entry-pw';
      pwEl.textContent = '••••••••••';
      pwEl.dataset.visible = 'false';

      const actions = document.createElement('div');
      actions.className = 'entry-actions';

      const showBtn = document.createElement('button');
      showBtn.textContent = '👁';
      showBtn.title = 'Passwort anzeigen';
      showBtn.addEventListener('click', () => {
        if (pwEl.dataset.visible === 'true') {
          pwEl.textContent = '••••••••••';
          pwEl.dataset.visible = 'false';
        } else {
          pwEl.textContent = e.password;
          pwEl.dataset.visible = 'true';
        }
      });

      const copyBtn = document.createElement('button');
      copyBtn.textContent = '📋';
      copyBtn.title = 'Kopieren';
      copyBtn.addEventListener('click', () => copyWithAutoClear(e.password));

      const editBtn = document.createElement('button');
      editBtn.textContent = '✏️';
      editBtn.title = 'Bearbeiten';
      editBtn.addEventListener('click', () => openEdit(e.id));

      const delBtn = document.createElement('button');
      delBtn.className = 'del';
      delBtn.textContent = '🗑';
      delBtn.title = 'Löschen';
      delBtn.addEventListener('click', async () => {
        entries = entries.filter(x => x.id !== e.id);
        await persistEntries();
        renderEntries();
        toast('Eintrag gelöscht', '');
      });

      actions.append(showBtn, copyBtn, editBtn, delBtn);
      li.append(nameEl, pwEl, actions);
      entryList.appendChild(li);
    });
  }

  // =========================================================
  // Edit-Modal
  // =========================================================
  function openEdit(id) {
    const e = entries.find(x => x.id === id);
    if (!e) return;
    editingId = id;
    editName.value = e.name;
    editPassword.value = e.password;
    editModal.classList.remove('hidden');
    editName.focus();
  }
  function closeEdit() {
    editingId = null;
    editModal.classList.add('hidden');
    editForm.reset();
  }
  if (editCancel) editCancel.addEventListener('click', closeEdit);
  if (editModal) editModal.addEventListener('click', (ev) => {
    if (ev.target === editModal) closeEdit();
  });
  if (editForm) editForm.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (!editingId) return;
    const e = entries.find(x => x.id === editingId);
    if (!e) return;
    e.name = editName.value.trim();
    e.password = editPassword.value.trim();
    if (!e.name || !e.password) {
      toast('Name und Passwort erforderlich', 'error');
      return;
    }
    await persistEntries();
    renderEntries();
    closeEdit();
    toast('Eintrag aktualisiert ✓', 'ok');
  });

  // =========================================================
  // Export / Import
  // =========================================================
  if (exportBtn) exportBtn.addEventListener('click', () => {
    if (!vaultData) return;
    const blob = new Blob([JSON.stringify(vaultData, null, 2)], { type: 'application/json' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    const ts   = new Date().toISOString().slice(0,19).replace(/[:T]/g,'-');
    a.href     = url;
    a.download = `vault-backup-${ts}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast('Backup exportiert ✓', 'ok');
  });

  if (importBtn) importBtn.addEventListener('click', () => importFile.click());
  if (importFile) importFile.addEventListener('change', async () => {
    const file = importFile.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!data.salt || !data.iv || !data.cipher || !data.checkIv || !data.checkCipher) {
        toast('Ungültige Backup-Datei', 'error');
        importFile.value = '';
        return;
      }
      const yes = confirm('Import überschreibt den aktuellen Tresor. Fortfahren?');
      if (!yes) { importFile.value = ''; return; }
      vaultData = data;
      saveVaultData();
      masterKey = null;
      entries = [];
      resetFails();
      toast('Backup importiert – bitte mit PIN entsperren', 'ok');
      showScreen('lock');
      setupForm.classList.add('hidden');
      unlockForm.classList.remove('hidden');
      unlockPin.value = '';
    } catch (err) {
      toast('Import fehlgeschlagen: ' + err.message, 'error');
    } finally {
      importFile.value = '';
    }
  });

  // =========================================================
  // Generator
  // =========================================================
  function generatePassword() {
    const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const lower = 'abcdefghijkmnopqrstuvwxyz';
    const digits = '23456789';
    const symbols = '!@#$%^&*()-_=+[]{};:,.?';
    let pool = '';
    if (genUpper.checked)   pool += upper;
    if (genLower.checked)   pool += lower;
    if (genDigits.checked)  pool += digits;
    if (genSymbols.checked) pool += symbols;
    if (!pool) { toast('Bitte mindestens eine Option wählen', 'error'); return; }
    const len = parseInt(genLen.value, 10);
    const bytes = randomBytes(len * 2);
    let pw = '';
    for (let i = 0; i < len; i++) pw += pool[bytes[i] % pool.length];
    genResult.value = pw;
  }

  // =========================================================
  // Lock / Unlock
  // =========================================================
  function lockVault() {
    masterKey = null;
    entries = [];
    clearTimeout(idleTimer);
    unlockPin.value = '';
    showScreen('lock');
    setupForm.classList.add('hidden');
    unlockForm.classList.remove('hidden');
    updateLockoutUI();
  }

  // =========================================================
  // Events
  // =========================================================
  if (setupForm) setupForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!crypto.subtle) {
      toast('crypto.subtle fehlt – bitte über localhost/https öffnen', 'error');
      return;
    }
    const pin1 = setupPin.value.trim();
    const pin2 = setupPin2.value.trim();
    if (!isValidPin(pin1)) { toast('PIN muss genau 6 Ziffern haben', 'error'); return; }
    if (pin1 !== pin2)      { toast('PINs stimmen nicht überein', 'error'); return; }
    try {
      await createVault(pin1);
      resetFails();
      toast('Tresor erstellt ✓', 'ok');
      enterVault();
    } catch (err) {
      toast('Fehler: ' + err.message, 'error');
    }
  });

  if (unlockForm) unlockForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!crypto.subtle) {
      toast('crypto.subtle fehlt – bitte über localhost/https öffnen', 'error');
      return;
    }
    const until = getLockoutUntil();
    if (Date.now() < until) {
      toast(`Gesperrt – warte ${Math.ceil((until - Date.now())/1000)} s`, 'error');
      return;
    }
    const pin = unlockPin.value.trim();
    if (!isValidPin(pin)) { toast('PIN muss genau 6 Ziffern haben', 'error'); return; }
    try {
      const ok = await tryUnlock(pin);
      if (!ok) {
        registerFailedAttempt();
        toast('Falscher PIN', 'error');
        unlockPin.value = '';
        return;
      }
      resetFails();
      toast('Tresor entsperrt ✓', 'ok');
      enterVault();
    } catch (err) {
      toast('Fehler: ' + err.message, 'error');
    }
  });

  if (resetVaultBtn) resetVaultBtn.addEventListener('click', () => {
    const yes = confirm('Wenn du deinen PIN vergessen hast, können deine gespeicherten Passwörter NICHT wiederhergestellt werden. Fortfahren?');
    if (!yes) return;
    localStorage.removeItem(STORAGE_KEY);
    resetFails();
    vaultData = null;
    masterKey = null;
    entries = [];
    setupForm.classList.remove('hidden');
    unlockForm.classList.add('hidden');
    setupPin.value = '';
    setupPin2.value = '';
    toast('Tresor zurückgesetzt. Bitte neu einrichten.', '');
  });

  if (lockBtn) lockBtn.addEventListener('click', lockVault);

  if (entryForm) entryForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = entryName.value.trim();
    const pw   = entryPassword.value.trim();
    if (!name || !pw) { toast('Name und Passwort erforderlich', 'error'); return; }
    entries.push({
      id: crypto.randomUUID ? crypto.randomUUID() : Date.now() + Math.random(),
      name,
      password: pw
    });
    await persistEntries();
    renderEntries();
    entryForm.reset();
    addTab.classList.add('hidden');
    activateTab('entries');
    toast('Eintrag gespeichert ✓', 'ok');
  });

  if (searchInput) searchInput.addEventListener('input', () => {
    searchTerm = searchInput.value;
    renderEntries();
  });

  if (genLen) genLen.addEventListener('input', () => { genLenVal.textContent = genLen.value; });
  if (genBtn) genBtn.addEventListener('click', generatePassword);
  if (genRefresh) genRefresh.addEventListener('click', generatePassword);
  if (genCopy) genCopy.addEventListener('click', () => {
    if (!genResult.value) return;
    copyWithAutoClear(genResult.value);
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && editModal && !editModal.classList.contains('hidden')) closeEdit();
  });

  // =========================================================
  // Vault betreten
  // =========================================================
  function enterVault() {
    showScreen('vault');
    addTab.classList.add('hidden');
    activateTab('entries');
    renderEntries();
    generatePassword();
    resetIdleTimer();
  }

  // =========================================================
  // Start
  // =========================================================
  function init() {
    if (!crypto.subtle) {
      setupForm.classList.remove('hidden');
      unlockForm.classList.add('hidden');
      const h2 = setupForm.querySelector('h2');
      if (h2) h2.textContent = '⚠️ Bitte über http://localhost öffnen';
      toast('crypto.subtle nicht verfügbar – bitte localhost/https nutzen', 'error');
      return;
    }
    vaultData = loadVaultData();
    if (vaultData) {
      setupForm.classList.add('hidden');
      unlockForm.classList.remove('hidden');
      updateLockoutUI();
    } else {
      setupForm.classList.remove('hidden');
      unlockForm.classList.add('hidden');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();