import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAudioCacheKey,
  buildDirectTTSUrl,
  buildProxyTTSUrl,
  detectStandalonePWA,
  isSilentCancelError,
  normalizeLangTag,
  normalizeTTSLangShort,
  resolveTTSLang,
  selectBestVoice,
  shouldAssignVoice,
  shouldRetryWithoutVoice,
  shouldUseAudioFallback,
  splitTTSText,
} from './ttsCore';

test('resolveTTSLang maps short language codes to exact BCP-47 tags', () => {
  assert.equal(resolveTTSLang('fr'), 'fr-FR');
  assert.equal(resolveTTSLang('en'), 'en-US');
  assert.equal(resolveTTSLang('es'), 'es-ES');
  assert.equal(resolveTTSLang('de'), 'de-DE');
  assert.equal(resolveTTSLang('fr-CA'), 'fr-CA');
});

test('normalizeLangTag handles Android underscore format and casing', () => {
  assert.equal(normalizeLangTag('fr_FR'), 'fr-fr');
  assert.equal(normalizeLangTag(' EN_us '), 'en-us');
  assert.equal(normalizeLangTag('de-DE'), 'de-de');
});

test('normalizeTTSLangShort extracts supported short code', () => {
  assert.equal(normalizeTTSLangShort('fr-FR'), 'fr');
  assert.equal(normalizeTTSLangShort('en_GB'), 'en');
  assert.equal(normalizeTTSLangShort('es-ES'), 'es');
  assert.equal(normalizeTTSLangShort('de-DE'), 'de');
  assert.equal(normalizeTTSLangShort('it-IT'), 'fr');
});

test('shouldAssignVoice skips explicit u.voice in standalone PWA auto mode', () => {
  assert.equal(shouldAssignVoice('auto', true), false);
  assert.equal(shouldAssignVoice('auto', false), true);
  assert.equal(shouldAssignVoice('system-lang', true), false);
  assert.equal(shouldAssignVoice('system-lang', false), false);
  assert.equal(shouldAssignVoice('local-voice', true), true);
  assert.equal(shouldAssignVoice('local-voice', false), true);
  assert.equal(shouldAssignVoice('audio-fallback', false), false);
});

test('shouldUseAudioFallback triggers for missing speechSynthesis, explicit mode, and real errors', () => {
  assert.equal(shouldUseAudioFallback('auto', false), true);
  assert.equal(shouldUseAudioFallback('system-lang', false), true);
  assert.equal(shouldUseAudioFallback('audio-fallback', true), true);
  assert.equal(shouldUseAudioFallback('auto', true), false);
  assert.equal(shouldUseAudioFallback('auto', true, 'synthesis-failed'), true);
  assert.equal(shouldUseAudioFallback('auto', true, 'unsupported'), true);
  assert.equal(shouldUseAudioFallback('auto', true, 'canceled'), false);
  assert.equal(shouldUseAudioFallback('auto', true, 'interrupted'), false);
});

test('buildProxyTTSUrl, buildDirectTTSUrl and buildAudioCacheKey encode cleanly', () => {
  assert.equal(
    buildProxyTTSUrl('fr-FR', 'Bonjour, test'),
    '/api/tts?lang=fr-FR&text=Bonjour%2C%20test'
  );
  assert.equal(
    buildDirectTTSUrl('es-ES', '¡Hola!'),
    'https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=es&q=%C2%A1Hola!'
  );
  assert.equal(
    buildAudioCacheKey('de-DE', '  Hallo,  Test '),
    '/__tts-cache/de?q=hallo%2C%20test'
  );
});

test('splitTTSText preserves short phrases and splits long sentences cleanly', () => {
  assert.deepEqual(splitTTSText('Bonjour, comment allez-vous ?'), [
    'Bonjour, comment allez-vous ?',
  ]);
  const longText =
    'Bonjour et bienvenue dans ce cours complet. Nous allons apprendre à saluer, à poser des questions simples, et à répondre naturellement dans la vie quotidienne.';
  const parts = splitTTSText(longText, 80);
  assert.ok(parts.length >= 2);
  assert.ok(parts.every((p) => p.length <= 80 && p.length > 0));
  assert.equal(parts.join(' '), longText);
});

test('selectBestVoice prefers local exact, local base, remote exact, remote base', () => {
  const voices = [
    { name: 'Remote Exact', lang: 'fr-FR', localService: false },
    { name: 'Local Base', lang: 'fr_CA', localService: true },
    { name: 'Local Exact', lang: 'fr_FR', localService: true },
  ];
  assert.equal(selectBestVoice(voices, 'fr-FR')?.name, 'Local Exact');

  const withoutLocalExact = voices.filter((v) => v.name !== 'Local Exact');
  assert.equal(selectBestVoice(withoutLocalExact, 'fr-FR')?.name, 'Local Base');

  const remoteOnly = [
    { name: 'Remote Base', lang: 'es-MX', localService: false },
    { name: 'Remote Exact', lang: 'es_ES', localService: false },
  ];
  assert.equal(selectBestVoice(remoteOnly, 'es-ES')?.name, 'Remote Exact');
  assert.equal(selectBestVoice(remoteOnly, 'de-DE'), null);
  assert.equal(selectBestVoice([], 'fr-FR'), null);
});

test('shouldRetryWithoutVoice retries once for voice/synthesis failures only', () => {
  assert.equal(shouldRetryWithoutVoice('synthesis-failed', true, false), true);
  assert.equal(shouldRetryWithoutVoice('voice-unavailable', true, false), true);
  assert.equal(shouldRetryWithoutVoice('network', true, false), true);
  assert.equal(shouldRetryWithoutVoice('synthesis-failed', false, false), false);
  assert.equal(shouldRetryWithoutVoice('synthesis-failed', true, true), false);
  assert.equal(shouldRetryWithoutVoice('canceled', true, false), false);
  assert.equal(shouldRetryWithoutVoice('interrupted', true, false), false);
  assert.equal(shouldRetryWithoutVoice('not-allowed', true, false), false);
});

test('isSilentCancelError identifies benign cancellation events', () => {
  assert.equal(isSilentCancelError('canceled'), true);
  assert.equal(isSilentCancelError('interrupted'), true);
  assert.equal(isSilentCancelError('synthesis-failed'), false);
});

test('detectStandalonePWA detects iOS standalone and display-mode standalone', () => {
  assert.equal(
    detectStandalonePWA({ navigator: { standalone: true } }),
    true
  );
  assert.equal(
    detectStandalonePWA({
      matchMedia: (q) => ({ matches: q === '(display-mode: standalone)' }),
    }),
    true
  );
  assert.equal(
    detectStandalonePWA({
      matchMedia: () => ({ matches: false }),
      navigator: { standalone: false },
    }),
    false
  );
  assert.equal(detectStandalonePWA(null), false);
});
