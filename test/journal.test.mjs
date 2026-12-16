import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bufferedEstimate, moveDay, plan, summarize, validDay } from '../lib/journal.mjs';

const profile = { age: 48, sex: 'female', height: 162, weight: 72, goal: 66, activity: 1.55 };

test('meal estimates use the upper end and add one deterministic buffer', () => {
  assert.equal(bufferedEstimate({ name: 'Dal', low: 310, high: 450.25 }).kcal, 511);
  assert.equal(bufferedEstimate({ name: 'Dal', low: 300, high: 450 }).kcal, 550);
  assert.throws(() => bufferedEstimate({ name: 'Dal', low: 600, high: 400 }));
  assert.throws(() => bufferedEstimate({ name: 'Dal', low: null, high: 400 }));
});

test('automatic targets are withheld when a profile needs individual guidance', () => {
  assert.equal(plan(profile).target, 1725);
  assert.ok(plan(profile).to >= plan(profile).from);
  for (const fields of [{ age: 19 }, { age: 65 }, { review: true }, { health: 'Diabetes' }, { goal: 43 }, { sex: 'skip' }]) {
    assert.equal(plan({ ...profile, ...fields }).target, undefined);
  }
});

test('weekly averages exclude days with no meals and retain logged zeroes', () => {
  const meals = [{ day: '2026-12-14', kcal: 600, kind: 'Lunch' }, { day: '2026-12-14', kcal: 400, kind: 'Dinner' }, { day: '2026-12-16', kcal: 0, kind: 'Snack' }];
  const result = summarize(meals, [], '2026-12-12', '2026-12-17');
  assert.equal(result.daysLogged, 2);
  assert.equal(result.averageKcalOnLoggedDays, 500);
  assert.equal(result.caloriesByDay['2026-12-15'], undefined);
  assert.equal(result.caloriesByDay['2026-12-16'], 0);
});

test('date helpers handle year boundaries and reject invalid dates', () => {
  assert.equal(moveDay('2026-12-31', 1), '2027-01-01');
  assert.equal(validDay('2026-02-29'), false);
  assert.equal(validDay('2028-02-29'), true);
  assert.equal(validDay('2026-12-17T00:00:00Z'), false);
});
