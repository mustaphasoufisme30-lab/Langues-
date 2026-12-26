export type LanguageCode = 'fr' | 'en' | 'es' | 'de';

export type CEFRPhase = 'A1' | 'A2' | 'B1' | 'B2' | 'C1/C2';

export type ExerciseType =
  | 'mcq'
  | 'word_order'
  | 'dictation'
  | 'matching'
  | 'true_false';

export interface VocabItem {
  id: string;
  term: string;
  translation: string;
  translationAr?: string;
  phonetic: string;
  partOfSpeech: string;
  example: string;
  exampleTranslation: string;
  exampleTranslationAr?: string;
}

export interface DialogueLine {
  speaker: string;
  text: string;
  translation: string;
  translationAr?: string;
  phonetic?: string;
}

export interface GrammarPoint {
  title: string;
  titleAr?: string;
  summary: string;
  summaryAr?: string;
  pattern: string;
  examples: { target: string; translation: string; translationAr?: string }[];
}

export interface ExerciseBase {
  id: string;
  type: ExerciseType;
  prompt: string;
  promptAr?: string;
  explanation: string;
  explanationAr?: string;
  audioText?: string;
}

export interface McqExercise extends ExerciseBase {
  type: 'mcq';
  options: string[];
  optionsAr?: string[];
  correctIndex: number;
}

export interface WordOrderExercise extends ExerciseBase {
  type: 'word_order';
  tokens: string[];
  correctOrder: string[];
  translationHint: string;
  translationHintAr?: string;
}

export interface DictationExercise extends ExerciseBase {
  type: 'dictation';
  audioText: string;
  phoneticHint: string;
  expectedAnswer: string;
  translationHint: string;
  translationHintAr?: string;
  specialChars: string[];
}

export interface MatchingPair {
  left: string;
  right: string;
  rightAr?: string;
}

export interface MatchingExercise extends ExerciseBase {
  type: 'matching';
  pairs: MatchingPair[];
}

export interface TrueFalseExercise extends ExerciseBase {
  type: 'true_false';
  statement: string;
  statementAr?: string;
  isTrue: boolean;
}

export type Exercise =
  | McqExercise
  | WordOrderExercise
  | DictationExercise
  | MatchingExercise
  | TrueFalseExercise;

export interface Chapter {
  id: string; // e.g. 'fr:A'
  lang: LanguageCode;
  letter: string; // 'A' .. 'Z'
  order: number; // 0 .. 25
  phase: CEFRPhase;
  band: 'Fondations' | 'Quotidien & Structures' | 'Maîtrise & Nuances';
  title: string;
  titleAr?: string;
  subtitle: string;
  subtitleAr?: string;
  estimatedMinutes: number;
  grammar: GrammarPoint;
  alphabetNote?: {
    symbols: string[];
    tip: string;
    tipAr?: string;
  };
  vocab: VocabItem[];
  dialogue: DialogueLine[];
  exercises: Exercise[];
}

export interface LanguageMeta {
  code: LanguageCode;
  name: string;
  nativeName: string;
  shortLabel: string;
  speechLang: string;
  fallbackSpeechLangs: string[];
  accentHex: string;
  accentBgClass: string;
  accentTextClass: string;
  specialChars: string[];
  tagline: string;
  estimatedSizeLabel: string;
  estimatedSizeBytes: number;
}

export interface LanguagePackRecord {
  lang: LanguageCode;
  version: string;
  installed: boolean;
  downloadedAt: number | null;
  sizeBytes: number;
  chapterCount: number;
  vocabCount: number;
}

export interface ChapterProgress {
  key: string; // `${lang}:${letter}`
  lang: LanguageCode;
  letter: string;
  completed: boolean;
  bestScore: number; // 0..100
  attempts: number;
  completedAt: number | null;
}

export interface SRSCard {
  id: string; // `${lang}:${letter}:${vocabId}`
  lang: LanguageCode;
  letter: string;
  term: string;
  translation: string;
  translationAr?: string;
  phonetic: string;
  example: string;
  exampleTranslation: string;
  exampleTranslationAr?: string;
  easeFactor: number; // >= 1.3, default 2.5
  interval: number; // days
  repetitions: number;
  dueDate: number; // epoch ms
  lastReviewed: number | null;
  lapses: number;
}

export interface MistakeRecord {
  id?: number;
  lang: LanguageCode;
  letter: string;
  exerciseId: string;
  type: ExerciseType;
  prompt: string;
  expectedAnswer: string;
  userAnswer: string;
  explanation: string;
  timestamp: number;
}

export interface UserProfile {
  id: 'local';
  displayName: string;
  activeLang: LanguageCode;
  dailyGoalXp: number;
  todayXp: number;
  todayDate: string; // YYYY-MM-DD
  xp: number;
  streak: number;
  longestStreak: number;
  lastActiveDate: string | null;
  speechRate: 0.7 | 1.0;
  dir: 'ltr' | 'rtl';
  theme: 'light' | 'dark';
  autoPlayAudio: boolean;
}

export interface SyncQueueItem {
  id?: number;
  entityType: 'progress' | 'srs' | 'pack' | 'profile';
  entityId: string;
  action: 'upsert' | 'delete';
  payload: string; // JSON serialized
  createdAt: number;
  status: 'pending' | 'synced';
}

export type ActiveTab = 'home' | 'path' | 'review' | 'offline';
