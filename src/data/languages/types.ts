import type { CEFRPhase, DialogueLine, GrammarPoint, VocabItem } from '../../types';

export interface ChapterSeed {
  letter: string; // 'A' .. 'Z'
  phase: CEFRPhase;
  title: string;
  subtitle: string;
  estimatedMinutes: number;
  alphabetNote?: {
    symbols: string[];
    tip: string;
  };
  grammar: GrammarPoint;
  vocab: Omit<VocabItem, 'id'>[];
  dialogue: DialogueLine[];
  sentenceBuild: {
    prompt: string;
    targetSentence: string;
    distractors: string[];
    translation: string;
    explanation: string;
  };
  trueFalse: {
    statement: string;
    isTrue: boolean;
    explanation: string;
  };
}
