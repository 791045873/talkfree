import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

// 支持两个启动位置：
// - 根目录：node server/dist/index.js / npm run dev:server
// - server/：npm --prefix server run dev
for (const candidate of [resolve(process.cwd(), '.env'), resolve(process.cwd(), '../.env')]) {
  if (existsSync(candidate)) {
    dotenv.config({ path: candidate });
    break;
  }
}

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(8787),
  PUBLIC_ORIGIN: z.string().url().optional(),

  APP_ACCESS_PASSWORD: z.string().min(1).optional(),
  SESSION_SECRET: z.string().min(16).optional(),
  SESSION_TTL_DAYS: z.coerce.number().positive().default(30),

  deepseek: z.string().min(1, '缺少 deepseek API Key'),
  cobaba: z.string().min(1, '缺少 cobaba API Key'),
  mimo: z.string().min(1, '缺少 mimo API Key'),

  DEEPSEEK_BASE_URL: z.string().url().default('https://api.deepseek.com'),
  DEEPSEEK_MODEL: z.string().default('deepseek-flash'),

  COBABA_BASE_URL: z.string().url().default('https://cobabaai.com/v1'),
  COBABA_IMAGE_MODEL: z.string().default('gpt-image-2'),
  COBABA_IMAGE_ASPECT_RATIO: z.string().default('3:2'),
  COBABA_IMAGE_QUALITY: z.string().default('auto'),

  MIMO_BASE_URL: z.string().url().default('https://api.xiaomimimo.com/v1'),
  MIMO_ASR_MODEL: z.string().default('mimo-v2.5-asr'),
  MIMO_TTS_MODEL: z.string().default('mimo-v2.5-tts'),

  TENCENT_COS_SECRET_ID: z.string().min(1, '缺少 TENCENT_COS_SECRET_ID'),
  TENCENT_COS_SECRET_KEY: z.string().min(1, '缺少 TENCENT_COS_SECRET_KEY'),
  TENCENT_COS_REGION: z.string().min(1, '缺少 TENCENT_COS_REGION'),
  TENCENT_COS_BUCKET: z.string().min(1, '缺少 TENCENT_COS_BUCKET'),
  TENCENT_COS_PUBLIC_URL_PREFIX: z.string().url().optional(),

  MAX_IMAGE_GENERATIONS_PER_DAY: z.coerce.number().int().positive().default(30),
  MAX_UPLOAD_MB: z.coerce.number().positive().default(8),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('环境变量校验失败：');
  for (const issue of parsed.error.issues) {
    console.error(`- ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

const env = parsed.data;
const isProduction = env.NODE_ENV === 'production';

if (isProduction && !env.APP_ACCESS_PASSWORD) {
  console.error('生产环境必须配置 APP_ACCESS_PASSWORD。');
  process.exit(1);
}
if (isProduction && !env.SESSION_SECRET) {
  console.error('生产环境必须配置 SESSION_SECRET。');
  process.exit(1);
}

export const config = {
  isProduction,
  port: env.PORT,
  publicOrigin: env.PUBLIC_ORIGIN,
  accessPassword: env.APP_ACCESS_PASSWORD ?? 'talkfree-dev',
  sessionSecret: env.SESSION_SECRET ?? 'talkfree-dev-session-secret-change-me',
  sessionTtlDays: env.SESSION_TTL_DAYS,

  deepseek: {
    apiKey: env.deepseek,
    baseUrl: env.DEEPSEEK_BASE_URL,
    model: env.DEEPSEEK_MODEL,
  },
  cobaba: {
    apiKey: env.cobaba,
    baseUrl: env.COBABA_BASE_URL,
    model: env.COBABA_IMAGE_MODEL,
    aspectRatio: env.COBABA_IMAGE_ASPECT_RATIO,
    quality: env.COBABA_IMAGE_QUALITY,
  },
  mimo: {
    apiKey: env.mimo,
    baseUrl: env.MIMO_BASE_URL,
    asrModel: env.MIMO_ASR_MODEL,
    ttsModel: env.MIMO_TTS_MODEL,
  },
  cos: {
    secretId: env.TENCENT_COS_SECRET_ID,
    secretKey: env.TENCENT_COS_SECRET_KEY,
    region: env.TENCENT_COS_REGION,
    bucket: env.TENCENT_COS_BUCKET,
    publicUrlPrefix: env.TENCENT_COS_PUBLIC_URL_PREFIX,
  },
  limits: {
    maxImageGenerationsPerDay: env.MAX_IMAGE_GENERATIONS_PER_DAY,
    maxUploadBytes: Math.floor(env.MAX_UPLOAD_MB * 1024 * 1024),
  },
} as const;

if (!isProduction && !env.APP_ACCESS_PASSWORD) {
  console.warn('未配置 APP_ACCESS_PASSWORD，开发环境使用默认口令 talkfree-dev。');
}
