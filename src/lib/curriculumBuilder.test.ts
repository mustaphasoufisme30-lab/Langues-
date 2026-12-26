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
  assert.ok(cards[0].translationAr && /[\u0600-\u06FF]/.test(cards[0].translationAr));
  assert.ok(cards[0].exampleTranslationAr && /[\u0600-\u06FF]/.test(cards[0].exampleTranslationAr));
});

test('All 104 chapters (FR, EN, ES, DE × A–Z) have complete Arabic translations across courses & exercises', () => {
  const hasArabic = (s: string | undefined): boolean =>
    typeof s === 'string' && /[\u0600-\u06FF]/.test(s);
  const langs: LanguageCode[] = ['fr', 'en', 'es', 'de'];

  for (const lang of langs) {
    const chapters = buildAllChaptersForLanguage(lang);
    for (const ch of chapters) {
      assert.ok(hasArabic(ch.titleAr), `${ch.id}: missing titleAr`);
      assert.ok(hasArabic(ch.subtitleAr), `${ch.id}: missing subtitleAr`);
      if (ch.alphabetNote) {
        assert.ok(hasArabic(ch.alphabetNote.tipAr), `${ch.id}: missing alphabetNote.tipAr`);
      }
      assert.ok(hasArabic(ch.grammar.titleAr), `${ch.id}: missing grammar.titleAr`);
      assert.ok(hasArabic(ch.grammar.summaryAr), `${ch.id}: missing grammar.summaryAr`);
      for (const [i, ex] of ch.grammar.examples.entries()) {
        assert.ok(hasArabic(ex.translationAr), `${ch.id}: missing grammar.examples[${i}].translationAr`);
      }
      for (const [i, v] of ch.vocab.entries()) {
        assert.ok(hasArabic(v.translationAr), `${ch.id}: missing vocab[${i}].translationAr`);
        assert.ok(hasArabic(v.exampleTranslationAr), `${ch.id}: missing vocab[${i}].exampleTranslationAr`);
      }
      for (const [i, d] of ch.dialogue.entries()) {
        assert.ok(hasArabic(d.translationAr), `${ch.id}: missing dialogue[${i}].translationAr`);
      }
      for (const ex of ch.exercises) {
        assert.ok(hasArabic(ex.promptAr), `${ex.id}: missing promptAr`);
        assert.ok(hasArabic(ex.explanationAr), `${ex.id}: missing explanationAr`);
        if (ex.type === 'mcq') {
          assert.ok(Array.isArray(ex.optionsAr), `${ex.id}: missing optionsAr`);
          assert.equal(ex.optionsAr.length, ex.options.length, `${ex.id}: optionsAr length mismatch`);
          for (const [i, o] of ex.optionsAr.entries()) {
            assert.ok(hasArabic(o), `${ex.id}: optionsAr[${i}] missing Arabic`);
          }
          // Verify shuffled MCQ Arabic option stays aligned with primary vocab item
          assert.equal(
            ex.optionsAr[ex.correctIndex],
            ch.vocab[0].translationAr,
            `${ex.id}: optionsAr[correctIndex] must match vocab[0].translationAr`
          );
          assert.equal(
            ex.options[ex.correctIndex],
            ch.vocab[0].translation,
            `${ex.id}: options[correctIndex] must match vocab[0].translation`
          );
        } else if (ex.type === 'word_order') {
          assert.ok(hasArabic(ex.translationHintAr), `${ex.id}: missing translationHintAr`);
        } else if (ex.type === 'dictation') {
          assert.ok(hasArabic(ex.translationHintAr), `${ex.id}: missing translationHintAr`);
        } else if (ex.type === 'matching') {
          for (const [i, pair] of ex.pairs.entries()) {
            assert.ok(hasArabic(pair.rightAr), `${ex.id}: pairs[${i}].rightAr missing Arabic`);
          }
        } else if (ex.type === 'true_false') {
          assert.ok(hasArabic(ex.statementAr), `${ex.id}: missing statementAr`);
        }
      }
    }
  }
});
