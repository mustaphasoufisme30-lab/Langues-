import type { LanguageCode } from '../types';
import {
  detectStandalonePWA,
  isSilentCancelError,
  resolveTTSLang,
  selectBestVoice,
  shouldAssignVoice,
  shouldRetryWithoutVoice,
  TTS_LANG_MAP,
  type TTSMode,
} from './ttsCore';

export { TTS_LANG_MAP, resolveTTSLang };
export type { TTSMode };

const TTS_MODE_STORAGE_KEY = 'fl-tts-mode';

export const TTS_TEST_PHRASES: Record<
  LanguageCode,
  { label: string; lang: string; text: string }
> = {
  fr: { label: 'FR', lang: 'fr-FR', text: 'Bonjour, test' },
  en: { label: 'EN', lang: 'en-US', text: 'Hello, test' },
  es: { label: 'ES', lang: 'es-ES', text: 'Hola, prueba' },
  de: { label: 'DE', lang: 'de-DE', text: 'Hallo, Test' },
};

export interface TTSDiagnosticInfo {
  standalone: boolean;
  supported: boolean;
  mode: TTSMode;
  strategy: 'lang-only' | 'assigned-voice';
  voicesCount: number;
  lang: string;
  voiceUsed: string | null;
  status: 'idle' | 'queued' | 'started' | 'ended' | 'retrying' | 'error';
  errorCode: string | null;
  retriedWithoutVoice: boolean;
  events: string[];
}

export interface SpeakCallbacks {
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (errorCode: string) => void;
  onDiagnostic?: (info: TTSDiagnosticInfo) => void;
}

// Référence forte (module + window) pour empêcher le GC Chromium de couper la voix
let activeUtterance: SpeechSynthesisUtterance | null = null;
let activePlaybackId = 0;
let voicesListenersBound = false;

function pinUtterance(u: SpeechSynthesisUtterance | null): void {
  activeUtterance = u;
  if (typeof window !== 'undefined') {
    (
      window as unknown as { __flActiveUtterance?: SpeechSynthesisUtterance | null }
    ).__flActiveUtterance = u;
  }
}

export function getTTSMode(): TTSMode {
  if (typeof window === 'undefined') return 'auto';
  try {
    const saved = window.localStorage.getItem(TTS_MODE_STORAGE_KEY);
    if (saved === 'auto' || saved === 'system-lang' || saved === 'local-voice') {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return 'auto';
}

export function setTTSMode(mode: TTSMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TTS_MODE_STORAGE_KEY, mode);
  } catch {
    // Ignore storage errors
  }
}

function safeResumeSynthesis(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }
  } catch {
    // Ignore
  }
}

function safeGetVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  try {
    return window.speechSynthesis.getVoices() || [];
  } catch {
    return [];
  }
}

/**
 * Précharge les voix disponibles sans jamais bloquer ni mémoriser d'état "voix absente".
 * Ne joue aucun son HTML5/Web Audio concurrent afin de préserver l'AudioFocus TTS Android.
 */
export function preloadVoices(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    safeGetVoices();
    safeResumeSynthesis();
    if (!voicesListenersBound) {
      voicesListenersBound = true;
      window.speechSynthesis.addEventListener?.('voiceschanged', () => {
        safeGetVoices();
      });
      if (window.speechSynthesis.onvoiceschanged === null) {
        window.speechSynthesis.onvoiceschanged = () => {
          safeGetVoices();
        };
      }
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          safeGetVoices();
          safeResumeSynthesis();
        }
      });
    }
  } catch {
    // Ignore les erreurs d'initialisation dans les WebViews restreintes
  }
}

/**
 * Réinitialise manuellement la file TTS Android/iOS (utile si la PWA revient de veille).
 */
export function resetTTSEngine(): { supported: boolean; voicesCount: number } {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return { supported: false, voicesCount: 0 };
  }
  activePlaybackId += 1;
  pinUtterance(null);
  try {
    window.speechSynthesis.cancel();
    window.speechSynthesis.resume();
  } catch {
    // Ignore
  }
  const voices = safeGetVoices();
  return { supported: true, voicesCount: voices.length };
}

/**
 * Teste uniquement la sortie audio matérielle (Web Audio API) sans passer par TTS.
 * Permet de vérifier instantanément si le canal média de la PWA est actif ou muet.
 */
export function playHardwareBeepTest(): 'ok' | 'unsupported' | 'error' {
  if (typeof window === 'undefined') return 'unsupported';
  try {
    const AudioCtxCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtxCtor) return 'unsupported';

    const ctx = new AudioCtxCtor();
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, ctx.currentTime); // Do5 doux
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.24);
    osc.onended = () => {
      ctx.close().catch(() => undefined);
    };
    return 'ok';
  } catch {
    return 'error';
  }
}

export function isStandalonePWA(): boolean {
  if (typeof window === 'undefined') return false;
  return detectStandalonePWA({
    matchMedia: (q) => window.matchMedia(q),
    navigator: window.navigator as Navigator & { standalone?: boolean },
  });
}

/**
 * Lance speechSynthesis.speak() DE MANIÈRE 100 % SYNCHRONE dans le geste utilisateur.
 * - Zéro <audio>/AudioContext concurrent qui volerait l'AudioFocus TTS sur Android WebAPK.
 * - Zéro setTimeout avant speak() afin de conserver l'activation utilisateur en mode PWA standalone.
 * - En mode "auto" + PWA standalone, route via u.lang seul (contourne les voix obsolètes/muettes).
 * - Garde une référence forte sur l'utterance et gère cancel()/resume() prudemment.
 */
export function speakText(
  text: string,
  langInput: LanguageCode | string,
  rate: number = 1.0,
  callbacks?: SpeakCallbacks
): number {
  const playbackId = ++activePlaybackId;
  const lang = resolveTTSLang(langInput);
  const standalone = isStandalonePWA();
  const mode = getTTSMode();
  const events: string[] = [];

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    events.push('unsupported');
    callbacks?.onDiagnostic?.({
      standalone,
      supported: false,
      mode,
      strategy: 'lang-only',
      voicesCount: 0,
      lang,
      voiceUsed: null,
      status: 'error',
      errorCode: 'unsupported',
      retriedWithoutVoice: false,
      events: [...events],
    });
    callbacks?.onError?.('unsupported');
    callbacks?.onEnd?.();
    return playbackId;
  }

  const synth = window.speechSynthesis;
  const useVoiceObject = shouldAssignVoice(mode, standalone);

  const emitDiag = (
    status: TTSDiagnosticInfo['status'],
    voicesCount: number,
    voiceUsed: string | null,
    errorCode: string | null,
    retriedWithoutVoice: boolean
  ) => {
    callbacks?.onDiagnostic?.({
      standalone,
      supported: true,
      mode,
      strategy: voiceUsed ? 'assigned-voice' : 'lang-only',
      voicesCount,
      lang,
      voiceUsed,
      status,
      errorCode,
      retriedWithoutVoice,
      events: [...events],
    });
  };

  const dispatchUtterance = (skipVoiceAssignment: boolean, isRetry: boolean) => {
    if (playbackId !== activePlaybackId) return;

    const voices = safeGetVoices();
    let chosenVoice = skipVoiceAssignment ? null : selectBestVoice(voices, lang);

    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang; // fr-FR, en-US, es-ES, de-DE
    u.rate = rate;
    u.pitch = 1.0;
    u.volume = 1.0;
    if (chosenVoice) {
      try {
        u.voice = chosenVoice;
      } catch {
        // Sur certains WebViews/PWA Android, un objet voice périmé lève une TypeError
        chosenVoice = null;
      }
    }

    pinUtterance(u);
    let finished = false;

    u.onstart = () => {
      if (playbackId !== activePlaybackId || finished) return;
      events.push('started');
      emitDiag(
        'started',
        voices.length,
        chosenVoice ? `${chosenVoice.name} (${chosenVoice.lang})` : null,
        null,
        isRetry
      );
      callbacks?.onStart?.();
    };

    u.onend = () => {
      if (playbackId !== activePlaybackId || finished) return;
      finished = true;
      events.push('ended');
      pinUtterance(null);
      emitDiag(
        'ended',
        voices.length,
        chosenVoice ? `${chosenVoice.name} (${chosenVoice.lang})` : null,
        null,
        isRetry
      );
      callbacks?.onEnd?.();
    };

    u.onerror = (e) => {
      if (playbackId !== activePlaybackId || finished) return;
      const errCode = e?.error || 'audio-error';
      console.log('TTS ERROR', errCode);
      events.push(`error:${errCode}`);

      if (shouldRetryWithoutVoice(errCode, Boolean(chosenVoice), isRetry)) {
        finished = true;
        events.push('retry-lang-only');
        emitDiag('retrying', voices.length, null, errCode, true);
        try {
          if (synth.speaking || synth.pending) synth.cancel();
        } catch {
          // Ignore
        }
        safeResumeSynthesis();
        dispatchUtterance(true, true);
        return;
      }

      finished = true;
      pinUtterance(null);
      if (!isSilentCancelError(errCode)) {
        emitDiag(
          'error',
          voices.length,
          chosenVoice ? `${chosenVoice.name} (${chosenVoice.lang})` : null,
          errCode,
          isRetry
        );
        callbacks?.onError?.(errCode);
      } else {
        emitDiag(
          'ended',
          voices.length,
          chosenVoice ? `${chosenVoice.name} (${chosenVoice.lang})` : null,
          null,
          isRetry
        );
      }
      callbacks?.onEnd?.();
    };

    events.push(isRetry ? 'queued-retry' : 'queued');
    emitDiag(
      isRetry ? 'retrying' : 'queued',
      voices.length,
      chosenVoice ? `${chosenVoice.name} (${chosenVoice.lang})` : null,
      null,
      isRetry
    );

    safeResumeSynthesis();

    try {
      synth.speak(u);
    } catch (err) {
      console.log('TTS ERROR', err);
      events.push('exception');
      if (Boolean(chosenVoice) && !isRetry) {
        events.push('retry-lang-only');
        dispatchUtterance(true, true);
        return;
      }
      pinUtterance(null);
      emitDiag('error', voices.length, null, 'exception', isRetry);
      callbacks?.onError?.('exception');
      callbacks?.onEnd?.();
    }
  };

  try {
    // N'appelle cancel() que si une lecture est réellement en cours/en attente
    // afin d'éviter la perte silencieuse d'utterance sur Chromium Android au repos.
    if (synth.speaking || synth.pending) {
      events.push('cancel-previous');
      synth.cancel();
    }
    // Appel strictement synchrone dans le geste utilisateur (critique en PWA standalone)
    dispatchUtterance(!useVoiceObject, false);
  } catch (err) {
    console.log('TTS ERROR', err);
    dispatchUtterance(true, true);
  }

  return playbackId;
}

/**
 * Stoppe la lecture en cours. Si playbackId est fourni, n'annule QUE si c'est bien cette lecture qui est active
 * (empêche le démontage d'un autre AudioButton de couper l'audio globalement).
 */
export function stopTTS(playbackId?: number): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  if (playbackId !== undefined && playbackId !== activePlaybackId) return;
  activePlaybackId += 1;
  pinUtterance(null);
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore
  }
}

export function getTTSVoicesCount(): number {
  return safeGetVoices().length;
}
