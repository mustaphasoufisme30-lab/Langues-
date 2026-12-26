import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  RotateCw,
  Search,
  Trash2,
  AlertCircle,
  BookOpen,
} from 'lucide-react';
import { LANGUAGE_META } from '../data/languages/meta';
import {
  countMasteredCards,
  formatIntervalLabel,
  isCardDue,
  previewIntervals,
  type SM2Quality,
} from '../lib/sm2';
import type {
  LanguageCode,
  MistakeRecord,
  SRSCard,
} from '../types';
import { AudioButton } from './AudioButton';
import { LanguageEmblem } from './LanguageEmblem';

interface ReviewViewProps {
  activeLang: LanguageCode;
  srsCards: SRSCard[];
  mistakes: MistakeRecord[];
  speechRate: 0.7 | 1.0;
  onToggleSpeechRate: () => void;
  onReviewCard: (cardId: string, quality: SM2Quality) => Promise<void>;
  onDeleteMistake: (id: number) => Promise<void>;
}

const RATINGS: { quality: SM2Quality; label: string; style: string }[] = [
  {
    quality: 1,
    label: 'À revoir',
    style:
      'border-rose-200 dark:border-rose-500/30 bg-rose-50/80 dark:bg-rose-500/10 text-rose-800 dark:text-rose-200 hover:bg-rose-100 dark:hover:bg-rose-500/20',
  },
  {
    quality: 3,
    label: 'Difficile',
    style:
      'border-amber-200 dark:border-amber-500/30 bg-amber-50/80 dark:bg-amber-500/10 text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-500/20',
  },
  {
    quality: 4,
    label: 'Bien',
    style:
      'border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/80 dark:bg-indigo-500/10 text-indigo-800 dark:text-indigo-200 hover:bg-indigo-100 dark:hover:bg-indigo-500/20',
  },
  {
    quality: 5,
    label: 'Facile',
    style:
      'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/80 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-500/20',
  },
];

export function ReviewView({
  activeLang,
  srsCards,
  mistakes,
  speechRate,
  onToggleSpeechRate,
  onReviewCard,
  onDeleteMistake,
}: ReviewViewProps) {
  const [subTab, setSubTab] = useState<'due' | 'library' | 'mistakes'>('due');
  const [filterLangOnly, setFilterLangOnly] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [practiceAllMode, setPracticeAllMode] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [ratingBusy, setRatingBusy] = useState(false);

  const scopedCards = useMemo(
    () =>
      filterLangOnly
        ? srsCards.filter((c) => c.lang === activeLang)
        : srsCards,
    [srsCards, filterLangOnly, activeLang]
  );

  const dueCards = useMemo(
    () =>
      scopedCards
        .filter((c) => isCardDue(c))
        .sort((a, b) => a.dueDate - b.dueDate),
    [scopedCards]
  );

  const activeDeck = practiceAllMode ? scopedCards : dueCards;
  const currentCard = activeDeck[0] ?? null;

  const masteredCount = useMemo(
    () => countMasteredCards(scopedCards),
    [scopedCards]
  );

  const filteredLibrary = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return scopedCards.slice(0, 60);
    return scopedCards.filter(
      (c) =>
        c.term.toLowerCase().includes(q) ||
        c.translation.toLowerCase().includes(q) ||
        (c.translationAr?.toLowerCase().includes(q) ?? false) ||
        c.phonetic.toLowerCase().includes(q)
    );
  }, [scopedCards, searchQuery]);

  const handleRate = async (quality: SM2Quality) => {
    if (!currentCard || ratingBusy) return;
    setRatingBusy(true);
    await onReviewCard(currentCard.id, quality);
    setFlipped(false);
    setRatingBusy(false);
  };

  const intervals = currentCard ? previewIntervals(currentCard) : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Répétition espacée SM-2 · Calculs et historique 100 % locaux
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Révision intelligente
          </h1>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 self-start">
          <button
            type="button"
            onClick={() => setFilterLangOnly(false)}
            className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              !filterLangOnly
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Toutes langues
          </button>
          <button
            type="button"
            onClick={() => setFilterLangOnly(true)}
            className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              filterLangOnly
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {LANGUAGE_META[activeLang].shortLabel} uniquement
          </button>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-200/80 dark:border-slate-800" role="tablist">
        {[
          { id: 'due' as const, label: `Cartes dues (${dueCards.length})` },
          { id: 'library' as const, label: `Bibliothèque (${scopedCards.length})` },
          { id: 'mistakes' as const, label: `Erreurs (${mistakes.length})` },
        ].map((tab) => {
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubTab(tab.id)}
              className={`min-h-[44px] px-4 text-sm font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'border-indigo-600 text-indigo-700 dark:border-indigo-400 dark:text-indigo-300'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Mini Stats Row */}
      <div className="grid grid-cols-3 gap-3.5 max-w-xl">
        <div className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">À revoir</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
            {dueCards.length}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Maîtrisées</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {masteredCount}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Deck total</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-slate-900 dark:text-white">
            {scopedCards.length}
          </p>
        </div>
      </div>

      {/* TAB 1: Due SRS Flashcard Session */}
      {subTab === 'due' && (
        <div className="max-w-2xl">
          {!currentCard ? (
            <div className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 p-8 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                Toutes vos révisions dues sont à jour !
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
                L’algorithme SM-2 reprogrammera automatiquement vos prochaines cartes au moment idéal pour la mémorisation durable.
              </p>
              {scopedCards.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setPracticeAllMode(true);
                    setFlipped(false);
                  }}
                  className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Révision libre du deck</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              {/* 3D Flashcard */}
              <div className="perspective-1000">
                <div
                  className={`relative min-h-[350px] w-full transition-transform duration-300 transform-style-3d ${
                    flipped ? 'rotate-y-180' : ''
                  }`}
                >
                  {/* Front */}
                  <div className="absolute inset-0 backface-hidden rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-6 sm:p-8 flex flex-col justify-between shadow-xs">
                    <div className="flex items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                        <LanguageEmblem code={currentCard.lang} size="sm" />
                        <span>
                          {LANGUAGE_META[currentCard.lang].name} · Chapitre{' '}
                          {currentCard.letter}
                        </span>
                      </span>
                      <span className="text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500">
                        EF {currentCard.easeFactor.toFixed(2)}
                      </span>
                    </div>

                    <div className="text-center space-y-3 py-6">
                      <p className="text-3xl sm:text-4xl font-display font-bold text-slate-900 dark:text-white">
                        {currentCard.term}
                      </p>
                      <p className="font-mono text-sm text-indigo-600 dark:text-indigo-400">
                        {currentCard.phonetic}
                      </p>
                      <div className="pt-2 flex justify-center">
                        <AudioButton
                          text={currentCard.term}
                          lang={currentCard.lang}
                          rate={speechRate}
                          phonetic={currentCard.phonetic}
                          showRateControl
                          onRateToggle={onToggleSpeechRate}
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setFlipped(true)}
                      className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-500 text-white text-sm font-semibold transition-colors cursor-pointer"
                    >
                      <RotateCw className="w-4 h-4" />
                      <span>Afficher la réponse</span>
                    </button>
                  </div>

                  {/* Back */}
                  <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-2xl bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-500/40 p-6 sm:p-8 flex flex-col justify-between shadow-xs">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-medium text-indigo-700 dark:text-indigo-300">
                        {currentCard.term} · {currentCard.phonetic}
                      </span>
                      <button
                        type="button"
                        onClick={() => setFlipped(false)}
                        className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                      >
                        Retourner
                      </button>
                    </div>

                    <div className="space-y-2.5 py-3 text-center">
                      <p className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">
                        {currentCard.translation}
                      </p>
                      {currentCard.translationAr && (
                        <p
                          dir="rtl"
                          lang="ar"
                          className="font-arabic text-lg sm:text-xl font-semibold text-indigo-700 dark:text-indigo-300 leading-snug"
                        >
                          {currentCard.translationAr}
                        </p>
                      )}
                      <div className="pt-1.5 space-y-1">
                        <p className="text-sm text-slate-700 dark:text-slate-200 italic">
                          « {currentCard.example} »
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {currentCard.exampleTranslation}
                        </p>
                        {currentCard.exampleTranslationAr && (
                          <p
                            dir="rtl"
                            lang="ar"
                            className="font-arabic text-xs text-indigo-700/90 dark:text-indigo-300/90 leading-relaxed"
                          >
                            {currentCard.exampleTranslationAr}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {RATINGS.map((r) => (
                        <button
                          key={r.quality}
                          type="button"
                          disabled={ratingBusy}
                          onClick={() => handleRate(r.quality)}
                          className={`min-h-[54px] rounded-xl border px-2 py-2 flex flex-col items-center justify-center transition-colors cursor-pointer ${r.style}`}
                        >
                          <span className="text-xs font-semibold">{r.label}</span>
                          <span className="mt-0.5 text-[11px] font-mono tabular-nums opacity-80">
                            {intervals ? intervals[r.quality] : ''}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {practiceAllMode && dueCards.length === 0 && (
                <button
                  type="button"
                  onClick={() => setPracticeAllMode(false)}
                  className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                >
                  Quitter la révision libre
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Searchable Vocabulary Library */}
      {subTab === 'library' && (
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <label htmlFor="vocab-search" className="sr-only">
              Rechercher un mot ou une traduction
            </label>
            <input
              id="vocab-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher un mot, traduction ou API…"
              className="w-full min-h-[44px] ps-10 pe-4 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 divide-y divide-slate-100 dark:divide-slate-700/70">
            {filteredLibrary.length === 0 ? (
              <p className="p-6 text-sm text-slate-500 dark:text-slate-400 text-center">
                Aucun terme trouvé pour « {searchQuery} ».
              </p>
            ) : (
              filteredLibrary.map((card) => (
                <div
                  key={card.id}
                  className="p-4 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {card.term}
                      </span>
                      <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        {card.phonetic}
                      </span>
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      {card.translation}
                    </p>
                    {card.translationAr && (
                      <p
                        dir="rtl"
                        lang="ar"
                        className="mt-0.5 font-arabic text-sm font-medium text-indigo-700 dark:text-indigo-300 ar-aligned leading-relaxed"
                      >
                        {card.translationAr}
                      </p>
                    )}
                    <p className="mt-0.5 text-xs text-slate-400 dark:text-slate-500 font-mono tabular-nums">
                      {LANGUAGE_META[card.lang].shortLabel} · Ch. {card.letter} · Prochaine revue :{' '}
                      {isCardDue(card) ? 'Maintenant' : formatIntervalLabel(card.interval)}
                    </p>
                  </div>
                  <AudioButton
                    text={card.term}
                    lang={card.lang}
                    rate={speechRate}
                    phonetic={card.phonetic}
                    compact
                  />
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Logged Mistakes */}
      {subTab === 'mistakes' && (
        <div className="space-y-3 max-w-3xl">
          {mistakes.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 p-8 text-center">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Aucune erreur enregistrée pour le moment. Vos faux pas pendant les leçons apparaîtront ici pour une révision ciblée.
              </p>
            </div>
          ) : (
            mistakes.map((m) => (
              <article
                key={m.id}
                className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 p-5 flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center gap-2 text-xs text-rose-700 dark:text-rose-400 font-medium">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {LANGUAGE_META[m.lang].name} · Chapitre {m.letter}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {m.prompt}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Votre réponse : <span className="line-through text-rose-600 dark:text-rose-400">{m.userAnswer}</span>{' '}
                    · Attendu : <span className="font-semibold text-emerald-700 dark:text-emerald-400">{m.expectedAnswer}</span>
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {m.explanation}
                  </p>
                </div>

                {m.id !== undefined && (
                  <button
                    type="button"
                    onClick={() => onDeleteMistake(m.id!)}
                    aria-label={`Marquer comme comprise l'erreur « ${m.expectedAnswer} »`}
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </article>
            ))
          )}
        </div>
      )}
    </div>
  );
}
