import { useCallback, useEffect, useState } from 'react';
import { AppShell } from './components/AppShell';
import { HomeView } from './components/HomeView';
import { PathView } from './components/PathView';
import { LessonPlayer } from './components/LessonPlayer';
import { ReviewView } from './components/ReviewView';
import { OfflineProfileView } from './components/OfflineProfileView';
import {
  DEFAULT_PROFILE,
  clearMistakeRecord,
  clearSyncQueue,
  completeChapterSession,
  downloadLanguagePack,
  exportLocalBackup,
  initializeDatabase,
  loadAppSnapshot,
  markSyncQueueSynced,
  removeLanguagePack,
  reviewSRSCard,
  updateProfile,
} from './db/repository';
import { isCardDue, type SM2Quality } from './lib/sm2';
import type {
  ActiveTab,
  Chapter,
  ChapterProgress,
  LanguageCode,
  LanguagePackRecord,
  MistakeRecord,
  SRSCard,
  SyncQueueItem,
  UserProfile,
} from './types';

export default function App() {
  const [ready, setReady] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [activeLesson, setActiveLesson] = useState<Chapter | null>(null);

  const [profile, setProfile] = useState<UserProfile>(() => DEFAULT_PROFILE());
  const [packs, setPacks] = useState<LanguagePackRecord[]>([]);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [progress, setProgress] = useState<ChapterProgress[]>([]);
  const [srsCards, setSrsCards] = useState<SRSCard[]>([]);
  const [mistakes, setMistakes] = useState<MistakeRecord[]>([]);
  const [syncQueue, setSyncQueue] = useState<SyncQueueItem[]>([]);

  const [downloadingLang, setDownloadingLang] = useState<LanguageCode | null>(
    null
  );
  const [downloadProgress, setDownloadProgress] = useState(0);

  const refreshData = useCallback(async () => {
    const snap = await loadAppSnapshot();
    setProfile(snap.profile);
    setPacks(snap.packs);
    setChapters(snap.chapters);
    setProgress(snap.progress);
    setSrsCards(snap.srsCards);
    setMistakes(snap.mistakes);
    setSyncQueue(snap.syncQueue);
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      await initializeDatabase();
      if (!mounted) return;
      await refreshData();
      if (mounted) setReady(true);
    })();
    return () => {
      mounted = false;
    };
  }, [refreshData]);

  // Keep <html class="dark"> and <html dir="..."> strictly synced with profile
  useEffect(() => {
    const root = document.documentElement;
    if (profile.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.dir = profile.dir;
    try {
      localStorage.setItem('verba-theme', profile.theme);
      localStorage.setItem('verba-dir', profile.dir);
    } catch {
      // Ignore storage restriction
    }
  }, [profile.theme, profile.dir]);

  const handleUpdateProfile = async (
    patch: Partial<Omit<UserProfile, 'id'>>
  ) => {
    const next = await updateProfile(patch);
    setProfile(next);
    const snap = await loadAppSnapshot();
    setSyncQueue(snap.syncQueue);
  };

  const handleToggleTheme = () => {
    void handleUpdateProfile({
      theme: profile.theme === 'dark' ? 'light' : 'dark',
    });
  };

  const handleToggleSpeechRate = () => {
    void handleUpdateProfile({
      speechRate: profile.speechRate === 0.7 ? 1.0 : 0.7,
    });
  };

  const handleSelectLang = (lang: LanguageCode) => {
    void handleUpdateProfile({ activeLang: lang });
  };

  const handleDownloadPack = async (lang: LanguageCode) => {
    setDownloadingLang(lang);
    setDownloadProgress(0);
    try {
      await downloadLanguagePack(lang, (pct) => setDownloadProgress(pct));
      await refreshData();
    } finally {
      setDownloadingLang(null);
      setDownloadProgress(0);
    }
  };

  const handleDownloadAllPacks = async () => {
    const missing = packs.filter((p) => !p.installed).map((p) => p.lang);
    for (const lang of missing) {
      await handleDownloadPack(lang);
    }
  };

  const handleRemovePack = async (lang: LanguageCode) => {
    await removeLanguagePack(lang);
    await refreshData();
  };

  const handleCompleteLesson = async (result: {
    chapter: Chapter;
    scorePercent: number;
    mistakes: Omit<MistakeRecord, 'id' | 'timestamp'>[];
  }): Promise<number> => {
    const { earnedXp } = await completeChapterSession(result);
    await refreshData();
    return earnedXp;
  };

  const handleReviewCard = async (cardId: string, quality: SM2Quality) => {
    await reviewSRSCard(cardId, quality);
    await refreshData();
  };

  const handleDeleteMistake = async (id: number) => {
    await clearMistakeRecord(id);
    await refreshData();
  };

  const handleExportBackup = async () => {
    const json = await exportLocalBackup();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `verba-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleMarkAllSynced = async () => {
    await markSyncQueueSynced();
    await refreshData();
  };

  const handleClearSyncQueue = async () => {
    await clearSyncQueue();
    await refreshData();
  };

  if (!ready) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0F172A] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white font-display font-bold text-base tracking-tight mx-auto flex items-center justify-center">
            FL
          </div>
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
            Chargement de votre espace hors ligne…
          </p>
        </div>
      </div>
    );
  }

  // Full-screen distraction-free lesson reader
  if (activeLesson) {
    const sameLangChapters = chapters
      .filter((c) => c.lang === activeLesson.lang)
      .sort((a, b) => a.order - b.order);
    const nextChapter = sameLangChapters.find(
      (c) => c.order === activeLesson.order + 1
    );

    return (
      <LessonPlayer
        key={activeLesson.id}
        chapter={activeLesson}
        speechRate={profile.speechRate}
        onToggleSpeechRate={handleToggleSpeechRate}
        onExit={() => {
          setActiveLesson(null);
          setActiveTab('path');
        }}
        onComplete={handleCompleteLesson}
        onNextChapter={
          nextChapter ? () => setActiveLesson(nextChapter) : undefined
        }
      />
    );
  }

  const dueCount = srsCards.filter((c) => isCardDue(c)).length;
  const installedCount = packs.filter((p) => p.installed).length;

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      profile={profile}
      dueCount={dueCount}
      installedCount={installedCount}
      onToggleTheme={handleToggleTheme}
      onSelectLang={handleSelectLang}
    >
      {activeTab === 'home' && (
        <HomeView
          profile={profile}
          packs={packs}
          chapters={chapters}
          progress={progress}
          srsCards={srsCards}
          onSelectLang={handleSelectLang}
          onStartChapter={setActiveLesson}
          onNavigate={setActiveTab}
          onDownloadPack={handleDownloadPack}
          downloadingLang={downloadingLang}
          downloadProgress={downloadProgress}
        />
      )}

      {activeTab === 'path' && (
        <PathView
          activeLang={profile.activeLang}
          packs={packs}
          chapters={chapters}
          progress={progress}
          speechRate={profile.speechRate}
          onToggleSpeechRate={handleToggleSpeechRate}
          onSelectLang={handleSelectLang}
          onStartChapter={setActiveLesson}
          onDownloadPack={handleDownloadPack}
          downloadingLang={downloadingLang}
          downloadProgress={downloadProgress}
        />
      )}

      {activeTab === 'review' && (
        <ReviewView
          activeLang={profile.activeLang}
          srsCards={srsCards}
          mistakes={mistakes}
          speechRate={profile.speechRate}
          onToggleSpeechRate={handleToggleSpeechRate}
          onReviewCard={handleReviewCard}
          onDeleteMistake={handleDeleteMistake}
        />
      )}

      {activeTab === 'offline' && (
        <OfflineProfileView
          profile={profile}
          packs={packs}
          syncQueue={syncQueue}
          downloadingLang={downloadingLang}
          downloadProgress={downloadProgress}
          onUpdateProfile={handleUpdateProfile}
          onDownloadPack={handleDownloadPack}
          onDownloadAllPacks={handleDownloadAllPacks}
          onRemovePack={handleRemovePack}
          onExportBackup={handleExportBackup}
          onMarkAllSynced={handleMarkAllSynced}
          onClearSyncQueue={handleClearSyncQueue}
        />
      )}
    </AppShell>
  );
}
