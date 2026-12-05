import type { FastifyInstance } from 'fastify';
import { config } from '../config.js';

export async function registerModelRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/models', async () => ({
    chat: [
      {
        id: config.deepseek.model,
        provider: 'deepseek',
        label: 'DeepSeek V4.1 Flash',
        capabilities: { jsonMode: true, streaming: false },
      },
    ],
    image: [
      {
        id: config.cobaba.model,
        provider: 'cobaba',
        label: 'Cobaba gpt-image-2',
        capabilities: {
          referenceImages: true,
          maxReferenceImages: 2,
          aspectRatios: [config.cobaba.aspectRatio],
          asyncTasks: true,
        },
      },
    ],
    asr: [
      {
        id: config.mimo.asrModel,
        provider: 'mimo',
        label: 'MiMo ASR',
        capabilities: {},
      },
    ],
    tts: [
      {
        id: config.mimo.ttsModel,
        provider: 'mimo',
        label: 'MiMo TTS',
        capabilities: {},
      },
    ],
  }));
}
