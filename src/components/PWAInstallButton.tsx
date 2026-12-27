import { Download, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'default' | 'compact' | 'sidebar' | 'banner';
}

const FALLBACK_HELP_TEXT =
  "Sur Chrome Android : appuie sur ⋮ en haut à droite > Ajouter à l'écran d'accueil";

export function PWAInstallButton({
  variant = 'default',
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, wasPrompted, timedOut, install } =
    usePWAInstall();

  // Déjà installée (mode standalone) : cache complètement le bloc
  if (isInstalled) {
    return null;
  }

  // Après clic sur le bouton : deferredPrompt est remis à null et le bouton est caché
  if (wasPrompted && !isInstallable) {
    return null;
  }

  // Au chargement : caché par défaut tant que beforeinstallprompt n'est pas reçu
  // Après 3 secondes sans beforeinstallprompt : affiche le texte d'aide (pas de bouton mort)
  if (!isInstallable) {
    if (!timedOut) {
      return null;
    }

    if (variant === 'banner') {
      return (
        <section className="rounded-2xl bg-indigo-50/90 dark:bg-indigo-500/10 border border-indigo-200/80 dark:border-indigo-400/25 px-4 py-4 sm:px-5 flex items-start sm:items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
              Installer l’application sur votre écran
            </p>
            <p className="text-xs text-slate-700 dark:text-slate-200 mt-1 leading-relaxed">
              {FALLBACK_HELP_TEXT}
            </p>
          </div>
        </section>
      );
    }

    if (variant === 'sidebar') {
      return (
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          {FALLBACK_HELP_TEXT}
        </p>
      );
    }

    return (
      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-xs">
        {FALLBACK_HELP_TEXT}
      </p>
    );
  }

  // beforeinstallprompt reçu : affiche le bouton fonctionnel qui déclenche deferredPrompt.prompt()
  const handleInstall = () => {
    void install();
  };

  if (variant === 'banner') {
    return (
      <section className="rounded-2xl bg-indigo-50/90 dark:bg-indigo-500/10 border border-indigo-200/80 dark:border-indigo-400/25 px-4 py-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
        <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
          <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
              Installer l’application sur votre écran
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
              Accès rapide hors ligne sans barre de navigateur.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleInstall}
          className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>Installer l'app</span>
        </button>
      </section>
    );
  }

  if (variant === 'sidebar') {
    return (
      <button
        type="button"
        onClick={handleInstall}
        className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Installer l'app</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleInstall}
      className={`min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 text-white font-semibold hover:bg-indigo-700 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
        variant === 'compact' ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-sm'
      }`}
    >
      <Download className="w-4 h-4 shrink-0" />
      <span>Installer l'app</span>
    </button>
  );
}
