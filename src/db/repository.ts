import { db } from './database';
import { SW_PACK_CACHE_NAME } from '../constants/version';
import { LANGUAGE_LIST, LANGUAGE_META } from '../data/languages/meta';
import {
  buildAllChaptersForLanguage,
  buildSRSCardsForChapter,
} from '../lib/curriculumBuilder';
import {
  calculateLessonXp,
  getTodayISO,
  updateStreakAndXp,
} from '../lib/progress';
import { computeSM2, type SM2Quality } from '../lib/sm2';
import type {
  Chapter,
  ChapterProgress,
  LanguageCode,
  LanguagePackRecord,
  MistakeRecord,
  SRSCard,
  SyncQueueItem,
  UserProfile,
} from '../types';

export const DEFAULT_PROFILE = (): UserProfile => ({
  id: 'local',
  displayName: 'Voyageur',
  activeLang: 'fr',
  dailyGoalXp: 60,
  todayXp: 0,
  todayDate: getTodayISO(),
  xp: 120,
  streak: 3,
  longestStreak: 5,
  lastActiveDate: getTodayISO(),
  speechRate: 1.0,
  dir: 'ltr',
  theme:
    typeof window !== 'undefined' &&
    document.documentElement.classList.contains('dark')
      ? 'dark'
      : 'light',
  autoPlayAudio: false,
});

function estimateJsonBytes(data: unknown): number {
  try {
    return new Blob([JSON.stringify(data)]).size;
  } catch {
    return 120_000;
  }
}

async function enqueueSync(
  entityType: SyncQueueItem['entityType'],
  entityId: string,
  action: SyncQueueItem['action'],
  payload: unknown
): Promise<void> {
  await db.syncQueue.add({
    entityType,
    entityId,
    action,
    payload: JSON.stringify(payload),
    createdAt: Date.now(),
    status: 'pending',
  });
}

async function cachePackMetadata(lang: LanguageCode, chapters: Chapter[]): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    const cache = await caches.open(SW_PACK_CACHE_NAME);
    const body = JSON.stringify({ lang, updatedAt: Date.now(), chapters });
    await cache.put(
      `/offline-packs/${lang}.json`,
      new Response(body, {
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      })
    );
  } catch {
    // Graceful fallback if Cache Storage is unavailable
  }
}

async function deletePackFromCache(lang: LanguageCode): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    const cache = await caches.open(SW_PACK_CACHE_NAME);
    await cache.delete(`/offline-packs/${lang}.json`);
  } catch {
    // Ignore cache deletion error
  }
}

export async function initializeDatabase(): Promise<void> {
  const existingProfile = await db.profile.get('local');
  if (!existingProfile) {
    await db.profile.put(DEFAULT_PROFILE());
  }

  const existingPacks = await db.packs.toArray();
  const upgradedEsDeKey = 'fdl-es-de-complete-v2';
  const upgradedArabicKey = 'fdl-arabic-translations-v3';
  const alreadyUpgradedEsDe =
    typeof localStorage !== 'undefined' &&
    localStorage.getItem(upgradedEsDeKey) === '1';
  const alreadyUpgradedArabic =
    typeof localStorage !== 'undefined' &&
    localStorage.getItem(upgradedArabicKey) === '1';

  if (existingPacks.length === 0) {
    const now = Date.now();
    // Seed and install all 4 language packs (FR, EN, ES, DE) so every A→Z path is complete immediately offline
    for (const meta of LANGUAGE_LIST) {
      const chapters = buildAllChaptersForLanguage(meta.code);
      const vocabCount = chapters.reduce((acc, c) => acc + c.vocab.length, 0);
      const payloadBytes = Math.max(
        meta.estimatedSizeBytes,
        estimateJsonBytes(chapters) * 6
      );

      await db.packs.put({
        lang: meta.code,
        version: '3.0.0',
        installed: true,
        downloadedAt: now,
        sizeBytes: payloadBytes,
        chapterCount: chapters.length,
        vocabCount,
      });

      await db.chapters.bulkPut(chapters);
      // Seed starter SRS cards from chapters A & B so Review tab is immediately alive for all 4 languages
      const starterCards = [
        ...buildSRSCardsForChapter(chapters[0], now - 3_600_000, -1800_000),
        ...buildSRSCardsForChapter(chapters[1], now - 3_600_000, -900_000),
      ];
      await db.srsCards.bulkPut(starterCards);
      await cachePackMetadata(meta.code, chapters);
    }

    // Seed 2 starter completed progress markers for FR A & EN A so Home mastery feels real and inviting
    await db.progress.put({
      key: 'fr:A',
      lang: 'fr',
      letter: 'A',
      completed: true,
      bestScore: 100,
      attempts: 1,
      completedAt: now - 86_400_000,
    });
    await db.progress.put({
      key: 'en:A',
      lang: 'en',
      letter: 'A',
      completed: true,
      bestScore: 80,
      attempts: 1,
      completedAt: now - 86_400_000,
    });

    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(upgradedEsDeKey, '1');
      localStorage.setItem(upgradedArabicKey, '1');
    }
  } else if (!alreadyUpgradedEsDe || !alreadyUpgradedArabic) {
    // Idempotent upgrade for existing browsers: refresh all 4 language packs with Arabic+French translations
    // while preserving user progress, XP, streak, mistakes, and SM-2 card scheduling.
    const now = Date.now();
    const existingCardsMap = new Map(
      (await db.srsCards.toArray()).map((c) => [c.id, c])
    );

    for (const meta of LANGUAGE_LIST) {
      const lang = meta.code;
      const chapters = buildAllChaptersForLanguage(lang);
      const vocabCount = chapters.reduce((acc, c) => acc + c.vocab.length, 0);
      const payloadBytes = Math.max(
        meta.estimatedSizeBytes,
        estimateJsonBytes(chapters) * 6
      );

      await db.chapters.bulkPut(chapters);

      // Enrich existing SRS cards with Arabic fields without altering SM-2 intervals or dueDate
      const cardsToUpdate: SRSCard[] = [];
      for (const ch of chapters) {
        for (const v of ch.vocab) {
          const cardId = `${lang}:${ch.letter}:${v.id}`;
          const existing = existingCardsMap.get(cardId);
          if (existing && (v.translationAr || v.exampleTranslationAr)) {
            cardsToUpdate.push({
              ...existing,
              translationAr: v.translationAr ?? existing.translationAr,
              exampleTranslationAr:
                v.exampleTranslationAr ?? existing.exampleTranslationAr,
            });
          }
        }
      }
      if (cardsToUpdate.length > 0) {
        await db.srsCards.bulkPut(cardsToUpdate);
      }

      const langCardCount = await db.srsCards.where('lang').equals(lang).count();
      if (langCardCount === 0) {
        const starterCards = [
          ...buildSRSCardsForChapter(chapters[0], now - 600_000, -300_000),
          ...buildSRSCardsForChapter(chapters[1], now - 600_000, -100_000),
        ];
        await db.srsCards.bulkPut(starterCards);
      }

      await cachePackMetadata(lang, chapters);
      await db.packs.put({
        lang,
        version: '3.0.0',
        installed: true,
        downloadedAt: now,
        sizeBytes: payloadBytes,
        chapterCount: chapters.length,
        vocabCount,
      });
    }

    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(upgradedEsDeKey, '1');
      localStorage.setItem(upgradedArabicKey, '1');
    }
  }
}

export async function loadAppSnapshot() {
  const [profile, packs, chapters, progress, srsCards, mistakes, syncQueue] =
    await Promise.all([
      db.profile.get('local'),
      db.packs.toArray(),
      db.chapters.toArray(),
      db.progress.toArray(),
      db.srsCards.toArray(),
      db.mistakes.orderBy('timestamp').reverse().limit(100).toArray(),
      db.syncQueue.orderBy('createdAt').reverse().limit(50).toArray(),
    ]);

  return {
    profile: profile ?? DEFAULT_PROFILE(),
    packs,
    chapters,
    progress,
    srsCards,
    mistakes,
    syncQueue,
  };
}

export async function downloadLanguagePack(
  lang: LanguageCode,
  onProgress?: (percent: number) => void
): Promise<LanguagePackRecord> {
  const chapters = buildAllChaptersForLanguage(lang);
  const meta = LANGUAGE_META[lang];
  const chunkSize = 6;
  const total = chapters.length;

  onProgress?.(8);
  await new Promise((r) => setTimeout(r, 90));

  for (let i = 0; i < total; i += chunkSize) {
    const slice = chapters.slice(i, i + chunkSize);
    await db.chapters.bulkPut(slice);
    const pct = Math.min(82, Math.round(((i + slice.length) / total) * 82));
    onProgress?.(pct);
    await new Promise((r) => setTimeout(r, 95));
  }

  // Seed due SRS cards for chapters A and B if none exist for this language
  const existingCards = await db.srsCards.where('lang').equals(lang).count();
  if (existingCards === 0) {
    const now = Date.now();
    const cards = [
      ...buildSRSCardsForChapter(chapters[0], now - 600_000, -300_000),
      ...buildSRSCardsForChapter(chapters[1], now - 600_000, -100_000),
    ];
    await db.srsCards.bulkPut(cards);
  }

  onProgress?.(92);
  await cachePackMetadata(lang, chapters);

  const vocabCount = chapters.reduce((acc, c) => acc + c.vocab.length, 0);
  const record: LanguagePackRecord = {
    lang,
    version: '2.0.0',
    installed: true,
    downloadedAt: Date.now(),
    sizeBytes: Math.max(meta.estimatedSizeBytes, estimateJsonBytes(chapters) * 6),
    chapterCount: chapters.length,
    vocabCount,
  };

  await db.packs.put(record);
  await enqueueSync('pack', lang, 'upsert', { lang, installed: true });
  onProgress?.(100);
  return record;
}

export async function removeLanguagePack(lang: LanguageCode): Promise<void> {
  await db.chapters.where('lang').equals(lang).delete();
  await deletePackFromCache(lang);

  const existing = await db.packs.get(lang);
  if (existing) {
    await db.packs.put({
      ...existing,
      installed: false,
      downloadedAt: null,
    });
  }
  await enqueueSync('pack', lang, 'delete', { lang, installed: false });
}

export async function updateProfile(
  patch: Partial<Omit<UserProfile, 'id'>>
): Promise<UserProfile> {
  const current = (await db.profile.get('local')) ?? DEFAULT_PROFILE();
  const next: UserProfile = { ...current, ...patch, id: 'local' };
  await db.profile.put(next);
  await enqueueSync('profile', 'local', 'upsert', patch);
  return next;
}

export async function completeChapterSession(params: {
  chapter: Chapter;
  scorePercent: number;
  mistakes: Omit<MistakeRecord, 'id' | 'timestamp'>[];
}): Promise<{
  progress: ChapterProgress;
  profile: UserProfile;
  earnedXp: number;
}> {
  const { chapter, scorePercent, mistakes } = params;
  const now = Date.now();
  const key = `${chapter.lang}:${chapter.letter}`;

  const existing = await db.progress.get(key);
  const nextProgress: ChapterProgress = {
    key,
    lang: chapter.lang,
    letter: chapter.letter,
    completed: true,
    bestScore: Math.max(existing?.bestScore ?? 0, scorePercent),
    attempts: (existing?.attempts ?? 0) + 1,
    completedAt: now,
  };
  await db.progress.put(nextProgress);

  // Save mistakes locally for targeted review
  if (mistakes.length > 0) {
    await db.mistakes.bulkAdd(
      mistakes.map((m) => ({
        ...m,
        timestamp: now,
      }))
    );
  }

  // Ensure chapter vocab is added to SM-2 deck
  const newCards = buildSRSCardsForChapter(chapter, now, 0);
  for (const card of newCards) {
    const exists = await db.srsCards.get(card.id);
    if (!exists) {
      await db.srsCards.put(card);
    }
  }

  // Update XP and streak
  const earnedXp = calculateLessonXp(scorePercent, mistakes.length);
  const currentProfile = (await db.profile.get('local')) ?? DEFAULT_PROFILE();
  const nextProfile = updateStreakAndXp(currentProfile, earnedXp);
  await db.profile.put(nextProfile);

  await enqueueSync('progress', key, 'upsert', {
    key,
    bestScore: nextProgress.bestScore,
    earnedXp,
  });

  return { progress: nextProgress, profile: nextProfile, earnedXp };
}

export async function reviewSRSCard(
  cardId: string,
  quality: SM2Quality
): Promise<{ card: SRSCard; profile: UserProfile } | null> {
  const card = await db.srsCards.get(cardId);
  if (!card) return null;

  const result = computeSM2(card, quality);
  const updated: SRSCard = { ...card, ...result };
  await db.srsCards.put(updated);

  const xpGain = quality >= 4 ? 6 : quality === 3 ? 4 : 2;
  const currentProfile = (await db.profile.get('local')) ?? DEFAULT_PROFILE();
  const nextProfile = updateStreakAndXp(currentProfile, xpGain);
  await db.profile.put(nextProfile);

  await enqueueSync('srs', cardId, 'upsert', {
    cardId,
    quality,
    interval: updated.interval,
    dueDate: updated.dueDate,
  });

  return { card: updated, profile: nextProfile };
}

export async function clearMistakeRecord(id: number): Promise<void> {
  await db.mistakes.delete(id);
}

export async function markSyncQueueSynced(): Promise<void> {
  const pending = await db.syncQueue.where('status').equals('pending').toArray();
  await Promise.all(
    pending.map((item) =>
      item.id !== undefined
        ? db.syncQueue.update(item.id, { status: 'synced' })
        : Promise.resolve()
    )
  );
}

export async function clearSyncQueue(): Promise<void> {
  await db.syncQueue.clear();
}

export async function exportLocalBackup(): Promise<string> {
  const snapshot = await loadAppSnapshot();
  return JSON.stringify(
    {
      app: 'Formation des langues',
      version: 1,
      exportedAt: new Date().toISOString(),
      ...snapshot,
    },
    null,
    2
  );
}
