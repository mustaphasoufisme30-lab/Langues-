import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectStandalonePWA,
  isSilentCancelError,
  normalizeLangTag,
  resolveTTSLang,
  selectBestVoice,
  shouldAssignVoice,
  shouldRetryWithoutVoice,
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

test('shouldAssignVoice skips explicit u.voice in standalone PWA auto mode', () => {
  assert.equal(shouldAssignVoice('auto', true), false);
  assert.equal(shouldAssignVoice('auto', false), true);
  assert.equal(shouldAssignVoice('system-lang', true), false);
  assert.equal(shouldAssignVoice('system-lang', false), false);
  assert.equal(shouldAssignVoice('local-voice', true), true);
  assert.equal(shouldAssignVoice('local-voice', false), true);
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
