import { useEffect, useState } from 'react';
import {
  detectAndroid,
  detectInAppWebView,
  detectIOS,
  isValidWebManifestJson,
} from '../utils/pwaCore';
import {
  getPWAInstallSnapshot,
  initPWAInstallListener,
  subscribePWAInstall,
  triggerNativePWAInstall,
} from '../utils/pwaInstallStore';

export interface PWAReadinessCheck {
  checked: boolean;
  isHttps: boolean;
  hasServiceWorker: boolean;
  manifestOk: boolean;
  manifestBlocked: boolean;
}

export function usePWAInstall() {
  const [snap, setSnap] = useState(() => getPWAInstallSnapshot());
  const [readiness, setReadiness] = useState<PWAReadinessCheck>({
    checked: false,
    isHttps: true,
    hasServiceWorker: false,
    manifestOk: false,
    manifestBlocked: false,
  });

  useEffect(() => {
    initPWAInstallListener();
    setSnap(getPWAInstallSnapshot());
    return subscribePWAInstall(() => {
      setSnap(getPWAInstallSnapshot());
    });
  }, []);

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const isIOS = detectIOS(ua);
  const isAndroid = detectAndroid(ua);
  const isInAppWebView = detectInAppWebView(ua);
  const isInIframe = (() => {
    try {
      return typeof window !== 'undefined' && window.self !== window.top;
    } catch {
      return true;
    }
  })();

  const runDiagnostics = async (): Promise<PWAReadinessCheck> => {
    const isHttps =
      typeof window !== 'undefined' &&
      (window.location.protocol === 'https:' ||
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1');

    let hasServiceWorker = false;
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.getRegistration('/');
        hasServiceWorker = Boolean(reg && (reg.active || reg.installing || reg.waiting));
      } catch {
        hasServiceWorker = false;
      }
    }

    let manifestOk = false;
    let manifestBlocked = false;
    try {
      const res = await fetch('/manifest.webmanifest', { cache: 'no-store' });
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (res.redirected || res.status === 401 || res.status === 403) {
        manifestBlocked = true;
      } else if (res.ok && !ct.includes('text/html')) {
        const json = await res.json();
        manifestOk = isValidWebManifestJson(json);
      } else {
        manifestBlocked = ct.includes('text/html');
      }
    } catch {
      manifestOk = false;
    }

    const result: PWAReadinessCheck = {
      checked: true,
      isHttps,
      hasServiceWorker,
      manifestOk,
      manifestBlocked,
    };
    setReadiness(result);
    return result;
  };

  return {
    isInstallable: Boolean(snap.deferredPrompt),
    isInstalled: snap.isInstalled,
    wasPrompted: snap.wasPrompted,
    timedOut: snap.timedOut,
    isIOS,
    isAndroid,
    isInAppWebView,
    isInIframe,
    readiness,
    runDiagnostics,
    install: triggerNativePWAInstall,
  };
}
