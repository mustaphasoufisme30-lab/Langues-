import { useState } from 'react';
import {
  Download,
  Share,
  X,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  ExternalLink,
  Smartphone,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { buildChromeIntentUrl } from '../utils/pwaCore';

interface PWAInstallButtonProps {
  variant?: 'default' | 'compact' | 'sidebar' | 'banner';
}

export function PWAInstallButton({
  variant = 'default',
}: PWAInstallButtonProps) {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isAndroid,
    isInAppWebView,
    isInIframe,
    readiness,
    runDiagnostics,
    install,
  } = usePWAInstall();

  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);
  const [installing, setInstalling] = useState(false);

  const currentUrl =
    typeof window !== 'undefined' ? window.location.href : '';
  const chromeIntentUrl =
    isAndroid && currentUrl ? buildChromeIntentUrl(currentUrl) : null;

  const openGuideWithCheck = () => {
    setShowGuide(true);
    void runDiagnostics();
  };

  const handleActionClick = async () => {
    if (isInstallable) {
      setInstalling(true);
      const accepted = await install();
      setInstalling(false);
      if (!accepted) {
        // Si l'utilisateur ferme la fenêtre ou si le prompt expire, laisse le guide accessible
        return;
      }
      return;
    }
    openGuideWithCheck();
  };

  const handleCopyLink = async () => {
    if (!currentUrl) return;
    try {
      await navigator.clipboard.writeText(currentUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  if (isInstalled) {
    if (variant === 'banner' || variant === 'sidebar') {
      return null;
    }
    return (
      <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span>Application installée</span>
      </div>
    );
  }

  const label = installing
    ? 'Ouverture…'
    : isInstallable
    ? 'Installer l’app'
    : isIOS
    ? 'Installer sur iOS'
    : 'Installer l’app';

  const triggerElement =
    variant === 'banner' ? (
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
              {isInstallable
                ? 'Installation directe en un clic · mode plein écran hors ligne.'
                : isInAppWebView
                ? 'Ouverte dans une WebView : ouvrez dans Chrome pour installer la PWA.'
                : isIOS
                ? 'Disponible via Partager → Sur l’écran d’accueil dans Safari.'
                : 'Accès rapide hors ligne sans barre de navigateur.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleActionClick}
          disabled={installing}
          className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {isIOS && !isInstallable ? (
            <Share className="w-4 h-4 shrink-0" />
          ) : (
            <Download className="w-4 h-4 shrink-0" />
          )}
          <span>{label}</span>
        </button>
      </section>
    ) : variant === 'sidebar' ? (
      <button
        type="button"
        onClick={handleActionClick}
        disabled={installing}
        className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
      >
        {isIOS && !isInstallable ? (
          <Share className="w-4 h-4 shrink-0" />
        ) : (
          <Download className="w-4 h-4 shrink-0" />
        )}
        <span>{label}</span>
      </button>
    ) : (
      <button
        type="button"
        onClick={handleActionClick}
        disabled={installing}
        className={`min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          isInstallable
            ? 'bg-indigo-600 text-white hover:bg-indigo-700'
            : 'border border-indigo-200 dark:border-indigo-400/35 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-200 hover:bg-indigo-100 dark:hover:bg-indigo-500/25'
        } ${variant === 'compact' ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-sm'}`}
      >
        {isIOS && !isInstallable ? (
          <Share className="w-4 h-4 shrink-0" />
        ) : (
          <Download className="w-4 h-4 shrink-0" />
        )}
        <span>{label}</span>
      </button>
    );

  return (
    <>
      {triggerElement}

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3
                  id="pwa-install-guide-title"
                  className="text-lg font-bold text-slate-900 dark:text-slate-100"
                >
                  {isIOS
                    ? 'Installer sur iPhone / iPad'
                    : 'Installer l’application (PWA)'}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Formation des langues · Mode plein écran hors ligne
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Fermer le guide d’installation"
                className="min-h-[40px] min-w-[40px] -mt-1 -mr-1 inline-flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Specific contextual blocker callout */}
            {isInAppWebView && (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-400/25 p-3.5 text-xs text-amber-900 dark:text-amber-200 leading-relaxed space-y-1">
                <p className="font-semibold">
                  Application ouverte dans une WebView intégrée
                </p>
                <p>
                  Le menu « Installer l’application » n’existe pas dans une WebView. Ouvrez ce lien directement dans <strong>Google Chrome</strong>.
                </p>
              </div>
            )}

            {isInIframe && !isInAppWebView && (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-400/25 p-3.5 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                L’installation PWA est désactivée dans un aperçu intégré (iframe). Ouvrez l’adresse directe du site dans un onglet <strong>Chrome</strong> ou <strong>Safari</strong>.
              </div>
            )}

            {readiness.checked && readiness.manifestBlocked && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-400/25 p-3.5 text-xs text-rose-900 dark:text-rose-200 leading-relaxed">
                Le fichier <span className="font-mono">manifest.webmanifest</span> est bloqué par une page de connexion (ex. protection Vercel). Désactivez <em>Deployment Protection</em> sur Vercel pour autoriser l’installation Chrome.
              </div>
            )}

            {/* Step-by-step guide */}
            {isIOS ? (
              <ol className="space-y-2 text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                <li>
                  1. Ouvrez ce lien dans <strong>Safari</strong>.
                </li>
                <li>
                  2. Appuyez sur le bouton <strong>Partager</strong> en bas de l’écran.
                </li>
                <li>
                  3. Sélectionnez <strong>Sur l’écran d’accueil</strong> puis confirmez.
                </li>
              </ol>
            ) : (
              <div className="space-y-2.5 text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                <p className="font-medium text-slate-900 dark:text-white">
                  Comment installer sur Android / Chrome :
                </p>
                <ol className="space-y-1.5 text-[13px] list-decimal list-inside">
                  <li>
                    Utilisez <strong>Google Chrome</strong> (hors navigation privée).
                  </li>
                  <li>
                    Ouvrez l’adresse directe du site puis appuyez sur <strong>Menu ⋮</strong> en haut à droite.
                  </li>
                  <li>
                    Touchez <strong>« Installer l’application »</strong> ou <strong>« Ajouter à l’écran d’accueil »</strong>.
                  </li>
                </ol>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Astuce : si l’option reste absente dans Chrome, vérifiez que vous n’êtes pas en navigation privée et que l’application n’est pas déjà installée sur votre téléphone.
                </p>
              </div>
            )}

            {/* Live Readiness Check */}
            {readiness.checked && (
              <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-700/80 p-3.5 space-y-1.5 text-xs">
                <p className="font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Vérification PWA
                </p>
                <DiagRow ok={readiness.isHttps} label="Connexion sécurisée (HTTPS)" />
                <DiagRow
                  ok={readiness.manifestOk}
                  label={
                    readiness.manifestBlocked
                      ? 'Manifeste bloqué (authentification requise)'
                      : 'Manifeste & icônes 192/512 prêts'
                  }
                />
                <DiagRow
                  ok={readiness.hasServiceWorker}
                  label="Service Worker hors ligne actif"
                />
                <DiagRow
                  ok={!isInAppWebView && !isInIframe}
                  label={
                    isInAppWebView
                      ? 'Navigateur intégré détecté (WebView)'
                      : isInIframe
                      ? 'Aperçu intégré détecté (iframe)'
                      : 'Navigateur compatible'
                  }
                />
              </div>
            )}

            {/* Action buttons: Open in Chrome (Android) + Copy Link */}
            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              {chromeIntentUrl && (isInAppWebView || !isInstallable) && (
                <a
                  href={chromeIntentUrl}
                  className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  <ExternalLink className="w-4 h-4 shrink-0" />
                  <span>Ouvrir dans Chrome</span>
                </a>
              )}
              <button
                type="button"
                onClick={handleCopyLink}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Lien copié</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 shrink-0" />
                    <span>Copier le lien</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function DiagRow({ ok, label }: { ok: boolean; label: string }) {
  return (
    <div className="flex items-center gap-2">
      {ok ? (
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
      ) : (
        <AlertCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
      )}
      <span
        className={
          ok
            ? 'text-slate-700 dark:text-slate-200'
            : 'text-amber-800 dark:text-amber-300 font-medium'
        }
      >
        {label}
      </span>
    </div>
  );
}
