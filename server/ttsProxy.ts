/**
 * Proxy TTS partagé (validate inputs, sans Referer, allowlist stricte des langues).
 * Utilisé à la fois par `server.ts` (Express) et `api/tts.ts` (Vercel Serverless).
 */
export const ALLOWED_TTS_LANGS: Record<string, string> = {
  fr: 'fr',
  'fr-fr': 'fr',
  en: 'en',
  'en-us': 'en',
  'en-gb': 'en',
  es: 'es',
  'es-es': 'es',
  de: 'de',
  'de-de': 'de',
};

export interface ParsedTTSQuery {
  tl: string;
  text: string;
}

export function parseTTSQuery(
  rawLang: unknown,
  rawText: unknown
): ParsedTTSQuery | null {
  const langStr = String(Array.isArray(rawLang) ? rawLang[0] : rawLang ?? '')
    .trim()
    .replace(/_/g, '-')
    .toLowerCase();
  const tl = ALLOWED_TTS_LANGS[langStr];
  if (!tl) return null;

  const textStr = String(Array.isArray(rawText) ? rawText[0] : rawText ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!textStr || textStr.length > 200) return null;

  return { tl, text: textStr };
}

export async function fetchUpstreamTTSAudio(
  tl: string,
  text: string
): Promise<{ buffer: ArrayBuffer; contentType: string }> {
  const url = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=${encodeURIComponent(
    tl
  )}&q=${encodeURIComponent(text)}`;

  const upstream = await fetch(url, {
    method: 'GET',
    headers: {
      'User-Agent': 'Mozilla/5.0',
      Accept: 'audio/mpeg,audio/*;q=0.9,*/*;q=0.8',
    },
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(8000),
  });

  if (!upstream.ok) {
    throw new Error(`Upstream TTS returned ${upstream.status}`);
  }

  const contentType = upstream.headers.get('content-type') || 'audio/mpeg';
  if (!contentType.toLowerCase().startsWith('audio/')) {
    throw new Error(`Unexpected TTS content-type: ${contentType}`);
  }

  const buffer = await upstream.arrayBuffer();
  if (buffer.byteLength === 0) {
    throw new Error('Upstream TTS returned empty audio');
  }

  return { buffer, contentType };
}
