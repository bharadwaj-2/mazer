import { statuses, nextStatus, nextAction, validateFeed, validBooking, recentFirst, pickupFirst,
  shiftDay, dateLabel, currency, volume, filterBookings } from './model.js';

const $ = id => document.getElementById(id);
const views = {
  overview: ['Overview', 'Operations overview', 'Bookings, garment care and collections at a glance.'],
  bookings: ['All bookings', 'All bookings', 'Search tickets and move garments through care.'],
  pickups: ['Pickup list', 'Pickup list', 'Ready-to-collect bookings, earliest pickup first.'],
  rates: ['Service rates', 'Service rates', 'Counter prices per garment, used on every booking ticket.']
};
const pageSize = 10;
let feed, records, detailModal, newModal, selected, returnFocus;
let view = 'overview', page = 0, currentNotice, storePrefix;
const memory = new Map();
const form = $('booking-form');

function el(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = String(value);
  return node;
}
function serviceFor(id) { return feed.services.find(s => s.id === id); }
function price(b) { return currency.format(b.items * serviceFor(b.service).rate); }
function pill(status) { return el('span', 'pill ' + status, statuses[status]); }
function icon(name) {
  const i = el('i', 'bi bi-' + name);
  i.setAttribute('aria-hidden', 'true');
  return i;
}
function notice(message) {
  clearTimeout(currentNotice);
  $('notice').textContent = message;
  currentNotice = setTimeout(() => { $('notice').textContent = ''; }, 4500);
}
function readRecords() {
  const merged = new Map(feed.bookings.map(b => [b.id, b]));
  const changes = new Map();
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(storePrefix)) continue;
      try { changes.set(key.slice(storePrefix.length), JSON.parse(localStorage.getItem(key))); }
      catch { /* Ignore one damaged entry and keep other tickets usable. */ }
    }
  } catch { /* The in-memory fallback still supports the current session. */ }
  for (const [key, value] of memory) changes.set(key, value);
  for (const [id, b] of changes) {
    if (id === b?.id && validBooking(b, feed.services) && b.bookedOn <= feed.snapshotDate) merged.set(id, b);
  }
  return [...merged.values()];
}
function save(b) {
  let persisted = true;
  try { localStorage.setItem(storePrefix + b.id, JSON.stringify(b)); memory.delete(b.id); }
  catch { memory.set(b.id, b); persisted = false; }
  records = readRecords();
  render();
  return persisted ? '' : ' Saved for this tab only.';
}
function renderMetrics() {
  const today = records.filter(b => b.bookedOn === feed.snapshotDate);
  const data = [
    ['New bookings', today.length, 'Received on desk date', 'journal-plus', 'wine'],
    ['In care', records.filter(b => b.status === 'processing').length, 'Currently processing', 'hourglass-split', 'sand'],
    ['Ready for pickup', records.filter(b => b.status === 'ready').length, 'Awaiting collection', 'bag-check', 'green'],
    ['Booked value', currency.format(today.reduce((n, b) => n + b.items * serviceFor(b.service).rate, 0)), 'Value of new bookings', 'receipt', 'blue']
  ];
  $('metrics').replaceChildren(...data.map(([title, number, note, symbol, color]) => {
    const col = el('div', 'col-6 col-md-3');
    const card = el('div', 'card metric');
    const head = el('div', 'metric-head', title);
    const mark = el('span', 'metric-icon tone-' + color);
    mark.append(icon(symbol)); head.append(mark);
    card.append(head, el('div', 'metric-value', number), el('div', 'metric-note', note));
    col.append(card); return col;
  }));
  const ready = records.filter(b => b.status === 'ready');
  $('ready-number').textContent = ready.length;
  const due = ready.filter(b => b.pickupOn <= feed.snapshotDate).length;
  $('ready-copy').textContent = due === 1 ? '1 ticket due by the desk date.' : due + ' tickets due by the desk date.';
}
function renderChart() {
  const end = shiftDay(feed.snapshotDate, -Number($('chart-period').value));
  const series = volume(records, end);
  const peak = Math.max(4, ...series.map(d => d.count));
  const cap = Math.ceil((peak + 1) / 2) * 2;
  $('chart-range').textContent = dateLabel(series[0].day) + ' – ' + dateLabel(end, { day: 'numeric', month: 'short', year: 'numeric' });
  const grid = el('div', 'chart-grid'), axis = el('div', 'axis'), bars = el('div', 'bars'), days = el('div', 'chart-days');
  for (const tick of [0, cap / 2, cap]) {
    const label = el('span', '', tick); label.style.bottom = (100 * tick / cap) + '%'; axis.append(label);
  }
  for (const { day, count } of series) {
    const slot = el('div', 'bar-slot'), bar = el('span', 'bar'), value = el('span', 'bar-value', count);
    bar.style.height = value.style.bottom = (100 * count / cap) + '%';
    slot.title = dateLabel(day) + ' · ' + count + ' bookings';
    slot.append(bar, value); bars.append(slot);
    days.append(el('span', '', dateLabel(day, { weekday: 'short' })));
  }
  grid.append(axis, bars); $('chart').replaceChildren(grid, days);
  $('chart').setAttribute('role', 'img');
  $('chart').setAttribute('aria-label', series.map(d => dateLabel(d.day) + ', ' + d.count + ' bookings').join('. '));
  $('chart-total').textContent = series.reduce((sum, d) => sum + d.count, 0) + ' total';
}
function renderQueue() {
  const summary = view === 'overview', pickups = view === 'pickups';
  $('queue-tools').hidden = summary; $('all-link').hidden = !summary;
  $('status-filter').hidden = pickups;
  $('queue-title').textContent = summary ? 'Recent bookings' : pickups ? 'Collection queue' : 'Booking register';
  $('queue-desc').textContent = summary ? 'Latest activity at the counter.' : pickups ? 'Select a ticket to confirm collection.' : 'Select a booking number to open its ticket.';
  const source = pickups ? records.filter(b => b.status === 'ready') : records;
  const list = filterBookings(source, summary ? '' : $('query').value, summary || pickups ? '' : $('status-filter').value)
    .sort(pickups ? pickupFirst : recentFirst);
  const pages = Math.max(1, Math.ceil(list.length / pageSize));
  page = Math.min(page, pages - 1);
  const first = summary ? 0 : page * pageSize;
  const slice = list.slice(first, first + (summary ? 5 : pageSize));
  const nodes = slice.map(b => {
    const tr = el('tr'), id = el('button', 'id-link', b.id);
    id.type = 'button'; id.dataset.booking = b.id; id.setAttribute('aria-label', 'Open booking ' + b.id);
    const idCell = el('td'), statusCell = el('td');
    idCell.append(id); statusCell.append(pill(b.status));
    tr.append(idCell, el('td', '', b.customer), el('td', '', serviceFor(b.service).name),
      el('td', '', dateLabel(b.pickupOn)), statusCell, el('td', 'text-end', price(b)));
    return tr;
  });
  if (!nodes.length) {
    const row = el('tr'), cell = el('td', 'empty', pickups && !source.length ? 'No bookings are ready for pickup.' : 'No bookings match this view.');
    cell.colSpan = 6; row.append(cell); nodes.push(row);
  }
  $('booking-rows').replaceChildren(...nodes);
  $('table-foot').hidden = summary;
  $('page-count').textContent = list.length ? (first + 1) + '–' + (first + slice.length) + ' of ' + list.length + ' bookings' : '0 bookings';
  $('previous').disabled = page === 0; $('next').disabled = page + 1 >= pages;
}
function renderRates() {
  $('rates').replaceChildren(...feed.services.map(s => {
    const wrap = el('div','col-12 col-sm-6 col-xl-4'), card = el('div','card rate-card');
    const symbol = el('span','metric-icon tone-wine'); symbol.append(icon('tag'));
    card.append(symbol, el('h2','',s.name), el('strong','rate-value',currency.format(s.rate)), el('p','','per garment'));
    wrap.append(card); return wrap;
  }));
}
function render() {
  $('overview').hidden = view !== 'overview'; $('queue').hidden = view === 'rates'; $('rates').hidden = view !== 'rates';
  if (view === 'overview') { renderMetrics(); renderChart(); }
  if (view === 'rates') renderRates(); else renderQueue();
}
function navigate() {
  const fragment = location.hash.slice(1);
  view = Object.hasOwn(views, fragment) ? fragment : 'overview';
  const [name, title, desc] = views[view];
  $('crumb').textContent = name; $('page-title').textContent = title; $('page-desc').textContent = desc;
  document.title = title + ' · Selvedge';
  for (const a of document.querySelectorAll('.sidebar-link')) {
    const active = a.hash === '#' + view;
    a.parentElement.classList.toggle('active', active);
    if (active) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  page = 0; $('query').value = ''; $('status-filter').value = '';
  if (feed) render();
  window.scrollTo(0, 0);
}
function showDetail(id, trigger) {
  const b = records.find(item => item.id === id);
  if (!b) return;
  selected = id;
  if (trigger) returnFocus = trigger;
  $('detail-title').textContent = b.id;
  const details = el('dl', 'ticket-data');
  for (const [key, value] of [['Customer', b.customer], ['Service', serviceFor(b.service).name],
    ['Booked', dateLabel(b.bookedOn)], ['Pickup', dateLabel(b.pickupOn)], ['Garments', b.items], ['Booking total', price(b)]]) {
    const pair = el('div'); pair.append(el('dt', '', key), el('dd', '', value)); details.append(pair);
  }
  const children = [pill(b.status), details];
  if (b.notes) children.push(el('p','small-label','Care notes'), el('p','care-note mb-0',b.notes));
  $('detail-body').replaceChildren(...children);
  $('advance').hidden = !nextStatus[b.status];
  $('advance').textContent = nextAction[b.status] || '';
  $('advance').dataset.from = b.status;
  detailModal.show();
}
function updateEstimate() {
  const f = form.elements, items = f.items.valueAsNumber;
  $('estimate').value = Number.isInteger(items) && items > 0 && items <= 100 ? currency.format(items * serviceFor(f.service.value).rate) : '—';
}
function openNew() {
  form.reset();
  form.elements.pickupOn.min = feed.snapshotDate;
  form.elements.pickupOn.value = shiftDay(feed.snapshotDate, 1);
  form.elements.customer.setCustomValidity('');
  updateEstimate(); newModal.show();
}
// Web Locks serializes ID allocation and status changes between same-origin tabs.
function withDeskLock(action) {
  if (navigator.locks) return navigator.locks.request(storePrefix, action);
  return Promise.resolve().then(action);
}
function bind() {
  $('chart-period').addEventListener('change', renderChart);
  $('query').addEventListener('input', () => { page = 0; renderQueue(); });
  $('status-filter').addEventListener('change', () => { page = 0; renderQueue(); });
  $('previous').addEventListener('click', () => { page--; renderQueue(); });
  $('next').addEventListener('click', () => { page++; renderQueue(); });
  $('booking-rows').addEventListener('click', e => {
    const button = e.target.closest('[data-booking]'); if (button) showDetail(button.dataset.booking, button);
  });
  $('advance').addEventListener('click', () => {
    const id = selected, expected = $('advance').dataset.from;
    withDeskLock(() => {
      const current = readRecords().find(b => b.id === id);
      if (!current || current.status !== expected || !nextStatus[current.status]) { records = readRecords(); render(); detailModal.hide(); notice('This ticket has changed. Open it again to review.'); return; }
      const updated = { ...current, status: nextStatus[current.status] };
      const extra = save(updated); detailModal.hide(); notice(id + ' · ' + statuses[updated.status] + '.' + extra);
    });
  });
  $('detail-modal').addEventListener('hidden.bs.modal', () => {
    const target = [...document.querySelectorAll('[data-booking]')].find(b => b.dataset.booking === selected);
    (target || (returnFocus?.isConnected && returnFocus) || $('main')).focus();
    selected = null;
  });
  $('new-booking').addEventListener('click', openNew);
  $('new-modal').addEventListener('shown.bs.modal', () => form.elements.customer.focus());
  $('new-modal').addEventListener('hidden.bs.modal', () => $('new-booking').focus());
  form.addEventListener('input', () => { form.elements.customer.setCustomValidity(''); updateEstimate(); });
  form.addEventListener('submit', e => {
    e.preventDefault();
    const f = form.elements;
    if (!f.customer.value.trim()) { f.customer.setCustomValidity('Enter a customer name.'); f.customer.reportValidity(); return; }
    if (!form.reportValidity()) return;
    const entry = { customer: f.customer.value.trim(), service: f.service.value, items: f.items.valueAsNumber, bookedOn: feed.snapshotDate, pickupOn: f.pickupOn.value, status: 'received', notes: f.notes.value.trim() };
    const submit = form.querySelector('[type=submit]'); if (submit.disabled) return; submit.disabled = true;
    withDeskLock(() => {
      const largest = readRecords().reduce((max,b) => Math.max(max, Number(b.id.slice(3))), 1000);
      const booking = { ...entry, id: 'SL-' + (largest + 1) };
      if (!validBooking(booking, feed.services)) { notice('Check the booking fields.'); return; }
      const extra = save(booking);
      newModal.hide();
      if (view !== 'bookings') location.hash = 'bookings'; else navigate();
      notice(booking.id + ' created.' + extra);
    }).finally(() => { submit.disabled = false; });
  });
  window.addEventListener('hashchange', navigate);
  $('sidebar').addEventListener('click', e => {
    if (e.target.closest('a')) bootstrap.Offcanvas.getInstance($('sidebar'))?.hide();
  });
  window.addEventListener('storage', e => {
    if (e.key === null || e.key.startsWith(storePrefix)) {
      records = readRecords(); render();
      if (selected && $('detail-modal').classList.contains('show')) showDetail(selected);
    }
  });
}
async function load() {
  const state = $('load-state'); state.replaceChildren('Loading the booking desk…');
  try {
    const response = await fetch(new URL('./data.json', import.meta.url));
    if (!response.ok) throw new Error('Booking feed unavailable');
    const data = validateFeed(await response.json());
    detailModal = bootstrap.Modal.getOrCreateInstance($('detail-modal'));
    newModal = bootstrap.Modal.getOrCreateInstance($('new-modal'));
    feed = data;
    // Keep saved tickets accessible when the counter's display name changes.
    storePrefix = 'selvedge:v1:' + (feed.storageId || feed.counter) + ':' + feed.snapshotDate + ':';
    records = readRecords();
    $('counter').textContent = feed.counter + ' counter';
    $('city').textContent = [feed.city, feed.state].filter(Boolean).join(', ');
    $('desk-date').textContent = dateLabel(feed.snapshotDate, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    $('status-filter').replaceChildren(new Option('All statuses', ''), ...Object.entries(statuses).map(([key, name]) => new Option(name, key)));
    $('service').replaceChildren(...feed.services.map(s => new Option(s.name, s.id)));
    bind(); navigate(); state.hidden = true; $('dashboard').hidden = false; $('new-booking').disabled = false;
  } catch {
    state.replaceChildren('The booking desk could not load. Check the JSON feed and try again. ');
    const retry = el('button','btn desk-secondary','Retry'); retry.addEventListener('click', load, { once: true }); state.append(retry);
  }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', load, { once:true });
else load();

