import type { LanguageCode } from '../types';
import {
  buildAudioCacheKey,
  buildDirectTTSUrl,
  buildProxyTTSUrl,
  detectStandalonePWA,
  isSilentCancelError,
  resolveTTSLang,
  selectBestVoice,
  shouldAssignVoice,
  shouldRetryWithoutVoice,
  shouldUseAudioFallback,
  splitTTSText,
  TTS_AUDIO_CACHE_NAME,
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
  strategy: 'lang-only' | 'assigned-voice' | 'audio-fallback';
  fallbackSource?: 'cache' | 'proxy' | 'direct' | null;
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
let activeAudioElement: HTMLAudioElement | null = null;
let activeObjectUrl: string | null = null;
let activePlaybackId = 0;
let voicesListenersBound = false;

function hasSpeechSynthesisAPI(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && Boolean(window.speechSynthesis);
}

function pinUtterance(u: SpeechSynthesisUtterance | null): void {
  activeUtterance = u;
  if (typeof window !== 'undefined') {
    (
      window as unknown as { __flActiveUtterance?: SpeechSynthesisUtterance | null }
    ).__flActiveUtterance = u;
  }
}

function cleanupActiveAudio(): void {
  if (activeAudioElement) {
    try {
      activeAudioElement.onplaying = null;
      activeAudioElement.onended = null;
      activeAudioElement.onerror = null;
      activeAudioElement.pause();
      activeAudioElement.removeAttribute('src');
      activeAudioElement.load();
    } catch {
      // Ignore cleanup errors on restricted WebViews
    }
    activeAudioElement = null;
  }
  if (activeObjectUrl) {
    try {
      URL.revokeObjectURL(activeObjectUrl);
    } catch {
      // Ignore
    }
    activeObjectUrl = null;
  }
}

function createConfiguredAudio(): HTMLAudioElement {
  const audio = new Audio();
  audio.preload = 'auto';
  audio.setAttribute('referrerpolicy', 'no-referrer');
  try {
    (audio as HTMLAudioElement & { referrerPolicy?: string }).referrerPolicy = 'no-referrer';
  } catch {
    // Older WebViews ignore the property assignment; attribute still applies
  }
  return audio;
}

export function getTTSMode(): TTSMode {
  if (typeof window === 'undefined') return 'auto';
  try {
    const saved = window.localStorage.getItem(TTS_MODE_STORAGE_KEY);
    if (
      saved === 'auto' ||
      saved === 'system-lang' ||
      saved === 'local-voice' ||
      saved === 'audio-fallback'
    ) {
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
  if (!hasSpeechSynthesisAPI()) return;
  try {
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }
  } catch {
    // Ignore
  }
}

function safeGetVoices(): SpeechSynthesisVoice[] {
  if (!hasSpeechSynthesisAPI()) return [];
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
  if (!hasSpeechSynthesisAPI()) return;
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
 * Réinitialise manuellement la file TTS ou le lecteur audio de secours (WebView).
 */
export function resetTTSEngine(): {
  supported: boolean;
  fallbackReady: boolean;
  voicesCount: number;
} {
  activePlaybackId += 1;
  pinUtterance(null);
  cleanupActiveAudio();

  const fallbackReady = typeof Audio !== 'undefined';

  if (!hasSpeechSynthesisAPI()) {
    return { supported: false, fallbackReady, voicesCount: 0 };
  }
  try {
    window.speechSynthesis.cancel();
    window.speechSynthesis.resume();
  } catch {
    // Ignore
  }
  const voices = safeGetVoices();
  return { supported: true, fallbackReady, voicesCount: voices.length };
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

async function openAudioCache(): Promise<Cache | null> {
  if (typeof caches === 'undefined') return null;
  try {
    return await caches.open(TTS_AUDIO_CACHE_NAME);
  } catch {
    return null;
  }
}

async function resolveChunkAudioSource(
  lang: string,
  chunk: string
): Promise<{ src: string; source: 'cache' | 'proxy' | 'direct'; isObjectUrl: boolean }> {
  const cacheKey = buildAudioCacheKey(lang, chunk);
  const cache = await openAudioCache();

  if (cache) {
    try {
      const cached = await cache.match(cacheKey);
      if (cached) {
        const blob = await cached.blob();
        if (blob.size > 0) {
          return {
            src: URL.createObjectURL(blob),
            source: 'cache',
            isObjectUrl: true,
          };
        }
      }
    } catch {
      // Ignore cache read errors and continue online
    }
  }

  // 1) Proxy same-origin (/api/tts) — aucun problème Referer ni CORS, et met en cache hors ligne
  const proxyUrl = buildProxyTTSUrl(lang, chunk);
  try {
    const res = await fetch(proxyUrl, {
      method: 'GET',
      cache: 'force-cache',
    });
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (res.ok && contentType.startsWith('audio/')) {
      const blob = await res.clone().blob();
      if (blob.size > 0) {
        if (cache) {
          void cache.put(cacheKey, res).catch(() => undefined);
        }
        return {
          src: URL.createObjectURL(blob),
          source: 'proxy',
          isObjectUrl: true,
        };
      }
    }
  } catch {
    // Proxy absent ou hors ligne -> on essaie la lecture directe sans Referer
  }

  // 2) Fallback direct HTTPS sans Referer (ex. hébergement purement statique)
  return {
    src: buildDirectTTSUrl(lang, chunk),
    source: 'direct',
    isObjectUrl: false,
  };
}

function playSingleAudioUrl(
  src: string,
  rate: number,
  playbackId: number,
  onPlaying?: () => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (playbackId !== activePlaybackId) {
      reject(new Error('canceled'));
      return;
    }

    const audio = createConfiguredAudio();
    activeAudioElement = audio;
    let settled = false;

    const finishOk = () => {
      if (settled) return;
      settled = true;
      audio.onplaying = null;
      audio.onended = null;
      audio.onerror = null;
      if (activeAudioElement === audio) {
        activeAudioElement = null;
      }
      resolve();
    };

    const finishErr = (reason: string) => {
      if (settled) return;
      settled = true;
      audio.onplaying = null;
      audio.onended = null;
      audio.onerror = null;
      if (activeAudioElement === audio) {
        activeAudioElement = null;
      }
      reject(new Error(reason));
    };

    audio.onplaying = () => {
      if (playbackId !== activePlaybackId) {
        finishErr('canceled');
        return;
      }
      onPlaying?.();
    };

    audio.onended = finishOk;
    audio.onerror = () => finishErr('audio-load-error');

    audio.src = src;
    try {
      audio.playbackRate = rate;
    } catch {
      // Ignore unsupported rate
    }

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch((err: unknown) => {
        const msg =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'not-allowed'
            : 'audio-play-error';
        finishErr(msg);
      });
    }
  });
}

function playAudioFallback(
  text: string,
  lang: string,
  rate: number,
  playbackId: number,
  events: string[],
  standalone: boolean,
  mode: TTSMode,
  speechSupported: boolean,
  retriedFromSpeechError: string | null,
  callbacks?: SpeakCallbacks
): void {
  const chunks = splitTTSText(text, 180);
  if (!chunks.length) {
    callbacks?.onEnd?.();
    return;
  }

  let latestSource: TTSDiagnosticInfo['fallbackSource'] = null;
  let startedEmitted = false;

  const emitDiag = (
    status: TTSDiagnosticInfo['status'],
    errorCode: string | null
  ) => {
    callbacks?.onDiagnostic?.({
      standalone,
      supported: speechSupported,
      mode,
      strategy: 'audio-fallback',
      fallbackSource: latestSource,
      voicesCount: safeGetVoices().length,
      lang,
      voiceUsed:
        latestSource === 'cache'
          ? 'Audio MP3 (cache hors ligne)'
          : latestSource === 'proxy'
          ? 'Audio MP3 (serveur local)'
          : latestSource === 'direct'
          ? 'Audio MP3 (web direct)'
          : 'HTML5 <audio> (secours WebView)',
      status,
      errorCode,
      retriedWithoutVoice: Boolean(retriedFromSpeechError),
      events: [...events],
    });
  };

  events.push('fallback-audio');
  emitDiag('queued', null);

  void (async () => {
    try {
      for (const chunk of chunks) {
        if (playbackId !== activePlaybackId) return;

        const resolved = await resolveChunkAudioSource(lang, chunk);
        if (playbackId !== activePlaybackId) {
          if (resolved.isObjectUrl) URL.revokeObjectURL(resolved.src);
          return;
        }

        latestSource = resolved.source;
        events.push(`source:${resolved.source}`);

        if (activeObjectUrl) {
          try {
            URL.revokeObjectURL(activeObjectUrl);
          } catch {
            // Ignore
          }
          activeObjectUrl = null;
        }
        if (resolved.isObjectUrl) {
          activeObjectUrl = resolved.src;
        }

        try {
          await playSingleAudioUrl(resolved.src, rate, playbackId, () => {
            if (!startedEmitted) {
              startedEmitted = true;
              events.push('playing');
              emitDiag('started', null);
              callbacks?.onStart?.();
            }
          });
        } catch (err) {
          if (playbackId !== activePlaybackId) return;
          const code = err instanceof Error ? err.message : 'audio-play-error';
          // Si le blob proxy échoue à se lire, tente un dernier essai direct HTTPS
          if (resolved.source === 'proxy') {
            events.push('retry-direct');
            latestSource = 'direct';
            await playSingleAudioUrl(
              buildDirectTTSUrl(lang, chunk),
              rate,
              playbackId,
              () => {
                if (!startedEmitted) {
                  startedEmitted = true;
                  events.push('playing');
                  emitDiag('started', null);
                  callbacks?.onStart?.();
                }
              }
            );
          } else {
            throw new Error(code);
          }
        }
      }

      if (playbackId !== activePlaybackId) return;
      cleanupActiveAudio();
      events.push('ended');
      emitDiag('ended', null);
      callbacks?.onEnd?.();
    } catch (err) {
      if (playbackId !== activePlaybackId) return;
      cleanupActiveAudio();
      const rawCode = err instanceof Error ? err.message : 'audio-unavailable';
      if (rawCode === 'canceled') return;
      const friendlyCode =
        typeof navigator !== 'undefined' && navigator.onLine === false
          ? 'offline-no-cache'
          : rawCode;
      events.push(`error:${friendlyCode}`);
      emitDiag('error', friendlyCode);
      callbacks?.onError?.(friendlyCode);
      callbacks?.onEnd?.();
    }
  })();
}

/**
 * Lance la lecture vocale :
 * 1) Si speechSynthesis est présent (Chrome, Safari, WebAPK), appel 100 % synchrone dans le geste utilisateur.
 * 2) Si speechSynthesis est absent (Android WebView) ou échoue, bascule automatiquement sur le lecteur MP3
 *    avec mise en cache locale (Cache Storage) pour fonctionner ensuite hors ligne.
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
  const speechSupported = hasSpeechSynthesisAPI();

  // Coupe proprement tout audio MP3 précédent
  cleanupActiveAudio();

  if (shouldUseAudioFallback(mode, speechSupported)) {
    playAudioFallback(
      text,
      lang,
      rate,
      playbackId,
      events,
      standalone,
      mode,
      speechSupported,
      null,
      callbacks
    );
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
      fallbackSource: null,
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

      if (shouldUseAudioFallback(mode, speechSupported, errCode)) {
        playAudioFallback(
          text,
          lang,
          rate,
          playbackId,
          events,
          standalone,
          mode,
          speechSupported,
          errCode,
          callbacks
        );
        return;
      }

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
      playAudioFallback(
        text,
        lang,
        rate,
        playbackId,
        events,
        standalone,
        mode,
        speechSupported,
        'exception',
        callbacks
      );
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
 * Stoppe la lecture en cours (speechSynthesis ET audio HTML5).
 * Si playbackId est fourni, n'annule QUE si c'est bien cette lecture qui est active.
 */
export function stopTTS(playbackId?: number): void {
  if (playbackId !== undefined && playbackId !== activePlaybackId) return;
  activePlaybackId += 1;
  pinUtterance(null);
  cleanupActiveAudio();
  if (!hasSpeechSynthesisAPI()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore
  }
}

export function getTTSVoicesCount(): number {
  return safeGetVoices().length;
}
