export interface ChapterArabicTranslation {
  title: string;
  subtitle: string;
  tip?: string;
  grammarTitle: string;
  grammarSummary: string;
  grammarExamples: string[];
  vocab: [string, string][]; // [translationAr, exampleTranslationAr]
  dialogue: string[]; // translationAr per line
  sentencePrompt: string;
  sentenceTranslation: string;
  sentenceExplanation: string;
  tfStatement: string;
  tfExplanation: string;
}

export type LanguageArabicMap = Record<string, ChapterArabicTranslation>;
