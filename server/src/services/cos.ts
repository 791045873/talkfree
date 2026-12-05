import COS from 'cos-nodejs-sdk-v5';
import { config } from '../config.js';
import { AppError } from '../lib/errors.js';

function publicUrlPrefix(): string {
  if (config.cos.publicUrlPrefix) return config.cos.publicUrlPrefix.replace(/\/+$/, '');
  return `https://${config.cos.bucket}.cos.${config.cos.region}.myqcloud.com`;
}

const cos = new COS({
  SecretId: config.cos.secretId,
  SecretKey: config.cos.secretKey,
});

export async function uploadCosBuffer(
  buffer: Buffer,
  key: string,
  contentType: string,
): Promise<string> {
  await new Promise<void>((resolve, reject) => {
    cos.putObject(
      {
        Bucket: config.cos.bucket,
        Region: config.cos.region,
        Key: key,
        Body: buffer,
        ContentType: contentType,
      },
      (error) => {
        if (error) {
          reject(
            new AppError(
              502,
              'cos_upload_failed',
              `图片上传 COS 失败：${error.message ?? '未知错误'}`,
              true,
            ),
          );
          return;
        }
        resolve();
      },
    );
  });

  return `${publicUrlPrefix()}/${key}`;
}

export function cosKeyForStoryScene(threadId: string, sceneId: string, date = new Date()): string {
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const safeThread = threadId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'thread';
  const safeScene = sceneId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'scene';
  return `story-scenes/${year}/${month}/${safeThread}/${safeScene}.webp`;
}
