import { LANGUAGE_META } from '../data/languages/meta';
import type { LanguageCode } from '../types';

export interface SpeakResult {
  supported: boolean;
  usedFallback: boolean;
  voiceName: string | null;
  voiceLang: string | null;
  isLocalVoice: boolean;
}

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

export function pickBestLocalVoice(lang: LanguageCode): SpeechSynthesisVoice | null {
  const meta = LANGUAGE_META[lang];
  const voices = getVoicesList();
  if (!voices.length) return null;

  const targetLower = meta.speechLang.toLowerCase();
  const fallbacksLower = meta.fallbackSpeechLangs.map((l) => l.toLowerCase());

  const exactLocal = voices.find(
    (v) => v.localService && v.lang.toLowerCase() === targetLower
  );
  if (exactLocal) return exactLocal;

  const fallbackLocal = voices.find(
    (v) =>
      v.localService &&
      fallbacksLower.some(
        (fb) => v.lang.toLowerCase() === fb || v.lang.toLowerCase().startsWith(fb.split('-')[0])
      )
  );
  if (fallbackLocal) return fallbackLocal;

  const exactRemote = voices.find((v) => v.lang.toLowerCase() === targetLower);
  if (exactRemote) return exactRemote;

  const prefixMatch = voices.find((v) =>
    v.lang.toLowerCase().startsWith(lang.toLowerCase())
  );
  return prefixMatch || null;
}

export function getInstalledVoicesReport(): Record<
  LanguageCode,
  { count: number; bestName: string | null; isLocal: boolean }
> {
  const langs: LanguageCode[] = ['fr', 'en', 'es', 'de'];
  const voices = getVoicesList();
  const report = {} as Record<
    LanguageCode,
    { count: number; bestName: string | null; isLocal: boolean }
  >;

  for (const code of langs) {
    const matches = voices.filter((v) =>
      v.lang.toLowerCase().startsWith(code.toLowerCase())
    );
    const best = pickBestLocalVoice(code);
    report[code] = {
      count: matches.length,
      bestName: best ? best.name : null,
      isLocal: Boolean(best?.localService),
    };
  }
  return report;
}

export function speakLocal(
  text: string,
  lang: LanguageCode,
  rate: 0.7 | 1.0 = 1.0,
  onEnd?: () => void
): SpeakResult {
  if (!isSpeechSupported()) {
    onEnd?.();
    return {
      supported: false,
      usedFallback: true,
      voiceName: null,
      voiceLang: null,
      isLocalVoice: false,
    };
  }

  try {
    window.speechSynthesis.cancel();
    const voice = pickBestLocalVoice(lang);
    const meta = LANGUAGE_META[lang];

    if (!voice) {
      // Still attempt utterance in browsers that synthesize default voice asynchronously
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = meta.speechLang;
      utterance.rate = rate;
      utterance.onend = () => onEnd?.();
      utterance.onerror = () => onEnd?.();
      window.speechSynthesis.speak(utterance);
      // Signal fallback so UI also reveals the IPA phonetic guide cleanly
      return {
        supported: true,
        usedFallback: true,
        voiceName: null,
        voiceLang: meta.speechLang,
        isLocalVoice: false,
      };
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = rate;
    utterance.onend = () => onEnd?.();
    utterance.onerror = () => onEnd?.();
    window.speechSynthesis.speak(utterance);

    return {
      supported: true,
      usedFallback: false,
      voiceName: voice.name,
      voiceLang: voice.lang,
      isLocalVoice: voice.localService,
    };
  } catch {
    onEnd?.();
    return {
      supported: false,
      usedFallback: true,
      voiceName: null,
      voiceLang: null,
      isLocalVoice: false,
    };
  }
}

export function stopSpeech(): void {
  if (isSpeechSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore cancellation errors in restricted WebViews
    }
  }
}
