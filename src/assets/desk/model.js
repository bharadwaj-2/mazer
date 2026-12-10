export const statuses = {
  received: 'Received',
  processing: 'In care',
  ready: 'Ready',
  collected: 'Collected'
};
export const nextStatus = { received: 'processing', processing: 'ready', ready: 'collected' };
export const nextAction = { received: 'Start care', processing: 'Mark ready', ready: 'Mark collected' };
const isoDay = /^\d{4}-\d{2}-\d{2}$/;
export function validDay(value) {
  if (typeof value !== 'string' || !isoDay.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
}
export function shiftDay(day, n) {
  const date = new Date(day + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + n);
  return date.toISOString().slice(0, 10);
}
export function dateLabel(day, options = { day: 'numeric', month: 'short' }) {
  return new Intl.DateTimeFormat('en-IN', { ...options, timeZone: 'UTC' }).format(new Date(day + 'T00:00:00Z'));
}
export const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
export function validBooking(b, services) {
  return b && typeof b.id === 'string' && /^SL-[1-9]\d{0,8}$/.test(b.id)
    && typeof b.customer === 'string' && b.customer.trim().length > 0 && b.customer.length <= 80
    && services.some(s => s.id === b.service) && Object.hasOwn(statuses, b.status)
    && Number.isInteger(b.items) && b.items >= 1 && b.items <= 100
    && validDay(b.bookedOn) && validDay(b.pickupOn) && b.pickupOn >= b.bookedOn
    && typeof b.notes === 'string' && b.notes.length <= 300;
}
export function validateFeed(feed) {
  if (feed?.schemaVersion !== 1 || !validDay(feed.snapshotDate) ||
      ![feed.counter, feed.city].every(v => typeof v === 'string' && v.trim()) ||
      !Array.isArray(feed.services) || !feed.services.length ||
      !feed.services.every(s => s && typeof s.id === 'string' && /^[a-z][a-z0-9-]*$/.test(s.id) &&
        typeof s.name === 'string' && s.name.trim() && Number.isFinite(s.rate) && s.rate >= 0) ||
      new Set(feed.services.map(s => s.id)).size !== feed.services.length ||
      !Array.isArray(feed.bookings) || !feed.bookings.every(b => validBooking(b, feed.services) && b.bookedOn <= feed.snapshotDate) ||
      new Set(feed.bookings.map(b => b.id)).size !== feed.bookings.length) {
    throw new Error('Invalid booking feed');
  }
  return feed;
}
export function recentFirst(a, b) {
  return b.bookedOn.localeCompare(a.bookedOn) || Number(b.id.slice(3)) - Number(a.id.slice(3));
}
export function pickupFirst(a, b) {
  return a.pickupOn.localeCompare(b.pickupOn) || recentFirst(a, b);
}
export function volume(bookings, endDate) {
  return Array.from({ length: 7 }, (_, i) => {
    const day = shiftDay(endDate, i - 6);
    return { day, count: bookings.filter(b => b.bookedOn === day).length };
  });
}
export function filterBookings(rows, query, status) {
  const term = query.trim().toLocaleLowerCase();
  return rows.filter(b => (!status || b.status === status) &&
    (b.id + ' ' + b.customer).toLocaleLowerCase().includes(term));
}

