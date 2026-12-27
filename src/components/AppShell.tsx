import type { ReactNode } from 'react';
import {
  Home,
  Map as MapIcon,
  Layers,
  HardDriveDownload,
  Flame,
  Sun,
  Moon,
  WifiOff,
  CheckCircle2,
} from 'lucide-react';
import type { ActiveTab, LanguageCode, UserProfile } from '../types';
import { LANGUAGE_META } from '../data/languages/meta';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { LanguageEmblem } from './LanguageEmblem';
import { PWAInstallButton } from './PWAInstallButton';

interface AppShellProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  profile: UserProfile;
  dueCount: number;
  installedCount: number;
  onToggleTheme: () => void;
  onSelectLang: (lang: LanguageCode) => void;
  children: ReactNode;
}

const NAV_ITEMS: {
  id: ActiveTab;
  label: string;
  shortLabel: string;
  icon: typeof Home;
}[] = [
  { id: 'home', label: 'Accueil', shortLabel: 'Accueil', icon: Home },
  { id: 'path', label: 'Parcours (A→Z)', shortLabel: 'Parcours', icon: MapIcon },
  { id: 'review', label: 'Révision (SRS)', shortLabel: 'Révision', icon: Layers },
  {
    id: 'offline',
    label: 'Profil & Hors-ligne',
    shortLabel: 'Hors-ligne',
    icon: HardDriveDownload,
  },
];

export function AppShell({
  activeTab,
  onSelectTab,
  profile,
  dueCount,
  installedCount,
  onToggleTheme,
  onSelectLang,
  children,
}: AppShellProps) {
  const isOnline = useOnlineStatus();
  const activeMeta = LANGUAGE_META[profile.activeLang];

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0F172A] text-slate-900 dark:text-slate-100 transition-colors">
      {/* Desktop Left Navigation Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 lg:start-0 z-30 bg-white dark:bg-slate-900 border-e border-slate-200/80 dark:border-slate-800 px-5 py-6">
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          className="flex items-center gap-3 text-start cursor-pointer whitespace-nowrap shrink-0"
        >
          <span className="w-9 h-9 rounded-xl bg-indigo-600 text-white font-display font-bold text-sm tracking-tight flex items-center justify-center shrink-0">
            FL
          </span>
          <span className="font-display font-bold text-[15px] leading-tight tracking-tight text-slate-900 dark:text-white whitespace-normal">
            Formation des langues
          </span>
        </button>

        <nav className="mt-8 flex-1 space-y-1.5" aria-label="Navigation principale">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full min-h-[44px] flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-200'
                    : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                }`}
              >
                <span className="inline-flex items-center gap-3 truncate">
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'review' && dueCount > 0 && (
                  <span className="text-xs font-mono tabular-nums font-semibold text-indigo-700 dark:text-indigo-300">
                    {dueCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Compact Language Switcher & Install in Sidebar */}
        <div className="pt-5 border-t border-slate-200/80 dark:border-slate-800 space-y-4">
          <PWAInstallButton variant="sidebar" />
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
              Langue active
            </p>
            <div className="grid grid-cols-4 gap-1.5">
              {(['fr', 'en', 'es', 'de'] as LanguageCode[]).map((code) => {
                const selected = profile.activeLang === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => onSelectLang(code)}
                    aria-label={`Passer en ${LANGUAGE_META[code].name}`}
                    className={`min-h-[40px] rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                      selected
                        ? 'bg-slate-900 text-white dark:bg-indigo-500 dark:text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                    }`}
                  >
                    {code.toUpperCase()}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              {isOnline ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : (
                <WifiOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              )}
              <span>
                {isOnline ? `${installedCount}/4 packs prêts` : 'Mode hors ligne'}
              </span>
            </span>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={
                profile.theme === 'dark'
                  ? 'Activer le mode clair'
                  : 'Activer le mode sombre'
              }
              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              {profile.theme === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Compact Sticky Top Bar (48px) */}
      <header className="lg:hidden sticky top-0 z-30 h-12 flex items-center justify-between gap-4 px-4 bg-[#F8FAFC]/90 dark:bg-[#0F172A]/90 backdrop-blur-md border-b border-slate-200/70 dark:border-slate-800/80 pt-safe">
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span className="w-7 h-7 rounded-lg bg-indigo-600 text-white font-display font-bold text-xs tracking-tight flex items-center justify-center shrink-0">
            FL
          </span>
          <span className="font-display font-bold text-sm tracking-tight text-slate-900 dark:text-white truncate max-w-[175px]">
            Formation des langues
          </span>
        </button>

        <div className="flex items-center gap-3 shrink-0">
          <span className="inline-flex items-center gap-1 text-xs font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-400">
            <Flame className="w-3.5 h-3.5 shrink-0" />
            {profile.streak}
          </span>
          <button
            type="button"
            onClick={() => onSelectTab('offline')}
            aria-label={`Langue active ${activeMeta.name}, ouvrir les paramètres hors ligne`}
            className="inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LanguageEmblem code={profile.activeLang} size="sm" />
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={
              profile.theme === 'dark'
                ? 'Passer en mode clair'
                : 'Passer en mode sombre'
            }
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
          >
            {profile.theme === 'dark' ? (
              <Sun className="w-4 h-4" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="lg:ps-64 pb-24 lg:pb-12">
        {!isOnline && (
          <div className="bg-amber-50 dark:bg-amber-500/15 border-b border-amber-200/80 dark:border-amber-400/20 px-4 py-2 text-xs font-medium text-amber-900 dark:text-amber-200 flex items-center justify-center gap-2">
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            <span>Mode hors ligne actif — données et audio locaux utilisés.</span>
          </div>
        )}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-6 lg:py-8">
          {children}
        </div>
        <footer className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 pb-6 pt-4 border-t border-slate-200/70 dark:border-slate-800/80 text-center">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            @Mahfoud Mustapha
          </p>
        </footer>
      </main>

      {/* Mobile Fixed Bottom Navigation Bar (64px) */}
      <nav
        aria-label="Navigation mobile"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200/80 dark:border-slate-800 pb-safe"
      >
        <div className="grid grid-cols-4 h-16">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-1 min-h-[44px] transition-colors cursor-pointer ${
                  isActive
                    ? 'text-indigo-600 dark:text-indigo-400'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <span className="relative">
                  <Icon className="w-5 h-5" />
                  {item.id === 'review' && dueCount > 0 && (
                    <span className="absolute -top-1.5 -end-2.5 min-w-[16px] h-4 px-1 rounded-full bg-indigo-600 text-white text-[10px] font-mono tabular-nums font-semibold flex items-center justify-center">
                      {dueCount > 9 ? '9+' : dueCount}
                    </span>
                  )}
                </span>
                <span className="text-[11px] font-medium leading-none whitespace-nowrap">
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
