import type { LanguageCode } from '../../../types';
import { DE_AR } from './de';
import { EN_AR } from './en';
import { ES_AR } from './es';
import { FR_AR } from './fr';
import type { ChapterArabicTranslation, LanguageArabicMap } from './types';

export const ARABIC_TRANSLATIONS: Record<LanguageCode, LanguageArabicMap> = {
  fr: FR_AR,
  en: EN_AR,
  es: ES_AR,
  de: DE_AR,
};

export function getChapterArabic(
  lang: LanguageCode,
  letter: string
): ChapterArabicTranslation | undefined {
  return ARABIC_TRANSLATIONS[lang]?.[letter];
}

export type { ChapterArabicTranslation, LanguageArabicMap } from './types';
