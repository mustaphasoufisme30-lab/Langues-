import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSM2,
  countMasteredCards,
  formatIntervalLabel,
  isCardDue,
  previewIntervals,
} from './sm2';

const baseCard = {
  easeFactor: 2.5,
  interval: 0,
  repetitions: 0,
  lapses: 0,
};

test('SM-2 resets interval and increments lapses on low recall (quality 1)', () => {
  const now = 1_700_000_000_000;
  const res = computeSM2(
    { easeFactor: 2.5, interval: 10, repetitions: 3, lapses: 0 },
    1,
    now
  );
  assert.equal(res.repetitions, 0);
  assert.equal(res.interval, 0);
  assert.equal(res.lapses, 1);
  assert.equal(res.dueDate, now + 10 * 60_000);
  assert.equal(res.easeFactor, 2.3);
});

test('SM-2 progresses smoothly across repeated good reviews', () => {
  const now = 1_700_000_000_000;
  const first = computeSM2(baseCard, 4, now);
  assert.equal(first.interval, 1);
  assert.equal(first.repetitions, 1);

  const second = computeSM2(first, 4, now);
  assert.equal(second.interval, 6);
  assert.equal(second.repetitions, 2);

  const third = computeSM2(second, 4, now);
  assert.ok(third.interval >= 14);
  assert.equal(third.repetitions, 3);
});

test('SM-2 ease factor never drops below 1.3', () => {
  const res = computeSM2(
    { easeFactor: 1.35, interval: 1, repetitions: 1, lapses: 4 },
    1,
    0
  );
  assert.equal(res.easeFactor, 1.3);
});

test('previewIntervals and formatIntervalLabel return readable French durations', () => {
  const labels = previewIntervals(baseCard, 0);
  assert.equal(labels[1], '10 min');
  assert.equal(labels[4], '1 jour');
  assert.equal(labels[5], '4 jours');
  assert.equal(formatIntervalLabel(60), '2 mois');
});

test('isCardDue and countMasteredCards compute accurately', () => {
  const now = 1_000_000;
  assert.equal(isCardDue({ dueDate: now - 10 }, now), true);
  assert.equal(isCardDue({ dueDate: now + 10 }, now), false);
  assert.equal(
    countMasteredCards([
      { repetitions: 2, interval: 6 },
      { repetitions: 1, interval: 1 },
      { repetitions: 3, interval: 12 },
    ]),
    2
  );
});
