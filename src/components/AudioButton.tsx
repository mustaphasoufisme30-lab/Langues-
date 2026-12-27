import { useEffect, useRef, useState } from 'react';
import { Volume2, Square } from 'lucide-react';
import type { LanguageCode } from '../types';
import { speakText, stopTTS } from '../utils/tts';

interface AudioButtonProps {
  text: string;
  lang: LanguageCode;
  rate: 0.7 | 1.0;
  phonetic?: string;
  label?: string;
  ariaLabel?: string;
  compact?: boolean;
  onRateToggle?: () => void;
  showRateControl?: boolean;
}

export function AudioButton({
  text,
  lang,
  rate,
  phonetic,
  label = 'Écouter',
  ariaLabel,
  compact = false,
  onRateToggle,
  showRateControl = false,
}: AudioButtonProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [ttsError, setTtsError] = useState<string | null>(null);
  const safetyTimerRef = useRef<number | null>(null);
  const playbackIdRef = useRef<number | null>(null);

  const clearSafetyTimer = () => {
    if (safetyTimerRef.current !== null) {
      window.clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
  };

  useEffect(() => {
    clearSafetyTimer();
    setIsPlaying(false);
    setTtsError(null);

    return () => {
      clearSafetyTimer();
      // N'annule que la lecture lancée par CE bouton (évite de couper l'audio globalement)
      if (playbackIdRef.current !== null) {
        stopTTS(playbackIdRef.current);
        playbackIdRef.current = null;
      }
    };
  }, [text, lang]);

  const handlePlay = () => {
    if (isPlaying) {
      if (playbackIdRef.current !== null) {
        stopTTS(playbackIdRef.current);
        playbackIdRef.current = null;
      }
      clearSafetyTimer();
      setIsPlaying(false);
      return;
    }

    setIsPlaying(true);
    setTtsError(null);
    clearSafetyTimer();

    // Si le moteur OS ou le réseau met trop de temps à démarrer, réinitialise proprement le bouton
    safetyTimerRef.current = window.setTimeout(() => {
      setIsPlaying(false);
      safetyTimerRef.current = null;
    }, 8500);

    const id = speakText(text, lang, rate, {
      onStart: () => {
        clearSafetyTimer();
        safetyTimerRef.current = window.setTimeout(() => {
          setIsPlaying(false);
          safetyTimerRef.current = null;
        }, 16000);
      },
      onEnd: () => {
        if (playbackIdRef.current === id) {
          playbackIdRef.current = null;
        }
        clearSafetyTimer();
        setIsPlaying(false);
      },
      onError: (code) => {
        if (playbackIdRef.current === id) {
          playbackIdRef.current = null;
        }
        clearSafetyTimer();
        setIsPlaying(false);
        const msg =
          code === 'offline-no-cache'
            ? 'Hors ligne : connectez-vous une fois pour mettre cet audio en cache.'
            : code === 'audio-load-error'
            ? 'Audio indisponible temporairement.'
            : `Lecture audio interrompue (${code})`;
        setTtsError(phonetic ? `${msg} · ${phonetic}` : msg);
      },
    });
    playbackIdRef.current = id;
  };

  if (compact) {
    return (
      <div className="inline-flex flex-col items-end gap-1 shrink-0">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handlePlay();
          }}
          aria-label={ariaLabel ?? `Écouter « ${text} »`}
          className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border transition-colors cursor-pointer ${
            isPlaying
              ? 'bg-indigo-600 text-white border-indigo-600'
              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 dark:hover:bg-slate-700'
          }`}
        >
          {isPlaying ? <Square className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
        {ttsError && (
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {ttsError}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <div className="inline-flex items-center gap-2">
        <button
          type="button"
          onClick={handlePlay}
          aria-label={ariaLabel ?? `${label} « ${text} » à vitesse ${rate}x`}
          className={`min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            isPlaying
              ? 'bg-indigo-600 text-white border-indigo-600'
              : 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-200 dark:border-indigo-400/30 dark:hover:bg-indigo-500/25'
          }`}
        >
          {isPlaying ? (
            <Square className="w-4 h-4 shrink-0" />
          ) : (
            <Volume2 className="w-4 h-4 shrink-0" />
          )}
          <span>{isPlaying ? 'Lecture…' : label}</span>
        </button>

        {showRateControl && onRateToggle && (
          <button
            type="button"
            onClick={onRateToggle}
            aria-label={`Changer la vitesse audio, actuellement ${rate}x`}
            className="min-h-[44px] px-3 py-2 rounded-xl text-xs font-mono tabular-nums font-medium border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {rate === 0.7 ? '0.7×' : '1.0×'}
          </button>
        )}
      </div>

      {ttsError && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {ttsError}
        </p>
      )}
    </div>
  );
}
