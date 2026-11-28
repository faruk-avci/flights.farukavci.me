const list = document.getElementById('tickets');

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function formatDate(value) {
  const d = new Date(`${value}T00:00:00`);
  return isNaN(d) ? value : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function ticket(f) {
  const tail = f.registration
    ? `<a href="https://www.flightradar24.com/data/aircraft/${encodeURIComponent(f.registration.toLowerCase())}" target="_blank" rel="noopener">${esc(f.registration)}</a>`
    : '—';
  const fields = [
    ['Date', esc(formatDate(f.date))],
    ['Aircraft', esc(f.aircraft_type) || '—'],
    ['Tail', tail],
    ['Seat', esc(f.seat) || '—'],
  ];
  const color = airlineColor(f.airline);
  return `<article class="ticket" style="--airline: ${color}; --airline-text: ${textOn(color)}">
    <div class="ticket-photo">
      ${f.photo ? `<img src="/${esc(f.photo)}" alt="${esc(f.aircraft_type || 'Aircraft')} ${esc(f.registration || '')}" loading="lazy">` : '<span>✈</span>'}
    </div>
    <div class="ticket-info">
      <div class="ticket-top">
        <span>${esc(f.airline) || '&nbsp;'}</span>
        <span class="flight-no">${esc(f.flight_number)}</span>
      </div>
      <div class="route">
        <div class="end">
          <span class="code">${esc(f.origin)}</span>
          ${f.dep_time ? `<span class="time">${esc(f.dep_time)}</span>` : ''}
        </div>
        <span class="line"></span>
        <div class="end arrive">
          <span class="code">${esc(f.destination)}</span>
          ${f.arr_time ? `<span class="time">${esc(f.arr_time)}</span>` : ''}
        </div>
      </div>
      <dl class="fields-row">
        ${fields.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}
      </dl>
      ${f.notes ? `<p class="notes">${esc(f.notes)}</p>` : ''}
    </div>
  </article>`;
}

fetch('/flights.json', { cache: 'no-cache' })
  .then((r) => r.json())
  .then((flights) => {
    flights.sort((a, b) => b.date.localeCompare(a.date));
    list.innerHTML = flights.length ? flights.map(ticket).join('') : '<p class="empty">No flights yet.</p>';
  })
  .catch(() => {
    list.innerHTML = '<p class="empty">Could not load flights.</p>';
  });
