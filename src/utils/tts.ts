import type { LanguageCode } from '../types';

export const TTS_LANG_MAP: Record<LanguageCode, string> = {
  fr: 'fr-FR',
  en: 'en-US',
  es: 'es-ES',
  de: 'de-DE',
};

export const TTS_TEST_PHRASES: Record<LanguageCode, { label: string; lang: string; text: string }> = {
  fr: { label: 'FR', lang: 'fr-FR', text: 'Bonjour, test' },
  en: { label: 'EN', lang: 'en-US', text: 'Hello, test' },
  es: { label: 'ES', lang: 'es-ES', text: 'Hola, prueba' },
  de: { label: 'DE', lang: 'de-DE', text: 'Hallo, Test' },
};

export function resolveTTSLang(lang: LanguageCode | string): string {
  if (lang in TTS_LANG_MAP) {
    return TTS_LANG_MAP[lang as LanguageCode];
  }
  return lang;
}

/**
 * Précharge les voix disponibles sans jamais bloquer ni mémoriser d'état "voix absente".
 */
export function preloadVoices(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.getVoices();
    window.speechSynthesis.onvoiceschanged = () => {
      try {
        window.speechSynthesis.getVoices();
      } catch {
        // Ignore les erreurs d'accès dans les WebViews restreintes
      }
    };
  } catch {
    // Ignore les erreurs d'initialisation
  }
}

export interface SpeakCallbacks {
  onEnd?: () => void;
  onError?: (errorCode: string) => void;
}

/**
 * Lance systématiquement speechSynthesis.speak() au clic, même si getVoices() est vide.
 */
export function speakText(
  text: string,
  langInput: LanguageCode | string,
  rate: number = 1.0,
  callbacks?: SpeakCallbacks
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    callbacks?.onError?.('unsupported');
    callbacks?.onEnd?.();
    return;
  }

  const lang = resolveTTSLang(langInput);

  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang; // fr-FR, en-US, es-ES, de-DE
    u.rate = rate;
    const voices = speechSynthesis.getVoices();
    const v =
      voices.find((voice) => voice.lang === lang) ||
      voices.find((voice) => voice.lang.startsWith(lang.slice(0, 2)));
    if (v) u.voice = v;

    u.onend = () => {
      callbacks?.onEnd?.();
    };
    u.onerror = (e) => {
      console.log('TTS ERROR', e.error);
      if (e.error !== 'canceled' && e.error !== 'interrupted') {
        callbacks?.onError?.(e.error || 'audio-error');
      }
      callbacks?.onEnd?.();
    };

    speechSynthesis.speak(u);
  } catch (err) {
    console.log('TTS ERROR', err);
    callbacks?.onError?.('exception');
    callbacks?.onEnd?.();
  }
}

export function stopTTS(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    speechSynthesis.cancel();
  } catch {
    // Ignore
  }
}
