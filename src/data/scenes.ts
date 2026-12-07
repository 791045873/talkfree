export interface BuiltinScene {
  id: string;
  src: string;
  title_zh: string;
  alt_zh: string;
}

import { SCENE_DEFS } from './sceneDefs';
import { SCENE_URLS } from './scenes.generated';

/**
 * 内置故事场景。运行时使用 `scenes.generated.ts` 里的 COS URL；
 * 如果未执行上传脚本，`src` 为空，需要在开发时先运行 `npm run upload:scenes`。
 */
export const BUILTIN_SCENES: BuiltinScene[] = SCENE_DEFS.map((scene) => ({
  id: scene.id,
  src: SCENE_URLS[scene.id] ?? '',
  title_zh: scene.title_zh,
  alt_zh: scene.alt_zh,
}));

export function getBuiltinScene(id: string): BuiltinScene | undefined {
  return BUILTIN_SCENES.find((scene) => scene.id === id);
}
