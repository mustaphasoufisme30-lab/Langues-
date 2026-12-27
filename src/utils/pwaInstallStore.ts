export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

type Listener = () => void;

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installed = false;
let prompted = false;
let timedOut = false;
let initialized = false;
const listeners = new Set<Listener>();

function notify(): void {
  listeners.forEach((fn) => fn());
}

function checkStandaloneNow(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone ===
        true
    );
  } catch {
    return false;
  }
}

/**
 * À appeler dès le démarrage (main.tsx), AVANT le montage React,
 * afin de ne jamais manquer l'événement Chrome `beforeinstallprompt`.
 */
export function initPWAInstallListener(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  installed = checkStandaloneNow();

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    prompted = false;
    notify();
  });

  window.addEventListener('appinstalled', () => {
    installed = true;
    deferredPrompt = null;
    notify();
  });

  if (!installed) {
    window.setTimeout(() => {
      if (!deferredPrompt && !installed) {
        timedOut = true;
        notify();
      }
    }, 3000);
  }

  try {
    const mq = window.matchMedia('(display-mode: standalone)');
    const onChange = (ev: MediaQueryListEvent) => {
      if (ev.matches) {
        installed = true;
        deferredPrompt = null;
        notify();
      }
    };
    mq.addEventListener?.('change', onChange);
  } catch {
    // Ignore on older browsers
  }
}

export function subscribePWAInstall(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getPWAInstallSnapshot(): {
  deferredPrompt: BeforeInstallPromptEvent | null;
  isInstalled: boolean;
  wasPrompted: boolean;
  timedOut: boolean;
} {
  return {
    deferredPrompt,
    isInstalled: installed || checkStandaloneNow(),
    wasPrompted: prompted,
    timedOut,
  };
}

export async function triggerNativePWAInstall(): Promise<boolean> {
  if (!deferredPrompt) return false;
  const activePrompt = deferredPrompt;
  deferredPrompt = null;
  prompted = true;
  notify();

  try {
    await activePrompt.prompt();
    const { outcome } = await activePrompt.userChoice;
    if (outcome === 'accepted') {
      installed = true;
      notify();
      return true;
    }
    return false;
  } catch {
    return false;
  }
}
