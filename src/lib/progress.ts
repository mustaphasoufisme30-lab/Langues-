import type { Chapter, ChapterProgress, CEFRPhase, UserProfile } from '../types';

export function getTodayISO(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function diffDaysISO(earlier: string, later: string): number {
  const a = Date.parse(`${earlier}T00:00:00Z`);
  const b = Date.parse(`${later}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

export function updateStreakAndXp(
  profile: UserProfile,
  earnedXp: number,
  todayISO: string = getTodayISO()
): UserProfile {
  const safeXp = Math.max(0, Math.round(earnedXp));
  const isSameDay = profile.todayDate === todayISO;
  const todayXp = isSameDay ? profile.todayXp + safeXp : safeXp;

  let streak = profile.streak;
  if (!profile.lastActiveDate) {
    streak = 1;
  } else {
    const gap = diffDaysISO(profile.lastActiveDate, todayISO);
    if (gap === 0) {
      streak = Math.max(1, streak);
    } else if (gap === 1) {
      streak = streak + 1;
    } else if (gap > 1) {
      streak = 1;
    }
  }

  return {
    ...profile,
    xp: profile.xp + safeXp,
    todayXp,
    todayDate: todayISO,
    streak,
    longestStreak: Math.max(profile.longestStreak, streak),
    lastActiveDate: todayISO,
  };
}

export function calculateLessonXp(scorePercent: number, mistakeCount: number): number {
  const base = 25;
  const bonus = scorePercent >= 100 ? 20 : scorePercent >= 80 ? 12 : scorePercent >= 60 ? 6 : 0;
  const penalty = Math.min(10, mistakeCount * 2);
  return Math.max(10, base + bonus - penalty);
}

export function calculateMasteryPercent(
  totalChapters: number,
  progressList: Pick<ChapterProgress, 'completed' | 'bestScore'>[]
): number {
  if (totalChapters <= 0) return 0;
  const sum = progressList.reduce((acc, p) => acc + (p.completed ? Math.max(50, p.bestScore) : p.bestScore * 0.5), 0);
  return Math.min(100, Math.round(sum / totalChapters));
}

export function summarizeByPhase(
  chapters: Pick<Chapter, 'letter' | 'phase'>[],
  progressMap: Map<string, ChapterProgress>,
  lang: string
): { phase: CEFRPhase; total: number; completed: number; percent: number }[] {
  const phases: CEFRPhase[] = ['A1', 'A2', 'B1', 'B2', 'C1/C2'];
  return phases.map((phase) => {
    const items = chapters.filter((c) => c.phase === phase);
    const completed = items.filter((c) => progressMap.get(`${lang}:${c.letter}`)?.completed).length;
    const percent = items.length ? Math.round((completed / items.length) * 100) : 0;
    return { phase, total: items.length, completed, percent };
  });
}

export function normalizeTextForGrading(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[.,!?;:«»"'„“¡¿]/g, '')
    .replace(/\s+/g, ' ');
}

export function checkWordOrderAnswer(selectedTokens: string[], expectedTokens: string[]): boolean {
  return (
    normalizeTextForGrading(selectedTokens.join(' ')) ===
    normalizeTextForGrading(expectedTokens.join(' '))
  );
}

export function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const prev = new Array<number>(n + 1);
  const curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= n; j++) prev[j] = curr[j];
  }
  return prev[n];
}

export interface DictationGrade {
  isCorrect: boolean;
  isNearMiss: boolean;
  normalizedUser: string;
  normalizedExpected: string;
}

export function gradeDictation(userInput: string, expectedAnswer: string): DictationGrade {
  const normalizedUser = normalizeTextForGrading(userInput);
  const normalizedExpected = normalizeTextForGrading(expectedAnswer);
  if (!normalizedUser) {
    return { isCorrect: false, isNearMiss: false, normalizedUser, normalizedExpected };
  }
  if (normalizedUser === normalizedExpected) {
    return { isCorrect: true, isNearMiss: false, normalizedUser, normalizedExpected };
  }
  const dist = levenshteinDistance(normalizedUser, normalizedExpected);
  // Accept minor 1-character typo on longer phrases as near-miss (or strict false with helpful tip)
  const isNearMiss = normalizedExpected.length >= 6 && dist <= 1;
  return {
    isCorrect: false,
    isNearMiss,
    normalizedUser,
    normalizedExpected,
  };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2).replace('.', ',')} Mo`;
}
