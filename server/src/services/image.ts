import sharp from 'sharp';
import { AppError, fetchWithTimeout } from '../lib/errors.js';

const MAX_DOWNLOAD_BYTES = 20 * 1024 * 1024;

export interface DownloadedImage {
  buffer: Buffer;
  mimeType: string;
}

export async function downloadImage(url: string): Promise<DownloadedImage> {
  const response = await fetchWithTimeout(
    url,
    { method: 'GET' },
    45_000,
    '图片下载服务',
  );
  if (!response.ok) {
    throw new AppError(502, 'image_download_failed', '生成图片下载失败，请重试。', true);
  }
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.startsWith('image/')) {
    throw new AppError(502, 'invalid_image', '生成结果不是图片，请重试。', true);
  }
  const contentLength = Number(response.headers.get('content-length') ?? 0);
  if (contentLength > MAX_DOWNLOAD_BYTES) {
    throw new AppError(502, 'image_too_large', '生成图片过大，请重试。', true);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.byteLength > MAX_DOWNLOAD_BYTES) {
    throw new AppError(502, 'image_too_large', '生成图片过大，请重试。', true);
  }
  return { buffer, mimeType: contentType.split(';')[0] || 'image/png' };
}

export interface NormalizedImage {
  buffer: Buffer;
  width: number;
  height: number;
  mimeType: 'image/webp';
  size: number;
}

export async function normalizeGeneratedImage(input: Buffer): Promise<NormalizedImage> {
  try {
    const result = await sharp(input, { failOn: 'none', limitInputPixels: 80_000_000 })
      .rotate()
      .resize({
        width: 1536,
        height: 1024,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });

    return {
      buffer: result.data,
      width: result.info.width,
      height: result.info.height,
      mimeType: 'image/webp',
      size: result.data.byteLength,
    };
  } catch {
    throw new AppError(502, 'image_normalize_failed', '生成图片处理失败，请重试。', true);
  }
}

export function toDataUri(buffer: Buffer, mimeType: string): string {
  const safeMime = mimeType.startsWith('image/') ? mimeType : 'image/png';
  return `data:${safeMime};base64,${buffer.toString('base64')}`;
}
