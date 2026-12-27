import {
  ArrowRight,
  CheckCircle2,
  Download,
  Flame,
  Layers,
  Sparkles,
  Trophy,
  Target,
} from 'lucide-react';
import { LANGUAGE_LIST, LANGUAGE_META } from '../data/languages/meta';
import {
  calculateMasteryPercent,
  formatBytes,
  summarizeByPhase,
} from '../lib/progress';
import { isCardDue } from '../lib/sm2';
import type {
  ActiveTab,
  Chapter,
  ChapterProgress,
  LanguageCode,
  LanguagePackRecord,
  SRSCard,
  UserProfile,
} from '../types';
import { LanguageEmblem } from './LanguageEmblem';
import { PWAInstallButton } from './PWAInstallButton';

interface HomeViewProps {
  profile: UserProfile;
  packs: LanguagePackRecord[];
  chapters: Chapter[];
  progress: ChapterProgress[];
  srsCards: SRSCard[];
  onSelectLang: (lang: LanguageCode) => void;
  onStartChapter: (chapter: Chapter) => void;
  onNavigate: (tab: ActiveTab) => void;
  onDownloadPack: (lang: LanguageCode) => void;
  downloadingLang: LanguageCode | null;
  downloadProgress: number;
}

export function HomeView({
  profile,
  packs,
  chapters,
  progress,
  srsCards,
  onSelectLang,
  onStartChapter,
  onNavigate,
  onDownloadPack,
  downloadingLang,
  downloadProgress,
}: HomeViewProps) {
  const activeMeta = LANGUAGE_META[profile.activeLang];
  const activePack = packs.find((p) => p.lang === profile.activeLang);
  const activeChapters = chapters
    .filter((c) => c.lang === profile.activeLang)
    .sort((a, b) => a.order - b.order);

  const progressMap = new Map(progress.map((p) => [p.key, p]));
  const activeProgressList = progress.filter((p) => p.lang === profile.activeLang);
  const completedCount = activeProgressList.filter((p) => p.completed).length;
  const masteryPct = calculateMasteryPercent(
    activePack?.chapterCount || 26,
    activeProgressList
  );

  const nextChapter =
    activeChapters.find((c) => !progressMap.get(c.id)?.completed) ??
    activeChapters[0];

  const dueCardsTotal = srsCards.filter((c) => isCardDue(c)).length;
  const dueCardsActive = srsCards.filter(
    (c) => c.lang === profile.activeLang && isCardDue(c)
  ).length;

  const dailyPct = Math.min(
    100,
    Math.round((profile.todayXp / Math.max(10, profile.dailyGoalXp)) * 100)
  );

  const phaseSummary = summarizeByPhase(
    activeChapters,
    progressMap,
    profile.activeLang
  );

  const isDownloadingActive = downloadingLang === profile.activeLang;

  return (
    <div className="space-y-8">
      {/* Header Greeting */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Bonjour {profile.displayName} · Progression locale synchronisée
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Votre studio {activeMeta.name}
          </h1>
        </div>
        <div className="flex items-center gap-4 text-xs font-medium text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            {activePack?.installed ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <Download className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
            )}
            <span>
              {activePack?.installed
                ? `Hors ligne prêt · ${formatBytes(activePack.sizeBytes)}`
                : 'Pack non téléchargé'}
            </span>
          </span>
        </div>
      </div>

      {/* Prominent PWA Install Banner (auto-hides once installed in standalone mode) */}
      <PWAInstallButton variant="banner" />

      {/* Primary Hero Card + Daily Goal Split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
        <section className="lg:col-span-2 rounded-2xl bg-slate-900 dark:bg-indigo-950/90 text-white p-6 sm:p-8 flex flex-col justify-between border border-slate-800 dark:border-indigo-500/25">
          <div>
            <div className="flex items-center gap-3 text-sm text-slate-300">
              <LanguageEmblem code={profile.activeLang} size="sm" />
              <span>
                {activeMeta.nativeName} ·{' '}
                {nextChapter ? `Chapitre ${nextChapter.letter} · ${nextChapter.phase}` : 'Parcours A → Z'}
              </span>
            </div>

            {activePack?.installed && nextChapter ? (
              <>
                <h2 className="mt-4 text-2xl sm:text-3xl font-bold tracking-tight text-white">
                  {nextChapter.letter}. {nextChapter.title}
                </h2>
                {nextChapter.titleAr && (
                  <p
                    dir="rtl"
                    lang="ar"
                    className="mt-1 font-arabic ar-aligned text-lg sm:text-xl font-semibold text-indigo-200/95 leading-snug"
                  >
                    {nextChapter.titleAr}
                  </p>
                )}
                <p className="mt-2 text-sm sm:text-base text-slate-300 max-w-xl leading-relaxed">
                  {nextChapter.subtitle}
                </p>
                {nextChapter.subtitleAr && (
                  <p
                    dir="rtl"
                    lang="ar"
                    className="mt-1 font-arabic ar-aligned text-sm text-slate-300/90 max-w-xl leading-relaxed"
                  >
                    {nextChapter.subtitleAr}
                  </p>
                )}
              </>
            ) : (
              <>
                <h2 className="mt-4 text-2xl sm:text-3xl font-bold tracking-tight text-white">
                  Télécharger le pack {activeMeta.name}
                </h2>
                <p className="mt-2 text-sm sm:text-base text-slate-300 max-w-xl leading-relaxed">
                  Stockez les 26 chapitres de A à Z, le vocabulaire, les dialogues et les 130 exercices dans votre appareil pour apprendre sans connexion.
                </p>
              </>
            )}
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            {activePack?.installed && nextChapter ? (
              <>
                <button
                  type="button"
                  onClick={() => onStartChapter(nextChapter)}
                  className="min-h-[48px] inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>Reprendre la leçon</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('path')}
                  className="min-h-[48px] inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>Explorer A → Z</span>
                </button>
              </>
            ) : (
              <div className="w-full max-w-md space-y-2.5">
                <button
                  type="button"
                  disabled={isDownloadingActive}
                  onClick={() => onDownloadPack(profile.activeLang)}
                  className="min-h-[48px] inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-70 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>
                    {isDownloadingActive
                      ? `Mise en cache… ${downloadProgress}%`
                      : `Télécharger (${activeMeta.estimatedSizeLabel})`}
                  </span>
                </button>
                {isDownloadingActive && (
                  <div className="h-2 rounded-full bg-white/15 overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 transition-all duration-150"
                      style={{ width: `${downloadProgress}%` }}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Daily Goal & SRS Quick Card */}
        <section className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Objectif quotidien
              </h2>
              <Target className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            </div>

            <div className="mt-4 flex items-baseline gap-1.5">
              <span className="text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                {profile.todayXp}
              </span>
              <span className="text-sm font-mono tabular-nums text-slate-500 dark:text-slate-400">
                / {profile.dailyGoalXp} XP
              </span>
            </div>

            <div className="mt-3 h-2.5 rounded-full bg-slate-100 dark:bg-slate-700 overflow-hidden">
              <div
                className="h-full rounded-full bg-indigo-600 dark:bg-indigo-400 transition-all duration-300"
                style={{ width: `${dailyPct}%` }}
              />
            </div>

            <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {dailyPct >= 100
                ? 'Objectif atteint aujourd’hui. Continuez sur votre lancée !'
                : `Plus que ${Math.max(0, profile.dailyGoalXp - profile.todayXp)} XP pour valider votre série.`}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('review')}
            className="mt-6 w-full min-h-[44px] flex items-center justify-between px-4 py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-900/60 dark:hover:bg-slate-700/70 border border-slate-200/80 dark:border-slate-700 text-sm font-medium text-slate-800 dark:text-slate-100 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span>Réviser (SM-2)</span>
            </span>
            <span className="text-xs font-mono tabular-nums font-semibold text-indigo-700 dark:text-indigo-300">
              {dueCardsActive > 0 ? `${dueCardsActive} dues` : `${dueCardsTotal} total`}
            </span>
          </button>
        </section>
      </div>

      {/* 4-Column Metric Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4" aria-label="Indicateurs de progression">
        <div className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Série quotidienne</span>
            <Flame className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {profile.streak} j
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Record : {profile.longestStreak} jours
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>XP total</span>
            <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {profile.xp}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            4 langues cumulées
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Maîtrise {activeMeta.shortLabel}</span>
            <Trophy className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {masteryPct} %
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {completedCount} / {activePack?.chapterCount || 26} chapitres
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Cartes dues</span>
            <Layers className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {dueCardsTotal}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {dueCardsActive} en {activeMeta.name.toLowerCase()}
          </p>
        </div>
      </section>

      {/* 4 Languages Selector Grid */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Vos 4 langues hors ligne
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('offline')}
            className="text-sm font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer whitespace-nowrap"
          >
            Gérer les packs
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {LANGUAGE_LIST.map((lang) => {
            const pack = packs.find((p) => p.lang === lang.code);
            const langProg = progress.filter((p) => p.lang === lang.code);
            const langMastery = calculateMasteryPercent(
              pack?.chapterCount || 26,
              langProg
            );
            const isActive = profile.activeLang === lang.code;
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => onSelectLang(lang.code)}
                className={`text-start rounded-2xl p-5 border transition-all cursor-pointer flex flex-col justify-between ${
                  isActive
                    ? 'bg-white dark:bg-slate-800 border-indigo-500 ring-1 ring-indigo-500/30 shadow-xs'
                    : 'bg-white dark:bg-slate-800 border-slate-200/80 dark:border-slate-700/80 hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <LanguageEmblem code={lang.code} size="md" />
                    <span className="text-xs font-mono tabular-nums font-medium text-slate-500 dark:text-slate-400">
                      {langMastery} %
                    </span>
                  </div>
                  <h3 className="mt-3.5 text-base font-semibold text-slate-900 dark:text-white">
                    {lang.name}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {pack?.installed
                      ? `Hors ligne prêt · ${formatBytes(pack.sizeBytes)}`
                      : `À télécharger · ${lang.estimatedSizeLabel}`}
                  </p>
                </div>

                <div className="mt-4 h-1.5 rounded-full bg-slate-100 dark:bg-slate-700 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.max(langMastery, pack?.installed ? 4 : 0)}%`,
                      backgroundColor: lang.accentHex,
                    }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* CEFR Phase Roadmap Summary */}
      {activePack?.installed && activeChapters.length > 0 && (
        <section className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Progression A1 → C1/C2 ({activeMeta.name})
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              26 chapitres · 5 types d’exercices par leçon
            </span>
          </div>

          <div className="mt-5 grid grid-cols-2 sm:grid-cols-5 gap-4">
            {phaseSummary.map((item) => (
              <div key={item.phase} className="space-y-2">
                <div className="flex items-baseline justify-between text-xs">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {item.phase}
                  </span>
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {item.completed}/{item.total}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-700 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400 transition-all duration-300"
                    style={{ width: `${item.percent}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
