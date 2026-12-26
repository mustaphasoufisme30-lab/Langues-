let swRegistration: ServiceWorkerRegistration | null = null;

export function registerServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

  let refreshing = false;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });

  const promoteWaiting = (registration: ServiceWorkerRegistration) => {
    if (registration.waiting && navigator.serviceWorker.controller) {
      registration.waiting.postMessage({ type: 'SKIP_WAITING' });
    }
  };

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then((registration) => {
        swRegistration = registration;
        promoteWaiting(registration);
        registration.update().catch(() => undefined);

        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (
              installing.state === 'installed' &&
              navigator.serviceWorker.controller
            ) {
              installing.postMessage({ type: 'SKIP_WAITING' });
            }
          });
        });

        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            registration.update().catch(() => undefined);
            promoteWaiting(registration);
          }
        });
      })
      .catch(() => {
        // SW registration can fail gracefully inside restricted sandboxes
      });
  });
}

/**
 * Force la recherche et l'activation immédiate d'une nouvelle version du Service Worker
 * sans supprimer les données utilisateur IndexedDB.
 */
export async function checkAndApplySWUpdate(): Promise<
  'updating' | 'up-to-date' | 'unsupported'
> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return 'unsupported';
  }
  try {
    const reg =
      swRegistration || (await navigator.serviceWorker.getRegistration('/'));
    if (!reg) return 'unsupported';

    if (reg.waiting && navigator.serviceWorker.controller) {
      reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      return 'updating';
    }

    await reg.update();

    if (reg.waiting || reg.installing) {
      const target = reg.waiting || reg.installing;
      if (target && reg.waiting) {
        target.postMessage({ type: 'SKIP_WAITING' });
      }
      return 'updating';
    }

    return 'up-to-date';
  } catch {
    return 'unsupported';
  }
}
