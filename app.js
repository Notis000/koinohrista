// Κοινόχρηστα Πολυκατοικίας — εφαρμογή για iPad
'use strict';

// ---------- Storage ----------
const STORAGE_KEY = 'koinohrista.v1';

const defaultData = () => ({
  apartments: [],
  expenseTypes: [],
  expenses: [],
});

let state = load();

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultData();
    const data = JSON.parse(raw);
    return { ...defaultData(), ...data };
  } catch (e) {
    console.error('Αποτυχία φόρτωσης δεδομένων', e);
    return defaultData();
  }
}

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function newId() {
  if (crypto?.randomUUID) return crypto.randomUUID();
  return 'id-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

// ---------- IndexedDB (αποδείξεις) ----------
const DB_NAME = 'koinohrista-db';
const DB_VERSION = 1;
const STORE_RECEIPTS = 'receipts';
let _dbPromise = null;

function openDB() {
  if (_dbPromise) return _dbPromise;
  _dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = e => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_RECEIPTS)) {
        db.createObjectStore(STORE_RECEIPTS);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return _dbPromise;
}

async function dbPut(key, value) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_RECEIPTS, 'readwrite');
    tx.objectStore(STORE_RECEIPTS).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function dbGet(key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_RECEIPTS, 'readonly');
    const req = tx.objectStore(STORE_RECEIPTS).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function dbDelete(key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_RECEIPTS, 'readwrite');
    tx.objectStore(STORE_RECEIPTS).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function dbGetAll() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_RECEIPTS, 'readonly');
    const store = tx.objectStore(STORE_RECEIPTS);
    const result = {};
    const req = store.openCursor();
    req.onsuccess = e => {
      const cur = e.target.result;
      if (cur) {
        result[cur.key] = cur.value;
        cur.continue();
      } else {
        resolve(result);
      }
    };
    req.onerror = () => reject(req.error);
  });
}

// ---------- Image utilities ----------
function resizeImageFile(file, maxDim = 1600, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const ratio = Math.min(maxDim / img.width, maxDim / img.height, 1);
      const w = Math.round(img.width * ratio);
      const h = Math.round(img.height * ratio);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob(
        blob => blob ? resolve(blob) : reject(new Error('Αποτυχία συμπίεσης')),
        'image/jpeg',
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Αποτυχία ανάγνωσης εικόνας'));
    };
    img.src = url;
  });
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function base64ToBlob(dataUrl) {
  const res = await fetch(dataUrl);
  return await res.blob();
}

// ---------- Μορφοποίηση ----------
const fmtEur = n => new Intl.NumberFormat('el-GR', {
  style: 'currency', currency: 'EUR'
}).format(n);

const fmtDate = iso => {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
};

const monthLabel = ym => {
  if (!ym) return '';
  const [y, m] = ym.split('-');
  const months = ['Ιανουάριος','Φεβρουάριος','Μάρτιος','Απρίλιος','Μάιος','Ιούνιος',
                  'Ιούλιος','Αύγουστος','Σεπτέμβριος','Οκτώβριος','Νοέμβριος','Δεκέμβριος'];
  return `${months[parseInt(m, 10) - 1]} ${y}`;
};

const monthLabelGenitive = ym => {
  if (!ym) return '';
  const [y, m] = ym.split('-');
  const months = ['Ιανουαρίου','Φεβρουαρίου','Μαρτίου','Απριλίου','Μαΐου','Ιουνίου',
                  'Ιουλίου','Αυγούστου','Σεπτεμβρίου','Οκτωβρίου','Νοεμβρίου','Δεκεμβρίου'];
  return `${months[parseInt(m, 10) - 1]} ${y}`;
};

const reportTitle = (from, to) => {
  if (from && to && from === to) return `Κοινόχρηστα ${monthLabelGenitive(from)}`;
  if (from && to) return `Κοινόχρηστα ${monthLabelGenitive(from)} — ${monthLabelGenitive(to)}`;
  return `Κοινόχρηστα ${monthLabelGenitive(from || to)}`;
};

const todayISO = () => new Date().toISOString().slice(0, 10);
const currentMonth = () => new Date().toISOString().slice(0, 7);

// ---------- Helpers ----------
const byId = id => document.getElementById(id);
const $$ = sel => document.querySelectorAll(sel);

const apartmentById = id => state.apartments.find(a => a.id === id);
const expenseTypeById = id => state.expenseTypes.find(t => t.id === id);

function toast(msg) {
  const el = byId('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { el.hidden = true; }, 2500);
}

function confirmDialog(msg) {
  return window.confirm(msg);
}

// ---------- Navigation ----------
function initTabs() {
  $$('.tab').forEach(tab => {
    tab.addEventListener('click', () => switchView(tab.dataset.view));
  });
}

function switchView(name) {
  $$('.tab').forEach(t => t.classList.toggle('active', t.dataset.view === name));
  $$('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + name));
  if (name === 'expenses') renderExpenses();
  if (name === 'settings') renderSettings();
  if (name === 'reports') renderReport();
}

// ---------- Ρυθμίσεις: Διαμερίσματα ----------
function renderApartments() {
  const container = byId('apartments-list');
  container.innerHTML = '';
  if (state.apartments.length === 0) {
    container.innerHTML = '<div class="empty">Προσθέστε το πρώτο διαμέρισμα.</div>';
    return;
  }
  state.apartments.forEach(apt => {
    const row = document.createElement('div');
    row.className = 'list-item' + (apt.active ? '' : ' inactive');
    row.innerHTML = `
      <div>
        <div class="primary-text">${escapeHtml(apt.name)}${apt.active ? '' : '<span class="badge off">άδειο</span>'}</div>
        <div class="secondary-text">${escapeHtml(apt.tenant || '—')}</div>
      </div>
    `;
    row.addEventListener('click', () => openApartmentDialog(apt));
    container.appendChild(row);
  });
}

function openApartmentDialog(apt) {
  const dlg = byId('dlg-apartment');
  const form = byId('form-apartment');
  byId('dlg-apartment-title').textContent = apt ? 'Επεξεργασία διαμερίσματος' : 'Νέο διαμέρισμα';
  form.elements.name.value = apt?.name || '';
  form.elements.tenant.value = apt?.tenant || '';
  form.elements.active.checked = apt ? apt.active : true;
  byId('btn-delete-apartment').hidden = !apt;
  form.dataset.editId = apt?.id || '';
  dlg.showModal();
}

function saveApartmentFromForm() {
  const form = byId('form-apartment');
  const name = form.elements.name.value.trim();
  if (!name) { toast('Απαιτείται όνομα.'); return false; }
  const tenant = form.elements.tenant.value.trim();
  const active = form.elements.active.checked;
  const id = form.dataset.editId;
  if (id) {
    const apt = apartmentById(id);
    apt.name = name;
    apt.tenant = tenant;
    apt.active = active;
  } else {
    const newApt = { id: newId(), name, tenant, active };
    state.apartments.push(newApt);
    // Προεπιλογή: συμπεριλαμβάνεται σε όλους τους υπάρχοντες τύπους αν είναι ενεργό.
    if (active) {
      state.expenseTypes.forEach(t => {
        if (!t.defaultParticipants.includes(newApt.id)) {
          t.defaultParticipants.push(newApt.id);
        }
      });
    }
  }
  save();
  return true;
}

function deleteApartment(id) {
  // Έλεγχος χρήσης σε έξοδα.
  const used = state.expenses.some(e => e.participants.includes(id));
  if (used && !confirmDialog('Υπάρχουν έξοδα που περιλαμβάνουν αυτό το διαμέρισμα. Διαγραφή;')) return;
  state.apartments = state.apartments.filter(a => a.id !== id);
  state.expenseTypes.forEach(t => {
    t.defaultParticipants = t.defaultParticipants.filter(x => x !== id);
  });
  state.expenses.forEach(e => {
    e.participants = e.participants.filter(x => x !== id);
  });
  save();
}

// ---------- Ρυθμίσεις: Τύποι εξόδων ----------
function renderTypes() {
  const container = byId('types-list');
  container.innerHTML = '';
  if (state.expenseTypes.length === 0) {
    container.innerHTML = '<div class="empty">Προσθέστε έναν τύπο εξόδων (π.χ. Ρεύμα).</div>';
    return;
  }
  state.expenseTypes.forEach(type => {
    const count = type.defaultParticipants.length;
    const row = document.createElement('div');
    row.className = 'list-item';
    row.innerHTML = `
      <div>
        <div class="primary-text">${escapeHtml(type.name)}</div>
        <div class="secondary-text">${count} ${count === 1 ? 'συμμετέχων' : 'συμμετέχοντες'}</div>
      </div>
    `;
    row.addEventListener('click', () => openTypeDialog(type));
    container.appendChild(row);
  });
}

function openTypeDialog(type) {
  const dlg = byId('dlg-type');
  const form = byId('form-type');
  byId('dlg-type-title').textContent = type ? 'Επεξεργασία τύπου' : 'Νέος τύπος εξόδου';
  form.elements.name.value = type?.name || '';
  renderParticipantsPicker(
    byId('type-participants'),
    type ? type.defaultParticipants : state.apartments.filter(a => a.active).map(a => a.id),
    { showInactive: true }
  );
  byId('btn-delete-type').hidden = !type;
  form.dataset.editId = type?.id || '';
  dlg.showModal();
}

function saveTypeFromForm() {
  const form = byId('form-type');
  const name = form.elements.name.value.trim();
  if (!name) { toast('Απαιτείται όνομα τύπου.'); return false; }
  const participants = readParticipantsPicker(byId('type-participants'));
  const id = form.dataset.editId;
  if (id) {
    const t = expenseTypeById(id);
    t.name = name;
    t.defaultParticipants = participants;
  } else {
    state.expenseTypes.push({ id: newId(), name, defaultParticipants: participants });
  }
  save();
  return true;
}

function deleteType(id) {
  const used = state.expenses.some(e => e.typeId === id);
  if (used) {
    toast('Υπάρχουν έξοδα αυτού του τύπου. Διαγράψτε τα πρώτα.');
    return;
  }
  state.expenseTypes = state.expenseTypes.filter(t => t.id !== id);
  save();
}

// ---------- Participants picker ----------
function renderParticipantsPicker(container, selectedIds, opts = {}) {
  container.innerHTML = '';
  const showInactive = opts.showInactive ?? false;
  const apts = state.apartments.filter(a => showInactive || a.active);
  if (apts.length === 0) {
    container.innerHTML = '<div class="muted">Δεν υπάρχουν διαμερίσματα. Προσθέστε πρώτα από τις Ρυθμίσεις.</div>';
    return;
  }
  apts.forEach(apt => {
    const row = document.createElement('label');
    row.className = 'participant-row';
    const checked = selectedIds.includes(apt.id) ? 'checked' : '';
    row.innerHTML = `
      <input type="checkbox" value="${apt.id}" ${checked}>
      <span>${escapeHtml(apt.name)} — ${escapeHtml(apt.tenant || '—')}${apt.active ? '' : ' <span class="badge off">άδειο</span>'}</span>
    `;
    container.appendChild(row);
  });
}

function readParticipantsPicker(container) {
  return Array.from(container.querySelectorAll('input[type=checkbox]:checked')).map(c => c.value);
}

// ---------- Έξοδα ----------
function renderExpenses() {
  const container = byId('expenses-list');
  const from = byId('filter-from').value;
  const to = byId('filter-to').value;
  const filtered = filterExpensesByMonth(state.expenses, from, to)
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date));

  container.innerHTML = '';
  if (filtered.length === 0) {
    container.innerHTML = '<div class="empty">Δεν υπάρχουν έξοδα για αυτήν την περίοδο.</div>';
    return;
  }
  filtered.forEach(exp => {
    const type = expenseTypeById(exp.typeId);
    const share = exp.participants.length > 0 ? exp.amount / exp.participants.length : 0;
    const row = document.createElement('div');
    row.className = 'list-item';
    const receiptBadge = exp.receiptId ? '<span class="receipt-badge" title="Υπάρχει απόδειξη">📷</span>' : '';
    row.innerHTML = `
      <div>
        <div class="primary-text">${escapeHtml(type?.name || '—')} <span class="muted">· ${fmtDate(exp.date)}</span>${receiptBadge}</div>
        <div class="secondary-text">
          ${escapeHtml(exp.supplier || '')}${exp.supplier && exp.note ? ' · ' : ''}${escapeHtml(exp.note || '')}
          <br>${exp.participants.length} άτομα × ${fmtEur(share)}
        </div>
      </div>
      <div class="amount">${fmtEur(exp.amount)}</div>
    `;
    row.addEventListener('click', () => openExpenseDialog(exp));
    container.appendChild(row);
  });
}

function filterExpensesByMonth(list, fromYm, toYm) {
  return list.filter(e => {
    const ym = e.date.slice(0, 7);
    if (fromYm && ym < fromYm) return false;
    if (toYm && ym > toYm) return false;
    return true;
  });
}

// Staging state για το receipt του τρέχοντος dialog.
// { stagedBlob: Blob|null, existingId: string|null, removeExisting: boolean, previewUrl: string|null }
let receiptStaged = null;

function resetReceiptStaging() {
  if (receiptStaged?.previewUrl) URL.revokeObjectURL(receiptStaged.previewUrl);
  receiptStaged = { stagedBlob: null, existingId: null, removeExisting: false, previewUrl: null };
}

function updateReceiptPreview() {
  const preview = byId('receipt-preview');
  const removeBtn = byId('btn-remove-receipt');
  preview.innerHTML = '';

  const hasReceipt = !!receiptStaged.previewUrl;
  if (hasReceipt) {
    const img = document.createElement('img');
    img.src = receiptStaged.previewUrl;
    img.addEventListener('click', () => openViewer(receiptStaged.previewUrl));
    preview.appendChild(img);
  } else {
    const empty = document.createElement('div');
    empty.className = 'receipt-empty';
    empty.textContent = 'Δεν υπάρχει φωτογραφία';
    preview.appendChild(empty);
  }
  removeBtn.hidden = !hasReceipt;
}

async function loadExistingReceipt(id) {
  try {
    const blob = await dbGet(id);
    if (!blob) return null;
    return blob;
  } catch (e) {
    console.error('Αποτυχία ανάγνωσης αποδείξεως', e);
    return null;
  }
}

async function handleReceiptInput(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file) return;
  try {
    byId('btn-remove-receipt').disabled = true;
    const compressed = await resizeImageFile(file);
    if (receiptStaged.previewUrl) URL.revokeObjectURL(receiptStaged.previewUrl);
    receiptStaged.stagedBlob = compressed;
    receiptStaged.removeExisting = false;
    receiptStaged.previewUrl = URL.createObjectURL(compressed);
    updateReceiptPreview();
  } catch (err) {
    console.error(err);
    toast('Αποτυχία επεξεργασίας εικόνας.');
  } finally {
    byId('btn-remove-receipt').disabled = false;
  }
}

function handleReceiptRemove() {
  if (receiptStaged.previewUrl) URL.revokeObjectURL(receiptStaged.previewUrl);
  receiptStaged.previewUrl = null;
  receiptStaged.stagedBlob = null;
  receiptStaged.removeExisting = !!receiptStaged.existingId;
  updateReceiptPreview();
}

async function openExpenseDialog(exp) {
  if (state.apartments.length === 0) {
    toast('Προσθέστε πρώτα διαμερίσματα από τις Ρυθμίσεις.');
    switchView('settings');
    return;
  }
  if (state.expenseTypes.length === 0) {
    toast('Προσθέστε πρώτα έναν τύπο εξόδου από τις Ρυθμίσεις.');
    switchView('settings');
    return;
  }
  const dlg = byId('dlg-expense');
  const form = byId('form-expense');
  byId('dlg-expense-title').textContent = exp ? 'Επεξεργασία εξόδου' : 'Νέο έξοδο';

  // Τύποι
  const sel = form.elements.typeId;
  sel.innerHTML = '';
  state.expenseTypes.forEach(t => {
    const opt = document.createElement('option');
    opt.value = t.id;
    opt.textContent = t.name;
    sel.appendChild(opt);
  });

  form.elements.date.value = exp?.date || todayISO();
  form.elements.typeId.value = exp?.typeId || state.expenseTypes[0].id;
  form.elements.amount.value = exp?.amount ?? '';
  form.elements.supplier.value = exp?.supplier || '';
  form.elements.note.value = exp?.note || '';

  const initialParticipants = exp
    ? exp.participants
    : (expenseTypeById(form.elements.typeId.value)?.defaultParticipants || []).filter(id => apartmentById(id)?.active);

  renderParticipantsPicker(byId('expense-participants'), initialParticipants, { showInactive: true });

  // Όταν αλλάζει ο τύπος σε νέο έξοδο, ενημέρωσε τους συμμετέχοντες.
  sel.onchange = () => {
    if (!form.dataset.editId) {
      const t = expenseTypeById(sel.value);
      const defaults = (t?.defaultParticipants || []).filter(id => apartmentById(id)?.active);
      renderParticipantsPicker(byId('expense-participants'), defaults, { showInactive: true });
    }
  };

  // Receipt staging
  resetReceiptStaging();
  receiptStaged.existingId = exp?.receiptId || null;
  if (receiptStaged.existingId) {
    const blob = await loadExistingReceipt(receiptStaged.existingId);
    if (blob) {
      receiptStaged.previewUrl = URL.createObjectURL(blob);
    }
  }
  updateReceiptPreview();

  byId('btn-delete-expense').hidden = !exp;
  form.dataset.editId = exp?.id || '';
  dlg.showModal();
}

async function saveExpenseFromForm() {
  const form = byId('form-expense');
  const date = form.elements.date.value;
  const typeId = form.elements.typeId.value;
  const amount = parseFloat(form.elements.amount.value);
  const supplier = form.elements.supplier.value.trim();
  const note = form.elements.note.value.trim();
  const participants = readParticipantsPicker(byId('expense-participants'));

  if (!date) { toast('Απαιτείται ημερομηνία.'); return false; }
  if (!typeId) { toast('Απαιτείται τύπος εξόδου.'); return false; }
  if (!(amount > 0)) { toast('Το ποσό πρέπει να είναι μεγαλύτερο του μηδενός.'); return false; }
  if (participants.length === 0) { toast('Επιλέξτε τουλάχιστον έναν συμμετέχοντα.'); return false; }

  // Υπολόγισε το νέο receiptId βάσει του staging.
  let receiptId = receiptStaged?.existingId || null;
  try {
    if (receiptStaged?.stagedBlob) {
      if (receiptStaged.existingId) await dbDelete(receiptStaged.existingId);
      receiptId = newId();
      await dbPut(receiptId, receiptStaged.stagedBlob);
    } else if (receiptStaged?.removeExisting && receiptStaged.existingId) {
      await dbDelete(receiptStaged.existingId);
      receiptId = null;
    }
  } catch (err) {
    console.error('Αποτυχία αποθήκευσης αποδείξεως', err);
    toast('Αποτυχία αποθήκευσης φωτογραφίας.');
    return false;
  }

  const id = form.dataset.editId;
  if (id) {
    const e = state.expenses.find(x => x.id === id);
    Object.assign(e, { date, typeId, amount, supplier, note, participants });
    if (receiptId) e.receiptId = receiptId; else delete e.receiptId;
  } else {
    const rec = { id: newId(), date, typeId, amount, supplier, note, participants };
    if (receiptId) rec.receiptId = receiptId;
    state.expenses.push(rec);
  }
  save();
  return true;
}

async function deleteExpense(id) {
  if (!confirmDialog('Διαγραφή εξόδου;')) return;
  const e = state.expenses.find(x => x.id === id);
  if (e?.receiptId) {
    try { await dbDelete(e.receiptId); } catch (err) { console.error(err); }
  }
  state.expenses = state.expenses.filter(x => x.id !== id);
  save();
}

function openViewer(url) {
  if (!url) return;
  const dlg = byId('dlg-viewer');
  byId('viewer-img').src = url;
  dlg.showModal();
}

// ---------- Αναφορές ----------
function renderReport() {
  const out = byId('report-output');
  const from = byId('report-from').value;
  const to = byId('report-to').value;

  if (!from && !to) {
    out.innerHTML = '<div class="empty">Επιλέξτε περίοδο και πατήστε «Δημιουργία».</div>';
    return;
  }

  const items = filterExpensesByMonth(state.expenses, from, to);
  if (items.length === 0) {
    out.innerHTML = '<div class="empty">Δεν υπάρχουν έξοδα για αυτήν την περίοδο.</div>';
    return;
  }

  // Ομαδοποίηση ανά διαμέρισμα.
  const byApt = new Map();
  state.apartments.forEach(a => byApt.set(a.id, { apartment: a, rows: [], total: 0 }));

  items.forEach(exp => {
    if (exp.participants.length === 0) return;
    const share = exp.amount / exp.participants.length;
    exp.participants.forEach(aid => {
      const bucket = byApt.get(aid);
      if (!bucket) return;
      bucket.rows.push({
        date: exp.date,
        type: expenseTypeById(exp.typeId)?.name || '—',
        supplier: exp.supplier,
        note: exp.note,
        total: exp.amount,
        share,
      });
      bucket.total += share;
    });
  });

  let html = '';
  const periodLabel = from && to && from === to
    ? monthLabel(from)
    : (from && to ? `${monthLabel(from)} — ${monthLabel(to)}` : monthLabel(from || to));
  const printHeader = reportTitle(from, to);
  html += `<div class="report-header"><h3>Αναφορά περιόδου: ${periodLabel}</h3></div>`;

  const totalAll = items.reduce((s, e) => s + e.amount, 0);
  html += `<p class="muted">Συνολικά έξοδα: <strong>${fmtEur(totalAll)}</strong> σε ${items.length} καταχωρήσεις.</p>`;

  const tenants = Array.from(byApt.values()).filter(b => b.rows.length > 0);
  tenants.sort((a, b) => a.apartment.name.localeCompare(b.apartment.name, 'el'));

  tenants.forEach(b => {
    const rows = b.rows.slice().sort((x, y) => x.date.localeCompare(y.date));
    html += `
      <div class="report-tenant">
        <div class="print-header print-only">${escapeHtml(printHeader)}</div>
        <h4>${escapeHtml(b.apartment.name)} — ${escapeHtml(b.apartment.tenant || '—')}</h4>
        <table>
          <thead>
            <tr>
              <th>Ημ/νία</th>
              <th>Τύπος</th>
              <th>Προμηθευτής</th>
              <th class="num">Σύνολο</th>
              <th class="num">Μερίδιο</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map(r => `
              <tr>
                <td>${fmtDate(r.date)}</td>
                <td>${escapeHtml(r.type)}${r.note ? ` <span class="muted">(${escapeHtml(r.note)})</span>` : ''}</td>
                <td>${escapeHtml(r.supplier || '')}</td>
                <td class="num">${fmtEur(r.total)}</td>
                <td class="num">${fmtEur(r.share)}</td>
              </tr>
            `).join('')}
            <tr class="total-row">
              <td colspan="4">Σύνολο προς πληρωμή</td>
              <td class="num">${fmtEur(b.total)}</td>
            </tr>
          </tbody>
        </table>
        <div class="payment-box">
          <div class="payment-title">Εξόφληση</div>
          <div class="payment-line"></div>
          <div class="payment-fields">
            <div class="payment-field">Ημερομηνία: <span class="payment-blank"></span></div>
            <div class="payment-field">Υπογραφή: <span class="payment-blank"></span></div>
          </div>
        </div>
      </div>
    `;
  });

  out.innerHTML = html;
}

// ---------- Κοινοποίηση / Αποστολή PDF ----------
async function shareReport() {
  const tenants = document.querySelectorAll('#report-output .report-tenant');
  if (tenants.length === 0) {
    toast('Δημιουργήστε πρώτα την αναφορά.');
    return;
  }
  if (typeof html2canvas !== 'function' || !window.jspdf) {
    toast('Οι βιβλιοθήκες δεν φορτώθηκαν. Ελέγξτε τη σύνδεση.');
    return;
  }

  const btn = byId('btn-share-report');
  const oldLabel = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Προετοιμασία...';
  document.body.classList.add('pdf-mode');

  try {
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF('p', 'mm', 'a4');
    const pageW = 210, pageH = 297;

    for (let i = 0; i < tenants.length; i++) {
      const canvas = await html2canvas(tenants[i], {
        scale: 2,
        backgroundColor: '#ffffff',
        logging: false,
      });
      const imgData = canvas.toDataURL('image/jpeg', 0.9);
      const imgH = (canvas.height * pageW) / canvas.width;
      if (i > 0) pdf.addPage();
      pdf.addImage(imgData, 'JPEG', 0, 0, pageW, Math.min(imgH, pageH));
    }

    const blob = pdf.output('blob');
    const filename = `koinohrista-${todayISO()}.pdf`;
    const file = new File([blob], filename, { type: 'application/pdf' });

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: 'Αναφορά κοινοχρήστων',
        text: 'Αναφορά κοινοχρήστων πολυκατοικίας',
        files: [file],
      });
    } else {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast('Το PDF κατεβαίνει.');
    }
  } catch (err) {
    if (err.name !== 'AbortError') {
      console.error(err);
      toast('Αποτυχία: ' + (err.message || 'άγνωστο σφάλμα'));
    }
  } finally {
    document.body.classList.remove('pdf-mode');
    btn.disabled = false;
    btn.textContent = oldLabel;
  }
}

// ---------- Settings view glue ----------
function renderSettings() {
  renderApartments();
  renderTypes();
}

// ---------- Backup ----------
async function exportData() {
  try {
    const receipts = {};
    const all = await dbGetAll();
    for (const [id, blob] of Object.entries(all)) {
      receipts[id] = await blobToBase64(blob);
    }
    const payload = { ...state, receipts };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `koinohrista-backup-${todayISO()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast('Το αντίγραφο αποθηκεύτηκε.');
  } catch (err) {
    console.error(err);
    toast('Αποτυχία εξαγωγής: ' + (err.message || 'άγνωστο σφάλμα'));
  }
}

function importData(file) {
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const parsed = JSON.parse(reader.result);
      if (!parsed.apartments || !parsed.expenseTypes || !parsed.expenses) {
        throw new Error('Μη έγκυρο αρχείο');
      }
      if (!confirmDialog('Θα αντικατασταθούν όλα τα τρέχοντα δεδομένα. Συνέχεια;')) return;

      // Καθάρισε τις υπάρχουσες αποδείξεις πριν γράψεις τις νέες.
      const existing = await dbGetAll();
      for (const id of Object.keys(existing)) {
        try { await dbDelete(id); } catch (e) { console.error(e); }
      }
      const receipts = parsed.receipts || {};
      for (const [id, dataUrl] of Object.entries(receipts)) {
        try {
          const blob = await base64ToBlob(dataUrl);
          await dbPut(id, blob);
        } catch (e) { console.error('Αποτυχία επαναφοράς αποδείξεως', id, e); }
      }

      const { receipts: _ignore, ...rest } = parsed;
      state = { ...defaultData(), ...rest };
      save();
      renderSettings();
      renderExpenses();
      renderReport();
      toast('Η εισαγωγή ολοκληρώθηκε.');
    } catch (e) {
      toast('Αποτυχία εισαγωγής: ' + e.message);
    }
  };
  reader.readAsText(file);
}

// ---------- Utils ----------
function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

// ---------- Event wiring ----------
function initEvents() {
  // Tabs
  initTabs();

  // Expenses
  byId('btn-new-expense').addEventListener('click', () => openExpenseDialog(null));
  byId('filter-from').addEventListener('change', renderExpenses);
  byId('filter-to').addEventListener('change', renderExpenses);
  byId('filter-clear').addEventListener('click', () => {
    byId('filter-from').value = '';
    byId('filter-to').value = '';
    renderExpenses();
  });

  byId('form-expense').addEventListener('submit', async e => {
    e.preventDefault();
    const submitBtn = e.submitter;
    if (submitBtn) submitBtn.disabled = true;
    try {
      if (await saveExpenseFromForm()) {
        byId('dlg-expense').close();
        renderExpenses();
      }
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });
  byId('btn-delete-expense').addEventListener('click', async () => {
    const id = byId('form-expense').dataset.editId;
    if (id) {
      await deleteExpense(id);
      byId('dlg-expense').close();
      renderExpenses();
    }
  });

  // Receipt
  byId('receipt-input').addEventListener('change', handleReceiptInput);
  byId('btn-remove-receipt').addEventListener('click', handleReceiptRemove);
  byId('btn-viewer-close').addEventListener('click', () => byId('dlg-viewer').close());
  byId('dlg-viewer').addEventListener('click', e => {
    if (e.target.id === 'dlg-viewer') byId('dlg-viewer').close();
  });

  // Apartments
  byId('btn-new-apartment').addEventListener('click', () => openApartmentDialog(null));
  byId('form-apartment').addEventListener('submit', e => {
    e.preventDefault();
    if (saveApartmentFromForm()) {
      byId('dlg-apartment').close();
      renderApartments();
    }
  });
  byId('btn-delete-apartment').addEventListener('click', () => {
    const id = byId('form-apartment').dataset.editId;
    if (id) {
      deleteApartment(id);
      byId('dlg-apartment').close();
      renderApartments();
    }
  });

  // Types
  byId('btn-new-type').addEventListener('click', () => openTypeDialog(null));
  byId('form-type').addEventListener('submit', e => {
    e.preventDefault();
    if (saveTypeFromForm()) {
      byId('dlg-type').close();
      renderTypes();
    }
  });
  byId('btn-delete-type').addEventListener('click', () => {
    const id = byId('form-type').dataset.editId;
    if (id) {
      deleteType(id);
      byId('dlg-type').close();
      renderTypes();
    }
  });

  // Dialog close buttons
  $$('[data-close]').forEach(btn => {
    btn.addEventListener('click', () => btn.closest('dialog').close());
  });

  // Report
  byId('btn-generate-report').addEventListener('click', renderReport);
  byId('btn-share-report').addEventListener('click', shareReport);
  byId('btn-print-report').addEventListener('click', () => window.print());

  // Backup
  byId('btn-export').addEventListener('click', exportData);
  byId('btn-import').addEventListener('click', () => byId('import-file').click());
  byId('import-file').addEventListener('change', e => {
    const f = e.target.files[0];
    if (f) importData(f);
    e.target.value = '';
  });

  // Προεπιλογή: τρέχον μήνας στον report.
  byId('report-from').value = currentMonth();
  byId('report-to').value = currentMonth();
}

// ---------- Service worker ----------
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('service-worker.js').catch(() => {});
  });
}

// ---------- Boot ----------
document.addEventListener('DOMContentLoaded', () => {
  initEvents();
  renderExpenses();
});
