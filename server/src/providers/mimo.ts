import { config } from '../config.js';
import { AppError, fetchWithTimeout, mapProviderError } from '../lib/errors.js';

const TTS_STYLE_INSTRUCTION =
  'Speak as a warm, friendly English conversation partner. Natural conversational pace, clear articulation, relaxed and encouraging tone.';

interface MimoResponse {
  choices?: Array<{
    message?: {
      content?: string;
      audio?: { data?: string };
    };
  }>;
}

async function chatMimo(body: unknown, timeoutMs: number): Promise<MimoResponse> {
  const response = await fetchWithTimeout(
    `${config.mimo.baseUrl}/chat/completions`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.mimo.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    },
    timeoutMs,
    'MiMo',
  );
  if (!response.ok) await mapProviderError(response, 'MiMo');
  return (await response.json()) as MimoResponse;
}

export async function transcribeMimo(audio: Buffer, mimeType = 'audio/wav'): Promise<string> {
  const base64 = audio.toString('base64');
  const data = await chatMimo(
    {
      model: config.mimo.asrModel,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'input_audio',
              input_audio: { data: `data:${mimeType};base64,${base64}` },
            },
          ],
        },
      ],
      asr_options: { language: 'en' },
    },
    60_000,
  );
  const text = data.choices?.[0]?.message?.content?.trim() ?? '';
  if (!text) {
    throw new AppError(422, 'empty_asr', '没有听清这次录音，请靠近麦克风再说一次。', true);
  }
  return text;
}

export async function synthesizeMimo(text: string, voice: string): Promise<Buffer> {
  const data = await chatMimo(
    {
      model: config.mimo.ttsModel,
      messages: [
        { role: 'user', content: TTS_STYLE_INSTRUCTION },
        { role: 'assistant', content: text },
      ],
      audio: { format: 'mp3', voice },
    },
    90_000,
  );
  const base64 = data.choices?.[0]?.message?.audio?.data;
  if (!base64) {
    throw new AppError(502, 'missing_audio', 'TTS 没有返回音频，请稍后重试。', true);
  }
  return Buffer.from(base64, 'base64');
}
