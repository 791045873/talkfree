import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import dotenv from 'dotenv';
import COS from 'cos-nodejs-sdk-v5';
import sharp from 'sharp';
import { SCENE_DEFS } from '../../src/data/sceneDefs.js';

for (const candidate of [resolve(process.cwd(), '.env'), resolve(process.cwd(), '../.env')]) {
  if (existsSync(candidate)) {
    dotenv.config({ path: candidate });
    break;
  }
}

const secretId = process.env.TENCENT_COS_SECRET_ID;
const secretKey = process.env.TENCENT_COS_SECRET_KEY;
const region = process.env.TENCENT_COS_REGION;
const bucket = process.env.TENCENT_COS_BUCKET;
const publicUrlPrefix =
  process.env.TENCENT_COS_PUBLIC_URL_PREFIX?.replace(/\/+$/, '') ??
  (bucket && region ? `https://${bucket}.cos.${region}.myqcloud.com` : undefined);

if (!secretId || !secretKey || !region || !bucket || !publicUrlPrefix) {
  console.error('缺少 TENCENT_COS_* 配置，无法上传场景图。');
  process.exit(1);
}

const cos = new COS({ SecretId: secretId, SecretKey: secretKey });
const scenesDir = resolve(process.cwd(), '../assets/scenes');
const manifestPath = resolve(process.cwd(), '../src/data/scenes.generated.ts');

function putObject(key: string, body: Buffer, contentType: string): Promise<void> {
  return new Promise((resolvePromise, reject) => {
    cos.putObject(
      {
        Bucket: bucket,
        Region: region,
        Key: key,
        Body: body,
        ContentType: contentType,
      },
      (error) => {
        if (error) reject(error);
        else resolvePromise();
      },
    );
  });
}

const urls: Record<string, string> = {};

for (const scene of SCENE_DEFS) {
  const sourcePath = resolve(scenesDir, scene.file);
  if (!existsSync(sourcePath)) {
    console.error(`找不到源图：${sourcePath}`);
    process.exitCode = 1;
    continue;
  }

  const source = await readFile(sourcePath);
  const normalized = await sharp(source, { failOn: 'none', limitInputPixels: 80_000_000 })
    .rotate()
    .resize({
      width: 1536,
      height: 1024,
      fit: 'cover',
      position: 'centre',
    })
    .webp({ quality: 82 })
    .toBuffer({ resolveWithObject: true });

  const key = `scenes/builtin/${scene.id}.webp`;
  await putObject(key, normalized.data, 'image/webp');
  urls[scene.id] = `${publicUrlPrefix}/${key}`;
  console.log(
    `uploaded ${scene.id}: ${normalized.info.width}x${normalized.info.height}, ${Math.round(
      normalized.data.byteLength / 1024,
    )} KB -> ${urls[scene.id]}`,
  );
}

const manifest = `/**
 * 由 \`npm run upload:scenes\` 自动生成，请勿手改。
 * key: scene id；value: 腾讯云 COS 公网 URL。
 */
export const SCENE_URLS: Record<string, string> = ${JSON.stringify(urls, null, 2)};
`;

await writeFile(manifestPath, manifest, 'utf8');
console.log(`wrote ${manifestPath}`);
