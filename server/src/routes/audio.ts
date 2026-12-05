import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { AppError } from '../lib/errors.js';
import { synthesizeMimo, transcribeMimo } from '../providers/mimo.js';

const TtsBody = z.object({
  text: z.string().min(1).max(4000),
  voice: z.string().min(1).max(80).default('Mia'),
});

const MAX_AUDIO_BYTES = 15 * 1024 * 1024;

export async function registerAudioRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/audio/transcribe', async (request) => {
    let audio: { buffer: Buffer; mimetype: string } | undefined;
    for await (const part of request.parts()) {
      if (part.type === 'file') {
        if (part.fieldname !== 'audio') {
          await part.toBuffer();
          continue;
        }
        const buffer = await part.toBuffer();
        if (buffer.byteLength > MAX_AUDIO_BYTES) {
          throw new AppError(413, 'audio_too_large', '录音文件过大。');
        }
        audio = { buffer, mimetype: part.mimetype };
      }
    }
    if (!audio) {
      throw new AppError(400, 'missing_audio', '缺少录音文件。');
    }
    const text = await transcribeMimo(audio.buffer, audio.mimetype || 'audio/wav');
    return { text };
  });

  app.post('/api/audio/speech', async (request, reply) => {
    const body = TtsBody.safeParse(request.body);
    if (!body.success) {
      throw new AppError(400, 'invalid_body', 'TTS 参数不完整。');
    }
    const audio = await synthesizeMimo(body.data.text, body.data.voice);
    reply.header('Content-Type', 'audio/mpeg');
    reply.header('Cache-Control', 'no-store');
    return reply.send(audio);
  });
}
