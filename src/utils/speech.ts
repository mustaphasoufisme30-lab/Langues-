import type { LanguageCode } from '../types';
import {
  normalizeLangTag,
  resolveTTSLang,
  selectBestVoice,
} from './ttsCore';
import { speakText, stopTTS, type SpeakCallbacks } from './tts';

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    Boolean(window.speechSynthesis)
  );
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
  return selectBestVoice(voices, bcp47);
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
    const base = normalizeLangTag(bcp47).split('-')[0];
    const matches = voices.filter((v) => {
      const norm = normalizeLangTag(v.lang);
      return norm === base || norm.startsWith(`${base}-`);
    });
    const best = selectBestVoice(voices, bcp47);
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
): number {
  const callbacks =
    typeof onEndOrCallbacks === 'function'
      ? { onEnd: onEndOrCallbacks }
      : onEndOrCallbacks;
  return speakText(text, lang, rate, callbacks);
}

export function stopSpeech(playbackId?: number): void {
  stopTTS(playbackId);
}
