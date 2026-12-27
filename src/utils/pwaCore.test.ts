import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildChromeIntentUrl,
  detectAndroid,
  detectInAppWebView,
  detectIOS,
  isValidWebManifestJson,
} from './pwaCore';

test('detectInAppWebView flags Android WebView and in-app browsers, not standard Chrome', () => {
  assert.equal(
    detectInAppWebView(
      'Mozilla/5.0 (Linux; Android 13; SM-A145F Build/TP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/116.0.0.0 Mobile Safari/537.36'
    ),
    true
  );
  assert.equal(
    detectInAppWebView('Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36'),
    false
  );
  assert.equal(
    detectInAppWebView('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Instagram 301.0'),
    true
  );
});

test('detectAndroid and detectIOS match expected devices', () => {
  assert.equal(detectAndroid('Linux; Android 14; Pixel 8'), true);
  assert.equal(detectAndroid('iPhone; CPU iPhone OS 17_0'), false);
  assert.equal(detectIOS('iPhone; CPU iPhone OS 17_0'), true);
  assert.equal(detectIOS('Linux; Android 14'), false);
});

test('buildChromeIntentUrl creates valid Android Chrome intent URL', () => {
  assert.equal(
    buildChromeIntentUrl('https://formation-langues.vercel.app/?tab=home'),
    'intent://formation-langues.vercel.app/?tab=home#Intent;scheme=https;package=com.android.chrome;end'
  );
  assert.equal(buildChromeIntentUrl('javascript:alert(1)'), null);
});

test('isValidWebManifestJson validates required manifest properties', () => {
  assert.equal(
    isValidWebManifestJson({
      name: 'Formation des langues',
      start_url: '/',
      display: 'standalone',
      icons: [{ src: '/pwa-192x192.png', sizes: '192x192' }],
    }),
    true
  );
  assert.equal(isValidWebManifestJson({ name: 'Incomplete' }), false);
  assert.equal(isValidWebManifestJson(null), false);
});
