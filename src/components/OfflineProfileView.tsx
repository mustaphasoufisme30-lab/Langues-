import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  HardDrive,
  RefreshCw,
  Smartphone,
  Sun,
  Moon,
  Trash2,
  Volume2,
  FileJson,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { APP_VERSION, SW_CACHE_VERSION } from '../constants/version';
import { LANGUAGE_LIST } from '../data/languages/meta';
import { formatBytes } from '../lib/progress';
import type {
  LanguageCode,
  LanguagePackRecord,
  SyncQueueItem,
  UserProfile,
} from '../types';
import { checkAndApplySWUpdate } from '../utils/registerSW';
import { getInstalledVoicesReport, isSpeechSupported } from '../utils/speech';
import {
  getTTSMode,
  playHardwareBeepTest,
  resetTTSEngine,
  setTTSMode,
  speakText,
  TTS_TEST_PHRASES,
  type TTSDiagnosticInfo,
  type TTSMode,
} from '../utils/tts';
import { LanguageEmblem } from './LanguageEmblem';
import { PWAInstallButton } from './PWAInstallButton';

interface OfflineProfileViewProps {
  profile: UserProfile;
  packs: LanguagePackRecord[];
  syncQueue: SyncQueueItem[];
  downloadingLang: LanguageCode | null;
  downloadProgress: number;
  onUpdateProfile: (patch: Partial<Omit<UserProfile, 'id'>>) => Promise<void>;
  onDownloadPack: (lang: LanguageCode) => Promise<void>;
  onDownloadAllPacks: () => Promise<void>;
  onRemovePack: (lang: LanguageCode) => Promise<void>;
  onExportBackup: () => Promise<void>;
  onMarkAllSynced: () => Promise<void>;
  onClearSyncQueue: () => Promise<void>;
}

export function OfflineProfileView({
  profile,
  packs,
  syncQueue,
  downloadingLang,
  downloadProgress,
  onUpdateProfile,
  onDownloadPack,
  onDownloadAllPacks,
  onRemovePack,
  onExportBackup,
  onMarkAllSynced,
  onClearSyncQueue,
}: OfflineProfileViewProps) {
  const [nameDraft, setNameDraft] = useState(profile.displayName);
  const [voicesReport, setVoicesReport] = useState(() =>
    getInstalledVoicesReport()
  );
  const [showArchGuide, setShowArchGuide] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [voiceTestStatus, setVoiceTestStatus] = useState<string | null>(null);
  const [voiceTestError, setVoiceTestError] = useState<string | null>(null);
  const [voiceDiag, setVoiceDiag] = useState<TTSDiagnosticInfo | null>(null);
  const [swUpdateStatus, setSwUpdateStatus] = useState<string | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [ttsMode, setTtsModeState] = useState<TTSMode>(() => getTTSMode());

  useEffect(() => {
    setNameDraft(profile.displayName);
  }, [profile.displayName]);

  useEffect(() => {
    if (!isSpeechSupported()) return;
    const synth = window.speechSynthesis;
    const refresh = () => setVoicesReport(getInstalledVoicesReport());
    refresh();
    synth.addEventListener?.('voiceschanged', refresh);
    return () => {
      synth.removeEventListener?.('voiceschanged', refresh);
    };
  }, []);

  const totalInstalledBytes = packs
    .filter((p) => p.installed)
    .reduce((acc, p) => acc + p.sizeBytes, 0);
  const pendingCount = syncQueue.filter((q) => q.status === 'pending').length;
  const missingPacksCount = packs.filter((p) => !p.installed).length;

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = nameDraft.trim();
    if (!clean) return;
    await onUpdateProfile({ displayName: clean });
    setSyncMessage('Profil local mis à jour.');
    window.setTimeout(() => setSyncMessage(null), 2200);
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Stockage local IndexedDB · Service Worker cache-first ({SW_CACHE_VERSION}) · Version{' '}
            <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
              {APP_VERSION}
            </span>
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Profil & Hors-ligne
          </h1>
        </div>
        <PWAInstallButton />
      </div>

      {/* Top Grid: Profile & Display Settings */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Local Profile */}
        <section className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 p-6 space-y-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Profil local
          </h2>

          <form onSubmit={handleSaveName} className="space-y-3">
            <label
              htmlFor="profile-name"
              className="block text-xs font-medium text-slate-500 dark:text-slate-400"
            >
              Prénom ou pseudonyme
            </label>
            <div className="flex gap-2">
              <input
                id="profile-name"
                type="text"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium cursor-pointer whitespace-nowrap"
              >
                Enregistrer
              </button>
            </div>
            {syncMessage && (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                {syncMessage}
              </p>
            )}
          </form>

          <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-700/70">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Objectif quotidien (XP)
            </p>
            <div className="grid grid-cols-3 gap-2">
              {[30, 60, 100].map((goal) => {
                const active = profile.dailyGoalXp === goal;
                return (
                  <button
                    key={goal}
                    type="button"
                    onClick={() => onUpdateProfile({ dailyGoalXp: goal })}
                    className={`min-h-[42px] rounded-xl text-sm font-mono tabular-nums font-semibold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-slate-900 dark:bg-indigo-600 text-white border-slate-900 dark:border-indigo-600'
                        : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {goal} XP
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Display, Theme & RTL/LTR */}
        <section className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 p-6 space-y-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Apparence & accessibilité
          </h2>

          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                Thème d’affichage
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Clair (#F8FAFC) ou sombre (#0F172A)
              </p>
            </div>
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => onUpdateProfile({ theme: 'light' })}
                className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                  profile.theme === 'light'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                Clair
              </button>
              <button
                type="button"
                onClick={() => onUpdateProfile({ theme: 'dark' })}
                className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                  profile.theme === 'dark'
                    ? 'bg-slate-700 text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                Sombre
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 pt-3 border-t border-slate-100 dark:border-slate-700/70">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                Direction de l’interface
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Support natif LTR (défaut) et RTL
              </p>
            </div>
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900">
              {(['ltr', 'rtl'] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => onUpdateProfile({ dir: d })}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-mono font-semibold uppercase cursor-pointer ${
                    profile.dir === d
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 pt-3 border-t border-slate-100 dark:border-slate-700/70">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                Vitesse audio locale
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Web Speech API hors ligne
              </p>
            </div>
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900">
              {([0.7, 1.0] as const).map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => onUpdateProfile({ speechRate: rate })}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-mono tabular-nums font-semibold cursor-pointer ${
                    profile.speechRate === rate
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {rate === 0.7 ? '0.7×' : '1.0×'}
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Direct TTS Voice Test Section (bypasses any voice detection) */}
      <section className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Test audio direct (FR / EN / ES / DE)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Synthèse vocale native (<span className="font-mono">speechSynthesis</span>) avec secours automatique audio MP3 mis en cache pour les WebViews Android.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              Version {APP_VERSION} · Cache SW {SW_CACHE_VERSION}
            </span>
            <button
              type="button"
              disabled={checkingUpdate}
              onClick={async () => {
                setCheckingUpdate(true);
                setSwUpdateStatus('Vérification…');
                const result = await checkAndApplySWUpdate();
                setCheckingUpdate(false);
                if (result === 'updating') {
                  setSwUpdateStatus('Mise à jour détectée, rechargement…');
                } else if (result === 'up-to-date') {
                  setSwUpdateStatus('Version à jour.');
                } else {
                  setSwUpdateStatus('Service Worker indisponible dans ce contexte.');
                }
                window.setTimeout(() => setSwUpdateStatus(null), 3500);
              }}
              className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </button>
          </div>
        </div>

        {swUpdateStatus && (
          <p className="text-xs font-mono text-indigo-700 dark:text-indigo-300">
            {swUpdateStatus}
          </p>
        )}

        {/* TTS Strategy Selector */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-900">
            {(
              [
                { id: 'auto', label: 'Auto (PWA)' },
                { id: 'system-lang', label: 'Langue seule' },
                { id: 'local-voice', label: 'Voix locale' },
                { id: 'audio-fallback', label: 'Audio web (WebView)' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setTTSMode(opt.id);
                  setTtsModeState(opt.id);
                  setVoiceTestError(null);
                  setVoiceTestStatus(`Stratégie audio : ${opt.label}`);
                }}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  ttsMode === opt.id
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const res = playHardwareBeepTest();
                setVoiceTestError(null);
                setVoiceTestStatus(
                  res === 'ok'
                    ? 'Bip matériel envoyé (si inaudible, vérifiez le volume média du téléphone).'
                    : `Bip matériel impossible (${res}).`
                );
              }}
              className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap"
            >
              Test bip
            </button>
            <button
              type="button"
              onClick={() => {
                const res = resetTTSEngine();
                setVoicesReport(getInstalledVoicesReport());
                setVoiceTestError(null);
                setVoiceTestStatus(
                  res.supported
                    ? `Moteur TTS réinitialisé (${res.voicesCount} voix détectée(s)).`
                    : res.fallbackReady
                    ? 'WebView sans speechSynthesis : secours audio HTML5 prêt (cache hors ligne actif).'
                    : 'Lecteur audio indisponible sur cet appareil.'
                );
              }}
              className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap"
            >
              Réinitialiser TTS
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {(['fr', 'en', 'es', 'de'] as LanguageCode[]).map((code) => {
            const preset = TTS_TEST_PHRASES[code];
            return (
              <button
                key={code}
                type="button"
                onClick={() => {
                  setVoiceTestError(null);
                  setVoiceTestStatus(`Lecture : « ${preset.text} » (${preset.lang})`);
                  speakText(preset.text, preset.lang, profile.speechRate, {
                    onDiagnostic: (info) => {
                      setVoiceDiag(info);
                    },
                    onError: (err) => {
                      const friendly =
                        err === 'offline-no-cache'
                          ? 'Hors ligne : connectez-vous une fois en Wi-Fi pour mettre l’audio en cache.'
                          : err === 'audio-load-error'
                          ? 'Impossible de charger l’audio distant.'
                          : err;
                      setVoiceTestError(`Erreur audio (${preset.lang}) : ${friendly}`);
                    },
                  });
                }}
                className="min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 dark:bg-indigo-500/15 dark:hover:bg-indigo-500/25 dark:text-indigo-200 dark:border-indigo-400/30 text-sm font-semibold transition-colors cursor-pointer"
              >
                <Volume2 className="w-4 h-4 shrink-0" />
                <span>TEST VOIX {preset.label}</span>
              </button>
            );
          })}
        </div>

        {voiceTestStatus && !voiceTestError && (
          <p className="text-xs text-slate-600 dark:text-slate-300 font-mono">
            {voiceTestStatus}
          </p>
        )}
        {voiceTestError && (
          <p className="text-xs text-rose-600 dark:text-rose-400 font-mono">
            {voiceTestError}
          </p>
        )}
        {!isSpeechSupported() && (
          <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-400/20 rounded-xl px-3.5 py-2.5 leading-relaxed">
            Ce conteneur Android (WebView) n’intègre pas <span className="font-mono">speechSynthesis</span>. L’application bascule automatiquement vers le lecteur audio MP3 avec cache local. Pour des voix 100 % hors ligne natives, ouvrez le site dans <strong>Chrome</strong> puis choisissez <em>Installer l’application</em>.
          </p>
        )}
        {voiceDiag && (
          <div className="space-y-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono leading-relaxed">
            <p>
              Mode : {voiceDiag.standalone ? 'PWA standalone' : 'Navigateur'} · Stratégie :{' '}
              {voiceDiag.strategy === 'audio-fallback'
                ? 'HTML5 <audio> (secours WebView)'
                : voiceDiag.strategy === 'lang-only'
                ? 'u.lang seul'
                : 'voix assignée'}{' '}
              · Langue : {voiceDiag.lang} · Voix détectées : {voiceDiag.voicesCount} · Voix utilisée :{' '}
              {voiceDiag.voiceUsed ?? 'par défaut OS'}
            </p>
            <p>
              Événements : {voiceDiag.events.join(' → ') || voiceDiag.status}
              {voiceDiag.fallbackSource ? ` · Source : ${voiceDiag.fallbackSource}` : ''}
              {voiceDiag.retriedWithoutVoice ? ' (relance automatique)' : ''}
              {voiceDiag.errorCode ? ` · Détail : ${voiceDiag.errorCode}` : ''}
            </p>
          </div>
        )}
      </section>

      {/* Offline Language Pack Manager */}
      <section className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <HardDrive className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                Gestionnaire de packs hors ligne
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Espace utilisé : {formatBytes(totalInstalledBytes)} ·{' '}
              {packs.filter((p) => p.installed).length}/4 packs en cache
            </p>
          </div>

          {missingPacksCount > 0 && (
            <button
              type="button"
              disabled={downloadingLang !== null}
              onClick={onDownloadAllPacks}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Tout mettre en cache</span>
            </button>
          )}
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-700/70">
          {LANGUAGE_LIST.map((lang) => {
            const pack = packs.find((p) => p.lang === lang.code);
            const isDownloading = downloadingLang === lang.code;
            const voice = voicesReport[lang.code];
            return (
              <div
                key={lang.code}
                className="py-4 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  <LanguageEmblem code={lang.code} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {lang.name}
                      </span>
                      <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {pack ? formatBytes(pack.sizeBytes) : lang.estimatedSizeLabel}
                      </span>
                      {pack?.installed && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Hors ligne prêt
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {pack?.chapterCount || 26} chapitres (A→Z) ·{' '}
                      {pack?.vocabCount || 104} fiches · Voix :{' '}
                      {voice?.bestName
                        ? `${voice.bestName}${voice.isLocal ? ' (locale)' : ''}`
                        : `Voix système (${TTS_TEST_PHRASES[lang.code].lang})`}
                    </p>
                    {isDownloading && (
                      <div className="mt-2.5 max-w-xs space-y-1">
                        <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-700 overflow-hidden">
                          <div
                            className="h-full bg-emerald-500 transition-all duration-150"
                            style={{ width: `${downloadProgress}%` }}
                          />
                        </div>
                        <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          Écriture dans IndexedDB & Cache Storage… {downloadProgress}%
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const preset = TTS_TEST_PHRASES[lang.code];
                      setVoiceTestError(null);
                      speakText(preset.text, preset.lang, profile.speechRate, {
                        onDiagnostic: (info) => {
                          setVoiceDiag(info);
                        },
                        onError: (err) => {
                          const friendly =
                            err === 'offline-no-cache'
                              ? 'Hors ligne : connectez-vous une fois en Wi-Fi pour mettre l’audio en cache.'
                              : err === 'audio-load-error'
                              ? 'Impossible de charger l’audio distant.'
                              : err;
                          setVoiceTestError(`Erreur audio (${preset.lang}) : ${friendly}`);
                        },
                      });
                    }}
                    aria-label={`Tester la voix ${lang.name}`}
                    className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>

                  {pack?.installed ? (
                    <button
                      type="button"
                      disabled={downloadingLang !== null}
                      onClick={() => onRemovePack(lang.code)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Supprimer</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={downloadingLang !== null}
                      onClick={() => onDownloadPack(lang.code)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-60"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Télécharger</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Optional Offline Sync Queue & Backup */}
      <section className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              File de synchronisation optionnelle
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {pendingCount} événement(s) en attente · Aucun compte requis
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onExportBackup}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
            >
              <FileJson className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </button>
            {pendingCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllSynced}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50 dark:bg-indigo-500/15 text-xs font-medium text-indigo-700 dark:text-indigo-200 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Simuler sync</span>
              </button>
            )}
            {syncQueue.length > 0 && (
              <button
                type="button"
                onClick={onClearSyncQueue}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-medium text-slate-500 hover:text-rose-600 cursor-pointer"
              >
                Vider
              </button>
            )}
          </div>
        </div>

        {syncQueue.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            La file est vide. Chaque leçon, révision SM-2 ou mise à jour de pack sera enregistrée ici pour une synchronisation cloud future.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-700/60 max-h-48 overflow-y-auto">
            {syncQueue.slice(0, 8).map((item) => (
              <div
                key={item.id}
                className="py-2 flex items-center justify-between gap-3 text-xs"
              >
                <span className="font-mono text-slate-700 dark:text-slate-300 truncate">
                  {item.entityType} · {item.entityId} ({item.action})
                </span>
                <span
                  className={
                    item.status === 'pending'
                      ? 'text-amber-700 dark:text-amber-400 font-medium whitespace-nowrap'
                      : 'text-emerald-700 dark:text-emerald-400 font-medium whitespace-nowrap'
                  }
                >
                  {item.status === 'pending' ? 'En attente' : 'Synchronisé'}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Architecture Offline & Capacitor Packaging Collapsible */}
      <section className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowArchGuide((v) => !v)}
          aria-expanded={showArchGuide}
          className="w-full min-h-[56px] px-6 py-4 flex items-center justify-between gap-4 text-start cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-700/40 transition-colors"
        >
          <span className="inline-flex items-center gap-2.5 text-sm font-semibold text-slate-900 dark:text-white">
            <Smartphone className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span>Architecture offline-first & empaquetage Android / iOS (Capacitor)</span>
          </span>
          {showArchGuide ? (
            <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
          )}
        </button>

        {showArchGuide && (
          <div className="px-6 pb-6 pt-2 border-t border-slate-100 dark:border-slate-700/70 space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            <p>
              <strong>Persistance locale :</strong> Dexie.js pilote IndexedDB (<span className="font-mono text-xs">verba-offline-db-v1</span>) pour les 104 chapitres, la progression, les erreurs, les cartes SM-2 et la file de sync. Le Service Worker <span className="font-mono text-xs">sw.js</span> (<span className="font-mono text-xs">{SW_CACHE_VERSION}</span> · app <span className="font-mono text-xs">{APP_VERSION}</span>) applique une stratégie <em>network-first</em> sur le shell HTML et <em>cache-first</em> sur les ressources.
            </p>
            <p>
              <strong>Audio Web Speech API :</strong> chaque bouton déclenche directement <span className="font-mono text-xs">speechSynthesis.speak()</span> avec la langue forcée (<span className="font-mono text-xs">fr-FR, en-US, es-ES, de-DE</span>) sans bloquer si la liste des voix n’est pas encore chargée.
            </p>
            <div className="rounded-xl bg-slate-900 text-slate-100 p-4 font-mono text-xs overflow-x-auto space-y-1">
              <p>npm install @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios</p>
              <p>npm run build && npx cap sync</p>
              <p>npx cap open android  # ou: npx cap open ios</p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
