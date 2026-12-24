import type { LanguageCode } from '../types';
import { resolveTTSLang, speakText, stopTTS, type SpeakCallbacks } from './tts';

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

function getVoicesList(): SpeechSynthesisVoice[] {
  if (!isSpeechSupported()) return [];
  try {
    return window.speechSynthesis.getVoices() || [];
  } catch {
    return [];
  }
}

export function pickBestVoice(lang: LanguageCode): SpeechSynthesisVoice | null {
  const bcp47 = resolveTTSLang(lang);
  const voices = getVoicesList();
  if (!voices.length) return null;
  return (
    voices.find((v) => v.lang === bcp47) ||
    voices.find((v) => v.lang.startsWith(bcp47.slice(0, 2))) ||
    null
  );
}

export function getInstalledVoicesReport(): Record<
  LanguageCode,
  { count: number; bestName: string | null; isLocal: boolean; bcp47: string }
> {
  const langs: LanguageCode[] = ['fr', 'en', 'es', 'de'];
  const voices = getVoicesList();
  const report = {} as Record<
    LanguageCode,
    { count: number; bestName: string | null; isLocal: boolean; bcp47: string }
  >;

  for (const code of langs) {
    const bcp47 = resolveTTSLang(code);
    const matches = voices.filter((v) =>
      v.lang.toLowerCase().startsWith(bcp47.slice(0, 2).toLowerCase())
    );
    const best = pickBestVoice(code);
    report[code] = {
      count: matches.length,
      bestName: best ? best.name : null,
      isLocal: Boolean(best?.localService),
      bcp47,
    };
  }
  return report;
}

/**
 * Délègue directement à tts.ts sans jamais bloquer si getVoices() est vide.
 */
export function speakLocal(
  text: string,
  lang: LanguageCode,
  rate: 0.7 | 1.0 = 1.0,
  onEndOrCallbacks?: (() => void) | SpeakCallbacks
): void {
  const callbacks =
    typeof onEndOrCallbacks === 'function'
      ? { onEnd: onEndOrCallbacks }
      : onEndOrCallbacks;
  speakText(text, lang, rate, callbacks);
}

export function stopSpeech(): void {
  stopTTS();
}
