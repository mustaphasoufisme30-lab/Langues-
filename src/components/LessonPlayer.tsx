import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  RotateCcw,
  Trophy,
  X,
  XCircle,
} from 'lucide-react';
import { LANGUAGE_META } from '../data/languages/meta';
import {
  checkWordOrderAnswer,
  gradeDictation,
} from '../lib/progress';
import type {
  Chapter,
  Exercise,
  MistakeRecord,
} from '../types';
import { AudioButton } from './AudioButton';

interface LessonPlayerProps {
  chapter: Chapter;
  speechRate: 0.7 | 1.0;
  onToggleSpeechRate: () => void;
  onExit: () => void;
  onComplete: (result: {
    chapter: Chapter;
    scorePercent: number;
    mistakes: Omit<MistakeRecord, 'id' | 'timestamp'>[];
  }) => Promise<number>;
  onNextChapter?: () => void;
}

interface FeedbackState {
  isCorrect: boolean;
  message: string;
  explanation: string;
  explanationAr?: string;
}

const TYPE_LABELS: Record<Exercise['type'], string> = {
  mcq: 'Choix multiple',
  word_order: 'Reconstruction de phrase',
  dictation: 'Dictée audio locale',
  matching: 'Association par paires',
  true_false: 'Vrai ou Faux',
};

function shuffleDeterministic<T>(items: T[], seed: string): T[] {
  const copy = [...items];
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  for (let i = copy.length - 1; i > 0; i--) {
    h = (h * 1664525 + 1013904223) >>> 0;
    const j = h % (i + 1);
    const t = copy[i];
    copy[i] = copy[j];
    copy[j] = t;
  }
  return copy;
}

export function LessonPlayer({
  chapter,
  speechRate,
  onToggleSpeechRate,
  onExit,
  onComplete,
  onNextChapter,
}: LessonPlayerProps) {
  const meta = LANGUAGE_META[chapter.lang];
  const exercises = chapter.exercises;

  const [index, setIndex] = useState(0);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [mistakes, setMistakes] = useState<
    Omit<MistakeRecord, 'id' | 'timestamp'>[]
  >([]);
  const [finished, setFinished] = useState(false);
  const [earnedXp, setEarnedXp] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  // Per-exercise state
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [selectedWordIds, setSelectedWordIds] = useState<number[]>([]);
  const [dictationInput, setDictationInput] = useState('');
  const [tfChoice, setTfChoice] = useState<boolean | null>(null);

  // Matching state
  const [matchLeft, setMatchLeft] = useState<string | null>(null);
  const [matchedKeys, setMatchedKeys] = useState<string[]>([]);
  const [matchErrorPair, setMatchErrorPair] = useState<boolean>(false);

  const current = exercises[index];
  const progressPct = finished
    ? 100
    : Math.round(((index + (feedback ? 1 : 0)) / exercises.length) * 100);

  const matchingRightItems = useMemo(() => {
    if (current?.type !== 'matching') return [];
    return shuffleDeterministic(
      current.pairs.map((p) => p.right),
      `${current.id}:right`
    );
  }, [current]);

  const resetInputs = () => {
    setFeedback(null);
    setSelectedOption(null);
    setSelectedWordIds([]);
    setDictationInput('');
    setTfChoice(null);
    setMatchLeft(null);
    setMatchedKeys([]);
    setMatchErrorPair(false);
  };

  const recordOutcome = (
    isCorrect: boolean,
    explanation: string,
    expectedAnswer: string,
    userAnswer: string,
    customMessage?: string
  ) => {
    if (isCorrect) {
      setCorrectCount((c) => c + 1);
    } else {
      setMistakes((prev) => [
        ...prev,
        {
          lang: chapter.lang,
          letter: chapter.letter,
          exerciseId: current.id,
          type: current.type,
          prompt: current.prompt,
          expectedAnswer,
          userAnswer,
          explanation,
        },
      ]);
    }
    setFeedback({
      isCorrect,
      message:
        customMessage ?? (isCorrect ? 'Exact ! Bien joué.' : 'Pas tout à fait.'),
      explanation,
      explanationAr: current.explanationAr,
    });
  };

  const handleCheck = () => {
    if (feedback) return;

    if (current.type === 'mcq') {
      if (selectedOption === null) return;
      const ok = selectedOption === current.correctIndex;
      recordOutcome(
        ok,
        current.explanation,
        current.options[current.correctIndex],
        current.options[selectedOption]
      );
      return;
    }

    if (current.type === 'word_order') {
      if (selectedWordIds.length === 0) return;
      const chosenTokens = selectedWordIds.map((id) => current.tokens[id]);
      const ok = checkWordOrderAnswer(chosenTokens, current.correctOrder);
      recordOutcome(
        ok,
        current.explanation,
        current.correctOrder.join(' '),
        chosenTokens.join(' ')
      );
      return;
    }

    if (current.type === 'dictation') {
      if (!dictationInput.trim()) return;
      const result = gradeDictation(dictationInput, current.expectedAnswer);
      const customMessage = result.isCorrect
        ? 'Dictée parfaite !'
        : result.isNearMiss
          ? 'Presque ! Vérifiez un caractère ou un accent.'
          : 'Voici la graphie exacte.';
      recordOutcome(
        result.isCorrect,
        current.explanation,
        current.expectedAnswer,
        dictationInput.trim(),
        customMessage
      );
      return;
    }

    if (current.type === 'true_false') {
      if (tfChoice === null) return;
      const ok = tfChoice === current.isTrue;
      recordOutcome(
        ok,
        current.explanation,
        current.isTrue ? 'Vrai' : 'Faux',
        tfChoice ? 'Vrai' : 'Faux'
      );
    }
  };

  const handleMatchRight = (rightText: string) => {
    if (current.type !== 'matching' || !matchLeft || feedback) return;
    const expected = current.pairs.find((p) => p.left === matchLeft)?.right;
    if (expected === rightText) {
      const nextMatched = [...matchedKeys, matchLeft];
      setMatchedKeys(nextMatched);
      setMatchLeft(null);
      setMatchErrorPair(false);

      if (nextMatched.length === current.pairs.length) {
        recordOutcome(
          true,
          current.explanation,
          current.pairs.map((p) => `${p.left} = ${p.right}`).join(' · '),
          'Toutes les paires associées',
          'Toutes les paires trouvées !'
        );
      }
    } else {
      setMatchErrorPair(true);
      window.setTimeout(() => setMatchErrorPair(false), 450);
    }
  };

  const handleNext = async () => {
    if (index + 1 < exercises.length) {
      setIndex((i) => i + 1);
      resetInputs();
      return;
    }

    setSaving(true);
    const scorePercent = Math.round((correctCount / exercises.length) * 100);
    const xp = await onComplete({
      chapter,
      scorePercent,
      mistakes,
    });
    setEarnedXp(xp);
    setFinished(true);
    setSaving(false);
  };

  const canCheck =
    !feedback &&
    ((current.type === 'mcq' && selectedOption !== null) ||
      (current.type === 'word_order' && selectedWordIds.length > 0) ||
      (current.type === 'dictation' && dictationInput.trim().length > 0) ||
      (current.type === 'true_false' && tfChoice !== null));

  const scorePercent = Math.round((correctCount / exercises.length) * 100);

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0F172A] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Top Distraction-Free Progress Header */}
      <header className="sticky top-0 z-20 bg-[#F8FAFC]/95 dark:bg-[#0F172A]/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 px-4 sm:px-6 h-16 flex items-center gap-4">
        <button
          type="button"
          onClick={onExit}
          aria-label="Quitter la leçon"
          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex-1 max-w-2xl mx-auto flex items-center gap-3">
          <div className="flex-1 h-2.5 rounded-full bg-slate-200/90 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-indigo-600 dark:bg-indigo-400 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <span className="text-xs font-mono tabular-nums font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
            {finished ? `${exercises.length}/${exercises.length}` : `${index + 1}/${exercises.length}`}
          </span>
        </div>

        <span className="hidden sm:inline text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
          {meta.shortLabel} · Chapitre {chapter.letter}
        </span>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col justify-center max-w-2xl w-full mx-auto px-4 sm:px-6 py-8">
        {finished ? (
          <div className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 p-8 text-center space-y-6">
            <div className="w-16 h-16 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center">
              <Trophy className="w-8 h-8" />
            </div>

            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {meta.name} · Chapitre {chapter.letter} terminé
              </p>
              <h1 className="mt-1 text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                {scorePercent >= 80
                  ? 'Excellent travail !'
                  : 'Chapitre enregistré'}
              </h1>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                Votre progression et le vocabulaire SM-2 ont été sauvegardés hors ligne dans IndexedDB.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 p-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">Score</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {scorePercent}%
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 p-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">XP gagné</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                  +{earnedXp ?? 0}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 p-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">Erreurs</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {mistakes.length}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={onExit}
                className="w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              >
                Retour au parcours
              </button>
              {onNextChapter && (
                <button
                  type="button"
                  onClick={onNextChapter}
                  className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  <span>Chapitre suivant</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div>
              <p className="text-xs font-medium text-indigo-700 dark:text-indigo-400">
                {TYPE_LABELS[current.type]} · {chapter.letter}. {chapter.title}
              </p>
              <h1 className="mt-1.5 text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug">
                {current.prompt}
              </h1>
              {current.promptAr && (
                <p
                  dir="rtl"
                  lang="ar"
                  className="mt-1 font-arabic text-base sm:text-lg font-semibold text-indigo-700 dark:text-indigo-300 leading-snug ar-aligned"
                >
                  {current.promptAr}
                </p>
              )}
            </div>

            {/* Optional Local Audio Controls */}
            {current.audioText && (
              <div className="flex flex-wrap items-center gap-3">
                <AudioButton
                  text={current.audioText}
                  lang={chapter.lang}
                  rate={speechRate}
                  ariaLabel={
                    current.type === 'dictation'
                      ? 'Écouter l’audio à transcrire'
                      : current.type === 'word_order'
                        ? 'Écouter la phrase modèle'
                        : 'Écouter l’extrait audio'
                  }
                  phonetic={
                    current.type === 'dictation'
                      ? current.phoneticHint
                      : chapter.vocab.find((v) => v.term === current.audioText)
                          ?.phonetic ??
                        chapter.dialogue.find((d) => d.text === current.audioText)
                          ?.phonetic ??
                        (current.type === 'mcq'
                          ? chapter.vocab[0]?.phonetic
                          : undefined)
                  }
                  showRateControl
                  onRateToggle={onToggleSpeechRate}
                />
              </div>
            )}

            {/* 1. MCQ */}
            {current.type === 'mcq' && (
              <div className="space-y-2.5">
                {current.options.map((opt, idx) => {
                  const isSelected = selectedOption === idx;
                  const isRight = feedback && idx === current.correctIndex;
                  const isWrongSelected =
                    feedback && isSelected && !feedback.isCorrect;

                  let cls =
                    'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-slate-300 dark:hover:border-slate-600';
                  if (isRight) {
                    cls =
                      'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-500 text-emerald-900 dark:text-emerald-200';
                  } else if (isWrongSelected) {
                    cls =
                      'bg-rose-50 dark:bg-rose-500/15 border-rose-500 text-rose-900 dark:text-rose-200';
                  } else if (isSelected) {
                    cls =
                      'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-500 text-indigo-900 dark:text-indigo-100';
                  }

                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={Boolean(feedback)}
                      onClick={() => setSelectedOption(idx)}
                      className={`w-full min-h-[54px] text-start px-5 py-3.5 rounded-2xl border text-sm sm:text-base font-medium transition-colors cursor-pointer flex items-center justify-between gap-3 ${cls}`}
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <span className="block">{opt}</span>
                        {current.optionsAr?.[idx] && (
                          <span
                            dir="rtl"
                            lang="ar"
                            className="block font-arabic text-xs sm:text-sm opacity-90 ar-aligned leading-relaxed"
                          >
                            {current.optionsAr[idx]}
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-mono text-slate-400 shrink-0">
                        {idx + 1}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* 2. Word Order */}
            {current.type === 'word_order' && (
              <div className="space-y-5">
                <div className="space-y-0.5">
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Indice : {current.translationHint}
                  </p>
                  {current.translationHintAr && (
                    <p
                      dir="rtl"
                      lang="ar"
                      className="font-arabic text-sm text-indigo-700 dark:text-indigo-300 ar-aligned"
                    >
                      تلميح: {current.translationHintAr}
                    </p>
                  )}
                </div>

                {/* Built Sentence Area */}
                <div className="min-h-[76px] rounded-2xl bg-white dark:bg-slate-800 border border-dashed border-slate-300 dark:border-slate-600 p-4 flex flex-wrap gap-2 items-center">
                  {selectedWordIds.length === 0 ? (
                    <span className="text-sm text-slate-400 dark:text-slate-500">
                      Cliquez sur les mots ci-dessous dans le bon ordre…
                    </span>
                  ) : (
                    selectedWordIds.map((tokIdx) => (
                      <button
                        key={tokIdx}
                        type="button"
                        disabled={Boolean(feedback)}
                        onClick={() =>
                          setSelectedWordIds((ids) =>
                            ids.filter((id) => id !== tokIdx)
                          )
                        }
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium cursor-pointer transition-transform active:scale-95"
                      >
                        {current.tokens[tokIdx]}
                      </button>
                    ))
                  )}
                </div>

                {/* Available Word Bank */}
                <div className="flex flex-wrap gap-2">
                  {current.tokens.map((tok, tokIdx) => {
                    const used = selectedWordIds.includes(tokIdx);
                    return (
                      <button
                        key={tokIdx}
                        type="button"
                        disabled={used || Boolean(feedback)}
                        onClick={() =>
                          setSelectedWordIds((ids) => [...ids, tokIdx])
                        }
                        className={`min-h-[42px] px-4 py-2 rounded-xl border text-sm font-medium transition-all cursor-pointer ${
                          used
                            ? 'bg-slate-100 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-transparent select-none cursor-default'
                            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-indigo-400'
                        }`}
                      >
                        {tok}
                      </button>
                    );
                  })}
                </div>

                {selectedWordIds.length > 0 && !feedback && (
                  <button
                    type="button"
                    onClick={() => setSelectedWordIds([])}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Réinitialiser
                  </button>
                )}
              </div>
            )}

            {/* 3. Dictation */}
            {current.type === 'dictation' && (
              <div className="space-y-4">
                <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 p-4 text-sm text-slate-600 dark:text-slate-300 flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <span className="block">Sens : {current.translationHint}</span>
                    {current.translationHintAr && (
                      <span
                        dir="rtl"
                        lang="ar"
                        className="block font-arabic text-sm font-medium text-indigo-700 dark:text-indigo-300 ar-aligned"
                      >
                        المعنى: {current.translationHintAr}
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400 shrink-0">
                    {current.phoneticHint}
                  </span>
                </div>

                <div>
                  <label
                    htmlFor="dictation-input"
                    className="sr-only"
                  >
                    Votre réponse écrite
                  </label>
                  <input
                    id="dictation-input"
                    type="text"
                    autoComplete="off"
                    disabled={Boolean(feedback)}
                    value={dictationInput}
                    onChange={(e) => setDictationInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && canCheck) handleCheck();
                    }}
                    placeholder="Tapez ce que vous entendez…"
                    className="w-full min-h-[52px] rounded-2xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 px-4 py-3 text-base text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                {/* Special Character Helper Buttons (é, ñ, ü, ß, ¿…) */}
                <div className="flex flex-wrap gap-1.5">
                  {current.specialChars.map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      disabled={Boolean(feedback)}
                      onClick={() => setDictationInput((v) => v + ch)}
                      aria-label={`Insérer le caractère ${ch}`}
                      className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      {ch}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 4. Matching Pairs */}
            {current.type === 'matching' && (
              <div className="space-y-3">
                {matchErrorPair && (
                  <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                    Cette paire ne correspond pas, essayez une autre combinaison.
                  </p>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2.5">
                    {current.pairs.map((pair) => {
                      const matched = matchedKeys.includes(pair.left);
                      const selected = matchLeft === pair.left;
                      return (
                        <button
                          key={pair.left}
                          type="button"
                          disabled={matched || Boolean(feedback)}
                          onClick={() => setMatchLeft(pair.left)}
                          className={`w-full min-h-[52px] px-3.5 py-2.5 rounded-xl border text-sm font-medium transition-all cursor-pointer text-start ${
                            matched
                              ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-400 text-emerald-800 dark:text-emerald-300 opacity-75 cursor-default'
                              : selected
                                ? 'bg-indigo-600 border-indigo-600 text-white'
                                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-indigo-400'
                          }`}
                        >
                          {pair.left}
                        </button>
                      );
                    })}
                  </div>
                  <div className="space-y-2.5">
                    {matchingRightItems.map((rightText) => {
                      const pairObj = current.pairs.find(
                        (p) => p.right === rightText
                      );
                      const owner = pairObj?.left;
                      const matched = owner
                        ? matchedKeys.includes(owner)
                        : false;
                      return (
                        <button
                          key={rightText}
                          type="button"
                          disabled={matched || !matchLeft || Boolean(feedback)}
                          onClick={() => handleMatchRight(rightText)}
                          className={`w-full min-h-[52px] px-3.5 py-2.5 rounded-xl border text-sm transition-all cursor-pointer text-start ${
                            matched
                              ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-400 text-emerald-800 dark:text-emerald-300 opacity-75 cursor-default'
                              : matchLeft
                                ? 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-100 hover:border-indigo-500'
                                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <span className="block">{rightText}</span>
                          {pairObj?.rightAr && (
                            <span
                              dir="rtl"
                              lang="ar"
                              className="mt-0.5 block font-arabic text-xs opacity-90 ar-aligned leading-relaxed"
                            >
                              {pairObj.rightAr}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* 5. True / False */}
            {current.type === 'true_false' && (
              <div className="space-y-5">
                <div className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 p-6 space-y-2.5">
                  <p className="text-base sm:text-lg font-medium text-slate-900 dark:text-white leading-relaxed">
                    {current.statement}
                  </p>
                  {current.statementAr && (
                    <p
                      dir="rtl"
                      lang="ar"
                      className="font-arabic text-base font-medium text-indigo-700 dark:text-indigo-300 leading-relaxed ar-aligned border-t border-slate-100 dark:border-slate-700/70 pt-2.5"
                    >
                      {current.statementAr}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {[
                    { value: true, label: 'Vrai', labelAr: 'صحيح' },
                    { value: false, label: 'Faux', labelAr: 'خطأ' },
                  ].map((choice) => {
                    const selected = tfChoice === choice.value;
                    return (
                      <button
                        key={choice.label}
                        type="button"
                        disabled={Boolean(feedback)}
                        onClick={() => setTfChoice(choice.value)}
                        className={`min-h-[56px] rounded-2xl border text-base font-semibold transition-colors cursor-pointer flex flex-col items-center justify-center py-2 ${
                          selected
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-indigo-400'
                        }`}
                      >
                        <span>{choice.label}</span>
                        <span dir="rtl" lang="ar" className="font-arabic text-xs font-medium opacity-85">
                          {choice.labelAr}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Bottom Validation & Feedback Bar */}
      {!finished && (
        <footer
          className={`sticky bottom-0 z-20 border-t px-4 sm:px-6 py-4 pb-safe transition-colors ${
            feedback
              ? feedback.isCorrect
                ? 'bg-emerald-50 dark:bg-emerald-950/90 border-emerald-200 dark:border-emerald-700/50'
                : 'bg-rose-50 dark:bg-rose-950/90 border-rose-200 dark:border-rose-700/50'
              : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800'
          }`}
        >
          <div className="max-w-2xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            {feedback ? (
              <div className="flex items-start gap-3">
                {feedback.isCorrect ? (
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-6 h-6 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                )}
                <div>
                  <p
                    className={`text-sm font-bold ${
                      feedback.isCorrect
                        ? 'text-emerald-800 dark:text-emerald-200'
                        : 'text-rose-800 dark:text-rose-200'
                    }`}
                  >
                    {feedback.message}
                  </p>
                  <p className="mt-0.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                    {feedback.explanation}
                  </p>
                  {feedback.explanationAr && (
                    <p
                      dir="rtl"
                      lang="ar"
                      className="mt-1 font-arabic text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed ar-aligned"
                    >
                      {feedback.explanationAr}
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {current.type === 'matching'
                  ? 'Sélectionnez un mot à gauche puis sa traduction à droite.'
                  : 'Sélectionnez votre réponse puis validez.'}
              </p>
            )}

            {feedback ? (
              <button
                type="button"
                disabled={saving}
                onClick={handleNext}
                className={`min-h-[48px] px-7 py-3 rounded-xl text-sm font-semibold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  feedback.isCorrect
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {saving
                  ? 'Sauvegarde…'
                  : index + 1 < exercises.length
                    ? 'Continuer'
                    : 'Voir le bilan'}
              </button>
            ) : current.type !== 'matching' ? (
              <button
                type="button"
                disabled={!canCheck}
                onClick={handleCheck}
                className="min-h-[48px] px-7 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 dark:disabled:bg-slate-700 disabled:text-slate-400 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Vérifier
              </button>
            ) : null}
          </div>
        </footer>
      )}
    </div>
  );
}
