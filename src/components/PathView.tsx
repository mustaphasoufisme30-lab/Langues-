import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Download,
  MessageSquare,
  Play,
  Volume2,
  X,
} from 'lucide-react';
import { LANGUAGE_LIST, LANGUAGE_META } from '../data/languages/meta';
import type {
  CEFRPhase,
  Chapter,
  ChapterProgress,
  LanguageCode,
  LanguagePackRecord,
} from '../types';
import { AudioButton } from './AudioButton';
import { LanguageEmblem } from './LanguageEmblem';
import { speakLocal } from '../utils/speech';

interface PathViewProps {
  activeLang: LanguageCode;
  packs: LanguagePackRecord[];
  chapters: Chapter[];
  progress: ChapterProgress[];
  speechRate: 0.7 | 1.0;
  onToggleSpeechRate: () => void;
  onSelectLang: (lang: LanguageCode) => void;
  onStartChapter: (chapter: Chapter) => void;
  onDownloadPack: (lang: LanguageCode) => void;
  downloadingLang: LanguageCode | null;
  downloadProgress: number;
}

const PHASE_FILTERS: ('Toutes' | CEFRPhase)[] = [
  'Toutes',
  'A1',
  'A2',
  'B1',
  'B2',
  'C1/C2',
];

const BANDS: Chapter['band'][] = [
  'Fondations',
  'Quotidien & Structures',
  'Maîtrise & Nuances',
];

export function PathView({
  activeLang,
  packs,
  chapters,
  progress,
  speechRate,
  onToggleSpeechRate,
  onSelectLang,
  onStartChapter,
  onDownloadPack,
  downloadingLang,
  downloadProgress,
}: PathViewProps) {
  const [phaseFilter, setPhaseFilter] = useState<'Toutes' | CEFRPhase>('Toutes');
  const [selectedChapter, setSelectedChapter] = useState<Chapter | null>(null);
  const [previewTab, setPreviewTab] = useState<'vocab' | 'grammar' | 'dialogue'>(
    'vocab'
  );

  const meta = LANGUAGE_META[activeLang];
  const pack = packs.find((p) => p.lang === activeLang);
  const progressMap = useMemo(
    () => new Map(progress.map((p) => [p.key, p])),
    [progress]
  );

  const langChapters = useMemo(
    () =>
      chapters
        .filter((c) => c.lang === activeLang)
        .sort((a, b) => a.order - b.order),
    [chapters, activeLang]
  );

  const filteredChapters = useMemo(
    () =>
      phaseFilter === 'Toutes'
        ? langChapters
        : langChapters.filter((c) => c.phase === phaseFilter),
    [langChapters, phaseFilter]
  );

  const recommendedId = useMemo(
    () => langChapters.find((c) => !progressMap.get(c.id)?.completed)?.id,
    [langChapters, progressMap]
  );

  const handleOpenPreview = (ch: Chapter) => {
    setSelectedChapter(ch);
    setPreviewTab('vocab');
  };

  return (
    <div className="space-y-6">
      {/* Page Title & Language Switch */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Programme complet de A à Z · 26 chapitres progressifs
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Parcours {meta.name}
          </h1>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 self-start">
          {LANGUAGE_LIST.map((l) => {
            const active = l.code === activeLang;
            return (
              <button
                key={l.code}
                type="button"
                onClick={() => {
                  onSelectLang(l.code);
                  setSelectedChapter(null);
                }}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {l.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Pack Not Downloaded State */}
      {!pack?.installed && (
        <div className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 p-8 text-center max-w-xl mx-auto">
          <div className="inline-flex mb-4">
            <LanguageEmblem code={activeLang} size="lg" />
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Le pack {meta.name} n’est pas encore en cache
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Téléchargez les 26 chapitres (A → Z), les fiches de grammaire, le vocabulaire phonétique et les dialogues pour un accès 100 % hors ligne ({meta.estimatedSizeLabel}).
          </p>
          <div className="mt-6 flex flex-col items-center gap-3">
            <button
              type="button"
              disabled={downloadingLang === activeLang}
              onClick={() => onDownloadPack(activeLang)}
              className="min-h-[48px] inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-70 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>
                {downloadingLang === activeLang
                  ? `Téléchargement… ${downloadProgress}%`
                  : `Télécharger le pack complet (${meta.estimatedSizeLabel})`}
              </span>
            </button>
            {downloadingLang === activeLang && (
              <div className="w-64 h-2 rounded-full bg-slate-100 dark:bg-slate-700 overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all duration-150"
                  style={{ width: `${downloadProgress}%` }}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Phase Filter Bar */}
      {pack?.installed && (
        <>
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Filtrer par niveau CECRL">
            {PHASE_FILTERS.map((phase) => {
              const active = phaseFilter === phase;
              return (
                <button
                  key={phase}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setPhaseFilter(phase)}
                  className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-slate-900 text-white dark:bg-indigo-500 dark:text-white'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                  }`}
                >
                  {phase}
                </button>
              );
            })}
          </div>

          {/* Chapters Grouped by Pedagogical Band */}
          <div className="space-y-8">
            {BANDS.map((band) => {
              const items = filteredChapters.filter((c) => c.band === band);
              if (items.length === 0) return null;

              const bandSubtitle =
                band === 'Fondations'
                  ? 'Module A · Alphabet, sons, accents et salutations'
                  : band === 'Quotidien & Structures'
                    ? 'Modules B–M · Verbes essentiels, temps, genres et écoute'
                    : 'Modules N–Z · Idiomes, connecteurs, nuances et bilan';

              return (
                <section key={band} className="space-y-3.5">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                      {band}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {bandSubtitle}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {items.map((ch) => {
                      const prog = progressMap.get(ch.id);
                      const isRecommended = ch.id === recommendedId;
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => handleOpenPreview(ch)}
                          className={`text-start rounded-2xl p-4 sm:p-5 border transition-all cursor-pointer flex items-start gap-4 ${
                            prog?.completed
                              ? 'bg-white dark:bg-slate-800 border-emerald-200 dark:border-emerald-500/30 hover:border-emerald-300'
                              : isRecommended
                                ? 'bg-white dark:bg-slate-800 border-indigo-400 dark:border-indigo-500 ring-1 ring-indigo-500/20'
                                : 'bg-white dark:bg-slate-800 border-slate-200/80 dark:border-slate-700/80 hover:border-slate-300 dark:hover:border-slate-600'
                          }`}
                        >
                          <div
                            className={`w-12 h-12 rounded-xl flex items-center justify-center font-display font-bold text-lg shrink-0 ${
                              prog?.completed
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                                : isRecommended
                                  ? 'bg-indigo-600 text-white'
                                  : 'bg-slate-100 text-slate-800 dark:bg-slate-700 dark:text-slate-100'
                            }`}
                          >
                            {ch.letter}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                {ch.phase} · {ch.estimatedMinutes} min
                                {isRecommended && !prog?.completed
                                  ? ' · Recommandé'
                                  : ''}
                              </span>
                              {prog?.completed && (
                                <span className="inline-flex items-center gap-1 text-xs font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  {prog.bestScore}%
                                </span>
                              )}
                            </div>

                            <h3 className="mt-1 text-base font-semibold text-slate-900 dark:text-white leading-snug">
                              {ch.title}
                            </h3>
                            {ch.titleAr && (
                              <p
                                dir="rtl"
                                lang="ar"
                                className="mt-0.5 font-arabic text-sm font-medium text-indigo-700 dark:text-indigo-300 leading-snug ar-aligned"
                              >
                                {ch.titleAr}
                              </p>
                            )}
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                              {ch.subtitle}
                            </p>
                            {ch.subtitleAr && (
                              <p
                                dir="rtl"
                                lang="ar"
                                className="mt-0.5 font-arabic text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed ar-aligned"
                              >
                                {ch.subtitleAr}
                              </p>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        </>
      )}

      {/* Chapter Preview Drawer / Modal */}
      {selectedChapter && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="chapter-modal-title"
          onClick={() => setSelectedChapter(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-5 sm:p-6 border-b border-slate-200/80 dark:border-slate-800 flex items-start justify-between gap-4">
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-indigo-600 text-white font-display font-bold text-lg flex items-center justify-center shrink-0">
                  {selectedChapter.letter}
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {meta.name} · {selectedChapter.phase} ·{' '}
                    {selectedChapter.band} · {selectedChapter.estimatedMinutes}{' '}
                    min
                  </p>
                  <h2
                    id="chapter-modal-title"
                    className="mt-0.5 text-lg sm:text-xl font-bold text-slate-900 dark:text-white leading-snug"
                  >
                    {selectedChapter.title}
                  </h2>
                  {selectedChapter.titleAr && (
                    <p
                      dir="rtl"
                      lang="ar"
                      className="mt-0.5 font-arabic text-sm sm:text-base font-semibold text-indigo-700 dark:text-indigo-300 leading-snug ar-aligned"
                    >
                      {selectedChapter.titleAr}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedChapter(null)}
                aria-label="Fermer l’aperçu du chapitre"
                className="min-h-[44px] min-w-[44px] -mt-1 -me-1 inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Section Tabs */}
            <div className="px-5 sm:px-6 pt-3 border-b border-slate-200/80 dark:border-slate-800 flex items-center gap-1">
              {[
                { id: 'vocab' as const, label: 'Vocabulaire', icon: Volume2 },
                { id: 'grammar' as const, label: 'Grammaire', icon: BookOpen },
                {
                  id: 'dialogue' as const,
                  label: 'Dialogue',
                  icon: MessageSquare,
                },
              ].map((t) => {
                const Icon = t.icon;
                const active = previewTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setPreviewTab(t.id)}
                    className={`min-h-[44px] inline-flex items-center gap-2 px-3.5 text-sm font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'border-indigo-600 text-indigo-700 dark:border-indigo-400 dark:text-indigo-300'
                        : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Scrollable Body */}
            <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5">
              {selectedChapter.alphabetNote && previewTab === 'vocab' && (
                <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-200/70 dark:border-indigo-400/20 p-4 space-y-2">
                  <p className="text-xs font-semibold text-indigo-800 dark:text-indigo-200">
                    Repères phonétiques & accents
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {selectedChapter.alphabetNote.symbols.map((sym) => (
                      <button
                        key={sym}
                        type="button"
                        onClick={() =>
                          speakLocal(sym, selectedChapter.lang, speechRate)
                        }
                        aria-label={`Écouter le caractère ${sym}`}
                        className="min-h-[38px] min-w-[38px] px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-indigo-200/80 dark:border-indigo-400/25 font-mono text-sm font-medium text-indigo-900 dark:text-indigo-100 hover:bg-indigo-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                      >
                        {sym}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    {selectedChapter.alphabetNote.tip}
                  </p>
                  {selectedChapter.alphabetNote.tipAr && (
                    <p
                      dir="rtl"
                      lang="ar"
                      className="font-arabic text-xs text-indigo-900/90 dark:text-indigo-100/90 leading-relaxed ar-aligned"
                    >
                      {selectedChapter.alphabetNote.tipAr}
                    </p>
                  )}
                </div>
              )}

              {previewTab === 'vocab' && (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {selectedChapter.vocab.map((item) => (
                    <div
                      key={item.id}
                      className="py-3.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {item.term}
                          </span>
                          <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                            {item.phonetic}
                          </span>
                          <span className="text-xs text-slate-400 dark:text-slate-500">
                            {item.partOfSpeech}
                          </span>
                        </div>
                        <p className="mt-0.5 text-sm text-slate-700 dark:text-slate-300">
                          {item.translation}
                        </p>
                        {item.translationAr && (
                          <p
                            dir="rtl"
                            lang="ar"
                            className="mt-0.5 font-arabic text-sm font-medium text-indigo-700 dark:text-indigo-300 ar-aligned leading-relaxed"
                          >
                            {item.translationAr}
                          </p>
                        )}
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 italic">
                          « {item.example} »
                        </p>
                        {item.exampleTranslationAr && (
                          <p
                            dir="rtl"
                            lang="ar"
                            className="mt-0.5 font-arabic text-xs text-slate-500 dark:text-slate-400 ar-aligned leading-relaxed"
                          >
                            {item.exampleTranslationAr}
                          </p>
                        )}
                      </div>
                      <AudioButton
                        text={item.term}
                        lang={selectedChapter.lang}
                        rate={speechRate}
                        phonetic={item.phonetic}
                        compact
                      />
                    </div>
                  ))}
                </div>
              )}

              {previewTab === 'grammar' && (
                <div className="space-y-4">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                      {selectedChapter.grammar.title}
                    </h3>
                    {selectedChapter.grammar.titleAr && (
                      <p
                        dir="rtl"
                        lang="ar"
                        className="mt-0.5 font-arabic text-base font-semibold text-indigo-700 dark:text-indigo-300 ar-aligned"
                      >
                        {selectedChapter.grammar.titleAr}
                      </p>
                    )}
                    <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {selectedChapter.grammar.summary}
                    </p>
                    {selectedChapter.grammar.summaryAr && (
                      <p
                        dir="rtl"
                        lang="ar"
                        className="mt-1 font-arabic text-sm text-slate-600 dark:text-slate-300 leading-relaxed ar-aligned"
                      >
                        {selectedChapter.grammar.summaryAr}
                      </p>
                    )}
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 p-4 font-mono text-sm text-slate-900 dark:text-indigo-200">
                    {selectedChapter.grammar.pattern}
                  </div>
                  <div className="space-y-2.5">
                    {selectedChapter.grammar.examples.map((ex, i) => (
                      <div
                        key={i}
                        className="flex items-start justify-between gap-3 rounded-xl bg-slate-50/60 dark:bg-slate-800/60 p-3.5"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-slate-900 dark:text-white">
                            {ex.target}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {ex.translation}
                          </p>
                          {ex.translationAr && (
                            <p
                              dir="rtl"
                              lang="ar"
                              className="mt-0.5 font-arabic text-xs font-medium text-indigo-700 dark:text-indigo-300 ar-aligned"
                            >
                              {ex.translationAr}
                            </p>
                          )}
                        </div>
                        <AudioButton
                          text={ex.target}
                          lang={selectedChapter.lang}
                          rate={speechRate}
                          compact
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {previewTab === 'dialogue' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Écoutez chaque réplique à vitesse normale ou réduite.
                    </p>
                    <button
                      type="button"
                      onClick={onToggleSpeechRate}
                      className="text-xs font-mono tabular-nums font-medium text-indigo-600 dark:text-indigo-400 cursor-pointer"
                    >
                      Vitesse : {speechRate === 0.7 ? '0.7×' : '1.0×'}
                    </button>
                  </div>
                  {selectedChapter.dialogue.map((line, i) => (
                    <div
                      key={i}
                      className="flex items-start justify-between gap-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 p-4 border border-slate-200/70 dark:border-slate-700/70"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                          {line.speaker}
                        </p>
                        <p className="mt-1 text-sm font-medium text-slate-900 dark:text-white">
                          {line.text}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {line.translation}
                        </p>
                        {line.translationAr && (
                          <p
                            dir="rtl"
                            lang="ar"
                            className="mt-0.5 font-arabic text-xs font-medium text-indigo-700 dark:text-indigo-300 ar-aligned leading-relaxed"
                          >
                            {line.translationAr}
                          </p>
                        )}
                      </div>
                      <AudioButton
                        text={line.text}
                        lang={selectedChapter.lang}
                        rate={speechRate}
                        phonetic={line.phonetic}
                        compact
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer Primary CTA */}
            <div className="p-4 sm:p-5 border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-3 pb-safe">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                5 exercices interactifs
              </span>
              <button
                type="button"
                onClick={() => {
                  const ch = selectedChapter;
                  setSelectedChapter(null);
                  onStartChapter(ch);
                }}
                className="min-h-[48px] inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Play className="w-4 h-4 shrink-0" />
                <span>Lancer la leçon</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
