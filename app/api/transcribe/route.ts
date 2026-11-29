import { z } from 'zod';
import { authenticate, failure, RequestFailure, respond } from '../garage/server';

const MAX_AUDIO_BYTES = 4 * 1024 * 1024;
const ALLOWED_AUDIO_TYPES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/wav',
  'audio/x-m4a',
  'audio/mp3',
]);

const garageSchema = z.uuid();

export async function POST(request: Request) {
  try {
    const { db } = await authenticate(request);
    const key = (process.env.GROQ_API_KEY || '').trim();
    if (!key) {
      throw new RequestFailure(503, 'Server audio transcription is not configured.');
    }

    const contentType = request.headers.get('content-type') || '';
    if (!contentType.includes('multipart/form-data')) {
      throw new RequestFailure(415, 'Send multipart/form-data audio.');
    }

    const formData = await request.formData();
    const garageId = garageSchema.parse(String(formData.get('garageId') || ''));
    const file = formData.get('audio');
    if (!(file instanceof File)) {
      throw new RequestFailure(400, 'Audio recording is required.');
    }
    if (file.size === 0 || file.size > MAX_AUDIO_BYTES) {
      throw new RequestFailure(413, 'Audio recording must be under 4 MB.');
    }

    const baseMime = (file.type || 'audio/webm').split(';')[0].trim().toLowerCase();
    if (!ALLOWED_AUDIO_TYPES.has(baseMime)) {
      throw new RequestFailure(415, 'Unsupported audio format.');
    }

    const { data: allowed, error } = await db.rpc('billbol_extract_quota', { p_garage: garageId });
    if (error) throw new RequestFailure(error.code === '42501' ? 403 : 503, 'Unable to authorise transcription.');
    if (!allowed) throw new RequestFailure(429, 'Transcription limit reached. Type your update below.');

    const model = (process.env.GROQ_WHISPER_MODEL || 'whisper-large-v3-turbo').trim();
    if (!/^[a-zA-Z0-9._/-]+$/.test(model)) {
      throw new RequestFailure(500, 'Invalid Whisper model configuration.');
    }

    const upstream = new FormData();
    upstream.append('file', file, file.name || 'repair.webm');
    upstream.append('model', model);
    upstream.append('response_format', 'json');
    upstream.append(
      'prompt',
      'Two-wheeler garage repair update in Hindi, Hinglish, and English. Terms: Activa, Splendor, engine oil, brake pads, labour, chain sprocket, clutch cable, spark plug, rupees, rupaye, sau.',
    );

    let reply: Response;
    try {
      reply = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
        method: 'POST',
        cache: 'no-store',
        signal: AbortSignal.timeout(15000),
        headers: { Authorization: `Bearer ${key}` },
        body: upstream,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'TimeoutError') {
        throw new RequestFailure(504, 'Audio transcription timed out. Please retry or type.');
      }
      throw new RequestFailure(503, 'Could not reach transcription service.');
    }

    if (reply.status === 429) {
      throw new RequestFailure(429, 'Transcription rate limit reached. Wait a moment or type.');
    }
    if (!reply.ok) {
      throw new RequestFailure(503, 'Audio transcription failed. Please retry or type.');
    }

    const data = (await reply.json()) as { text?: string };
    const transcript = (data.text || '').trim();
    if (!transcript) {
      throw new RequestFailure(422, 'No clear speech was detected in the recording.');
    }

    return respond({ provider: 'groq-whisper', transcript });
  } catch (error) {
    return failure(error);
  }
}
