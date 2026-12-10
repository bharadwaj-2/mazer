import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { filterBookings, nextStatus, pickupFirst, recentFirst, shiftDay, validDay, validateFeed, volume } from '../src/assets/desk/model.js';

const data = JSON.parse(await readFile(new URL('../src/assets/desk/data.json', import.meta.url), 'utf8'));

test('the sample feed has valid, unique tickets and date-only fields', () => {
  assert.equal(validateFeed(data), data);
  assert.equal(validDay('2026-02-30'), false);
  assert.equal(validDay('2028-02-29'), true);
  assert.equal(shiftDay('2026-01-01', -1), '2025-12-31');
});

test('the overview reconciles with the supplied counter snapshot', () => {
  const today = data.bookings.filter(b => b.bookedOn === data.snapshotDate);
  assert.equal(today.length, 7);
  assert.equal(data.bookings.filter(b => b.status === 'ready').length, 12);
  const rates = Object.fromEntries(data.services.map(s => [s.id, s.rate]));
  assert.equal(today.reduce((n,b) => n + b.items * rates[b.service], 0), 1835);
  assert.deepEqual(volume(data.bookings, data.snapshotDate).map(d => d.count), [5,7,6,8,5,9,7]);
});

test('zero activity and filters keep the chart and empty queues usable', () => {
  assert.deepEqual(volume([], data.snapshotDate).map(d => d.count), Array(7).fill(0));
  const b = data.bookings[0];
  assert.deepEqual(filterBookings([b], '  ' + b.customer.toUpperCase() + '  ', b.status), [b]);
  assert.deepEqual(filterBookings([b], b.id, 'ready'), []);
  assert.deepEqual(validateFeed({ ...data, bookings: [] }).bookings, []);
});

test('duplicate IDs, invalid pickup dates and unknown services are rejected', () => {
  const b = data.bookings[0];
  for (const bookings of [[b,b], [{...b,pickupOn:'2026-01-01'}], [{...b,service:'absent'}], [{...b,status:'toString'}]]) {
    assert.throws(() => validateFeed({...data,bookings}), /Invalid booking feed/);
  }
});

test('ready tickets sort by pickup and newer ticket numbers win intake ties', () => {
  const list = [...data.bookings].sort(recentFirst);
  assert.equal(list[0].id, 'SL-1117');
  const pickups = list.filter(b => b.status === 'ready').sort(pickupFirst);
  assert.ok(pickups.every((b,i) => !i || b.pickupOn >= pickups[i-1].pickupOn));
  assert.deepEqual([nextStatus.received, nextStatus.processing, nextStatus.ready, nextStatus.collected],
    ['processing','ready','collected',undefined]);
});

