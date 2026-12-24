import type { SRSCard } from '../types';

export type SM2Quality = 1 | 3 | 4 | 5;

export interface SM2Result {
  easeFactor: number;
  interval: number;
  repetitions: number;
  dueDate: number;
  lapses: number;
  lastReviewed: number;
}

const MS_PER_DAY = 86_400_000;
const MS_PER_MIN = 60_000;

/**
 * Algorithme SM-2 adapté pour la répétition espacée 100 % locale.
 * Notes UI :
 *  - 1 : À revoir (réinitialisation, prochaine revue dans 10 min)
 *  - 3 : Difficile
 *  - 4 : Bien
 *  - 5 : Facile
 */
export function computeSM2(
  card: Pick<SRSCard, 'easeFactor' | 'interval' | 'repetitions' | 'lapses'>,
  quality: SM2Quality,
  now: number = Date.now()
): SM2Result {
  let { easeFactor, interval, repetitions, lapses } = card;

  if (quality < 3) {
    repetitions = 0;
    interval = 0;
    lapses += 1;
    easeFactor = Math.max(1.3, Number((easeFactor - 0.2).toFixed(2)));
    return {
      easeFactor,
      interval,
      repetitions,
      lapses,
      lastReviewed: now,
      dueDate: now + 10 * MS_PER_MIN,
    };
  }

  if (repetitions === 0) {
    interval = quality === 5 ? 4 : quality === 4 ? 1 : 1;
  } else if (repetitions === 1) {
    interval = quality === 5 ? 8 : quality === 4 ? 6 : 3;
  } else {
    const modifier = quality === 5 ? 1.3 : quality === 3 ? 0.85 : 1;
    interval = Math.max(1, Math.round(interval * easeFactor * modifier));
  }

  repetitions += 1;

  // Standard SM-2 ease factor update
  const efDelta = 0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02);
  easeFactor = Math.max(1.3, Number((easeFactor + efDelta).toFixed(2)));

  return {
    easeFactor,
    interval,
    repetitions,
    lapses,
    lastReviewed: now,
    dueDate: now + interval * MS_PER_DAY,
  };
}

export function formatIntervalLabel(days: number): string {
  if (days <= 0) return '10 min';
  if (days === 1) return '1 jour';
  if (days < 30) return `${days} jours`;
  const months = Math.round(days / 30);
  if (months < 12) return `${months} mois`;
  const years = (days / 365).toFixed(1).replace('.0', '');
  return `${years} an${Number(years) > 1 ? 's' : ''}`;
}

export function previewIntervals(
  card: Pick<SRSCard, 'easeFactor' | 'interval' | 'repetitions' | 'lapses'>,
  now: number = Date.now()
): Record<SM2Quality, string> {
  return {
    1: formatIntervalLabel(computeSM2(card, 1, now).interval),
    3: formatIntervalLabel(computeSM2(card, 3, now).interval),
    4: formatIntervalLabel(computeSM2(card, 4, now).interval),
    5: formatIntervalLabel(computeSM2(card, 5, now).interval),
  };
}

export function isCardDue(card: Pick<SRSCard, 'dueDate'>, now: number = Date.now()): boolean {
  return card.dueDate <= now;
}

export function countMasteredCards(cards: Pick<SRSCard, 'repetitions' | 'interval'>[]): number {
  return cards.filter((c) => c.repetitions >= 2 && c.interval >= 3).length;
}
