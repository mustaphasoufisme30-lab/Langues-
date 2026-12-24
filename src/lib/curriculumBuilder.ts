import { LANGUAGE_META } from '../data/languages/meta';
import type { ChapterSeed } from '../data/languages/types';
import { FR_SEEDS } from '../data/languages/fr';
import { EN_SEEDS } from '../data/languages/en';
import { ES_SEEDS } from '../data/languages/es';
import { DE_SEEDS } from '../data/languages/de';
import type {
  Chapter,
  Exercise,
  LanguageCode,
  SRSCard,
} from '../types';

export function getBandForLetter(
  letter: string
): Chapter['band'] {
  if (letter === 'A') return 'Fondations';
  if (letter <= 'M') return 'Quotidien & Structures';
  return 'Maîtrise & Nuances';
}

function deterministicShuffle<T>(items: T[], seedStr: string): T[] {
  const arr = [...items];
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  for (let i = arr.length - 1; i > 0; i--) {
    hash = (hash * 1664525 + 1013904223) >>> 0;
    const j = hash % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function tokenizeSentence(sentence: string): string[] {
  return sentence
    .replace(/[.!?¡¿]/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

export function buildChaptersFromSeeds(
  lang: LanguageCode,
  seeds: ChapterSeed[]
): Chapter[] {
  const meta = LANGUAGE_META[lang];
  return seeds.map((seed, order) => {
    const id = `${lang}:${seed.letter}`;
    const vocab = seed.vocab.map((item, idx) => ({
      ...item,
      id: `${seed.letter.toLowerCase()}-${idx + 1}`,
    }));

    // 1. QCM on primary vocabulary item
    const primary = vocab[0];
    const distractorPool = vocab.slice(1).map((v) => v.translation);
    const mcqOptionsRaw = [primary.translation, ...distractorPool.slice(0, 3)];
    const mcqOptions = deterministicShuffle(mcqOptionsRaw, `${id}:mcq`);
    const correctIndex = mcqOptions.indexOf(primary.translation);

    // 2. Word order sentence reconstruction
    const correctOrder = tokenizeSentence(seed.sentenceBuild.targetSentence);
    const woTokens = deterministicShuffle(
      [...correctOrder, ...seed.sentenceBuild.distractors],
      `${id}:wo`
    );

    // 3. Local audio dictation
    const dictationItem = vocab[Math.min(1, vocab.length - 1)];

    // 4. Matching pairs
    const matchingPairs = vocab.slice(0, 4).map((v) => ({
      left: v.term,
      right: v.translation,
    }));

    // 5. True / False with grammatical explanation
    const exercises: Exercise[] = [
      {
        id: `${id}:ex1`,
        type: 'mcq',
        prompt: `Que signifie « ${primary.term} » ?`,
        audioText: primary.term,
        options: mcqOptions,
        correctIndex,
        explanation: `« ${primary.term} » (${primary.phonetic}) signifie « ${primary.translation} ». Exemple : ${primary.example}`,
      },
      {
        id: `${id}:ex2`,
        type: 'word_order',
        prompt: seed.sentenceBuild.prompt,
        audioText: seed.sentenceBuild.targetSentence,
        tokens: woTokens,
        correctOrder,
        translationHint: seed.sentenceBuild.translation,
        explanation: seed.sentenceBuild.explanation,
      },
      {
        id: `${id}:ex3`,
        type: 'dictation',
        prompt: 'Écoutez puis écrivez exactement le mot ou l’expression entendue.',
        audioText: dictationItem.term,
        phoneticHint: dictationItem.phonetic,
        expectedAnswer: dictationItem.term,
        translationHint: dictationItem.translation,
        specialChars: meta.specialChars,
        explanation: `Forme correcte : « ${dictationItem.term} » (${dictationItem.phonetic}) — ${dictationItem.translation}.`,
      },
      {
        id: `${id}:ex4`,
        type: 'matching',
        prompt: 'Associez chaque expression à sa traduction.',
        pairs: matchingPairs,
        explanation: `Astuce : relisez les paires à voix haute pour ancrer la mémoire auditive du chapitre ${seed.letter}.`,
      },
      {
        id: `${id}:ex5`,
        type: 'true_false',
        prompt: 'Vrai ou faux ?',
        statement: seed.trueFalse.statement,
        isTrue: seed.trueFalse.isTrue,
        explanation: seed.trueFalse.explanation,
      },
    ];

    return {
      id,
      lang,
      letter: seed.letter,
      order,
      phase: seed.phase,
      band: getBandForLetter(seed.letter),
      title: seed.title,
      subtitle: seed.subtitle,
      estimatedMinutes: seed.estimatedMinutes,
      alphabetNote: seed.alphabetNote,
      grammar: seed.grammar,
      vocab,
      dialogue: seed.dialogue,
      exercises,
    };
  });
}

export function getSeedsForLanguage(lang: LanguageCode): ChapterSeed[] {
  switch (lang) {
    case 'fr':
      return FR_SEEDS;
    case 'en':
      return EN_SEEDS;
    case 'es':
      return ES_SEEDS;
    case 'de':
      return DE_SEEDS;
  }
}

export function buildAllChaptersForLanguage(lang: LanguageCode): Chapter[] {
  return buildChaptersFromSeeds(lang, getSeedsForLanguage(lang));
}

export function buildSRSCardsForChapter(
  chapter: Chapter,
  now: number = Date.now(),
  dueOffsetMs: number = 0
): SRSCard[] {
  return chapter.vocab.map((v, index) => ({
    id: `${chapter.lang}:${chapter.letter}:${v.id}`,
    lang: chapter.lang,
    letter: chapter.letter,
    term: v.term,
    translation: v.translation,
    phonetic: v.phonetic,
    example: v.example,
    exampleTranslation: v.exampleTranslation,
    easeFactor: 2.5,
    interval: 0,
    repetitions: 0,
    dueDate: now + dueOffsetMs + index * 1000,
    lastReviewed: null,
    lapses: 0,
  }));
}
