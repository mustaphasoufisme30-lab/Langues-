import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateLessonXp,
  calculateMasteryPercent,
  checkWordOrderAnswer,
  diffDaysISO,
  formatBytes,
  gradeDictation,
  updateStreakAndXp,
} from './progress';
import type { UserProfile } from '../types';

const mockProfile: UserProfile = {
  id: 'local',
  displayName: 'Test',
  activeLang: 'fr',
  dailyGoalXp: 60,
  todayXp: 20,
  todayDate: '2026-12-20',
  xp: 100,
  streak: 3,
  longestStreak: 3,
  lastActiveDate: '2026-12-20',
  speechRate: 1.0,
  dir: 'ltr',
  theme: 'light',
  autoPlayAudio: false,
};

test('updateStreakAndXp increments streak on consecutive day and resets after gap', () => {
  const sameDay = updateStreakAndXp(mockProfile, 15, '2026-12-20');
  assert.equal(sameDay.streak, 3);
  assert.equal(sameDay.todayXp, 35);
  assert.equal(sameDay.xp, 115);

  const nextDay = updateStreakAndXp(mockProfile, 25, '2026-12-21');
  assert.equal(nextDay.streak, 4);
  assert.equal(nextDay.longestStreak, 4);
  assert.equal(nextDay.todayXp, 25);

  const broken = updateStreakAndXp(mockProfile, 10, '2026-12-25');
  assert.equal(broken.streak, 1);
  assert.equal(broken.longestStreak, 3);
});

test('calculateLessonXp rewards perfect score and stays >= 10', () => {
  assert.equal(calculateLessonXp(100, 0), 45);
  assert.equal(calculateLessonXp(40, 8), 15);
  assert.equal(diffDaysISO('2026-12-20', '2026-12-23'), 3);
});

test('calculateMasteryPercent computes bounded progress across 26 chapters', () => {
  const mastery = calculateMasteryPercent(26, [
    { completed: true, bestScore: 100 },
    { completed: true, bestScore: 80 },
  ]);
  assert.equal(mastery, 7);
});

test('checkWordOrderAnswer ignores punctuation and casing', () => {
  assert.equal(
    checkWordOrderAnswer(['bonjour', 'je', 'm’appelle', 'claire'], [
      'Bonjour',
      'je',
      'm’appelle',
      'Claire',
    ]),
    true
  );
  assert.equal(checkWordOrderAnswer(['je', 'bonjour'], ['Bonjour', 'je']), false);
});

test('gradeDictation detects exact match, near miss, and wrong answer', () => {
  assert.equal(gradeDictation('Bonjour!', 'Bonjour').isCorrect, true);
  assert.equal(gradeDictation('bonjou', 'Bonjour').isNearMiss, true);
  assert.equal(gradeDictation('merci', 'Bonjour').isCorrect, false);
  assert.equal(gradeDictation('merci', 'Bonjour').isNearMiss, false);
  assert.equal(formatBytes(1_572_864), '1,50 Mo');
});
