import type { LanguageCode } from '../types';

export const TTS_LANG_MAP: Record<LanguageCode, string> = {
  fr: 'fr-FR',
  en: 'en-US',
  es: 'es-ES',
  de: 'de-DE',
};

export type TTSMode = 'auto' | 'system-lang' | 'local-voice';

export interface VoiceLike {
  name: string;
  lang: string;
  localService?: boolean;
  default?: boolean;
}

export function resolveTTSLang(lang: LanguageCode | string): string {
  if (lang in TTS_LANG_MAP) {
    return TTS_LANG_MAP[lang as LanguageCode];
  }
  return lang;
}

/**
 * Normalise un tag BCP-47 (ex: "fr_FR" sur Android WebView -> "fr-fr").
 */
export function normalizeLangTag(tag: string): string {
  return (tag || '').trim().replace(/_/g, '-').toLowerCase();
}

/**
 * Détermine s'il faut assigner explicitement utterance.voice ou laisser l'OS
 * router via utterance.lang seul.
 * - En mode PWA standalone (WebAPK Android / iOS), ne pas assigner u.voice par défaut
 *   évite les blocages silencieux liés aux objets voix obsolètes ou incompatibles.
 */
export function shouldAssignVoice(mode: TTSMode, isStandalone: boolean): boolean {
  if (mode === 'system-lang') return false;
  if (mode === 'local-voice') return true;
  // mode === 'auto'
  return !isStandalone;
}

/**
 * Choisit la meilleure voix disponible :
 * 1) voix locale exacte (ex: fr-FR)
 * 2) voix locale même langue (ex: fr-CA / fr)
 * 3) voix réseau exacte (ex: Google français fr-FR)
 * 4) voix réseau même langue
 * 5) null (laisse le moteur OS choisir avec u.lang forcé)
 */
export function selectBestVoice<T extends VoiceLike>(
  voices: readonly T[],
  bcp47Lang: string
): T | null {
  if (!voices.length) return null;
  const target = normalizeLangTag(bcp47Lang);
  const base = target.split('-')[0];
  if (!base) return null;

  const matchesExact = (v: T) => normalizeLangTag(v.lang) === target;
  const matchesBase = (v: T) => {
    const norm = normalizeLangTag(v.lang);
    return norm === base || norm.startsWith(`${base}-`);
  };

  return (
    voices.find((v) => v.localService && matchesExact(v)) ||
    voices.find((v) => v.localService && matchesBase(v)) ||
    voices.find((v) => matchesExact(v)) ||
    voices.find((v) => matchesBase(v)) ||
    null
  );
}

const RETRYABLE_TTS_ERRORS = new Set([
  'synthesis-failed',
  'synthesis-unavailable',
  'language-unavailable',
  'voice-unavailable',
  'network',
  'audio-busy',
  'audio-hardware',
]);

/**
 * Indique s'il faut retenter speechSynthesis.speak() sans u.voice (avec u.lang seul).
 * Indispensable sur les PWA Android où certaines voix remontées échouent silencieusement.
 */
export function shouldRetryWithoutVoice(
  errorCode: string,
  hadAssignedVoice: boolean,
  alreadyRetried: boolean
): boolean {
  if (!hadAssignedVoice || alreadyRetried) return false;
  if (
    errorCode === 'canceled' ||
    errorCode === 'interrupted' ||
    errorCode === 'not-allowed'
  ) {
    return false;
  }
  return RETRYABLE_TTS_ERRORS.has(errorCode);
}

export function isSilentCancelError(errorCode: string): boolean {
  return errorCode === 'canceled' || errorCode === 'interrupted';
}

export function detectStandalonePWA(
  win: {
    matchMedia?: (q: string) => { matches: boolean };
    navigator?: { standalone?: boolean };
  } | null
): boolean {
  if (!win) return false;
  try {
    if (win.navigator?.standalone === true) return true;
    if (win.matchMedia?.('(display-mode: standalone)').matches) return true;
    if (win.matchMedia?.('(display-mode: fullscreen)').matches) return true;
    if (win.matchMedia?.('(display-mode: minimal-ui)').matches) return true;
  } catch {
    return false;
  }
  return false;
}
