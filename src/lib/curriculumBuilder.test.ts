import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAllChaptersForLanguage,
  buildSRSCardsForChapter,
  getBandForLetter,
} from './curriculumBuilder';
import type { LanguageCode } from '../types';

test('Every language has complete A–Z curriculum (26 chapters) with all 5 exercise types', () => {
  const langs: LanguageCode[] = ['fr', 'en', 'es', 'de'];
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  const expectedTypes = new Set([
    'mcq',
    'word_order',
    'dictation',
    'matching',
    'true_false',
  ]);

  for (const lang of langs) {
    const chapters = buildAllChaptersForLanguage(lang);
    assert.equal(chapters.length, 26, `${lang} must have 26 chapters`);
    assert.deepEqual(
      chapters.map((c) => c.letter),
      alphabet,
      `${lang} chapters must cover A through Z in order`
    );

    for (const ch of chapters) {
      assert.ok(ch.vocab.length >= 4, `${ch.id} needs >= 4 vocab entries`);
      assert.ok(ch.dialogue.length >= 4, `${ch.id} needs >= 4 dialogue lines`);
      assert.equal(ch.exercises.length, 5, `${ch.id} needs 5 exercises`);
      const types = new Set(ch.exercises.map((e) => e.type));
      assert.deepEqual(types, expectedTypes, `${ch.id} must include all 5 exercise types`);
    }
  }
});

test('getBandForLetter matches A / B-M / N-Z curriculum structure', () => {
  assert.equal(getBandForLetter('A'), 'Fondations');
  assert.equal(getBandForLetter('B'), 'Quotidien & Structures');
  assert.equal(getBandForLetter('M'), 'Quotidien & Structures');
  assert.equal(getBandForLetter('N'), 'Maîtrise & Nuances');
  assert.equal(getBandForLetter('Z'), 'Maîtrise & Nuances');
});

test('buildSRSCardsForChapter produces valid SM-2 defaults', () => {
  const [chapterA] = buildAllChaptersForLanguage('es');
  const cards = buildSRSCardsForChapter(chapterA, 1000, 0);
  assert.equal(cards.length, chapterA.vocab.length);
  assert.equal(cards[0].easeFactor, 2.5);
  assert.equal(cards[0].repetitions, 0);
  assert.equal(cards[0].lang, 'es');
});
