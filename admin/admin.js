// Admin editor. All changes are committed to the GitHub repo through the
// GitHub Contents API; Cloudflare Pages redeploys the site on each commit.

const $ = (id) => document.getElementById(id);
const settingsForm = $('settings');
const editor = $('editor');
const form = $('flight-form');
const statusEl = $('status');
const preview = $('preview');

// Form fields saved as-is; the airline comes from the dropdown (see getAirline/setAirline).
const FIELDS = ['date', 'flight_number', 'origin', 'destination', 'dep_time', 'arr_time', 'aircraft_type', 'registration', 'seat', 'notes'];
const OTHER = '__other__';
const NO_ACCESS = 'Your token has no access to this repo. On GitHub, give it this repository and set "Contents" to "Read and write".';
const UPPERCASE = new Set(['flight_number', 'origin', 'destination', 'registration', 'seat']);
const SETTINGS_KEY = 'flightsAdminSettings';

let settings = loadSettings();
let flights = [];
let flightsSha = null;
let editingId = null;

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function loadSettings() {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY)) || null;
  } catch {
    return null;
  }
}

function showStatus(message, type = 'info') {
  statusEl.textContent = message;
  statusEl.className = `status ${type}`;
  statusEl.hidden = !message;
}

// ---- GitHub API ----

async function github(path, options = {}) {
  const { owner, repo, token } = settings;
  const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/${path}`, {
    ...options,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    },
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || `GitHub error ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

function getFile(path) {
  return github(`${path}?ref=${encodeURIComponent(settings.branch)}`);
}

function putFile(path, base64, message, sha) {
  return github(path, {
    method: 'PUT',
    body: JSON.stringify({ message, content: base64, branch: settings.branch, ...(sha ? { sha } : {}) }),
  });
}

async function deleteFile(path, message) {
  const { sha } = await getFile(path);
  return github(path, { method: 'DELETE', body: JSON.stringify({ message, sha, branch: settings.branch }) });
}

function bytesToBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

function base64ToText(b64) {
  const bytes = Uint8Array.from(atob(b64.replace(/\n/g, '')), (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

async function loadFlights() {
  const file = await getFile('flights.json');
  flights = JSON.parse(base64ToText(file.content));
  flightsSha = file.sha;
}

async function saveFlights(message) {
  flights.sort((a, b) => b.date.localeCompare(a.date));
  const bytes = new TextEncoder().encode(JSON.stringify(flights, null, 2) + '\n');
  const res = await putFile('flights.json', bytesToBase64(bytes), message, flightsSha);
  flightsSha = res.content.sha;
}

// ---- Photos ----

// Shrinks the photo to a reasonable size so the repo stays small.
async function resizePhoto(file, maxSize = 1800) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('Could not read that photo. Please use a JPG, PNG or WebP file.');
  }
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
  return new Uint8Array(await blob.arrayBuffer());
}

// ---- Airline picker ----

const airlineSelect = $('airline-select');
airlineSelect.innerHTML =
  '<option value="">—</option>' +
  AIRLINES.map((a) => `<option value="${esc(a.name)}">${esc(a.name)}</option>`).join('') +
  `<option value="${OTHER}">Other…</option>`;

function updateAirlineUi() {
  const other = airlineSelect.value === OTHER;
  $('airline-other').hidden = !other;
  $('airline-swatch').style.background = airlineSelect.value && !other ? airlineColor(airlineSelect.value) : 'transparent';
}

function getAirline() {
  return airlineSelect.value === OTHER ? form.elements.airline_other.value.trim() : airlineSelect.value;
}

function setAirline(name) {
  const known = !name || AIRLINES.some((a) => a.name === name);
  airlineSelect.value = known ? name || '' : OTHER;
  form.elements.airline_other.value = known ? '' : name;
  updateAirlineUi();
}

airlineSelect.addEventListener('change', updateAirlineUi);

// ---- UI ----

function renderList() {
  $('count').textContent = `(${flights.length})`;
  const aircraft = [...new Set(flights.map((f) => f.aircraft_type).filter(Boolean))].sort();
  $('aircraft').innerHTML = aircraft.map((v) => `<option value="${esc(v)}">`).join('');

  if (!flights.length) {
    $('list').innerHTML = '<p class="hint">No flights yet. Add your first one above.</p>';
    return;
  }
  $('list').innerHTML = flights
    .map(
      (f) => `<div class="row">
        <div class="thumb" style="border-left: 4px solid ${airlineColor(f.airline)}">${f.photo ? `<img src="/${esc(f.photo)}" alt="" loading="lazy" onerror="this.remove()">` : '✈'}</div>
        <div class="row-main">
          <b>${esc(f.origin)} → ${esc(f.destination)}</b>
          <span>${[f.date, f.dep_time, f.airline, f.flight_number, f.aircraft_type, f.registration].filter(Boolean).map(esc).join(' · ')}</span>
        </div>
        <div class="row-actions">
          <button class="btn" type="button" data-edit="${esc(f.id)}">Edit</button>
          <button class="btn danger" type="button" data-delete="${esc(f.id)}">Delete</button>
        </div>
      </div>`,
    )
    .join('');
}

function resetForm() {
  editingId = null;
  form.reset();
  updateAirlineUi();
  preview.hidden = true;
  $('form-title').textContent = 'Add a flight';
  $('save-btn').textContent = 'Add flight';
  $('cancel-btn').hidden = true;
}

function startEdit(id) {
  const f = flights.find((x) => x.id === id);
  if (!f) return;
  editingId = id;
  form.reset();
  for (const field of FIELDS) form.elements[field].value = f[field] || '';
  setAirline(f.airline);
  preview.hidden = !f.photo;
  $('remove-photo-label').hidden = !f.photo;
  if (f.photo) preview.querySelector('img').src = `/${f.photo}`;
  $('form-title').textContent = `Edit ${f.origin} → ${f.destination}`;
  $('save-btn').textContent = 'Save changes';
  $('cancel-btn').hidden = false;
  form.scrollIntoView({ behavior: 'smooth' });
}

async function withBusy(button, task) {
  button.disabled = true;
  try {
    await task();
  } catch (err) {
    if (err.status === 401) showStatus('GitHub rejected the token. Check your settings.', 'error');
    else if (err.status === 403) showStatus(NO_ACCESS, 'error');
    else if (err.status === 409) showStatus('The file changed on GitHub. Reload the page and try again.', 'error');
    else showStatus(err.message, 'error');
  } finally {
    button.disabled = false;
  }
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  withBusy($('save-btn'), async () => {
    const data = {};
    for (const field of FIELDS) {
      let value = form.elements[field].value.trim();
      if (UPPERCASE.has(field)) value = value.toUpperCase();
      if (value) data[field] = value;
    }
    const airline = getAirline();
    if (airline) data.airline = airline;

    const existing = editingId ? flights.find((f) => f.id === editingId) : null;
    const flight = { id: existing?.id || Date.now().toString(36), ...data };
    const oldPhoto = existing?.photo;
    const file = form.elements.photo.files[0];
    const label = `${flight.origin}-${flight.destination} ${flight.date}`;

    // Upload the photo before saving the JSON, so the JSON never points at a missing file.
    if (file) {
      showStatus('Uploading photo…');
      flight.photo = `photos/${flight.id}-${Date.now().toString(36)}.jpg`;
      await putFile(flight.photo, bytesToBase64(await resizePhoto(file)), `Add photo for ${label}`);
    } else if (oldPhoto && !form.elements.remove_photo.checked) {
      flight.photo = oldPhoto;
    }

    showStatus('Saving…');
    if (existing) flights[flights.indexOf(existing)] = flight;
    else flights.push(flight);
    await saveFlights(`${existing ? 'Update' : 'Add'} flight ${label}`);

    if (oldPhoto && oldPhoto !== flight.photo) await deleteFile(oldPhoto, `Remove old photo for ${label}`).catch(() => {});

    resetForm();
    renderList();
    showStatus('Saved! The live site updates in about a minute.', 'success');
  });
});

form.elements.photo.addEventListener('change', () => {
  const file = form.elements.photo.files[0];
  if (!file) return;
  preview.querySelector('img').src = URL.createObjectURL(file);
  preview.hidden = false;
  $('remove-photo-label').hidden = true;
});

$('cancel-btn').addEventListener('click', resetForm);

$('list').addEventListener('click', (e) => {
  const editId = e.target.dataset.edit;
  const deleteId = e.target.dataset.delete;
  if (editId) startEdit(editId);
  if (!deleteId) return;

  const f = flights.find((x) => x.id === deleteId);
  if (!f || !confirm(`Delete ${f.origin} → ${f.destination} on ${f.date}?`)) return;
  withBusy(e.target, async () => {
    showStatus('Deleting…');
    const label = `${f.origin}-${f.destination} ${f.date}`;
    flights = flights.filter((x) => x !== f);
    await saveFlights(`Delete flight ${label}`);
    if (f.photo) await deleteFile(f.photo, `Remove photo for ${label}`).catch(() => {});
    if (editingId === f.id) resetForm();
    renderList();
    showStatus('Deleted. The live site updates in about a minute.', 'success');
  });
});

function showSettings() {
  for (const key of ['owner', 'repo', 'branch', 'token']) {
    if (settings?.[key]) settingsForm.elements[key].value = settings[key];
  }
  settingsForm.hidden = false;
  editor.hidden = true;
}

settingsForm.addEventListener('submit', (e) => {
  e.preventDefault();
  settings = Object.fromEntries(['owner', 'repo', 'branch', 'token'].map((k) => [k, settingsForm.elements[k].value.trim()]));
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  start();
});

$('settings-btn').addEventListener('click', showSettings);

async function start() {
  if (!settings) return showSettings();
  showStatus('Loading flights from GitHub…');
  try {
    await loadFlights();
  } catch (err) {
    showStatus(
      err.status === 401 ? 'GitHub rejected the token.' : err.status === 403 ? NO_ACCESS : err.status === 404 ? 'Repo or flights.json not found. Check the username, repo and branch.' : err.message,
      'error',
    );
    return showSettings();
  }
  settingsForm.hidden = true;
  editor.hidden = false;
  showStatus('');
  renderList();
}

start();
