import type { LanguageCode } from '../types';
import {
  detectStandalonePWA,
  isSilentCancelError,
  resolveTTSLang,
  selectBestVoice,
  shouldRetryWithoutVoice,
  TTS_LANG_MAP,
} from './ttsCore';

export { TTS_LANG_MAP, resolveTTSLang };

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
  voicesCount: number;
  lang: string;
  voiceUsed: string | null;
  status: 'idle' | 'queued' | 'started' | 'ended' | 'retrying' | 'error';
  errorCode: string | null;
  retriedWithoutVoice: boolean;
}

export interface SpeakCallbacks {
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (errorCode: string) => void;
  onDiagnostic?: (info: TTSDiagnosticInfo) => void;
}

// Garde une référence forte pour empêcher le garbage-collector Chromium de couper la voix
let activeUtterance: SpeechSynthesisUtterance | null = null;
let activePlaybackId = 0;
let pendingSpeakTimer: number | null = null;
let startFallbackTimer: number | null = null;
let audioCtx: AudioContext | null = null;
let audioUnlocked = false;
let voicesListenersBound = false;

// Petit WAV silencieux (PCM 8 kHz mono, 1 sample) pour réveiller le focus audio des PWA iOS/Android
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

function clearInternalTimers(): void {
  if (typeof window === 'undefined') return;
  if (pendingSpeakTimer !== null) {
    window.clearTimeout(pendingSpeakTimer);
    pendingSpeakTimer = null;
  }
  if (startFallbackTimer !== null) {
    window.clearTimeout(startFallbackTimer);
    startFallbackTimer = null;
  }
}

/**
 * Réveille la session audio matérielle sur le premier geste utilisateur (indispensable en PWA iOS/Android).
 */
export function unlockAudioSession(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtxCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (AudioCtxCtor) {
      if (!audioCtx) {
        audioCtx = new AudioCtxCtor();
      }
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => undefined);
      }
      if (!audioUnlocked && audioCtx.state === 'running') {
        const buffer = audioCtx.createBuffer(1, 1, 22050);
        const source = audioCtx.createBufferSource();
        source.buffer = buffer;
        source.connect(audioCtx.destination);
        source.start(0);
      }
    }
    if (!audioUnlocked) {
      const a = new Audio(SILENT_WAV_DATA_URI);
      a.volume = 0.01;
      a.play()
        .then(() => {
          a.pause();
        })
        .catch(() => undefined);
      audioUnlocked = true;
    }
  } catch {
    // Ignore si le navigateur bloque Web Audio / HTML5 Audio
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
 * Relance aussi getVoices()/resume() quand la PWA revient au premier plan.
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

export function isStandalonePWA(): boolean {
  if (typeof window === 'undefined') return false;
  return detectStandalonePWA({
    matchMedia: (q) => window.matchMedia(q),
    navigator: window.navigator as Navigator & { standalone?: boolean },
  });
}

/**
 * Lance systématiquement speechSynthesis.speak() au clic, même si getVoices() est vide.
 * - Évite le bug Chromium/Android WebAPK lié à cancel() synchrone avant speak().
 * - Garde une référence forte sur l'utterance pour éviter le garbage collection.
 * - Réveille la session audio (Web Audio + WAV silencieux) et appelle resume() si en pause.
 * - Retente automatiquement une fois sans u.voice (u.lang forcé seul) si la voix choisie échoue ou reste muette.
 * Retourne un identifiant de lecture pour n'annuler que cette lecture au démontage du composant.
 */
export function speakText(
  text: string,
  langInput: LanguageCode | string,
  rate: number = 1.0,
  callbacks?: SpeakCallbacks
): number {
  const playbackId = ++activePlaybackId;
  clearInternalTimers();

  const lang = resolveTTSLang(langInput);
  const standalone = isStandalonePWA();

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    callbacks?.onDiagnostic?.({
      standalone,
      supported: false,
      voicesCount: 0,
      lang,
      voiceUsed: null,
      status: 'error',
      errorCode: 'unsupported',
      retriedWithoutVoice: false,
    });
    callbacks?.onError?.('unsupported');
    callbacks?.onEnd?.();
    return playbackId;
  }

  unlockAudioSession();

  const synth = window.speechSynthesis;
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
      voicesCount,
      lang,
      voiceUsed,
      status,
      errorCode,
      retriedWithoutVoice,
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
        // Sur certains WebViews/PWA Android, un objet voice périmé peut lever une TypeError :
        // on continue immédiatement avec u.lang forcé seul.
        chosenVoice = null;
      }
    }

    activeUtterance = u;
    let started = false;
    let finished = false;

    const clearStartTimer = () => {
      if (startFallbackTimer !== null) {
        window.clearTimeout(startFallbackTimer);
        startFallbackTimer = null;
      }
    };

    u.onstart = () => {
      if (playbackId !== activePlaybackId || finished) return;
      started = true;
      clearStartTimer();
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
      clearStartTimer();
      activeUtterance = null;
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
      clearStartTimer();
      const errCode = e?.error || 'audio-error';
      console.log('TTS ERROR', errCode);

      if (shouldRetryWithoutVoice(errCode, Boolean(chosenVoice), isRetry)) {
        finished = true;
        emitDiag('retrying', voices.length, null, errCode, true);
        pendingSpeakTimer = window.setTimeout(() => {
          pendingSpeakTimer = null;
          try {
            if (synth.speaking || synth.pending) synth.cancel();
          } catch {
            // Ignore
          }
          safeResumeSynthesis();
          dispatchUtterance(true, true);
        }, 60);
        return;
      }

      finished = true;
      activeUtterance = null;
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
      clearStartTimer();
      console.log('TTS ERROR', err);
      if (Boolean(chosenVoice) && !isRetry) {
        dispatchUtterance(true, true);
        return;
      }
      activeUtterance = null;
      emitDiag('error', voices.length, null, 'exception', isRetry);
      callbacks?.onError?.('exception');
      callbacks?.onEnd?.();
      return;
    }

    // Sur certaines PWA Android, une voix assignée reste muette sans déclencher onstart ni onerror :
    // on retente automatiquement sans u.voice au bout de 1,5 s.
    if (chosenVoice && !isRetry) {
      startFallbackTimer = window.setTimeout(() => {
        startFallbackTimer = null;
        if (playbackId !== activePlaybackId || started || finished) return;
        finished = true;
        try {
          synth.cancel();
        } catch {
          // Ignore
        }
        emitDiag('retrying', voices.length, null, 'timeout', true);
        safeResumeSynthesis();
        dispatchUtterance(true, true);
      }, 1500);
    }
  };

  try {
    const isBusy = Boolean(synth.speaking || synth.pending);
    if (isBusy) {
      // Évite le bug Chromium/Android WebAPK où cancel() + speak() synchrones avalent la phrase suivante
      synth.cancel();
      pendingSpeakTimer = window.setTimeout(() => {
        pendingSpeakTimer = null;
        dispatchUtterance(false, false);
      }, 60);
    } else {
      // Chemin synchrone au clic pour préserver l'activation utilisateur (iOS Safari PWA & Android)
      dispatchUtterance(false, false);
    }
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
  clearInternalTimers();
  activeUtterance = null;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore
  }
}

export function getTTSVoicesCount(): number {
  return safeGetVoices().length;
}
