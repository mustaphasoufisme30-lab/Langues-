import type { LanguageCode } from '../types';

export const TTS_LANG_MAP: Record<LanguageCode, string> = {
  fr: 'fr-FR',
  en: 'en-US',
  es: 'es-ES',
  de: 'de-DE',
};

export type TTSMode = 'auto' | 'system-lang' | 'local-voice' | 'audio-fallback';

export const TTS_AUDIO_CACHE_NAME = 'verba-audio-cache-v1';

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
 * Extrait le code langue court pris en charge par le secours audio MP3 (fr, en, es, de).
 */
export function normalizeTTSLangShort(lang: LanguageCode | string): LanguageCode {
  const norm = normalizeLangTag(resolveTTSLang(lang)).split('-')[0];
  if (norm === 'en' || norm === 'es' || norm === 'de' || norm === 'fr') {
    return norm;
  }
  return 'fr';
}

/**
 * Détermine s'il faut assigner explicitement utterance.voice ou laisser l'OS
 * router via utterance.lang seul.
 * - En mode PWA standalone (WebAPK Android / iOS), ne pas assigner u.voice par défaut
 *   évite les blocages silencieux liés aux objets voix obsolètes ou incompatibles.
 */
export function shouldAssignVoice(mode: TTSMode, isStandalone: boolean): boolean {
  if (mode === 'system-lang' || mode === 'audio-fallback') return false;
  if (mode === 'local-voice') return true;
  // mode === 'auto'
  return !isStandalone;
}

/**
 * Détermine s'il faut basculer sur le secours audio HTML5 (MP3 mis en cache) :
 * - si l'utilisateur a choisi le mode 'audio-fallback'
 * - si window.speechSynthesis est absent (ex. Android WebView)
 * - si speechSynthesis a échoué avec une erreur non-annulée
 */
export function shouldUseAudioFallback(
  mode: TTSMode,
  hasSpeechSynthesis: boolean,
  errorCode?: string | null
): boolean {
  if (mode === 'audio-fallback') return true;
  if (!hasSpeechSynthesis) return true;
  if (!errorCode) return false;
  if (isSilentCancelError(errorCode)) return false;
  return FALLBACK_TRIGGER_ERRORS.has(errorCode);
}

/**
 * Découpe un texte long en segments <= maxLen caractères sans couper les mots.
 */
export function splitTTSText(text: string, maxLen: number = 180): string[] {
  const cleaned = (text || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxLen) return [cleaned];

  const chunks: string[] = [];
  let remaining = cleaned;

  while (remaining.length > maxLen) {
    const slice = remaining.slice(0, maxLen + 1);
    let splitAt = -1;

    for (const sep of ['. ', '! ', '? ', '; ', ', ', ' ']) {
      const idx = slice.lastIndexOf(sep);
      if (idx > maxLen * 0.35) {
        splitAt = idx + (sep === ' ' ? 0 : 1);
        break;
      }
    }

    if (splitAt <= 0) {
      splitAt = maxLen;
    }

    const part = remaining.slice(0, splitAt).trim();
    if (part) chunks.push(part);
    remaining = remaining.slice(splitAt).trim();
  }

  if (remaining) chunks.push(remaining);
  return chunks;
}

export function buildProxyTTSUrl(
  lang: LanguageCode | string,
  text: string
): string {
  const bcp47 = resolveTTSLang(lang);
  const cleaned = (text || '').replace(/\s+/g, ' ').trim();
  return `/api/tts?lang=${encodeURIComponent(bcp47)}&text=${encodeURIComponent(
    cleaned
  )}`;
}

export function buildDirectTTSUrl(
  lang: LanguageCode | string,
  text: string
): string {
  const tl = normalizeTTSLangShort(lang);
  const cleaned = (text || '').replace(/\s+/g, ' ').trim();
  return `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=${encodeURIComponent(
    tl
  )}&q=${encodeURIComponent(cleaned)}`;
}

export function buildAudioCacheKey(
  lang: LanguageCode | string,
  text: string
): string {
  const tl = normalizeTTSLangShort(lang);
  const cleaned = (text || '').replace(/\s+/g, ' ').trim().toLowerCase();
  return `/__tts-cache/${tl}?q=${encodeURIComponent(cleaned)}`;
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

const FALLBACK_TRIGGER_ERRORS = new Set([
  'unsupported',
  'synthesis-failed',
  'synthesis-unavailable',
  'language-unavailable',
  'voice-unavailable',
  'network',
  'audio-busy',
  'audio-hardware',
  'exception',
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
