import { fetchUpstreamTTSAudio, parseTTSQuery } from '../server/ttsProxy';

interface VercelLikeRequest {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
}

interface VercelLikeResponse {
  status: (code: number) => VercelLikeResponse;
  setHeader: (name: string, value: string) => void;
  send: (body: Buffer | string) => void;
  json: (body: unknown) => void;
  end: () => void;
}

export default async function handler(
  req: VercelLikeRequest,
  res: VercelLikeResponse
) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'GET, OPTIONS');
    res.status(204).end();
    return;
  }

  if (req.method && req.method !== 'GET') {
    res.setHeader('Allow', 'GET, OPTIONS');
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const parsed = parseTTSQuery(req.query?.lang, req.query?.text);
  if (!parsed) {
    res.status(400).json({ error: 'Invalid lang or text parameter' });
    return;
  }

  try {
    const { buffer, contentType } = await fetchUpstreamTTSAudio(
      parsed.tl,
      parsed.text
    );
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(200).send(Buffer.from(buffer));
  } catch {
    res.status(502).json({ error: 'TTS audio unavailable' });
  }
}
